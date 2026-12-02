const { getPool, sql } = require("../config/db");
const { AppError } = require("../utils/apiResponse");

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PAGE_SIZE = 100;
const MAX_SQL_INT = 2147483647;
const MAX_SQL_BIGINT = 9223372036854775807n;

function badRequest(message) {
  throw new AppError(400, "BAD_REQUEST", message, 50400);
}

function parseId(value, label) {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
    badRequest(`${label} không hợp lệ.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > MAX_SQL_INT) {
    badRequest(`${label} không hợp lệ.`);
  }
  return parsed;
}

function parseNotificationId(value) {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
    badRequest("Mã thông báo không hợp lệ.");
  }
  if (BigInt(value) > MAX_SQL_BIGINT) {
    badRequest("Mã thông báo không hợp lệ.");
  }
  return BigInt(value).toString();
}

function parsePositiveInteger(value, label, defaultValue) {
  if (value === undefined || value === null || value === "") {
    return defaultValue;
  }
  if (
    (typeof value !== "string" && typeof value !== "number") ||
    !/^[1-9]\d*$/.test(String(value))
  ) {
    badRequest(`${label} không hợp lệ.`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    badRequest(`${label} không hợp lệ.`);
  }
  return parsed;
}

function parsePagination(page, pageSize) {
  const parsedPage = parsePositiveInteger(page, "Trang", 1);
  const parsedPageSize = Math.min(
    parsePositiveInteger(pageSize, "Kích thước trang", 20),
    MAX_PAGE_SIZE,
  );
  const offset = (parsedPage - 1) * parsedPageSize;
  if (!Number.isSafeInteger(offset) || offset > MAX_SQL_INT) {
    badRequest("Trang vượt quá giới hạn phân trang.");
  }
  return { page: parsedPage, pageSize: parsedPageSize, offset };
}

function parseIsoDate(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string" || !ISO_DATE_REGEX.test(value)) {
    badRequest("Ngày mốc (today) phải theo định dạng YYYY-MM-DD.");
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() + 1 !== month ||
    date.getUTCDate() !== day
  ) {
    badRequest("Ngày mốc (today) không phải ngày hợp lệ.");
  }
  return value;
}

function formatDateOnly(value) {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value === "string") {
    return value.slice(0, 10);
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  return String(value);
}

async function getPoolAndCheckPermission(auth, functionCode, action = "X") {
  const pool = await getPool();
  const permissionResult = await pool
    .request()
    .input("user_id", sql.Int, auth.user.user_id)
    .input("role_id", sql.Int, auth.active_role.role_id)
    .input("function_code", sql.VarChar(40), functionCode)
    .input("action", sql.Char(1), action)
    .query(`
      SELECT dbo.fn_has_permission(@user_id, @role_id, @function_code, @action) AS allowed
    `);

  if (!permissionResult.recordset?.[0]?.allowed) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Vai trò hiện tại không có quyền thực hiện thao tác này.",
      50403,
    );
  }
  return pool;
}

const WAITING_DOCUMENTS_SOURCE = `
  FROM dbo.fn_waiting_documents(@user_id, @role_id) wd
  JOIN dbo.documents d ON d.document_id = wd.document_id
  JOIN dbo.fn_visible_documents(@user_id, @role_id) vd
    ON vd.document_id = wd.document_id
`;

const PENDING_SIGNATURES_CTE = `
  WITH eligible AS (
    SELECT a.approval_id, a.document_id, a.status, a.submitted_at,
           a.submitted_by, a.approver_id,
           submitter.full_name AS submitted_by_name,
           approver.full_name AS approver_name,
           COUNT(*) OVER (PARTITION BY a.document_id) AS approval_request_count,
           ROW_NUMBER() OVER (
             PARTITION BY a.document_id
             ORDER BY a.submitted_at DESC, a.approval_id DESC
           ) AS document_rank,
           d.symbol, d.book_number, d.summary
    FROM dbo.approval_requests a
    JOIN dbo.documents d ON d.document_id = a.document_id
    JOIN dbo.fn_visible_documents(@user_id, @role_id) vd
      ON vd.document_id = d.document_id
    JOIN dbo.users submitter ON submitter.user_id = a.submitted_by
    JOIN dbo.users approver ON approver.user_id = a.approver_id
    WHERE a.status = 'PENDING'
      AND a.submitted_by <> @user_id
      AND (
        a.approver_id = @user_id
        OR a.approver_id IN (
          SELECT delegation.from_user_id
          FROM dbo.fn_active_delegations(@user_id, SYSDATETIME()) delegation
          WHERE delegation.can_sign = 1
        )
      )
  )
`;

async function getTodayCards({ auth, today }) {
  const effectiveToday = parseIsoDate(today);
  const pool = await getPoolAndCheckPermission(auth, "F04_DASHBOARD_TODAY");
  const result = await pool
    .request()
    .input("user_id", sql.Int, auth.user.user_id)
    .input("role_id", sql.Int, auth.active_role.role_id)
    .input("today", sql.Date, effectiveToday)
    .query(`
      DECLARE @t DATE = ISNULL(@today, CAST(SYSDATETIME() AS DATE));
      SELECT @t AS effective_date, c.role_code, c.scope_type,
             CASE WHEN c.pending_sign IS NULL THEN NULL
                  ELSE signatures.approval_request_count END AS pending_sign,
             CASE WHEN c.pending_sign IS NULL THEN NULL
                  ELSE signatures.approval_request_count END AS pending_sign_approval_requests,
             CASE WHEN c.pending_sign IS NULL THEN NULL
                  ELSE signatures.document_count END AS pending_sign_documents,
             c.overdue_tasks, c.due_soon_tasks,
             CASE WHEN c.need_direction_docs IS NULL THEN NULL
                  ELSE directions.document_count END AS need_direction_docs,
             CASE WHEN c.need_direction_docs IS NULL THEN NULL
                  ELSE directions.document_count END AS need_direction_documents,
             waiting.document_count AS waiting_me,
             c.pending_extensions, c.my_open_tasks, c.unread_notifications
      FROM dbo.fn_today_cards(@user_id, @role_id, @t) c
      OUTER APPLY (
        SELECT COUNT(*) AS approval_request_count,
               COUNT(DISTINCT a.document_id) AS document_count
        FROM dbo.approval_requests a
        JOIN dbo.fn_visible_documents(@user_id, @role_id) vd
          ON vd.document_id = a.document_id
        WHERE a.status = 'PENDING'
          AND a.submitted_by <> @user_id
          AND dbo.fn_has_permission(@user_id, @role_id, 'F08_PENDING_APPROVAL', 'X') = 1
          AND (
            a.approver_id = @user_id
            OR a.approver_id IN (
              SELECT delegation.from_user_id
              FROM dbo.fn_active_delegations(@user_id, SYSDATETIME()) delegation
              WHERE delegation.can_sign = 1
            )
          )
      ) signatures
      OUTER APPLY (
        SELECT COUNT(DISTINCT h.document_id) AS document_count
        FROM dbo.document_handlings h
        JOIN dbo.fn_visible_documents(@user_id, @role_id) vd
          ON vd.document_id = h.document_id
        WHERE h.to_user_id = @user_id
          AND h.handling_type = 'DIRECTION'
          AND h.status = 'PENDING'
      ) directions
      OUTER APPLY (
        SELECT COUNT(DISTINCT wd.document_id) AS document_count
        ${WAITING_DOCUMENTS_SOURCE}
      ) waiting;
    `);

  const row = result.recordset?.[0];
  if (!row) {
    throw new AppError(403, "FORBIDDEN", "Không thể truy cập dashboard.", 50403);
  }

  return {
    effective_date: formatDateOnly(row.effective_date),
    scope: row.scope_type,
    cards: {
      pending_sign: row.pending_sign,
      pending_sign_approval_requests: row.pending_sign_approval_requests,
      pending_sign_documents: row.pending_sign_documents,
      overdue_tasks: row.overdue_tasks,
      due_soon_tasks: row.due_soon_tasks,
      need_direction_docs: row.need_direction_docs,
      need_direction_documents: row.need_direction_documents,
      waiting_me: row.waiting_me,
      pending_extensions: row.pending_extensions,
      my_open_tasks: row.my_open_tasks,
      unread_notifications: row.unread_notifications,
    },
  };
}

async function listPendingSignatures({ auth, page, pageSize }) {
  const pagination = parsePagination(page, pageSize);
  const pool = await getPoolAndCheckPermission(auth, "F08_PENDING_APPROVAL");
  const commonRequest = () =>
    pool
      .request()
      .input("user_id", sql.Int, auth.user.user_id)
      .input("role_id", sql.Int, auth.active_role.role_id);

  const [countResult, listResult] = await Promise.all([
    commonRequest().query(`
      ${PENDING_SIGNATURES_CTE}
      SELECT COUNT(*) AS document_total,
             COALESCE(SUM(approval_request_count), 0) AS approval_request_total
      FROM eligible
      WHERE document_rank = 1;
    `),
    commonRequest()
      .input("offset", sql.Int, pagination.offset)
      .input("page_size", sql.Int, pagination.pageSize)
      .query(`
        ${PENDING_SIGNATURES_CTE}
        SELECT approval_id, document_id,
               COALESCE(symbol, CASE WHEN book_number IS NOT NULL
                 THEN CONCAT(N'Số ', book_number) END, N'Chưa có số') AS reference,
               summary, status, submitted_at, submitted_by_name, approver_name,
               approval_request_count
        FROM eligible
        WHERE document_rank = 1
        ORDER BY submitted_at DESC, approval_id DESC, document_id DESC
        OFFSET @offset ROWS FETCH NEXT @page_size ROWS ONLY;
      `),
  ]);
  const totals = countResult.recordset?.[0] || {};

  return {
    items: listResult.recordset || [],
    meta: {
      page: pagination.page,
      page_size: pagination.pageSize,
      total_rows: Number(totals.document_total || 0),
      approval_request_total: Number(totals.approval_request_total || 0),
    },
  };
}

async function listDirectionDocuments({ auth, page, pageSize }) {
  const pagination = parsePagination(page, pageSize);
  const pool = await getPoolAndCheckPermission(auth, "F04_DASHBOARD_TODAY");
  const commonRequest = () =>
    pool
      .request()
      .input("user_id", sql.Int, auth.user.user_id)
      .input("role_id", sql.Int, auth.active_role.role_id);
  const source = `
    WITH eligible AS (
      SELECT h.handling_id, h.document_id, h.due_date, h.instruction,
             h.created_at, sender.full_name AS from_user_name,
             d.symbol, d.book_number, d.summary, d.status,
             ROW_NUMBER() OVER (
               PARTITION BY h.document_id
               ORDER BY h.created_at DESC, h.handling_id DESC
             ) AS document_rank
      FROM dbo.document_handlings h
      JOIN dbo.documents d ON d.document_id = h.document_id
      JOIN dbo.fn_visible_documents(@user_id, @role_id) vd
        ON vd.document_id = h.document_id
      JOIN dbo.users sender ON sender.user_id = h.from_user_id
      CROSS JOIN dbo.fn_user_context(@user_id, @role_id) ctx
      WHERE ctx.role_level = 'LEADER'
        AND h.to_user_id = @user_id
        AND h.handling_type = 'DIRECTION'
        AND h.status = 'PENDING'
    )
  `;
  const [countResult, listResult] = await Promise.all([
    commonRequest().query(`
      ${source}
      SELECT COUNT(*) AS total_rows FROM eligible WHERE document_rank = 1;
    `),
    commonRequest()
      .input("offset", sql.Int, pagination.offset)
      .input("page_size", sql.Int, pagination.pageSize)
      .query(`
        ${source}
        SELECT handling_id, document_id,
               COALESCE(symbol, CASE WHEN book_number IS NOT NULL
                 THEN CONCAT(N'Số ', book_number) END, N'Chưa có số') AS reference,
               summary, status, due_date, instruction, from_user_name
        FROM eligible
        WHERE document_rank = 1
        ORDER BY CASE WHEN due_date IS NULL THEN 1 ELSE 0 END,
                 due_date ASC, created_at DESC, handling_id DESC, document_id DESC
        OFFSET @offset ROWS FETCH NEXT @page_size ROWS ONLY;
      `),
  ]);

  return {
    items: (listResult.recordset || []).map((row) => ({
      ...row,
      due_date: formatDateOnly(row.due_date),
    })),
    meta: {
      page: pagination.page,
      page_size: pagination.pageSize,
      total_rows: Number(countResult.recordset?.[0]?.total_rows || 0),
    },
  };
}

async function listWaitingDocuments({ auth, page, pageSize }) {
  const pagination = parsePagination(page, pageSize);
  const pool = await getPoolAndCheckPermission(auth, "F07_PENDING_HANDLING");
  const commonRequest = () =>
    pool
      .request()
      .input("user_id", sql.Int, auth.user.user_id)
      .input("role_id", sql.Int, auth.active_role.role_id);
  const [countResult, listResult] = await Promise.all([
    commonRequest().query(`
      SELECT COUNT(DISTINCT wd.document_id) AS total_rows
      ${WAITING_DOCUMENTS_SOURCE};
    `),
    commonRequest()
      .input("offset", sql.Int, pagination.offset)
      .input("page_size", sql.Int, pagination.pageSize)
      .query(`
        SELECT wd.document_id, wd.reason_code,
               CASE wd.reason_code
                 WHEN 'HANDLE_MAIN' THEN N'Xử lý chính'
                 WHEN 'HANDLE_COORDINATE' THEN N'Phối hợp'
                 WHEN 'DRAFT_RETURNED' THEN N'Dự thảo bị trả lại'
                 WHEN 'TO_REGISTER' THEN N'Chưa vào sổ'
               END AS reason,
               COALESCE(d.symbol, CASE WHEN d.book_number IS NOT NULL
                 THEN CONCAT(N'Số ', d.book_number) END, N'Chưa có số') AS reference,
               d.summary, d.status, wd.due_date, wd.instruction,
               d.security_level, sender.full_name AS from_user_name,
               returned_by.full_name AS returned_by_name,
               returned.decision_note AS reason_detail
        ${WAITING_DOCUMENTS_SOURCE}
        LEFT JOIN dbo.document_handlings handling
          ON handling.handling_id = wd.handling_id
        LEFT JOIN dbo.users sender ON sender.user_id = handling.from_user_id
        OUTER APPLY (
          SELECT TOP (1) approval.decided_by, approval.decision_note
          FROM dbo.approval_requests approval
          WHERE approval.document_id = wd.document_id
            AND approval.status = 'RETURNED'
          ORDER BY approval.decided_at DESC, approval.approval_id DESC
        ) returned
        LEFT JOIN dbo.users returned_by ON returned_by.user_id = returned.decided_by
        ORDER BY CASE WHEN wd.due_date IS NULL THEN 1 ELSE 0 END,
                 wd.due_date ASC, wd.document_id ASC
        OFFSET @offset ROWS FETCH NEXT @page_size ROWS ONLY;
      `),
  ]);
  return {
    items: (listResult.recordset || []).map((row) => ({
      ...row,
      due_date: formatDateOnly(row.due_date),
    })),
    meta: {
      page: pagination.page,
      page_size: pagination.pageSize,
      total_rows: Number(countResult.recordset?.[0]?.total_rows || 0),
    },
  };
}

async function getDocumentDetail({ auth, documentId, ip = null }) {
  const parsedId = parseId(documentId, "Mã văn bản");
  const pool = await getPoolAndCheckPermission(auth, "F10_DOCUMENT_SEARCH");
  const result = await pool
    .request()
    .input("user_id", sql.Int, auth.user.user_id)
    .input("role_id", sql.Int, auth.active_role.role_id)
    .input("document_id", sql.Int, parsedId)
    .query(`
      SELECT d.document_id, d.direction, d.book_number, d.symbol,
             COALESCE(d.symbol, CASE WHEN d.book_number IS NOT NULL
               THEN CONCAT(N'Số ', d.book_number) END, N'Chưa có số') AS reference,
             d.summary, d.status, d.due_date, d.issued_date, d.received_at,
             d.issued_at, d.security_level, d.urgency, d.current_version_no,
             f.name AS field_name, dt.name AS document_type_name,
             org.name AS issuing_org_name, creator.full_name AS created_by_name,
             signer.full_name AS signed_by_name, issuer.full_name AS issued_by_name,
             vd.can_download
      FROM dbo.documents d
      JOIN dbo.fn_visible_documents(@user_id, @role_id) vd
        ON vd.document_id = d.document_id
      JOIN dbo.fields f ON f.field_id = d.field_id
      JOIN dbo.document_types dt ON dt.doc_type_id = d.doc_type_id
      LEFT JOIN dbo.organizations org ON org.org_id = d.issuing_org_id
      JOIN dbo.users creator ON creator.user_id = d.created_by
      LEFT JOIN dbo.users signer ON signer.user_id = d.signed_by
      LEFT JOIN dbo.users issuer ON issuer.user_id = d.issued_by
      WHERE d.document_id = @document_id;
    `);
  const document = result.recordset?.[0];
  if (!document) {
    const exists = await pool
      .request()
      .input("document_id", sql.Int, parsedId)
      .query("SELECT document_id FROM dbo.documents WHERE document_id = @document_id");
    if (!exists.recordset?.[0]) {
      throw new AppError(404, "NOT_FOUND", "Không tìm thấy văn bản.", 50404);
    }
    throw new AppError(
      403,
      "FORBIDDEN",
      "Bạn không có quyền xem chi tiết văn bản này.",
      50403,
    );
  }

  // Task 2.1.5: successful document views are recorded with the session identity.
  await pool.request()
    .input("user_id", sql.Int, auth.user.user_id)
    .input("role_id", sql.Int, auth.active_role.role_id)
    .input("document_id", sql.Int, parsedId)
    .input("ip_address", sql.VarChar(45), ip)
    .query(`EXEC dbo.sp_write_audit @user_id=@user_id, @role_id=@role_id,
      @action='VIEW', @entity_type='DOCUMENT', @entity_id=@document_id,
      @ip_address=@ip_address`);

  const { can_download: canDownload, ...documentData } = document;
  let attachments = [];
  if (canDownload) {
    const attachmentResult = await pool
      .request()
      .input("user_id", sql.Int, auth.user.user_id)
      .input("role_id", sql.Int, auth.active_role.role_id)
      .input("document_id", sql.Int, parsedId)
      .query(`
        SELECT a.attachment_id, a.original_name, a.mime_type, a.file_ext,
               a.size_bytes, a.uploaded_at, uploader.full_name AS uploaded_by_name,
               version.version_no
        FROM dbo.attachments a
        JOIN dbo.fn_visible_documents(@user_id, @role_id) vd
          ON vd.document_id = a.document_id AND vd.can_download = 1
        JOIN dbo.users uploader ON uploader.user_id = a.uploaded_by
        LEFT JOIN dbo.document_versions version ON version.version_id = a.version_id
        WHERE a.document_id = @document_id AND a.is_deleted = 0
        ORDER BY a.uploaded_at DESC, a.attachment_id DESC;
      `);
    attachments = attachmentResult.recordset || [];
  }

  return {
    ...documentData,
    due_date: formatDateOnly(document.due_date),
    issued_date: formatDateOnly(document.issued_date),
    attachments,
  };
}

function getNotificationFilter(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }
  badRequest("Bộ lọc is_read chỉ nhận true hoặc false.");
}

const NOTIFICATION_TARGET_JOINS = `
  LEFT JOIN dbo.approval_requests approval
    ON n.entity_type = 'APPROVAL' AND approval.approval_id = n.entity_id
  LEFT JOIN dbo.extension_requests extension
    ON n.entity_type = 'EXTENSION' AND extension.request_id = n.entity_id
  OUTER APPLY (
    SELECT CASE WHEN n.entity_type = 'DOCUMENT' THEN n.entity_id
                WHEN n.entity_type = 'APPROVAL' THEN approval.document_id
           END AS document_id,
           CASE WHEN n.entity_type = 'TASK' THEN n.entity_id
                WHEN n.entity_type = 'EXTENSION' THEN extension.task_id
           END AS task_id
  ) target
  LEFT JOIN dbo.fn_visible_documents(@user_id, @role_id) visible_document
    ON visible_document.document_id = target.document_id
  LEFT JOIN dbo.fn_visible_tasks(
    @user_id, @role_id, CAST(SYSDATETIME() AS DATE)
  ) visible_task ON visible_task.task_id = target.task_id
`;

async function listNotifications({ auth, page, pageSize, isRead }) {
  const pagination = parsePagination(page, pageSize);
  const readFilter = getNotificationFilter(isRead);
  const pool = await getPoolAndCheckPermission(auth, "F05_NOTIFICATIONS");
  const baseRequest = () =>
    pool
      .request()
      .input("user_id", sql.Int, auth.user.user_id)
      .input("role_id", sql.Int, auth.active_role.role_id)
      .input("is_read", sql.Bit, readFilter);
  const [countResult, unreadResult, listResult] = await Promise.all([
    baseRequest().query(`
      SELECT COUNT(*) AS total_rows
      FROM dbo.notifications n
      WHERE n.recipient_id = @user_id
        AND (@is_read IS NULL OR n.is_read = @is_read);
    `),
    pool
      .request()
      .input("user_id", sql.Int, auth.user.user_id)
      .query(`
        SELECT COUNT(*) AS unread_total
        FROM dbo.notifications
        WHERE recipient_id = @user_id AND is_read = 0;
      `),
    baseRequest()
      .input("offset", sql.Int, pagination.offset)
      .input("page_size", sql.Int, pagination.pageSize)
      .query(`
        WITH recipient_notifications AS (
          SELECT notification_id, recipient_id, notif_type, title, message,
                 entity_type, entity_id, is_read, read_at, created_at
          FROM dbo.notifications
          WHERE recipient_id = @user_id
            AND (@is_read IS NULL OR is_read = @is_read)
        )
        SELECT CONVERT(VARCHAR(20), n.notification_id) AS notification_id,
               n.notif_type, n.title, n.message, n.entity_type, n.entity_id,
               n.is_read, n.read_at, n.created_at,
               CASE
                 WHEN target.document_id IS NOT NULL
                      AND visible_document.document_id IS NOT NULL
                   THEN CONCAT('/api/documents/', target.document_id)
                 WHEN target.task_id IS NOT NULL
                      AND visible_task.task_id IS NOT NULL
                   THEN CONCAT('/api/tasks/', target.task_id)
                 ELSE NULL
               END AS navigation_target
        FROM recipient_notifications n
        ${NOTIFICATION_TARGET_JOINS}
        ORDER BY n.created_at DESC, n.notification_id DESC
        OFFSET @offset ROWS FETCH NEXT @page_size ROWS ONLY;
      `),
  ]);

  return {
    items: listResult.recordset || [],
    unread_total: Number(unreadResult.recordset?.[0]?.unread_total || 0),
    meta: {
      page: pagination.page,
      page_size: pagination.pageSize,
      total_rows: Number(countResult.recordset?.[0]?.total_rows || 0),
    },
  };
}

async function markNotificationRead({ auth, notificationId }) {
  const parsedId = parseNotificationId(notificationId);
  const pool = await getPoolAndCheckPermission(auth, "F05_NOTIFICATIONS");
  const result = await pool
    .request()
    .input("notification_id", sql.BigInt, parsedId)
    .input("user_id", sql.Int, auth.user.user_id)
    .query(`
      UPDATE dbo.notifications
      SET is_read = 1, read_at = SYSDATETIME()
      WHERE notification_id = @notification_id
        AND recipient_id = @user_id
        AND is_read = 0;

      SELECT CONVERT(VARCHAR(20), notification_id) AS notification_id,
             is_read, read_at
      FROM dbo.notifications
      WHERE notification_id = @notification_id AND recipient_id = @user_id;
    `);
  const row = result.recordset?.[0];
  if (!row) {
    throw new AppError(
      404,
      "NOT_FOUND",
      "Không tìm thấy thông báo.",
      50404,
    );
  }
  return row;
}

async function markAllNotificationsRead({ auth }) {
  const pool = await getPoolAndCheckPermission(auth, "F05_NOTIFICATIONS");
  const result = await pool
    .request()
    .input("user_id", sql.Int, auth.user.user_id)
    .query(`
      UPDATE dbo.notifications
      SET is_read = 1, read_at = SYSDATETIME()
      WHERE recipient_id = @user_id AND is_read = 0;

      DECLARE @updated_count INT = @@ROWCOUNT;
      SELECT @updated_count AS updated_count,
             (SELECT COUNT(*) FROM dbo.notifications
              WHERE recipient_id = @user_id AND is_read = 0) AS unread_total;
    `);
  const row = result.recordset?.[0] || {};
  return {
    updated_count: Number(row.updated_count || 0),
    unread_total: Number(row.unread_total || 0),
  };
}

module.exports = {
  getTodayCards,
  listPendingSignatures,
  listDirectionDocuments,
  listWaitingDocuments,
  getDocumentDetail,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
};
