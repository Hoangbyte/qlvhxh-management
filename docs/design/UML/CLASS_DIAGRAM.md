# Class Diagram — Mô hình nghiệp vụ QLVHXH

Các lớp biểu diễn thực thể nghiệp vụ trong mã nguồn hiện tại. Thuộc tính dùng tên cột SQL tương ứng. Những hành động như trình ký, giao việc và chốt báo cáo được xử lý qua service và thủ tục SQL. [Component Diagram](COMPONENT_DIAGRAM.md) · [Sequence Diagram](SEQUENCE_DIAGRAM.md)

Bội số cạnh mỗi lớp đếm số đối tượng ở đầu quan hệ đó. `1` là bắt buộc, `0..1` là tùy chọn và `0..*` là có thể có nhiều. Các sơ đồ trích các thuộc tính và quan hệ chính. [Database ERD](../DATABASE_ERD.md)

## Tài khoản, vai trò và phiên

```mermaid
classDiagram
    direction LR
    class User {
        +int user_id
        +string username
        +string full_name
        +bool is_active
    }
    class Role {
        +int role_id
        +string code
        +string role_level
    }
    class UserRole {
        +int user_id
        +int role_id
        +bool is_default
    }
    class Session {
        +uuid session_id
        +int active_role_id
        +datetime expires_at
        +datetime revoked_at
    }
    class Delegation {
        +int delegation_id
        +bool can_sign
        +bool can_approve_extension
        +bool can_view_confidential
        +datetime valid_from
        +datetime valid_to
        +bool is_active
    }
    class Notification {
        +long notification_id
        +string notif_type
        +string title
        +bool is_read
    }

    User "1" -- "0..*" UserRole : được cấp
    Role "1" -- "0..*" UserRole : vai trò được cấp
    UserRole "1" -- "0..*" Session : ngữ cảnh hoạt động
    User "1" -- "0..*" Delegation : người ủy quyền
    User "1" -- "0..*" Delegation : người nhận ủy quyền
    User "1" -- "0..*" Notification : người nhận
```

- `UserRole` ánh xạ bảng `user_roles`, biểu diễn quan hệ nhiều–nhiều giữa tài khoản và vai trò. `Session` ánh xạ `user_sessions` và tham chiếu cặp `(user_id, active_role_id)` của một vai trò đã cấp.
- `Delegation` ánh xạ `delegations`. Thời hạn, trạng thái và từng cờ quyền được xét khi hệ thống kiểm tra điều kiện thao tác.
- `Notification` có người nhận bắt buộc. `entity_type` và `entity_id` xác định đối tượng liên quan khi có, theo loại thực thể.

## Văn bản, phiên bản và phê duyệt

```mermaid
classDiagram
    direction TB
    class Document {
        +int document_id
        +string direction
        +string summary
        +string security_level
        +string status
        +int current_version_no
    }
    class DocumentBook {
        +int book_id
        +string direction
        +int book_year
        +int last_number
    }
    class DocumentDraft {
        +int document_id
        +string template_code
        +string content_json
    }
    class DocumentVersion {
        +int version_id
        +int version_no
        +string change_note
    }
    class ApprovalRequest {
        +int approval_id
        +int step_no
        +int approver_id
        +int decided_by
        +string status
    }
    class DocumentHandling {
        +int handling_id
        +int from_user_id
        +int to_user_id
        +date due_date
        +string status
    }
    class Attachment {
        +int attachment_id
        +string original_name
        +string mime_type
        +long size_bytes
    }

    DocumentBook "0..1" -- "0..*" Document : vào sổ
    Document "1" -- "0..1" DocumentDraft : nội dung soạn thảo
    Document "1" -- "0..*" DocumentVersion : lịch sử phiên bản
    Document "1" -- "0..*" ApprovalRequest : lượt trình ký
    DocumentVersion "1" -- "0..*" ApprovalRequest : phiên bản được trình
    Document "1" -- "0..*" DocumentHandling : lượt xử lý
    Document "0..1" -- "0..*" Attachment : tệp thuộc văn bản
    DocumentVersion "0..1" -- "0..*" Attachment : phiên bản liên quan
```

- `documents.direction` phân biệt văn bản đến và đi. Văn bản chưa vào sổ hoặc chưa cấp số có thể chưa có sổ. Khi gắn sổ, chiều văn bản phải khớp chiều sổ.
- `document_drafts` lưu nội dung soạn thảo theo mẫu, với `document_id` là khóa chính. `document_versions` giữ các phiên bản theo cặp duy nhất `(document_id, version_no)`.
- Lượt trình luôn gắn với đúng phiên bản của văn bản. Tệp có đúng một chủ thể là văn bản, nhiệm vụ hoặc cuộc họp. Tệp văn bản có thể liên kết thêm một phiên bản thuộc chính văn bản đó.

## Nhiệm vụ, lịch họp và giao ban

```mermaid
classDiagram
    direction TB
    class User {
        +int user_id
        +string full_name
    }
    class Field {
        +int field_id
        +string code
        +string name
    }
    class Task {
        +int task_id
        +string title
        +int assigned_by
        +int assignee_id
        +date due_date
        +string status
        +int progress_percent
    }
    class TaskUpdate {
        +int update_id
        +string new_status
        +int progress_percent
        +datetime created_at
    }
    class ExtensionRequest {
        +int request_id
        +date old_due_date
        +date proposed_due_date
        +string status
    }
    class TaskResult {
        +int result_id
        +string result_note
        +int evidence_document_id
        +string decision
    }
    class Meeting {
        +int meeting_id
        +string title
        +datetime start_at
        +datetime end_at
        +string status
    }
    class MeetingParticipant {
        +int meeting_id
        +int user_id
        +string participant_role
        +string attendance
    }
    class BriefingReport {
        +int report_id
        +date period_from
        +date period_to
        +string status
    }
    class BriefingReportLine {
        +int line_id
        +int tasks_total
        +int tasks_overdue
    }

    Field "1" -- "0..*" Task : lĩnh vực
    User "1" -- "0..*" Task : người giao
    User "1" -- "0..*" Task : người xử lý
    Task "0..1" -- "0..*" Task : nhiệm vụ cha và con
    Task "1" -- "0..*" TaskUpdate : lịch sử tiến độ
    Task "1" -- "0..*" ExtensionRequest : đề xuất gia hạn
    Task "1" -- "0..*" TaskResult : lần nộp kết quả
    Meeting "0..1" -- "0..*" Task : nhiệm vụ gắn với cuộc họp
    Meeting "1" -- "0..*" MeetingParticipant : thành phần
    User "1" -- "0..*" MeetingParticipant : người tham dự
    Field "0..1" -- "0..*" BriefingReport : phạm vi báo cáo
    BriefingReport "1" *-- "0..*" BriefingReportLine : dòng số liệu
```

- Mỗi nhiệm vụ có một người giao, một người xử lý và một lĩnh vực. Nhiệm vụ có thể gắn với văn bản hoặc cuộc họp. Trạng thái sắp hạn và quá hạn được tính theo ngày truy vấn.
- Một nhiệm vụ có thể có nhiều đề xuất gia hạn và nhiều lần nộp kết quả trong lịch sử. Mỗi nhóm chỉ có tối đa một bản ghi đang chờ tại một thời điểm.
- `MeetingParticipant` biểu diễn người tham dự và phản hồi của họ. Tài liệu họp tham chiếu văn bản qua bảng `meeting_documents`.
- `BriefingReportLine` thuộc một báo cáo và được xóa theo báo cáo. Báo cáo không gắn lĩnh vực biểu diễn phạm vi toàn phòng.

Đối chiếu [schema nền](../../../database/01_schema.sql), [hàm tính hạn](../../../database/02_programmability.sql), [migration văn bản](../../../database/05_sprint2_migration_van_ban.sql), [migration điều hành](../../../database/13_sprint3_dieu_hanh.sql) và [migration bổ sung](../../../database/16_bo_sung_tinh_nang.sql). [Kiến trúc hệ thống](../../ARCHITECTURE.md)
