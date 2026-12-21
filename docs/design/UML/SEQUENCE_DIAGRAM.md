# Sequence Diagram — Trình ký, quyết định và phát hành

Sơ đồ bám theo các lời gọi của giao diện chính đối với văn bản đi. `documentId` là mã văn bản. `approvalId` là mã lượt trình, dùng khi gửi quyết định duyệt. Các thao tác diễn ra trong phiên riêng của người soạn, người duyệt và Văn thư.

```mermaid
sequenceDiagram
    actor U as Người dùng theo vai trò
    participant UI as Trình duyệt
    participant R as Express routes
    participant A as requireAuth
    participant D as documentService
    participant S as approvalService
    participant DB as SQL Server

    Note over U,UI: Phiên người soạn
    U->>UI: Lưu dự thảo
    UI->>R: POST /api/documents/outgoing/drafts
    R->>A: Xác thực Bearer token
    A->>DB: Kiểm tra ngữ cảnh phiên và vai trò
    DB-->>A: Ngữ cảnh phiên hợp lệ
    A-->>R: Gắn req.auth
    R->>D: createOutgoingDraft
    D->>DB: EXEC dbo.sp_create_draft
    DB-->>D: Mã văn bản và phiên bản
    D-->>R: Dự thảo đã tạo
    R-->>UI: 201 Created
    U->>UI: Chọn người duyệt và trình ký
    UI->>R: POST /api/documents/outgoing/:documentId/submit
    R->>A: Xác thực phiên người soạn
    A-->>R: req.auth
    R->>D: submitOutgoingDocument
    D->>DB: EXEC dbo.sp_submit_draft
    DB-->>D: Lượt trình mới, văn bản PENDING_APPROVAL
    D-->>R: Dữ liệu lượt trình
    R-->>UI: 200 OK

    Note over U,UI: Phiên người duyệt có thẩm quyền
    U->>UI: Mở hồ sơ chờ ký
    UI->>R: GET /api/approvals
    R->>A: Xác thực phiên người duyệt
    A-->>R: req.auth
    R->>S: listApprovals
    S->>DB: Truy vấn lượt trình trong quyền
    DB-->>S: Các lượt trình phù hợp
    S-->>R: Danh sách
    R-->>UI: 200 OK và approvalId
    U->>UI: Gửi quyết định
    UI->>R: POST /api/approvals/:approvalId/decide
    R->>A: Xác thực phiên người duyệt
    A-->>R: req.auth
    R->>S: decideApproval
    S->>DB: EXEC dbo.sp_decide_approval
    alt Duyệt
        DB-->>S: Lượt trình và văn bản APPROVED
        S-->>R: Kết quả quyết định
        R-->>UI: 200 OK
    else Trả lại hoặc chuyển tiếp
        DB-->>S: RETURNED hoặc FORWARDED kèm lượt trình mới
        S-->>R: Kết quả quyết định
        R-->>UI: 200 OK, chờ sửa hoặc chờ lượt duyệt tiếp theo
    else Phiên bản hoặc lượt trình đã thay đổi
        DB-->>S: Lỗi xung đột
        S-->>R: Lỗi nghiệp vụ
        R-->>UI: 409 Conflict
    end

    opt Văn bản đã duyệt và Văn thư yêu cầu phát hành
        Note over U,UI: Phiên Văn thư, vai trò CV Nội vụ
        U->>UI: Cấp số và phát hành
        UI->>R: POST /api/documents/outgoing/:documentId/issue
        R->>A: Xác thực phiên Văn thư
        A-->>R: req.auth
        R->>D: issueOutgoingDocument
        D->>DB: EXEC dbo.sp_issue_document
        Note right of DB: Cấp số theo sổ nếu cần và ghi ISSUED
        DB-->>D: Hoàn tất cập nhật
        D->>DB: Đọc chi tiết văn bản
        DB-->>D: Trạng thái phát hành và số ký hiệu
        D-->>R: Chi tiết văn bản
        R-->>UI: 200 OK
    end
```

Middleware áp dụng cho từng yêu cầu bảo vệ. Phiên thiếu hoặc không hợp lệ nhận `401`. Thao tác ngoài quyền nhận `403` hoặc `404` theo khả năng thấy hồ sơ. Dữ liệu không hợp lệ nhận `400`. Nhánh chuyển tiếp thuộc API quyết định với `decision = FORWARD`.

Đối chiếu [service văn bản phía giao diện](../../../frontend/src/js/services/documentService.js), [service xử lý hàng chờ phía giao diện](../../../frontend/src/js/services/workflowService.js), [route phê duyệt](../../../backend/src/routes/approvalRoutes.js), [middleware xác thực](../../../backend/src/middleware/authMiddleware.js) và [service phê duyệt](../../../backend/src/services/approvalService.js).
