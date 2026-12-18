# Task 2.4.2 – Sửa lỗi tích hợp và Kiểm thử hồi quy Sprint 2

**Nhánh thực hiện:** `fix/2.4.2-regression-tests` (tách từ `origin/develop` tại commit `3d79520`)  
**Người phụ trách WBS:** Kiên (`2.4.2`) — Tích hợp sau `2.4.1`, phân công sửa theo module, kiểm thử hồi quy luồng Sprint 1 và Sprint 2.

---

## 1. Hiện trạng tích hợp nhánh Sprint 2 (tại thời điểm kiểm tra)

- **`origin/main` (`f3fb0ef`)**: Vẫn đang giữ mốc **Sprint 1**, chưa có code Sprint 2 hay file `live-api-sprint2.test.js`.
- **`origin/develop` (`3d79520`)**: Đã merge các PR `#9` (Sprint 1 integration), `#8` (`2.3.1` – Chỉ đạo, chờ ký, gia hạn), `#13` (`2.1.3` – Văn bản đến & tra cứu), `#12` (`2.3.3` – Thông báo sự kiện & audit), `#11` (`2.2.4` – Quyền ký duyệt & phát hành).
- **Nhánh test của Hiếu (`2.4.1`)**: `live-api-sprint1.test.js` và `live-api-sprint2.test.js` đã từng được đẩy lên `origin/develop` (`96e0933`, `79cdfe5`), sau đó revert trên `origin/develop` (`3d79520`) và hiện nằm tại nhánh **`origin/feat/backend-tests`** (`79cdfe5`).
- **Các nhánh Sprint 2 chưa merge vào `develop`:**
  - `origin/feat/2.1.2-db-van-ban` (Đăng) — migration `05_sprint2_migration_van_ban.sql` + 32 ca SQL test.
  - `origin/feat/2.1.5-attachments-permissions` (Hoàng) — API upload/tải tệp đính kèm (`GET/POST /api/documents/:documentId/attachments`).
  - `origin/feat/2.2.2-outgoing-documents-api` (Minh) — API dự thảo, phiên bản, trình ký và văn bản đi.
  - `origin/feat/2.front-end-dev`, `origin/feat/2.1.front-end-test` (Hưng / Lâm) — giao diện Sprint 2.
  - `origin/feat/backend-tests` (Hiếu) — bộ kiểm thử API thật `live-api-sprint1.test.js` và `live-api-sprint2.test.js`.

---

## 2. Danh sách lỗi phát hiện & Phân công sửa theo module / thành viên WBS

| Module / File | Mã lỗi / Mô tả vấn đề | Phụ trách WBS | Trạng thái & Cách xử lý |
| :--- | :--- | :--- | :--- |
| **Văn bản đến & Tra cứu (`2.1.3`)**<br>`backend/src/services/documentService.js` | **Hồi quy Sprint 1 (`sprint1.test.js:423` FAIL):** `documentRoutes` gắn trước `sprint1Routes` tại `/api/documents/:id`; khi không thấy dòng trong `fn_visible_documents`, `getDocumentDetail` trả thẳng `404` cho cả văn bản tồn tại nhưng ngoài quyền / văn bản mật, làm gãy hợp đồng `403 FORBIDDEN` của Sprint 1. | Minh (`2.1.3`) | **Đã sửa trong `2.4.2`**: Kiểm tra `F10_DOCUMENT_SEARCH / X` (`403`), truy vấn `SELECT document_id FROM dbo.documents` khi không visible để phân biệt `404` (không tồn tại) vs `403` (ngoài quyền). Trả đủ cả trường Sprint 1 (`reference`, `document_type_name`, `created_by_name`, `issued_by_name`) lẫn Sprint 2 (`doc_type_name`, `handlings`, `versions`). |
| **Văn bản đến & Tra cứu (`2.1.3`)**<br>`backend/src/services/documentService.js` | **Lộ metadata tệp khi chỉ có quyền xem:** `getDocumentDetail` luôn truy vấn `dbo.attachments` kể cả khi `can_download = 0`. | Minh (`2.1.3`) | **Đã sửa trong `2.4.2`**: Chỉ truy vấn `dbo.attachments` (JOIN `fn_visible_documents` với `can_download = 1`) khi `Boolean(doc.can_download)` là `true`; ngược lại trả `attachments: []`. Không trả `storage_path`/`stored_name`. |
| **Văn bản đến (`2.1.3`)**<br>`backend/src/services/documentService.js` | **Lỗi SQL constraint trên `createIncomingDocument` & `updateIncomingDocument`:**<br>1. `createIncomingDocument` kiểm tra action `'T'` (không tồn tại trong `CK_role_permissions_action` chỉ gồm `'X','S','C','G','D'`).<br>2. Gọi `sp_write_audit` với `@action = 'CREATE_INCOMING'` / `'UPDATE_INCOMING'` vi phạm `CK_audit_logs_action` và truyền `@entity_type` kiểu `VarChar(30)` thay vì `VarChar(12)`.<br>3. `updateIncomingDocument` trả nhầm `404` khi văn bản đã `COMPLETED` và thiếu kiểm tra visibility.<br>4. Thiếu validate query/body (`NaN` từ `Number(...)`, ngày sai định dạng, vượt SQL `INT`) dễ gây `500` ở SQL Server. | Minh (`2.1.3`) | **Đã sửa trong `2.4.2`**: Đổi kiểm tra quyền sang `'S'`/`'C'`; đổi audit action về `'CREATE'` / `'UPDATE'` (`VarChar(20)`) và `entity_type = 'DOCUMENT'` (`VarChar(12)`), bổ sung `ipAddress`; `updateIncomingDocument` kiểm tra `404` (không tồn tại) / `403` (ngoài visibility) / `409` (`COMPLETED`); siết validate kiểu số nguyên SQL `INT`, ngày `YYYY-MM-DD`, `urgency`, `security_level`, `direction`, `book_year` (`2000–2100`); thêm kiểm tra `F10_DOCUMENT_SEARCH` cho `/books`, `/registers/incoming`, `/registers/outgoing`. |
| **Hồ sơ chờ ký (`2.3.1` + `2.2.4`)**<br>`backend/src/services/approvalService.js` | **Áp dụng patch tích hợp `2.2.4` + sửa lỗi hậu duyệt:**<br>1. `listApprovals`/`getApprovalDetail` có nhánh `d.security_level = 'NORMAL' OR vd.document_id IS NOT NULL` bỏ qua `fn_visible_documents` đối với văn bản `NORMAL` và tự suy diễn `can_download = 1`.<br>2. Chưa hỗ trợ độ khẩn `TOP_URGENT` theo migration `2.1.2`.<br>3. Khi chạy cùng overlay `08_sprint2_2_2_4`, sau khi lãnh đạo duyệt xong (`status` không còn `PENDING`), `fn_visible_documents` không còn trả văn bản `OUT` chưa phát hành nên `decideApproval` gọi lại `getApprovalDetail` sẽ văng `403` nếu không cho phép nhánh `status <> 'PENDING' AND decided_by = @user_id`. | Kiên (`2.3.1`) / Hoàng (`2.2.4`) | **Đã sửa trong `2.4.2`**: Bắt buộc `vd.document_id IS NOT NULL` với lượt `PENDING` (kể cả `decideApproval` trước khi gọi `sp_decide_approval`), bổ sung nhánh `a.status <> 'PENDING' AND a.decided_by = @user_id` cho lịch sử đã quyết định, tắt tự suy diễn `can_download` theo `NORMAL`, thêm `TOP_URGENT` vào `VALID_URGENCY_LEVELS`, thống kê `urgent` và thứ tự sắp xếp. |
| **Chỉ đạo & Tiện ích chung (`2.3.1` / `1.2.1`)**<br>`directionService.js`, `workflowHelpers.js`, `authService.js` | Chưa hỗ trợ `TOP_URGENT` ở `directionService.js`; `parsePositiveInt` dùng `Number.isInteger` chưa chặn vượt trần SQL `INT` (`2147483647`) và chuỗi dạng `"1e2"`, `buildPaging` chưa kiểm tra tràn `offset`. | Kiên (`2.3.1` / `1.2.1`) | **Đã sửa trong `2.4.2`**: Thêm `TOP_URGENT` ở `directionService.js` (và `urgOrder` trong `workflow23.test.js`); siết `parsePositiveInt` theo regex `/^[1-9]\d*$/` và `<= 2147483647`; kiểm tra `offset <= 2147483647` ở `buildPaging`. |
| **Overlay SQL quyền ký/phát hành (`2.2.4`)**<br>`database/08_sprint2_2_2_4_document_permissions.sql` | Cần rà soát thêm quy tắc trong `fn_visible_documents` để cho phép người đã từng duyệt/quyết định (`approval_requests.decided_by` hoặc `documents.signed_by`) xem lại văn bản đi đã qua tay mình trước khi phát hành, tránh lệch giữa SQL và chi tiết hồ sơ đã xử lý. | Hoàng (`2.2.4`) | **Phân công rà soát / bổ sung trước khi chạy SQL tích hợp.** |
| **Migration DB, Tệp đính kèm & Văn bản đi (`2.1.2`, `2.1.5`, `2.2.2`)** | Các nhánh chưa merge vào `develop` nên các route upload/download tệp (`/api/documents/:id/attachments`) và soạn thảo/trình ký/phát hành (`/api/documents/drafts...`, `/issue`) chưa có mặt trên `develop` (đây cũng là lý do 2 nhóm test `API-A01/A04` và `API-B04/B05/B06` trong `live-api-sprint2.test.js` đang `skip`). | Đăng (`2.1.2`), Hoàng (`2.1.5`), Minh (`2.2.2`) | **Phân công merge theo thứ tự:** `2.1.2` (DB) → `2.1.5` (tệp) + `2.2.2` (VB đi). |
| **Kiểm thử API thật & Frontend Sprint 2 (`2.4.1`, `2.1.4`, `2.2.3`, `2.3.2`)** | Nhánh `feat/backend-tests` chưa merge lại vào `develop`; Frontend Sprint 2 cần đối soát đồng bộ với API `2.1.3`, `2.3.1` đã sửa trên `develop`. | Hiếu (`2.4.1`), Hưng (`2.2.3`), Lâm (`2.1.4`, `2.3.2`) | **Phân công merge & mở khóa các ca `skip` sau khi `2.1.5` và `2.2.2` lên `develop`.** |

---

## 3. Kết quả kiểm thử hồi quy đã chạy

### 3.1. Bộ kiểm thử tự động Backend (`npm test` trong `backend/`)

Trước khi sửa (`origin/develop` `3d79520`): **33/34 PASS, 1 FAIL** (`backend/test/sprint1.test.js:423`).  
Sau khi sửa trên nhánh `fix/2.4.2-regression-tests` (SQL giả lập in-memory): **44/44 PASS, 0 FAIL, 0 SKIP**:

| File kiểm thử | Phạm vi | Kết quả | Ghi chú |
| :--- | :--- | :---: | :--- |
| `backend/test/auth.test.js` | Đăng nhập, khóa 5 lần sai, hết hạn phiên, đổi vai trò, `DEMO_MODE`, đăng xuất, permissions | **10/10 PASS** | Môi trường SQL giả lập |
| `backend/test/deadline.test.js` | Ngày làm việc theo `calendar_days`, ngưỡng sắp hạn cấu hình, hoàn thành việc hết quá hạn, `row_ver`, sinh thông báo hạn | **8/8 PASS** | Môi trường SQL giả lập |
| `backend/test/sprint1.test.js` | Session guard, Dashboard Hôm nay, hồ sơ chờ xử lý/chờ ký, chi tiết văn bản & `403/400`, thông báo & ẩn target | **5/5 PASS** | Không sửa assertion gốc; bổ sung mock query `handlings`/`versions` |
| `backend/test/workflow23.test.js` | Văn bản cần chỉ đạo, hồ sơ chờ ký & ủy quyền PTP, đồng thời `row_ver`, gia hạn, `F25_AUDIT_LOG` | **11/11 PASS** | Môi trường SQL giả lập |
| `backend/test/regression-sprint2.test.js` | Hồi quy 5 trụ cột Sprint 1 + xác minh các lỗi đã sửa ở `2.1.3`, `2.2.4`, `2.3.1` (`CREATE`/`UPDATE` audit, `can_download=0`, `409 COMPLETED`, `TOP_URGENT`, `NORMAL` bypass) | **10/10 PASS** | Môi trường SQL giả lập |

### 3.2. Kiểm tra Build Frontend (`npm run build` trong `frontend/`)
- `vite build` thành công (**exit code 0**, build `dist/index.html`, `dist/connection-check.html`, `dist/sprint-1-demo.html`).

### 3.3. Trạng thái kiểm thử với SQL Server thật (`LIVE_API=1`)
- Kiểm tra kết nối TCP tới `localhost:1433` tại thời điểm chạy báo cáo trả về **`False`** (SQL Server chưa mở cổng TCP `1433` trên máy hiện tại).
- Do đó, bộ test API thật (`live-api-sprint1.test.js` và `live-api-sprint2.test.js` trên nhánh `origin/feat/backend-tests`) **chưa thể thực thi live** trong lần chạy này; cần bật TCP/IP cổng `1433` trên SQL Server và áp dụng đủ migration/permissions trước khi chạy `$env:LIVE_API="1"; npm test`.
