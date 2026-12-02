const { sql } = require("../config/db");
const { AppError } = require("./apiResponse");

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_SQL_INT = 2147483647;

function parsePositiveInt(value, fieldLabel) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (
    (typeof value !== "string" && typeof value !== "number") ||
    !/^[1-9]\d*$/.test(String(value).trim())
  ) {
    throw new AppError(400, "BAD_REQUEST", `${fieldLabel} không hợp lệ.`, 50400);
  }
  const parsed = Number(String(value).trim());
  if (!Number.isSafeInteger(parsed) || parsed <= 0 || parsed > MAX_SQL_INT) {
    throw new AppError(400, "BAD_REQUEST", `${fieldLabel} không hợp lệ.`, 50400);
  }
  return parsed;
}

function parseIsoDate(value, fieldLabel) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string" || !ISO_DATE_REGEX.test(value.trim())) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      `${fieldLabel} phải theo định dạng YYYY-MM-DD.`,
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
      `${fieldLabel} không phải ngày hợp lệ.`,
      50400,
    );
  }

  return trimmed;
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
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  return String(value);
}

function bufferToHex(value) {
  if (value === undefined || value === null) {
    return null;
  }
  if (Buffer.isBuffer(value)) {
    return `0x${value.toString("hex").toUpperCase()}`;
  }
  if (typeof value === "string") {
    return value.startsWith("0x") ? value : `0x${value}`;
  }
  return null;
}

function hexToBuffer(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (Buffer.isBuffer(value)) {
    if (value.length !== 8) {
      throw new AppError(
        400,
        "BAD_REQUEST",
        "Mã phiên bản dữ liệu (row_ver) không hợp lệ.",
        50400,
      );
    }
    return value;
  }
  if (typeof value !== "string") {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Mã phiên bản dữ liệu (row_ver) không hợp lệ.",
      50400,
    );
  }

  const cleaned = value.trim().replace(/^0x/i, "");
  if (!/^[0-9a-f]{16}$/i.test(cleaned)) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Mã phiên bản dữ liệu (row_ver) không hợp lệ.",
      50400,
    );
  }
  return Buffer.from(cleaned, "hex");
}

function normalizeOptionalText(value, maxLength = 1000) {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return trimmed.slice(0, maxLength);
}

function buildPaging(page = 1, pageSize = 20) {
  const parsedPage = parsePositiveInt(page, "Trang") ?? 1;
  const parsedPageSize = parsePositiveInt(pageSize, "Kích thước trang") ?? 20;
  const clampedPageSize = Math.min(Math.max(parsedPageSize, 1), 100);
  const offset = (parsedPage - 1) * clampedPageSize;
  if (!Number.isSafeInteger(offset) || offset > MAX_SQL_INT) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Trang vượt quá giới hạn phân trang.",
      50400,
    );
  }
  return {
    page: parsedPage,
    pageSize: clampedPageSize,
    offset,
  };
}

function getClientIp(req) {
  const forwarded = req.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim().length > 0) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || null;
}

function computeDeadlineMeta({
  dueDate,
  workingDaysLeft,
  dueSoonDays = 2,
  isClosed = false,
  closedLabel = "Đã xử lý",
  isPastDue = false,
  today = null,
}) {
  const normalizedDueDate = formatDateOnly(dueDate);
  const normalizedWorkingDays =
    workingDaysLeft === null || workingDaysLeft === undefined
      ? null
      : Number(workingDaysLeft);
  const calendarCovered = normalizedWorkingDays !== null;

  if (isClosed) {
    return {
      due_date: normalizedDueDate,
      working_days_left: normalizedWorkingDays,
      calendar_covered: calendarCovered,
      deadline_state: "DONE",
      deadline_label: closedLabel,
      is_overdue: false,
      is_due_soon: false,
    };
  }

  if (!normalizedDueDate) {
    return {
      due_date: null,
      working_days_left: null,
      calendar_covered: false,
      deadline_state: "NO_DUE_DATE",
      deadline_label: "Chưa đặt hạn xử lý",
      is_overdue: false,
      is_due_soon: false,
    };
  }

  const pastDue =
    Boolean(isPastDue) ||
    (typeof today === "string" &&
      ISO_DATE_REGEX.test(today) &&
      normalizedDueDate < today) ||
    (normalizedWorkingDays !== null && normalizedWorkingDays < 0);

  let deadlineState;
  let deadlineLabel;

  if (pastDue) {
    deadlineState = "OVERDUE";
    deadlineLabel =
      normalizedWorkingDays !== null
        ? `Quá hạn ${Math.abs(normalizedWorkingDays)} ngày làm việc`
        : "Quá hạn";
  } else if (calendarCovered && normalizedWorkingDays <= dueSoonDays) {
    deadlineState = "DUE_SOON";
    deadlineLabel =
      normalizedWorkingDays === 0
        ? "Hạn hôm nay"
        : `Sắp đến hạn (còn ${normalizedWorkingDays} ngày làm việc)`;
  } else {
    deadlineState = "ON_TRACK";
    deadlineLabel = calendarCovered
      ? `Còn ${normalizedWorkingDays} ngày làm việc`
      : "Trong hạn (chưa có lịch ngày làm việc)";
  }

  return {
    due_date: normalizedDueDate,
    working_days_left: normalizedWorkingDays,
    calendar_covered: calendarCovered,
    deadline_state: deadlineState,
    deadline_label: deadlineLabel,
    is_overdue: deadlineState === "OVERDUE",
    is_due_soon: deadlineState === "DUE_SOON",
  };
}

function formatAuditTrail(rows) {
  return (rows || []).map((row) => {
    let parsedDetail = row.detail ?? null;
    if (typeof row.detail === "string" && row.detail.trim().length > 0) {
      try {
        parsedDetail = JSON.parse(row.detail);
      } catch {
        parsedDetail = row.detail;
      }
    }

    return {
      log_id: Number(row.log_id),
      created_at: row.created_at,
      actor: row.actor ?? null,
      actor_role: row.actor_role ?? null,
      action: row.action,
      detail: parsedDetail,
    };
  });
}

async function fetchAuditTrail(pool, { userId, roleId, entityType, entityId }) {
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("entity_type", sql.VarChar(12), entityType)
    .input("entity_id", sql.Int, entityId)
    .query(`
      SELECT log_id, created_at, actor, actor_role, action, detail
      FROM dbo.fn_audit_trail(@user_id, @role_id, @entity_type, @entity_id)
      ORDER BY created_at DESC, log_id DESC
    `);

  return formatAuditTrail(result.recordset);
}

async function fetchDueSoonDays(pool) {
  const result = await pool.request().query(`
    SELECT ISNULL(dbo.fn_setting_int('DUE_SOON_WORKING_DAYS'), 2) AS due_soon_days
  `);
  const val = result.recordset?.[0]?.due_soon_days;
  return val !== undefined && val !== null ? Number(val) : 2;
}

module.exports = {
  parsePositiveInt,
  parseIsoDate,
  formatDateOnly,
  bufferToHex,
  hexToBuffer,
  normalizeOptionalText,
  buildPaging,
  getClientIp,
  computeDeadlineMeta,
  formatAuditTrail,
  fetchAuditTrail,
  fetchDueSoonDays,
};
