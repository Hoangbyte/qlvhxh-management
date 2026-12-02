const { sql, getPool } = require("../config/db");
const { AppError } = require("../utils/apiResponse");

const MAX_SQL_INT = 2147483647;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const VALID_DIRECTIONS = new Set(["IN", "OUT"]);
const VALID_SECURITY_LEVELS = new Set([
  "NORMAL",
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
  page = 1,
  pageSize = 20,
}) {
  const normalizedDirection = normalizeDirection(direction);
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
    const existsRes = await pool
      .request()
      .input("document_id", sql.Int, docId)
      .query("SELECT document_id FROM dbo.documents WHERE document_id = @document_id");

    if (!existsRes.recordset?.[0]) {
      throw new AppError(
        404,
        "NOT_FOUND",
        "Không tìm thấy văn bản.",
        50404,
      );
    }

    throw new AppError(
      403,
      "FORBIDDEN",
      "Bạn không có quyền xem chi tiết văn bản này.",
      50403,
    );
  }

  const canDownload = Boolean(doc.can_download);
  const [handlingsRes, versionsRes, attachmentsRes] = await Promise.all([
    pool.request().input("document_id", sql.Int, docId).query(`
      SELECT h.handling_id, h.parent_handling_id, h.from_user_id, uf.full_name AS from_user_name,
             h.to_user_id, ut.full_name AS to_user_name, h.handling_type, h.instruction,
             h.due_date, h.status, h.created_at, h.done_at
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
  securityLevel = "NORMAL",
  urgency = "NORMAL",
  dueDate,
  ipAddress = null,
}) {
  const parsedDocTypeId = parseRequiredPositiveInt(docTypeId, "Loại văn bản (doc_type_id)");
  const parsedFieldId = parseRequiredPositiveInt(fieldId, "Lĩnh vực (field_id)");
  const cleanSummary = normalizeOptionalString(summary, 500, "Trích yếu");
  if (!cleanSummary) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Thiếu thông tin bắt buộc (doc_type_id, summary, field_id).",
      50400,
    );
  }

  const parsedIssuingOrgId = parseOptionalPositiveInt(
    issuingOrgId,
    "Cơ quan ban hành (issuing_org_id)",
  );
  const parsedIssuedDate = parseIsoDate(issuedDate, "Ngày ban hành (issued_date)");
  const parsedDueDate = parseIsoDate(dueDate, "Hạn xử lý (due_date)");
  const cleanSymbol = normalizeOptionalString(symbol, 60, "Số ký hiệu");
  const cleanSignerName = normalizeOptionalString(signerName, 100, "Người ký");
  const normalizedSecurityLevel = normalizeSecurityLevel(securityLevel, "NORMAL");
  const normalizedUrgency = normalizeUrgency(urgency, "NORMAL");

  let parsedReceivedAt = new Date();
  if (receivedAt !== undefined && receivedAt !== null && receivedAt !== "") {
    parsedReceivedAt = new Date(receivedAt);
    if (Number.isNaN(parsedReceivedAt.getTime())) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "Thời gian tiếp nhận (received_at) không hợp lệ.",
        50400,
      );
    }
  }

  const pool = await getPool();
  const permRes = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .query(`
      SELECT CASE WHEN dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'S') = 1
                    OR dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'C') = 1
                  THEN 1 ELSE 0 END AS allowed
    `);

  if (!permRes.recordset?.[0]?.allowed) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Vai trò hiện tại không có quyền tiếp nhận văn bản đến.",
      50403,
    );
  }

  const insertRes = await pool
    .request()
    .input("symbol", sql.NVarChar(60), cleanSymbol)
    .input("doc_type_id", sql.Int, parsedDocTypeId)
    .input("summary", sql.NVarChar(500), cleanSummary)
    .input("field_id", sql.Int, parsedFieldId)
    .input("issuing_org_id", sql.Int, parsedIssuingOrgId)
    .input("issued_date", sql.Date, parsedIssuedDate)
    .input("received_at", sql.DateTime2(0), parsedReceivedAt)
    .input("signer_name", sql.NVarChar(100), cleanSignerName)
    .input("security_level", sql.VarChar(12), normalizedSecurityLevel)
    .input("urgency", sql.VarChar(10), normalizedUrgency)
    .input("due_date", sql.Date, parsedDueDate)
    .input("created_by", sql.Int, userId)
    .query(`
      INSERT INTO dbo.documents (
        direction, symbol, doc_type_id, summary, field_id, issuing_org_id,
        issued_date, received_at, signer_name, security_level, urgency,
        status, due_date, created_by
      )
      OUTPUT INSERTED.document_id, INSERTED.status, INSERTED.received_at
      VALUES (
        'IN', @symbol, @doc_type_id, @summary, @field_id, @issuing_org_id,
        @issued_date, @received_at, @signer_name, @security_level, @urgency,
        'RECEIVED', @due_date, @created_by
      )
    `);

  const created = insertRes.recordset[0];
  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("action", sql.VarChar(20), "CREATE")
    .input("entity_type", sql.VarChar(12), "DOCUMENT")
    .input("entity_id", sql.Int, created.document_id)
    .input(
      "detail",
      sql.NVarChar(sql.MAX),
      JSON.stringify({ event: "CREATE_INCOMING", symbol: cleanSymbol, summary: cleanSummary }),
    )
    .input("ip_address", sql.VarChar(45), normalizeIp(ipAddress))
    .execute("dbo.sp_write_audit");

  return created;
}

async function updateIncomingDocument({
  userId,
  roleId,
  documentId,
  symbol,
  docTypeId,
  summary,
  fieldId,
  issuingOrgId,
  issuedDate,
  signerName,
  securityLevel,
  urgency,
  dueDate,
  ipAddress = null,
}) {
  const docId = parseRequiredPositiveInt(documentId, "Mã văn bản");
  const parsedDocTypeId = parseOptionalPositiveInt(docTypeId, "Loại văn bản (doc_type_id)");
  const parsedFieldId = parseOptionalPositiveInt(fieldId, "Lĩnh vực (field_id)");
  const parsedIssuingOrgId = parseOptionalPositiveInt(
    issuingOrgId,
    "Cơ quan ban hành (issuing_org_id)",
  );
  const parsedIssuedDate = parseIsoDate(issuedDate, "Ngày ban hành (issued_date)");
  const parsedDueDate = parseIsoDate(dueDate, "Hạn xử lý (due_date)");

  let cleanSummary = null;
  if (summary !== undefined && summary !== null) {
    cleanSummary = normalizeOptionalString(summary, 500, "Trích yếu");
    if (!cleanSummary) {
      throw new AppError(400, "BAD_REQUEST", "Trích yếu không được để trống.", 50400);
    }
  }

  const cleanSymbol = normalizeOptionalString(symbol, 60, "Số ký hiệu");
  const cleanSignerName = normalizeOptionalString(signerName, 100, "Người ký");
  const normalizedSecurityLevel = normalizeSecurityLevel(securityLevel, null);
  const normalizedUrgency = normalizeUrgency(urgency, null);

  const pool = await getPool();

  const permRes = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .query(`
      SELECT CASE WHEN dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'S') = 1
                    OR dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'C') = 1
                  THEN 1 ELSE 0 END AS allowed
    `);

  if (!permRes.recordset?.[0]?.allowed) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Vai trò hiện tại không có quyền sửa văn bản đến.",
      50403,
    );
  }

  const stateRes = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, docId)
    .query(`
      SELECT d.document_id, d.status,
             CASE WHEN vd.document_id IS NOT NULL THEN 1 ELSE 0 END AS is_visible
      FROM dbo.documents d
      LEFT JOIN dbo.fn_visible_documents(@user_id, @role_id) vd ON vd.document_id = d.document_id
      WHERE d.document_id = @document_id AND d.direction = 'IN'
    `);

  const currentDoc = stateRes.recordset?.[0];
  if (!currentDoc) {
    throw new AppError(
      404,
      "NOT_FOUND",
      "Không tìm thấy văn bản đến.",
      50404,
    );
  }
  if (!currentDoc.is_visible) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Bạn không có quyền sửa văn bản đến này.",
      50403,
    );
  }
  if (currentDoc.status === "COMPLETED") {
    throw new AppError(
      409,
      "CONFLICT",
      "Văn bản đã hoàn thành, không thể chỉnh sửa.",
      50409,
    );
  }

  const updateRes = await pool
    .request()
    .input("document_id", sql.Int, docId)
    .input("symbol", sql.NVarChar(60), cleanSymbol)
    .input("doc_type_id", sql.Int, parsedDocTypeId)
    .input("summary", sql.NVarChar(500), cleanSummary)
    .input("field_id", sql.Int, parsedFieldId)
    .input("issuing_org_id", sql.Int, parsedIssuingOrgId)
    .input("issued_date", sql.Date, parsedIssuedDate)
    .input("signer_name", sql.NVarChar(100), cleanSignerName)
    .input("security_level", sql.VarChar(12), normalizedSecurityLevel)
    .input("urgency", sql.VarChar(10), normalizedUrgency)
    .input("due_date", sql.Date, parsedDueDate)
    .input("updated_by", sql.Int, userId)
    .query(`
      UPDATE dbo.documents
      SET symbol         = COALESCE(@symbol, symbol),
          doc_type_id    = COALESCE(@doc_type_id, doc_type_id),
          summary        = COALESCE(@summary, summary),
          field_id       = COALESCE(@field_id, field_id),
          issuing_org_id = COALESCE(@issuing_org_id, issuing_org_id),
          issued_date    = COALESCE(@issued_date, issued_date),
          signer_name    = COALESCE(@signer_name, signer_name),
          security_level = COALESCE(@security_level, security_level),
          urgency        = COALESCE(@urgency, urgency),
          due_date       = COALESCE(@due_date, due_date),
          updated_by     = @updated_by,
          updated_at     = SYSDATETIME()
      OUTPUT INSERTED.document_id, INSERTED.status, INSERTED.updated_at
      WHERE document_id = @document_id AND direction = 'IN' AND status <> 'COMPLETED'
    `);

  if (!updateRes.recordset?.[0]) {
    throw new AppError(
      409,
      "CONFLICT",
      "Trạng thái văn bản vừa thay đổi, không thể chỉnh sửa.",
      50409,
    );
  }

  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("action", sql.VarChar(20), "UPDATE")
    .input("entity_type", sql.VarChar(12), "DOCUMENT")
    .input("entity_id", sql.Int, docId)
    .input(
      "detail",
      sql.NVarChar(sql.MAX),
      JSON.stringify({
        event: "UPDATE_INCOMING",
        symbol: cleanSymbol,
        summary: cleanSummary,
        field_id: parsedFieldId,
        due_date: parsedDueDate,
      }),
    )
    .input("ip_address", sql.VarChar(45), normalizeIp(ipAddress))
    .execute("dbo.sp_write_audit");

  return updateRes.recordset[0];
}

async function registerIncomingDocument({ userId, roleId, documentId, bookId }) {
  const docId = parseRequiredPositiveInt(documentId, "Mã văn bản");
  const parsedBookId = parseRequiredPositiveInt(bookId, "Mã sổ văn bản (book_id)");

  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, docId)
    .input("book_id", sql.Int, parsedBookId)
    .output("book_number", sql.Int)
    .execute("dbo.sp_register_incoming");

  return {
    document_id: docId,
    book_id: parsedBookId,
    book_number: result.output.book_number,
    status: "REGISTERED",
  };
}
async function createOutgoingDraft({
  userId,
  roleId,
  docTypeId,
  summary,
  fieldId,
  securityLevel = "NORMAL",
  urgency = "NORMAL",
  dueDate,
  changeNote = "Khởi tạo dự thảo",
}) {
  if (!docTypeId || !summary || !fieldId) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Thiếu thông tin bắt buộc (doc_type_id, summary, field_id).",
    );
  }

  const pool = await getPool();
  const permRes = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .query(`
      SELECT CASE WHEN dbo.fn_has_permission(@user_id, @role_id, 'F11_OUTGOING_DRAFT', 'T') = 1
                    OR dbo.fn_has_permission(@user_id, @role_id, 'F11_OUTGOING_DRAFT', 'C') = 1
                  THEN 1 ELSE 0 END AS allowed
    `);

  if (permRes.recordset[0].allowed === 0) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Vai trò hiện tại không có quyền soạn dự thảo văn bản đi.",
      50403,
    );
  }

  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const insertDoc = await new sql.Request(tx)
      .input("doc_type_id", sql.Int, Number(docTypeId))
      .input("summary", sql.NVarChar(500), summary)
      .input("field_id", sql.Int, Number(fieldId))
      .input("security_level", sql.VarChar(12), securityLevel)
      .input("urgency", sql.VarChar(10), urgency)
      .input("due_date", sql.Date, dueDate || null)
      .input("created_by", sql.Int, userId)
      .query(`
        INSERT INTO dbo.documents (
          direction, doc_type_id, summary, field_id,
          security_level, urgency, status, due_date,
          current_version_no, created_by
        )
        OUTPUT INSERTED.document_id, INSERTED.status, INSERTED.current_version_no, INSERTED.created_at
        VALUES (
          'OUT', @doc_type_id, @summary, @field_id,
          @security_level, @urgency, 'DRAFT', @due_date,
          1, @created_by
        )
      `);

    const created = insertDoc.recordset[0];

    await new sql.Request(tx)
      .input("document_id", sql.Int, created.document_id)
      .input("version_no", sql.Int, 1)
      .input("change_note", sql.NVarChar(300), changeNote)
      .input("created_by", sql.Int, userId)
      .query(`
        INSERT INTO dbo.document_versions (document_id, version_no, change_note, created_by)
        VALUES (@document_id, @version_no, @change_note, @created_by)
      `);

    await tx.commit();

    await pool
      .request()
      .input("user_id", sql.Int, userId)
      .input("role_id", sql.Int, roleId)
      .input("action", sql.VarChar(30), "CREATE_DRAFT")
      .input("entity_type", sql.VarChar(30), "DOCUMENT")
      .input("entity_id", sql.Int, created.document_id)
      .input("detail", sql.NVarChar(sql.MAX), JSON.stringify({ summary, version_no: 1 }))
      .execute("dbo.sp_write_audit");

    return created;
  } catch (err) {
    await tx.rollback();
    throw err;
  }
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
  dueDate,
  changeNote = "Cập nhật nội dung dự thảo",
}) {
  const docId = parsePositiveInt(documentId, "Mã văn bản");
  const pool = await getPool();

  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const checkRes = await new sql.Request(tx)
      .input("document_id", sql.Int, docId)
      .query(`
        SELECT document_id, status, current_version_no, created_by
        FROM dbo.documents
        WHERE document_id = @document_id AND direction = 'OUT'
      `);

    if (checkRes.recordset.length === 0) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy dự thảo văn bản đi.", 50404);
    }

    const doc = checkRes.recordset[0];
    if (!["DRAFT", "RETURNED"].includes(doc.status)) {
      throw new AppError(
        409,
        "CONFLICT",
        "Chỉ được chỉnh sửa dự thảo ở trạng thái DRAFT hoặc RETURNED.",
        50409,
      );
    }

    const nextVersion = (doc.current_version_no || 1) + 1;

    const updateRes = await new sql.Request(tx)
      .input("document_id", sql.Int, docId)
      .input("doc_type_id", sql.Int, docTypeId ? Number(docTypeId) : null)
      .input("summary", sql.NVarChar(500), summary ?? null)
      .input("field_id", sql.Int, fieldId ? Number(fieldId) : null)
      .input("security_level", sql.VarChar(12), securityLevel ?? null)
      .input("urgency", sql.VarChar(10), urgency ?? null)
      .input("due_date", sql.Date, dueDate ?? null)
      .input("next_version", sql.Int, nextVersion)
      .input("updated_by", sql.Int, userId)
      .query(`
        UPDATE dbo.documents
        SET doc_type_id        = COALESCE(@doc_type_id, doc_type_id),
            summary            = COALESCE(@summary, summary),
            field_id           = COALESCE(@field_id, field_id),
            security_level     = COALESCE(@security_level, security_level),
            urgency            = COALESCE(@urgency, urgency),
            due_date           = COALESCE(@due_date, due_date),
            current_version_no = @next_version,
            updated_by         = @updated_by,
            updated_at         = SYSDATETIME()
        OUTPUT INSERTED.document_id, INSERTED.status, INSERTED.current_version_no, INSERTED.updated_at
        WHERE document_id = @document_id
      `);

    await new sql.Request(tx)
      .input("document_id", sql.Int, docId)
      .input("version_no", sql.Int, nextVersion)
      .input("change_note", sql.NVarChar(300), changeNote)
      .input("created_by", sql.Int, userId)
      .query(`
        INSERT INTO dbo.document_versions (document_id, version_no, change_note, created_by)
        VALUES (@document_id, @version_no, @change_note, @created_by)
      `);

    await tx.commit();

    await pool
      .request()
      .input("user_id", sql.Int, userId)
      .input("role_id", sql.Int, roleId)
      .input("action", sql.VarChar(30), "UPDATE_DRAFT")
      .input("entity_type", sql.VarChar(30), "DOCUMENT")
      .input("entity_id", sql.Int, docId)
      .input("detail", sql.NVarChar(sql.MAX), JSON.stringify({ version_no: nextVersion, changeNote }))
      .execute("dbo.sp_write_audit");

    return updateRes.recordset[0];
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

async function listDocumentVersions({ userId, roleId, documentId }) {
  const docId = parsePositiveInt(documentId, "Mã văn bản");
  const pool = await getPool();

  const visRes = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, docId)
    .query(`
      SELECT 1 FROM dbo.fn_visible_documents(@user_id, @role_id)
      WHERE document_id = @document_id
    `);

  if (visRes.recordset.length === 0) {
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

async function submitOutgoingDocument({
  userId,
  roleId,
  documentId,
  approverUserId,
  note,
}) {
  const docId = parsePositiveInt(documentId, "Mã văn bản");
  if (!approverUserId) {
    throw new AppError(400, "BAD_REQUEST", "Thiếu người nhận trình ký (approver_user_id).");
  }

  const pool = await getPool();
  const resDoc = await pool
    .request()
    .input("document_id", sql.Int, docId)
    .input("approver_id", sql.Int, Number(approverUserId))
    .input("updated_by", sql.Int, userId)
    .query(`
      UPDATE dbo.documents
      SET status     = 'PENDING_SIGN',
          signed_by  = @approver_id,
          updated_by = @updated_by,
          updated_at = SYSDATETIME()
      OUTPUT INSERTED.document_id, INSERTED.status, INSERTED.signed_by, INSERTED.updated_at
      WHERE document_id = @document_id
        AND direction = 'OUT'
        AND status IN ('DRAFT', 'RETURNED')
    `);

  if (resDoc.recordset.length === 0) {
    throw new AppError(
      409,
      "CONFLICT",
      "Văn bản không tồn tại hoặc không ở trạng thái được phép trình ký.",
      50409,
    );
  }

  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("action", sql.VarChar(30), "SUBMIT_SIGN")
    .input("entity_type", sql.VarChar(30), "DOCUMENT")
    .input("entity_id", sql.Int, docId)
    .input("detail", sql.NVarChar(sql.MAX), JSON.stringify({ approverUserId, note }))
    .execute("dbo.sp_write_audit");

  return resDoc.recordset[0];
}

async function reviewOutgoingDocument({
  userId,
  roleId,
  documentId,
  decision,
  reason,
}) {
  const docId = parsePositiveInt(documentId, "Mã văn bản");
  const actionType = String(decision || "").toUpperCase();
  if (!["APPROVE", "RETURN"].includes(actionType)) {
    throw new AppError(400, "BAD_REQUEST", "decision phải là APPROVE hoặc RETURN.");
  }
  if (actionType === "RETURN" && !reason) {
    throw new AppError(400, "BAD_REQUEST", "Phải nhập lý do khi trả lại dự thảo.");
  }

  const nextStatus = actionType === "APPROVE" ? "APPROVED" : "RETURNED";
  const pool = await getPool();

  const resDoc = await pool
    .request()
    .input("document_id", sql.Int, docId)
    .input("next_status", sql.VarChar(20), nextStatus)
    .input("user_id", sql.Int, userId)
    .query(`
      UPDATE dbo.documents
      SET status     = @next_status,
          signed_by  = CASE WHEN @next_status = 'APPROVED' THEN @user_id ELSE signed_by END,
          updated_by = @user_id,
          updated_at = SYSDATETIME()
      OUTPUT INSERTED.document_id, INSERTED.status, INSERTED.signed_by, INSERTED.updated_at
      WHERE document_id = @document_id
        AND direction = 'OUT'
        AND status = 'PENDING_SIGN'
    `);

  if (resDoc.recordset.length === 0) {
    throw new AppError(
      409,
      "CONFLICT",
      "Chỉ có thể duyệt hoặc trả lại văn bản đang ở trạng thái PENDING_SIGN.",
      50409,
    );
  }

  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("action", sql.VarChar(30), actionType === "APPROVE" ? "APPROVE_DOC" : "RETURN_DOC")
    .input("entity_type", sql.VarChar(30), "DOCUMENT")
    .input("entity_id", sql.Int, docId)
    .input("detail", sql.NVarChar(sql.MAX), JSON.stringify({ decision: actionType, reason }))
    .execute("dbo.sp_write_audit");

  return resDoc.recordset[0];
}

async function issueOutgoingDocument({
  userId,
  roleId,
  documentId,
  bookId,
  symbol,
  recipients,
}) {
  const docId = parsePositiveInt(documentId, "Mã văn bản");
  if (!bookId || !symbol) {
    throw new AppError(400, "BAD_REQUEST", "Thiếu sổ văn bản (book_id) hoặc số ký hiệu (symbol).");
  }

  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const bookRes = await new sql.Request(tx)
      .input("book_id", sql.Int, Number(bookId))
      .query(`
        UPDATE dbo.document_books
        SET last_number = last_number + 1
        OUTPUT INSERTED.last_number
        WHERE book_id = @book_id AND direction = 'OUT' AND is_active = 1
      `);

    if (bookRes.recordset.length === 0) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy sổ văn bản đi hợp lệ.", 50404);
    }

    const bookNumber = bookRes.recordset[0].last_number;

    const issueRes = await new sql.Request(tx)
      .input("document_id", sql.Int, docId)
      .input("book_id", sql.Int, Number(bookId))
      .input("book_number", sql.Int, bookNumber)
      .input("symbol", sql.NVarChar(60), symbol)
      .input("user_id", sql.Int, userId)
      .query(`
        UPDATE dbo.documents
        SET book_id     = @book_id,
            book_number = @book_number,
            symbol      = @symbol,
            status      = 'ISSUED',
            issued_date = CAST(SYSDATETIME() AS DATE),
            issued_at   = SYSDATETIME(),
            issued_by   = @user_id,
            updated_by  = @user_id,
            updated_at  = SYSDATETIME()
        OUTPUT INSERTED.document_id, INSERTED.book_id, INSERTED.book_number,
               INSERTED.symbol, INSERTED.status, INSERTED.issued_at
        WHERE document_id = @document_id
          AND direction = 'OUT'
          AND status = 'APPROVED'
      `);

    if (issueRes.recordset.length === 0) {
      throw new AppError(
        409,
        "CONFLICT",
        "Văn bản phải ở trạng thái APPROVED mới được phép phát hành.",
        50409,
      );
    }

    await tx.commit();

    await pool
      .request()
      .input("user_id", sql.Int, userId)
      .input("role_id", sql.Int, roleId)
      .input("action", sql.VarChar(30), "ISSUE_OUTGOING")
      .input("entity_type", sql.VarChar(30), "DOCUMENT")
      .input("entity_id", sql.Int, docId)
      .input("detail", sql.NVarChar(sql.MAX), JSON.stringify({ bookId, bookNumber, symbol, recipients }))
      .execute("dbo.sp_write_audit");

    return {
      ...issueRes.recordset[0],
      recipients: recipients || [],
    };
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}
module.exports = {
  searchDocuments,
  listDocumentBooks,
  listIncomingRegister,
  listOutgoingRegister,
  getDocumentDetail,
  createIncomingDocument,
  updateIncomingDocument,
  registerIncomingDocument,
  createOutgoingDraft,
  updateOutgoingDraft,
  listDocumentVersions,
  submitOutgoingDocument,
  reviewOutgoingDocument,
  issueOutgoingDocument,
};
