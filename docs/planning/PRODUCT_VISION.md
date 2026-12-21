# Product Vision — Quản lý Phòng Văn hóa – Xã hội

Website giúp Phòng Văn hóa – Xã hội thuộc UBND cấp xã, phường theo dõi nhiệm vụ, xử lý văn bản và điều hành công việc theo vai trò. Chuyên viên mở trang **Hôm nay** để biết việc cần xử lý và hạn chót. Lãnh đạo dùng cùng dữ liệu để phân công, quyết định và đối chiếu số liệu giao ban.

## Người dùng và nhu cầu

| Người dùng | Nhu cầu chính |
|---|---|
| Phó Chủ tịch phụ trách | Xem số liệu trong phạm vi phụ trách, chỉ đạo xử lý và quyết định các hồ sơ thuộc thẩm quyền. |
| Trưởng phòng | Giao và theo dõi nhiệm vụ, duyệt hồ sơ, tổ chức họp, tổng hợp và chốt báo cáo giao ban. |
| Phó Trưởng phòng | Điều phối công việc trong lĩnh vực được giao, quản lý lịch họp và thực hiện các thao tác ký duyệt khi có ủy quyền hợp lệ. |
| Sáu vai trò chuyên viên | Xem việc và hồ sơ trong phạm vi được cấp, cập nhật tiến độ, xử lý văn bản và xin gia hạn khi cần. Các lĩnh vực gồm Nội vụ, Y tế, Giáo dục, Văn hóa – Xã hội, Khoa học và Công nghệ, Dân tộc – Tôn giáo. CV Nội vụ thực hiện nghiệp vụ Văn thư theo quyền. |

## Phạm vi qua ba sprint

| Sprint | Giá trị cần bàn giao |
|---|---|
| 1 | Xác thực và đổi vai trò. Tổng quan Hôm nay, thông báo, Việc của tôi, hồ sơ chờ xử lý và hàng chờ ký. |
| 2 | Tiếp nhận, vào sổ và tra cứu văn bản. Soạn thảo, quản lý phiên bản, trình ký, phát hành, chỉ đạo, gia hạn và ghi nhật ký. |
| 3 | Theo dõi và phân công nhiệm vụ, tổng hợp giao ban, quản lý lịch họp và tra cứu nhanh bằng Hỏi tình hình. Kiểm thử xuyên suốt và bàn giao bản demo. |

## Tiêu chí nghiệm thu sản phẩm

- Từng vai trò thấy đúng dữ liệu và thao tác được cấp. Backend kiểm tra quyền cả khi người dùng truy cập trực tiếp qua API.
- Các thẻ Hôm nay và số liệu giao ban đối chiếu được với danh sách chi tiết trong cùng phạm vi và kỳ dữ liệu.
- Nhiệm vụ và văn bản lưu được người thực hiện, thời điểm, hạn xử lý và lịch sử thay đổi.
- Hỏi tình hình trả lời từ dữ liệu người dùng được phép xem, kèm phạm vi, bộ lọc và thời điểm dữ liệu.
- Nhóm có thể dựng môi trường demo từ hướng dẫn, chạy kịch bản nghiệp vụ và đối chiếu kết quả kiểm thử.

## Phạm vi bản demo

Quy trình ký duyệt được thể hiện bằng trạng thái nghiệp vụ. Chữ ký số, liên thông văn bản, OCR và gửi văn bản ra hệ thống ngoài nằm ngoài phạm vi bản demo. Hỏi tình hình tập trung vào các mẫu truy vấn nghiệp vụ của phòng. [Phạm vi Sprint 3](../SPRINT3_BAN_GIAO.md)

Các chức năng phát triển sau Sprint 3 được ghi trong tài liệu bổ sung. [Bổ sung tính năng](../BO_SUNG_TINH_NANG.md)

## Tài liệu liên quan

- [Product Backlog](product-backlog.md)
- [Sprint Backlog](sprint-backlog.md)
- [Đặc tả văn bản và phân quyền](../DAC_TA_VAN_BAN_VA_PHAN_QUYEN.md)
- [Kịch bản demo](../KICH_BAN_DEMO.md)
