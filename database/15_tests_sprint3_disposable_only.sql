/* =====================================================================
   15_tests_sprint3_disposable_only.sql – Ca kiểm thử SQL cho Sprint 3
   CHỈ chạy trên CSDL dựng lại được (01 -> 14): các ca có GHI dữ liệu thật (không rollback).
   Kết quả mong đợi ở tab Messages: dòng cuối "TỔNG KẾT: n / n PASS".
   Tài khoản (user_id = role_id): 1 PCT, 2 TP, 3 PTP (mảng Y tế, Giáo dục, KHCN), 4 CV Nội vụ (Văn thư),
   5 CV Y tế, 6 CV Giáo dục, 7 CV VHXH, 8 CV KHCN, 9 CV DTTG
   ===================================================================== */
USE QLVHXH;
GO
SET NOCOUNT ON;
GO
IF OBJECT_ID('tempdb..#kq') IS NOT NULL DROP TABLE #kq;
CREATE TABLE #kq (test_id VARCHAR(10), ok BIT);
GO
CREATE OR ALTER PROCEDURE #ket_qua @id VARCHAR(10), @ok BIT, @msg NVARCHAR(1000)
AS
BEGIN
    INSERT INTO #kq VALUES (@id, ISNULL(@ok, 0));
    PRINT CONCAT(N'   ', IIF(@ok = 1, N'PASS', N'FAIL'), N' ', @id, N' – ', @msg);
END;
GO
PRINT N'===== BẮT ĐẦU KIỂM THỬ SPRINT 3 =====';
GO

/* ---------------- 3.1 Chuyển / hủy việc ---------------- */
DECLARE @err INT;
BEGIN TRY EXEC dbo.sp_reassign_task @user_id = 2, @role_id = 2, @task_id = 4, @new_assignee_id = 5, @reason = N'  '; SET @err = 0; END TRY
BEGIN CATCH SET @err = ERROR_NUMBER(); END CATCH;
DECLARE @r_S3_01 BIT = CASE WHEN @err = 50400 THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-01', @r_S3_01, N'Chuyển việc không ghi lý do -> 50400';
GO
DECLARE @err INT;
BEGIN TRY EXEC dbo.sp_reassign_task @user_id = 5, @role_id = 5, @task_id = 4, @new_assignee_id = 6, @reason = N'thử'; SET @err = 0; END TRY
BEGIN CATCH SET @err = ERROR_NUMBER(); END CATCH;
DECLARE @r_S3_02 BIT = CASE WHEN @err = 50403 THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-02', @r_S3_02, N'Chuyên viên chuyển việc -> 50403';
GO
DECLARE @err INT;
BEGIN TRY EXEC dbo.sp_reassign_task @user_id = 2, @role_id = 2, @task_id = 4, @new_assignee_id = 1, @reason = N'thử'; SET @err = 0; END TRY
BEGIN CATCH SET @err = ERROR_NUMBER(); END CATCH;
DECLARE @r_S3_03 BIT = CASE WHEN @err = 50400 THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-03', @r_S3_03, N'Chuyển việc cho cấp trên (PCT) -> 50400';
GO
DECLARE @err INT;   -- task 5 thuộc lĩnh vực VHXH, ngoài mảng của PTP
BEGIN TRY EXEC dbo.sp_reassign_task @user_id = 3, @role_id = 3, @task_id = 5, @new_assignee_id = 9, @reason = N'thử'; SET @err = 0; END TRY
BEGIN CATCH SET @err = ERROR_NUMBER(); END CATCH;
DECLARE @r_S3_04 BIT = CASE WHEN @err = 50403 THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-04', @r_S3_04, N'PTP chuyển việc ngoài mảng phụ trách -> 50403';
GO
DECLARE @err INT;
BEGIN TRY EXEC dbo.sp_reassign_task @user_id = 2, @role_id = 2, @task_id = 4, @new_assignee_id = 5,
              @reason = N'Thử ghi đè', @row_ver = 0x0000000000000001; SET @err = 0; END TRY
BEGIN CATCH SET @err = ERROR_NUMBER(); END CATCH;
DECLARE @r_S3_05 BIT = CASE WHEN @err = 50409 THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-05', @r_S3_05, N'Chuyển việc với row_ver cũ -> 50409';
GO
DECLARE @n0 INT = (SELECT COUNT(*) FROM dbo.notifications WHERE recipient_id = 5 AND entity_type = 'TASK' AND entity_id = 4);
DECLARE @u0 INT = (SELECT COUNT(*) FROM dbo.task_updates WHERE task_id = 4);
EXEC dbo.sp_reassign_task @user_id = 3, @role_id = 3, @task_id = 4, @new_assignee_id = 5,
     @reason = N'CV Giáo dục đi tập huấn', @new_due_date = NULL;
DECLARE @ok BIT = CASE WHEN (SELECT assignee_id FROM dbo.tasks WHERE task_id = 4) = 5
                        AND (SELECT COUNT(*) FROM dbo.notifications WHERE recipient_id = 5 AND entity_type = 'TASK' AND entity_id = 4) = @n0 + 1
                        AND (SELECT COUNT(*) FROM dbo.task_updates WHERE task_id = 4) = @u0 + 1
                        AND EXISTS (SELECT 1 FROM dbo.audit_logs WHERE action = 'ASSIGN' AND entity_type = 'TASK' AND entity_id = 4
                                    AND detail LIKE N'%REASSIGN%')
                       THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-06', @ok, N'PTP chuyển việc trong mảng: đổi người xử lý, báo người nhận, ghi lịch sử và nhật ký';
GO
DECLARE @err INT;
EXEC dbo.sp_cancel_task @user_id = 2, @role_id = 2, @task_id = 10, @reason = N'Giao trùng với kế hoạch xã';
BEGIN TRY EXEC dbo.sp_cancel_task @user_id = 2, @role_id = 2, @task_id = 10, @reason = N'lần 2'; SET @err = 0; END TRY
BEGIN CATCH SET @err = ERROR_NUMBER(); END CATCH;
DECLARE @ok BIT = CASE WHEN (SELECT status FROM dbo.tasks WHERE task_id = 10) = 'CANCELLED' AND @err = 50409 THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-07', @ok, N'Hủy việc có lý do -> CANCELLED; hủy lần 2 -> 50409';
GO

/* ---------------- 3.2 Giao ban ---------------- */
DECLARE @from DATE = DATEADD(DAY, -30, CAST(SYSDATETIME() AS DATE)), @to DATE = CAST(SYSDATETIME() AS DATE);
-- sp_briefing_summary trả 3 bảng nên kiểm tra trực tiếp trên hàm nó dùng (fn_briefing_by_field / fn_briefing_task_flags)
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @ok BIT = CASE
    WHEN NOT EXISTS (SELECT 1 FROM dbo.fn_briefing_by_field(@from, @to, @today)
                     WHERE tasks_total <> tasks_done_on_time + tasks_done_late + tasks_in_progress + tasks_overdue)
     AND (SELECT SUM(tasks_total) FROM dbo.fn_briefing_by_field(@from, @to, @today))
         = (SELECT COUNT(*) FROM dbo.fn_briefing_task_flags(@from, @to, @today))
     AND NOT EXISTS (SELECT 1 FROM dbo.fn_briefing_task_flags(@from, @to, @today)
                     WHERE done_on_time + done_late + in_progress + overdue <> 1)
     AND (SELECT SUM(tasks_total) FROM dbo.fn_briefing_by_field(@from, @to, @today)) > 0
    THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-08', @ok, N'Số liệu giao ban đối chiếu được: tổng = hoàn thành đúng hạn + trễ + đang làm + quá hạn; dòng TỔNG = cộng các lĩnh vực';
GO
DECLARE @err INT, @rid INT, @from DATE = DATEADD(DAY, -30, CAST(SYSDATETIME() AS DATE)), @to DATE = CAST(SYSDATETIME() AS DATE);
BEGIN TRY EXEC dbo.sp_list_briefing_reports @user_id = 5, @role_id = 5; SET @err = 0; END TRY
BEGIN CATCH SET @err = ERROR_NUMBER(); END CATCH;
EXEC dbo.sp_create_briefing_report @user_id = 2, @role_id = 2, @title = N'Giao ban kiểm thử', @from = @from, @to = @to,
     @report_id = @rid OUTPUT;
DECLARE @lines INT = (SELECT COUNT(*) FROM dbo.briefing_report_lines WHERE report_id = @rid AND assignee_id IS NULL);
DECLARE @ok BIT = CASE WHEN @err = 50403 AND @lines = (SELECT COUNT(*) FROM dbo.fields WHERE is_active = 1)
                        AND (SELECT status FROM dbo.briefing_reports WHERE report_id = @rid) = 'DRAFT' THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-09', @ok, N'Chuyên viên không xem báo cáo giao ban (50403); TP lưu bản nháp có đủ dòng theo lĩnh vực';
DECLARE @e1 INT, @e2 INT;
BEGIN TRY EXEC dbo.sp_finalize_briefing_report @user_id = 1, @role_id = 1, @report_id = @rid; SET @e1 = 0; END TRY
BEGIN CATCH SET @e1 = ERROR_NUMBER(); END CATCH;
EXEC dbo.sp_finalize_briefing_report @user_id = 2, @role_id = 2, @report_id = @rid, @note = N'Đề nghị CV Y tế khắc phục việc quá hạn';
BEGIN TRY EXEC dbo.sp_finalize_briefing_report @user_id = 2, @role_id = 2, @report_id = @rid; SET @e2 = 0; END TRY
BEGIN CATCH SET @e2 = ERROR_NUMBER(); END CATCH;
SET @ok = CASE WHEN @e1 = 50403 AND @e2 = 50409
                AND (SELECT status FROM dbo.briefing_reports WHERE report_id = @rid) = 'FINAL' THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-10', @ok, N'PCT không chốt được (50403); TP chốt -> FINAL; chốt lần 2 -> 50409';
GO

/* ---------------- 3.3 Lịch họp ---------------- */
DECLARE @err INT, @s DATETIME2(0) = DATEADD(DAY, 5, CAST(CAST(SYSDATETIME() AS DATE) AS DATETIME2(0)));
SET @s = DATEADD(HOUR, 9, @s);
DECLARE @e DATETIME2(0) = DATEADD(HOUR, 1, @s);
BEGIN TRY EXEC dbo.sp_save_meeting @user_id = 5, @role_id = 5, @title = N'Thử', @start_at = @s, @end_at = @e, @chaired_by = 2; SET @err = 0; END TRY
BEGIN CATCH SET @err = ERROR_NUMBER(); END CATCH;
DECLARE @r_S3_11 BIT = CASE WHEN @err = 50403 THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-11', @r_S3_11, N'Chuyên viên lập lịch họp -> 50403';
GO
DECLARE @mid INT, @s DATETIME2(0) = DATEADD(HOUR, 9, DATEADD(DAY, 5, CAST(CAST(SYSDATETIME() AS DATE) AS DATETIME2(0))));
DECLARE @e DATETIME2(0) = DATEADD(HOUR, 1, @s);
DECLARE @n0 INT = (SELECT COUNT(*) FROM dbo.notifications WHERE notif_type = 'MEETING_INVITED');
EXEC dbo.sp_save_meeting @user_id = 2, @role_id = 2, @title = N'Họp chuẩn bị Tết', @content = N'Phân công trực Tết',
     @location = N'Phòng họp 2', @start_at = @s, @end_at = @e, @chaired_by = 2, @remind_before_minutes = 60,
     @participants = N'[{"user_id":5},{"user_id":6,"role":"SECRETARY"},{"user_id":2,"role":"MEMBER"}]',
     @document_ids = N'[1]', @saved_meeting_id = @mid OUTPUT;
DECLARE @ok BIT = CASE WHEN (SELECT COUNT(*) FROM dbo.meeting_participants WHERE meeting_id = @mid) = 3
                        AND (SELECT participant_role FROM dbo.meeting_participants WHERE meeting_id = @mid AND user_id = 2) = 'CHAIR'
                        AND (SELECT COUNT(*) FROM dbo.notifications WHERE notif_type = 'MEETING_INVITED') = @n0 + 2
                        AND EXISTS (SELECT 1 FROM dbo.meeting_documents WHERE meeting_id = @mid AND document_id = 1)
                       THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-12', @ok, N'TP lập lịch: chủ trì tự là CHAIR, mời 2 người (2 thông báo), gắn tài liệu';
DECLARE @err INT;
BEGIN TRY EXEC dbo.sp_save_meeting @user_id = 3, @role_id = 3, @title = N'Trùng giờ', @start_at = @s, @end_at = @e, @chaired_by = 2; SET @err = 0; END TRY
BEGIN CATCH SET @err = ERROR_NUMBER(); END CATCH;
DECLARE @r_S3_13 BIT = CASE WHEN @err = 50409 THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-13', @r_S3_13, N'Người chủ trì đã có họp trùng giờ -> 50409';
-- 6 (CV Giáo dục) thấy cuộc họp mới; 9 (CV DTTG) không thấy; PCT thấy tất cả
SET @ok = CASE WHEN EXISTS (SELECT 1 FROM dbo.fn_visible_meetings(6, 6) WHERE meeting_id = @mid)
                AND NOT EXISTS (SELECT 1 FROM dbo.fn_visible_meetings(9, 9) WHERE meeting_id = @mid)
                AND (SELECT COUNT(*) FROM dbo.fn_visible_meetings(1, 1)) = (SELECT COUNT(*) FROM dbo.meetings)
               THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-14', @ok, N'Quyền xem lịch họp: CV chỉ thấy cuộc họp mình được mời, lãnh đạo thấy tất cả';
-- sửa: bỏ người 6, thêm người 7
EXEC dbo.sp_save_meeting @user_id = 2, @role_id = 2, @meeting_id = @mid, @title = N'Họp chuẩn bị Tết (sửa)',
     @start_at = @s, @end_at = @e, @chaired_by = 2, @participants = N'[{"user_id":5},{"user_id":7}]';
SET @ok = CASE WHEN NOT EXISTS (SELECT 1 FROM dbo.meeting_participants WHERE meeting_id = @mid AND user_id = 6)
                AND EXISTS (SELECT 1 FROM dbo.meeting_participants WHERE meeting_id = @mid AND user_id = 7)
                AND NOT EXISTS (SELECT 1 FROM dbo.meeting_documents WHERE meeting_id = @mid) THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-15', @ok, N'Sửa lịch họp: cập nhật thành phần và tài liệu';
GO
-- nhắc lịch: cuộc họp bắt đầu sau 20 phút, nhắc trước 30 phút
DECLARE @mid INT, @s DATETIME2(0) = DATEADD(MINUTE, 20, SYSDATETIME());
DECLARE @e DATETIME2(0) = DATEADD(HOUR, 1, @s), @c1 INT, @c2 INT;
EXEC dbo.sp_save_meeting @user_id = 3, @role_id = 3, @title = N'Họp nhanh', @start_at = @s, @end_at = @e, @chaired_by = 3,
     @remind_before_minutes = 30, @participants = N'[{"user_id":5},{"user_id":8}]', @saved_meeting_id = @mid OUTPUT;
EXEC dbo.sp_respond_meeting @user_id = 8, @meeting_id = @mid, @attendance = 'DECLINED';
DECLARE @r TABLE (n INT);
INSERT INTO @r EXEC dbo.sp_generate_meeting_reminders; SELECT @c1 = n FROM @r; DELETE FROM @r;
INSERT INTO @r EXEC dbo.sp_generate_meeting_reminders; SELECT @c2 = n FROM @r;
DECLARE @ok BIT = CASE WHEN (SELECT COUNT(*) FROM dbo.notifications WHERE notif_type = 'MEETING_REMINDER' AND entity_id = @mid) = 2
                        AND NOT EXISTS (SELECT 1 FROM dbo.notifications WHERE notif_type = 'MEETING_REMINDER' AND entity_id = @mid AND recipient_id = 8)
                        AND @c2 = 0 THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-16', @ok, N'Nhắc lịch: gửi cho chủ trì + người tham dự, bỏ người báo vắng, không gửi trùng';
DECLARE @e1 INT, @e2 INT;
BEGIN TRY EXEC dbo.sp_set_meeting_status @user_id = 2, @role_id = 2, @meeting_id = @mid, @status = 'CANCELLED'; SET @e1 = 0; END TRY
BEGIN CATCH SET @e1 = ERROR_NUMBER(); END CATCH;
BEGIN TRY EXEC dbo.sp_set_meeting_status @user_id = 2, @role_id = 2, @meeting_id = @mid, @status = 'DONE'; SET @e2 = 0; END TRY
BEGIN CATCH SET @e2 = ERROR_NUMBER(); END CATCH;
EXEC dbo.sp_set_meeting_status @user_id = 2, @role_id = 2, @meeting_id = @mid, @status = 'CANCELLED', @note = N'Lãnh đạo bận đột xuất';
SET @ok = CASE WHEN @e1 = 50400 AND @e2 = 50409 AND (SELECT status FROM dbo.meetings WHERE meeting_id = @mid) = 'CANCELLED' THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-17', @ok, N'Hủy họp thiếu lý do 50400; kết thúc họp chưa diễn ra 50409; hủy có lý do -> CANCELLED';
GO

/* ---------------- LỖI-01 Trạng thái xử lý hồ sơ ---------------- */
DECLARE @e0 INT, @e1 INT, @e2 INT;
BEGIN TRY EXEC dbo.sp_update_handling_status @user_id = 6, @role_id = 6, @handling_id = 2, @new_status = 'IN_PROGRESS'; SET @e0 = 0; END TRY
BEGIN CATCH SET @e0 = ERROR_NUMBER(); END CATCH;
EXEC dbo.sp_update_handling_status @user_id = 5, @role_id = 5, @handling_id = 2, @new_status = 'IN_PROGRESS';
BEGIN TRY EXEC dbo.sp_update_handling_status @user_id = 5, @role_id = 5, @handling_id = 2, @new_status = 'IN_PROGRESS'; SET @e1 = 0; END TRY
BEGIN CATCH SET @e1 = ERROR_NUMBER(); END CATCH;
BEGIN TRY EXEC dbo.sp_update_handling_status @user_id = 5, @role_id = 5, @handling_id = 2, @new_status = 'DONE'; SET @e2 = 0; END TRY
BEGIN CATCH SET @e2 = ERROR_NUMBER(); END CATCH;
DECLARE @ok BIT = CASE WHEN @e0 = 50404 AND @e1 = 50409 AND @e2 = 50400
                        AND (SELECT started_at FROM dbo.document_handlings WHERE handling_id = 2) IS NOT NULL
                        AND (SELECT status FROM dbo.document_handlings WHERE handling_id = 2) = 'PENDING' THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-18', @ok, N'Người khác cập nhật 50404; Đang xử lý ghi started_at; bấm lại 50409; xong việc chính thiếu kết quả 50400';
EXEC dbo.sp_update_handling_status @user_id = 5, @role_id = 5, @handling_id = 2, @new_status = 'DONE',
     @note = N'Đã tham mưu kế hoạch phòng, chống SXH';
SET @ok = CASE WHEN (SELECT status FROM dbo.document_handlings WHERE handling_id = 2) = 'DONE'
                AND (SELECT status FROM dbo.documents WHERE document_id = 1) = 'COMPLETED'
                AND EXISTS (SELECT 1 FROM dbo.notifications WHERE recipient_id = 2 AND notif_type = 'DOC_HANDLING' AND entity_id = 1)
                AND NOT EXISTS (SELECT 1 FROM dbo.fn_waiting_documents(5, 5) WHERE document_id = 1)
               THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-19', @ok, N'Đã xử lý: lượt DONE, văn bản COMPLETED, báo người giao, rời khỏi hồ sơ chờ';
GO

/* ---------------- Khóa / mở sổ ---------------- */
DECLARE @e0 INT, @e1 INT, @e2 INT;
BEGIN TRY EXEC dbo.sp_set_book_status @user_id = 5, @role_id = 5, @book_id = 1, @is_active = 0, @reason = N'thử'; SET @e0 = 0; END TRY
BEGIN CATCH SET @e0 = ERROR_NUMBER(); END CATCH;
BEGIN TRY EXEC dbo.sp_set_book_status @user_id = 4, @role_id = 4, @book_id = 1, @is_active = 0; SET @e1 = 0; END TRY
BEGIN CATCH SET @e1 = ERROR_NUMBER(); END CATCH;
EXEC dbo.sp_set_book_status @user_id = 4, @role_id = 4, @book_id = 1, @is_active = 0, @reason = N'Khóa sổ cuối năm';
BEGIN TRY EXEC dbo.sp_set_book_status @user_id = 4, @role_id = 4, @book_id = 1, @is_active = 1, @reason = N'mở lại'; SET @e2 = 0; END TRY
BEGIN CATCH SET @e2 = ERROR_NUMBER(); END CATCH;
DECLARE @locked BIT = (SELECT is_active FROM dbo.document_books WHERE book_id = 1);
EXEC dbo.sp_set_book_status @user_id = 2, @role_id = 2, @book_id = 1, @is_active = 1, @reason = N'Mở lại để vào sổ bổ sung';
DECLARE @ok BIT = CASE WHEN @e0 = 50403 AND @e1 = 50400 AND @e2 = 50403 AND @locked = 0
                        AND (SELECT is_active FROM dbo.document_books WHERE book_id = 1) = 1 THEN 1 ELSE 0 END;
EXEC #ket_qua 'S3-20', @ok, N'CV Y tế không khóa sổ; thiếu lý do 50400; Văn thư khóa được nhưng không mở lại; TP mở lại';
GO

DECLARE @pass INT = (SELECT COUNT(*) FROM #kq WHERE ok = 1), @total INT = (SELECT COUNT(*) FROM #kq);
PRINT CONCAT(N'===== TỔNG KẾT: ', @pass, N' / ', @total, N' PASS =====');
GO
