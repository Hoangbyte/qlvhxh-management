/**
 * 3.2 – Tổng hợp giao ban và báo cáo theo lĩnh vực.
 * Số liệu tính trong CSDL (sp_briefing_summary, fn_briefing_task_flags): mỗi nhiệm vụ thuộc đúng
 * một cột (đúng hạn / trễ hạn / đang làm / quá hạn) nên có thể đối chiếu tổng trước khi in.
 * Quyền: F21_BRIEFING_REPORT – PCT, PTP xem (X); Trưởng phòng xem, lưu, chốt (S/C).
 */
const { sql, getPool } = require("../config/db");
const { AppError } = require("../utils/apiResponse");
const { parsePositiveInt, parseIsoDate, formatDateOnly } = require("../utils/workflowHelpers");

const NUMERIC_KEYS = [
  "tasks_total",
  "tasks_done_on_time",
  "tasks_done_late",
  "tasks_in_progress",
  "tasks_overdue",
  "pending_approvals",
  "docs_in",
  "docs_out",
  "so_ngay_tre",
];

function toNumbers(row) {
  const out = { ...row };
  for (const k of NUMERIC_KEYS) {
    if (k in out && out[k] !== null) out[k] = Number(out[k]);
  }
  if ("completion_rate" in out) out.completion_rate = out.completion_rate === null ? null : Number(out.completion_rate);
  for (const k of ["original_due_date", "due_date", "period_from", "period_to"]) {
    if (k in out) out[k] = formatDateOnly(out[k]);
  }
  return out;
}

/** Kiểm tra đối chiếu: tổng = 4 cột; dòng TỔNG = cộng các lĩnh vực. */
function reconcile(byField) {
  const fields = byField.filter((r) => r.field_code !== "TOTAL");
  const total = byField.find((r) => r.field_code === "TOTAL");
  const issues = [];
  for (const r of byField) {
    const parts = r.tasks_done_on_time + r.tasks_done_late + r.tasks_in_progress + r.tasks_overdue;
    if (parts !== r.tasks_total) issues.push(`${r.field_name}: tổng ${r.tasks_total} ≠ ${parts}`);
  }
  if (total) {
    for (const k of NUMERIC_KEYS.slice(0, 8)) {
      const sum = fields.reduce((s, r) => s + (r[k] || 0), 0);
      if (sum !== total[k]) issues.push(`Dòng tổng cột ${k}: ${total[k]} ≠ ${sum}`);
    }
  }
  return { ok: issues.length === 0, issues };
}

function parsePeriod(from, to) {
  const f = parseIsoDate(from, "Từ ngày");
  const t = parseIsoDate(to, "Đến ngày");
  if (!f || !t) throw new AppError(400, "BAD_REQUEST", "Phải chọn kỳ báo cáo (từ ngày, đến ngày).", 50400);
  if (f > t) throw new AppError(400, "BAD_REQUEST", "Từ ngày phải trước hoặc bằng đến ngày.", 50400);
  return { from: f, to: t };
}

async function getSummary({ userId, roleId, from, to, fieldId }) {
  const period = parsePeriod(from, to);
  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("from", sql.Date, period.from)
    .input("to", sql.Date, period.to)
    .input("field_id", sql.Int, parsePositiveInt(fieldId, "Lĩnh vực"))
    .execute("dbo.sp_briefing_summary");
  const [byField = [], byAssignee = [], lateTasks = []] = result.recordsets || [];
  const fields = byField.map(toNumbers);
  return {
    period,
    field_id: parsePositiveInt(fieldId, "Lĩnh vực"),
    by_field: fields,
    by_assignee: byAssignee.map(toNumbers),
    late_tasks: lateTasks.map(toNumbers),
    reconciliation: reconcile(fields),
    generated_at: new Date().toISOString(),
  };
}

async function listReports({ userId, roleId }) {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .execute("dbo.sp_list_briefing_reports");
  return (result.recordset || []).map(toNumbers);
}

async function getReport({ userId, roleId, reportId }) {
  const id = parsePositiveInt(reportId, "Mã báo cáo");
  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("report_id", sql.Int, id)
    .execute("dbo.sp_get_briefing_report");
  const [head = [], lines = []] = result.recordsets || [];
  return { ...toNumbers(head[0] || {}), lines: lines.map(toNumbers) };
}

async function createReport({ userId, roleId, title, from, to, fieldId, note, finalize }) {
  const period = parsePeriod(from, to);
  const cleanTitle =
    typeof title === "string" && title.trim() ? title.trim().slice(0, 300) : `Báo cáo giao ban ${period.from} – ${period.to}`;
  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("title", sql.NVarChar(300), cleanTitle)
    .input("from", sql.Date, period.from)
    .input("to", sql.Date, period.to)
    .input("field_id", sql.Int, parsePositiveInt(fieldId, "Lĩnh vực"))
    .input("note", sql.NVarChar(sql.MAX), typeof note === "string" && note.trim() ? note.trim() : null)
    .input("finalize", sql.Bit, finalize === true || finalize === "1" || finalize === 1)
    .output("report_id", sql.Int)
    .execute("dbo.sp_create_briefing_report");
  return getReport({ userId, roleId, reportId: String(result.output.report_id) });
}

async function finalizeReport({ userId, roleId, reportId, note, ipAddress }) {
  const id = parsePositiveInt(reportId, "Mã báo cáo");
  const pool = await getPool();
  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("report_id", sql.Int, id)
    .input("note", sql.NVarChar(sql.MAX), typeof note === "string" && note.trim() ? note.trim() : null)
    .input("ip_address", sql.VarChar(45), ipAddress ? String(ipAddress).slice(0, 45) : null)
    .execute("dbo.sp_finalize_briefing_report");
  return getReport({ userId, roleId, reportId: String(id) });
}

/* ------------------------- Xuất CSV (mở được bằng Excel) ------------------------- */
function csvCell(value) {
  if (value === null || value === undefined) return "";
  const text = String(value);
  // chống chèn công thức khi mở bằng Excel
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function toCsv(rows) {
  // BOM UTF-8 để Excel nhận đúng tiếng Việt
  return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

function summaryToCsv(summary, { title } = {}) {
  const rows = [
    [title || "BÁO CÁO TỔNG HỢP GIAO BAN – PHÒNG VĂN HÓA – XÃ HỘI"],
    [`Kỳ báo cáo: ${summary.period.from} đến ${summary.period.to}`],
    [`Thời điểm lấy số liệu: ${summary.generated_at}`],
    [`Đối chiếu số liệu: ${summary.reconciliation.ok ? "Khớp" : summary.reconciliation.issues.join("; ")}`],
    [],
    ["I. THEO LĨNH VỰC"],
    ["Lĩnh vực", "Tổng việc", "Xong đúng hạn", "Xong trễ hạn", "Đang làm", "Quá hạn", "Tỷ lệ hoàn thành (%)",
      "Hồ sơ chờ ký", "Văn bản đến", "Văn bản đi"],
    ...summary.by_field.map((r) => [r.field_name, r.tasks_total, r.tasks_done_on_time, r.tasks_done_late,
      r.tasks_in_progress, r.tasks_overdue, r.completion_rate ?? "", r.pending_approvals, r.docs_in, r.docs_out]),
    [],
    ["II. THEO NGƯỜI XỬ LÝ"],
    ["Lĩnh vực", "Người xử lý", "Tổng việc", "Xong đúng hạn", "Xong trễ hạn", "Đang làm", "Quá hạn"],
    ...summary.by_assignee.map((r) => [r.field_name, r.assignee_name, r.tasks_total, r.tasks_done_on_time,
      r.tasks_done_late, r.tasks_in_progress, r.tasks_overdue]),
    [],
    ["III. VIỆC QUÁ HẠN / HOÀN THÀNH TRỄ"],
    ["Mã việc", "Tên việc", "Lĩnh vực", "Người xử lý", "Hạn ban đầu", "Hạn hiện hành", "Tình trạng", "Số ngày trễ"],
    ...summary.late_tasks.map((r) => [r.task_code, r.title, r.field_name, r.assignee_name, r.original_due_date,
      r.due_date, r.tinh_trang, r.so_ngay_tre]),
  ];
  return toCsv(rows);
}

function reportToCsv(report) {
  const fieldLines = report.lines.filter((l) => l.assignee_id === null || l.assignee_id === undefined);
  const personLines = report.lines.filter((l) => l.assignee_id !== null && l.assignee_id !== undefined);
  const rows = [
    [report.title],
    [`Kỳ báo cáo: ${report.period_from} đến ${report.period_to}`],
    [`Trạng thái: ${report.status === "FINAL" ? "Đã chốt" : "Bản nháp"} · Người lập: ${report.created_by_name}`],
    report.note ? [`Nhận xét, kiến nghị: ${report.note}`] : [],
    [],
    ["I. THEO LĨNH VỰC"],
    ["Lĩnh vực", "Tổng việc", "Xong đúng hạn", "Xong trễ hạn", "Đang làm", "Quá hạn", "Hồ sơ chờ ký", "Văn bản đến", "Văn bản đi"],
    ...fieldLines.map((r) => [r.field_name, r.tasks_total, r.tasks_done_on_time, r.tasks_done_late,
      r.tasks_in_progress, r.tasks_overdue, r.pending_approvals, r.docs_in, r.docs_out]),
    [],
    ["II. THEO NGƯỜI XỬ LÝ"],
    ["Lĩnh vực", "Người xử lý", "Tổng việc", "Xong đúng hạn", "Xong trễ hạn", "Đang làm", "Quá hạn"],
    ...personLines.map((r) => [r.field_name, r.assignee_name, r.tasks_total, r.tasks_done_on_time,
      r.tasks_done_late, r.tasks_in_progress, r.tasks_overdue]),
  ];
  return toCsv(rows);
}

module.exports = {
  getSummary,
  listReports,
  getReport,
  createReport,
  finalizeReport,
  summaryToCsv,
  reportToCsv,
  reconcile,
  csvCell,
};
