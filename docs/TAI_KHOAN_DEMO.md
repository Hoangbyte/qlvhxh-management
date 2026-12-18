# Tài khoản demo – Hệ thống quản lý Phòng Văn hóa – Xã hội (QLVHXH)

Dữ liệu mẫu có sẵn sau khi dựng CSDL (`database/03_seed_data.sql`, hoặc bấm `CHAY_DU_AN.bat`).

**Mật khẩu chung cho cả 9 tài khoản: `Demo@123`**

## 1. Danh sách tài khoản theo vai trò

| STT | Họ tên | Tên đăng nhập | Mật khẩu | Vai trò | Lĩnh vực / phạm vi |
|---|---|---|---|---|---|
| 1 | Nguyễn Văn An | `pct.vhxh` | `Demo@123` | Phó Chủ tịch UBND phụ trách VH – XH | Toàn phòng |
| 2 | Trần Thị Bình | `tp.vhxh` | `Demo@123` | Trưởng phòng VH – XH | Toàn phòng |
| 3 | Lê Văn Cường | `ptp.vhxh` | `Demo@123` | Phó Trưởng phòng VH – XH | Mảng Y tế, Giáo dục, KHCN |
| 4 | Phạm Thị Dung | `cv.noivu` | `Demo@123` | Chuyên viên Nội vụ (**Văn thư**) | Nội vụ + đầu mối văn thư |
| 5 | Hoàng Minh Đức | `cv.yte` | `Demo@123` | Chuyên viên Y tế | Y tế |
| 6 | Vũ Thu Hà | `cv.giaoduc` | `Demo@123` | Chuyên viên Giáo dục | Giáo dục |
| 7 | Đỗ Quang Hùng | `cv.vhxh` | `Demo@123` | Chuyên viên Văn hóa – Xã hội (**kiêm** CV Dân tộc – Tôn giáo) | Văn hóa – Xã hội |
| 8 | Bùi Ngọc Lan | `cv.khcn` | `Demo@123` | Chuyên viên Khoa học & Công nghệ | Khoa học và Công nghệ |
| 9 | Ngô Đức Minh | `cv.dttg` | `Demo@123` | Chuyên viên Dân tộc – Tôn giáo | Dân tộc – Tôn giáo |

## 2. Mỗi vai trò làm được gì (dùng khi demo)

| Tài khoản | Chức năng chính |
|---|---|
| `pct.vhxh` | Xem Hôm nay toàn phòng; cho ý kiến chỉ đạo văn bản; ký duyệt hồ sơ được trình lên; duyệt / từ chối gia hạn cho việc do mình giao; giao việc; **xem** tổng hợp giao ban (không lưu / chốt); xem mọi lịch họp. |
| `tp.vhxh` | Toàn quyền điều hành phòng: giao, chuyển, hủy việc; theo dõi nhiệm vụ; ký duyệt cấp phòng; duyệt gia hạn; chỉ đạo văn bản; tiếp nhận văn bản đến; **lập và chốt báo cáo giao ban**; lập / sửa / hủy lịch họp; mở lại sổ đã khóa. **Không** cấp số, phát hành văn bản đi (việc của Văn thư). |
| `ptp.vhxh` | Giao / chuyển việc và chỉ đạo văn bản **chỉ trong mảng Y tế, Giáo dục, KHCN**; lập lịch họp; xem giao ban. Đang được Trưởng phòng **ủy quyền** ký duyệt và duyệt gia hạn (30 ngày) nên thấy mục Hồ sơ chờ ký. |
| `cv.noivu` | **Văn thư**: tiếp nhận văn bản đến, vào sổ, xác minh, **cấp số và phát hành văn bản đi**, khóa sổ (không mở lại được). Ngoài ra như một chuyên viên lĩnh vực Nội vụ. |
| `cv.yte`, `cv.giaoduc`, `cv.vhxh`, `cv.khcn`, `cv.dttg` | Việc của tôi, cập nhật tiến độ, xin gia hạn; xử lý hồ sơ được giao (Bắt đầu / Hoàn thành xử lý); soạn dự thảo văn bản đi **trong lĩnh vực mình** và trình ký; tra cứu văn bản lĩnh vực mình; xem cuộc họp mình được mời; Hỏi tình hình (chỉ số liệu của mình). Không thấy mục Tổng hợp giao ban. |
| `cv.vhxh` | Như chuyên viên, thêm: bấm tên ở góc phải trên để **đổi vai trò** sang CV Dân tộc – Tôn giáo. |

## 3. Chế độ trình diễn (chọn nhanh vai trò)

Khi `DEMO_MODE=1` trong file `.env` (mặc định của `CHAY_DU_AN.bat`), trang đăng nhập có thêm khung **"Chọn nhanh vai trò mẫu"** bên phải: bấm vào một người là vào hệ thống với vai trò đó, không cần gõ mật khẩu. Nhật ký thao tác ghi rõ đây là đăng nhập trình diễn (`mode: DEMO_ROLE_PICKER`).

Khi đưa vào dùng thật: đặt `DEMO_MODE=0` trong `.env` (hoặc `system_settings.DEMO_MODE = 0`) và đổi mật khẩu các tài khoản. Khi đó khung chọn nhanh biến mất và API `/api/auth/demo-login` bị chặn.

## 4. Lưu ý khi demo

- Nhập sai mật khẩu 5 lần liên tiếp, tài khoản bị khóa 15 phút. Mở khóa ngay bằng SSMS:
  `UPDATE dbo.users SET failed_login_count = 0, locked_until = NULL WHERE username = 'cv.dttg';`
- Muốn trả dữ liệu về như ban đầu: chạy `CHAY_DU_AN.bat`, chọn **3** (tạo lại từ đầu) rồi gõ `xoa`.
- Kịch bản demo theo từng vai trò: `docs/KICH_BAN_DEMO.md`.
