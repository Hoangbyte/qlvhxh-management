/**
 * 3.3 – Lịch họp lãnh đạo và nhắc lịch.
 * Quyền xem lấy từ dbo.fn_visible_meetings (lãnh đạo xem mọi cuộc họp; chuyên viên chỉ cuộc
 * họp mình được mời). Tạo / sửa / kết thúc / hủy qua thủ tục, thủ tục tự kiểm F22_MEETING S/C.
 */
const { sql, getPool } = require("../config/db");
const { AppError } = require("../utils/apiResponse");
const { parsePositiveInt, parseIsoDate, formatDateOnly } = require("../utils/workflowHelpers");

const VALID_ROLES = new Set(["CHAIR", "MEMBER", "SECRETARY", "GUEST"]);
const LOCAL_DATETIME = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Thời gian họp nhận dạng "YYYY-MM-DDTHH:mm" (giờ địa phương, đúng như ô datetime-local của trình duyệt).
 * Đổi sang Date theo UTC cùng giá trị số để driver mssql (useUTC mặc định) ghi đúng giờ đã nhập.
 */
function parseLocalDateTime(value, label) {
  if (typeof value !== "string") {
    throw new AppError(400, "BAD_REQUEST", `${label} không hợp lệ (YYYY-MM-DDTHH:mm).`, 50400);
  }
  const m = LOCAL_DATETIME.exec(value.trim());
  if (!m) {
    throw new AppError(400, "BAD_REQUEST", `${label} không hợp lệ (YYYY-MM-DDTHH:mm).`, 50400);
  }
  const [y, mo, d, h, mi, se] = m.slice(1).map((x) => Number(x || 0));
  const date = new Date(Date.UTC(y, mo - 1, d, h, mi, se));
  if (date.getUTCMonth() + 1 !== mo || date.getUTCDate() !== d || h > 23 || mi > 59) {
    throw new AppError(400, "BAD_REQUEST", `${label} không hợp lệ.`, 50400);
  }
  return date;
}

/** Trả thời gian dạng "YYYY-MM-DDTHH:mm" (giờ địa phương như đã lưu). */
function toLocalText(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return d.toISOString().slice(0, 16);
}

function optionalText(value, max, label) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > max) {
    throw new AppError(400, "BAD_REQUEST", `${label} không hợp lệ.`, 50400);
  }
  return value.trim() || null;
}

function normalizeParticipants(list) {
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list) || list.length > 100) {
    throw new AppError(400, "BAD_REQUEST", "Danh sách thành phần dự họp không hợp lệ.", 50400);
  }
  return list.map((item) => {
    const raw = typeof item === "object" && item !== null ? item : { user_id: item };
    const userId = parsePositiveInt(raw.user_id, "Thành phần dự họp");
    const role = raw.role ? String(raw.role).trim().toUpperCase() : "MEMBER";
    if (!userId || !VALID_ROLES.has(role)) {
      throw new AppError(400, "BAD_REQUEST", "Thành phần dự họp không hợp lệ.", 50400);
    }
    return { user_id: userId, role };
  });
}

function normalizeDocumentIds(list) {
  if (list === undefined || list === null) return [];
  if (!Array.isArray(list) || list.length > 50) {
    throw new AppError(400, "BAD_REQUEST", "Danh sách tài liệu không hợp lệ.", 50400);
  }
  return [...new Set(list.map((x) => parsePositiveInt(x, "Mã tài liệu")))].filter(Boolean);
}

function mapMeeting(row) {
  return {
    ...row,
    start_at: toLocalText(row.start_at),
    end_at: toLocalText(row.end_at),
    can_edit: Boolean(row.can_edit),
    is_participant: Boolean(row.is_participant),
  };
}

async function listMeetings({ userId, roleId, scope = "upcoming", from, to }) {
  const normalizedScope = String(scope || "upcoming").toLowerCase();
  if (!["upcoming", "past", "all"].includes(normalizedScope)) {
    throw new AppError(400, "BAD_REQUEST", "Phạm vi (scope) phải là upcoming, past hoặc all.", 50400);
  }
  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("scope", sql.VarChar(10), normalizedScope)
    .input("from", sql.Date, parseIsoDate(from, "Từ ngày"))
    .input("to", sql.Date, parseIsoDate(to, "Đến ngày"))
    .query(`
      SELECT m.meeting_id, m.title, m.location, m.start_at, m.end_at, m.status, m.remind_before_minutes,
             m.chaired_by, chair.full_name AS chaired_by_name, m.created_by,
             v.can_edit, v.is_participant, my.attendance AS my_attendance, my.participant_role AS my_role,
             (SELECT COUNT(*) FROM dbo.meeting_participants p WHERE p.meeting_id = m.meeting_id) AS participant_count,
             (SELECT COUNT(*) FROM dbo.tasks t WHERE t.meeting_id = m.meeting_id AND t.status <> 'CANCELLED') AS task_count
      FROM dbo.fn_visible_meetings(@user_id, @role_id) v
      JOIN dbo.meetings m ON m.meeting_id = v.meeting_id
      LEFT JOIN dbo.users chair ON chair.user_id = m.chaired_by
      LEFT JOIN dbo.meeting_participants my ON my.meeting_id = m.meeting_id AND my.user_id = @user_id
      WHERE (@scope = 'all'
             OR (@scope = 'upcoming' AND m.status = 'SCHEDULED' AND m.end_at >= SYSDATETIME())
             OR (@scope = 'past' AND (m.status <> 'SCHEDULED' OR m.end_at < SYSDATETIME())))
        AND (@from IS NULL OR CAST(m.start_at AS DATE) >= @from)
        AND (@to IS NULL OR CAST(m.start_at AS DATE) <= @to)
      ORDER BY CASE WHEN @scope = 'past' THEN m.start_at END DESC,  -- cuộc họp cũ: mới nhất lên đầu
               m.start_at ASC;
    `);
  return (result.recordset || []).map(mapMeeting);
}

async function getMeeting({ userId, roleId, meetingId }) {
  const id = parsePositiveInt(meetingId, "Mã cuộc họp");
  if (!id) throw new AppError(400, "BAD_REQUEST", "Thiếu mã cuộc họp.", 50400);
  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("meeting_id", sql.Int, id)
    .query(`
      SELECT m.meeting_id, m.title, m.content, m.location, m.start_at, m.end_at, m.status,
             m.remind_before_minutes, m.chaired_by, chair.full_name AS chaired_by_name,
             m.created_by, creator.full_name AS created_by_name, m.created_at, m.updated_at,
             m.cancel_reason, m.conclusion, v.can_edit, v.is_participant,
             my.attendance AS my_attendance
      FROM dbo.fn_visible_meetings(@user_id, @role_id) v
      JOIN dbo.meetings m ON m.meeting_id = v.meeting_id
      LEFT JOIN dbo.users chair ON chair.user_id = m.chaired_by
      JOIN dbo.users creator ON creator.user_id = m.created_by
      LEFT JOIN dbo.meeting_participants my ON my.meeting_id = m.meeting_id AND my.user_id = @user_id
      WHERE m.meeting_id = @meeting_id;

      SELECT p.user_id, u.full_name, u.position_title, p.participant_role, p.attendance
      FROM dbo.meeting_participants p
      JOIN dbo.users u ON u.user_id = p.user_id
      WHERE p.meeting_id = @meeting_id
        AND EXISTS (SELECT 1 FROM dbo.fn_visible_meetings(@user_id, @role_id) v WHERE v.meeting_id = @meeting_id)
      ORDER BY CASE p.participant_role WHEN 'CHAIR' THEN 0 WHEN 'SECRETARY' THEN 1 WHEN 'MEMBER' THEN 2 ELSE 3 END, u.full_name;

      -- tài liệu họp: chỉ trả văn bản người xem có quyền xem
      SELECT d.document_id, d.symbol, d.summary, d.status, d.security_level, RTRIM(d.direction) AS direction
      FROM dbo.meeting_documents md
      JOIN dbo.documents d ON d.document_id = md.document_id
      JOIN dbo.fn_visible_documents(@user_id, @role_id) vd ON vd.document_id = d.document_id
      WHERE md.meeting_id = @meeting_id
        AND EXISTS (SELECT 1 FROM dbo.fn_visible_meetings(@user_id, @role_id) v WHERE v.meeting_id = @meeting_id)
      ORDER BY md.added_at;

      -- nhiệm vụ giao sau họp (trong phạm vi nhiệm vụ người xem được thấy)
      SELECT vt.task_id, vt.task_code, vt.title, vt.assignee_name, vt.due_date, vt.status, vt.deadline_state
      FROM dbo.fn_visible_tasks(@user_id, @role_id, CAST(SYSDATETIME() AS DATE)) vt
      WHERE vt.meeting_id = @meeting_id
        AND EXISTS (SELECT 1 FROM dbo.fn_visible_meetings(@user_id, @role_id) v WHERE v.meeting_id = @meeting_id)
      ORDER BY vt.task_id;
    `);
  const [meetingRows = [], participants = [], documents = [], tasks = []] = result.recordsets || [];
  if (!meetingRows[0]) {
    throw new AppError(404, "NOT_FOUND", "Không tìm thấy cuộc họp hoặc bạn không được mời.", 50404);
  }
  return {
    ...mapMeeting(meetingRows[0]),
    participants,
    documents,
    tasks: tasks.map((t) => ({ ...t, due_date: formatDateOnly(t.due_date) })),
  };
}

/** Danh sách cán bộ để chọn chủ trì / thành phần (chỉ cho người được lập lịch). */
async function listMeetingOptions({ userId, roleId }) {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .query(`
      IF dbo.fn_has_permission(@user_id, @role_id, 'F22_MEETING', 'S') = 0
         AND dbo.fn_has_permission(@user_id, @role_id, 'F22_MEETING', 'C') = 0
          THROW 50403, N'Chỉ Trưởng phòng / Phó Trưởng phòng được lập lịch họp.', 1;
      SELECT u.user_id, u.full_name, u.position_title, MIN(r.rank_no) AS rank_no, MIN(r.role_level) AS role_level
      FROM dbo.users u
      JOIN dbo.user_roles ur ON ur.user_id = u.user_id
      JOIN dbo.roles r ON r.role_id = ur.role_id
      WHERE u.is_active = 1
      GROUP BY u.user_id, u.full_name, u.position_title
      ORDER BY MIN(r.rank_no), u.full_name;
    `);
  return { users: result.recordset || [] };
}

async function saveMeeting({ userId, roleId, meetingId = null, body, ipAddress }) {
  const b = body || {};
  if (typeof b.title !== "string" || !b.title.trim()) {
    throw new AppError(400, "BAD_REQUEST", "Tên cuộc họp không được để trống.", 50400);
  }
  const chairedBy = parsePositiveInt(b.chaired_by, "Người chủ trì");
  if (!chairedBy) throw new AppError(400, "BAD_REQUEST", "Thiếu người chủ trì.", 50400);
  const remind =
    b.remind_before_minutes === undefined || b.remind_before_minutes === null || b.remind_before_minutes === ""
      ? 30
      : Number(b.remind_before_minutes);
  if (!Number.isInteger(remind)) {
    throw new AppError(400, "BAD_REQUEST", "Thời gian nhắc trước không hợp lệ.", 50400);
  }
  const id = meetingId === null ? null : parsePositiveInt(meetingId, "Mã cuộc họp");

  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("meeting_id", sql.Int, id)
    .input("title", sql.NVarChar(300), b.title.trim().slice(0, 300))
    .input("content", sql.NVarChar(sql.MAX), optionalText(b.content, 8000, "Nội dung"))
    .input("location", sql.NVarChar(200), optionalText(b.location, 200, "Địa điểm"))
    .input("start_at", sql.DateTime2(0), parseLocalDateTime(b.start_at, "Thời gian bắt đầu"))
    .input("end_at", sql.DateTime2(0), parseLocalDateTime(b.end_at, "Thời gian kết thúc"))
    .input("chaired_by", sql.Int, chairedBy)
    .input("remind_before_minutes", sql.Int, remind)
    .input("participants", sql.NVarChar(sql.MAX), JSON.stringify(normalizeParticipants(b.participants)))
    .input("document_ids", sql.NVarChar(sql.MAX), JSON.stringify(normalizeDocumentIds(b.document_ids)))
    .input("ip_address", sql.VarChar(45), ipAddress ? String(ipAddress).slice(0, 45) : null)
    .output("saved_meeting_id", sql.Int)
    .execute("dbo.sp_save_meeting");
  return getMeeting({ userId, roleId, meetingId: result.output.saved_meeting_id });
}

async function setMeetingStatus({ userId, roleId, meetingId, status, note, ipAddress }) {
  const id = parsePositiveInt(meetingId, "Mã cuộc họp");
  const normalized = String(status || "").trim().toUpperCase();
  const pool = await getPool();
  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("meeting_id", sql.Int, id)
    .input("status", sql.VarChar(10), normalized.slice(0, 10))
    .input("note", sql.NVarChar(sql.MAX), optionalText(note, 8000, "Ghi chú"))
    .input("ip_address", sql.VarChar(45), ipAddress ? String(ipAddress).slice(0, 45) : null)
    .execute("dbo.sp_set_meeting_status");
  return getMeeting({ userId, roleId, meetingId: id });
}

async function respondMeeting({ userId, roleId, meetingId, attendance }) {
  const id = parsePositiveInt(meetingId, "Mã cuộc họp");
  const pool = await getPool();
  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("meeting_id", sql.Int, id)
    .input("attendance", sql.VarChar(10), String(attendance || "").trim().toUpperCase().slice(0, 10))
    .execute("dbo.sp_respond_meeting");
  return getMeeting({ userId, roleId, meetingId: id });
}

let lastReminderRun = 0;
/** Sinh thông báo nhắc lịch họp và cảnh báo hạn nhiệm vụ (idempotent, tối đa 1 lần / phút). */
async function generateReminders({ force = false } = {}) {
  const now = Date.now();
  if (!force && now - lastReminderRun < 60_000) return null;
  lastReminderRun = now;
  const pool = await getPool();
  const meeting = await pool.request().execute("dbo.sp_generate_meeting_reminders");
  const deadline = await pool.request().execute("dbo.sp_generate_deadline_notifications");
  return {
    meeting_reminders: Number(meeting.recordset?.[0]?.notifications_created || 0),
    deadline_notifications: Number(deadline.recordset?.[0]?.notifications_created || 0),
  };
}

module.exports = {
  listMeetings,
  getMeeting,
  listMeetingOptions,
  saveMeeting,
  setMeetingStatus,
  respondMeeting,
  generateReminders,
  parseLocalDateTime,
};
