# User Stories — Quản lý Phòng Văn hóa – Xã hội

29 User Stories được nhóm theo ba sprint. Mỗi mục ghi vai trò, nhu cầu, giá trị, tiêu chí chấp nhận và mã truy vết về kế hoạch.

[Product Backlog](product-backlog.md) · [Sprint Backlog](sprint-backlog.md) · [Product Vision](product-vision.md)

## Sprint 1 · Công việc cá nhân và phân quyền

### US-01 · Đăng nhập và đăng xuất

Là người dùng nội bộ, tôi muốn đăng nhập và đăng xuất để truy cập đúng chức năng của mình và kết thúc phiên sau khi làm việc.

PBI-01 · WBS 1.2.1 · Ưu tiên Cao

- **AC-01** Thông tin đúng tạo phiên hợp lệ. Đăng xuất hoặc hết phiên yêu cầu xác thực lại.

### US-02 · Chọn nhanh tài khoản mẫu

Là người trình diễn, tôi muốn chọn nhanh tài khoản mẫu để trình diễn và kiểm tra giao diện của từng vai trò.

PBI-02 · WBS 1.2.2 · Ưu tiên Trung bình

- **AC-02** Chế độ demo hiển thị chín vai trò. Tắt chế độ demo thì ẩn điều khiển và chặn API demo.

### US-03 · Đổi vai trò trong phiên

Là người dùng có nhiều vai trò, tôi muốn đổi vai trò trong phiên để xử lý công việc ở đúng phạm vi trách nhiệm.

PBI-03 · WBS 1.2.3 · Ưu tiên Cao

- **AC-03** Chỉ đổi sang vai trò đã được cấp. Menu và dữ liệu tải lại theo vai trò mới.

### US-04 · Xem tổng quan Hôm nay

Là lãnh đạo hoặc chuyên viên, tôi muốn xem tổng quan Hôm nay để biết việc nào cần ưu tiên và hồ sơ nào đang chờ.

PBI-04 · WBS 1.3.2 · Ưu tiên Cao

- **AC-04** Số liệu trên thẻ khớp danh sách và phạm vi của tài khoản hiện hành.

### US-05 · Đọc thông báo và mở nội dung liên quan

Là người nhận thông báo, tôi muốn đọc thông báo và mở nội dung liên quan để mở nhanh nhiệm vụ hoặc hồ sơ cần xử lý.

PBI-05 · WBS 1.3.2 · Ưu tiên Trung bình

- **AC-05** Số chưa đọc cập nhật sau khi đánh dấu. Đường dẫn mở đúng đối tượng trong quyền.

### US-06 · Xem và cập nhật Việc của tôi

Là người được giao việc, tôi muốn xem và cập nhật Việc của tôi để theo dõi hạn và cập nhật tiến độ công việc được giao.

PBI-06 · WBS 1.4.1–1.4.5 · Ưu tiên Cao

- **AC-06** Lọc được việc cá nhân, cập nhật đúng quyền. Việc hoàn thành hết cảnh báo quá hạn.

### US-07 · Xem và cập nhật hồ sơ chờ xử lý

Là người xử lý hồ sơ, tôi muốn xem và cập nhật hồ sơ chờ xử lý để biết hồ sơ nào cần xử lý và ghi nhận kết quả của mình.

PBI-07 · WBS 1.4.1–1.4.5 · Ưu tiên Cao

- **AC-07** Mở được chi tiết và tệp theo quyền. Theo dõi được Chờ xử lý, Đang xử lý và Đã xử lý. Bản tích hợp bổ sung trạng thái xử lý ở Sprint 3.

### US-08 · Xem hàng chờ ký trên Hôm nay

Là lãnh đạo có thẩm quyền, tôi muốn xem hàng chờ ký trên Hôm nay để nhận biết hồ sơ đang cần quyết định.

PBI-08 · WBS 1.3.1–1.3.3 · Ưu tiên Cao

- **AC-08** Người có thẩm quyền thấy hồ sơ trong phạm vi. Phó Trưởng phòng chỉ có quyền khi ủy quyền hợp lệ.

### US-09 · Xem ô Hỏi tình hình và câu hỏi mẫu

Là người dùng nội bộ, tôi muốn xem ô Hỏi tình hình và câu hỏi mẫu để bắt đầu tra cứu bằng một câu hỏi phù hợp với vai trò.

PBI-09 · WBS 1.3.3 · Ưu tiên Trung bình

- **AC-09** Chọn được câu hỏi mẫu phù hợp vai trò. Tra cứu dữ liệu thuộc PBI-28.

## Sprint 2 · Văn bản và phê duyệt

### US-10 · Tiếp nhận và vào sổ văn bản đến

Là văn thư, tôi muốn tiếp nhận và vào sổ văn bản đến để quản lý số đến và truy vết được việc tiếp nhận.

PBI-10 · WBS 2.1.1–2.1.4 · Ưu tiên Cao

- **AC-10** Kiểm tra thông tin bắt buộc, cấp số đến duy nhất và ghi người thực hiện.

### US-11 · Tra cứu văn bản đến và đi

Là người có quyền tra cứu, tôi muốn tra cứu văn bản đến và đi để tìm lại văn bản cần xử lý hoặc đối chiếu.

PBI-11 · WBS 2.1.3–2.1.4 · Ưu tiên Cao

- **AC-11** Lọc kết hợp theo số, trích yếu, ngày, lĩnh vực và trạng thái. Danh sách phân trang và lọc đúng quyền.

### US-12 · Quản lý tệp đính kèm

Là người có quyền với văn bản, tôi muốn quản lý tệp đính kèm để trao đổi tài liệu đúng mức độ bảo mật và phạm vi được cấp.

PBI-12 · WBS 2.1.5 · Ưu tiên Cao

- **AC-12** Kiểm tra loại và kích thước tệp. Quyền tải và nhật ký phù hợp với mức độ mật của văn bản.

### US-13 · Chỉ đạo và chuyển văn bản

Là lãnh đạo, tôi muốn chỉ đạo và chuyển văn bản để giao văn bản cho đúng người và theo dõi ý kiến chỉ đạo.

PBI-13 · WBS 2.3.1 · Ưu tiên Cao

- **AC-13** Chọn người nhận đúng phạm vi, nhập ý kiến và lưu lịch sử chỉ đạo.

### US-14 · Tạo và sửa dự thảo

Là người soạn thảo, tôi muốn tạo và sửa dự thảo để theo dõi nội dung và tài liệu đính kèm qua các lần sửa.

PBI-14 · WBS 2.2.1–2.2.3 · Ưu tiên Cao

- **AC-14** Dự thảo có lịch sử phiên bản và tệp gắn đúng phiên bản.

### US-15 · Trình dự thảo

Là người soạn thảo, tôi muốn trình dự thảo để đưa đúng bản dự thảo đến người có thẩm quyền.

PBI-15 · WBS 2.2.1–2.2.3 · Ưu tiên Cao

- **AC-15** Lượt trình gắn phiên bản hiện hành và xuất hiện trong hàng chờ của người duyệt đúng quyền.

### US-16 · Duyệt, trả lại hoặc chuyển tiếp

Là lãnh đạo có thẩm quyền, tôi muốn duyệt, trả lại hoặc chuyển tiếp để ra quyết định và lưu rõ cách xử lý từng lượt trình.

PBI-16 · WBS 2.2.4, 2.3.1 · Ưu tiên Cao

- **AC-16** Trả lại cần lý do. Chuyển tiếp tạo lượt mới. Mỗi lượt chỉ nhận một quyết định hợp lệ.

### US-17 · Cấp số và phát hành văn bản đi

Là văn thư có quyền phát hành, tôi muốn cấp số và phát hành văn bản đi để hoàn tất văn bản đi và tra cứu được số phát hành.

PBI-17 · WBS 2.2.4 · Ưu tiên Cao

- **AC-17** Văn bản đã duyệt được cấp số theo sổ. Lưu nơi nhận và nhật ký phát hành.

### US-18 · Đề xuất xin gia hạn

Là người được giao việc, tôi muốn đề xuất xin gia hạn để đề nghị điều chỉnh thời hạn khi có lý do.

PBI-18 · WBS 2.3.2 · Ưu tiên Cao

- **AC-18** Cần lý do và hạn mới sau hạn hiện tại. Một nhiệm vụ chỉ có một đề xuất đang chờ.

### US-19 · Quyết định đề xuất gia hạn

Là lãnh đạo có thẩm quyền, tôi muốn quyết định đề xuất gia hạn để kiểm soát thay đổi hạn và thông báo kết quả cho người đề xuất.

PBI-19 · WBS 2.3.2 · Ưu tiên Cao

- **AC-19** Đồng ý cập nhật hạn. Từ chối cần lý do và giữ hạn hiện tại. Người đề xuất nhận thông báo.

### US-20 · Quản lý ủy quyền ký duyệt

Là trưởng phòng, tôi muốn quản lý ủy quyền ký duyệt để duy trì quy trình ký duyệt khi cần người xử lý thay.

PBI-20 · WBS 2.2.4, 2.3.1 · Ưu tiên Cao

- **AC-20** Kiểm tra thời hạn và phạm vi ủy quyền khi duyệt thay. Hết hạn hoặc tắt thì chặn thao tác.

### US-21 · Tra nhật ký thao tác

Là người có quyền xem nhật ký, tôi muốn tra nhật ký thao tác để biết ai đã thực hiện thao tác và vào lúc nào.

PBI-21 · WBS 2.3.3–2.3.4 · Ưu tiên Cao

- **AC-21** Hiển thị người thực hiện, thời điểm và hành động theo quyền.

### US-22 · Nhận thông báo theo sự kiện

Là người xử lý văn bản và nhiệm vụ, tôi muốn nhận thông báo theo sự kiện để nắm được diễn biến mới của nhiệm vụ, văn bản và hồ sơ.

PBI-22 · WBS 2.3.3–2.4.3 · Ưu tiên Trung bình

- **AC-22** Sự kiện gửi đúng người. Cảnh báo hạn chạy lại cùng ngày giữ một bản và liên kết mở đúng nghiệp vụ.

## Sprint 3 · Điều hành và bàn giao

### US-23 · Giao hoặc chuyển nhiệm vụ

Là lãnh đạo, tôi muốn giao hoặc chuyển nhiệm vụ để phân công đúng người, phạm vi và thời hạn.

PBI-23 · WBS 3.1 · Ưu tiên Cao

- **AC-23** Giao đúng người trong phạm vi quyền. Lưu người giao, người xử lý và hạn.

### US-24 · Theo dõi tiến độ và cảnh báo

Là lãnh đạo hoặc chuyên viên, tôi muốn theo dõi tiến độ và cảnh báo để phát hiện sớm nhiệm vụ sắp hạn hoặc quá hạn.

PBI-24 · WBS 3.1 · Ưu tiên Cao

- **AC-24** Lọc được theo lĩnh vực, người xử lý, trạng thái và hạn. Thẻ cảnh báo khớp danh sách được phép xem.

### US-25 · Tổng hợp và xuất báo cáo giao ban

Là lãnh đạo, tôi muốn tổng hợp và xuất báo cáo giao ban để đối chiếu số liệu và chuẩn bị nội dung cho buổi giao ban.

PBI-25 · WBS 3.2 · Ưu tiên Cao

- **AC-25** Báo cáo có kỳ, lĩnh vực và thời điểm dữ liệu. Tổng số đối chiếu được. Có thể xuất CSV hoặc in.

### US-26 · Tạo và quản lý lịch họp

Là lãnh đạo, tôi muốn tạo và quản lý lịch họp để thông báo cho đúng người và giúp họ chuẩn bị trước cuộc họp.

PBI-26 · WBS 3.3 · Ưu tiên Cao

- **AC-26** Lập và sửa thời gian, thành phần và tài liệu theo quyền. Người tham dự nhận thông báo cập nhật và nhắc họp.

### US-27 · Xem lịch và công việc sau họp

Là người được mời họp, tôi muốn xem lịch và công việc sau họp để xem lịch liên quan và theo dõi công việc sau cuộc họp.

PBI-27 · WBS 3.3 · Ưu tiên Trung bình

- **AC-27** Người tham dự thấy lịch liên quan và mở được nhiệm vụ gắn với cuộc họp khi có quyền.

### US-28 · Hỏi tình hình từ dữ liệu hệ thống

Là người dùng nội bộ, tôi muốn hỏi tình hình từ dữ liệu hệ thống để tra cứu nhanh tiến độ, hồ sơ và hạn xử lý trong phạm vi của mình.

PBI-28 · WBS 3.4 · Ưu tiên Cao

- **AC-28** Trả lời theo quyền kèm phạm vi, bộ lọc và thời điểm dữ liệu. Câu ngoài phạm vi nhận hướng dẫn phù hợp.

### US-29 · Kiểm thử và bàn giao tích hợp

Là nhóm nghiệm thu, tôi muốn kiểm thử và bàn giao tích hợp để xác nhận hệ thống và hồ sơ bàn giao đủ để dựng và trình diễn.

PBI-29 · WBS 3.5 · Ưu tiên Cao

- **AC-29** Dựng được môi trường demo, nạp dữ liệu mẫu và chạy ca nghiệp vụ liên phân hệ, kiểm tra cả trường hợp đúng và sai quyền.
