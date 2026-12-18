/**
 * Soạn thảo văn bản theo mẫu NĐ 30/2020/NĐ-CP (bổ sung, CSDL file 16 – bảng document_drafts).
 *   - Danh sách mẫu (7 loại trùng document_types), kiểm tra thể thức bằng quy tắc, xuất .docx.
 *   - Lưu nội dung có cấu trúc vào một văn bản đi đang ở trạng thái Dự thảo / Bị trả lại,
 *     sau đó dùng luồng trình ký có sẵn của Sprint 2 (sp_submit_draft, sp_decide_approval...).
 */
const { sql, getPool } = require("../config/db");
const { AppError } = require("../utils/apiResponse");
const { parsePositiveInt } = require("../utils/workflowHelpers");
const { listTemplates, getTemplate, normalizeContent } = require("../utils/nd30Templates");
const { checkFormat } = require("../utils/nd30Checker");
const { buildDocx } = require("../utils/nd30Docx");
const documentService = require("./documentService");

function requireTemplate(code) {
  const tpl = getTemplate(code);
  if (!tpl) throw new AppError(400, "BAD_REQUEST", "Mẫu văn bản không hợp lệ (CV, QD, TB, BC, KH, TTR, GM).", 50400);
  return tpl;
}

function requireContent(code, content) {
  if (!content || typeof content !== "object" || Array.isArray(content)) {
    throw new AppError(400, "BAD_REQUEST", "Thiếu nội dung văn bản.", 50400);
  }
  return normalizeContent(code, content);
}

function check({ templateCode, content }) {
  const tpl = requireTemplate(templateCode);
  return checkFormat(tpl.code, requireContent(tpl.code, content));
}

/** Tên tệp chỉ gồm chữ không dấu, số, gạch dưới. */
function fileNameFor(tpl, content, symbol) {
  const base = (symbol || content.trich_yeu || tpl.name)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  return `${tpl.code}_${base || "van_ban"}.docx`;
}

async function writeExportAudit(pool, { userId, roleId, documentId, templateCode, ipAddress }) {
  try {
    await pool
      .request()
      .input("user_id", sql.Int, userId)
      .input("role_id", sql.Int, roleId)
      .input("entity_id", sql.Int, documentId || null)
      .input("detail", sql.NVarChar(sql.MAX), JSON.stringify({ event: "EXPORT_DOCX", template: templateCode }))
      .input("ip_address", sql.VarChar(45), ipAddress ? String(ipAddress).slice(0, 45) : null)
      .query("EXEC dbo.sp_write_audit @user_id, @role_id, 'EXPORT', 'DOCUMENT', @entity_id, @detail, @ip_address");
  } catch (error) {
    console.error("Không ghi được nhật ký xuất văn bản:", error.message);
  }
}

/** Xuất .docx từ nội dung đang soạn (chưa cần lưu). */
async function exportDocx({ userId, roleId, templateCode, content, ipAddress }) {
  const tpl = requireTemplate(templateCode);
  const c = requireContent(tpl.code, content);
  const buffer = await buildDocx(tpl.code, c);
  const pool = await getPool();
  await writeExportAudit(pool, { userId, roleId, documentId: null, templateCode: tpl.code, ipAddress });
  return { buffer, fileName: fileNameFor(tpl, c) };
}

async function docTypeIdOf(pool, code) {
  const r = await pool.request().input("code", sql.VarChar(10), code)
    .query("SELECT doc_type_id FROM dbo.document_types WHERE code = @code");
  const id = r.recordset?.[0]?.doc_type_id;
  if (!id) throw new AppError(400, "BAD_REQUEST", "Loại văn bản chưa có trong danh mục.", 50400);
  return id;
}

async function readDraft(pool, { userId, roleId, documentId }) {
  const r = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, documentId)
    .execute("dbo.sp_get_draft_content");
  return r.recordset?.[0] || null;
}

function draftView(row) {
  const code = (row.template_code || row.doc_type_code || "CV").toUpperCase();
  const tpl = getTemplate(code) || getTemplate("CV");
  let content = null;
  if (row.content_json) {
    try {
      content = JSON.parse(row.content_json);
    } catch {
      content = null;
    }
  }
  const has = Boolean(content);
  if (!content) content = { ...tpl.defaults, trich_yeu: row.summary || tpl.defaults.trich_yeu };
  return {
    document_id: row.document_id,
    template_code: tpl.code,
    status: row.status,
    summary: row.summary,
    symbol: row.symbol,
    issued_date: row.issued_date,
    can_edit: Boolean(row.can_edit),
    has_content: has,
    updated_at: row.updated_at || null,
    updated_by_name: row.updated_by_name || null,
    content: normalizeContent(tpl.code, content),
  };
}

async function getDraft({ userId, roleId, documentId }) {
  const id = parsePositiveInt(documentId, "Mã văn bản");
  const pool = await getPool();
  const row = await readDraft(pool, { userId, roleId, documentId: id });
  if (!row) throw new AppError(404, "NOT_FOUND", "Không tìm thấy dự thảo.", 50404);
  return draftView(row);
}

async function saveContent(pool, { userId, roleId, documentId, templateCode, content, ipAddress }) {
  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, documentId)
    .input("template_code", sql.VarChar(10), templateCode)
    .input("content_json", sql.NVarChar(sql.MAX), JSON.stringify(content))
    .input("ip_address", sql.VarChar(45), ipAddress ? String(ipAddress).slice(0, 45) : null)
    .execute("dbo.sp_save_draft_content");
}

/** Tạo dự thảo văn bản đi mới từ mẫu (sp_create_draft) rồi lưu nội dung. */
async function createDraft({ userId, roleId, templateCode, content, fieldId, urgency, ipAddress }) {
  const tpl = requireTemplate(templateCode);
  const c = requireContent(tpl.code, content);
  if (!c.trich_yeu.trim()) throw new AppError(400, "BAD_REQUEST", "Phải nhập trích yếu trước khi lưu dự thảo.", 50400);
  const pool = await getPool();
  const docTypeId = await docTypeIdOf(pool, tpl.code);
  const draft = await documentService.createOutgoingDraft({
    userId,
    roleId,
    docTypeId,
    summary: c.trich_yeu.trim(),
    fieldId,
    urgency,
    changeNote: `Soạn theo mẫu ${tpl.name} (NĐ 30)`,
  });
  await saveContent(pool, { userId, roleId, documentId: draft.document_id, templateCode: tpl.code, content: c, ipAddress });
  return { ...(await getDraft({ userId, roleId, documentId: draft.document_id })), check: checkFormat(tpl.code, c) };
}

/** Lưu lại nội dung; nếu trích yếu đổi thì cập nhật trích yếu của văn bản (tạo phiên bản mới). */
async function updateDraft({ userId, roleId, documentId, templateCode, content, ipAddress }) {
  const id = parsePositiveInt(documentId, "Mã văn bản");
  const tpl = requireTemplate(templateCode);
  const c = requireContent(tpl.code, content);
  const pool = await getPool();
  const row = await readDraft(pool, { userId, roleId, documentId: id });
  if (!row) throw new AppError(404, "NOT_FOUND", "Không tìm thấy dự thảo.", 50404);
  await saveContent(pool, { userId, roleId, documentId: id, templateCode: tpl.code, content: c, ipAddress });
  const newSummary = c.trich_yeu.trim();
  if (newSummary && newSummary !== row.summary) {
    await documentService.updateOutgoingDraft({
      userId,
      roleId,
      documentId: id,
      summary: newSummary,
      changeNote: "Sửa trích yếu khi soạn theo mẫu NĐ 30",
    });
  }
  return { ...(await getDraft({ userId, roleId, documentId: id })), check: checkFormat(tpl.code, c) };
}

/* ---------------------- Gửi văn bản xuống cấp dưới ---------------------- */
const SEND_PURPOSES = new Set(["INFO", "HANDLE", "TASK"]);

/** Gửi văn bản (đi hoặc đến) cho cán bộ cấp dưới: để biết / xử lý / giao việc. */
async function sendDown({ userId, roleId, documentId, toUserIds, purpose, instruction, dueDate, taskTitle, ipAddress }) {
  const id = parsePositiveInt(documentId, "Mã văn bản");
  const p = typeof purpose === "string" ? purpose.trim().toUpperCase() : "";
  if (!SEND_PURPOSES.has(p)) {
    throw new AppError(400, "BAD_REQUEST", "Mục đích gửi phải là INFO (để biết), HANDLE (xử lý) hoặc TASK (giao việc).", 50400);
  }
  const ids = (Array.isArray(toUserIds) ? toUserIds : String(toUserIds || "").split(","))
    .map((x) => String(x).trim())
    .filter(Boolean)
    .map((x) => parsePositiveInt(x, "Người nhận"));
  if (!ids.length) throw new AppError(400, "BAD_REQUEST", "Chọn ít nhất 1 người nhận.", 50400);
  if (ids.length > 30) throw new AppError(400, "BAD_REQUEST", "Tối đa 30 người nhận mỗi lần gửi.", 50400);
  const text = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
  const due = typeof dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? dueDate : null;
  if (dueDate && !due) throw new AppError(400, "BAD_REQUEST", "Hạn phải theo định dạng YYYY-MM-DD.", 50400);

  const pool = await getPool();
  const r = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, id)
    .input("to_user_ids", sql.VarChar(400), [...new Set(ids)].join(","))
    .input("purpose", sql.VarChar(10), p)
    .input("instruction", sql.NVarChar(1000), text(instruction, 1000))
    .input("due_date", sql.Date, due)
    .input("task_title", sql.NVarChar(300), text(taskTitle, 300))
    .input("ip_address", sql.VarChar(45), ipAddress ? String(ipAddress).slice(0, 45) : null)
    .execute("dbo.sp_send_document_down");
  return { sent: r.recordset || [], sends: await listSends({ userId, roleId, documentId: id }) };
}

async function listSends({ userId, roleId, documentId }) {
  const id = parsePositiveInt(documentId, "Mã văn bản");
  const pool = await getPool();
  const r = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, id)
    .execute("dbo.sp_list_document_sends");
  return (r.recordset || []).map((x) => ({
    ...x,
    due_date: x.due_date instanceof Date ? x.due_date.toISOString().slice(0, 10) : x.due_date,
  }));
}

/** Xuất .docx của dự thảo đã lưu; văn bản đã cấp số thì điền số, ký hiệu thật. */
async function exportSavedDocx({ userId, roleId, documentId, ipAddress }) {
  const id = parsePositiveInt(documentId, "Mã văn bản");
  const pool = await getPool();
  const row = await readDraft(pool, { userId, roleId, documentId: id });
  if (!row) throw new AppError(404, "NOT_FOUND", "Không tìm thấy dự thảo.", 50404);
  const view = draftView(row);
  const tpl = getTemplate(view.template_code);
  const c = { ...view.content };
  if (row.symbol) c.so_ky_hieu = `Số: ${row.symbol}`;
  const buffer = await buildDocx(tpl.code, c);
  await writeExportAudit(pool, { userId, roleId, documentId: id, templateCode: tpl.code, ipAddress });
  return { buffer, fileName: fileNameFor(tpl, c, row.symbol) };
}

module.exports = {
  listTemplates,
  check,
  exportDocx,
  getDraft,
  createDraft,
  updateDraft,
  exportSavedDocx,
  sendDown,
  listSends,
  _internals: { fileNameFor },
};
