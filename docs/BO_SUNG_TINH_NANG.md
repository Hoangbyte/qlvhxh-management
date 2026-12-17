# Bổ sung tính năng sau Sprint 3 (không dùng AI)

Ngày 16/12/2026. Nhánh `feat/bo-sung-tinh-nang`, tách từ `feat/sprint3-dieu-hanh`. Phải merge nhánh Sprint 2 (`fix/sprint2-hoan-thien`) và Sprint 3 trước.

## 1. Nguồn tham khảo và cách làm

Nhóm tham khảo đặc tả nghiệp vụ của dự án "Trợ lý điều hành UBND xã" (`docs/product/spec.md`, bảng tính năng F01–F44 có cột "LLM: Có / Không"). Chỉ lấy những tính năng **không dùng AI** mà dự án QLVHXH còn thiếu. Dự án đó viết bằng NestJS + PostgreSQL + Python. Nhóm **không chép mã nguồn**: chỉ học cách chia tính năng và quy tắc nghiệp vụ, rồi viết lại theo kiến trúc của mình (stored procedure SQL Server, phân quyền theo ma trận 9 vai trò, Express, Vite).

| Tính năng tham khảo (mã đặc tả) | Ở QLVHXH |
|---|---|
| S61 Nhận việc, trả lại việc giao sai, giao lại (BR47) | `sp_accept_task`, `sp_return_task`, `sp_reassign_task` (bản mới) |
| S62 Lý do chậm khi quá hạn (BR48), số ký hiệu văn bản trả lời (BR49) | `sp_update_task_progress` thêm `@late_reason`; `tasks.reply_symbol` |
| S14–S16 Nộp kết quả có minh chứng, người giao đánh giá Đạt / Chưa đạt | `task_results`, `sp_submit_task_result`, `sp_evaluate_task_result` |
| S36, S38 Giao tiếp việc con nhiều cấp, tiến độ các cấp | `sp_assign_task` thêm `@parent_task_id` (cột `parent_task_id` đã có từ Sprint 1 nhưng chưa dùng) |
| S01, S02 Tài khoản, mật khẩu tạm, cấp lại mật khẩu (ADR 0010) | `sp_admin_*`, `sp_change_password`, cột `must_change_password` |
| S03 Nhật ký thao tác | `sp_search_audit_logs` + tab Nhật ký (bảng `audit_logs` đã có từ Sprint 1 nhưng chưa có màn xem) |
| S05 Khôi phục dữ liệu mẫu | `18_demo_snapshot.sql`: `sp_capture_demo_snapshot`, `sp_reset_demo_data` |
| F21, F24, F30 Mẫu văn bản, kiểm tra thể thức NĐ 30 (không LLM), xuất .docx | `backend/src/utils/nd30Templates.js`, `nd30Checker.js`, `nd30Docx.js` |

Không làm (vì cần AI): tóm tắt văn bản, bóc tách việc "6 rõ", trợ lý soạn bằng lời, hỏi đáp pháp luật.

## 2. Chức năng

### 2.1 Vòng đời nhiệm vụ

Trạng thái mới: **SUBMITTED** (Chờ đánh giá) và **RETURNED** (Bị trả lại).

```
NEW (Mới giao, chưa nhận) --Nhận việc / báo tiến độ / giao tiếp--> IN_PROGRESS (Đang làm)
NEW --Trả lại việc giao sai (lý do)--> RETURNED --Người giao "Giao lại"--> NEW (người mới)
IN_PROGRESS --Nộp kết quả + minh chứng--> SUBMITTED --Đạt--> DONE (đúng / trễ hạn tính theo lúc nộp)
                                            SUBMITTED --Chưa đạt (lý do)--> IN_PROGRESS
```

- **Nhận việc / Trả lại việc giao sai**: chỉ người được giao. Đã nhận rồi thì không trả lại được. Việc đã trả không còn nằm trong "Việc của tôi" của người trả. Người giao thấy việc đó ở khối "Việc đã giao đang chờ tôi" và chọn **Giao lại** hoặc **Hủy việc**.
- **Lý do chậm**: việc đã quá hạn mà báo tiến độ dưới 100% thì bắt buộc ghi "lý do chậm và biện pháp khắc phục". Người giao nhận thông báo kèm lý do. Lý do hiện trong lịch sử cập nhật.
- **Nộp kết quả**: bắt buộc có nội dung kết quả và **ít nhất 1 minh chứng**: mô tả minh chứng, số ký hiệu văn bản trả lời (VD `15/BC-VHXH`), hoặc mã một văn bản trong hệ thống mà mình được xem.
  - Nếu còn việc con chưa xong thì chưa nộp được.
  - Sau khi nộp, việc không chuyển người được, không xin gia hạn được, không sửa tiến độ được.
- **Đánh giá**: chỉ người giao. "Chưa đạt" bắt buộc lý do, và tiến độ trả về mức trước khi nộp. Mọi lần nộp và đánh giá đều được giữ lại thành lịch sử.
- **Việc con**: người đang thực hiện một việc mà có quyền giao việc (TP, PTP, PCT) thì giao tiếp được xuống cấp dưới.
  - Hạn của việc con không được sau hạn việc cha.
  - Việc con mặc định lấy lĩnh vực và văn bản của việc cha.
  - Khối "Tiến độ các cấp" hiện tiến độ của các việc con.
- Tham số `TASK_REVIEW_REQUIRED` (bảng `system_settings`) mặc định là `1`. Đặt bằng `0` thì nộp kết quả là hoàn thành ngay, như cách cũ.
- **Tương thích API cũ**: gọi `PATCH /api/tasks/:id/progress` với `new_status = DONE` thì hệ thống hiểu là *nộp kết quả*, dùng ghi chú làm nội dung kết quả.

### 2.2 Tài khoản, mật khẩu, nhật ký

Thêm chức năng **F26_ACCOUNT_ADMIN** vào ma trận quyền. TP có quyền X (xem), C (quản lý), D (khôi phục dữ liệu mẫu). PCT chỉ có quyền X.

- **Tạo tài khoản**:
  - Tên đăng nhập gồm chữ thường không dấu. Có thể cấp nhiều vai trò, nhưng chỉ vai trò thấp hơn vai trò của người tạo. Có thể ghi lĩnh vực phụ trách cho PTP.
  - Hệ thống sinh **mật khẩu tạm** 10 ký tự, chỉ hiện một lần. CSDL chỉ lưu bản băm bcrypt.
  - Mật khẩu tạm hết hạn sau `TEMP_PASSWORD_HOURS` (mặc định 72 giờ).
- **Đăng nhập bằng mật khẩu tạm**: chỉ vào được trang "Tài khoản của tôi". Mọi API khác trả `403 PASSWORD_CHANGE_REQUIRED` cho tới khi đổi mật khẩu.
- **Đổi mật khẩu**:
  - Phải đúng mật khẩu cũ.
  - Mật khẩu mới có ít nhất 8 ký tự, có cả chữ và số, không chứa tên đăng nhập, không có khoảng trắng, khác mật khẩu cũ.
  - Phiên đang dùng được giữ, các phiên khác bị đăng xuất.
- **Cấp lại mật khẩu**: mật khẩu cũ và mọi phiên của người đó hết hiệu lực ngay. Không cấp lại được cho chính mình hoặc cho cấp trên.
- **Khóa / mở khóa**:
  - Khóa phải ghi lý do. Khóa thì người đó bị đăng xuất mọi phiên và mất mọi quyền, vì `fn_user_context` chỉ trả tài khoản đang hoạt động.
  - Trước khi khóa, màn hình nhắc số việc người đó còn đang mở.
- **Nhật ký thao tác** (PCT, TP): lọc theo ngày, hành động, loại đối tượng, mã đối tượng, từ khóa; có phân trang. Nhật ký vẫn chỉ được thêm, không sửa / xóa được (trigger có từ Sprint 1).

### 2.3 Soạn thảo theo mẫu NĐ 30/2020/NĐ-CP

- Có **7 mẫu** trùng danh mục loại văn bản: Công văn, Quyết định, Thông báo, Báo cáo, Kế hoạch, Tờ trình, Giấy mời. Mỗi mẫu có mô tả "dùng khi nào".
- Cán bộ điền từng thành phần thể thức: cơ quan chủ quản / ban hành, số ký hiệu, địa danh ngày tháng, trích yếu, kính gửi, căn cứ, nội dung, quyền hạn ký, chức vụ, người ký, nơi nhận. Bên cạnh có **khung xem trước khổ A4**.
- **Kiểm tra thể thức bằng 45 quy tắc**, không dùng AI. Mỗi lỗi có mã riêng, ví dụ:
  - `SO_THEM_SO_0`: số nhỏ hơn 10 phải thêm 0 phía trước.
  - `NGAY_THANG_THEM_SO_0`: ngày nhỏ hơn 10 và tháng 1, 2 phải thêm 0 phía trước.
  - `KY_HIEU_KHOP_TEN_LOAI`: chữ viết tắt trong ký hiệu phải khớp tên loại văn bản.
  - `CONG_VAN_V_V`: trích yếu công văn bắt đầu bằng "V/v".
  - `CAN_CU_CHAM_PHAY_CUOI_DONG`: cuối mỗi dòng căn cứ có dấu chấm phẩy.
  - `NOI_NHAN_DONG_LUU_DINH_DANG`: dòng Lưu đúng dạng.
  - `KY_THAY_LA_CAP_PHO`: ký thay (KT.) thì người ký là cấp phó.

  Nhiều lỗi có nút **"Sửa thành..."** để áp dụng gợi ý ngay.
- **Xuất .docx** đúng bố cục: khổ A4, lề trên / dưới 20 mm, trái 30 mm, phải 15 mm, phông Times New Roman, khối đầu 2 cột, khối ký 2 cột. Dùng thư viện `docx` (npm).
- **Lưu thành dự thảo văn bản đi**: tạo văn bản qua `sp_create_draft` có sẵn, nội dung có cấu trúc lưu ở bảng `document_drafts`. Sau đó trình ký theo luồng Sprint 2 như cũ.
  - Chỉ người soạn sửa được, và chỉ khi văn bản ở trạng thái Dự thảo hoặc Bị trả lại.
  - Văn bản đã cấp số thì bản xuất ra tự điền số, ký hiệu thật.
  - Trang chi tiết văn bản đi có nút mở nội dung soạn theo mẫu.

### 2.3b Gửi văn bản xuống cấp dưới

Lãnh đạo soạn xong (hoặc mở một văn bản đến đã vào sổ) có khối **Gửi xuống cấp dưới**. Thủ tục là `sp_send_document_down`, API `POST /api/drafting/documents/:id/send`.

- Người nhận phải là cán bộ cấp dưới đang hoạt động, gửi được nhiều người một lúc. PTP chỉ gửi văn bản thuộc mảng mình phụ trách.
- Có 3 mục đích:
  - **Để biết**: người nhận được thông báo và xem được văn bản.
  - **Xử lý / triển khai**: có hạn và ý kiến chỉ đạo; văn bản vào "Hồ sơ chờ xử lý" của người nhận, họ dùng nút Bắt đầu / Hoàn thành xử lý; xử lý xong thì người gửi được báo.
  - **Giao việc**: tạo nhiệm vụ gắn văn bản, đi theo vòng đời ở mục 2.1.
- Người được gửi xem được văn bản kể cả dự thảo chưa phát hành, vì `fn_visible_documents` đã được ghi đè.
- Bổ sung quyền **F13 soạn dự thảo cho PCT**, để Phó Chủ tịch soạn thông báo / kết luận rồi gửi xuống.
- Khối này cũng thay cho nút "chỉ đạo văn bản đến" mà trước đây giao diện còn thiếu.

### 2.4 Khôi phục dữ liệu mẫu

- `18_demo_snapshot.sql` chụp toàn bộ bảng nghiệp vụ (trừ `calendar_days` và `schema_migrations`) vào schema `demo_snapshot`.
- TP bấm **Khôi phục dữ liệu mẫu** (chỉ dùng được khi `DEMO_MODE = 1` ở cả `.env` và CSDL) thì hệ thống:
  - xóa dữ liệu hiện tại rồi chép lại từ bản chụp;
  - **dời mọi cột ngày giờ** theo số ngày từ lúc chụp tới hôm nay, nên các việc quá hạn / sắp hạn vẫn đúng như kịch bản;
  - đặt lại bộ đếm IDENTITY và thu hồi mọi phiên đăng nhập.
- Thời gian thực hiện khoảng 0,3 giây.
- Thủ tục chạy bằng `WITH EXECUTE AS OWNER`, nên tài khoản ứng dụng `qlvhxh_app` chỉ cần quyền EXECUTE trên thủ tục này, không cần quyền sửa bảng.

## 3. CSDL và API

Thứ tự chạy với CSDL mới: … 13, 14, **16**, **18**, **17**. Với CSDL đang dùng: chạy thêm 16, 18, 17. Script `chay_du_an.ps1` ở thư mục ngoài tự nạp các file này nếu repo có file 16.

| File | Nội dung |
|---|---|
| `16_bo_sung_tinh_nang.sql` | Cột mới của `tasks`, `task_updates`, `users`. Bảng `task_results`, `document_drafts`. Ràng buộc trạng thái. Hành động nhật ký mới. Chức năng F26. Tham số. Các thủ tục ở mục 2. |
| `17_bo_sung_app_permissions.sql` | Cấp quyền cho tài khoản backend và tự kiểm tra quyền hiệu lực |
| `18_demo_snapshot.sql` | Bản chụp dữ liệu mẫu và thủ tục khôi phục |
| `19_tests_bo_sung_disposable_only.sql` | 21 ca kiểm thử SQL |

Danh sách API: `docs/API_CONVENTION.md` mục 9.

## 4. Kết quả kiểm thử

Chạy trên SQL Server 2022 với CSDL dựng mới theo README. Backend dùng tài khoản hạn chế `qlvhxh_app`.

| Bộ | Kết quả |
|---|---|
| SQL cũ 04, 06, 09, 11, 15 | 26 + 33 + 11 + 2 + 20 = **92 PASS**, 0 FAIL |
| SQL mới `19_tests_bo_sung_disposable_only.sql` | **21 / 21 PASS** |
| `npm test` (không cần CSDL) | **101 / 101**: 79 ca cũ + 22 ca mới (`bo-sung-unit.test.js`: quy tắc thể thức, xuất .docx, mật khẩu tạm, quy tắc mật khẩu, kiểm tra đầu vào) |
| API thật `LIVE_API=1 LIVE_WRITE=1 LIVE_LOCK_TEST=1 node --test --test-concurrency=1` | **185 đạt, 0 lỗi, 2 bỏ qua có chủ đích** (gồm 15 ca mới ở `live-api-bo-sung.test.js`) |
| Giao diện, trình duyệt thật (Playwright) | **17 / 17**, không có lỗi JavaScript. Ảnh ở `docs/test-evidence/bo-sung-ui/` |
| `npm run build` frontend | đạt |

Thay đổi hành vi có chủ đích: ca TC20 của `04_demo_queries_and_tests.sql` được sửa. Trước đây ca này chỉ báo "Hoàn thành". Bây giờ phải thêm bước người giao đánh giá Đạt thì việc mới hết bị tính là quá hạn.

## 5. Giới hạn

- Minh chứng khi nộp kết quả là mô tả / số ký hiệu / văn bản trong hệ thống. Chưa tải tệp riêng cho nhiệm vụ.
- Quản trị chưa bớt vai trò khỏi tài khoản, vì phiên đăng nhập cũ còn tham chiếu vai trò đó. Chỉ khóa tài khoản và tạo tài khoản mới.
- Kiểm tra thể thức làm trên các thành phần có cấu trúc do người soạn nhập, không đọc tệp Word có sẵn. Chính tả và hiệu lực căn cứ pháp luật chưa kiểm tra.
- Khôi phục dữ liệu mẫu chỉ dùng cho bản trình diễn. Không chạy file 18 trên CSDL có dữ liệu thật.
