# Tích hợp Sprint 2 – nhánh `integration/sprint2`

Ngày 02/12/2026. Người thực hiện: Đăng. Thuộc task 2.4.2 (sửa lỗi tích hợp, hồi quy).

## 1. Các nhánh đã gộp (theo thứ tự)

| Thứ tự | Nhánh | PR | Xung đột và cách xử lý |
|---|---|---|---|
| 1 | `feat/2.1.2-db-van-ban` (Đăng) | chưa có | README: giữ cả hai phần |
| 2 | `feat/2.1.5-attachments-permissions` (Hoàng) | #10 | `backend/server.js`: giữ cả route 2.3.1 và route tệp đính kèm |
| 3 | `feat/2.2.2-outgoing-documents-api` (Minh) | #14 | không xung đột, nhưng phải sửa logic (mục 2) |
| 4 | `fix/2.4.2-regression-tests` (Kiên) | #15 | `module.exports` của `documentService.js`: giữ đủ hàm 2.2.2 |
| 5 | `test/1.5.1-2.4.1-live-api-tests` (Hiếu) | #16 | không xung đột |
| 6 | `feat/2.1.front-end-test` (Hưng, Lâm) | chưa có | chỉ lấy `frontend/src/js`, `frontend/src/css`, `frontend/src/assets`, `frontend/index.html`; **không** lấy phần `backend/` và việc chuyển `.env` sang `backend/.env` của nhánh này |

Sau khi PR này được merge, có thể đóng các PR #10, #14, #15, #16 vì nội dung đã nằm trong nhánh tích hợp.

## 2. Lỗi tìm thấy khi chạy với SQL Server thật và cách sửa

| # | Lỗi | Nơi | Sửa |
|---|---|---|---|
| 1 | LỖI-08: thiếu quyền SQL, các API văn bản và gia hạn trả 500 khi backend dùng tài khoản SQL hạn chế | 05/07/08/10 | Thêm `database/12_sprint2_app_permissions.sql`: cấp quyền từng đối tượng backend gọi trực tiếp, `UPDATE` trên `documents` chỉ cấp theo cột, có kiểm tra quyền hiệu lực bằng `EXECUTE AS USER` |
| 2 | File 10 có `GO` nằm trong chuỗi `sp_executesql` nên báo `Incorrect syntax near 'GO'`, thủ tục `sp_generate_deadline_notifications` không được tạo | `10_sprint2_2_3_3_event_notifications.sql` | Bỏ `GO` trong chuỗi |
| 3 | Sau khi chạy 08, test 06 của 2.1.2 trượt 2 ca vì 2.2.4 chỉ cho Văn thư (CV Nội vụ) cấp số | `06_sprint2_tests.sql` | Cập nhật ca S2-25, S2-27 cho Văn thư cấp số; văn bản mật cấp quyền tiếp cận cho Văn thư trước |
| 4 | 2.2.2 dùng trạng thái `PENDING_SIGN` không tồn tại (CSDL chỉ có `PENDING_APPROVAL`) | `documentService.js` | Viết lại 2.2.2 (dòng 5–7) |
| 5 | 2.2.2 kiểm quyền với action `'T'` không tồn tại; ghi nhật ký với `CREATE_DRAFT`, `SUBMIT_SIGN`, `ISSUE_OUTGOING`… vi phạm `CK_audit_logs_action` | `documentService.js` | Viết lại 2.2.2 |
| 6 | 2.2.2 gọi hàm `parsePositiveInt` không còn tồn tại sau 2.4.2 (đã đổi tên) nên sửa, trình ký, duyệt, phát hành, xem phiên bản đều lỗi 500 | `documentService.js` | Dùng `parseRequiredPositiveInt` |
| 7 | 2.2.2 duyệt bằng cách tự `UPDATE documents`, không tạo `approval_requests`, nên văn bản không hiện ở "Hồ sơ chờ ký" và bỏ qua quy tắc ủy quyền của 2.3.1 | `documentService.js` | `submit` gọi `sp_submit_draft`; `review` chuyển sang `approvalService.decideApproval` (`sp_decide_approval`) |
| 8 | 2.2.2 phát hành bằng cách tự tăng `last_number` và cho người dùng tự nhập số ký hiệu, bỏ qua cấp số của 2.1.2 và quy tắc Văn thư của 2.2.4 | `documentService.js` | `issue` gọi `sp_issue_document` (tự gọi `sp_assign_outgoing_number`, sinh ký hiệu bằng `fn_outgoing_symbol`) |
| 9 | 2.1.3 tạo/sửa văn bản đến dùng `OUTPUT INSERTED...` không có `INTO`; bảng `documents` có trigger của 2.1.2 nên SQL Server từ chối, API trả 500 | `documentService.js` | `OUTPUT ... INTO @out` rồi `SELECT` |

Các lỗi 4–9 không lộ ra trong `npm test` vì test đơn vị dùng SQL giả lập; chỉ thấy khi chạy với SQL Server thật.

## 3. API văn bản đi (2.2.2) sau khi sửa

| Endpoint | Gọi | Ghi chú |
|---|---|---|
| `POST /api/documents/outgoing/drafts` | `sp_create_draft` | body: `doc_type_id`, `field_id`, `summary`, `security_level?`, `urgency?`, `change_note?`. Bỏ `due_date` (thủ tục chưa hỗ trợ). |
| `PUT /api/documents/outgoing/:id` | `sp_add_draft_version` + cập nhật trích yếu, loại, lĩnh vực, độ mật, độ khẩn | chỉ người soạn, chỉ ở DRAFT/RETURNED |
| `GET /api/documents/:id/versions` | đọc `document_versions` | theo `fn_visible_documents` |
| `POST /api/documents/outgoing/:id/submit` | `sp_submit_draft` | body: `approver_user_id` (TP hoặc PCT); trả `approval_id` |
| `POST /api/documents/outgoing/:id/review` | `sp_decide_approval` qua `approvalService` | body: `decision` (APPROVE/RETURN/FORWARD), `note` hoặc `reason`, `forward_to?`, `row_ver?`. Tương đương `POST /api/approvals/:id/decide` |
| `POST /api/documents/outgoing/:id/issue` | `sp_issue_document` | chỉ Văn thư (CV Nội vụ); `book_id?`; hệ thống tự cấp số và ký hiệu. Bỏ `symbol`, `recipients` trong body. |

## 4. Kết quả kiểm thử (SQL Server 2022, CSDL dựng mới theo README, backend dùng tài khoản SQL hạn chế `qlvhxh_app`)

| Bộ kiểm thử | Kết quả |
|---|---|
| `npm test` (SQL giả lập) | 56/56 đạt |
| `04_demo_queries_and_tests.sql` | tất cả PASS |
| `06_sprint2_tests.sql` | tất cả PASS (trước khi sửa: 2 FAIL) |
| `09_tests_2_2_4_disposable_only.sql` | 11/11 PASS |
| `11_tests_2_3_3_disposable_only.sql` | 2/2 PASS (trước khi sửa: file 10 không chạy được) |
| API thật Sprint 1 + 2 của Hiếu | 37/37 đạt (trước khi sửa: 9 lỗi 500), 2 ca bỏ qua đã chuyển sang file mới |
| API thật luồng ghi `live-api-sprint2-flows.test.js` (mới) | 11/11 đạt: soạn → sửa (phiên bản) → tải tệp lên/tải về → trình → duyệt → Văn thư phát hành; tiếp nhận → sửa → vào sổ văn bản đến |
| `npm run build` frontend | đạt |
| Mở giao diện bằng trình duyệt, đăng nhập `tp.vhxh`, đi qua các trang | không lỗi JS, không request 4xx/5xx |

## 5. Việc còn lại (đã xử lý ngày 10/12/2026, xem `docs/SPRINT2_HOAN_THIEN.md`)

- **Hưng, Lâm (2.1.4, 2.2.3):** trang Văn bản đến, Sổ và tra cứu, Văn bản đi, chi tiết văn bản vẫn dùng dữ liệu cục bộ (`DOCUMENTS_STORE`, `docMockService.js`). Ví dụ Trưởng phòng vẫn thấy nút "Cấp số & Phát hành", trong khi API thật chỉ cho Văn thư. Cần nối các hàm trong `frontend/src/js/services/documentService.js` sang API ở mục 3 và: `GET /api/documents`, `GET /api/documents/books`, `GET /api/documents/registers/incoming|outgoing`, `POST /api/documents/incoming`, `PUT /api/documents/incoming/:id`, `POST /api/documents/incoming/:id/register`, `GET|POST /api/documents/:id/attachments`. Thông báo ở topbar nên dùng `GET /api/notifications`.
- **Minh (2.1.3):** tạo/sửa văn bản đến đang ghi thẳng bảng `documents`. Nên chuyển sang `sp_receive_incoming` / `sp_update_incoming` của 2.1.2 để có xác minh, chống gửi trùng (`request_key`) và khóa trường định danh sau khi vào sổ.
- **Hải:** chốt quy ước 403 hay 404 cho văn bản ngoài quyền (LỖI-09), và LỖI-05, LỖI-07 của Hiếu.
- **Kiên:** LỖI-02, 03, 04 (đăng nhập) chưa nằm trong nhánh này.
