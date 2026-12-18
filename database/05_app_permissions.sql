USE [QLVHXH];
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;

-- Set this to the database user mapped to the application's SQL login.
DECLARE @AppDatabaseUser sysname = NULL;
DECLARE @QuotedPrincipal nvarchar(258) = QUOTENAME(@AppDatabaseUser);

IF DB_NAME() <> N'QLVHXH'
BEGIN
    ;THROW 51000, 'Run this script in the QLVHXH database.', 1;
END;

IF NULLIF(LTRIM(RTRIM(@AppDatabaseUser)), N'') IS NULL
BEGIN
    ;THROW 51000, 'Set @AppDatabaseUser before running this script.', 1;
END;

IF @QuotedPrincipal IS NULL
BEGIN
    ;THROW 51000, 'The configured database user name is invalid.', 1;
END;

IF NOT EXISTS (
    SELECT 1
    FROM sys.database_principals
    WHERE name = @AppDatabaseUser
      AND type NOT IN ('R', 'A')
)
BEGIN
    ;THROW 51000, 'The configured database user does not exist in QLVHXH.', 1;
END;

BEGIN TRY
    BEGIN TRANSACTION;

    -- Grant only backend-direct objects. Internal dbo module dependencies use
    -- same-owner ownership chaining and do not receive separate grants here.
    DECLARE @GrantSql nvarchar(max) =
        N'GRANT EXECUTE ON OBJECT::dbo.fn_setting_int TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.fn_working_days_between TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.fn_has_permission TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.fn_active_delegations TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.fn_user_context TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.fn_permissions_of TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.fn_visible_tasks TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.fn_visible_documents TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.fn_today_cards TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.fn_waiting_documents TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_write_audit TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_switch_role TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_update_task_progress TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_generate_deadline_notifications TO ' + @QuotedPrincipal + N';
GRANT SELECT, INSERT, UPDATE ON OBJECT::dbo.system_settings TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.calendar_days TO ' + @QuotedPrincipal + N';
GRANT SELECT, INSERT, UPDATE ON OBJECT::dbo.user_sessions TO ' + @QuotedPrincipal + N';
GRANT SELECT, UPDATE ON OBJECT::dbo.users TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.user_roles TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.roles TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.fields TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.tasks TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.task_updates TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.extension_requests TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.attachments TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.documents TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.document_types TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.document_versions TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.organizations TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.approval_requests TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.document_handlings TO ' + @QuotedPrincipal + N';
GRANT SELECT, UPDATE ON OBJECT::dbo.notifications TO ' + @QuotedPrincipal + N';';

    EXEC sys.sp_executesql @GrantSql;

    DECLARE @PermissionCheckSql nvarchar(max) =
        N'DECLARE @IsImpersonated bit = 0;
BEGIN TRY
    EXECUTE AS USER = ' + QUOTENAME(@AppDatabaseUser, '''') + N';
    SET @IsImpersonated = 1;

    DECLARE @Checks TABLE (
        object_name sysname NOT NULL,
        permission_name sysname NOT NULL,
        has_permission int NULL
    );

    INSERT INTO @Checks (object_name, permission_name, has_permission)
    SELECT requested.object_name,
           requested.permission_name,
           HAS_PERMS_BY_NAME(requested.object_name, N''OBJECT'', requested.permission_name)
    FROM (VALUES
        (N''dbo.fn_setting_int'', N''EXECUTE''),
        (N''dbo.fn_working_days_between'', N''EXECUTE''),
        (N''dbo.fn_has_permission'', N''EXECUTE''),
        (N''dbo.fn_active_delegations'', N''SELECT''),
        (N''dbo.fn_user_context'', N''SELECT''),
        (N''dbo.fn_permissions_of'', N''SELECT''),
        (N''dbo.fn_visible_tasks'', N''SELECT''),
        (N''dbo.fn_visible_documents'', N''SELECT''),
        (N''dbo.fn_today_cards'', N''SELECT''),
        (N''dbo.fn_waiting_documents'', N''SELECT''),
        (N''dbo.sp_write_audit'', N''EXECUTE''),
        (N''dbo.sp_switch_role'', N''EXECUTE''),
        (N''dbo.sp_update_task_progress'', N''EXECUTE''),
        (N''dbo.sp_generate_deadline_notifications'', N''EXECUTE''),
        (N''dbo.system_settings'', N''SELECT''),
        (N''dbo.system_settings'', N''INSERT''),
        (N''dbo.system_settings'', N''UPDATE''),
        (N''dbo.calendar_days'', N''SELECT''),
        (N''dbo.user_sessions'', N''SELECT''),
        (N''dbo.user_sessions'', N''INSERT''),
        (N''dbo.user_sessions'', N''UPDATE''),
        (N''dbo.users'', N''SELECT''),
        (N''dbo.users'', N''UPDATE''),
        (N''dbo.user_roles'', N''SELECT''),
        (N''dbo.roles'', N''SELECT''),
        (N''dbo.fields'', N''SELECT''),
        (N''dbo.tasks'', N''SELECT''),
        (N''dbo.task_updates'', N''SELECT''),
        (N''dbo.extension_requests'', N''SELECT''),
        (N''dbo.attachments'', N''SELECT''),
        (N''dbo.documents'', N''SELECT''),
        (N''dbo.document_types'', N''SELECT''),
        (N''dbo.document_versions'', N''SELECT''),
        (N''dbo.organizations'', N''SELECT''),
        (N''dbo.approval_requests'', N''SELECT''),
        (N''dbo.document_handlings'', N''SELECT''),
        (N''dbo.notifications'', N''SELECT''),
        (N''dbo.notifications'', N''UPDATE'')
    ) AS requested(object_name, permission_name);

    SELECT object_name, permission_name, has_permission
    FROM @Checks
    ORDER BY object_name, permission_name;

    IF EXISTS (SELECT 1 FROM @Checks WHERE ISNULL(has_permission, 0) <> 1)
    BEGIN
        ;THROW 51001, ''One or more required effective permissions are missing.'', 1;
    END;

    REVERT;
    SET @IsImpersonated = 0;
END TRY
BEGIN CATCH
    IF @IsImpersonated = 1
    BEGIN
        BEGIN TRY
            REVERT;
            SET @IsImpersonated = 0;
        END TRY
        BEGIN CATCH
            ;THROW 51002, ''Permission verification failed and the original execution context could not be restored explicitly.'', 1;
        END CATCH;
    END;
    THROW;
END CATCH;';

    EXEC sys.sp_executesql @PermissionCheckSql;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;
