const assert = require("node:assert/strict");
const { afterEach, beforeEach, describe, it } = require("node:test");
const { setPoolProvider } = require("../src/config/db");
const { app } = require("../server");

const PASSWORD = "Demo@123";
const VALID_AUDIT_ACTIONS = new Set([
  "LOGIN",
  "LOGIN_FAILED",
  "LOGOUT",
  "SWITCH_ROLE",
  "CREATE",
  "UPDATE",
  "DELETE",
  "VIEW",
  "DOWNLOAD",
  "UPLOAD",
  "REGISTER",
  "DIRECT",
  "SUBMIT",
  "APPROVE",
  "RETURN",
  "FORWARD",
  "ISSUE",
  "ASSIGN",
  "UPDATE_PROGRESS",
  "EXT_REQUEST",
  "EXT_APPROVE",
  "EXT_REJECT",
  "DELEGATE_ON",
  "DELEGATE_OFF",
  "REPORT",
  "ACCESS_DENIED",
]);

function sqlThrow(number, message) {
  const err = new Error(message);
  err.number = number;
  return err;
}

function createRegressionMockDb() {
  const bcrypt = require("bcryptjs");
  const passwordHash = bcrypt.hashSync(PASSWORD, 4);

  const users = [
    { user_id: 2, username: "tp.vhxh", full_name: "Trần Thị Bình", position_title: "Trưởng phòng", email: "tp@qlvhxh.vn", phone: null, is_active: true, is_demo_account: true, failed_login_count: 0, locked_until: null, password_hash: passwordHash },
    { user_id: 4, username: "cv.noivu", full_name: "Phạm Thị Dung", position_title: "Chuyên viên Nội vụ", email: "nv@qlvhxh.vn", phone: null, is_active: true, is_demo_account: true, failed_login_count: 0, locked_until: null, password_hash: passwordHash },
    { user_id: 5, username: "cv.yte", full_name: "Hoàng Minh Đức", position_title: "Chuyên viên Y tế", email: "yt@qlvhxh.vn", phone: null, is_active: true, is_demo_account: true, failed_login_count: 0, locked_until: null, password_hash: passwordHash },
    { user_id: 7, username: "cv.vhxh", full_name: "Đỗ Quang Hùng", position_title: "Chuyên viên VH-XH", email: "vhxh@qlvhxh.vn", phone: null, is_active: true, is_demo_account: true, failed_login_count: 0, locked_until: null, password_hash: passwordHash },
    { user_id: 10, username: "guest.noperm", full_name: "Người dùng không quyền", position_title: "Cộng tác viên", email: null, phone: null, is_active: true, is_demo_account: false, failed_login_count: 0, locked_until: null, password_hash: passwordHash },
  ];

  const roles = [
    { role_id: 2, code: "TP", name: "Trưởng phòng", role_level: "LEADER", rank_no: 2, field_id: null },
    { role_id: 4, code: "CV_NV", name: "Chuyên viên Nội vụ", role_level: "STAFF", rank_no: 4, field_id: 1 },
    { role_id: 5, code: "CV_YT", name: "Chuyên viên Y tế", role_level: "STAFF", rank_no: 4, field_id: 2 },
    { role_id: 7, code: "CV_VHXH", name: "Chuyên viên VH-XH", role_level: "STAFF", rank_no: 4, field_id: 4 },
    { role_id: 9, code: "CV_DTTG", name: "Chuyên viên Dân tộc – Tôn giáo", role_level: "STAFF", rank_no: 4, field_id: 6 },
    { role_id: 99, code: "NO_PERM", name: "Không quyền", role_level: "STAFF", rank_no: 9, field_id: null },
  ];

  const userRoles = [
    { user_id: 2, role_id: 2, is_default: true },
    { user_id: 4, role_id: 4, is_default: true },
    { user_id: 5, role_id: 5, is_default: true },
    { user_id: 7, role_id: 7, is_default: true },
    { user_id: 7, role_id: 9, is_default: false },
    { user_id: 10, role_id: 99, is_default: true },
  ];

  const sessions = new Map();
  const auditLogs = [];

  const documents = [
    {
      document_id: 1,
      direction: "IN",
      book_id: 1,
      book_number: 1,
      symbol: "1520/SYT-NVY",
      doc_type_id: 1,
      doc_type_name: "Công văn",
      summary: "Phòng chống sốt xuất huyết",
      field_id: 2,
      field_name: "Y tế",
      issuing_org_id: 1,
      issuing_org_name: "Sở Y tế",
      issued_date: "2026-11-25",
      received_at: new Date("2026-11-26T08:00:00Z"),
      signer_name: "Giám đốc SYT",
      signed_by: null,
      security_level: "NORMAL",
      urgency: "TOP_URGENT",
      status: "PROCESSING",
      due_date: "2026-12-05",
      current_version_no: 0,
      issued_at: null,
      issued_by: null,
      created_by: 4,
      row_ver: Buffer.from("0000000000000001", "hex"),
    },
    {
      document_id: 2,
      direction: "IN",
      book_id: 1,
      book_number: 2,
      symbol: "58/SNV-MAT",
      doc_type_id: 1,
      doc_type_name: "Công văn",
      summary: "Văn bản mật tổ chức cán bộ",
      field_id: 1,
      field_name: "Nội vụ",
      issuing_org_id: 2,
      issuing_org_name: "Sở Nội vụ",
      issued_date: "2026-11-25",
      received_at: new Date("2026-11-26T09:00:00Z"),
      signer_name: "Giám đốc SNV",
      signed_by: null,
      security_level: "SECRET",
      urgency: "NORMAL",
      status: "PROCESSING",
      due_date: "2026-12-08",
      current_version_no: 0,
      issued_at: null,
      issued_by: null,
      created_by: 4,
      row_ver: Buffer.from("0000000000000002", "hex"),
    },
    {
      document_id: 3,
      direction: "IN",
      book_id: 1,
      book_number: 3,
      symbol: "901/SGD-KHTC",
      doc_type_id: 1,
      doc_type_name: "Công văn",
      summary: "Văn bản Giáo dục đã hoàn thành",
      field_id: 3,
      field_name: "Giáo dục",
      issuing_org_id: 3,
      issuing_org_name: "Sở GD&ĐT",
      issued_date: "2026-11-20",
      received_at: new Date("2026-11-21T09:00:00Z"),
      signer_name: "Giám đốc SGD",
      signed_by: null,
      security_level: "NORMAL",
      urgency: "NORMAL",
      status: "COMPLETED",
      due_date: "2026-11-30",
      current_version_no: 0,
      issued_at: null,
      issued_by: null,
      created_by: 4,
      row_ver: Buffer.from("0000000000000003", "hex"),
    },
    {
      document_id: 4,
      direction: "IN",
      book_id: null,
      book_number: null,
      symbol: "77/SYT-NEW",
      doc_type_id: 1,
      doc_type_name: "Công văn",
      summary: "Văn bản Y tế xem metadata không được tải",
      field_id: 2,
      field_name: "Y tế",
      issuing_org_id: 1,
      issuing_org_name: "Sở Y tế",
      issued_date: "2026-11-28",
      received_at: new Date("2026-11-28T10:00:00Z"),
      signer_name: "Phó Giám đốc SYT",
      signed_by: null,
      security_level: "CONFIDENTIAL",
      urgency: "URGENT",
      status: "RECEIVED",
      due_date: "2026-12-10",
      current_version_no: 0,
      issued_at: null,
      issued_by: null,
      created_by: 4,
      no_download_for_yt: true,
      granted_view_yt: true,
      row_ver: Buffer.from("0000000000000004", "hex"),
    },
    {
      document_id: 5,
      direction: "OUT",
      book_id: null,
      book_number: null,
      symbol: null,
      doc_type_id: 1,
      doc_type_name: "Công văn",
      summary: "Dự thảo kế hoạch y tế khẩn",
      field_id: 2,
      field_name: "Y tế",
      issuing_org_id: null,
      issuing_org_name: null,
      issued_date: null,
      received_at: null,
      signer_name: null,
      signed_by: null,
      security_level: "NORMAL",
      urgency: "TOP_URGENT",
      status: "PENDING_APPROVAL",
      due_date: "2026-12-04",
      current_version_no: 1,
      issued_at: null,
      issued_by: null,
      created_by: 5,
      row_ver: Buffer.from("0000000000000005", "hex"),
    },
    {
      document_id: 6,
      direction: "OUT",
      book_id: null,
      book_number: null,
      symbol: null,
      doc_type_id: 1,
      doc_type_name: "Công văn",
      summary: "Dự thảo ẩn ngoài phạm vi fn_visible_documents",
      field_id: 4,
      field_name: "Văn hóa – Xã hội",
      issuing_org_id: null,
      issuing_org_name: null,
      issued_date: null,
      received_at: null,
      signer_name: null,
      signed_by: null,
      security_level: "NORMAL",
      urgency: "NORMAL",
      status: "DRAFT",
      due_date: "2026-12-09",
      current_version_no: 1,
      issued_at: null,
      issued_by: null,
      created_by: 7,
      force_hidden_from_visible: true,
      row_ver: Buffer.from("0000000000000006", "hex"),
    },
  ];

  const documentVersions = [
    { version_id: 1, document_id: 5, version_no: 1, change_note: "Bản trình ký đầu", created_by: 5, created_at: new Date("2026-11-29T08:00:00Z") },
    { version_id: 2, document_id: 6, version_no: 1, change_note: "Bản nháp", created_by: 7, created_at: new Date("2026-11-29T08:30:00Z") },
  ];

  const handlings = [
    { handling_id: 1, document_id: 1, parent_handling_id: null, from_user_id: 2, to_user_id: 5, handling_type: "MAIN", instruction: "Tham mưu gấp", due_date: "2026-12-05", status: "PENDING", created_at: new Date("2026-11-26T10:00:00Z"), done_at: null },
    { handling_id: 2, document_id: 1, parent_handling_id: null, from_user_id: 4, to_user_id: 2, handling_type: "DIRECTION", instruction: "Xin ý kiến chỉ đạo", due_date: "2026-12-05", status: "PENDING", created_at: new Date("2026-11-26T09:00:00Z"), done_at: null },
  ];

  const approvalRequests = [
    {
      approval_id: 1,
      document_id: 5,
      version_id: 1,
      step_no: 1,
      submitted_by: 5,
      submitted_at: new Date("2026-11-29T09:00:00Z"),
      approver_id: 2,
      status: "PENDING",
      decided_by: null,
      decided_at: null,
      decision_note: null,
      via_delegation_id: null,
      row_ver: Buffer.from("0000000000000101", "hex"),
    },
    {
      approval_id: 2,
      document_id: 6,
      version_id: 2,
      step_no: 1,
      submitted_by: 7,
      submitted_at: new Date("2026-11-29T10:00:00Z"),
      approver_id: 2,
      status: "PENDING",
      decided_by: null,
      decided_at: null,
      decision_note: null,
      via_delegation_id: null,
      row_ver: Buffer.from("0000000000000102", "hex"),
    },
  ];

  const attachments = [
    { attachment_id: 10, document_id: 1, version_id: null, original_name: "y-te.pdf", mime_type: "application/pdf", file_ext: "pdf", size_bytes: 2048, uploaded_by: 4, uploaded_at: new Date("2026-11-26T08:05:00Z"), is_deleted: false, storage_path: "secret/path/uuid.pdf", stored_name: "uuid.pdf" },
    { attachment_id: 11, document_id: 4, version_id: null, original_name: "mat-han-che.pdf", mime_type: "application/pdf", file_ext: "pdf", size_bytes: 1024, uploaded_by: 4, uploaded_at: new Date("2026-11-28T10:05:00Z"), is_deleted: false, storage_path: "secret/path/mat.pdf", stored_name: "mat.pdf" },
  ];

  const tasks = [
    { task_id: 1, task_code: "NV000001", title: "Kế hoạch YT", description: "Mô tả", field_id: 2, field_name: "Y tế", assigned_by: 2, assigned_by_name: "Trần Thị Bình", assignee_id: 5, assignee_name: "Hoàng Minh Đức", priority: "HIGH", status: "IN_PROGRESS", progress_percent: 40, start_date: "2026-11-20", due_date: "2026-12-05", original_due_date: "2026-12-05", row_ver: Buffer.from("0000000000000201", "hex") },
    { task_id: 2, task_code: "NV000002", title: "Kế hoạch NV", description: "Mô tả", field_id: 1, field_name: "Nội vụ", assigned_by: 2, assigned_by_name: "Trần Thị Bình", assignee_id: 4, assignee_name: "Phạm Thị Dung", priority: "MEDIUM", status: "NEW", progress_percent: 0, start_date: "2026-11-20", due_date: "2026-12-08", original_due_date: "2026-12-08", row_ver: Buffer.from("0000000000000202", "hex") },
  ];

  const notifications = [
    { notification_id: "1", recipient_id: 5, notif_type: "DOC_HANDLING", title: "Văn bản mới", message: "Y tế", entity_type: "DOCUMENT", entity_id: 1, is_read: false, read_at: null, created_at: "2026-11-29T10:00:00Z" },
    { notification_id: "2", recipient_id: 5, notif_type: "DOC_HANDLING", title: "Mật", message: "Ẩn target", entity_type: "DOCUMENT", entity_id: 2, is_read: false, read_at: null, created_at: "2026-11-29T09:00:00Z" },
    { notification_id: "3", recipient_id: 4, notif_type: "TASK_ASSIGNED", title: "Việc Nội vụ", message: "Riêng", entity_type: "TASK", entity_id: 2, is_read: false, read_at: null, created_at: "2026-11-29T08:00:00Z" },
  ];

  const books = [
    { book_id: 1, code: "SDEN_2026", name: "Sổ văn bản đến 2026", direction: "IN", book_year: 2026, last_number: 10, is_active: true },
    { book_id: 2, code: "SDI_2026", name: "Sổ văn bản đi 2026", direction: "OUT", book_year: 2026, last_number: 5, is_active: true },
  ];

  let nextDocId = 100;

  function getRole(roleId) {
    return roles.find((r) => r.role_id === roleId);
  }

  function hasPermission(userId, roleId, fnCode, action) {
    const role = getRole(roleId);
    if (!role || role.code === "NO_PERM") return false;
    if (fnCode === "F08_PENDING_APPROVAL" || fnCode === "F12_DIRECT_DOCUMENT" || fnCode === "F15_DRAFT_APPROVE") {
      return role.role_level === "LEADER";
    }
    if (fnCode === "F09_INCOMING_REGISTER") {
      if (action === "S") return role.code === "CV_NV";
      if (action === "C") return ["TP", "CV_NV"].includes(role.code);
      return role.role_level === "LEADER" || role.code === "CV_NV";
    }
    if (fnCode === "F25_AUDIT_LOG") {
      return ["PCT", "TP"].includes(role.code);
    }
    return true;
  }

  function isVisibleDoc(userId, roleId, doc) {
    const role = getRole(roleId);
    if (!role || role.code === "NO_PERM") return { visible: false, canDownload: false };
    if (doc.force_hidden_from_visible) return { visible: false, canDownload: false };

    // Mô phỏng overlay 08_sprint2_2_2_4 cho OUT chưa phát hành: chỉ creator, CV_NV, hoặc approver đang PENDING
    if (doc.direction === "OUT" && doc.status !== "ISSUED") {
      const hasPendingApproval = approvalRequests.some(
        (a) => a.document_id === doc.document_id && a.status === "PENDING" && a.approver_id === userId,
      );
      if (doc.created_by !== userId && role.code !== "CV_NV" && !hasPendingApproval) {
        return { visible: false, canDownload: false };
      }
    }

    if (doc.security_level !== "NORMAL") {
      if (doc.no_download_for_yt && userId === 5 && doc.granted_view_yt) {
        return { visible: true, canDownload: false };
      }
      const related = doc.created_by === userId || handlings.some((h) => h.document_id === doc.document_id && h.to_user_id === userId);
      const allowed = ["PCT", "TP"].includes(role.code) || related;
      return { visible: allowed, canDownload: allowed };
    }

    const allowed =
      role.role_level === "LEADER" ||
      role.code === "CV_NV" ||
      doc.field_id === role.field_id ||
      doc.created_by === userId ||
      handlings.some((h) => h.document_id === doc.document_id && h.to_user_id === userId);
    return { visible: allowed, canDownload: allowed };
  }

  function formatDocSummaryRow(d, userId, roleId) {
    const vis = isVisibleDoc(userId, roleId, d);
    return {
      ...d,
      reference: d.symbol || (d.book_number ? `Số ${d.book_number}` : "Chưa có số"),
      document_type_name: d.doc_type_name,
      created_by_name: users.find((u) => u.user_id === d.created_by)?.full_name || null,
      signed_by_name: d.signed_by ? users.find((u) => u.user_id === d.signed_by)?.full_name || null : null,
      issued_by_name: d.issued_by ? users.find((u) => u.user_id === d.issued_by)?.full_name || null : null,
      book_code: books.find((b) => b.book_id === d.book_id)?.code || null,
      book_name: books.find((b) => b.book_id === d.book_id)?.name || null,
      can_download: vis.canDownload,
      is_related: d.created_by === userId ? 1 : 0,
    };
  }

  const pool = {
    request() {
      const params = {};
      return {
        input(name, _type, value) {
          params[name] = value;
          return this;
        },
        output(name) {
          params[`__out_${name}`] = true;
          return this;
        },
        async execute(procName) {
          if (procName === "dbo.sp_write_audit") {
            if (!VALID_AUDIT_ACTIONS.has(params.action)) {
              throw sqlThrow(547, `CK_audit_logs_action violated: ${params.action}`);
            }
            auditLogs.push({
              log_id: auditLogs.length + 1,
              user_id: params.user_id ?? null,
              role_id: params.role_id ?? null,
              action: params.action,
              entity_type: params.entity_type ?? null,
              entity_id: params.entity_id ?? null,
              detail: params.detail ?? null,
              ip_address: params.ip_address ?? null,
            });
            return { recordset: [] };
          }
          if (procName === "dbo.sp_search_documents") {
            if (!hasPermission(params.user_id, params.role_id, "F10_DOCUMENT_SEARCH", "X")) {
              throw sqlThrow(50403, "Bạn không có quyền tra cứu văn bản.");
            }
            const visible = documents
              .filter((d) => isVisibleDoc(params.user_id, params.role_id, d).visible)
              .filter((d) => !params.direction || d.direction === params.direction)
              .filter((d) => !params.field_id || d.field_id === params.field_id)
              .filter((d) => !params.status || d.status === params.status);
            const total = visible.length;
            const offset = (params.page - 1) * params.page_size;
            return {
              recordset: visible.slice(offset, offset + params.page_size).map((d) => ({
                document_id: d.document_id,
                direction: d.direction,
                book_code: books.find((b) => b.book_id === d.book_id)?.code || null,
                book_number: d.book_number,
                symbol: d.symbol,
                doc_type_name: d.doc_type_name,
                summary: d.summary,
                field_name: d.field_name,
                org_name: d.issuing_org_name,
                issued_date: d.issued_date,
                received_at: d.received_at,
                security_level: d.security_level,
                urgency: d.urgency,
                status: d.status,
                due_date: d.due_date,
                can_download: isVisibleDoc(params.user_id, params.role_id, d).canDownload,
                total_rows: total,
              })),
            };
          }
          // 2.1.3: mô phỏng sp_receive_incoming (05_sprint2_migration_van_ban.sql)
          if (procName === "dbo.sp_receive_incoming") {
            if (
              !hasPermission(params.user_id, params.role_id, "F09_INCOMING_REGISTER", "S") &&
              !hasPermission(params.user_id, params.role_id, "F09_INCOMING_REGISTER", "C")
            ) {
              throw sqlThrow(50403, "Chỉ CV Nội vụ (đầu mối văn thư) hoặc Trưởng phòng được tiếp nhận văn bản đến.");
            }
            if ((!params.symbol || !params.issued_date) && !params.verification_note) {
              throw sqlThrow(50400, "Thiếu số ký hiệu hoặc ngày văn bản: phải ghi lý do cần xác minh.");
            }
            const security =
              params.state_secret_level && params.state_secret_level !== "NONE"
                ? params.state_secret_level
                : params.access_class === "RESTRICTED" ? "RESTRICTED" : "NORMAL";
            const created = {
              document_id: ++nextDocId,
              direction: "IN",
              book_id: null,
              book_number: null,
              symbol: params.symbol,
              doc_type_id: params.doc_type_id,
              doc_type_name: "Công văn",
              summary: params.summary,
              field_id: params.field_id,
              field_name: "Y tế",
              issuing_org_id: params.issuing_org_id,
              issuing_org_name: null,
              issued_date: params.issued_date,
              received_at: params.received_at ?? new Date(),
              signer_name: params.signer_name,
              signed_by: null,
              security_level: security,
              urgency: params.urgency,
              status: "RECEIVED",
              due_date: params.due_date,
              current_version_no: 0,
              issued_at: null,
              issued_by: null,
              created_by: params.user_id,
              row_ver: Buffer.from("0000000000000099", "hex"),
            };
            documents.push(created);
            auditLogs.push({
              log_id: auditLogs.length + 1, user_id: params.user_id, role_id: params.role_id,
              action: "CREATE", entity_type: "DOCUMENT", entity_id: created.document_id,
              detail: null, ip_address: params.ip_address ?? null,
            });
            return { output: { document_id: created.document_id, book_number: null, is_duplicate: false }, recordset: [] };
          }
          // 2.1.3: mô phỏng sp_update_incoming
          if (procName === "dbo.sp_update_incoming") {
            const d = documents.find((x) => x.document_id === params.document_id && x.direction === "IN");
            if (!d || !isVisibleDoc(params.user_id, params.role_id, d).visible) {
              throw sqlThrow(50404, "Không tìm thấy văn bản đến.");
            }
            if (
              !hasPermission(params.user_id, params.role_id, "F09_INCOMING_REGISTER", "S") &&
              !hasPermission(params.user_id, params.role_id, "F09_INCOMING_REGISTER", "C")
            ) {
              throw sqlThrow(50403, "Bạn không có quyền sửa văn bản đến này.");
            }
            if (d.status === "COMPLETED") throw sqlThrow(50409, "Văn bản đã hoàn thành, không được sửa.");
            if (params.row_ver && d.row_ver && !Buffer.from(params.row_ver).equals(d.row_ver)) {
              throw sqlThrow(50409, "Văn bản vừa được người khác cập nhật.");
            }
            if (d.status !== "RECEIVED") {
              if (params.symbol && params.symbol !== d.symbol) {
                throw sqlThrow(50409, "Văn bản đã vào sổ: trường định danh đã khóa.");
              }
              if (!params.reason) throw sqlThrow(50400, "Hiệu chỉnh văn bản đã vào sổ bắt buộc ghi lý do.");
            }
            if (params.summary !== null) d.summary = params.summary;
            if (params.symbol !== null) d.symbol = params.symbol;
            auditLogs.push({
              log_id: auditLogs.length + 1, user_id: params.user_id, role_id: params.role_id,
              action: "UPDATE", entity_type: "DOCUMENT", entity_id: d.document_id,
              detail: null, ip_address: params.ip_address ?? null,
            });
            return { recordset: [] };
          }
          if (procName === "dbo.sp_register_incoming") {
            if (
              !hasPermission(params.user_id, params.role_id, "F09_INCOMING_REGISTER", "S") &&
              !hasPermission(params.user_id, params.role_id, "F09_INCOMING_REGISTER", "C")
            ) {
              throw sqlThrow(50403, "Chỉ CV Nội vụ (đầu mối) hoặc Trưởng phòng được vào sổ văn bản đến.");
            }
            const doc = documents.find((d) => d.document_id === params.document_id && d.direction === "IN");
            if (!doc) throw sqlThrow(50404, "Không tìm thấy văn bản đến.");
            if (doc.status !== "RECEIVED") throw sqlThrow(50409, "Văn bản đã được vào sổ trước đó.");
            const book = books.find((b) => b.book_id === params.book_id && b.direction === "IN");
            if (!book) throw sqlThrow(50400, "Sổ không phải sổ văn bản đến.");
            book.last_number += 1;
            doc.book_id = book.book_id;
            doc.book_number = book.last_number;
            doc.status = "REGISTERED";
            return { output: { book_number: book.last_number }, recordset: [] };
          }
          throw new Error(`Unhandled execute: ${procName}`);
        },
        async query(queryText) {
          const text = queryText.replace(/\s+/g, " ").trim();

          if (text.includes("FROM dbo.system_settings WHERE setting_key IN")) {
            return { recordset: [] };
          }
          if (text.includes("DUE_SOON_WORKING_DAYS") && !text.includes("FROM dbo.approval_requests") && !text.includes("FROM dbo.document_handlings")) {
            return { recordset: [{ due_soon_days: 2 }] };
          }
          if (text.includes("FROM dbo.users WHERE username = @username")) {
            const u = users.find((x) => x.username === params.username);
            return { recordset: u ? [{ ...u, is_currently_locked: 0, lock_expired: 0 }] : [] };
          }
          if (text.includes("UPDATE dbo.users SET failed_login_count = 0")) {
            return { recordset: [] };
          }
          if (text.includes("INSERT INTO dbo.user_sessions")) {
            sessions.set(String(params.session_id).toLowerCase(), {
              session_id: params.session_id,
              user_id: params.user_id,
              active_role_id: params.active_role_id,
              is_demo_mode: Boolean(params.is_demo_mode),
              created_at: new Date(),
              last_seen_at: new Date(),
              expires_at: new Date(Date.now() + 3600_000),
              revoked_at: null,
            });
            return { recordset: [] };
          }
          if (text.includes("EXEC dbo.sp_write_audit")) {
            if (!VALID_AUDIT_ACTIONS.has(params.action)) {
              throw sqlThrow(547, `CK_audit_logs_action violated: ${params.action}`);
            }
            auditLogs.push({
              log_id: auditLogs.length + 1,
              user_id: params.user_id ?? null,
              role_id: params.role_id ?? null,
              action: params.action,
              entity_type: params.entity_type ?? null,
              entity_id: params.entity_id ?? null,
              detail: params.detail ?? null,
            });
            return { recordset: [] };
          }
          if (text.includes("FROM dbo.user_sessions s")) {
            const s = sessions.get(String(params.session_id).toLowerCase());
            if (!s) return { recordset: [] };
            const u = users.find((x) => x.user_id === s.user_id);
            const r = getRole(s.active_role_id);
            return {
              recordset: [{
                ...s,
                is_expired: s.revoked_at ? 1 : 0,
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
                field_code: null,
                field_name: null,
              }],
            };
          }
          if (text.includes("UPDATE dbo.user_sessions SET last_seen_at")) {
            return { recordset: [{ last_seen_at: new Date(), expires_at: new Date(Date.now() + 3600_000) }] };
          }
          if (text.includes("UPDATE dbo.user_sessions SET revoked_at")) {
            const s = sessions.get(String(params.session_id).toLowerCase());
            if (s) s.revoked_at = new Date();
            return { recordset: [] };
          }
          if (text.includes("SELECT role_id FROM dbo.roles WHERE code = @code")) {
            const r = roles.find((x) => x.code === params.code);
            return { recordset: r ? [{ role_id: r.role_id }] : [] };
          }
          if (text.includes("EXEC dbo.sp_switch_role")) {
            const s = sessions.get(String(params.session_id).toLowerCase());
            const granted = userRoles.some((ur) => ur.user_id === s.user_id && ur.role_id === params.new_role_id);
            if (!granted) throw sqlThrow(50403, "Bạn không được phép đổi sang vai trò này.");
            s.active_role_id = params.new_role_id;
            return { recordset: [] };
          }
          if (text.includes("FROM dbo.user_roles ur")) {
            const rows = userRoles
              .filter((ur) => ur.user_id === params.user_id)
              .map((ur) => ({ ...getRole(ur.role_id), is_default: ur.is_default }));
            return { recordset: rows };
          }
          if (text.includes("FROM dbo.fn_active_delegations") && !text.includes("FROM dbo.approval_requests")) {
            return { recordset: [] };
          }
          if (text.includes("FROM dbo.fn_permissions_of") || text.includes("FROM dbo.fn_audit_trail")) {
            return { recordset: [] };
          }
          if (text.includes("SELECT dbo.fn_has_permission")) {
            const fnCode =
              params.function_code ||
              (text.includes("'F08_PENDING_APPROVAL'")
                ? "F08_PENDING_APPROVAL"
                : text.includes("'F12_DIRECT_DOCUMENT'")
                  ? "F12_DIRECT_DOCUMENT"
                  : text.includes("'F06_MY_TASKS'")
                    ? "F06_MY_TASKS"
                    : text.includes("'F05_NOTIFICATIONS'")
                      ? "F05_NOTIFICATIONS"
                      : text.includes("'F04_DASHBOARD_TODAY'")
                        ? "F04_DASHBOARD_TODAY"
                        : "F07_PENDING_HANDLING");
            const action = params.action || "X";
            return { recordset: [{ allowed: hasPermission(params.user_id, params.role_id, fnCode, action) ? 1 : 0 }] };
          }
          if (text.includes("'F09_INCOMING_REGISTER', 'T'")) {
            throw new Error("Bug regression: SQL permission action 'T' must never be queried");
          }
          if (text.includes("FROM dbo.role_permissions") || text.includes("F09_INCOMING_REGISTER")) {
            const allowed =
              hasPermission(params.user_id, params.role_id, "F09_INCOMING_REGISTER", "S") ||
              hasPermission(params.user_id, params.role_id, "F09_INCOMING_REGISTER", "C");
            return { recordset: [{ allowed: allowed ? 1 : 0 }] };
          }

          // Dashboard Today
          if (text.includes("FROM dbo.fn_today_cards")) {
            const r = getRole(params.role_id);
            const leader = r.role_level === "LEADER";
            const visibleApprovals = approvalRequests.filter(
              (a) => a.status === "PENDING" && a.approver_id === params.user_id &&
                isVisibleDoc(params.user_id, params.role_id, documents.find((d) => d.document_id === a.document_id)).visible,
            );
            return {
              recordset: [{
                effective_date: params.today || "2026-11-30",
                role_code: r.code,
                scope_type: leader ? "DEPARTMENT" : "PERSONAL",
                pending_sign: leader ? visibleApprovals.length : null,
                pending_sign_approval_requests: leader ? visibleApprovals.length : null,
                pending_sign_documents: leader ? visibleApprovals.length : null,
                overdue_tasks: 0,
                due_soon_tasks: 1,
                need_direction_docs: leader ? 1 : null,
                need_direction_documents: leader ? 1 : null,
                waiting_me: handlings.filter((h) => h.to_user_id === params.user_id && h.status === "PENDING" && h.handling_type === "MAIN").length,
                pending_extensions: leader ? 0 : null,
                my_open_tasks: tasks.filter((t) => t.assignee_id === params.user_id && !["DONE", "CANCELLED"].includes(t.status)).length,
                unread_notifications: notifications.filter((n) => n.recipient_id === params.user_id && !n.is_read).length,
              }],
            };
          }
          if (text.includes("FROM dbo.approval_requests a") && text.includes("FROM eligible")) {
            const rows = approvalRequests.filter(
              (a) => a.status === "PENDING" && a.approver_id === params.user_id &&
                isVisibleDoc(params.user_id, params.role_id, documents.find((d) => d.document_id === a.document_id)).visible,
            );
            if (text.includes("SELECT COUNT(*) AS document_total")) {
              return { recordset: [{ document_total: rows.length, approval_request_total: rows.length }] };
            }
            return {
              recordset: rows.map((a) => {
                const doc = documents.find((d) => d.document_id === a.document_id);
                return {
                  approval_id: a.approval_id,
                  document_id: a.document_id,
                  reference: doc.symbol || "Chưa có số",
                  summary: doc.summary,
                  status: a.status,
                  submitted_at: a.submitted_at,
                  submitted_by_name: users.find((u) => u.user_id === a.submitted_by)?.full_name,
                  approver_name: users.find((u) => u.user_id === a.approver_id)?.full_name,
                  approval_request_count: 1,
                };
              }),
            };
          }
          if (text.includes("SELECT COUNT(DISTINCT wd.document_id)")) {
            const cnt = handlings.filter((h) => h.to_user_id === params.user_id && h.status === "PENDING" && h.handling_type === "MAIN").length;
            return { recordset: [{ total_rows: cnt }] };
          }
          if (text.includes("SELECT wd.document_id, wd.reason_code")) {
            const items = handlings
              .filter((h) => h.to_user_id === params.user_id && h.status === "PENDING" && h.handling_type === "MAIN")
              .map((h) => {
                const doc = documents.find((d) => d.document_id === h.document_id);
                return {
                  document_id: doc.document_id,
                  reason_code: "HANDLE_MAIN",
                  reason: "Xử lý chính",
                  reference: doc.symbol,
                  summary: doc.summary,
                  status: doc.status,
                  due_date: h.due_date,
                  instruction: h.instruction,
                  security_level: doc.security_level,
                  from_user_name: users.find((u) => u.user_id === h.from_user_id)?.full_name,
                  returned_by_name: null,
                  reason_detail: null,
                };
              });
            return { recordset: items };
          }

          // Tasks
          if (text.includes("FROM dbo.fn_visible_tasks") && text.includes("SUM(CASE WHEN deadline_state")) {
            return { recordset: [{ total: 1, overdue: 0, due_soon: 1, on_track: 0, done: 0, cancelled: 0 }] };
          }
          if (text.includes("FROM dbo.fn_visible_tasks") && text.includes("SELECT COUNT(*) AS total_rows")) {
            const r = getRole(params.role_id);
            const list = tasks.filter((t) => r.role_level === "LEADER" || t.assignee_id === params.user_id);
            return { recordset: [{ total_rows: list.length }] };
          }
          if (text.includes("FROM dbo.fn_visible_tasks")) {
            const r = getRole(params.role_id);
            const list = tasks
              .filter((t) => r.role_level === "LEADER" || t.assignee_id === params.user_id)
              .map((t) => ({
                ...t,
                is_mine: t.assignee_id === params.user_id ? 1 : 0,
                working_days_left: 2,
                deadline_state: "DUE_SOON",
                is_done_late: 0,
                was_extended: 0,
              }));
            return { recordset: list };
          }
          if (text.includes("EXEC dbo.sp_update_task_progress")) {
            const t = tasks.find((x) => x.task_id === params.task_id);
            if (!t) throw sqlThrow(50404, "Không tìm thấy nhiệm vụ.");
            if (t.assignee_id !== params.user_id) {
              throw sqlThrow(50403, "Chỉ người được giao mới được cập nhật tiến độ.");
            }
            t.status = params.new_status;
            t.progress_percent = params.progress;
            return { recordset: [] };
          }

          // Notifications
          if (text.includes("SELECT COUNT(*) AS total_rows FROM dbo.notifications")) {
            const cnt = notifications.filter((n) => n.recipient_id === params.user_id).length;
            return { recordset: [{ total_rows: cnt }] };
          }
          if (text.includes("SELECT COUNT(*) AS unread_total FROM dbo.notifications")) {
            const cnt = notifications.filter((n) => n.recipient_id === params.user_id && !n.is_read).length;
            return { recordset: [{ unread_total: cnt }] };
          }
          if (text.includes("n.notif_type")) {
            const items = notifications
              .filter((n) => n.recipient_id === params.user_id)
              .map((n) => {
                const d = n.entity_type === "DOCUMENT" ? documents.find((x) => x.document_id === n.entity_id) : null;
                const vis = d && isVisibleDoc(params.user_id, params.role_id, d).visible;
                return {
                  ...n,
                  navigation_target: vis ? `/api/documents/${d.document_id}` : null,
                };
              });
            return { recordset: items.slice(params.offset, params.offset + params.page_size) };
          }
          if (text.includes("UPDATE dbo.notifications SET is_read = 1")) {
            if (text.includes("DECLARE @updated_count")) {
              let updated = 0;
              for (const n of notifications) {
                if (n.recipient_id === params.user_id && !n.is_read) {
                  n.is_read = true;
                  n.read_at = new Date();
                  updated += 1;
                }
              }
              return { recordset: [{ updated_count: updated, unread_total: 0 }] };
            }
            const target = notifications.find(
              (n) => n.notification_id === String(params.notification_id) && n.recipient_id === params.user_id,
            );
            if (!target) return { recordset: [] };
            target.is_read = true;
            target.read_at = new Date();
            return { recordset: [{ notification_id: target.notification_id, is_read: true, read_at: target.read_at }] };
          }

          // Documents & Books & Registers
          if (text.includes("FROM dbo.document_books")) {
            return {
              recordset: books.filter((b) => (!params.direction || b.direction === params.direction) && (!params.book_year || b.book_year === params.book_year)),
            };
          }
          if (text.includes("FROM dbo.v_incoming_register")) {
            return {
              recordset: documents
                .filter((d) => d.direction === "IN" && d.book_number !== null && isVisibleDoc(params.user_id, params.role_id, d).visible)
                .map((d) => ({ document_id: d.document_id, book_year: 2026, book_code: "SDEN_2026", so_den: d.book_number, summary: d.summary, can_download: isVisibleDoc(params.user_id, params.role_id, d).canDownload })),
            };
          }
          if (text.includes("FROM dbo.v_outgoing_register")) {
            return { recordset: [] };
          }
          if (text.includes("SELECT d.document_id, d.direction")) {
            const d = documents.find((x) => x.document_id === params.document_id);
            if (!d || !isVisibleDoc(params.user_id, params.role_id, d).visible) return { recordset: [] };
            return { recordset: [formatDocSummaryRow(d, params.user_id, params.role_id)] };
          }
          if (text.includes("SELECT document_id FROM dbo.documents")) {
            const d = documents.find((x) => x.document_id === params.document_id);
            return { recordset: d ? [{ document_id: d.document_id }] : [] };
          }
          if (text.includes("FROM dbo.document_handlings h") && text.includes("WHERE h.document_id = @document_id")) {
            return {
              recordset: handlings
                .filter((h) => h.document_id === params.document_id)
                .map((h) => ({
                  ...h,
                  from_user_name: users.find((u) => u.user_id === h.from_user_id)?.full_name,
                  to_user_name: users.find((u) => u.user_id === h.to_user_id)?.full_name,
                })),
            };
          }
          if (text.includes("FROM dbo.document_versions dv")) {
            return {
              recordset: documentVersions
                .filter((v) => v.document_id === params.document_id)
                .map((v) => ({ ...v, created_by_name: users.find((u) => u.user_id === v.created_by)?.full_name })),
            };
          }
          if (text.includes("FROM dbo.attachments a")) {
            const doc = documents.find((x) => x.document_id === params.document_id);
            const vis = doc ? isVisibleDoc(params.user_id, params.role_id, doc) : { visible: false, canDownload: false };
            if (!vis.visible || !vis.canDownload) return { recordset: [] };
            return {
              recordset: attachments
                .filter((a) => a.document_id === params.document_id && !a.is_deleted)
                .map(({ storage_path, stored_name, ...meta }) => ({
                  ...meta,
                  uploaded_by_name: users.find((u) => u.user_id === meta.uploaded_by)?.full_name,
                  version_no: null,
                })),
            };
          }
          // 2.1.3: đọc lại trạng thái + row_ver sau khi thủ tục ghi xong
          if (text.includes("SELECT document_id, status, book_id, book_number, row_ver FROM dbo.documents WHERE document_id = @document_id")) {
            const d = documents.find((x) => x.document_id === params.document_id);
            return { recordset: d ? [{ document_id: d.document_id, status: d.status, book_id: d.book_id, book_number: d.book_number, row_ver: d.row_ver ?? null }] : [] };
          }

          // Directions queue
          if (text.includes("FROM dbo.document_handlings h") && text.includes("SUM(CASE WHEN h.status = 'PENDING'")) {
            const matched = handlings.filter((h) => h.handling_type === "DIRECTION" && h.to_user_id === params.user_id);
            const urgentCount = matched.filter((h) => {
              const d = documents.find((x) => x.document_id === h.document_id);
              return h.status === "PENDING" && ["URGENT", "TOP_URGENT", "EXPRESS"].includes(d.urgency);
            }).length;
            return { recordset: [{ total: matched.length, pending: matched.length, overdue: 0, due_soon: matched.length, urgent: urgentCount }] };
          }
          if (text.includes("FROM dbo.document_handlings h") && text.includes("COUNT(*) OVER () AS total_rows")) {
            const rows = handlings
              .filter((h) => h.handling_type === "DIRECTION" && h.to_user_id === params.user_id)
              .map((h) => {
                const d = documents.find((x) => x.document_id === h.document_id);
                return { h, d };
              })
              .filter(({ d }) => !params.urgency || d.urgency === params.urgency);
            return {
              recordset: rows.map(({ h, d }) => ({
                handling_id: h.handling_id,
                document_id: d.document_id,
                parent_handling_id: h.parent_handling_id,
                handling_type: h.handling_type,
                handling_status: h.status,
                from_user_id: h.from_user_id,
                from_user_name: users.find((u) => u.user_id === h.from_user_id)?.full_name,
                from_user_position: null,
                transfer_note: h.instruction,
                transferred_at: h.created_at,
                done_at: h.done_at,
                effective_due_date: h.due_date,
                working_days_left: 2,
                is_past_due: 0,
                book_number: d.book_number,
                symbol: d.symbol,
                doc_type_id: d.doc_type_id,
                doc_type_name: d.doc_type_name,
                summary: d.summary,
                field_id: d.field_id,
                field_name: d.field_name,
                issuing_org_id: d.issuing_org_id,
                issuing_org_name: d.issuing_org_name,
                issued_date: d.issued_date,
                received_at: d.received_at,
                urgency: d.urgency,
                security_level: d.security_level,
                doc_status: d.status,
                row_ver: d.row_ver,
                can_download: 1,
                eval_today: "2026-11-30",
                total_rows: rows.length,
              })),
            };
          }

          // Approvals (simulating 08_sprint2_2_2_4 visibility overlay)
          if (text.includes("FROM dbo.approval_requests a") && text.includes("SUM(CASE WHEN a.status = 'PENDING'")) {
            const rows = approvalRequests.filter((a) => {
              const d = documents.find((x) => x.document_id === a.document_id);
              const vis = isVisibleDoc(params.user_id, params.role_id, d).visible;
              return (a.approver_id === params.user_id || (a.status !== "PENDING" && a.decided_by === params.user_id)) && (vis || (a.status !== "PENDING" && a.decided_by === params.user_id));
            });
            return {
              recordset: [{
                total: rows.length,
                pending: rows.filter((a) => a.status === "PENDING").length,
                via_delegation: 0,
                overdue: 0,
                due_soon: rows.filter((a) => a.status === "PENDING").length,
                urgent: rows.filter((a) => {
                  const d = documents.find((x) => x.document_id === a.document_id);
                  return a.status === "PENDING" && ["URGENT", "TOP_URGENT", "EXPRESS"].includes(d.urgency);
                }).length,
              }],
            };
          }
          if (text.includes("FROM dbo.approval_requests a") && text.includes("COUNT(*) OVER () AS total_rows")) {
            const rows = approvalRequests.filter((a) => {
              const d = documents.find((x) => x.document_id === a.document_id);
              const vis = isVisibleDoc(params.user_id, params.role_id, d).visible;
              if (!vis && !(a.status !== "PENDING" && a.decided_by === params.user_id)) return false;
              if (params.status_filter && a.status !== params.status_filter) return false;
              if (params.urgency && d.urgency !== params.urgency) return false;
              return true;
            });
            return {
              recordset: rows.map((a) => {
                const d = documents.find((x) => x.document_id === a.document_id);
                const dv = documentVersions.find((v) => v.version_id === a.version_id);
                const vis = isVisibleDoc(params.user_id, params.role_id, d);
                return {
                  viewer_user_id: params.user_id,
                  approval_id: a.approval_id,
                  document_id: a.document_id,
                  version_id: a.version_id,
                  version_no: dv.version_no,
                  version_change_note: dv.change_note,
                  step_no: a.step_no,
                  submitted_by: a.submitted_by,
                  submitter_name: users.find((u) => u.user_id === a.submitted_by)?.full_name,
                  submitter_position: null,
                  submitted_at: a.submitted_at,
                  created_by: d.created_by,
                  creator_name: users.find((u) => u.user_id === d.created_by)?.full_name,
                  approver_id: a.approver_id,
                  approver_name: users.find((u) => u.user_id === a.approver_id)?.full_name,
                  active_delegation_id: null,
                  status: a.status,
                  decided_by: a.decided_by,
                  decided_by_name: a.decided_by ? users.find((u) => u.user_id === a.decided_by)?.full_name : null,
                  decided_at: a.decided_at,
                  decision_note: a.decision_note,
                  via_delegation_id: a.via_delegation_id,
                  row_ver: a.row_ver,
                  doc_type_id: d.doc_type_id,
                  doc_type_name: d.doc_type_name,
                  summary: d.summary,
                  field_id: d.field_id,
                  field_name: d.field_name,
                  urgency: d.urgency,
                  security_level: d.security_level,
                  doc_status: d.status,
                  due_date: d.due_date,
                  working_days_left: 2,
                  is_past_due: 0,
                  can_download: vis.visible ? (vis.canDownload ? 1 : 0) : 0,
                  eval_today: "2026-11-30",
                  total_rows: rows.length,
                };
              }),
            };
          }
          if (text.includes("EXEC dbo.sp_decide_approval")) {
            const a = approvalRequests.find((x) => x.approval_id === params.approval_id);
            if (!a) throw sqlThrow(50404, "Không tìm thấy lượt trình ký.");
            const d = documents.find((x) => x.document_id === a.document_id);
            if (!isVisibleDoc(params.user_id, params.role_id, d).visible) {
              throw sqlThrow(50403, "Hồ sơ chờ ký này không thuộc thẩm quyền xem của bạn.");
            }
            a.status = params.decision === "APPROVE" ? "APPROVED" : params.decision === "RETURN" ? "RETURNED" : "FORWARDED";
            a.decided_by = params.user_id;
            a.decided_at = new Date();
            a.decision_note = params.note || null;
            d.status = params.decision === "APPROVE" ? "APPROVED" : d.status;
            return { recordset: [{ forwarded_approval_id: null }] };
          }
          if (text.includes("WHERE a.approval_id = @approval_id")) {
            const a = approvalRequests.find((x) => x.approval_id === params.approval_id);
            if (!a) return { recordset: [] };
            const d = documents.find((x) => x.document_id === a.document_id);
            const dv = documentVersions.find((v) => v.version_id === a.version_id);
            const vis = isVisibleDoc(params.user_id, params.role_id, d);
            return {
              recordset: [{
                viewer_user_id: params.user_id,
                approval_id: a.approval_id,
                document_id: a.document_id,
                version_id: a.version_id,
                version_no: dv.version_no,
                version_change_note: dv.change_note,
                step_no: a.step_no,
                submitted_by: a.submitted_by,
                submitter_name: users.find((u) => u.user_id === a.submitted_by)?.full_name,
                submitter_position: null,
                submitted_at: a.submitted_at,
                created_by: d.created_by,
                creator_name: users.find((u) => u.user_id === d.created_by)?.full_name,
                approver_id: a.approver_id,
                approver_name: users.find((u) => u.user_id === a.approver_id)?.full_name,
                active_delegation_id: null,
                status: a.status,
                decided_by: a.decided_by,
                decided_by_name: a.decided_by ? users.find((u) => u.user_id === a.decided_by)?.full_name : null,
                decided_at: a.decided_at,
                decision_note: a.decision_note,
                via_delegation_id: a.via_delegation_id,
                row_ver: a.row_ver,
                doc_type_id: d.doc_type_id,
                doc_type_name: d.doc_type_name,
                summary: d.summary,
                field_id: d.field_id,
                field_name: d.field_name,
                urgency: d.urgency,
                security_level: d.security_level,
                doc_status: d.status,
                due_date: d.due_date,
                working_days_left: 2,
                is_past_due: 0,
                visible_doc_id: vis.visible ? d.document_id : null,
                can_download: vis.visible && vis.canDownload ? 1 : 0,
                eval_today: "2026-11-30",
              }],
            };
          }
          if (text.includes("FROM dbo.approval_requests a") && text.includes("WHERE a.document_id = @document_id")) {
            return {
              recordset: approvalRequests
                .filter((a) => a.document_id === params.document_id)
                .map((a) => ({
                  ...a,
                  submitter_name: users.find((u) => u.user_id === a.submitted_by)?.full_name,
                  approver_name: users.find((u) => u.user_id === a.approver_id)?.full_name,
                  decided_by_name: a.decided_by ? users.find((u) => u.user_id === a.decided_by)?.full_name : null,
                })),
            };
          }

          throw new Error(`Unhandled regression mock SQL query: ${text}`);
        },
      };
    },
  };

  return { pool, auditLogs, documents };
}

async function startTestServer() {
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
  });
  return {
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function apiJson(baseUrl, path, { token, method = "GET", body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, json: await response.json() };
}

async function loginAs(baseUrl, username) {
  const res = await apiJson(baseUrl, "/api/auth/login", {
    method: "POST",
    body: { username, password: PASSWORD },
  });
  assert.equal(res.status, 200, `Login ${username} failed: ${JSON.stringify(res.json)}`);
  return res.json.data.session_id;
}

describe("Task 2.4.2 – Kiểm thử hồi quy Sprint 1 & sửa lỗi tích hợp Sprint 2", () => {
  let state;
  let server;

  beforeEach(async () => {
    state = createRegressionMockDb();
    setPoolProvider(() => state.pool);
    server = await startTestServer();
  });

  afterEach(async () => {
    setPoolProvider(null);
    if (server) await server.close();
  });

  it("REG-01: Đăng nhập, đổi vai trò, đăng xuất và chặn role_id vượt trần SQL INT", async () => {
    const token = await loginAs(server.baseUrl, "cv.vhxh");

    const switchOk = await apiJson(server.baseUrl, "/api/auth/switch-role", {
      token,
      method: "POST",
      body: { role_code: "CV_DTTG" },
    });
    assert.equal(switchOk.status, 200);
    assert.equal(switchOk.json.data.active_role.code, "CV_DTTG");

    const switchDenied = await apiJson(server.baseUrl, "/api/auth/switch-role", {
      token,
      method: "POST",
      body: { role_code: "TP" },
    });
    assert.equal(switchDenied.status, 403);

    const overflowRole = await apiJson(server.baseUrl, "/api/auth/switch-role", {
      token,
      method: "POST",
      body: { role_id: "9999999999999" },
    });
    assert.equal(overflowRole.status, 400);
    assert.equal(overflowRole.json.error.sql_error, 50400);

    const logoutRes = await apiJson(server.baseUrl, "/api/auth/logout", {
      token,
      method: "POST",
    });
    assert.equal(logoutRes.status, 200);

    const afterLogout = await apiJson(server.baseUrl, "/api/auth/me", { token });
    assert.equal(afterLogout.status, 401);
  });

  it("REG-02: Dashboard Hôm nay, hồ sơ chờ xử lý và chặn CV xem hàng chờ ký", async () => {
    const tpToken = await loginAs(server.baseUrl, "tp.vhxh");
    const ytToken = await loginAs(server.baseUrl, "cv.yte");

    const tpToday = await apiJson(server.baseUrl, "/api/dashboard/today", { token: tpToken });
    assert.equal(tpToday.status, 200);
    assert.equal(tpToday.json.data.scope, "DEPARTMENT");
    assert.equal(tpToday.json.data.cards.pending_sign, 1);

    const ytToday = await apiJson(server.baseUrl, "/api/dashboard/today", { token: ytToken });
    assert.equal(ytToday.status, 200);
    assert.equal(ytToday.json.data.scope, "PERSONAL");
    assert.equal(ytToday.json.data.cards.pending_sign, null);
    assert.equal(ytToday.json.data.cards.need_direction_docs, null);

    const ytPending = await apiJson(server.baseUrl, "/api/dashboard/today/pending-signatures", { token: ytToken });
    assert.equal(ytPending.status, 403);

    const ytWaiting = await apiJson(server.baseUrl, "/api/dashboard/waiting-documents", { token: ytToken });
    assert.equal(ytWaiting.status, 200);
    assert.equal(ytWaiting.json.data.items.length, 1);
  });

  it("REG-03: Việc cá nhân, kiểm tra tiến độ và phân quyền cập nhật", async () => {
    const ytToken = await loginAs(server.baseUrl, "cv.yte");

    const listRes = await apiJson(server.baseUrl, "/api/tasks?scope=mine", { token: ytToken });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.json.data.items.length, 1);
    assert.equal(listRes.json.data.items[0].assignee_id, 5);

    const badProgress = await apiJson(server.baseUrl, "/api/tasks/1/progress", {
      token: ytToken,
      method: "PATCH",
      body: { new_status: "IN_PROGRESS", progress_percent: 101 },
    });
    assert.equal(badProgress.status, 400);

    const otherTask = await apiJson(server.baseUrl, "/api/tasks/2/progress", {
      token: ytToken,
      method: "PATCH",
      body: { new_status: "IN_PROGRESS", progress_percent: 20 },
    });
    assert.equal(otherTask.status, 403);
  });

  it("REG-04: Thông báo giữ tách biệt người nhận, ẩn target ngoài quyền và đánh dấu đọc", async () => {
    const ytToken = await loginAs(server.baseUrl, "cv.yte");
    const nvToken = await loginAs(server.baseUrl, "cv.noivu");

    const listRes = await apiJson(server.baseUrl, "/api/notifications?page_size=1", { token: ytToken });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.json.data.unread_total, 2);
    assert.equal(listRes.json.data.items[0].navigation_target, "/api/documents/1");

    const page2Res = await apiJson(server.baseUrl, "/api/notifications?page=2&page_size=1", { token: ytToken });
    assert.equal(page2Res.status, 200);
    assert.equal(page2Res.json.data.items[0].navigation_target, null);

    const markOther = await apiJson(server.baseUrl, "/api/notifications/3/read", {
      token: ytToken,
      method: "PATCH",
    });
    assert.equal(markOther.status, 404);

    const markAll = await apiJson(server.baseUrl, "/api/notifications/read-all", {
      token: nvToken,
      method: "POST",
    });
    assert.equal(markAll.status, 200);
    assert.equal(markAll.json.data.updated_count, 1);
    assert.equal(markAll.json.data.unread_total, 0);
  });

  it("REG-05: GET /api/documents/:id hợp nhất Sprint 1 + Sprint 2 và chặn rò rỉ tệp khi can_download=0", async () => {
    const ytToken = await loginAs(server.baseUrl, "cv.yte");
    const noPermToken = await loginAs(server.baseUrl, "guest.noperm");

    const noPerm = await apiJson(server.baseUrl, "/api/documents/1", { token: noPermToken });
    assert.equal(noPerm.status, 403);

    const badId = await apiJson(server.baseUrl, "/api/documents/999999999999", { token: ytToken });
    assert.equal(badId.status, 400);
    assert.equal(badId.json.error.sql_error, 50400);

    const notFound = await apiJson(server.baseUrl, "/api/documents/9999", { token: ytToken });
    assert.equal(notFound.status, 404);

    const forbiddenSecret = await apiJson(server.baseUrl, "/api/documents/2", { token: ytToken });
    // LỖI-09 (đặc tả §1.3): văn bản mật / khác lĩnh vực ngoài quyền xem trả 404.
    assert.equal(forbiddenSecret.status, 404);

    const forbiddenField = await apiJson(server.baseUrl, "/api/documents/3", { token: ytToken });
    assert.equal(forbiddenField.status, 404);

    const viewOnlyDoc = await apiJson(server.baseUrl, "/api/documents/4", { token: ytToken });
    assert.equal(viewOnlyDoc.status, 200);
    assert.equal(viewOnlyDoc.json.data.can_download, false);
    assert.deepEqual(viewOnlyDoc.json.data.attachments, []);

    const fullDoc = await apiJson(server.baseUrl, "/api/documents/1", { token: ytToken });
    assert.equal(fullDoc.status, 200);
    assert.equal(fullDoc.json.data.reference, "1520/SYT-NVY");
    assert.equal(fullDoc.json.data.document_type_name, "Công văn");
    assert.equal(fullDoc.json.data.doc_type_name, "Công văn");
    assert.equal(fullDoc.json.data.created_by_name, "Phạm Thị Dung");
    assert.equal(fullDoc.json.data.attachments[0].original_name, "y-te.pdf");
    assert.equal("storage_path" in fullDoc.json.data.attachments[0], false);
    assert.equal("stored_name" in fullDoc.json.data.attachments[0], false);
    assert.equal(fullDoc.json.data.handlings[0].due_date, "2026-12-05");
  });

  it("FIX-01: POST /api/documents/incoming kiểm tra quyền 'S', validate đầu vào và ghi audit 'CREATE' hợp lệ", async () => {
    const nvToken = await loginAs(server.baseUrl, "cv.noivu");
    const ytToken = await loginAs(server.baseUrl, "cv.yte");

    const denied = await apiJson(server.baseUrl, "/api/documents/incoming", {
      token: ytToken,
      method: "POST",
      body: { doc_type_id: 1, summary: "Không được phép", field_id: 2, issuing_org_id: 1, symbol: "1/X", issued_date: "2026-11-01" },
    });
    assert.equal(denied.status, 403);

    const badUrgency = await apiJson(server.baseUrl, "/api/documents/incoming", {
      token: nvToken,
      method: "POST",
      body: { doc_type_id: 1, summary: "Test", field_id: 2, issuing_org_id: 1, urgency: "INVALID" },
    });
    assert.equal(badUrgency.status, 400);

    const badDate = await apiJson(server.baseUrl, "/api/documents/incoming", {
      token: nvToken,
      method: "POST",
      body: { doc_type_id: 1, summary: "Test", field_id: 2, issuing_org_id: 1, received_at: "not-a-date" },
    });
    assert.equal(badDate.status, 400);

    const okRes = await apiJson(server.baseUrl, "/api/documents/incoming", {
      token: nvToken,
      method: "POST",
      body: {
        symbol: "100/UBND-VHXH",
        doc_type_id: 1,
        summary: "Tiếp nhận văn bản mới",
        field_id: 2,
        issuing_org_id: 1,
        issued_date: "2026-11-20",
        urgency: "TOP_URGENT",
      },
    });
    assert.equal(okRes.status, 201);

    // Thiếu số ký hiệu / ngày mà không ghi lý do xác minh -> 400 (đặc tả 2.1.1)
    const noVerify = await apiJson(server.baseUrl, "/api/documents/incoming", {
      token: nvToken,
      method: "POST",
      body: { doc_type_id: 1, summary: "Thiếu số", field_id: 2, issuing_org_id: 1 },
    });
    assert.equal(noVerify.status, 400);
    const createAudit = state.auditLogs.find((a) => a.entity_id === okRes.json.data.document_id);
    assert.ok(createAudit);
    assert.equal(createAudit.action, "CREATE");
    assert.equal(createAudit.entity_type, "DOCUMENT");
  });

  it("FIX-02: PUT /api/documents/incoming/:id trả 409 khi COMPLETED, 404 ngoài quyền và ghi audit 'UPDATE'", async () => {
    const nvToken = await loginAs(server.baseUrl, "cv.noivu");
    const tpToken = await loginAs(server.baseUrl, "tp.vhxh");

    const notFound = await apiJson(server.baseUrl, "/api/documents/incoming/9999", {
      token: nvToken,
      method: "PUT",
      body: { summary: "Không tồn tại" },
    });
    assert.equal(notFound.status, 404);

    const completed = await apiJson(server.baseUrl, "/api/documents/incoming/3", {
      token: nvToken,
      method: "PUT",
      body: { summary: "Đã hoàn thành" },
    });
    assert.equal(completed.status, 409);

    const noReason = await apiJson(server.baseUrl, "/api/documents/incoming/1", {
      token: tpToken,
      method: "PATCH",
      body: { summary: "Thiếu lý do" },
    });
    // Văn bản 1 đã vào sổ: hiệu chỉnh bắt buộc có lý do, đổi số ký hiệu bị khóa
    assert.equal(noReason.status, 400);
    const lockedField = await apiJson(server.baseUrl, "/api/documents/incoming/1", {
      token: tpToken,
      method: "PATCH",
      body: { symbol: "999/SUA", reason: "Thử đổi số" },
    });
    assert.equal(lockedField.status, 409);

    const okUpdate = await apiJson(server.baseUrl, "/api/documents/incoming/1", {
      token: tpToken,
      method: "PATCH",
      body: { summary: "Đã cập nhật trích yếu", reason: "Sửa lỗi chính tả trích yếu" },
    });
    assert.equal(okUpdate.status, 200);
    const updateAudit = state.auditLogs.find((a) => a.action === "UPDATE" && a.entity_id === 1);
    assert.ok(updateAudit);
    assert.equal(updateAudit.entity_type, "DOCUMENT");
  });

  it("FIX-03: Kiểm tra quyền và tham số ở GET /api/documents, /books, /registers/*", async () => {
    const nvToken = await loginAs(server.baseUrl, "cv.noivu");
    const noPermToken = await loginAs(server.baseUrl, "guest.noperm");

    const forbiddenBooks = await apiJson(server.baseUrl, "/api/documents/books", { token: noPermToken });
    assert.equal(forbiddenBooks.status, 403);

    const badYear = await apiJson(server.baseUrl, "/api/documents/registers/incoming?book_year=1800", {
      token: nvToken,
    });
    assert.equal(badYear.status, 400);

    const badDates = await apiJson(server.baseUrl, "/api/documents?date_from=2026-12-10&date_to=2026-12-01", {
      token: nvToken,
    });
    assert.equal(badDates.status, 400);

    const overflowPage = await apiJson(server.baseUrl, "/api/documents?page=99999999&page_size=50", {
      token: nvToken,
    });
    assert.equal(overflowPage.status, 400);

    const searchOk = await apiJson(server.baseUrl, "/api/documents", { token: nvToken });
    assert.equal(searchOk.status, 200);
    assert.equal(Array.isArray(searchOk.json.data), true);
  });

  it("FIX-04: Vào sổ văn bản đến chặn book_id sai định dạng và xử lý xung đột 409", async () => {
    const nvToken = await loginAs(server.baseUrl, "cv.noivu");

    const badBook = await apiJson(server.baseUrl, "/api/documents/incoming/4/register", {
      token: nvToken,
      method: "POST",
      body: { book_id: "abc" },
    });
    assert.equal(badBook.status, 400);

    const alreadyRegistered = await apiJson(server.baseUrl, "/api/documents/incoming/1/register", {
      token: nvToken,
      method: "POST",
      body: { book_id: 1 },
    });
    assert.equal(alreadyRegistered.status, 409);

    const registerOk = await apiJson(server.baseUrl, "/api/documents/incoming/4/register", {
      token: nvToken,
      method: "POST",
      body: { book_id: 1 },
    });
    assert.equal(registerOk.status, 200);
    assert.equal(registerOk.json.data.status, "REGISTERED");
  });

  it("FIX-05: Tích hợp 2.2.4 trên approvals/directions (siết NORMAL, hỗ trợ TOP_URGENT và xem kết quả sau duyệt)", async () => {
    const tpToken = await loginAs(server.baseUrl, "tp.vhxh");

    // 1. Lượt approval_id=2 (document_id=6, NORMAL nhưng ngoài fn_visible_documents) phải bị chặn hoàn toàn
    const listRes = await apiJson(server.baseUrl, "/api/approvals?urgency=TOP_URGENT", { token: tpToken });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.json.data.items.some((a) => a.approval_id === 2), false);
    assert.equal(listRes.json.data.summary.urgent, 1);

    const hiddenDetail = await apiJson(server.baseUrl, "/api/approvals/2", { token: tpToken });
    assert.equal(hiddenDetail.status, 403);

    const hiddenApprove = await apiJson(server.baseUrl, "/api/approvals/2/approve", {
      token: tpToken,
      method: "POST",
      body: {},
    });
    assert.equal(hiddenApprove.status, 403);

    // 2. Hướng dẫn/chỉ đạo chấp nhận urgency=TOP_URGENT
    const dirRes = await apiJson(server.baseUrl, "/api/directions?urgency=TOP_URGENT", { token: tpToken });
    assert.equal(dirRes.status, 200);
    assert.equal(dirRes.json.data.items.length, 1);
    assert.equal(dirRes.json.data.summary.urgent, 1);

    // 3. Sau khi TP duyệt approval_id=1 (status=APPROVED, không còn PENDING trong fn_visible_documents),
    //    TP vẫn xem được kết quả vừa quyết định (200) thay vì lỗi 403
    const approveOk = await apiJson(server.baseUrl, "/api/approvals/1/approve", {
      token: tpToken,
      method: "POST",
      body: { note: "Đồng ý ban hành" },
    });
    assert.equal(approveOk.status, 200);
    assert.equal(approveOk.json.data.status, "APPROVED");
    assert.equal(approveOk.json.data.decision.decided_by, 2);
  });
});
