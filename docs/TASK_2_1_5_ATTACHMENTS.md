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
- Không đóng gói/không tự chạy migration. Không chạy lại 01_schema.sql để cài task này.
- Giữ database/05_app_permissions.sql. Sau migration, quản trị viên review và chạy 07_attachment_app_permissions.sql với database user phù hợp. File 07 cần đổi số nếu người tích hợp đã có file khác cùng thứ tự.
- SQL grant script mới chỉ rà soát tĩnh, chưa chạy trên SQL Server thật.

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

## Xác minh đã chạy

- 12 test mới dùng filesystem tạm và SQL giả lập: ID/tên, MIME/dung lượng/chữ ký, identity từ phiên, visibility, cleanup SQL reject, timeout không rõ commit, metadata whitelist, cặp ID, quyền tải, path/symlink, stream và HTTP body parser.
- Kiểm thử hồi quy Sprint 1 và build frontend chạy sau thay đổi; xem kết quả trong file KIEM_TRA.txt của gói.
- Chưa chạy migration, chưa áp quyền SQL, chưa xác minh API với SQL Server thật. Không xem mock test là nghiệm thu database.

## Người tích hợp cần kiểm tra trên môi trường Sprint 2

1. Backup database; thử migration của Đăng trên bản sao và kiểm thử Sprint 1 trước.
2. Áp quyền object cần thiết bằng kết nối quản trị sau khi review.
3. Chọn văn bản demo phù hợp; upload PDF nhỏ bằng API và xác nhận file private + metadata + audit đúng user/role.
4. Kiểm tra xem danh sách/chi tiết, tải đúng nội dung; xem được nhưng không tải; ngoài quyền/lĩnh vực; sai cặp document/attachment ID.
5. Thử phần mở rộng sai, MIME sai, tệp rỗng, vượt dung lượng, trạng thái cấm upload/phiên bản cũ. Xác nhận metadata/file không thừa sau SQL từ chối xác định.
6. Kiểm tra audit VIEW/UPLOAD/DOWNLOAD/ACCESS_DENIED và Sprint 1 hồi quy. Khi Minh thay API chi tiết văn bản bằng procedure mới có VIEW, bỏ log VIEW trùng của getter Sprint 1.
7. Nối frontend ở nhánh phụ trách, không đổi page entry hoặc đưa dữ liệu mock vào task này.
