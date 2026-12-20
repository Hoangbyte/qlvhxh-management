# Deployment Diagram — Môi trường demo QLVHXH

Sơ đồ mô tả cấu hình phát triển và demo trong README. Trình duyệt, Vite và Express có thể chạy trên cùng máy phát triển. Vị trí và cổng của SQL Server do cấu hình backend xác định.

```mermaid
flowchart TB
    subgraph Dev["«device» Máy phát triển hoặc máy demo"]
        Browser["«executionEnvironment»<br/>Trình duyệt"]
        Vite["«executionEnvironment»<br/>Vite · localhost:5173"]
        API["«executionEnvironment»<br/>Node.js và Express · cổng mặc định 8080"]
        UI["«artifact»<br/>frontend/index.html và mã giao diện"]
        Code["«artifact»<br/>backend/server.js, routes, services"]
        Config["«artifact»<br/>Cấu hình backend ở .env gốc repo"]
        Store[("Kho tệp đính kèm riêng")]

        Browser -->|"HTTP · tải HTML, CSS, JS"| Vite
        Browser -->|"HTTP · REST API và truyền tệp"| API
        Vite --> UI
        API --> Code
        API --> Config
        API -->|"Hệ tệp · đọc và ghi"| Store
    end

    subgraph Data["«node» Máy chủ SQL theo DB_HOST"]
        SQL["«executionEnvironment»<br/>SQL Server"]
        Database[("CSDL ứng dụng · schema, dữ liệu và thủ tục")]
        SQL --> Database
    end

    API -->|"TDS qua TCP · DB_PORT, mặc định 1433"| SQL
```

| Kết nối | Cấu hình |
|---|---|
| Trình duyệt → Vite | Cổng phát triển `5173`. Bản dựng giao diện được tạo bằng `npm run build` trong `frontend/`. |
| Trình duyệt → Express | API mặc định tại `http://localhost:8080`. `VITE_API_BASE_URL` chọn URL API và `CORS_ORIGIN` xác định origin được phép. |
| Express → SQL Server | `DB_HOST`, `DB_PORT` và các biến cấu hình CSDL trong `.env` ở gốc repo. Backend dùng tài khoản SQL được cấp quyền ứng dụng. |
| Express → kho tệp | `ATTACHMENT_STORAGE_ROOT` chọn vị trí. Đường dẫn mặc định là `backend/storage/attachments`. Trình duyệt nhận tệp qua API. |

Khởi tạo CSDL và chạy frontend/backend theo [README](../../../README.md). [CI](../../../.github/workflows/ci.yml) chạy kiểm thử backend và build frontend khi có thay đổi trên các nhánh cấu hình. CI và môi trường demo là hai môi trường thực thi riêng.

Cấu hình đối chiếu [Vite](../../../frontend/vite.config.js), [Express](../../../backend/server.js), [kết nối SQL Server](../../../backend/src/config/db.js) và [kho tệp](../../../backend/src/services/attachmentService.js).
