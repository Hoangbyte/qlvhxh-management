# CSDL Sprint 2 – Task 2.1.2: Sổ văn bản và tệp đính kèm

Người làm: **Đăng** · Nhánh: `feat/2.1.2-db-van-ban` · Căn cứ: `DAC_TA_VAN_BAN_VA_PHAN_QUYEN.md` (2.1.1 – Hải)
Phục vụ: 2.1.3 (Minh), 2.1.4 (Lâm), 2.1.5 (Hoàng), 2.2.x (Minh, Hưng, Hoàng), 2.3.4 / 2.4.1 (Hiếu)

## 1. Chạy thế nào

| Tình huống | Việc cần làm |
|---|---|
| Đã có CSDL Sprint 1 (đang có dữ liệu) | Chạy `database/05_sprint2_migration_van_ban.sql`. Không mất dữ liệu, chạy lại nhiều lần không lỗi. |
| Cài mới từ đầu | `01_schema` → `02_programmability` → `03_seed_data` → `05_sprint2_migration_van_ban` |
| Kiểm tra | `04_demo_queries_and_tests.sql` (25 ca S1) và `06_sprint2_tests.sql` (32 ca S2). Dòng cuối của 06 phải là `TỔNG KẾT: 32 / 32 PASS`. |

Đã chạy thử trên SQL Server 2022 (16.0.4325) theo 3 cách: cài mới; áp 05 lên CSDL Sprint 1 đã qua kiểm thử (chạy 05 hai lần); chạy lại 01→03→05 trên CSDL đã migrate. Cả ba đều 25/25 + 32/32 PASS.

Thay đổi ở file cũ: `01_schema.sql` thêm `DROP TABLE` cho 4 bảng mới (nếu không thì chạy lại 01 sẽ lỗi khóa ngoại); `04_demo_queries_and_tests.sql` sửa lỗi Msg 1046 ở TC12, TC22.

## 2. Đối chiếu với đặc tả 2.1.1

| Đặc tả | Đã làm trong CSDL |
|---|---|
| §1.1 `managing_org_id` | Cột mới ở `documents` và `document_books`, mặc định = Phòng Văn hóa – Xã hội (`system_settings.MANAGING_ORG_ID`) |
| §1.1, §3.1 `access_class`, `state_secret_level` | Hai **cột tính toán** suy ra từ `security_level` (xem mục 3) |
| §1.1 `registered_at`, `registered_by`, `signed_at` | Cột mới; `received_at` không bị ghi đè khi vào sổ |
| §1.2 Sổ theo `(managing_org_id, book_year, direction, code)`, mã `SDEN`, `SDI`, `SDEN_MAT`, `SDI_MAT` | Khóa duy nhất mới; mỗi năm có 4 sổ; cột `is_secret`, `closed_at`, `closed_by` |
| §1.2 Nơi nhận: kênh gửi, trạng thái chuyển phát | `document_recipients` thêm `channel`, `delivery_status` (`WAITING`/`DELIVERED`/`CONFIRMED`/`FAILED`/`UNKNOWN`), `attempt_count`, `confirmed_at`, `evidence`, `last_error` |
| §1.3 Không có quyền xem → 404, có xem không có tải → 403 | Các thủ tục mới đều theo quy tắc này và ghi `ACCESS_DENIED` |
| §1.3, NT-03 Gửi lại yêu cầu cấp số → trả kết quả cũ | Tham số `@request_key` + bảng `request_keys` |
| §2.1, NT-02 Khóa sổ cuối năm, xử lý ngoại lệ | `sp_set_book_status`, view `v_register_exceptions` |
| §2.2, NT-04 Nhận trùng → ghi thêm lần nhận; thiếu số → xác minh | Bảng `document_receipts`, `@add_receipt_if_duplicate`, `sp_verify_incoming` |
| §2.3, NT-08 Số ký hiệu có số 0 đứng đầu: `08/BC-VHXH`, `42/UBND-VHXH` | `fn_outgoing_symbol`, `sp_assign_outgoing_number` |
| §4.1 Độ khẩn Thượng khẩn; NT-11 khẩn lên đầu | Giá trị `TOP_URGENT`; tra cứu có `@priority_first` |
| §4.2 Trạng thái `SIGNED`, `NUMBERED`, `READY_TO_SEND` | Đã thêm vào ràng buộc trạng thái |
| §4.4 Khóa cứng trường định danh; hiệu chỉnh phải có lý do | Trigger khóa sổ, số, số ký hiệu, cơ quan, ngày văn bản, ngày nhận (kể cả TP, kể cả sửa thẳng bảng); `sp_update_incoming` bắt buộc `@reason` sau khi vào sổ |
| NT-05 Chỉ mất quyền tải | `document_access_grants.can_download = 0` → xem được, tải 403 |
| NT-10 Đính chính / thay thế / thu hồi | Cột `related_document_id`, `relation_type`, `recalled_at`, `recalled_by` (chỉ có cấu trúc, thủ tục thuộc 2.2.x) |
| NT-12 Bí mật nhà nước giả lập | Văn bản mật tự vào sổ `SDEN_MAT` / `SDI_MAT` với dãy số riêng; trigger chặn vào nhầm sổ |

## 3. Phân loại văn bản (§3.1) – lưu ý tương thích

Code Sprint 1 và nhánh 2.3.1 của Kiên đang đọc `security_level`, nên cột này được **giữ lại** và thêm giá trị `RESTRICTED`. Hai trường của đặc tả là cột tính toán, chỉ đọc:

| `security_level` | `access_class` | `state_secret_level` |
|---|---|---|
| `NORMAL` | `PUBLIC` | `NONE` |
| `RESTRICTED` | `RESTRICTED` | `NONE` |
| `CONFIDENTIAL` / `SECRET` / `TOP_SECRET` | `RESTRICTED` | như cột bên trái |

Thủ tục mới nhận `@access_class`, `@state_secret_level` và tự quy đổi (`fn_security_level`). Văn bản 6 trong dữ liệu mẫu S1 (đang ở sổ thường) được chuyển thành `RESTRICTED`; quyền xem của nó không đổi.

## 4. Thủ tục cho backend

Mọi thủ tục nhận `@user_id`, `@role_id` (vai trò đang hoạt động) và tự kiểm quyền. Mã lỗi: `50400` → 400, `50403` → 403, `50404` → 404, `50409` → 409. Nên truyền `@ip_address`.

| Thủ tục | Endpoint gợi ý | Ghi chú |
|---|---|---|
| `sp_receive_incoming` | `POST /api/documents/incoming` | Tạo VB đến `RECEIVED` + lần nhận gốc. `@register = 1` thì vào sổ luôn. Trùng → 409, trừ khi `@add_receipt_if_duplicate = 1` (trả hồ sơ cũ, `@is_duplicate = 1`). Thiếu số ký hiệu / ngày → phải có `@verification_note`. |
| `sp_verify_incoming` | `POST /api/documents/:id/verify` | Ghi kết quả xác minh, có thể bổ sung số ký hiệu / ngày. |
| `sp_register_incoming` | `POST /api/documents/:id/register` | `@book_id` bỏ trống = tự chọn sổ đến (thường / mật) của năm nhận. Sổ đã khóa → 400 và văn bản vào `v_register_exceptions`. Gửi `@request_key` để bấm lại không cấp số mới. |
| `sp_update_incoming` | `PATCH /api/documents/:id` | Tham số NULL = giữ nguyên. Gửi `@row_ver` (lấy từ chi tiết) → người khác đã sửa thì 409. Sau khi vào sổ bắt buộc `@reason`; đổi phân loại chỉ TP. |
| `sp_assign_outgoing_number` | `POST /api/documents/:id/number` | `APPROVED`/`SIGNED` → `NUMBERED`. Chưa duyệt/ký → 400; đã cấp → 409; có `@request_key`. Trả `@book_number`, `@symbol`. |
| `sp_issue_document` (thay bản S1, tham số cũ giữ nguyên) | `POST /api/documents/:id/issue` | Văn bản chưa cấp số thì cấp luôn; đã cấp thì giữ số. |
| `sp_get_document_detail` | `GET /api/documents/:id` | **7 recordset**: `[0]` thông tin chung (có `row_ver`, `can_download`, `can_edit`, `identity_fields_locked`, `edit_requires_reason`, `can_change_classification`), `[1]` tệp, `[2]` phiên bản, `[3]` nơi nhận + chuyển phát, `[4]` luân chuyển, `[5]` lịch sử trạng thái, `[6]` các lần nhận. |
| `sp_search_documents` (mở rộng) | `GET /api/documents` | Tham số cũ giữ nguyên; thêm `@security_level`, `@access_class`, `@state_secret_level`, `@urgency`, `@book_id`, `@year`, `@has_attachment`, `@priority_first`. Cột mới ở cuối. |
| `sp_add_attachment` | `POST /api/documents/:id/attachments` | Xem mục 5. |
| `fn_document_attachments(u, r, doc)` | `GET /api/documents/:id/attachments` | Không có `storage_path`. |
| `sp_get_attachment_for_download` | `GET /api/documents/:id/attachments/:attachment_id` (§3.3) | Không xem được → 404, xem được nhưng không được tải → 403; cả hai ghi `ACCESS_DENIED`. Thành công ghi `DOWNLOAD` và trả `storage_path`. |
| `sp_delete_attachment` | `DELETE /api/documents/:id/attachments/:attachment_id` | Xóa mềm; người tải lên hoặc TP. |
| `sp_ensure_year_books`, `sp_set_book_status` | gọi khi khởi động / màn hình quản lý sổ | Mở 4 sổ của năm; khóa sổ (văn thư, TP), mở lại sổ (chỉ TP). |

```js
const r = await pool.request()
  .input('user_id', sql.Int, req.user.userId)
  .input('role_id', sql.Int, req.user.activeRoleId)
  .input('document_id', sql.Int, Number(req.params.id))
  .input('ip_address', sql.VarChar(45), req.ip)
  .execute('dbo.sp_get_document_detail');
const [info, files, versions, recipients, handlings, history, receipts] = r.recordsets;
```

## 5. Luồng tải tệp lên (cho Hoàng – 2.1.5)

1. Backend nhận tệp, sinh tên lưu ngẫu nhiên (`crypto.randomUUID()`), lưu vào thư mục **không public**.
2. Gọi `sp_add_attachment` với `original_name`, `stored_name`, `storage_path`, `mime_type`, `size_bytes`, `sha256`.
3. Thủ tục lỗi → backend xóa tệp vừa lưu.

Thủ tục tự kiểm tra đuôi tệp (`ALLOWED_FILE_EXT`), dung lượng (`MAX_FILE_SIZE_MB`), tên tệp không chứa đường dẫn, và quyền:

| Văn bản | Ai được đính kèm |
|---|---|
| VB đến (chưa Hoàn thành) | CV Nội vụ (văn thư), Trưởng phòng |
| Dự thảo `DRAFT` / `RETURNED` | Chỉ người soạn; tệp tự gắn vào phiên bản mới nhất, phiên bản cũ đã khóa |
| `APPROVED` … `ISSUED` | Văn thư, lãnh đạo (bản ký / bản phát hành) |
| `PENDING_APPROVAL`, `CANCELLED` | Không ai (409) |

## 6. Chưa làm trong 2.1.2 (thuộc task khác)

Phần này mình ghi lại để các bạn biết đặc tả còn yêu cầu gì mà CSDL mới chỉ có cấu trúc:

- Bước ký `APPROVED → SIGNED` (ghi `signed_at`), rút trình, hủy dự thảo, `READY_TO_SEND`, gửi lại nơi nhận lỗi, đính chính / thu hồi: thủ tục thuộc 2.2.2 (Minh).
- Mở lại hồ sơ `COMPLETED → WAIT_DIRECTION`: thuộc 2.3.1 (Kiên).
- Đặc tả §3.1 yêu cầu văn bản đi **chưa phát hành** chỉ người soạn, người duyệt/ký và văn thư được xem. `fn_visible_documents` hiện vẫn giữ quy tắc Sprint 1 (chỉ giới hạn bản nháp). Phần này nên sửa cùng 2.2.4 (Hoàng) vì ảnh hưởng hàng chờ ký.

## 7. Còn chờ đơn vị xác nhận (đặc tả §4.6)

Vai trò văn thư mặc định là CV Nội vụ; luồng bí mật nhà nước chỉ dùng dữ liệu giả lập; cách xử lý số tồn chuyển năm (hiện: sổ năm cũ còn mở thì cấp số năm cũ, đã khóa thì vào danh sách ngoại lệ, TP mở lại sổ để xử lý).
