const assert = require("node:assert/strict");
const { afterEach, beforeEach, describe, it } = require("node:test");
const { setPoolProvider } = require("../src/config/db");
const { app } = require("../server");

const TOKENS = {
  leader: "11111111-1111-4111-8111-111111111111",
  staff: "22222222-2222-4222-8222-222222222222",
  otherStaff: "33333333-3333-4333-8333-333333333333",
  expired: "44444444-4444-4444-8444-444444444444",
};

const USERS = {
  1: { user_id: 1, code: "PCT", role_level: "LEADER", field_id: null },
  2: { user_id: 2, code: "CV_YT", role_level: "STAFF", field_id: 2 },
  3: { user_id: 3, code: "CV_GD", role_level: "STAFF", field_id: 3 },
};

function createSprint1MockDb() {
  const sessions = Object.fromEntries(
    Object.entries(TOKENS).map(([name, session_id]) => [
      session_id,
      {
        session_id,
        user_id: name === "leader" ? 1 : name === "otherStaff" ? 3 : 2,
        role_id: name === "leader" ? 1 : name === "otherStaff" ? 6 : 5,
        is_expired: name === "expired" ? 1 : 0,
      },
    ]),
  );
  const documents = [
    { document_id: 1, symbol: "1520/SYT-NVY", summary: "Văn bản Y tế", status: "PROCESSING", direction: "IN", field_id: 2, security_level: "NORMAL", created_by: 3, due_date: "2026-12-10" },
    { document_id: 2, symbol: "58/SNV-CCVC", summary: "Văn bản mật", status: "PROCESSING", direction: "IN", field_id: 3, security_level: "SECRET", created_by: 3, due_date: "2026-12-11" },
    { document_id: 3, symbol: "901/SGDĐT-KHTC", summary: "Văn bản Giáo dục", status: "PROCESSING", direction: "IN", field_id: 3, security_level: "NORMAL", created_by: 3, due_date: "2026-12-12" },
    { document_id: 4, symbol: "DRAFT-4", summary: "Dự thảo trả lại", status: "RETURNED", direction: "OUT", field_id: 2, security_level: "NORMAL", created_by: 2, due_date: "2026-12-13" },
  ];
  const handlings = [
    { handling_id: 1, document_id: 1, to_user_id: 2, from_user_id: 3, handling_type: "MAIN", status: "PENDING", due_date: "2026-12-10", instruction: "Xử lý chính", created_at: "2026-11-29T10:00:00Z" },
    { handling_id: 2, document_id: 1, to_user_id: 2, from_user_id: 3, handling_type: "COORDINATE", status: "PENDING", due_date: "2026-12-10", instruction: "Phối hợp", created_at: "2026-11-29T11:00:00Z" },
    { handling_id: 3, document_id: 1, to_user_id: 1, from_user_id: 3, handling_type: "DIRECTION", status: "PENDING", due_date: null, instruction: "Xin ý kiến", created_at: "2026-11-29T12:00:00Z" },
    { handling_id: 4, document_id: 1, to_user_id: 1, from_user_id: 2, handling_type: "DIRECTION", status: "PENDING", due_date: null, instruction: "Ý kiến bổ sung", created_at: "2026-11-29T13:00:00Z" },
  ];
  const approvals = [
    { approval_id: 9, document_id: 1, status: "PENDING", submitted_by: 3, approver_id: 1, submitted_at: "2026-11-29T10:00:00Z" },
    { approval_id: 10, document_id: 3, status: "PENDING", submitted_by: 2, approver_id: 1, submitted_at: "2026-11-29T11:00:00Z" },
  ];
  const extensions = [{ request_id: 77, task_id: 31 }];
  const notifications = [
    { notification_id: "100", recipient_id: 2, notif_type: "DOC_HANDLING", title: "Hồ sơ mới", message: "Văn bản Y tế", entity_type: "DOCUMENT", entity_id: 1, is_read: false, read_at: null, created_at: "2026-11-29T12:00:00Z" },
    { notification_id: "101", recipient_id: 2, notif_type: "DOC_HANDLING", title: "Hồ sơ khác", message: "Văn bản mật", entity_type: "DOCUMENT", entity_id: 2, is_read: false, read_at: null, created_at: "2026-11-29T11:00:00Z" },
    { notification_id: "102", recipient_id: 3, notif_type: "TASK_ASSIGNED", title: "Nhiệm vụ", message: "Riêng tư", entity_type: "TASK", entity_id: 31, is_read: false, read_at: null, created_at: "2026-11-29T10:00:00Z" },
    { notification_id: "103", recipient_id: 2, notif_type: "APPROVAL_PENDING", title: "Dự thảo", message: "Chờ duyệt", entity_type: "APPROVAL", entity_id: 9, is_read: true, read_at: "2026-11-29T09:00:00Z", created_at: "2026-11-29T09:00:00Z" },
    { notification_id: "104", recipient_id: 2, notif_type: "EXTENSION_REQUESTED", title: "Gia hạn", message: "Nhiệm vụ", entity_type: "EXTENSION", entity_id: 77, is_read: true, read_at: "2026-11-29T08:00:00Z", created_at: "2026-11-29T08:00:00Z" },
  ];
  const attachments = [
    { attachment_id: 51, document_id: 1, original_name: "inbound.pdf", mime_type: "application/pdf", file_ext: "pdf", size_bytes: 123, uploaded_at: "2026-11-29T10:00:00Z", uploaded_by_name: "Người gửi", version_no: null },
  ];

  function isDocumentVisible(documentId, userId, role) {
    const doc = documents.find((item) => item.document_id === documentId);
    if (!doc) return false;
    const related =
      doc.created_by === userId ||
      handlings.some((item) => item.document_id === documentId && item.to_user_id === userId) ||
      approvals.some((item) => item.document_id === documentId && item.approver_id === userId);
    if (doc.security_level !== "NORMAL") {
      return ["PCT", "TP"].includes(role.code) || related;
    }
    return role.role_level === "LEADER" || role.code === "CV_NV" ||
      doc.field_id === role.field_id || related;
  }

  function visibleWaiting(userId, role) {
    const candidates = [];
    for (const handling of handlings) {
      if (
        handling.to_user_id === userId &&
        handling.status === "PENDING" &&
        ["MAIN", "COORDINATE"].includes(handling.handling_type) &&
        isDocumentVisible(handling.document_id, userId, role)
      ) {
        candidates.push({ ...handling, reason_code: handling.handling_type === "MAIN" ? "HANDLE_MAIN" : "HANDLE_COORDINATE", priority: handling.handling_type === "MAIN" ? 1 : 2 });
      }
    }
    for (const doc of documents) {
      if (doc.direction === "OUT" && doc.status === "RETURNED" && doc.created_by === userId && isDocumentVisible(doc.document_id, userId, role)) {
        candidates.push({ document_id: doc.document_id, reason_code: "DRAFT_RETURNED", priority: 0, due_date: doc.due_date });
      }
    }
    candidates.sort((a, b) => a.document_id - b.document_id || a.priority - b.priority || (a.handling_id || 0) - (b.handling_id || 0));
    return candidates.filter((row, index, list) => list.findIndex((candidate) => candidate.document_id === row.document_id) === index);
  }

  function paginate(rows, params) {
    return rows.slice(params.offset, params.offset + params.page_size);
  }

  const pool = {
    request() {
      const params = {};
      return {
        input(name, _type, value) {
          params[name] = value;
          return this;
        },
        async query(queryText) {
          const text = queryText.replace(/\s+/g, " ").trim();
          const userId = params.user_id;
          const role = USERS[userId];
          if (text.includes("EXEC dbo.sp_write_audit")) {
            assert.ok(text.includes("@action='VIEW'"));
            assert.ok(params.user_id && params.role_id && params.document_id);
            return { recordset: [] };
          }

          if (text.includes("FROM dbo.user_sessions s")) {
            const session = sessions[String(params.session_id).toLowerCase()];
            if (!session) return { recordset: [] };
            const currentUser = USERS[session.user_id];
            return {
              recordset: [{
                session_id: session.session_id,
                user_id: session.user_id,
                active_role_id: session.role_id,
                is_demo_mode: false,
                created_at: new Date(),
                last_seen_at: new Date(),
                expires_at: new Date(Date.now() + 60000),
                revoked_at: null,
                is_expired: session.is_expired,
                username: `user${session.user_id}`,
                full_name: `User ${session.user_id}`,
                position_title: "Staff",
                email: null,
                phone: null,
                is_active: true,
                is_demo_account: false,
                role_code: currentUser.code,
                role_name: currentUser.code,
                role_level: currentUser.role_level,
                rank_no: session.role_id,
                field_id: currentUser.field_id,
                field_code: currentUser.field_id ? `FIELD${currentUser.field_id}` : null,
                field_name: null,
              }],
            };
          }
          if (text.includes("FROM dbo.system_settings")) return { recordset: [] };
          if (text.includes("UPDATE dbo.user_sessions SET last_seen_at")) {
            return { recordset: [{ last_seen_at: new Date(), expires_at: new Date(Date.now() + 3600000) }] };
          }
          if (text.includes("UPDATE dbo.user_sessions SET revoked_at")) return { recordset: [] };
          if (text.includes("FROM dbo.user_roles ur")) {
            const session = Object.values(sessions).find((item) => item.user_id === userId);
            return { recordset: [{ role_id: session.role_id, code: role.code, name: role.code, role_level: role.role_level, rank_no: session.role_id, field_id: role.field_id, field_code: null, field_name: null, is_default: true }] };
          }
          if (text.includes("SELECT delegation_id, from_user_id") && text.includes("FROM dbo.fn_active_delegations")) return { recordset: [] };
          if (text.includes("FROM dbo.fn_permissions_of")) return { recordset: [] };

          if (text.includes("SELECT dbo.fn_has_permission")) {
            const allowed = params.function_code !== "F08_PENDING_APPROVAL" || role.role_level === "LEADER";
            return { recordset: [{ allowed }] };
          }
          if (text.includes("FROM dbo.fn_today_cards")) {
            const leader = role.role_level === "LEADER";
            return {
              recordset: [{
                effective_date: params.today || "2026-11-30",
                role_code: role.code,
                scope_type: leader ? "DEPARTMENT" : "PERSONAL",
                pending_sign: leader ? 2 : null,
                pending_sign_approval_requests: leader ? 2 : null,
                pending_sign_documents: leader ? 2 : null,
                overdue_tasks: 0,
                due_soon_tasks: 0,
                need_direction_docs: leader ? 1 : null,
                need_direction_documents: leader ? 1 : null,
                waiting_me: visibleWaiting(userId, role).length,
                pending_extensions: leader ? null : null,
                my_open_tasks: 0,
                unread_notifications: notifications.filter((item) => item.recipient_id === userId && !item.is_read).length,
              }],
            };
          }
          if (text.includes("FROM dbo.approval_requests a") && text.includes("FROM eligible")) {
            const eligible = approvals.filter((item) =>
              item.status === "PENDING" && item.submitted_by !== userId &&
              item.approver_id === userId &&
              isDocumentVisible(item.document_id, userId, role),
            );
            const unique = [...new Map(eligible.map((item) => [item.document_id, item])).values()];
            if (text.includes("SELECT COUNT(*) AS document_total")) {
              return { recordset: [{ document_total: unique.length, approval_request_total: eligible.length }] };
            }
            const rows = unique.map((item) => {
              const doc = documents.find((candidate) => candidate.document_id === item.document_id);
              return {
                approval_id: item.approval_id,
                document_id: item.document_id,
                reference: doc.symbol,
                summary: doc.summary,
                status: item.status,
                submitted_at: item.submitted_at,
                submitted_by_name: `User ${item.submitted_by}`,
                approver_name: `User ${item.approver_id}`,
                approval_request_count: eligible.filter((candidate) => candidate.document_id === item.document_id).length,
              };
            }).sort((a, b) => b.submitted_at.localeCompare(a.submitted_at) || b.approval_id - a.approval_id);
            return { recordset: paginate(rows, params) };
          }
          if (text.includes("FROM dbo.document_handlings h") && text.includes("WITH eligible")) {
            const rows = handlings.filter((item) =>
              item.to_user_id === userId && item.handling_type === "DIRECTION" &&
              item.status === "PENDING" && role.role_level === "LEADER" &&
              isDocumentVisible(item.document_id, userId, role),
            );
            const unique = [...new Map(rows.map((item) => [item.document_id, item])).values()];
            if (text.includes("SELECT COUNT(*) AS total_rows")) return { recordset: [{ total_rows: unique.length }] };
            return {
              recordset: paginate(unique.map((item) => {
                const doc = documents.find((candidate) => candidate.document_id === item.document_id);
                return { handling_id: item.handling_id, document_id: item.document_id, reference: doc.symbol, summary: doc.summary, status: doc.status, due_date: item.due_date, instruction: item.instruction, from_user_name: `User ${item.from_user_id}`, created_at: item.created_at };
              }), params),
            };
          }
          if (text.includes("SELECT COUNT(DISTINCT wd.document_id)")) {
            return { recordset: [{ total_rows: visibleWaiting(userId, role).length }] };
          }
          if (text.includes("SELECT wd.document_id, wd.reason_code")) {
            return {
              recordset: paginate(visibleWaiting(userId, role).map((item) => {
                const doc = documents.find((candidate) => candidate.document_id === item.document_id);
                return {
                  document_id: item.document_id,
                  reason_code: item.reason_code,
                  reason: item.reason_code === "HANDLE_MAIN" ? "Xử lý chính" : item.reason_code,
                  reference: doc.symbol,
                  summary: doc.summary,
                  status: doc.status,
                  due_date: item.due_date,
                  instruction: item.instruction || null,
                  security_level: doc.security_level,
                  from_user_name: item.from_user_id ? `User ${item.from_user_id}` : null,
                  returned_by_name: null,
                  reason_detail: null,
                };
              }), params),
            };
          }
          if (text.includes("SELECT d.document_id, d.direction")) {
            const doc = documents.find((item) => item.document_id === params.document_id);
            if (!doc || !isDocumentVisible(doc.document_id, userId, role)) return { recordset: [] };
            return {
              recordset: [{
                ...doc,
                reference: doc.symbol,
                can_download: true,
                field_name: "Field",
                document_type_name: "Công văn",
                issuing_org_name: "Cơ quan",
                created_by_name: `User ${doc.created_by}`,
                signed_by_name: null,
                issued_by_name: null,
                current_version_no: 0,
                issued_date: null,
                received_at: null,
                issued_at: null,
                urgency: "NORMAL",
              }],
            };
          }
          if (text.includes("SELECT document_id FROM dbo.documents")) {
            return { recordset: documents.some((item) => item.document_id === params.document_id) ? [{ document_id: params.document_id }] : [] };
          }
          if (text.includes("FROM dbo.document_handlings h") && text.includes("WHERE h.document_id = @document_id")) {
            return {
              recordset: handlings
                .filter((item) => item.document_id === params.document_id)
                .map((item) => ({
                  ...item,
                  from_user_name: `User ${item.from_user_id}`,
                  to_user_name: `User ${item.to_user_id}`,
                })),
            };
          }
          if (text.includes("FROM dbo.document_versions dv")) {
            return { recordset: [] };
          }
          if (text.includes("FROM dbo.attachments a")) return { recordset: attachments.filter((item) => item.document_id === params.document_id) };

          if (text.includes("SELECT COUNT(*) AS total_rows") && text.includes("FROM dbo.notifications n")) {
            return { recordset: [{ total_rows: notifications.filter((item) => item.recipient_id === userId && (params.is_read === null || params.is_read === undefined || item.is_read === params.is_read)).length }] };
          }
          if (text.includes("n.notif_type")) {
            const rows = notifications.filter((item) => item.recipient_id === userId && (params.is_read === null || params.is_read === undefined || item.is_read === params.is_read))
              .sort((a, b) => b.created_at.localeCompare(a.created_at) || Number(b.notification_id) - Number(a.notification_id))
              .map((item) => {
                let navigation_target = null;
                if (item.entity_type === "DOCUMENT" && isDocumentVisible(item.entity_id, userId, role)) navigation_target = `/api/documents/${item.entity_id}`;
                if (item.entity_type === "APPROVAL") {
                  const approval = approvals.find((candidate) => candidate.approval_id === item.entity_id);
                  if (approval && isDocumentVisible(approval.document_id, userId, role)) navigation_target = `/api/documents/${approval.document_id}`;
                }
                if (item.entity_type === "EXTENSION") {
                  const extension = extensions.find((candidate) => candidate.request_id === item.entity_id);
                  if (extension && userId === 2 && extension.task_id === 31) navigation_target = `/api/tasks/${extension.task_id}`;
                }
                return { ...item, navigation_target };
              });
            return { recordset: paginate(rows, params) };
          }
          if (text.includes("UPDATE dbo.notifications") && text.includes("SET is_read = 1")) {
            if (text.includes("DECLARE @updated_count")) {
              let updated = 0;
              for (const item of notifications) {
                if (item.recipient_id === userId && !item.is_read) {
                  item.is_read = true;
                  item.read_at = new Date();
                  updated++;
                }
              }
              return { recordset: [{ updated_count: updated, unread_total: 0 }] };
            }
            const notificationId = BigInt(params.notification_id).toString();
            const matching = notifications.find((item) => item.notification_id === notificationId && item.recipient_id === userId);
            if (matching && !matching.is_read) {
              matching.is_read = true;
              matching.read_at = new Date();
            }
            return { recordset: matching ? [{ notification_id: matching.notification_id, is_read: matching.is_read, read_at: matching.read_at }] : [] };
          }
          if (text.includes("FROM dbo.notifications") && text.includes("unread_total")) {
            return { recordset: [{ unread_total: notifications.filter((item) => item.recipient_id === userId && !item.is_read).length }] };
          }
          throw new Error(`Unhandled sprint-1 mock SQL query: ${text}`);
        },
      };
    },
  };
  return { pool, notifications };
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

function authHeaders(token) {
  return { Authorization: `Bearer ${token}` };
}

describe("Sprint 1 dashboard, document and notification APIs", () => {
  let state;
  let testServer;

  beforeEach(async () => {
    state = createSprint1MockDb();
    setPoolProvider(() => state.pool);
    testServer = await startTestServer();
  });

  afterEach(async () => {
    setPoolProvider(null);
    if (testServer) await testServer.close();
  });

  it("requires a live authenticated session", async () => {
    const missing = await fetch(`${testServer.baseUrl}/api/dashboard/today`);
    assert.equal(missing.status, 401);
    assert.equal((await missing.json()).error.code, "UNAUTHORIZED");

    const expired = await fetch(`${testServer.baseUrl}/api/notifications`, {
      headers: authHeaders(TOKENS.expired),
    });
    assert.equal(expired.status, 401);
    assert.equal((await expired.json()).error.code, "UNAUTHORIZED");
  });

  it("keeps dashboard counts aligned with authorized, deduplicated detail lists", async () => {
    const todayResponse = await fetch(`${testServer.baseUrl}/api/dashboard/today?today=2026-11-30`, {
      headers: authHeaders(TOKENS.leader),
    });
    assert.equal(todayResponse.status, 200, JSON.stringify(await todayResponse.clone().json()));
    const today = (await todayResponse.json()).data;
    assert.equal(today.effective_date, "2026-11-30");
    assert.equal(today.scope, "DEPARTMENT");
    assert.equal(today.cards.pending_sign, today.cards.pending_sign_approval_requests);
    assert.equal(today.cards.pending_sign_documents, 2);
    assert.equal(today.cards.need_direction_docs, 1);

    const signaturesResponse = await fetch(`${testServer.baseUrl}/api/dashboard/today/pending-signatures?page_size=1`, {
      headers: authHeaders(TOKENS.leader),
    });
    const signatures = await signaturesResponse.json();
    assert.equal(signatures.meta.total_rows, today.cards.pending_sign_documents);
    assert.equal(signatures.meta.approval_request_total, today.cards.pending_sign_approval_requests);
    assert.equal(signatures.data.items.length, 1);

    const directionResponse = await fetch(`${testServer.baseUrl}/api/dashboard/today/needs-direction`, {
      headers: authHeaders(TOKENS.leader),
    });
    const direction = await directionResponse.json();
    assert.equal(direction.meta.total_rows, today.cards.need_direction_docs);

    const staffTodayResponse = await fetch(`${testServer.baseUrl}/api/dashboard/today`, {
      headers: authHeaders(TOKENS.staff),
    });
    const staffToday = (await staffTodayResponse.json()).data;
    assert.equal(staffToday.scope, "PERSONAL");
    assert.equal(staffToday.cards.pending_sign, null);
    assert.equal(staffToday.cards.need_direction_docs, null);

    const forbiddenSignatures = await fetch(`${testServer.baseUrl}/api/dashboard/today/pending-signatures`, {
      headers: authHeaders(TOKENS.staff),
    });
    assert.equal(forbiddenSignatures.status, 403);

    const waitingResponse = await fetch(`${testServer.baseUrl}/api/dashboard/waiting-documents?page_size=1`, {
      headers: authHeaders(TOKENS.staff),
    });
    const waiting = await waitingResponse.json();
    assert.equal(waiting.meta.total_rows, staffToday.cards.waiting_me);
    assert.equal(waiting.data.items.length, 1);
    assert.equal(waiting.data.items[0].reason_code, "HANDLE_MAIN");

    const emptyResponse = await fetch(`${testServer.baseUrl}/api/dashboard/waiting-documents`, {
      headers: authHeaders(TOKENS.otherStaff),
    });
    assert.equal(emptyResponse.status, 200);
    assert.deepEqual((await emptyResponse.json()).data.items, []);
  });

  it("enforces document visibility and returns metadata without storage details", async () => {
    const restricted = await fetch(`${testServer.baseUrl}/api/documents/3`, {
      headers: authHeaders(TOKENS.staff),
    });
    // LỖI-09 (đặc tả §1.3): ngoài quyền xem trả 404 như không tồn tại.
    assert.equal(restricted.status, 404);

    const wrongField = await fetch(`${testServer.baseUrl}/api/documents/2`, {
      headers: authHeaders(TOKENS.staff),
    });
    assert.equal(wrongField.status, 404);

    const ownField = await fetch(`${testServer.baseUrl}/api/documents/3`, {
      headers: authHeaders(TOKENS.otherStaff),
    });
    assert.equal(ownField.status, 200);

    const detailResponse = await fetch(`${testServer.baseUrl}/api/documents/1`, {
      headers: authHeaders(TOKENS.staff),
    });
    const detail = await detailResponse.json();
    assert.equal(detailResponse.status, 200);
    assert.equal(detail.data.attachments[0].original_name, "inbound.pdf");
    assert.equal("storage_path" in detail.data.attachments[0], false);
    assert.equal("stored_name" in detail.data.attachments[0], false);

    const invalid = await fetch(`${testServer.baseUrl}/api/documents/1x`, {
      headers: authHeaders(TOKENS.staff),
    });
    assert.equal(invalid.status, 400);
  });

  it("limits notification reads to the recipient and resolves entity IDs only through visible targets", async () => {
    const pageResponse = await fetch(`${testServer.baseUrl}/api/notifications?page_size=1`, {
      headers: authHeaders(TOKENS.staff),
    });
    const page = await pageResponse.json();
    assert.equal(page.meta.total_rows, 4);
    assert.equal(page.data.unread_total, 2);
    assert.equal(page.data.items.length, 1);
    assert.equal(page.data.items[0].navigation_target, "/api/documents/1");

    const hiddenTargetResponse = await fetch(`${testServer.baseUrl}/api/notifications?is_read=false&page=2&page_size=1`, {
      headers: authHeaders(TOKENS.staff),
    });
    const hiddenTarget = await hiddenTargetResponse.json();
    assert.equal(hiddenTarget.data.items[0].navigation_target, null);

    const approvalTargetResponse = await fetch(`${testServer.baseUrl}/api/notifications?is_read=true&page=1&page_size=1`, {
      headers: authHeaders(TOKENS.staff),
    });
    const approvalTarget = await approvalTargetResponse.json();
    assert.equal(approvalTarget.data.items[0].navigation_target, "/api/documents/1");

    const extensionTargetResponse = await fetch(`${testServer.baseUrl}/api/notifications?is_read=true&page=2&page_size=1`, {
      headers: authHeaders(TOKENS.staff),
    });
    const extensionTarget = await extensionTargetResponse.json();
    assert.equal(extensionTarget.data.items[0].entity_id, 77);
    assert.equal(extensionTarget.data.items[0].navigation_target, "/api/tasks/31");

    const crossRecipient = await fetch(`${testServer.baseUrl}/api/notifications/102/read`, {
      method: "PATCH",
      headers: authHeaders(TOKENS.staff),
    });
    assert.equal(crossRecipient.status, 404);

    const marked = await fetch(`${testServer.baseUrl}/api/notifications/100/read`, {
      method: "PATCH",
      headers: authHeaders(TOKENS.staff),
    });
    assert.equal(marked.status, 200);
    assert.equal((await marked.json()).data.is_read, true);

    const repeated = await fetch(`${testServer.baseUrl}/api/notifications/100/read`, {
      method: "PATCH",
      headers: authHeaders(TOKENS.staff),
    });
    assert.equal(repeated.status, 200);
    const afterRead = await fetch(`${testServer.baseUrl}/api/notifications?is_read=false&page_size=1`, {
      headers: authHeaders(TOKENS.staff),
    });
    assert.equal((await afterRead.json()).data.unread_total, 1);

    const invalidFilter = await fetch(`${testServer.baseUrl}/api/notifications?is_read=yes`, {
      headers: authHeaders(TOKENS.staff),
    });
    assert.equal(invalidFilter.status, 400);

    const markAll = await fetch(`${testServer.baseUrl}/api/notifications/read-all`, {
      method: "POST",
      headers: authHeaders(TOKENS.staff),
    });
    assert.deepEqual((await markAll.json()).data, { updated_count: 1, unread_total: 0 });
    assert.equal(state.notifications.find((item) => item.notification_id === "102").is_read, false);
  });

  it("validates date and pagination boundaries", async () => {
    const badDate = await fetch(`${testServer.baseUrl}/api/dashboard/today?today=2026-02-30`, {
      headers: authHeaders(TOKENS.staff),
    });
    assert.equal(badDate.status, 400);

    const zeroPage = await fetch(`${testServer.baseUrl}/api/dashboard/waiting-documents?page=0`, {
      headers: authHeaders(TOKENS.staff),
    });
    assert.equal(zeroPage.status, 400);

    const excessivePage = await fetch(`${testServer.baseUrl}/api/dashboard/waiting-documents?page=2147483647&page_size=100`, {
      headers: authHeaders(TOKENS.staff),
    });
    assert.equal(excessivePage.status, 400);

    const clampedSize = await fetch(`${testServer.baseUrl}/api/dashboard/waiting-documents?page_size=1000`, {
      headers: authHeaders(TOKENS.staff),
    });
    assert.equal((await clampedSize.json()).meta.page_size, 100);
  });
});
