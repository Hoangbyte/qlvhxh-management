# Activity Diagram — Soạn, trình ký và phát hành văn bản đi

Luồng áp dụng cho US-14–US-17. Ba nhóm hành động thuộc người soạn, người duyệt và Văn thư. Hệ thống kiểm tra phiên, quyền, phiên bản và trạng thái trước khi ghi dữ liệu.

```mermaid
flowchart TD
    Start((Bắt đầu))
    End((Kết thúc))

    subgraph Writer["Người soạn"]
        Draft["Tạo dự thảo và lưu phiên bản"]
        Submit["Chọn người duyệt và trình ký"]
        Edit["Đọc lý do và sửa dự thảo"]
    end

    subgraph System["Hệ thống"]
        CanSubmit{"Đúng quyền và trạng thái?"}
        Pending["Tạo lượt trình PENDING<br/>Văn bản PENDING_APPROVAL"]
        CanDecide{"Lượt trình còn hiệu lực<br/>và người xử lý đúng quyền?"}
        Returned["Ghi RETURNED và thông báo cho người soạn"]
        Forwarded["Ghi FORWARDED cho lượt cũ<br/>Tạo lượt PENDING cho người nhận"]
        Approved["Ghi APPROVED và người duyệt"]
        CanIssue{"Đúng quyền Văn thư và<br/>văn bản đủ điều kiện?"}
        Issued["Cấp số nếu cần, ghi ISSUED<br/>và nhật ký phát hành"]
        Error["Trả lỗi cho lần thao tác hiện tại"]
    end

    subgraph Reviewer["Người duyệt"]
        Open["Mở lượt trình đang chờ"]
        Decision{"Quyết định hợp lệ?"}
    end

    subgraph Clerk["Văn thư"]
        Issue["Yêu cầu cấp số và phát hành"]
    end

    Start --> Draft --> Submit --> CanSubmit
    CanSubmit -->|"Có"| Pending --> Open --> CanDecide
    CanSubmit -->|"Không"| Error
    CanDecide -->|"Có"| Decision
    CanDecide -->|"Không"| Error
    Decision -->|"Trả lại, có lý do"| Returned --> Edit --> Submit
    Decision -->|"Chuyển tiếp, có người nhận hợp lệ"| Forwarded --> Open
    Decision -->|"Duyệt"| Approved --> Issue --> CanIssue
    Decision -->|"Thiếu dữ liệu hoặc lựa chọn sai"| Error
    CanIssue -->|"Có"| Issued --> End
    CanIssue -->|"Không"| Error --> End
```

- Người soạn có thể trình từ `DRAFT` hoặc `RETURNED`. Việc chuyển tiếp đổi trạng thái lượt trình cũ thành `FORWARDED`, tạo lượt mới đang chờ và giữ văn bản ở `PENDING_APPROVAL`.
- Thủ tục duyệt kiểm tra phiên bản hiện hành, lượt trình còn chờ và điều kiện ủy quyền. Người soạn hoặc người trình bị chặn tự duyệt.
- API phát hành gọi thủ tục cấp số khi văn bản ở `APPROVED` hoặc `SIGNED`. Văn bản có số và đủ điều kiện tiếp tục từ `NUMBERED` hoặc `READY_TO_SEND`. Kết quả cuối của thao tác thành công là `ISSUED`.

Đối chiếu [US-14–US-17](../../planning/user-stories.md), [API văn bản](../../../backend/src/routes/documentRoutes.js), [thủ tục trình ký](../../../database/02_programmability.sql) và [thủ tục duyệt, cấp số và phát hành áp dụng sau migration](../../../database/08_sprint2_2_2_4_document_permissions.sql).
