# Task 2.3.3 Thông báo theo sự kiện và nhật ký

## Kết quả rà soát và cách triển khai

Các sự kiện yêu cầu đã có điểm phát sinh ở SQL baseline. Không thêm service Node gửi lại thông báo sau khi gọi procedure, vì làm như vậy sẽ gửi trùng và tách thông báo khỏi transaction nghiệp vụ.

| Sự kiện | Procedure phát sinh | Loại thông báo và người nhận | Audit |
| --- | --- | --- | --- |
| Giao nhiệm vụ | sp_assign_task | TASK_ASSIGNED tới assignee | ASSIGN, actor/role/task/time |
| Trình ký | sp_submit_draft | APPROVAL_PENDING tới approver, người ký thay còn hiệu lực | SUBMIT, actor/role/document/time |
| Trả lại | sp_decide_approval | DOC_RETURNED tới creator | RETURN, lý do/actor/role/document/time |
| Duyệt | sp_decide_approval | APPROVAL_DONE tới creator | APPROVE |
| Chuyển tiếp | sp_decide_approval | APPROVAL_PENDING của lượt mới tới người được giao và người ký thay hợp lệ | FORWARD |
| Sắp hạn/quá hạn | sp_generate_deadline_notifications | TASK_DUE_SOON/TASK_OVERDUE tới assignee | Job không giả danh một actor nghiệp vụ; endpoint hiện có kiểm quyền người khởi chạy |
| Đề xuất gia hạn | sp_request_extension | EXTENSION_REQUESTED tới assigner | EXT_REQUEST |
| Đồng ý/từ chối gia hạn | sp_decide_extension | EXTENSION_DECIDED tới requester | EXT_APPROVE/EXT_REJECT, request_id và lý do |
| Phát hành | sp_issue_document | DOC_ISSUED tới creator | ISSUE |

Mỗi audit lưu user_id, active_role_id và created_at ở bảng; nhiều procedure cũ không nhận IP nên không bảo đảm mọi sự kiện có IP. Phần tệp ở task 2.1.5 và procedure Đăng đã truyền IP cho các thao tác liên quan. Việc gán thêm IP cho toàn bộ API còn phải thống nhất với tác giả endpoint, không dùng session context trên connection pool không bảo đảm cùng connection.

## Phần bổ sung trong script 10

- Giữ nguyên chữ ký sp_notify để các API/procedure cũ tiếp tục gọi được.
- Tự xây khóa sự kiện cho các thông báo baseline có danh tính ổn định: giao việc, hoàn thành, trình ký, trả lại/duyệt theo approval_id, gia hạn theo request_id và phát hành theo document_id.
- Trả lại/trình lại nhiều vòng không bị gộp vì khóa dựa trên lượt trình. Không dùng một khóa DOC_RETURNED:document_id cho mọi lần.
- Chuyển tiếp APPROVAL_PENDING cũng thông báo đến các người ký thay còn hiệu lực; bỏ giới hạn TOP(1) ở kết quả thông báo mà không cần thay sp_submit_draft. Lời gọi cũ tới một delegate được chống trùng bằng cùng khóa.
- Không gửi tới delegate là người soạn/người trình, không coi nhận thông báo là quyền xem/duyệt: API phải kiểm quyền hiện tại khi mở thông báo.
- Kiểm tra chống trùng trong transaction có UPDLOCK/HOLDLOCK; giữ unique index hiện có, không nuốt lỗi constraint khác.
- Job deadline giữ nguyên hạn theo fn_task_deadline, khóa theo ngày và task; DONE/CANCELLED không đủ điều kiện. Job vẫn chạy qua endpoint POST hiện có, không sinh thông báo từ GET dashboard/notifications.
- Không tự cài scheduler hoặc tạo endpoint mới. Tự động hóa job triển khai sau khi người tích hợp chọn cơ chế chạy; hiện có thể kích hoạt bằng endpoint đã bảo vệ.

## Ý nghĩa khóa và giới hạn

TASK_UPDATED của baseline chỉ phát khi DONE. Nếu module khác dùng cùng loại này cho mỗi cập nhật tiến độ, phải truyền dedupe_key bao gồm update_id. TASK_ASSIGNED tương ứng lần tạo task; nghiệp vụ giao lại trong tương lai phải truyền khóa của lần giao. Không dùng lại khóa cũ cho sự kiện khác. Các loại chung chưa có danh tính như SYSTEM/DOC_HANDLING giữ mặc định không dedupe nếu caller không truyền khóa.
Script không sửa các thông báo lịch sử có dedupe_key NULL. Nó chống lặp cho sự kiện mới; không đoán sự kiện lịch sử để backfill.
Transaction SQL không phải cơ chế đảm bảo retry toàn request HTTP sau lỗi mạng. API cần xử lý deadlock/timeout theo quy ước tích hợp; không tuyên bố exactly-once cho toàn hệ thống.

## Cách tích hợp

1. Dùng nhánh riêng từ develop đã chốt Sprint 1. Task 2.1.5 và 2.2.4 ở PR riêng.
2. Review script 10, thử trên bản sao database. Chỉ ALTER sp_notify và sp_generate_deadline_notifications; không thay procedure duyệt/phát hành của 2.2.4 nên giảm xung đột.
3. Giữ các điểm gọi sp_notify/sp_write_audit trong API Minh và Kiên. Nếu API tự INSERT/UPDATE bảng thay procedure thì phải bổ sung event/audit cùng transaction; không xem module này là tự bao phủ các endpoint chưa có.
4. Không chạy lại 02_programmability.sql sau script 10 vì sẽ ghi đè hai procedure. Quyền baseline vào procedure giữ nguyên khi ALTER; không cấp quyền gọi sp_notify trực tiếp cho người dùng website.
5. Hợp đồng đọc thông báo giữ API Sprint 1: recipient-only, unread_total, entity_type/entity_id và navigation_target kiểm quyền. Không biến entity APPROVAL/EXTENSION thành document/task ID bằng cách đoán.
6. Review và chạy SQL test 11 chỉ trên database giả lập. Bản kiểm tra tạo dữ liệu trong transaction rồi rollback; identity counters có thể tăng.

## Xác minh và ca chờ tích hợp

Script SQL 10/11 chưa được thực thi hoặc xác nhận biên dịch trên SQL Server. Không ghi kiểm thử SQL PASS chỉ vì đã có script.
Code backend/frontend không thay đổi trong task này. Bộ 23 test Sprint 1 và 29 test nhánh Kiên đã từng đạt trên các bản đã rà soát, dùng SQL giả lập; không dùng các kết quả đó làm bằng chứng chạy script SQL mới.

Người tích hợp cần kiểm tra:
- Giao việc, trình ký, trả lại, trình lại, gia hạn: đúng người nhận, đúng entity, một thông báo cho một khóa/người nhận.
- Hai lượt trả lại khác nhau của cùng văn bản đều có thông báo.
- PTP hết hạn/thu hồi can_sign không nhận thông báo mới; nhiều delegate hợp lệ đều nhận; đối tượng tự duyệt không được thông báo như người có quyền duyệt.
- Hai phiên đồng thời gửi cùng khóa: không nhân đôi; rollback nghiệp vụ không để lại thông báo/audit thành công.
- Job sắp/quá hạn chạy lại và chạy đồng thời, task hoàn thành không còn phát cảnh báo mới; đối chiếu ngày và calendar.
- Mark-read/mark-all và unread_total Sprint 1 vẫn hoạt động; thông báo không tạo quyền truy cập mới.
- Audit log có actor, role, thời điểm, hành động và đối tượng; log trả lại/gia hạn có lý do.

Chưa có API văn bản của Minh trong đầu vào. Kết luận task là đã chuẩn bị phần bổ sung và ma trận tích hợp; chờ kiểm thử database thật và nối các endpoint phụ thuộc để nghiệm thu hoàn chỉnh.
