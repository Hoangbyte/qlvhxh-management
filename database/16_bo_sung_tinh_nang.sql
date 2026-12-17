USE [QLVHXH];
GO
/* =====================================================================
   16_bo_sung_tinh_nang.sql – Bổ sung tính năng sau Sprint 3 (không dùng AI)
   ---------------------------------------------------------------------
   Chạy SAU 14_sprint3_app_permissions.sql. Không xóa dữ liệu, chạy lại nhiều lần được.
   Tham khảo cách chia tính năng của đặc tả "Trợ lý điều hành UBND xã" (S61, S62, S14-S16,
   S36, S01-S03, S05), viết lại theo CSDL và quy ước của nhóm.

   PHẦN A. VÒNG ĐỜI NHIỆM VỤ
     A1  Nhận việc (sp_accept_task) / Trả lại việc giao sai (sp_return_task) / Giao lại
         (sp_reassign_task ghi đè bản của file 13: việc "Bị trả lại" giao lại thì về "Mới giao")
     A2  Nộp kết quả có minh chứng (sp_submit_task_result) -> "Chờ đánh giá";
         người giao đánh giá Đạt / Chưa đạt (sp_evaluate_task_result)
     A3  Việc quá hạn, báo tiến độ < 100% phải ghi "Lý do chậm và biện pháp khắc phục"
         (sp_update_task_progress ghi đè bản của file 02)
     A4  Giao tiếp việc con nhiều cấp (sp_assign_task thêm @parent_task_id)
   PHẦN B. QUẢN TRỊ TÀI KHOẢN VÀ NHẬT KÝ
     B1  Trưởng phòng tạo tài khoản, cấp lại mật khẩu tạm, khóa / mở khóa
     B2  Người dùng tự đổi mật khẩu; mật khẩu tạm bắt buộc đổi, có hạn dùng
     B3  Tra cứu nhật ký thao tác (sp_search_audit_logs)
   PHẦN C. SOẠN THẢO THEO NĐ 30/2020: bảng document_drafts lưu nội dung có cấu trúc
   PHẦN D. GỬI VĂN BẢN XUỐNG CẤP DƯỚI: sp_send_document_down (để biết / xử lý / giao việc),
           sp_list_document_sends; PCT được soạn dự thảo; fn_visible_documents (ghi đè file 08)

   Lưu ý: file này ghi đè sp_update_task_progress, sp_request_extension, sp_assign_task (file 02)
   và sp_reassign_task (file 13), fn_visible_documents (file 08). Chạy lại 02, 08 hoặc 13 thì phải chạy lại file này.
   Sau file này chạy 17_bo_sung_app_permissions.sql.
   ===================================================================== */
SET NOCOUNT ON;
GO

IF OBJECT_ID('dbo.sp_reassign_task','P') IS NULL OR OBJECT_ID('dbo.meeting_documents','U') IS NULL
    THROW 51000, N'Chạy 13_sprint3_dieu_hanh.sql trước file này.', 1;
GO

/* =====================================================================
   PHẦN 0. THAY ĐỔI BẢNG VÀ RÀNG BUỘC
   ===================================================================== */

-- A. Nhiệm vụ: thời điểm nhận, trả lại, nộp kết quả; số ký hiệu văn bản trả lời (BR49)
IF COL_LENGTH('dbo.tasks','accepted_at') IS NULL   ALTER TABLE dbo.tasks ADD accepted_at  DATETIME2(0) NULL;
IF COL_LENGTH('dbo.tasks','submitted_at') IS NULL  ALTER TABLE dbo.tasks ADD submitted_at DATETIME2(0) NULL;
IF COL_LENGTH('dbo.tasks','returned_at') IS NULL   ALTER TABLE dbo.tasks ADD returned_at  DATETIME2(0) NULL;
IF COL_LENGTH('dbo.tasks','returned_by') IS NULL   ALTER TABLE dbo.tasks ADD returned_by  INT NULL;
IF COL_LENGTH('dbo.tasks','return_reason') IS NULL ALTER TABLE dbo.tasks ADD return_reason NVARCHAR(500) NULL;
IF COL_LENGTH('dbo.tasks','reply_symbol') IS NULL  ALTER TABLE dbo.tasks ADD reply_symbol NVARCHAR(60) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_tasks_returned_by')
    ALTER TABLE dbo.tasks ADD CONSTRAINT FK_tasks_returned_by FOREIGN KEY (returned_by) REFERENCES dbo.users(user_id);
GO
-- Việc đã nhận trước đây (đang làm / đã xong) coi như đã nhận lúc giao
UPDATE dbo.tasks SET accepted_at = ISNULL(updated_at, created_at)
WHERE accepted_at IS NULL AND status IN ('IN_PROGRESS','DONE');
GO

-- Trạng thái mới: SUBMITTED = Chờ đánh giá, RETURNED = Bị trả lại (việc giao sai)
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_tasks_status')
    ALTER TABLE dbo.tasks DROP CONSTRAINT CK_tasks_status;
ALTER TABLE dbo.tasks WITH CHECK ADD CONSTRAINT CK_tasks_status
    CHECK (status IN ('NEW','IN_PROGRESS','SUBMITTED','RETURNED','DONE','CANCELLED'));
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_tasks_returned')
    ALTER TABLE dbo.tasks DROP CONSTRAINT CK_tasks_returned;
ALTER TABLE dbo.tasks WITH CHECK ADD CONSTRAINT CK_tasks_returned
    CHECK (status <> 'RETURNED' OR (returned_at IS NOT NULL AND LEN(LTRIM(RTRIM(ISNULL(return_reason, N'')))) > 0));
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_tasks_submitted')
    ALTER TABLE dbo.tasks DROP CONSTRAINT CK_tasks_submitted;
ALTER TABLE dbo.tasks WITH CHECK ADD CONSTRAINT CK_tasks_submitted
    CHECK (status <> 'SUBMITTED' OR submitted_at IS NOT NULL);
GO

-- Lịch sử: loại sự kiện và lý do chậm
IF COL_LENGTH('dbo.task_updates','event_code') IS NULL  ALTER TABLE dbo.task_updates ADD event_code VARCHAR(15) NULL;
IF COL_LENGTH('dbo.task_updates','late_reason') IS NULL ALTER TABLE dbo.task_updates ADD late_reason NVARCHAR(1000) NULL;
GO

-- Mỗi lần nộp kết quả là một dòng; người giao đánh giá Đạt / Chưa đạt
IF OBJECT_ID('dbo.task_results','U') IS NULL
BEGIN
    CREATE TABLE dbo.task_results (
        result_id             INT IDENTITY(1,1) NOT NULL,
        task_id               INT NOT NULL,
        submitted_by          INT NOT NULL,
        submitted_at          DATETIME2(0) NOT NULL CONSTRAINT DF_task_results_at DEFAULT (SYSDATETIME()),
        result_note           NVARCHAR(1000) NOT NULL,     -- nội dung kết quả
        evidence_note         NVARCHAR(1000) NULL,         -- minh chứng: mô tả, đường dẫn, nơi lưu
        evidence_document_id  INT NULL,                    -- minh chứng là văn bản trong hệ thống
        reply_symbol          NVARCHAR(60) NULL,           -- số, ký hiệu văn bản trả lời / báo cáo (BR49)
        progress_before       TINYINT NOT NULL CONSTRAINT DF_task_results_pb DEFAULT (0),
        decision              VARCHAR(10) NOT NULL CONSTRAINT DF_task_results_decision DEFAULT ('PENDING'),
        decided_by            INT NULL,
        decided_at            DATETIME2(0) NULL,
        decision_note         NVARCHAR(1000) NULL,
        CONSTRAINT PK_task_results PRIMARY KEY (result_id),
        CONSTRAINT FK_task_results_tasks FOREIGN KEY (task_id) REFERENCES dbo.tasks(task_id),
        CONSTRAINT FK_task_results_submitter FOREIGN KEY (submitted_by) REFERENCES dbo.users(user_id),
        CONSTRAINT FK_task_results_decider FOREIGN KEY (decided_by) REFERENCES dbo.users(user_id),
        CONSTRAINT FK_task_results_document FOREIGN KEY (evidence_document_id) REFERENCES dbo.documents(document_id),
        CONSTRAINT CK_task_results_decision CHECK (decision IN ('PENDING','PASSED','FAILED','CANCELLED')),
        CONSTRAINT CK_task_results_note CHECK (LEN(LTRIM(RTRIM(result_note))) > 0),
        CONSTRAINT CK_task_results_evidence CHECK (
            LEN(LTRIM(RTRIM(ISNULL(evidence_note, N'')))) > 0 OR evidence_document_id IS NOT NULL
            OR LEN(LTRIM(RTRIM(ISNULL(reply_symbol, N'')))) > 0),
        CONSTRAINT CK_task_results_decided CHECK (
            (decision = 'PENDING' AND decided_at IS NULL) OR (decision = 'CANCELLED') OR
            (decision IN ('PASSED','FAILED') AND decided_at IS NOT NULL AND decided_by IS NOT NULL)),
        CONSTRAINT CK_task_results_fail_note CHECK (
            decision <> 'FAILED' OR LEN(LTRIM(RTRIM(ISNULL(decision_note, N'')))) > 0)
    );
    CREATE UNIQUE INDEX UX_task_results_one_pending ON dbo.task_results(task_id) WHERE decision = 'PENDING';
END;
GO

-- B. Tài khoản: mật khẩu tạm bắt buộc đổi, có hạn dùng
IF COL_LENGTH('dbo.users','must_change_password') IS NULL
    ALTER TABLE dbo.users ADD must_change_password BIT NOT NULL CONSTRAINT DF_users_must_change DEFAULT (0);
IF COL_LENGTH('dbo.users','temp_password_expires_at') IS NULL
    ALTER TABLE dbo.users ADD temp_password_expires_at DATETIME2(0) NULL;
IF COL_LENGTH('dbo.users','password_changed_at') IS NULL
    ALTER TABLE dbo.users ADD password_changed_at DATETIME2(0) NULL;
GO

-- C. Nội dung dự thảo soạn theo mẫu NĐ 30 (một dòng cho mỗi văn bản đi đang soạn)
IF OBJECT_ID('dbo.document_drafts','U') IS NULL
BEGIN
    CREATE TABLE dbo.document_drafts (
        document_id    INT NOT NULL,
        template_code  VARCHAR(10) NOT NULL,          -- trùng document_types.code: CV, QD, TB, BC, KH, TTR, GM
        content_json   NVARCHAR(MAX) NOT NULL,
        updated_by     INT NOT NULL,
        updated_at     DATETIME2(0) NOT NULL CONSTRAINT DF_document_drafts_upd DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_document_drafts PRIMARY KEY (document_id),
        CONSTRAINT FK_document_drafts_documents FOREIGN KEY (document_id) REFERENCES dbo.documents(document_id),
        CONSTRAINT FK_document_drafts_users FOREIGN KEY (updated_by) REFERENCES dbo.users(user_id),
        CONSTRAINT CK_document_drafts_json CHECK (ISJSON(content_json) = 1)
    );
END;
GO

-- Nhật ký: thêm các hành động mới
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_audit_logs_action')
    ALTER TABLE dbo.audit_logs DROP CONSTRAINT CK_audit_logs_action;
ALTER TABLE dbo.audit_logs WITH CHECK ADD CONSTRAINT CK_audit_logs_action CHECK (action IN (
    'LOGIN','LOGIN_FAILED','LOGOUT','SWITCH_ROLE',
    'CREATE','UPDATE','DELETE','VIEW','DOWNLOAD','UPLOAD',
    'REGISTER','DIRECT','SUBMIT','APPROVE','RETURN','FORWARD','ISSUE',
    'ASSIGN','UPDATE_PROGRESS','EXT_REQUEST','EXT_APPROVE','EXT_REJECT',
    'DELEGATE_ON','DELEGATE_OFF','REPORT','ACCESS_DENIED',
    'SIGN','NUMBER','VERIFY','ADD_RECEIPT','REGISTER_EXCEPTION','BOOK_OPEN','BOOK_CLOSE',
    -- bổ sung (file 16, 18)
    'ACCEPT','EVALUATE','PASSWORD_CHANGE','PASSWORD_RESET','ACCOUNT_CREATE','ACCOUNT_UPDATE',
    'ACCOUNT_LOCK','ACCOUNT_UNLOCK','EXPORT','DEMO_RESET'));
GO

-- Chức năng mới trong ma trận quyền: F26 Quản trị tài khoản và dữ liệu mẫu (nhóm V)
--   X xem danh sách tài khoản | C tạo, sửa, khóa, cấp lại mật khẩu | D khôi phục dữ liệu mẫu
IF NOT EXISTS (SELECT 1 FROM dbo.app_functions WHERE code = 'F26_ACCOUNT_ADMIN')
BEGIN
    SET IDENTITY_INSERT dbo.app_functions ON;
    INSERT INTO dbo.app_functions (function_id, code, name, group_code, group_name, sort_no)
    VALUES (26, 'F26_ACCOUNT_ADMIN', N'Quản trị tài khoản & dữ liệu mẫu', 'V', N'Hệ thống & bảo mật', 26);
    SET IDENTITY_INSERT dbo.app_functions OFF;
END;
INSERT INTO dbo.role_permissions (role_id, function_id, action, scope, requires_delegation, note)
SELECT r.role_id, f.function_id, v.action, 'ALL', 0, v.note
FROM (VALUES ('TP', 'X', N'Xem danh sách tài khoản'),
             ('TP', 'C', N'Tạo, sửa, khóa tài khoản, cấp lại mật khẩu tạm'),
             ('TP', 'D', N'Khôi phục dữ liệu mẫu (chỉ khi bật chế độ trình diễn)'),
             ('PCT','X', N'Xem danh sách tài khoản')) v(role_code, action, note)
JOIN dbo.roles r ON r.code = v.role_code
JOIN dbo.app_functions f ON f.code = 'F26_ACCOUNT_ADMIN'
WHERE NOT EXISTS (SELECT 1 FROM dbo.role_permissions rp
                  WHERE rp.role_id = r.role_id AND rp.function_id = f.function_id AND rp.action = v.action);
GO

-- Tham số
MERGE dbo.system_settings AS t
USING (VALUES
    ('TASK_REVIEW_REQUIRED', N'1',  N'1 = nộp kết quả phải chờ người giao đánh giá Đạt mới Hoàn thành; 0 = hoàn thành ngay'),
    ('TEMP_PASSWORD_HOURS',  N'72', N'Số giờ mật khẩu tạm còn dùng được'),
    ('PASSWORD_MIN_LENGTH',  N'8',  N'Độ dài tối thiểu của mật khẩu')
) AS s(setting_key, setting_value, description)
ON t.setting_key = s.setting_key
WHEN NOT MATCHED THEN INSERT (setting_key, setting_value, description) VALUES (s.setting_key, s.setting_value, s.description);
GO

/* =====================================================================
   PHẦN A. VÒNG ĐỜI NHIỆM VỤ
   ===================================================================== */

-- Trạng thái hạn: việc đã nộp kết quả đúng hạn đang chờ đánh giá thì không tính quá hạn.
CREATE OR ALTER FUNCTION dbo.fn_task_deadline (@today DATE)
RETURNS TABLE
AS
RETURN
    SELECT t.task_id, t.task_code, t.title, t.field_id, t.document_id, t.meeting_id,
           t.assigned_by, t.assignee_id, t.priority, t.status, t.progress_percent,
           t.start_date, t.due_date, t.original_due_date, t.completed_at,
           dbo.fn_working_days_between(@today, t.due_date) AS working_days_left,
           CASE
               WHEN t.status IN ('DONE','CANCELLED') THEN t.status
               WHEN t.status = 'SUBMITTED' AND CAST(t.submitted_at AS DATE) <= t.due_date THEN 'ON_TRACK'
               WHEN t.due_date < @today THEN 'OVERDUE'
               WHEN dbo.fn_working_days_between(@today, t.due_date) <= s.due_soon_days THEN 'DUE_SOON'
               ELSE 'ON_TRACK'
           END AS deadline_state,
           CASE WHEN t.status = 'DONE' AND CAST(t.completed_at AS DATE) > t.due_date THEN 1 ELSE 0 END AS is_done_late,
           CASE WHEN t.due_date > t.original_due_date THEN 1 ELSE 0 END AS was_extended
    FROM dbo.tasks t
    CROSS JOIN (SELECT ISNULL(dbo.fn_setting_int('DUE_SOON_WORKING_DAYS'), 2) AS due_soon_days) s;
GO

-- Việc đã trả lại không còn là "việc của tôi" của người trả (S61)
CREATE OR ALTER FUNCTION dbo.fn_visible_tasks (@user_id INT, @role_id INT, @today DATE)
RETURNS TABLE
AS
RETURN
    SELECT td.*, f.name AS field_name,
           ua.full_name AS assignee_name, ub.full_name AS assigned_by_name,
           CASE WHEN td.assignee_id = @user_id AND td.status <> 'RETURNED' THEN 1 ELSE 0 END AS is_mine
    FROM dbo.fn_task_deadline(@today) td
    CROSS JOIN dbo.fn_user_context(@user_id, @role_id) c
    JOIN dbo.fields f ON f.field_id = td.field_id
    JOIN dbo.users ua ON ua.user_id = td.assignee_id
    JOIN dbo.users ub ON ub.user_id = td.assigned_by
    WHERE c.role_level = 'LEADER'
       OR td.assignee_id = @user_id;
GO

-- A0. Ghi một dòng lịch sử + thông báo cho một người (dùng chung trong file này)
CREATE OR ALTER PROCEDURE dbo.sp_task_event
    @task_id       INT,
    @user_id       INT,
    @old_status    VARCHAR(12),
    @new_status    VARCHAR(12),
    @event_code    VARCHAR(15),
    @note          NVARCHAR(1000) = NULL,
    @late_reason   NVARCHAR(1000) = NULL,
    @notify_user   INT = NULL,
    @notif_type    VARCHAR(25) = 'TASK_UPDATED',
    @notif_title   NVARCHAR(200) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @progress TINYINT, @title NVARCHAR(300), @update_id INT;
    SELECT @progress = progress_percent, @title = title FROM dbo.tasks WHERE task_id = @task_id;
    INSERT INTO dbo.task_updates (task_id, updated_by, old_status, new_status, progress_percent, note, event_code, late_reason)
    VALUES (@task_id, @user_id, @old_status, @new_status, @progress, @note, @event_code, @late_reason);
    SET @update_id = SCOPE_IDENTITY();
    IF @notify_user IS NOT NULL AND @notify_user <> @user_id
    BEGIN
        DECLARE @msg NVARCHAR(1000) = LEFT(CONCAT(@title, CASE WHEN @note IS NULL THEN N'' ELSE CONCAT(N' – ', @note) END), 1000);
        DECLARE @key VARCHAR(100) = CONCAT('TASK_EV:', @task_id, ':', @update_id);
        EXEC dbo.sp_notify @notify_user, @notif_type, @notif_title, @msg, 'TASK', @task_id, @key;
    END;
END;
GO

-- A1. Nhận việc: người được giao xác nhận, việc chuyển "Đang làm"
CREATE OR ALTER PROCEDURE dbo.sp_accept_task
    @user_id     INT,
    @role_id     INT,
    @task_id     INT,
    @row_ver     BINARY(8) = NULL,
    @ip_address  VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @status VARCHAR(12), @assignee INT, @assigner INT, @cur_ver BINARY(8);
    SELECT @status = status, @assignee = assignee_id, @assigner = assigned_by, @cur_ver = row_ver
    FROM dbo.tasks WHERE task_id = @task_id;
    IF @status IS NULL THROW 50404, N'Không tìm thấy nhiệm vụ.', 1;
    IF dbo.fn_has_permission(@user_id, @role_id, 'F06_MY_TASKS', 'C') = 0 OR @assignee <> @user_id
        THROW 50403, N'Chỉ người được giao mới nhận việc.', 1;
    IF @status <> 'NEW' THROW 50409, N'Việc này không ở trạng thái chờ nhận.', 1;
    IF @row_ver IS NOT NULL AND @row_ver <> @cur_ver
        THROW 50409, N'Nhiệm vụ vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;
    BEGIN TRY
        BEGIN TRAN;
        UPDATE dbo.tasks SET status = 'IN_PROGRESS', accepted_at = SYSDATETIME(), updated_at = SYSDATETIME()
        WHERE task_id = @task_id AND status = 'NEW' AND row_ver = @cur_ver;
        IF @@ROWCOUNT = 0 THROW 50409, N'Nhiệm vụ vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;
        EXEC dbo.sp_task_event @task_id, @user_id, 'NEW', 'IN_PROGRESS', 'ACCEPT', N'Nhận việc', NULL,
             @assigner, 'TASK_UPDATED', N'Người được giao đã nhận việc';
        EXEC dbo.sp_write_audit @user_id, @role_id, 'ACCEPT', 'TASK', @task_id, NULL, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- A1. Trả lại việc giao sai (chỉ khi chưa nhận; bắt buộc lý do) -> "Bị trả lại"
CREATE OR ALTER PROCEDURE dbo.sp_return_task
    @user_id     INT,
    @role_id     INT,
    @task_id     INT,
    @reason      NVARCHAR(500),
    @row_ver     BINARY(8) = NULL,
    @ip_address  VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @status VARCHAR(12), @assignee INT, @assigner INT, @cur_ver BINARY(8), @accepted DATETIME2(0);
    SELECT @status = status, @assignee = assignee_id, @assigner = assigned_by, @cur_ver = row_ver, @accepted = accepted_at
    FROM dbo.tasks WHERE task_id = @task_id;
    SET @reason = NULLIF(LTRIM(RTRIM(@reason)), N'');
    IF @status IS NULL THROW 50404, N'Không tìm thấy nhiệm vụ.', 1;
    IF dbo.fn_has_permission(@user_id, @role_id, 'F06_MY_TASKS', 'C') = 0 OR @assignee <> @user_id
        THROW 50403, N'Chỉ người được giao mới trả lại việc.', 1;
    IF @status <> 'NEW' OR @accepted IS NOT NULL
        THROW 50409, N'Việc đã nhận thì không trả lại được (dùng đề xuất gia hạn hoặc báo người giao).', 1;
    IF @reason IS NULL THROW 50400, N'Trả lại việc phải ghi lý do.', 1;
    IF EXISTS (SELECT 1 FROM dbo.tasks WHERE parent_task_id = @task_id AND status NOT IN ('DONE','CANCELLED','RETURNED'))
        THROW 50409, N'Việc đã giao tiếp xuống cấp dưới, không trả lại được.', 1;
    IF @row_ver IS NOT NULL AND @row_ver <> @cur_ver
        THROW 50409, N'Nhiệm vụ vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;
    BEGIN TRY
        BEGIN TRAN;
        UPDATE dbo.tasks
        SET status = 'RETURNED', returned_at = SYSDATETIME(), returned_by = @user_id, return_reason = @reason,
            updated_at = SYSDATETIME()
        WHERE task_id = @task_id AND status = 'NEW' AND row_ver = @cur_ver;
        IF @@ROWCOUNT = 0 THROW 50409, N'Nhiệm vụ vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;
        UPDATE dbo.extension_requests SET status = 'CANCELLED', decision_note = N'Tự hủy do việc bị trả lại'
        WHERE task_id = @task_id AND status = 'PENDING';
        DECLARE @note NVARCHAR(1000) = CONCAT(N'Trả lại việc giao sai: ', @reason);
        EXEC dbo.sp_task_event @task_id, @user_id, 'NEW', 'RETURNED', 'RETURN', @note, NULL,
             @assigner, 'TASK_UPDATED', N'Việc bạn giao bị trả lại';
        DECLARE @detail NVARCHAR(MAX) = (SELECT @reason AS reason FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'RETURN', 'TASK', @task_id, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- A1. Chuyển việc / Giao lại (ghi đè file 13). Thêm:
--   * việc "Bị trả lại" giao lại thì về "Mới giao", chờ người nhận mới xác nhận
--   * việc đang "Chờ đánh giá" không chuyển được (đánh giá trước)
--   * việc chưa nhận chuyển sang người khác thì người mới phải nhận lại
CREATE OR ALTER PROCEDURE dbo.sp_reassign_task
    @user_id          INT,
    @role_id          INT,
    @task_id          INT,
    @new_assignee_id  INT,
    @reason           NVARCHAR(500),
    @new_due_date     DATE = NULL,
    @row_ver          BINARY(8) = NULL,
    @ip_address       VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @role_code VARCHAR(20), @my_rank TINYINT, @today DATE = CAST(SYSDATETIME() AS DATE);
    DECLARE @status VARCHAR(12), @old_assignee INT, @field INT, @cur_ver BINARY(8), @title NVARCHAR(300),
            @start DATE, @due DATE, @new_status VARCHAR(12);
    SELECT @role_code = role_code, @my_rank = rank_no FROM dbo.fn_user_context(@user_id, @role_id);
    SELECT @status = status, @old_assignee = assignee_id, @field = field_id, @cur_ver = row_ver,
           @title = title, @start = start_date, @due = due_date
    FROM dbo.tasks WHERE task_id = @task_id;
    SET @reason = NULLIF(LTRIM(RTRIM(@reason)), N'');

    IF @status IS NULL
        THROW 50404, N'Không tìm thấy nhiệm vụ.', 1;
    IF dbo.fn_has_permission(@user_id, @role_id, 'F17_TASK_ASSIGN', 'G') = 0
        THROW 50403, N'Vai trò hiện tại không được giao / chuyển việc.', 1;
    IF @role_code = 'PTP' AND NOT EXISTS (SELECT 1 FROM dbo.leader_fields WHERE user_id = @user_id AND field_id = @field)
        THROW 50403, N'Phó Trưởng phòng chỉ chuyển việc thuộc mảng phụ trách.', 1;
    IF @status IN ('DONE','CANCELLED')
        THROW 50409, N'Nhiệm vụ đã kết thúc, không chuyển được.', 1;
    IF @status = 'SUBMITTED'
        THROW 50409, N'Nhiệm vụ đang chờ đánh giá kết quả, hãy đánh giá trước khi chuyển.', 1;
    IF @row_ver IS NOT NULL AND @row_ver <> @cur_ver
        THROW 50409, N'Nhiệm vụ vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;
    IF @reason IS NULL
        THROW 50400, N'Chuyển việc phải ghi lý do.', 1;
    IF @new_assignee_id = @old_assignee
        THROW 50400, N'Người nhận mới trùng người đang xử lý (hoặc người đã trả lại việc).', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.role_id = ur.role_id
                   JOIN dbo.users u ON u.user_id = ur.user_id
                   WHERE ur.user_id = @new_assignee_id AND u.is_active = 1 AND r.rank_no > @my_rank)
        THROW 50400, N'Chỉ chuyển việc cho cán bộ cấp dưới đang hoạt động.', 1;
    IF @new_due_date IS NOT NULL AND (@new_due_date < @today OR @new_due_date < @start)
        THROW 50400, N'Hạn mới phải từ hôm nay trở đi.', 1;

    SET @new_status = CASE WHEN @status = 'RETURNED' THEN 'NEW' ELSE @status END;
    BEGIN TRY
        BEGIN TRAN;
        UPDATE dbo.tasks
        SET assignee_id = @new_assignee_id,
            due_date = ISNULL(@new_due_date, due_date),
            status = @new_status,
            accepted_at = CASE WHEN @new_status = 'NEW' THEN NULL ELSE accepted_at END,
            updated_at = SYSDATETIME()
        WHERE task_id = @task_id AND row_ver = @cur_ver;
        IF @@ROWCOUNT = 0 THROW 50409, N'Nhiệm vụ vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;

        INSERT INTO dbo.task_updates (task_id, updated_by, old_status, new_status, progress_percent, note, event_code)
        SELECT @task_id, @user_id, @status, @new_status, progress_percent,
               CONCAT(CASE WHEN @status = 'RETURNED' THEN N'Giao lại: ' ELSE N'Chuyển việc: ' END, @reason),
               CASE WHEN @status = 'RETURNED' THEN 'REASSIGN_BACK' ELSE 'REASSIGN' END
        FROM dbo.tasks WHERE task_id = @task_id;

        UPDATE dbo.extension_requests SET status = 'CANCELLED', decision_note = N'Tự hủy do nhiệm vụ đã chuyển người xử lý'
        WHERE task_id = @task_id AND status = 'PENDING';

        DECLARE @k1 VARCHAR(100) = CONCAT('TASK_REASSIGN:', @task_id, ':', @new_assignee_id, ':', FORMAT(SYSDATETIME(), 'yyyyMMddHHmmss'));
        DECLARE @k2 VARCHAR(100) = CONCAT('TASK_REASSIGN_OLD:', @task_id, ':', @old_assignee, ':', FORMAT(SYSDATETIME(), 'yyyyMMddHHmmss'));
        EXEC dbo.sp_notify @new_assignee_id, 'TASK_ASSIGNED', N'Bạn được chuyển giao một nhiệm vụ', @title, 'TASK', @task_id, @k1;
        IF @status <> 'RETURNED'
            EXEC dbo.sp_notify @old_assignee, 'TASK_UPDATED', N'Nhiệm vụ đã được chuyển cho người khác', @title, 'TASK', @task_id, @k2;

        DECLARE @detail NVARCHAR(MAX) = (SELECT CASE WHEN @status = 'RETURNED' THEN 'REASSIGN_BACK' ELSE 'REASSIGN' END AS event,
                                                @old_assignee AS old_assignee_id,
                                                @new_assignee_id AS new_assignee_id, @reason AS reason,
                                                @due AS old_due_date, ISNULL(@new_due_date, @due) AS new_due_date
                                         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'ASSIGN', 'TASK', @task_id, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- A2. Nộp kết quả: nội dung kết quả + ít nhất 1 minh chứng (mô tả minh chứng, văn bản trong hệ thống
--     hoặc số ký hiệu văn bản trả lời). TASK_REVIEW_REQUIRED = 1 -> "Chờ đánh giá"; = 0 -> Hoàn thành ngay.
CREATE OR ALTER PROCEDURE dbo.sp_submit_task_result
    @user_id               INT,
    @role_id               INT,
    @task_id               INT,
    @result_note           NVARCHAR(1000),
    @evidence_note         NVARCHAR(1000) = NULL,
    @evidence_document_id  INT = NULL,
    @reply_symbol          NVARCHAR(60) = NULL,
    @row_ver               BINARY(8) = NULL,
    @ip_address            VARCHAR(45) = NULL,
    @result_id             INT = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @status VARCHAR(12), @assignee INT, @assigner INT, @cur_ver BINARY(8), @progress TINYINT,
            @review BIT = CASE WHEN ISNULL(dbo.fn_setting_int('TASK_REVIEW_REQUIRED'), 1) = 1 THEN 1 ELSE 0 END,
            @open_children INT;
    SELECT @status = status, @assignee = assignee_id, @assigner = assigned_by, @cur_ver = row_ver, @progress = progress_percent
    FROM dbo.tasks WHERE task_id = @task_id;
    SET @result_note = NULLIF(LTRIM(RTRIM(@result_note)), N'');
    SET @evidence_note = NULLIF(LTRIM(RTRIM(@evidence_note)), N'');
    SET @reply_symbol = NULLIF(LTRIM(RTRIM(@reply_symbol)), N'');

    IF @status IS NULL THROW 50404, N'Không tìm thấy nhiệm vụ.', 1;
    IF dbo.fn_has_permission(@user_id, @role_id, 'F06_MY_TASKS', 'C') = 0 OR @assignee <> @user_id
        THROW 50403, N'Chỉ người được giao mới nộp kết quả.', 1;
    IF @status = 'SUBMITTED' THROW 50409, N'Kết quả đã nộp, đang chờ người giao đánh giá.', 1;
    IF @status NOT IN ('NEW','IN_PROGRESS') THROW 50409, N'Nhiệm vụ không còn ở trạng thái thực hiện.', 1;
    IF @row_ver IS NOT NULL AND @row_ver <> @cur_ver
        THROW 50409, N'Nhiệm vụ vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;
    IF @result_note IS NULL THROW 50400, N'Phải nhập nội dung kết quả.', 1;
    IF @evidence_note IS NULL AND @evidence_document_id IS NULL AND @reply_symbol IS NULL
        THROW 50400, N'Phải có ít nhất 1 minh chứng: mô tả minh chứng, văn bản kèm theo hoặc số ký hiệu văn bản trả lời.', 1;
    IF @evidence_document_id IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM dbo.fn_visible_documents(@user_id, @role_id) WHERE document_id = @evidence_document_id)
        THROW 50400, N'Văn bản minh chứng không tồn tại hoặc bạn không được xem.', 1;
    SELECT @open_children = COUNT(*) FROM dbo.tasks
    WHERE parent_task_id = @task_id AND status NOT IN ('DONE','CANCELLED','RETURNED');
    IF @open_children > 0
    BEGIN
        DECLARE @m NVARCHAR(200) = CONCAT(N'Còn ', @open_children, N' việc con đã giao xuống chưa hoàn thành.');
        THROW 50409, @m, 1;
    END;

    BEGIN TRY
        BEGIN TRAN;
        INSERT INTO dbo.task_results (task_id, submitted_by, result_note, evidence_note, evidence_document_id,
                                      reply_symbol, progress_before, decision, decided_by, decided_at)
        VALUES (@task_id, @user_id, @result_note, @evidence_note, @evidence_document_id, @reply_symbol, @progress,
                CASE WHEN @review = 1 THEN 'PENDING' ELSE 'PASSED' END,
                CASE WHEN @review = 1 THEN NULL ELSE @user_id END,
                CASE WHEN @review = 1 THEN NULL ELSE SYSDATETIME() END);
        SET @result_id = SCOPE_IDENTITY();
        UPDATE dbo.tasks
        SET status = CASE WHEN @review = 1 THEN 'SUBMITTED' ELSE 'DONE' END,
            progress_percent = 100,
            submitted_at = SYSDATETIME(),
            completed_at = CASE WHEN @review = 1 THEN NULL ELSE SYSDATETIME() END,
            result_note = @result_note,
            reply_symbol = ISNULL(@reply_symbol, reply_symbol),
            accepted_at = ISNULL(accepted_at, SYSDATETIME()),
            updated_at = SYSDATETIME()
        WHERE task_id = @task_id AND row_ver = @cur_ver;
        IF @@ROWCOUNT = 0 THROW 50409, N'Nhiệm vụ vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;
        UPDATE dbo.extension_requests SET status = 'CANCELLED', decision_note = N'Tự hủy do đã nộp kết quả'
        WHERE task_id = @task_id AND status = 'PENDING';
        DECLARE @new VARCHAR(12) = CASE WHEN @review = 1 THEN 'SUBMITTED' ELSE 'DONE' END;
        DECLARE @note NVARCHAR(1000) = LEFT(CONCAT(N'Nộp kết quả: ', @result_note,
                 CASE WHEN @reply_symbol IS NULL THEN N'' ELSE CONCAT(N' (VB trả lời ', @reply_symbol, N')') END), 1000);
        EXEC dbo.sp_task_event @task_id, @user_id, @status, @new, 'SUBMIT', @note, NULL,
             @assigner, 'TASK_UPDATED', N'Có kết quả nhiệm vụ chờ bạn đánh giá';
        DECLARE @detail NVARCHAR(MAX) = (SELECT @result_id AS result_id, @reply_symbol AS reply_symbol,
                                                @evidence_document_id AS evidence_document_id FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'SUBMIT', 'TASK', @task_id, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- A2. Người giao đánh giá: PASS -> Hoàn thành (đúng/trễ hạn tính theo lúc nộp);
--     FAIL (bắt buộc lý do) -> về Đang làm, tiến độ trả về mức trước khi nộp.
CREATE OR ALTER PROCEDURE dbo.sp_evaluate_task_result
    @user_id     INT,
    @role_id     INT,
    @task_id     INT,
    @decision    VARCHAR(10),            -- PASS | FAIL
    @note        NVARCHAR(1000) = NULL,
    @row_ver     BINARY(8) = NULL,
    @ip_address  VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @status VARCHAR(12), @assignee INT, @assigner INT, @cur_ver BINARY(8), @result_id INT,
            @submitted DATETIME2(0), @progress_before TINYINT, @result_note NVARCHAR(1000);
    SELECT @status = status, @assignee = assignee_id, @assigner = assigned_by, @cur_ver = row_ver
    FROM dbo.tasks WHERE task_id = @task_id;
    SELECT @result_id = result_id, @submitted = submitted_at, @progress_before = progress_before, @result_note = result_note
    FROM dbo.task_results WHERE task_id = @task_id AND decision = 'PENDING';
    SET @note = NULLIF(LTRIM(RTRIM(@note)), N'');
    SET @decision = UPPER(LTRIM(RTRIM(@decision)));

    IF @status IS NULL THROW 50404, N'Không tìm thấy nhiệm vụ.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.fn_user_context(@user_id, @role_id))
        THROW 50403, N'Vai trò hiện tại không hợp lệ.', 1;
    IF @assigner <> @user_id
        THROW 50403, N'Chỉ người giao việc mới đánh giá kết quả.', 1;
    IF @status <> 'SUBMITTED' OR @result_id IS NULL THROW 50409, N'Nhiệm vụ không có kết quả chờ đánh giá.', 1;
    IF @decision NOT IN ('PASS','FAIL') THROW 50400, N'Kết quả đánh giá không hợp lệ (PASS hoặc FAIL).', 1;
    IF @decision = 'FAIL' AND @note IS NULL THROW 50400, N'Đánh giá Chưa đạt phải ghi lý do.', 1;
    IF @row_ver IS NOT NULL AND @row_ver <> @cur_ver
        THROW 50409, N'Nhiệm vụ vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;

    BEGIN TRY
        BEGIN TRAN;
        UPDATE dbo.task_results
        SET decision = CASE WHEN @decision = 'PASS' THEN 'PASSED' ELSE 'FAILED' END,
            decided_by = @user_id, decided_at = SYSDATETIME(), decision_note = @note
        WHERE result_id = @result_id AND decision = 'PENDING';
        IF @@ROWCOUNT = 0 THROW 50409, N'Kết quả vừa được người khác đánh giá.', 1;
        IF @decision = 'PASS'
            UPDATE dbo.tasks SET status = 'DONE', completed_at = @submitted, progress_percent = 100, updated_at = SYSDATETIME()
            WHERE task_id = @task_id AND row_ver = @cur_ver;
        ELSE
            UPDATE dbo.tasks
            SET status = 'IN_PROGRESS', submitted_at = NULL,
                progress_percent = CASE WHEN @progress_before > 95 THEN 95 ELSE @progress_before END,
                updated_at = SYSDATETIME()
            WHERE task_id = @task_id AND row_ver = @cur_ver;
        IF @@ROWCOUNT = 0 THROW 50409, N'Nhiệm vụ vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;
        DECLARE @new VARCHAR(12) = CASE WHEN @decision = 'PASS' THEN 'DONE' ELSE 'IN_PROGRESS' END;
        DECLARE @ev_note NVARCHAR(1000) = CASE WHEN @decision = 'PASS'
              THEN CONCAT(N'Đánh giá Đạt', CASE WHEN @note IS NULL THEN N'' ELSE CONCAT(N': ', @note) END)
              ELSE CONCAT(N'Đánh giá Chưa đạt: ', @note) END;
        DECLARE @ntitle NVARCHAR(200) = CASE WHEN @decision = 'PASS' THEN N'Kết quả nhiệm vụ được đánh giá Đạt'
                                             ELSE N'Kết quả nhiệm vụ chưa đạt, cần làm tiếp' END;
        DECLARE @ev VARCHAR(15) = CASE WHEN @decision = 'PASS' THEN 'EVAL_PASS' ELSE 'EVAL_FAIL' END;
        EXEC dbo.sp_task_event @task_id, @user_id, 'SUBMITTED', @new, @ev, @ev_note, NULL,
             @assignee, 'TASK_UPDATED', @ntitle;
        DECLARE @detail NVARCHAR(MAX) = (SELECT @result_id AS result_id, @decision AS decision, @note AS note
                                         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'EVALUATE', 'TASK', @task_id, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- A3. Cập nhật tiến độ (ghi đè file 02). Thêm:
--   * @late_reason: việc đã quá hạn, báo tiến độ < 100% phải ghi lý do chậm và biện pháp (BR48)
--   * báo tiến độ cũng tính là đã nhận việc (BR47)
--   * việc chờ đánh giá / bị trả lại không cập nhật tiến độ được
--   * new_status = DONE: khi TASK_REVIEW_REQUIRED = 1 thì chuyển thành "Nộp kết quả" (ghi chú làm
--     nội dung và minh chứng) để API cũ vẫn chạy; = 0 thì hoàn thành như trước.
CREATE OR ALTER PROCEDURE dbo.sp_update_task_progress
    @user_id      INT,
    @role_id      INT,
    @task_id      INT,
    @new_status   VARCHAR(12),
    @progress     TINYINT,
    @note         NVARCHAR(1000) = NULL,
    @row_ver      BINARY(8) = NULL,
    @late_reason  NVARCHAR(1000) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @old VARCHAR(12), @assignee INT, @assigner INT, @cur_ver BINARY(8), @title NVARCHAR(300), @due DATE,
            @today DATE = CAST(SYSDATETIME() AS DATE),
            @review BIT = CASE WHEN ISNULL(dbo.fn_setting_int('TASK_REVIEW_REQUIRED'), 1) = 1 THEN 1 ELSE 0 END;
    SELECT @old = status, @assignee = assignee_id, @assigner = assigned_by, @cur_ver = row_ver, @title = title, @due = due_date
    FROM dbo.tasks WHERE task_id = @task_id;
    SET @late_reason = NULLIF(LTRIM(RTRIM(@late_reason)), N'');
    SET @note = NULLIF(LTRIM(RTRIM(@note)), N'');

    IF @old IS NULL THROW 50404, N'Không tìm thấy nhiệm vụ.', 1;
    IF dbo.fn_has_permission(@user_id, @role_id, 'F06_MY_TASKS', 'C') = 0 OR @assignee <> @user_id
        THROW 50403, N'Chỉ người được giao mới cập nhật tiến độ nhiệm vụ.', 1;
    IF @old IN ('DONE','CANCELLED')
        THROW 50409, N'Nhiệm vụ đã kết thúc, không thể cập nhật.', 1;
    IF @old = 'SUBMITTED'
        THROW 50409, N'Kết quả đã nộp, đang chờ người giao đánh giá.', 1;
    IF @old = 'RETURNED'
        THROW 50409, N'Việc đã trả lại người giao, không cập nhật được.', 1;
    IF @new_status NOT IN ('IN_PROGRESS','DONE')
        THROW 50400, N'Trạng thái mới không hợp lệ (chỉ Đang làm hoặc Hoàn thành).', 1;
    IF @new_status = 'DONE' SET @progress = 100;
    IF @progress IS NULL OR @progress > 100
        THROW 50400, N'Tiến độ phải trong khoảng 0–100%.', 1;
    IF @new_status = 'IN_PROGRESS' AND @progress = 100
        THROW 50400, N'Tiến độ 100% thì chọn trạng thái Hoàn thành.', 1;
    IF @row_ver IS NOT NULL AND @row_ver <> @cur_ver
        THROW 50409, N'Nhiệm vụ vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;
    IF @new_status = 'IN_PROGRESS' AND @due < @today AND @late_reason IS NULL
        THROW 50400, N'Nhiệm vụ đã quá hạn: phải ghi lý do chậm và biện pháp khắc phục.', 1;

    IF @new_status = 'DONE' AND @review = 1
    BEGIN
        IF @note IS NULL
            THROW 50400, N'Nộp kết quả phải ghi nội dung kết quả (dùng làm minh chứng).', 1;
        EXEC dbo.sp_submit_task_result @user_id, @role_id, @task_id, @note, @note, NULL, NULL, @row_ver, NULL;
        RETURN;
    END;

    BEGIN TRY
        BEGIN TRAN;
        UPDATE dbo.tasks
        SET status = @new_status, progress_percent = @progress,
            completed_at = CASE WHEN @new_status = 'DONE' THEN SYSDATETIME() ELSE NULL END,
            result_note = CASE WHEN @new_status = 'DONE' THEN @note ELSE result_note END,
            accepted_at = ISNULL(accepted_at, SYSDATETIME()),
            updated_at = SYSDATETIME()
        WHERE task_id = @task_id AND status = @old
          AND (@row_ver IS NULL OR row_ver = @row_ver);
        IF @@ROWCOUNT = 0 THROW 50409, N'Nhiệm vụ vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;
        IF @new_status = 'DONE'
            UPDATE dbo.extension_requests SET status = 'CANCELLED', decision_note = N'Tự hủy do nhiệm vụ đã hoàn thành'
            WHERE task_id = @task_id AND status = 'PENDING';
        INSERT INTO dbo.task_updates (task_id, updated_by, old_status, new_status, progress_percent, note, event_code, late_reason)
        VALUES (@task_id, @user_id, @old, @new_status, @progress, @note,
                CASE WHEN @old = 'NEW' THEN 'ACCEPT_PROGRESS' ELSE 'PROGRESS' END, @late_reason);
        DECLARE @update_id INT = SCOPE_IDENTITY();
        IF @new_status = 'DONE'
            EXEC dbo.sp_notify @assigner, 'TASK_UPDATED', N'Nhiệm vụ đã hoàn thành', @title, 'TASK', @task_id;
        IF @late_reason IS NOT NULL
        BEGIN
            DECLARE @lmsg NVARCHAR(1000) = LEFT(CONCAT(@title, N' – ', @progress, N'% – Lý do chậm: ', @late_reason), 1000);
            DECLARE @lkey VARCHAR(100) = CONCAT('TASK_LATE:', @task_id, ':', @update_id);
            EXEC dbo.sp_notify @assigner, 'TASK_UPDATED', N'Việc quá hạn: có báo cáo lý do chậm', @lmsg, 'TASK', @task_id, @lkey;
        END;
        DECLARE @detail NVARCHAR(MAX) = (SELECT @old AS old, @new_status AS new, @progress AS progress,
                                                @late_reason AS late_reason FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'UPDATE_PROGRESS', 'TASK', @task_id, @detail;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- Xin gia hạn (ghi đè file 02): thêm chặn khi việc chờ đánh giá / bị trả lại
CREATE OR ALTER PROCEDURE dbo.sp_request_extension
    @user_id        INT,
    @role_id        INT,
    @task_id        INT,
    @proposed_date  DATE,
    @reason         NVARCHAR(1000),
    @request_id     INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @due DATE, @assignee INT, @assigner INT, @status VARCHAR(12);
    SELECT @due = due_date, @assignee = assignee_id, @assigner = assigned_by, @status = status
    FROM dbo.tasks WHERE task_id = @task_id;
    IF @due IS NULL THROW 50404, N'Không tìm thấy nhiệm vụ.', 1;
    IF dbo.fn_has_permission(@user_id, @role_id, 'F18_EXTENSION_REQUEST', 'S') = 0 OR @assignee <> @user_id
        THROW 50403, N'Chỉ chuyên viên được giao mới được xin gia hạn.', 1;
    IF @status IN ('DONE','CANCELLED')
        THROW 50409, N'Nhiệm vụ đã kết thúc.', 1;
    IF @status IN ('SUBMITTED','RETURNED')
        THROW 50409, N'Nhiệm vụ đang chờ đánh giá hoặc đã trả lại, không xin gia hạn được.', 1;
    IF @proposed_date IS NULL OR @proposed_date <= @due
        THROW 50400, N'Hạn đề xuất phải sau hạn hiện tại.', 1;
    IF LEN(LTRIM(RTRIM(ISNULL(@reason, N'')))) = 0
        THROW 50400, N'Phải nhập lý do xin gia hạn.', 1;
    IF EXISTS (SELECT 1 FROM dbo.extension_requests WHERE task_id = @task_id AND status = 'PENDING')
        THROW 50409, N'Nhiệm vụ đang có một đề xuất gia hạn chờ duyệt.', 1;

    BEGIN TRY
        BEGIN TRAN;
        INSERT INTO dbo.extension_requests (task_id, requested_by, old_due_date, proposed_due_date, reason)
        VALUES (@task_id, @user_id, @due, @proposed_date, @reason);
        SET @request_id = SCOPE_IDENTITY();
        UPDATE dbo.tasks SET accepted_at = ISNULL(accepted_at, SYSDATETIME()) WHERE task_id = @task_id;
        EXEC dbo.sp_notify @assigner, 'EXTENSION_REQUESTED', N'Có đề xuất xin gia hạn nhiệm vụ', @reason, 'EXTENSION', @request_id;
        EXEC dbo.sp_write_audit @user_id, @role_id, 'EXT_REQUEST', 'TASK', @task_id, NULL;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- A4. Giao việc (ghi đè file 02): thêm @parent_task_id để giao tiếp việc con (S36).
--     Người giao tiếp phải là người đang thực hiện việc cha; hạn việc con không sau hạn việc cha;
--     việc con mặc định kế thừa lĩnh vực và văn bản của việc cha. Giao tiếp = đã nhận việc cha.
CREATE OR ALTER PROCEDURE dbo.sp_assign_task
    @user_id         INT,
    @role_id         INT,
    @title           NVARCHAR(300),
    @description     NVARCHAR(MAX) = NULL,
    @field_id        INT,
    @assignee_id     INT,
    @due_date        DATE,
    @priority        VARCHAR(10) = 'NORMAL',
    @document_id     INT = NULL,
    @meeting_id      INT = NULL,
    @task_id         INT OUTPUT,
    @parent_task_id  INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @role_code VARCHAR(20), @my_rank TINYINT, @today DATE = CAST(SYSDATETIME() AS DATE);
    DECLARE @p_status VARCHAR(12), @p_assignee INT, @p_due DATE, @p_field INT, @p_doc INT, @p_assigner INT;
    SELECT @role_code = role_code, @my_rank = rank_no FROM dbo.fn_user_context(@user_id, @role_id);
    IF dbo.fn_has_permission(@user_id, @role_id, 'F17_TASK_ASSIGN', 'G') = 0
        THROW 50403, N'Vai trò hiện tại không được giao việc.', 1;
    IF @parent_task_id IS NOT NULL
    BEGIN
        SELECT @p_status = status, @p_assignee = assignee_id, @p_due = due_date, @p_field = field_id,
               @p_doc = document_id, @p_assigner = assigned_by
        FROM dbo.tasks WHERE task_id = @parent_task_id;
        IF @p_status IS NULL THROW 50404, N'Không tìm thấy việc cha.', 1;
        IF @p_assignee <> @user_id THROW 50403, N'Chỉ người đang thực hiện việc mới giao tiếp việc con.', 1;
        IF @p_status NOT IN ('NEW','IN_PROGRESS') THROW 50409, N'Việc cha không còn ở trạng thái thực hiện.', 1;
        IF @due_date > @p_due THROW 50400, N'Hạn việc con không được sau hạn của việc cha.', 1;
        SET @field_id = ISNULL(@field_id, @p_field);
        SET @document_id = ISNULL(@document_id, @p_doc);
    END;
    IF @role_code = 'PTP' AND @parent_task_id IS NULL
       AND NOT EXISTS (SELECT 1 FROM dbo.leader_fields WHERE user_id = @user_id AND field_id = @field_id)
        THROW 50403, N'Phó Trưởng phòng chỉ giao việc thuộc mảng phụ trách.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.role_id = ur.role_id
                   JOIN dbo.users u ON u.user_id = ur.user_id
                   WHERE ur.user_id = @assignee_id AND u.is_active = 1 AND r.rank_no > @my_rank)
        THROW 50400, N'Chỉ giao việc cho cán bộ cấp dưới đang hoạt động.', 1;
    IF @due_date IS NULL OR @due_date < @today
        THROW 50400, N'Hạn xử lý phải từ hôm nay trở đi.', 1;
    IF LEN(LTRIM(RTRIM(ISNULL(@title, N'')))) = 0
        THROW 50400, N'Tên nhiệm vụ không được để trống.', 1;

    BEGIN TRY
        BEGIN TRAN;
        INSERT INTO dbo.tasks (title, description, field_id, document_id, meeting_id, parent_task_id, assigned_by, assignee_id,
                               priority, start_date, due_date, original_due_date)
        VALUES (@title, @description, @field_id, @document_id, @meeting_id, @parent_task_id, @user_id, @assignee_id,
                @priority, @today, @due_date, @due_date);
        SET @task_id = SCOPE_IDENTITY();
        INSERT INTO dbo.task_updates (task_id, updated_by, old_status, new_status, progress_percent, note, event_code)
        VALUES (@task_id, @user_id, NULL, 'NEW', 0,
                CASE WHEN @parent_task_id IS NULL THEN N'Giao việc' ELSE N'Giao tiếp từ việc cấp trên' END,
                CASE WHEN @parent_task_id IS NULL THEN 'ASSIGN' ELSE 'SUBTASK' END);
        EXEC dbo.sp_notify @assignee_id, 'TASK_ASSIGNED', N'Bạn được giao nhiệm vụ mới', @title, 'TASK', @task_id;
        IF @parent_task_id IS NOT NULL
        BEGIN
            -- giao tiếp xuống = đã nhận việc cha
            IF @p_status = 'NEW'
                UPDATE dbo.tasks SET status = 'IN_PROGRESS', accepted_at = ISNULL(accepted_at, SYSDATETIME()),
                                     updated_at = SYSDATETIME()
                WHERE task_id = @parent_task_id;
            DECLARE @pnote NVARCHAR(1000) = CONCAT(N'Giao tiếp việc con NV', RIGHT('000000' + CAST(@task_id AS VARCHAR(10)), 6), N': ', @title);
            DECLARE @pnew VARCHAR(12) = CASE WHEN @p_status = 'NEW' THEN 'IN_PROGRESS' ELSE @p_status END;
            EXEC dbo.sp_task_event @parent_task_id, @user_id, @p_status, @pnew, 'SUBTASK', @pnote, NULL, NULL;
        END;
        DECLARE @detail NVARCHAR(MAX) = CASE WHEN @parent_task_id IS NULL THEN NULL
              ELSE (SELECT @parent_task_id AS parent_task_id FOR JSON PATH, WITHOUT_ARRAY_WRAPPER) END;
        EXEC dbo.sp_write_audit @user_id, @role_id, 'ASSIGN', 'TASK', @task_id, @detail;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

/* =====================================================================
   PHẦN B. QUẢN TRỊ TÀI KHOẢN VÀ NHẬT KÝ
   Mật khẩu được băm bcrypt ở backend; CSDL chỉ nhận chuỗi đã băm.
   ===================================================================== */

-- Hạng cao nhất (rank nhỏ nhất) của một người: dùng để không cho sửa tài khoản cấp trên
CREATE OR ALTER FUNCTION dbo.fn_user_top_rank (@user_id INT)
RETURNS TINYINT
AS
BEGIN
    RETURN (SELECT MIN(r.rank_no) FROM dbo.user_roles ur JOIN dbo.roles r ON r.role_id = ur.role_id WHERE ur.user_id = @user_id);
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_admin_list_users
    @user_id  INT,
    @role_id  INT
AS
BEGIN
    SET NOCOUNT ON;
    IF dbo.fn_has_permission(@user_id, @role_id, 'F26_ACCOUNT_ADMIN', 'X') = 0
        THROW 50403, N'Vai trò hiện tại không được xem danh sách tài khoản.', 1;
    SELECT u.user_id, u.username, u.full_name, u.position_title, u.email, u.phone, u.is_active,
           u.is_demo_account, u.must_change_password, u.temp_password_expires_at, u.last_login_at,
           u.locked_until, u.created_at, u.password_changed_at,
           dbo.fn_user_top_rank(u.user_id) AS top_rank,
           (SELECT r.role_id, r.code, r.name, ur.is_default
            FROM dbo.user_roles ur JOIN dbo.roles r ON r.role_id = ur.role_id
            WHERE ur.user_id = u.user_id ORDER BY r.rank_no FOR JSON PATH) AS roles_json,
           (SELECT f.field_id, f.name FROM dbo.leader_fields lf JOIN dbo.fields f ON f.field_id = lf.field_id
            WHERE lf.user_id = u.user_id FOR JSON PATH) AS leader_fields_json,
           (SELECT COUNT(*) FROM dbo.tasks t WHERE t.assignee_id = u.user_id
              AND t.status IN ('NEW','IN_PROGRESS','SUBMITTED')) AS open_tasks
    FROM dbo.users u
    ORDER BY dbo.fn_user_top_rank(u.user_id), u.user_id;
    SELECT role_id, code, name, rank_no, field_id FROM dbo.roles ORDER BY rank_no, role_id;
    SELECT field_id, name FROM dbo.fields WHERE is_active = 1 ORDER BY field_id;
END;
GO

-- Kiểm tra chung trước khi quản trị một tài khoản khác
CREATE OR ALTER PROCEDURE dbo.sp_admin_check_target
    @user_id  INT,
    @role_id  INT,
    @target   INT
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @my_rank TINYINT = (SELECT rank_no FROM dbo.fn_user_context(@user_id, @role_id));
    IF dbo.fn_has_permission(@user_id, @role_id, 'F26_ACCOUNT_ADMIN', 'C') = 0
        THROW 50403, N'Vai trò hiện tại không được quản trị tài khoản.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.users WHERE user_id = @target)
        THROW 50404, N'Không tìm thấy tài khoản.', 1;
    IF @target = @user_id
        THROW 50400, N'Không tự thao tác trên tài khoản của mình (dùng Đổi mật khẩu).', 1;
    IF dbo.fn_user_top_rank(@target) <= @my_rank
        THROW 50403, N'Chỉ quản trị tài khoản của cán bộ cấp dưới.', 1;
END;
GO

-- B1. Tạo tài khoản: vai trò ghi dạng danh sách mã "5,7"; mật khẩu tạm đã băm
CREATE OR ALTER PROCEDURE dbo.sp_admin_create_user
    @user_id          INT,
    @role_id          INT,
    @username         VARCHAR(50),
    @password_hash    VARCHAR(255),
    @full_name        NVARCHAR(100),
    @position_title   NVARCHAR(150) = NULL,
    @email            VARCHAR(150) = NULL,
    @phone            VARCHAR(20) = NULL,
    @role_ids         VARCHAR(200),
    @default_role_id  INT = NULL,
    @leader_field_ids VARCHAR(200) = NULL,
    @ip_address       VARCHAR(45) = NULL,
    @new_user_id      INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @my_rank TINYINT = (SELECT rank_no FROM dbo.fn_user_context(@user_id, @role_id));
    DECLARE @hours INT = ISNULL(dbo.fn_setting_int('TEMP_PASSWORD_HOURS'), 72);
    DECLARE @roles TABLE (role_id INT PRIMARY KEY);
    DECLARE @fields TABLE (field_id INT PRIMARY KEY);
    SET @username = LOWER(LTRIM(RTRIM(@username)));
    SET @full_name = NULLIF(LTRIM(RTRIM(@full_name)), N'');
    SET @email = NULLIF(LTRIM(RTRIM(@email)), '');

    IF dbo.fn_has_permission(@user_id, @role_id, 'F26_ACCOUNT_ADMIN', 'C') = 0
        THROW 50403, N'Vai trò hiện tại không được tạo tài khoản.', 1;
    IF @username IS NULL OR LEN(@username) < 3 OR @username LIKE '%[^a-z0-9._]%'
        THROW 50400, N'Tên đăng nhập 3–50 ký tự, chỉ gồm chữ thường không dấu, số, dấu chấm, gạch dưới.', 1;
    IF EXISTS (SELECT 1 FROM dbo.users WHERE username = @username)
        THROW 50409, N'Tên đăng nhập đã tồn tại.', 1;
    IF @email IS NOT NULL AND EXISTS (SELECT 1 FROM dbo.users WHERE email = @email)
        THROW 50409, N'Email đã được dùng cho tài khoản khác.', 1;
    IF @full_name IS NULL THROW 50400, N'Phải nhập họ tên.', 1;
    IF LEN(ISNULL(@password_hash, '')) < 20 THROW 50400, N'Thiếu mật khẩu tạm.', 1;

    INSERT INTO @roles (role_id)
    SELECT DISTINCT TRY_CAST(LTRIM(RTRIM(value)) AS INT) FROM STRING_SPLIT(@role_ids, ',')
    WHERE LTRIM(RTRIM(value)) <> '' AND TRY_CAST(LTRIM(RTRIM(value)) AS INT) IS NOT NULL;
    IF NOT EXISTS (SELECT 1 FROM @roles) THROW 50400, N'Phải chọn ít nhất 1 vai trò.', 1;
    IF EXISTS (SELECT 1 FROM @roles x LEFT JOIN dbo.roles r ON r.role_id = x.role_id WHERE r.role_id IS NULL)
        THROW 50400, N'Vai trò không hợp lệ.', 1;
    IF EXISTS (SELECT 1 FROM @roles x JOIN dbo.roles r ON r.role_id = x.role_id WHERE r.rank_no <= @my_rank)
        THROW 50403, N'Chỉ cấp vai trò thấp hơn vai trò của mình.', 1;
    IF @default_role_id IS NULL SELECT TOP (1) @default_role_id = x.role_id FROM @roles x JOIN dbo.roles r ON r.role_id = x.role_id ORDER BY r.rank_no;
    IF NOT EXISTS (SELECT 1 FROM @roles WHERE role_id = @default_role_id)
        THROW 50400, N'Vai trò mặc định phải nằm trong các vai trò được cấp.', 1;
    INSERT INTO @fields (field_id)
    SELECT DISTINCT TRY_CAST(LTRIM(RTRIM(value)) AS INT) FROM STRING_SPLIT(ISNULL(@leader_field_ids, ''), ',')
    WHERE LTRIM(RTRIM(value)) <> '' AND TRY_CAST(LTRIM(RTRIM(value)) AS INT) IS NOT NULL;
    IF EXISTS (SELECT 1 FROM @fields x LEFT JOIN dbo.fields f ON f.field_id = x.field_id WHERE f.field_id IS NULL)
        THROW 50400, N'Lĩnh vực phụ trách không hợp lệ.', 1;

    BEGIN TRY
        BEGIN TRAN;
        INSERT INTO dbo.users (username, password_hash, full_name, position_title, email, phone,
                               is_active, is_demo_account, must_change_password, temp_password_expires_at)
        VALUES (@username, @password_hash, @full_name, NULLIF(LTRIM(RTRIM(@position_title)), N''), @email,
                NULLIF(LTRIM(RTRIM(@phone)), ''), 1, 0, 1, DATEADD(HOUR, @hours, SYSDATETIME()));
        SET @new_user_id = SCOPE_IDENTITY();
        INSERT INTO dbo.user_roles (user_id, role_id, is_default, granted_by)
        SELECT @new_user_id, role_id, CASE WHEN role_id = @default_role_id THEN 1 ELSE 0 END, @user_id FROM @roles;
        INSERT INTO dbo.leader_fields (user_id, field_id) SELECT @new_user_id, field_id FROM @fields;
        DECLARE @detail NVARCHAR(MAX) = (SELECT @username AS username, @role_ids AS role_ids FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'ACCOUNT_CREATE', 'USER', @new_user_id, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- B1. Sửa thông tin hồ sơ (không đổi tên đăng nhập, không bớt vai trò để giữ lịch sử phiên)
CREATE OR ALTER PROCEDURE dbo.sp_admin_update_user
    @user_id          INT,
    @role_id          INT,
    @target_user_id   INT,
    @full_name        NVARCHAR(100),
    @position_title   NVARCHAR(150) = NULL,
    @email            VARCHAR(150) = NULL,
    @phone            VARCHAR(20) = NULL,
    @leader_field_ids VARCHAR(200) = NULL,     -- NULL = giữ nguyên; '' = bỏ hết
    @ip_address       VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    EXEC dbo.sp_admin_check_target @user_id, @role_id, @target_user_id;
    SET @full_name = NULLIF(LTRIM(RTRIM(@full_name)), N'');
    SET @email = NULLIF(LTRIM(RTRIM(@email)), '');
    IF @full_name IS NULL THROW 50400, N'Phải nhập họ tên.', 1;
    IF @email IS NOT NULL AND EXISTS (SELECT 1 FROM dbo.users WHERE email = @email AND user_id <> @target_user_id)
        THROW 50409, N'Email đã được dùng cho tài khoản khác.', 1;
    BEGIN TRY
        BEGIN TRAN;
        UPDATE dbo.users SET full_name = @full_name, position_title = NULLIF(LTRIM(RTRIM(@position_title)), N''),
               email = @email, phone = NULLIF(LTRIM(RTRIM(@phone)), ''), updated_at = SYSDATETIME()
        WHERE user_id = @target_user_id;
        IF @leader_field_ids IS NOT NULL
        BEGIN
            DELETE FROM dbo.leader_fields WHERE user_id = @target_user_id;
            INSERT INTO dbo.leader_fields (user_id, field_id)
            SELECT DISTINCT @target_user_id, f.field_id
            FROM STRING_SPLIT(@leader_field_ids, ',') s
            JOIN dbo.fields f ON f.field_id = TRY_CAST(NULLIF(LTRIM(RTRIM(s.value)), '') AS INT);
        END;
        EXEC dbo.sp_write_audit @user_id, @role_id, 'ACCOUNT_UPDATE', 'USER', @target_user_id, NULL, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- B1. Cấp lại mật khẩu tạm: mật khẩu cũ và mọi phiên của người đó hết hiệu lực ngay
CREATE OR ALTER PROCEDURE dbo.sp_admin_reset_password
    @user_id         INT,
    @role_id         INT,
    @target_user_id  INT,
    @password_hash   VARCHAR(255),
    @ip_address      VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @hours INT = ISNULL(dbo.fn_setting_int('TEMP_PASSWORD_HOURS'), 72);
    EXEC dbo.sp_admin_check_target @user_id, @role_id, @target_user_id;
    IF LEN(ISNULL(@password_hash, '')) < 20 THROW 50400, N'Thiếu mật khẩu tạm.', 1;
    BEGIN TRY
        BEGIN TRAN;
        UPDATE dbo.users
        SET password_hash = @password_hash, must_change_password = 1,
            temp_password_expires_at = DATEADD(HOUR, @hours, SYSDATETIME()),
            failed_login_count = 0, locked_until = NULL, updated_at = SYSDATETIME()
        WHERE user_id = @target_user_id;
        UPDATE dbo.user_sessions SET revoked_at = SYSDATETIME() WHERE user_id = @target_user_id AND revoked_at IS NULL;
        EXEC dbo.sp_write_audit @user_id, @role_id, 'PASSWORD_RESET', 'USER', @target_user_id, NULL, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- B1. Khóa / mở khóa tài khoản (khóa phải có lý do; khóa thì đăng xuất mọi phiên)
CREATE OR ALTER PROCEDURE dbo.sp_admin_set_user_active
    @user_id         INT,
    @role_id         INT,
    @target_user_id  INT,
    @is_active       BIT,
    @reason          NVARCHAR(300) = NULL,
    @ip_address      VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    EXEC dbo.sp_admin_check_target @user_id, @role_id, @target_user_id;
    SET @reason = NULLIF(LTRIM(RTRIM(@reason)), N'');
    IF @is_active = 0 AND @reason IS NULL THROW 50400, N'Khóa tài khoản phải ghi lý do.', 1;
    IF EXISTS (SELECT 1 FROM dbo.users WHERE user_id = @target_user_id AND is_active = @is_active)
        THROW 50409, N'Tài khoản đã ở trạng thái này.', 1;
    BEGIN TRY
        BEGIN TRAN;
        UPDATE dbo.users SET is_active = @is_active, failed_login_count = 0, locked_until = NULL, updated_at = SYSDATETIME()
        WHERE user_id = @target_user_id;
        IF @is_active = 0
            UPDATE dbo.user_sessions SET revoked_at = SYSDATETIME() WHERE user_id = @target_user_id AND revoked_at IS NULL;
        DECLARE @act VARCHAR(20) = CASE WHEN @is_active = 1 THEN 'ACCOUNT_UNLOCK' ELSE 'ACCOUNT_LOCK' END;
        DECLARE @detail NVARCHAR(MAX) = (SELECT @reason AS reason FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, @act, 'USER', @target_user_id, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- B2. Tự đổi mật khẩu (backend đã kiểm mật khẩu cũ bằng bcrypt). Giữ phiên hiện tại, thu hồi phiên khác.
CREATE OR ALTER PROCEDURE dbo.sp_change_password
    @user_id        INT,
    @role_id        INT,
    @session_id     UNIQUEIDENTIFIER,
    @password_hash  VARCHAR(255),
    @ip_address     VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.users WHERE user_id = @user_id AND is_active = 1)
        THROW 50403, N'Tài khoản không hoạt động.', 1;
    IF LEN(ISNULL(@password_hash, '')) < 20 THROW 50400, N'Thiếu mật khẩu mới.', 1;
    BEGIN TRY
        BEGIN TRAN;
        UPDATE dbo.users
        SET password_hash = @password_hash, must_change_password = 0, temp_password_expires_at = NULL,
            password_changed_at = SYSDATETIME(), updated_at = SYSDATETIME()
        WHERE user_id = @user_id;
        UPDATE dbo.user_sessions SET revoked_at = SYSDATETIME()
        WHERE user_id = @user_id AND revoked_at IS NULL AND session_id <> @session_id;
        EXEC dbo.sp_write_audit @user_id, @role_id, 'PASSWORD_CHANGE', 'USER', @user_id, NULL, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- B3. Tra cứu nhật ký thao tác (ma trận dòng 25: PCT, TP). Cột total_rows = tổng số dòng khớp bộ lọc.
CREATE OR ALTER PROCEDURE dbo.sp_search_audit_logs
    @user_id      INT,
    @role_id      INT,
    @from_date    DATE = NULL,
    @to_date      DATE = NULL,
    @actor_id     INT = NULL,
    @action       VARCHAR(20) = NULL,
    @entity_type  VARCHAR(12) = NULL,
    @entity_id    INT = NULL,
    @keyword      NVARCHAR(100) = NULL,
    @page         INT = 1,
    @page_size    INT = 50
AS
BEGIN
    SET NOCOUNT ON;
    IF dbo.fn_has_permission(@user_id, @role_id, 'F25_AUDIT_LOG', 'X') = 0
        THROW 50403, N'Vai trò hiện tại không được xem nhật ký thao tác.', 1;
    IF @page IS NULL OR @page < 1 SET @page = 1;
    IF @page_size IS NULL OR @page_size < 1 OR @page_size > 200 SET @page_size = 50;
    SET @keyword = NULLIF(LTRIM(RTRIM(@keyword)), N'');

    SELECT l.log_id, l.created_at, l.user_id, u.full_name AS actor_name, u.username,
           r.name AS actor_role, l.action, l.entity_type, l.entity_id, l.detail, l.ip_address,
           COUNT(*) OVER () AS total_rows
    FROM dbo.audit_logs l
    LEFT JOIN dbo.users u ON u.user_id = l.user_id
    LEFT JOIN dbo.roles r ON r.role_id = l.active_role_id
    WHERE (@from_date IS NULL OR l.created_at >= @from_date)
      AND (@to_date IS NULL OR l.created_at < DATEADD(DAY, 1, @to_date))
      AND (@actor_id IS NULL OR l.user_id = @actor_id)
      AND (@action IS NULL OR l.action = @action)
      AND (@entity_type IS NULL OR l.entity_type = @entity_type)
      AND (@entity_id IS NULL OR l.entity_id = @entity_id)
      AND (@keyword IS NULL OR l.detail LIKE CONCAT(N'%', @keyword, N'%') OR u.full_name LIKE CONCAT(N'%', @keyword, N'%'))
    ORDER BY l.created_at DESC, l.log_id DESC
    OFFSET (@page - 1) * @page_size ROWS FETCH NEXT @page_size ROWS ONLY;
END;
GO

/* =====================================================================
   PHẦN C. NỘI DUNG DỰ THẢO SOẠN THEO MẪU NĐ 30
   ===================================================================== */
-- Lưu nội dung có cấu trúc của dự thảo (chỉ người soạn, khi dự thảo còn ở Dự thảo / Bị trả lại)
CREATE OR ALTER PROCEDURE dbo.sp_save_draft_content
    @user_id        INT,
    @role_id        INT,
    @document_id    INT,
    @template_code  VARCHAR(10),
    @content_json   NVARCHAR(MAX),
    @ip_address     VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @dir CHAR(3), @status VARCHAR(20), @creator INT;
    SELECT @dir = direction, @status = status, @creator = created_by FROM dbo.documents WHERE document_id = @document_id;
    IF @dir IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.fn_visible_documents(@user_id, @role_id) WHERE document_id = @document_id)
        THROW 50404, N'Không tìm thấy dự thảo.', 1;
    IF dbo.fn_has_permission(@user_id, @role_id, 'F13_DRAFT_CREATE', 'S') = 0 OR @creator <> @user_id
        THROW 50403, N'Chỉ người soạn mới sửa nội dung dự thảo.', 1;
    IF @dir <> 'OUT' OR @status NOT IN ('DRAFT','RETURNED')
        THROW 50409, N'Chỉ sửa nội dung khi văn bản còn là dự thảo hoặc bị trả lại.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.document_types WHERE code = @template_code)
        THROW 50400, N'Mẫu văn bản không hợp lệ.', 1;
    IF ISJSON(@content_json) <> 1 THROW 50400, N'Nội dung dự thảo không hợp lệ.', 1;
    BEGIN TRY
        BEGIN TRAN;
        MERGE dbo.document_drafts AS t
        USING (SELECT @document_id AS document_id) s ON t.document_id = s.document_id
        WHEN MATCHED THEN UPDATE SET template_code = @template_code, content_json = @content_json,
                                     updated_by = @user_id, updated_at = SYSDATETIME()
        WHEN NOT MATCHED THEN INSERT (document_id, template_code, content_json, updated_by)
                              VALUES (@document_id, @template_code, @content_json, @user_id);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'UPDATE', 'DOCUMENT', @document_id, N'{"event":"DRAFT_CONTENT"}', @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_get_draft_content
    @user_id      INT,
    @role_id      INT,
    @document_id  INT
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.fn_visible_documents(@user_id, @role_id) v
                   JOIN dbo.documents d ON d.document_id = v.document_id
                   WHERE v.document_id = @document_id AND d.direction = 'OUT')
        THROW 50404, N'Không tìm thấy dự thảo.', 1;
    SELECT d.document_id, d.summary, d.status, d.symbol, d.issued_date, d.created_by, d.field_id,
           t.code AS doc_type_code, dd.template_code, dd.content_json, dd.updated_at, u.full_name AS updated_by_name,
           CAST(CASE WHEN d.created_by = @user_id AND d.status IN ('DRAFT','RETURNED')
                      AND dbo.fn_has_permission(@user_id, @role_id, 'F13_DRAFT_CREATE', 'S') = 1
                     THEN 1 ELSE 0 END AS BIT) AS can_edit
    FROM dbo.documents d
    JOIN dbo.document_types t ON t.doc_type_id = d.doc_type_id
    LEFT JOIN dbo.document_drafts dd ON dd.document_id = d.document_id
    LEFT JOIN dbo.users u ON u.user_id = dd.updated_by
    WHERE d.document_id = @document_id;
END;
GO

/* =====================================================================
   PHẦN D. GỬI VĂN BẢN XUỐNG CẤP DƯỚI (để biết / xử lý / giao việc)
   - Lãnh đạo (PCT, TP, PTP) soạn xong (hoặc nhận văn bản đến) chọn người nhận cấp dưới và mục đích.
   - PCT được soạn dự thảo (bổ sung quyền F13 S), để soạn thông báo / kết luận rồi gửi xuống.
   - Người được gửi xem được văn bản kể cả khi văn bản đi chưa phát hành (sửa fn_visible_documents của file 08).
   ===================================================================== */
IF NOT EXISTS (SELECT 1 FROM dbo.role_permissions rp JOIN dbo.roles r ON r.role_id = rp.role_id
               JOIN dbo.app_functions f ON f.function_id = rp.function_id
               WHERE r.code = 'PCT' AND f.code = 'F13_DRAFT_CREATE' AND rp.action = 'S')
    INSERT INTO dbo.role_permissions (role_id, function_id, action, scope, requires_delegation, note)
    SELECT r.role_id, f.function_id, 'S', 'ALL', 0, N'Bổ sung: PCT soạn thông báo, kết luận để gửi xuống cấp dưới'
    FROM dbo.roles r CROSS JOIN dbo.app_functions f WHERE r.code = 'PCT' AND f.code = 'F13_DRAFT_CREATE';
GO

-- Văn bản người dùng được thấy: như file 08, thêm: văn bản đi CHƯA phát hành vẫn hiện với người được gửi
-- (lượt xử lý / để biết) hoặc được giao việc kèm văn bản đó.
CREATE OR ALTER FUNCTION dbo.fn_visible_documents (@user_id INT, @role_id INT)
RETURNS TABLE
AS
RETURN
    SELECT d.document_id,
           CAST(CASE
                    WHEN d.security_level = 'NORMAL' THEN 1
                    WHEN c.role_code IN ('PCT','TP') THEN 1
                    WHEN rel.full_basis = 1 THEN 1
                    WHEN c.role_code = 'PTP' AND dl.can_conf = 1 THEN 1
                    ELSE 0
                END AS BIT) AS can_download,
           ISNULL(rel.is_related, 0) AS is_related
    FROM dbo.documents d
    CROSS JOIN dbo.fn_user_context(@user_id, @role_id) c
    CROSS JOIN (SELECT MAX(CAST(can_view_confidential AS INT)) AS can_conf
                FROM dbo.fn_active_delegations(@user_id, SYSDATETIME())) dl
    OUTER APPLY (
        SELECT 1 AS is_related,
               CASE WHEN d.created_by = @user_id
                      OR EXISTS (SELECT 1 FROM dbo.document_access_grants g
                                 WHERE g.document_id = d.document_id AND g.user_id = @user_id AND g.can_download = 1
                                   AND (g.expires_at IS NULL OR g.expires_at > SYSDATETIME()))
                      OR EXISTS (SELECT 1 FROM dbo.document_handlings h
                                 WHERE h.document_id = d.document_id AND h.to_user_id = @user_id AND h.status <> 'RECALLED')
                      OR EXISTS (SELECT 1 FROM dbo.approval_requests a
                                 WHERE a.document_id = d.document_id AND a.approver_id = @user_id)
                      OR EXISTS (SELECT 1 FROM dbo.tasks t
                                 WHERE t.document_id = d.document_id AND t.assignee_id = @user_id)
                      OR EXISTS (SELECT 1 FROM dbo.document_recipients r
                                 WHERE r.document_id = d.document_id AND r.user_id = @user_id)
                    THEN 1 ELSE 0 END AS full_basis
        WHERE d.created_by = @user_id
           OR EXISTS (SELECT 1 FROM dbo.document_access_grants g
                      WHERE g.document_id = d.document_id AND g.user_id = @user_id
                        AND (g.expires_at IS NULL OR g.expires_at > SYSDATETIME()))
           OR EXISTS (SELECT 1 FROM dbo.document_handlings h
                      WHERE h.document_id = d.document_id AND h.to_user_id = @user_id AND h.status <> 'RECALLED')
           OR EXISTS (SELECT 1 FROM dbo.approval_requests a
                      WHERE a.document_id = d.document_id AND a.approver_id = @user_id)
           OR EXISTS (SELECT 1 FROM dbo.tasks t
                      WHERE t.document_id = d.document_id AND t.assignee_id = @user_id)
           OR EXISTS (SELECT 1 FROM dbo.document_recipients r
                      WHERE r.document_id = d.document_id AND r.user_id = @user_id)
    ) rel
    WHERE
        (d.direction <> 'OUT' OR d.status = 'ISSUED'
             OR d.created_by = @user_id
             OR c.role_code = 'CV_NV'
             OR EXISTS (
                 SELECT 1 FROM dbo.approval_requests pending
                 WHERE pending.document_id = d.document_id AND pending.status = 'PENDING'
                   AND (pending.approver_id = @user_id OR EXISTS (
                       SELECT 1 FROM dbo.fn_active_delegations(@user_id, SYSDATETIME()) delegation
                       WHERE delegation.from_user_id = pending.approver_id AND delegation.can_sign = 1)))
             -- bổ sung: được gửi xuống / được giao việc kèm văn bản
             OR EXISTS (SELECT 1 FROM dbo.document_handlings h2
                        WHERE h2.document_id = d.document_id AND h2.to_user_id = @user_id AND h2.status <> 'RECALLED')
             OR EXISTS (SELECT 1 FROM dbo.tasks t2
                        WHERE t2.document_id = d.document_id AND t2.assignee_id = @user_id))
        AND (
            (d.security_level = 'NORMAL'
                AND (c.role_level = 'LEADER' OR c.role_code = 'CV_NV'
                     OR d.field_id = c.field_id OR rel.is_related = 1))
            OR
            (d.security_level <> 'NORMAL'
                AND (c.role_code IN ('PCT','TP') OR rel.is_related = 1
                     OR (c.role_code = 'PTP' AND dl.can_conf = 1)))
        );
GO

-- Gửi văn bản xuống nhiều người cấp dưới. @purpose: INFO (để biết) | HANDLE (xử lý) | TASK (giao việc).
-- Trả về 1 dòng cho mỗi người nhận (handling_id hoặc task_id).
CREATE OR ALTER PROCEDURE dbo.sp_send_document_down
    @user_id       INT,
    @role_id       INT,
    @document_id   INT,
    @to_user_ids   VARCHAR(400),
    @purpose       VARCHAR(10),
    @instruction   NVARCHAR(1000) = NULL,
    @due_date      DATE = NULL,
    @task_title    NVARCHAR(300) = NULL,
    @ip_address    VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @role_code VARCHAR(20), @my_rank TINYINT, @today DATE = CAST(SYSDATETIME() AS DATE);
    DECLARE @dir CHAR(3), @status VARCHAR(20), @field INT, @summary NVARCHAR(500), @symbol NVARCHAR(60), @sec VARCHAR(12);
    DECLARE @to TABLE (user_id INT PRIMARY KEY);
    DECLARE @out TABLE (to_user_id INT, handling_id INT NULL, task_id INT NULL);
    SELECT @role_code = role_code, @my_rank = rank_no FROM dbo.fn_user_context(@user_id, @role_id);
    SELECT @dir = direction, @status = status, @field = field_id, @summary = summary, @symbol = symbol, @sec = security_level
    FROM dbo.documents WHERE document_id = @document_id;
    SET @purpose = UPPER(LTRIM(RTRIM(@purpose)));
    SET @instruction = NULLIF(LTRIM(RTRIM(@instruction)), N'');
    SET @task_title = NULLIF(LTRIM(RTRIM(@task_title)), N'');

    IF @dir IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.fn_visible_documents(@user_id, @role_id) WHERE document_id = @document_id)
        THROW 50404, N'Không tìm thấy văn bản.', 1;
    IF @purpose NOT IN ('INFO','HANDLE','TASK')
        THROW 50400, N'Mục đích gửi không hợp lệ (Để biết, Xử lý, Giao việc).', 1;
    IF @purpose = 'TASK' AND dbo.fn_has_permission(@user_id, @role_id, 'F17_TASK_ASSIGN', 'G') = 0
        THROW 50403, N'Vai trò hiện tại không được giao việc.', 1;
    IF @purpose <> 'TASK' AND dbo.fn_has_permission(@user_id, @role_id, 'F12_DIRECT_DOCUMENT', 'G') = 0
        THROW 50403, N'Vai trò hiện tại không được chuyển văn bản xuống cấp dưới.', 1;
    IF @role_code = 'PTP' AND NOT EXISTS (SELECT 1 FROM dbo.leader_fields WHERE user_id = @user_id AND field_id = @field)
        THROW 50403, N'Phó Trưởng phòng chỉ gửi văn bản thuộc mảng phụ trách.', 1;
    IF @dir = 'IN' AND @status = 'RECEIVED'
        THROW 50409, N'Văn bản đến chưa vào sổ, chưa gửi xử lý được.', 1;
    IF @status IN ('COMPLETED','CANCELLED')
        THROW 50409, N'Văn bản đã hoàn thành hoặc đã hủy.', 1;
    IF @purpose IN ('HANDLE','TASK') AND (@due_date IS NULL OR @due_date < @today)
        THROW 50400, N'Xử lý / giao việc phải có hạn từ hôm nay trở đi.', 1;

    INSERT INTO @to (user_id)
    SELECT DISTINCT TRY_CAST(LTRIM(RTRIM(value)) AS INT) FROM STRING_SPLIT(@to_user_ids, ',')
    WHERE LTRIM(RTRIM(value)) <> '' AND TRY_CAST(LTRIM(RTRIM(value)) AS INT) IS NOT NULL;
    IF NOT EXISTS (SELECT 1 FROM @to) THROW 50400, N'Chọn ít nhất 1 người nhận.', 1;
    IF EXISTS (SELECT 1 FROM @to x WHERE x.user_id = @user_id OR NOT EXISTS (
                   SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.role_id = ur.role_id
                   JOIN dbo.users u ON u.user_id = ur.user_id
                   WHERE ur.user_id = x.user_id AND u.is_active = 1 AND r.rank_no > @my_rank))
        THROW 50400, N'Chỉ gửi cho cán bộ cấp dưới đang hoạt động.', 1;

    BEGIN TRY
        BEGIN TRAN;
        -- văn bản đến: lượt chỉ đạo đang chờ tôi coi như đã xử lý
        IF @dir = 'IN'
            UPDATE dbo.document_handlings SET status = 'DONE', done_at = SYSDATETIME()
            WHERE document_id = @document_id AND to_user_id = @user_id AND status = 'PENDING' AND handling_type = 'DIRECTION';

        DECLARE @rid INT, @hid INT, @tid INT;
        DECLARE @title NVARCHAR(300) = LEFT(ISNULL(@task_title, CONCAT(N'Triển khai: ', @summary)), 300);
        DECLARE @ntitle NVARCHAR(200) = CASE @purpose WHEN 'INFO' THEN N'Bạn nhận một văn bản để biết'
                                                     ELSE N'Bạn được giao xử lý một văn bản' END;
        DECLARE @msg NVARCHAR(1000) = LEFT(CONCAT(ISNULL(@symbol, N'Văn bản'), N' – ', @summary,
                                       CASE WHEN @instruction IS NULL THEN N'' ELSE CONCAT(N' | ', @instruction) END), 1000);
        DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT user_id FROM @to;
        OPEN c; FETCH NEXT FROM c INTO @rid;
        WHILE @@FETCH_STATUS = 0
        BEGIN
            SET @hid = NULL; SET @tid = NULL;
            IF @purpose = 'TASK'
            BEGIN
                DECLARE @desc NVARCHAR(MAX) = ISNULL(@instruction, @summary);
                EXEC dbo.sp_assign_task @user_id = @user_id, @role_id = @role_id, @title = @title, @description = @desc,
                     @field_id = @field, @assignee_id = @rid, @due_date = @due_date, @document_id = @document_id,
                     @task_id = @tid OUTPUT;
            END
            ELSE
            BEGIN
                INSERT INTO dbo.document_handlings (document_id, from_user_id, to_user_id, handling_type, instruction, due_date)
                VALUES (@document_id, @user_id, @rid, CASE WHEN @purpose = 'INFO' THEN 'INFO' ELSE 'MAIN' END, @instruction,
                        CASE WHEN @purpose = 'HANDLE' THEN @due_date END);
                SET @hid = SCOPE_IDENTITY();
                EXEC dbo.sp_notify @rid, 'DOC_HANDLING', @ntitle, @msg, 'DOCUMENT', @document_id;
            END;
            IF @sec <> 'NORMAL' AND NOT EXISTS (SELECT 1 FROM dbo.document_access_grants WHERE document_id = @document_id AND user_id = @rid)
                INSERT INTO dbo.document_access_grants (document_id, user_id, granted_by) VALUES (@document_id, @rid, @user_id);
            INSERT INTO @out VALUES (@rid, @hid, @tid);
            FETCH NEXT FROM c INTO @rid;
        END;
        CLOSE c; DEALLOCATE c;

        IF @dir = 'IN' AND @purpose = 'HANDLE' AND @status IN ('REGISTERED','WAIT_DIRECTION')
            UPDATE dbo.documents SET status = 'PROCESSING', due_date = ISNULL(@due_date, due_date),
                   updated_by = @user_id, updated_at = SYSDATETIME()
            WHERE document_id = @document_id;

        DECLARE @detail NVARCHAR(MAX) = (SELECT 'SEND_DOWN' AS event, @purpose AS purpose, @to_user_ids AS to_user_ids
                                         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'DIRECT', 'DOCUMENT', @document_id, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
    SELECT o.to_user_id, u.full_name AS to_name, o.handling_id, o.task_id FROM @out o JOIN dbo.users u ON u.user_id = o.to_user_id;
END;
GO

-- Danh sách đã gửi của một văn bản (lượt xử lý / để biết / việc giao kèm), cho người xem được văn bản
CREATE OR ALTER PROCEDURE dbo.sp_list_document_sends
    @user_id      INT,
    @role_id      INT,
    @document_id  INT
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.fn_visible_documents(@user_id, @role_id) WHERE document_id = @document_id)
        THROW 50404, N'Không tìm thấy văn bản.', 1;
    SELECT 'HANDLING' AS kind, h.handling_id AS ref_id, h.handling_type AS type, uf.full_name AS from_name,
           ut.full_name AS to_name, h.instruction, h.due_date, h.status, h.started_at, h.done_at, h.result_note, h.created_at,
           NULL AS task_code
    FROM dbo.document_handlings h
    JOIN dbo.users uf ON uf.user_id = h.from_user_id
    JOIN dbo.users ut ON ut.user_id = h.to_user_id
    WHERE h.document_id = @document_id AND h.handling_type IN ('MAIN','COORDINATE','INFO')
    UNION ALL
    SELECT 'TASK', t.task_id, 'TASK', uf.full_name, ut.full_name, t.description, t.due_date, t.status, t.accepted_at,
           t.completed_at, t.result_note, t.created_at, t.task_code
    FROM dbo.tasks t
    JOIN dbo.users uf ON uf.user_id = t.assigned_by
    JOIN dbo.users ut ON ut.user_id = t.assignee_id
    WHERE t.document_id = @document_id
    ORDER BY created_at DESC;
END;
GO

-- Làm mới các hàm/thủ tục phụ thuộc fn_task_deadline / fn_visible_tasks
DECLARE @mod sysname;
DECLARE c CURSOR LOCAL FAST_FORWARD FOR
    SELECT DISTINCT QUOTENAME(OBJECT_SCHEMA_NAME(d.referencing_id)) + '.' + QUOTENAME(OBJECT_NAME(d.referencing_id))
    FROM sys.sql_expression_dependencies d
    JOIN sys.objects o ON o.object_id = d.referencing_id
    WHERE d.referenced_id IN (OBJECT_ID('dbo.fn_task_deadline'), OBJECT_ID('dbo.fn_visible_tasks'), OBJECT_ID('dbo.fn_visible_documents'))
      AND o.type IN ('IF','TF','FN','V');
OPEN c; FETCH NEXT FROM c INTO @mod;
WHILE @@FETCH_STATUS = 0
BEGIN
    BEGIN TRY EXEC sys.sp_refreshsqlmodule @mod; END TRY BEGIN CATCH PRINT CONCAT(N'Bỏ qua làm mới ', @mod); END CATCH;
    FETCH NEXT FROM c INTO @mod;
END;
CLOSE c; DEALLOCATE c;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.schema_migrations WHERE version = '16_bo_sung_tinh_nang')
    INSERT INTO dbo.schema_migrations (version, description)
    VALUES ('16_bo_sung_tinh_nang', N'Vòng đời nhiệm vụ (nhận/trả lại/nộp kết quả/đánh giá/lý do chậm/việc con), quản trị tài khoản, nhật ký, nội dung dự thảo NĐ 30');
GO
PRINT N'16_bo_sung_tinh_nang: OK';
GO
