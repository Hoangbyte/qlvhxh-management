/**
 * Quản trị tài khoản, nhật ký thao tác, khôi phục dữ liệu mẫu (bổ sung, CSDL file 16, 18).
 * Quyền: F26_ACCOUNT_ADMIN (TP: X, C, D; PCT: X), F25_AUDIT_LOG (PCT, TP) – kiểm tra trong thủ tục CSDL.
 * Mật khẩu tạm sinh ngẫu nhiên ở đây, chỉ trả về MỘT lần trong phản hồi; CSDL chỉ lưu bản băm bcrypt.
 */
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const { sql, getPool } = require("../config/db");
const { AppError } = require("../utils/apiResponse");
const { parsePositiveInt, parseIsoDate } = require("../utils/workflowHelpers");

// bỏ các ký tự dễ nhầm (0/O, 1/l/I)
const TEMP_ALPHABET_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz";
const TEMP_ALPHABET_DIGITS = "23456789";
const AUDIT_ACTIONS = new Set([
  "LOGIN", "LOGIN_FAILED", "LOGOUT", "SWITCH_ROLE", "CREATE", "UPDATE", "DELETE", "VIEW", "DOWNLOAD", "UPLOAD",
  "REGISTER", "DIRECT", "SUBMIT", "APPROVE", "RETURN", "FORWARD", "ISSUE", "ASSIGN", "UPDATE_PROGRESS",
  "EXT_REQUEST", "EXT_APPROVE", "EXT_REJECT", "DELEGATE_ON", "DELEGATE_OFF", "REPORT", "ACCESS_DENIED",
  "SIGN", "NUMBER", "VERIFY", "ADD_RECEIPT", "REGISTER_EXCEPTION", "BOOK_OPEN", "BOOK_CLOSE",
  "ACCEPT", "EVALUATE", "PASSWORD_CHANGE", "PASSWORD_RESET", "ACCOUNT_CREATE", "ACCOUNT_UPDATE",
  "ACCOUNT_LOCK", "ACCOUNT_UNLOCK", "EXPORT", "DEMO_RESET",
]);

/** Mật khẩu tạm 10 ký tự, luôn có chữ hoa, chữ thường và số. */
function generateTempPassword(length = 10) {
  const pick = (alphabet) => alphabet[crypto.randomInt(alphabet.length)];
  const chars = [
    pick("ABCDEFGHJKLMNPQRSTUVWXYZ"),
    pick("abcdefghijkmnpqrstuvwxyz"),
    pick(TEMP_ALPHABET_DIGITS),
  ];
  const all = TEMP_ALPHABET_LETTERS + TEMP_ALPHABET_DIGITS;
  while (chars.length < length) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

function str(value, max, label, { required = false } = {}) {
  if (value === undefined || value === null || (typeof value === "string" && value.trim() === "")) {
    if (required) throw new AppError(400, "BAD_REQUEST", `${label} không được để trống.`, 50400);
    return null;
  }
  if (typeof value !== "string") throw new AppError(400, "BAD_REQUEST", `${label} không hợp lệ.`, 50400);
  const t = value.trim();
  if (t.length > max) throw new AppError(400, "BAD_REQUEST", `${label} tối đa ${max} ký tự.`, 50400);
  return t;
}

function idList(value, label) {
  if (value === undefined || value === null) return null;
  const arr = Array.isArray(value) ? value : String(value).split(",");
  const ids = arr
    .map((v) => String(v).trim())
    .filter((v) => v !== "")
    .map((v) => parsePositiveInt(v, label));
  return [...new Set(ids)].join(",");
}

function parseJson(text, fallback) {
  if (!text) return fallback;
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

async function listUsers({ userId, roleId }) {
  const pool = await getPool();
  const r = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .execute("dbo.sp_admin_list_users");
  const [users = [], roles = [], fields = []] = r.recordsets || [];
  return {
    users: users.map((u) => ({
      ...u,
      is_active: Boolean(u.is_active),
      is_demo_account: Boolean(u.is_demo_account),
      must_change_password: Boolean(u.must_change_password),
      roles: parseJson(u.roles_json, []).map((x) => ({ ...x, is_default: Boolean(x.is_default) })),
      leader_fields: parseJson(u.leader_fields_json, []),
      roles_json: undefined,
      leader_fields_json: undefined,
    })),
    roles,
    fields,
  };
}

async function createUser({ userId, roleId, body, ipAddress }) {
  const username = str(body.username, 50, "Tên đăng nhập", { required: true }).toLowerCase();
  if (!/^[a-z0-9._]{3,50}$/.test(username)) {
    throw new AppError(400, "BAD_REQUEST", "Tên đăng nhập 3–50 ký tự, chỉ gồm chữ thường không dấu, số, dấu chấm, gạch dưới.", 50400);
  }
  const fullName = str(body.full_name, 100, "Họ tên", { required: true });
  const email = str(body.email, 150, "Email");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError(400, "BAD_REQUEST", "Email không hợp lệ.", 50400);
  }
  const roleIds = idList(body.role_ids, "Vai trò");
  if (!roleIds) throw new AppError(400, "BAD_REQUEST", "Phải chọn ít nhất 1 vai trò.", 50400);
  const tempPassword = generateTempPassword();
  const hash = await bcrypt.hash(tempPassword, 10);

  const pool = await getPool();
  const r = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("username", sql.VarChar(50), username)
    .input("password_hash", sql.VarChar(255), hash)
    .input("full_name", sql.NVarChar(100), fullName)
    .input("position_title", sql.NVarChar(150), str(body.position_title, 150, "Chức danh"))
    .input("email", sql.VarChar(150), email)
    .input("phone", sql.VarChar(20), str(body.phone, 20, "Số điện thoại"))
    .input("role_ids", sql.VarChar(200), roleIds)
    .input("default_role_id", sql.Int, parsePositiveInt(body.default_role_id, "Vai trò mặc định"))
    .input("leader_field_ids", sql.VarChar(200), idList(body.leader_field_ids, "Lĩnh vực phụ trách"))
    .input("ip_address", sql.VarChar(45), ipAddress ? String(ipAddress).slice(0, 45) : null)
    .output("new_user_id", sql.Int)
    .execute("dbo.sp_admin_create_user");
  return { user_id: r.output.new_user_id, username, temp_password: tempPassword, must_change_password: true };
}

async function updateUser({ userId, roleId, targetUserId, body, ipAddress }) {
  const target = parsePositiveInt(targetUserId, "Mã tài khoản");
  const email = str(body.email, 150, "Email");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError(400, "BAD_REQUEST", "Email không hợp lệ.", 50400);
  }
  const pool = await getPool();
  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("target_user_id", sql.Int, target)
    .input("full_name", sql.NVarChar(100), str(body.full_name, 100, "Họ tên", { required: true }))
    .input("position_title", sql.NVarChar(150), str(body.position_title, 150, "Chức danh"))
    .input("email", sql.VarChar(150), email)
    .input("phone", sql.VarChar(20), str(body.phone, 20, "Số điện thoại"))
    .input("leader_field_ids", sql.VarChar(200),
      body.leader_field_ids === undefined ? null : idList(body.leader_field_ids, "Lĩnh vực phụ trách") ?? "")
    .input("ip_address", sql.VarChar(45), ipAddress ? String(ipAddress).slice(0, 45) : null)
    .execute("dbo.sp_admin_update_user");
  return { user_id: target, updated: true };
}

async function resetPassword({ userId, roleId, targetUserId, ipAddress }) {
  const target = parsePositiveInt(targetUserId, "Mã tài khoản");
  const tempPassword = generateTempPassword();
  const hash = await bcrypt.hash(tempPassword, 10);
  const pool = await getPool();
  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("target_user_id", sql.Int, target)
    .input("password_hash", sql.VarChar(255), hash)
    .input("ip_address", sql.VarChar(45), ipAddress ? String(ipAddress).slice(0, 45) : null)
    .execute("dbo.sp_admin_reset_password");
  return { user_id: target, temp_password: tempPassword, must_change_password: true, sessions_revoked: true };
}

async function setUserActive({ userId, roleId, targetUserId, isActive, reason, ipAddress }) {
  const target = parsePositiveInt(targetUserId, "Mã tài khoản");
  if (typeof isActive !== "boolean") {
    throw new AppError(400, "BAD_REQUEST", "Trạng thái is_active phải là true hoặc false.", 50400);
  }
  const pool = await getPool();
  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("target_user_id", sql.Int, target)
    .input("is_active", sql.Bit, isActive)
    .input("reason", sql.NVarChar(300), str(reason, 300, "Lý do", { required: !isActive }))
    .input("ip_address", sql.VarChar(45), ipAddress ? String(ipAddress).slice(0, 45) : null)
    .execute("dbo.sp_admin_set_user_active");
  return { user_id: target, is_active: isActive };
}

async function searchAuditLogs({ userId, roleId, query }) {
  const action = query.action ? String(query.action).trim().toUpperCase() : null;
  if (action && !AUDIT_ACTIONS.has(action)) throw new AppError(400, "BAD_REQUEST", "Hành động không hợp lệ.", 50400);
  const entityType = query.entity_type ? String(query.entity_type).trim().toUpperCase().slice(0, 12) : null;
  const page = parsePositiveInt(query.page, "Trang") ?? 1;
  const pageSize = Math.min(parsePositiveInt(query.page_size, "Kích thước trang") ?? 50, 200);
  const pool = await getPool();
  const r = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("from_date", sql.Date, parseIsoDate(query.from_date, "Từ ngày"))
    .input("to_date", sql.Date, parseIsoDate(query.to_date, "Đến ngày"))
    .input("actor_id", sql.Int, parsePositiveInt(query.actor_id, "Người thực hiện"))
    .input("action", sql.VarChar(20), action)
    .input("entity_type", sql.VarChar(12), entityType)
    .input("entity_id", sql.Int, parsePositiveInt(query.entity_id, "Mã đối tượng"))
    .input("keyword", sql.NVarChar(100), str(query.keyword, 100, "Từ khóa"))
    .input("page", sql.Int, page)
    .input("page_size", sql.Int, pageSize)
    .execute("dbo.sp_search_audit_logs");
  const rows = r.recordset || [];
  const total = rows.length ? Number(rows[0].total_rows) : 0;
  return {
    items: rows.map(({ total_rows, ...x }) => ({ ...x, detail: parseJson(x.detail, x.detail) })),
    meta: { page, page_size: pageSize, total, total_pages: Math.max(1, Math.ceil(total / pageSize)) },
    actions: [...AUDIT_ACTIONS],
  };
}

async function demoSnapshotInfo({ userId, roleId }) {
  const pool = await getPool();
  const r = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .execute("dbo.sp_demo_snapshot_info");
  const row = r.recordset?.[0];
  if (!row) return { available: false };
  return { available: true, ...row, demo_mode: Boolean(row.demo_mode) };
}

async function resetDemoData({ userId, roleId, ipAddress, envDemoMode }) {
  if (!envDemoMode) {
    throw new AppError(403, "FORBIDDEN", "Máy chủ không bật chế độ trình diễn (DEMO_MODE=1), không khôi phục dữ liệu mẫu.", 50403);
  }
  const pool = await getPool();
  const r = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("ip_address", sql.VarChar(45), ipAddress ? String(ipAddress).slice(0, 45) : null)
    .execute("dbo.sp_reset_demo_data");
  return { ...(r.recordset?.[0] || {}), sessions_revoked: true };
}

module.exports = {
  generateTempPassword,
  listUsers,
  createUser,
  updateUser,
  resetPassword,
  setUserActive,
  searchAuditLogs,
  demoSnapshotInfo,
  resetDemoData,
};
