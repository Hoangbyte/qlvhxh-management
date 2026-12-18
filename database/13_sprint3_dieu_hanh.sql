USE [QLVHXH];
GO
/* =====================================================================
   13_sprint3_dieu_hanh.sql – Migration Sprint 3 (Điều hành, giao ban, lịch họp)
   ---------------------------------------------------------------------
   Chạy SAU 12_sprint2_app_permissions.sql. Không xóa dữ liệu, chạy lại nhiều lần được.
   Nội dung:
     3.1  sp_reassign_task, sp_cancel_task           (chuyển / hủy việc theo quyền giao việc)
     3.2  sp_list_briefing_reports, sp_get_briefing_report, sp_finalize_briefing_report
          (danh sách, xem lại, chốt báo cáo giao ban đã lưu)
     3.3  meeting_documents, fn_visible_meetings, sp_save_meeting, sp_set_meeting_status,
          sp_respond_meeting, sp_generate_meeting_reminders   (lịch họp lãnh đạo và nhắc lịch)
     LỖI-01  document_handlings.started_at + sp_update_handling_status
          (Chờ xử lý -> Đang xử lý -> Đã xử lý cho người được giao hồ sơ)
     Sổ  sp_set_book_status (khóa / mở lại sổ văn bản)
   Sau file này chạy 14_sprint3_app_permissions.sql để cấp quyền cho tài khoản backend.
   ===================================================================== */
SET NOCOUNT ON;
GO

IF OBJECT_ID('dbo.schema_migrations','U') IS NULL OR OBJECT_ID('dbo.sp_receive_incoming','P') IS NULL
    THROW 51000, N'Chạy 05_sprint2_migration_van_ban.sql (và 08, 10, 12) trước file này.', 1;
GO

/* ---------------------------------------------------------------------
   PHẦN 1. THAY ĐỔI BẢNG
   --------------------------------------------------------------------- */
-- LỖI-01: thời điểm người được giao bấm "Đang xử lý" (status vẫn PENDING để không đổi
-- các hàm đếm hồ sơ chờ của Sprint 1), và ghi chú kết quả xử lý.
IF COL_LENGTH('dbo.document_handlings', 'started_at') IS NULL
    ALTER TABLE dbo.document_handlings ADD started_at DATETIME2(0) NULL;
IF COL_LENGTH('dbo.document_handlings', 'result_note') IS NULL
    ALTER TABLE dbo.document_handlings ADD result_note NVARCHAR(1000) NULL;
GO

-- 3.3: tài liệu họp = văn bản có sẵn trong hệ thống được gắn vào cuộc họp
IF OBJECT_ID('dbo.meeting_documents','U') IS NULL
BEGIN
    CREATE TABLE dbo.meeting_documents (
        meeting_id   INT NOT NULL,
        document_id  INT NOT NULL,
        added_by     INT NOT NULL,
        added_at     DATETIME2(0) NOT NULL CONSTRAINT DF_meeting_documents_added DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_meeting_documents PRIMARY KEY (meeting_id, document_id),
        CONSTRAINT FK_meeting_documents_meetings  FOREIGN KEY (meeting_id)  REFERENCES dbo.meetings(meeting_id),
        CONSTRAINT FK_meeting_documents_documents FOREIGN KEY (document_id) REFERENCES dbo.documents(document_id),
        CONSTRAINT FK_meeting_documents_users     FOREIGN KEY (added_by)    REFERENCES dbo.users(user_id)
    );
END;
GO

IF COL_LENGTH('dbo.meetings', 'cancel_reason') IS NULL
    ALTER TABLE dbo.meetings ADD cancel_reason NVARCHAR(500) NULL;
IF COL_LENGTH('dbo.meetings', 'conclusion') IS NULL
    ALTER TABLE dbo.meetings ADD conclusion NVARCHAR(MAX) NULL;   -- kết luận cuộc họp
GO

/* ---------------------------------------------------------------------
   PHẦN 2. 3.1 THEO DÕI NHIỆM VỤ – chuyển việc, hủy việc
   --------------------------------------------------------------------- */
-- Chuyển việc cho người khác (cùng quy tắc với giao việc sp_assign_task):
--   * cần quyền F17_TASK_ASSIGN / G; PTP chỉ trong mảng phụ trách (leader_fields)
--   * người nhận mới phải đang hoạt động và cấp thấp hơn người chuyển
--   * việc đã xong / đã hủy không chuyển được; row_ver khác -> 409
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
            @start DATE, @due DATE;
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
    IF @row_ver IS NOT NULL AND @row_ver <> @cur_ver
        THROW 50409, N'Nhiệm vụ vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;
    IF @reason IS NULL
        THROW 50400, N'Chuyển việc phải ghi lý do.', 1;
    IF @new_assignee_id = @old_assignee
        THROW 50400, N'Người nhận mới trùng người đang xử lý.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.role_id = ur.role_id
                   JOIN dbo.users u ON u.user_id = ur.user_id
                   WHERE ur.user_id = @new_assignee_id AND u.is_active = 1 AND r.rank_no > @my_rank)
        THROW 50400, N'Chỉ chuyển việc cho cán bộ cấp dưới đang hoạt động.', 1;
    IF @new_due_date IS NOT NULL AND (@new_due_date < @today OR @new_due_date < @start)
        THROW 50400, N'Hạn mới phải từ hôm nay trở đi.', 1;

    BEGIN TRY
        BEGIN TRAN;
        UPDATE dbo.tasks
        SET assignee_id = @new_assignee_id,
            due_date = ISNULL(@new_due_date, due_date),
            updated_at = SYSDATETIME()
        WHERE task_id = @task_id AND row_ver = @cur_ver;
        IF @@ROWCOUNT = 0 THROW 50409, N'Nhiệm vụ vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;

        INSERT INTO dbo.task_updates (task_id, updated_by, old_status, new_status, progress_percent, note)
        SELECT @task_id, @user_id, @status, @status, progress_percent,
               CONCAT(N'Chuyển việc: ', @reason)
        FROM dbo.tasks WHERE task_id = @task_id;

        -- việc chuyển sang người khác thì đề xuất gia hạn của người cũ không còn ý nghĩa
        UPDATE dbo.extension_requests SET status = 'CANCELLED', decision_note = N'Tự hủy do nhiệm vụ đã chuyển người xử lý'
        WHERE task_id = @task_id AND status = 'PENDING';

        EXEC dbo.sp_notify @new_assignee_id, 'TASK_ASSIGNED', N'Bạn được chuyển giao một nhiệm vụ', @title, 'TASK', @task_id;
        EXEC dbo.sp_notify @old_assignee, 'TASK_UPDATED', N'Nhiệm vụ đã được chuyển cho người khác', @title, 'TASK', @task_id;

        DECLARE @detail NVARCHAR(MAX) = (SELECT 'REASSIGN' AS event, @old_assignee AS old_assignee_id,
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

-- Hủy việc (giao nhầm / không còn cần): chỉ người có quyền giao việc, bắt buộc lý do
CREATE OR ALTER PROCEDURE dbo.sp_cancel_task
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
    DECLARE @role_code VARCHAR(20), @status VARCHAR(12), @assignee INT, @field INT, @cur_ver BINARY(8),
            @title NVARCHAR(300), @progress TINYINT;
    SELECT @role_code = role_code FROM dbo.fn_user_context(@user_id, @role_id);
    SELECT @status = status, @assignee = assignee_id, @field = field_id, @cur_ver = row_ver, @title = title,
           @progress = progress_percent
    FROM dbo.tasks WHERE task_id = @task_id;
    SET @reason = NULLIF(LTRIM(RTRIM(@reason)), N'');

    IF @status IS NULL
        THROW 50404, N'Không tìm thấy nhiệm vụ.', 1;
    IF dbo.fn_has_permission(@user_id, @role_id, 'F17_TASK_ASSIGN', 'G') = 0
        THROW 50403, N'Vai trò hiện tại không được hủy việc.', 1;
    IF @role_code = 'PTP' AND NOT EXISTS (SELECT 1 FROM dbo.leader_fields WHERE user_id = @user_id AND field_id = @field)
        THROW 50403, N'Phó Trưởng phòng chỉ hủy việc thuộc mảng phụ trách.', 1;
    IF @status IN ('DONE','CANCELLED')
        THROW 50409, N'Nhiệm vụ đã kết thúc.', 1;
    IF @row_ver IS NOT NULL AND @row_ver <> @cur_ver
        THROW 50409, N'Nhiệm vụ vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;
    IF @reason IS NULL
        THROW 50400, N'Hủy việc phải ghi lý do.', 1;

    BEGIN TRY
        BEGIN TRAN;
        UPDATE dbo.tasks SET status = 'CANCELLED', updated_at = SYSDATETIME()
        WHERE task_id = @task_id AND row_ver = @cur_ver;
        IF @@ROWCOUNT = 0 THROW 50409, N'Nhiệm vụ vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;
        INSERT INTO dbo.task_updates (task_id, updated_by, old_status, new_status, progress_percent, note)
        VALUES (@task_id, @user_id, @status, 'CANCELLED', @progress, CONCAT(N'Hủy việc: ', @reason));
        UPDATE dbo.extension_requests SET status = 'CANCELLED', decision_note = N'Tự hủy do nhiệm vụ bị hủy'
        WHERE task_id = @task_id AND status = 'PENDING';
        EXEC dbo.sp_notify @assignee, 'TASK_UPDATED', N'Nhiệm vụ đã bị hủy', @title, 'TASK', @task_id;
        DECLARE @detail NVARCHAR(MAX) = (SELECT 'CANCEL' AS event, @reason AS reason FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'UPDATE', 'TASK', @task_id, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

/* ---------------------------------------------------------------------
   PHẦN 3. 3.2 BÁO CÁO GIAO BAN ĐÃ LƯU
   --------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE dbo.sp_list_briefing_reports
    @user_id  INT,
    @role_id  INT
AS
BEGIN
    SET NOCOUNT ON;
    IF dbo.fn_has_permission(@user_id, @role_id, 'F21_BRIEFING_REPORT', 'X') = 0
       AND dbo.fn_has_permission(@user_id, @role_id, 'F21_BRIEFING_REPORT', 'S') = 0
        THROW 50403, N'Vai trò hiện tại không xem được báo cáo giao ban.', 1;
    SELECT r.report_id, r.title, r.period_from, r.period_to, r.field_id, f.name AS field_name,
           r.status, r.created_by, u.full_name AS created_by_name, r.created_at, r.finalized_at
    FROM dbo.briefing_reports r
    JOIN dbo.users u ON u.user_id = r.created_by
    LEFT JOIN dbo.fields f ON f.field_id = r.field_id
    ORDER BY r.created_at DESC, r.report_id DESC;
END;
GO

-- Trả 2 bảng: (1) thông tin báo cáo, (2) các dòng số liệu đã chốt (dòng tổng lĩnh vực + dòng theo người)
CREATE OR ALTER PROCEDURE dbo.sp_get_briefing_report
    @user_id    INT,
    @role_id    INT,
    @report_id  INT
AS
BEGIN
    SET NOCOUNT ON;
    IF dbo.fn_has_permission(@user_id, @role_id, 'F21_BRIEFING_REPORT', 'X') = 0
       AND dbo.fn_has_permission(@user_id, @role_id, 'F21_BRIEFING_REPORT', 'S') = 0
        THROW 50403, N'Vai trò hiện tại không xem được báo cáo giao ban.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.briefing_reports WHERE report_id = @report_id)
        THROW 50404, N'Không tìm thấy báo cáo giao ban.', 1;

    SELECT r.report_id, r.title, r.period_from, r.period_to, r.field_id, f.name AS field_name,
           r.status, r.note, r.created_by, u.full_name AS created_by_name, r.created_at, r.finalized_at
    FROM dbo.briefing_reports r
    JOIN dbo.users u ON u.user_id = r.created_by
    LEFT JOIN dbo.fields f ON f.field_id = r.field_id
    WHERE r.report_id = @report_id;

    SELECT l.line_id, l.field_id, f.name AS field_name, l.assignee_id, ua.full_name AS assignee_name,
           l.tasks_total, l.tasks_done_on_time, l.tasks_done_late, l.tasks_in_progress, l.tasks_overdue,
           l.pending_approvals, l.docs_in, l.docs_out
    FROM dbo.briefing_report_lines l
    JOIN dbo.fields f ON f.field_id = l.field_id
    LEFT JOIN dbo.users ua ON ua.user_id = l.assignee_id
    WHERE l.report_id = @report_id
    ORDER BY l.field_id, CASE WHEN l.assignee_id IS NULL THEN 0 ELSE 1 END, ua.full_name;
END;
GO

-- Chốt (FINAL) báo cáo đang ở DRAFT, có thể bổ sung nhận xét. Chỉ người có F21 / S (Trưởng phòng).
CREATE OR ALTER PROCEDURE dbo.sp_finalize_briefing_report
    @user_id     INT,
    @role_id     INT,
    @report_id   INT,
    @note        NVARCHAR(MAX) = NULL,
    @ip_address  VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @status VARCHAR(10);
    IF dbo.fn_has_permission(@user_id, @role_id, 'F21_BRIEFING_REPORT', 'S') = 0
        THROW 50403, N'Chỉ Trưởng phòng được chốt báo cáo giao ban.', 1;
    SELECT @status = status FROM dbo.briefing_reports WHERE report_id = @report_id;
    IF @status IS NULL THROW 50404, N'Không tìm thấy báo cáo giao ban.', 1;
    IF @status = 'FINAL' THROW 50409, N'Báo cáo đã được chốt trước đó.', 1;
    BEGIN TRY
        BEGIN TRAN;
        UPDATE dbo.briefing_reports
        SET status = 'FINAL', finalized_at = SYSDATETIME(),
            note = COALESCE(NULLIF(LTRIM(RTRIM(@note)), N''), note)
        WHERE report_id = @report_id AND status = 'DRAFT';
        IF @@ROWCOUNT = 0 THROW 50409, N'Báo cáo đã được chốt trước đó.', 1;
        EXEC dbo.sp_write_audit @user_id, @role_id, 'REPORT', 'REPORT', @report_id, N'{"event":"FINALIZE"}', @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

/* ---------------------------------------------------------------------
   PHẦN 4. 3.3 LỊCH HỌP LÃNH ĐẠO
   Quyền (ma trận F22_MEETING): PCT X/G, TP S/C, PTP S/C -> xem mọi cuộc họp;
   chuyên viên X (RELATED) -> chỉ cuộc họp mình được mời. Tạo / sửa / hủy: cần S hoặc C.
   --------------------------------------------------------------------- */
CREATE OR ALTER FUNCTION dbo.fn_visible_meetings (@user_id INT, @role_id INT)
RETURNS TABLE
AS
RETURN
    SELECT m.meeting_id,
           CAST(CASE WHEN dbo.fn_has_permission(@user_id, @role_id, 'F22_MEETING', 'S') = 1
                       OR dbo.fn_has_permission(@user_id, @role_id, 'F22_MEETING', 'C') = 1
                     THEN 1 ELSE 0 END AS BIT) AS can_edit,
           CAST(CASE WHEN EXISTS (SELECT 1 FROM dbo.meeting_participants p
                                  WHERE p.meeting_id = m.meeting_id AND p.user_id = @user_id)
                     THEN 1 ELSE 0 END AS BIT) AS is_participant
    FROM dbo.meetings m
    CROSS JOIN dbo.fn_user_context(@user_id, @role_id) c
    WHERE (c.role_level = 'LEADER'
           AND (dbo.fn_has_permission(@user_id, @role_id, 'F22_MEETING', 'X') = 1
                OR dbo.fn_has_permission(@user_id, @role_id, 'F22_MEETING', 'S') = 1
                OR dbo.fn_has_permission(@user_id, @role_id, 'F22_MEETING', 'C') = 1))
       OR m.created_by = @user_id
       OR EXISTS (SELECT 1 FROM dbo.meeting_participants p WHERE p.meeting_id = m.meeting_id AND p.user_id = @user_id);
GO

-- Tạo (@meeting_id NULL) hoặc sửa cuộc họp.
--   @participants: JSON [{"user_id":2,"role":"CHAIR"}, {"user_id":5}] (role mặc định MEMBER)
--   @document_ids: JSON [1, 6]  (văn bản làm tài liệu họp; người lập phải xem được văn bản)
--   Người chủ trì tự động có trong thành phần với vai trò CHAIR.
--   Chặn trùng lịch: người chủ trì đã có cuộc họp khác (chưa hủy) giao thời gian -> 409.
CREATE OR ALTER PROCEDURE dbo.sp_save_meeting
    @user_id                INT,
    @role_id                INT,
    @meeting_id             INT = NULL,
    @title                  NVARCHAR(300),
    @content                NVARCHAR(MAX) = NULL,
    @location               NVARCHAR(200) = NULL,
    @start_at               DATETIME2(0),
    @end_at                 DATETIME2(0),
    @chaired_by             INT,
    @remind_before_minutes  INT = 30,
    @participants           NVARCHAR(MAX) = NULL,
    @document_ids           NVARCHAR(MAX) = NULL,
    @ip_address             VARCHAR(45) = NULL,
    @saved_meeting_id       INT = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @is_new BIT = CASE WHEN @meeting_id IS NULL THEN 1 ELSE 0 END, @old_status VARCHAR(10);
    SET @title = NULLIF(LTRIM(RTRIM(@title)), N'');

    IF dbo.fn_has_permission(@user_id, @role_id, 'F22_MEETING', 'S') = 0
       AND dbo.fn_has_permission(@user_id, @role_id, 'F22_MEETING', 'C') = 0
        THROW 50403, N'Chỉ Trưởng phòng / Phó Trưởng phòng được lập và sửa lịch họp.', 1;
    IF @is_new = 0
    BEGIN
        SELECT @old_status = status FROM dbo.meetings WHERE meeting_id = @meeting_id;
        IF @old_status IS NULL THROW 50404, N'Không tìm thấy cuộc họp.', 1;
        IF @old_status <> 'SCHEDULED' THROW 50409, N'Cuộc họp đã kết thúc hoặc đã hủy, không sửa được.', 1;
    END;
    IF @title IS NULL THROW 50400, N'Tên cuộc họp không được để trống.', 1;
    IF @start_at IS NULL OR @end_at IS NULL OR @end_at <= @start_at
        THROW 50400, N'Thời gian kết thúc phải sau thời gian bắt đầu.', 1;
    IF @is_new = 1 AND @start_at < DATEADD(MINUTE, -5, SYSDATETIME())
        THROW 50400, N'Không lập lịch họp trong quá khứ.', 1;
    IF ISNULL(@remind_before_minutes, -1) < 0 OR @remind_before_minutes > 10080
        THROW 50400, N'Thời gian nhắc trước phải từ 0 đến 10080 phút (7 ngày).', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.users WHERE user_id = @chaired_by AND is_active = 1)
        THROW 50400, N'Người chủ trì không hợp lệ.', 1;
    IF @participants IS NOT NULL AND ISJSON(@participants) = 0
        THROW 50400, N'Danh sách thành phần không hợp lệ.', 1;
    IF @document_ids IS NOT NULL AND ISJSON(@document_ids) = 0
        THROW 50400, N'Danh sách tài liệu không hợp lệ.', 1;

    DECLARE @p TABLE (user_id INT PRIMARY KEY, participant_role VARCHAR(10));
    INSERT INTO @p (user_id, participant_role)
    SELECT j.user_id, MAX(UPPER(ISNULL(j.role, 'MEMBER')))
    FROM OPENJSON(ISNULL(@participants, N'[]')) WITH (user_id INT '$.user_id', role VARCHAR(10) '$.role') j
    WHERE j.user_id IS NOT NULL
    GROUP BY j.user_id;
    DELETE FROM @p WHERE user_id = @chaired_by;
    INSERT INTO @p (user_id, participant_role) VALUES (@chaired_by, 'CHAIR');
    UPDATE @p SET participant_role = 'MEMBER' WHERE participant_role = 'CHAIR' AND user_id <> @chaired_by;

    IF EXISTS (SELECT 1 FROM @p WHERE participant_role NOT IN ('CHAIR','MEMBER','SECRETARY','GUEST'))
        THROW 50400, N'Vai trò trong cuộc họp không hợp lệ (CHAIR, MEMBER, SECRETARY, GUEST).', 1;
    IF EXISTS (SELECT 1 FROM @p p LEFT JOIN dbo.users u ON u.user_id = p.user_id AND u.is_active = 1 WHERE u.user_id IS NULL)
        THROW 50400, N'Có thành phần dự họp không tồn tại hoặc đã ngừng hoạt động.', 1;

    DECLARE @d TABLE (document_id INT PRIMARY KEY);
    INSERT INTO @d (document_id)
    SELECT DISTINCT TRY_CAST(j.value AS INT) FROM OPENJSON(ISNULL(@document_ids, N'[]')) j
    WHERE TRY_CAST(j.value AS INT) IS NOT NULL;
    IF EXISTS (SELECT 1 FROM @d x WHERE NOT EXISTS (SELECT 1 FROM dbo.fn_visible_documents(@user_id, @role_id) v
                                                   WHERE v.document_id = x.document_id))
        THROW 50404, N'Có tài liệu không tồn tại hoặc bạn không có quyền xem.', 1;

    IF EXISTS (SELECT 1 FROM dbo.meetings m
               WHERE m.status = 'SCHEDULED' AND m.meeting_id <> ISNULL(@meeting_id, -1)
                 AND m.chaired_by = @chaired_by
                 AND m.start_at < @end_at AND m.end_at > @start_at)
        THROW 50409, N'Người chủ trì đã có cuộc họp khác trùng thời gian.', 1;

    DECLARE @new_people TABLE (user_id INT PRIMARY KEY);

    BEGIN TRY
        BEGIN TRAN;
        IF @is_new = 1
        BEGIN
            INSERT INTO dbo.meetings (title, content, location, start_at, end_at, chaired_by, created_by, status, remind_before_minutes)
            VALUES (@title, NULLIF(LTRIM(RTRIM(@content)), N''), NULLIF(LTRIM(RTRIM(@location)), N''),
                    @start_at, @end_at, @chaired_by, @user_id, 'SCHEDULED', @remind_before_minutes);
            SET @meeting_id = SCOPE_IDENTITY();
        END
        ELSE
            UPDATE dbo.meetings
            SET title = @title, content = NULLIF(LTRIM(RTRIM(@content)), N''), location = NULLIF(LTRIM(RTRIM(@location)), N''),
                start_at = @start_at, end_at = @end_at, chaired_by = @chaired_by,
                remind_before_minutes = @remind_before_minutes, updated_at = SYSDATETIME()
            WHERE meeting_id = @meeting_id;

        INSERT INTO @new_people (user_id)
        SELECT p.user_id FROM @p p
        WHERE NOT EXISTS (SELECT 1 FROM dbo.meeting_participants mp WHERE mp.meeting_id = @meeting_id AND mp.user_id = p.user_id);

        DELETE mp FROM dbo.meeting_participants mp
        WHERE mp.meeting_id = @meeting_id AND NOT EXISTS (SELECT 1 FROM @p p WHERE p.user_id = mp.user_id);
        UPDATE mp SET participant_role = p.participant_role
        FROM dbo.meeting_participants mp JOIN @p p ON p.user_id = mp.user_id
        WHERE mp.meeting_id = @meeting_id;
        INSERT INTO dbo.meeting_participants (meeting_id, user_id, participant_role, attendance)
        SELECT @meeting_id, p.user_id, p.participant_role,
               CASE WHEN p.user_id = @user_id THEN 'ACCEPTED' ELSE 'INVITED' END
        FROM @p p WHERE p.user_id IN (SELECT user_id FROM @new_people);

        DELETE md FROM dbo.meeting_documents md
        WHERE md.meeting_id = @meeting_id AND NOT EXISTS (SELECT 1 FROM @d x WHERE x.document_id = md.document_id);
        INSERT INTO dbo.meeting_documents (meeting_id, document_id, added_by)
        SELECT @meeting_id, x.document_id, @user_id FROM @d x
        WHERE NOT EXISTS (SELECT 1 FROM dbo.meeting_documents md WHERE md.meeting_id = @meeting_id AND md.document_id = x.document_id);

        -- mời người mới; khi sửa thì báo người cũ là lịch đã thay đổi
        DECLARE @msg NVARCHAR(1000) = CONCAT(@title, N' – ', FORMAT(@start_at, 'HH:mm dd/MM/yyyy'),
                                             CASE WHEN @location IS NULL THEN N'' ELSE CONCAT(N', ', @location) END);
        DECLARE @uid INT;
        DECLARE c CURSOR LOCAL FAST_FORWARD FOR
            SELECT p.user_id FROM @p p WHERE p.user_id <> @user_id;
        OPEN c; FETCH NEXT FROM c INTO @uid;
        WHILE @@FETCH_STATUS = 0
        BEGIN
            IF EXISTS (SELECT 1 FROM @new_people n WHERE n.user_id = @uid)
                EXEC dbo.sp_notify @uid, 'MEETING_INVITED', N'Bạn được mời dự họp', @msg, 'MEETING', @meeting_id;
            ELSE
                EXEC dbo.sp_notify @uid, 'MEETING_INVITED', N'Lịch họp đã thay đổi', @msg, 'MEETING', @meeting_id;
            FETCH NEXT FROM c INTO @uid;
        END;
        CLOSE c; DEALLOCATE c;

        DECLARE @detail NVARCHAR(MAX) = (SELECT @title AS title, @start_at AS start_at, @end_at AS end_at,
                                                (SELECT COUNT(*) FROM @p) AS participants
                                         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        IF @is_new = 1
            EXEC dbo.sp_write_audit @user_id, @role_id, 'CREATE', 'MEETING', @meeting_id, @detail, @ip_address;
        ELSE
            EXEC dbo.sp_write_audit @user_id, @role_id, 'UPDATE', 'MEETING', @meeting_id, @detail, @ip_address;
        COMMIT;
        SET @saved_meeting_id = @meeting_id;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- Kết thúc (DONE, có thể ghi kết luận) hoặc hủy (CANCELLED, bắt buộc lý do) cuộc họp
CREATE OR ALTER PROCEDURE dbo.sp_set_meeting_status
    @user_id     INT,
    @role_id     INT,
    @meeting_id  INT,
    @status      VARCHAR(10),
    @note        NVARCHAR(MAX) = NULL,
    @ip_address  VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @old VARCHAR(10), @title NVARCHAR(300);
    SET @note = NULLIF(LTRIM(RTRIM(@note)), N'');
    IF dbo.fn_has_permission(@user_id, @role_id, 'F22_MEETING', 'S') = 0
       AND dbo.fn_has_permission(@user_id, @role_id, 'F22_MEETING', 'C') = 0
        THROW 50403, N'Chỉ Trưởng phòng / Phó Trưởng phòng được cập nhật lịch họp.', 1;
    SELECT @old = status, @title = title FROM dbo.meetings WHERE meeting_id = @meeting_id;
    IF @old IS NULL THROW 50404, N'Không tìm thấy cuộc họp.', 1;
    IF @status NOT IN ('DONE','CANCELLED') THROW 50400, N'Trạng thái mới không hợp lệ (DONE hoặc CANCELLED).', 1;
    IF @old <> 'SCHEDULED' THROW 50409, N'Cuộc họp đã kết thúc hoặc đã hủy.', 1;
    IF @status = 'CANCELLED' AND @note IS NULL THROW 50400, N'Hủy cuộc họp phải ghi lý do.', 1;
    IF @status = 'DONE' AND EXISTS (SELECT 1 FROM dbo.meetings WHERE meeting_id = @meeting_id AND start_at > SYSDATETIME())
        THROW 50409, N'Cuộc họp chưa diễn ra, chưa thể ghi kết thúc.', 1;

    BEGIN TRY
        BEGIN TRAN;
        UPDATE dbo.meetings
        SET status = @status,
            cancel_reason = CASE WHEN @status = 'CANCELLED' THEN @note ELSE cancel_reason END,
            conclusion = CASE WHEN @status = 'DONE' THEN @note ELSE conclusion END,
            updated_at = SYSDATETIME()
        WHERE meeting_id = @meeting_id AND status = 'SCHEDULED';
        IF @@ROWCOUNT = 0 THROW 50409, N'Cuộc họp vừa được người khác cập nhật.', 1;
        IF @status = 'CANCELLED'
        BEGIN
            DECLARE @uid INT, @msg NVARCHAR(1000) = CONCAT(@title, N' – Lý do: ', @note);
            DECLARE c CURSOR LOCAL FAST_FORWARD FOR
                SELECT user_id FROM dbo.meeting_participants WHERE meeting_id = @meeting_id AND user_id <> @user_id;
            OPEN c; FETCH NEXT FROM c INTO @uid;
            WHILE @@FETCH_STATUS = 0
            BEGIN
                EXEC dbo.sp_notify @uid, 'MEETING_INVITED', N'Cuộc họp đã bị hủy', @msg, 'MEETING', @meeting_id;
                FETCH NEXT FROM c INTO @uid;
            END;
            CLOSE c; DEALLOCATE c;
        END;
        DECLARE @detail NVARCHAR(MAX) = (SELECT @old AS old_status, @status AS new_status, @note AS note
                                         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'UPDATE', 'MEETING', @meeting_id, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- Người được mời xác nhận tham dự / báo vắng
CREATE OR ALTER PROCEDURE dbo.sp_respond_meeting
    @user_id     INT,
    @meeting_id  INT,
    @attendance  VARCHAR(10)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @status VARCHAR(10);
    SELECT @status = status FROM dbo.meetings WHERE meeting_id = @meeting_id;
    IF @status IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.meeting_participants WHERE meeting_id = @meeting_id AND user_id = @user_id)
        THROW 50404, N'Không tìm thấy cuộc họp bạn được mời.', 1;
    IF @attendance NOT IN ('ACCEPTED','DECLINED')
        THROW 50400, N'Chỉ chọn Tham dự hoặc Báo vắng.', 1;
    IF @status <> 'SCHEDULED'
        THROW 50409, N'Cuộc họp đã kết thúc hoặc đã hủy.', 1;
    UPDATE dbo.meeting_participants SET attendance = @attendance
    WHERE meeting_id = @meeting_id AND user_id = @user_id;
END;
GO

-- Nhắc lịch: gửi MEETING_REMINDER cho thành phần dự họp khi còn <= remind_before_minutes
-- trước giờ họp. dedupe_key đảm bảo mỗi người chỉ nhận 1 lần cho mỗi cuộc họp.
CREATE OR ALTER PROCEDURE dbo.sp_generate_meeting_reminders
    @now DATETIME2(0) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF @now IS NULL SET @now = SYSDATETIME();
    INSERT INTO dbo.notifications (recipient_id, notif_type, title, message, entity_type, entity_id, dedupe_key)
    SELECT p.user_id, 'MEETING_REMINDER', N'Sắp đến giờ họp',
           CONCAT(m.title, N' – ', FORMAT(m.start_at, 'HH:mm dd/MM/yyyy'),
                  CASE WHEN m.location IS NULL THEN N'' ELSE CONCAT(N', ', m.location) END),
           'MEETING', m.meeting_id, CONCAT('MEETING_REMINDER:', m.meeting_id, ':', FORMAT(m.start_at, 'yyyyMMddHHmm'))
    FROM dbo.meetings m
    JOIN dbo.meeting_participants p ON p.meeting_id = m.meeting_id AND p.attendance <> 'DECLINED'
    WHERE m.status = 'SCHEDULED'
      AND m.start_at > @now
      AND m.start_at <= DATEADD(MINUTE, m.remind_before_minutes, @now)
      AND NOT EXISTS (SELECT 1 FROM dbo.notifications n
                      WHERE n.recipient_id = p.user_id
                        AND n.dedupe_key = CONCAT('MEETING_REMINDER:', m.meeting_id, ':', FORMAT(m.start_at, 'yyyyMMddHHmm')));
    SELECT @@ROWCOUNT AS notifications_created;
END;
GO

/* ---------------------------------------------------------------------
   PHẦN 5. LỖI-01 – CẬP NHẬT TRẠNG THÁI XỬ LÝ HỒ SƠ
   Chờ xử lý (PENDING, started_at NULL) -> Đang xử lý (PENDING, started_at có giá trị)
   -> Đã xử lý (DONE). Chỉ người được giao (to_user_id) với lượt MAIN / COORDINATE.
   Khi không còn lượt MAIN / COORDINATE nào đang chờ, văn bản đến PROCESSING -> COMPLETED.
   --------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE dbo.sp_update_handling_status
    @user_id      INT,
    @role_id      INT,
    @handling_id  INT,
    @new_status   VARCHAR(12),
    @note         NVARCHAR(1000) = NULL,
    @ip_address   VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @to INT, @from INT, @status VARCHAR(10), @type VARCHAR(12), @doc INT, @started DATETIME2(0),
            @doc_status VARCHAR(20), @title NVARCHAR(500);
    SELECT @to = h.to_user_id, @from = h.from_user_id, @status = h.status, @type = h.handling_type,
           @doc = h.document_id, @started = h.started_at, @doc_status = d.status,
           @title = CONCAT(ISNULL(d.symbol, N'Văn bản'), N' – ', d.summary)
    FROM dbo.document_handlings h JOIN dbo.documents d ON d.document_id = h.document_id
    WHERE h.handling_id = @handling_id;
    SET @note = NULLIF(LTRIM(RTRIM(@note)), N'');

    IF @to IS NULL OR @to <> @user_id
        THROW 50404, N'Không tìm thấy lượt xử lý hồ sơ của bạn.', 1;
    IF dbo.fn_has_permission(@user_id, @role_id, 'F07_PENDING_HANDLING', 'C') = 0
        THROW 50403, N'Vai trò hiện tại không được cập nhật hồ sơ chờ xử lý.', 1;
    IF @type NOT IN ('MAIN','COORDINATE')
        THROW 50400, N'Chỉ cập nhật được lượt xử lý chính hoặc phối hợp.', 1;
    IF @status <> 'PENDING'
        THROW 50409, N'Hồ sơ đã xử lý xong hoặc đã bị thu hồi.', 1;
    IF @new_status NOT IN ('IN_PROGRESS','DONE')
        THROW 50400, N'Trạng thái mới không hợp lệ (Đang xử lý hoặc Đã xử lý).', 1;
    IF @new_status = 'IN_PROGRESS' AND @started IS NOT NULL
        THROW 50409, N'Hồ sơ đã ở trạng thái Đang xử lý.', 1;
    IF @new_status = 'DONE' AND @type = 'MAIN' AND @note IS NULL
        THROW 50400, N'Hoàn thành xử lý chính phải ghi kết quả xử lý.', 1;

    BEGIN TRY
        BEGIN TRAN;
        IF @new_status = 'IN_PROGRESS'
            UPDATE dbo.document_handlings SET started_at = SYSDATETIME(), result_note = ISNULL(@note, result_note)
            WHERE handling_id = @handling_id AND status = 'PENDING' AND started_at IS NULL;
        ELSE
            UPDATE dbo.document_handlings
            SET status = 'DONE', done_at = SYSDATETIME(), started_at = ISNULL(started_at, SYSDATETIME()),
                result_note = @note
            WHERE handling_id = @handling_id AND status = 'PENDING';
        IF @@ROWCOUNT = 0 THROW 50409, N'Hồ sơ vừa được cập nhật, vui lòng tải lại.', 1;

        IF @new_status = 'DONE'
        BEGIN
            EXEC dbo.sp_notify @from, 'DOC_HANDLING', N'Hồ sơ đã được xử lý xong', @title, 'DOCUMENT', @doc;
            IF @doc_status = 'PROCESSING'
               AND NOT EXISTS (SELECT 1 FROM dbo.document_handlings
                               WHERE document_id = @doc AND status = 'PENDING' AND handling_type IN ('MAIN','COORDINATE'))
                UPDATE dbo.documents SET status = 'COMPLETED', updated_by = @user_id, updated_at = SYSDATETIME()
                WHERE document_id = @doc AND status = 'PROCESSING';
        END;
        DECLARE @detail NVARCHAR(MAX) = (SELECT 'HANDLING' AS event, @handling_id AS handling_id,
                                                @new_status AS new_status, @note AS note
                                         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'UPDATE', 'DOCUMENT', @doc, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

/* ---------------------------------------------------------------------
   PHẦN 6. KHÓA / MỞ LẠI SỔ VĂN BẢN
   Khóa: Trưởng phòng hoặc Văn thư (F09 / C). Mở lại sổ đã khóa: chỉ Trưởng phòng.
   Sổ đã khóa thì sp_register_incoming / sp_assign_outgoing_number báo lỗi 400 (2.1.2).
   --------------------------------------------------------------------- */
CREATE OR ALTER PROCEDURE dbo.sp_set_book_status
    @user_id     INT,
    @role_id     INT,
    @book_id     INT,
    @is_active   BIT,
    @reason      NVARCHAR(500) = NULL,
    @ip_address  VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @role_code VARCHAR(20), @old BIT;
    SELECT @role_code = role_code FROM dbo.fn_user_context(@user_id, @role_id);
    SELECT @old = is_active FROM dbo.document_books WHERE book_id = @book_id;
    SET @reason = NULLIF(LTRIM(RTRIM(@reason)), N'');
    IF @old IS NULL THROW 50404, N'Không tìm thấy sổ văn bản.', 1;
    IF dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'C') = 0
        THROW 50403, N'Chỉ Văn thư hoặc Trưởng phòng được khóa sổ.', 1;
    IF @is_active = 1 AND ISNULL(@role_code, '') <> 'TP'
        THROW 50403, N'Chỉ Trưởng phòng được mở lại sổ đã khóa.', 1;
    IF @old = @is_active
        THROW 50409, N'Sổ đã ở trạng thái này.', 1;
    IF @reason IS NULL THROW 50400, N'Khóa / mở sổ phải ghi lý do.', 1;
    BEGIN TRY
        BEGIN TRAN;
        UPDATE dbo.document_books SET is_active = @is_active WHERE book_id = @book_id AND is_active = @old;
        IF @@ROWCOUNT = 0 THROW 50409, N'Sổ vừa được người khác cập nhật.', 1;
        DECLARE @detail NVARCHAR(MAX) = (SELECT 'BOOK_STATUS' AS event, @is_active AS is_active, @reason AS reason
                                         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'UPDATE', 'BOOK', @book_id, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.schema_migrations WHERE version = '13_sprint3_dieu_hanh')
    INSERT INTO dbo.schema_migrations (version, description)
    VALUES ('13_sprint3_dieu_hanh', N'Sprint 3: chuyển/hủy việc, báo cáo giao ban đã lưu, lịch họp, trạng thái xử lý hồ sơ, khóa sổ');
GO
PRINT N'13_sprint3_dieu_hanh: OK';
GO
