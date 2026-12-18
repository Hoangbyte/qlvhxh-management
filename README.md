# Hệ thống Quản lý Phòng Văn hóa – Xã hội (QLVHXH)

Website hỗ trợ điều hành, quản lý văn bản đến/đi, giao việc, theo dõi tiến độ và báo cáo giao ban cho Phòng Văn hóa – Xã hội thuộc UBND.

## 1. Yêu cầu môi trường

- Windows PowerShell, Git và SQL Server 2019 trở lên (dùng SQL Server phát triển).
- Node.js **20.19.0 trở lên** (Vite 7 yêu cầu Node.js 20.19+ hoặc 22.12+).
- SQL Server Management Studio (SSMS) để thiết lập cơ sở dữ liệu.

## 2. Lấy mã nguồn

Chạy các lệnh sau trong PowerShell:

```powershell
git clone https://github.com/Hoangbyte/qlvhxh-management.git
Set-Location .\qlvhxh-management
Copy-Item .env.example .env
```

Backend đọc `.env` ở thư mục gốc, gồm `PORT`, `CORS_ORIGIN`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_ENCRYPT` và `DB_TRUST_SERVER_CERTIFICATE`. `DB_USER` và `DB_PASSWORD` là thông tin đăng nhập **SQL Server** mà backend dùng để kết nối CSDL; không phải tài khoản đăng nhập website. Tài khoản website được quản lý trong ứng dụng và gửi qua API xác thực; không đưa thông tin SQL vào frontend. Không commit file `.env` hoặc ghi mật khẩu vào tài liệu.

## 3. Thiết lập cơ sở dữ liệu

### CSDL phát triển mới

Chỉ với CSDL mới hoặc môi trường phát triển có thể xóa sạch, DBA/DB owner kết nối bằng SSMS và chạy **đúng thứ tự** sau (các file 07, 08, 12 tự báo lỗi nếu chạy thiếu bước trước):

| Bước | File | Nội dung |
|---|---|---|
| 1 | `database/01_schema.sql` | Tạo CSDL `QLVHXH` và các bảng (xóa bảng cũ). |
| 2 | `database/02_programmability.sql` | Hàm, thủ tục, view Sprint 1. |
| 3 | `database/03_seed_data.sql` | Dữ liệu mẫu, 9 tài khoản demo. |
| 4 | `database/05_sprint2_migration_van_ban.sql` | Migration Sprint 2 (2.1.2): sổ văn bản theo năm, cấp số, tệp đính kèm, văn bản mật, lịch sử trạng thái. CSDL Sprint 1 có sẵn chỉ cần chạy từ bước này, không mất dữ liệu. |
| 5 | `database/05_app_permissions.sql` | Quyền SQL baseline cho tài khoản backend (sửa `@AppDatabaseUser`). |
| 6 | `database/07_attachment_app_permissions.sql` | Quyền API tệp đính kèm (2.1.5, sửa `@AppDatabaseUser`). |
| 7 | `database/08_sprint2_2_2_4_document_permissions.sql` | Quyền ký, duyệt, phát hành (2.2.4). **Ghi đè** `fn_visible_documents`, `sp_assign_outgoing_number`, `sp_issue_document` của bước 4, nên mỗi lần chạy lại bước 4 phải chạy lại bước 7. |
| 8 | `database/10_sprint2_2_3_3_event_notifications.sql` | Thông báo theo sự kiện (2.3.3). |
| 9 | `database/12_sprint2_app_permissions.sql` | Quyền SQL cho các API Sprint 2 (sửa LỖI-08, sửa `@AppDatabaseUser`). |
| 10 | `database/13_sprint3_dieu_hanh.sql` | Migration Sprint 3: chuyển / hủy việc, báo cáo giao ban đã lưu, lịch họp + nhắc lịch, trạng thái "Đang xử lý" hồ sơ, khóa sổ. Không xóa dữ liệu, chạy lại được. |
| 11 | `database/14_sprint3_app_permissions.sql` | Quyền SQL cho các API Sprint 3 (sửa `@AppDatabaseUser`). |
| 12 | `database/16_bo_sung_tinh_nang.sql` | Bổ sung (không dùng AI): vòng đời nhiệm vụ (nhận / trả lại / nộp kết quả / đánh giá / lý do chậm / việc con), quản trị tài khoản, tra cứu nhật ký, nội dung dự thảo theo mẫu NĐ 30. **Ghi đè** `sp_update_task_progress`, `sp_request_extension`, `sp_assign_task` (file 02) và `sp_reassign_task` (file 13): chạy lại 02 / 13 thì phải chạy lại 16. Không xóa dữ liệu, chạy lại được. |
| 13 | `database/18_demo_snapshot.sql` | Chụp dữ liệu mẫu hiện tại làm mốc "đầu kịch bản demo" + thủ tục Khôi phục dữ liệu mẫu. Chạy ngay sau khi dựng CSDL mẫu; chạy lại bất cứ lúc nào muốn chụp mốc mới. |
| 14 | `database/17_bo_sung_app_permissions.sql` | Quyền SQL cho các API bổ sung (sửa `@AppDatabaseUser`). |

Kiểm thử SQL (chỉ chạy trên CSDL dựng lại được, xem tab *Messages* phải PASS hết): `04_demo_queries_and_tests.sql` (Sprint 1), `06_sprint2_tests.sql` (2.1.2), `09_tests_2_2_4_disposable_only.sql`, `11_tests_2_3_3_disposable_only.sql`, `15_tests_sprint3_disposable_only.sql` (Sprint 3, 20 ca), `19_tests_bo_sung_disposable_only.sql` (phần bổ sung, 19 ca, cần file 18 vì dùng Khôi phục dữ liệu mẫu để làm sạch giữa các ca). Hướng dẫn dùng thủ tục Sprint 2 cho backend: `docs/DB_SPRINT2_2.1.2.md`.

> **CẢNH BÁO:** `database/01_schema.sql` xóa các bảng hiện có trong `QLVHXH` trước khi tạo lại. Chạy script này trên CSDL đã có dữ liệu sẽ làm mất dữ liệu. Không dùng nó để sửa quyền hoặc cập nhật một CSDL đang được sử dụng.

### CSDL đã được khởi tạo

Nếu `QLVHXH` đã có schema và dữ liệu, **không chạy lại** `01_schema.sql`, `02_programmability.sql` hoặc `03_seed_data.sql` chỉ để cấp quyền. Không chạy lại `01_schema.sql` trên CSDL có dữ liệu. Việc nâng cấp programmability/schema hiện có phải theo migration đã được DBA duyệt riêng.

### SQL login, database user và quyền ứng dụng

1. DBA tạo hoặc chọn một SQL Server login theo quy trình quản lý thông tin xác thực của tổ chức. Trong SSMS, login nằm dưới `Security > Logins`; database user nằm dưới `QLVHXH > Security > Users` và được ánh xạ tới login đó. Chỉ cần các role mặc định cần thiết; không thêm `db_owner`/quyền rộng. Không dùng tài khoản website làm SQL login; tên login và tên database user có thể khác nhau.
2. **Người dùng ứng dụng mới:** sau khi đã tạo database user, mở [database/05_app_permissions.sql](database/05_app_permissions.sql) trong SSMS bằng kết nối DBA có thể impersonate user đích. Sửa duy nhất biến `@AppDatabaseUser` ở đầu script, rồi chạy thủ công. Đây là baseline đầy đủ cho các truy vấn auth/session/audit/task/deadline và Sprint 1; script cấp quyền object-level cho các object backend gọi trực tiếp, chọn `EXECUTE` cho scalar functions/stored procedures và `SELECT` cho table-valued functions/tables. Nó không cấp quyền trực tiếp lên các dependency nội bộ được bảo vệ bởi ownership chaining giữa các object cùng `dbo`.
3. **Database user đã tồn tại:** không cần tạo lại user hay reset dữ liệu. Có thể chạy lại script 05 để bổ sung quyền baseline còn thiếu; các `GRANT` là additive/idempotent và không thu hồi hay thay thế quyền hiện có. Với tính năng mới, review các câu SQL mới rồi thêm đúng object/operation và effective check tương ứng vào script (hoặc dùng một delta script riêng đã được DBA duyệt); không cấp quyền toàn schema/database.
4. Script thực hiện grants và effective-permission checks trong cùng transaction; một kết quả khác `1` sẽ báo lỗi và rollback grants của lần chạy. DBA cần kiểm tra login-to-user mapping và `DENY` hiện hữu; script không xóa/sửa `DENY`, không tạo login/mật khẩu, không reset dữ liệu và không cấp `db_owner`/`sysadmin`. Số dòng kiểm tra được xác định bởi danh sách quyền cần thiết trong script, không phải một con số cố định.
5. Điền file `.env` ở thư mục gốc bằng thông tin **SQL login** đã được ánh xạ: `DB_USER` là tên SQL login, `DB_PASSWORD` là mật khẩu SQL tương ứng; `DB_NAME` phải là `QLVHXH`. Các giá trị khác được cập nhật theo cấu hình môi trường. Không commit `.env` và không chia sẻ các giá trị này.
6. Các quyền được lưu trong CSDL nên thường còn sau khi backend restart hoặc pull code mới. Nếu database/user bị tạo lại hoặc thay đổi, DBA cần kiểm tra và có thể chạy lại script. Script baseline này mới được source-review; không có SQL Server cô lập để xác minh setup với một user hoàn toàn mới, nên không xem setup người dùng mới là live-verified.

`database/04_demo_queries_and_tests.sql` là script demo/kiểm thử riêng, không thay thế setup và không dùng trên dữ liệu thật; chỉ chạy trên CSDL disposable sau khi xem các thao tác của script.
## 4. Cài đặt và chạy ứng dụng

Hai lockfile được lưu trong `backend/` và `frontend/`; cài dependency bằng `npm ci`.
Mở hai cửa sổ PowerShell tại thư mục gốc của repository.

Backend:

```powershell
Set-Location .\backend
npm ci
npm run dev
```

Sau khi thiết lập user/grants và `.env`, server chạy tại `http://localhost:8080`. `.env` được đọc từ thư mục gốc repository kể cả khi chạy lệnh trong `backend/`.

Frontend, trong cửa sổ thứ hai:

```powershell
Set-Location .\frontend
npm ci
npm run dev
```

Mở `http://localhost:5173` để vào giao diện Sprint 2 (`frontend/src/js`). Bản tích hợp Sprint 1 vẫn truy cập được tại `http://localhost:5173/sprint-1-demo.html`. Trang kiểm tra kết nối được giữ riêng tại `http://localhost:5173/connection-check.html`; trang tự kiểm tra API khi mở và nút **Kiểm tra kết nối** chạy lại phép kiểm tra. Mặc định ứng dụng gọi `http://localhost:8080`; nếu cần đổi địa chỉ, đặt `VITE_API_BASE_URL` trong `frontend/.env.local` rồi khởi động lại Vite.

Kiểm tra API trực tiếp trong PowerShell:

```powershell
curl.exe -i http://localhost:8080/api/health
```

HTTP 200 ở `/api/health` chỉ xác nhận backend kết nối và truy vấn SQL Server được; nó không thay cho kiểm tra quyền trên các object nghiệp vụ. Sau đó đăng nhập bằng tài khoản website có quyền và kiểm tra các endpoint đã xác thực:

```powershell
curl.exe -i -H "Authorization: Bearer <session_id>" http://localhost:8080/api/dashboard/today
curl.exe -i -H "Authorization: Bearer <session_id>" http://localhost:8080/api/notifications
```

Lấy session qua quy trình đăng nhập website/API trong môi trường phát triển; không lưu session trong tài liệu hoặc log. HTTP 200 xác nhận endpoint đã chạy qua SQL principal cấu hình cho backend. Nếu SQL Server không kết nối hoặc truy vấn thất bại, API health trả HTTP 503 và không tiết lộ thông tin kết nối hoặc stack trace.

Kiểm thử backend:

```powershell
Set-Location .\backend
npm test                                   # test đơn vị, SQL giả lập
$env:LIVE_API="1"; npm test                # thêm test gọi API thật (backend + SQL Server đang chạy)
$env:LIVE_API="1"; $env:LIVE_WRITE="1"; npm test   # thêm luồng ghi dữ liệu Sprint 2, 3, chỉ trên CSDL dựng lại được
```

## 5. Tài liệu tham chiếu

- **Kiến trúc hệ thống, mô hình dữ liệu, phân quyền:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- **Đặc tả văn bản và phân quyền (2.1.1):** [docs/DAC_TA_VAN_BAN_VA_PHAN_QUYEN.md](docs/DAC_TA_VAN_BAN_VA_PHAN_QUYEN.md).
- **Bàn giao Sprint 3 và kết quả kiểm thử toàn hệ thống:** `docs/SPRINT3_BAN_GIAO.md`.
- **Review các sprint, kế hoạch và thực tế:** [docs/SPRINT_REVIEW.md](docs/SPRINT_REVIEW.md).
- **Kịch bản demo theo vai trò:** `docs/KICH_BAN_DEMO.md`.
- Quy ước Request/Response và mã lỗi API: `docs/API_CONVENTION.md`.
- Lịch sử phiên bản: [CHANGELOG.md](CHANGELOG.md).

## 6. Quy trình đóng góp

Nhánh, commit message, Pull Request, review và phát hành theo [docs/GIT_WORKFLOW.md](docs/GIT_WORKFLOW.md). Tóm tắt:

- Tạo nhánh `feat/<WBS>-<tên>` (hoặc `fix/`, `test/`, `docs/`...) từ `develop` mới nhất; không push thẳng `develop`/`main`.
- Commit dạng `feat(3.2): mo ta ngan`; lỗi thì mở Issue và ghi `Fixes #N`.
- Mở PR vào `develop` theo mẫu, cần 1 người Approve và CI xanh (`backend-unit`, `frontend-build`).
- Cuối sprint: PR `develop` → `main`, gắn tag `vX.Y.Z`, cập nhật `CHANGELOG.md`, tạo GitHub Release.

## Tính năng bổ sung sau Sprint 3 (không dùng AI)

Tóm tắt, API, kiểm thử: [docs/BO_SUNG_TINH_NANG.md](docs/BO_SUNG_TINH_NANG.md). Kịch bản demo: `docs/KICH_BAN_DEMO.md` phần 4.
