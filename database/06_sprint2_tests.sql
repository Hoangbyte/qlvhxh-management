/* =====================================================================
   File   : 06_sprint2_tests.sql – Truy vấn mẫu + ca kiểm thử cho task 2.1.2
   Căn cứ : DAC_TA_VAN_BAN_VA_PHAN_QUYEN.md (2.1.1), mục 1.3, 2, 3, 4.4 và 12 tiêu chí NT-01..NT-12
   Chạy SAU 05_sprint2_migration_van_ban.sql. Các ca kiểm thử đều ROLLBACK nên chạy lại
   nhiều lần được (riêng nhật ký ACCESS_DENIED cố ý được giữ – nhật ký thật không bị rollback).
   Kết quả mong đợi ở tab Messages: dòng cuối "TỔNG KẾT: n / n PASS".

   Tài khoản demo (user_id = role_id): 1 PCT, 2 TP, 3 PTP, 4 CV Nội vụ (văn thư), 5 CV Y tế,
   6 CV Giáo dục, 7 CV VHXH, 8 CV KHCN, 9 CV DTTG
   Lưu ý khi viết ca kiểm thử: thủ tục bật XACT_ABORT nên khi thủ tục báo lỗi, transaction bao ngoài
   bị hủy -> kiểm tra các điều kiện TRƯỚC lời gọi dự kiến lỗi, hoặc mở transaction mới sau đó.
   ===================================================================== */
USE QLVHXH;
GO
SET NOCOUNT ON;
GO

/* =====================================================================
   PHẦN A. TRUY VẤN MẪU CHO NHÓM BACKEND / FRONTEND
   ===================================================================== */
-- A1. Sổ văn bản đến (có thời điểm nhận / vào sổ, số lần nhận, số tệp)
SELECT so_den, ngay_den, tac_gia, so_ky_hieu, ten_loai_trich_yeu, so_to, so_ban, phuong_thuc_nhan,
       thoi_diem_nhan, thoi_diem_vao_so, so_lan_nhan, so_tep
FROM dbo.v_incoming_register ORDER BY book_year, so_den;

-- A2. Danh sách ngoại lệ chờ người phụ trách sổ xử lý
SELECT * FROM dbo.v_register_exceptions;

-- A3. Tra cứu: TP tìm theo tên cơ quan không dấu "so y te", ưu tiên văn bản khẩn lên đầu
EXEC dbo.sp_search_documents @user_id = 2, @role_id = 2, @keyword = N'so y te', @priority_first = 1;

-- A4. Chi tiết văn bản 1 cho Trưởng phòng (7 bảng kết quả)
EXEC dbo.sp_get_document_detail @user_id = 2, @role_id = 2, @document_id = 1;
GO

/* =====================================================================
   PHẦN B. CA KIỂM THỬ
   ===================================================================== */
IF OBJECT_ID('tempdb..#kq') IS NOT NULL DROP TABLE #kq;
CREATE TABLE #kq (test_id VARCHAR(10), ok BIT);
GO
CREATE OR ALTER PROCEDURE #ket_qua @id VARCHAR(10), @ok BIT, @msg NVARCHAR(1000)
AS
BEGIN
    INSERT INTO #kq VALUES (@id, ISNULL(@ok, 0));
    PRINT CONCAT(N'   ', IIF(@ok = 1, N'PASS', N'FAIL'), N' ', @msg);
END;
GO
PRINT N'===== BẮT ĐẦU KIỂM THỬ SPRINT 2 – 2.1.2 =====';
GO

/* ---------- Nhóm 1: ràng buộc dữ liệu (chặn cả khi sửa thẳng bảng) ---------- */
PRINT N'S2-01 – Gán số đến tay vượt số cuối của sổ -> 50400';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000) = N'không bị chặn';
BEGIN TRAN;
BEGIN TRY
    UPDATE dbo.documents
    SET book_id = 1, book_number = (SELECT last_number + 5 FROM dbo.document_books WHERE book_id = 1),
        status = 'REGISTERED', registered_at = SYSDATETIME(), registered_by = 4
    WHERE document_id = 7;
END TRY
BEGIN CATCH
    SELECT @ok = IIF(ERROR_NUMBER() = 50400, 1, 0), @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-01', @ok, @msg;
GO

PRINT N'S2-02 – Đưa văn bản ĐẾN vào sổ ĐI -> FK kép chặn 547';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000) = N'không bị chặn';
BEGIN TRAN;
BEGIN TRY
    UPDATE dbo.documents SET book_id = 2 WHERE document_id = 7;
END TRY
BEGIN CATCH
    SELECT @ok = IIF(ERROR_NUMBER() = 547, 1, 0), @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-02', @ok, @msg;
GO

PRINT N'S2-03 – Gỡ số đến đã cấp của văn bản 4 -> 50409 (§4.4 khóa bất biến)';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000) = N'không bị chặn';
BEGIN TRAN;
BEGIN TRY
    UPDATE dbo.documents SET book_number = NULL, book_id = NULL, status = 'RECEIVED' WHERE document_id = 4;
END TRY
BEGIN CATCH
    SELECT @ok = IIF(ERROR_NUMBER() = 50409, 1, 0), @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-03', @ok, @msg;
GO

PRINT N'S2-04 – Sửa thẳng bảng ngày nhận / số ký hiệu của văn bản đã vào sổ -> 50409';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e1 INT = 0, @e2 INT = 0;
BEGIN TRAN;
BEGIN TRY UPDATE dbo.documents SET received_at = DATEADD(HOUR, 1, received_at) WHERE document_id = 4; END TRY
BEGIN CATCH SET @e1 = ERROR_NUMBER(); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
BEGIN TRAN;
BEGIN TRY UPDATE dbo.documents SET symbol = N'77/TB-SKHCN-SUA' WHERE document_id = 4; END TRY
BEGIN CATCH SET @e2 = ERROR_NUMBER(); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
SELECT @ok = IIF(@e1 = 50409 AND @e2 = 50409, 1, 0), @msg = CONCAT(N'ngày nhận: ', @e1, N', số ký hiệu: ', @e2);
EXEC #ket_qua 'S2-04', @ok, @msg;
GO

PRINT N'S2-05 – Gắn tệp của văn bản 9 vào phiên bản của văn bản 10 -> FK kép chặn 547';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000) = N'không bị chặn';
BEGIN TRAN;
BEGIN TRY
    INSERT INTO dbo.attachments (document_id, version_id, original_name, stored_name, storage_path, mime_type,
                                 file_ext, size_bytes, uploaded_by)
    VALUES (9, 2, N'nham.docx', 'test-s2-05', N'storage/drafts/test-s2-05', 'application/msword', 'docx', 100, 5);
END TRY
BEGIN CATCH
    SELECT @ok = IIF(ERROR_NUMBER() = 547, 1, 0), @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-05', @ok, @msg;
GO

PRINT N'S2-06 – Văn bản bí mật nhà nước vào sổ thường SDEN -> 50400 (NT-12)';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000) = N'không bị chặn';
BEGIN TRAN;
BEGIN TRY
    UPDATE dbo.document_books SET last_number = last_number + 1 WHERE book_id = 1;
    UPDATE dbo.documents
    SET security_level = 'SECRET', book_id = 1, book_number = (SELECT last_number FROM dbo.document_books WHERE book_id = 1),
        status = 'REGISTERED', registered_at = SYSDATETIME(), registered_by = 4
    WHERE document_id = 7;
END TRY
BEGIN CATCH
    SELECT @ok = IIF(ERROR_NUMBER() = 50400, 1, 0), @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-06', @ok, @msg;
GO

/* ---------- Nhóm 2: tiếp nhận, vào sổ, cấp số đến ---------- */
PRINT N'S2-07 – Tiếp nhận + vào sổ: số tiếp theo, received_at giữ nguyên, có registered_at, lần nhận gốc, lịch sử, nhật ký';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000);
BEGIN TRAN;
BEGIN TRY
    DECLARE @last INT = (SELECT last_number FROM dbo.document_books WHERE book_id = 1);
    DECLARE @id INT, @no INT, @today DATE = CAST(SYSDATETIME() AS DATE);
    DECLARE @recv DATETIME2(0) = DATEADD(MINUTE, -90, SYSDATETIME());
    EXEC dbo.sp_receive_incoming @user_id = 4, @role_id = 4, @doc_type_id = 1, @field_id = 2,
         @summary = N'V/v triển khai chiến dịch tiêm vắc xin sởi', @issuing_org_id = 2,
         @symbol = N'1777/SYT-NVY', @issued_date = @today, @received_at = @recv, @received_via = 'SYSTEM',
         @register = 1, @document_id = @id OUTPUT, @book_number = @no OUTPUT;
    DECLARE @hist NVARCHAR(200) = (SELECT STRING_AGG(CONCAT(ISNULL(old_status, 'NULL'), N'→', new_status), N', ')
                                   WITHIN GROUP (ORDER BY history_id)
                                   FROM dbo.document_status_history WHERE document_id = @id);
    DECLARE @logs INT = (SELECT COUNT(*) FROM dbo.audit_logs WHERE entity_type = 'DOCUMENT' AND entity_id = @id
                                                              AND action IN ('CREATE','REGISTER'));
    DECLARE @rc INT = (SELECT COUNT(*) FROM dbo.document_receipts WHERE document_id = @id AND is_original = 1);
    SET @ok = IIF(@no = @last + 1 AND @hist = N'NULL→RECEIVED, RECEIVED→REGISTERED' AND @logs = 2 AND @rc = 1
                  AND EXISTS (SELECT 1 FROM dbo.documents WHERE document_id = @id AND status = 'REGISTERED'
                                AND received_at = @recv AND registered_at > received_at AND registered_by = 4), 1, 0);
    SET @msg = CONCAT(N'số đến = ', @no, N' (trước đó ', @last, N'), lịch sử: ', @hist, N', nhật ký: ', @logs, N', lần nhận gốc: ', @rc);
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-07', @ok, @msg;
GO

PRINT N'S2-08 – Vào sổ 3 văn bản liên tiếp -> số liên tục, last_number khớp';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000);
BEGIN TRAN;
BEGIN TRY
    DECLARE @last INT = (SELECT last_number FROM dbo.document_books WHERE book_id = 1);
    DECLARE @i INT = 1, @id INT, @no INT, @today DATE = CAST(SYSDATETIME() AS DATE), @sym NVARCHAR(60), @nums NVARCHAR(100) = N'';
    WHILE @i <= 3
    BEGIN
        SET @sym = CONCAT(N'90', @i, N'/TB-SVHTTDL');
        EXEC dbo.sp_receive_incoming @user_id = 4, @role_id = 4, @doc_type_id = 3, @field_id = 4,
             @summary = N'Thông báo lịch tập huấn', @issuing_org_id = 4, @symbol = @sym, @issued_date = @today,
             @register = 1, @document_id = @id OUTPUT, @book_number = @no OUTPUT;
        SET @nums = CONCAT(@nums, IIF(@i > 1, N',', N''), @no);
        SET @i += 1;
    END;
    SET @ok = IIF(@nums = CONCAT(@last + 1, N',', @last + 2, N',', @last + 3)
                  AND (SELECT last_number FROM dbo.document_books WHERE book_id = 1) = @last + 3, 1, 0);
    SET @msg = CONCAT(N'các số đã cấp: ', @nums);
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-08', @ok, @msg;
GO

PRINT N'S2-09 – NT-03: gửi lại cùng khóa yêu cầu -> trả đúng số cũ, không cấp thêm; khóa dùng cho văn bản khác -> 409; vào sổ lại không khóa -> 409';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e1 INT = 0, @e2 INT = 0;
BEGIN TRAN;
BEGIN TRY
    DECLARE @id INT, @n0 INT, @n1 INT, @n2 INT, @today DATE = CAST(SYSDATETIME() AS DATE);
    EXEC dbo.sp_receive_incoming @user_id = 4, @role_id = 4, @doc_type_id = 1, @field_id = 3,
         @summary = N'V/v kiểm tra cơ sở vật chất trường học', @issuing_org_id = 3,
         @symbol = N'1234/SGDĐT-KHTC', @issued_date = @today, @document_id = @id OUTPUT, @book_number = @n0 OUTPUT;
    EXEC dbo.sp_register_incoming @user_id = 4, @role_id = 4, @document_id = @id, @book_number = @n1 OUTPUT, @request_key = 'test-s2-09-key';
    DECLARE @last INT = (SELECT last_number FROM dbo.document_books WHERE book_id = 1);
    EXEC dbo.sp_register_incoming @user_id = 4, @role_id = 4, @document_id = @id, @book_number = @n2 OUTPUT, @request_key = 'test-s2-09-key';
    DECLARE @last2 INT = (SELECT last_number FROM dbo.document_books WHERE book_id = 1);
    BEGIN TRY
        EXEC dbo.sp_register_incoming @user_id = 4, @role_id = 4, @document_id = 7, @book_number = @n0 OUTPUT, @request_key = 'test-s2-09-key';
    END TRY BEGIN CATCH SET @e1 = ERROR_NUMBER(); END CATCH;
    IF XACT_STATE() = -1 ROLLBACK;
    BEGIN TRY
        EXEC dbo.sp_register_incoming @user_id = 4, @role_id = 4, @document_id = 4, @book_number = @n0 OUTPUT;
    END TRY BEGIN CATCH SET @e2 = ERROR_NUMBER(); END CATCH;
    SET @ok = IIF(@n1 = @n2 AND @last = @last2 AND @e1 = 50409 AND @e2 = 50409, 1, 0);
    SET @msg = CONCAT(N'lần 1 = ', @n1, N', gửi lại = ', @n2, N', last_number ', @last, N'→', @last2,
                      N', khóa cho VB khác: ', @e1, N', vào sổ lại: ', @e2);
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-09', @ok, @msg;
GO

PRINT N'S2-10 – NT-04: tiếp nhận lại công văn trùng -> mặc định 409; cho phép ghi lần nhận bổ sung -> ghi vào hồ sơ cũ, không tạo hồ sơ mới';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e INT = 0;
DECLARE @d DATE = (SELECT issued_date FROM dbo.documents WHERE document_id = 1), @id INT, @no INT, @dup BIT;
BEGIN TRY
    EXEC dbo.sp_receive_incoming @user_id = 4, @role_id = 4, @doc_type_id = 1, @field_id = 2,
         @summary = N'Nhận lại lần 2', @issuing_org_id = 2, @symbol = N' 1520 / SYT-NVY ', @issued_date = @d,
         @document_id = @id OUTPUT, @book_number = @no OUTPUT;
END TRY BEGIN CATCH SET @e = ERROR_NUMBER(); END CATCH;
BEGIN TRAN;
BEGIN TRY
    DECLARE @docs0 INT = (SELECT COUNT(*) FROM dbo.documents), @r0 INT = (SELECT COUNT(*) FROM dbo.document_receipts WHERE document_id = 1);
    EXEC dbo.sp_receive_incoming @user_id = 4, @role_id = 4, @doc_type_id = 1, @field_id = 2,
         @summary = N'Nhận lại qua bưu điện', @issuing_org_id = 2, @symbol = N'1520/SYT-NVY', @issued_date = @d,
         @received_via = 'POST', @add_receipt_if_duplicate = 1,
         @document_id = @id OUTPUT, @book_number = @no OUTPUT, @is_duplicate = @dup OUTPUT;
    DECLARE @docs1 INT = (SELECT COUNT(*) FROM dbo.documents), @r1 INT = (SELECT COUNT(*) FROM dbo.document_receipts WHERE document_id = 1);
    SET @ok = IIF(@e = 50409 AND @id = 1 AND @dup = 1 AND @docs1 = @docs0 AND @r1 = @r0 + 1, 1, 0);
    SET @msg = CONCAT(N'mặc định: ', @e, N'; ghi bổ sung -> hồ sơ ', @id, N', is_duplicate = ', @dup,
                      N', số lần nhận ', @r0, N'→', @r1, N', số hồ sơ không đổi: ', IIF(@docs1 = @docs0, N'đúng', N'sai'));
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-10', @ok, @msg;
GO

PRINT N'S2-11 – NT-04: bản thiếu số ký hiệu: không lý do -> 400; có lý do -> tiếp nhận; vào sổ khi chưa xác minh -> 400 + nằm trong ngoại lệ; xác minh xong -> vào sổ được';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e1 INT = 0, @e2 INT = 0;
DECLARE @id INT, @no INT, @today DATE = CAST(SYSDATETIME() AS DATE);
BEGIN TRY
    EXEC dbo.sp_receive_incoming @user_id = 4, @role_id = 4, @doc_type_id = 1, @field_id = 6,
         @summary = N'Công văn photo thiếu số', @issuing_org_id = 6, @issued_date = @today,
         @document_id = @id OUTPUT, @book_number = @no OUTPUT;
END TRY BEGIN CATCH SET @e1 = ERROR_NUMBER(); END CATCH;
BEGIN TRY
    BEGIN TRAN;
    EXEC dbo.sp_receive_incoming @user_id = 4, @role_id = 4, @doc_type_id = 1, @field_id = 6,
         @summary = N'Công văn photo thiếu số', @issuing_org_id = 6, @issued_date = @today,
         @verification_note = N'Bản photo mờ số ký hiệu, cần gọi Sở DTTG xác nhận',
         @document_id = @id OUTPUT, @book_number = @no OUTPUT;
    DECLARE @ex VARCHAR(30) = (SELECT reason_code FROM dbo.v_register_exceptions WHERE document_id = @id);
    BEGIN TRY

        EXEC dbo.sp_register_incoming @user_id = 4, @role_id = 4, @document_id = @id, @book_number = @no OUTPUT;
    END TRY BEGIN CATCH SET @e2 = ERROR_NUMBER(); END CATCH;
    -- lỗi do THROW trước khi thủ tục mở transaction -> XACT_ABORT hủy cả transaction ngoài; làm lại phần tiếp nhận
    IF XACT_STATE() = -1 ROLLBACK;
    IF @@TRANCOUNT = 0
    BEGIN
        BEGIN TRAN;
        EXEC dbo.sp_receive_incoming @user_id = 4, @role_id = 4, @doc_type_id = 1, @field_id = 6,
             @summary = N'Công văn photo thiếu số', @issuing_org_id = 6, @issued_date = @today,
             @verification_note = N'Bản photo mờ số ký hiệu, cần gọi Sở DTTG xác nhận',
             @document_id = @id OUTPUT, @book_number = @no OUTPUT;
    END;
    EXEC dbo.sp_verify_incoming @user_id = 4, @role_id = 4, @document_id = @id,
         @verification_note = N'Đã gọi Sở DTTG: số 310/SDTTG-TG', @symbol = N'310/SDTTG-TG';
    EXEC dbo.sp_register_incoming @user_id = 4, @role_id = 4, @document_id = @id, @book_number = @no OUTPUT;
    SET @ok = IIF(@e1 = 50400 AND @ex = 'NEED_VERIFICATION' AND @e2 = 50400 AND @no IS NOT NULL
                  AND EXISTS (SELECT 1 FROM dbo.documents WHERE document_id = @id AND symbol = N'310/SDTTG-TG' AND verified_by = 4), 1, 0);
    SET @msg = CONCAT(N'không lý do: ', @e1, N'; ngoại lệ: ', @ex, N'; vào sổ chưa xác minh: ', @e2, N'; sau xác minh số đến = ', @no);
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-11', @ok, @msg;
GO

PRINT N'S2-12 – CV Y tế tiếp nhận văn bản đến -> 403; ngày văn bản sau ngày nhận -> 400';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e1 INT = 0, @e2 INT = 0, @id INT, @no INT;
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE), @tomorrow DATE = DATEADD(DAY, 1, CAST(SYSDATETIME() AS DATE));
BEGIN TRY
    EXEC dbo.sp_receive_incoming @user_id = 5, @role_id = 5, @doc_type_id = 1, @field_id = 2, @summary = N'Thử',
         @issuing_org_id = 2, @symbol = N'1/TEST', @issued_date = @today, @document_id = @id OUTPUT, @book_number = @no OUTPUT;
END TRY BEGIN CATCH SET @e1 = ERROR_NUMBER(); END CATCH;
BEGIN TRY
    EXEC dbo.sp_receive_incoming @user_id = 4, @role_id = 4, @doc_type_id = 1, @field_id = 2, @summary = N'Thử',
         @issuing_org_id = 2, @symbol = N'2/TEST', @issued_date = @tomorrow, @document_id = @id OUTPUT, @book_number = @no OUTPUT;
END TRY BEGIN CATCH SET @e2 = ERROR_NUMBER(); END CATCH;
SELECT @ok = IIF(@e1 = 50403 AND @e2 = 50400, 1, 0), @msg = CONCAT(N'mã lỗi: ', @e1, N' / ', @e2);
EXEC #ket_qua 'S2-12', @ok, @msg;
GO

PRINT N'S2-13 – NT-02: nhận 30–31/12 năm trước. Chưa mở sổ -> 404; mở sổ -> cấp số 01 năm cũ; khóa sổ -> 400, hồ sơ vào danh sách ngoại lệ BOOK_CLOSED';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e1 INT = 0, @e2 INT = 0, @ex VARCHAR(30);
DECLARE @prev SMALLINT = YEAR(SYSDATETIME()) - 1, @id INT, @id2 INT, @no INT, @no2 INT;
DECLARE @r1 DATETIME2(0) = DATETIMEFROMPARTS(@prev, 12, 30, 9, 0, 0, 0), @r2 DATETIME2(0) = DATETIMEFROMPARTS(@prev, 12, 31, 16, 0, 0, 0);
DECLARE @i1 DATE = DATEFROMPARTS(@prev, 12, 28);
BEGIN TRY
    BEGIN TRAN;
    BEGIN TRY
        EXEC dbo.sp_receive_incoming @user_id = 4, @role_id = 4, @doc_type_id = 1, @field_id = 1,
             @summary = N'Văn bản cuối năm', @issuing_org_id = 7, @symbol = N'999/SNV-TCCB', @issued_date = @i1,
             @received_at = @r1, @register = 1, @document_id = @id OUTPUT, @book_number = @no OUTPUT;
    END TRY BEGIN CATCH SET @e1 = ERROR_NUMBER(); END CATCH;
    IF @@TRANCOUNT > 0 ROLLBACK;

    BEGIN TRAN;
    DECLARE @books TABLE (book_id INT, code VARCHAR(20), name NVARCHAR(150), direction CHAR(3),
                          book_year SMALLINT, last_number INT, is_active BIT);
    INSERT INTO @books EXEC dbo.sp_ensure_year_books @user_id = 4, @role_id = 4, @year = @prev;
    INSERT INTO @books EXEC dbo.sp_ensure_year_books @user_id = 4, @role_id = 4, @year = @prev;   -- gọi lại không tạo trùng
    EXEC dbo.sp_receive_incoming @user_id = 4, @role_id = 4, @doc_type_id = 1, @field_id = 1,
         @summary = N'Văn bản cuối năm', @issuing_org_id = 7, @symbol = N'999/SNV-TCCB', @issued_date = @i1,
         @received_at = @r1, @register = 1, @document_id = @id OUTPUT, @book_number = @no OUTPUT;
    EXEC dbo.sp_receive_incoming @user_id = 4, @role_id = 4, @doc_type_id = 1, @field_id = 1,
         @summary = N'Văn bản nhận chiều 31/12', @issuing_org_id = 7, @symbol = N'1000/SNV-TCCB', @issued_date = @i1,
         @received_at = @r2, @document_id = @id2 OUTPUT, @book_number = @no2 OUTPUT;
    DECLARE @old_book INT = (SELECT book_id FROM dbo.document_books WHERE book_year = @prev AND code = 'SDEN');
    EXEC dbo.sp_set_book_status @user_id = 4, @role_id = 4, @book_id = @old_book, @is_active = 0, @reason = N'Hết năm hành chính';
    SET @ex = (SELECT reason_code FROM dbo.v_register_exceptions WHERE document_id = @id2);
    DECLARE @cnt INT = (SELECT COUNT(*) FROM dbo.document_books WHERE book_year = @prev);
    BEGIN TRY
        EXEC dbo.sp_register_incoming @user_id = 4, @role_id = 4, @document_id = @id2, @book_number = @no2 OUTPUT;
    END TRY BEGIN CATCH SET @e2 = ERROR_NUMBER(); END CATCH;
    SET @ok = IIF(@e1 = 50404 AND @no = 1 AND @cnt = 4 AND @ex = 'BOOK_CLOSED' AND @e2 = 50400, 1, 0);
    SET @msg = CONCAT(N'chưa mở sổ: ', @e1, N'; số sổ năm ', @prev, N' = ', @cnt, N'; số đến năm cũ = ', @no,
                      N'; sau khi khóa sổ: ngoại lệ ', @ex, N', vào sổ ', @e2);
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-13', @ok, @msg;
GO

PRINT N'S2-14 – CV Y tế mở sổ -> 403; CV Nội vụ mở lại sổ đã khóa -> 403 (chỉ TP)';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e1 INT = 0, @e2 INT = 0;
BEGIN TRY EXEC dbo.sp_ensure_year_books @user_id = 5, @role_id = 5; END TRY BEGIN CATCH SET @e1 = ERROR_NUMBER(); END CATCH;
BEGIN TRY EXEC dbo.sp_set_book_status @user_id = 4, @role_id = 4, @book_id = 1, @is_active = 1, @reason = N'x'; END TRY
BEGIN CATCH SET @e2 = ERROR_NUMBER(); END CATCH;
SELECT @ok = IIF(@e1 = 50403 AND @e2 = 50403, 1, 0), @msg = CONCAT(N'mã lỗi: ', @e1, N' / ', @e2);
EXEC #ket_qua 'S2-14', @ok, @msg;
GO

/* ---------- Nhóm 3: hiệu chỉnh văn bản đến (§4.4) ---------- */
PRINT N'S2-15 – Sau vào sổ: sửa số ký hiệu -> 409 (kể cả TP); hiệu chỉnh không lý do -> 400; có lý do -> được, nhật ký lưu lý do + cũ/mới';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e1 INT = 0, @e2 INT = 0, @e3 INT = 0;
BEGIN TRY EXEC dbo.sp_update_incoming @user_id = 4, @role_id = 4, @document_id = 4, @symbol = N'78/TB-SKHCN', @reason = N'gõ nhầm'; END TRY
BEGIN CATCH SET @e1 = ERROR_NUMBER(); END CATCH;
BEGIN TRY EXEC dbo.sp_update_incoming @user_id = 2, @role_id = 2, @document_id = 4, @symbol = N'78/TB-SKHCN', @reason = N'gõ nhầm'; END TRY
BEGIN CATCH SET @e2 = ERROR_NUMBER(); END CATCH;
BEGIN TRY EXEC dbo.sp_update_incoming @user_id = 4, @role_id = 4, @document_id = 4, @summary = N'Sửa trích yếu'; END TRY
BEGIN CATCH SET @e3 = ERROR_NUMBER(); END CATCH;
BEGIN TRAN;
BEGIN TRY
    EXEC dbo.sp_update_incoming @user_id = 4, @role_id = 4, @document_id = 4,
         @summary = N'Thông báo đăng ký đề tài khoa học cấp cơ sở năm 2027 (bổ sung)', @page_count = 4,
         @reason = N'Nhập thiếu cụm từ trong trích yếu';
    DECLARE @detail NVARCHAR(MAX) = (SELECT TOP (1) detail FROM dbo.audit_logs
                                     WHERE entity_type = 'DOCUMENT' AND entity_id = 4 AND action = 'UPDATE' ORDER BY log_id DESC);
    DECLARE @fields NVARCHAR(200) = (SELECT STRING_AGG(JSON_VALUE(c.value, '$.field'), N',')
                                     WITHIN GROUP (ORDER BY JSON_VALUE(c.value, '$.field'))
                                     FROM OPENJSON(@detail, '$.changes') c);
    SET @ok = IIF(@e1 = 50409 AND @e2 = 50409 AND @e3 = 50400 AND @fields = N'page_count,summary'
                  AND JSON_VALUE(@detail, '$.reason') = N'Nhập thiếu cụm từ trong trích yếu', 1, 0);
    SET @msg = CONCAT(N'CV_NV sửa ký hiệu: ', @e1, N'; TP sửa ký hiệu: ', @e2, N'; không lý do: ', @e3, N'; trường ghi nhật ký: ', @fields);
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-15', @ok, @msg;
GO

PRINT N'S2-16 – Đổi phân loại sau vào sổ: CV Nội vụ -> 403; TP chuyển "Hạn chế nội bộ" -> được (access_class = RESTRICTED)';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e INT = 0;
BEGIN TRY EXEC dbo.sp_update_incoming @user_id = 4, @role_id = 4, @document_id = 4, @access_class = 'RESTRICTED', @reason = N'x'; END TRY
BEGIN CATCH SET @e = ERROR_NUMBER(); END CATCH;
BEGIN TRAN;
BEGIN TRY
    EXEC dbo.sp_update_incoming @user_id = 2, @role_id = 2, @document_id = 4, @access_class = 'RESTRICTED',
         @reason = N'Có thông tin cá nhân của người đăng ký đề tài';
    DECLARE @ac VARCHAR(15), @ss VARCHAR(15);
    SELECT @ac = access_class, @ss = state_secret_level FROM dbo.documents WHERE document_id = 4;
    SET @ok = IIF(@e = 50403 AND @ac = 'RESTRICTED' AND @ss = 'NONE', 1, 0);
    SET @msg = CONCAT(N'CV Nội vụ: ', @e, N'; sau khi TP đổi: ', @ac, N' / ', @ss);
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-16', @ok, @msg;
GO

PRINT N'S2-17 – Hai người cùng sửa, người thứ 2 dùng row_ver cũ -> 409';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000) = N'không bị chặn';
BEGIN TRAN;
BEGIN TRY
    DECLARE @rv BINARY(8) = (SELECT row_ver FROM dbo.documents WHERE document_id = 7);
    EXEC dbo.sp_update_incoming @user_id = 4, @role_id = 4, @document_id = 7, @row_ver = @rv, @note = N'Người 1 sửa';
    EXEC dbo.sp_update_incoming @user_id = 2, @role_id = 2, @document_id = 7, @row_ver = @rv, @note = N'Người 2 sửa';
END TRY
BEGIN CATCH
    SELECT @ok = IIF(ERROR_NUMBER() = 50409, 1, 0), @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-17', @ok, @msg;
GO

PRINT N'S2-18 – CV Y tế sửa văn bản đến -> 403; sửa văn bản đã Hoàn thành -> 409';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e1 INT = 0, @e2 INT = 0;
BEGIN TRY EXEC dbo.sp_update_incoming @user_id = 5, @role_id = 5, @document_id = 1, @note = N'x'; END TRY BEGIN CATCH SET @e1 = ERROR_NUMBER(); END CATCH;
BEGIN TRY EXEC dbo.sp_update_incoming @user_id = 2, @role_id = 2, @document_id = 5, @note = N'x', @reason = N'x'; END TRY BEGIN CATCH SET @e2 = ERROR_NUMBER(); END CATCH;
SELECT @ok = IIF(@e1 = 50403 AND @e2 = 50409, 1, 0), @msg = CONCAT(N'mã lỗi: ', @e1, N' / ', @e2);
EXEC #ket_qua 'S2-18', @ok, @msg;
GO

/* ---------- Nhóm 4: tệp đính kèm (§3.3) ---------- */
PRINT N'S2-19 – Tải lên tệp .exe / tệp 25 MB / tên tệp chứa đường dẫn -> đều 400';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e1 INT = 0, @e2 INT = 0, @e3 INT = 0, @aid INT;
BEGIN TRY
    EXEC dbo.sp_add_attachment @user_id = 4, @role_id = 4, @document_id = 4, @original_name = N'virus.exe',
         @stored_name = 'test-s2-19a', @storage_path = N'storage/docs/test-s2-19a', @mime_type = 'application/octet-stream',
         @size_bytes = 1000, @attachment_id = @aid OUTPUT;
END TRY BEGIN CATCH SET @e1 = ERROR_NUMBER(); END CATCH;
BEGIN TRY
    EXEC dbo.sp_add_attachment @user_id = 4, @role_id = 4, @document_id = 4, @original_name = N'scan.pdf',
         @stored_name = 'test-s2-19b', @storage_path = N'storage/docs/test-s2-19b', @mime_type = 'application/pdf',
         @size_bytes = 26214400, @attachment_id = @aid OUTPUT;
END TRY BEGIN CATCH SET @e2 = ERROR_NUMBER(); END CATCH;
BEGIN TRY
    EXEC dbo.sp_add_attachment @user_id = 4, @role_id = 4, @document_id = 4, @original_name = N'..\..\web.config.pdf',
         @stored_name = 'test-s2-19c', @storage_path = N'storage/docs/test-s2-19c', @mime_type = 'application/pdf',
         @size_bytes = 1000, @attachment_id = @aid OUTPUT;
END TRY BEGIN CATCH SET @e3 = ERROR_NUMBER(); END CATCH;
SELECT @ok = IIF(@e1 = 50400 AND @e2 = 50400 AND @e3 = 50400, 1, 0), @msg = CONCAT(N'mã lỗi: ', @e1, N' / ', @e2, N' / ', @e3);
EXEC #ket_qua 'S2-19', @ok, @msg;
GO

PRINT N'S2-20 – CV Nội vụ đính kèm PDF cho văn bản đến -> được + nhật ký UPLOAD; CV Y tế đính kèm -> 403';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e INT = 0, @aid INT, @aid2 INT;
BEGIN TRY
    EXEC dbo.sp_add_attachment @user_id = 5, @role_id = 5, @document_id = 1, @original_name = N'yte.pdf',
         @stored_name = 'test-s2-20b', @storage_path = N'storage/docs/test-s2-20b', @mime_type = 'application/pdf',
         @size_bytes = 1000, @attachment_id = @aid2 OUTPUT;
END TRY BEGIN CATCH SET @e = ERROR_NUMBER(); END CATCH;
BEGIN TRAN;
BEGIN TRY
    EXEC dbo.sp_add_attachment @user_id = 4, @role_id = 4, @document_id = 4, @original_name = N'Phụ lục đề tài.PDF',
         @stored_name = 'test-s2-20', @storage_path = N'storage/docs/test-s2-20', @mime_type = 'application/pdf',
         @size_bytes = 204800, @attachment_kind = 'APPENDIX', @attachment_id = @aid OUTPUT;
    SET @ok = IIF(@e = 50403
                  AND EXISTS (SELECT 1 FROM dbo.attachments WHERE attachment_id = @aid AND file_ext = 'pdf' AND attachment_kind = 'APPENDIX')
                  AND EXISTS (SELECT 1 FROM dbo.audit_logs WHERE action = 'UPLOAD' AND entity_id = 4
                                                            AND JSON_VALUE(detail, '$.attachment_id') = @aid), 1, 0);
    SET @msg = CONCAT(N'tệp mới id = ', @aid, N', CV Y tế: ', @e);
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-20', @ok, @msg;
GO

PRINT N'S2-21 – Dự thảo 11: đính kèm vào phiên bản cũ -> 409; không chỉ định -> vào bản mới nhất; người không thấy dự thảo -> 404';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e1 INT = 0, @e2 INT = 0, @v_new INT, @aid INT, @gan INT;
BEGIN TRY
    BEGIN TRAN;
    EXEC dbo.sp_add_draft_version @user_id = 7, @role_id = 7, @document_id = 11, @change_note = N'Bổ sung dự toán', @version_id = @v_new OUTPUT;
    BEGIN TRY
        EXEC dbo.sp_add_attachment @user_id = 7, @role_id = 7, @document_id = 11, @version_id = 3,
             @original_name = N'KH_v1_sua.docx', @stored_name = 'test-s2-21a', @storage_path = N'storage/drafts/test-s2-21a',
             @mime_type = 'application/msword', @size_bytes = 5000, @attachment_id = @aid OUTPUT;
    END TRY BEGIN CATCH SET @e1 = ERROR_NUMBER(); END CATCH;
    IF @@TRANCOUNT > 0 ROLLBACK;
    BEGIN TRAN;
    EXEC dbo.sp_add_draft_version @user_id = 7, @role_id = 7, @document_id = 11, @change_note = N'Bổ sung dự toán', @version_id = @v_new OUTPUT;
    EXEC dbo.sp_add_attachment @user_id = 7, @role_id = 7, @document_id = 11,
         @original_name = N'KH_v2.docx', @stored_name = 'test-s2-21b', @storage_path = N'storage/drafts/test-s2-21b',
         @mime_type = 'application/msword', @size_bytes = 5000, @attachment_kind = 'MAIN', @attachment_id = @aid OUTPUT;
    SET @gan = (SELECT version_id FROM dbo.attachments WHERE stored_name = 'test-s2-21b');
    BEGIN TRY
        EXEC dbo.sp_add_attachment @user_id = 8, @role_id = 8, @document_id = 11,
             @original_name = N'chen_ngang.docx', @stored_name = 'test-s2-21c', @storage_path = N'storage/drafts/test-s2-21c',
             @mime_type = 'application/msword', @size_bytes = 5000, @attachment_id = @aid OUTPUT;
    END TRY BEGIN CATCH SET @e2 = ERROR_NUMBER(); END CATCH;
    SET @ok = IIF(@e1 = 50409 AND @e2 = 50404 AND @gan = @v_new, 1, 0);
    SET @msg = CONCAT(N'phiên bản cũ: ', @e1, N'; tệp mới gắn version_id ', @gan, N' (bản mới ', @v_new, N'); người khác: ', @e2);
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-21', @ok, @msg;
GO

PRINT N'S2-22 – NT-05 / §1.3: tệp văn bản hạn chế 6. CV Y tế (không có căn cứ) -> 404 + ACCESS_DENIED; được cấp quyền CHỈ XEM -> thấy hồ sơ nhưng tải -> 403; TP, CV Nội vụ -> tải được';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e1 INT = 0, @e2 INT = 0, @seen INT = 0, @cd BIT;
DECLARE @aid INT = (SELECT TOP (1) attachment_id FROM dbo.attachments WHERE document_id = 6 AND is_deleted = 0);
DECLARE @deny0 INT = (SELECT COUNT(*) FROM dbo.audit_logs WHERE action = 'ACCESS_DENIED' AND user_id = 5 AND entity_id = 6);
BEGIN TRY EXEC dbo.sp_get_attachment_for_download @user_id = 5, @role_id = 5, @attachment_id = @aid; END TRY
BEGIN CATCH SET @e1 = ERROR_NUMBER(); END CATCH;
DECLARE @deny1 INT = (SELECT COUNT(*) FROM dbo.audit_logs WHERE action = 'ACCESS_DENIED' AND user_id = 5 AND entity_id = 6);
BEGIN TRAN;
BEGIN TRY
    INSERT INTO dbo.document_access_grants (document_id, user_id, granted_by, can_download, expires_at)
    VALUES (6, 5, 2, 0, DATEADD(DAY, 7, SYSDATETIME()));
    SELECT @seen = COUNT(*), @cd = MAX(CAST(can_download AS INT)) FROM dbo.fn_visible_documents(5, 5) WHERE document_id = 6;
    BEGIN TRY EXEC dbo.sp_get_attachment_for_download @user_id = 5, @role_id = 5, @attachment_id = @aid; END TRY
    BEGIN CATCH SET @e2 = ERROR_NUMBER(); END CATCH;
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
BEGIN TRAN;
DECLARE @f TABLE (attachment_id INT, document_id INT, original_name NVARCHAR(255), stored_name VARCHAR(100),
                  storage_path NVARCHAR(400), mime_type VARCHAR(100), file_ext VARCHAR(10), size_bytes BIGINT, sha256 CHAR(64));
BEGIN TRY
    INSERT INTO @f EXEC dbo.sp_get_attachment_for_download @user_id = 2, @role_id = 2, @attachment_id = @aid;
    INSERT INTO @f EXEC dbo.sp_get_attachment_for_download @user_id = 4, @role_id = 4, @attachment_id = @aid;
    DECLARE @dl INT = (SELECT COUNT(*) FROM dbo.audit_logs WHERE action = 'DOWNLOAD' AND entity_id = 6 AND user_id IN (2, 4)
                                                             AND JSON_VALUE(detail, '$.attachment_id') = @aid
                                                             AND created_at >= DATEADD(MINUTE, -1, SYSDATETIME()));
    SET @ok = IIF(@e1 = 50404 AND @deny1 = @deny0 + 1 AND @seen = 1 AND @cd = 0 AND @e2 = 50403
                  AND (SELECT COUNT(*) FROM @f WHERE storage_path IS NOT NULL) = 2 AND @dl >= 2, 1, 0);
    SET @msg = CONCAT(N'không căn cứ: ', @e1, N' (+', @deny1 - @deny0, N' ACCESS_DENIED); cấp quyền chỉ xem: thấy ', @seen,
                      N', tải ', @e2, N'; TP + CV Nội vụ tải được ', (SELECT COUNT(*) FROM @f), N' lượt, nhật ký DOWNLOAD ', @dl);
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-22', @ok, @msg;
GO

PRINT N'S2-23 – Xóa tệp: người không tải lên -> 403; người tải lên xóa -> được, sau đó tải -> 404';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e1 INT = 0, @e2 INT = 0, @aid INT, @deleted BIT = 0;
BEGIN TRY EXEC dbo.sp_delete_attachment @user_id = 1, @role_id = 1, @attachment_id = 1; END TRY BEGIN CATCH SET @e1 = ERROR_NUMBER(); END CATCH;
BEGIN TRAN;
BEGIN TRY
    EXEC dbo.sp_add_attachment @user_id = 4, @role_id = 4, @document_id = 7, @original_name = N'giay_moi.pdf',
         @stored_name = 'test-s2-23', @storage_path = N'storage/docs/test-s2-23', @mime_type = 'application/pdf',
         @size_bytes = 3000, @attachment_id = @aid OUTPUT;
    EXEC dbo.sp_delete_attachment @user_id = 4, @role_id = 4, @attachment_id = @aid, @reason = N'Tải nhầm tệp';
    SET @deleted = IIF(EXISTS (SELECT 1 FROM dbo.attachments WHERE attachment_id = @aid AND is_deleted = 1 AND deleted_by = 4), 1, 0);
    BEGIN TRY EXEC dbo.sp_get_attachment_for_download @user_id = 4, @role_id = 4, @attachment_id = @aid; END TRY
    BEGIN CATCH SET @e2 = ERROR_NUMBER(); END CATCH;
    SELECT @ok = IIF(@e1 = 50403 AND @e2 = 50404 AND @deleted = 1, 1, 0), @msg = CONCAT(N'PCT xóa: ', @e1, N'; tải sau khi xóa: ', @e2);
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-23', @ok, @msg;
GO

/* ---------- Nhóm 5: văn bản đi – cấp số, phát hành (§2.3) ---------- */
PRINT N'S2-24 – NT-08: cấp số Công văn UBND ban hành -> "0n/UBND-VHXH"; Báo cáo Phòng ban hành -> "0n/BC-VHXH"; trạng thái NUMBERED, chốt ngày ban hành';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000);
BEGIN TRAN;
BEGIN TRY
    DECLARE @n1 INT, @s1 NVARCHAR(60), @n2 INT, @s2 NVARCHAR(60);
    EXEC dbo.sp_assign_outgoing_number @user_id = 4, @role_id = 4, @document_id = 13, @book_number = @n1 OUTPUT, @symbol = @s1 OUTPUT;
    UPDATE dbo.documents SET status = 'SIGNED', signed_by = 2, signed_at = SYSDATETIME() WHERE document_id = 10;   -- giả lập đã ký
    EXEC dbo.sp_assign_outgoing_number @user_id = 4, @role_id = 4, @document_id = 10, @book_number = @n2 OUTPUT, @symbol = @s2 OUTPUT;
    SET @ok = IIF(@s1 = CONCAT(N'0', @n1, N'/UBND-VHXH') AND @s2 = CONCAT(N'0', @n2, N'/BC-VHXH') AND @n2 = @n1 + 1
                  AND NOT EXISTS (SELECT 1 FROM dbo.documents WHERE document_id IN (10, 13)
                                    AND (status <> 'NUMBERED' OR issued_date <> CAST(SYSDATETIME() AS DATE)))
                  AND EXISTS (SELECT 1 FROM dbo.document_status_history WHERE document_id = 13 AND new_status = 'NUMBERED'), 1, 0);
    SET @msg = CONCAT(N'Công văn: ', @s1, N'; Báo cáo: ', @s2);
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-24', @ok, @msg;
GO

PRINT N'S2-25 – NT-07: cấp số khi chưa ký -> 400; NT-03: gửi lại cùng khóa -> trả số cũ; cấp số lần 2 không khóa -> 409';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e1 INT = 0, @e2 INT = 0, @n0 INT;
-- Từ 2.2.4 chỉ Văn thư (CV_NV) được cấp số: đưa văn bản 13 về trạng thái đang trình (chưa duyệt/ký),
-- Văn thư cấp số phải bị chặn 50400. Giao dịch được rollback ngay.
BEGIN TRAN;
UPDATE dbo.documents SET status = 'PENDING_APPROVAL', signed_by = NULL, signed_at = NULL WHERE document_id = 13;
BEGIN TRY EXEC dbo.sp_assign_outgoing_number @user_id = 4, @role_id = 4, @document_id = 13, @book_number = @n0 OUTPUT; END TRY
BEGIN CATCH SET @e1 = ERROR_NUMBER(); END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
BEGIN TRAN;
BEGIN TRY
    DECLARE @n1 INT, @n2 INT, @s1 NVARCHAR(60), @s2 NVARCHAR(60);
    EXEC dbo.sp_assign_outgoing_number @user_id = 4, @role_id = 4, @document_id = 13, @request_key = 'test-s2-25-key',
         @book_number = @n1 OUTPUT, @symbol = @s1 OUTPUT;
    DECLARE @last INT = (SELECT last_number FROM dbo.document_books WHERE book_id = 2);
    EXEC dbo.sp_assign_outgoing_number @user_id = 4, @role_id = 4, @document_id = 13, @request_key = 'test-s2-25-key',
         @book_number = @n2 OUTPUT, @symbol = @s2 OUTPUT;
    DECLARE @same BIT = IIF(@n1 = @n2 AND @s1 = @s2 AND @last = (SELECT last_number FROM dbo.document_books WHERE book_id = 2), 1, 0);
    BEGIN TRY EXEC dbo.sp_assign_outgoing_number @user_id = 4, @role_id = 4, @document_id = 13, @book_number = @n0 OUTPUT; END TRY
    BEGIN CATCH SET @e2 = ERROR_NUMBER(); END CATCH;
    SELECT @ok = IIF(@e1 = 50400 AND @same = 1 AND @e2 = 50409, 1, 0),
           @msg = CONCAT(N'chưa ký: ', @e1, N'; gửi lại cùng khóa: ', @s1, N' / ', @s2, N'; cấp lần 2: ', @e2);
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-25', @ok, @msg;
GO

PRINT N'S2-26 – Phát hành văn bản đã cấp số giữ nguyên số; vào sổ văn bản đi; số ký hiệu đã khóa (409)';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e INT = 0;
BEGIN TRAN;
BEGIN TRY
    DECLARE @n1 INT, @s1 NVARCHAR(60), @n2 INT;
    EXEC dbo.sp_assign_outgoing_number @user_id = 4, @role_id = 4, @document_id = 13, @book_number = @n1 OUTPUT, @symbol = @s1 OUTPUT;
    EXEC dbo.sp_issue_document @user_id = 4, @role_id = 4, @document_id = 13, @book_number = @n2 OUTPUT;
    DECLARE @reg INT = (SELECT COUNT(*) FROM dbo.v_outgoing_register WHERE document_id = 13 AND so_di = @n1 AND status = 'ISSUED');
    BEGIN TRY UPDATE dbo.documents SET symbol = N'99/UBND-VHXH' WHERE document_id = 13; END TRY
    BEGIN CATCH SET @e = ERROR_NUMBER(); END CATCH;
    SELECT @ok = IIF(@n1 = @n2 AND @reg = 1 AND @e = 50409, 1, 0),
           @msg = CONCAT(N'số cấp = ', @n1, N', số khi phát hành = ', @n2, N', trong sổ đi: ', @reg, N', sửa ký hiệu: ', @e);
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-26', @ok, @msg;
GO

PRINT N'S2-27 – NT-12: văn bản đi bí mật nhà nước (giả lập) tự vào sổ SDI_MAT, có dãy số riêng bắt đầu từ 01';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000);
BEGIN TRAN;
BEGIN TRY
    DECLARE @doc INT, @ver INT, @n INT, @s NVARCHAR(60);
    EXEC dbo.sp_create_draft @user_id = 2, @role_id = 2, @doc_type_id = 4, @field_id = 1,
         @summary = N'[GIẢ LẬP] Báo cáo mật về công tác bảo vệ chính trị nội bộ', @security_level = 'SECRET',
         @document_id = @doc OUTPUT, @version_id = @ver OUTPUT;
    UPDATE dbo.documents SET status = 'SIGNED', signed_by = 1, signed_at = SYSDATETIME() WHERE document_id = @doc;
    -- Văn bản mật: Văn thư chỉ thấy khi được cấp quyền tiếp cận cụ thể (đặc tả §3.2)
    INSERT INTO dbo.document_access_grants (document_id, user_id, granted_by) VALUES (@doc, 4, 2);
    -- Từ 2.2.4 chỉ Văn thư (CV_NV) được cấp số
    EXEC dbo.sp_assign_outgoing_number @user_id = 4, @role_id = 4, @document_id = @doc, @book_number = @n OUTPUT, @symbol = @s OUTPUT;
    DECLARE @code VARCHAR(20) = (SELECT b.code FROM dbo.documents d JOIN dbo.document_books b ON b.book_id = d.book_id WHERE d.document_id = @doc);
    DECLARE @ss VARCHAR(15) = (SELECT state_secret_level FROM dbo.documents WHERE document_id = @doc);
    SET @ok = IIF(@code = 'SDI_MAT' AND @n = 1 AND @s = N'01/BC-VHXH' AND @ss = 'SECRET', 1, 0);
    SET @msg = CONCAT(N'sổ ', @code, N', số ', @s, N', độ mật ', @ss);
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-27', @ok, @msg;
GO

PRINT N'S2-28 – NT-09: nơi nhận có trạng thái chuyển phát riêng; mặc định WAITING; trạng thái lạ bị chặn 547';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e INT = 0;
BEGIN TRAN;
BEGIN TRY
    INSERT INTO dbo.document_recipients (document_id, org_id, channel) VALUES (14, 2, 'EMAIL');
    DECLARE @st VARCHAR(10) = (SELECT delivery_status FROM dbo.document_recipients WHERE recipient_id = SCOPE_IDENTITY());
    DECLARE @delivered INT = (SELECT COUNT(*) FROM dbo.document_recipients WHERE document_id = 14 AND delivery_status = 'DELIVERED');
    BEGIN TRY UPDATE dbo.document_recipients SET delivery_status = 'LOST' WHERE document_id = 14; END TRY
    BEGIN CATCH SET @e = ERROR_NUMBER(); END CATCH;
    SELECT @ok = IIF(@st = 'WAITING' AND @delivered >= 1 AND @e = 547, 1, 0),
           @msg = CONCAT(N'nơi nhận mới: ', @st, N'; nơi đã gửi (dữ liệu cũ): ', @delivered, N' DELIVERED; trạng thái lạ: ', @e);
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
EXEC #ket_qua 'S2-28', @ok, @msg;
GO

/* ---------- Nhóm 6: chi tiết, tra cứu, phân loại ---------- */
PRINT N'S2-29 – §1.3: CV Y tế xem chi tiết văn bản hạn chế 6 -> 404 (không lộ tồn tại); TP xem (phần A4) đã ghi VIEW';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000), @e INT = 0;
BEGIN TRY EXEC dbo.sp_get_document_detail @user_id = 5, @role_id = 5, @document_id = 6; END TRY BEGIN CATCH SET @e = ERROR_NUMBER(); END CATCH;
DECLARE @v INT = (SELECT COUNT(*) FROM dbo.audit_logs WHERE action = 'VIEW' AND user_id = 2 AND entity_type = 'DOCUMENT' AND entity_id = 1);
SELECT @ok = IIF(@e = 50404 AND @v >= 1, 1, 0), @msg = CONCAT(N'CV Y tế: ', @e, N'; lượt VIEW của TP với văn bản 1: ', @v);
EXEC #ket_qua 'S2-29', @ok, @msg;
GO

PRINT N'S2-30 – Tra cứu: lọc có tệp; tìm theo tên cơ quan không dấu; CV Y tế lọc hạn chế -> 0 dòng; NT-11: văn bản Hỏa tốc lên đầu';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000);
CREATE TABLE #s (document_id INT, direction CHAR(3), book_code VARCHAR(20), book_number INT, symbol NVARCHAR(60),
                 doc_type_name NVARCHAR(100), summary NVARCHAR(500), field_name NVARCHAR(100), org_name NVARCHAR(255),
                 issued_date DATE, received_at DATETIME2(0), security_level VARCHAR(12), urgency VARCHAR(10),
                 status VARCHAR(20), due_date DATE, can_download BIT, total_rows INT,
                 book_year SMALLINT, page_count SMALLINT, received_via VARCHAR(10), attachment_count INT,
                 access_class VARCHAR(15), state_secret_level VARCHAR(15), urgency_rank INT,
                 q CHAR(1) NULL, seq INT IDENTITY(1,1));
DECLARE @id INT, @no INT;
BEGIN TRAN;
BEGIN TRY
    -- văn bản Hỏa tốc có ngày nhận rất cũ: nếu chỉ sắp theo ngày thì nằm cuối, ưu tiên độ khẩn thì phải lên đầu
    EXEC dbo.sp_receive_incoming @user_id = 4, @role_id = 4, @doc_type_id = 3, @field_id = 2,
         @summary = N'Thông báo hỏa tốc về dịch bệnh', @issuing_org_id = 2, @symbol = N'2001/TB-SYT', @issued_date = '2000-01-01',
         @received_at = '2000-01-01T08:00:00', @urgency = 'EXPRESS', @document_id = @id OUTPUT, @book_number = @no OUTPUT;
    INSERT INTO #s (document_id, direction, book_code, book_number, symbol, doc_type_name, summary, field_name, org_name,
                    issued_date, received_at, security_level, urgency, status, due_date, can_download, total_rows,
                    book_year, page_count, received_via, attachment_count, access_class, state_secret_level, urgency_rank)
    EXEC dbo.sp_search_documents @user_id = 2, @role_id = 2, @has_attachment = 1;
    UPDATE #s SET q = 'A' WHERE q IS NULL;
    INSERT INTO #s (document_id, direction, book_code, book_number, symbol, doc_type_name, summary, field_name, org_name,
                    issued_date, received_at, security_level, urgency, status, due_date, can_download, total_rows,
                    book_year, page_count, received_via, attachment_count, access_class, state_secret_level, urgency_rank)
    EXEC dbo.sp_search_documents @user_id = 2, @role_id = 2, @keyword = N'so y te', @direction = 'IN';
    UPDATE #s SET q = 'B' WHERE q IS NULL;
    INSERT INTO #s (document_id, direction, book_code, book_number, symbol, doc_type_name, summary, field_name, org_name,
                    issued_date, received_at, security_level, urgency, status, due_date, can_download, total_rows,
                    book_year, page_count, received_via, attachment_count, access_class, state_secret_level, urgency_rank)
    EXEC dbo.sp_search_documents @user_id = 5, @role_id = 5, @access_class = 'RESTRICTED';
    UPDATE #s SET q = 'C' WHERE q IS NULL;
    INSERT INTO #s (document_id, direction, book_code, book_number, symbol, doc_type_name, summary, field_name, org_name,
                    issued_date, received_at, security_level, urgency, status, due_date, can_download, total_rows,
                    book_year, page_count, received_via, attachment_count, access_class, state_secret_level, urgency_rank)
    EXEC dbo.sp_search_documents @user_id = 4, @role_id = 4, @status = 'RECEIVED', @priority_first = 1;
    UPDATE #s SET q = 'D' WHERE q IS NULL;
    DECLARE @a INT = (SELECT COUNT(*) FROM #s WHERE q = 'A'),
            @a_bad INT = (SELECT COUNT(*) FROM #s WHERE q = 'A' AND attachment_count = 0),
            @b INT = (SELECT COUNT(*) FROM #s WHERE q = 'B'),
            @b_bad INT = (SELECT COUNT(*) FROM #s WHERE q = 'B' AND org_name <> N'Sở Y tế'),
            @c INT = (SELECT COUNT(*) FROM #s WHERE q = 'C'),
            @first INT = (SELECT TOP (1) document_id FROM #s WHERE q = 'D' ORDER BY seq);
    SET @ok = IIF(@a > 0 AND @a_bad = 0 AND @b >= 2 AND @b_bad = 0 AND @c = 0 AND @first = @id, 1, 0);
    SET @msg = CONCAT(N'có tệp: ', @a, N' dòng; "so y te": ', @b, N' dòng; CV Y tế lọc hạn chế: ', @c,
                      N' dòng; đầu danh sách chờ vào sổ: văn bản ', @first, N' (Hỏa tốc = ', @id, N')');
END TRY
BEGIN CATCH
    SET @msg = CONCAT(N'(', ERROR_NUMBER(), N') ', ERROR_MESSAGE());
END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
DROP TABLE #s;
EXEC #ket_qua 'S2-30', @ok, @msg;
GO

PRINT N'S2-31 – §3.1: hai trường phân loại suy ra đúng; văn bản 6 của S1 đã chuyển "Hạn chế nội bộ"';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000);
DECLARE @m TABLE (sl VARCHAR(12), ac VARCHAR(15), ss VARCHAR(15));
BEGIN TRAN;
UPDATE dbo.documents SET security_level = 'SECRET' WHERE document_id = 9;      -- văn bản chưa vào sổ
INSERT INTO @m SELECT security_level, access_class, state_secret_level FROM dbo.documents WHERE document_id IN (1, 6, 9);
ROLLBACK;
DECLARE @r NVARCHAR(200) = (SELECT STRING_AGG(CONCAT(sl, ':', ac, '/', ss), ', ') WITHIN GROUP (ORDER BY sl) FROM @m);
SELECT @ok = IIF(@r = N'NORMAL:PUBLIC/NONE, RESTRICTED:RESTRICTED/NONE, SECRET:RESTRICTED/SECRET', 1, 0), @msg = @r;
EXEC #ket_qua 'S2-31', @ok, @msg;
GO

PRINT N'S2-32 – Migration đã ghi vào schema_migrations; FK kép và trigger đang bật, được tin cậy';
DECLARE @ok BIT = 0, @msg NVARCHAR(1000);
DECLARE @m INT = (SELECT COUNT(*) FROM dbo.schema_migrations WHERE version = '2026.11-S2-2.1.2');
DECLARE @fk INT = (SELECT COUNT(*) FROM sys.foreign_keys
                   WHERE name IN ('FK_documents_books_direction','FK_attachments_versions_same_doc','FK_approval_requests_versions_same_doc')
                     AND is_disabled = 0 AND is_not_trusted = 0);
DECLARE @tr INT = (SELECT COUNT(*) FROM sys.triggers WHERE name = 'tr_documents_numbering_and_history' AND is_disabled = 0);
DECLARE @bk INT = (SELECT COUNT(*) FROM dbo.document_books WHERE book_year = YEAR(SYSDATETIME()));
SELECT @ok = IIF(@m = 1 AND @fk = 3 AND @tr = 1 AND @bk = 4, 1, 0),
       @msg = CONCAT(N'migration: ', @m, N', FK kép: ', @fk, N'/3, trigger: ', @tr, N', số sổ năm nay: ', @bk, N'/4');
EXEC #ket_qua 'S2-32', @ok, @msg;
GO

DECLARE @pass INT = (SELECT COUNT(*) FROM #kq WHERE ok = 1), @total INT = (SELECT COUNT(*) FROM #kq);
PRINT CONCAT(N'===== TỔNG KẾT: ', @pass, N' / ', @total, N' PASS =====');
IF @pass < @total
    SELECT test_id AS ca_that_bai FROM #kq WHERE ok = 0;
DROP TABLE #kq;
GO
