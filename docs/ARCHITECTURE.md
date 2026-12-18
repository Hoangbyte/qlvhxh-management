# Kiến trúc hệ thống QLVHXH

Tài liệu mô tả kiến trúc của website quản lý Phòng Văn hóa – Xã hội (UBND cấp xã/phường): các tầng, thư mục tương ứng, luồng một yêu cầu, mô hình dữ liệu và phân quyền.
Chi tiết API: `API_CONVENTION.md`. Đặc tả nghiệp vụ văn bản và phân quyền: `DAC_TA_VAN_BAN_VA_PHAN_QUYEN.md`.

## 1. Tổng quan ba tầng

```mermaid
flowchart LR
    U[Người dùng<br/>trình duyệt] --> FE
    subgraph FE[Frontend - frontend/]
        P[pages/*.js<br/>trang giao diện] --> S[services/*.js<br/>gọi API]
        P --> ST[state/store.js<br/>trạng thái]
    end
    S -- HTTP JSON + Bearer token --> BE
    subgraph BE[Backend - backend/]
        R[src/routes<br/>định tuyến] --> M[src/middleware<br/>requireAuth]
        M --> SV[src/services<br/>nghiệp vụ]
        SV --> UT[src/utils<br/>apiResponse, NĐ 30, Hỏi tình hình]
        SV --> DB[src/config/db.js<br/>pool mssql]
    end
    DB -- T-SQL --> SQL
    subgraph SQL[SQL Server - database/]
        T[Bảng] --- F[Hàm fn_visible_*<br/>lọc theo quyền]
        T --- SP[Thủ tục sp_*<br/>THROW 50400/403/404/409]
    end
```

| Tầng | Công nghệ | Thư mục | Vai trò |
|---|---|---|---|
| Giao diện | HTML, CSS, JavaScript thuần, đóng gói bằng Vite 7 | `frontend/` | Hiển thị theo vai trò, gọi REST API, không chứa quy tắc phân quyền gốc |
| Ứng dụng | Node.js 20, Express 5, `mssql` | `backend/` | Xác thực phiên, kiểm tra đầu vào, gọi thủ tục CSDL, chuẩn hóa phản hồi/lỗi |
| Dữ liệu | SQL Server 2019+ (CSDL `QLVHXH`) | `database/` | Bảng, ràng buộc, hàm lọc dữ liệu theo quyền, thủ tục nghiệp vụ, nhật ký |

Nguyên tắc thiết kế:

- **Quy tắc nghiệp vụ và phân quyền đặt ở CSDL** (thủ tục `sp_*`, hàm `fn_visible_tasks`, `fn_visible_documents`). Backend gọi lại các thủ tục này nên mọi đường vào (API, test SQL) dùng chung một quy tắc.
- **Backend phân lớp route → service.** Route chỉ đọc request và trả response; service chứa logic và truy vấn.
- **Lỗi thống nhất.** Thủ tục `THROW 504xx/403/404/409`, backend ánh xạ sang HTTP 400/403/404/409 qua `utils/apiResponse.js`; dạng phản hồi `{ success, data | error }`.
- **Quyền SQL tối thiểu.** Tài khoản backend chỉ được `EXECUTE`/`SELECT` đúng các đối tượng cần (file `05`, `07`, `12`, `14`, `17`), không dùng `db_owner`.

## 2. Backend (`backend/`)

| Thư mục | Nội dung |
|---|---|
| `server.js` | Khởi tạo Express, CORS, gắn route, xử lý 404 và lỗi chung |
| `src/config/db.js` | Pool kết nối SQL Server, đọc `.env` ở gốc repo |
| `src/middleware/authMiddleware.js` | `requireAuth`: đọc Bearer token, kiểm tra phiên trong `user_sessions`, gắn `req.auth` (người dùng, vai trò) |
| `src/routes/` | 13 nhóm route: `auth`, `tasks`/`deadlines`, `documents` (+ tệp đính kèm), `directions`, `approvals`, `extensions`, `meetings`, `briefing`, `quick-ask`, `admin`, `drafting`, và route Sprint 1 (`/api/today`, ...) |
| `src/services/` | 15 service nghiệp vụ tương ứng |
| `src/utils/` | `apiResponse` (chuẩn hóa lỗi), `nd30Templates`/`nd30Checker`/`nd30Docx` (soạn thảo theo NĐ 30), `quickAskParser` (Hỏi tình hình theo luật), `workflowHelpers` |
| `test/` | Test đơn vị (SQL giả lập) và test API thật `live-api-*` (bật bằng `LIVE_API=1`) |

## 3. Frontend (`frontend/`)

| Thư mục | Nội dung |
|---|---|
| `index.html`, `src/js/main.js` | Ứng dụng chính, điều hướng giữa các trang |
| `src/js/pages/` | Trang: Hôm nay, Nhiệm vụ, Văn bản đến/đi, Sổ tra cứu, Chi tiết văn bản, Theo dõi nhiệm vụ, Giao ban, Lịch họp, Soạn thảo, Quản trị... |
| `src/js/services/` | Gọi API (`api.js` gắn token, xử lý lỗi chung) |
| `src/js/state/store.js` | Trạng thái dùng chung (phiên, bộ lọc, dữ liệu đang hiển thị) |
| `src/css/` | Giao diện theo trang |
| `sprint-1-demo.html`, `connection-check.html` | Bản tích hợp Sprint 1 và trang kiểm tra kết nối, giữ để đối chiếu |

## 4. Luồng một yêu cầu (ví dụ: Trưởng phòng duyệt văn bản đi)

```mermaid
sequenceDiagram
    participant UI as workflowService.js (frontend)
    participant API as approvalRoutes
    participant MW as requireAuth
    participant SV as approvalService
    participant DB as SQL Server
    UI->>API: POST /api/approvals/:id/decide {decision}
    API->>MW: kiểm tra Bearer token
    MW->>DB: tra user_sessions
    MW-->>API: req.auth = {userId, roleId}
    API->>SV: decide(auth, id, decision)
    SV->>DB: EXEC sp_decide_approval
    DB-->>SV: kết quả hoặc THROW 50403/50404/50409
    SV-->>API: dữ liệu / AppError
    API-->>UI: 200 {success:true,data} hoặc 403/404/409 {success:false,error}
```

## 5. Mô hình dữ liệu

37 bảng nghiệp vụ, chia theo nhóm. Sơ đồ dưới chỉ vẽ quan hệ khóa ngoại chính (trích từ `REFERENCES` trong các file `01`, `05`, `13`, `16`).

```mermaid
erDiagram
    users ||--o{ user_roles : "có"
    roles ||--o{ user_roles : "gán"
    user_roles ||--o{ user_sessions : "đăng nhập"
    roles ||--o{ role_permissions : "được cấp"
    app_functions ||--o{ role_permissions : "chức năng"
    fields ||--o{ roles : "lĩnh vực của CV"
    users ||--o{ leader_fields : "phụ trách"
    fields ||--o{ leader_fields : "lĩnh vực"
    users ||--o{ delegations : "ủy quyền"

    fields ||--o{ tasks : "thuộc"
    users ||--o{ tasks : "giao / xử lý"
    tasks ||--o{ tasks : "việc con"
    documents ||--o{ tasks : "phát sinh từ"
    meetings ||--o{ tasks : "giao sau họp"
    tasks ||--o{ task_updates : "tiến độ"
    tasks ||--o{ extension_requests : "xin gia hạn"
    tasks ||--o{ task_results : "kết quả, đánh giá"

    document_books ||--o{ documents : "vào sổ"
    document_types ||--o{ documents : "loại"
    organizations ||--o{ documents : "nơi gửi"
    fields ||--o{ documents : "lĩnh vực"
    documents ||--o{ document_versions : "phiên bản"
    documents ||--o{ document_drafts : "dự thảo NĐ 30"
    documents ||--o{ approval_requests : "trình ký"
    document_versions ||--o{ approval_requests : "bản trình"
    documents ||--o{ document_handlings : "chỉ đạo / xử lý"
    documents ||--o{ document_recipients : "nơi nhận"
    documents ||--o{ document_access_grants : "cấp quyền xem mật"
    documents ||--o{ document_receipts : "đã nhận"
    documents ||--o{ document_status_history : "lịch sử"
    documents ||--o{ attachments : "tệp"
    tasks ||--o{ attachments : "minh chứng"

    users ||--o{ meetings : "chủ trì"
    meetings ||--o{ meeting_participants : "thành phần"
    meetings ||--o{ meeting_documents : "tài liệu họp"
    fields ||--o{ briefing_reports : "giao ban"
    briefing_reports ||--o{ briefing_report_lines : "dòng"

    users ||--o{ notifications : "nhận"
    users ||--o{ audit_logs : "thao tác"
```

| Nhóm | Bảng | File tạo |
|---|---|---|
| Tài khoản, phân quyền | `users`, `roles`, `user_roles`, `user_sessions`, `app_functions`, `role_permissions`, `fields`, `leader_fields`, `delegations` | `01` |
| Nhiệm vụ | `tasks`, `task_updates`, `extension_requests`, `task_results` | `01`, `16` |
| Văn bản | `documents`, `document_books`, `document_types`, `organizations`, `document_versions`, `document_drafts`, `approval_requests`, `document_handlings`, `document_recipients`, `document_access_grants`, `document_receipts`, `document_status_history`, `attachments` | `01`, `05`, `16` |
| Điều hành | `meetings`, `meeting_participants`, `meeting_documents`, `briefing_reports`, `briefing_report_lines`, `calendar_days` | `01`, `13` |
| Hệ thống | `notifications`, `audit_logs`, `system_settings`, `request_keys`, `schema_migrations` | `01`, `05` |

## 6. Phân quyền

- **9 vai trò** (`03_seed_data.sql`): Phó Chủ tịch UBND (PCT), Trưởng phòng (TP), Phó Trưởng phòng (PTP) thuộc nhóm lãnh đạo; 6 chuyên viên theo lĩnh vực (Nội vụ, Y tế, Giáo dục, VH–XH, KH&CN, Dân tộc – Tôn giáo).
- **Ma trận vai trò × chức năng** lưu ở `role_permissions` × `app_functions`; mỗi dòng gồm hành động (`action`), phạm vi (`scope`) và cờ cần ủy quyền.
- **Lọc dữ liệu theo người xem**: `fn_visible_tasks(user, role, ngày)` và `fn_visible_documents(...)` trả về đúng các dòng người đó được thấy (theo lĩnh vực phụ trách, người được giao, độ mật, quyền cấp riêng). Mọi API danh sách đều đi qua hai hàm này.
- Văn bản ngoài quyền trả **404** (không lộ sự tồn tại), thao tác không đủ quyền trả **403** — chốt ở LỖI-09, `API_CONVENTION.md` §4.1.

## 7. Thứ tự dựng CSDL và kiểm thử

Thứ tự chạy file SQL: xem README mục 3. Kiểm thử:

| Loại | Vị trí | Cách chạy |
|---|---|---|
| Kiểm thử SQL | `database/04`, `06`, `09`, `11`, `15`, `19` | Chạy trên CSDL dựng lại được, tab Messages phải PASS hết |
| Test đơn vị backend | `backend/test/*.test.js` | `cd backend && npm test` (CI chạy tự động cho mọi PR) |
| Test API thật | `backend/test/live-api-*.test.js` | `LIVE_API=1 npm test` khi backend + SQL Server đang chạy |
| Build giao diện | `frontend/` | `npm run build` (CI chạy tự động) |
