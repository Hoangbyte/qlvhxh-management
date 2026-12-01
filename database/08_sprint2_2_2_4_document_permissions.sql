-- Task 2.2.4. Review and run ONLY on a disposable integration database first.
-- Dependencies: Sprint 1 + Dang's 05_sprint2_migration_van_ban.sql.
-- Does not create roles, seed data, credentials or grants.
USE [QLVHXH];
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET XACT_ABORT ON;
IF COL_LENGTH('dbo.document_access_grants','can_download') IS NULL
 OR OBJECT_ID('dbo.fn_security_level','FN') IS NULL
 OR OBJECT_ID('dbo.sp_assign_outgoing_number','P') IS NULL
 THROW 51000, 'Apply and verify database migration 2.1.2 before this overlay.', 1;
BEGIN TRY
 BEGIN TRANSACTION;
 EXEC sys.sp_executesql N'CREATE OR ALTER FUNCTION dbo.fn_visible_documents (@user_id INT, @role_id INT)
RETURNS TABLE
AS
RETURN
    SELECT d.document_id,
           CAST(CASE
                    WHEN d.security_level = ''NORMAL'' THEN 1
                    WHEN c.role_code IN (''PCT'',''TP'') THEN 1
                    WHEN rel.full_basis = 1 THEN 1
                    WHEN c.role_code = ''PTP'' AND dl.can_conf = 1 THEN 1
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
                                 WHERE h.document_id = d.document_id AND h.to_user_id = @user_id AND h.status <> ''RECALLED'')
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
                      WHERE h.document_id = d.document_id AND h.to_user_id = @user_id AND h.status <> ''RECALLED'')
           OR EXISTS (SELECT 1 FROM dbo.approval_requests a
                      WHERE a.document_id = d.document_id AND a.approver_id = @user_id)
           OR EXISTS (SELECT 1 FROM dbo.tasks t
                      WHERE t.document_id = d.document_id AND t.assignee_id = @user_id)
           OR EXISTS (SELECT 1 FROM dbo.document_recipients r
                      WHERE r.document_id = d.document_id AND r.user_id = @user_id)
    ) rel
    WHERE
        (d.direction <> ''OUT'' OR d.status = ''ISSUED''
             OR d.created_by = @user_id
             OR c.role_code = ''CV_NV''
             OR EXISTS (
                 SELECT 1 FROM dbo.approval_requests pending
                 WHERE pending.document_id = d.document_id AND pending.status = ''PENDING''
                   AND (pending.approver_id = @user_id OR EXISTS (
                       SELECT 1 FROM dbo.fn_active_delegations(@user_id, SYSDATETIME()) delegation
                       WHERE delegation.from_user_id = pending.approver_id AND delegation.can_sign = 1))
             ))
        AND (
            (d.security_level = ''NORMAL''
                AND (c.role_level = ''LEADER'' OR c.role_code = ''CV_NV''
                     OR d.field_id = c.field_id OR rel.is_related = 1))
            OR
            (d.security_level <> ''NORMAL''
                AND (c.role_code IN (''PCT'',''TP'') OR rel.is_related = 1
                     OR (c.role_code = ''PTP'' AND dl.can_conf = 1)))
        );';

 EXEC sys.sp_executesql N'CREATE OR ALTER PROCEDURE dbo.sp_decide_approval
    @user_id      INT,
    @role_id      INT,
    @approval_id  INT,
    @decision     VARCHAR(10),               -- APPROVE | RETURN | FORWARD
    @note         NVARCHAR(1000) = NULL,     -- bắt buộc khi RETURN
    @forward_to   INT = NULL                 -- bắt buộc khi FORWARD (thường là PCT)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRAN;
    DECLARE @approver INT, @document_id INT, @version_id INT, @step TINYINT, @submitter INT, @deleg INT, @creator INT;
    SELECT @approver = a.approver_id, @document_id = a.document_id, @version_id = a.version_id,
           @step = a.step_no, @submitter = a.submitted_by, @creator = d.created_by
    FROM dbo.approval_requests a WITH (UPDLOCK, HOLDLOCK)
    JOIN dbo.documents d WITH (UPDLOCK, HOLDLOCK) ON d.document_id = a.document_id
    WHERE a.approval_id = @approval_id AND a.status = ''PENDING'';

    IF @approver IS NULL
        THROW 50409, N''Lượt trình không tồn tại hoặc đã được xử lý.'', 1;
    IF @user_id IN (@submitter, @creator)
        THROW 50403, N''Không được tự duyệt dự thảo do mình soạn hoặc trình.'', 1;
    IF dbo.fn_has_permission(@user_id, @role_id, ''F15_DRAFT_APPROVE'', ''D'') = 0
        THROW 50403, N''Vai trò hiện tại không có quyền duyệt dự thảo.'', 1;
    IF @approver <> @user_id
    BEGIN
        SELECT TOP (1) @deleg = delegation_id FROM dbo.fn_active_delegations(@user_id, SYSDATETIME())
        WHERE from_user_id = @approver AND can_sign = 1;
        IF @deleg IS NULL
            THROW 50403, N''Lượt trình này không thuộc thẩm quyền của bạn.'', 1;
    END;
    -- Lock the document and ensure the approval still refers to its current version.
    IF NOT EXISTS (
        SELECT 1 FROM dbo.documents d JOIN dbo.document_versions v
          ON v.document_id=d.document_id AND v.version_id=@version_id
        WHERE d.document_id=@document_id AND d.direction=''OUT''
          AND d.status=''PENDING_APPROVAL'' AND v.version_no=d.current_version_no
    ) THROW 50409, N''Phiên bản hoặc trạng thái văn bản đã thay đổi; cần tải lại hồ sơ.'', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.fn_visible_documents(@user_id,@role_id)
                   WHERE document_id=@document_id)
        THROW 50404, N''Không tìm thấy hồ sơ thuộc quyền.'', 1;
    IF @decision NOT IN (''APPROVE'',''RETURN'',''FORWARD'')
        THROW 50400, N''Quyết định không hợp lệ.'', 1;
    IF @decision = ''RETURN'' AND LEN(LTRIM(RTRIM(ISNULL(@note, N'''')))) = 0
        THROW 50400, N''Trả lại dự thảo bắt buộc nhập lý do.'', 1;
    IF @decision = ''FORWARD'' AND (@forward_to IS NULL OR @forward_to IN (@user_id, @approver) OR NOT EXISTS (
            SELECT 1 FROM dbo.user_roles ur JOIN dbo.roles r ON r.role_id = ur.role_id
            WHERE ur.user_id = @forward_to AND r.code IN (''PCT'',''TP'')))
        THROW 50400, N''Người nhận chuyển tiếp phải là lãnh đạo có thẩm quyền khác.'', 1;

        UPDATE dbo.approval_requests
        SET status = CASE @decision WHEN ''APPROVE'' THEN ''APPROVED'' WHEN ''RETURN'' THEN ''RETURNED'' ELSE ''FORWARDED'' END,
            decided_by = @user_id, decided_at = SYSDATETIME(), decision_note = @note, via_delegation_id = @deleg
        WHERE approval_id = @approval_id AND status = ''PENDING'';
        IF @@ROWCOUNT = 0
            THROW 50409, N''Lượt trình vừa được người khác xử lý.'', 1;

        IF @decision = ''APPROVE''
        BEGIN
            -- người ký là người bấm duyệt thực tế (PTP ký thay "KT. Trưởng phòng" khi có ủy quyền)
            UPDATE dbo.documents SET status = ''APPROVED'', signed_by = @user_id,
                   updated_by = @user_id, updated_at = SYSDATETIME()
            WHERE document_id = @document_id;
            EXEC dbo.sp_notify @creator, ''APPROVAL_DONE'', N''Dự thảo của bạn đã được duyệt'', @note, ''DOCUMENT'', @document_id;
            EXEC dbo.sp_write_audit @user_id, @role_id, ''APPROVE'', ''DOCUMENT'', @document_id, NULL;
        END
        ELSE IF @decision = ''RETURN''
        BEGIN
            UPDATE dbo.documents SET status = ''RETURNED'', updated_by = @user_id, updated_at = SYSDATETIME()
            WHERE document_id = @document_id;
            EXEC dbo.sp_notify @creator, ''DOC_RETURNED'', N''Dự thảo bị trả lại'', @note, ''DOCUMENT'', @document_id;
            DECLARE @detail NVARCHAR(MAX) = (SELECT @note AS reason FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
            EXEC dbo.sp_write_audit @user_id, @role_id, ''RETURN'', ''DOCUMENT'', @document_id, @detail;
        END
        ELSE
        BEGIN
            DECLARE @new_id INT;
            INSERT INTO dbo.approval_requests (document_id, version_id, step_no, submitted_by, approver_id)
            VALUES (@document_id, @version_id, @step + 1, @user_id, @forward_to);
            SET @new_id = SCOPE_IDENTITY();
            EXEC dbo.sp_notify @forward_to, ''APPROVAL_PENDING'', N''Có dự thảo trình lên chờ bạn duyệt'', @note, ''APPROVAL'', @new_id;
            EXEC dbo.sp_write_audit @user_id, @role_id, ''FORWARD'', ''DOCUMENT'', @document_id, NULL;
        END;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;';

 EXEC sys.sp_executesql N'CREATE OR ALTER PROCEDURE dbo.sp_assign_outgoing_number
    @user_id      INT,
    @role_id      INT,
    @document_id  INT,
    @book_id      INT = NULL,               -- NULL = sổ đi (thường / mật) năm hiện tại
    @request_key  VARCHAR(64) = NULL,
    @ip_address   VARCHAR(45) = NULL,
    @book_number  INT OUTPUT,
    @symbol       NVARCHAR(60) = NULL OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRAN;
    SET @book_number = NULL; SET @symbol = NULL;
    DECLARE @status VARCHAR(20), @secret BIT, @org INT, @type INT, @k_op VARCHAR(20), @k_doc INT;
    DECLARE @year SMALLINT = YEAR(SYSDATETIME());

    -- Hai''s specification 4.3: default acceptance assigns VT only to CV_NV.
    -- Leadership issuing requires an explicit assignment model, not can_sign alone.
    IF NOT EXISTS (SELECT 1 FROM dbo.fn_user_context(@user_id,@role_id) WHERE role_code=''CV_NV'')
        THROW 50403, N''Chưa có phân công Văn thư hợp lệ cho vai trò đang hoạt động.'', 1;
    IF dbo.fn_has_permission(@user_id, @role_id, ''F16_DOCUMENT_ISSUE'', ''D'') = 0
       AND dbo.fn_has_permission(@user_id, @role_id, ''F16_DOCUMENT_ISSUE'', ''C'') = 0
        THROW 50403, N''Vai trò hiện tại không được cấp số văn bản đi.'', 1;
    SELECT @status = d.status, @org = d.managing_org_id, @type = d.doc_type_id,
           @secret = CASE WHEN d.security_level IN (''CONFIDENTIAL'',''SECRET'',''TOP_SECRET'') THEN 1 ELSE 0 END
    FROM dbo.documents d WITH (UPDLOCK, HOLDLOCK) JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = d.document_id
    WHERE d.document_id = @document_id AND d.direction = ''OUT'';
    IF @status IS NULL
        THROW 50404, N''Không tìm thấy văn bản đi.'', 1;

    IF @request_key IS NOT NULL
    BEGIN
        SELECT @k_op = operation, @k_doc = document_id, @book_number = result_number, @symbol = result_symbol
        FROM dbo.request_keys WHERE request_key = @request_key;
        IF @k_op IS NOT NULL
        BEGIN
            IF @k_op <> ''NUMBER_OUT'' OR @k_doc <> @document_id
                THROW 50409, N''Khóa yêu cầu đã được dùng cho thao tác khác.'', 1;
            COMMIT; RETURN;
        END;
    END;

    IF @status IN (''NUMBERED'',''READY_TO_SEND'',''ISSUED'')
        THROW 50409, N''Văn bản đã được cấp số.'', 1;
    IF @status NOT IN (''APPROVED'',''SIGNED'')
        THROW 50400, N''Văn bản chưa được duyệt / ký, không cấp số được.'', 1;

    IF @book_id IS NULL
        SELECT @book_id = book_id FROM dbo.document_books
        WHERE direction = ''OUT'' AND managing_org_id = @org AND book_year = @year AND code = IIF(@secret = 1, ''SDI_MAT'', ''SDI'');
    IF @book_id IS NULL
    BEGIN
        DECLARE @m1 NVARCHAR(200) = CONCAT(N''Chưa mở sổ văn bản đi năm '', @year, N'' (gọi sp_ensure_year_books).'');
        THROW 50404, @m1, 1;
    END;
    IF NOT EXISTS (SELECT 1 FROM dbo.document_books
                   WHERE book_id = @book_id AND direction = ''OUT'' AND book_year = @year
                     AND is_secret = @secret AND managing_org_id = @org)
        THROW 50400, N''Phải chọn sổ văn bản đi (thường / mật đúng phân loại) của năm hiện tại.'', 1;

        IF NOT EXISTS (SELECT 1 FROM dbo.documents WITH (UPDLOCK, ROWLOCK)
                       WHERE document_id = @document_id AND status IN (''APPROVED'',''SIGNED''))
        BEGIN
            SELECT @book_number = result_number, @symbol = result_symbol FROM dbo.request_keys
            WHERE request_key = @request_key AND operation = ''NUMBER_OUT'' AND document_id = @document_id;
            IF @book_number IS NOT NULL BEGIN COMMIT; RETURN; END;
            THROW 50409, N''Văn bản vừa được cấp số hoặc đổi trạng thái.'', 1;
        END;
        EXEC dbo.sp_next_book_number @book_id, @book_number OUTPUT;
        SET @symbol = dbo.fn_outgoing_symbol(@book_number, @type);
        UPDATE dbo.documents
        SET book_id = @book_id, book_number = @book_number, symbol = @symbol,
            issued_date = CAST(SYSDATETIME() AS DATE),          -- ngày ban hành chốt tại thời điểm cấp số
            status = ''NUMBERED'', updated_by = @user_id, updated_at = SYSDATETIME()
        WHERE document_id = @document_id;
        IF @request_key IS NOT NULL
            INSERT INTO dbo.request_keys (request_key, operation, document_id, user_id, result_book_id, result_number, result_symbol)
            VALUES (@request_key, ''NUMBER_OUT'', @document_id, @user_id, @book_id, @book_number, @symbol);
        DECLARE @detail NVARCHAR(MAX) = (SELECT @book_id AS book_id, @book_number AS book_number, @symbol AS symbol
                                         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, ''NUMBER'', ''DOCUMENT'', @document_id, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;';

 EXEC sys.sp_executesql N'CREATE OR ALTER PROCEDURE dbo.sp_issue_document
    @user_id      INT,
    @role_id      INT,
    @document_id  INT,
    @book_id      INT = NULL,
    @book_number  INT OUTPUT,
    @ip_address   VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRAN;
    DECLARE @status VARCHAR(20), @symbol NVARCHAR(60);
    -- Hai''s specification 4.3: default acceptance assigns VT only to CV_NV.
    -- Leadership issuing requires an explicit assignment model, not can_sign alone.
    IF NOT EXISTS (SELECT 1 FROM dbo.fn_user_context(@user_id,@role_id) WHERE role_code=''CV_NV'')
        THROW 50403, N''Chưa có phân công Văn thư hợp lệ cho vai trò đang hoạt động.'', 1;
    IF dbo.fn_has_permission(@user_id, @role_id, ''F16_DOCUMENT_ISSUE'', ''D'') = 0
       AND dbo.fn_has_permission(@user_id, @role_id, ''F16_DOCUMENT_ISSUE'', ''C'') = 0
        THROW 50403, N''Vai trò hiện tại không được phát hành văn bản.'', 1;
    SELECT @status = d.status, @book_number = d.book_number
    FROM dbo.documents d WITH (UPDLOCK, HOLDLOCK) JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = d.document_id
    WHERE d.document_id = @document_id AND d.direction = ''OUT'';
    IF @status IS NULL
        THROW 50404, N''Không tìm thấy văn bản đi.'', 1;
    IF @status NOT IN (''APPROVED'',''SIGNED'',''NUMBERED'',''READY_TO_SEND'')
        THROW 50409, N''Chỉ phát hành được văn bản đã duyệt và chưa phát hành.'', 1;

        IF @status IN (''APPROVED'',''SIGNED'')
            EXEC dbo.sp_assign_outgoing_number @user_id = @user_id, @role_id = @role_id, @document_id = @document_id,
                 @book_id = @book_id, @ip_address = @ip_address, @book_number = @book_number OUTPUT, @symbol = @symbol OUTPUT;
        UPDATE dbo.documents
        SET status = ''ISSUED'', issued_at = SYSDATETIME(), issued_by = @user_id,
            updated_by = @user_id, updated_at = SYSDATETIME()
        WHERE document_id = @document_id AND status IN (''NUMBERED'',''READY_TO_SEND'');
        IF @@ROWCOUNT = 0
            THROW 50409, N''Văn bản vừa được phát hành hoặc đổi trạng thái.'', 1;
        DECLARE @creator INT = (SELECT created_by FROM dbo.documents WHERE document_id = @document_id);
        EXEC dbo.sp_notify @creator, ''DOC_ISSUED'', N''Văn bản đã được phát hành'', NULL, ''DOCUMENT'', @document_id;
        DECLARE @detail NVARCHAR(MAX) = CONCAT(N''{"book_number":'', @book_number, N''}'');
        EXEC dbo.sp_write_audit @user_id, @role_id, ''ISSUE'', ''DOCUMENT'', @document_id, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;';
 COMMIT;
END TRY
BEGIN CATCH
 IF XACT_STATE()<>0 ROLLBACK;
 THROW;
END CATCH;
GO
