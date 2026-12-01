const assert = require("node:assert/strict");
const { afterEach, beforeEach, describe, it } = require("node:test");
const { setPoolProvider } = require("../src/config/db");
const { app } = require("../server");

const SEED_PASSWORD_HASH =
  "$2b$10$FOfZy4YtMG3wtXHmwHbs7usVLIjWrm6wD6DB1XgCrn/eKUznPQGH2";

function addDaysIso(baseIso, deltaDays) {
  const ms = Date.parse(`${baseIso}T00:00:00Z`) + deltaDays * 86400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

function buildCalendarMap(baseIso) {
  const baseYear = Number(baseIso.slice(0, 4));
  const map = new Map();
  for (let y = baseYear - 1; y <= baseYear + 1; y++) {
    const start = Date.UTC(y, 0, 1);
    const end = Date.UTC(y, 11, 31);
    for (let ms = start; ms <= end; ms += 86400_000) {
      const dt = new Date(ms);
      const iso = dt.toISOString().slice(0, 10);
      const day = dt.getUTCDay();
      let isWorking = day !== 0 && day !== 6;
      if (
        iso.endsWith("-01-01") ||
        iso.endsWith("-04-30") ||
        iso.endsWith("-05-01") ||
        iso.endsWith("-09-02")
      ) {
        isWorking = false;
      }
      map.set(iso, { cal_date: iso, is_working_day: isWorking });
    }
  }
  return map;
}

function createWorkflow23MockDb(todayIso = "2026-11-30") {
  const calendarMap = buildCalendarMap(todayIso);

  const fields = [
    { field_id: 1, code: "NV", name: "Nội vụ" },
    { field_id: 2, code: "YT", name: "Y tế" },
    { field_id: 3, code: "GD", name: "Giáo dục" },
    { field_id: 4, code: "VHXH", name: "Văn hóa – Xã hội" },
    { field_id: 5, code: "KHCN", name: "Khoa học và Công nghệ" },
    { field_id: 6, code: "DTTG", name: "Dân tộc – Tôn giáo" },
  ];

  const roles = [
    { role_id: 1, code: "PCT", name: "Phó Chủ tịch UBND phụ trách VH – XH", role_level: "LEADER", rank_no: 1, field_id: null },
    { role_id: 2, code: "TP", name: "Trưởng phòng VH – XH", role_level: "LEADER", rank_no: 2, field_id: null },
    { role_id: 3, code: "PTP", name: "Phó Trưởng phòng VH – XH", role_level: "LEADER", rank_no: 3, field_id: null },
    { role_id: 4, code: "CV_NV", name: "Chuyên viên Nội vụ", role_level: "STAFF", rank_no: 4, field_id: 1 },
    { role_id: 5, code: "CV_YT", name: "Chuyên viên Y tế", role_level: "STAFF", rank_no: 4, field_id: 2 },
    { role_id: 6, code: "CV_GD", name: "Chuyên viên Giáo dục", role_level: "STAFF", rank_no: 4, field_id: 3 },
    { role_id: 7, code: "CV_VHXH", name: "Chuyên viên Văn hóa – Xã hội", role_level: "STAFF", rank_no: 4, field_id: 4 },
    { role_id: 8, code: "CV_KHCN", name: "Chuyên viên Khoa học & Công nghệ", role_level: "STAFF", rank_no: 4, field_id: 5 },
    { role_id: 9, code: "CV_DTTG", name: "Chuyên viên Dân tộc – Tôn giáo", role_level: "STAFF", rank_no: 4, field_id: 6 },
  ];

  const users = [
    { user_id: 1, username: "pct.vhxh", password_hash: SEED_PASSWORD_HASH, full_name: "Nguyễn Văn An", position_title: "Phó Chủ tịch UBND phụ trách VH – XH", email: "pct.vhxh@demo.local", phone: "0901000001", is_active: true, is_demo_account: true, failed_login_count: 0, locked_until: null },
    { user_id: 2, username: "tp.vhxh", password_hash: SEED_PASSWORD_HASH, full_name: "Trần Thị Bình", position_title: "Trưởng phòng Văn hóa – Xã hội", email: "tp.vhxh@demo.local", phone: "0901000002", is_active: true, is_demo_account: true, failed_login_count: 0, locked_until: null },
    { user_id: 3, username: "ptp.vhxh", password_hash: SEED_PASSWORD_HASH, full_name: "Lê Văn Cường", position_title: "Phó Trưởng phòng Văn hóa – Xã hội", email: "ptp.vhxh@demo.local", phone: "0901000003", is_active: true, is_demo_account: true, failed_login_count: 0, locked_until: null },
    { user_id: 4, username: "cv.noivu", password_hash: SEED_PASSWORD_HASH, full_name: "Phạm Thị Dung", position_title: "Chuyên viên Nội vụ", email: "cv.noivu@demo.local", phone: "0901000004", is_active: true, is_demo_account: true, failed_login_count: 0, locked_until: null },
    { user_id: 5, username: "cv.yte", password_hash: SEED_PASSWORD_HASH, full_name: "Hoàng Minh Đức", position_title: "Chuyên viên Y tế", email: "cv.yte@demo.local", phone: "0901000005", is_active: true, is_demo_account: true, failed_login_count: 0, locked_until: null },
    { user_id: 6, username: "cv.giaoduc", password_hash: SEED_PASSWORD_HASH, full_name: "Vũ Thu Hà", position_title: "Chuyên viên Giáo dục", email: "cv.giaoduc@demo.local", phone: "0901000006", is_active: true, is_demo_account: true, failed_login_count: 0, locked_until: null },
    { user_id: 7, username: "cv.vhxh", password_hash: SEED_PASSWORD_HASH, full_name: "Đỗ Quang Hùng", position_title: "Chuyên viên Văn hóa – Xã hội", email: "cv.vhxh@demo.local", phone: "0901000007", is_active: true, is_demo_account: true, failed_login_count: 0, locked_until: null },
    { user_id: 8, username: "cv.khcn", password_hash: SEED_PASSWORD_HASH, full_name: "Bùi Ngọc Lan", position_title: "Chuyên viên Khoa học & Công nghệ", email: "cv.khcn@demo.local", phone: "0901000008", is_active: true, is_demo_account: true, failed_login_count: 0, locked_until: null },
    { user_id: 9, username: "cv.dttg", password_hash: SEED_PASSWORD_HASH, full_name: "Ngô Đức Minh", position_title: "Chuyên viên Dân tộc – Tôn giáo", email: "cv.dttg@demo.local", phone: "0901000009", is_active: true, is_demo_account: true, failed_login_count: 0, locked_until: null },
  ];

  const userRoles = [
    { user_id: 1, role_id: 1, is_default: true },
    { user_id: 2, role_id: 2, is_default: true },
    { user_id: 3, role_id: 3, is_default: true },
    { user_id: 4, role_id: 4, is_default: true },
    { user_id: 5, role_id: 5, is_default: true },
    { user_id: 6, role_id: 6, is_default: true },
    { user_id: 7, role_id: 7, is_default: true },
    { user_id: 8, role_id: 8, is_default: true },
    { user_id: 9, role_id: 9, is_default: true },
  ];

  const leaderFields = [
    { user_id: 3, field_id: 2 },
    { user_id: 3, field_id: 3 },
    { user_id: 3, field_id: 5 },
  ];

  const delegations = [
    {
      delegation_id: 1,
      from_user_id: 2,
      to_user_id: 3,
      can_sign: true,
      can_approve_extension: true,
      can_view_confidential: false,
      valid_from: new Date(Date.now() - 5 * 86400_000),
      valid_to: new Date(Date.now() + 30 * 86400_000),
      is_active: true,
      revoked_at: null,
    },
  ];

  const systemSettings = {
    DUE_SOON_WORKING_DAYS: "2",
    SESSION_TIMEOUT_MIN: "60",
    MAX_LOGIN_FAILED: "5",
    LOCK_MINUTES: "15",
    DEMO_MODE: "1",
  };

  const docTypes = [
    { doc_type_id: 1, code: "CV", name: "Công văn", abbreviation: "UBND" },
    { doc_type_id: 4, code: "BC", name: "Báo cáo", abbreviation: "BC" },
    { doc_type_id: 5, code: "KH", name: "Kế hoạch", abbreviation: "KH" },
    { doc_type_id: 6, code: "TTR", name: "Tờ trình", abbreviation: "TTr" },
  ];

  const organizations = [
    { org_id: 1, name: "Ủy ban nhân dân tỉnh" },
    { org_id: 3, name: "Sở Giáo dục và Đào tạo" },
  ];

  let verSeq = 100;
  function makeVer() {
    verSeq++;
    const b = Buffer.alloc(8);
    b.writeUInt32BE(verSeq, 4);
    return b;
  }

  const documents = [
    {
      document_id: 2,
      direction: "IN",
      book_id: 1,
      book_number: 4,
      symbol: "845/SGDĐT-GDTrH",
      doc_type_id: 5,
      summary: "Kế hoạch tổ chức kỳ thi chọn học sinh giỏi năm học 2026–2027",
      field_id: 3,
      issuing_org_id: 3,
      issued_date: addDaysIso(todayIso, -6),
      received_at: new Date(Date.now() - 5 * 86400_000),
      security_level: "NORMAL",
      urgency: "NORMAL",
      status: "WAIT_DIRECTION",
      due_date: addDaysIso(todayIso, 2),
      current_version_no: 0,
      created_by: 4,
      row_ver: makeVer(),
    },
    {
      document_id: 3,
      direction: "IN",
      book_id: 1,
      book_number: 6,
      symbol: "312/UBND-KGVX",
      doc_type_id: 1,
      summary: "V/v tổ chức Ngày hội Đại đoàn kết toàn dân tộc năm 2026",
      field_id: 4,
      issuing_org_id: 1,
      issued_date: addDaysIso(todayIso, -4),
      received_at: new Date(Date.now() - 3 * 86400_000),
      security_level: "NORMAL",
      urgency: "URGENT",
      status: "WAIT_DIRECTION",
      due_date: addDaysIso(todayIso, -1),
      current_version_no: 0,
      created_by: 4,
      row_ver: makeVer(),
    },
    {
      document_id: 4,
      direction: "IN",
      book_id: 1,
      book_number: 7,
      symbol: "77/TB-SKHCN",
      doc_type_id: 1,
      summary: "Thông báo đăng ký đề tài khoa học cấp cơ sở (PTP phụ trách)",
      field_id: 5,
      issuing_org_id: 1,
      issued_date: addDaysIso(todayIso, -3),
      received_at: new Date(Date.now() - 2 * 86400_000),
      security_level: "NORMAL",
      urgency: "NORMAL",
      status: "WAIT_DIRECTION",
      due_date: addDaysIso(todayIso, 5),
      current_version_no: 0,
      created_by: 4,
      row_ver: makeVer(),
    },
    {
      document_id: 10,
      direction: "OUT",
      book_id: null,
      book_number: null,
      symbol: null,
      doc_type_id: 4,
      summary: "Báo cáo kết quả chuẩn bị kỳ thi chọn học sinh giỏi",
      field_id: 3,
      issuing_org_id: null,
      issued_date: null,
      received_at: null,
      security_level: "NORMAL",
      urgency: "NORMAL",
      status: "PENDING_APPROVAL",
      due_date: addDaysIso(todayIso, 2),
      current_version_no: 1,
      created_by: 6,
      row_ver: makeVer(),
    },
    {
      document_id: 12,
      direction: "OUT",
      book_id: null,
      book_number: null,
      symbol: null,
      doc_type_id: 6,
      summary: "Tờ trình đề nghị công nhận sáng kiến cấp cơ sở năm 2026",
      field_id: 5,
      issuing_org_id: null,
      issued_date: null,
      received_at: null,
      security_level: "NORMAL",
      urgency: "URGENT",
      status: "PENDING_APPROVAL",
      due_date: addDaysIso(todayIso, -1),
      current_version_no: 1,
      created_by: 8,
      row_ver: makeVer(),
    },
  ];

  const documentVersions = [
    { version_id: 2, document_id: 10, version_no: 1, change_note: "Dự thảo lần 1", created_by: 6, created_at: new Date(Date.now() - 2 * 86400_000) },
    { version_id: 4, document_id: 12, version_no: 1, change_note: "Dự thảo lần 1", created_by: 8, created_at: new Date(Date.now() - 3 * 86400_000) },
  ];

  const documentHandlings = [
    {
      handling_id: 3,
      document_id: 2,
      parent_handling_id: null,
      from_user_id: 4,
      to_user_id: 2,
      handling_type: "DIRECTION",
      instruction: "Trình Trưởng phòng cho ý kiến chỉ đạo triển khai.",
      due_date: null,
      status: "PENDING",
      created_at: new Date(Date.now() - 5 * 86400_000),
      done_at: null,
    },
    {
      handling_id: 4,
      document_id: 3,
      parent_handling_id: null,
      from_user_id: 4,
      to_user_id: 1,
      handling_type: "DIRECTION",
      instruction: "Văn bản khẩn của UBND tỉnh, kính trình PCT cho ý kiến.",
      due_date: null,
      status: "PENDING",
      created_at: new Date(Date.now() - 3 * 86400_000),
      done_at: null,
    },
    {
      handling_id: 13,
      document_id: 4,
      parent_handling_id: null,
      from_user_id: 2,
      to_user_id: 3,
      handling_type: "DIRECTION",
      instruction: "Chuyển PTP chỉ đạo mảng KHCN.",
      due_date: addDaysIso(todayIso, 4),
      status: "PENDING",
      created_at: new Date(Date.now() - 1 * 86400_000),
      done_at: null,
    },
  ];

  const approvalRequests = [
    {
      approval_id: 1,
      document_id: 10,
      version_id: 2,
      step_no: 1,
      submitted_by: 6,
      submitted_at: new Date(Date.now() - 86400_000),
      approver_id: 2,
      status: "PENDING",
      decided_by: null,
      decided_at: null,
      decision_note: null,
      via_delegation_id: null,
      row_ver: makeVer(),
    },
    {
      approval_id: 3,
      document_id: 12,
      version_id: 4,
      step_no: 1,
      submitted_by: 8,
      submitted_at: new Date(Date.now() - 3 * 86400_000),
      approver_id: 2,
      status: "FORWARDED",
      decided_by: 2,
      decided_at: new Date(Date.now() - 86400_000),
      decision_note: "Phòng đã thẩm định, kính trình PCT xem xét.",
      via_delegation_id: null,
      row_ver: makeVer(),
    },
    {
      approval_id: 4,
      document_id: 12,
      version_id: 4,
      step_no: 2,
      submitted_by: 2,
      submitted_at: new Date(Date.now() - 86400_000),
      approver_id: 1,
      status: "PENDING",
      decided_by: null,
      decided_at: null,
      decision_note: null,
      via_delegation_id: null,
      row_ver: makeVer(),
    },
  ];

  const tasks = [
    {
      task_id: 3,
      task_code: "NV000003",
      title: "Tổng hợp số liệu đầu năm học 2026–2027",
      field_id: 3,
      assigned_by: 3,
      assignee_id: 6,
      status: "NEW",
      progress_percent: 0,
      start_date: addDaysIso(todayIso, -13),
      due_date: addDaysIso(todayIso, -2),
      original_due_date: addDaysIso(todayIso, -2),
      completed_at: null,
      row_ver: makeVer(),
    },
    {
      task_id: 4,
      task_code: "NV000004",
      title: "Kiểm tra cơ sở vật chất các trường trước mùa mưa bão",
      field_id: 3,
      assigned_by: 3,
      assignee_id: 6,
      status: "IN_PROGRESS",
      progress_percent: 30,
      start_date: addDaysIso(todayIso, -3),
      due_date: addDaysIso(todayIso, 5),
      original_due_date: addDaysIso(todayIso, 5),
      completed_at: null,
      row_ver: makeVer(),
    },
    {
      task_id: 14,
      task_code: "NV000014",
      title: "Báo cáo tình hình văn hóa – xã hội quý IV (PCT giao)",
      field_id: 4,
      assigned_by: 1,
      assignee_id: 7,
      status: "IN_PROGRESS",
      progress_percent: 50,
      start_date: addDaysIso(todayIso, -5),
      due_date: addDaysIso(todayIso, 1),
      original_due_date: addDaysIso(todayIso, 1),
      completed_at: null,
      row_ver: makeVer(),
    },
  ];

  const extensionRequests = [
    {
      request_id: 1,
      task_id: 3,
      requested_by: 6,
      old_due_date: addDaysIso(todayIso, -2),
      proposed_due_date: addDaysIso(todayIso, 5),
      reason: "Còn 2 trường chưa gửi số liệu, đề nghị gia hạn để tổng hợp đầy đủ.",
      status: "PENDING",
      decided_by: null,
      decided_at: null,
      decision_note: null,
      via_delegation_id: null,
      created_at: new Date(Date.now() - 86400_000),
      row_ver: makeVer(),
    },
  ];

  const attachments = [
    {
      attachment_id: 3,
      document_id: 10,
      version_id: 2,
      original_name: "BC_HSG_du_thao_v1.docx",
      mime_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      file_ext: "docx",
      size_bytes: 35210,
      uploaded_by: 6,
      uploaded_at: new Date(Date.now() - 2 * 86400_000),
      is_deleted: false,
    },
  ];

  const notifications = [];
  const auditLogs = [
    {
      log_id: 1,
      user_id: 4,
      active_role_id: 4,
      action: "REGISTER",
      entity_type: "DOCUMENT",
      entity_id: 2,
      detail: JSON.stringify({ book_id: 1, book_number: 4 }),
      created_at: new Date(Date.now() - 5 * 86400_000),
    },
  ];
  const sessions = [];
  let nextHandlingId = 20;
  let nextApprovalId = 10;
  let nextExtensionId = 5;

  function sqlThrow(number, message) {
    const err = new Error(message);
    err.number = number;
    return err;
  }

  function getUserRoleCode(userId, roleId) {
    const role = roles.find((r) => r.role_id === roleId);
    const has = userRoles.some(
      (ur) => ur.user_id === userId && ur.role_id === roleId,
    );
    const user = users.find((u) => u.user_id === userId);
    if (!user || !user.is_active || !role || !has) return null;
    return role;
  }

  function getActiveDelegations(userId) {
    const now = Date.now();
    return delegations.filter(
      (d) =>
        d.to_user_id === userId &&
        d.is_active &&
        d.revoked_at === null &&
        now >= d.valid_from.getTime() &&
        now < d.valid_to.getTime(),
    );
  }

  function hasPermission(userId, roleId, fnCode, action) {
    const role = getUserRoleCode(userId, roleId);
    if (!role) return false;
    const dels = getActiveDelegations(userId);
    const canSign = dels.some((d) => d.can_sign);
    const canApproveExt = dels.some((d) => d.can_approve_extension);
    const canViewConf = dels.some((d) => d.can_view_confidential);

    switch (fnCode) {
      case "F08_PENDING_APPROVAL":
        if (action !== "X") return false;
        if (role.code === "PCT" || role.code === "TP") return true;
        if (role.code === "PTP") return canSign;
        return false;
      case "F15_DRAFT_APPROVE":
        if (action !== "D") return false;
        if (role.code === "PCT" || role.code === "TP") return true;
        if (role.code === "PTP") return canSign;
        return false;
      case "F12_DIRECT_DOCUMENT":
        return action === "G" && role.role_level === "LEADER";
      case "F18_EXTENSION_REQUEST":
        return action === "S" && role.role_level === "STAFF";
      case "F19_EXTENSION_DECIDE":
        if (action !== "D") return false;
        if (role.code === "PCT" || role.code === "TP") return true;
        if (role.code === "PTP") return canApproveExt;
        return false;
      case "F25_AUDIT_LOG":
        return action === "X" && (role.code === "PCT" || role.code === "TP");
      case "F11_CONFIDENTIAL_FILE":
        if (role.code === "PCT" || role.code === "TP") return true;
        if (role.code === "PTP") return canViewConf;
        return false;
      default:
        return true;
    }
  }

  function workingDaysBetween(fromIso, toIso) {
    if (!fromIso || !toIso) return null;
    if (!calendarMap.has(fromIso) || !calendarMap.has(toIso)) return null;
    if (toIso >= fromIso) {
      let c = 0;
      for (const [d, entry] of calendarMap.entries()) {
        if (d > fromIso && d <= toIso && entry.is_working_day) c++;
      }
      return c;
    }
    let c = 0;
    for (const [d, entry] of calendarMap.entries()) {
      if (d > toIso && d <= fromIso && entry.is_working_day) c++;
    }
    return -c;
  }

  function isVisibleDoc(userId, roleId, d) {
    const role = getUserRoleCode(userId, roleId);
    if (!role) return null;
    const dels = getActiveDelegations(userId);
    const canConf = dels.some((x) => x.can_view_confidential);
    const isRelated =
      d.created_by === userId ||
      documentHandlings.some(
        (h) =>
          h.document_id === d.document_id &&
          h.to_user_id === userId &&
          h.status !== "RECALLED",
      ) ||
      approvalRequests.some(
        (a) => a.document_id === d.document_id && a.approver_id === userId,
      );

    if (
      d.direction === "OUT" &&
      ["DRAFT", "RETURNED", "CANCELLED"].includes(d.status) &&
      d.created_by !== userId &&
      !["TP", "PTP"].includes(role.code) &&
      !isRelated
    ) {
      return null;
    }

    if (d.security_level === "NORMAL") {
      if (
        role.role_level === "LEADER" ||
        role.code === "CV_NV" ||
        d.field_id === role.field_id ||
        isRelated
      ) {
        return { can_download: true };
      }
      return null;
    }

    if (["PCT", "TP"].includes(role.code) || isRelated || (role.code === "PTP" && canConf)) {
      return { can_download: true };
    }
    return null;
  }

  function buildDirectionViewRow(h, evalToday) {
    const d = documents.find((x) => x.document_id === h.document_id);
    const uf = users.find((u) => u.user_id === h.from_user_id);
    const dt = docTypes.find((x) => x.doc_type_id === d.doc_type_id);
    const f = fields.find((x) => x.field_id === d.field_id);
    const o = organizations.find((x) => x.org_id === d.issuing_org_id);
    const effDue = h.due_date ?? d.due_date;
    return {
      handling_id: h.handling_id,
      document_id: h.document_id,
      parent_handling_id: h.parent_handling_id,
      handling_type: h.handling_type,
      handling_status: h.status,
      from_user_id: h.from_user_id,
      to_user_id: h.to_user_id,
      from_user_name: uf.full_name,
      from_user_position: uf.position_title,
      transfer_note: h.instruction,
      transferred_at: h.created_at,
      done_at: h.done_at,
      effective_due_date: effDue,
      working_days_left: workingDaysBetween(evalToday, effDue),
      is_past_due: effDue && effDue < evalToday ? 1 : 0,
      book_number: d.book_number,
      symbol: d.symbol,
      doc_type_id: d.doc_type_id,
      doc_type_name: dt.name,
      summary: d.summary,
      field_id: d.field_id,
      field_name: f.name,
      issuing_org_id: d.issuing_org_id,
      issuing_org_name: o?.name ?? null,
      issued_date: d.issued_date,
      received_at: d.received_at,
      urgency: d.urgency,
      security_level: d.security_level,
      doc_status: d.status,
      row_ver: d.row_ver,
      eval_today: evalToday,
    };
  }

  function buildApprovalViewRow(a, viewerUserId, viewerRoleId, evalToday) {
    const d = documents.find((x) => x.document_id === a.document_id);
    const dv = documentVersions.find((x) => x.version_id === a.version_id);
    const dt = docTypes.find((x) => x.doc_type_id === d.doc_type_id);
    const f = fields.find((x) => x.field_id === d.field_id);
    const us = users.find((u) => u.user_id === a.submitted_by);
    const uc = users.find((u) => u.user_id === d.created_by);
    const ua = users.find((u) => u.user_id === a.approver_id);
    const ud = a.decided_by ? users.find((u) => u.user_id === a.decided_by) : null;
    const activeDel = getActiveDelegations(viewerUserId).find(
      (dl) => dl.from_user_id === a.approver_id && dl.can_sign,
    );
    const vis = isVisibleDoc(viewerUserId, viewerRoleId, d);

    return {
      viewer_user_id: viewerUserId,
      approval_id: a.approval_id,
      document_id: a.document_id,
      version_id: a.version_id,
      version_no: dv.version_no,
      version_change_note: dv.change_note,
      step_no: a.step_no,
      submitted_by: a.submitted_by,
      submitter_name: us.full_name,
      submitter_position: us.position_title,
      submitted_at: a.submitted_at,
      created_by: d.created_by,
      creator_name: uc.full_name,
      approver_id: a.approver_id,
      approver_name: ua.full_name,
      active_delegation_id: activeDel?.delegation_id ?? null,
      status: a.status,
      decided_by: a.decided_by,
      decided_by_name: ud?.full_name ?? null,
      decided_at: a.decided_at,
      decision_note: a.decision_note,
      via_delegation_id: a.via_delegation_id,
      row_ver: a.row_ver,
      doc_type_id: d.doc_type_id,
      doc_type_name: dt.name,
      summary: d.summary,
      field_id: d.field_id,
      field_name: f.name,
      urgency: d.urgency,
      security_level: d.security_level,
      doc_status: d.status,
      due_date: d.due_date,
      working_days_left: workingDaysBetween(evalToday, d.due_date),
      is_past_due: d.due_date && d.due_date < evalToday ? 1 : 0,
      visible_doc_id: vis ? d.document_id : null,
      can_download: vis ? vis.can_download : d.security_level === "NORMAL",
      eval_today: evalToday,
    };
  }

  function execDirectDocument(params) {
    if (!hasPermission(params.user_id, params.role_id, "F12_DIRECT_DOCUMENT", "G")) {
      throw sqlThrow(50403, "Vai trò hiện tại không có quyền chỉ đạo / chuyển văn bản.");
    }
    const role = getUserRoleCode(params.user_id, params.role_id);
    const d = documents.find(
      (x) => x.document_id === params.document_id && x.direction === "IN",
    );
    if (!d) throw sqlThrow(50404, "Không tìm thấy văn bản đến.");
    if (["RECEIVED", "COMPLETED"].includes(d.status)) {
      throw sqlThrow(50409, "Văn bản chưa vào sổ hoặc đã hoàn thành, không thể chuyển.");
    }
    if (
      role.code === "PTP" &&
      !leaderFields.some(
        (lf) => lf.user_id === params.user_id && lf.field_id === d.field_id,
      )
    ) {
      throw sqlThrow(50403, "Phó Trưởng phòng chỉ chỉ đạo văn bản thuộc mảng được phân công.");
    }
    const targetUser = users.find((u) => u.user_id === params.to_user_id && u.is_active);
    if (!targetUser || params.to_user_id === params.user_id) {
      throw sqlThrow(50400, "Người nhận không hợp lệ.");
    }

    const parent = documentHandlings
      .filter(
        (h) =>
          h.document_id === params.document_id &&
          h.to_user_id === params.user_id &&
          h.status === "PENDING",
      )
      .sort((a, b) => b.handling_id - a.handling_id)[0];

    if (parent) {
      parent.status = "DONE";
      parent.done_at = new Date();
    }

    const newId = ++nextHandlingId;
    documentHandlings.push({
      handling_id: newId,
      document_id: params.document_id,
      parent_handling_id: parent ? parent.handling_id : null,
      from_user_id: params.user_id,
      to_user_id: params.to_user_id,
      handling_type: params.handling_type,
      instruction: params.instruction,
      due_date: params.due_date || null,
      status: "PENDING",
      created_at: new Date(),
      done_at: null,
    });

    if (params.handling_type === "DIRECTION") {
      d.status = "WAIT_DIRECTION";
    } else if (["MAIN", "COORDINATE"].includes(params.handling_type)) {
      d.status = "PROCESSING";
    }
    if (params.due_date) d.due_date = params.due_date;
    d.row_ver = makeVer();

    auditLogs.push({
      log_id: auditLogs.length + 1,
      user_id: params.user_id,
      active_role_id: params.role_id,
      action: "DIRECT",
      entity_type: "DOCUMENT",
      entity_id: params.document_id,
      detail: JSON.stringify({ to_user_id: params.to_user_id, type: params.handling_type }),
      created_at: new Date(),
    });

    return newId;
  }

  function execDecideApproval(params) {
    const a = approvalRequests.find(
      (x) => x.approval_id === params.approval_id && x.status === "PENDING",
    );
    if (!a) throw sqlThrow(50409, "Lượt trình không tồn tại hoặc đã được xử lý.");
    const d = documents.find((x) => x.document_id === a.document_id);
    if (params.user_id === a.submitted_by || params.user_id === d.created_by) {
      throw sqlThrow(50403, "Không được tự duyệt dự thảo do mình soạn hoặc trình.");
    }
    if (!hasPermission(params.user_id, params.role_id, "F15_DRAFT_APPROVE", "D")) {
      throw sqlThrow(50403, "Vai trò hiện tại không có quyền duyệt dự thảo.");
    }
    let delegId = null;
    if (a.approver_id !== params.user_id) {
      const del = getActiveDelegations(params.user_id).find(
        (dl) => dl.from_user_id === a.approver_id && dl.can_sign,
      );
      if (!del) throw sqlThrow(50403, "Lượt trình này không thuộc thẩm quyền của bạn.");
      delegId = del.delegation_id;
    }
    if (params.decision === "FORWARD") {
      const targetIsLeader = userRoles.some((ur) => {
        if (ur.user_id !== params.forward_to) return false;
        const r = roles.find((x) => x.role_id === ur.role_id);
        return r && ["PCT", "TP"].includes(r.code);
      });
      if (
        !params.forward_to ||
        params.forward_to === params.user_id ||
        params.forward_to === a.approver_id ||
        !targetIsLeader
      ) {
        throw sqlThrow(50400, "Người nhận chuyển tiếp phải là lãnh đạo có thẩm quyền khác.");
      }
    }

    a.status =
      params.decision === "APPROVE"
        ? "APPROVED"
        : params.decision === "RETURN"
          ? "RETURNED"
          : "FORWARDED";
    a.decided_by = params.user_id;
    a.decided_at = new Date();
    a.decision_note = params.note || null;
    a.via_delegation_id = delegId;
    a.row_ver = makeVer();

    let forwardedId = null;
    if (params.decision === "APPROVE") {
      d.status = "APPROVED";
      d.signed_by = params.user_id;
      d.row_ver = makeVer();
      auditLogs.push({
        log_id: auditLogs.length + 1,
        user_id: params.user_id,
        active_role_id: params.role_id,
        action: "APPROVE",
        entity_type: "DOCUMENT",
        entity_id: d.document_id,
        detail: delegId ? JSON.stringify({ via_delegation_id: delegId }) : null,
        created_at: new Date(),
      });
    } else if (params.decision === "RETURN") {
      d.status = "RETURNED";
      d.row_ver = makeVer();
      auditLogs.push({
        log_id: auditLogs.length + 1,
        user_id: params.user_id,
        active_role_id: params.role_id,
        action: "RETURN",
        entity_type: "DOCUMENT",
        entity_id: d.document_id,
        detail: JSON.stringify({ reason: params.note }),
        created_at: new Date(),
      });
    } else {
      forwardedId = ++nextApprovalId;
      approvalRequests.push({
        approval_id: forwardedId,
        document_id: d.document_id,
        version_id: a.version_id,
        step_no: a.step_no + 1,
        submitted_by: params.user_id,
        submitted_at: new Date(),
        approver_id: params.forward_to,
        status: "PENDING",
        decided_by: null,
        decided_at: null,
        decision_note: null,
        via_delegation_id: null,
        row_ver: makeVer(),
      });
      auditLogs.push({
        log_id: auditLogs.length + 1,
        user_id: params.user_id,
        active_role_id: params.role_id,
        action: "FORWARD",
        entity_type: "DOCUMENT",
        entity_id: d.document_id,
        detail: JSON.stringify({ to_user_id: params.forward_to }),
        created_at: new Date(),
      });
    }

    return forwardedId;
  }

  const pool = {
    request() {
      const params = {};
      return {
        input(name, _type, value) {
          params[name] = value;
          return this;
        },
        async query(sqlText) {
          const text = sqlText.replace(/\s+/g, " ").trim();

          if (text.includes("FROM dbo.system_settings")) {
            return {
              recordset: Object.entries(systemSettings).map(
                ([setting_key, setting_value]) => ({
                  setting_key,
                  int_value: Number.parseInt(setting_value, 10),
                }),
              ),
            };
          }

          if (text.includes("fn_setting_int('DUE_SOON_WORKING_DAYS')")) {
            return {
              recordset: [
                {
                  due_soon_days: Number.parseInt(
                    systemSettings.DUE_SOON_WORKING_DAYS ?? "2",
                    10,
                  ),
                },
              ],
            };
          }

          if (text.includes("EXEC dbo.sp_write_audit")) {
            auditLogs.push({
              log_id: auditLogs.length + 1,
              user_id: params.user_id ?? null,
              active_role_id: params.role_id ?? null,
              action: params.action,
              entity_type: params.entity_type ?? null,
              entity_id: params.entity_id ?? null,
              detail: params.detail ?? null,
              created_at: new Date(),
            });
            return { recordset: [] };
          }

          if (text.includes("FROM dbo.users WHERE username = @username")) {
            const u = users.find((x) => x.username === params.username);
            if (!u) return { recordset: [] };
            return { recordset: [{ ...u, is_currently_locked: 0, lock_expired: 0 }] };
          }

          if (text.includes("UPDATE dbo.users SET failed_login_count = 0")) {
            return { recordset: [] };
          }

          if (text.includes("FROM dbo.user_roles ur JOIN dbo.roles r ON r.role_id = ur.role_id LEFT JOIN dbo.fields f")) {
            const rows = userRoles
              .filter((ur) => ur.user_id === params.user_id)
              .map((ur) => {
                const r = roles.find((x) => x.role_id === ur.role_id);
                const f = fields.find((x) => x.field_id === r.field_id);
                return {
                  role_id: r.role_id,
                  code: r.code,
                  name: r.name,
                  role_level: r.role_level,
                  rank_no: r.rank_no,
                  field_id: r.field_id,
                  field_code: f?.code ?? null,
                  field_name: f?.name ?? null,
                  is_default: ur.is_default,
                };
              });
            return { recordset: rows };
          }

          if (text.includes("FROM dbo.user_roles ur JOIN dbo.roles r ON r.role_id = ur.role_id WHERE ur.user_id = @user_id")) {
            const rows = userRoles
              .filter((ur) => ur.user_id === params.user_id)
              .map((ur) => {
                const r = roles.find((x) => x.role_id === ur.role_id);
                return {
                  role_id: r.role_id,
                  is_default: ur.is_default,
                  code: r.code,
                  name: r.name,
                };
              });
            return { recordset: rows };
          }

          if (text.includes("INSERT INTO dbo.user_sessions")) {
            const now = new Date();
            sessions.push({
              session_id: params.session_id,
              user_id: params.user_id,
              active_role_id: params.active_role_id,
              is_demo_mode: Boolean(params.is_demo_mode),
              created_at: now,
              last_seen_at: now,
              expires_at: new Date(now.getTime() + params.timeout_min * 60_000),
              revoked_at: null,
            });
            return { recordset: [] };
          }

          if (text.includes("FROM dbo.user_sessions s JOIN dbo.users u")) {
            const s = sessions.find(
              (x) => x.session_id.toLowerCase() === String(params.session_id).toLowerCase(),
            );
            if (!s) return { recordset: [] };
            const u = users.find((x) => x.user_id === s.user_id);
            const r = roles.find((x) => x.role_id === s.active_role_id);
            const f = fields.find((x) => x.field_id === r.field_id);
            const isExpired = s.revoked_at !== null || s.expires_at.getTime() <= Date.now() ? 1 : 0;
            return {
              recordset: [
                {
                  ...s,
                  is_expired: isExpired,
                  username: u.username,
                  full_name: u.full_name,
                  position_title: u.position_title,
                  email: u.email,
                  phone: u.phone,
                  is_active: u.is_active,
                  is_demo_account: u.is_demo_account,
                  role_code: r.code,
                  role_name: r.name,
                  role_level: r.role_level,
                  rank_no: r.rank_no,
                  field_id: r.field_id,
                  field_code: f?.code ?? null,
                  field_name: f?.name ?? null,
                },
              ],
            };
          }

          if (text.includes("UPDATE dbo.user_sessions SET last_seen_at = SYSDATETIME()")) {
            const s = sessions.find(
              (x) => x.session_id.toLowerCase() === String(params.session_id).toLowerCase(),
            );
            if (!s) return { recordset: [] };
            s.last_seen_at = new Date();
            s.expires_at = new Date(Date.now() + params.timeout_min * 60_000);
            return {
              recordset: [{ last_seen_at: s.last_seen_at, expires_at: s.expires_at }],
            };
          }

          if (text.includes("FROM dbo.fn_active_delegations") && !text.includes("FROM dbo.approval_requests") && !text.includes("EXEC dbo.")) {
            return { recordset: getActiveDelegations(params.user_id) };
          }

          if (text.includes("FROM dbo.fn_permissions_of")) {
            return { recordset: [] };
          }

          if (text.includes("FROM dbo.fn_audit_trail")) {
            if (!hasPermission(params.user_id, params.role_id, "F25_AUDIT_LOG", "X")) {
              return { recordset: [] };
            }
            const rows = auditLogs
              .filter(
                (l) =>
                  l.entity_type === params.entity_type &&
                  l.entity_id === params.entity_id,
              )
              .sort((a, b) => b.log_id - a.log_id)
              .map((l) => {
                const actor = users.find((u) => u.user_id === l.user_id);
                const role = roles.find((r) => r.role_id === l.active_role_id);
                return {
                  log_id: l.log_id,
                  created_at: l.created_at,
                  actor: actor?.full_name ?? null,
                  actor_role: role?.name ?? null,
                  action: l.action,
                  detail: l.detail,
                };
              });
            return { recordset: rows };
          }

          // ---------- DIRECTION QUERIES ----------
          if (text.includes("SELECT dbo.fn_has_permission(@user_id, @role_id, 'F12_DIRECT_DOCUMENT', 'G')")) {
            return {
              recordset: [
                {
                  allowed: hasPermission(
                    params.user_id,
                    params.role_id,
                    "F12_DIRECT_DOCUMENT",
                    "G",
                  )
                    ? 1
                    : 0,
                },
              ],
            };
          }

          if (text.includes("FROM dbo.document_handlings h") && text.includes("SUM(CASE WHEN h.status = 'PENDING'")) {
            const evalToday = params.today || todayIso;
            const dueSoon = Number.parseInt(systemSettings.DUE_SOON_WORKING_DAYS ?? "2", 10);
            const items = documentHandlings.filter((h) => {
              if (h.handling_type !== "DIRECTION" || h.to_user_id !== params.user_id) return false;
              const d = documents.find((x) => x.document_id === h.document_id);
              if (!d || !isVisibleDoc(params.user_id, params.role_id, d)) return false;
              if (
                params.is_ptp &&
                !leaderFields.some(
                  (lf) => lf.user_id === params.user_id && lf.field_id === d.field_id,
                )
              ) {
                return false;
              }
              return true;
            });

            let pending = 0;
            let overdue = 0;
            let dueSoonCnt = 0;
            let urgent = 0;
            for (const h of items) {
              if (h.status !== "PENDING") continue;
              pending++;
              const d = documents.find((x) => x.document_id === h.document_id);
              if (["URGENT", "EXPRESS"].includes(d.urgency)) urgent++;
              const effDue = h.due_date ?? d.due_date;
              if (effDue) {
                if (effDue < evalToday) overdue++;
                else {
                  const wd = workingDaysBetween(evalToday, effDue);
                  if (wd !== null && wd <= dueSoon) dueSoonCnt++;
                }
              }
            }
            return {
              recordset: [
                {
                  total: items.length,
                  pending,
                  overdue,
                  due_soon: dueSoonCnt,
                  urgent,
                },
              ],
            };
          }

          if (text.includes("FROM dbo.document_handlings h") && text.includes("COUNT(*) OVER () AS total_rows")) {
            const evalToday = params.today || todayIso;
            let rows = documentHandlings
              .filter((h) => {
                if (h.handling_type !== "DIRECTION" || h.to_user_id !== params.user_id) return false;
                const d = documents.find((x) => x.document_id === h.document_id);
                if (!d || !isVisibleDoc(params.user_id, params.role_id, d)) return false;
                if (
                  params.is_ptp &&
                  !leaderFields.some(
                    (lf) => lf.user_id === params.user_id && lf.field_id === d.field_id,
                  )
                ) {
                  return false;
                }
                if (params.status_filter && h.status !== params.status_filter) return false;
                if (params.field_id && d.field_id !== params.field_id) return false;
                if (params.urgency && d.urgency !== params.urgency) return false;
                if (params.keyword) {
                  const kw = params.keyword.toLowerCase();
                  if (
                    !d.summary.toLowerCase().includes(kw) &&
                    !(d.symbol || "").toLowerCase().includes(kw)
                  ) {
                    return false;
                  }
                }
                return true;
              })
              .map((h) => {
                const d = documents.find((x) => x.document_id === h.document_id);
                const vis = isVisibleDoc(params.user_id, params.role_id, d);
                return {
                  ...buildDirectionViewRow(h, evalToday),
                  can_download: vis.can_download ? 1 : 0,
                };
              });

            const urgOrder = { EXPRESS: 0, TOP_URGENT: 1, URGENT: 2, NORMAL: 3 };
            rows.sort(
              (a, b) =>
                urgOrder[a.urgency] - urgOrder[b.urgency] ||
                (a.effective_due_date || "9999-12-31").localeCompare(
                  b.effective_due_date || "9999-12-31",
                ) ||
                a.handling_id - b.handling_id,
            );
            const totalRows = rows.length;
            rows = rows
              .slice(params.offset, params.offset + params.page_size)
              .map((r) => ({ ...r, total_rows: totalRows }));
            return { recordset: rows };
          }

          if (text.includes("WHERE u.is_active = 1 AND u.user_id <> @user_id")) {
            const rows = [];
            for (const ur of userRoles) {
              if (ur.user_id === params.user_id) continue;
              const u = users.find((x) => x.user_id === ur.user_id && x.is_active);
              const r = roles.find((x) => x.role_id === ur.role_id);
              if (!u || !r) continue;
              const ok =
                (params.role_code === "PCT" && r.rank_no > 1) ||
                (params.role_code === "TP" && r.rank_no > 2) ||
                (params.role_code === "PTP" &&
                  r.role_level === "STAFF" &&
                  leaderFields.some(
                    (lf) => lf.user_id === params.user_id && lf.field_id === r.field_id,
                  ));
              if (!ok) continue;
              if (params.field_id && r.field_id !== params.field_id && r.field_id !== null) continue;
              const f = fields.find((x) => x.field_id === r.field_id);
              rows.push({
                user_id: u.user_id,
                username: u.username,
                full_name: u.full_name,
                position_title: u.position_title,
                role_id: r.role_id,
                role_code: r.code,
                role_name: r.name,
                role_level: r.role_level,
                rank_no: r.rank_no,
                field_id: r.field_id,
                field_name: f?.name ?? null,
                is_default: ur.is_default,
              });
            }
            return { recordset: rows };
          }

          if (text.includes("EXEC dbo.sp_direct_document") && text.includes("WHERE h.handling_id = @handling_id")) {
            if (!hasPermission(params.user_id, params.role_id, "F12_DIRECT_DOCUMENT", "G")) {
              throw sqlThrow(50403, "Vai trò hiện tại không có quyền chỉ đạo / chuyển văn bản.");
            }
            const h = documentHandlings.find((x) => x.handling_id === params.handling_id);
            if (!h) throw sqlThrow(50404, "Không tìm thấy bước chuyển chỉ đạo văn bản.");
            if (h.to_user_id !== params.user_id) {
              throw sqlThrow(50403, "Văn bản cần chỉ đạo này không thuộc thẩm quyền của bạn.");
            }
            if (h.handling_type !== "DIRECTION") {
              throw sqlThrow(50400, "Bước xử lý này không phải lượt chờ chỉ đạo.");
            }
            if (h.status !== "PENDING") {
              throw sqlThrow(50409, "Văn bản này đã được chỉ đạo hoặc thu hồi trước đó.");
            }
            const d = documents.find((x) => x.document_id === h.document_id);
            if (params.row_ver && !params.row_ver.equals(d.row_ver)) {
              throw sqlThrow(50409, "Văn bản vừa được cập nhật bởi người khác, vui lòng tải lại.");
            }
            const newId = execDirectDocument({ ...params, document_id: h.document_id });
            return { recordset: [{ new_handling_id: newId, document_id: h.document_id }] };
          }

          if (text.includes("WHERE h.handling_id = @handling_id")) {
            const evalToday = params.today || todayIso;
            const h = documentHandlings.find((x) => x.handling_id === params.handling_id);
            if (!h) return { recordset: [] };
            const d = documents.find((x) => x.document_id === h.document_id);
            const vis = isVisibleDoc(params.user_id, params.role_id, d);
            const ptpOwns = leaderFields.some(
              (lf) => lf.user_id === params.user_id && lf.field_id === d.field_id,
            )
              ? 1
              : 0;
            return {
              recordset: [
                {
                  ...buildDirectionViewRow(h, evalToday),
                  visible_doc_id: vis ? d.document_id : null,
                  can_download: vis ? (vis.can_download ? 1 : 0) : 0,
                  ptp_owns_field: ptpOwns,
                },
              ],
            };
          }

          if (text.includes("FROM dbo.document_handlings h") && text.includes("WHERE h.document_id = @document_id")) {
            const rows = documentHandlings
              .filter((h) => h.document_id === params.document_id)
              .map((h) => ({
                handling_id: h.handling_id,
                parent_handling_id: h.parent_handling_id,
                from_user_id: h.from_user_id,
                from_user_name: users.find((u) => u.user_id === h.from_user_id)?.full_name,
                to_user_id: h.to_user_id,
                to_user_name: users.find((u) => u.user_id === h.to_user_id)?.full_name,
                handling_type: h.handling_type,
                instruction: h.instruction,
                due_date: h.due_date,
                status: h.status,
                created_at: h.created_at,
                done_at: h.done_at,
              }));
            return { recordset: rows };
          }

          if (text.includes("FROM dbo.attachments a") && text.includes("WHERE a.document_id = @document_id")) {
            const rows = attachments
              .filter((a) => a.document_id === params.document_id && !a.is_deleted)
              .map((a) => ({
                ...a,
                uploaded_by_name: users.find((u) => u.user_id === a.uploaded_by)?.full_name,
              }));
            return { recordset: rows };
          }

          // ---------- APPROVAL QUERIES ----------
          if (text.includes("EXEC dbo.sp_decide_approval")) {
            if (!hasPermission(params.user_id, params.role_id, "F15_DRAFT_APPROVE", "D")) {
              throw sqlThrow(50403, "Vai trò hiện tại không có quyền duyệt dự thảo.");
            }
            const a = approvalRequests.find((x) => x.approval_id === params.approval_id);
            if (!a) throw sqlThrow(50404, "Không tìm thấy lượt trình ký.");
            const d = documents.find((x) => x.document_id === a.document_id);
            if (params.user_id === a.submitted_by || params.user_id === d.created_by) {
              throw sqlThrow(50403, "Không được tự duyệt dự thảo do mình soạn hoặc trình.");
            }
            if (
              a.approver_id !== params.user_id &&
              !getActiveDelegations(params.user_id).some(
                (dl) => dl.from_user_id === a.approver_id && dl.can_sign,
              )
            ) {
              throw sqlThrow(50403, "Lượt trình này không thuộc thẩm quyền của bạn.");
            }
            if (a.status !== "PENDING") {
              throw sqlThrow(50409, "Lượt trình không tồn tại hoặc đã được xử lý.");
            }
            if (params.row_ver && !params.row_ver.equals(a.row_ver)) {
              throw sqlThrow(50409, "Hồ sơ chờ ký vừa được cập nhật bởi người khác, vui lòng tải lại.");
            }
            const forwardedId = execDecideApproval(params);
            return { recordset: [{ forwarded_approval_id: forwardedId }] };
          }
          if (text.includes("SELECT dbo.fn_has_permission(@user_id, @role_id, 'F08_PENDING_APPROVAL', 'X')")) {
            return {
              recordset: [
                {
                  allowed: hasPermission(
                    params.user_id,
                    params.role_id,
                    "F08_PENDING_APPROVAL",
                    "X",
                  )
                    ? 1
                    : 0,
                },
              ],
            };
          }

          if (text.includes("FROM dbo.approval_requests a") && text.includes("SUM(CASE WHEN a.status = 'PENDING'")) {
            const evalToday = params.today || todayIso;
            const dueSoon = Number.parseInt(systemSettings.DUE_SOON_WORKING_DAYS ?? "2", 10);
            const rows = approvalRequests.filter((a) => {
              const d = documents.find((x) => x.document_id === a.document_id);
              const activeDel = getActiveDelegations(params.user_id).find(
                (dl) => dl.from_user_id === a.approver_id && dl.can_sign,
              );
              const inScope =
                a.approver_id === params.user_id ||
                Boolean(activeDel) ||
                (a.status !== "PENDING" && a.decided_by === params.user_id);
              if (!inScope) return false;
              if (
                a.status === "PENDING" &&
                (a.submitted_by === params.user_id || d.created_by === params.user_id)
              ) {
                return false;
              }
              if (d.security_level !== "NORMAL" && !isVisibleDoc(params.user_id, params.role_id, d)) {
                return false;
              }
              return true;
            });

            let pending = 0;
            let viaDelegation = 0;
            let overdue = 0;
            let dueSoonCnt = 0;
            let urgent = 0;
            for (const a of rows) {
              if (a.status !== "PENDING") continue;
              pending++;
              if (a.approver_id !== params.user_id) viaDelegation++;
              const d = documents.find((x) => x.document_id === a.document_id);
              if (["URGENT", "EXPRESS"].includes(d.urgency)) urgent++;
              if (d.due_date) {
                if (d.due_date < evalToday) overdue++;
                else {
                  const wd = workingDaysBetween(evalToday, d.due_date);
                  if (wd !== null && wd <= dueSoon) dueSoonCnt++;
                }
              }
            }
            return {
              recordset: [
                {
                  total: rows.length,
                  pending,
                  via_delegation: viaDelegation,
                  overdue,
                  due_soon: dueSoonCnt,
                  urgent,
                },
              ],
            };
          }

          if (text.includes("FROM dbo.approval_requests a") && text.includes("COUNT(*) OVER () AS total_rows")) {
            const evalToday = params.today || todayIso;
            let rows = approvalRequests
              .filter((a) => {
                const d = documents.find((x) => x.document_id === a.document_id);
                const activeDel = getActiveDelegations(params.user_id).find(
                  (dl) => dl.from_user_id === a.approver_id && dl.can_sign,
                );
                const inScope =
                  a.approver_id === params.user_id ||
                  Boolean(activeDel) ||
                  (a.status !== "PENDING" && a.decided_by === params.user_id);
                if (!inScope) return false;
                if (
                  a.status === "PENDING" &&
                  (a.submitted_by === params.user_id || d.created_by === params.user_id)
                ) {
                  return false;
                }
                if (
                  d.security_level !== "NORMAL" &&
                  !isVisibleDoc(params.user_id, params.role_id, d)
                ) {
                  return false;
                }
                if (params.status_filter && a.status !== params.status_filter) return false;
                if (params.field_id && d.field_id !== params.field_id) return false;
                if (params.urgency && d.urgency !== params.urgency) return false;
                if (params.keyword) {
                  const kw = params.keyword.toLowerCase();
                  const sub = users.find((u) => u.user_id === a.submitted_by)?.full_name || "";
                  if (
                    !d.summary.toLowerCase().includes(kw) &&
                    !sub.toLowerCase().includes(kw)
                  ) {
                    return false;
                  }
                }
                return true;
              })
              .map((a) =>
                buildApprovalViewRow(a, params.user_id, params.role_id, evalToday),
              );

            const urgOrder = { EXPRESS: 0, TOP_URGENT: 1, URGENT: 2, NORMAL: 3 };
            rows.sort(
              (a, b) =>
                urgOrder[a.urgency] - urgOrder[b.urgency] ||
                (a.due_date || "9999-12-31").localeCompare(b.due_date || "9999-12-31") ||
                a.approval_id - b.approval_id,
            );
            const totalRows = rows.length;
            rows = rows
              .slice(params.offset, params.offset + params.page_size)
              .map((r) => ({ ...r, total_rows: totalRows }));
            return { recordset: rows };
          }

          if (text.includes("WHERE a.approval_id = @approval_id")) {
            const evalToday = params.today || todayIso;
            const a = approvalRequests.find((x) => x.approval_id === params.approval_id);
            if (!a) return { recordset: [] };
            return {
              recordset: [
                buildApprovalViewRow(a, params.user_id, params.role_id, evalToday),
              ],
            };
          }

          if (text.includes("FROM dbo.document_versions dv")) {
            const rows = documentVersions
              .filter((dv) => dv.document_id === params.document_id)
              .map((dv) => ({
                ...dv,
                created_by_name: users.find((u) => u.user_id === dv.created_by)?.full_name,
              }));
            return { recordset: rows };
          }

          if (text.includes("FROM dbo.approval_requests a") && text.includes("WHERE a.document_id = @document_id")) {
            const rows = approvalRequests
              .filter((a) => a.document_id === params.document_id)
              .map((a) => ({
                ...a,
                submitter_name: users.find((u) => u.user_id === a.submitted_by)?.full_name,
                approver_name: users.find((u) => u.user_id === a.approver_id)?.full_name,
                decided_by_name: a.decided_by
                  ? users.find((u) => u.user_id === a.decided_by)?.full_name
                  : null,
              }));
            return { recordset: rows };
          }

          // ---------- EXTENSION QUERIES ----------
          if (text.includes("EXEC dbo.sp_decide_extension")) {
            if (!hasPermission(params.user_id, params.role_id, "F19_EXTENSION_DECIDE", "D")) {
              throw sqlThrow(50403, "Vai trò hiện tại không có quyền duyệt gia hạn.");
            }
            const e = extensionRequests.find((x) => x.request_id === params.request_id);
            if (!e) throw sqlThrow(50404, "Không tìm thấy đề xuất gia hạn.");
            const t = tasks.find((x) => x.task_id === e.task_id);
            if (params.role_code === "PCT" && t.assigned_by !== params.user_id) {
              throw sqlThrow(50403, "Phó Chủ tịch chỉ duyệt gia hạn nhiệm vụ do mình giao.");
            }
            if (["DONE", "CANCELLED"].includes(t.status)) {
              throw sqlThrow(50409, "Nhiệm vụ đã kết thúc, không xét gia hạn.");
            }
            if (e.status !== "PENDING") {
              throw sqlThrow(50409, "Đề xuất không tồn tại hoặc đã được quyết định.");
            }
            if (params.row_ver && !params.row_ver.equals(e.row_ver)) {
              throw sqlThrow(50409, "Đề xuất gia hạn vừa được cập nhật bởi người khác, vui lòng tải lại.");
            }
            let delegId = null;
            if (params.role_code === "PTP") {
              const del = getActiveDelegations(params.user_id).find(
                (dl) => dl.can_approve_extension,
              );
              delegId = del?.delegation_id ?? null;
            }
            e.status = params.decision === "APPROVE" ? "APPROVED" : "REJECTED";
            e.decided_by = params.user_id;
            e.decided_at = new Date();
            e.decision_note = params.note || null;
            e.via_delegation_id = delegId;
            e.row_ver = makeVer();

            if (params.decision === "APPROVE") {
              t.due_date = e.proposed_due_date;
              t.row_ver = makeVer();
            }
            auditLogs.push({
              log_id: auditLogs.length + 1,
              user_id: params.user_id,
              active_role_id: params.role_id,
              action: params.decision === "APPROVE" ? "EXT_APPROVE" : "EXT_REJECT",
              entity_type: "TASK",
              entity_id: t.task_id,
              detail: JSON.stringify({ request_id: e.request_id, note: params.note || null }),
              created_at: new Date(),
            });
            return { recordset: [] };
          }
          if (text.includes("SELECT dbo.fn_has_permission(@user_id, @role_id, 'F19_EXTENSION_DECIDE', 'D')")) {
            return {
              recordset: [
                {
                  allowed: hasPermission(
                    params.user_id,
                    params.role_id,
                    "F19_EXTENSION_DECIDE",
                    "D",
                  )
                    ? 1
                    : 0,
                },
              ],
            };
          }

          if (text.includes("FROM dbo.extension_requests e") && text.includes("SUM(CASE WHEN e.status = 'PENDING'")) {
            const rows = extensionRequests.filter((e) => {
              const t = tasks.find((x) => x.task_id === e.task_id);
              if (params.is_queue) {
                return ["TP", "PTP"].includes(params.role_code) || t.assigned_by === params.user_id;
              }
              return e.requested_by === params.user_id;
            });
            return {
              recordset: [
                {
                  total: rows.length,
                  pending: rows.filter((x) => x.status === "PENDING").length,
                  approved: rows.filter((x) => x.status === "APPROVED").length,
                  rejected: rows.filter((x) => x.status === "REJECTED").length,
                  cancelled: rows.filter((x) => x.status === "CANCELLED").length,
                },
              ],
            };
          }

          if (text.includes("FROM dbo.extension_requests e") && text.includes("COUNT(*) OVER () AS total_rows")) {
            let rows = extensionRequests
              .filter((e) => {
                const t = tasks.find((x) => x.task_id === e.task_id);
                const matchScope = params.is_queue
                  ? ["TP", "PTP"].includes(params.role_code) || t.assigned_by === params.user_id
                  : e.requested_by === params.user_id;
                if (!matchScope) return false;
                if (params.status_filter && e.status !== params.status_filter) return false;
                if (params.field_id && t.field_id !== params.field_id) return false;
                return true;
              })
              .map((e) => {
                const t = tasks.find((x) => x.task_id === e.task_id);
                const f = fields.find((x) => x.field_id === t.field_id);
                const ur = users.find((u) => u.user_id === e.requested_by);
                const ua = users.find((u) => u.user_id === t.assigned_by);
                const ud = e.decided_by ? users.find((u) => u.user_id === e.decided_by) : null;
                const calDays = Math.round(
                  (Date.parse(`${e.proposed_due_date}T00:00:00Z`) -
                    Date.parse(`${e.old_due_date}T00:00:00Z`)) /
                    86400_000,
                );
                return {
                  ...e,
                  task_code: t.task_code,
                  task_title: t.title,
                  field_id: t.field_id,
                  field_name: f.name,
                  task_status: t.status,
                  progress_percent: t.progress_percent,
                  task_current_due_date: t.due_date,
                  requested_by_name: ur.full_name,
                  assigned_by: t.assigned_by,
                  assigned_by_name: ua.full_name,
                  extension_calendar_days: calDays,
                  extension_working_days: workingDaysBetween(
                    e.old_due_date,
                    e.proposed_due_date,
                  ),
                  decided_by_name: ud?.full_name ?? null,
                };
              });

            const totalRows = rows.length;
            rows = rows
              .slice(params.offset, params.offset + params.page_size)
              .map((r) => ({ ...r, total_rows: totalRows }));
            return { recordset: rows };
          }

          if (text.includes("WHERE e.request_id = @request_id")) {
            const evalToday = params.today || todayIso;
            const e = extensionRequests.find((x) => x.request_id === params.request_id);
            if (!e) return { recordset: [] };
            const t = tasks.find((x) => x.task_id === e.task_id);
            const f = fields.find((x) => x.field_id === t.field_id);
            const ur = users.find((u) => u.user_id === e.requested_by);
            const ua = users.find((u) => u.user_id === t.assigned_by);
            const ud = e.decided_by ? users.find((u) => u.user_id === e.decided_by) : null;
            const wdLeft = workingDaysBetween(evalToday, t.due_date);
            let tdState = t.status;
            if (!["DONE", "CANCELLED"].includes(t.status)) {
              const dueSoon = Number.parseInt(systemSettings.DUE_SOON_WORKING_DAYS ?? "2", 10);
              if (t.due_date < evalToday) tdState = "OVERDUE";
              else if (wdLeft !== null && wdLeft <= dueSoon) tdState = "DUE_SOON";
              else tdState = "ON_TRACK";
            }
            const calDays = Math.round(
              (Date.parse(`${e.proposed_due_date}T00:00:00Z`) -
                Date.parse(`${e.old_due_date}T00:00:00Z`)) /
                86400_000,
            );
            return {
              recordset: [
                {
                  ...e,
                  task_code: t.task_code,
                  task_title: t.title,
                  field_id: t.field_id,
                  field_name: f.name,
                  task_status: t.status,
                  progress_percent: t.progress_percent,
                  task_current_due_date: t.due_date,
                  task_deadline_state: tdState,
                  task_working_days_left: wdLeft,
                  requested_by_name: ur.full_name,
                  assigned_by: t.assigned_by,
                  assigned_by_name: ua.full_name,
                  extension_calendar_days: calDays,
                  extension_working_days: workingDaysBetween(
                    e.old_due_date,
                    e.proposed_due_date,
                  ),
                  decided_by_name: ud?.full_name ?? null,
                  can_decide_ext: hasPermission(
                    params.user_id,
                    params.role_id,
                    "F19_EXTENSION_DECIDE",
                    "D",
                  )
                    ? 1
                    : 0,
                },
              ],
            };
          }

          if (text.includes("FROM dbo.extension_requests e") && text.includes("WHERE e.task_id = @task_id")) {
            const rows = extensionRequests
              .filter((e) => e.task_id === params.task_id)
              .map((e) => ({
                ...e,
                requested_by_name: users.find((u) => u.user_id === e.requested_by)?.full_name,
                decided_by_name: e.decided_by
                  ? users.find((u) => u.user_id === e.decided_by)?.full_name
                  : null,
              }));
            return { recordset: rows };
          }

          if (text.includes("EXEC dbo.sp_request_extension")) {
            const t = tasks.find((x) => x.task_id === params.task_id);
            if (!t) throw sqlThrow(50404, "Không tìm thấy nhiệm vụ.");
            if (
              !hasPermission(params.user_id, params.role_id, "F18_EXTENSION_REQUEST", "S") ||
              t.assignee_id !== params.user_id
            ) {
              throw sqlThrow(50403, "Chỉ chuyên viên được giao mới được xin gia hạn.");
            }
            if (["DONE", "CANCELLED"].includes(t.status)) {
              throw sqlThrow(50409, "Nhiệm vụ đã kết thúc.");
            }
            if (!params.proposed_date || params.proposed_date <= t.due_date) {
              throw sqlThrow(50400, "Hạn đề xuất phải sau hạn hiện tại.");
            }
            if (
              extensionRequests.some(
                (e) => e.task_id === t.task_id && e.status === "PENDING",
              )
            ) {
              throw sqlThrow(50409, "Nhiệm vụ đang có một đề xuất gia hạn chờ duyệt.");
            }
            const reqId = ++nextExtensionId;
            extensionRequests.push({
              request_id: reqId,
              task_id: t.task_id,
              requested_by: params.user_id,
              old_due_date: t.due_date,
              proposed_due_date: params.proposed_date,
              reason: params.reason,
              status: "PENDING",
              decided_by: null,
              decided_at: null,
              decision_note: null,
              via_delegation_id: null,
              created_at: new Date(),
              row_ver: makeVer(),
            });
            auditLogs.push({
              log_id: auditLogs.length + 1,
              user_id: params.user_id,
              active_role_id: params.role_id,
              action: "EXT_REQUEST",
              entity_type: "TASK",
              entity_id: t.task_id,
              detail: null,
              created_at: new Date(),
            });
            return { recordset: [{ request_id: reqId }] };
          }

          throw new Error(`Unhandled mock SQL query: ${text}`);
        },
      };
    },
  };

  return {
    pool,
    delegations,
    documents,
    documentHandlings,
    approvalRequests,
    tasks,
    extensionRequests,
    auditLogs,
    notifications,
  };
}

async function startTestServer() {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function loginAs(baseUrl, username) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password: "Demo@123" }),
  });
  const body = await res.json();
  return body.data.session_id;
}

describe("Cluster 2.3 & Task 2.3.1: Direction, Approval & Extension APIs", () => {
  let state;
  let testServer;

  beforeEach(async () => {
    state = createWorkflow23MockDb("2026-11-30");
    setPoolProvider(() => state.pool);
    testServer = await startTestServer();
  });

  afterEach(async () => {
    setPoolProvider(null);
    if (testServer) {
      await testServer.close();
    }
  });

  it("1. Chặn 401 UNAUTHORIZED khi gọi /api/directions, /api/approvals, /api/extensions không có phiên", async () => {
    for (const path of ["/api/directions", "/api/approvals", "/api/extensions"]) {
      const res = await fetch(`${testServer.baseUrl}${path}`);
      assert.equal(res.status, 401);
      const body = await res.json();
      assert.equal(body.error.code, "UNAUTHORIZED");
    }
  });

  it("2. Hàng chờ văn bản cần chỉ đạo phân đúng theo vai trò, nguồn chuyển và hạn xử lý", async () => {
    const pctSid = await loginAs(testServer.baseUrl, "pct.vhxh");
    const tpSid = await loginAs(testServer.baseUrl, "tp.vhxh");
    const ptpSid = await loginAs(testServer.baseUrl, "ptp.vhxh");
    const cvSid = await loginAs(testServer.baseUrl, "cv.giaoduc");

    const pctRes = await fetch(`${testServer.baseUrl}/api/directions`, {
      headers: { Authorization: `Bearer ${pctSid}` },
    });
    assert.equal(pctRes.status, 200);
    const pctBody = await pctRes.json();
    assert.equal(pctBody.data.items.length, 1);
    assert.equal(pctBody.data.items[0].handling_id, 4);
    assert.equal(pctBody.data.items[0].source.from_user_name, "Phạm Thị Dung");
    assert.equal(pctBody.data.items[0].source.issuing_org_name, "Ủy ban nhân dân tỉnh");
    assert.equal(pctBody.data.items[0].document.urgency, "URGENT");
    assert.equal(pctBody.data.items[0].is_overdue, true);
    assert.ok(pctBody.data.items[0].document.row_ver.startsWith("0x"));

    const tpRes = await fetch(`${testServer.baseUrl}/api/directions`, {
      headers: { Authorization: `Bearer ${tpSid}` },
    });
    const tpBody = await tpRes.json();
    assert.equal(tpBody.data.items.length, 1);
    assert.equal(tpBody.data.items[0].handling_id, 3);

    const ptpRes = await fetch(`${testServer.baseUrl}/api/directions`, {
      headers: { Authorization: `Bearer ${ptpSid}` },
    });
    const ptpBody = await ptpRes.json();
    assert.equal(ptpBody.data.items.length, 1);
    assert.equal(ptpBody.data.items[0].handling_id, 13);

    const cvRes = await fetch(`${testServer.baseUrl}/api/directions`, {
      headers: { Authorization: `Bearer ${cvSid}` },
    });
    assert.equal(cvRes.status, 403);
  });

  it("3. Danh sách người nhận chỉ đạo (recipients) đúng cấp bậc và mảng phụ trách của PTP", async () => {
    const ptpSid = await loginAs(testServer.baseUrl, "ptp.vhxh");
    const tpSid = await loginAs(testServer.baseUrl, "tp.vhxh");

    const ptpRecRes = await fetch(`${testServer.baseUrl}/api/directions/recipients`, {
      headers: { Authorization: `Bearer ${ptpSid}` },
    });
    assert.equal(ptpRecRes.status, 200);
    const ptpRecBody = await ptpRecRes.json();
    // PTP phụ trách field 2 (YT), 3 (GD), 5 (KHCN)
    assert.deepEqual(
      ptpRecBody.data.map((u) => u.field_id).sort(),
      [2, 3, 5],
    );

    const tpRecRes = await fetch(`${testServer.baseUrl}/api/directions/recipients`, {
      headers: { Authorization: `Bearer ${tpSid}` },
    });
    const tpRecBody = await tpRecRes.json();
    assert.ok(tpRecBody.data.some((u) => u.role_code === "PTP"));
    assert.ok(!tpRecBody.data.some((u) => u.role_code === "PCT"));
  });

  it("4. Chỉ đạo văn bản bắt buộc có ý kiến, chỉ thực hiện 1 lần, kiểm tra row_ver và ghi audit trail", async () => {
    const tpSid = await loginAs(testServer.baseUrl, "tp.vhxh");
    const detailRes = await fetch(`${testServer.baseUrl}/api/directions/3`, {
      headers: { Authorization: `Bearer ${tpSid}` },
    });
    assert.equal(detailRes.status, 200);
    const detailBody = await detailRes.json();
    const rowVer = detailBody.data.document.row_ver;
    assert.ok(detailBody.data.audit_trail.length >= 1);

    // Thiếu ý kiến chỉ đạo -> 400
    const missingNote = await fetch(
      `${testServer.baseUrl}/api/directions/3/direct`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tpSid}`,
        },
        body: JSON.stringify({
          to_user_id: 6,
          handling_type: "MAIN",
          instruction: "   ",
        }),
      },
    );
    assert.equal(missingNote.status, 400);

    // Sai row_ver -> 409
    const staleRes = await fetch(
      `${testServer.baseUrl}/api/directions/3/direct`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tpSid}`,
        },
        body: JSON.stringify({
          to_user_id: 6,
          handling_type: "MAIN",
          instruction: "Giao CV Giáo dục chủ trì.",
          row_ver: "0x0000000000000001",
        }),
      },
    );
    assert.equal(staleRes.status, 409);

    // Chỉ đạo hợp lệ -> 200
    const okRes = await fetch(`${testServer.baseUrl}/api/directions/3/direct`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tpSid}`,
      },
      body: JSON.stringify({
        to_user_id: 6,
        handling_type: "MAIN",
        instruction: "Giao CV Giáo dục chủ trì tham mưu kế hoạch.",
        due_date: addDaysIso("2026-11-30", 3),
        row_ver: rowVer,
      }),
    });
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.ok(okBody.data.new_handling_id > 0);
    assert.equal(okBody.data.direction.handling_status, "DONE");
    assert.equal(okBody.data.direction.document.status, "PROCESSING");
    assert.equal(okBody.data.direction.handling_history.length, 2);
    assert.equal(okBody.data.direction.audit_trail[0].action, "DIRECT");

    // Bấm chỉ đạo lại lần 2 -> 409
    const secondRes = await fetch(
      `${testServer.baseUrl}/api/directions/3/direct`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tpSid}`,
        },
        body: JSON.stringify({
          to_user_id: 6,
          handling_type: "MAIN",
          instruction: "Chỉ đạo lần 2.",
        }),
      },
    );
    assert.equal(secondRes.status, 409);
  });

  it("5. Chống cập nhật đồng thời khi 2 request chỉ đạo văn bản chạy song song", async () => {
    const pctSid = await loginAs(testServer.baseUrl, "pct.vhxh");

    const [r1, r2] = await Promise.all([
      fetch(`${testServer.baseUrl}/api/directions/4/direct`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${pctSid}`,
        },
        body: JSON.stringify({
          to_user_id: 2,
          handling_type: "MAIN",
          instruction: "Giao TP chủ trì tổ chức.",
        }),
      }),
      fetch(`${testServer.baseUrl}/api/directions/4/direct`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${pctSid}`,
        },
        body: JSON.stringify({
          to_user_id: 2,
          handling_type: "MAIN",
          instruction: "Giao TP chủ trì (request 2).",
        }),
      }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);
  });

  it("6. Hồ sơ chờ ký lấy đúng theo vai trò và ủy quyền (bật/tắt) của Phó Trưởng phòng", async () => {
    const tpSid = await loginAs(testServer.baseUrl, "tp.vhxh");
    const ptpSid = await loginAs(testServer.baseUrl, "ptp.vhxh");
    const pctSid = await loginAs(testServer.baseUrl, "pct.vhxh");
    const cvSid = await loginAs(testServer.baseUrl, "cv.yte");

    // Chuyên viên bị chặn -> 403
    const cvRes = await fetch(`${testServer.baseUrl}/api/approvals`, {
      headers: { Authorization: `Bearer ${cvSid}` },
    });
    assert.equal(cvRes.status, 403);

    // TP thấy approval #1 với người trình là Vũ Thu Hà
    const tpRes = await fetch(`${testServer.baseUrl}/api/approvals`, {
      headers: { Authorization: `Bearer ${tpSid}` },
    });
    const tpBody = await tpRes.json();
    assert.equal(tpBody.data.items.length, 1);
    assert.equal(tpBody.data.items[0].approval_id, 1);
    assert.equal(tpBody.data.items[0].submitter.full_name, "Vũ Thu Hà");

    // PCT thấy approval #4 (step 2 được TP chuyển tiếp)
    const pctRes = await fetch(`${testServer.baseUrl}/api/approvals`, {
      headers: { Authorization: `Bearer ${pctSid}` },
    });
    const pctBody = await pctRes.json();
    assert.equal(pctBody.data.items.length, 1);
    assert.equal(pctBody.data.items[0].approval_id, 4);
    assert.equal(pctBody.data.items[0].step_no, 2);

    // PTP đang có ủy quyền can_sign=1 -> thấy approval #1 với is_via_delegation=true
    const ptpRes = await fetch(`${testServer.baseUrl}/api/approvals`, {
      headers: { Authorization: `Bearer ${ptpSid}` },
    });
    assert.equal(ptpRes.status, 200);
    const ptpBody = await ptpRes.json();
    assert.equal(ptpBody.data.items.length, 1);
    assert.equal(ptpBody.data.items[0].approver.is_via_delegation, true);

    // Tắt ủy quyền -> PTP không xem và không duyệt được (403)
    state.delegations[0].is_active = false;
    const ptpOffRes = await fetch(`${testServer.baseUrl}/api/approvals`, {
      headers: { Authorization: `Bearer ${ptpSid}` },
    });
    assert.equal(ptpOffRes.status, 403);

    const ptpApproveOff = await fetch(
      `${testServer.baseUrl}/api/approvals/1/approve`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ptpSid}`,
        },
        body: JSON.stringify({ note: "Thử duyệt khi hết ủy quyền" }),
      },
    );
    assert.equal(ptpApproveOff.status, 403);
  });

  it("7. Trả lại dự thảo bắt buộc lý do, ghi audit RETURN và chặn người trình tự duyệt", async () => {
    const tpSid = await loginAs(testServer.baseUrl, "tp.vhxh");
    const cvGdSid = await loginAs(testServer.baseUrl, "cv.giaoduc");

    // Người trình tự duyệt -> 403
    const selfRes = await fetch(`${testServer.baseUrl}/api/approvals/1/approve`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cvGdSid}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(selfRes.status, 403);

    // Trả lại thiếu lý do -> 400
    const missingReason = await fetch(
      `${testServer.baseUrl}/api/approvals/1/return`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tpSid}`,
        },
        body: JSON.stringify({ note: "   " }),
      },
    );
    assert.equal(missingReason.status, 400);
    const missingBody = await missingReason.json();
    assert.equal(missingBody.error.sql_error, 50400);

    // Trả lại có lý do -> 200
    const returnOk = await fetch(`${testServer.baseUrl}/api/approvals/1/return`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tpSid}`,
      },
      body: JSON.stringify({ note: "Cần bổ sung bảng số liệu học sinh dự thi." }),
    });
    assert.equal(returnOk.status, 200);
    const returnBody = await returnOk.json();
    assert.equal(returnBody.data.status, "RETURNED");
    assert.equal(returnBody.data.document.status, "RETURNED");
    assert.equal(
      returnBody.data.decision.decision_note,
      "Cần bổ sung bảng số liệu học sinh dự thi.",
    );
    assert.equal(returnBody.data.audit_trail[0].action, "RETURN");
  });

  it("8. Chuyển tiếp (FORWARD) tạo bước 2, quyết định chỉ 1 lần và chống duyệt đồng thời", async () => {
    const tpSid = await loginAs(testServer.baseUrl, "tp.vhxh");
    const pctSid = await loginAs(testServer.baseUrl, "pct.vhxh");

    // TP chuyển tiếp approval #1 lên PCT (user_id = 1)
    const forwardRes = await fetch(
      `${testServer.baseUrl}/api/approvals/1/forward`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tpSid}`,
        },
        body: JSON.stringify({
          forward_to: 1,
          note: "Phòng đã rà soát, kính trình PCT duyệt.",
        }),
      },
    );
    assert.equal(forwardRes.status, 200);
    const forwardBody = await forwardRes.json();
    assert.equal(forwardBody.data.status, "FORWARDED");
    assert.ok(forwardBody.data.forwarded_approval_id > 0);
    const step2Id = forwardBody.data.forwarded_approval_id;

    // Duyệt lại approval #1 đã FORWARDED -> 409
    const doubleApprove = await fetch(
      `${testServer.baseUrl}/api/approvals/1/approve`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tpSid}`,
        },
        body: JSON.stringify({}),
      },
    );
    assert.equal(doubleApprove.status, 409);

    // Lấy row_ver của bước 2 rồi gửi sai row_ver -> 409
    const step2Detail = await fetch(
      `${testServer.baseUrl}/api/approvals/${step2Id}`,
      { headers: { Authorization: `Bearer ${pctSid}` } },
    );
    const step2Body = await step2Detail.json();
    assert.equal(step2Body.data.step_no, 2);

    const staleApprove = await fetch(
      `${testServer.baseUrl}/api/approvals/${step2Id}/approve`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${pctSid}`,
        },
        body: JSON.stringify({ row_ver: "0x0000000000000001" }),
      },
    );
    assert.equal(staleApprove.status, 409);

    // 2 request duyệt song song từ PCT trên bước 2 -> đúng 1 thành công, 1 xung đột
    const [p1, p2] = await Promise.all([
      fetch(`${testServer.baseUrl}/api/approvals/${step2Id}/approve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${pctSid}`,
        },
        body: JSON.stringify({ row_ver: step2Body.data.row_ver }),
      }),
      fetch(`${testServer.baseUrl}/api/approvals/${step2Id}/approve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${pctSid}`,
        },
        body: JSON.stringify({ row_ver: step2Body.data.row_ver }),
      }),
    ]);
    assert.deepEqual(
      [p1.status, p2.status].sort((a, b) => a - b),
      [200, 409],
    );
  });

  it("9. Chuyên viên đề xuất xin gia hạn hợp lệ và chặn sai ngày / trùng chờ duyệt / thiếu lý do", async () => {
    const cvGdSid = await loginAs(testServer.baseUrl, "cv.giaoduc");

    // Thiếu lý do -> 400
    const noReason = await fetch(`${testServer.baseUrl}/api/extensions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cvGdSid}`,
      },
      body: JSON.stringify({
        task_id: 4,
        proposed_due_date: addDaysIso("2026-11-30", 10),
        reason: "  ",
      }),
    });
    assert.equal(noReason.status, 400);

    // Hạn đề xuất <= hạn cũ -> 400
    const badDate = await fetch(`${testServer.baseUrl}/api/extensions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cvGdSid}`,
      },
      body: JSON.stringify({
        task_id: 4,
        proposed_due_date: addDaysIso("2026-11-30", 5),
        reason: "Xin gia hạn thử",
      }),
    });
    assert.equal(badDate.status, 400);

    // Trùng với đề xuất PENDING của task #3 -> 409
    const dupReq = await fetch(`${testServer.baseUrl}/api/extensions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cvGdSid}`,
      },
      body: JSON.stringify({
        task_id: 3,
        proposed_due_date: addDaysIso("2026-11-30", 8),
        reason: "Xin gia hạn trùng",
      }),
    });
    assert.equal(dupReq.status, 409);

    // Xin gia hạn hợp lệ cho task #4 -> 201
    const okReq = await fetch(`${testServer.baseUrl}/api/extensions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cvGdSid}`,
      },
      body: JSON.stringify({
        task_id: 4,
        proposed_due_date: addDaysIso("2026-11-30", 10),
        reason: "Do mưa lớn kéo dài cần thêm thời gian kiểm tra các trường.",
      }),
    });
    assert.equal(okReq.status, 201);
    const okBody = await okReq.json();
    assert.equal(okBody.data.status, "PENDING");
    assert.equal(okBody.data.extension_calendar_days, 5);
    assert.ok(okBody.data.extension_working_days >= 3);
  });

  it("10. Lãnh đạo duyệt/từ chối đề xuất gia hạn đúng thẩm quyền, bắt buộc lý do từ chối và đổi hạn nhiệm vụ", async () => {
    const pctSid = await loginAs(testServer.baseUrl, "pct.vhxh");
    const tpSid = await loginAs(testServer.baseUrl, "tp.vhxh");
    const ptpSid = await loginAs(testServer.baseUrl, "ptp.vhxh");

    // PCT không duyệt được gia hạn nhiệm vụ #3 do PTP giao -> 403
    const pctForbid = await fetch(
      `${testServer.baseUrl}/api/extensions/1/approve`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${pctSid}`,
        },
        body: JSON.stringify({}),
      },
    );
    assert.equal(pctForbid.status, 403);

    // Từ chối không có lý do -> 400
    const rejectNoNote = await fetch(
      `${testServer.baseUrl}/api/extensions/1/reject`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tpSid}`,
        },
        body: JSON.stringify({ note: "" }),
      },
    );
    assert.equal(rejectNoNote.status, 400);

    // TP xem hàng chờ và duyệt đồng ý gia hạn #1
    const queueRes = await fetch(`${testServer.baseUrl}/api/extensions`, {
      headers: { Authorization: `Bearer ${tpSid}` },
    });
    assert.equal(queueRes.status, 200);
    const queueBody = await queueRes.json();
    assert.equal(queueBody.data.items.length, 1);

    const approveRes = await fetch(
      `${testServer.baseUrl}/api/extensions/1/approve`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tpSid}`,
        },
        body: JSON.stringify({
          note: "Đồng ý gia hạn để tổng hợp đủ số liệu.",
          row_ver: queueBody.data.items[0].row_ver,
        }),
      },
    );
    assert.equal(approveRes.status, 200);
    const approveBody = await approveRes.json();
    assert.equal(approveBody.data.status, "APPROVED");
    assert.equal(
      approveBody.data.task_current_due_date,
      addDaysIso("2026-11-30", 5),
    );
    assert.notEqual(approveBody.data.task_deadline_state, "OVERDUE");
    assert.equal(approveBody.data.audit_trail[0].action, "EXT_APPROVE");

    // Bấm duyệt lại lần 2 -> 409
    const doubleRes = await fetch(
      `${testServer.baseUrl}/api/extensions/1/approve`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tpSid}`,
        },
        body: JSON.stringify({}),
      },
    );
    assert.equal(doubleRes.status, 409);

    // PTP khi mất ủy quyền can_approve_extension -> 403 khi mở hàng chờ gia hạn
    state.delegations[0].can_approve_extension = false;
    const ptpQueueOff = await fetch(`${testServer.baseUrl}/api/extensions`, {
      headers: { Authorization: `Bearer ${ptpSid}` },
    });
    assert.equal(ptpQueueOff.status, 403);
  });

  it("11. Audit trail chỉ trả về cho PCT/TP (F25_AUDIT_LOG), PTP và CV nhận mảng rỗng", async () => {
    const tpSid = await loginAs(testServer.baseUrl, "tp.vhxh");
    const ptpSid = await loginAs(testServer.baseUrl, "ptp.vhxh");
    const cvGdSid = await loginAs(testServer.baseUrl, "cv.giaoduc");

    // PTP xem chi tiết lượt trình #1 (có ủy quyền ký) nhưng không có quyền F25_AUDIT_LOG
    const ptpApprovalRes = await fetch(`${testServer.baseUrl}/api/approvals/1`, {
      headers: { Authorization: `Bearer ${ptpSid}` },
    });
    assert.equal(ptpApprovalRes.status, 200);
    const ptpApprovalBody = await ptpApprovalRes.json();
    assert.deepEqual(ptpApprovalBody.data.audit_trail, []);

    // TP duyệt #1 -> sau đó TP xem chi tiết nhận đầy đủ audit_trail, CV xem gia hạn #1 nhận audit_trail rỗng
    await fetch(`${testServer.baseUrl}/api/approvals/1/approve`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tpSid}`,
      },
      body: JSON.stringify({}),
    });

    const tpDetail = await fetch(`${testServer.baseUrl}/api/approvals/1`, {
      headers: { Authorization: `Bearer ${tpSid}` },
    });
    const tpDetailBody = await tpDetail.json();
    assert.ok(tpDetailBody.data.audit_trail.length >= 1);
    assert.equal(tpDetailBody.data.audit_trail[0].action, "APPROVE");

    await fetch(`${testServer.baseUrl}/api/extensions/1/reject`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tpSid}`,
      },
      body: JSON.stringify({ note: "Không đồng ý gia hạn" }),
    });

    const cvExtDetail = await fetch(`${testServer.baseUrl}/api/extensions/1`, {
      headers: { Authorization: `Bearer ${cvGdSid}` },
    });
    assert.equal(cvExtDetail.status, 200);
    const cvExtBody = await cvExtDetail.json();
    assert.deepEqual(cvExtBody.data.audit_trail, []);

    const tpExtDetail = await fetch(`${testServer.baseUrl}/api/extensions/1`, {
      headers: { Authorization: `Bearer ${tpSid}` },
    });
    const tpExtBody = await tpExtDetail.json();
    assert.equal(tpExtBody.data.audit_trail[0].action, "EXT_REJECT");
  });
});
