# Kịch bản demo QLVHXH (khoảng 15 phút)

Chuẩn bị: bấm `CHAY_DU_AN.bat` (hoặc dựng CSDL 01 → 14 theo README rồi chạy backend, frontend), mở `http://localhost:5173`. Mật khẩu mọi tài khoản demo: `Demo@123` (danh sách đầy đủ: `docs/TAI_KHOAN_DEMO.md`). Ở chế độ trình diễn, bấm vào một người trong khung **Chọn nhanh vai trò mẫu** để vào ngay; muốn đổi người thì Đăng xuất rồi bấm người khác.

| Tài khoản | Vai trò |
|---|---|
| `pct.vhxh` | Phó Chủ tịch UBND |
| `tp.vhxh` | Trưởng phòng VH – XH |
| `ptp.vhxh` | Phó Trưởng phòng (mảng Y tế, Giáo dục, KHCN) |
| `cv.noivu` | CV Nội vụ – Văn thư |
| `cv.yte`, `cv.giaoduc`, `cv.vhxh`, `cv.khcn`, `cv.dttg` | Chuyên viên theo lĩnh vực |

## Phần 1 – Đăng nhập, phân quyền, Hôm nay (Sprint 1) – 2 phút

1. Đăng nhập sai mật khẩu → thông báo chung "Tên đăng nhập hoặc mật khẩu không đúng" (không lộ tài khoản có tồn tại hay không).
2. Đăng nhập `tp.vhxh` → trang **Hôm nay**: ô số liệu toàn phòng, hồ sơ chờ, thông báo.
3. Hỏi tình hình: bấm gợi ý **"Việc nào đang quá hạn?"** → danh sách việc quá hạn toàn phòng, có dòng "Phạm vi · Bộ lọc · Dữ liệu lúc". Gõ **"Lĩnh vực Giáo dục có việc nào quá hạn?"** → chỉ còn việc Giáo dục. Gõ **"Theo nghị định 30 có được ký thay không?"** → hệ thống từ chối, không suy đoán pháp lý.

## Phần 2 – Văn bản đến, sổ, văn bản đi (Sprint 2) – 5 phút

4. Đăng nhập `cv.noivu` (Văn thư) → **Văn bản đến** → **+ Tiếp nhận**: chọn Sở Y tế, số ký hiệu, ngày, đính kèm PDF, để chọn "Vào sổ ngay" → thông báo "đã vào sổ đến số …".
5. Tiếp nhận lại đúng văn bản đó (gõ số ký hiệu có khoảng trắng) → bị chặn trùng.
6. Mở chi tiết → **Tải về** tệp; **Hiệu chỉnh** trích yếu (bắt buộc lý do vì đã vào sổ).
7. **Sổ và tra cứu**: bấm thẻ sổ để lọc; **Khóa sổ** (nhập lý do) → Văn thư không có nút mở lại.
8. Đăng nhập `cv.yte` → **Văn bản đi** → **+ Soạn dự thảo** (chỉ chọn được lĩnh vực Y tế), trình Trưởng phòng.
9. `tp.vhxh` → **Hồ sơ chờ ký** → Phê duyệt. Trang Văn bản đi: TP **không** có nút phát hành.
10. `cv.noivu` → **Cấp số & Phát hành** → hệ thống tự cấp số dạng `nn/BC-VHXH`.
11. `cv.giaoduc` → Sổ và tra cứu: không thấy văn bản Y tế vừa tạo (lọc theo quyền).

## Phần 3 – Điều hành (Sprint 3) – 7 phút

12. `tp.vhxh` → **Theo dõi nhiệm vụ**: bảng theo lĩnh vực / người xử lý; bấm ô **Quá hạn** để lọc.
13. **+ Giao việc** cho CV Y tế, hạn 5 ngày, ưu tiên Cao → CV Y tế nhận thông báo.
14. Mở việc vừa giao → **Chuyển việc** cho CV Giáo dục (bắt buộc lý do).
15. **Tổng hợp giao ban** → **Tháng này**: nhãn xanh "Số liệu đã đối chiếu khớp", dòng TỔNG CỘNG; **Xuất CSV** mở bằng Excel; nhập nhận xét → **Lưu báo cáo** → **Chốt báo cáo**.
16. **Lịch họp lãnh đạo** → **+ Lập lịch họp**: chọn thành phần (CV Y tế, Văn thư làm Thư ký), gắn tài liệu mã `1` → mở chi tiết cuộc họp; **Giao việc sau họp**.
17. `cv.yte` → Thông báo "Bạn được mời dự họp" → mở cuộc họp → **Tham dự**.
18. `cv.yte` → **Hồ sơ chờ xử lý** → văn bản 1520/SYT-NVY → **Bắt đầu xử lý** (nhãn Đang xử lý) → ghi kết quả → **Hoàn thành xử lý** → văn bản chuyển Hoàn thành, TP nhận thông báo.
19. `pct.vhxh` → Tổng hợp giao ban: xem được nhưng không có nút lưu / chốt (chỉ Trưởng phòng).

## Phần 4 – Bổ sung: vòng đời nhiệm vụ, tài khoản, soạn thảo NĐ 30 – 8 phút

Trước khi demo: `tp.vhxh` → **Quản trị hệ thống** → tab **Dữ liệu mẫu** → **Khôi phục dữ liệu mẫu** (mọi người đăng nhập lại).

20. `cv.giaoduc` → **Việc của tôi** → mở NV000004 (khung vàng "chưa xác nhận nhận việc") → **Nhận việc**.
21. `cv.dttg` → mở NV000010 → nhập lý do → **Trả lại việc giao sai**: việc biến mất khỏi Việc của tôi.
22. `tp.vhxh` → **Việc của tôi**: khối "Việc đã giao đang chờ tôi" có NV000010 *Bị trả lại* → mở → **Giao lại** cho CV Văn hóa – Xã hội.
23. `cv.yte` → mở NV000002 (quá hạn): ô **Lý do chậm** bắt buộc → lưu; TP nhận thông báo kèm lý do.
24. `cv.yte` → mở NV000001 → **Nộp kết quả** (ghi số ký hiệu báo cáo, VD `15/KH-VHXH`) → *Chờ đánh giá*.
25. `tp.vhxh` → mở NV000001 → **Chưa đạt** (bắt buộc nhận xét) → CV nộp lại → **Đạt** → *Hoàn thành*; xem "Lịch sử nộp kết quả và đánh giá".
26. `tp.vhxh` → mở NV000014 (PCT giao TP) → **Giao tiếp việc con** cho CV Văn hóa – Xã hội → khối "Tiến độ các cấp".
27. `tp.vhxh` → **Quản trị hệ thống** → **+ Tạo tài khoản** → mật khẩu tạm hiện một lần → đăng nhập tài khoản mới: bị giữ ở **Tài khoản của tôi** tới khi đổi mật khẩu.
28. Tab **Nhật ký thao tác**: lọc hành động "Đánh giá kết quả" / "Tạo tài khoản".
29. `cv.yte` → **Soạn thảo theo mẫu NĐ 30** → chọn **Kế hoạch** → gõ số `5`, ngày `ngày 5 tháng 1` → **Kiểm tra thể thức** báo lỗi thiếu số 0 → bấm **Sửa thành...** → "Đạt thể thức" → **Xuất .docx** (mở bằng Word) → **Lưu thành dự thảo văn bản đi** → trình ký như luồng Sprint 2.
30. `pct.vhxh` → **Soạn thảo theo mẫu NĐ 30** → **Thông báo** kết luận → Lưu → khối **4. Gửi xuống cấp dưới**: TP "Xử lý / triển khai" (hạn 5 ngày), CV Y tế "Để biết" → `tp.vhxh` thấy văn bản ở **Hồ sơ chờ xử lý**.

## Câu hỏi thường gặp khi demo

- *Vì sao CV mở link cuộc họp / văn bản không liên quan thì báo "không tìm thấy"?* Theo đặc tả §1.3: ngoài quyền xem trả 404 để không lộ thông tin có tồn tại.
- *Số liệu giao ban lấy ở đâu, có tin được không?* Tính trong CSDL từ bảng nhiệm vụ, mỗi việc thuộc đúng một cột; hệ thống tự đối chiếu trước khi in. Báo cáo đã lưu là ảnh chụp số liệu tại thời điểm chốt.
- *Kiểm tra thể thức có dùng AI không?* Không. 44 quy tắc viết tay theo NĐ 30/2020/NĐ-CP (số ký hiệu, ngày tháng, trích yếu, căn cứ, nơi nhận, quyền hạn ký...), mỗi lỗi có mã riêng, kiểm thử đơn vị được.
- *Vì sao "Hoàn thành" phải qua đánh giá?* Người làm nộp kết quả kèm minh chứng; người giao đánh giá Đạt mới tính hoàn thành, đúng / trễ hạn tính theo lúc nộp. Tắt được bằng tham số `TASK_REVIEW_REQUIRED = 0`.
- *Hỏi tình hình có dùng AI không?* Không. Phân tích câu hỏi bằng quy tắc từ khóa và chỉ truy vấn dữ liệu trong quyền của người hỏi.
