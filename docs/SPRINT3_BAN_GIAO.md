# Sprint 3 – Điều hành, giao ban và Hỏi tình hình: bàn giao (task 3.5)

Ngày 10/12/2026. Nhánh `feat/sprint3-dieu-hanh`, tách từ `fix/sprint2-hoan-thien` (hoàn thiện Sprint 2, xem `docs/SPRINT2_HOAN_THIEN.md`). Cần merge nhánh Sprint 2 trước rồi mới merge nhánh này.

## 1. Chức năng đã làm theo WBS

| Task | Phụ trách (kế hoạch) | Nội dung bàn giao |
|---|---|---|
| 3.1 Theo dõi nhiệm vụ và cảnh báo quá hạn | Minh | Trang **Theo dõi nhiệm vụ**: số liệu theo lĩnh vực, theo người xử lý; bấm ô Quá hạn / Sắp hạn hoặc một dòng để lọc; lọc theo lĩnh vực, người xử lý, trạng thái, hạn, từ khóa. Lãnh đạo **giao việc**, **chuyển việc** (bắt buộc lý do, có thể đổi hạn), **hủy việc** (bắt buộc lý do) ngay trên trang chi tiết nhiệm vụ. PTP chỉ giao / chuyển trong mảng phụ trách; chỉ giao cho cấp dưới. Cảnh báo quá hạn / sắp hạn tự sinh vào Thông báo (chống trùng mỗi ngày). |
| 3.2 Tổng hợp giao ban và báo cáo theo lĩnh vực | Đăng | Trang **Tổng hợp giao ban**: chọn kỳ (tuần này / tháng này / tùy chọn) và lĩnh vực; 3 bảng (theo lĩnh vực có dòng TỔNG CỘNG, theo người xử lý, việc quá hạn / hoàn thành trễ). **Đối chiếu số liệu** tự động: mỗi nhiệm vụ thuộc đúng 1 cột, tổng = đúng hạn + trễ + đang làm + quá hạn, dòng tổng = cộng các lĩnh vực; lệch thì báo đỏ. **Xuất CSV** (mở bằng Excel, đúng tiếng Việt), **In**. Trưởng phòng **lưu báo cáo** (ảnh chụp số liệu tại thời điểm chốt) và **chốt**; xem lại báo cáo đã lưu. PCT, PTP chỉ xem; chuyên viên không thấy mục này. |
| 3.3 Lịch họp lãnh đạo và nhắc lịch | Lâm | Trang **Lịch họp lãnh đạo**: sắp diễn ra / đã qua. TP, PTP **lập và sửa lịch** (thời gian, địa điểm, chủ trì, thành phần + vai trò thư ký / khách mời, tài liệu là văn bản trong hệ thống, nhắc trước 15 phút … 1 ngày). Chặn **trùng giờ** của người chủ trì. Gửi thông báo mời / đổi lịch / hủy họp. Người được mời **xác nhận tham dự / báo vắng**; **nhắc lịch** gửi trước giờ họp, bỏ người báo vắng. Kết thúc họp có **kết luận**, hủy họp bắt buộc lý do. **Giao việc sau họp** gắn với cuộc họp. Chuyên viên chỉ thấy cuộc họp mình được mời (người khác mở link trả 404). |
| 3.4 Hỏi tình hình theo dữ liệu và quyền truy cập | Hoàng | Ô **Hỏi tình hình** ở trang Hôm nay trả lời thật: việc quá hạn / sắp hạn, việc của tôi, hồ sơ chờ ký, hồ sơ chờ xử lý, văn bản cần chỉ đạo, văn bản đến chưa vào sổ, tiến độ theo lĩnh vực, lịch họp 7 ngày tới, đề xuất gia hạn; hiểu được tên lĩnh vực ("Lĩnh vực Y tế có việc nào quá hạn?"), gõ không dấu cũng được. Mỗi câu trả lời nêu **phạm vi** (toàn phòng / của riêng bạn), **bộ lọc** và **thời điểm dữ liệu**; danh sách bấm được để mở chi tiết. Chỉ truy vấn qua đúng các hàm lọc quyền của hệ thống. Câu hỏi về luật, nghị định … được **từ chối, không suy đoán pháp lý**. Phân tích câu hỏi bằng quy tắc từ khóa, không dùng AI bên ngoài. |
| 3.5 Kiểm thử toàn hệ thống, demo, bàn giao | Hải, Hiếu | Bộ kiểm thử SQL, đơn vị, API thật, giao diện bằng trình duyệt (mục 3); kịch bản demo `docs/KICH_BAN_DEMO.md`; README cập nhật thứ tự chạy SQL. |

Các vấn đề tồn đọng đã xử lý cùng đợt:

- **LỖI-01** (thiếu trạng thái "Đang xử lý"): người được giao hồ sơ bấm **Bắt đầu xử lý** → **Hoàn thành xử lý** (xử lý chính bắt buộc ghi kết quả). Hết lượt chờ thì văn bản đến tự chuyển **Hoàn thành**, người giao nhận thông báo. Hồ sơ chờ xử lý hiện nhãn Chờ xử lý / Đang xử lý.
- **Khóa / mở sổ văn bản**: Văn thư, Trưởng phòng khóa sổ; chỉ Trưởng phòng mở lại; bắt buộc lý do; ghi nhật ký.
- Xóa 2 file nháp không dùng `frontend/src/js/services/incomingDocsPage.js`, `services/extensionsPage.js`.
- Thanh bên bỏ nhãn "S3", các mục Điều hành đều dùng được.

## 2. Cập nhật CSDL

CSDL mới: chạy 01 → 03, 05 migration, 05 quyền, 07, 08, 10, 12, **13**, **14** (xem README). CSDL đang dùng: chỉ chạy thêm `13_sprint3_dieu_hanh.sql` rồi `14_sprint3_app_permissions.sql` (sửa `@AppDatabaseUser`). File 13 không xóa dữ liệu, chạy lại được.

Thay đổi bảng: `document_handlings.started_at`, `result_note`; `meetings.cancel_reason`, `conclusion`; bảng mới `meeting_documents`. Thủ tục mới: `sp_reassign_task`, `sp_cancel_task`, `sp_list_briefing_reports`, `sp_get_briefing_report`, `sp_finalize_briefing_report`, `fn_visible_meetings`, `sp_save_meeting`, `sp_set_meeting_status`, `sp_respond_meeting`, `sp_generate_meeting_reminders`, `sp_update_handling_status`, `sp_set_book_status`. API: `docs/API_CONVENTION.md` mục 8.

## 3. Kết quả kiểm thử toàn hệ thống

Chạy trên SQL Server 2022, CSDL dựng mới theo README, backend dùng tài khoản SQL hạn chế `qlvhxh_app` (không phải `sa`), code lấy từ bản clone sạch của nhánh.

| Bộ kiểm thử | Phạm vi | Kết quả |
|---|---|---|
| `04_demo_queries_and_tests.sql` | Sprint 1 | 26 PASS, 0 FAIL |
| `06_sprint2_tests.sql` | 2.1.2 | 33 PASS, 0 FAIL |
| `09_...`, `11_...` | 2.2.4, 2.3.3 | 11 / 2 PASS, 0 FAIL |
| `15_tests_sprint3_disposable_only.sql` | Sprint 3: chuyển / hủy việc, đối chiếu giao ban, lưu / chốt báo cáo, lịch họp, quyền xem họp, nhắc lịch, trạng thái xử lý hồ sơ, khóa sổ | **20 / 20 PASS** |
| `npm test` (không cần CSDL) | Đăng nhập, hạn, Sprint 1, hồi quy Sprint 2, **Sprint 3: 14 mẫu câu Hỏi tình hình, đối chiếu, CSV, thời gian họp** | **79 / 79** |
| API thật `LIVE_API=1 LIVE_WRITE=1 LIVE_LOCK_TEST=1` | Sprint 1, 2 và **15 ca Sprint 3** (theo quyền từng vai trò) | **69 / 69** (2 ca cũ bỏ qua có chủ đích) |
| Giao diện, trình duyệt thật – hồi quy Sprint 2 | Văn bản đến / đi, sổ, chi tiết, tải tệp, phân quyền nút | **27 / 27** |
| Giao diện, trình duyệt thật – Sprint 3 | TP giao / chuyển việc; giao ban: đối chiếu, xuất CSV, lưu, chốt; lập lịch họp, giao việc sau họp; CV Y tế hỏi tình hình, câu hỏi pháp lý bị từ chối, xác nhận họp, Bắt đầu / Hoàn thành xử lý hồ sơ; Văn thư khóa sổ; PCT chỉ xem giao ban; CV không thấy mục giao ban | **27 / 27**, không lỗi JavaScript, không request lỗi ngoài dự kiến |
| `npm run build` frontend | | đạt |

Ảnh màn hình: `docs/test-evidence/sprint3-ui/`.

Lỗi phát hiện và sửa trong khi kiểm thử Sprint 3: bộ lọc `assignee_id` / `priority` của danh sách nhiệm vụ không có tác dụng (đã sửa, có ca API kiểm tra).

## 4. Giới hạn của bản demo (đúng như kế hoạch dòng 67)

- Ký duyệt bằng trạng thái, chưa có chữ ký số; chưa liên thông, OCR, gửi ra ngoài.
- Nhắc lịch và cảnh báo hạn được sinh khi có người mở Thông báo / Lịch họp (tối đa 1 lần / phút), chưa có tác vụ chạy nền định kỳ. Khi triển khai thật nên đặt SQL Agent job gọi `sp_generate_meeting_reminders` và `sp_generate_deadline_notifications`.
- Tài liệu họp là văn bản có sẵn trong hệ thống (gắn theo mã); chưa tải tệp riêng cho cuộc họp.
- Hỏi tình hình dùng quy tắc từ khóa: câu hỏi ngoài các mẫu ở mục 1 sẽ nhận gợi ý câu hỏi mẫu.
- Xuất báo cáo dạng CSV (Excel mở được) và in từ trình duyệt; chưa xuất Word / PDF theo mẫu.
