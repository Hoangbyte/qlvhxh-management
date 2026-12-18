# Đặc tả nghiệp vụ văn bản, cấp số và phân quyền — Sprint 2

**Hệ thống quản lý điều hành Phòng Văn hóa – Xã hội (QLVHXH)**  

> **THÔNG TIN QUẢN TRỊ DỰ ÁN (WBS: 2.1.1)**
> - **Nhiệm vụ:** Chốt trường dữ liệu, số văn bản và quyền truy cập.
> - **Người thực hiện:** Hải (Project Manager / Phân tích nghiệp vụ).
> - **Đội ngũ phối hợp & bàn giao:** Đăng (Database), Minh & Kiên (Backend), Lâm & Hưng (Frontend), Hoàng (Bảo mật & Tích hợp), Hiếu (Kiểm thử).
> - **Căn cứ pháp lý:** Nghị định số 30/2020/NĐ-CP về công tác văn thư; Luật Bảo vệ bí mật nhà nước (VBHN 170/2026/VBHN-LQ-VPQH; Nghị định 63/2026/NĐ-CP).
---

### Phạm vi Sprint 2

- **F09–F12:** Tiếp nhận, vào sổ, tra cứu, kiểm soát truy cập và chỉ đạo luân chuyển văn bản đến.
- **F13–F16:** Soạn thảo, trình ký, duyệt, ghi nhận ký, cấp số, phát hành và theo dõi chuyển phát văn bản đi.
- **Phạm vi dữ liệu:** Sprint 2 áp dụng cho văn bản thường, tài liệu hạn chế nội bộ và dữ liệu giả lập cho luồng bí mật nhà nước. Mục 4.6 nêu các quyết định cần đơn vị xác nhận trước khi đưa vào vận hành chính thức.

---

## MỤC 1: DANH SÁCH TRƯỜNG DỮ LIỆU VÀ TÍNH BẮT BUỘC (DATA FIELDS & VALIDATION)

Hệ thống quản lý thống nhất toàn bộ văn bản trong bảng trung tâm `dbo.documents`, kết nối chặt chẽ với các bảng vệ tinh chuyên trách.

### 1.1. Danh mục trường dữ liệu bảng trung tâm `dbo.documents`

| Nhóm dữ liệu | Tên trường (Field Name) | Kiểu dữ liệu | Bắt buộc | Ràng buộc / Mặc định | Diễn giải nghiệp vụ chi tiết |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **Định danh & Chiều** | `document_id` | `INT IDENTITY` | Có (PK) | Tự tăng từ 1 | Mã định danh duy nhất của văn bản trên toàn hệ thống. |
| | `direction` | `CHAR(3)` | Có | `IN` hoặc `OUT` | Chiều văn bản: `IN` (Văn bản đến), `OUT` (Văn bản đi / dự thảo). |
| | `managing_org_id` | `INT` | Có | FK `dbo.organizations` | Cơ quan quản lý sổ / đơn vị tiếp nhận (mặc định: Phòng VH-XH). |
| **Sổ & Cấp số** | `book_id` | `INT` | Khi vào sổ | FK `dbo.document_books` | ID sổ văn bản lưu trữ. Bắt buộc kể từ khi vào sổ đến hoặc cấp số đi. |
| | `book_number` | `INT` | Khi vào sổ | `> 0`, duy nhất theo năm | Số thứ tự trong sổ. Tự động tăng nguyên tử qua `sp_next_book_number`. |
| | `symbol` | `NVARCHAR(60)` | Tùy chiều | Đến: Gốc; Đi: Cấp | Số ký hiệu văn bản. Đến: lưu số gốc nơi gửi; Đi: `{số}/{loại}-{cơ quan}`. |
| **Thuộc tính văn bản**| `doc_type_id` | `INT` | Có | FK `dbo.document_types` | Loại văn bản (QĐ, CV, TB, BC, KH, TTr, GM). |
| | `summary` | `NVARCHAR(500)` | Có | 1–500 ký tự | Trích yếu nội dung văn bản (đã loại bỏ khoảng trắng thừa đầu/cuối). |
| | `field_id` | `INT` | Có | FK `dbo.fields` (1–6) | Lĩnh vực: 1-Nội vụ, 2-Y tế, 3-Giáo dục, 4-VHXH, 5-KHCN, 6-DTTG. |
| | `urgency` | `VARCHAR(10)` | Có | DF `'NORMAL'` | Độ khẩn: `NORMAL` (Thường), `URGENT` (Khẩn), `EXPRESS` (Hỏa tốc). |
| | `access_class` | `VARCHAR(15)` | Có | DF `'PUBLIC'` | Mức tiếp cận: `PUBLIC` (Thường), `RESTRICTED` (Hạn chế nội bộ). |
| | `state_secret_level`| `VARCHAR(15)` | Có | DF `'NONE'` | Độ mật nhà nước: `NONE`, `CONFIDENTIAL`, `SECRET`, `TOP_SECRET`. |
| | `status` | `VARCHAR(20)` | Có | Theo vòng đời | Đến: `RECEIVED` ➔ `COMPLETED`; Đi: `DRAFT` ➔ `ISSUED`, `CANCELLED`. |
| | `due_date` | `DATE` | Không | `yyyy-MM-dd` | Hạn xử lý. Căn cứ tính toán thẻ quá hạn, sắp hạn theo ngày làm việc. |
| **Văn bản đến (`IN`)** | `issuing_org_id` | `INT` | Có (với IN) | FK `dbo.organizations` | Cơ quan ban hành gửi đến. Nếu thiếu số/ngày, lưu lý do xác minh. |
| | `issued_date` | `DATE` | Có (với IN) | `yyyy-MM-dd` | Ngày ban hành ghi trên văn bản đến gốc. |
| | `signer_name` | `NVARCHAR(100)`| Không | Chuỗi ký tự | Họ tên, chức vụ người ký trên văn bản đến gốc. |
| | `received_at` | `DATETIME2(0)` | Có (với IN) | DF `SYSDATETIME()` | Thời điểm nhận thực tế tại bộ phận tiếp nhận. Không bị ghi đè. |
| | `registered_at` | `DATETIME2(0)` | Khi vào sổ | Thời điểm vào sổ | Thời điểm cán bộ văn thư thực hiện thao tác cấp số vào sổ. |
| | `registered_by` | `INT` | Khi vào sổ | FK `dbo.users` | Cán bộ văn thư thực hiện vào sổ đến. |
| **Văn bản đi (`OUT`)**| `current_version_no`| `INT` | Có | DF `0` (tăng từ 1) | Phiên bản dự thảo hiện hành. Khóa nội dung khi chuyển trình ký. |
| | `signed_by` | `INT` | Khi ký | FK `dbo.users` | Lãnh đạo có thẩm quyền duyệt ký điện tử văn bản đi. |
| | `signed_at` | `DATETIME2(0)` | Khi ký | Thời điểm ký | Thời điểm ghi nhận chữ ký hợp lệ của người có thẩm quyền. |
| | `issued_date` | `DATE` | Khi cấp số | `yyyy-MM-dd` | Ngày ban hành chính thức, xác lập tại thời điểm cấp số đi. |
| | `issued_at` | `DATETIME2(0)` | Khi phát hành| Lần gửi đầu tiên | Thời điểm bàn giao văn bản phát hành đầu tiên cho nơi nhận. |
| | `issued_by` | `INT` | Khi phát hành| FK `dbo.users` | Cán bộ chịu trách nhiệm phát hành văn bản đi. |
| **Kiểm soát & Khóa** | `created_by` | `INT` | Có | FK `dbo.users` | Người tiếp nhận văn bản đến hoặc người soạn thảo dự thảo đi. |
| | `created_at` | `DATETIME2(0)` | Có | DF `SYSDATETIME()` | Thời điểm tạo bản ghi. |
| | `updated_by` | `INT` | Không | FK `dbo.users` | Người cập nhật thông tin gần nhất. |
| | `updated_at` | `DATETIME2(0)` | Không | Thời điểm sửa | Thời điểm cập nhật thông tin gần nhất. |
| | `row_ver` | `ROWVERSION` | Tự động | Concurrency Token | Khóa lạc quan chống xung đột cập nhật đồng thời (`HTTP 409`). |

---

### 1.2. Các bảng thực thể liên kết phụ trợ

- **`dbo.document_books` (Sổ văn bản):** Xác định theo `managing_org_id`, năm `book_year`, chiều `direction` (`IN`/`OUT`) và mã sổ `code` (`SDEN`, `SDI`, `SDEN_MAT`, `SDI_MAT`). Trường `last_number` lưu số cuối cùng đã cấp; `is_active` đánh dấu mở/khóa sổ.
- **`dbo.document_types` (Loại văn bản):** Danh mục chuẩn: Quyết định (`QĐ`), Công văn (`CV`), Thông báo (`TB`), Báo cáo (`BC`), Kế hoạch (`KH`), Tờ trình (`TTr`), Giấy mời (`GM`). Trường `abbreviation` dùng để sinh số ký hiệu.
- **`dbo.document_versions` (Phiên bản dự thảo):** Lưu vết toàn diện lịch sử soạn thảo: `version_no`, `change_note`, `created_by`, `created_at`. Khóa cố định phiên bản khi đã gửi trình duyệt.
- **`dbo.document_handlings` (Luân chuyển & Chỉ đạo):** Lưu tiến trình xử lý văn bản đến: `from_user_id`, `to_user_id`, `handling_type` (`DIRECTION` - chỉ đạo, `MAIN` - chủ trì, `COORDINATE` - phối hợp, `INFO` - để biết), `instruction`, `due_date`, `status` (`PENDING`, `DONE`, `RECALLED`), thời điểm thu hồi hoặc hoàn thành.
- **`dbo.approval_requests` (Trình ký & Phê duyệt):** Lưu vết yêu cầu duyệt dự thảo: `version_id`, `submitted_by`, `approver_id`, `status` (`PENDING`, `APPROVED`, `RETURNED`, `CANCELLED`), `decision_note` (bắt buộc khi trả lại), `via_delegation_id` (căn cứ ủy quyền).
- **`dbo.attachments` (Tệp đính kèm):** Lưu tệp: `original_name`, `stored_name` (GUID ngẫu nhiên), `storage_path` (đường dẫn nội bộ bí mật), `mime_type`, `size_bytes`, mã `sha256`, `uploaded_by`.
- **`dbo.document_recipients` (Nơi nhận & Chuyển phát):** Quản lý chi tiết từng nơi nhận: `org_id` hoặc `user_id`, kênh gửi (`channel`), trạng thái gửi (`PENDING`, `DELIVERED`, `CONFIRMED`, `FAILED`, `UNKNOWN`), thời điểm gửi và chứng cứ bàn giao.
- **`dbo.document_access_grants` (Cấp quyền tiếp cận đích danh):** Quản lý quyền truy cập hồ sơ hạn chế: `document_id`, `user_id`, `granted_by`, `granted_at`, `expires_at`.

---

### 1.3. Bảng kiểm tra hợp lệ (Validation) và kết quả API

| Tình huống / Ràng buộc kiểm tra | Cấp thực thi | Mã lỗi SQL | Mã lỗi API | Kết quả & Hành vi hệ thống |
| :--- | :---: | :---: | :---: | :--- |
| Thiếu trường bắt buộc, trích yếu trống hoặc > 500 ký tự | Backend / DB | `50400` | `BAD_REQUEST` | Từ chối lưu, trả rõ trường vi phạm. |
| Trả lại dự thảo nhưng không nhập lý do (`decision_note`) | Check Constraint | `50400` | `BAD_REQUEST` | Bắt buộc nhập ý kiến chỉ đạo / lý do trả về sửa. |
| Chọn sai sổ, sai năm tiếp nhận hoặc sổ đã khóa | SP Logic | `50400` | `BAD_REQUEST` | Báo lỗi không đúng sổ niên hạn hoặc sổ đã đóng. |
| Hồ sơ không tồn tại hoặc người dùng không có quyền xem | SP / Filter | `50404` | `NOT_FOUND` | Trả `404` (không phân biệt giữa không có và bị ẩn quyền). |
| Có quyền xem hồ sơ nhưng không có quyền tải tệp | Auth Middleware | `50403` | `FORBIDDEN` | Xem được trích yếu, chặn tải tệp nội dung. |
| Trùng lặp văn bản đến (`issuing_org_id` + `symbol` + `issued_date`) | Unique Index | `50409` | `CONFLICT` | Báo trùng. Nếu người dùng có quyền, cho phép ghi nhận lần nhận bổ sung. |
| Xung đột cập nhật đồng thời (`row_ver` mismatch) | Optimistic Lock | `50409` | `CONFLICT` | Dữ liệu đã thay đổi bởi phiên khác, yêu cầu tải lại. |
| Gửi lại cùng yêu cầu cấp số đã thành công (Idempotency) | Idempotent Key | — | `200 OK` | Kiểm tra quyền, trả lại đúng kết quả số đã cấp trước đó. Nếu cùng khóa nhưng khác nội dung, trả `409 CONFLICT`. |

---

## MỤC 2: QUY TẮC CẤP SỐ VĂN BẢN (SỐ ĐẾN & SỐ ĐI)

Tuân thủ nghiêm ngặt **Nghị định số 30/2020/NĐ-CP (Điều 15–22 và Phụ lục I)**.

### 2.1. Quản lý sổ theo năm

1. **Nguyên tắc định danh sổ:** Sổ được xác định duy nhất theo bộ tứ: `(managing_org_id, book_year, direction, code)`. Mỗi sổ năm có dãy số độc lập bắt đầu từ `01`. Văn bản giấy và văn bản điện tử dùng chung một dãy số thống nhất theo từng sổ.
2. **Khóa sổ & Xử lý cuối năm:** Hết năm hành chính, sổ chuyển sang trạng thái khóa (`is_active = 0`). Hồ sơ đã cấp số năm cũ còn tồn chuyển người phụ trách sổ xử lý ngoại lệ theo quy trình được phê duyệt có lưu vết.

### 2.2. Quy trình cấp số văn bản đến

- **Tách bạch thời điểm:** `received_at` là thời điểm tiếp nhận thực tế tại Việt Nam (không được ghi đè khi vào sổ). `registered_at` là thời điểm cán bộ văn thư thực hiện cấp số vào sổ. Năm của sổ đến lấy theo năm của ngày tiếp nhận thực tế.
- **Xử lý tình huống giao thời cuối năm (31/12 ➔ 02/01):**
  - Văn bản nhận ngày 31/12 và vào sổ ngày 02/01: Chỉ được lấy số của sổ năm cũ nếu sổ năm đó còn mở hợp lệ và bảo toàn trình tự tiếp nhận.
  - Nếu sổ năm cũ đã khóa hoặc có nguy cơ đảo lộn trình tự số: Giữ trạng thái `RECEIVED`, chưa cấp số và chuyển người phụ trách sổ xử lý ngoại lệ có ghi nhật ký kiểm toán.
- **Cơ chế chống trùng lặp nâng cao:** Chuẩn hóa bộ ba `(issuing_org_id, symbol, issued_date)` để phát hiện trùng. Nếu là bản gửi lại của cùng văn bản đã có, hệ thống ghi thêm lần nhận trên hồ sơ trước đó thay vì tạo bản ghi rác. Nếu thiếu số hiệu hoặc ngày gốc, văn thư phải xác minh trước khi vào sổ.

### 2.3. Quy trình cấp số, số ký hiệu và chuyển phát văn bản đi

- **Công thức ghép số ký hiệu chuẩn hành chính:**
  - *Văn bản có tên loại do Phòng ban hành:*  
    $$\text{symbol} = \text{book\_number} + \text{"/"} + \text{dt.abbreviation} + \text{"-"} + \text{DEPARTMENT\_SYMBOL}$$  
    *(Ví dụ: `08/BC-VHXH`, `15/QĐ-VHXH`)*.
  - *Công văn do UBND ban hành, Phòng tham mưu soạn thảo:*  
    $$\text{symbol} = \text{book\_number} + \text{"/UBND-"} + \text{DEPARTMENT\_SYMBOL}$$  
    *(Ví dụ: `42/UBND-VHXH`)*.
  - *Quy tắc hiển thị số:* Số thứ tự dưới 10 bắt buộc có số 0 dẫn đầu (`01`, `08`, `09`).
- **Giao dịch cấp số nguyên tử:** Trong cùng một transaction CSDL, kiểm tra trạng thái (`status = SIGNED` hoặc `APPROVED`), quyền người thực hiện, khóa dòng sổ với `WITH (UPDLOCK, ROWLOCK)`, tăng số `last_number = last_number + 1`, sinh số ký hiệu và ghi Audit Log. Giao dịch lỗi sẽ rollback toàn phần, không bao giờ để lại số cấp dở dang.
- **Theo dõi chuyển phát riêng từng nơi nhận (`dbo.document_recipients`):**
  - Quản lý trạng thái độc lập: `WAITING` (Chờ gửi), `DELIVERED` (Đã bàn giao), `CONFIRMED` (Đã nhận), `FAILED` (Thất bại), `UNKNOWN` (Chưa xác định).
  - Hồ sơ có thể đã `ISSUED` dù vẫn còn nơi nhận chưa thành công. Khi gửi lại nơi lỗi, giữ nguyên số, ngày và bản phát hành đã chốt.
- **Thời hạn phát hành:** Cảnh báo văn thư theo mốc: Văn bản thường phải phát hành trong ngày ký hoặc chậm nhất vào ngày làm việc tiếp theo. Văn bản khẩn, hỏa tốc phải phát hành và gửi ngay sau khi ký.
- **Xử lý sai sót sau phát hành:** Sai sót nội dung xử lý bằng văn bản sửa đổi/thay thế; sai sót thể thức xử lý bằng công văn đính chính; thu hồi văn bản phải có quyết định thu hồi và chặn các lượt gửi tiếp theo.

---

## MỤC 3: CƠ CHẾ XỬ LÝ VĂN BẢN MẬT (SECURITY & CONFIDENTIALITY)

Tuân thủ **Luật Bảo vệ bí mật nhà nước (VBHN 170/2026/VBHN-LQ-VPQH; Nghị định 63/2026/NĐ-CP)**.

### 3.1. Phân loại và điều kiện tiếp cận

| Phân loại | Xem trích yếu & thông tin hồ sơ | Mở, xem trước hoặc tải tệp đính kèm |
| :--- | :--- | :--- |
| **Văn bản Thường** (`PUBLIC`) | Theo quyền tra cứu F10. Với văn bản đi chưa phát hành: chỉ người soạn, người được giao duyệt/ký và văn thư mới được xem. | Có quyền xem hồ sơ và thuộc phiên bản được phép đọc. |
| **Hạn chế nội bộ** (`RESTRICTED`) | Phải có căn cứ hợp lệ cho đúng hồ sơ theo ma trận mục 3.2. | Có quyền xem hồ sơ VÀ có căn cứ cho phép đọc nội dung tệp. |
| **Bí mật nhà nước** (`STATE_SECRET`) | Kiểm tra theo môi trường được phép xử lý, phạm vi lưu hành và thẩm quyền ghi trên hồ sơ. | Kiểm tra quyền đọc nội dung riêng, áp dụng quy định bảo mật vật lý/mạng riêng. |

- **Tách bạch 2 trường bảo mật:** `access_class` (thường, hạn chế nội bộ) tách biệt với `state_secret_level` (`NONE`, `CONFIDENTIAL` - Mật, `SECRET` - Tối mật, `TOP_SECRET` - Tuyệt mật).
- **Phạm vi thử nghiệm:** Sprint 2 sử dụng dữ liệu giả lập để kiểm thử luồng nghiệp vụ bí mật nhà nước, không đưa dữ liệu mật thật lên môi trường chưa được chứng nhận an toàn thông tin.

### 3.2. Ma trận căn cứ tiếp cận hồ sơ hạn chế nội bộ

| Căn cứ tiếp cận | Điều kiện áp dụng và thời điểm chấm dứt |
| :--- | :--- |
| **PCT hoặc TP** | Toàn quyền trong phạm vi cơ quan/lĩnh vực phụ trách. |
| **PTP được ủy quyền** | Chỉ được xem/tải khi có ủy quyền còn hiệu lực với cờ `can_view_confidential = 1`. |
| **Người tiếp nhận / Người soạn** | Được tiếp cận trong giai đoạn tiếp nhận hoặc soạn thảo do mình phụ trách. |
| **Người được giao xử lý / duyệt / ký / văn thư** | Theo phân công trong `document_handlings`, `approval_requests`. Chấm dứt khi hoàn thành, bị thu hồi hoặc hết hạn. |
| **Người được cấp quyền đích danh** | Ghi nhận trong `dbo.document_access_grants` (do Lãnh đạo cấp, có thời hạn `expires_at`). |

### 3.3. Bảo mật lưu trữ và truy cập tệp vật lý

- **Ẩn danh file máy chủ:** Tệp tải lên được lưu bằng mã GUID ngẫu nhiên (`stored_name`), đường dẫn vật lý `storage_path` giấu kín, không tạo URL public.
- **Endpoint xác thực:** Tải file qua `GET /api/documents/:id/attachments/:attachment_id`. Hệ thống kiểm tra hàm `fn_visible_documents`, nếu cờ `can_download = 0`, lập tức trả về `HTTP 403 FORBIDDEN`.
- **Ghi vết xâm phạm:** Mọi hành vi truy cập trái phép tự động ghi vào `dbo.audit_logs` với action `'ACCESS_DENIED'`, lưu User ID, IP và thời điểm.

---

## MỤC 4: QUYỀN TRUY CẬP VÀ VÒNG ĐỜI CHỈNH SỬA (PERMISSIONS & LIFECYCLE)

### 4.1. Vòng đời trạng thái văn bản đến

$$\text{Chưa có hồ sơ} \xrightarrow{\text{Tiếp nhận (VT)}} \text{RECEIVED} \xrightarrow{\text{Vào sổ (F09)}} \text{REGISTERED} \xrightarrow{\text{Trình chỉ đạo (F12)}} \text{WAIT\_DIRECTION} \xrightarrow{\text{Giao việc (F12)}} \begin{cases} \text{PROCESSING (Chủ trì / Phối hợp)} \xrightarrow{\text{Hoàn thành}} \text{COMPLETED} \\ \text{Chuyển để biết} \xrightarrow{\text{Đã nhận}} \text{COMPLETED} \end{cases}$$

- **Mở lại hồ sơ:** Lãnh đạo có thể chuyển từ `COMPLETED` về lại `WAIT_DIRECTION` nếu có chỉ đạo mới (lưu lý do).
- **Mức độ khẩn:** Thường, Khẩn, Thượng khẩn, Hỏa tốc. Ba mức sau bắt buộc ưu tiên xử lý ngay khi tiếp nhận.

### 4.2. Vòng đời trạng thái văn bản đi và dự thảo

$$\text{DRAFT (v1)} \xrightarrow{\text{Trình duyệt (F14)}} \text{PENDING\_APPROVAL} \overset{\text{Trả lại (bắt buộc lý do)}}{\underset{\text{Duyệt nội bộ}}{\rightleftharpoons}} \begin{cases} \text{RETURNED} \rightarrow \text{Sửa (v2)} \rightarrow \text{Trình lại} \\ \text{APPROVED} \xrightarrow{\text{Ký duyệt (F15)}} \text{SIGNED} \xrightarrow{\text{Cấp số (F16)}} \text{NUMBERED} \xrightarrow{\text{Thể thức}} \text{READY\_TO\_SEND} \xrightarrow{\text{Bàn giao}} \text{ISSUED} \end{cases}$$

- **Rút trình:** Người soạn được rút dự thảo khi ở `PENDING_APPROVAL` (chuyển về `DRAFT`).
- **Hủy dự thảo:** Khi ở `DRAFT` hoặc `RETURNED`, người soạn được hủy dự thảo (`CANCELLED`).
- **Gửi lại:** Tại `READY_TO_SEND` hoặc `ISSUED`, nếu có nơi nhận thất bại, cho phép gửi lại giữ nguyên số/ngày.

### 4.3. Ma trận phân quyền 9 vai trò trên chức năng F09–F16

> **Quy ước:** **ĐV**: Đơn vị phụ trách | **M**: Mảng phân công | **CM**: Chính mình tạo | **G**: Được giao việc | **VT**: Phân công văn thư | **U**: Cần ủy quyền còn hiệu lực | **TQ**: Thẩm quyền ký theo quy chế | **—**: Không có quyền.

| Chức năng và Thao tác | PCT | TP | PTP | CV_NV | CV_YT | CV_GD | CV_VHXH | CV_KHCN | CV_DTTG |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **F09 Tiếp nhận, sửa trước vào sổ** | — | — | — | **VT** | — | — | — | — | — |
| **F09 Vào sổ văn bản đến** | — | **VT trong ĐV\*** | — | **VT** | — | — | — | — | — |
| **F10 Tra cứu, xem chi tiết** | ĐV | ĐV | M / G / VT\* | M / G / VT | M / G | M / G | M / G | M / G | M / G |
| **F11 Xem tệp hạn chế, tải tệp** | §3 | §3 | §3 | §3 | §3 | §3 | §3 | §3 | §3 |
| **F12 Trình chỉ đạo** | — | VT trong ĐV\* | — | **VT** | — | — | — | — | — |
| **F12 Chỉ đạo, giao, thu hồi, duyệt xong**| ĐV | ĐV | M | — | — | — | — | — | — |
| **F12 Báo cáo kết quả, xác nhận đọc** | G | G | G | G | G | G | G | G | G |
| **F13 Tạo, sửa, hủy dự thảo** | — | CM trong ĐV | CM trong M | CM trong M | CM trong M | CM trong M | CM trong M | CM trong M | CM trong M |
| **F14 Trình, rút trình, trình lại** | — | CM trong ĐV | CM trong M | CM trong M | CM trong M | CM trong M | CM trong M | CM trong M | CM trong M |
| **F15 Duyệt nội bộ, trả lại dự thảo** | G | G | **G + U** | — | — | — | — | — | — |
| **F15 Ký hoặc xác nhận chữ ký** | TQ | TQ | **TQ + U** | — | — | — | — | — | — |
| **F16 Cấp số, làm thủ tục, phát hành** | VT\* | VT\* | **VT + U\*** | **VT** | — | — | — | — | — |
| **F16 Ghi nhận đính chính, thay thế, thu hồi**| VT\* | VT\* | **VT + U\*** | **VT** | — | — | — | — | — |

*\* Phương án nghiệm thu mặc định: CV_NV đảm nhiệm vai trò Văn thư (VT). Nhánh Lãnh đạo có dấu sao chỉ mở khi có văn bản phân công cụ thể.*

### 4.4. Khóa hồ sơ, hiệu chỉnh và kiểm toán

- **Khóa bất biến:** Sau khi vào sổ đến hoặc cấp số đi, các trường định danh pháp lý (`book_id`, `book_number`, `symbol`, `issuing_org_id`, `issued_date`, `received_at`) bị khóa cứng (Read-only).
- **Hiệu chỉnh hành chính:** TP hoặc CV_NV văn thư được phép sửa trích yếu, lĩnh vực, độ khẩn, hạn xử lý khi có sai sót nhập liệu (bắt buộc lưu giá trị cũ/mới và lý do).
- **Optimistic Locking:** Sử dụng trường `row_ver` để chặn xung đột ghi đè dữ liệu.
- **Kiểm toán toàn diện (`dbo.audit_logs`):** Ghi nhận mọi thao tác: `REGISTER`, `DIRECT`, `SUBMIT`, `APPROVE`, `RETURN`, `SIGN`, `ISSUE`, `UPDATE`, `DOWNLOAD`, `ACCESS_DENIED`.

### 4.5. Bộ 12 Tiêu chí nghiệm thu (Acceptance Test Cases)

| Mã | Tình huống kiểm thử | Kết quả mong đợi |
| :---: | :--- | :--- |
| **NT-01** | Thử phân quyền đủ 9 vai trò và CV_NV có/thiếu vai trò văn thư | Quyền khớp ma trận 4.3. Quyền duyệt lãnh đạo không tự động kiêm quyền cấp số/phát hành. |
| **NT-02** | Nhận 31/12, vào sổ 02/01 (sổ cũ mở vs sổ cũ khóa) | Giữ nguyên ngày nhận 31/12. Nếu sổ mở hợp lệ thì cấp số năm cũ; nếu sổ khóa thì chuyển xử lý ngoại lệ. |
| **NT-03** | Hai client đồng thời cùng vào sổ / cấp số; thử gửi lại | Mỗi hồ sơ nhận tối đa 1 số duy nhất, không trùng. Lệnh lặp trả kết quả cũ (Idempotent). |
| **NT-04** | Tiếp nhận lại công văn trùng; tiếp nhận bản thiếu số | Ghi thêm lần nhận trên hồ sơ cũ. Bản thiếu số phải yêu cầu xác minh trước khi vào sổ. |
| **NT-05** | PTP hết hạn ủy quyền trên hồ sơ hạn chế; chỉ mất quyền tải | Mất quyền xem thì ẩn khỏi danh sách. Mất quyền tải thì xem được trích yếu nhưng tải tệp trả `403`. |
| **NT-06** | Luân chuyển chỉ đạo: chuyển để biết vs giao chủ trì, phối hợp | Luồng để biết hoàn tất khi chuyển xong. Luồng xử lý chỉ hoàn tất khi có kết quả chủ trì và lãnh đạo xác nhận. |
| **NT-07** | Trả lại dự thảo thiếu lý do; ký nhầm phiên bản; cấp số khi chưa ký | Hệ thống chặn và trả mã lỗi `400 BAD_REQUEST` tương ứng. |
| **NT-08** | Cấp số cho Báo cáo (Phòng ban hành) và Công văn (UBND ban hành) | Sinh đúng mẫu: Báo cáo `08/BC-VHXH`; Công văn `42/UBND-VHXH`. Số dưới 10 có số 0 dẫn đầu. |
| **NT-09** | Gửi văn bản cho 2 nơi nhận, 1 nơi bị lỗi mạng | Theo dõi trạng thái riêng từng nơi. Gửi lại riêng nơi lỗi, giữ nguyên số và ngày ban hành đã chốt. |
| **NT-10** | Đính chính, thay thế, thu hồi văn bản đã phát hành | Giữ bản gốc, liên kết văn bản sửa đổi/thay thế. Thu hồi chặn các lượt gửi tiếp theo. |
| **NT-11** | Tiếp nhận văn bản Thượng khẩn, Hỏa tốc | Hiển thị nổi bật nhãn độ khẩn, ưu tiên xếp đầu danh sách tiếp nhận và trình duyệt. |
| **NT-12** | Kiểm thử tài liệu hạn chế nội bộ và bí mật nhà nước giả lập | Phân loại và kiểm tra quyền độc lập. Môi trường Sprint 2 chỉ sử dụng dữ liệu giả lập an toàn. |

### 4.6. Quyết định cần đơn vị xác nhận trước khi vận hành chính thức

| Nội dung | Phương án áp dụng trong Sprint 2 | Cấp có thẩm quyền xác nhận |
| :--- | :--- | :--- |
| **Phân công vai trò Văn thư** | Mặc định giao cho Chuyên viên Nội vụ (`CV_NV`). Nhánh Lãnh đạo chờ văn bản ủy quyền. | Trưởng phòng VH-XH |
| **Cơ quan ban hành & Ký hiệu** | Kiểm thử riêng 2 luồng: Phòng ban hành (`VHXH`) và UBND ban hành (`UBND-VHXH`). | Văn phòng UBND & Trưởng phòng |
| **Chữ ký số & Kênh chuyển phát** | Thử nghiệm bằng chứng cứ ký điện tử mô phỏng và kênh gửi nội bộ. | Đơn vị quản trị CNTT |
| **Xử lý số tồn chuyển năm** | Đưa hồ sơ qua năm vào danh sách ngoại lệ để người quản lý sổ duyệt cấp số. | Trưởng phòng & Cán bộ phụ trách sổ |
| **Luồng Bí mật nhà nước thật** | Thử nghiệm bằng dữ liệu giả lập. Xác nhận môi trường mạng trước khi đưa văn bản mật thật vào. | Hội đồng Bảo vệ Bí mật nhà nước |