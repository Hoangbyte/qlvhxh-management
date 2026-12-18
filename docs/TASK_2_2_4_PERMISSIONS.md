# Task 2.2.4 Kiểm soát quyền ký duyệt và phát hành

## Phạm vi và trạng thái

Gói chuẩn bị phần quyền dựa trên đặc tả Hải (mục 3.1 và 4.3), migration Đăng 2.1.2 và API Kiên 2.3.1 đã gửi.
Không tích hợp toàn bộ nhánh khác; không tạo API dự thảo/phát hành của Minh; không chạy SQL hoặc cập nhật quyền trên database hiện tại.
Đây là bản triển khai chờ review và kiểm thử trên database tích hợp, chưa phải nghiệm thu toàn luồng.

## Thay đổi SQL

08_sprint2_2_2_4_document_permissions.sql cập nhật 4 module trong transaction, không drop bảng/seed:

1. fn_visible_documents: thay quy tắc xem văn bản đi chưa phát hành bằng người tạo, CV_NV (văn thư mặc định), người được giao lượt duyệt đang chờ hoặc người được ủy quyền ký còn hiệu lực cho đúng lượt. Điều kiện phân loại/hạn chế và can_download của Đăng vẫn được áp tiếp; điều kiện này không cấp quyền vượt các hạn chế đó. Văn bản đã ISSUED giữ nhánh quyền xem hiện hữu. Bản CANCELLED không mặc nhiên mở cho toàn bộ lãnh đạo.
2. sp_decide_approval: giữ kiểm tra F15, chống tự duyệt và kiểm tra người được giao/ủy quyền. Đưa kiểm tra và thay đổi vào transaction có khóa trên lượt duyệt/văn bản; từ chối khi phiên bản trình không khớp current_version_no hoặc văn bản không còn PENDING_APPROVAL. Giữ tham số, thông báo và audit hiện có.
3. sp_assign_outgoing_number: chỉ CV_NV có quyền F16 được cấp số theo phương án nghiệm thu mặc định; khóa và kiểm trạng thái trong cùng transaction. Giữ request_key và cách sinh số/sổ của Đăng.
4. sp_issue_document: chỉ CV_NV có quyền F16 được phát hành theo phương án mặc định; khóa văn bản khi kiểm trạng thái và giữ thao tác cấp số/phát hành trong transaction. Giữ tham số và output của migration Đăng.

Đặc tả cho lãnh đạo phát hành chỉ khi có phân công VT cụ thể. Schema hiện chưa có mô hình phân công VT cho lãnh đạo, vì vậy mặc định đóng nhánh này; can_sign không được xem là phân công VT. Không tự tạo mô hình ủy quyền mới. Khi nhóm bổ sung phân công hợp lệ, phải cập nhật guard và kiểm thử.

Duyệt APPROVE hiện đưa trạng thái thành APPROVED theo procedure sẵn có; không coi là hoàn thành API ghi nhận ký điện tử SIGNED. Luồng ký/ghi nhận chữ ký và quyền tác nghiệp đó cần API 2.2.2 của Minh và quy tắc thẩm quyền đã thống nhất.

## Patch phụ thuộc Kiên

dependency-patches/after-kien-2.3.1.patch chỉ áp dụng sau khi nhánh API Kiên đã vào môi trường tích hợp:
- Bắt buộc JOIN fn_visible_documents cho hàng chờ/chi tiết thay vì LEFT JOIN và bỏ qua visibility với văn bản NORMAL.
- Chấp nhận TOP_URGENT theo migration Đăng.

Patch chỉ sửa approvalService.js, không chép backend của Kiên thay Sprint 1. Nếu git apply --check lỗi thì review khác biệt, không dùng --reject/ghi đè. Sau SQL overlay, xem lại số đếm chờ ký Sprint 1, lọc, chi tiết, thông báo dẫn tới văn bản và attachments.

## Thứ tự bàn giao

1. Giữ mốc Sprint 1 đã merge.
2. Người tích hợp review/backup và thử migration 05 của Đăng trên bản sao.
3. Review script 08 này (có thay đổi hành vi quyền, nhất là TP/PCT mặc định không còn được phát hành).
4. Chạy 08 thủ công bằng tài khoản quản trị trên bản sao tích hợp. Có thể chạy lại nhưng phải sau migration 05: chạy 05 sau 08 sẽ ghi đè các module và làm mất chính sách của 08.
5. Ghép API Kiên, review và áp dependency patch. API Minh phải gọi các procedure đã được bảo vệ, không tự UPDATE trực tiếp bảng để né guard.
6. Quyền EXECUTE cho procedure mới sử dụng phải được bổ sung vào baseline bởi người tích hợp; script 08 không cấp quyền rộng hoặc tự sửa user/role.
7. Chạy SQL test 09 chỉ trên database giả lập tên QLVHXH có seed và sổ năm hiện tại. Không chạy trên database làm việc. Mỗi ca rollback, nhưng identity counter có thể tăng; không coi là hoàn toàn không tác động metadata.

## Kiểm thử đã có và giới hạn

- Có 10 ca SQL tích hợp trong 09_tests_2_2_4_disposable_only.sql: xem văn bản chưa phát hành, người soạn, duyệt hợp lệ, sai vai trò, tự duyệt, sai phiên bản, lãnh đạo chưa có phân công VT, CV_NV phát hành, phát hành lặp, trả lại thiếu lý do.
- Chưa thực thi 08/09 trên SQL Server; chưa xác nhận biên dịch hoặc kết quả 10/10. Phải đọc kết quả thực tế, không ghi PASS dựa vào script có sẵn.
- Dependency patch đã kiểm tra áp dụng và chạy 29/29 test của nhánh API Kiên trên bản sao sau patch, dùng SQL giả lập; không đồng nghĩa đã kiểm thử SQL thật sau thay đổi visibility.
- Cần bổ sung ca ủy quyền PTP hết hạn/bị thu hồi, bí mật/hạn chế, cập nhật đồng thời, F16 bị thu hồi và hồi quy toàn bộ Sprint 1 khi tích hợp.
- API ký/ghi nhận chữ ký và phát hành của Minh chưa có trong đầu vào; ghi rõ phụ thuộc trong PR, không nhận là đã nghiệm thu các endpoint chưa tồn tại.

## Ranh giới với task khác

Không đổi cấu trúc frontend. Task 2.1.5 ở PR riêng. Khi ghép, tệp vẫn dựa vào fn_visible_documents mới; cần kiểm lại VIEW, download và quyền theo phiên bản. Việc mở rộng nhật ký ACCESS_DENIED trên mọi thao tác và thông báo sự kiện được rà ở 2.3.3, không sinh thông báo trùng từ backend nếu procedure đã thực hiện.
