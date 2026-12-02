# Task 2.1.5 Tệp đính kèm và lịch sử

## Phạm vi

API tải lên một tệp, xem danh sách metadata, tải xuống theo quyền trên văn bản.
Dùng middleware phiên hiện có và req.auth; không nhận user/role từ client.
Không thay frontend hoặc triển khai nghiệp vụ của Minh. Không thêm dependency.
Xem/sửa metadata văn bản do API văn bản của Minh thực hiện; các procedure cập nhật của Đăng đã ghi audit. Task này bổ sung VIEW cho GET /api/documents/:id hiện có và ghi VIEW khi xem danh sách tệp. UPLOAD, DOWNLOAD, ACCESS_DENIED dùng procedure/audit của Đăng. DOWNLOAD ghi nhận lần cấp phép tải, không bảo đảm client đã nhận đủ byte.
Không triển khai xóa tệp ngoài phạm vi hiện tại.

## Phụ thuộc

- Sprint 1 đã merge làm nền. Gói được tạo trên bản 205744; kiểm tra patch trước khi áp dụng nếu code đã đổi.
- Migration `database/05_sprint2_migration_van_ban.sql` từ nhánh `feat/2.1.2-db-van-ban` của Đăng (commit tham chiếu trên ảnh 0cbddc9; xác nhận lại nhánh khi tích hợp).
- Cần dbo.sp_get_document_detail, dbo.sp_add_attachment, dbo.fn_document_attachments và dbo.sp_get_attachment_for_download.
- Phần triển khai API không đóng gói hoặc tự chạy migration. Không chạy lại 01_schema.sql để cài task này.
- Giữ database/05_app_permissions.sql. Sau migration, quản trị viên review và chạy 07_attachment_app_permissions.sql với database user phù hợp. File 07 cần đổi số nếu người tích hợp đã có file khác cùng thứ tự. Script 07 đã được chạy trên cơ sở dữ liệu kiểm thử cô lập; xem kết quả nghiệm thu bên dưới.

## Lưu tệp

Mặc định backend/storage/attachments, đã nằm trong quy tắc ignore backend/storage/* hiện có.
Có thể cấu hình biến ATTACHMENT_STORAGE_ROOT trên backend thành thư mục riêng, tuyệt đối không đặt trong frontend/public hoặc thư mục static được công khai.
Không có express.static cho storage. Tên lưu dùng UUID, không dùng tên client làm đường dẫn.
Không chuyển file đính kèm mẫu trong database thành file thật: metadata seed không bảo đảm file vật lý tồn tại. Đường dẫn seed ngoài thư mục cấu hình bị chặn; tải tệp mới để xác minh.
Giữ ổ đĩa và metadata khi restart/deploy; sao lưu cả hai nếu cần giữ tệp.

## Hợp đồng API

### GET /api/documents/:documentId/attachments

Bearer session bắt buộc. Trả envelope success/data.items. Mỗi item chỉ chứa metadata được cho phép; không có stored_name, storage_path, sha256 hoặc URL public. Không xem được văn bản trả 404 theo procedure Sprint 2.

### POST /api/documents/:documentId/attachments

**Một raw binary file mỗi request**, không phải JSON/base64/multipart.
Đây là hợp đồng cần thống nhất với frontend; không tự giả định các biểu mẫu multipart có sẵn sẽ gọi được.
Query bắt buộc `filename`, được URL-encode bằng URLSearchParams. Query tùy chọn:
- version_id: integer dương, procedure tự chọn phiên bản mới nhất nếu bỏ trống.
- attachment_kind: MAIN / APPENDIX / ATTACH; mặc định ATTACH.
- description: tối đa 300 ký tự.

Content-Type: MIME tương ứng phần mở rộng, hoặc application/octet-stream.
Body là byte của File/Blob. Giới hạn hiệu lực nhỏ hơn giữa MAX_FILE_SIZE_MB trong database và trần bảng attachments 20 MiB. Không nén Content-Encoding.
Các đuôi hỗ trợ: pdf, png, jpg, jpeg, doc, docx, xls, xlsx, zip; đồng thời phải được ALLOWED_FILE_EXT cho phép.
Kiểm tra tên, MIME, chữ ký đầu tệp theo họ định dạng, dung lượng và quyền SQL. Kiểm tra chữ ký đầu tệp không phải antivirus và không xác nhận toàn bộ cấu trúc ZIP/Office; không giải nén hoặc thực thi file trên backend.

```javascript
const query = new URLSearchParams({ filename: file.name });
const response = await fetch(`${API_BASE}/api/documents/${documentId}/attachments?${query}`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${sessionId}`, 'Content-Type': 'application/octet-stream' },
  body: file
});
const result = await response.json();
```

201 trả attachment_id, document_id, original_name, mime_type, size_bytes, attachment_kind. Không trả đường dẫn.
Đọc body vào bộ nhớ với giới hạn trước khi ghi đĩa; triển khai demo, chưa có kiểm thử tải đồng thời hoặc giới hạn tổng dung lượng tài khoản.

### GET /api/documents/:documentId/attachments/:attachmentId

Kiểm tra tệp thuộc đúng văn bản, visibility và quyền download của SQL. Có quyền xem nhưng không tải trả 403; không thấy hoặc sai cặp ID trả 404. Kiểm tra realpath nằm trong private root, chặn symlink ra ngoài. Chỉ stream file thường. File có thể được cấp phép SQL nhưng thiếu vật lý: 404; đường dẫn ngoài root: 403. Lỗi khác giữ response đã sanitize.
Thành công trả byte, Content-Disposition attachment, filename UTF-8, nosniff và Cache-Control private/no-store. Không mở HTML inline.
Với fetch ở frontend cần dùng response.blob(), không dùng helper giả định mọi response là JSON.

## Lỗi và dữ liệu

400: tên/ID/loại/nội dung đầu không hợp lệ; 401: thiếu/sai phiên; 403: ngoài quyền; 404: không thấy đối tượng/tệp; 409: trạng thái/phiên bản không cho phép; 413: quá dung lượng; 415: MIME không chấp nhận.
Quy tắc upload chính xác (trạng thái, người soạn, văn thư, phiên bản) do sp_add_attachment quyết định và không bị backend bỏ qua.
Nếu procedure từ chối với SQL 504xx, xóa file vừa ghi. Nếu timeout/mất kết nối khi đăng ký metadata, kết quả commit có thể không rõ: giữ file riêng và yêu cầu đối soát trước khi retry để tránh xóa nhầm file của bản ghi đã commit. Trường hợp tiến trình dừng giữa ghi file và ghi DB cũng cần đối soát; chưa có job thu gom tự động.
Backend không sửa/xóa quyền, dữ liệu seed hoặc schema trong runtime.

## Nghiệm thu ngày 2026-12-01

### Bản dựng và môi trường đã xác minh

- Bản triển khai được kiểm thử: commit `9a073ebc2c550da248c39591e64c2bbdb28fd737` trên nhánh `feat/2.1.5-attachments-permissions`; không có thay đổi mã ứng dụng trong lần xác minh cơ sở dữ liệu thật.
- Môi trường: Windows 11, Node.js/Express/mssql và SQL Server Express.
- Dùng cơ sở dữ liệu cô lập `QLVHXH_SPRINT2_TEST`, được khôi phục từ bản sao lưu của cơ sở dữ liệu Sprint 1. Không dùng cơ sở dữ liệu demo gốc `QLVHXH` để chạy migration hoặc kiểm thử ghi.
- Phụ thuộc cơ sở dữ liệu là migration từ `feat/2.1.2-db-van-ban`, commit `0cbddc9`. Migration 05 đã triển khai thành công trên cơ sở dữ liệu kiểm thử.
- Bộ kiểm thử phụ thuộc database đạt 32/32 trường hợp nghiệp vụ. Script quyền SQL `07_attachment_app_permissions.sql` chạy thành công trên cơ sở dữ liệu kiểm thử; cả 8/8 quyền bắt buộc đã được xác minh.
- Backend kết nối bằng principal `qlvhxh_dev` và dùng thư mục lưu tệp đính kèm cô lập. Kết nối cơ sở dữ liệu của backend đang chạy được xác minh qua các phiên SQL Server.
- Tệp `.env` gốc không bị sửa đổi.

### Kiểm thử HTTP thật và SQL Server — đạt

- Health API và xác thực demo hoạt động.
- Chưa xác thực khi truy cập tệp: HTTP 401.
- Tải PDF hợp lệ: HTTP 201; metadata được liệt kê và lưu trong cơ sở dữ liệu.
- Tệp được lưu riêng tư với tên UUID. Tải xuống trả HTTP 200; SHA-256 của tệp gốc, tệp lưu và tệp tải xuống khớp nhau.
- Không có quyền xem văn bản: HTTP 404. Quyền chỉ xem: metadata HTTP 200, tải xuống HTTP 403. Có quyền xem và tải xuống: HTTP 200.
- Đã gỡ quyền xem tạm thời; truy cập sau đó trở về HTTP 404.
- Tải lên không được phép: HTTP 403. Cặp document ID và attachment ID không khớp: HTTP 404.
- Phần mở rộng không hỗ trợ: HTTP 400; MIME không hợp lệ: HTTP 415; chữ ký tệp không hợp lệ: HTTP 400.
- Tên tệp có path traversal: HTTP 400. Tệp quá lớn: HTTP 413. Tệp rỗng: HTTP 400.
- Văn bản đã hoàn tất: HTTP 409. Văn bản incoming có `version_id`: HTTP 400. Phiên bản không thuộc văn bản: HTTP 400. Tải lên vào phiên bản cũ: HTTP 409.
- Tự chọn phiên bản mới nhất của văn bản: HTTP 201.
- Đã xác minh dọn tệp vật lý sau các trường hợp SQL từ chối xác định được kiểm thử.
- Response API không làm lộ đường dẫn lưu trữ nội bộ.

### Bằng chứng SQL cụ thể

Các bản ghi attachment tải lên thành công:

| Attachment ID | Document ID | Version ID | Filename | User ID |
| --- | --- | --- | --- | --- |
| 15 | 1 | NULL | test-upload.pdf | 4 |
| 16 | 9 | 1 | draft-test.pdf | 5 |
| 17 | 9 | 13 | latest-version.pdf | 5 |

Attachment 15 có kích thước 327959 byte.

Các bản ghi audit đã xác minh:

| Log ID | Action | Document ID | User ID |
| --- | --- | --- | --- |
| 288 | UPLOAD | 1 | 4 |
| 308 | UPLOAD | 9 | 5 |
| 311 | UPLOAD | 9 | 5 |
| 291 | DOWNLOAD | 1 | 4 |
| 312 | VIEW | 1 | 4 |
| 298 | VIEW | 6 | 5 |
| 293 | ACCESS_DENIED | 6 | 5 |
| 299 | ACCESS_DENIED | 6 | 5 |
| 300 | ACCESS_DENIED | 6 | 5 |

Audit `DOWNLOAD` ghi nhận việc được phép tải xuống, không đảm bảo truyền dữ liệu qua mạng đã hoàn tất.

### Kiểm thử tự động và hồi quy

- Backend automated/mock tests: 35 passed, 0 failed. Đây là kiểm thử với SQL giả lập, không phải kiểm thử SQL Server thật.
- Frontend Vite build: đạt.
- Kết quả kiểm thử HTTP thật và SQL Server ở trên được ghi riêng, không gộp với kết quả automated/mock tests.

### Giới hạn còn lại

- `size_bytes` là JSON number trong response upload nhưng là string trong metadata listing.
- Chưa có cơ chế tự đối soát/thu gom file mồ côi sau kết quả commit SQL không xác định hoặc tiến trình dừng bất ngờ; cần đối soát trước khi retry trong tình huống commit không rõ.
- Chưa thực hiện kiểm thử tải đồng thời hoặc tải nhiều file.
- Kiểm tra chữ ký file không phải quét antivirus.
- Tích hợp frontend Sprint 2 nằm ngoài phạm vi nghiệm thu của task này.
- Không tuyên bố các tình huống chưa kiểm thử là đạt.

### Trách nhiệm tích hợp

- Người phụ trách tích hợp vẫn cần xác minh tích hợp Sprint 2 đầy đủ trên môi trường tích hợp, bao gồm các luồng frontend và hồi quy liên quan; kiểm thử của task này không thay thế nghiệm thu toàn Sprint 2.
- Khi tích hợp, tiếp tục dùng đúng hợp đồng API và middleware phiên hiện có. Không chạy lại `01_schema.sql` để cài task này.
- Khi Minh thay API chi tiết văn bản bằng procedure mới có VIEW, bỏ log VIEW trùng của getter Sprint 1.
