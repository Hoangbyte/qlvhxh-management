USE [QLVHXH];
GO
/* =====================================================================
   19_tests_bo_sung_disposable_only.sql – Kiểm thử SQL cho file 16, 18
   CHỈ chạy trên CSDL dựng lại được, SAU 18_demo_snapshot.sql. Các thủ tục dùng XACT_ABORT ON nên
   không bọc ca kiểm thử trong giao dịch được; thay vào đó đầu mỗi ca gọi sp_reset_demo_data để đưa
   dữ liệu về bản chụp mẫu (cũng là cách kiểm thử chính chức năng Khôi phục dữ liệu mẫu).
   Xem tab Messages: mọi dòng phải là PASS.
   Dữ liệu mẫu dùng: NV4 (PTP giao CV Giáo dục, Mới giao), NV10 (TP giao CV DTTG, Mới giao),
   NV1 (TP giao CV Y tế, đang làm 40%), NV2 (TP giao CV Y tế, quá hạn), NV14 (PCT giao TP).
   ===================================================================== */
SET NOCOUNT ON;
GO

/* ------------------------- A. VÒNG ĐỜI NHIỆM VỤ ------------------------- */
PRINT N'T01 – CV Giáo dục nhận việc NV4 -> Đang làm, ghi thời điểm nhận, PTP nhận thông báo';
EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;   -- làm sạch: về dữ liệu mẫu
BEGIN TRY
    DECLARE @n0 INT = (SELECT COUNT(*) FROM dbo.notifications WHERE recipient_id = 3);
    EXEC dbo.sp_accept_task @user_id = 6, @role_id = 6, @task_id = 4;
    DECLARE @msg NVARCHAR(400); SELECT @msg = CONCAT(N'   ', IIF(EXISTS (SELECT 1 FROM dbo.tasks WHERE task_id = 4 AND status = 'IN_PROGRESS' AND accepted_at IS NOT NULL)
          AND (SELECT COUNT(*) FROM dbo.notifications WHERE recipient_id = 3) = @n0 + 1
          AND EXISTS (SELECT 1 FROM dbo.task_updates WHERE task_id = 4 AND event_code = 'ACCEPT'), N'PASS', N'FAIL')); PRINT @msg;
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

PRINT N'T02 – Người khác nhận việc NV4 -> 50403';
BEGIN TRY
    EXEC dbo.sp_accept_task @user_id = 5, @role_id = 5, @task_id = 4;
    PRINT N'   FAIL: không bị chặn';
END TRY
BEGIN CATCH PRINT CONCAT(N'   ', IIF(ERROR_NUMBER() = 50403, N'PASS', N'FAIL'), N' (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

PRINT N'T03 – Trả lại việc không ghi lý do -> 50400';
BEGIN TRY
    EXEC dbo.sp_return_task @user_id = 9, @role_id = 9, @task_id = 10, @reason = N'  ';
    PRINT N'   FAIL: không bị chặn';
END TRY
BEGIN CATCH PRINT CONCAT(N'   ', IIF(ERROR_NUMBER() = 50400, N'PASS', N'FAIL'), N' (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

PRINT N'T04 – Trả lại NV10 -> Bị trả lại, không còn là việc của người trả, TP được báo; giao lại -> Mới giao';
EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;   -- làm sạch: về dữ liệu mẫu
BEGIN TRY
    DECLARE @t DATE = CAST(SYSDATETIME() AS DATE);
    EXEC dbo.sp_return_task @user_id = 9, @role_id = 9, @task_id = 10, @reason = N'Không thuộc lĩnh vực DTTG';
    DECLARE @ok1 BIT = IIF(EXISTS (SELECT 1 FROM dbo.tasks WHERE task_id = 10 AND status = 'RETURNED' AND returned_by = 9)
                     AND NOT EXISTS (SELECT 1 FROM dbo.fn_visible_tasks(9, 9, @t) WHERE task_id = 10 AND is_mine = 1)
                     AND EXISTS (SELECT 1 FROM dbo.notifications WHERE recipient_id = 2 AND entity_type = 'TASK' AND entity_id = 10
                                 AND title = N'Việc bạn giao bị trả lại'), 1, 0);
    -- giao lại cho chính người đã trả -> chặn
    DECLARE @blocked BIT = 0;
    BEGIN TRY EXEC dbo.sp_reassign_task 2, 2, 10, 9, N'Giao lại'; END TRY BEGIN CATCH SET @blocked = IIF(ERROR_NUMBER() = 50400, 1, 0); END CATCH;
    EXEC dbo.sp_reassign_task @user_id = 2, @role_id = 2, @task_id = 10, @new_assignee_id = 7, @reason = N'Giao đúng CV VHXH';
    DECLARE @msg NVARCHAR(400); SELECT @msg = CONCAT(N'   ', IIF(@ok1 = 1 AND @blocked = 1
          AND EXISTS (SELECT 1 FROM dbo.tasks WHERE task_id = 10 AND status = 'NEW' AND assignee_id = 7 AND accepted_at IS NULL)
          AND EXISTS (SELECT 1 FROM dbo.task_updates WHERE task_id = 10 AND event_code = 'REASSIGN_BACK'), N'PASS', N'FAIL')); PRINT @msg;
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

PRINT N'T05 – Trả lại việc đã nhận (NV1 đang làm) -> 50409';
BEGIN TRY
    EXEC dbo.sp_return_task @user_id = 5, @role_id = 5, @task_id = 1, @reason = N'Thử';
    PRINT N'   FAIL: không bị chặn';
END TRY
BEGIN CATCH PRINT CONCAT(N'   ', IIF(ERROR_NUMBER() = 50409, N'PASS', N'FAIL'), N' (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

PRINT N'T06 – Việc quá hạn (NV2) báo tiến độ không ghi lý do chậm -> 50400; có lý do -> lưu, TP được báo';
EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;   -- làm sạch: về dữ liệu mẫu
BEGIN TRY
    DECLARE @blocked BIT = 0;
    BEGIN TRY EXEC dbo.sp_update_task_progress 5, 5, 2, 'IN_PROGRESS', 80, N'Đang tổng hợp'; END TRY
    BEGIN CATCH SET @blocked = IIF(ERROR_NUMBER() = 50400, 1, 0); END CATCH;
    EXEC dbo.sp_update_task_progress @user_id = 5, @role_id = 5, @task_id = 2, @new_status = 'IN_PROGRESS', @progress = 80,
         @note = N'Đang tổng hợp', @late_reason = N'Trạm Y tế gửi số liệu chậm; đã đôn đốc, nộp trong 2 ngày';
    DECLARE @msg NVARCHAR(400); SELECT @msg = CONCAT(N'   ', IIF(@blocked = 1
          AND EXISTS (SELECT 1 FROM dbo.task_updates WHERE task_id = 2 AND late_reason LIKE N'Trạm Y tế%')
          AND EXISTS (SELECT 1 FROM dbo.notifications WHERE recipient_id = 2 AND title = N'Việc quá hạn: có báo cáo lý do chậm'), N'PASS', N'FAIL')); PRINT @msg;
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

PRINT N'T07 – Nộp kết quả thiếu minh chứng -> 50400; đủ -> Chờ đánh giá, không còn sửa tiến độ (50409)';
EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;   -- làm sạch: về dữ liệu mẫu
BEGIN TRY
    DECLARE @b1 BIT = 0, @b2 BIT = 0;
    BEGIN TRY EXEC dbo.sp_submit_task_result 5, 5, 1, N'Đã xong kế hoạch'; END TRY
    BEGIN CATCH SET @b1 = IIF(ERROR_NUMBER() = 50400, 1, 0); END CATCH;
    EXEC dbo.sp_submit_task_result @user_id = 5, @role_id = 5, @task_id = 1, @result_note = N'Đã trình kế hoạch phòng, chống SXH',
         @reply_symbol = N'15/KH-VHXH';
    BEGIN TRY EXEC dbo.sp_update_task_progress 5, 5, 1, 'IN_PROGRESS', 50; END TRY
    BEGIN CATCH SET @b2 = IIF(ERROR_NUMBER() = 50409, 1, 0); END CATCH;
    DECLARE @msg NVARCHAR(400); SELECT @msg = CONCAT(N'   ', IIF(@b1 = 1 AND @b2 = 1
          AND EXISTS (SELECT 1 FROM dbo.tasks WHERE task_id = 1 AND status = 'SUBMITTED' AND progress_percent = 100
                      AND reply_symbol = N'15/KH-VHXH' AND completed_at IS NULL)
          AND EXISTS (SELECT 1 FROM dbo.task_results WHERE task_id = 1 AND decision = 'PENDING' AND progress_before = 40), N'PASS', N'FAIL')); PRINT @msg;
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

PRINT N'T08 – Đánh giá: người khác 50403; Chưa đạt không lý do 50400; Chưa đạt -> Đang làm 40%; nộp lại, Đạt -> Hoàn thành';
EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;   -- làm sạch: về dữ liệu mẫu
BEGIN TRY
    EXEC dbo.sp_submit_task_result 5, 5, 1, N'Lần 1', N'Bản kế hoạch trên ổ chung';
    DECLARE @b1 BIT = 0, @b2 BIT = 0;
    BEGIN TRY EXEC dbo.sp_evaluate_task_result 3, 3, 1, 'PASS'; END TRY BEGIN CATCH SET @b1 = IIF(ERROR_NUMBER() = 50403, 1, 0); END CATCH;
    BEGIN TRY EXEC dbo.sp_evaluate_task_result 2, 2, 1, 'FAIL'; END TRY BEGIN CATCH SET @b2 = IIF(ERROR_NUMBER() = 50400, 1, 0); END CATCH;
    EXEC dbo.sp_evaluate_task_result @user_id = 2, @role_id = 2, @task_id = 1, @decision = 'FAIL', @note = N'Thiếu dự toán kinh phí';
    DECLARE @ok_fail BIT = IIF(EXISTS (SELECT 1 FROM dbo.tasks WHERE task_id = 1 AND status = 'IN_PROGRESS' AND progress_percent = 40 AND submitted_at IS NULL), 1, 0);
    EXEC dbo.sp_submit_task_result 5, 5, 1, N'Lần 2: bổ sung dự toán', N'Bản kế hoạch có dự toán';
    EXEC dbo.sp_evaluate_task_result @user_id = 2, @role_id = 2, @task_id = 1, @decision = 'PASS';
    DECLARE @msg NVARCHAR(400); SELECT @msg = CONCAT(N'   ', IIF(@b1 = 1 AND @b2 = 1 AND @ok_fail = 1
          AND EXISTS (SELECT 1 FROM dbo.tasks t WHERE task_id = 1 AND status = 'DONE' AND completed_at = submitted_at)
          AND (SELECT COUNT(*) FROM dbo.task_results WHERE task_id = 1) = 2
          AND EXISTS (SELECT 1 FROM dbo.v_task_deadline WHERE task_id = 1 AND deadline_state = 'DONE' AND is_done_late = 0), N'PASS', N'FAIL')); PRINT @msg;
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

PRINT N'T09 – Việc quá hạn nộp rồi được Đạt -> Hoàn thành trễ hạn; API cũ (DONE) = nộp kết quả';
EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;   -- làm sạch: về dữ liệu mẫu
BEGIN TRY
    EXEC dbo.sp_update_task_progress @user_id = 5, @role_id = 5, @task_id = 2, @new_status = 'DONE', @progress = 100, @note = N'Đã gửi báo cáo';
    DECLARE @was_submitted BIT = IIF((SELECT status FROM dbo.tasks WHERE task_id = 2) = 'SUBMITTED', 1, 0);
    EXEC dbo.sp_evaluate_task_result 2, 2, 2, 'PASS';
    DECLARE @msg NVARCHAR(400); SELECT @msg = CONCAT(N'   ', IIF(@was_submitted = 1
          AND EXISTS (SELECT 1 FROM dbo.v_task_deadline WHERE task_id = 2 AND deadline_state = 'DONE' AND is_done_late = 1), N'PASS', N'FAIL')); PRINT @msg;
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

PRINT N'T10 – Việc con: TP giao tiếp NV14 cho CV VHXH; hạn sau việc cha 50400; không phải người làm việc cha 50403; còn việc con thì chưa nộp được (50409)';
EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;   -- làm sạch: về dữ liệu mẫu
BEGIN TRY
    DECLARE @child INT, @pdue DATE = (SELECT due_date FROM dbo.tasks WHERE task_id = 14);
    DECLARE @b1 BIT = 0, @b2 BIT = 0, @b3 BIT = 0, @x INT, @d2 DATE = DATEADD(DAY, 1, @pdue), @d1 DATE = DATEADD(DAY, -1, @pdue);
    BEGIN TRY EXEC dbo.sp_assign_task @user_id = 2, @role_id = 2, @title = N'Số liệu văn hóa', @field_id = 4, @assignee_id = 7,
                   @due_date = @d2, @task_id = @x OUTPUT, @parent_task_id = 14; END TRY
    BEGIN CATCH SET @b1 = IIF(ERROR_NUMBER() = 50400, 1, 0); END CATCH;
    BEGIN TRY EXEC dbo.sp_assign_task @user_id = 3, @role_id = 3, @title = N'Số liệu', @field_id = 2, @assignee_id = 5,
                   @due_date = @d1, @task_id = @x OUTPUT, @parent_task_id = 14; END TRY
    BEGIN CATCH SET @b2 = IIF(ERROR_NUMBER() = 50403, 1, 0); END CATCH;
    EXEC dbo.sp_assign_task @user_id = 2, @role_id = 2, @title = N'Tổng hợp số liệu văn hóa quý IV', @field_id = 4,
         @assignee_id = 7, @due_date = @d1, @task_id = @child OUTPUT, @parent_task_id = 14;
    BEGIN TRY EXEC dbo.sp_submit_task_result 2, 2, 14, N'Báo cáo quý IV', N'Báo cáo đã gửi'; END TRY
    BEGIN CATCH SET @b3 = IIF(ERROR_NUMBER() = 50409, 1, 0); END CATCH;
    DECLARE @msg NVARCHAR(400); SELECT @msg = CONCAT(N'   ', IIF(@b1 = 1 AND @b2 = 1 AND @b3 = 1
          AND EXISTS (SELECT 1 FROM dbo.tasks WHERE task_id = @child AND parent_task_id = 14 AND assigned_by = 2)
          AND EXISTS (SELECT 1 FROM dbo.task_updates WHERE task_id = 14 AND event_code = 'SUBTASK'), N'PASS', N'FAIL')); PRINT @msg;
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

PRINT N'T11 – TASK_REVIEW_REQUIRED = 0 -> nộp kết quả là Hoàn thành ngay';
EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;   -- làm sạch: về dữ liệu mẫu
BEGIN TRY
    UPDATE dbo.system_settings SET setting_value = N'0' WHERE setting_key = 'TASK_REVIEW_REQUIRED';
    EXEC dbo.sp_submit_task_result 5, 5, 1, N'Xong', N'Bản kế hoạch';
    DECLARE @msg NVARCHAR(400); SELECT @msg = CONCAT(N'   ', IIF(EXISTS (SELECT 1 FROM dbo.tasks WHERE task_id = 1 AND status = 'DONE' AND completed_at IS NOT NULL), N'PASS', N'FAIL')); PRINT @msg;
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

PRINT N'T12 – Việc đang chờ đánh giá không chuyển / xin gia hạn được (50409)';
EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;   -- làm sạch: về dữ liệu mẫu
BEGIN TRY
    EXEC dbo.sp_submit_task_result 5, 5, 1, N'Xong', N'Bản kế hoạch';
    DECLARE @b1 BIT = 0, @b2 BIT = 0, @r INT, @d DATE = DATEADD(DAY, 20, CAST(SYSDATETIME() AS DATE));
    BEGIN TRY EXEC dbo.sp_reassign_task 2, 2, 1, 7, N'Thử'; END TRY BEGIN CATCH SET @b1 = IIF(ERROR_NUMBER() = 50409, 1, 0); END CATCH;
    BEGIN TRY EXEC dbo.sp_request_extension 5, 5, 1, @d, N'Thử', @r OUTPUT; END TRY BEGIN CATCH SET @b2 = IIF(ERROR_NUMBER() = 50409, 1, 0); END CATCH;
    DECLARE @msg NVARCHAR(400); SELECT @msg = CONCAT(N'   ', IIF(@b1 = 1 AND @b2 = 1, N'PASS', N'FAIL')); PRINT @msg;
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

/* ------------------------- B. TÀI KHOẢN, NHẬT KÝ ------------------------- */
PRINT N'A01 – TP tạo tài khoản: hợp lệ -> bắt buộc đổi mật khẩu; trùng tên 50409; tên sai 50400; CV tạo 50403; cấp vai trò TP 50403';
EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;   -- làm sạch: về dữ liệu mẫu
BEGIN TRY
    DECLARE @id INT, @h VARCHAR(255) = '$2a$10$abcdefghijklmnopqrstuuvwxyzABCDEFGHIJKLMNOPQRSTUV12345';
    DECLARE @b1 BIT = 0, @b2 BIT = 0, @b3 BIT = 0, @b4 BIT = 0;
    EXEC dbo.sp_admin_create_user @user_id = 2, @role_id = 2, @username = 'cv.moi', @password_hash = @h,
         @full_name = N'Cán bộ Mới', @role_ids = '5', @new_user_id = @id OUTPUT;
    BEGIN TRY EXEC dbo.sp_admin_create_user 2, 2, 'cv.moi', @h, N'Trùng', NULL, NULL, NULL, '5', NULL, NULL, NULL, @id OUTPUT; END TRY
    BEGIN CATCH SET @b1 = IIF(ERROR_NUMBER() = 50409, 1, 0); END CATCH;
    BEGIN TRY EXEC dbo.sp_admin_create_user 2, 2, 'Cán Bộ', @h, N'Sai tên', NULL, NULL, NULL, '5', NULL, NULL, NULL, @id OUTPUT; END TRY
    BEGIN CATCH SET @b2 = IIF(ERROR_NUMBER() = 50400, 1, 0); END CATCH;
    BEGIN TRY EXEC dbo.sp_admin_create_user 5, 5, 'cv.khac', @h, N'CV tạo', NULL, NULL, NULL, '6', NULL, NULL, NULL, @id OUTPUT; END TRY
    BEGIN CATCH SET @b3 = IIF(ERROR_NUMBER() = 50403, 1, 0); END CATCH;
    BEGIN TRY EXEC dbo.sp_admin_create_user 2, 2, 'tp.hai', @h, N'TP hai', NULL, NULL, NULL, '2', NULL, NULL, NULL, @id OUTPUT; END TRY
    BEGIN CATCH SET @b4 = IIF(ERROR_NUMBER() = 50403, 1, 0); END CATCH;
    DECLARE @msg NVARCHAR(400); SELECT @msg = CONCAT(N'   ', IIF(@b1 = 1 AND @b2 = 1 AND @b3 = 1 AND @b4 = 1
          AND EXISTS (SELECT 1 FROM dbo.users u JOIN dbo.user_roles ur ON ur.user_id = u.user_id AND ur.is_default = 1 AND ur.role_id = 5
                      WHERE u.username = 'cv.moi' AND u.must_change_password = 1 AND u.temp_password_expires_at > SYSDATETIME())
          AND EXISTS (SELECT 1 FROM dbo.audit_logs WHERE action = 'ACCOUNT_CREATE'), N'PASS', N'FAIL')); PRINT @msg;
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

PRINT N'A02 – Cấp lại mật khẩu: tài khoản PCT 50403; chính mình 50400; CV Y tế -> thu hồi mọi phiên, bắt buộc đổi';
EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;   -- làm sạch: về dữ liệu mẫu
BEGIN TRY
    DECLARE @h VARCHAR(255) = '$2a$10$abcdefghijklmnopqrstuuvwxyzABCDEFGHIJKLMNOPQRSTUV12345', @b1 BIT = 0, @b2 BIT = 0;
    INSERT INTO dbo.user_sessions (user_id, active_role_id, expires_at) VALUES (5, 5, DATEADD(HOUR, 1, SYSDATETIME()));
    BEGIN TRY EXEC dbo.sp_admin_reset_password 2, 2, 1, @h; END TRY BEGIN CATCH SET @b1 = IIF(ERROR_NUMBER() = 50403, 1, 0); END CATCH;
    BEGIN TRY EXEC dbo.sp_admin_reset_password 2, 2, 2, @h; END TRY BEGIN CATCH SET @b2 = IIF(ERROR_NUMBER() = 50400, 1, 0); END CATCH;
    EXEC dbo.sp_admin_reset_password @user_id = 2, @role_id = 2, @target_user_id = 5, @password_hash = @h;
    DECLARE @msg NVARCHAR(400); SELECT @msg = CONCAT(N'   ', IIF(@b1 = 1 AND @b2 = 1
          AND NOT EXISTS (SELECT 1 FROM dbo.user_sessions WHERE user_id = 5 AND revoked_at IS NULL)
          AND EXISTS (SELECT 1 FROM dbo.users WHERE user_id = 5 AND must_change_password = 1 AND password_hash = @h), N'PASS', N'FAIL')); PRINT @msg;
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

PRINT N'A03 – Khóa tài khoản: thiếu lý do 50400; khóa CV Y tế -> mất mọi quyền; mở lại -> có quyền';
EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;   -- làm sạch: về dữ liệu mẫu
BEGIN TRY
    DECLARE @b1 BIT = 0;
    BEGIN TRY EXEC dbo.sp_admin_set_user_active 2, 2, 5, 0, NULL; END TRY BEGIN CATCH SET @b1 = IIF(ERROR_NUMBER() = 50400, 1, 0); END CATCH;
    EXEC dbo.sp_admin_set_user_active @user_id = 2, @role_id = 2, @target_user_id = 5, @is_active = 0, @reason = N'Nghỉ việc';
    DECLARE @locked_perm BIT = dbo.fn_has_permission(5, 5, 'F06_MY_TASKS', 'X');
    EXEC dbo.sp_admin_set_user_active @user_id = 2, @role_id = 2, @target_user_id = 5, @is_active = 1;
    DECLARE @msg NVARCHAR(400); SELECT @msg = CONCAT(N'   ', IIF(@b1 = 1 AND @locked_perm = 0 AND dbo.fn_has_permission(5, 5, 'F06_MY_TASKS', 'X') = 1
          AND EXISTS (SELECT 1 FROM dbo.audit_logs WHERE action = 'ACCOUNT_LOCK' AND entity_id = 5), N'PASS', N'FAIL')); PRINT @msg;
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

PRINT N'A04 – Đổi mật khẩu: giữ phiên hiện tại, thu hồi phiên khác, bỏ cờ bắt buộc đổi';
EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;   -- làm sạch: về dữ liệu mẫu
BEGIN TRY
    DECLARE @s1 UNIQUEIDENTIFIER = NEWID(), @s2 UNIQUEIDENTIFIER = NEWID();
    INSERT INTO dbo.user_sessions (session_id, user_id, active_role_id, expires_at)
    VALUES (@s1, 6, 6, DATEADD(HOUR, 1, SYSDATETIME())), (@s2, 6, 6, DATEADD(HOUR, 1, SYSDATETIME()));
    UPDATE dbo.users SET must_change_password = 1 WHERE user_id = 6;
    EXEC dbo.sp_change_password @user_id = 6, @role_id = 6, @session_id = @s1,
         @password_hash = '$2a$10$zzzzzzzzzzzzzzzzzzzzzuvwxyzABCDEFGHIJKLMNOPQRSTUV12345';
    DECLARE @msg NVARCHAR(400); SELECT @msg = CONCAT(N'   ', IIF(EXISTS (SELECT 1 FROM dbo.user_sessions WHERE session_id = @s1 AND revoked_at IS NULL)
          AND EXISTS (SELECT 1 FROM dbo.user_sessions WHERE session_id = @s2 AND revoked_at IS NOT NULL)
          AND EXISTS (SELECT 1 FROM dbo.users WHERE user_id = 6 AND must_change_password = 0 AND password_changed_at IS NOT NULL), N'PASS', N'FAIL')); PRINT @msg;
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

PRINT N'A05 – Nhật ký: CV xem 50403; TP lọc theo hành động và người làm';
EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;   -- làm sạch: về dữ liệu mẫu
BEGIN TRY
    DECLARE @b1 BIT = 0;
    BEGIN TRY EXEC dbo.sp_search_audit_logs 5, 5; END TRY BEGIN CATCH SET @b1 = IIF(ERROR_NUMBER() = 50403, 1, 0); END CATCH;
    EXEC dbo.sp_accept_task 6, 6, 4;
    DECLARE @rows TABLE (log_id BIGINT, created_at DATETIME2(0), user_id INT, actor_name NVARCHAR(100), username VARCHAR(50),
                         actor_role NVARCHAR(100), action VARCHAR(20), entity_type VARCHAR(12), entity_id INT,
                         detail NVARCHAR(MAX), ip_address VARCHAR(45), total_rows INT);
    INSERT INTO @rows EXEC dbo.sp_search_audit_logs @user_id = 2, @role_id = 2, @action = 'ACCEPT', @actor_id = 6;
    DECLARE @msg NVARCHAR(400); SELECT @msg = CONCAT(N'   ', IIF(@b1 = 1 AND (SELECT COUNT(*) FROM @rows) = 1
          AND NOT EXISTS (SELECT 1 FROM @rows WHERE action <> 'ACCEPT' OR user_id <> 6), N'PASS', N'FAIL')); PRINT @msg;
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

/* ------------------------- C. NỘI DUNG DỰ THẢO ------------------------- */
PRINT N'D01 – Lưu nội dung dự thảo NĐ 30: người soạn lưu được; người khác 50403/50404; JSON sai 50400';
EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;   -- làm sạch: về dữ liệu mẫu
BEGIN TRY
    DECLARE @doc INT, @ver INT, @b1 BIT = 0, @b2 BIT = 0;
    EXEC dbo.sp_create_draft @user_id = 5, @role_id = 5, @doc_type_id = 5, @field_id = 2,
         @summary = N'Kế hoạch phòng, chống sốt xuất huyết năm 2027', @document_id = @doc OUTPUT, @version_id = @ver OUTPUT;
    EXEC dbo.sp_save_draft_content 5, 5, @doc, 'KH', N'{"title":"Kế hoạch","body":"..."}';
    BEGIN TRY EXEC dbo.sp_save_draft_content 2, 2, @doc, 'KH', N'{"a":1}'; END TRY
    BEGIN CATCH SET @b1 = IIF(ERROR_NUMBER() IN (50403, 50404), 1, 0); END CATCH;
    BEGIN TRY EXEC dbo.sp_save_draft_content 5, 5, @doc, 'KH', N'không phải json'; END TRY
    BEGIN CATCH SET @b2 = IIF(ERROR_NUMBER() = 50400, 1, 0); END CATCH;
    DECLARE @msg NVARCHAR(400); SELECT @msg = CONCAT(N'   ', IIF(@b1 = 1 AND @b2 = 1
          AND EXISTS (SELECT 1 FROM dbo.document_drafts WHERE document_id = @doc AND template_code = 'KH' AND updated_by = 5), N'PASS', N'FAIL')); PRINT @msg;
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

PRINT N'S01 – PCT soạn thông báo rồi gửi xuống: TP xử lý (vào Hồ sơ chờ), CV Y tế để biết (xem được dự thảo), giao việc CV GD';
EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;   -- làm sạch: về dữ liệu mẫu
BEGIN TRY
    DECLARE @doc INT, @ver INT, @due DATE = DATEADD(DAY, 5, CAST(SYSDATETIME() AS DATE));
    EXEC dbo.sp_create_draft @user_id = 1, @role_id = 1, @doc_type_id = 3, @field_id = 2,
         @summary = N'Kết luận cuộc họp triển khai y tế', @document_id = @doc OUTPUT, @version_id = @ver OUTPUT;
    DECLARE @before_visible BIT = IIF(EXISTS (SELECT 1 FROM dbo.fn_visible_documents(5, 5) WHERE document_id = @doc), 1, 0);
    DECLARE @r TABLE (to_user_id INT, to_name NVARCHAR(100), handling_id INT, task_id INT);
    INSERT INTO @r EXEC dbo.sp_send_document_down 1, 1, @doc, '2', 'HANDLE', N'Triển khai trong tuần', @due;
    INSERT INTO @r EXEC dbo.sp_send_document_down 1, 1, @doc, '5', 'INFO';
    INSERT INTO @r EXEC dbo.sp_send_document_down 1, 1, @doc, '6', 'TASK', N'Tổng hợp số liệu trường học', @due;
    DECLARE @msg NVARCHAR(400); SELECT @msg = CONCAT(N'   ', IIF(@before_visible = 0
          AND EXISTS (SELECT 1 FROM dbo.fn_visible_documents(5, 5) WHERE document_id = @doc)
          AND EXISTS (SELECT 1 FROM dbo.fn_waiting_documents(2, 2) WHERE document_id = @doc)
          AND EXISTS (SELECT 1 FROM dbo.tasks WHERE document_id = @doc AND assignee_id = 6 AND assigned_by = 1)
          AND EXISTS (SELECT 1 FROM dbo.notifications WHERE recipient_id = 5 AND title = N'Bạn nhận một văn bản để biết')
          AND (SELECT COUNT(*) FROM @r) = 3, N'PASS', N'FAIL')); PRINT @msg;
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO

PRINT N'S02 – Gửi lên cấp trên 50400; chuyên viên gửi 50403; xử lý không có hạn 50400; văn bản đến chưa vào sổ 50409';
BEGIN TRY
    DECLARE @b1 INT = 0, @b2 INT = 0, @b3 INT = 0, @b4 INT = 0, @in INT;
    BEGIN TRY EXEC dbo.sp_send_document_down 2, 2, 1, '1', 'INFO'; END TRY BEGIN CATCH SET @b1 = ERROR_NUMBER(); END CATCH;
    BEGIN TRY EXEC dbo.sp_send_document_down 5, 5, 1, '6', 'INFO'; END TRY BEGIN CATCH SET @b2 = ERROR_NUMBER(); END CATCH;
    BEGIN TRY EXEC dbo.sp_send_document_down 2, 2, 1, '5', 'HANDLE'; END TRY BEGIN CATCH SET @b3 = ERROR_NUMBER(); END CATCH;
    SELECT TOP (1) @in = document_id FROM dbo.documents WHERE direction = 'IN' AND status = 'RECEIVED';
    IF @in IS NULL SET @b4 = 50409
    ELSE BEGIN TRY EXEC dbo.sp_send_document_down 2, 2, @in, '5', 'INFO'; END TRY BEGIN CATCH SET @b4 = ERROR_NUMBER(); END CATCH;
    PRINT CONCAT(N'   ', IIF(@b1 = 50400 AND @b2 = 50403 AND @b3 = 50400 AND @b4 = 50409, N'PASS', N'FAIL'),
                 N' (', @b1, N', ', @b2, N', ', @b3, N', ', @b4, N')');
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
GO

/* ------------------------- R. KHÔI PHỤC DỮ LIỆU MẪU (ghi thật) ------------------------- */
PRINT N'R01 – CV khôi phục 50403; TP khôi phục -> dữ liệu về như bản chụp, tài khoản mới tạo biến mất, số tự tăng tiếp tục đúng';
BEGIN TRY
    DECLARE @b1 BIT = 0, @id INT, @tasks_before INT = (SELECT COUNT(*) FROM demo_snapshot.tasks),
            @h VARCHAR(255) = '$2a$10$abcdefghijklmnopqrstuuvwxyzABCDEFGHIJKLMNOPQRSTUV12345';
    BEGIN TRY EXEC dbo.sp_reset_demo_data 5, 5; END TRY BEGIN CATCH SET @b1 = IIF(ERROR_NUMBER() = 50403, 1, 0); END CATCH;
    -- làm "bẩn" dữ liệu
    EXEC dbo.sp_admin_create_user 2, 2, 'tam.thoi', @h, N'Tạm thời', NULL, NULL, NULL, '5', NULL, NULL, NULL, @id OUTPUT;
    EXEC dbo.sp_accept_task 6, 6, 4;
    DECLARE @t0 DATETIME2(3) = SYSDATETIME();
    EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;
    DECLARE @ms INT = DATEDIFF(MILLISECOND, @t0, SYSDATETIME());
    DECLARE @nt INT;
    EXEC dbo.sp_assign_task @user_id = 2, @role_id = 2, @title = N'Việc sau khôi phục', @field_id = 2, @assignee_id = 5,
         @due_date = '2099-01-01', @task_id = @nt OUTPUT;
    DECLARE @msg NVARCHAR(400); SELECT @msg = CONCAT(N'   ', IIF(@b1 = 1
          AND NOT EXISTS (SELECT 1 FROM dbo.users WHERE username = 'tam.thoi')
          AND EXISTS (SELECT 1 FROM dbo.tasks WHERE task_id = 4 AND status = 'NEW' AND accepted_at IS NULL)
          AND (SELECT COUNT(*) FROM dbo.tasks) = @tasks_before + 1
          AND @nt = (SELECT MAX(task_id) FROM demo_snapshot.tasks) + 1
          AND NOT EXISTS (SELECT 1 FROM dbo.user_sessions)
          AND EXISTS (SELECT 1 FROM dbo.audit_logs WHERE action = 'DEMO_RESET')
          AND @ms < 60000, N'PASS', N'FAIL'), N' (', @ms, N' ms)'); PRINT @msg;
    EXEC dbo.sp_reset_demo_data @user_id = 2, @role_id = 2, @quiet = 1;   -- trả về dữ liệu mẫu
END TRY
BEGIN CATCH PRINT CONCAT(N'   FAIL (', ERROR_NUMBER(), N') ', ERROR_MESSAGE()); END CATCH;
GO
