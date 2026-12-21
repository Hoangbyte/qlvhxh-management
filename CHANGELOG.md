# Changelog

Mọi thay đổi đáng chú ý của dự án QLVHXH được ghi ở đây.
Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/), đánh số phiên bản theo [Semantic Versioning](https://semver.org/lang/vi/).
Mã trong ngoặc vuông là mã WBS trong kế hoạch dự án; `#N` là số Pull Request trên GitHub.

## [Unreleased]

### Added
- Tài liệu thiết kế: UML (use case, class, sequence, activity, component, deployment), ERD theo nhóm bảng (`docs/design/`).
- Tài liệu kế hoạch: product vision, product backlog, sprint backlog, user stories (`docs/planning/`).

## [1.0.0] - 2026-12-18

Bản nộp cuối kỳ: hoàn thiện Sprint 2, Sprint 3 và các tính năng bổ sung.

### Added
- [3.1] Theo dõi nhiệm vụ: giao, chuyển, hủy việc; số liệu theo lĩnh vực, người xử lý, trạng thái, hạn; cảnh báo quá hạn (#21).
- [3.2] Tổng hợp giao ban theo lĩnh vực: xuất CSV, bản in, lưu và chốt báo cáo (#21).
- [3.3] Lịch họp lãnh đạo: lập lịch, mời thành phần, xác nhận tham dự, tài liệu họp, nhắc lịch, giao việc sau họp (#21).
- [3.4] Hỏi tình hình theo dữ liệu và quyền truy cập (phân tích câu hỏi theo luật, từ chối câu hỏi ngoài phạm vi) (#21).
- [2.1.4][2.2.3] Giao diện văn bản đến, sổ tra cứu, văn bản đi, chi tiết văn bản gọi API thật; API `GET /api/documents/lookups` (#20).
- Trạng thái xử lý hồ sơ "Đang xử lý" (LỖI-01) và khóa/mở sổ văn bản (#21).
- [1.2.1] Chế độ trình diễn: chọn nhanh vai trò mẫu ở trang đăng nhập khi `DEMO_MODE=1`.
- Vòng đời nhiệm vụ: nhận việc, trả lại việc giao sai, nộp kết quả kèm minh chứng, đánh giá Đạt/Chưa đạt, lý do chậm, việc con.
- Quản trị hệ thống: tài khoản, mật khẩu tạm và bắt buộc đổi mật khẩu, tra cứu nhật ký, khôi phục dữ liệu mẫu.
- Soạn thảo văn bản theo mẫu Nghị định 30/2020: 7 mẫu, 44 quy tắc kiểm tra thể thức (không dùng AI), xuất `.docx`.
- Gửi văn bản xuống cấp dưới (để biết / xử lý / giao việc) từ trang soạn thảo và chi tiết văn bản.
- CSDL: file `13`–`19` (Sprint 3, bổ sung, quyền SQL, dữ liệu mẫu, kiểm thử).
- Tài liệu: `docs/SPRINT3_BAN_GIAO.md`, `docs/KICH_BAN_DEMO.md`, `docs/BO_SUNG_TINH_NANG.md`, `docs/ARCHITECTURE.md`, `docs/SPRINT_REVIEW.md`.
- Quy trình: CI GitHub Actions, mẫu Pull Request và Issue, `.mailmap`, `CHANGELOG.md`, quy ước Git mới.

### Changed
- [2.1.3] API văn bản đến gọi thủ tục `sp_receive_incoming`, `sp_update_incoming`, `sp_verify_incoming`, `sp_register_incoming` (#20).
- Đặc tả `DAC_TA_VAN_BAN_VA_PHAN_QUYEN.md` chuyển vào `docs/`.

### Fixed
- [1.2.1] LỖI-02/03/04/05: khóa tài khoản nguyên tử khi đăng nhập song song, chống dò tên qua thời gian phản hồi, không ghi tên gõ sai vào nhật ký, đặt lại bộ đếm sai (#20).
- LỖI-09: văn bản ngoài quyền trả 404 theo đặc tả §1.3 (#20).

### Removed
- Dữ liệu giả lập `docMockService` ở frontend (thay bằng API thật) (#20).

## [0.2.0] - 2026-12-02

Sprint 2 – Văn bản đến/đi, trình ký, phân quyền.

### Added
- [2.1.2] CSDL sổ văn bản theo năm, cấp số, tệp đính kèm, văn bản mật, lịch sử trạng thái (#17).
- [2.1.3] API văn bản đến, vào sổ, tra cứu (#13).
- [2.1.5] API tệp đính kèm có phân quyền và lịch sử (#10, #17).
- [2.2.2] API dự thảo, phiên bản và văn bản đi (#14, #17).
- [2.2.4] Quyền duyệt và phát hành văn bản (#11).
- [2.3.1] API văn bản cần chỉ đạo, hồ sơ chờ ký và gia hạn (#8).
- [2.3.3] Thông báo theo sự kiện và nhật ký (#12).
- [1.5.1][2.4.1] Kiểm thử API thật Sprint 1, 2 (#16).
- Giao diện Sprint 2 (#17).

### Fixed
- [2.4.2] Lỗi tích hợp và kiểm thử hồi quy Sprint 2 (#15).
- LỖI-08: thiếu quyền SQL cho API Sprint 2 (file `12_sprint2_app_permissions.sql`) (#17).
- Lỗi `GO` trong chuỗi động ở file 10; lỗi `OUTPUT` khi bảng `documents` có trigger (#17).

## [0.1.0] - 2026-11-30

Sprint 1 – Nền tảng, đăng nhập, Hôm nay, nhiệm vụ.

### Added
- [1.1.5] Cấu trúc repo, CSDL, README, quy ước API và Git; bộ khung backend Express và frontend Vite (#1, #2).
- [1.2.1] API đăng nhập, đăng xuất và phiên (#3).
- [1.2.3] Phân quyền theo vai trò và kiểm thử phân quyền nhiệm vụ (#6).
- [1.4.2] Xử lý quá hạn, sắp hạn và ngày làm việc (#4, #5).
- [1.4.5] Tích hợp giao diện với API đăng nhập và nhiệm vụ; hoàn thiện Sprint 1 (#7, #9).
- [2.1.1] Đặc tả văn bản và phân quyền `DAC_TA_VAN_BAN_VA_PHAN_QUYEN.md` (chuẩn bị cho Sprint 2, đưa lên ngày 28/11).

[Unreleased]: https://github.com/Hoangbyte/qlvhxh-management/compare/v1.0.0...develop
[1.0.0]: https://github.com/Hoangbyte/qlvhxh-management/compare/v0.2.0...v1.0.0
[0.2.0]: https://github.com/Hoangbyte/qlvhxh-management/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Hoangbyte/qlvhxh-management/releases/tag/v0.1.0
