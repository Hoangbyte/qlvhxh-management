# QUY ƯỚC CHUẨN API – HỆ THỐNG QUẢN LÝ PHÒNG VH-XH

## 1. Quy tắc đặt tên Endpoint
- Tiền tố chung: `/api`
- Dùng danh từ số nhiều, viết thường, nối bằng dấu gạch ngang (`kebab-case`):
  - Xác thực & Vai trò: `/api/auth/login`, `/api/auth/logout`, `/api/auth/switch-role`, `/api/auth/permissions`
  - Màn hình Hôm nay: `/api/dashboard/today`, `/api/dashboard/waiting-documents`
  - Công việc: `/api/tasks`, `/api/tasks/:id`, `/api/tasks/:id/progress`
  - Văn bản: `/api/documents`, `/api/documents/:id`
  - Thông báo: `/api/notifications`, `/api/notifications/:id/read`

### Health check
- `GET /api/health` chạy `SELECT 1` trên SQL Server đã cấu hình.
- Khi truy vấn thành công, trả HTTP 200:
  ```json
  {
    "success": true,
    "data": {
      "database": "connected"
    }
  }
  ```
- Khi không kết nối hoặc truy vấn thất bại, trả HTTP 503:
  ```json
  {
    "success": false,
    "error": {
      "code": "DATABASE_UNAVAILABLE",
      "message": "Không thể kết nối SQL Server."
    }
  }
  ```
- Response lỗi không bao gồm mật khẩu, chuỗi kết nối hoặc stack trace.

## 2. Xác thực phiên (Authentication)
- Sau khi đăng nhập thành công, Backend trả về `session_id` (kiểu UUID từ bảng `dbo.user_sessions`).
- Mọi request cần đăng nhập phải gửi kèm Header:
  ```http
  Authorization: Bearer <session_id>
  ```

## 3. Cấu trúc JSON trả về chuẩn

### 3.1. Khi thành công (HTTP 200 hoặc 201)
```json
{
  "success": true,
  "data": {
    "id": 1,
    "title": "Dữ liệu trả về"
  },
  "meta": {
    "page": 1,
    "page_size": 20,
    "total_rows": 45
  }
}
```
*(Trường `meta` chỉ bắt buộc với các API có phân trang).*

### 3.2. Khi có lỗi (HTTP 400 / 401 / 403 / 404 / 409 / 500 / 503)
```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "sql_error": 50403,
    "message": "Vai trò hiện tại không có quyền thực hiện thao tác này."
  }
}
```

## 4. Bảng ánh xạ mã lỗi từ SQL Server sang HTTP Status
Các Stored Procedure trong `02_programmability.sql` ném lỗi bằng lệnh `THROW 504xx`. Backend bắt lỗi và trả về đúng HTTP Status tương ứng:

| Mã lỗi SQL (`ERROR_NUMBER`) | HTTP Status | Mã `error.code` | Ý nghĩa nghiệp vụ |
| :--- | :--- | :--- | :--- |
| `50400` | `400 Bad Request` | `BAD_REQUEST` | Dữ liệu đầu vào thiếu hoặc sai định dạng (VD: trả lại không nhập lý do). |
| *(Hết hạn session)* | `401 Unauthorized` | `UNAUTHORIZED` | Chưa đăng nhập, `session_id` không tồn tại hoặc đã hết hạn 60 phút. |
| `50403` | `403 Forbidden` | `FORBIDDEN` | Không có quyền trên chức năng, vượt cấp vai trò hoặc ngoài lĩnh vực. |
| `50404` | `404 Not Found` | `NOT_FOUND` | Không tìm thấy nhiệm vụ, văn bản hoặc sổ văn bản. |
| `50409` | `409 Conflict` | `CONFLICT` | Xung đột trạng thái (đã xử lý rồi, trùng số sổ, hoặc lỗi `row_ver`). |
| Các lỗi khác | `500 Internal Server Error` | `INTERNAL_ERROR` | Lỗi hệ thống / kết nối CSDL (không trả chi tiết lỗi hệ thống ra UI). |

## 5. API Sprint 1: dashboard, văn bản và thông báo

Các endpoint dưới đây yêu cầu `Authorization: Bearer <session_id>`. Danh tính và vai trò chỉ lấy từ phiên trong `req.auth`; mọi `user_id` hoặc `role_id` do client gửi không được dùng để chọn dữ liệu.

### 5.1. Dashboard Hôm nay

- `GET /api/dashboard/today?today=YYYY-MM-DD` — `today` tùy chọn; nếu bỏ trống, SQL Server dùng ngày hiện tại. Ngày sai định dạng hoặc không tồn tại trả `400 BAD_REQUEST`.
- Yêu cầu quyền `F04_DASHBOARD_TODAY / X`.
- `scope` là `DEPARTMENT` cho lãnh đạo và `PERSONAL` cho chuyên viên theo `fn_today_cards`. Thẻ không áp dụng cho vai trò hiện tại giữ nguyên `null`, không đổi thành `0`.
- `pending_sign` và `pending_sign_approval_requests` đếm lượt trình ký đủ quyền và nhìn thấy văn bản; `pending_sign_documents` đếm số văn bản phân biệt. `need_direction_docs` và `need_direction_documents` đếm văn bản phân biệt, đã lọc quyền nhìn thấy. `waiting_me` dùng cùng nguồn và visibility với danh sách hồ sơ chờ tôi.

Ví dụ:

```json
{
  "success": true,
  "data": {
    "effective_date": "2026-11-30",
    "scope": "DEPARTMENT",
    "cards": {
      "pending_sign": 2,
      "pending_sign_approval_requests": 2,
      "pending_sign_documents": 2,
      "overdue_tasks": 1,
      "due_soon_tasks": 2,
      "need_direction_docs": 1,
      "need_direction_documents": 1,
      "waiting_me": 3,
      "pending_extensions": null,
      "my_open_tasks": 0,
      "unread_notifications": 4
    }
  }
}
```

Danh sách chi tiết phân trang:

- `GET /api/dashboard/today/pending-signatures?page=1&page_size=20` — yêu cầu `F08_PENDING_APPROVAL / X`; mỗi dòng là một văn bản, kèm `approval_id`, `document_id`, `reference`, `summary`, trạng thái và tên người trình/người duyệt. Nếu một văn bản có nhiều lượt phù hợp, dòng đại diện chọn lượt mới nhất; `approval_request_count` giữ số lượt của văn bản đó. `meta.total_rows` là tổng văn bản phân biệt; `meta.approval_request_total` là tổng lượt trình.
- `GET /api/dashboard/today/needs-direction?page=1&page_size=20` — chỉ trả văn bản đang chờ chỉ đạo gửi cho người dùng trong vai trò lãnh đạo; mỗi văn bản một dòng, kèm người gửi, hạn và ý kiến.
- `GET /api/dashboard/waiting-documents?page=1&page_size=20` — yêu cầu `F07_PENDING_HANDLING / X`; dùng `fn_waiting_documents`, sau đó bắt buộc lọc `fn_visible_documents`. Mỗi văn bản một dòng, có `document_id`, `reason_code`, `reason`, `reference`, `summary`, `status`, `due_date`, `instruction`, `security_level`, `from_user_name`, `returned_by_name` và `reason_detail`.

Các danh sách dùng `page` (mặc định `1`) và `page_size` (mặc định `20`, tối đa `100`; giá trị lớn hơn được giới hạn về `100`). `page` phải là số nguyên dương và offset không vượt giới hạn SQL Server `INT`. Kết quả được lọc ở SQL trước phân trang, sắp xếp ổn định với khóa duy nhất cuối cùng; `meta.total_rows` là tổng đủ điều kiện trước phân trang. Ví dụ danh sách:

```json
{
  "success": true,
  "data": {
    "items": [{
      "document_id": 25,
      "reason_code": "HANDLE_MAIN",
      "reason": "Xử lý chính",
      "reference": "1520/SYT-NVY",
      "summary": "Phòng, chống sốt xuất huyết",
      "status": "PROCESSING",
      "due_date": "2026-12-10",
      "instruction": "Tham mưu kế hoạch",
      "security_level": "NORMAL",
      "from_user_name": "Nguyễn Văn A",
      "returned_by_name": null,
      "reason_detail": null
    }]
  },
  "meta": { "page": 1, "page_size": 20, "total_rows": 1 }
}
```

Ví dụ pending signature:

```json
{
  "success": true,
  "data": {
    "items": [{
      "approval_id": 12,
      "document_id": 25,
      "reference": "1520/SYT-NVY",
      "summary": "Phòng, chống sốt xuất huyết",
      "status": "PENDING",
      "submitted_at": "2026-11-30T09:00:00.000Z",
      "submitted_by_name": "Nguyễn Văn A",
      "approver_name": "Trần Thị B",
      "approval_request_count": 1
    }]
  },
  "meta": {
    "page": 1,
    "page_size": 20,
    "total_rows": 1,
    "approval_request_total": 1
  }
}
```

Ví dụ văn bản cần chỉ đạo (cùng envelope `data.items`/`meta`):

```json
{
  "success": true,
  "data": {
    "items": [{
      "handling_id": 8,
      "document_id": 26,
      "reference": "312/UBND-KGVX",
      "summary": "Ngày hội Đại đoàn kết",
      "status": "WAIT_DIRECTION",
      "due_date": null,
      "instruction": "Xin ý kiến chỉ đạo",
      "from_user_name": "Nguyễn Văn A"
    }]
  },
  "meta": { "page": 1, "page_size": 20, "total_rows": 1 }
}
```

### 5.2. Chi tiết văn bản chỉ đọc

- `GET /api/documents/:id` — `id` là số nguyên dương trong miền SQL `INT`; yêu cầu `F10_DOCUMENT_SEARCH / X` và phải có dòng trong `fn_visible_documents(user_id, role_id)`.
- Trả thông tin văn bản, tên lĩnh vực/loại văn bản/cơ quan và tác nhân liên quan. `attachments` chỉ chứa metadata đã được phép xem: `attachment_id`, `original_name`, `mime_type`, `file_ext`, `size_bytes`, `uploaded_at`, `uploaded_by_name`, `version_no`. Không trả đường dẫn lưu trữ, tên lưu trữ, URL tải hoặc endpoint ghi.

Ví dụ:

```json
{
  "success": true,
  "data": {
    "document_id": 25,
    "reference": "1520/SYT-NVY",
    "summary": "Phòng, chống sốt xuất huyết",
    "direction": "IN",
    "status": "PROCESSING",
    "security_level": "NORMAL",
    "field_name": "Y tế",
    "document_type_name": "Công văn",
    "created_by_name": "Nguyễn Văn A",
    "attachments": [{
      "attachment_id": 7,
      "original_name": "cong-van.pdf",
      "mime_type": "application/pdf",
      "file_ext": "pdf",
      "size_bytes": 1000,
      "uploaded_at": "2026-11-30T09:00:00.000Z",
      "uploaded_by_name": "Nguyễn Văn A",
      "version_no": null
    }]
  }
}
```

### 5.3. Thông báo

- `GET /api/notifications?page=1&page_size=20&is_read=true|false` — `is_read` tùy chọn, chỉ nhận chuỗi `true` hoặc `false`; yêu cầu `F05_NOTIFICATIONS / X`. `data.unread_total` luôn là tổng chưa đọc của người nhận, độc lập với filter và trang hiện tại.
- Mỗi thông báo chỉ được truy vấn theo `recipient_id = req.auth.user.user_id`. Phản hồi có `entity_type` và `entity_id`. `navigation_target` là đường dẫn API chỉ khi tài liệu/nhiệm vụ đích được phép xem; với `APPROVAL` và `EXTENSION`, ID được phân giải qua bảng tương ứng trước kiểm tra visibility. Loại entity chưa có màn hình/API đọc Sprint 1 trả `null`.
- `PATCH /api/notifications/:id/read` — đánh dấu đã đọc cho người nhận; gọi lặp lại trả cùng trạng thái thành công. ID không tồn tại hoặc thuộc người khác trả cùng `404 NOT_FOUND`.
- `POST /api/notifications/read-all` — đánh dấu đã đọc tất cả thông báo của người nhận hiện tại; không nhận `user_id` hoặc danh sách người nhận trong body. Trả `updated_count` và `unread_total`.

Ví dụ PATCH thành công:

```json
{
  "success": true,
  "data": {
    "notification_id": "100",
    "is_read": true,
    "read_at": "2026-11-30T09:00:00.000Z"
  }
}
```

Ví dụ POST mark-all thành công:

```json
{
  "success": true,
  "data": { "updated_count": 3, "unread_total": 0 }
}
```

Ví dụ danh sách:

```json
{
  "success": true,
  "data": {
    "items": [{
      "notification_id": "100",
      "notif_type": "APPROVAL_PENDING",
      "title": "Có dự thảo chờ duyệt",
      "message": "Báo cáo",
      "entity_type": "APPROVAL",
      "entity_id": 4,
      "is_read": false,
      "read_at": null,
      "created_at": "2026-11-30T09:00:00.000Z",
      "navigation_target": "/api/documents/25"
    }],
    "unread_total": 4
  },
  "meta": { "page": 1, "page_size": 20, "total_rows": 8 }
}
```

### 5.4. Lỗi cho các endpoint Sprint 1

- `400 BAD_REQUEST` (`sql_error: 50400`): ID, ngày, bộ lọc đọc hoặc tham số phân trang sai/ngoài giới hạn.
- `401 UNAUTHORIZED`: thiếu, hết hạn hoặc thu hồi phiên.
- `403 FORBIDDEN` (`sql_error: 50403`): thiếu quyền chức năng hoặc bản ghi không nằm trong visibility của vai trò hiện tại.
- `404 NOT_FOUND` (`sql_error: 50404`): bản ghi không tồn tại; notification của người nhận khác cũng trả `404` để không tiết lộ.
- `500 INTERNAL_ERROR`: lỗi không dự kiến; `503 DATABASE_UNAVAILABLE`: SQL Server không khả dụng.

Các API văn bản ở phần này chỉ đọc. Không bao gồm tải lên/tải xuống tệp, sửa văn bản, quyết định phê duyệt, vào sổ hoặc phát hành.
