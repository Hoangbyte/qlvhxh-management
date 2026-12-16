/**
 * Vòng đời nhiệm vụ (bổ sung sau Sprint 3, CSDL file 16):
 *   Nhận việc / Trả lại việc giao sai / Giao lại (dùng sp_reassign_task),
 *   Nộp kết quả có minh chứng -> Chờ đánh giá -> người giao đánh giá Đạt / Chưa đạt,
 *   Giao tiếp việc con, danh sách "Kết quả chờ tôi đánh giá" và "Việc bị trả lại".
 * Quy tắc nghiệp vụ và quyền nằm trong thủ tục CSDL; ở đây chỉ kiểm tra dữ liệu đầu vào.
 */
const { sql, getPool } = require("../config/db");
const { AppError } = require("../utils/apiResponse");
const { parsePositiveInt, parseIsoDate, hexToBuffer, bufferToHex } = require("../utils/workflowHelpers");
const taskAssignService = require("./taskAssignService");

function requiredId(value, label) {
  const id = parsePositiveInt(value, label);
  if (!id) throw new AppError(400, "BAD_REQUEST", `Thiếu ${label.toLowerCase()}.`, 50400);
  return id;
}

function text(value, max, label, { required = false } = {}) {
  if (value === undefined || value === null || (typeof value === "string" && value.trim() === "")) {
    if (required) throw new AppError(400, "BAD_REQUEST", `${label} không được để trống.`, 50400);
    return null;
  }
  if (typeof value !== "string") throw new AppError(400, "BAD_REQUEST", `${label} không hợp lệ.`, 50400);
  const t = value.trim();
  if (t.length > max) throw new AppError(400, "BAD_REQUEST", `${label} tối đa ${max} ký tự.`, 50400);
  return t;
}

function ip(value) {
  return value ? String(value).slice(0, 45) : null;
}

async function taskState(pool, taskId) {
  const r = await pool
    .request()
    .input("task_id", sql.Int, taskId)
    .query("SELECT task_id, status, assignee_id, progress_percent, row_ver FROM dbo.tasks WHERE task_id = @task_id");
  const row = r.recordset?.[0];
  return row ? { ...row, row_ver: bufferToHex(row.row_ver) } : null;
}

async function acceptTask({ userId, roleId, taskId, rowVer, ipAddress }) {
  const id = requiredId(taskId, "Mã nhiệm vụ");
  const pool = await getPool();
  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("task_id", sql.Int, id)
    .input("row_ver", sql.VarBinary(8), hexToBuffer(rowVer))
    .input("ip_address", sql.VarChar(45), ip(ipAddress))
    .execute("dbo.sp_accept_task");
  return taskState(pool, id);
}

async function returnTask({ userId, roleId, taskId, reason, rowVer, ipAddress }) {
  const id = requiredId(taskId, "Mã nhiệm vụ");
  const cleanReason = text(reason, 500, "Lý do trả lại", { required: true });
  const pool = await getPool();
  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("task_id", sql.Int, id)
    .input("reason", sql.NVarChar(500), cleanReason)
    .input("row_ver", sql.VarBinary(8), hexToBuffer(rowVer))
    .input("ip_address", sql.VarChar(45), ip(ipAddress))
    .execute("dbo.sp_return_task");
  return taskState(pool, id);
}

async function submitResult({ userId, roleId, taskId, resultNote, evidenceNote, evidenceDocumentId, replySymbol, rowVer, ipAddress }) {
  const id = requiredId(taskId, "Mã nhiệm vụ");
  const note = text(resultNote, 1000, "Nội dung kết quả", { required: true });
  const evidence = text(evidenceNote, 1000, "Minh chứng");
  const symbol = text(replySymbol, 60, "Số, ký hiệu văn bản trả lời");
  const docId = parsePositiveInt(evidenceDocumentId, "Văn bản minh chứng");
  if (!evidence && !docId && !symbol) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Phải có ít nhất 1 minh chứng: mô tả minh chứng, văn bản kèm theo hoặc số ký hiệu văn bản trả lời.",
      50400,
    );
  }
  const pool = await getPool();
  const r = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("task_id", sql.Int, id)
    .input("result_note", sql.NVarChar(1000), note)
    .input("evidence_note", sql.NVarChar(1000), evidence)
    .input("evidence_document_id", sql.Int, docId)
    .input("reply_symbol", sql.NVarChar(60), symbol)
    .input("row_ver", sql.VarBinary(8), hexToBuffer(rowVer))
    .input("ip_address", sql.VarChar(45), ip(ipAddress))
    .output("result_id", sql.Int)
    .execute("dbo.sp_submit_task_result");
  return { ...(await taskState(pool, id)), result_id: r.output.result_id };
}

async function evaluateResult({ userId, roleId, taskId, decision, note, rowVer, ipAddress }) {
  const id = requiredId(taskId, "Mã nhiệm vụ");
  const d = typeof decision === "string" ? decision.trim().toUpperCase() : "";
  if (!["PASS", "FAIL"].includes(d)) {
    throw new AppError(400, "BAD_REQUEST", "Kết quả đánh giá phải là PASS (Đạt) hoặc FAIL (Chưa đạt).", 50400);
  }
  const cleanNote = text(note, 1000, "Nhận xét", { required: d === "FAIL" });
  const pool = await getPool();
  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("task_id", sql.Int, id)
    .input("decision", sql.VarChar(10), d)
    .input("note", sql.NVarChar(1000), cleanNote)
    .input("row_ver", sql.VarBinary(8), hexToBuffer(rowVer))
    .input("ip_address", sql.VarChar(45), ip(ipAddress))
    .execute("dbo.sp_evaluate_task_result");
  return taskState(pool, id);
}

/** Giao tiếp việc con từ một việc mình đang thực hiện. */
async function assignSubtask({ userId, roleId, parentTaskId, title, description, fieldId, assigneeId, dueDate, priority }) {
  const parentId = requiredId(parentTaskId, "Mã việc cha");
  const pool = await getPool();
  let effectiveField = fieldId;
  if (effectiveField === undefined || effectiveField === null || effectiveField === "") {
    const p = await pool.request().input("task_id", sql.Int, parentId)
      .query("SELECT field_id FROM dbo.tasks WHERE task_id = @task_id");
    if (!p.recordset?.[0]) throw new AppError(404, "NOT_FOUND", "Không tìm thấy việc cha.", 50404);
    effectiveField = p.recordset[0].field_id;
  }
  return taskAssignService.assignTask({
    userId, roleId, title, description, fieldId: effectiveField, assigneeId, dueDate, priority,
    parentTaskId: parentId,
  });
}

/**
 * Thông tin vòng đời của một nhiệm vụ (bổ sung cho GET /api/tasks/:id):
 * mốc nhận / trả lại / nộp, các lần nộp kết quả, việc con, việc cha và các nút được bấm.
 * Chỉ trả khi người gọi được xem nhiệm vụ (fn_visible_tasks), nếu không: 404.
 */
async function getLifecycle({ userId, roleId, taskId }) {
  const id = requiredId(taskId, "Mã nhiệm vụ");
  const pool = await getPool();
  const r = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("task_id", sql.Int, id)
    .query(`
      DECLARE @t DATE = CAST(SYSDATETIME() AS DATE);
      DECLARE @visible BIT = CASE WHEN EXISTS (SELECT 1 FROM dbo.fn_visible_tasks(@user_id, @role_id, @t) WHERE task_id = @task_id)
                                    OR EXISTS (SELECT 1 FROM dbo.tasks WHERE task_id = @task_id AND (assigned_by = @user_id OR returned_by = @user_id))
                             THEN 1 ELSE 0 END;
      SELECT t.task_id, t.status, t.assignee_id, t.assigned_by, t.accepted_at, t.submitted_at, t.returned_at,
             t.returned_by, ur.full_name AS returned_by_name, t.return_reason, t.reply_symbol, t.parent_task_id,
             p.title AS parent_title, p.task_code AS parent_code, t.due_date,
             CAST(CASE WHEN t.due_date < @t AND t.status IN ('NEW','IN_PROGRESS') THEN 1 ELSE 0 END AS BIT) AS is_overdue,
             dbo.fn_has_permission(@user_id, @role_id, 'F17_TASK_ASSIGN', 'G') AS can_assign,
             ISNULL(dbo.fn_setting_int('TASK_REVIEW_REQUIRED'), 1) AS review_required
      FROM dbo.tasks t
      LEFT JOIN dbo.users ur ON ur.user_id = t.returned_by
      LEFT JOIN dbo.tasks p ON p.task_id = t.parent_task_id
      WHERE t.task_id = @task_id AND @visible = 1;

      SELECT r.result_id, r.submitted_by, us.full_name AS submitted_by_name, r.submitted_at, r.result_note,
             r.evidence_note, r.evidence_document_id, d.symbol AS evidence_document_symbol,
             d.summary AS evidence_document_summary, r.reply_symbol, r.decision, r.decided_by,
             ud.full_name AS decided_by_name, r.decided_at, r.decision_note
      FROM dbo.task_results r
      JOIN dbo.users us ON us.user_id = r.submitted_by
      LEFT JOIN dbo.users ud ON ud.user_id = r.decided_by
      LEFT JOIN dbo.documents d ON d.document_id = r.evidence_document_id
      WHERE r.task_id = @task_id AND @visible = 1
      ORDER BY r.submitted_at DESC, r.result_id DESC;

      SELECT c.task_id, c.task_code, c.title, c.status, c.progress_percent, c.due_date, c.assignee_id,
             u.full_name AS assignee_name, td.deadline_state
      FROM dbo.tasks c
      JOIN dbo.users u ON u.user_id = c.assignee_id
      JOIN dbo.fn_task_deadline(@t) td ON td.task_id = c.task_id
      WHERE c.parent_task_id = @task_id AND @visible = 1
      ORDER BY c.task_id;

      SELECT tu.update_id, tu.event_code, tu.late_reason
      FROM dbo.task_updates tu
      WHERE tu.task_id = @task_id AND @visible = 1 AND (tu.event_code IS NOT NULL OR tu.late_reason IS NOT NULL);
    `);
  const [rows = [], results = [], children = [], events = []] = r.recordsets || [];
  const row = rows[0];
  if (!row) throw new AppError(404, "NOT_FOUND", "Không tìm thấy nhiệm vụ hoặc bạn không được xem.", 50404);

  const isAssignee = row.assignee_id === userId;
  const isAssigner = row.assigned_by === userId;
  const open = ["NEW", "IN_PROGRESS"].includes(row.status);
  const notAccepted = row.status === "NEW" && !row.accepted_at;
  const toDate = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : d ?? null);
  return {
    task_id: row.task_id,
    status: row.status,
    accepted_at: row.accepted_at,
    submitted_at: row.submitted_at,
    returned_at: row.returned_at,
    returned_by: row.returned_by,
    returned_by_name: row.returned_by_name,
    return_reason: row.return_reason,
    reply_symbol: row.reply_symbol,
    is_overdue: Boolean(row.is_overdue),
    review_required: Number(row.review_required) === 1,
    parent: row.parent_task_id
      ? { task_id: row.parent_task_id, task_code: row.parent_code, title: row.parent_title }
      : null,
    results,
    children: children.map((c) => ({ ...c, due_date: toDate(c.due_date) })),
    events,
    actions: {
      can_accept: isAssignee && notAccepted,
      can_return: isAssignee && notAccepted,
      can_submit: isAssignee && open,
      can_evaluate: isAssigner && row.status === "SUBMITTED",
      can_reassign_back: isAssigner && row.status === "RETURNED",
      can_assign_subtask: isAssignee && open && Boolean(row.can_assign),
      late_reason_required: isAssignee && open && Boolean(row.is_overdue),
    },
  };
}

/** Việc người dùng đã giao đang chờ mình xử lý: kết quả chờ đánh giá, việc bị trả lại. */
async function listMyQueue({ userId, roleId }) {
  const pool = await getPool();
  const r = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .query(`
      IF NOT EXISTS (SELECT 1 FROM dbo.fn_user_context(@user_id, @role_id)) RETURN;
      SELECT t.task_id, t.task_code, t.title, t.status, t.due_date, t.submitted_at, t.returned_at, t.return_reason,
             t.assignee_id, u.full_name AS assignee_name, ur.full_name AS returned_by_name,
             (SELECT TOP (1) r.result_note FROM dbo.task_results r WHERE r.task_id = t.task_id AND r.decision = 'PENDING') AS result_note
      FROM dbo.tasks t
      JOIN dbo.users u ON u.user_id = t.assignee_id
      LEFT JOIN dbo.users ur ON ur.user_id = t.returned_by
      WHERE t.assigned_by = @user_id AND t.status IN ('SUBMITTED','RETURNED')
      ORDER BY CASE t.status WHEN 'RETURNED' THEN 0 ELSE 1 END, ISNULL(t.returned_at, t.submitted_at) DESC;
    `);
  const items = (r.recordset || []).map((x) => ({
    ...x,
    due_date: x.due_date instanceof Date ? x.due_date.toISOString().slice(0, 10) : x.due_date,
  }));
  return {
    items,
    to_review: items.filter((x) => x.status === "SUBMITTED").length,
    returned: items.filter((x) => x.status === "RETURNED").length,
  };
}

module.exports = {
  acceptTask,
  returnTask,
  submitResult,
  evaluateResult,
  assignSubtask,
  getLifecycle,
  listMyQueue,
  _internals: { text, parseIsoDate },
};
