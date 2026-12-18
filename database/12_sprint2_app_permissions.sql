USE [QLVHXH];
GO
/* =====================================================================
   12_sprint2_app_permissions.sql – Quyền SQL cho các API Sprint 2 (sửa LỖI-08)
   ---------------------------------------------------------------------
   Chạy SAU: 05_sprint2_migration_van_ban (2.1.2), 05_app_permissions,
             07_attachment_app_permissions, 08 (2.2.4), 10 (2.3.3).
   Cách dùng: sửa @AppDatabaseUser rồi chạy bằng tài khoản DBA (giống file 05).
   Chỉ cấp quyền trên đối tượng backend gọi trực tiếp; các bảng bên trong thủ
   tục dùng ownership chaining nên không cần cấp riêng. Chạy lại nhiều lần được.
   Danh sách đối tượng:
--   dbo.document_books           SELECT   2.1.3 danh sách sổ, chi tiết văn bản
--   dbo.v_incoming_register      SELECT   2.1.3 sổ văn bản đến
--   dbo.v_outgoing_register      SELECT   2.1.3 sổ văn bản đi
--   dbo.leader_fields            SELECT   2.3.1 phạm vi lĩnh vực của lãnh đạo
--   dbo.fn_task_deadline         SELECT   2.3.1 hạn nhiệm vụ trong gia hạn
--   dbo.fn_audit_trail           SELECT   2.3.1 lịch sử thao tác
--   dbo.sp_search_documents      EXECUTE  2.1.3 tra cứu
--   dbo.sp_register_incoming     EXECUTE  2.1.3 vào sổ văn bản đến
--   dbo.sp_receive_incoming      EXECUTE  2.1.3 tiếp nhận văn bản đến (chống trùng, xác minh)
--   dbo.sp_update_incoming       EXECUTE  2.1.3 sửa văn bản đến (khóa trường định danh sau khi vào sổ)
--   dbo.sp_verify_incoming       EXECUTE  2.1.3 xác minh văn bản thiếu số ký hiệu / ngày
--   dbo.sp_direct_document       EXECUTE  2.3.1 chỉ đạo văn bản
--   dbo.sp_decide_approval       EXECUTE  2.3.1/2.2.4 duyệt, trả lại, chuyển
--   dbo.sp_request_extension     EXECUTE  2.3.1 xin gia hạn
--   dbo.sp_decide_extension      EXECUTE  2.3.1 quyết định gia hạn
--   dbo.sp_create_draft          EXECUTE  2.2.2 tạo dự thảo
--   dbo.sp_add_draft_version     EXECUTE  2.2.2 thêm phiên bản dự thảo
--   dbo.sp_submit_draft          EXECUTE  2.2.2 trình ký
--   dbo.sp_issue_document        EXECUTE  2.2.2/2.2.4 cấp số + phát hành
--   dbo.documents                INSERT   2.1.3 tạo văn bản đến (INSERT không cấp được theo cột)
--   dbo.documents UPDATE theo cột (chỉ các cột API văn bản đến/dự thảo được sửa):
--     symbol, doc_type_id, summary, field_id, issuing_org_id, issued_date, signer_name, security_level, urgency, due_date, updated_by, updated_at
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
IF OBJECT_ID('dbo.fn_security_level','FN') IS NULL OR OBJECT_ID('dbo.sp_issue_document','P') IS NULL
    THROW 51000, 'Apply 05_sprint2_migration_van_ban.sql and 08 before this script.', 1;

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @GrantSql nvarchar(max) = N'GRANT SELECT ON OBJECT::dbo.document_books TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.v_incoming_register TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.v_outgoing_register TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.leader_fields TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.fn_task_deadline TO ' + @QuotedPrincipal + N';
GRANT SELECT ON OBJECT::dbo.fn_audit_trail TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_search_documents TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_register_incoming TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_receive_incoming TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_update_incoming TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_verify_incoming TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_direct_document TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_decide_approval TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_request_extension TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_decide_extension TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_create_draft TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_add_draft_version TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_submit_draft TO ' + @QuotedPrincipal + N';
GRANT EXECUTE ON OBJECT::dbo.sp_issue_document TO ' + @QuotedPrincipal + N';
GRANT INSERT ON OBJECT::dbo.documents TO ' + @QuotedPrincipal + N';
GRANT UPDATE (symbol, doc_type_id, summary, field_id, issuing_org_id, issued_date, signer_name, security_level, urgency, due_date, updated_by, updated_at) ON OBJECT::dbo.documents TO ' + @QuotedPrincipal + N';';
    EXEC sys.sp_executesql @GrantSql;

    DECLARE @PermissionCheckSql nvarchar(max) =
        N'DECLARE @IsImpersonated bit = 0;
BEGIN TRY
    EXECUTE AS USER = ' + QUOTENAME(@AppDatabaseUser, '''') + N';
    SET @IsImpersonated = 1;
    DECLARE @Checks TABLE (object_name sysname, permission_name sysname, column_name sysname NULL, has_permission int NULL);
    INSERT INTO @Checks (object_name, permission_name, column_name, has_permission)
    SELECT r.object_name, r.permission_name, r.column_name,
           CASE WHEN r.column_name IS NULL
                THEN HAS_PERMS_BY_NAME(r.object_name, N''OBJECT'', r.permission_name)
                ELSE HAS_PERMS_BY_NAME(r.object_name, N''OBJECT'', r.permission_name, r.column_name, N''COLUMN'') END
    FROM (VALUES
        (N''dbo.document_books'', N''SELECT'', NULL),
        (N''dbo.v_incoming_register'', N''SELECT'', NULL),
        (N''dbo.v_outgoing_register'', N''SELECT'', NULL),
        (N''dbo.leader_fields'', N''SELECT'', NULL),
        (N''dbo.fn_task_deadline'', N''SELECT'', NULL),
        (N''dbo.fn_audit_trail'', N''SELECT'', NULL),
        (N''dbo.sp_search_documents'', N''EXECUTE'', NULL),
        (N''dbo.sp_register_incoming'', N''EXECUTE'', NULL),
        (N''dbo.sp_receive_incoming'', N''EXECUTE'', NULL),
        (N''dbo.sp_update_incoming'', N''EXECUTE'', NULL),
        (N''dbo.sp_verify_incoming'', N''EXECUTE'', NULL),
        (N''dbo.sp_direct_document'', N''EXECUTE'', NULL),
        (N''dbo.sp_decide_approval'', N''EXECUTE'', NULL),
        (N''dbo.sp_request_extension'', N''EXECUTE'', NULL),
        (N''dbo.sp_decide_extension'', N''EXECUTE'', NULL),
        (N''dbo.sp_create_draft'', N''EXECUTE'', NULL),
        (N''dbo.sp_add_draft_version'', N''EXECUTE'', NULL),
        (N''dbo.sp_submit_draft'', N''EXECUTE'', NULL),
        (N''dbo.sp_issue_document'', N''EXECUTE'', NULL),
        (N''dbo.documents'', N''INSERT'', NULL),
        (N''dbo.documents'', N''UPDATE'', N''symbol''),
        (N''dbo.documents'', N''UPDATE'', N''doc_type_id''),
        (N''dbo.documents'', N''UPDATE'', N''summary''),
        (N''dbo.documents'', N''UPDATE'', N''field_id''),
        (N''dbo.documents'', N''UPDATE'', N''issuing_org_id''),
        (N''dbo.documents'', N''UPDATE'', N''issued_date''),
        (N''dbo.documents'', N''UPDATE'', N''signer_name''),
        (N''dbo.documents'', N''UPDATE'', N''security_level''),
        (N''dbo.documents'', N''UPDATE'', N''urgency''),
        (N''dbo.documents'', N''UPDATE'', N''due_date''),
        (N''dbo.documents'', N''UPDATE'', N''updated_by''),
        (N''dbo.documents'', N''UPDATE'', N''updated_at'')
    ) AS r(object_name, permission_name, column_name);
    SELECT object_name, permission_name, column_name, has_permission FROM @Checks ORDER BY object_name, permission_name, column_name;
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
    PRINT N'12_sprint2_app_permissions: OK';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
