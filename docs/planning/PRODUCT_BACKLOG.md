# Product Backlog — Quản lý Phòng Văn hóa – Xã hội

29 mục Product Backlog tương ứng với 29 User Stories trong hồ sơ dự án. Các mục được xếp theo sprint dự kiến và mã truy vết. Cột **Ưu tiên** thể hiện thứ tự xử lý trong từng sprint. Mã `AC-xx` đối chiếu với tiêu chí chấp nhận trong hồ sơ User Stories.

## Sprint 1 · Công việc cá nhân và phân quyền

| ID / User Story | WBS | Ưu tiên | Vai trò | Đầu mục | Tiêu chí chấp nhận |
|---|---|---|---|---|---|
| PBI-01 / US-01 | 1.2.1 | Cao | Người dùng nội bộ | Đăng nhập và đăng xuất | **AC-01** Thông tin đúng tạo phiên hợp lệ. Đăng xuất hoặc hết phiên yêu cầu xác thực lại. |
| PBI-02 / US-02 | 1.2.2 | Trung bình | Người trình diễn | Chọn nhanh tài khoản mẫu | **AC-02** Chế độ demo hiển thị chín vai trò. Tắt chế độ demo thì ẩn điều khiển và chặn API demo. |
| PBI-03 / US-03 | 1.2.3 | Cao | Người dùng có nhiều vai trò | Đổi vai trò trong phiên | **AC-03** Chỉ đổi sang vai trò đã được cấp. Menu và dữ liệu tải lại theo vai trò mới. |
| PBI-04 / US-04 | 1.3.2 | Cao | Lãnh đạo, chuyên viên | Xem tổng quan Hôm nay | **AC-04** Số liệu trên thẻ khớp danh sách và phạm vi của tài khoản hiện hành. |
| PBI-05 / US-05 | 1.3.2 | Trung bình | Người nhận thông báo | Đọc thông báo và mở nội dung liên quan | **AC-05** Số chưa đọc cập nhật sau khi đánh dấu. Đường dẫn mở đúng đối tượng trong quyền. |
| PBI-06 / US-06 | 1.4.1–1.4.5 | Cao | Người được giao việc | Xem và cập nhật Việc của tôi | **AC-06** Lọc được việc cá nhân, cập nhật đúng quyền. Việc hoàn thành hết cảnh báo quá hạn. |
| PBI-07 / US-07 | 1.4.1–1.4.5 | Cao | Người xử lý hồ sơ | Xem và cập nhật hồ sơ chờ xử lý | **AC-07** Mở được chi tiết và tệp theo quyền. Theo dõi được Chờ xử lý, Đang xử lý và Đã xử lý. Bản tích hợp bổ sung trạng thái xử lý ở Sprint 3. |
| PBI-08 / US-08 | 1.3.1–1.3.3 | Cao | Lãnh đạo có thẩm quyền | Xem hàng chờ ký trên Hôm nay | **AC-08** Người có thẩm quyền thấy hồ sơ trong phạm vi. Phó Trưởng phòng chỉ có quyền khi ủy quyền hợp lệ. |
| PBI-09 / US-09 | 1.3.3 | Trung bình | Người dùng nội bộ | Xem ô Hỏi tình hình và câu hỏi mẫu | **AC-09** Chọn được câu hỏi mẫu phù hợp vai trò. Tra cứu dữ liệu thuộc PBI-28. |

## Sprint 2 · Văn bản và phê duyệt

| ID / User Story | WBS | Ưu tiên | Vai trò | Đầu mục | Tiêu chí chấp nhận |
|---|---|---|---|---|---|
| PBI-10 / US-10 | 2.1.1–2.1.4 | Cao | Văn thư | Tiếp nhận và vào sổ văn bản đến | **AC-10** Kiểm tra thông tin bắt buộc, cấp số đến duy nhất và ghi người thực hiện. |
| PBI-11 / US-11 | 2.1.3–2.1.4 | Cao | Người có quyền tra cứu | Tra cứu văn bản đến và đi | **AC-11** Lọc kết hợp theo số, trích yếu, ngày, lĩnh vực và trạng thái. Danh sách phân trang và lọc đúng quyền. |
| PBI-12 / US-12 | 2.1.5 | Cao | Người có quyền với văn bản | Quản lý tệp đính kèm | **AC-12** Kiểm tra loại và kích thước tệp. Quyền tải và nhật ký phù hợp với mức độ mật của văn bản. |
| PBI-13 / US-13 | 2.3.1 | Cao | Lãnh đạo | Chỉ đạo và chuyển văn bản | **AC-13** Chọn người nhận đúng phạm vi, nhập ý kiến và lưu lịch sử chỉ đạo. |
| PBI-14 / US-14 | 2.2.1–2.2.3 | Cao | Người soạn thảo | Tạo và sửa dự thảo | **AC-14** Dự thảo có lịch sử phiên bản và tệp gắn đúng phiên bản. |
| PBI-15 / US-15 | 2.2.1–2.2.3 | Cao | Người soạn thảo | Trình dự thảo | **AC-15** Lượt trình gắn phiên bản hiện hành và xuất hiện trong hàng chờ của người duyệt đúng quyền. |
| PBI-16 / US-16 | 2.2.4, 2.3.1 | Cao | Lãnh đạo có thẩm quyền | Duyệt, trả lại hoặc chuyển tiếp | **AC-16** Trả lại cần lý do. Chuyển tiếp tạo lượt mới. Mỗi lượt chỉ nhận một quyết định hợp lệ. |
| PBI-17 / US-17 | 2.2.4 | Cao | Văn thư có quyền phát hành | Cấp số và phát hành văn bản đi | **AC-17** Văn bản đã duyệt được cấp số theo sổ. Lưu nơi nhận và nhật ký phát hành. |
| PBI-18 / US-18 | 2.3.2 | Cao | Người được giao việc | Đề xuất xin gia hạn | **AC-18** Cần lý do và hạn mới sau hạn hiện tại. Một nhiệm vụ chỉ có một đề xuất đang chờ. |
| PBI-19 / US-19 | 2.3.2 | Cao | Lãnh đạo có thẩm quyền | Quyết định đề xuất gia hạn | **AC-19** Đồng ý cập nhật hạn. Từ chối cần lý do và giữ hạn hiện tại. Người đề xuất nhận thông báo. |
| PBI-20 / US-20 | 2.2.4, 2.3.1 | Cao | Trưởng phòng | Quản lý ủy quyền ký duyệt | **AC-20** Kiểm tra thời hạn và phạm vi ủy quyền khi duyệt thay. Hết hạn hoặc tắt thì chặn thao tác. |
| PBI-21 / US-21 | 2.3.3–2.3.4 | Cao | Người có quyền xem nhật ký | Tra nhật ký thao tác | **AC-21** Hiển thị người thực hiện, thời điểm và hành động theo quyền. |
| PBI-22 / US-22 | 2.3.3–2.4.3 | Trung bình | Người xử lý văn bản và nhiệm vụ | Nhận thông báo theo sự kiện | **AC-22** Sự kiện gửi đúng người. Cảnh báo hạn chạy lại cùng ngày giữ một bản và liên kết mở đúng nghiệp vụ. |

## Sprint 3 · Điều hành và bàn giao

| ID / User Story | WBS | Ưu tiên | Vai trò | Đầu mục | Tiêu chí chấp nhận |
|---|---|---|---|---|---|
| PBI-23 / US-23 | 3.1 | Cao | Lãnh đạo | Giao hoặc chuyển nhiệm vụ | **AC-23** Giao đúng người trong phạm vi quyền. Lưu người giao, người xử lý và hạn. |
| PBI-24 / US-24 | 3.1 | Cao | Lãnh đạo, chuyên viên | Theo dõi tiến độ và cảnh báo | **AC-24** Lọc được theo lĩnh vực, người xử lý, trạng thái và hạn. Thẻ cảnh báo khớp danh sách được phép xem. |
| PBI-25 / US-25 | 3.2 | Cao | Lãnh đạo | Tổng hợp và xuất báo cáo giao ban | **AC-25** Báo cáo có kỳ, lĩnh vực và thời điểm dữ liệu. Tổng số đối chiếu được. Có thể xuất CSV hoặc in. |
| PBI-26 / US-26 | 3.3 | Cao | Lãnh đạo | Tạo và quản lý lịch họp | **AC-26** Lập và sửa thời gian, thành phần và tài liệu theo quyền. Người tham dự nhận thông báo cập nhật và nhắc họp. |
| PBI-27 / US-27 | 3.3 | Trung bình | Người được mời họp | Xem lịch và công việc sau họp | **AC-27** Người tham dự thấy lịch liên quan và mở được nhiệm vụ gắn với cuộc họp khi có quyền. |
| PBI-28 / US-28 | 3.4 | Cao | Người dùng nội bộ | Hỏi tình hình từ dữ liệu hệ thống | **AC-28** Trả lời theo quyền kèm phạm vi, bộ lọc và thời điểm dữ liệu. Câu ngoài phạm vi nhận hướng dẫn phù hợp. |
| PBI-29 / US-29 | 3.5 | Cao | Nhóm nghiệm thu | Kiểm thử và bàn giao tích hợp | **AC-29** Dựng được môi trường demo, nạp dữ liệu mẫu và chạy ca nghiệp vụ liên phân hệ, kiểm tra cả trường hợp đúng và sai quyền. |

## Tài liệu liên quan

- [Product Vision](product-vision.md) và [Sprint Backlog](sprint-backlog.md)
- [Kết quả hoàn thiện Sprint 2](../SPRINT2_HOAN_THIEN.md) và [bàn giao Sprint 3](../SPRINT3_BAN_GIAO.md)
- [Phạm vi bổ sung sau Sprint 3](../BO_SUNG_TINH_NANG.md)
