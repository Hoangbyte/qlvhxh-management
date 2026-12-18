/* =====================================================================
   File   : 05_sprint2_migration_van_ban.sql
   Task   : 2.1.2 – Bổ sung CSDL sổ văn bản và tệp đính kèm (Đăng, Sprint 2)
   Căn cứ : DAC_TA_VAN_BAN_VA_PHAN_QUYEN.md (task 2.1.1 – Hải, 28/11/2026)
   Phục vụ: 2.1.3 API văn bản đến/sổ/tra cứu (Minh), 2.1.4 giao diện (Lâm),
            2.1.5 tải tệp – phân quyền – lịch sử (Hoàng), 2.2.x văn bản đi (Minh, Hưng, Hoàng),
            2.3.4 / 2.4.1 kiểm thử (Hiếu).

   Đây là MIGRATION: chạy được trên CSDL Sprint 1 ĐANG CÓ DỮ LIỆU, không xóa bảng,
   chạy lại nhiều lần cũng không lỗi (mọi thay đổi đều có kiểm tra trước khi làm).
   Cài mới từ đầu : 01_schema -> 02_programmability -> 03_seed_data -> 05 (file này)
   Đã có CSDL S1   : chỉ cần chạy file này.

   TƯƠNG THÍCH NGƯỢC: giữ cột security_level (code Sprint 1 và nhánh 2.3.1 đang đọc cột này),
   thêm giá trị 'RESTRICTED'. Hai trường theo đặc tả §3.1 là CỘT TÍNH TOÁN suy ra từ security_level:
       security_level  NORMAL      RESTRICTED    CONFIDENTIAL / SECRET / TOP_SECRET
       access_class    PUBLIC      RESTRICTED    RESTRICTED
       state_secret    NONE        NONE          CONFIDENTIAL / SECRET / TOP_SECRET
   Thủ tục mới nhận @access_class, @state_secret_level và tự quy đổi.

   Ánh xạ đặc tả -> file này
     §1.1  managing_org_id, access_class, state_secret_level, registered_at/by, signed_at ... PHẦN 2, 3
     §1.2  sổ theo (managing_org_id, book_year, direction, code), SDEN/SDI/SDEN_MAT/SDI_MAT  PHẦN 2, 9
           nơi nhận: kênh gửi, trạng thái chuyển phát riêng từng nơi                         PHẦN 5
     §1.3  không có quyền xem -> 404; có xem không có tải -> 403; trùng -> 409; row_ver -> 409;
           gửi lại yêu cầu cấp số (cùng khóa) -> trả kết quả cũ                               PHẦN 10–13
     §2.1  sổ năm, khóa sổ, xử lý ngoại lệ cuối năm                                          PHẦN 9
     §2.2  tách received_at / registered_at; chống trùng; ghi thêm lần nhận; xác minh       PHẦN 10
     §2.3  số ký hiệu có số 0 đứng đầu (08/BC-VHXH, 42/UBND-VHXH), cấp số nguyên tử          PHẦN 11
     §3    phân loại hạn chế / bí mật nhà nước, cấp quyền đích danh (có thể chỉ xem)        PHẦN 3, 8
     §4.1–4.2 trạng thái SIGNED, NUMBERED, READY_TO_SEND; độ khẩn Thượng khẩn               PHẦN 3
     §4.4  khóa cứng trường định danh sau khi vào sổ / cấp số; hiệu chỉnh phải có lý do     PHẦN 7, 10

   Mã lỗi THROW giữ như 02: 50400 -> 400 | 50403 -> 403 | 50404 -> 404 | 50409 -> 409
   ===================================================================== */
USE QLVHXH;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
GO

/* =====================================================================
   PHẦN 0. BẢNG THEO DÕI MIGRATION
   ===================================================================== */
IF OBJECT_ID(N'dbo.schema_migrations', N'U') IS NULL
    CREATE TABLE dbo.schema_migrations (
        version      VARCHAR(50)   NOT NULL,
        description  NVARCHAR(300) NOT NULL,
        applied_at   DATETIME2(0)  NOT NULL CONSTRAINT DF_schema_migrations_at DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_schema_migrations PRIMARY KEY (version)
    );
GO
IF NOT EXISTS (SELECT 1 FROM dbo.schema_migrations WHERE version = '2026.11-S1-BASE')
    INSERT INTO dbo.schema_migrations (version, description)
    VALUES ('2026.11-S1-BASE', N'Sprint 1: 01_schema + 02_programmability + 03_seed_data');
GO

/* =====================================================================
   PHẦN 1. RÀNG BUỘC TOÀN VẸN CƠ BẢN
   ===================================================================== */

-- 1.0 Kiểm tra dữ liệu cũ trước khi thêm ràng buộc (báo rõ dòng sai thay vì lỗi 547 khó hiểu)
DECLARE @bad NVARCHAR(MAX);
SELECT @bad = STRING_AGG(CONCAT(N'văn bản ', d.document_id, N' (', d.direction, N') nằm trong sổ ', b.code), N'; ')
FROM dbo.documents d JOIN dbo.document_books b ON b.book_id = d.book_id
WHERE d.direction <> b.direction;
IF @bad IS NOT NULL THROW 50400, @bad, 1;

SELECT @bad = STRING_AGG(CONCAT(N'tệp ', a.attachment_id, N' gắn phiên bản ', a.version_id,
                                N' không thuộc văn bản ', a.document_id), N'; ')
FROM dbo.attachments a JOIN dbo.document_versions v ON v.version_id = a.version_id
WHERE a.document_id <> v.document_id;
IF @bad IS NOT NULL THROW 50400, @bad, 1;

SELECT @bad = STRING_AGG(CONCAT(N'lượt trình ', a.approval_id, N' trình phiên bản của văn bản khác'), N'; ')
FROM dbo.approval_requests a JOIN dbo.document_versions v ON v.version_id = a.version_id
WHERE a.document_id <> v.document_id;
IF @bad IS NOT NULL THROW 50400, @bad, 1;
GO

-- 1.1 Văn bản ĐẾN chỉ nằm trong sổ ĐẾN, văn bản ĐI chỉ nằm trong sổ ĐI (FK kép).
--     book_id NULL (chưa vào sổ) thì SQL Server bỏ qua FK -> đúng ý.
IF NOT EXISTS (SELECT 1 FROM sys.key_constraints WHERE name = 'UQ_document_books_id_direction')
    ALTER TABLE dbo.document_books ADD CONSTRAINT UQ_document_books_id_direction UNIQUE (book_id, direction);
GO
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_documents_books_direction')
    ALTER TABLE dbo.documents WITH CHECK
        ADD CONSTRAINT FK_documents_books_direction FOREIGN KEY (book_id, direction)
            REFERENCES dbo.document_books (book_id, direction);
GO

-- 1.2 Tệp / lượt trình gắn version_id thì phiên bản đó phải thuộc đúng văn bản (FK kép).
IF NOT EXISTS (SELECT 1 FROM sys.key_constraints WHERE name = 'UQ_document_versions_id_doc')
    ALTER TABLE dbo.document_versions ADD CONSTRAINT UQ_document_versions_id_doc UNIQUE (version_id, document_id);
GO
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_attachments_versions_same_doc')
    ALTER TABLE dbo.attachments WITH CHECK
        ADD CONSTRAINT FK_attachments_versions_same_doc FOREIGN KEY (version_id, document_id)
            REFERENCES dbo.document_versions (version_id, document_id);
GO
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_approval_requests_versions_same_doc')
    ALTER TABLE dbo.approval_requests WITH CHECK
        ADD CONSTRAINT FK_approval_requests_versions_same_doc FOREIGN KEY (version_id, document_id)
            REFERENCES dbo.document_versions (version_id, document_id);
GO

-- 1.3 Số ký hiệu văn bản đi không trùng trong cùng một sổ
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_documents_outgoing_symbol' AND object_id = OBJECT_ID(N'dbo.documents'))
    CREATE UNIQUE INDEX UX_documents_outgoing_symbol ON dbo.documents (book_id, symbol)
        WHERE direction = 'OUT' AND symbol IS NOT NULL AND book_id IS NOT NULL;
GO

-- 1.4 Nhật ký: bổ sung các hành động mới của Sprint 2 (đặc tả §4.4 có SIGN)
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_audit_logs_action')
    ALTER TABLE dbo.audit_logs DROP CONSTRAINT CK_audit_logs_action;
ALTER TABLE dbo.audit_logs WITH CHECK ADD CONSTRAINT CK_audit_logs_action CHECK (action IN (
    'LOGIN','LOGIN_FAILED','LOGOUT','SWITCH_ROLE',
    'CREATE','UPDATE','DELETE','VIEW','DOWNLOAD','UPLOAD',
    'REGISTER','DIRECT','SUBMIT','APPROVE','RETURN','FORWARD','ISSUE',
    'ASSIGN','UPDATE_PROGRESS','EXT_REQUEST','EXT_APPROVE','EXT_REJECT',
    'DELEGATE_ON','DELEGATE_OFF','REPORT','ACCESS_DENIED',
    -- Sprint 2
    'SIGN','NUMBER','VERIFY','ADD_RECEIPT','REGISTER_EXCEPTION','BOOK_OPEN','BOOK_CLOSE'));
GO

/* =====================================================================
   PHẦN 2. CƠ QUAN QUẢN LÝ SỔ (managing_org_id) VÀ SỔ VĂN BẢN (đặc tả §1.1, §1.2, §2.1)
   ===================================================================== */

-- 2.1 Cơ quan quản lý mặc định = Phòng Văn hóa – Xã hội
IF NOT EXISTS (SELECT 1 FROM dbo.organizations WHERE name = N'Phòng Văn hóa – Xã hội')
    INSERT INTO dbo.organizations (name, short_name, org_type) VALUES (N'Phòng Văn hóa – Xã hội', N'VHXH', 'INTERNAL');
IF NOT EXISTS (SELECT 1 FROM dbo.system_settings WHERE setting_key = 'MANAGING_ORG_ID')
    INSERT INTO dbo.system_settings (setting_key, setting_value, description)
    SELECT 'MANAGING_ORG_ID', CAST(org_id AS NVARCHAR(20)), N'Cơ quan quản lý sổ mặc định (Phòng VH-XH)'
    FROM dbo.organizations WHERE name = N'Phòng Văn hóa – Xã hội';
GO

-- 2.2 Cột managing_org_id (NOT NULL, mặc định = Phòng VH-XH) cho sổ và văn bản.
--     Mặc định là một hằng số nên phải tạo bằng SQL động.
DECLARE @org NVARCHAR(20) = (SELECT setting_value FROM dbo.system_settings WHERE setting_key = 'MANAGING_ORG_ID');
IF COL_LENGTH('dbo.document_books', 'managing_org_id') IS NULL
    EXEC (N'ALTER TABLE dbo.document_books ADD managing_org_id INT NOT NULL
            CONSTRAINT DF_document_books_managing_org DEFAULT (' + @org + N')
            CONSTRAINT FK_document_books_managing_org REFERENCES dbo.organizations(org_id);');
IF COL_LENGTH('dbo.documents', 'managing_org_id') IS NULL
    EXEC (N'ALTER TABLE dbo.documents ADD managing_org_id INT NOT NULL
            CONSTRAINT DF_documents_managing_org DEFAULT (' + @org + N')
            CONSTRAINT FK_documents_managing_org REFERENCES dbo.organizations(org_id);');
GO

-- 2.3 Sổ: định danh theo bộ tứ (managing_org_id, book_year, direction, code); 4 mã sổ;
--     is_secret = sổ dành cho văn bản bí mật nhà nước; thời điểm / người khóa sổ.
IF EXISTS (SELECT 1 FROM sys.key_constraints WHERE name = 'UQ_document_books')
    ALTER TABLE dbo.document_books DROP CONSTRAINT UQ_document_books;
IF NOT EXISTS (SELECT 1 FROM sys.key_constraints WHERE name = 'UQ_document_books_org_year_dir_code')
    ALTER TABLE dbo.document_books
        ADD CONSTRAINT UQ_document_books_org_year_dir_code UNIQUE (managing_org_id, book_year, direction, code);
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_document_books_code')
    ALTER TABLE dbo.document_books WITH CHECK ADD CONSTRAINT CK_document_books_code CHECK (
        (code IN ('SDEN','SDEN_MAT') AND direction = 'IN') OR (code IN ('SDI','SDI_MAT') AND direction = 'OUT'));
IF COL_LENGTH('dbo.document_books', 'is_secret') IS NULL
    ALTER TABLE dbo.document_books ADD is_secret AS (CAST(CASE WHEN code LIKE '%[_]MAT' THEN 1 ELSE 0 END AS BIT));
IF COL_LENGTH('dbo.document_books', 'closed_at') IS NULL
    ALTER TABLE dbo.document_books ADD closed_at DATETIME2(0) NULL;
IF COL_LENGTH('dbo.document_books', 'closed_by') IS NULL
    ALTER TABLE dbo.document_books ADD closed_by INT NULL CONSTRAINT FK_document_books_closed_by REFERENCES dbo.users(user_id);
GO

/* =====================================================================
   PHẦN 3. CỘT MỚI CỦA dbo.documents (đặc tả §1.1, §3.1, §4.1, §4.2)
   ===================================================================== */

-- 3.1 Phân loại: thêm RESTRICTED (hạn chế nội bộ) vào security_level; độ khẩn thêm Thượng khẩn
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_documents_security')
    ALTER TABLE dbo.documents DROP CONSTRAINT CK_documents_security;
ALTER TABLE dbo.documents WITH CHECK ADD CONSTRAINT CK_documents_security
    CHECK (security_level IN ('NORMAL','RESTRICTED','CONFIDENTIAL','SECRET','TOP_SECRET'));
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_documents_urgency')
    ALTER TABLE dbo.documents DROP CONSTRAINT CK_documents_urgency;
ALTER TABLE dbo.documents WITH CHECK ADD CONSTRAINT CK_documents_urgency
    CHECK (urgency IN ('NORMAL','URGENT','TOP_URGENT','EXPRESS'));   -- Thường, Khẩn, Thượng khẩn, Hỏa tốc
GO
IF COL_LENGTH('dbo.documents', 'access_class') IS NULL
    ALTER TABLE dbo.documents ADD access_class AS
        (CAST(CASE WHEN security_level = 'NORMAL' THEN 'PUBLIC' ELSE 'RESTRICTED' END AS VARCHAR(15)));
IF COL_LENGTH('dbo.documents', 'state_secret_level') IS NULL
    ALTER TABLE dbo.documents ADD state_secret_level AS
        (CAST(CASE WHEN security_level IN ('CONFIDENTIAL','SECRET','TOP_SECRET') THEN security_level ELSE 'NONE' END AS VARCHAR(15)));
GO

-- 3.2 Trạng thái văn bản đi theo vòng đời §4.2: thêm SIGNED (đã ký), NUMBERED (đã cấp số),
--     READY_TO_SEND (đã làm thủ tục, chờ gửi)
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_documents_status')
    ALTER TABLE dbo.documents DROP CONSTRAINT CK_documents_status;
ALTER TABLE dbo.documents WITH CHECK ADD CONSTRAINT CK_documents_status CHECK (
    (direction = 'IN'  AND status IN ('RECEIVED','REGISTERED','WAIT_DIRECTION','PROCESSING','COMPLETED')) OR
    (direction = 'OUT' AND status IN ('DRAFT','PENDING_APPROVAL','RETURNED','APPROVED','SIGNED',
                                      'NUMBERED','READY_TO_SEND','ISSUED','CANCELLED')));
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_documents_numbered')
    ALTER TABLE dbo.documents DROP CONSTRAINT CK_documents_numbered;
ALTER TABLE dbo.documents WITH CHECK ADD CONSTRAINT CK_documents_numbered CHECK (
    status NOT IN ('REGISTERED','WAIT_DIRECTION','PROCESSING','COMPLETED','NUMBERED','READY_TO_SEND','ISSUED')
    OR book_number IS NOT NULL);
GO

-- 3.3 Cột mới
IF COL_LENGTH('dbo.documents', 'page_count') IS NULL
    ALTER TABLE dbo.documents ADD page_count SMALLINT NULL CONSTRAINT CK_documents_page_count CHECK (page_count > 0);  -- số tờ
IF COL_LENGTH('dbo.documents', 'copy_count') IS NULL
    ALTER TABLE dbo.documents ADD copy_count SMALLINT NULL CONSTRAINT CK_documents_copy_count CHECK (copy_count > 0);  -- số bản
IF COL_LENGTH('dbo.documents', 'received_via') IS NULL
    ALTER TABLE dbo.documents ADD received_via VARCHAR(10) NULL
        CONSTRAINT CK_documents_received_via CHECK (received_via IN ('POST','EMAIL','HAND','SYSTEM','FAX'));
IF COL_LENGTH('dbo.documents', 'note') IS NULL
    ALTER TABLE dbo.documents ADD note NVARCHAR(500) NULL;
-- vào sổ (tách khỏi thời điểm nhận thực tế received_at)
IF COL_LENGTH('dbo.documents', 'registered_at') IS NULL
    ALTER TABLE dbo.documents ADD registered_at DATETIME2(0) NULL;
IF COL_LENGTH('dbo.documents', 'registered_by') IS NULL
    ALTER TABLE dbo.documents ADD registered_by INT NULL CONSTRAINT FK_documents_registered_by REFERENCES dbo.users(user_id);
-- ký (văn bản đi)
IF COL_LENGTH('dbo.documents', 'signed_at') IS NULL
    ALTER TABLE dbo.documents ADD signed_at DATETIME2(0) NULL;
-- xác minh văn bản đến thiếu số ký hiệu / ngày (đặc tả §2.2)
IF COL_LENGTH('dbo.documents', 'verification_note') IS NULL
    ALTER TABLE dbo.documents ADD verification_note NVARCHAR(500) NULL;
IF COL_LENGTH('dbo.documents', 'verified_at') IS NULL
    ALTER TABLE dbo.documents ADD verified_at DATETIME2(0) NULL;
IF COL_LENGTH('dbo.documents', 'verified_by') IS NULL
    ALTER TABLE dbo.documents ADD verified_by INT NULL CONSTRAINT FK_documents_verified_by REFERENCES dbo.users(user_id);
-- văn bản sửa đổi / thay thế / đính chính / thu hồi văn bản khác (đặc tả §2.3, NT-10)
IF COL_LENGTH('dbo.documents', 'related_document_id') IS NULL
    ALTER TABLE dbo.documents ADD related_document_id INT NULL
        CONSTRAINT FK_documents_related REFERENCES dbo.documents(document_id);
IF COL_LENGTH('dbo.documents', 'relation_type') IS NULL
    ALTER TABLE dbo.documents ADD relation_type VARCHAR(10) NULL
        CONSTRAINT CK_documents_relation_type CHECK (relation_type IN ('AMENDS','REPLACES','CORRECTS','RECALLS'));
IF COL_LENGTH('dbo.documents', 'recalled_at') IS NULL
    ALTER TABLE dbo.documents ADD recalled_at DATETIME2(0) NULL;
IF COL_LENGTH('dbo.documents', 'recalled_by') IS NULL
    ALTER TABLE dbo.documents ADD recalled_by INT NULL CONSTRAINT FK_documents_recalled_by REFERENCES dbo.users(user_id);
GO
-- ràng buộc giữa các cột vừa thêm (batch riêng)
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_documents_received_via_in')
    ALTER TABLE dbo.documents WITH CHECK ADD CONSTRAINT CK_documents_received_via_in CHECK (direction = 'IN' OR received_via IS NULL);
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_documents_relation_pair')
    ALTER TABLE dbo.documents WITH CHECK ADD CONSTRAINT CK_documents_relation_pair CHECK (
        (related_document_id IS NULL AND relation_type IS NULL) OR (related_document_id IS NOT NULL AND relation_type IS NOT NULL));
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_documents_recalled')
    ALTER TABLE dbo.documents WITH CHECK ADD CONSTRAINT CK_documents_recalled CHECK (
        (recalled_at IS NULL AND recalled_by IS NULL) OR (recalled_at IS NOT NULL AND recalled_by IS NOT NULL AND status = 'ISSUED'));
GO

-- 3.4 Chuyển dữ liệu cũ
--  a) Văn bản S1 đánh dấu "mật" nhưng đang nằm trong sổ thường -> hạn chế nội bộ (RESTRICTED).
--     Luồng bí mật nhà nước dùng dữ liệu giả lập mới với sổ SDEN_MAT / SDI_MAT (đặc tả §3.1).
UPDATE d SET security_level = 'RESTRICTED'
FROM dbo.documents d JOIN dbo.document_books b ON b.book_id = d.book_id
WHERE d.security_level IN ('CONFIDENTIAL','SECRET','TOP_SECRET') AND b.code NOT LIKE '%[_]MAT';
--  b) Thời điểm / người vào sổ: lấy từ nhật ký REGISTER, không có thì lấy lúc nhận
UPDATE d
SET registered_at = COALESCE(l.created_at, d.received_at),
    registered_by = COALESCE(l.user_id, d.created_by)
FROM dbo.documents d
OUTER APPLY (SELECT TOP (1) created_at, user_id FROM dbo.audit_logs
             WHERE action = 'REGISTER' AND entity_type = 'DOCUMENT' AND entity_id = d.document_id
             ORDER BY log_id DESC) l
WHERE d.direction = 'IN' AND d.book_number IS NOT NULL AND d.registered_at IS NULL;
--  c) Thời điểm ký: lấy từ lượt trình được duyệt
UPDATE d
SET signed_at = COALESCE(a.decided_at, d.updated_at, d.created_at)
FROM dbo.documents d
OUTER APPLY (SELECT MAX(decided_at) AS decided_at FROM dbo.approval_requests
             WHERE document_id = d.document_id AND status = 'APPROVED') a
WHERE d.direction = 'OUT' AND d.signed_by IS NOT NULL AND d.signed_at IS NULL;
GO

/* =====================================================================
   PHẦN 4. TỆP ĐÍNH KÈM VÀ CẤP QUYỀN ĐÍCH DANH
   ===================================================================== */
-- MAIN = văn bản chính (bản scan / bản ký), APPENDIX = phụ lục, ATTACH = tài liệu kèm
IF COL_LENGTH('dbo.attachments', 'attachment_kind') IS NULL
    ALTER TABLE dbo.attachments ADD attachment_kind VARCHAR(10) NOT NULL
        CONSTRAINT DF_attachments_kind DEFAULT ('ATTACH')      -- cột NOT NULL: dòng cũ tự nhận 'ATTACH'
        CONSTRAINT CK_attachments_kind CHECK (attachment_kind IN ('MAIN','APPENDIX','ATTACH'));
IF COL_LENGTH('dbo.attachments', 'description') IS NULL
    ALTER TABLE dbo.attachments ADD description NVARCHAR(300) NULL;
IF COL_LENGTH('dbo.attachments', 'deleted_by') IS NULL
    ALTER TABLE dbo.attachments ADD deleted_by INT NULL CONSTRAINT FK_attachments_deleted_by REFERENCES dbo.users(user_id);
-- cấp quyền đích danh có thể "chỉ xem trích yếu, không tải tệp" (đặc tả NT-05)
IF COL_LENGTH('dbo.document_access_grants', 'can_download') IS NULL
    ALTER TABLE dbo.document_access_grants ADD can_download BIT NOT NULL
        CONSTRAINT DF_document_access_grants_download DEFAULT (1);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_attachments_version' AND object_id = OBJECT_ID(N'dbo.attachments'))
    CREATE INDEX IX_attachments_version ON dbo.attachments (version_id) WHERE version_id IS NOT NULL;
GO

/* =====================================================================
   PHẦN 5. NƠI NHẬN – THEO DÕI CHUYỂN PHÁT RIÊNG TỪNG NƠI (đặc tả §1.2, §2.3, NT-09)
   ===================================================================== */
IF COL_LENGTH('dbo.document_recipients', 'channel') IS NULL
    ALTER TABLE dbo.document_recipients ADD channel VARCHAR(10) NULL
        CONSTRAINT CK_document_recipients_channel CHECK (channel IN ('POST','EMAIL','HAND','SYSTEM','FAX'));
IF COL_LENGTH('dbo.document_recipients', 'delivery_status') IS NULL
    ALTER TABLE dbo.document_recipients ADD delivery_status VARCHAR(10) NOT NULL
        CONSTRAINT DF_document_recipients_status DEFAULT ('WAITING')
        CONSTRAINT CK_document_recipients_status CHECK (delivery_status IN ('WAITING','DELIVERED','CONFIRMED','FAILED','UNKNOWN'));
IF COL_LENGTH('dbo.document_recipients', 'attempt_count') IS NULL
    ALTER TABLE dbo.document_recipients ADD attempt_count INT NOT NULL CONSTRAINT DF_document_recipients_attempt DEFAULT (0);
IF COL_LENGTH('dbo.document_recipients', 'confirmed_at') IS NULL
    ALTER TABLE dbo.document_recipients ADD confirmed_at DATETIME2(0) NULL;
IF COL_LENGTH('dbo.document_recipients', 'evidence') IS NULL
    ALTER TABLE dbo.document_recipients ADD evidence NVARCHAR(500) NULL;     -- chứng cứ bàn giao
IF COL_LENGTH('dbo.document_recipients', 'last_error') IS NULL
    ALTER TABLE dbo.document_recipients ADD last_error NVARCHAR(300) NULL;
GO
UPDATE dbo.document_recipients SET delivery_status = 'DELIVERED', attempt_count = 1
WHERE sent_at IS NOT NULL AND delivery_status = 'WAITING' AND attempt_count = 0;
GO

/* =====================================================================
   PHẦN 6. BẢNG MỚI
   ===================================================================== */

-- 6.1 Lịch sử trạng thái văn bản (ghi tự động bằng trigger ở PHẦN 7)
IF OBJECT_ID(N'dbo.document_status_history', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.document_status_history (
        history_id    BIGINT IDENTITY(1,1) NOT NULL,
        document_id   INT NOT NULL,
        old_status    VARCHAR(20) NULL,          -- NULL = lúc tạo văn bản
        new_status    VARCHAR(20) NOT NULL,
        changed_by    INT NULL,
        changed_at    DATETIME2(0) NOT NULL CONSTRAINT DF_document_status_history_at DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_document_status_history PRIMARY KEY (history_id),
        CONSTRAINT FK_document_status_history_documents FOREIGN KEY (document_id) REFERENCES dbo.documents(document_id),
        CONSTRAINT FK_document_status_history_users     FOREIGN KEY (changed_by)  REFERENCES dbo.users(user_id)
    );
    CREATE INDEX IX_document_status_history_doc ON dbo.document_status_history (document_id, changed_at);
    INSERT INTO dbo.document_status_history (document_id, old_status, new_status, changed_by, changed_at)
    SELECT document_id, NULL, status, COALESCE(updated_by, created_by), COALESCE(updated_at, created_at)
    FROM dbo.documents;
END;
GO

-- 6.2 Các lần nhận một văn bản đến (đặc tả §2.2: bản gửi lại -> ghi thêm lần nhận trên hồ sơ cũ)
IF OBJECT_ID(N'dbo.document_receipts', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.document_receipts (
        receipt_id    INT IDENTITY(1,1) NOT NULL,
        document_id   INT NOT NULL,
        received_at   DATETIME2(0) NOT NULL,
        received_via  VARCHAR(10) NULL,
        received_by   INT NOT NULL,
        is_original   BIT NOT NULL CONSTRAINT DF_document_receipts_original DEFAULT (0),
        note          NVARCHAR(500) NULL,
        created_at    DATETIME2(0) NOT NULL CONSTRAINT DF_document_receipts_created DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_document_receipts PRIMARY KEY (receipt_id),
        CONSTRAINT FK_document_receipts_documents FOREIGN KEY (document_id) REFERENCES dbo.documents(document_id),
        CONSTRAINT FK_document_receipts_users     FOREIGN KEY (received_by) REFERENCES dbo.users(user_id),
        CONSTRAINT CK_document_receipts_via CHECK (received_via IN ('POST','EMAIL','HAND','SYSTEM','FAX'))
    );
    CREATE UNIQUE INDEX UX_document_receipts_original ON dbo.document_receipts (document_id) WHERE is_original = 1;
    CREATE INDEX IX_document_receipts_doc ON dbo.document_receipts (document_id, received_at);
END;
GO

-- 6.3 Khóa yêu cầu (idempotency key) cho vào sổ / cấp số: gửi lại cùng khóa -> trả kết quả cũ
IF OBJECT_ID(N'dbo.request_keys', N'U') IS NULL
    CREATE TABLE dbo.request_keys (
        request_key     VARCHAR(64)  NOT NULL,
        operation       VARCHAR(20)  NOT NULL,
        document_id     INT NOT NULL,
        user_id         INT NOT NULL,
        result_book_id  INT NULL,
        result_number   INT NULL,
        result_symbol   NVARCHAR(60) NULL,
        created_at      DATETIME2(0) NOT NULL CONSTRAINT DF_request_keys_created DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_request_keys PRIMARY KEY (request_key),
        CONSTRAINT FK_request_keys_documents FOREIGN KEY (document_id) REFERENCES dbo.documents(document_id),
        CONSTRAINT FK_request_keys_users     FOREIGN KEY (user_id)     REFERENCES dbo.users(user_id),
        CONSTRAINT CK_request_keys_operation CHECK (operation IN ('REGISTER_IN','NUMBER_OUT'))
    );
GO

/* =====================================================================
   PHẦN 7. TRIGGER TRÊN dbo.documents – quy tắc cấp số, khóa định danh, lịch sử
   ===================================================================== */
CREATE OR ALTER TRIGGER dbo.tr_documents_numbering_and_history
ON dbo.documents
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;

    -- §4.4 Khóa bất biến: sau khi vào sổ / cấp số thì sổ, số, số ký hiệu, cơ quan ban hành,
    --      ngày văn bản, ngày nhận (VB đến) không ai sửa được, kể cả sửa thẳng bảng.
    IF EXISTS (
        SELECT 1 FROM inserted i JOIN deleted d ON d.document_id = i.document_id
        WHERE d.book_number IS NOT NULL
          AND EXISTS (SELECT i.book_id, i.book_number, i.symbol, i.issuing_org_id, i.issued_date,
                             CASE WHEN i.direction = 'IN' THEN i.received_at END
                      EXCEPT
                      SELECT d.book_id, d.book_number, d.symbol, d.issuing_org_id, d.issued_date,
                             CASE WHEN d.direction = 'IN' THEN d.received_at END))
        THROW 50409, N'Văn bản đã vào sổ / đã cấp số: sổ, số, số ký hiệu, cơ quan ban hành, ngày văn bản và ngày nhận đã bị khóa.', 1;

    -- Số phải do hệ thống cấp: không lớn hơn số cuối cùng sổ đã cấp
    IF EXISTS (
        SELECT 1 FROM inserted i JOIN dbo.document_books b ON b.book_id = i.book_id
        WHERE i.book_number IS NOT NULL AND i.book_number > b.last_number)
        THROW 50400, N'Số trong sổ phải do hệ thống cấp (sp_next_book_number), không được nhập tay vượt số cuối của sổ.', 1;

    -- Năm của sổ = năm nhận thực tế (VB đến) / năm ban hành (VB đi)
    IF EXISTS (
        SELECT 1 FROM inserted i JOIN dbo.document_books b ON b.book_id = i.book_id
        WHERE i.book_number IS NOT NULL
          AND b.book_year <> YEAR(CASE WHEN i.direction = 'IN' THEN i.received_at
                                       ELSE COALESCE(CAST(i.issued_date AS DATETIME2(0)), i.issued_at) END))
        THROW 50400, N'Năm của sổ phải trùng năm nhận (văn bản đến) hoặc năm ban hành (văn bản đi).', 1;

    -- Văn bản bí mật nhà nước chỉ vào sổ MAT; văn bản thường / hạn chế không vào sổ MAT
    IF EXISTS (
        SELECT 1 FROM inserted i JOIN dbo.document_books b ON b.book_id = i.book_id
        WHERE i.book_number IS NOT NULL
          AND b.is_secret <> CASE WHEN i.security_level IN ('CONFIDENTIAL','SECRET','TOP_SECRET') THEN 1 ELSE 0 END)
        THROW 50400, N'Văn bản bí mật nhà nước phải vào sổ mật (SDEN_MAT / SDI_MAT) và ngược lại.', 1;

    -- Sổ phải thuộc cùng cơ quan quản lý với văn bản
    IF EXISTS (
        SELECT 1 FROM inserted i JOIN dbo.document_books b ON b.book_id = i.book_id
        WHERE b.managing_org_id <> i.managing_org_id)
        THROW 50400, N'Sổ không thuộc cơ quan quản lý của văn bản.', 1;

    -- Lịch sử trạng thái: ghi khi tạo mới hoặc khi trạng thái thực sự đổi
    INSERT INTO dbo.document_status_history (document_id, old_status, new_status, changed_by)
    SELECT i.document_id, d.status, i.status, COALESCE(i.updated_by, i.created_by)
    FROM inserted i
    LEFT JOIN deleted d ON d.document_id = i.document_id
    WHERE d.document_id IS NULL OR d.status <> i.status;
END;
GO

/* =====================================================================
   PHẦN 8. QUYỀN XEM / TẢI (cập nhật hàm của S1)
   Giữ nguyên quy tắc S1; thay đổi duy nhất: người có căn cứ DUY NHẤT là cấp quyền đích danh
   với can_download = 0 thì xem được hồ sơ nhưng không tải được tệp (đặc tả NT-05).
   ===================================================================== */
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
        NOT (d.direction = 'OUT' AND d.status IN ('DRAFT','RETURNED','CANCELLED')
             AND d.created_by <> @user_id AND c.role_code NOT IN ('TP','PTP')
             AND ISNULL(rel.is_related, 0) = 0)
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

/* =====================================================================
   PHẦN 9. SỔ VĂN BẢN: CẤP SỐ, MỞ SỔ NĂM, KHÓA SỔ, DANH SÁCH NGOẠI LỆ (đặc tả §2.1)
   ===================================================================== */

-- 9.1 Cấp số tiếp theo (thay bản S1): phân biệt sổ không tồn tại (404) và sổ đã khóa (400).
--     Phải gọi BÊN TRONG transaction của thủ tục gọi nó.
CREATE OR ALTER PROCEDURE dbo.sp_next_book_number
    @book_id  INT,
    @number   INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET @number = NULL;
    DECLARE @active BIT, @year SMALLINT;
    SELECT @active = is_active, @year = book_year FROM dbo.document_books WITH (UPDLOCK, ROWLOCK) WHERE book_id = @book_id;
    IF @active IS NULL
        THROW 50404, N'Sổ văn bản không tồn tại.', 1;
    IF @active = 0
    BEGIN
        DECLARE @m NVARCHAR(200) = CONCAT(N'Sổ văn bản năm ', @year, N' đã khóa, không cấp số được.');
        THROW 50400, @m, 1;
    END;
    UPDATE dbo.document_books WITH (ROWLOCK)
    SET @number = last_number = last_number + 1
    WHERE book_id = @book_id;
END;
GO

-- 9.2 Mở sổ của một năm: SDEN, SDI, SDEN_MAT, SDI_MAT (chạy lại không tạo trùng)
CREATE OR ALTER PROCEDURE dbo.sp_ensure_year_books
    @user_id          INT,
    @role_id          INT,
    @year             SMALLINT = NULL,      -- NULL = năm hiện tại
    @managing_org_id  INT = NULL            -- NULL = Phòng VH-XH
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    SET @year = ISNULL(@year, YEAR(SYSDATETIME()));
    SET @managing_org_id = ISNULL(@managing_org_id, dbo.fn_setting_int('MANAGING_ORG_ID'));
    IF dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'C') = 0
        THROW 50403, N'Chỉ văn thư (CV Nội vụ) hoặc Trưởng phòng được mở sổ văn bản.', 1;
    IF @year NOT BETWEEN 2000 AND YEAR(SYSDATETIME()) + 1
        THROW 50400, N'Năm mở sổ không hợp lệ.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.organizations WHERE org_id = @managing_org_id)
        THROW 50400, N'Cơ quan quản lý sổ không hợp lệ.', 1;

    DECLARE @books TABLE (code VARCHAR(20), direction CHAR(3), name NVARCHAR(150));
    INSERT INTO @books VALUES
        ('SDEN',     'IN',  CONCAT(N'Sổ đăng ký văn bản đến năm ', @year)),
        ('SDI',      'OUT', CONCAT(N'Sổ đăng ký văn bản đi năm ', @year)),
        ('SDEN_MAT', 'IN',  CONCAT(N'Sổ đăng ký văn bản mật đến năm ', @year)),
        ('SDI_MAT',  'OUT', CONCAT(N'Sổ đăng ký văn bản mật đi năm ', @year));

    BEGIN TRAN;
    INSERT INTO dbo.document_books (code, name, direction, book_year, managing_org_id)
    SELECT n.code, n.name, n.direction, @year, @managing_org_id
    FROM @books n
    WHERE NOT EXISTS (SELECT 1 FROM dbo.document_books b WITH (UPDLOCK, HOLDLOCK)
                      WHERE b.managing_org_id = @managing_org_id AND b.book_year = @year
                        AND b.direction = n.direction AND b.code = n.code);
    IF @@ROWCOUNT > 0
    BEGIN
        DECLARE @d NVARCHAR(MAX) = (SELECT @year AS [year], @managing_org_id AS managing_org_id FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'BOOK_OPEN', 'BOOK', NULL, @d;
    END;
    COMMIT;

    SELECT book_id, code, name, direction, book_year, last_number, is_active
    FROM dbo.document_books
    WHERE book_year = @year AND managing_org_id = @managing_org_id
    ORDER BY direction, code;
END;
GO

-- 9.3 Khóa sổ (hết năm) / mở lại sổ để xử lý ngoại lệ (chỉ Trưởng phòng mở lại)
CREATE OR ALTER PROCEDURE dbo.sp_set_book_status
    @user_id   INT,
    @role_id   INT,
    @book_id   INT,
    @is_active BIT,
    @reason    NVARCHAR(300) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @role_code VARCHAR(20) = (SELECT role_code FROM dbo.fn_user_context(@user_id, @role_id));
    IF dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'C') = 0
        THROW 50403, N'Chỉ văn thư hoặc Trưởng phòng được khóa sổ.', 1;
    IF @is_active = 1 AND ISNULL(@role_code, '') <> 'TP'
        THROW 50403, N'Chỉ Trưởng phòng được mở lại sổ đã khóa.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.document_books WHERE book_id = @book_id)
        THROW 50404, N'Sổ văn bản không tồn tại.', 1;
    IF LEN(LTRIM(RTRIM(ISNULL(@reason, N'')))) = 0
        THROW 50400, N'Phải ghi lý do khóa / mở sổ.', 1;

    BEGIN TRAN;
    UPDATE dbo.document_books
    SET is_active = @is_active,
        closed_at = CASE WHEN @is_active = 0 THEN SYSDATETIME() END,
        closed_by = CASE WHEN @is_active = 0 THEN @user_id END
    WHERE book_id = @book_id AND is_active <> @is_active;
    IF @@ROWCOUNT > 0
    BEGIN
        DECLARE @d NVARCHAR(MAX) = (SELECT @reason AS reason FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        DECLARE @act VARCHAR(20) = IIF(@is_active = 1, 'BOOK_OPEN', 'BOOK_CLOSE');
        EXEC dbo.sp_write_audit @user_id, @role_id, @act, 'BOOK', @book_id, @d;
    END;
    COMMIT;
END;
GO

-- 9.4 Danh sách ngoại lệ chờ người phụ trách sổ xử lý (đặc tả §2.1, §2.2, NT-02, NT-04):
--     văn bản đến đã nhận nhưng chưa vào sổ được vì cần xác minh / chưa có sổ / sổ năm nhận đã khóa
CREATE OR ALTER VIEW dbo.v_register_exceptions
AS
    SELECT d.document_id, d.symbol, d.summary, d.issuing_org_id, d.issued_date, d.received_at,
           YEAR(d.received_at) AS receive_year, d.urgency, d.security_level, d.verification_note,
           CASE WHEN (d.symbol IS NULL OR d.issued_date IS NULL) AND d.verified_at IS NULL THEN 'NEED_VERIFICATION'
                WHEN b.book_id IS NULL THEN 'NO_BOOK'
                ELSE 'BOOK_CLOSED' END AS reason_code,
           b.book_id AS expected_book_id
    FROM dbo.documents d
    OUTER APPLY (SELECT TOP (1) bk.book_id, bk.is_active
                 FROM dbo.document_books bk
                 WHERE bk.direction = 'IN' AND bk.managing_org_id = d.managing_org_id
                   AND bk.book_year = YEAR(d.received_at)
                   AND bk.code = CASE WHEN d.security_level IN ('CONFIDENTIAL','SECRET','TOP_SECRET')
                                      THEN 'SDEN_MAT' ELSE 'SDEN' END) b
    WHERE d.direction = 'IN' AND d.status = 'RECEIVED'
      AND (((d.symbol IS NULL OR d.issued_date IS NULL) AND d.verified_at IS NULL)
           OR b.book_id IS NULL OR b.is_active = 0);
GO

/* =====================================================================
   PHẦN 10. VĂN BẢN ĐẾN: TIẾP NHẬN, XÁC MINH, VÀO SỔ, HIỆU CHỈNH
   ===================================================================== */

-- 10.1 Quy đổi (access_class, state_secret_level) -> security_level
CREATE OR ALTER FUNCTION dbo.fn_security_level (@access_class VARCHAR(15), @state_secret_level VARCHAR(15))
RETURNS VARCHAR(12)
AS
BEGIN
    RETURN CASE
        WHEN ISNULL(@state_secret_level, 'NONE') IN ('CONFIDENTIAL','SECRET','TOP_SECRET') THEN @state_secret_level
        WHEN ISNULL(@state_secret_level, 'NONE') <> 'NONE' THEN NULL                       -- giá trị lạ -> NULL (thủ tục báo 400)
        WHEN ISNULL(@access_class, 'PUBLIC') = 'RESTRICTED' THEN 'RESTRICTED'
        WHEN ISNULL(@access_class, 'PUBLIC') = 'PUBLIC' THEN 'NORMAL'
        ELSE NULL END;
END;
GO

-- 10.2 Vào sổ văn bản đến (thay bản S1). @book_id NULL = tự chọn sổ đến (thường / mật) của năm nhận.
--      @request_key: gửi lại cùng khóa -> trả lại đúng số đã cấp (không báo lỗi).
CREATE OR ALTER PROCEDURE dbo.sp_register_incoming
    @user_id      INT,
    @role_id      INT,
    @document_id  INT,
    @book_id      INT = NULL,
    @book_number  INT OUTPUT,
    @request_key  VARCHAR(64) = NULL,
    @ip_address   VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    SET @book_number = NULL;
    DECLARE @status VARCHAR(20), @received DATETIME2(0), @secret BIT, @org INT, @symbol NVARCHAR(60),
            @issued DATE, @verified DATETIME2(0), @k_op VARCHAR(20), @k_doc INT, @k_no INT;

    IF dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'S') = 0
       AND dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'C') = 0
        THROW 50403, N'Chỉ CV Nội vụ (đầu mối) hoặc Trưởng phòng được vào sổ văn bản đến.', 1;
    SELECT @status = d.status, @received = d.received_at, @org = d.managing_org_id, @symbol = d.symbol,
           @issued = d.issued_date, @verified = d.verified_at,
           @secret = CASE WHEN d.security_level IN ('CONFIDENTIAL','SECRET','TOP_SECRET') THEN 1 ELSE 0 END
    FROM dbo.documents d
    JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = d.document_id
    WHERE d.document_id = @document_id AND d.direction = 'IN';
    IF @status IS NULL
        THROW 50404, N'Không tìm thấy văn bản đến.', 1;

    -- gửi lại cùng khóa yêu cầu
    IF @request_key IS NOT NULL
    BEGIN
        SELECT @k_op = operation, @k_doc = document_id, @k_no = result_number FROM dbo.request_keys WHERE request_key = @request_key;
        IF @k_op IS NOT NULL
        BEGIN
            IF @k_op <> 'REGISTER_IN' OR @k_doc <> @document_id
                THROW 50409, N'Khóa yêu cầu đã được dùng cho thao tác khác.', 1;
            SET @book_number = @k_no;
            RETURN;
        END;
    END;

    IF @status <> 'RECEIVED'
        THROW 50409, N'Văn bản đã được vào sổ trước đó.', 1;
    IF (@symbol IS NULL OR @issued IS NULL) AND @verified IS NULL
        THROW 50400, N'Văn bản thiếu số ký hiệu hoặc ngày văn bản: văn thư phải xác minh (sp_verify_incoming) trước khi vào sổ.', 1;

    IF @book_id IS NULL
        SELECT @book_id = book_id FROM dbo.document_books
        WHERE direction = 'IN' AND managing_org_id = @org AND book_year = YEAR(@received)
          AND code = IIF(@secret = 1, 'SDEN_MAT', 'SDEN');
    IF @book_id IS NULL
    BEGIN
        DECLARE @m1 NVARCHAR(200) = CONCAT(N'Chưa mở sổ văn bản đến năm ', YEAR(@received), N' (gọi sp_ensure_year_books).');
        THROW 50404, @m1, 1;
    END;
    IF NOT EXISTS (SELECT 1 FROM dbo.document_books
                   WHERE book_id = @book_id AND direction = 'IN' AND book_year = YEAR(@received))
        THROW 50400, N'Sổ không phải sổ văn bản đến của năm nhận văn bản.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.document_books WHERE book_id = @book_id AND is_secret = @secret AND managing_org_id = @org)
        THROW 50400, N'Văn bản bí mật nhà nước phải vào sổ mật, văn bản khác vào sổ thường của cơ quan quản lý.', 1;
    IF EXISTS (SELECT 1 FROM dbo.document_books WHERE book_id = @book_id AND is_active = 0)
    BEGIN
        -- §2.2: sổ năm nhận đã khóa -> giữ RECEIVED, ghi nhật ký, chuyển danh sách ngoại lệ (v_register_exceptions)
        DECLARE @ex NVARCHAR(MAX) = (SELECT @book_id AS book_id, 'BOOK_CLOSED' AS reason FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'REGISTER_EXCEPTION', 'DOCUMENT', @document_id, @ex, @ip_address;
        DECLARE @m2 NVARCHAR(300) = CONCAT(N'Sổ đến năm ', YEAR(@received),
            N' đã khóa: văn bản giữ trạng thái Đã tiếp nhận và được chuyển vào danh sách ngoại lệ chờ người phụ trách sổ xử lý.');
        THROW 50400, @m2, 1;
    END;

    BEGIN TRY
        BEGIN TRAN;
        -- khóa dòng văn bản; hai máy bấm cùng lúc thì máy sau thấy trạng thái đã đổi
        IF NOT EXISTS (SELECT 1 FROM dbo.documents WITH (UPDLOCK, ROWLOCK)
                       WHERE document_id = @document_id AND status = 'RECEIVED')
        BEGIN
            SELECT @k_no = result_number FROM dbo.request_keys
            WHERE request_key = @request_key AND operation = 'REGISTER_IN' AND document_id = @document_id;
            IF @k_no IS NOT NULL BEGIN SET @book_number = @k_no; COMMIT; RETURN; END;
            THROW 50409, N'Văn bản đã được vào sổ trước đó.', 1;
        END;
        EXEC dbo.sp_next_book_number @book_id, @book_number OUTPUT;
        UPDATE dbo.documents
        SET book_id = @book_id, book_number = @book_number, status = 'REGISTERED',
            registered_at = SYSDATETIME(), registered_by = @user_id,      -- received_at giữ nguyên
            updated_by = @user_id, updated_at = SYSDATETIME()
        WHERE document_id = @document_id;
        IF @request_key IS NOT NULL
            INSERT INTO dbo.request_keys (request_key, operation, document_id, user_id, result_book_id, result_number)
            VALUES (@request_key, 'REGISTER_IN', @document_id, @user_id, @book_id, @book_number);
        DECLARE @detail NVARCHAR(MAX) = CONCAT(N'{"book_id":', @book_id, N',"book_number":', @book_number, N'}');
        EXEC dbo.sp_write_audit @user_id, @role_id, 'REGISTER', 'DOCUMENT', @document_id, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- 10.3 Tiếp nhận văn bản đến (trạng thái RECEIVED) + lần nhận gốc. @register = 1 thì vào sổ luôn.
--      Trùng (cơ quan + số ký hiệu + ngày): mặc định báo 409; @add_receipt_if_duplicate = 1 thì
--      ghi thêm một lần nhận vào hồ sơ cũ và trả về hồ sơ cũ (@is_duplicate = 1).
--      Thiếu số ký hiệu / ngày văn bản: được tiếp nhận nếu ghi @verification_note (lý do cần xác minh).
CREATE OR ALTER PROCEDURE dbo.sp_receive_incoming
    @user_id                   INT,
    @role_id                   INT,
    @doc_type_id               INT,
    @field_id                  INT,
    @summary                   NVARCHAR(500),
    @issuing_org_id            INT,
    @symbol                    NVARCHAR(60)  = NULL,
    @issued_date               DATE          = NULL,
    @received_at               DATETIME2(0)  = NULL,     -- NULL = bây giờ
    @signer_name               NVARCHAR(100) = NULL,
    @access_class              VARCHAR(15)   = 'PUBLIC', -- PUBLIC | RESTRICTED
    @state_secret_level        VARCHAR(15)   = 'NONE',   -- NONE | CONFIDENTIAL | SECRET | TOP_SECRET
    @urgency                   VARCHAR(10)   = 'NORMAL', -- NORMAL | URGENT | TOP_URGENT | EXPRESS
    @due_date                  DATE          = NULL,
    @page_count                SMALLINT      = NULL,
    @copy_count                SMALLINT      = NULL,
    @received_via              VARCHAR(10)   = NULL,
    @note                      NVARCHAR(500) = NULL,
    @verification_note         NVARCHAR(500) = NULL,
    @add_receipt_if_duplicate  BIT           = 0,
    @register                  BIT           = 0,
    @book_id                   INT           = NULL,
    @request_key               VARCHAR(64)   = NULL,
    @ip_address                VARCHAR(45)   = NULL,
    @document_id               INT OUTPUT,
    @book_number               INT OUTPUT,
    @is_duplicate              BIT = 0 OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    SET @document_id = NULL;
    SET @book_number = NULL;
    SET @is_duplicate = 0;
    SET @received_at = ISNULL(@received_at, SYSDATETIME());
    SET @summary     = NULLIF(LTRIM(RTRIM(@summary)), N'');
    SET @symbol      = NULLIF(REPLACE(LTRIM(RTRIM(@symbol)), N' ', N''), N'');   -- chuẩn hóa: bỏ mọi khoảng trắng
    SET @verification_note = NULLIF(LTRIM(RTRIM(@verification_note)), N'');
    DECLARE @security VARCHAR(12) = dbo.fn_security_level(@access_class, @state_secret_level);

    IF dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'S') = 0
       AND dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'C') = 0
        THROW 50403, N'Chỉ CV Nội vụ (đầu mối văn thư) hoặc Trưởng phòng được tiếp nhận văn bản đến.', 1;
    IF @summary IS NULL
        THROW 50400, N'Trích yếu không được để trống.', 1;
    IF @issuing_org_id IS NULL OR NOT EXISTS (SELECT 1 FROM dbo.organizations WHERE org_id = @issuing_org_id AND is_active = 1)
        THROW 50400, N'Cơ quan ban hành không hợp lệ.', 1;
    IF (@symbol IS NULL OR @issued_date IS NULL) AND @verification_note IS NULL
        THROW 50400, N'Thiếu số ký hiệu hoặc ngày văn bản: phải ghi lý do cần xác minh.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.document_types WHERE doc_type_id = @doc_type_id)
        THROW 50400, N'Loại văn bản không hợp lệ.', 1;
    IF NOT EXISTS (SELECT 1 FROM dbo.fields WHERE field_id = @field_id AND is_active = 1)
        THROW 50400, N'Lĩnh vực không hợp lệ.', 1;
    IF @security IS NULL
        THROW 50400, N'Mức tiếp cận hoặc độ mật không hợp lệ.', 1;
    IF @urgency NOT IN ('NORMAL','URGENT','TOP_URGENT','EXPRESS')
        THROW 50400, N'Độ khẩn không hợp lệ.', 1;
    IF @received_via IS NOT NULL AND @received_via NOT IN ('POST','EMAIL','HAND','SYSTEM','FAX')
        THROW 50400, N'Phương thức nhận không hợp lệ.', 1;
    IF @received_at > DATEADD(MINUTE, 5, SYSDATETIME())
        THROW 50400, N'Ngày nhận không được ở tương lai.', 1;
    IF @issued_date > CAST(@received_at AS DATE)
        THROW 50400, N'Ngày văn bản không được sau ngày nhận.', 1;
    IF @due_date IS NOT NULL AND @due_date < CAST(@received_at AS DATE)
        THROW 50400, N'Hạn xử lý không được trước ngày nhận.', 1;
    IF ISNULL(@page_count, 1) <= 0 OR ISNULL(@copy_count, 1) <= 0
        THROW 50400, N'Số tờ, số bản phải lớn hơn 0.', 1;

    -- chống trùng theo bộ ba đã chuẩn hóa
    DECLARE @dup INT = NULL;
    IF @symbol IS NOT NULL AND @issued_date IS NOT NULL
        SELECT TOP (1) @dup = document_id FROM dbo.documents
        WHERE direction = 'IN' AND issuing_org_id = @issuing_org_id AND issued_date = @issued_date
          AND REPLACE(symbol, N' ', N'') = @symbol;
    IF @dup IS NOT NULL AND @add_receipt_if_duplicate = 0
        THROW 50409, N'Văn bản này đã được tiếp nhận (trùng cơ quan ban hành, số ký hiệu và ngày văn bản).', 1;

    BEGIN TRY
        BEGIN TRAN;
        IF @dup IS NOT NULL
        BEGIN
            -- bản gửi lại: ghi thêm lần nhận trên hồ sơ cũ, không tạo hồ sơ mới
            INSERT INTO dbo.document_receipts (document_id, received_at, received_via, received_by, is_original, note)
            VALUES (@dup, @received_at, @received_via, @user_id, 0, NULLIF(LTRIM(RTRIM(@note)), N''));
            DECLARE @dd NVARCHAR(MAX) = (SELECT SCOPE_IDENTITY() AS receipt_id, @received_via AS received_via
                                         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
            EXEC dbo.sp_write_audit @user_id, @role_id, 'ADD_RECEIPT', 'DOCUMENT', @dup, @dd, @ip_address;
            SELECT @document_id = @dup, @is_duplicate = 1, @book_number = book_number
            FROM dbo.documents WHERE document_id = @dup;
            COMMIT;
            RETURN;
        END;

        INSERT INTO dbo.documents (direction, symbol, doc_type_id, summary, field_id, issuing_org_id, issued_date,
                                   received_at, signer_name, security_level, urgency, status, due_date,
                                   page_count, copy_count, received_via, note, verification_note, created_by)
        VALUES ('IN', @symbol, @doc_type_id, @summary, @field_id, @issuing_org_id, @issued_date,
                @received_at, NULLIF(LTRIM(RTRIM(@signer_name)), N''), @security, @urgency, 'RECEIVED', @due_date,
                @page_count, @copy_count, @received_via, NULLIF(LTRIM(RTRIM(@note)), N''), @verification_note, @user_id);
        SET @document_id = SCOPE_IDENTITY();
        INSERT INTO dbo.document_receipts (document_id, received_at, received_via, received_by, is_original)
        VALUES (@document_id, @received_at, @received_via, @user_id, 1);

        DECLARE @detail NVARCHAR(MAX) = (SELECT @symbol AS symbol, @issuing_org_id AS issuing_org_id,
                                                @security AS security_level, @urgency AS urgency
                                         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'CREATE', 'DOCUMENT', @document_id, @detail, @ip_address;

        IF @register = 1
            EXEC dbo.sp_register_incoming @user_id = @user_id, @role_id = @role_id, @document_id = @document_id,
                 @book_id = @book_id, @book_number = @book_number OUTPUT, @request_key = @request_key,
                 @ip_address = @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- 10.4 Xác minh văn bản đến thiếu số ký hiệu / ngày (bổ sung thông tin nếu xác minh được)
CREATE OR ALTER PROCEDURE dbo.sp_verify_incoming
    @user_id            INT,
    @role_id            INT,
    @document_id        INT,
    @verification_note  NVARCHAR(500),
    @symbol             NVARCHAR(60) = NULL,
    @issued_date        DATE         = NULL,
    @ip_address         VARCHAR(45)  = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @status VARCHAR(20), @org INT, @received DATETIME2(0), @o_symbol NVARCHAR(60), @o_issued DATE;
    SET @symbol = NULLIF(REPLACE(LTRIM(RTRIM(@symbol)), N' ', N''), N'');
    SET @verification_note = NULLIF(LTRIM(RTRIM(@verification_note)), N'');

    IF dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'C') = 0
        THROW 50403, N'Chỉ văn thư hoặc Trưởng phòng được xác minh văn bản đến.', 1;
    SELECT @status = d.status, @org = d.issuing_org_id, @received = d.received_at,
           @o_symbol = d.symbol, @o_issued = d.issued_date
    FROM dbo.documents d JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = d.document_id
    WHERE d.document_id = @document_id AND d.direction = 'IN';
    IF @status IS NULL
        THROW 50404, N'Không tìm thấy văn bản đến.', 1;
    IF @status <> 'RECEIVED'
        THROW 50409, N'Chỉ xác minh được văn bản chưa vào sổ.', 1;
    IF @verification_note IS NULL
        THROW 50400, N'Phải ghi kết quả xác minh.', 1;
    IF ISNULL(@issued_date, @o_issued) > CAST(@received AS DATE)
        THROW 50400, N'Ngày văn bản không được sau ngày nhận.', 1;
    IF ISNULL(@symbol, @o_symbol) IS NOT NULL AND ISNULL(@issued_date, @o_issued) IS NOT NULL
       AND EXISTS (SELECT 1 FROM dbo.documents
                   WHERE direction = 'IN' AND document_id <> @document_id AND issuing_org_id = @org
                     AND issued_date = ISNULL(@issued_date, @o_issued)
                     AND REPLACE(symbol, N' ', N'') = ISNULL(@symbol, @o_symbol))
        THROW 50409, N'Sau khi bổ sung, văn bản trùng với một văn bản đến đã tiếp nhận.', 1;

    BEGIN TRY
        BEGIN TRAN;
        UPDATE dbo.documents
        SET symbol = ISNULL(@symbol, symbol), issued_date = ISNULL(@issued_date, issued_date),
            verification_note = @verification_note, verified_at = SYSDATETIME(), verified_by = @user_id,
            updated_by = @user_id, updated_at = SYSDATETIME()
        WHERE document_id = @document_id;
        DECLARE @d NVARCHAR(MAX) = (SELECT @verification_note AS note, @o_symbol AS old_symbol, ISNULL(@symbol, @o_symbol) AS new_symbol,
                                           @o_issued AS old_issued_date, ISNULL(@issued_date, @o_issued) AS new_issued_date
                                    FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'VERIFY', 'DOCUMENT', @document_id, @d, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- 10.5 Sửa / hiệu chỉnh văn bản đến (đặc tả §4.4). Tham số NULL = giữ nguyên.
--   * Chưa vào sổ (RECEIVED): văn thư / TP sửa mọi thông tin.
--   * Đã vào sổ: trường định danh (cơ quan, số ký hiệu, ngày văn bản, ngày nhận) bị khóa với mọi người;
--     chỉ hiệu chỉnh trích yếu, lĩnh vực, độ khẩn, hạn, số tờ/bản, ghi chú và BẮT BUỘC có @reason.
--     Đổi phân loại (hạn chế / mật) chỉ Trưởng phòng.
--   * Đã hoàn thành: không sửa.   * @row_ver khác -> 409.
CREATE OR ALTER PROCEDURE dbo.sp_update_incoming
    @user_id             INT,
    @role_id             INT,
    @document_id         INT,
    @row_ver             BINARY(8)     = NULL,
    @reason              NVARCHAR(500) = NULL,
    @doc_type_id         INT           = NULL,
    @field_id            INT           = NULL,
    @summary             NVARCHAR(500) = NULL,
    @issuing_org_id      INT           = NULL,
    @symbol              NVARCHAR(60)  = NULL,
    @issued_date         DATE          = NULL,
    @received_at         DATETIME2(0)  = NULL,
    @signer_name         NVARCHAR(100) = NULL,
    @access_class        VARCHAR(15)   = NULL,
    @state_secret_level  VARCHAR(15)   = NULL,
    @urgency             VARCHAR(10)   = NULL,
    @due_date            DATE          = NULL,
    @page_count          SMALLINT      = NULL,
    @copy_count          SMALLINT      = NULL,
    @received_via        VARCHAR(10)   = NULL,
    @note                NVARCHAR(500) = NULL,
    @ip_address          VARCHAR(45)   = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @role_code VARCHAR(20), @status VARCHAR(20), @cur_ver BINARY(8), @o_security VARCHAR(12),
            @o_access VARCHAR(15), @o_secret VARCHAR(15),
            @o_org INT, @o_symbol NVARCHAR(60), @o_issued DATE, @o_received DATETIME2(0);

    SELECT @role_code = role_code FROM dbo.fn_user_context(@user_id, @role_id);
    SELECT @status = d.status, @cur_ver = d.row_ver, @o_org = d.issuing_org_id, @o_symbol = d.symbol,
           @o_issued = d.issued_date, @o_received = d.received_at, @o_security = d.security_level,
           @o_access = d.access_class, @o_secret = d.state_secret_level
    FROM dbo.documents d JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = d.document_id
    WHERE d.document_id = @document_id AND d.direction = 'IN';

    IF @status IS NULL
        THROW 50404, N'Không tìm thấy văn bản đến.', 1;
    IF dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'C') = 0
        THROW 50403, N'Bạn không có quyền sửa văn bản đến này.', 1;
    IF @status = 'COMPLETED'
        THROW 50409, N'Văn bản đã hoàn thành, không được sửa.', 1;
    IF @row_ver IS NOT NULL AND @row_ver <> @cur_ver
        THROW 50409, N'Văn bản vừa được người khác cập nhật. Hãy tải lại trước khi sửa.', 1;

    SET @summary = NULLIF(LTRIM(RTRIM(@summary)), N'');
    SET @symbol  = NULLIF(REPLACE(LTRIM(RTRIM(@symbol)), N' ', N''), N'');
    SET @reason  = NULLIF(LTRIM(RTRIM(@reason)), N'');
    DECLARE @n_security VARCHAR(12) = CASE WHEN @access_class IS NULL AND @state_secret_level IS NULL THEN @o_security
                                           ELSE dbo.fn_security_level(ISNULL(@access_class, @o_access),
                                                                      ISNULL(@state_secret_level, @o_secret)) END;
    IF @n_security IS NULL
        THROW 50400, N'Mức tiếp cận hoặc độ mật không hợp lệ.', 1;
    IF @n_security <> @o_security AND ISNULL(@role_code, '') <> 'TP' AND @status <> 'RECEIVED'
        THROW 50403, N'Sau khi vào sổ, chỉ Trưởng phòng được đổi mức tiếp cận / độ mật.', 1;

    IF @status <> 'RECEIVED'
    BEGIN
        IF (@issuing_org_id IS NOT NULL AND @issuing_org_id <> @o_org)
        OR (@symbol         IS NOT NULL AND @symbol         <> ISNULL(@o_symbol, N''))
        OR (@issued_date    IS NOT NULL AND @issued_date    <> ISNULL(@o_issued, '19000101'))
        OR (@received_at    IS NOT NULL AND @received_at    <> @o_received)
            THROW 50409, N'Văn bản đã vào sổ: cơ quan ban hành, số ký hiệu, ngày văn bản và ngày nhận đã khóa, không ai được sửa.', 1;
        IF @reason IS NULL
            THROW 50400, N'Hiệu chỉnh văn bản đã vào sổ bắt buộc ghi lý do.', 1;
    END;

    DECLARE @n_org INT = ISNULL(@issuing_org_id, @o_org),
            @n_symbol NVARCHAR(60) = ISNULL(@symbol, @o_symbol),
            @n_issued DATE = ISNULL(@issued_date, @o_issued),
            @n_received DATETIME2(0) = ISNULL(@received_at, @o_received);
    IF @doc_type_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.document_types WHERE doc_type_id = @doc_type_id)
        THROW 50400, N'Loại văn bản không hợp lệ.', 1;
    IF @field_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.fields WHERE field_id = @field_id AND is_active = 1)
        THROW 50400, N'Lĩnh vực không hợp lệ.', 1;
    IF @issuing_org_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.organizations WHERE org_id = @issuing_org_id AND is_active = 1)
        THROW 50400, N'Cơ quan ban hành không hợp lệ.', 1;
    IF @urgency IS NOT NULL AND @urgency NOT IN ('NORMAL','URGENT','TOP_URGENT','EXPRESS')
        THROW 50400, N'Độ khẩn không hợp lệ.', 1;
    IF @received_via IS NOT NULL AND @received_via NOT IN ('POST','EMAIL','HAND','SYSTEM','FAX')
        THROW 50400, N'Phương thức nhận không hợp lệ.', 1;
    IF @n_received > DATEADD(MINUTE, 5, SYSDATETIME())
        THROW 50400, N'Ngày nhận không được ở tương lai.', 1;
    IF @n_issued > CAST(@n_received AS DATE)
        THROW 50400, N'Ngày văn bản không được sau ngày nhận.', 1;
    IF @due_date IS NOT NULL AND @due_date < CAST(@n_received AS DATE)
        THROW 50400, N'Hạn xử lý không được trước ngày nhận.', 1;
    IF ISNULL(@page_count, 1) <= 0 OR ISNULL(@copy_count, 1) <= 0
        THROW 50400, N'Số tờ, số bản phải lớn hơn 0.', 1;
    IF @n_symbol IS NOT NULL AND @n_issued IS NOT NULL AND EXISTS (
        SELECT 1 FROM dbo.documents
        WHERE direction = 'IN' AND document_id <> @document_id AND issuing_org_id = @n_org
          AND REPLACE(symbol, N' ', N'') = @n_symbol AND issued_date = @n_issued)
        THROW 50409, N'Đã có văn bản đến khác trùng cơ quan ban hành, số ký hiệu và ngày văn bản.', 1;

    BEGIN TRY
        BEGIN TRAN;
        DECLARE @old NVARCHAR(MAX), @new NVARCHAR(MAX);
        SET @old = (SELECT doc_type_id, field_id, summary, issuing_org_id, symbol, issued_date, received_at,
                           signer_name, security_level, urgency, due_date, page_count, copy_count, received_via, note
                    FROM dbo.documents WITH (UPDLOCK, ROWLOCK) WHERE document_id = @document_id
                    FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);

        UPDATE dbo.documents
        SET doc_type_id    = ISNULL(@doc_type_id, doc_type_id),
            field_id       = ISNULL(@field_id, field_id),
            summary        = ISNULL(@summary, summary),
            issuing_org_id = @n_org,
            symbol         = @n_symbol,
            issued_date    = @n_issued,
            received_at    = @n_received,
            signer_name    = ISNULL(NULLIF(LTRIM(RTRIM(@signer_name)), N''), signer_name),
            security_level = @n_security,
            urgency        = ISNULL(@urgency, urgency),
            due_date       = ISNULL(@due_date, due_date),
            page_count     = ISNULL(@page_count, page_count),
            copy_count     = ISNULL(@copy_count, copy_count),
            received_via   = ISNULL(@received_via, received_via),
            note           = ISNULL(NULLIF(LTRIM(RTRIM(@note)), N''), note),
            updated_by     = @user_id,
            updated_at     = SYSDATETIME()
        WHERE document_id = @document_id
          AND (@row_ver IS NULL OR row_ver = @row_ver);
        IF @@ROWCOUNT = 0
            THROW 50409, N'Văn bản vừa được người khác cập nhật. Hãy tải lại trước khi sửa.', 1;

        SET @new = (SELECT doc_type_id, field_id, summary, issuing_org_id, symbol, issued_date, received_at,
                           signer_name, security_level, urgency, due_date, page_count, copy_count, received_via, note
                    FROM dbo.documents WHERE document_id = @document_id
                    FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES);

        -- nhật ký: {"reason":..., "changes":[{"field","old","new"}]} – chỉ các trường thực sự đổi
        DECLARE @changes NVARCHAR(MAX) = (
            SELECT o.[key] AS [field], o.value AS [old], n.value AS [new]
            FROM OPENJSON(@old) o JOIN OPENJSON(@new) n ON n.[key] = o.[key]
            WHERE ISNULL(o.value, N'§null§') <> ISNULL(n.value, N'§null§')
            FOR JSON PATH, INCLUDE_NULL_VALUES);
        IF @changes IS NOT NULL
        BEGIN
            DECLARE @detail NVARCHAR(MAX) = JSON_MODIFY(JSON_MODIFY(N'{}', '$.reason', @reason), '$.changes', JSON_QUERY(@changes));
            EXEC dbo.sp_write_audit @user_id, @role_id, 'UPDATE', 'DOCUMENT', @document_id, @detail, @ip_address;
        END;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

/* =====================================================================
   PHẦN 11. VĂN BẢN ĐI: CẤP SỐ VÀ PHÁT HÀNH (đặc tả §2.3)
   ===================================================================== */

-- 11.1 Ghép số ký hiệu: số < 10 có số 0 đứng đầu.
--      Loại văn bản do Phòng ban hành: 08/BC-VHXH; Công văn do UBND ban hành (viết tắt loại = 'UBND'): 42/UBND-VHXH
CREATE OR ALTER FUNCTION dbo.fn_outgoing_symbol (@book_number INT, @doc_type_id INT)
RETURNS NVARCHAR(60)
AS
BEGIN
    RETURN CONCAT(IIF(@book_number < 10, N'0', N''), @book_number, N'/',
                  (SELECT abbreviation FROM dbo.document_types WHERE doc_type_id = @doc_type_id), N'-',
                  ISNULL((SELECT setting_value FROM dbo.system_settings WHERE setting_key = 'DEPARTMENT_SYMBOL'), N'VHXH'));
END;
GO

-- 11.2 Cấp số văn bản đi (APPROVED / SIGNED -> NUMBERED). Nguyên tử: khóa dòng văn bản + dòng sổ,
--      tăng số, sinh số ký hiệu, chốt ngày ban hành, ghi nhật ký; lỗi thì rollback toàn bộ.
CREATE OR ALTER PROCEDURE dbo.sp_assign_outgoing_number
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
    SET @book_number = NULL; SET @symbol = NULL;
    DECLARE @status VARCHAR(20), @secret BIT, @org INT, @type INT, @k_op VARCHAR(20), @k_doc INT;
    DECLARE @year SMALLINT = YEAR(SYSDATETIME());

    IF dbo.fn_has_permission(@user_id, @role_id, 'F16_DOCUMENT_ISSUE', 'D') = 0
       AND dbo.fn_has_permission(@user_id, @role_id, 'F16_DOCUMENT_ISSUE', 'C') = 0
        THROW 50403, N'Vai trò hiện tại không được cấp số văn bản đi.', 1;
    SELECT @status = d.status, @org = d.managing_org_id, @type = d.doc_type_id,
           @secret = CASE WHEN d.security_level IN ('CONFIDENTIAL','SECRET','TOP_SECRET') THEN 1 ELSE 0 END
    FROM dbo.documents d JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = d.document_id
    WHERE d.document_id = @document_id AND d.direction = 'OUT';
    IF @status IS NULL
        THROW 50404, N'Không tìm thấy văn bản đi.', 1;

    IF @request_key IS NOT NULL
    BEGIN
        SELECT @k_op = operation, @k_doc = document_id, @book_number = result_number, @symbol = result_symbol
        FROM dbo.request_keys WHERE request_key = @request_key;
        IF @k_op IS NOT NULL
        BEGIN
            IF @k_op <> 'NUMBER_OUT' OR @k_doc <> @document_id
                THROW 50409, N'Khóa yêu cầu đã được dùng cho thao tác khác.', 1;
            RETURN;
        END;
    END;

    IF @status IN ('NUMBERED','READY_TO_SEND','ISSUED')
        THROW 50409, N'Văn bản đã được cấp số.', 1;
    IF @status NOT IN ('APPROVED','SIGNED')
        THROW 50400, N'Văn bản chưa được duyệt / ký, không cấp số được.', 1;

    IF @book_id IS NULL
        SELECT @book_id = book_id FROM dbo.document_books
        WHERE direction = 'OUT' AND managing_org_id = @org AND book_year = @year AND code = IIF(@secret = 1, 'SDI_MAT', 'SDI');
    IF @book_id IS NULL
    BEGIN
        DECLARE @m1 NVARCHAR(200) = CONCAT(N'Chưa mở sổ văn bản đi năm ', @year, N' (gọi sp_ensure_year_books).');
        THROW 50404, @m1, 1;
    END;
    IF NOT EXISTS (SELECT 1 FROM dbo.document_books
                   WHERE book_id = @book_id AND direction = 'OUT' AND book_year = @year
                     AND is_secret = @secret AND managing_org_id = @org)
        THROW 50400, N'Phải chọn sổ văn bản đi (thường / mật đúng phân loại) của năm hiện tại.', 1;

    BEGIN TRY
        BEGIN TRAN;
        IF NOT EXISTS (SELECT 1 FROM dbo.documents WITH (UPDLOCK, ROWLOCK)
                       WHERE document_id = @document_id AND status IN ('APPROVED','SIGNED'))
        BEGIN
            SELECT @book_number = result_number, @symbol = result_symbol FROM dbo.request_keys
            WHERE request_key = @request_key AND operation = 'NUMBER_OUT' AND document_id = @document_id;
            IF @book_number IS NOT NULL BEGIN COMMIT; RETURN; END;
            THROW 50409, N'Văn bản vừa được cấp số hoặc đổi trạng thái.', 1;
        END;
        EXEC dbo.sp_next_book_number @book_id, @book_number OUTPUT;
        SET @symbol = dbo.fn_outgoing_symbol(@book_number, @type);
        UPDATE dbo.documents
        SET book_id = @book_id, book_number = @book_number, symbol = @symbol,
            issued_date = CAST(SYSDATETIME() AS DATE),          -- ngày ban hành chốt tại thời điểm cấp số
            status = 'NUMBERED', updated_by = @user_id, updated_at = SYSDATETIME()
        WHERE document_id = @document_id;
        IF @request_key IS NOT NULL
            INSERT INTO dbo.request_keys (request_key, operation, document_id, user_id, result_book_id, result_number, result_symbol)
            VALUES (@request_key, 'NUMBER_OUT', @document_id, @user_id, @book_id, @book_number, @symbol);
        DECLARE @detail NVARCHAR(MAX) = (SELECT @book_id AS book_id, @book_number AS book_number, @symbol AS symbol
                                         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'NUMBER', 'DOCUMENT', @document_id, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- 11.3 Phát hành (thay bản S1, giữ nguyên tham số cũ): văn bản APPROVED / SIGNED thì cấp số luôn;
--      NUMBERED / READY_TO_SEND thì giữ số đã cấp. Chuyển ISSUED, ghi người / thời điểm phát hành.
CREATE OR ALTER PROCEDURE dbo.sp_issue_document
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
    DECLARE @status VARCHAR(20), @symbol NVARCHAR(60);
    IF dbo.fn_has_permission(@user_id, @role_id, 'F16_DOCUMENT_ISSUE', 'D') = 0
       AND dbo.fn_has_permission(@user_id, @role_id, 'F16_DOCUMENT_ISSUE', 'C') = 0
        THROW 50403, N'Vai trò hiện tại không được phát hành văn bản.', 1;
    SELECT @status = d.status, @book_number = d.book_number
    FROM dbo.documents d JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = d.document_id
    WHERE d.document_id = @document_id AND d.direction = 'OUT';
    IF @status IS NULL
        THROW 50404, N'Không tìm thấy văn bản đi.', 1;
    IF @status NOT IN ('APPROVED','SIGNED','NUMBERED','READY_TO_SEND')
        THROW 50409, N'Chỉ phát hành được văn bản đã duyệt và chưa phát hành.', 1;

    BEGIN TRY
        BEGIN TRAN;
        IF @status IN ('APPROVED','SIGNED')
            EXEC dbo.sp_assign_outgoing_number @user_id = @user_id, @role_id = @role_id, @document_id = @document_id,
                 @book_id = @book_id, @ip_address = @ip_address, @book_number = @book_number OUTPUT, @symbol = @symbol OUTPUT;
        UPDATE dbo.documents
        SET status = 'ISSUED', issued_at = SYSDATETIME(), issued_by = @user_id,
            updated_by = @user_id, updated_at = SYSDATETIME()
        WHERE document_id = @document_id AND status IN ('NUMBERED','READY_TO_SEND');
        IF @@ROWCOUNT = 0
            THROW 50409, N'Văn bản vừa được phát hành hoặc đổi trạng thái.', 1;
        DECLARE @creator INT = (SELECT created_by FROM dbo.documents WHERE document_id = @document_id);
        EXEC dbo.sp_notify @creator, 'DOC_ISSUED', N'Văn bản đã được phát hành', NULL, 'DOCUMENT', @document_id;
        DECLARE @detail NVARCHAR(MAX) = CONCAT(N'{"book_number":', @book_number, N'}');
        EXEC dbo.sp_write_audit @user_id, @role_id, 'ISSUE', 'DOCUMENT', @document_id, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

/* =====================================================================
   PHẦN 12. TỆP ĐÍNH KÈM (đặc tả §3.3)
   Tệp lưu ngoài CSDL, tên lưu ngẫu nhiên; storage_path CHỈ trả ra qua
   sp_get_attachment_for_download sau khi kiểm quyền. Không có quyền xem -> 404;
   có quyền xem nhưng không được tải -> 403. Mọi lượt bị từ chối ghi ACCESS_DENIED.
   ===================================================================== */

-- 12.1 Thêm tệp. Backend lưu tệp TRƯỚC rồi gọi thủ tục; thủ tục lỗi -> backend xóa tệp vừa lưu.
CREATE OR ALTER PROCEDURE dbo.sp_add_attachment
    @user_id          INT,
    @role_id          INT,
    @document_id      INT,
    @version_id       INT           = NULL,   -- dự thảo: NULL = phiên bản mới nhất
    @original_name    NVARCHAR(255),
    @stored_name      VARCHAR(100),
    @storage_path     NVARCHAR(400),
    @mime_type        VARCHAR(100),
    @size_bytes       BIGINT,
    @sha256           CHAR(64)      = NULL,
    @attachment_kind  VARCHAR(10)   = 'ATTACH',
    @description      NVARCHAR(300) = NULL,
    @ip_address       VARCHAR(45)   = NULL,
    @attachment_id    INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    SET @attachment_id = NULL;
    DECLARE @direction CHAR(3), @status VARCHAR(20), @creator INT, @latest_version INT;
    SELECT @direction = d.direction, @status = d.status, @creator = d.created_by
    FROM dbo.documents d JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = d.document_id
    WHERE d.document_id = @document_id;

    IF @direction IS NULL
    BEGIN
        IF EXISTS (SELECT 1 FROM dbo.documents WHERE document_id = @document_id)
            EXEC dbo.sp_write_audit @user_id, @role_id, 'ACCESS_DENIED', 'DOCUMENT', @document_id, N'{"op":"UPLOAD"}', @ip_address;
        THROW 50404, N'Không tìm thấy văn bản.', 1;
    END;

    IF @direction = 'IN'
    BEGIN
        IF dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'S') = 0
           AND dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'C') = 0
            THROW 50403, N'Chỉ CV Nội vụ (văn thư) hoặc Trưởng phòng được đính kèm tệp cho văn bản đến.', 1;
        IF @status = 'COMPLETED'
            THROW 50409, N'Văn bản đã hoàn thành, không được thêm tệp.', 1;
        IF @version_id IS NOT NULL
            THROW 50400, N'Văn bản đến không có phiên bản.', 1;
    END
    ELSE IF @status IN ('DRAFT','RETURNED')
    BEGIN
        IF @creator <> @user_id
            THROW 50403, N'Chỉ người soạn được đính kèm tệp cho dự thảo.', 1;
        SELECT TOP (1) @latest_version = version_id FROM dbo.document_versions
        WHERE document_id = @document_id ORDER BY version_no DESC;
        IF @version_id IS NULL SET @version_id = @latest_version;
        IF @version_id IS NULL
            THROW 50400, N'Dự thảo chưa có phiên bản.', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.document_versions WHERE version_id = @version_id AND document_id = @document_id)
            THROW 50400, N'Phiên bản không thuộc văn bản này.', 1;
        IF @version_id <> @latest_version
            THROW 50409, N'Chỉ được đính kèm vào phiên bản mới nhất; phiên bản cũ đã khóa.', 1;
    END
    ELSE IF @status IN ('APPROVED','SIGNED','NUMBERED','READY_TO_SEND','ISSUED')
    BEGIN
        IF dbo.fn_has_permission(@user_id, @role_id, 'F16_DOCUMENT_ISSUE', 'C') = 0
           AND dbo.fn_has_permission(@user_id, @role_id, 'F16_DOCUMENT_ISSUE', 'D') = 0
            THROW 50403, N'Chỉ văn thư hoặc lãnh đạo được đính kèm bản ký / bản phát hành.', 1;
        IF @version_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM dbo.document_versions WHERE version_id = @version_id AND document_id = @document_id)
            THROW 50400, N'Phiên bản không thuộc văn bản này.', 1;
    END
    ELSE
        THROW 50409, N'Văn bản đang trình ký hoặc đã hủy, không được thay đổi tệp.', 1;

    SET @original_name = LTRIM(RTRIM(@original_name));
    IF @original_name IS NULL OR @original_name = N''
       OR @original_name LIKE N'%[\/:*?"<>|]%' OR @original_name LIKE N'%..%'
        THROW 50400, N'Tên tệp không hợp lệ.', 1;
    IF @stored_name IS NULL OR @stored_name = '' OR @stored_name LIKE '%[^0-9A-Za-z._-]%'
        THROW 50400, N'Tên lưu trữ của tệp không hợp lệ.', 1;
    IF LEN(ISNULL(@storage_path, N'')) = 0
        THROW 50400, N'Thiếu đường dẫn lưu trữ.', 1;
    IF @attachment_kind NOT IN ('MAIN','APPENDIX','ATTACH')
        THROW 50400, N'Loại tệp đính kèm không hợp lệ.', 1;

    DECLARE @ext VARCHAR(10) = NULL;
    IF CHARINDEX(N'.', @original_name) > 0
        SET @ext = LOWER(LTRIM(RTRIM(RIGHT(@original_name, CHARINDEX(N'.', REVERSE(@original_name)) - 1))));
    IF @ext IS NULL OR @ext = '' OR NOT EXISTS (
        SELECT 1 FROM STRING_SPLIT(ISNULL((SELECT setting_value FROM dbo.system_settings
                                           WHERE setting_key = 'ALLOWED_FILE_EXT'), N'pdf'), N',') s
        WHERE LOWER(LTRIM(RTRIM(s.value))) = @ext)
    BEGIN
        DECLARE @m1 NVARCHAR(200) = CONCAT(N'Loại tệp ".', ISNULL(@ext, N''), N'" không được phép tải lên.');
        THROW 50400, @m1, 1;
    END;
    DECLARE @max_mb INT = ISNULL(dbo.fn_setting_int('MAX_FILE_SIZE_MB'), 20);
    IF @size_bytes IS NULL OR @size_bytes <= 0 OR @size_bytes > CAST(@max_mb AS BIGINT) * 1048576
    BEGIN
        DECLARE @m2 NVARCHAR(200) = CONCAT(N'Dung lượng tệp phải lớn hơn 0 và không quá ', @max_mb, N' MB.');
        THROW 50400, @m2, 1;
    END;
    IF EXISTS (SELECT 1 FROM dbo.attachments WHERE stored_name = @stored_name)
        THROW 50409, N'Tên lưu trữ bị trùng, hãy tạo lại tên ngẫu nhiên.', 1;

    BEGIN TRY
        BEGIN TRAN;
        INSERT INTO dbo.attachments (document_id, version_id, original_name, stored_name, storage_path, mime_type,
                                     file_ext, size_bytes, sha256, uploaded_by, attachment_kind, description)
        VALUES (@document_id, @version_id, @original_name, @stored_name, @storage_path, @mime_type,
                @ext, @size_bytes, LOWER(@sha256), @user_id, @attachment_kind, NULLIF(LTRIM(RTRIM(@description)), N''));
        SET @attachment_id = SCOPE_IDENTITY();
        DECLARE @detail NVARCHAR(MAX) = (SELECT @attachment_id AS attachment_id, @original_name AS name,
                                                @size_bytes AS size_bytes, @version_id AS version_id, @attachment_kind AS kind
                                         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'UPLOAD', 'DOCUMENT', @document_id, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

-- 12.2 Danh sách tệp của văn bản (KHÔNG có storage_path). Rỗng nếu văn bản ngoài quyền.
CREATE OR ALTER FUNCTION dbo.fn_document_attachments (@user_id INT, @role_id INT, @document_id INT)
RETURNS TABLE
AS
RETURN
    SELECT a.attachment_id, a.document_id, a.version_id, dv.version_no, a.attachment_kind,
           a.original_name, a.mime_type, a.file_ext, a.size_bytes, a.description,
           a.uploaded_by, u.full_name AS uploaded_by_name, a.uploaded_at,
           v.can_download
    FROM dbo.attachments a
    JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = a.document_id
    JOIN dbo.users u ON u.user_id = a.uploaded_by
    LEFT JOIN dbo.document_versions dv ON dv.version_id = a.version_id
    WHERE a.document_id = @document_id AND a.is_deleted = 0;
GO

-- 12.3 Lấy tệp để tải: kiểm quyền -> ghi nhật ký -> trả đường dẫn nội bộ cho backend stream tệp.
CREATE OR ALTER PROCEDURE dbo.sp_get_attachment_for_download
    @user_id        INT,
    @role_id        INT,
    @attachment_id  INT,
    @ip_address     VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @document_id INT, @can_download BIT, @visible BIT = 0;
    SELECT @document_id = document_id FROM dbo.attachments
    WHERE attachment_id = @attachment_id AND is_deleted = 0 AND document_id IS NOT NULL;
    IF @document_id IS NULL
        THROW 50404, N'Không tìm thấy tệp đính kèm.', 1;

    SELECT @visible = 1, @can_download = can_download
    FROM dbo.fn_visible_documents(@user_id, @role_id) WHERE document_id = @document_id;

    IF @visible = 0 OR @can_download = 0
    BEGIN
        DECLARE @deny NVARCHAR(MAX) = (SELECT 'DOWNLOAD' AS op, @attachment_id AS attachment_id
                                       FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'ACCESS_DENIED', 'DOCUMENT', @document_id, @deny, @ip_address;
        IF @visible = 0
            THROW 50404, N'Không tìm thấy tệp đính kèm.', 1;      -- không lộ việc văn bản tồn tại
        THROW 50403, N'Bạn được xem hồ sơ nhưng không có quyền tải tệp nội dung.', 1;
    END;

    DECLARE @detail NVARCHAR(MAX) = (SELECT @attachment_id AS attachment_id FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
    EXEC dbo.sp_write_audit @user_id, @role_id, 'DOWNLOAD', 'DOCUMENT', @document_id, @detail, @ip_address;

    SELECT a.attachment_id, a.document_id, a.original_name, a.stored_name, a.storage_path,
           a.mime_type, a.file_ext, a.size_bytes, a.sha256
    FROM dbo.attachments a WHERE a.attachment_id = @attachment_id;
END;
GO

-- 12.4 Xóa mềm tệp. Người tải lên hoặc Trưởng phòng; văn bản đang trình ký / đã phát hành /
--      đã hoàn thành / đã hủy thì không xóa; tệp của phiên bản cũ đã khóa.
CREATE OR ALTER PROCEDURE dbo.sp_delete_attachment
    @user_id        INT,
    @role_id        INT,
    @attachment_id  INT,
    @reason         NVARCHAR(300) = NULL,
    @ip_address     VARCHAR(45)   = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    DECLARE @document_id INT, @uploader INT, @status VARCHAR(20), @version_id INT, @latest INT, @role_code VARCHAR(20);
    SELECT @document_id = a.document_id, @uploader = a.uploaded_by, @status = d.status, @version_id = a.version_id
    FROM dbo.attachments a
    JOIN dbo.documents d ON d.document_id = a.document_id
    JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = a.document_id
    WHERE a.attachment_id = @attachment_id AND a.is_deleted = 0;
    SELECT @role_code = role_code FROM dbo.fn_user_context(@user_id, @role_id);

    IF @document_id IS NULL
        THROW 50404, N'Không tìm thấy tệp đính kèm.', 1;
    IF @status IN ('ISSUED','COMPLETED','PENDING_APPROVAL','CANCELLED')
        THROW 50409, N'Văn bản đang trình ký, đã phát hành, đã hoàn thành hoặc đã hủy: không được xóa tệp.', 1;
    SELECT TOP (1) @latest = version_id FROM dbo.document_versions WHERE document_id = @document_id ORDER BY version_no DESC;
    IF @version_id IS NOT NULL AND @version_id <> @latest
        THROW 50409, N'Tệp của phiên bản cũ đã khóa, không được xóa.', 1;
    IF NOT (@uploader = @user_id OR @role_code = 'TP')
        THROW 50403, N'Chỉ người tải lên hoặc Trưởng phòng được xóa tệp.', 1;

    BEGIN TRY
        BEGIN TRAN;
        UPDATE dbo.attachments SET is_deleted = 1, deleted_at = SYSDATETIME(), deleted_by = @user_id
        WHERE attachment_id = @attachment_id AND is_deleted = 0;
        IF @@ROWCOUNT = 0
            THROW 50409, N'Tệp vừa bị xóa bởi người khác.', 1;
        DECLARE @detail NVARCHAR(MAX) = (SELECT @attachment_id AS attachment_id, @reason AS reason
                                         FOR JSON PATH, WITHOUT_ARRAY_WRAPPER);
        EXEC dbo.sp_write_audit @user_id, @role_id, 'DELETE', 'DOCUMENT', @document_id, @detail, @ip_address;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH;
END;
GO

/* =====================================================================
   PHẦN 13. CHI TIẾT VĂN BẢN, TRA CỨU, SỔ ĐĂNG KÝ
   ===================================================================== */

-- 13.1 Chi tiết văn bản: 7 recordset (mssql: result.recordsets[0..6])
--      [0] thông tin chung [1] tệp [2] phiên bản [3] nơi nhận + chuyển phát
--      [4] luân chuyển / chỉ đạo [5] lịch sử trạng thái [6] các lần nhận
--      Không có quyền xem -> 404 (không phân biệt với "không tồn tại"), có ghi ACCESS_DENIED.
CREATE OR ALTER PROCEDURE dbo.sp_get_document_detail
    @user_id      INT,
    @role_id      INT,
    @document_id  INT,
    @ip_address   VARCHAR(45) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM dbo.fn_visible_documents(@user_id, @role_id) WHERE document_id = @document_id)
    BEGIN
        IF EXISTS (SELECT 1 FROM dbo.documents WHERE document_id = @document_id)
            EXEC dbo.sp_write_audit @user_id, @role_id, 'ACCESS_DENIED', 'DOCUMENT', @document_id, N'{"op":"VIEW"}', @ip_address;
        THROW 50404, N'Không tìm thấy văn bản.', 1;
    END;
    EXEC dbo.sp_write_audit @user_id, @role_id, 'VIEW', 'DOCUMENT', @document_id, NULL, @ip_address;

    DECLARE @role_code VARCHAR(20) = (SELECT role_code FROM dbo.fn_user_context(@user_id, @role_id));

    -- [0] thông tin chung
    SELECT d.document_id, d.direction, d.status, d.managing_org_id, mo.name AS managing_org_name,
           b.book_id, b.code AS book_code, b.book_year, d.book_number, d.symbol,
           d.doc_type_id, dt.name AS doc_type_name, d.summary, d.field_id, f.name AS field_name,
           d.issuing_org_id, o.name AS issuing_org_name, d.issued_date, d.signer_name,
           d.received_at, d.received_via, d.registered_at, d.registered_by, ur.full_name AS registered_by_name,
           d.access_class, d.state_secret_level, d.security_level, d.urgency, d.due_date,
           d.page_count, d.copy_count, d.note, d.verification_note, d.verified_at, d.verified_by,
           d.current_version_no, d.signed_by, us.full_name AS signed_by_name, d.signed_at,
           d.issued_at, d.issued_by, d.related_document_id, d.relation_type, d.recalled_at,
           d.created_by, uc.full_name AS created_by_name, d.created_at, d.updated_by, d.updated_at,
           d.row_ver, v.can_download, v.is_related,
           CAST(CASE WHEN d.direction = 'IN' AND d.status <> 'COMPLETED'
                      AND dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'C') = 1 THEN 1
                     WHEN d.direction = 'OUT' AND d.status IN ('DRAFT','RETURNED') AND d.created_by = @user_id THEN 1
                     ELSE 0 END AS BIT) AS can_edit,
           CAST(CASE WHEN d.book_number IS NOT NULL THEN 1 ELSE 0 END AS BIT) AS identity_fields_locked,
           CAST(CASE WHEN d.book_number IS NOT NULL THEN 1 ELSE 0 END AS BIT) AS edit_requires_reason,
           CAST(CASE WHEN d.book_number IS NULL OR @role_code = 'TP' THEN 1 ELSE 0 END AS BIT) AS can_change_classification
    FROM dbo.documents d
    JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = d.document_id
    JOIN dbo.document_types dt ON dt.doc_type_id = d.doc_type_id
    JOIN dbo.fields f          ON f.field_id = d.field_id
    JOIN dbo.users uc          ON uc.user_id = d.created_by
    JOIN dbo.organizations mo  ON mo.org_id = d.managing_org_id
    LEFT JOIN dbo.document_books b ON b.book_id = d.book_id
    LEFT JOIN dbo.organizations o  ON o.org_id = d.issuing_org_id
    LEFT JOIN dbo.users us         ON us.user_id = d.signed_by
    LEFT JOIN dbo.users ur         ON ur.user_id = d.registered_by
    WHERE d.document_id = @document_id;

    -- [1] tệp đính kèm (không có đường dẫn lưu trữ)
    SELECT * FROM dbo.fn_document_attachments(@user_id, @role_id, @document_id)
    ORDER BY version_no DESC, attachment_kind DESC, attachment_id;

    -- [2] phiên bản dự thảo
    SELECT dv.version_id, dv.version_no, dv.change_note, dv.created_by, u.full_name AS created_by_name, dv.created_at,
           (SELECT COUNT(*) FROM dbo.attachments a WHERE a.version_id = dv.version_id AND a.is_deleted = 0) AS attachment_count
    FROM dbo.document_versions dv JOIN dbo.users u ON u.user_id = dv.created_by
    WHERE dv.document_id = @document_id
    ORDER BY dv.version_no DESC;

    -- [3] nơi nhận và trạng thái chuyển phát
    SELECT r.recipient_id, r.org_id, o.name AS org_name, r.user_id, u.full_name AS user_name, r.note,
           r.channel, r.delivery_status, r.attempt_count, r.sent_at, r.confirmed_at, r.evidence, r.last_error
    FROM dbo.document_recipients r
    LEFT JOIN dbo.organizations o ON o.org_id = r.org_id
    LEFT JOIN dbo.users u ON u.user_id = r.user_id
    WHERE r.document_id = @document_id
    ORDER BY r.recipient_id;

    -- [4] luân chuyển / chỉ đạo
    SELECT h.handling_id, h.parent_handling_id, h.handling_type, h.from_user_id, uf.full_name AS from_name,
           h.to_user_id, ut.full_name AS to_name, h.instruction, h.due_date, h.status, h.created_at, h.done_at
    FROM dbo.document_handlings h
    JOIN dbo.users uf ON uf.user_id = h.from_user_id
    JOIN dbo.users ut ON ut.user_id = h.to_user_id
    WHERE h.document_id = @document_id
    ORDER BY h.created_at, h.handling_id;

    -- [5] lịch sử trạng thái
    SELECT s.history_id, s.old_status, s.new_status, s.changed_by, u.full_name AS changed_by_name, s.changed_at
    FROM dbo.document_status_history s
    LEFT JOIN dbo.users u ON u.user_id = s.changed_by
    WHERE s.document_id = @document_id
    ORDER BY s.changed_at, s.history_id;

    -- [6] các lần nhận (văn bản đến)
    SELECT r.receipt_id, r.received_at, r.received_via, r.received_by, u.full_name AS received_by_name,
           r.is_original, r.note
    FROM dbo.document_receipts r JOIN dbo.users u ON u.user_id = r.received_by
    WHERE r.document_id = @document_id
    ORDER BY r.received_at, r.receipt_id;
END;
GO

-- 13.2 Tra cứu văn bản (mở rộng bản S1, GIỮ NGUYÊN thứ tự tham số và cột cũ; cột mới ở cuối).
CREATE OR ALTER PROCEDURE dbo.sp_search_documents
    @user_id             INT,
    @role_id             INT,
    @direction           CHAR(3)       = NULL,
    @keyword             NVARCHAR(200) = NULL,
    @book_number         INT           = NULL,
    @org_id              INT           = NULL,
    @field_id            INT           = NULL,
    @doc_type_id         INT           = NULL,
    @status              VARCHAR(20)   = NULL,
    @date_from           DATE          = NULL,
    @date_to             DATE          = NULL,
    @page                INT           = 1,
    @page_size           INT           = 20,
    @security_level      VARCHAR(12)   = NULL,
    @urgency             VARCHAR(10)   = NULL,
    @book_id             INT           = NULL,
    @year                SMALLINT      = NULL,
    @has_attachment      BIT           = NULL,
    @access_class        VARCHAR(15)   = NULL,
    @state_secret_level  VARCHAR(15)   = NULL,
    @priority_first      BIT           = 0      -- 1 = Hỏa tốc, Thượng khẩn, Khẩn xếp đầu (NT-11)
AS
BEGIN
    SET NOCOUNT ON;
    IF dbo.fn_has_permission(@user_id, @role_id, 'F10_DOCUMENT_SEARCH', 'X') = 0
        THROW 50403, N'Bạn không có quyền tra cứu văn bản.', 1;
    IF @date_from IS NOT NULL AND @date_to IS NOT NULL AND @date_from > @date_to
        THROW 50400, N'Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.', 1;
    IF @direction IS NOT NULL AND @direction NOT IN ('IN','OUT')
        THROW 50400, N'Loại văn bản (đến/đi) không hợp lệ.', 1;
    IF @page IS NULL OR @page < 1 SET @page = 1;
    IF @page_size IS NULL OR @page_size NOT BETWEEN 1 AND 100 SET @page_size = 20;

    DECLARE @kw NVARCHAR(800) = NULLIF(LTRIM(RTRIM(@keyword)), N'');
    IF @kw IS NOT NULL
        SET @kw = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(@kw, N'[', N'[[]'), N'%', N'[%]'), N'_', N'[_]'), N'đ', N'd'), N'Đ', N'D');

    SELECT d.document_id, d.direction, b.code AS book_code, d.book_number, d.symbol,
           dt.name AS doc_type_name, d.summary, f.name AS field_name, o.name AS org_name,
           d.issued_date, d.received_at, d.security_level, d.urgency, d.status, d.due_date,
           v.can_download,
           COUNT(*) OVER () AS total_rows,
           b.book_year, d.page_count, d.received_via, ac.attachment_count,
           d.access_class, d.state_secret_level, ur.urgency_rank
    FROM dbo.documents d
    JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = d.document_id
    JOIN dbo.document_types dt ON dt.doc_type_id = d.doc_type_id
    JOIN dbo.fields f          ON f.field_id = d.field_id
    LEFT JOIN dbo.document_books b ON b.book_id = d.book_id
    LEFT JOIN dbo.organizations o  ON o.org_id = d.issuing_org_id
    OUTER APPLY (SELECT COUNT(*) AS attachment_count FROM dbo.attachments a
                 WHERE a.document_id = d.document_id AND a.is_deleted = 0) ac
    CROSS APPLY (SELECT COALESCE(CAST(d.received_at AS DATE), d.issued_date, CAST(d.created_at AS DATE)) AS doc_date,
                        CASE d.urgency WHEN 'EXPRESS' THEN 4 WHEN 'TOP_URGENT' THEN 3 WHEN 'URGENT' THEN 2 ELSE 1 END AS urgency_rank) ur
    WHERE (@direction          IS NULL OR d.direction          = @direction)
      AND (@book_number        IS NULL OR d.book_number        = @book_number)
      AND (@org_id             IS NULL OR d.issuing_org_id     = @org_id)
      AND (@field_id           IS NULL OR d.field_id           = @field_id)
      AND (@doc_type_id        IS NULL OR d.doc_type_id        = @doc_type_id)
      AND (@status             IS NULL OR d.status             = @status)
      AND (@security_level     IS NULL OR d.security_level     = @security_level)
      AND (@access_class       IS NULL OR d.access_class       = @access_class)
      AND (@state_secret_level IS NULL OR d.state_secret_level = @state_secret_level)
      AND (@urgency            IS NULL OR d.urgency            = @urgency)
      AND (@book_id            IS NULL OR d.book_id            = @book_id)
      AND (@year               IS NULL OR YEAR(ur.doc_date)    = @year)
      AND (@date_from          IS NULL OR ur.doc_date >= @date_from)
      AND (@date_to            IS NULL OR ur.doc_date <= @date_to)
      AND (@has_attachment IS NULL OR (@has_attachment = 1 AND ac.attachment_count > 0)
                                   OR (@has_attachment = 0 AND ac.attachment_count = 0))
      AND (@kw IS NULL
           OR REPLACE(REPLACE(d.summary, N'đ', N'd'), N'Đ', N'D') COLLATE Latin1_General_100_CI_AI LIKE N'%' + @kw + N'%'
           OR REPLACE(REPLACE(ISNULL(d.symbol, N''), N'đ', N'd'), N'Đ', N'D') COLLATE Latin1_General_100_CI_AI LIKE N'%' + @kw + N'%'
           OR REPLACE(REPLACE(ISNULL(o.name, N''), N'đ', N'd'), N'Đ', N'D') COLLATE Latin1_General_100_CI_AI LIKE N'%' + @kw + N'%')
    ORDER BY CASE WHEN @priority_first = 1 THEN ur.urgency_rank ELSE 0 END DESC,
             COALESCE(d.received_at, CAST(d.issued_date AS DATETIME2(0)), d.created_at) DESC, d.document_id DESC
    OFFSET (@page - 1) * @page_size ROWS FETCH NEXT @page_size ROWS ONLY
    OPTION (RECOMPILE);
END;
GO

-- 13.3 Sổ đăng ký văn bản đến: giữ cột cũ, thêm cột mới ở cuối
CREATE OR ALTER VIEW dbo.v_incoming_register
AS
    SELECT b.book_year, b.code AS book_code, d.book_number AS so_den,
           CAST(d.received_at AS DATE) AS ngay_den,
           o.name AS tac_gia, d.symbol AS so_ky_hieu, d.issued_date AS ngay_van_ban,
           dt.name + N' – ' + d.summary AS ten_loai_trich_yeu,
           f.name AS linh_vuc, d.security_level, d.urgency, d.status, d.due_date AS han_xu_ly,
           (SELECT STRING_AGG(u.full_name, N', ')
            FROM dbo.document_handlings h JOIN dbo.users u ON u.user_id = h.to_user_id
            WHERE h.document_id = d.document_id AND h.handling_type = 'MAIN') AS nguoi_xu_ly,
           d.document_id,
           d.page_count AS so_to, d.copy_count AS so_ban, d.received_via AS phuong_thuc_nhan, d.note AS ghi_chu,
           (SELECT COUNT(*) FROM dbo.attachments a WHERE a.document_id = d.document_id AND a.is_deleted = 0) AS so_tep,
           d.received_at AS thoi_diem_nhan, d.registered_at AS thoi_diem_vao_so,
           (SELECT COUNT(*) FROM dbo.document_receipts r WHERE r.document_id = d.document_id) AS so_lan_nhan,
           b.is_secret AS so_mat
    FROM dbo.documents d
    JOIN dbo.document_books b  ON b.book_id = d.book_id
    JOIN dbo.document_types dt ON dt.doc_type_id = d.doc_type_id
    JOIN dbo.fields f          ON f.field_id = d.field_id
    LEFT JOIN dbo.organizations o ON o.org_id = d.issuing_org_id
    WHERE d.direction = 'IN' AND d.book_number IS NOT NULL;
GO

-- 13.4 Sổ đăng ký văn bản đi: thêm số tờ, số bản, số tệp, tình trạng chuyển phát
CREATE OR ALTER VIEW dbo.v_outgoing_register
AS
    SELECT b.book_year, b.code AS book_code, d.book_number AS so_di, d.symbol AS so_ky_hieu,
           d.issued_date AS ngay_van_ban, dt.name + N' – ' + d.summary AS ten_loai_trich_yeu,
           us.full_name AS nguoi_ky,
           (SELECT STRING_AGG(COALESCE(o.name, ur.full_name, r.note), N'; ')
            FROM dbo.document_recipients r
            LEFT JOIN dbo.organizations o ON o.org_id = r.org_id
            LEFT JOIN dbo.users ur ON ur.user_id = r.user_id
            WHERE r.document_id = d.document_id) AS noi_nhan,
           f.name AS linh_vuc, d.security_level, d.issued_at, d.document_id,
           d.page_count AS so_to, d.copy_count AS so_ban,
           (SELECT COUNT(*) FROM dbo.attachments a WHERE a.document_id = d.document_id AND a.is_deleted = 0) AS so_tep,
           (SELECT COUNT(*) FROM dbo.document_recipients r WHERE r.document_id = d.document_id
                                                             AND r.delivery_status = 'FAILED') AS so_noi_gui_loi,
           b.is_secret AS so_mat, d.status
    FROM dbo.documents d
    JOIN dbo.document_books b  ON b.book_id = d.book_id
    JOIN dbo.document_types dt ON dt.doc_type_id = d.doc_type_id
    JOIN dbo.fields f          ON f.field_id = d.field_id
    LEFT JOIN dbo.users us     ON us.user_id = d.signed_by
    WHERE d.direction = 'OUT' AND d.status IN ('NUMBERED','READY_TO_SEND','ISSUED');
GO

/* =====================================================================
   PHẦN 14. BỔ SUNG DỮ LIỆU (chỉ điền chỗ còn trống, chạy lại không ghi đè)
   ===================================================================== */
-- 14.1 Sổ mật đến / đi của các năm đang có sổ thường
INSERT INTO dbo.document_books (code, name, direction, book_year, managing_org_id)
SELECT x.code, CONCAT(x.prefix, b.book_year), x.direction, b.book_year, b.managing_org_id
FROM (SELECT DISTINCT book_year, managing_org_id FROM dbo.document_books) b
CROSS JOIN (VALUES ('SDEN_MAT', 'IN',  N'Sổ đăng ký văn bản mật đến năm '),
                   ('SDI_MAT',  'OUT', N'Sổ đăng ký văn bản mật đi năm ')) x(code, direction, prefix)
WHERE NOT EXISTS (SELECT 1 FROM dbo.document_books e
                  WHERE e.managing_org_id = b.managing_org_id AND e.book_year = b.book_year AND e.code = x.code);
GO
-- 14.2 Lần nhận gốc của văn bản đến cũ
INSERT INTO dbo.document_receipts (document_id, received_at, received_via, received_by, is_original)
SELECT d.document_id, d.received_at, d.received_via, d.created_by, 1
FROM dbo.documents d
WHERE d.direction = 'IN' AND d.received_at IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM dbo.document_receipts r WHERE r.document_id = d.document_id);
GO
-- 14.3 Số tờ, phương thức nhận, loại tệp cho dữ liệu mẫu
UPDATE dbo.documents SET received_via = CASE WHEN urgency <> 'NORMAL' THEN 'EMAIL' ELSE 'POST' END
WHERE direction = 'IN' AND received_via IS NULL;
UPDATE r SET received_via = d.received_via
FROM dbo.document_receipts r JOIN dbo.documents d ON d.document_id = r.document_id
WHERE r.is_original = 1 AND r.received_via IS NULL;
UPDATE dbo.documents SET page_count = 2, copy_count = 1
WHERE direction = 'IN' AND page_count IS NULL;
UPDATE a SET attachment_kind = 'MAIN'
FROM dbo.attachments a JOIN dbo.documents d ON d.document_id = a.document_id
WHERE d.direction = 'IN' AND a.version_id IS NULL AND a.file_ext = 'pdf' AND a.attachment_kind = 'ATTACH'
  AND NOT EXISTS (SELECT 1 FROM dbo.attachments m WHERE m.document_id = a.document_id AND m.attachment_kind = 'MAIN');
UPDATE dbo.attachments SET attachment_kind = 'MAIN'
WHERE version_id IS NOT NULL AND attachment_kind = 'ATTACH'
  AND attachment_id IN (SELECT MIN(attachment_id) FROM dbo.attachments WHERE version_id IS NOT NULL GROUP BY version_id);
GO

IF NOT EXISTS (SELECT 1 FROM dbo.schema_migrations WHERE version = '2026.11-S2-2.1.2')
    INSERT INTO dbo.schema_migrations (version, description)
    VALUES ('2026.11-S2-2.1.2', N'Sprint 2 – 2.1.2 theo đặc tả 2.1.1: sổ văn bản, tệp, phiên bản, phân loại, cấp số, lần nhận, chuyển phát');
GO

PRINT N'05_sprint2_migration_van_ban.sql: áp dụng xong migration 2.1.2.';
GO
