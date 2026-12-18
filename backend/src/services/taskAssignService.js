/**
 * 3.1 – Theo dõi nhiệm vụ: giao việc, chuyển việc, hủy việc và số liệu theo dõi.
 * Quy tắc quyền nằm trong thủ tục CSDL (sp_assign_task, sp_reassign_task, sp_cancel_task):
 *   F17_TASK_ASSIGN / G – PCT, TP toàn phòng; PTP chỉ trong mảng phụ trách (leader_fields);
 *   chỉ giao / chuyển cho cán bộ cấp thấp hơn đang hoạt động.
 */
const { sql, getPool } = require("../config/db");
const { AppError } = require("../utils/apiResponse");
const {
  parsePositiveInt,
  parseIsoDate,
  hexToBuffer,
  bufferToHex,
} = require("../utils/workflowHelpers");

const VALID_PRIORITIES = new Set(["LOW", "NORMAL", "HIGH", "URGENT"]);

function requiredText(value, max, label) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new AppError(400, "BAD_REQUEST", `${label} không được để trống.`, 50400);
  }
  if (value.trim().length > max) {
    throw new AppError(400, "BAD_REQUEST", `${label} tối đa ${max} ký tự.`, 50400);
  }
  return value.trim();
}

function optionalText(value, max, label) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > max) {
    throw new AppError(400, "BAD_REQUEST", `${label} không hợp lệ.`, 50400);
  }
  return value.trim() || null;
}

function required(value, label) {
  if (value === null || value === undefined) {
    throw new AppError(400, "BAD_REQUEST", `Thiếu ${label}.`, 50400);
  }
  return value;
}

async function checkPermission(pool, userId, roleId, functionCode, actions) {
  const request = pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("function_code", sql.VarChar(40), functionCode);
  const checks = actions
    .map((a) => `dbo.fn_has_permission(@user_id, @role_id, @function_code, '${a}') = 1`)
    .join(" OR ");
  const res = await request.query(`SELECT CASE WHEN ${checks} THEN 1 ELSE 0 END AS allowed`);
  return Boolean(res.recordset?.[0]?.allowed);
}

/** Danh sách cán bộ được giao việc (cấp thấp hơn) và các lĩnh vực được giao. */
async function listAssignees({ userId, roleId }) {
  const pool = await getPool();
  if (!(await checkPermission(pool, userId, roleId, "F17_TASK_ASSIGN", ["G"]))) {
    throw new AppError(403, "FORBIDDEN", "Vai trò hiện tại không được giao việc.", 50403);
  }
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .query(`
      DECLARE @rank TINYINT, @code VARCHAR(20);
      SELECT @rank = rank_no, @code = role_code FROM dbo.fn_user_context(@user_id, @role_id);

      SELECT u.user_id, u.full_name, MIN(r.rank_no) AS rank_no,
             MIN(r.code) AS role_code, MIN(r.name) AS role_name,
             MIN(r.field_id) AS field_id, MIN(f.name) AS field_name
      FROM dbo.users u
      JOIN dbo.user_roles ur ON ur.user_id = u.user_id
      JOIN dbo.roles r ON r.role_id = ur.role_id
      LEFT JOIN dbo.fields f ON f.field_id = r.field_id
      WHERE u.is_active = 1 AND r.rank_no > @rank
      GROUP BY u.user_id, u.full_name
      ORDER BY MIN(r.rank_no), u.full_name;

      SELECT f.field_id, f.name
      FROM dbo.fields f
      WHERE f.is_active = 1
        AND (@code <> 'PTP' OR EXISTS (SELECT 1 FROM dbo.leader_fields lf
                                       WHERE lf.user_id = @user_id AND lf.field_id = f.field_id))
      ORDER BY f.field_id;
    `);
  const [assignees = [], fields = []] = result.recordsets || [];
  return { assignees, fields };
}

async function assignTask({
  userId,
  roleId,
  title,
  description,
  fieldId,
  assigneeId,
  dueDate,
  priority,
  documentId,
  meetingId,
  parentTaskId,
}) {
  const cleanTitle = requiredText(title, 300, "Tên nhiệm vụ");
  const parsedField = required(parsePositiveInt(fieldId, "Lĩnh vực"), "lĩnh vực");
  const parsedAssignee = required(parsePositiveInt(assigneeId, "Người xử lý"), "người xử lý");
  const parsedDue = required(parseIsoDate(dueDate, "Hạn xử lý"), "hạn xử lý");
  const normalizedPriority =
    priority === undefined || priority === null || priority === ""
      ? "NORMAL"
      : String(priority).trim().toUpperCase();
  if (!VALID_PRIORITIES.has(normalizedPriority)) {
    throw new AppError(400, "BAD_REQUEST", "Mức ưu tiên không hợp lệ (LOW, NORMAL, HIGH, URGENT).", 50400);
  }

  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("title", sql.NVarChar(300), cleanTitle)
    .input("description", sql.NVarChar(sql.MAX), optionalText(description, 4000, "Mô tả"))
    .input("field_id", sql.Int, parsedField)
    .input("assignee_id", sql.Int, parsedAssignee)
    .input("due_date", sql.Date, parsedDue)
    .input("priority", sql.VarChar(10), normalizedPriority)
    .input("document_id", sql.Int, parsePositiveInt(documentId, "Mã văn bản"))
    .input("meeting_id", sql.Int, parsePositiveInt(meetingId, "Mã cuộc họp"))
    .input("parent_task_id", sql.Int, parsePositiveInt(parentTaskId, "Mã việc cha"))
    .output("task_id", sql.Int)
    .execute("dbo.sp_assign_task");
  return { task_id: result.output.task_id, status: "NEW", parent_task_id: parsePositiveInt(parentTaskId, "Mã việc cha") };
}

async function getTaskRowVer(pool, taskId) {
  const res = await pool
    .request()
    .input("task_id", sql.Int, taskId)
    .query("SELECT task_id, status, assignee_id, due_date, row_ver FROM dbo.tasks WHERE task_id = @task_id");
  const row = res.recordset?.[0];
  return row ? { ...row, row_ver: bufferToHex(row.row_ver) } : null;
}

async function reassignTask({ userId, roleId, taskId, newAssigneeId, reason, newDueDate, rowVer, ipAddress }) {
  const parsedTask = required(parsePositiveInt(taskId, "Mã nhiệm vụ"), "mã nhiệm vụ");
  const parsedAssignee = required(parsePositiveInt(newAssigneeId, "Người nhận mới"), "người nhận mới");
  const pool = await getPool();
  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("task_id", sql.Int, parsedTask)
    .input("new_assignee_id", sql.Int, parsedAssignee)
    .input("reason", sql.NVarChar(500), optionalText(reason, 500, "Lý do"))
    .input("new_due_date", sql.Date, parseIsoDate(newDueDate, "Hạn mới"))
    .input("row_ver", sql.VarBinary(8), hexToBuffer(rowVer))
    .input("ip_address", sql.VarChar(45), ipAddress ? String(ipAddress).slice(0, 45) : null)
    .execute("dbo.sp_reassign_task");
  return getTaskRowVer(pool, parsedTask);
}

async function cancelTask({ userId, roleId, taskId, reason, rowVer, ipAddress }) {
  const parsedTask = required(parsePositiveInt(taskId, "Mã nhiệm vụ"), "mã nhiệm vụ");
  const pool = await getPool();
  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("task_id", sql.Int, parsedTask)
    .input("reason", sql.NVarChar(500), optionalText(reason, 500, "Lý do"))
    .input("row_ver", sql.VarBinary(8), hexToBuffer(rowVer))
    .input("ip_address", sql.VarChar(45), ipAddress ? String(ipAddress).slice(0, 45) : null)
    .execute("dbo.sp_cancel_task");
  return getTaskRowVer(pool, parsedTask);
}

/**
 * Số liệu theo dõi: theo lĩnh vực và theo người xử lý, trên đúng tập nhiệm vụ người dùng được xem
 * (fn_visible_tasks: lãnh đạo – cả phòng; chuyên viên – việc của mình).
 */
async function getTrackingSummary({ userId, roleId, fieldId, today }) {
  const pool = await getPool();
  if (!(await checkPermission(pool, userId, roleId, "F20_PROGRESS_TRACKING", ["X"]))) {
    throw new AppError(403, "FORBIDDEN", "Vai trò hiện tại không được theo dõi tiến độ.", 50403);
  }
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("today", sql.Date, parseIsoDate(today, "Ngày mốc"))
    .input("field_id", sql.Int, parsePositiveInt(fieldId, "Lĩnh vực"))
    .query(`
      DECLARE @t DATE = ISNULL(@today, CAST(SYSDATETIME() AS DATE));
      SELECT vt.field_id, vt.field_name,
             SUM(CASE WHEN vt.status IN ('NEW','IN_PROGRESS') THEN 1 ELSE 0 END) AS open_tasks,
             SUM(CASE WHEN vt.deadline_state = 'OVERDUE' THEN 1 ELSE 0 END) AS overdue,
             SUM(CASE WHEN vt.deadline_state = 'DUE_SOON' THEN 1 ELSE 0 END) AS due_soon,
             SUM(CASE WHEN vt.deadline_state = 'ON_TRACK' THEN 1 ELSE 0 END) AS on_track,
             SUM(CASE WHEN vt.status = 'DONE' THEN 1 ELSE 0 END) AS done,
             SUM(CASE WHEN vt.is_done_late = 1 THEN 1 ELSE 0 END) AS done_late,
             CAST(AVG(CASE WHEN vt.status IN ('NEW','IN_PROGRESS') THEN CAST(vt.progress_percent AS DECIMAL(5,1)) END) AS DECIMAL(5,1)) AS avg_progress
      FROM dbo.fn_visible_tasks(@user_id, @role_id, @t) vt
      WHERE vt.status <> 'CANCELLED' AND (@field_id IS NULL OR vt.field_id = @field_id)
      GROUP BY vt.field_id, vt.field_name
      ORDER BY vt.field_id;

      SELECT vt.assignee_id, vt.assignee_name, MIN(vt.field_name) AS field_name,
             SUM(CASE WHEN vt.status IN ('NEW','IN_PROGRESS') THEN 1 ELSE 0 END) AS open_tasks,
             SUM(CASE WHEN vt.deadline_state = 'OVERDUE' THEN 1 ELSE 0 END) AS overdue,
             SUM(CASE WHEN vt.deadline_state = 'DUE_SOON' THEN 1 ELSE 0 END) AS due_soon,
             SUM(CASE WHEN vt.status = 'DONE' THEN 1 ELSE 0 END) AS done
      FROM dbo.fn_visible_tasks(@user_id, @role_id, @t) vt
      WHERE vt.status <> 'CANCELLED' AND (@field_id IS NULL OR vt.field_id = @field_id)
      GROUP BY vt.assignee_id, vt.assignee_name
      ORDER BY SUM(CASE WHEN vt.deadline_state = 'OVERDUE' THEN 1 ELSE 0 END) DESC, vt.assignee_name;

      SELECT SYSDATETIME() AS as_of;
    `);
  const [byField = [], byAssignee = [], meta = []] = result.recordsets || [];
  const num = (rows) =>
    rows.map((r) => {
      const out = { ...r };
      for (const k of ["open_tasks", "overdue", "due_soon", "on_track", "done", "done_late"]) {
        if (k in out) out[k] = Number(out[k] || 0);
      }
      if ("avg_progress" in out) out.avg_progress = out.avg_progress === null ? null : Number(out.avg_progress);
      return out;
    });
  return { by_field: num(byField), by_assignee: num(byAssignee), as_of: meta[0]?.as_of ?? null };
}

module.exports = {
  listAssignees,
  assignTask,
  reassignTask,
  cancelTask,
  getTrackingSummary,
};
