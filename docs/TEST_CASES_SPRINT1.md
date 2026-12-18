# Ca kiểm thử Sprint 1 – QLVHXH (Task 1.5.1)

**Người thực hiện:** Nguyễn Ngọc Hiếu  
**Căn cứ:** `Backlog và Tiêu chí chấp nhận Sprint 1`, `Ma trận vai trò – chức năng`, `docs/API_CONVENTION.md`, `docs/SPRINT1_ACCEPTANCE.md`  
**Dữ liệu:** `database/03_seed_data.sql`. Mật khẩu mọi tài khoản mẫu: `Demo@123`.

## Cách dùng
1. Dựng hệ thống theo `README.md` (SQL Server + backend `http://localhost:8080` + frontend `http://localhost:5173`).
2. Làm từng ca theo cột **Các bước**, so với **Kết quả mong đợi**.
3. Điền cột **Kết quả thực tế** và **Kết quả** (PASS / FAIL). Ca FAIL ghi thêm vào phần "Lỗi phát hiện" ở cuối.
4. Lưu ảnh chụp màn hình vào `docs/test-evidence/`, đặt tên theo mã ca (ví dụ `TC-05.png`).

**Tài khoản mẫu:** `pct.vhxh` (Phó Chủ tịch), `tp.vhxh` (Trưởng phòng), `ptp.vhxh` (Phó Trưởng phòng), `cv.noivu`, `cv.yte`, `cv.giaoduc`, `cv.vhxh` (kiêm nhiệm thêm CV Dân tộc – Tôn giáo), `cv.khcn`, `cv.dttg`.

---

## 1. Đăng nhập tài khoản (Backlog dòng 1)

| Mã | Mô tả | Các bước | Kết quả mong đợi | Kết quả thực tế | Kết quả |
|---|---|---|---|---|---|
| TC-01 | Đăng nhập đúng | Mở trang đăng nhập → nhập `tp.vhxh` / `Demo@123` → bấm Đăng nhập | Vào màn hình **Hôm nay** của Trưởng phòng; API trả 200 kèm `session_id` | | |
| TC-02 | Sai mật khẩu | Nhập `tp.vhxh` / `SaiMatKhau1` | Báo lỗi "Tên đăng nhập hoặc mật khẩu không đúng"; API 401; không vào được | | |
| TC-03 | Sai tên tài khoản | Nhập `khong.ton.tai` / `Demo@123` | **Cùng thông báo** như TC-02 (không lộ tài khoản có tồn tại hay không); API 401 | | |
| TC-04 | Bỏ trống | Để trống tài khoản hoặc mật khẩu → Đăng nhập | Báo nhập đầy đủ; API 400 | | |
| TC-05 | Khóa sau nhiều lần sai | Nhập sai mật khẩu 5 lần liên tiếp với `cv.yte`, sau đó nhập **đúng** | Lần 5 báo tài khoản bị tạm khóa (API 403); nhập đúng vẫn bị chặn cho đến hết thời gian khóa | | |
| TC-06 | Mật khẩu được mã hóa | Trong SSMS: `SELECT username, password_hash FROM dbo.users;` | Cột `password_hash` bắt đầu bằng `$2b$`; không có `Demo@123` ở bất kỳ cột nào | | |
| TC-07 | Gọi API không đăng nhập | `curl.exe -i http://localhost:8080/api/dashboard/today` (không kèm token) | HTTP 401 | | |
| TC-08 | Phiên hết hạn | Đăng nhập → trong SSMS đặt `expires_at` của phiên về quá khứ → tải lại trang | Bị đưa về trang đăng nhập; API 401 | | |
| TC-09 | Đăng xuất | Đăng nhập → bấm Đăng xuất → bấm Quay lại trình duyệt | Về trang đăng nhập; không xem lại được dữ liệu; dùng lại token cũ trả 401 | | |

| TC-44 | Khóa tài khoản khi gửi sai song song | Gửi **10 yêu cầu đăng nhập sai cùng lúc** với `cv.dttg` (xem đoạn mã ở cuối file này) | Phải bị khóa (ít nhất một yêu cầu trả 403). *Nghi vấn lỗi: bộ đếm sai bị ghi đè, xem LỖI-02* | | |
| TC-45 | Tên đăng nhập không tồn tại không lưu nội dung gõ vào nhật ký | Đăng nhập với tên `MatKhauToiGoNham`, sau đó `SELECT TOP 5 detail FROM dbo.audit_logs WHERE action='LOGIN_FAILED' ORDER BY log_id DESC` | Nhật ký **không** chứa chuỗi vừa gõ. *Nghi vấn lỗi: xem LỖI-04* | | |

## 2. Chọn nhanh 9 vai trò – chế độ demo (Backlog dòng 2)

| Mã | Mô tả | Các bước | Kết quả mong đợi | Kết quả thực tế | Kết quả |
|---|---|---|---|---|---|
| TC-10 | Bật demo | Với `DEMO_MODE=1` mở trang → bấm chip **CV Y tế** | Thanh chọn nhanh hiện ở trên cùng; vào ngay giao diện CV Y tế | | |
| TC-11 | Đủ 9 vai trò | Lần lượt bấm 9 chip | Cả 9 vai trò vào được; `GET /api/dashboard/today` trả 200 với mỗi vai trò | | |
| TC-12 | Tắt demo | Đặt `DEMO_MODE=0` (biến `.env` hoặc `system_settings`) → khởi động lại backend | Thanh chọn nhanh ẩn; `POST /api/auth/demo-login` trả 403 | | |

## 3. Đổi vai trò tài khoản (Backlog dòng 3)

| Mã | Mô tả | Các bước | Kết quả mong đợi | Kết quả thực tế | Kết quả |
|---|---|---|---|---|---|
| TC-13 | Đổi sang vai trò được cấp | Đăng nhập `cv.vhxh` → mở menu vai trò → chọn CV Dân tộc – Tôn giáo | Đổi thành công (200), cùng phiên; menu và số liệu Hôm nay tự cập nhật | | |
| TC-14 | Chuyên viên đổi lên lãnh đạo | Với `cv.vhxh`, gọi `POST /api/auth/switch-role` với `role_id = 2` (Trưởng phòng) | 403; vai trò hiện tại không đổi (kiểm tra bằng `GET /api/auth/me`) | | |
| TC-15 | Tài khoản chỉ có 1 vai trò | Đăng nhập `cv.yte` → mở menu vai trò | Chỉ có 1 vai trò, không có lựa chọn đổi | | |

## 4. Dashboard Hôm nay (Backlog dòng 4)

| Mã | Mô tả | Các bước | Kết quả mong đợi | Kết quả thực tế | Kết quả |
|---|---|---|---|---|---|
| TC-16 | Lãnh đạo xem cả phòng | Đăng nhập `tp.vhxh` → xem thẻ **Việc quá hạn** | Số việc quá hạn của **toàn phòng** (dữ liệu mẫu: NV000002, NV000003, NV000009 quá hạn) | | |
| TC-17 | Chuyên viên chỉ xem phần mình | Đăng nhập `cv.yte` → xem thẻ **Việc quá hạn** | Chỉ tính việc của CV Y tế (dữ liệu mẫu: 1 việc, NV000002) | | |
| TC-18 | Bấm thẻ mở danh sách | Bấm thẻ **Việc quá hạn** và **Việc sắp hạn** | Mở danh sách chi tiết; số dòng trong danh sách bằng số trên thẻ | | |
| TC-19 | Thẻ riêng theo vai trò | So sánh màn Hôm nay của `tp.vhxh` và `cv.giaoduc` | Lãnh đạo có thẻ **Văn bản cần chỉ đạo**, **Đề xuất gia hạn**; chuyên viên không có | | |
| TC-20 | Không đếm trùng | Cộng số việc quá hạn + sắp hạn + còn hạn + hoàn thành + hủy của `tp.vhxh` | Bằng tổng số việc (mỗi việc chỉ thuộc 1 nhóm) | | |

## 5. Thông báo hệ thống (Backlog dòng 5)

| Mã | Mô tả | Các bước | Kết quả mong đợi | Kết quả thực tế | Kết quả |
|---|---|---|---|---|---|
| TC-21 | Đếm đúng chưa đọc | Đăng nhập `cv.dttg` → so số trên chuông với SSMS: `SELECT COUNT(*) FROM dbo.notifications WHERE recipient_id = 9 AND is_read = 0;` | Hai số bằng nhau | | |
| TC-22 | Bấm thông báo | Bấm một thông báo chưa đọc | Chuyển sang đã đọc, số chưa đọc giảm 1, mở đúng công việc/hồ sơ liên quan | | |
| TC-23 | Đọc thông báo của người khác | `PATCH /api/notifications/<id của người khác>/read` bằng phiên `cv.yte` | 404; thông báo của người kia không đổi | | |
| TC-24 | Đánh dấu tất cả đã đọc | Bấm "Đánh dấu đã đọc"; gọi lại lần 2 | Số chưa đọc về 0; lần 2 vẫn 200 và `updated_count = 0` | | |

## 6. Việc của tôi (Backlog dòng 6)

| Mã | Mô tả | Các bước | Kết quả mong đợi | Kết quả thực tế | Kết quả |
|---|---|---|---|---|---|
| TC-25 | Chỉ thấy việc của mình | Đăng nhập `cv.yte` → mở Việc của tôi | Chỉ thấy các việc giao cho CV Y tế (NV000001, NV000002 và việc đã hủy nếu có); không thấy việc của người khác | | |
| TC-26 | Nhãn hạn | Xem NV000002 (quá hạn) và NV000001 (sắp hạn) | NV000002 gắn **Quá hạn**; NV000001 gắn **Sắp hạn** | | |
| TC-27 | Hoàn thành thì hết quá hạn | `cv.yte` cập nhật NV000002 sang **Hoàn thành** | Tiến độ 100%; nhãn Quá hạn mất; thẻ quá hạn trên Hôm nay giảm 1 | | |
| TC-28 | Tiến độ vượt 100 | Gọi `PATCH /api/tasks/1/progress` với `progress = 101` | 400; tiến độ không đổi | | |
| TC-29 | Cập nhật việc của người khác | `cv.yte` cập nhật nhiệm vụ của `cv.giaoduc` (ví dụ NV000003) | 403 | | |
| TC-30 | Hai người cùng sửa | Hai trình duyệt cùng mở NV000001; người 1 lưu, người 2 lưu sau | Người 2 nhận 409, được yêu cầu tải lại | | |
| TC-31 | Việc đã kết thúc | Cập nhật nhiệm vụ đã Hoàn thành | Bị chặn (409), không cho sửa | | |

## 7. Hồ sơ chờ xử lý (Backlog dòng 7)

| Mã | Mô tả | Các bước | Kết quả mong đợi | Kết quả thực tế | Kết quả |
|---|---|---|---|---|---|
| TC-32 | Hiện đúng hồ sơ kèm hạn | Đăng nhập `cv.noivu` → mở Hồ sơ chờ xử lý | Có văn bản mật số 58/SNV-CCVC và văn bản chưa vào sổ 1602/GM-SYT; mỗi dòng có hạn chót (nếu có) | | |
| TC-33 | Xem chi tiết, đính kèm | Mở một hồ sơ | Thấy trích yếu, ý kiến chỉ đạo, danh sách tệp đính kèm | | |
| TC-34 | Cập nhật trạng thái "Đang xử lý" | Mở hồ sơ được giao xử lý → chọn **Đang xử lý** → Lưu | Theo backlog: lưu được và hiển thị lại đúng. **Lưu ý:** bảng `document_handlings` chỉ có `PENDING/DONE/RECALLED`, chưa có trạng thái Đang xử lý. Nếu lưu lỗi hoặc không giữ → ghi vào phần Lỗi phát hiện | | |
| TC-35 | Văn bản mật | `cv.noivu` mở văn bản 6; `cv.yte` gọi `GET /api/documents/6` | CV Nội vụ (được giao) 200; CV Y tế 403; không có đường dẫn tải tệp trong response | | |

## 8. Hồ sơ chờ ký / duyệt (Backlog dòng 8)

| Mã | Mô tả | Các bước | Kết quả mong đợi | Kết quả thực tế | Kết quả |
|---|---|---|---|---|---|
| TC-36 | Chuyên viên không thấy menu | Đăng nhập `cv.giaoduc` | Không có menu **Hồ sơ chờ ký**; gọi API trực tiếp trả 403 | | |
| TC-37 | PCT và Trưởng phòng thấy | Đăng nhập `pct.vhxh`, `tp.vhxh` | Thấy menu và danh sách hồ sơ chờ ký của mình | | |
| TC-38 | Phó phòng khi có ủy quyền | Đăng nhập `ptp.vhxh` (dữ liệu mẫu đang có ủy quyền) | Thấy menu và hồ sơ chờ ký (nhờ ủy quyền của Trưởng phòng) | | |
| TC-39 | Phó phòng khi tắt ủy quyền | `tp.vhxh` tắt ủy quyền → đăng nhập lại `ptp.vhxh` | **Không** thấy menu; API trả 403 | | |
| TC-40 | Trả lại phải có lý do | Trưởng phòng bấm Trả lại, để trống lý do | Bị chặn, báo bắt buộc nhập lý do (400). *Ghi chú: giao diện duyệt/trả lại làm ở Sprint 2; kiểm ở mức CSDL bằng ca TC02 trong `04_demo_queries_and_tests.sql`* | | |

## 9. Ô Hỏi tình hình – giao diện (Backlog dòng 9)

| Mã | Mô tả | Các bước | Kết quả mong đợi | Kết quả thực tế | Kết quả |
|---|---|---|---|---|---|
| TC-41 | Ô hỏi hiện trên trang Hôm nay | Đăng nhập bất kỳ vai trò | Có ô nhập và các câu hỏi gợi ý | | |
| TC-42 | Gợi ý khác nhau | So sánh `tp.vhxh` và `cv.yte` | Lãnh đạo gợi ý kiểu "Việc nào đang quá hạn?"; chuyên viên gợi ý kiểu "Việc nào của tôi sắp đến hạn?" | | |
| TC-43 | Chưa xử lý dữ liệu | Bấm một câu gợi ý | Hiện thông báo phần trả lời làm ở Sprint 3; không báo lỗi | | |

---

## Lỗi phát hiện

Các lỗi dưới đây phát hiện bằng **đọc mã nguồn trên nhánh `develop`**, chưa chạy với CSDL thật. Ca nào ghi "cần xác nhận" thì chạy ca test tương ứng để chốt.

| STT | Mã ca | Mô tả lỗi | Bằng chứng | Mức độ | Báo cho ai | Trạng thái |
|---|---|---|---|---|---|---|
| LỖI-01 | TC-34 | **Thiếu chức năng "cập nhật trạng thái xử lý hồ sơ"** (Backlog dòng 7 yêu cầu Chờ xử lý / Đang xử lý / Đã xử lý). Backend không có API đổi trạng thái hồ sơ chờ xử lý, và CSDL không có trạng thái "Đang xử lý" | `database/01_schema.sql` dòng 386: `status IN ('PENDING','DONE','RECALLED')`; không có câu `UPDATE dbo.document_handlings` nào trong `backend/src` | Cao (thiếu yêu cầu nghiệm thu) | Hoàng, Kiên | Chắc chắn (đã xác nhận bằng mã) |
| LỖI-02 | TC-44 | **Khóa tài khoản có thể bị vượt qua** nếu gửi nhiều yêu cầu sai cùng lúc: hệ thống đọc bộ đếm cũ rồi ghi đè `failed_login_count = giá trị tính từ bản đọc`, nên các yêu cầu song song ghi cùng một số. Kẻ tấn công thử mật khẩu hàng loạt mà không bị khóa | `backend/src/services/authService.js` khoảng dòng 450–530 | Cao (bảo mật) | Kiên | Chưa chạy TC-44 (TC-05 chạy tuần tự đã PASS, chỉ chứng minh khóa hoạt động khi gửi từng lần) |
| LỖI-03 | TC-03 | Đăng nhập bằng tên không tồn tại trả về **nhanh hơn** (không chạy `bcrypt.compare`), nên phân biệt được tên tồn tại qua thời gian phản hồi. Ngoài ra thông báo "Tài khoản đã bị vô hiệu hóa" lộ tình trạng tài khoản mà chưa cần mật khẩu | `authService.js` khoảng dòng 430–465 | Thấp–Trung bình | Kiên | Cần xác nhận bằng đo thời gian |
| LỖI-04 | TC-45 | Khi tên đăng nhập không tồn tại, hệ thống **ghi nguyên tên gõ vào nhật ký** (`detail.username`). Người dùng gõ nhầm mật khẩu vào ô tên thì mật khẩu nằm rõ trong `audit_logs` | `authService.js` khoảng dòng 430–440 | Trung bình (lộ thông tin) | Kiên | **Đã xác nhận cơ chế:** `audit_logs` lưu `{"username":"khong.ton.tai","reason":"USER_NOT_FOUND"}`, tức tên gõ vào được ghi nguyên văn |
| LỖI-05 | – | Bộ đếm sai không tự giảm theo thời gian: chỉ về 0 khi đăng nhập đúng hoặc sau khi hết khóa. Sai 4 lần cách nhau vài ngày, lần thứ 5 vẫn bị khóa | `authService.js` (chỉ thấy reset ở nhánh thành công và `lock_expired`) | Thấp (thiết kế) | Hải (xác nhận yêu cầu) | Cần xác nhận |
| LỖI-06 | TC-35 | Bản test cũ `backend/test/sprint1.test.js` dòng 423 mong **403** nhưng backend trả **404** cho văn bản không có quyền; `npm test` trên `develop` đang 33/34 | Chạy `npm test` trên `develop` | Thấp (test lỗi thời, không phải lỗi hệ thống) | Hoàng, Minh | **Đã xác nhận** (npm test trên máy kiểm thử: `404 !== 403`) |
| LỖI-07 | TC-13 | **Tài liệu mâu thuẫn:** Backlog dòng 3 ghi "chỉ người có ủy quyền hợp lệ được đổi vai trò", trong khi Ma trận vai trò ghi 'U' cho mọi vai trò và hệ thống cho đổi theo danh sách vai trò được cấp | So sánh hai tài liệu Word | Thấp (tài liệu) | Hải | Cần thống nhất |
| LỖI-08 | TC-35 (và API-A02, A03, A06, B01a, B01b, B02, B03, C03 của Sprint 2) | **Script phân quyền thiếu `GRANT` cho 12 đối tượng CSDL mà backend gọi trực tiếp.** Khi backend chạy bằng tài khoản SQL hạn chế theo README, mọi API văn bản (`/api/documents/*`) và xin gia hạn trả **HTTP 500**. Hậu quả với Sprint 1: Backlog dòng 7 (xem chi tiết hồ sơ chờ xử lý) không chạy được | Log backend: `RequestError: The SELECT permission was denied on the object 'document_books', database 'QLVHXH', schema 'dbo'` (số lỗi SQL 229). Đối chiếu code: backend (quét toàn bộ `backend/src`) gọi 44 đối tượng, `05_app_permissions.sql`, `08_...sql`, `10_...sql` chỉ cấp quyền cho 32, **thiếu 12**. *Chắc chắn gây 500, đã có ca test chứng minh (9):* bảng `document_books`; view `v_incoming_register`, `v_outgoing_register`; thủ tục `sp_register_incoming`, `sp_search_documents`, `sp_request_extension`, `sp_decide_extension`, `sp_decide_approval`, `sp_direct_document`. *Suy ra từ code, chưa có ca test chạm tới (3):* `leader_fields`, `fn_task_deadline`, `fn_audit_trail` (gọi ở `backend/src/utils/workflowHelpers.js` dòng 255). Không có `GRANT` cấp theo schema che lại | Cao | Hoàng (script 05), Kiên | **Đã xác nhận** (log backend + đối chiếu mã). Lỗi không lộ với tài khoản `sa` mặc định trong `.env.example` |

## Kết quả chạy thực tế (01/12/2026)

**Môi trường:** Windows, SQL Server Express (`SQLEXPRESS`), backend `http://localhost:8080`, nhánh `feat/backend-tests`, lệnh `npm test` với `LIVE_API=1` và `LIVE_LOCK_TEST=1`, backend kết nối bằng tài khoản SQL hạn chế (không phải `sa`).  
**Tổng cộng:** 73 test, **61 pass, 10 fail, 2 skipped**.

### Các ca tự động của Sprint 1 (`live-api-sprint1.test.js`): 22/23 pass

| Ca | Kết quả | Ghi chú |
|---|---|---|
| TC-01, TC-02, TC-03, TC-04, TC-07, TC-07b, TC-09 | PASS | Đăng nhập, sai mật khẩu, sai tài khoản (cùng thông báo), để trống, không đăng nhập, token giả, đăng xuất |
| TC-05 | PASS | Sai 5 lần thì khóa (403), nhập đúng vẫn bị chặn (gửi tuần tự) |
| TC-11, TC-16/17, TC-19 | PASS | 9 tài khoản mở được Hôm nay; lãnh đạo xem cả phòng, chuyên viên xem phần mình; chuyên viên không có thẻ chờ ký / chỉ đạo |
| TC-13, TC-14, TC-15 | PASS | Đổi vai trò hợp lệ, đổi lên Trưởng phòng bị chặn, tài khoản một vai trò |
| TC-21, TC-23 | PASS | Tổng chưa đọc đúng; không đọc được thông báo của người khác (404) |
| TC-25, TC-28, TC-29 | PASS | Việc của tôi; tiến độ 101 bị 400; sửa việc của người khác bị 403 |
| TC-32 | PASS | Hồ sơ chờ xử lý trả 200 với cả 9 vai trò |
| TC-36, TC-38 | PASS | Chuyên viên bị chặn, PCT / Trưởng phòng / Phó phòng (có ủy quyền) xem được hồ sơ chờ ký |
| **TC-35** | **FAIL** | Xem văn bản mật số 6 bằng `cv.noivu` trả **500** (mong 200). Nguyên nhân: LỖI-08 |

### Các ca tự động của Sprint 2 (`live-api-sprint2.test.js`): 6 pass, 8 fail, 2 skipped

| Ca | Kết quả | Ghi chú |
|---|---|---|
| API-C01, C02, C04, C05, C06, C07 | PASS | Duyệt/gia hạn bị chặn đúng (403, 400, 401) |
| API-C03 | FAIL | Xin gia hạn với hạn không hợp lệ trả 500 (mong 400). Cần quyền `sp_request_extension` (LỖI-08) |
| API-A02, A03, A06 | FAIL | Văn bản mật: trả 500. LỖI-08 |
| API-B01a, B01b, B02, B03 | FAIL | Vào sổ, sổ văn bản đến, tra cứu: trả 500. LỖI-08 |
| API-A01/A04, B04/B05/B06 | SKIPPED | Chưa có API tải tệp và văn bản đi trong repo |

### Ca cũ của nhóm: `sprint1.test.js` dòng 423

FAIL (`404 !== 403`): test cũ chưa cập nhật theo hành vi mới của backend. Xem LỖI-06.

### Chưa chạy

TC-44 (khóa khi gửi song song) và TC-45 (nhật ký) chưa làm; các ca thao tác trên giao diện, sửa CSDL trực tiếp (TC-06, TC-08, TC-39...) và ca TC-34 chưa làm.

## Tổng kết

- Tổng số ca trong tài liệu: 45
- Đã chạy tự động: 23 ca Sprint 1 (22 PASS, 1 FAIL) và 16 ca Sprint 2 (6 PASS, 8 FAIL, 2 SKIPPED)
- Lỗi đã xác nhận: LỖI-01, LỖI-04 (cơ chế), LỖI-06, LỖI-08. Lỗi chưa xác nhận: LỖI-02, LỖI-03, LỖI-05. Tài liệu cần thống nhất: LỖI-07
- **Cập nhật 10/12/2026:** đã sửa LỖI-02, 03, 04, 05; chốt LỖI-07; LỖI-06, 08 đã sửa ở 2.4.2. TC-44 chạy với API thật: 10 yêu cầu sai song song, tài khoản bị khóa (PASS). Còn mở: LỖI-01. Chi tiết: `docs/SPRINT2_HOAN_THIEN.md`.
- Người thực hiện: Nguyễn Ngọc Hiếu · Ngày kiểm thử: 01/12/2026

---

## Phụ lục: đoạn mã cho TC-44 (dán vào cuối `live-api-sprint1.test.js`, ngay trước dòng `});` cuối cùng của file)

```js
  describe("TC-44 khóa tài khoản khi gửi sai song song (tùy chọn)", {
    skip: LIVE && process.env.LIVE_LOCK_TEST === "1"
      ? false
      : "Đặt LIVE_LOCK_TEST=1 để chạy; ca này khóa tài khoản cv.dttg",
  }, () => {
    it("10 yêu cầu sai cùng lúc thì ít nhất một yêu cầu phải bị khóa (403)", async () => {
      const results = await Promise.all(
        Array.from({ length: 10 }, () => login("cv.dttg", "SaiMatKhau1")),
      );
      const statuses = results.map((r) => r.status);
      assert.ok(
        statuses.includes(403),
        `Không có yêu cầu nào bị khóa (trạng thái: ${statuses.join(", ")}). Bộ đếm sai có thể bị ghi đè.`,
      );
    });
    /*
     * SAU KHI CHẠY phải mở khóa lại trong SSMS:
     *   UPDATE dbo.users SET failed_login_count = 0, locked_until = NULL WHERE username IN ('cv.dttg','cv.khcn');
     */
  });
```
