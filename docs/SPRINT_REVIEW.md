# Biên bản review các Sprint – Dự án QLVHXH

Phần **Kết quả giao** và **Bằng chứng** được tổng hợp từ lịch sử Git, Pull Request và tài liệu kiểm thử trong repo.

## Tổng quan kế hoạch và thực tế

| Sprint | Kế hoạch | Thực tế trên Git | Phiên bản |
|---|---|---|---|
| 1 – Nền tảng, đăng nhập, Hôm nay, nhiệm vụ | 27/10 – 09/11/2026, demo 10/11 | Repo GitHub tạo 16/11; PR #1–#7 merge 16–17/11; PR #9 hoàn thiện merge 30/11 | `v0.1.0` (`ff935cb`) |
| 2 – Văn bản đến/đi, trình ký, phân quyền | 10/11 – 23/11/2026 | Đặc tả 28/11; PR #8, #11–#16 ngày 30/11–01/12; tích hợp PR #17 merge 02/12; hoàn thiện PR #20 ngày 10/12 | `v0.2.0` (`5db52cb`) |
| 3 – Điều hành, giao ban, Hỏi tình hình | 24/11 – 07/12/2026 | Code 10–14/12; PR #21 | `v1.0.0` |
| Bổ sung sau Sprint 3 | không có trong kế hoạch | 15–17/12 | `v1.0.0` |

**Nguyên nhân lệch lịch:** Repo GitHub được tạo ngày 16/11/2026. Sprint 2 chờ đặc tả 2.1.1 (đưa lên 28/11) nên code Sprint 2 bắt đầu muộn. Sprint 3 làm từ 10/12 do Sprint 2 kéo dài.

---

## Sprint 1

- **Ngày review:** 10/11/2026 (theo lịch demo) · **Người dự / Người trình bày:** Nhóm không lưu biên bản

| WBS | Nội dung | Người làm (theo kế hoạch / Git) | Bằng chứng |
|---|---|---|---|
| 1.1.5 | Cấu trúc repo, môi trường, bộ khung backend/frontend | Hoàng | PR #1, #2 |
| 1.2.1 | API đăng nhập, đăng xuất, phiên | Kiên | PR #3 |
| 1.2.3 | Phân quyền theo vai trò | Hoàng | PR #6 |
| 1.4.2 | Quá hạn, sắp hạn, ngày làm việc | Kiên, Hoàng | PR #4, #5 |
| 1.4.5 | Tích hợp giao diện với API | Hoàng | PR #7, #9 |
| 1.1.3, 1.3.1 | CSDL, truy vấn Hôm nay | Đăng | `database/01–04` (Hoàng đưa lên trong commit khởi tạo `0b0ec8a`) |

Kiểm thử: `docs/SPRINT1_ACCEPTANCE.md` (Hôm nay cho 9 vai trò, phân trang, xung đột phiên bản 409... đều PASS), `docs/TEST_CASES_SPRINT1.md`.

---

## Sprint 2

- **Ngày review / Người dự:** Nhóm không lưu biên bản

| WBS | Nội dung | Người làm | Bằng chứng |
|---|---|---|---|
| 2.1.1 | Đặc tả văn bản và phân quyền | Hải | `docs/DAC_TA_VAN_BAN_VA_PHAN_QUYEN.md` |
| 2.1.2 | CSDL sổ văn bản, tệp đính kèm | Đăng | `database/05`, `06`; PR #17 |
| 2.1.3 | API văn bản đến | Minh | PR #13 (sửa thêm trong #20) |
| 2.1.5 | API tệp đính kèm | Hoàng | PR #10 |
| 2.2.2 | API dự thảo, văn bản đi | Minh | PR #14 (viết lại theo thủ tục CSDL trong #17) |
| 2.2.4 | Quyền duyệt, phát hành | Hoàng | PR #11 |
| 2.3.1 | Chỉ đạo, trình ký, gia hạn | Kiên | PR #8 |
| 2.3.3 | Thông báo theo sự kiện, nhật ký | Hoàng | PR #12 |
| 1.5.1, 2.4.1 | Kiểm thử API thật | Hiếu | PR #16 |
| 2.4.2 | Sửa lỗi, kiểm thử hồi quy, tích hợp | Kiên, Đăng | PR #15, #17 |
| Giao diện | Trang văn bản đến/đi, sổ, chi tiết | Hưng, Lâm (gộp vào develop bởi Đăng) | `03939a2` trong PR #17; nối API thật trong #20 |

Kiểm thử: `docs/TASK_2_4_2_INTEGRATION.md` (56/56 unit), `docs/SPRINT2_HOAN_THIEN.md` (59/59 unit, 54/54 API thật, SQL 26+33+11+2 PASS, 27/27 ca giao diện).

Lỗi phát hiện và xử lý: LỖI-02/03/04/05 (đăng nhập), LỖI-08 (quyền SQL), LỖI-09 (403/404), LỖI-07 (chốt cách hiểu) — chi tiết trong `docs/SPRINT2_HOAN_THIEN.md`.

- **Việc chuyển sang Sprint 3:** LỖI-01 (trạng thái "Đang xử lý"), khóa sổ — đã làm trong Sprint 3.

---

## Sprint 3

- **Ngày review / Người dự:** Nhóm không lưu biên bản

| WBS | Nội dung | Người được giao | Ghi chú về mã nguồn |
|---|---|---|---|
| 3.1 | Theo dõi nhiệm vụ, cảnh báo quá hạn | Minh | Có 2 bản: PR #19 (Minh) và PR #21. Nhóm chọn bản trong PR #21 vì có đủ CSDL + API + giao diện + kiểm thử; bản của Minh (PR #19) viết lại server.js, bỏ các route khác nên không merge được. |
| 3.2 | Tổng hợp giao ban | Đăng | PR #21 |
| 3.3 | Lịch họp, nhắc lịch | Lâm | Có 2 bản: nhánh `feat/3.3.Frontend-dev-sprint3` (Lâm, giao diện) và PR #21 (CSDL + API + giao diện). Nhóm chọn bản trong PR #21 vì có CSDL + API + giao diện; bản của Lâm (nhánh `feat/3.3.Frontend-dev-sprint3`) lưu bằng localStorage, chưa nối API. |
| 3.4 | Hỏi tình hình theo quyền | Hoàng | Có 2 bản: nhánh `feat/3.4.Quick-Ask` (Hoàng) và PR #21. Nhóm chọn bản trong PR #21; bản của Hoàng (nhánh `feat/3.4.Quick-Ask`) trùng file `quickAskRoutes.js`/`quickAskService.js` với PR #21. |
| 3.5 | Kiểm thử toàn hệ thống, demo, bàn giao | Hải, Hiếu | `docs/SPRINT3_BAN_GIAO.md`, `docs/KICH_BAN_DEMO.md` |

Mã nguồn trong PR #21 và phần bổ sung được viết với sự hỗ trợ của trợ lý AI (Claude), Đăng kiểm tra và đưa lên.

Kiểm thử: `docs/SPRINT3_BAN_GIAO.md` (SQL Sprint 3 20/20, API thật 69/69), `docs/BO_SUNG_TINH_NANG.md` (unit 101/101, API thật 185 đạt / 0 lỗi / 2 bỏ qua, SQL 92 + 21 PASS).

---

## Retrospective

| Điều làm tốt | Điều cần cải thiện | Hành động |
|---|---|---|
| Phân lớp rõ, quy tắc phân quyền đặt ở CSDL, có kiểm thử SQL + API thật | Repo tạo muộn, lịch sử Git lệch kế hoạch | Từ nay mở repo và nhánh ngay khi bắt đầu task |
| Đặt tên nhánh theo WBS, mọi tính năng chính qua PR | PR không có review, có push thẳng `develop`, nhánh tạo từ `main` cũ | Bật branch protection, bắt buộc 1 Approve + CI |
| Có tài liệu tích hợp, bàn giao, kịch bản demo | Làm trùng chức năng Sprint 3 trên nhiều nhánh | Gán Issue cho từng task, mở PR nháp sớm để cả nhóm thấy |
| | Commit message mơ hồ, danh tính Git lộn xộn | Áp dụng quy ước `docs/GIT_WORKFLOW.md`, `.mailmap` |
