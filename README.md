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

Chỉ với CSDL mới hoặc môi trường phát triển có thể xóa sạch, DBA/DB owner kết nối bằng SSMS và thực thi lần lượt:

1. `database/01_schema.sql` — tạo CSDL `QLVHXH` nếu chưa có và tạo lại các bảng.
2. `database/02_programmability.sql` — tạo các thành phần programmability của CSDL.
3. `database/03_seed_data.sql` — nạp dữ liệu khởi tạo và dữ liệu mẫu.
4. `database/05_sprint2_migration_van_ban.sql` — migration Sprint 2 (task 2.1.2, theo đặc tả `DAC_TA_VAN_BAN_VA_PHAN_QUYEN.md`): sổ văn bản theo năm (thường / mật), cấp số, tệp đính kèm, phân loại hạn chế / bí mật, lần nhận, nơi nhận, lịch sử trạng thái. **Ai đã có CSDL Sprint 1 thì chỉ cần chạy file này**, không mất dữ liệu; chạy lại nhiều lần không lỗi.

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
**Lưu ý:** `01_schema.sql` xóa các bảng cũ trong `QLVHXH` trước khi tạo lại. Việc này làm mất dữ liệu đang có trong các bảng đó; chỉ chạy trên CSDL phát triển sau khi đã xác nhận dữ liệu có thể bị xóa. Sau khi chạy lại 01→03 phải chạy lại 05.

Sau khi chạy các script trên, có thể chạy `database/04_demo_queries_and_tests.sql` (25 ca Sprint 1) và `database/06_sprint2_tests.sql` (32 ca Sprint 2) để kiểm tra; tab *Messages* phải in PASS hết. Không chạy script 04/06 thay cho các bước tạo schema, programmability và seed. Hướng dẫn dùng các thủ tục mới cho backend: `docs/DB_SPRINT2_2.1.2.md`.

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

Mở `http://localhost:5173` để vào ứng dụng Sprint 1; trang demo cũng truy cập trực tiếp tại `http://localhost:5173/sprint-1-demo.html`. Trang kiểm tra kết nối được giữ riêng tại `http://localhost:5173/connection-check.html`; trang tự kiểm tra API khi mở và nút **Kiểm tra kết nối** chạy lại phép kiểm tra. Mặc định ứng dụng gọi `http://localhost:8080`; nếu cần đổi địa chỉ, đặt `VITE_API_BASE_URL` trong `frontend/.env.local` rồi khởi động lại Vite.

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

## 5. Tài liệu tham chiếu

- Quy ước chia nhánh Git: `docs/GIT_WORKFLOW.md`.
- Quy ước Request/Response và mã lỗi API: `docs/API_CONVENTION.md`.
