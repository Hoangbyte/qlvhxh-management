const { getPool, sql } = require("../config/db");
const { AppError } = require("../utils/apiResponse");
const {
  buildPaging,
  bufferToHex,
  fetchAuditTrail,
  formatDateOnly,
  hexToBuffer,
  normalizeOptionalText,
  parseIsoDate,
  parsePositiveInt,
} = require("../utils/workflowHelpers");

const VALID_EXTENSION_SCOPES = new Set(["queue", "mine"]);
const VALID_EXTENSION_STATUSES = new Set([
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
  "ALL",
]);
const VALID_EXTENSION_DECISIONS = new Set(["APPROVE", "REJECT"]);

function mapExtensionRow(row) {
  const extWorkingDays =
    row.extension_working_days === null ||
    row.extension_working_days === undefined
      ? null
      : Number(row.extension_working_days);

  return {
    request_id: row.request_id,
    task_id: row.task_id,
    task_code: row.task_code,
    task_title: row.task_title,
    field_id: row.field_id,
    field_name: row.field_name,
    task_status: row.task_status,
    progress_percent: Number(row.progress_percent),
    task_current_due_date: formatDateOnly(row.task_current_due_date),
    requested_by: row.requested_by,
    requested_by_name: row.requested_by_name,
    assigned_by: row.assigned_by,
    assigned_by_name: row.assigned_by_name,
    old_due_date: formatDateOnly(row.old_due_date),
    proposed_due_date: formatDateOnly(row.proposed_due_date),
    extension_calendar_days: Number(row.extension_calendar_days),
    extension_working_days: extWorkingDays,
    calendar_covered: extWorkingDays !== null,
    reason: row.reason,
    status: row.status,
    decided_by: row.decided_by ?? null,
    decided_by_name: row.decided_by_name ?? null,
    decided_at: row.decided_at ?? null,
    decision_note: row.decision_note ?? null,
    via_delegation_id: row.via_delegation_id ?? null,
    created_at: row.created_at,
    row_ver: bufferToHex(row.row_ver),
  };
}

async function listExtensions({
  userId,
  roleId,
  roleCode,
  roleLevel,
  scope,
  status,
  fieldId,
  page = 1,
  pageSize = 20,
}) {
  const effectiveScope =
    typeof scope === "string" && scope.trim().length > 0
      ? scope.trim().toLowerCase()
      : roleLevel === "LEADER"
        ? "queue"
        : "mine";

  if (!VALID_EXTENSION_SCOPES.has(effectiveScope)) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Phạm vi danh sách gia hạn (scope) không hợp lệ (queue hoặc mine).",
      50400,
    );
  }

  const effectiveStatus =
    typeof status === "string" && status.trim().length > 0
      ? status.trim().toUpperCase()
      : effectiveScope === "queue"
        ? "PENDING"
        : "ALL";

  if (!VALID_EXTENSION_STATUSES.has(effectiveStatus)) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Trạng thái đề xuất gia hạn không hợp lệ.",
      50400,
    );
  }

  const parsedFieldId = parsePositiveInt(fieldId, "Mã lĩnh vực");
  const { page: parsedPage, pageSize: clampedPageSize, offset } = buildPaging(
    page,
    pageSize,
  );
  const statusFilter = effectiveStatus === "ALL" ? null : effectiveStatus;
  const isQueue = effectiveScope === "queue" ? 1 : 0;

  const pool = await getPool();

  if (isQueue === 1) {
    const perm = await pool
      .request()
      .input("user_id", sql.Int, userId)
      .input("role_id", sql.Int, roleId)
      .query(`
        SELECT dbo.fn_has_permission(@user_id, @role_id, 'F19_EXTENSION_DECIDE', 'D') AS allowed
      `);

    if (!perm.recordset?.[0]?.allowed) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "Vai trò hiện tại không có quyền xem hàng chờ duyệt gia hạn.",
        50403,
      );
    }
  }

  const [summaryResult, listResult] = await Promise.all([
    pool
      .request()
      .input("user_id", sql.Int, userId)
      .input("role_code", sql.VarChar(20), roleCode)
      .input("is_queue", sql.Bit, isQueue)
      .query(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN e.status = 'PENDING' THEN 1 ELSE 0 END) AS pending,
          SUM(CASE WHEN e.status = 'APPROVED' THEN 1 ELSE 0 END) AS approved,
          SUM(CASE WHEN e.status = 'REJECTED' THEN 1 ELSE 0 END) AS rejected,
          SUM(CASE WHEN e.status = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelled
        FROM dbo.extension_requests e
        JOIN dbo.tasks t ON t.task_id = e.task_id
        WHERE (
          (@is_queue = 1 AND (@role_code IN ('TP', 'PTP') OR t.assigned_by = @user_id))
          OR (@is_queue = 0 AND e.requested_by = @user_id)
        );
      `),
    pool
      .request()
      .input("user_id", sql.Int, userId)
      .input("role_code", sql.VarChar(20), roleCode)
      .input("is_queue", sql.Bit, isQueue)
      .input("status_filter", sql.VarChar(10), statusFilter)
      .input("field_id", sql.Int, parsedFieldId)
      .input("offset", sql.Int, offset)
      .input("page_size", sql.Int, clampedPageSize)
      .query(`
        SELECT
          e.request_id,
          e.task_id,
          t.task_code,
          t.title AS task_title,
          t.field_id,
          f.name AS field_name,
          t.status AS task_status,
          t.progress_percent,
          t.due_date AS task_current_due_date,
          e.requested_by,
          ur.full_name AS requested_by_name,
          t.assigned_by,
          ua.full_name AS assigned_by_name,
          e.old_due_date,
          e.proposed_due_date,
          DATEDIFF(DAY, e.old_due_date, e.proposed_due_date) AS extension_calendar_days,
          dbo.fn_working_days_between(e.old_due_date, e.proposed_due_date) AS extension_working_days,
          e.reason,
          e.status,
          e.decided_by,
          ud.full_name AS decided_by_name,
          e.decided_at,
          e.decision_note,
          e.via_delegation_id,
          e.created_at,
          e.row_ver,
          COUNT(*) OVER () AS total_rows
        FROM dbo.extension_requests e
        JOIN dbo.tasks t ON t.task_id = e.task_id
        JOIN dbo.fields f ON f.field_id = t.field_id
        JOIN dbo.users ur ON ur.user_id = e.requested_by
        JOIN dbo.users ua ON ua.user_id = t.assigned_by
        LEFT JOIN dbo.users ud ON ud.user_id = e.decided_by
        WHERE (
            (@is_queue = 1 AND (@role_code IN ('TP', 'PTP') OR t.assigned_by = @user_id))
            OR (@is_queue = 0 AND e.requested_by = @user_id)
          )
          AND (@status_filter IS NULL OR e.status = @status_filter)
          AND (@field_id IS NULL OR t.field_id = @field_id)
        ORDER BY
          CASE e.status WHEN 'PENDING' THEN 0 ELSE 1 END ASC,
          e.created_at ASC,
          e.request_id ASC
        OFFSET @offset ROWS FETCH NEXT @page_size ROWS ONLY;
      `),
  ]);

  const rows = listResult.recordset || [];
  const totalRows = rows.length > 0 ? Number(rows[0].total_rows) : 0;
  const s = summaryResult.recordset?.[0] || {};

  return {
    items: rows.map(mapExtensionRow),
    summary: {
      total: Number(s.total || 0),
      pending: Number(s.pending || 0),
      approved: Number(s.approved || 0),
      rejected: Number(s.rejected || 0),
      cancelled: Number(s.cancelled || 0),
    },
    meta: {
      page: parsedPage,
      page_size: clampedPageSize,
      total_rows: totalRows,
    },
  };
}

async function getExtensionDetail({ userId, roleId, roleCode, requestId, today }) {
  const parsedRequestId = parsePositiveInt(requestId, "Mã đề xuất gia hạn");
  if (!parsedRequestId) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Mã đề xuất gia hạn không hợp lệ.",
      50400,
    );
  }
  const effectiveToday = parseIsoDate(today, "Ngày mốc (today)");

  const pool = await getPool();
  const detailResult = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("request_id", sql.Int, parsedRequestId)
    .input("today", sql.Date, effectiveToday)
    .query(`
      DECLARE @t DATE = ISNULL(@today, CAST(SYSDATETIME() AS DATE));
      SELECT
        e.request_id,
        e.task_id,
        t.task_code,
        t.title AS task_title,
        t.field_id,
        f.name AS field_name,
        t.status AS task_status,
        t.progress_percent,
        t.due_date AS task_current_due_date,
        td.deadline_state AS task_deadline_state,
        td.working_days_left AS task_working_days_left,
        e.requested_by,
        ur.full_name AS requested_by_name,
        t.assigned_by,
        ua.full_name AS assigned_by_name,
        e.old_due_date,
        e.proposed_due_date,
        DATEDIFF(DAY, e.old_due_date, e.proposed_due_date) AS extension_calendar_days,
        dbo.fn_working_days_between(e.old_due_date, e.proposed_due_date) AS extension_working_days,
        e.reason,
        e.status,
        e.decided_by,
        ud.full_name AS decided_by_name,
        e.decided_at,
        e.decision_note,
        e.via_delegation_id,
        e.created_at,
        e.row_ver,
        dbo.fn_has_permission(@user_id, @role_id, 'F19_EXTENSION_DECIDE', 'D') AS can_decide_ext
      FROM dbo.extension_requests e
      JOIN dbo.tasks t ON t.task_id = e.task_id
      JOIN dbo.fields f ON f.field_id = t.field_id
      JOIN dbo.users ur ON ur.user_id = e.requested_by
      JOIN dbo.users ua ON ua.user_id = t.assigned_by
      LEFT JOIN dbo.users ud ON ud.user_id = e.decided_by
      LEFT JOIN dbo.fn_task_deadline(@t) td ON td.task_id = t.task_id
      WHERE e.request_id = @request_id;
    `);

  const row = detailResult.recordset?.[0];
  if (!row) {
    throw new AppError(
      404,
      "NOT_FOUND",
      "Không tìm thấy đề xuất gia hạn.",
      50404,
    );
  }

  const isRequesterOrDecider =
    row.requested_by === userId || row.decided_by === userId;
  const isAuthorizedLeader =
    Boolean(row.can_decide_ext) &&
    (roleCode !== "PCT" || row.assigned_by === userId);

  if (!isRequesterOrDecider && !isAuthorizedLeader) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Bạn không có quyền xem đề xuất gia hạn này.",
      50403,
    );
  }

  const [historyResult, auditTrail] = await Promise.all([
    pool
      .request()
      .input("task_id", sql.Int, row.task_id)
      .query(`
        SELECT e.request_id, e.requested_by, ur.full_name AS requested_by_name,
               e.old_due_date, e.proposed_due_date, e.reason, e.status,
               e.decided_by, ud.full_name AS decided_by_name, e.decided_at,
               e.decision_note, e.via_delegation_id, e.created_at
        FROM dbo.extension_requests e
        JOIN dbo.users ur ON ur.user_id = e.requested_by
        LEFT JOIN dbo.users ud ON ud.user_id = e.decided_by
        WHERE e.task_id = @task_id
        ORDER BY e.created_at ASC, e.request_id ASC
      `),
    fetchAuditTrail(pool, {
      userId,
      roleId,
      entityType: "TASK",
      entityId: row.task_id,
    }),
  ]);

  return {
    ...mapExtensionRow(row),
    task_deadline_state: row.task_deadline_state ?? null,
    task_working_days_left:
      row.task_working_days_left === null ||
      row.task_working_days_left === undefined
        ? null
        : Number(row.task_working_days_left),
    extension_history: (historyResult.recordset || []).map((item) => ({
      ...item,
      old_due_date: formatDateOnly(item.old_due_date),
      proposed_due_date: formatDateOnly(item.proposed_due_date),
    })),
    audit_trail: auditTrail,
  };
}

async function createExtensionRequest({
  userId,
  roleId,
  roleCode,
  taskId,
  proposedDueDate,
  reason,
  today,
}) {
  const parsedTaskId = parsePositiveInt(taskId, "Mã nhiệm vụ");
  if (!parsedTaskId) {
    throw new AppError(400, "BAD_REQUEST", "Mã nhiệm vụ không hợp lệ.", 50400);
  }

  const parsedProposedDate = parseIsoDate(
    proposedDueDate,
    "Hạn đề xuất (proposed_due_date)",
  );
  if (!parsedProposedDate) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Vui lòng chọn hạn đề xuất mới (YYYY-MM-DD).",
      50400,
    );
  }

  const cleanReason = normalizeOptionalText(reason, 1000);
  if (!cleanReason) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Phải nhập lý do xin gia hạn.",
      50400,
    );
  }

  const pool = await getPool();
  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("task_id", sql.Int, parsedTaskId)
    .input("proposed_date", sql.Date, parsedProposedDate)
    .input("reason", sql.NVarChar(1000), cleanReason)
    .query(`
      DECLARE @request_id INT;
      EXEC dbo.sp_request_extension
        @user_id = @user_id,
        @role_id = @role_id,
        @task_id = @task_id,
        @proposed_date = @proposed_date,
        @reason = @reason,
        @request_id = @request_id OUTPUT;
      SELECT @request_id AS request_id;
    `);

  const requestId = result.recordset?.[0]?.request_id;
  return getExtensionDetail({
    userId,
    roleId,
    roleCode,
    requestId,
    today,
  });
}

async function decideExtension({
  userId,
  roleId,
  roleCode,
  requestId,
  decision,
  note,
  rowVer,
  today,
}) {
  const parsedRequestId = parsePositiveInt(requestId, "Mã đề xuất gia hạn");
  if (!parsedRequestId) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Mã đề xuất gia hạn không hợp lệ.",
      50400,
    );
  }

  if (typeof decision !== "string" || decision.trim().length === 0) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Vui lòng chọn quyết định (APPROVE hoặc REJECT).",
      50400,
    );
  }

  const normalizedDecision = decision.trim().toUpperCase();
  if (!VALID_EXTENSION_DECISIONS.has(normalizedDecision)) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Quyết định gia hạn không hợp lệ (chỉ APPROVE hoặc REJECT).",
      50400,
    );
  }

  const cleanNote = normalizeOptionalText(note, 1000);
  if (normalizedDecision === "REJECT" && !cleanNote) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Từ chối gia hạn bắt buộc nhập lý do.",
      50400,
    );
  }

  const rowVerBuffer = hexToBuffer(rowVer);
  const pool = await getPool();

  await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("role_code", sql.VarChar(20), roleCode)
    .input("request_id", sql.Int, parsedRequestId)
    .input("decision", sql.VarChar(10), normalizedDecision)
    .input("note", sql.NVarChar(1000), cleanNote)
    .input("row_ver", sql.VarBinary(8), rowVerBuffer)
    .query(`
      SET XACT_ABORT ON;
      IF dbo.fn_has_permission(@user_id, @role_id, 'F19_EXTENSION_DECIDE', 'D') = 0
        THROW 50403, N'Vai trò hiện tại không có quyền duyệt gia hạn.', 1;

      BEGIN TRY
        BEGIN TRAN;
        DECLARE @task_id INT, @assigner INT, @task_status VARCHAR(12),
                @ext_status VARCHAR(10), @cur_ver BINARY(8);

        SELECT
          @task_id = e.task_id,
          @assigner = t.assigned_by,
          @task_status = t.status,
          @ext_status = e.status,
          @cur_ver = e.row_ver
        FROM dbo.extension_requests e WITH (UPDLOCK, ROWLOCK)
        JOIN dbo.tasks t ON t.task_id = e.task_id
        WHERE e.request_id = @request_id;

        IF @task_id IS NULL
          THROW 50404, N'Không tìm thấy đề xuất gia hạn.', 1;
        IF @role_code = 'PCT' AND @assigner <> @user_id
          THROW 50403, N'Phó Chủ tịch chỉ duyệt gia hạn nhiệm vụ do mình giao.', 1;
        IF @task_status IN ('DONE', 'CANCELLED')
          THROW 50409, N'Nhiệm vụ đã kết thúc, không xét gia hạn.', 1;
        IF @ext_status <> 'PENDING'
          THROW 50409, N'Đề xuất không tồn tại hoặc đã được quyết định.', 1;
        IF @row_ver IS NOT NULL AND @row_ver <> @cur_ver
          THROW 50409, N'Đề xuất gia hạn vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;

        EXEC dbo.sp_decide_extension
          @user_id = @user_id,
          @role_id = @role_id,
          @request_id = @request_id,
          @decision = @decision,
          @note = @note;

        COMMIT;
      END TRY
      BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
      END CATCH;
    `);

  return getExtensionDetail({
    userId,
    roleId,
    roleCode,
    requestId: parsedRequestId,
    today,
  });
}

module.exports = {
  listExtensions,
  getExtensionDetail,
  createExtensionRequest,
  decideExtension,
};
