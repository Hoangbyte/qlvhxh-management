const { sql, getPool } = require("../config/db");
const { AppError } = require("../utils/apiResponse");

function parsePositiveInt(value, fieldName) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(400, "BAD_REQUEST", `${fieldName} không hợp lệ.`);
  }
  return num;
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
  const p = Math.max(1, Number(page) || 1);
  const ps = Math.min(100, Math.max(1, Number(pageSize) || 20));

  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("direction", sql.Char(3), direction || null)
    .input("keyword", sql.NVarChar(200), keyword || null)
    .input("book_number", sql.Int, bookNumber ? Number(bookNumber) : null)
    .input("org_id", sql.Int, orgId ? Number(orgId) : null)
    .input("field_id", sql.Int, fieldId ? Number(fieldId) : null)
    .input("doc_type_id", sql.Int, docTypeId ? Number(docTypeId) : null)
    .input("status", sql.VarChar(20), status || null)
    .input("date_from", sql.Date, dateFrom || null)
    .input("date_to", sql.Date, dateTo || null)
    .input("page", sql.Int, p)
    .input("page_size", sql.Int, ps)
    .execute("dbo.sp_search_documents");

  const rows = result.recordset || [];
  const totalRows = rows.length > 0 ? rows[0].total_rows : 0;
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

async function listDocumentBooks({ direction, bookYear }) {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("direction", sql.Char(3), direction || null)
    .input("book_year", sql.SmallInt, bookYear ? Number(bookYear) : null)
    .query(`
      SELECT book_id, code, name, direction, book_year, last_number, is_active
      FROM dbo.document_books
      WHERE (@direction IS NULL OR direction = @direction)
        AND (@book_year IS NULL OR book_year = @book_year)
      ORDER BY book_year DESC, book_id ASC
    `);

  return result.recordset;
}

async function listIncomingRegister({ userId, roleId, bookYear, bookCode }) {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("book_year", sql.SmallInt, bookYear ? Number(bookYear) : null)
    .input("book_code", sql.VarChar(20), bookCode || null)
    .query(`
      SELECT r.*, v.can_download
      FROM dbo.v_incoming_register r
      JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = r.document_id
      WHERE (@book_year IS NULL OR r.book_year = @book_year)
        AND (@book_code IS NULL OR r.book_code = @book_code)
      ORDER BY r.book_year DESC, r.so_den DESC
    `);

  return result.recordset;
}

async function listOutgoingRegister({ userId, roleId, bookYear, bookCode }) {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("book_year", sql.SmallInt, bookYear ? Number(bookYear) : null)
    .input("book_code", sql.VarChar(20), bookCode || null)
    .query(`
      SELECT r.*, v.can_download
      FROM dbo.v_outgoing_register r
      JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = r.document_id
      WHERE (@book_year IS NULL OR r.book_year = @book_year)
        AND (@book_code IS NULL OR r.book_code = @book_code)
      ORDER BY r.book_year DESC, r.so_di DESC
    `);

  return result.recordset;
}

async function getDocumentDetail({ userId, roleId, documentId }) {
  const docId = parsePositiveInt(documentId, "Mã văn bản");
  const pool = await getPool();

  const docRes = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, docId)
    .query(`
      SELECT d.document_id, d.direction, d.book_id, b.code AS book_code, b.name AS book_name,
             d.book_number, d.symbol, d.doc_type_id, dt.name AS doc_type_name,
             d.summary, d.field_id, f.name AS field_name,
             d.issuing_org_id, o.name AS issuing_org_name,
             d.issued_date, d.received_at, d.signer_name, d.signed_by, us.full_name AS signed_by_name,
             d.security_level, d.urgency, d.status, d.due_date,
             d.current_version_no, d.issued_at, d.issued_by, d.created_by, d.created_at,
             v.can_download, v.is_related
      FROM dbo.documents d
      JOIN dbo.fn_visible_documents(@user_id, @role_id) v ON v.document_id = d.document_id
      JOIN dbo.document_types dt ON dt.doc_type_id = d.doc_type_id
      JOIN dbo.fields f ON f.field_id = d.field_id
      LEFT JOIN dbo.document_books b ON b.book_id = d.book_id
      LEFT JOIN dbo.organizations o ON o.org_id = d.issuing_org_id
      LEFT JOIN dbo.users us ON us.user_id = d.signed_by
      WHERE d.document_id = @document_id
    `);

  if (docRes.recordset.length === 0) {
    throw new AppError(
      404,
      "NOT_FOUND",
      "Không tìm thấy văn bản hoặc bạn không có quyền xem.",
    );
  }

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
    pool.request().input("document_id", sql.Int, docId).query(`
      SELECT attachment_id, version_id, original_name, mime_type, file_ext, size_bytes, uploaded_by, uploaded_at
      FROM dbo.attachments
      WHERE document_id = @document_id AND is_deleted = 0
      ORDER BY attachment_id ASC
    `),
  ]);

  return {
    ...docRes.recordset[0],
    handlings: handlingsRes.recordset,
    versions: versionsRes.recordset,
    attachments: attachmentsRes.recordset,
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
      SELECT CASE WHEN dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'T') = 1
                    OR dbo.fn_has_permission(@user_id, @role_id, 'F09_INCOMING_REGISTER', 'C') = 1
                  THEN 1 ELSE 0 END AS allowed
    `);

  if (permRes.recordset[0].allowed === 0) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Vai trò hiện tại không có quyền tiếp nhận văn bản đến.",
      50403,
    );
  }

  const insertRes = await pool
    .request()
    .input("symbol", sql.NVarChar(60), symbol || null)
    .input("doc_type_id", sql.Int, Number(docTypeId))
    .input("summary", sql.NVarChar(500), summary)
    .input("field_id", sql.Int, Number(fieldId))
    .input("issuing_org_id", sql.Int, issuingOrgId ? Number(issuingOrgId) : null)
    .input("issued_date", sql.Date, issuedDate || null)
    .input("received_at", sql.DateTime2(0), receivedAt ? new Date(receivedAt) : new Date())
    .input("signer_name", sql.NVarChar(100), signerName || null)
    .input("security_level", sql.VarChar(12), securityLevel)
    .input("urgency", sql.VarChar(10), urgency)
    .input("due_date", sql.Date, dueDate || null)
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
    .input("action", sql.VarChar(30), "CREATE_INCOMING")
    .input("entity_type", sql.VarChar(30), "DOCUMENT")
    .input("entity_id", sql.Int, created.document_id)
    .input("detail", sql.NVarChar(sql.MAX), JSON.stringify({ symbol, summary }))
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
}) {
  const docId = parsePositiveInt(documentId, "Mã văn bản");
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

  if (permRes.recordset[0].allowed === 0) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Vai trò hiện tại không có quyền sửa văn bản đến.",
      50403,
    );
  }

  const updateRes = await pool
    .request()
    .input("document_id", sql.Int, docId)
    .input("symbol", sql.NVarChar(60), symbol ?? null)
    .input("doc_type_id", sql.Int, docTypeId ? Number(docTypeId) : null)
    .input("summary", sql.NVarChar(500), summary ?? null)
    .input("field_id", sql.Int, fieldId ? Number(fieldId) : null)
    .input("issuing_org_id", sql.Int, issuingOrgId ? Number(issuingOrgId) : null)
    .input("issued_date", sql.Date, issuedDate ?? null)
    .input("signer_name", sql.NVarChar(100), signerName ?? null)
    .input("security_level", sql.VarChar(12), securityLevel ?? null)
    .input("urgency", sql.VarChar(10), urgency ?? null)
    .input("due_date", sql.Date, dueDate ?? null)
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

  if (updateRes.recordset.length === 0) {
    throw new AppError(
      404,
      "NOT_FOUND",
      "Không tìm thấy văn bản đến hoặc văn bản đã hoàn thành.",
      50404,
    );
  }

  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("action", sql.VarChar(30), "UPDATE_INCOMING")
    .input("entity_type", sql.VarChar(30), "DOCUMENT")
    .input("entity_id", sql.Int, docId)
    .input(
      "detail",
      sql.NVarChar(sql.MAX),
      JSON.stringify({ symbol, summary, fieldId, dueDate }),
    )
    .execute("dbo.sp_write_audit");

  return updateRes.recordset[0];
}

async function registerIncomingDocument({ userId, roleId, documentId, bookId }) {
  const docId = parsePositiveInt(documentId, "Mã văn bản");
  if (!bookId) {
    throw new AppError(400, "BAD_REQUEST", "Thiếu mã sổ văn bản (book_id).");
  }

  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, docId)
    .input("book_id", sql.Int, Number(bookId))
    .output("book_number", sql.Int)
    .execute("dbo.sp_register_incoming");

  return {
    document_id: docId,
    book_id: Number(bookId),
    book_number: result.output.book_number,
    status: "REGISTERED",
  };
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
};