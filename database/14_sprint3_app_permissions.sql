USE [QLVHXH];
GO
/* =====================================================================
   14_sprint3_app_permissions.sql – Quyền SQL cho các API Sprint 3
   ---------------------------------------------------------------------
   Chạy SAU 13_sprint3_dieu_hanh.sql. Cách dùng giống file 05 / 12: sửa @AppDatabaseUser
   rồi chạy bằng tài khoản DBA. Chỉ cấp quyền trên đối tượng backend gọi trực tiếp;
   bảng bên trong thủ tục dùng ownership chaining. Chạy lại nhiều lần được.
   Danh sách đối tượng:
--   dbo.sp_assign_task                 EXECUTE  3.1 giao việc
--   dbo.sp_reassign_task               EXECUTE  3.1 chuyển việc
--   dbo.sp_cancel_task                 EXECUTE  3.1 hủy việc
--   dbo.sp_briefing_summary            EXECUTE  3.2 số liệu giao ban
--   dbo.sp_create_briefing_report      EXECUTE  3.2 lưu báo cáo giao ban
--   dbo.sp_list_briefing_reports       EXECUTE  3.2 danh sách báo cáo đã lưu
--   dbo.sp_get_briefing_report         EXECUTE  3.2 xem báo cáo đã lưu
--   dbo.sp_finalize_briefing_report    EXECUTE  3.2 chốt báo cáo
--   dbo.fn_visible_meetings            SELECT   3.3 cuộc họp được xem
--   dbo.meetings                       SELECT   3.3 đọc cuộc họp (lọc qua fn_visible_meetings)
--   dbo.meeting_participants           SELECT   3.3 thành phần dự họp
--   dbo.meeting_documents              SELECT   3.3 tài liệu họp
--   dbo.sp_save_meeting                EXECUTE  3.3 tạo / sửa cuộc họp
--   dbo.sp_set_meeting_status          EXECUTE  3.3 kết thúc / hủy cuộc họp
--   dbo.sp_respond_meeting             EXECUTE  3.3 xác nhận tham dự
--   dbo.sp_generate_meeting_reminders  EXECUTE  3.3 nhắc lịch
--   dbo.sp_update_handling_status      EXECUTE  LỖI-01 trạng thái xử lý hồ sơ
--   dbo.sp_set_book_status             EXECUTE  khóa / mở sổ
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
IF OBJECT_ID('dbo.sp_save_meeting','P') IS NULL
    THROW 51000, 'Apply 13_sprint3_dieu_hanh.sql before this script.', 1;

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @GrantSql nvarchar(max) = N'GRANT EXECUTE ON OBJECT::dbo.sp_assign_task TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_reassign_task TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_cancel_task TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_briefing_summary TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_create_briefing_report TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_list_briefing_reports TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_get_briefing_report TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_finalize_briefing_report TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.fn_visible_meetings TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.meetings TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.meeting_participants TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.meeting_documents TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_save_meeting TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_set_meeting_status TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_respond_meeting TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_generate_meeting_reminders TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_update_handling_status TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_set_book_status TO ' + @QuotedPrincipal + N';';
    EXEC sys.sp_executesql @GrantSql;

    DECLARE @PermissionCheckSql nvarchar(max) =
        N'DECLARE @IsImpersonated bit = 0;
BEGIN TRY
    EXECUTE AS USER = ' + QUOTENAME(@AppDatabaseUser, '''') + N';
    SET @IsImpersonated = 1;
    DECLARE @Checks TABLE (object_name sysname, permission_name sysname, has_permission int NULL);
    INSERT INTO @Checks (object_name, permission_name, has_permission)
    SELECT r.object_name, r.permission_name, HAS_PERMS_BY_NAME(r.object_name, N''OBJECT'', r.permission_name)
    FROM (VALUES
        (N''dbo.sp_assign_task'', N''EXECUTE''),
        (N''dbo.sp_reassign_task'', N''EXECUTE''),
        (N''dbo.sp_cancel_task'', N''EXECUTE''),
        (N''dbo.sp_briefing_summary'', N''EXECUTE''),
        (N''dbo.sp_create_briefing_report'', N''EXECUTE''),
        (N''dbo.sp_list_briefing_reports'', N''EXECUTE''),
        (N''dbo.sp_get_briefing_report'', N''EXECUTE''),
        (N''dbo.sp_finalize_briefing_report'', N''EXECUTE''),
        (N''dbo.fn_visible_meetings'', N''SELECT''),
        (N''dbo.meetings'', N''SELECT''),
        (N''dbo.meeting_participants'', N''SELECT''),
        (N''dbo.meeting_documents'', N''SELECT''),
        (N''dbo.sp_save_meeting'', N''EXECUTE''),
        (N''dbo.sp_set_meeting_status'', N''EXECUTE''),
        (N''dbo.sp_respond_meeting'', N''EXECUTE''),
        (N''dbo.sp_generate_meeting_reminders'', N''EXECUTE''),
        (N''dbo.sp_update_handling_status'', N''EXECUTE''),
        (N''dbo.sp_set_book_status'', N''EXECUTE'')
    ) AS r(object_name, permission_name);
    SELECT object_name, permission_name, has_permission FROM @Checks ORDER BY object_name, permission_name;
    IF EXISTS (SELECT 1 FROM @Checks WHERE ISNULL(has_permission, 0) <> 1)
        THROW 51001, ''One or more required effective permissions are missing.'', 1;
    REVERT;
    SET @IsImpersonated = 0;
END TRY
BEGIN CATCH
    IF @IsImpersonated = 1 REVERT;
    THROW;
END CATCH;';
    EXEC sys.sp_executesql @PermissionCheckSql;

    COMMIT TRANSACTION;
    PRINT N'14_sprint3_app_permissions: OK';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
