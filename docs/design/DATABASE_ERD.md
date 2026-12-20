# ERD khái niệm — Quản lý Phòng Văn hóa – Xã hội

Sáu sơ đồ dưới đây dùng ký pháp Chen để mô tả dữ liệu nghiệp vụ của QLVHXH. Hình chữ nhật là **thực thể**, hình thoi là **quan hệ**, hình elip là **thuộc tính**. Thuộc tính nhận diện được gạch dưới. Ký hiệu **1** và **N** ở hai đầu quan hệ thể hiện số lượng tối đa.

## 1. Tài khoản và phân quyền

![ERD Chen về người dùng, vai trò, phiên và chức năng](erd/01-tai-khoan.svg)

Người dùng có thể được cấp nhiều vai trò. Mỗi phiên chạy với một vai trò đã được cấp. Một vai trò có thể cho phép thực hiện nhiều chức năng. Điều kiện ủy quyền được xét theo người cấp, người nhận, thời hạn và phạm vi quyền.

## 2. Văn bản và sổ văn bản

![ERD Chen về văn bản, sổ, loại văn bản, phiên bản và nội dung dự thảo](erd/02-van-ban.svg)

Mỗi văn bản thuộc một loại và có chiều đến hoặc đi. Văn bản có thể chưa vào sổ. Văn bản đi có thể có một nội dung dự thảo hiện tại và nhiều phiên bản trong lịch sử.

## 3. Xử lý văn bản và tệp

![ERD Chen về văn bản, lượt xử lý, lượt trình ký, phiên bản và tệp đính kèm](erd/03-xu-ly-van-ban.svg)

Một văn bản có thể có nhiều lượt xử lý và nhiều lượt trình ký. Mỗi lượt trình ký xét một phiên bản cụ thể. Hình này mô tả tệp thuộc văn bản. Hệ thống cũng hỗ trợ tệp thuộc nhiệm vụ hoặc cuộc họp.

## 4. Nhiệm vụ và gia hạn

![ERD Chen về nhiệm vụ, người được giao, cập nhật tiến độ, gia hạn và kết quả](erd/04-nhiem-vu.svg)

Mỗi nhiệm vụ có một người giao và một người xử lý chính. Sơ đồ nối **Người dùng** với **Nhiệm vụ** qua quan hệ người được giao. Nhiệm vụ có thể có nhiều cập nhật, đề xuất gia hạn và lần nộp kết quả trong lịch sử.

## 5. Lịch họp và giao ban

![ERD Chen về cuộc họp, người tham dự, tài liệu họp và báo cáo giao ban](erd/05-lich-hop-giao-ban.svg)

Người dùng có thể tham dự nhiều cuộc họp. Một văn bản có thể được sử dụng làm tài liệu cho nhiều cuộc họp. Báo cáo giao ban do người có quyền lập và gồm các dòng số liệu theo phạm vi báo cáo.

## 6. Thông báo và nhật ký thao tác

![ERD Chen về người dùng, thông báo, nhật ký thao tác và vai trò](erd/06-thong-bao-kiem-toan.svg)

Mỗi thông báo được gửi cho một người nhận. Nhật ký lưu hành động và thời điểm, đồng thời gắn người thao tác và vai trò khi có ngữ cảnh xác thực.

## Tài liệu đối chiếu

- [Schema nền](../../database/01_schema.sql) và [migration văn bản](../../database/05_sprint2_migration_van_ban.sql).
- [Migration điều hành](../../database/13_sprint3_dieu_hanh.sql) và [migration tính năng bổ sung](../../database/16_bo_sung_tinh_nang.sql).
- [Class Diagram](UML/CLASS_DIAGRAM.md) và [kiến trúc hệ thống](../ARCHITECTURE.md).

