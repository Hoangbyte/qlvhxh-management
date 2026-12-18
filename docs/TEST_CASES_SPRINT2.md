# Ca kiểm thử Sprint 2 – QLVHXH (Tasks 2.3.4 và 2.4.1)

**Người thực hiện:** Nguyễn Ngọc Hiếu  
**Căn cứ:** `backend/test/live-api-sprint2.test.js`, `database/04_demo_queries_and_tests.sql` (ca SQL-TC01 đến TC22), `docs/API_CONVENTION.md`  
**Dữ liệu:** `database/03_seed_data.sql`, mật khẩu mọi tài khoản mẫu `Demo@123`.

## Phạm vi và nguyên tắc

- Các ca API dưới đây **chỉ kiểm tra trường hợp bị chặn hoặc chỉ đọc** (401, 400, 403, 409, GET), nên không làm đổi dữ liệu mẫu.
- Ca **thành công** (duyệt, vào sổ, gia hạn, phát hành) đã có trong `04_demo_queries_and_tests.sql` (chạy bằng SSMS, tự ROLLBACK): SQL-TC04, TC07, TC17, TC22.
- Dữ liệu giả định từ seed: approval 1 (CV Giáo dục trình, chờ Trưởng phòng), extension 1 (của CV Giáo dục, đang chờ), task 4 (của CV Giáo dục), văn bản 1 (đã vào sổ), 6 (MẬT), 7 (chưa vào sổ).

## Kết quả chạy thực tế (01/12/2026)

**Môi trường:** Windows, SQL Server Express, backend `http://localhost:8080`, nhánh `feat/backend-tests`, `npm test` với `LIVE_API=1`, backend dùng tài khoản SQL hạn chế (không phải `sa`).  
**Tổng:** 16 ca API: **6 PASS, 8 FAIL, 2 SKIPPED**. Cả 8 ca FAIL trả **HTTP 500** do thiếu quyền SQL (xem LỖI-08 trong `TEST_CASES_SPRINT1.md`), không phải do logic nghiệp vụ.

### Task 2.3.4 – Quyền duyệt và gia hạn

| Mã | Tương ứng SQL | Mô tả | Các bước | Kết quả mong đợi | Kết quả thực tế | Kết quả |
|---|---|---|---|---|---|---|
| API-C01 | TC01 | CV Y tế bấm duyệt dự thảo | Đăng nhập `cv.yte` → `POST /api/approvals/1/approve` | 403 | 403 | PASS |
| API-C02 | TC02 | Trả lại dự thảo không có lý do | Đăng nhập `tp.vhxh` → `POST /api/approvals/1/return` body rỗng | 400 | 400 | PASS |
| API-C03 | TC14 | Xin gia hạn với hạn mới ≤ hạn cũ | Đăng nhập `cv.giaoduc` → `POST /api/extensions` với `task_id=4`, `proposed_due_date=2000-01-01` | 400 | **500** | **FAIL** (thiếu quyền `sp_request_extension`) |
| API-C04 | TC15 | Từ chối gia hạn không lý do | Đăng nhập `tp.vhxh` → `POST /api/extensions/1/reject` body rỗng | 400 | 400 | PASS |
| API-C05 | TC16 | PCT duyệt gia hạn nhiệm vụ không do mình giao | Đăng nhập `pct.vhxh` → `POST /api/extensions/1/approve` | 403 | 403 | PASS |
| API-C06 | – | Chuyên viên không xem hồ sơ chờ ký | Đăng nhập `cv.giaoduc` → `GET /api/approvals` | 403 | 403 | PASS |
| API-C07 | – | Duyệt/gia hạn khi chưa đăng nhập | `POST /api/approvals/1/approve` và `/api/extensions/1/approve` không kèm token | 401 | 401 | PASS |

### Task 2.3.4 – Văn bản mật và tệp đính kèm

| Mã | Tương ứng SQL | Mô tả | Các bước | Kết quả mong đợi | Kết quả thực tế | Kết quả |
|---|---|---|---|---|---|---|
| API-A02 | TC12 | Văn bản mật: CV Y tế bị chặn | Đăng nhập `cv.yte` → `GET /api/documents/6` | 403 hoặc 404 | **500** | **FAIL** (thiếu quyền `document_books`) |
| API-A03 | – | Văn bản mật: CV Nội vụ (được giao) xem được, không lộ đường dẫn tệp | Đăng nhập `cv.noivu` → `GET /api/documents/6` | 200; không có `storage_path`, `stored_name` | **500** | **FAIL** (cùng nguyên nhân) |
| API-A06 | TC12 | Văn bản mật không có trong danh sách của CV Y tế | Đăng nhập `cv.yte` → `GET /api/documents?page_size=100` | 200; không có văn bản 6 | **500** | **FAIL** (cùng nguyên nhân) |
| API-A01/A04 | – | Tải tệp đính kèm | – | – | Chưa có API tải tệp trong repo | SKIPPED |

### Task 2.4.1 – Văn bản đến: vào sổ và tra cứu

| Mã | Tương ứng SQL | Mô tả | Các bước | Kết quả mong đợi | Kết quả thực tế | Kết quả |
|---|---|---|---|---|---|---|
| API-B01a | TC08 | CV Y tế (không phải đầu mối) vào sổ | Đăng nhập `cv.yte` → `POST /api/documents/incoming/7/register` body `book_id=1` | 403 | **500** | **FAIL** (thiếu quyền `sp_register_incoming`) |
| API-B01b | TC06 | Vào sổ lại văn bản đã vào sổ | Đăng nhập `cv.noivu` → `POST /api/documents/incoming/1/register` | 409 | **500** | **FAIL** (cùng nguyên nhân) |
| API-B02 | – | CV Nội vụ xem sổ văn bản đến | Đăng nhập `cv.noivu` → `GET /api/documents/registers/incoming` | 200 | **500** | **FAIL** (thiếu quyền `v_incoming_register`) |
| API-B03 | TC13 | Tra cứu không dấu "sot xuat huyet" | Đăng nhập `tp.vhxh` → `GET /api/documents?keyword=sot%20xuat%20huyet` | 200, có ít nhất 1 kết quả | **500** | **FAIL** (thiếu quyền `sp_search_documents`) |

### Task 2.4.1 – Văn bản đi

| Mã | Mô tả | Kết quả |
|---|---|---|
| API-B04, B05, B06 | Soạn, trình ký, phát hành | SKIPPED: chưa có API văn bản đi trong `develop` (nhánh `feat/2.2.2-outgoing-documents-api` chưa gộp). Tạm kiểm bằng SQL-TC22 trong SSMS |

## Ca SQL của Sprint 2 (chạy bằng SSMS, `04_demo_queries_and_tests.sql`)

**Môi trường:** SSMS, CSDL `QLVHXH`, chạy bản `04_demo_queries_and_tests.sql` hiện có trên `develop`. Minh chứng: `docs/test-evidence/sql-tests-1.png`, `docs/test-evidence/sql-tests-2.png` *(ảnh chụp tab Messages)*.
**Tổng:** 17 ca: **15 PASS, 2 không chạy được** (TC12, TC22: lỗi cú pháp script, xem LỖI-10).

### Task 2.3.4

| Mã | Nội dung | Kết quả |
|---|---|---|
| SQL-TC01 | CV Y tế duyệt dự thảo bị chặn (50403) | PASS |
| SQL-TC04 | Phó phòng duyệt thay khi có ủy quyền | PASS |
| SQL-TC05 | Tắt ủy quyền, Phó phòng duyệt lại bị chặn | PASS |
| SQL-TC12 | Văn bản mật: chỉ PCT, TP, CV Nội vụ thấy | **Không chạy được** (LỖI-10, dòng 275) |
| SQL-TC14 | Gia hạn với hạn mới ≤ hạn cũ bị chặn (50400) | PASS |
| SQL-TC15 | Từ chối gia hạn không lý do bị chặn (50400) | PASS |
| SQL-TC16 | PCT duyệt gia hạn không do mình giao bị chặn (50403) | PASS |
| SQL-TC17 | TP đồng ý gia hạn: hạn đổi, hết quá hạn, có thông báo | PASS |
| SQL-TC25 | Sửa nhật ký thao tác bị trigger chặn (50001) *(chờ xác nhận thuộc 2.3.4 hay 1.5.x)* | PASS |

### Task 2.4.1

| Mã | Nội dung | Kết quả |
|---|---|---|
| SQL-TC02 | Trả lại dự thảo không lý do bị chặn (50400) | PASS |
| SQL-TC03 | Một lượt trình chỉ quyết định một lần (50409) | PASS |
| SQL-TC06 | Vào sổ lại văn bản đã vào sổ (50409) | PASS |
| SQL-TC07 | CV Nội vụ vào sổ, nhận số đến tiếp theo | PASS |
| SQL-TC08 | CV Y tế (không phải đầu mối) vào sổ bị chặn (50403) | PASS |
| SQL-TC09 | Chống trùng số đến (unique index) | PASS |
| SQL-TC13 | CV Y tế tra cứu theo lĩnh vực | PASS |
| SQL-TC22 | Luồng văn bản đi đầy đủ, từ soạn đến phát hành | **Không chạy được** (LỖI-10, dòng 398) |

## Lỗi phát hiện (Sprint 2)

| STT | Mã ca | Mô tả | Mức độ | Trạng thái |
|---|---|---|---|---|
| LỖI-08 | API-A02, A03, A06, B01a, B01b, B02, B03, C03 | Script phân quyền `05_app_permissions.sql` (và 08, 10) thiếu GRANT cho **12 đối tượng** mà backend gọi trực tiếp. *Chắc chắn gây 500, đã có ca test chứng minh (9):* `document_books`, `v_incoming_register`, `v_outgoing_register`, `sp_register_incoming`, `sp_search_documents`, `sp_request_extension`, `sp_decide_extension`, `sp_decide_approval`, `sp_direct_document`. *Suy ra từ code, chưa có ca test chạm tới (3):* `leader_fields`, `fn_task_deadline`, `fn_audit_trail` (`backend/src/utils/workflowHelpers.js` dòng 255). Với tài khoản SQL hạn chế, mọi API văn bản và xin gia hạn trả 500 | Cao | Đã xác nhận bằng log backend. Chi tiết xem `TEST_CASES_SPRINT1.md` |
| LỖI-09 | API-A02 | Theo đặc tả (§1.3) văn bản không có quyền xem phải trả **404**; bản test cũ `sprint1.test.js` dòng 423 (xem LỖI-06) mong 403 và nhận 404. Ca API thật API-A02 chưa xác nhận được mã trả về vì bị LỖI-08 che (trả 500). Test của Hiếu chấp nhận cả 403 và 404 | Thấp | Cần nhóm thống nhất một quy ước ghi vào `docs/API_CONVENTION.md`; chạy lại API-A02 sau khi sửa LỖI-08 |
| LỖI-10 | SQL-TC12, SQL-TC22 | `database/04_demo_queries_and_tests.sql` dòng 275 và 398: `PRINT` chứa truy vấn con, SQL Server báo `Subqueries are not allowed in this context`, hai ca không chạy được | Trung bình | Báo Đăng. Bản sửa có trong nhánh `feat/2.1.2-db-van-ban`, chưa gộp vào `develop` |

## Tổng kết

- API Sprint 2: 16 ca (6 PASS, 8 FAIL, 2 SKIPPED). Cả 8 FAIL do LỖI-08.
- SQL Sprint 2: 17 ca (15 PASS, 2 không chạy được do LỖI-10).
- Văn bản đi (API-B04, B05, B06) và tải tệp (API-A01, A04): SKIPPED. Văn bản đi chờ nhánh `feat/2.2.2-outgoing-documents-api` của Minh gộp vào `develop`; tải tệp chờ nhánh `feat/2.1.5-attachments-permissions`.
- Lỗi đã xác nhận: LỖI-08, LỖI-10. Cần thống nhất: LỖI-09.
- **Cập nhật 10/12/2026:** LỖI-08, 10 đã sửa ở 2.4.2. LỖI-09 đã chốt trả 404 theo đặc tả §1.3 (`docs/API_CONVENTION.md` mục 4.1); API-A02 chạy lại với API thật trả 404 (PASS). Chi tiết: `docs/SPRINT2_HOAN_THIEN.md`.
- Cần chạy lại sau khi nhóm sửa LỖI-08, LỖI-10 và gộp các nhánh trên.
- Người thực hiện: Nguyễn Ngọc Hiếu · Ngày kiểm thử: 01/12/2026
