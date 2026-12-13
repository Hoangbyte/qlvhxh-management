const { getPool, sql } = require("../config/db");
const { AppError } = require("../utils/apiResponse");
const {
  buildPaging,
  bufferToHex,
  computeDeadlineMeta,
  fetchAuditTrail,
  fetchDueSoonDays,
  formatDateOnly,
  hexToBuffer,
  normalizeOptionalText,
  parseIsoDate,
  parsePositiveInt,
} = require("../utils/workflowHelpers");

const VALID_APPROVAL_STATUSES = new Set([
  "PENDING",
  "APPROVED",
  "RETURNED",
  "FORWARDED",
  "CANCELLED",
  "ALL",
]);
const VALID_APPROVAL_DECISIONS = new Set(["APPROVE", "RETURN", "FORWARD"]);
const VALID_URGENCY_LEVELS = new Set([
  "NORMAL",
  "URGENT",
  "TOP_URGENT",
  "EXPRESS",
]);

const CLOSED_APPROVAL_LABELS = {
  APPROVED: "Đã phê duyệt",
  RETURNED: "Đã trả lại",
  FORWARDED: "Đã chuyển tiếp",
  CANCELLED: "Đã hủy",
};

async function assertViewApprovalPermission(pool, userId, roleId) {
  const perm = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .query(`
      SELECT dbo.fn_has_permission(@user_id, @role_id, 'F08_PENDING_APPROVAL', 'X') AS allowed
    `);

  if (!perm.recordset?.[0]?.allowed) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Vai trò hiện tại không có quyền xem hồ sơ chờ ký / duyệt.",
      50403,
    );
  }
}

function mapApprovalRow(row, dueSoonDays, todayStr) {
  const isClosed = row.status !== "PENDING";
  const deadlineMeta = computeDeadlineMeta({
    dueDate: row.due_date,
    workingDaysLeft: row.working_days_left,
    dueSoonDays,
    isClosed,
    closedLabel: CLOSED_APPROVAL_LABELS[row.status] || "Đã xử lý",
    isPastDue: row.is_past_due,
    today: todayStr,
  });

  const isViaDelegation =
    row.status === "PENDING"
      ? Boolean(row.active_delegation_id && row.approver_id !== row.viewer_user_id)
      : Boolean(row.via_delegation_id);

  return {
    approval_id: row.approval_id,
    document_id: row.document_id,
    version_id: row.version_id,
    version_no: row.version_no,
    version_change_note: row.version_change_note ?? null,
    step_no: row.step_no,
    status: row.status,
    row_ver: bufferToHex(row.row_ver),
    submitter: {
      user_id: row.submitted_by,
      full_name: row.submitter_name,
      position_title: row.submitter_position ?? null,
      submitted_at: row.submitted_at,
    },
    creator: {
      user_id: row.created_by,
      full_name: row.creator_name,
    },
    approver: {
      user_id: row.approver_id,
      full_name: row.approver_name,
      is_via_delegation: isViaDelegation,
      active_delegation_id: row.active_delegation_id ?? null,
    },
    document: {
      document_id: row.document_id,
      doc_type_id: row.doc_type_id,
      doc_type_name: row.doc_type_name,
      summary: row.summary,
      field_id: row.field_id,
      field_name: row.field_name,
      urgency: row.urgency,
      security_level: row.security_level,
      status: row.doc_status,
      can_download: Boolean(row.can_download),
    },
    ...deadlineMeta,
    decision: {
      decided_by: row.decided_by ?? null,
      decided_by_name: row.decided_by_name ?? null,
      decided_at: row.decided_at ?? null,
      decision_note: row.decision_note ?? null,
      via_delegation_id: row.via_delegation_id ?? null,
    },
  };
}

async function listApprovals({
  userId,
  roleId,
  onlyAssigned = false,
  status = "PENDING",
  fieldId,
  urgency,
  keyword,
  today,
  page = 1,
  pageSize = 20,
}) {
  const normalizedStatus =
    typeof status === "string" && status.trim().length > 0
      ? status.trim().toUpperCase()
      : "PENDING";

  if (!VALID_APPROVAL_STATUSES.has(normalizedStatus)) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Trạng thái hồ sơ chờ ký không hợp lệ.",
      50400,
    );
  }

  const normalizedUrgency =
    typeof urgency === "string" && urgency.trim().length > 0
      ? urgency.trim().toUpperCase()
      : null;

  if (
    normalizedUrgency !== null &&
    !VALID_URGENCY_LEVELS.has(normalizedUrgency)
  ) {
    throw new AppError(400, "BAD_REQUEST", "Độ khẩn không hợp lệ.", 50400);
  }

  const parsedFieldId = parsePositiveInt(fieldId, "Mã lĩnh vực");
  const effectiveToday = parseIsoDate(today, "Ngày mốc (today)");
  const { page: parsedPage, pageSize: clampedPageSize, offset } = buildPaging(
    page,
    pageSize,
  );
  const trimmedKeyword = normalizeOptionalText(keyword, 200);
  const statusFilter = normalizedStatus === "ALL" ? null : normalizedStatus;

  const pool = await getPool();
  await assertViewApprovalPermission(pool, userId, roleId);

  const [dueSoonDays, summaryResult, listResult] = await Promise.all([
    fetchDueSoonDays(pool),
    pool
      .request()
      .input("user_id", sql.Int, userId)
      .input("role_id", sql.Int, roleId)
      .input("only_assigned", sql.Bit, onlyAssigned)
      .input("today", sql.Date, effectiveToday)
      .query(`
        DECLARE @t DATE = ISNULL(@today, CAST(SYSDATETIME() AS DATE));
        DECLARE @due_soon INT = ISNULL(dbo.fn_setting_int('DUE_SOON_WORKING_DAYS'), 2);
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN a.status = 'PENDING' THEN 1 ELSE 0 END) AS pending,
          SUM(CASE WHEN a.status = 'PENDING' AND a.approver_id <> @user_id AND del.delegation_id IS NOT NULL THEN 1 ELSE 0 END) AS via_delegation,
          SUM(CASE WHEN a.status = 'PENDING' AND d.due_date IS NOT NULL AND d.due_date < @t THEN 1 ELSE 0 END) AS overdue,
          SUM(CASE WHEN a.status = 'PENDING'
                    AND d.due_date IS NOT NULL
                    AND d.due_date >= @t
                    AND dbo.fn_working_days_between(@t, d.due_date) <= @due_soon
                   THEN 1 ELSE 0 END) AS due_soon,
          SUM(CASE WHEN a.status = 'PENDING' AND d.urgency IN ('URGENT', 'TOP_URGENT', 'EXPRESS') THEN 1 ELSE 0 END) AS urgent
        FROM dbo.approval_requests a
        JOIN dbo.documents d ON d.document_id = a.document_id
        LEFT JOIN dbo.fn_visible_documents(@user_id, @role_id) vd ON vd.document_id = d.document_id
        OUTER APPLY (
          SELECT TOP (1) dl.delegation_id
          FROM dbo.fn_active_delegations(@user_id, SYSDATETIME()) dl
          WHERE dl.from_user_id = a.approver_id AND dl.can_sign = 1
        ) del
        WHERE (
            a.approver_id = @user_id
            OR del.delegation_id IS NOT NULL
            OR (a.status <> 'PENDING' AND a.decided_by = @user_id)
          )
          AND (a.status <> 'PENDING' OR (a.submitted_by <> @user_id AND d.created_by <> @user_id))
          AND (@only_assigned = 0 OR a.approver_id = @user_id)
          AND (vd.document_id IS NOT NULL OR (a.status <> 'PENDING' AND a.decided_by = @user_id));
      `),
    pool
      .request()
      .input("user_id", sql.Int, userId)
      .input("role_id", sql.Int, roleId)
      .input("only_assigned", sql.Bit, onlyAssigned)
      .input("today", sql.Date, effectiveToday)
      .input("status_filter", sql.VarChar(10), statusFilter)
      .input("field_id", sql.Int, parsedFieldId)
      .input("urgency", sql.VarChar(10), normalizedUrgency)
      .input("keyword", sql.NVarChar(200), trimmedKeyword)
      .input("offset", sql.Int, offset)
      .input("page_size", sql.Int, clampedPageSize)
      .query(`
        DECLARE @t DATE = ISNULL(@today, CAST(SYSDATETIME() AS DATE));
        SELECT
          @user_id AS viewer_user_id,
          a.approval_id,
          a.document_id,
          a.version_id,
          dv.version_no,
          dv.change_note AS version_change_note,
          a.step_no,
          a.submitted_by,
          us.full_name AS submitter_name,
          us.position_title AS submitter_position,
          a.submitted_at,
          d.created_by,
          uc.full_name AS creator_name,
          a.approver_id,
          ua.full_name AS approver_name,
          del.delegation_id AS active_delegation_id,
          a.status,
          a.decided_by,
          ud.full_name AS decided_by_name,
          a.decided_at,
          a.decision_note,
          a.via_delegation_id,
          a.row_ver,
          d.doc_type_id,
          dt.name AS doc_type_name,
          d.summary,
          d.field_id,
          f.name AS field_name,
          d.urgency,
          d.security_level,
          d.status AS doc_status,
          d.due_date,
          dbo.fn_working_days_between(@t, d.due_date) AS working_days_left,
          CASE WHEN d.due_date IS NOT NULL AND d.due_date < @t THEN 1 ELSE 0 END AS is_past_due,
          ISNULL(vd.can_download, CAST(0 AS BIT)) AS can_download,
          @t AS eval_today,
          COUNT(*) OVER () AS total_rows
        FROM dbo.approval_requests a
        JOIN dbo.documents d ON d.document_id = a.document_id
        JOIN dbo.document_versions dv ON dv.version_id = a.version_id
        JOIN dbo.document_types dt ON dt.doc_type_id = d.doc_type_id
        JOIN dbo.fields f ON f.field_id = d.field_id
        JOIN dbo.users us ON us.user_id = a.submitted_by
        JOIN dbo.users uc ON uc.user_id = d.created_by
        JOIN dbo.users ua ON ua.user_id = a.approver_id
        LEFT JOIN dbo.users ud ON ud.user_id = a.decided_by
        LEFT JOIN dbo.fn_visible_documents(@user_id, @role_id) vd ON vd.document_id = d.document_id
        OUTER APPLY (
          SELECT TOP (1) dl.delegation_id
          FROM dbo.fn_active_delegations(@user_id, SYSDATETIME()) dl
          WHERE dl.from_user_id = a.approver_id AND dl.can_sign = 1
        ) del
        WHERE (
            a.approver_id = @user_id
            OR del.delegation_id IS NOT NULL
            OR (a.status <> 'PENDING' AND a.decided_by = @user_id)
          )
          AND (a.status <> 'PENDING' OR (a.submitted_by <> @user_id AND d.created_by <> @user_id))
          AND (@only_assigned = 0 OR a.approver_id = @user_id)
          AND (vd.document_id IS NOT NULL OR (a.status <> 'PENDING' AND a.decided_by = @user_id))
          AND (@status_filter IS NULL OR a.status = @status_filter)
          AND (@field_id IS NULL OR d.field_id = @field_id)
          AND (@urgency IS NULL OR d.urgency = @urgency)
          AND (
            @keyword IS NULL
            OR d.summary LIKE N'%' + @keyword + N'%'
            OR us.full_name LIKE N'%' + @keyword + N'%'
          )
        ORDER BY
          CASE d.urgency WHEN 'EXPRESS' THEN 0 WHEN 'TOP_URGENT' THEN 1 WHEN 'URGENT' THEN 2 ELSE 3 END ASC,
          CASE WHEN d.due_date IS NULL THEN 1 ELSE 0 END ASC,
          d.due_date ASC,
          a.submitted_at ASC,
          a.approval_id ASC
        OFFSET @offset ROWS FETCH NEXT @page_size ROWS ONLY;
      `),
  ]);

  const rows = listResult.recordset || [];
  const totalRows = rows.length > 0 ? Number(rows[0].total_rows) : 0;
  const evalToday = formatDateOnly(rows[0]?.eval_today) || effectiveToday;
  const s = summaryResult.recordset?.[0] || {};

  return {
    items: rows.map((row) => mapApprovalRow(row, dueSoonDays, evalToday)),
    summary: {
      total: Number(s.total || 0),
      pending: Number(s.pending || 0),
      via_delegation: Number(s.via_delegation || 0),
      overdue: Number(s.overdue || 0),
      due_soon: Number(s.due_soon || 0),
      urgent: Number(s.urgent || 0),
      due_soon_working_days: dueSoonDays,
    },
    meta: {
      page: parsedPage,
      page_size: clampedPageSize,
      total_rows: totalRows,
    },
  };
}

async function getApprovalDetail({ userId, roleId, approvalId, today }) {
  const parsedApprovalId = parsePositiveInt(approvalId, "Mã hồ sơ trình ký");
  if (!parsedApprovalId) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Mã hồ sơ trình ký không hợp lệ.",
      50400,
    );
  }
  const effectiveToday = parseIsoDate(today, "Ngày mốc (today)");

  const pool = await getPool();
  await assertViewApprovalPermission(pool, userId, roleId);

  const [dueSoonDays, detailResult] = await Promise.all([
    fetchDueSoonDays(pool),
    pool
      .request()
      .input("user_id", sql.Int, userId)
      .input("role_id", sql.Int, roleId)
      .input("approval_id", sql.Int, parsedApprovalId)
      .input("today", sql.Date, effectiveToday)
      .query(`
        DECLARE @t DATE = ISNULL(@today, CAST(SYSDATETIME() AS DATE));
        SELECT
          @user_id AS viewer_user_id,
          a.approval_id,
          a.document_id,
          a.version_id,
          dv.version_no,
          dv.change_note AS version_change_note,
          a.step_no,
          a.submitted_by,
          us.full_name AS submitter_name,
          us.position_title AS submitter_position,
          a.submitted_at,
          d.created_by,
          uc.full_name AS creator_name,
          a.approver_id,
          ua.full_name AS approver_name,
          del.delegation_id AS active_delegation_id,
          a.status,
          a.decided_by,
          ud.full_name AS decided_by_name,
          a.decided_at,
          a.decision_note,
          a.via_delegation_id,
          a.row_ver,
          d.doc_type_id,
          dt.name AS doc_type_name,
          d.summary,
          d.field_id,
          f.name AS field_name,
          d.urgency,
          d.security_level,
          d.status AS doc_status,
          d.due_date,
          dbo.fn_working_days_between(@t, d.due_date) AS working_days_left,
          CASE WHEN d.due_date IS NOT NULL AND d.due_date < @t THEN 1 ELSE 0 END AS is_past_due,
          vd.document_id AS visible_doc_id,
          ISNULL(vd.can_download, CAST(0 AS BIT)) AS can_download,
          @t AS eval_today
        FROM dbo.approval_requests a
        JOIN dbo.documents d ON d.document_id = a.document_id
        JOIN dbo.document_versions dv ON dv.version_id = a.version_id
        JOIN dbo.document_types dt ON dt.doc_type_id = d.doc_type_id
        JOIN dbo.fields f ON f.field_id = d.field_id
        JOIN dbo.users us ON us.user_id = a.submitted_by
        JOIN dbo.users uc ON uc.user_id = d.created_by
        JOIN dbo.users ua ON ua.user_id = a.approver_id
        LEFT JOIN dbo.users ud ON ud.user_id = a.decided_by
        LEFT JOIN dbo.fn_visible_documents(@user_id, @role_id) vd ON vd.document_id = d.document_id
        OUTER APPLY (
          SELECT TOP (1) dl.delegation_id
          FROM dbo.fn_active_delegations(@user_id, SYSDATETIME()) dl
          WHERE dl.from_user_id = a.approver_id AND dl.can_sign = 1
        ) del
        WHERE a.approval_id = @approval_id;
      `),
  ]);

  const row = detailResult.recordset?.[0];
  if (!row) {
    throw new AppError(
      404,
      "NOT_FOUND",
      "Không tìm thấy lượt trình ký.",
      50404,
    );
  }

  const hasScope =
    row.approver_id === userId ||
    row.active_delegation_id !== null ||
    row.decided_by === userId;
  const visibilityAllowed =
    row.visible_doc_id !== null ||
    (row.status !== "PENDING" && row.decided_by === userId);

  if (!hasScope || !visibilityAllowed) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Hồ sơ chờ ký này không thuộc thẩm quyền của bạn.",
      50403,
    );
  }

  const [versionsResult, historyResult, attachmentsResult, auditTrail] =
    await Promise.all([
      pool
        .request()
        .input("document_id", sql.Int, row.document_id)
        .query(`
          SELECT dv.version_id, dv.version_no, dv.change_note, dv.created_by,
                 u.full_name AS created_by_name, dv.created_at
          FROM dbo.document_versions dv
          JOIN dbo.users u ON u.user_id = dv.created_by
          WHERE dv.document_id = @document_id
          ORDER BY dv.version_no DESC
        `),
      pool
        .request()
        .input("document_id", sql.Int, row.document_id)
        .query(`
          SELECT a.approval_id, a.version_id, a.step_no, a.submitted_by,
                 us.full_name AS submitter_name, a.submitted_at,
                 a.approver_id, ua.full_name AS approver_name,
                 a.status, a.decided_by, ud.full_name AS decided_by_name,
                 a.decided_at, a.decision_note, a.via_delegation_id
          FROM dbo.approval_requests a
          JOIN dbo.users us ON us.user_id = a.submitted_by
          JOIN dbo.users ua ON ua.user_id = a.approver_id
          LEFT JOIN dbo.users ud ON ud.user_id = a.decided_by
          WHERE a.document_id = @document_id
          ORDER BY a.step_no ASC, a.approval_id ASC
        `),
      pool
        .request()
        .input("document_id", sql.Int, row.document_id)
        .query(`
          SELECT a.attachment_id, a.document_id, a.version_id, a.original_name,
                 a.mime_type, a.file_ext, a.size_bytes, a.uploaded_by,
                 u.full_name AS uploaded_by_name, a.uploaded_at
          FROM dbo.attachments a
          JOIN dbo.users u ON u.user_id = a.uploaded_by
          WHERE a.document_id = @document_id AND a.is_deleted = 0
          ORDER BY a.uploaded_at DESC, a.attachment_id DESC
        `),
      fetchAuditTrail(pool, {
        userId,
        roleId,
        entityType: "DOCUMENT",
        entityId: row.document_id,
      }),
    ]);

  const evalToday = formatDateOnly(row.eval_today) || effectiveToday;

  return {
    ...mapApprovalRow(row, dueSoonDays, evalToday),
    versions: versionsResult.recordset || [],
    approval_history: historyResult.recordset || [],
    attachments: (attachmentsResult.recordset || []).map((att) => ({
      ...att,
      can_download: Boolean(row.can_download),
    })),
    audit_trail: auditTrail,
  };
}

async function decideApproval({
  userId,
  roleId,
  approvalId,
  decision,
  note,
  forwardTo,
  rowVer,
  today,
}) {
  const parsedApprovalId = parsePositiveInt(approvalId, "Mã hồ sơ trình ký");
  if (!parsedApprovalId) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Mã hồ sơ trình ký không hợp lệ.",
      50400,
    );
  }

  if (typeof decision !== "string" || decision.trim().length === 0) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Vui lòng chọn quyết định (APPROVE, RETURN hoặc FORWARD).",
      50400,
    );
  }

  const normalizedDecision = decision.trim().toUpperCase();
  if (!VALID_APPROVAL_DECISIONS.has(normalizedDecision)) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Quyết định không hợp lệ (chỉ APPROVE, RETURN hoặc FORWARD).",
      50400,
    );
  }

  const cleanNote = normalizeOptionalText(note, 1000);
  if (normalizedDecision === "RETURN" && !cleanNote) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Trả lại dự thảo bắt buộc nhập lý do.",
      50400,
    );
  }

  const parsedForwardTo = parsePositiveInt(forwardTo, "Người nhận chuyển tiếp");
  if (normalizedDecision === "FORWARD" && !parsedForwardTo) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Chuyển tiếp dự thảo phải chọn lãnh đạo nhận chuyển tiếp.",
      50400,
    );
  }

  const rowVerBuffer = hexToBuffer(rowVer);
  const pool = await getPool();

  const txResult = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("approval_id", sql.Int, parsedApprovalId)
    .input("decision", sql.VarChar(10), normalizedDecision)
    .input("note", sql.NVarChar(1000), cleanNote)
    .input("forward_to", sql.Int, parsedForwardTo)
    .input("row_ver", sql.VarBinary(8), rowVerBuffer)
    .query(`
      SET XACT_ABORT ON;
      IF dbo.fn_has_permission(@user_id, @role_id, 'F15_DRAFT_APPROVE', 'D') = 0
        THROW 50403, N'Vai trò hiện tại không có quyền duyệt dự thảo.', 1;

      BEGIN TRY
        BEGIN TRAN;
        DECLARE @approver INT, @doc_id INT, @submitter INT, @creator INT,
                @status VARCHAR(10), @cur_ver BINARY(8), @forwarded_id INT = NULL;

        SELECT
          @approver = a.approver_id,
          @doc_id = a.document_id,
          @submitter = a.submitted_by,
          @creator = d.created_by,
          @status = a.status,
          @cur_ver = a.row_ver
        FROM dbo.approval_requests a WITH (UPDLOCK, ROWLOCK)
        JOIN dbo.documents d ON d.document_id = a.document_id
        WHERE a.approval_id = @approval_id;

        IF @approver IS NULL
          THROW 50404, N'Không tìm thấy lượt trình ký.', 1;
        IF @user_id IN (@submitter, @creator)
          THROW 50403, N'Không được tự duyệt dự thảo do mình soạn hoặc trình.', 1;
        IF @approver <> @user_id AND NOT EXISTS (
          SELECT 1 FROM dbo.fn_active_delegations(@user_id, SYSDATETIME())
          WHERE from_user_id = @approver AND can_sign = 1
        )
          THROW 50403, N'Lượt trình này không thuộc thẩm quyền của bạn.', 1;
        IF NOT EXISTS (
          SELECT 1 FROM dbo.fn_visible_documents(@user_id, @role_id)
          WHERE document_id = @doc_id
        )
          THROW 50403, N'Hồ sơ chờ ký này không thuộc thẩm quyền xem của bạn.', 1;
        IF @status <> 'PENDING'
          THROW 50409, N'Lượt trình không tồn tại hoặc đã được xử lý.', 1;
        IF @row_ver IS NOT NULL AND @row_ver <> @cur_ver
          THROW 50409, N'Hồ sơ chờ ký vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;

        EXEC dbo.sp_decide_approval
          @user_id = @user_id,
          @role_id = @role_id,
          @approval_id = @approval_id,
          @decision = @decision,
          @note = @note,
          @forward_to = @forward_to;

        IF @decision = 'FORWARD'
          SELECT TOP (1) @forwarded_id = approval_id
          FROM dbo.approval_requests
          WHERE document_id = @doc_id AND status = 'PENDING'
          ORDER BY approval_id DESC;

        COMMIT;
        SELECT @forwarded_id AS forwarded_approval_id;
      END TRY
      BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
      END CATCH;
    `);

  const forwardedApprovalId =
    txResult.recordset?.[0]?.forwarded_approval_id ?? null;

  const detail = await getApprovalDetail({
    userId,
    roleId,
    approvalId: parsedApprovalId,
    today,
  });

  return {
    ...detail,
    forwarded_approval_id: forwardedApprovalId,
  };
}

module.exports = {
  listApprovals,
  getApprovalDetail,
  decideApproval,
};
