# Hoàn thiện Sprint 2 – nhánh `fix/sprint2-hoan-thien`

Ngày 10/12/2026. Tách từ `develop` (sau PR #17). Xử lý toàn bộ mục "Việc còn lại" của `docs/TASK_2_4_2_INTEGRATION.md`.

## 1. Nội dung thay đổi

| Commit | Task WBS | Việc đã làm |
|---|---|---|
| 1 | 1.2.1 (LỖI-02, 03, 04, 05) | `authService.login`: đếm sai bằng **một câu UPDATE nguyên tử** (gửi 10 yêu cầu sai song song vẫn bị khóa); tên không tồn tại vẫn chạy `bcrypt` với hash giả để thời gian phản hồi như nhau; tài khoản bị vô hiệu hóa mà sai mật khẩu trả `401` chung, không lộ tình trạng; nhật ký chỉ lưu `username_fingerprint`, không lưu chuỗi đã gõ; bộ đếm sai tự về 0 sau `FAILED_LOGIN_RESET_MIN` phút (mặc định 30, thêm vào `03_seed_data.sql`). |
| 2 | 2.1.3 | Văn bản đến không còn ghi thẳng bảng `documents`. `POST /incoming` gọi `sp_receive_incoming` (chống trùng theo cơ quan + số ký hiệu + ngày, bắt ghi lý do xác minh khi thiếu số/ngày, ghi lần nhận, vào sổ luôn nếu `register = true`). `PUT /incoming/:id` gọi `sp_update_incoming` (khóa trường định danh sau khi vào sổ, bắt lý do, kiểm `row_ver`). Thêm `POST /incoming/:id/verify` (`sp_verify_incoming`). Vào sổ nhận `request_key`, `book_id` bỏ trống thì tự chọn sổ. `12_sprint2_app_permissions.sql` cấp thêm `EXECUTE` cho 3 thủ tục. |
| 2 | LỖI-09 | Chốt theo đặc tả §1.3: văn bản ngoài quyền xem trả **404** như không tồn tại; thiếu quyền chức năng hoặc không được tải tệp trả **403**. Ghi vào `docs/API_CONVENTION.md` mục 4.1. |
| 3 | 2.1.4, 2.2.3 | Giao diện Văn bản đến, Sổ và tra cứu, Văn bản đi, Chi tiết văn bản, Hồ sơ chờ xử lý, thông báo ở topbar và trang Hôm nay **gọi API thật**; xóa `docMockService.js` và kho dữ liệu `DOCUMENTS_STORE`. Nút hiện theo quyền trong phiên (`F09` tiếp nhận, `F13` soạn, `F16/C` chỉ Văn thư phát hành), nên Trưởng phòng không còn thấy nút "Cấp số & Phát hành". Tải tệp lên / tải về thật. Thêm `GET /api/documents/lookups` (loại văn bản, cơ quan, lĩnh vực lấy từ CSDL, trước đây frontend khai báo cứng và lệch mã: frontend để 1 = Quyết định, CSDL 1 = Công văn) và cho `GET /api/documents` lọc thêm `urgency`, `book_id`, `year`. |
| 4 | LỖI-07 | Chốt cách hiểu "ủy quyền hợp lệ được đổi vai trò" = chỉ đổi sang vai trò đã cấp trong `user_roles` (`docs/API_CONVENTION.md` mục 4.2). Hệ thống đang chạy đúng như vậy, không cần sửa mã. |

## 2. Cần làm khi cập nhật CSDL đang dùng

Không cần dựng lại CSDL. DBA chạy lại `database/12_sprint2_app_permissions.sql` (sửa `@AppDatabaseUser`) để cấp quyền 3 thủ tục mới. Thiết lập `FAILED_LOGIN_RESET_MIN` không bắt buộc: thiếu thì backend dùng 30 phút. Muốn đổi thì chạy:

```sql
INSERT INTO dbo.system_settings (setting_key, setting_value, description)
VALUES ('FAILED_LOGIN_RESET_MIN', N'30', N'Không nhập sai trong N phút thì bộ đếm sai về 0');
```

## 3. Thay đổi hợp đồng API cần báo nhóm

- `POST /api/documents/incoming`: **bắt buộc** `issuing_org_id`; thiếu `symbol` hoặc `issued_date` thì phải gửi `verification_note`. Trùng văn bản trả `409`.
- `PUT /api/documents/incoming/:id` với văn bản đã vào sổ: bắt buộc `reason`; đổi cơ quan, số ký hiệu, ngày văn bản, ngày nhận trả `409`.
- `GET /api/documents/:id`, `PUT /incoming/:id`, tải tệp: văn bản ngoài quyền xem trả `404` (trước đây `403`).

## 4. Kết quả kiểm thử (SQL Server 2022, CSDL dựng mới, backend dùng tài khoản hạn chế `qlvhxh_app`)

| Bộ kiểm thử | Kết quả |
|---|---|
| `npm test` (SQL giả lập) | 59/59 đạt (thêm 3 ca LỖI-03, 04, 05) |
| API thật `LIVE_API=1 LIVE_WRITE=1 LIVE_LOCK_TEST=1` | 54/54 đạt, 2 bỏ qua (ca cũ đã chuyển file). Thêm TC-44 (10 yêu cầu sai song song bị khóa), B07b–B07f (chống trùng, xác minh, `row_ver`, `request_key`, khóa trường định danh, danh mục và bộ lọc) |
| `04_demo_queries_and_tests.sql` | 26 PASS, 0 FAIL |
| `06_sprint2_tests.sql`, `09_...`, `11_...` | 33 / 11 / 2 PASS, 0 FAIL |
| `npm run build` frontend | đạt |
| Kiểm thử giao diện bằng trình duyệt (Playwright, 27 ca) | 27/27 đạt: Văn thư tiếp nhận có tệp và vào sổ ngay; gửi trùng hiện lỗi 409; xem chi tiết, tải tệp về đúng nội dung; hiệu chỉnh có lý do; lọc theo sổ; CV Y tế soạn dự thảo chỉ trong lĩnh vực mình và trình ký; TP duyệt, không thấy nút phát hành; Văn thư phát hành ra số `02/BC-VHXH`; CV Giáo dục không tra cứu thấy văn bản Y tế; đăng xuất rồi đăng nhập tài khoản khác. Không lỗi JavaScript, không request 4xx/5xx ngoài dự kiến. Ảnh: `docs/test-evidence/sprint2-ui/` |

## 5. Còn để ngỏ (không thuộc phạm vi Sprint 2 hoặc cần nhóm quyết định)

> **Cập nhật:** cả 3 mục dưới đây đã xử lý ở nhánh Sprint 3 (`docs/SPRINT3_BAN_GIAO.md`).

- **LỖI-01** (cập nhật trạng thái "Đang xử lý" của hồ sơ chờ xử lý): CSDL chưa có trạng thái này, chưa có API. Form "Cập nhật trạng thái xử lý" giả lập ở trang chi tiết đã được bỏ để không gây hiểu nhầm. Cần nhóm quyết định đưa vào Sprint 3 hay không.
- Khóa / mở sổ văn bản: chưa có API, nút giả lập ở trang Sổ đã bỏ.
- `frontend/src/js/services/incomingDocsPage.js` và `services/extensionsPage.js` là bản nháp cũ không được trang nào dùng; để nguyên, Hưng/Lâm xem có xóa không.
