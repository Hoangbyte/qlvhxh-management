const { sql, getPool } = require("../config/db");
const { AppError } = require("../utils/apiResponse");
const { bufferToHex, hexToBuffer } = require("../utils/workflowHelpers");

const MAX_SQL_INT = 2147483647;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const VALID_DIRECTIONS = new Set(["IN", "OUT"]);
const VALID_SECURITY_LEVELS = new Set([
  "NORMAL",
  "RESTRICTED",
  "CONFIDENTIAL",
  "SECRET",
  "TOP_SECRET",
]);
const VALID_URGENCY_LEVELS = new Set([
  "NORMAL",
  "URGENT",
  "TOP_URGENT",
  "EXPRESS",
]);

function parseRequiredPositiveInt(value, fieldName) {
  if (
    value === undefined ||
    value === null ||
    value === "" ||
    (typeof value !== "string" && typeof value !== "number") ||
    !/^[1-9]\d*$/.test(String(value).trim())
  ) {
    throw new AppError(400, "BAD_REQUEST", `${fieldName} không hợp lệ.`, 50400);
  }
  const num = Number(String(value).trim());
  if (!Number.isSafeInteger(num) || num <= 0 || num > MAX_SQL_INT) {
    throw new AppError(400, "BAD_REQUEST", `${fieldName} không hợp lệ.`, 50400);
  }
  return num;
}

function parseOptionalPositiveInt(value, fieldName) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  return parseRequiredPositiveInt(value, fieldName);
}

function parseIsoDate(value, fieldName) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string" || !ISO_DATE_REGEX.test(value.trim())) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      `${fieldName} phải theo định dạng YYYY-MM-DD.`,
      50400,
    );
  }
  const trimmed = value.trim();
  const [year, month, day] = trimmed.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() + 1 !== month ||
    utc.getUTCDate() !== day
  ) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      `${fieldName} không phải ngày hợp lệ.`,
      50400,
    );
  }
  return trimmed;
}

function parseOptionalYear(value, fieldName = "Năm sổ văn bản") {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const year = parseRequiredPositiveInt(value, fieldName);
  if (year < 2000 || year > 2100) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      `${fieldName} phải nằm trong khoảng 2000–2100.`,
      50400,
    );
  }
  return year;
}

function formatDateOnly(value) {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value === "string") {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) {
      return match[1];
    }
    return value.slice(0, 10);
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  return String(value);
}

function normalizeDirection(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string") {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Chiều văn bản không hợp lệ (IN hoặc OUT).",
      50400,
    );
  }
  const normalized = value.trim().toUpperCase();
  if (!VALID_DIRECTIONS.has(normalized)) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Chiều văn bản không hợp lệ (IN hoặc OUT).",
      50400,
    );
  }
  return normalized;
}

function normalizeSecurityLevel(value, fallback = null) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }
  if (typeof value !== "string") {
    throw new AppError(400, "BAD_REQUEST", "Độ mật không hợp lệ.", 50400);
  }
  const normalized = value.trim().toUpperCase();
  if (!VALID_SECURITY_LEVELS.has(normalized)) {
    throw new AppError(400, "BAD_REQUEST", "Độ mật không hợp lệ.", 50400);
  }
  return normalized;
}

function normalizeUrgency(value, fallback = null) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }
  if (typeof value !== "string") {
    throw new AppError(400, "BAD_REQUEST", "Độ khẩn không hợp lệ.", 50400);
  }
  const normalized = value.trim().toUpperCase();
  if (!VALID_URGENCY_LEVELS.has(normalized)) {
    throw new AppError(400, "BAD_REQUEST", "Độ khẩn không hợp lệ.", 50400);
  }
  return normalized;
}

function normalizeOptionalString(value, maxLength, fieldName) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string") {
    throw new AppError(400, "BAD_REQUEST", `${fieldName} không hợp lệ.`, 50400);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return trimmed.slice(0, maxLength);
}

function normalizeIp(ipAddress) {
  if (!ipAddress || typeof ipAddress !== "string") {
    return null;
  }
  return ipAddress.trim().slice(0, 45) || null;
}

async function assertDocumentSearchPermission(pool, userId, roleId) {
  const permRes = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("function_code", sql.VarChar(40), "F10_DOCUMENT_SEARCH")
    .input("action", sql.Char(1), "X")
    .query(`
      SELECT dbo.fn_has_permission(@user_id, @role_id, @function_code, @action) AS allowed
    `);

  if (!permRes.recordset?.[0]?.allowed) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Vai trò hiện tại không có quyền tra cứu và xem văn bản.",
      50403,
    );
  }
}

async function searchDocuments({
  userId,
  roleId,
  direction,
  keyword,
  bookNumber,
  orgId,
  fieldId,
  docTypeId,
  status,
  dateFrom,
  dateTo,
  urgency,
  bookId,
  year,
  page = 1,
  pageSize = 20,
}) {
  const normalizedDirection = normalizeDirection(direction);
  // 2.1.4: lọc thêm theo độ khẩn, sổ, năm (sp_search_documents của 2.1.2 đã hỗ trợ)
  const normalizedUrgencyFilter = normalizeUrgency(urgency, null);
  const parsedBookId = parseOptionalPositiveInt(bookId, "Mã sổ văn bản (book_id)");
  const parsedYear = parseOptionalYear(year, "Năm");
  const parsedBookNumber = parseOptionalPositiveInt(bookNumber, "Số văn bản");
  const parsedOrgId = parseOptionalPositiveInt(orgId, "Cơ quan ban hành");
  const parsedFieldId = parseOptionalPositiveInt(fieldId, "Mã lĩnh vực");
  const parsedDocTypeId = parseOptionalPositiveInt(docTypeId, "Loại văn bản");
  const parsedDateFrom = parseIsoDate(dateFrom, "Từ ngày (date_from)");
  const parsedDateTo = parseIsoDate(dateTo, "Đến ngày (date_to)");

  if (parsedDateFrom && parsedDateTo && parsedDateFrom > parsedDateTo) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.",
      50400,
    );
  }

  const normalizedKeyword = normalizeOptionalString(
    keyword,
    200,
    "Từ khóa tìm kiếm",
  );
  let normalizedStatus = null;
  if (status !== undefined && status !== null && status !== "") {
    if (typeof status !== "string" || status.trim().length > 20) {
      throw new AppError(400, "BAD_REQUEST", "Trạng thái không hợp lệ.", 50400);
    }
    normalizedStatus = status.trim().toUpperCase();
  }

  const p = parseOptionalPositiveInt(page, "Trang") ?? 1;
  const rawPageSize =
    parseOptionalPositiveInt(pageSize, "Kích thước trang") ?? 20;
  const ps = Math.min(Math.max(rawPageSize, 1), 100);
  const offset = (p - 1) * ps;
  if (!Number.isSafeInteger(offset) || offset > MAX_SQL_INT) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Trang vượt quá giới hạn phân trang.",
      50400,
    );
  }

  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("direction", sql.Char(3), normalizedDirection)
    .input("keyword", sql.NVarChar(200), normalizedKeyword)
    .input("book_number", sql.Int, parsedBookNumber)
    .input("org_id", sql.Int, parsedOrgId)
    .input("field_id", sql.Int, parsedFieldId)
    .input("doc_type_id", sql.Int, parsedDocTypeId)
    .input("status", sql.VarChar(20), normalizedStatus)
    .input("date_from", sql.Date, parsedDateFrom)
    .input("date_to", sql.Date, parsedDateTo)
    .input("page", sql.Int, p)
    .input("page_size", sql.Int, ps)
    .input("urgency", sql.VarChar(10), normalizedUrgencyFilter)
    .input("book_id", sql.Int, parsedBookId)
    .input("year", sql.SmallInt, parsedYear)
    .execute("dbo.sp_search_documents");

  const rows = result.recordset || [];
  const totalRows = rows.length > 0 ? Number(rows[0].total_rows || 0) : 0;
  const items = rows.map(({ total_rows, ...item }) => item);

  return {
    items,
    meta: {
      page: p,
      page_size: ps,
      total_rows: totalRows,
    },
  };
}

// 2.1.4 / 2.2.3: danh mục cho biểu mẫu giao diện (loại văn bản, cơ quan ban hành, lĩnh vực),
// để frontend không phải tự khai báo mã cứng lệch với CSDL.
async function listDocumentLookups({ userId, roleId }) {
  const pool = await getPool();
  await assertDocumentSearchPermission(pool, userId, roleId);
  const result = await pool.request().query(`
    SELECT doc_type_id, code, name, abbreviation FROM dbo.document_types ORDER BY doc_type_id;
    SELECT org_id, name, short_name, org_type FROM dbo.organizations WHERE is_active = 1 ORDER BY org_id;
    SELECT field_id, code, name FROM dbo.fields WHERE is_active = 1 ORDER BY field_id;
  `);
  const [docTypes = [], organizations = [], fields = []] = result.recordsets || [];
  return { doc_types: docTypes, organizations, fields };
}

async function listDocumentBooks({ userId, roleId, direction, bookYear }) {
  const normalizedDirection = normalizeDirection(direction);
  const parsedBookYear = parseOptionalYear(bookYear);

  const pool = await getPool();
  await assertDocumentSearchPermission(pool, userId, roleId);

  const result = await pool
    .request()
    .input("direction", sql.Char(3), normalizedDirection)
    .input("book_year", sql.SmallInt, parsedBookYear)
    .query(`
      SELECT book_id, code, name, direction, book_year, last_number, is_active
      FROM dbo.document_books
      WHERE (@direction IS NULL OR direction = @direction)
        AND (@book_year IS NULL OR book_year = @book_year)
      ORDER BY book_year DESC, book_id ASC
    `);

  return result.recordset || [];
}

async function listIncomingRegister({ userId, roleId, bookYear, bookCode }) {
  const parsedBookYear = parseOptionalYear(bookYear);
  const normalizedBookCode = normalizeOptionalString(
    bookCode,
    20,
    "Mã sổ văn bản",
  );

  const pool = await getPool();
  await assertDocumentSearchPermission(pool, userId, roleId);

  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("book_year", sql.SmallInt, parsedBookYear)
    .input("book_code", sql.VarChar(20), normalizedBookCode)
    .query(`
      SELECT r.*, v.can_download
      FROM dbo.v_incoming_register r
      JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = r.document_id
      WHERE (@book_year IS NULL OR r.book_year = @book_year)
        AND (@book_code IS NULL OR r.book_code = @book_code)
      ORDER BY r.book_year DESC, r.so_den DESC
    `);

  return result.recordset || [];
}

async function listOutgoingRegister({ userId, roleId, bookYear, bookCode }) {
  const parsedBookYear = parseOptionalYear(bookYear);
  const normalizedBookCode = normalizeOptionalString(
    bookCode,
    20,
    "Mã sổ văn bản",
  );

  const pool = await getPool();
  await assertDocumentSearchPermission(pool, userId, roleId);

  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("book_year", sql.SmallInt, parsedBookYear)
    .input("book_code", sql.VarChar(20), normalizedBookCode)
    .query(`
      SELECT r.*, v.can_download
      FROM dbo.v_outgoing_register r
      JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = r.document_id
      WHERE (@book_year IS NULL OR r.book_year = @book_year)
        AND (@book_code IS NULL OR r.book_code = @book_code)
      ORDER BY r.book_year DESC, r.so_di DESC
    `);

  return result.recordset || [];
}

async function getDocumentDetail({ userId, roleId, documentId }) {
  const docId = parseRequiredPositiveInt(documentId, "Mã văn bản");
  const pool = await getPool();

  await assertDocumentSearchPermission(pool, userId, roleId);

  const docRes = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, docId)
    .query(`
      SELECT d.document_id, d.direction, d.book_id, b.code AS book_code, b.name AS book_name,
             d.book_number, d.symbol,
             COALESCE(d.symbol, CASE WHEN d.book_number IS NOT NULL
               THEN CONCAT(N'Số ', d.book_number) END, N'Chưa có số') AS reference,
             d.doc_type_id, dt.name AS doc_type_name, dt.name AS document_type_name,
             d.summary, d.field_id, f.name AS field_name,
             d.issuing_org_id, o.name AS issuing_org_name,
             d.issued_date, d.received_at, d.signer_name, d.signed_by, us.full_name AS signed_by_name,
             d.security_level, d.urgency, d.status, d.due_date,
             d.current_version_no, d.issued_at, d.issued_by, ui.full_name AS issued_by_name,
             d.created_by, uc.full_name AS created_by_name, d.created_at,
             d.access_class, d.state_secret_level, d.page_count, d.copy_count,
             d.received_via, d.note, d.verification_note, d.registered_at, d.row_ver,
             v.can_download, v.is_related
      FROM dbo.documents d
      JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = d.document_id
      JOIN dbo.document_types dt ON dt.doc_type_id = d.doc_type_id
      JOIN dbo.fields f ON f.field_id = d.field_id
      JOIN dbo.users uc ON uc.user_id = d.created_by
      LEFT JOIN dbo.document_books b ON b.book_id = d.book_id
      LEFT JOIN dbo.organizations o ON o.org_id = d.issuing_org_id
      LEFT JOIN dbo.users us ON us.user_id = d.signed_by
      LEFT JOIN dbo.users ui ON ui.user_id = d.issued_by
      WHERE d.document_id = @document_id
    `);

  const doc = docRes.recordset?.[0];
  if (!doc) {
    // LỖI-09 (đặc tả §1.3): không tồn tại hoặc ngoài quyền xem đều trả 404,
    // để người ngoài quyền không dò được văn bản mật nào đang tồn tại.
    throw new AppError(
      404,
      "NOT_FOUND",
      "Không tìm thấy văn bản hoặc bạn không có quyền xem.",
      50404,
    );
  }

  const canDownload = Boolean(doc.can_download);
  const [handlingsRes, versionsRes, attachmentsRes] = await Promise.all([
    pool.request().input("document_id", sql.Int, docId).query(`
      SELECT h.handling_id, h.parent_handling_id, h.from_user_id, uf.full_name AS from_user_name,
             h.to_user_id, ut.full_name AS to_user_name, h.handling_type, h.instruction,
             h.due_date, h.status, h.created_at, h.done_at, h.started_at, h.result_note
      FROM dbo.document_handlings h
      JOIN dbo.users uf ON uf.user_id = h.from_user_id
      JOIN dbo.users ut ON ut.user_id = h.to_user_id
      WHERE h.document_id = @document_id
      ORDER BY h.handling_id ASC
    `),
    pool.request().input("document_id", sql.Int, docId).query(`
      SELECT dv.version_id, dv.version_no, dv.change_note, dv.created_by, u.full_name AS created_by_name, dv.created_at
      FROM dbo.document_versions dv
      JOIN dbo.users u ON u.user_id = dv.created_by
      WHERE dv.document_id = @document_id
      ORDER BY dv.version_no DESC
    `),
    canDownload
      ? pool
          .request()
          .input("user_id", sql.Int, userId)
          .input("role_id", sql.Int, roleId)
          .input("document_id", sql.Int, docId)
          .query(`
            SELECT a.attachment_id, a.version_id, a.original_name, a.mime_type, a.file_ext,
                   a.size_bytes, a.uploaded_by, uploader.full_name AS uploaded_by_name,
                   a.uploaded_at, version.version_no
            FROM dbo.attachments a
            JOIN dbo.fn_visible_documents(@user_id, @role_id) vd
              ON vd.document_id = a.document_id AND vd.can_download = 1
            JOIN dbo.users uploader ON uploader.user_id = a.uploaded_by
            LEFT JOIN dbo.document_versions version ON version.version_id = a.version_id
            WHERE a.document_id = @document_id AND a.is_deleted = 0
            ORDER BY a.attachment_id ASC
          `)
      : Promise.resolve({ recordset: [] }),
  ]);

  const docTypeName = doc.doc_type_name ?? doc.document_type_name ?? null;
  const documentTypeName = doc.document_type_name ?? doc.doc_type_name ?? null;
  const reference =
    doc.reference ??
    doc.symbol ??
    (doc.book_number ? `Số ${doc.book_number}` : "Chưa có số");

  return {
    ...doc,
    row_ver: doc.row_ver ? bufferToHex(doc.row_ver) : null,
    reference,
    doc_type_name: docTypeName,
    document_type_name: documentTypeName,
    due_date: formatDateOnly(doc.due_date),
    issued_date: formatDateOnly(doc.issued_date),
    can_download: canDownload,
    handlings: (handlingsRes.recordset || []).map((row) => ({
      ...row,
      due_date: formatDateOnly(row.due_date),
    })),
    versions: versionsRes.recordset || [],
    attachments: attachmentsRes.recordset || [],
  };
}

// ---------------------------------------------------------------------------
// 2.1.3 – Văn bản đến. Mọi thao tác ghi đi qua thủ tục CSDL của 2.1.2:
//   sp_receive_incoming  (tiếp nhận: chống trùng, bắt xác minh khi thiếu số/ngày,
//                         ghi lần nhận, ghi nhật ký, tùy chọn vào sổ luôn)
//   sp_update_incoming   (sửa: khóa trường định danh sau khi vào sổ, bắt lý do,
//                         kiểm tra row_ver chống ghi đè)
//   sp_verify_incoming   (xác minh văn bản thiếu số ký hiệu / ngày)
//   sp_register_incoming (vào sổ: tự chọn sổ đến, request_key chống cấp số 2 lần)
// Thủ tục tự kiểm quyền, kiểm trạng thái và THROW 50400/50403/50404/50409.
// ---------------------------------------------------------------------------

const VALID_RECEIVED_VIA = new Set(["POST", "EMAIL", "HAND", "SYSTEM", "FAX"]);
const VALID_ACCESS_CLASSES = new Set(["PUBLIC", "RESTRICTED"]);
const VALID_SECRET_LEVELS = new Set(["NONE", "CONFIDENTIAL", "SECRET", "TOP_SECRET"]);
const REQUEST_KEY_REGEX = /^[A-Za-z0-9._:-]{8,64}$/;

// Đặc tả 2.1.1 tách "mức tiếp cận" (PUBLIC/RESTRICTED) và "độ mật nhà nước"
// (NONE/CONFIDENTIAL/SECRET/TOP_SECRET). API vẫn nhận security_level kiểu cũ để
// không làm gãy giao diện Sprint 1; nếu gửi access_class/state_secret_level thì ưu tiên.
function resolveClassification({ securityLevel, accessClass, stateSecretLevel }, fallbackToDefault) {
  const access =
    accessClass === undefined || accessClass === null || accessClass === ""
      ? null
      : String(accessClass).trim().toUpperCase();
  const secret =
    stateSecretLevel === undefined || stateSecretLevel === null || stateSecretLevel === ""
      ? null
      : String(stateSecretLevel).trim().toUpperCase();
  if (access !== null && !VALID_ACCESS_CLASSES.has(access)) {
    throw new AppError(400, "BAD_REQUEST", "Mức tiếp cận (access_class) không hợp lệ.", 50400);
  }
  if (secret !== null && !VALID_SECRET_LEVELS.has(secret)) {
    throw new AppError(400, "BAD_REQUEST", "Độ mật (state_secret_level) không hợp lệ.", 50400);
  }
  if (access !== null || secret !== null) {
    return { accessClass: access, stateSecretLevel: secret };
  }

  const level = normalizeSecurityLevel(securityLevel, null);
  if (level === null) {
    return fallbackToDefault
      ? { accessClass: "PUBLIC", stateSecretLevel: "NONE" }
      : { accessClass: null, stateSecretLevel: null };
  }
  if (level === "NORMAL") return { accessClass: "PUBLIC", stateSecretLevel: "NONE" };
  if (level === "RESTRICTED") return { accessClass: "RESTRICTED", stateSecretLevel: "NONE" };
  return { accessClass: "PUBLIC", stateSecretLevel: level };
}

function parseOptionalDateTime(value, fieldName) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const parsed = new Date(value);
  if (typeof value !== "string" || Number.isNaN(parsed.getTime())) {
    throw new AppError(400, "BAD_REQUEST", `${fieldName} không hợp lệ.`, 50400);
  }
  return parsed;
}

function parseOptionalSmallInt(value, fieldName) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const text = String(value).trim();
  if (!/^[1-9]\d{0,4}$/.test(text) || Number(text) > 32767) {
    throw new AppError(400, "BAD_REQUEST", `${fieldName} phải là số nguyên dương.`, 50400);
  }
  return Number(text);
}

function parseReceivedVia(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const normalized = String(value).trim().toUpperCase();
  if (!VALID_RECEIVED_VIA.has(normalized)) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Phương thức nhận không hợp lệ (POST, EMAIL, HAND, SYSTEM, FAX).",
      50400,
    );
  }
  return normalized;
}

function parseRequestKey(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string" || !REQUEST_KEY_REGEX.test(value.trim())) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Khóa yêu cầu (request_key) phải dài 8–64 ký tự chữ, số hoặc . _ : -",
      50400,
    );
  }
  return value.trim();
}

function parseBoolean(value) {
  return value === true || value === 1 || value === "1" || value === "true";
}

async function getIncomingState(pool, documentId) {
  const res = await pool
    .request()
    .input("document_id", sql.Int, documentId)
    .query(`
      SELECT document_id, status, book_id, book_number, row_ver
      FROM dbo.documents
      WHERE document_id = @document_id
    `);
  const row = res.recordset?.[0];
  if (!row) return null;
  return { ...row, row_ver: bufferToHex(row.row_ver) };
}

async function createIncomingDocument({
  userId,
  roleId,
  symbol,
  docTypeId,
  summary,
  fieldId,
  issuingOrgId,
  issuedDate,
  receivedAt,
  signerName,
  securityLevel,
  accessClass,
  stateSecretLevel,
  urgency = "NORMAL",
  dueDate,
  pageCount,
  copyCount,
  receivedVia,
  note,
  verificationNote,
  addReceiptIfDuplicate,
  register,
  bookId,
  requestKey,
  ipAddress = null,
}) {
  const parsedDocTypeId = parseRequiredPositiveInt(docTypeId, "Loại văn bản (doc_type_id)");
  const parsedFieldId = parseRequiredPositiveInt(fieldId, "Lĩnh vực (field_id)");
  const parsedIssuingOrgId = parseRequiredPositiveInt(
    issuingOrgId,
    "Cơ quan ban hành (issuing_org_id)",
  );
  const cleanSummary = normalizeOptionalString(summary, 500, "Trích yếu");
  if (!cleanSummary) {
    throw new AppError(400, "BAD_REQUEST", "Trích yếu không được để trống.", 50400);
  }
  const classification = resolveClassification(
    { securityLevel, accessClass, stateSecretLevel },
    true,
  );

  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("doc_type_id", sql.Int, parsedDocTypeId)
    .input("field_id", sql.Int, parsedFieldId)
    .input("summary", sql.NVarChar(500), cleanSummary)
    .input("issuing_org_id", sql.Int, parsedIssuingOrgId)
    .input("symbol", sql.NVarChar(60), normalizeOptionalString(symbol, 60, "Số ký hiệu"))
    .input("issued_date", sql.Date, parseIsoDate(issuedDate, "Ngày văn bản (issued_date)"))
    .input("received_at", sql.DateTime2(0), parseOptionalDateTime(receivedAt, "Thời gian tiếp nhận (received_at)"))
    .input("signer_name", sql.NVarChar(100), normalizeOptionalString(signerName, 100, "Người ký"))
    .input("access_class", sql.VarChar(15), classification.accessClass)
    .input("state_secret_level", sql.VarChar(15), classification.stateSecretLevel)
    .input("urgency", sql.VarChar(10), normalizeUrgency(urgency, "NORMAL"))
    .input("due_date", sql.Date, parseIsoDate(dueDate, "Hạn xử lý (due_date)"))
    .input("page_count", sql.SmallInt, parseOptionalSmallInt(pageCount, "Số tờ"))
    .input("copy_count", sql.SmallInt, parseOptionalSmallInt(copyCount, "Số bản"))
    .input("received_via", sql.VarChar(10), parseReceivedVia(receivedVia))
    .input("note", sql.NVarChar(500), normalizeOptionalString(note, 500, "Ghi chú"))
    .input(
      "verification_note",
      sql.NVarChar(500),
      normalizeOptionalString(verificationNote, 500, "Lý do cần xác minh"),
    )
    .input("add_receipt_if_duplicate", sql.Bit, parseBoolean(addReceiptIfDuplicate))
    .input("register", sql.Bit, parseBoolean(register))
    .input("book_id", sql.Int, parseOptionalPositiveInt(bookId, "Mã sổ văn bản (book_id)"))
    .input("request_key", sql.VarChar(64), parseRequestKey(requestKey))
    .input("ip_address", sql.VarChar(45), normalizeIp(ipAddress))
    .output("document_id", sql.Int)
    .output("book_number", sql.Int)
    .output("is_duplicate", sql.Bit)
    .execute("dbo.sp_receive_incoming");

  const documentIdOut = result.output.document_id;
  const state = await getIncomingState(pool, documentIdOut);
  return {
    document_id: documentIdOut,
    status: state?.status ?? null,
    book_id: state?.book_id ?? null,
    book_number: result.output.book_number ?? state?.book_number ?? null,
    is_duplicate: Boolean(result.output.is_duplicate),
    row_ver: state?.row_ver ?? null,
  };
}

async function updateIncomingDocument({
  userId,
  roleId,
  documentId,
  rowVer,
  reason,
  symbol,
  docTypeId,
  summary,
  fieldId,
  issuingOrgId,
  issuedDate,
  receivedAt,
  signerName,
  securityLevel,
  accessClass,
  stateSecretLevel,
  urgency,
  dueDate,
  pageCount,
  copyCount,
  receivedVia,
  note,
  ipAddress = null,
}) {
  const docId = parseRequiredPositiveInt(documentId, "Mã văn bản");

  let cleanSummary = null;
  if (summary !== undefined && summary !== null) {
    cleanSummary = normalizeOptionalString(summary, 500, "Trích yếu");
    if (!cleanSummary) {
      throw new AppError(400, "BAD_REQUEST", "Trích yếu không được để trống.", 50400);
    }
  }
  const classification = resolveClassification(
    { securityLevel, accessClass, stateSecretLevel },
    false,
  );

  const pool = await getPool();
  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, docId)
    .input("row_ver", sql.VarBinary(8), hexToBuffer(rowVer))
    .input("reason", sql.NVarChar(500), normalizeOptionalString(reason, 500, "Lý do hiệu chỉnh"))
    .input("doc_type_id", sql.Int, parseOptionalPositiveInt(docTypeId, "Loại văn bản (doc_type_id)"))
    .input("field_id", sql.Int, parseOptionalPositiveInt(fieldId, "Lĩnh vực (field_id)"))
    .input("summary", sql.NVarChar(500), cleanSummary)
    .input(
      "issuing_org_id",
      sql.Int,
      parseOptionalPositiveInt(issuingOrgId, "Cơ quan ban hành (issuing_org_id)"),
    )
    .input("symbol", sql.NVarChar(60), normalizeOptionalString(symbol, 60, "Số ký hiệu"))
    .input("issued_date", sql.Date, parseIsoDate(issuedDate, "Ngày văn bản (issued_date)"))
    .input("received_at", sql.DateTime2(0), parseOptionalDateTime(receivedAt, "Thời gian tiếp nhận (received_at)"))
    .input("signer_name", sql.NVarChar(100), normalizeOptionalString(signerName, 100, "Người ký"))
    .input("access_class", sql.VarChar(15), classification.accessClass)
    .input("state_secret_level", sql.VarChar(15), classification.stateSecretLevel)
    .input("urgency", sql.VarChar(10), normalizeUrgency(urgency, null))
    .input("due_date", sql.Date, parseIsoDate(dueDate, "Hạn xử lý (due_date)"))
    .input("page_count", sql.SmallInt, parseOptionalSmallInt(pageCount, "Số tờ"))
    .input("copy_count", sql.SmallInt, parseOptionalSmallInt(copyCount, "Số bản"))
    .input("received_via", sql.VarChar(10), parseReceivedVia(receivedVia))
    .input("note", sql.NVarChar(500), normalizeOptionalString(note, 500, "Ghi chú"))
    .input("ip_address", sql.VarChar(45), normalizeIp(ipAddress))
    .execute("dbo.sp_update_incoming");

  const state = await getIncomingState(pool, docId);
  return {
    document_id: docId,
    status: state?.status ?? null,
    row_ver: state?.row_ver ?? null,
  };
}

async function verifyIncomingDocument({
  userId,
  roleId,
  documentId,
  verificationNote,
  symbol,
  issuedDate,
  ipAddress = null,
}) {
  const docId = parseRequiredPositiveInt(documentId, "Mã văn bản");
  const pool = await getPool();
  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, docId)
    .input(
      "verification_note",
      sql.NVarChar(500),
      normalizeOptionalString(verificationNote, 500, "Kết quả xác minh"),
    )
    .input("symbol", sql.NVarChar(60), normalizeOptionalString(symbol, 60, "Số ký hiệu"))
    .input("issued_date", sql.Date, parseIsoDate(issuedDate, "Ngày văn bản (issued_date)"))
    .input("ip_address", sql.VarChar(45), normalizeIp(ipAddress))
    .execute("dbo.sp_verify_incoming");

  const state = await getIncomingState(pool, docId);
  return { document_id: docId, status: state?.status ?? null, row_ver: state?.row_ver ?? null };
}

async function registerIncomingDocument({
  userId,
  roleId,
  documentId,
  bookId,
  requestKey,
  ipAddress = null,
}) {
  const docId = parseRequiredPositiveInt(documentId, "Mã văn bản");
  // book_id bỏ trống: thủ tục tự chọn sổ đến (thường / mật) của năm nhận.
  const parsedBookId = parseOptionalPositiveInt(bookId, "Mã sổ văn bản (book_id)");

  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, docId)
    .input("book_id", sql.Int, parsedBookId)
    .input("request_key", sql.VarChar(64), parseRequestKey(requestKey))
    .input("ip_address", sql.VarChar(45), normalizeIp(ipAddress))
    .output("book_number", sql.Int)
    .execute("dbo.sp_register_incoming");

  const state = await getIncomingState(pool, docId);
  return {
    document_id: docId,
    book_id: state?.book_id ?? parsedBookId,
    book_number: result.output.book_number,
    status: state?.status ?? "REGISTERED",
  };
}
// ---------------------------------------------------------------------------
// 2.2.2 – Dự thảo, phiên bản, trình ký và phát hành văn bản đi.
// Mọi thao tác ghi đi qua thủ tục CSDL dùng chung để giữ một luồng duy nhất:
//   sp_create_draft / sp_add_draft_version / sp_submit_draft   (02_programmability)
//   approvalService.decideApproval -> sp_decide_approval        (2.3.1 + 2.2.4)
//   sp_issue_document -> sp_assign_outgoing_number              (2.1.2 + 2.2.4)
// Các thủ tục tự kiểm quyền, kiểm trạng thái, ghi nhật ký và gửi thông báo.
// ---------------------------------------------------------------------------

function normalizeEnum(value, allowed, fieldName, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  const v = String(value).trim().toUpperCase();
  if (!allowed.has(v)) {
    throw new AppError(400, "BAD_REQUEST", `${fieldName} không hợp lệ.`, 50400);
  }
  return v;
}

function normalizeSummary(value, required) {
  if (value === undefined || value === null) {
    if (required) {
      throw new AppError(400, "BAD_REQUEST", "Trích yếu không được để trống.", 50400);
    }
    return null;
  }
  const text = String(value).trim();
  if (!text) {
    throw new AppError(400, "BAD_REQUEST", "Trích yếu không được để trống.", 50400);
  }
  if (text.length > 500) {
    throw new AppError(400, "BAD_REQUEST", "Trích yếu tối đa 500 ký tự.", 50400);
  }
  return text;
}

function normalizeNote(value, maxLength, fieldName) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  if (!text) return null;
  if (text.length > maxLength) {
    throw new AppError(400, "BAD_REQUEST", `${fieldName} tối đa ${maxLength} ký tự.`, 50400);
  }
  return text;
}

async function getOutgoingSummary(pool, userId, roleId, documentId) {
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, documentId)
    .query(`
      SELECT d.document_id, d.status, d.summary, d.doc_type_id, d.field_id,
             d.security_level, d.urgency, d.current_version_no,
             d.book_id, d.book_number, d.symbol, d.issued_date, d.issued_at,
             d.updated_at
      FROM dbo.documents d
      JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = d.document_id
      WHERE d.document_id = @document_id AND d.direction = 'OUT'
    `);
  return result.recordset[0] || null;
}

async function createOutgoingDraft({
  userId,
  roleId,
  docTypeId,
  summary,
  fieldId,
  securityLevel,
  urgency,
  changeNote,
}) {
  const parsedDocTypeId = parseRequiredPositiveInt(docTypeId, "Loại văn bản (doc_type_id)");
  const parsedFieldId = parseRequiredPositiveInt(fieldId, "Lĩnh vực (field_id)");
  const text = normalizeSummary(summary, true);
  const security = normalizeEnum(securityLevel, VALID_SECURITY_LEVELS, "Độ mật", "NORMAL");
  const urg = normalizeEnum(urgency, VALID_URGENCY_LEVELS, "Độ khẩn", "NORMAL");
  const note = normalizeNote(changeNote, 500, "Ghi chú phiên bản");

  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("doc_type_id", sql.Int, parsedDocTypeId)
    .input("field_id", sql.Int, parsedFieldId)
    .input("summary", sql.NVarChar(500), text)
    .input("security_level", sql.VarChar(12), security)
    .input("urgency", sql.VarChar(10), urg)
    .input("change_note", sql.NVarChar(500), note)
    .output("document_id", sql.Int)
    .output("version_id", sql.Int)
    .execute("dbo.sp_create_draft");

  const documentId = result.output.document_id;
  const doc = await getOutgoingSummary(pool, userId, roleId, documentId);
  return {
    ...(doc || { document_id: documentId, status: "DRAFT", current_version_no: 1 }),
    version_id: result.output.version_id,
  };
}

async function updateOutgoingDraft({
  userId,
  roleId,
  documentId,
  docTypeId,
  summary,
  fieldId,
  securityLevel,
  urgency,
  changeNote,
}) {
  const docId = parseRequiredPositiveInt(documentId, "Mã văn bản");
  const parsedDocTypeId = parseOptionalPositiveInt(docTypeId, "Loại văn bản (doc_type_id)");
  const parsedFieldId = parseOptionalPositiveInt(fieldId, "Lĩnh vực (field_id)");
  const text = normalizeSummary(summary, false);
  const security = normalizeEnum(securityLevel, VALID_SECURITY_LEVELS, "Độ mật", null);
  const urg = normalizeEnum(urgency, VALID_URGENCY_LEVELS, "Độ khẩn", null);
  const note =
    normalizeNote(changeNote, 500, "Ghi chú phiên bản") || "Cập nhật nội dung dự thảo";

  const pool = await getPool();
  // sp_add_draft_version kiểm quyền F13, chỉ người soạn và chỉ ở DRAFT/RETURNED,
  // tăng số phiên bản và ghi nhật ký. Thông tin mô tả được cập nhật trong cùng giao dịch.
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, docId)
    .input("doc_type_id", sql.Int, parsedDocTypeId)
    .input("field_id", sql.Int, parsedFieldId)
    .input("summary", sql.NVarChar(500), text)
    .input("security_level", sql.VarChar(12), security)
    .input("urgency", sql.VarChar(10), urg)
    .input("change_note", sql.NVarChar(500), note)
    .query(`
      SET XACT_ABORT ON;
      BEGIN TRAN;
        DECLARE @version_id INT, @my_field INT, @role_code VARCHAR(20);
        EXEC dbo.sp_add_draft_version @user_id = @user_id, @role_id = @role_id,
             @document_id = @document_id, @change_note = @change_note,
             @version_id = @version_id OUTPUT;
        SELECT @my_field = field_id, @role_code = role_code
        FROM dbo.fn_user_context(@user_id, @role_id);
        IF @field_id IS NOT NULL AND @my_field IS NOT NULL AND @my_field <> @field_id
          THROW 50403, N'Chuyên viên chỉ soạn dự thảo thuộc lĩnh vực của mình.', 1;
        IF @field_id IS NOT NULL AND @role_code = 'PTP'
           AND NOT EXISTS (SELECT 1 FROM dbo.leader_fields WHERE user_id = @user_id AND field_id = @field_id)
          THROW 50403, N'Phó Trưởng phòng chỉ soạn dự thảo thuộc mảng phụ trách.', 1;
        UPDATE dbo.documents
        SET doc_type_id    = COALESCE(@doc_type_id, doc_type_id),
            summary        = COALESCE(@summary, summary),
            field_id       = COALESCE(@field_id, field_id),
            security_level = COALESCE(@security_level, security_level),
            urgency        = COALESCE(@urgency, urgency)
        WHERE document_id = @document_id AND status = 'DRAFT' AND created_by = @user_id;
      COMMIT;
      SELECT @version_id AS version_id;
    `);

  const doc = await getOutgoingSummary(pool, userId, roleId, docId);
  return { ...doc, version_id: result.recordset[0]?.version_id ?? null };
}

async function listDocumentVersions({ userId, roleId, documentId }) {
  const docId = parseRequiredPositiveInt(documentId, "Mã văn bản");
  const pool = await getPool();

  const doc = await getOutgoingSummary(pool, userId, roleId, docId);
  if (!doc) {
    throw new AppError(404, "NOT_FOUND", "Không tìm thấy văn bản hoặc không có quyền xem.", 50404);
  }

  const verRes = await pool
    .request()
    .input("document_id", sql.Int, docId)
    .query(`
      SELECT dv.version_id, dv.version_no, dv.change_note,
             dv.created_by, u.full_name AS created_by_name, dv.created_at
      FROM dbo.document_versions dv
      JOIN dbo.users u ON u.user_id = dv.created_by
      WHERE dv.document_id = @document_id
      ORDER BY dv.version_no DESC
    `);

  return verRes.recordset;
}

async function submitOutgoingDocument({ userId, roleId, documentId, approverUserId }) {
  const docId = parseRequiredPositiveInt(documentId, "Mã văn bản");
  const approverId = parseRequiredPositiveInt(approverUserId, "Người duyệt (approver_user_id)");

  const pool = await getPool();
  // Tạo bản ghi approval_requests để văn bản xuất hiện ở "Hồ sơ chờ ký" (2.3.1)
  // và gửi thông báo cho người duyệt / người được ủy quyền.
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, docId)
    .input("approver_id", sql.Int, approverId)
    .output("approval_id", sql.Int)
    .execute("dbo.sp_submit_draft");

  const doc = await getOutgoingSummary(pool, userId, roleId, docId);
  return { ...doc, approval_id: result.output.approval_id };
}

async function reviewOutgoingDocument({
  userId,
  roleId,
  documentId,
  decision,
  reason,
  forwardTo,
  rowVer,
}) {
  const docId = parseRequiredPositiveInt(documentId, "Mã văn bản");
  const pool = await getPool();
  // Lối tắt theo mã văn bản cho giao diện soạn thảo; quyết định thật được xử lý
  // bởi /api/approvals (sp_decide_approval) để không có hai luồng duyệt song song.
  const pending = await pool
    .request()
    .input("document_id", sql.Int, docId)
    .query(`
      SELECT TOP (1) approval_id
      FROM dbo.approval_requests
      WHERE document_id = @document_id AND status = 'PENDING'
      ORDER BY approval_id DESC
    `);
  if (pending.recordset.length === 0) {
    throw new AppError(
      409,
      "CONFLICT",
      "Văn bản không có lượt trình ký nào đang chờ duyệt.",
      50409,
    );
  }

  // Nạp trễ để tránh vòng phụ thuộc giữa các service.
  const approvalService = require("./approvalService");
  return approvalService.decideApproval({
    userId,
    roleId,
    approvalId: pending.recordset[0].approval_id,
    decision,
    note: reason,
    forwardTo,
    rowVer,
  });
}

async function issueOutgoingDocument({ userId, roleId, documentId, bookId, ipAddress }) {
  const docId = parseRequiredPositiveInt(documentId, "Mã văn bản");
  const parsedBookId = parseOptionalPositiveInt(bookId, "Sổ văn bản (book_id)");

  const pool = await getPool();
  // sp_issue_document: chỉ Văn thư (2.2.4), tự cấp số theo sổ đi thường/mật của năm
  // bằng sp_assign_outgoing_number (2.1.2) rồi chuyển ISSUED, ghi nhật ký, thông báo.
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, docId)
    .input("book_id", sql.Int, parsedBookId)
    .input("ip_address", sql.VarChar(45), ipAddress ? String(ipAddress).slice(0, 45) : null)
    .output("book_number", sql.Int)
    .execute("dbo.sp_issue_document");

  const doc = await getOutgoingSummary(pool, userId, roleId, docId);
  return { ...doc, book_number: result.output.book_number ?? doc?.book_number ?? null };
}
// LỖI-01 – Người được giao cập nhật trạng thái xử lý hồ sơ: IN_PROGRESS (Đang xử lý) hoặc DONE (Đã xử lý).
async function updateHandlingStatus({ userId, roleId, handlingId, status, note, ipAddress = null }) {
  const id = parseRequiredPositiveInt(handlingId, "Mã lượt xử lý");
  const normalized = typeof status === "string" ? status.trim().toUpperCase() : "";
  if (!["IN_PROGRESS", "DONE"].includes(normalized)) {
    throw new AppError(400, "BAD_REQUEST", "Trạng thái phải là IN_PROGRESS hoặc DONE.", 50400);
  }
  const pool = await getPool();
  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("handling_id", sql.Int, id)
    .input("new_status", sql.VarChar(12), normalized)
    .input("note", sql.NVarChar(1000), normalizeOptionalString(note, 1000, "Kết quả xử lý"))
    .input("ip_address", sql.VarChar(45), normalizeIp(ipAddress))
    .execute("dbo.sp_update_handling_status");
  const res = await pool
    .request()
    .input("handling_id", sql.Int, id)
    .query(`SELECT h.handling_id, h.document_id, h.status, h.started_at, h.done_at, d.status AS document_status
            FROM dbo.document_handlings h JOIN dbo.documents d ON d.document_id = h.document_id
            WHERE h.handling_id = @handling_id`);
  return res.recordset?.[0] || null;
}

// Khóa / mở lại sổ văn bản (Văn thư, Trưởng phòng khóa; chỉ Trưởng phòng mở lại).
async function setBookStatus({ userId, roleId, bookId, isActive, reason, ipAddress = null }) {
  const id = parseRequiredPositiveInt(bookId, "Mã sổ văn bản");
  if (typeof isActive !== "boolean") {
    throw new AppError(400, "BAD_REQUEST", "is_active phải là true hoặc false.", 50400);
  }
  const pool = await getPool();
  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("book_id", sql.Int, id)
    .input("is_active", sql.Bit, isActive)
    .input("reason", sql.NVarChar(500), normalizeOptionalString(reason, 500, "Lý do"))
    .input("ip_address", sql.VarChar(45), normalizeIp(ipAddress))
    .execute("dbo.sp_set_book_status");
  const res = await pool
    .request()
    .input("book_id", sql.Int, id)
    .query("SELECT book_id, code, name, RTRIM(direction) AS direction, book_year, last_number, is_active FROM dbo.document_books WHERE book_id = @book_id");
  return res.recordset?.[0] || null;
}

module.exports = {
  updateHandlingStatus,
  setBookStatus,
  searchDocuments,
  listDocumentBooks,
  listDocumentLookups,
  listIncomingRegister,
  listOutgoingRegister,
  getDocumentDetail,
  createIncomingDocument,
  updateIncomingDocument,
  registerIncomingDocument,
  verifyIncomingDocument,
  createOutgoingDraft,
  updateOutgoingDraft,
  listDocumentVersions,
  submitOutgoingDocument,
  reviewOutgoingDocument,
  issueOutgoingDocument,
};
