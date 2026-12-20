# Component Diagram — Kiến trúc QLVHXH

Sơ đồ mô tả các thành phần chính của ứng dụng. Mũi tên chỉ hướng gọi hoặc phụ thuộc. Ranh giới `frontend/`, `backend/` và SQL Server tương ứng với các vị trí xử lý trong repo và khi hệ thống chạy.

```mermaid
flowchart TB
    subgraph Frontend["Frontend · ứng dụng trong trình duyệt"]
        UI["«component»<br/>Điều hướng và màn hình nghiệp vụ"]
        State["«component»<br/>Trạng thái phiên và giao diện"]
        Client["«component»<br/>Service API phía giao diện"]
        UI --> State
        UI --> Client
        Client --> State
    end

    subgraph Backend["Backend · Node.js và Express"]
        Routes["«component»<br/>Điểm vào API và các router"]
        Auth["«component»<br/>Middleware và service xác thực"]
        Work["«component»<br/>Nhiệm vụ, hạn xử lý và Hôm nay"]
        Docs["«component»<br/>Văn bản, chỉ đạo, phê duyệt và gia hạn"]
        Files["«component»<br/>Tệp đính kèm"]
        Ops["«component»<br/>Lịch họp, giao ban và Hỏi tình hình"]
        Support["«component»<br/>Quản trị và soạn thảo"]
        Access["«component»<br/>Kết nối CSDL · mssql"]
        Routes -->|"Yêu cầu bảo vệ"| Auth
        Routes --> Work
        Routes --> Docs
        Routes --> Files
        Routes --> Ops
        Routes --> Support
        Auth --> Access
        Work --> Access
        Docs --> Access
        Files --> Access
        Ops --> Access
        Support --> Access
    end

    subgraph SQL["SQL Server"]
        Rules["«component»<br/>Thủ tục nghiệp vụ và hàm lọc quyền"]
        Data[("Bảng nghiệp vụ, phiên và nhật ký")]
        Rules --> Data
    end
    Store[("Kho tệp đính kèm riêng")]

    Client -->|"HTTP · JSON, Bearer token, dữ liệu tệp"| Routes
    Access -->|"Truy vấn và gọi thủ tục"| Rules
    Access -->|"Truy cập đối tượng được cấp quyền"| Data
    Files -->|"Đọc và ghi tệp vật lý"| Store
```

| Thành phần | Vị trí trong repo |
|---|---|
| Giao diện, trạng thái và API client | [frontend/src/js](../../../frontend/src/js), gồm `main.js`, `pages/`, `state/store.js` và `services/api.js`. |
| Định tuyến và xác thực | [backend/server.js](../../../backend/server.js), [backend/src/routes](../../../backend/src/routes) và [authMiddleware.js](../../../backend/src/middleware/authMiddleware.js). |
| Service nghiệp vụ | [backend/src/services](../../../backend/src/services), gồm các service nhiệm vụ, văn bản, tệp, điều hành, quản trị và soạn thảo. |
| Kết nối và quyền SQL | [db.js](../../../backend/src/config/db.js) quản lý pool `mssql`. Các hàm và thủ tục nằm trong [database](../../../database). |
| Tệp đính kèm | [attachmentService.js](../../../backend/src/services/attachmentService.js) lưu tệp vật lý ở kho riêng, dùng SQL Server cho thông tin tệp và quyền truy cập. |

Xem [Sequence Diagram](sequence-diagram.md) để theo dõi một yêu cầu cụ thể và [kiến trúc hệ thống](../../ARCHITECTURE.md) để xem mô hình dữ liệu.
