-- Task 2.1.5. Apply manually only AFTER Dang's Sprint 2 migration.
-- This is additive to 05_app_permissions.sql; it does not replace that baseline.
USE [QLVHXH];
GO
SET XACT_ABORT ON;
DECLARE @AppDatabaseUser sysname = NULL; -- Set mapped database user, e.g. qlvhxh_dev.
IF @AppDatabaseUser IS NULL OR DATABASE_PRINCIPAL_ID(@AppDatabaseUser) IS NULL
    THROW 51000, 'Set an existing application database user.', 1;
IF OBJECT_ID('dbo.sp_add_attachment','P') IS NULL
 OR OBJECT_ID('dbo.sp_get_attachment_for_download','P') IS NULL
 OR OBJECT_ID('dbo.sp_get_document_detail','P') IS NULL
 OR OBJECT_ID('dbo.fn_document_attachments','IF') IS NULL
    THROW 51000, 'Apply Sprint 2 migration 2.1.2 before attachment permissions.', 1;
DECLARE @GrantSql nvarchar(max) =
 N'GRANT EXECUTE ON OBJECT::dbo.sp_add_attachment TO '+QUOTENAME(@AppDatabaseUser)+N';
 GRANT EXECUTE ON OBJECT::dbo.sp_get_attachment_for_download TO '+QUOTENAME(@AppDatabaseUser)+N';
 GRANT EXECUTE ON OBJECT::dbo.sp_get_document_detail TO '+QUOTENAME(@AppDatabaseUser)+N';
 GRANT SELECT ON OBJECT::dbo.fn_document_attachments TO '+QUOTENAME(@AppDatabaseUser)+N';';
BEGIN TRY
 BEGIN TRANSACTION;
 EXEC sys.sp_executesql @GrantSql;
 DECLARE @CheckSql nvarchar(max)=N'
 DECLARE @Impersonated bit=0;
 BEGIN TRY
  EXECUTE AS USER = '+QUOTENAME(@AppDatabaseUser,'''')+N';
  SET @Impersonated=1;
  DECLARE @p TABLE (object_name sysname, permission_name sysname, allowed int);
  INSERT INTO @p SELECT v.obj,v.perm,HAS_PERMS_BY_NAME(v.obj,''OBJECT'',v.perm)
  FROM (VALUES
   (''dbo.sp_add_attachment'',''EXECUTE''),
   (''dbo.sp_get_attachment_for_download'',''EXECUTE''),
   (''dbo.sp_get_document_detail'',''EXECUTE''),
   (''dbo.fn_document_attachments'',''SELECT''),
   (''dbo.fn_visible_documents'',''SELECT''),
   (''dbo.attachments'',''SELECT''),
   (''dbo.system_settings'',''SELECT''),
   (''dbo.sp_write_audit'',''EXECUTE'')
  ) v(obj,perm);
  SELECT * FROM @p;
  IF EXISTS(SELECT 1 FROM @p WHERE ISNULL(allowed,0)<>1)
   THROW 51001,''Missing attachment or baseline permission; review DENY and baseline setup.'',1;
  REVERT; SET @Impersonated=0;
 END TRY
 BEGIN CATCH
  IF @Impersonated=1 REVERT;
  THROW;
 END CATCH;';
 EXEC sys.sp_executesql @CheckSql;
 COMMIT;
END TRY
BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 THROW;
END CATCH;
