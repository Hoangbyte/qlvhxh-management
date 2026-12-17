USE [QLVHXH];
GO
/* =====================================================================
   17_bo_sung_app_permissions.sql – Quyền SQL cho các API bổ sung (file 16, 18)
   ---------------------------------------------------------------------
   Chạy SAU 16_bo_sung_tinh_nang.sql (và sau 18_demo_snapshot.sql nếu dùng Khôi phục dữ liệu mẫu;
   chạy lại file này sau 18 cũng được). Cách dùng giống file 05 / 12 / 14: sửa @AppDatabaseUser
   rồi chạy bằng tài khoản DBA. Chạy lại nhiều lần được.
   Cấp quyền theo danh sách @Objects; đối tượng chưa có (VD chưa chạy file 18) thì bỏ qua.
   ===================================================================== */
SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @AppDatabaseUser sysname = NULL;
DECLARE @QuotedPrincipal nvarchar(258) = QUOTENAME(@AppDatabaseUser);

IF DB_NAME() <> N'QLVHXH'
    THROW 51000, 'Run this script in the QLVHXH database.', 1;
IF NULLIF(LTRIM(RTRIM(@AppDatabaseUser)), N'') IS NULL
    THROW 51000, 'Set @AppDatabaseUser before running this script.', 1;
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = @AppDatabaseUser AND type NOT IN ('R','A'))
    THROW 51000, 'The configured database user does not exist in QLVHXH.', 1;
IF OBJECT_ID('dbo.sp_submit_task_result','P') IS NULL
    THROW 51000, 'Apply 16_bo_sung_tinh_nang.sql before this script.', 1;

DECLARE @Objects TABLE (object_name sysname, permission_name sysname, note nvarchar(100));
INSERT INTO @Objects VALUES
    (N'dbo.sp_accept_task',          N'EXECUTE', N'Nhận việc'),
    (N'dbo.sp_return_task',          N'EXECUTE', N'Trả lại việc giao sai'),
    (N'dbo.sp_reassign_task',        N'EXECUTE', N'Chuyển việc / giao lại'),
    (N'dbo.sp_submit_task_result',   N'EXECUTE', N'Nộp kết quả'),
    (N'dbo.sp_evaluate_task_result', N'EXECUTE', N'Đánh giá kết quả'),
    (N'dbo.sp_update_task_progress', N'EXECUTE', N'Cập nhật tiến độ + lý do chậm'),
    (N'dbo.sp_request_extension',    N'EXECUTE', N'Xin gia hạn'),
    (N'dbo.sp_assign_task',          N'EXECUTE', N'Giao việc / việc con'),
    (N'dbo.task_results',            N'SELECT',  N'Lịch sử nộp kết quả'),
    (N'dbo.tasks',                   N'SELECT',  N'Đọc việc con, việc cha'),
    (N'dbo.sp_admin_list_users',     N'EXECUTE', N'Danh sách tài khoản'),
    (N'dbo.sp_admin_create_user',    N'EXECUTE', N'Tạo tài khoản'),
    (N'dbo.sp_admin_update_user',    N'EXECUTE', N'Sửa tài khoản'),
    (N'dbo.sp_admin_reset_password', N'EXECUTE', N'Cấp lại mật khẩu tạm'),
    (N'dbo.sp_admin_set_user_active',N'EXECUTE', N'Khóa / mở khóa'),
    (N'dbo.sp_change_password',      N'EXECUTE', N'Đổi mật khẩu'),
    (N'dbo.sp_search_audit_logs',    N'EXECUTE', N'Tra cứu nhật ký'),
    (N'dbo.sp_save_draft_content',   N'EXECUTE', N'Lưu nội dung dự thảo NĐ 30'),
    (N'dbo.sp_get_draft_content',    N'EXECUTE', N'Đọc nội dung dự thảo'),
    (N'dbo.document_types',          N'SELECT',  N'Mẫu văn bản theo loại'),
    (N'dbo.sp_send_document_down',   N'EXECUTE', N'Gửi văn bản xuống cấp dưới'),
    (N'dbo.sp_list_document_sends',  N'EXECUTE', N'Danh sách đã gửi của văn bản'),
    (N'dbo.sp_reset_demo_data',      N'EXECUTE', N'Khôi phục dữ liệu mẫu (file 18)'),
    (N'dbo.sp_demo_snapshot_info',   N'EXECUTE', N'Thông tin bản chụp dữ liệu mẫu (file 18)');

BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @GrantSql nvarchar(max) = N'';
    SELECT @GrantSql = @GrantSql + N'GRANT ' + permission_name + N' ON OBJECT::' + object_name + N' TO ' + @QuotedPrincipal + N';' + CHAR(10)
    FROM @Objects WHERE OBJECT_ID(object_name) IS NOT NULL;
    EXEC sys.sp_executesql @GrantSql;

    -- Kiểm tra quyền hiệu lực bằng cách đóng vai tài khoản ứng dụng
    DECLARE @List nvarchar(max) = N'';
    SELECT @List = @List + CASE WHEN @List = N'' THEN N'' ELSE N',' END
           + N'(N''' + object_name + N''', N''' + permission_name + N''')'
    FROM @Objects WHERE OBJECT_ID(object_name) IS NOT NULL;
    DECLARE @PermissionCheckSql nvarchar(max) =
        N'DECLARE @IsImpersonated bit = 0;
BEGIN TRY
    EXECUTE AS USER = ' + QUOTENAME(@AppDatabaseUser, '''') + N';
    SET @IsImpersonated = 1;
    DECLARE @Checks TABLE (object_name sysname, permission_name sysname, has_permission int NULL);
    INSERT INTO @Checks (object_name, permission_name, has_permission)
    SELECT r.object_name, r.permission_name, HAS_PERMS_BY_NAME(r.object_name, N''OBJECT'', r.permission_name)
    FROM (VALUES ' + @List + N') AS r(object_name, permission_name);
    REVERT;
    SET @IsImpersonated = 0;
    SELECT object_name, permission_name, has_permission FROM @Checks ORDER BY object_name;
    IF EXISTS (SELECT 1 FROM @Checks WHERE ISNULL(has_permission, 0) <> 1)
        THROW 51001, ''One or more required effective permissions are missing.'', 1;
END TRY
BEGIN CATCH
    IF @IsImpersonated = 1 REVERT;
    THROW;
END CATCH;';
    EXEC sys.sp_executesql @PermissionCheckSql;

    COMMIT TRANSACTION;
    PRINT N'17_bo_sung_app_permissions: OK';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
