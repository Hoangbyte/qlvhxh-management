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

const VALID_HANDLING_STATUSES = new Set([
  "PENDING",
  "DONE",
  "RECALLED",
  "ALL",
]);
const VALID_HANDLING_TYPES = new Set([
  "DIRECTION",
  "MAIN",
  "COORDINATE",
  "INFO",
]);
const VALID_URGENCY_LEVELS = new Set([
  "NORMAL",
  "URGENT",
  "TOP_URGENT",
  "EXPRESS",
]);

async function assertDirectPermission(pool, userId, roleId) {
  const perm = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .query(`
      SELECT dbo.fn_has_permission(@user_id, @role_id, 'F12_DIRECT_DOCUMENT', 'G') AS allowed
    `);

  if (!perm.recordset?.[0]?.allowed) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Vai trò hiện tại không có quyền chỉ đạo văn bản.",
      50403,
    );
  }
}

function mapDirectionRow(row, dueSoonDays, todayStr) {
  const effectiveDueDate = row.effective_due_date ?? row.due_date ?? row.doc_due_date;
  const isClosed = row.handling_status !== "PENDING";
  const closedLabel =
    row.handling_status === "DONE"
      ? "Đã cho ý kiến chỉ đạo"
      : "Đã thu hồi";

  const deadlineMeta = computeDeadlineMeta({
    dueDate: effectiveDueDate,
    workingDaysLeft: row.working_days_left,
    dueSoonDays,
    isClosed,
    closedLabel,
    isPastDue: row.is_past_due,
    today: todayStr,
  });

  return {
    handling_id: row.handling_id,
    document_id: row.document_id,
    parent_handling_id: row.parent_handling_id ?? null,
    handling_type: row.handling_type,
    handling_status: row.handling_status,
    source: {
      from_user_id: row.from_user_id,
      from_user_name: row.from_user_name,
      from_user_position: row.from_user_position ?? null,
      issuing_org_id: row.issuing_org_id ?? null,
      issuing_org_name: row.issuing_org_name ?? null,
      transferred_at: row.transferred_at,
      transfer_note: row.transfer_note ?? null,
    },
    document: {
      document_id: row.document_id,
      book_number: row.book_number ?? null,
      symbol: row.symbol ?? null,
      doc_type_id: row.doc_type_id,
      doc_type_name: row.doc_type_name,
      summary: row.summary,
      field_id: row.field_id,
      field_name: row.field_name,
      urgency: row.urgency,
      security_level: row.security_level,
      status: row.doc_status,
      received_at: row.received_at ?? null,
      issued_date: formatDateOnly(row.issued_date),
      can_download: Boolean(row.can_download),
      row_ver: bufferToHex(row.row_ver),
    },
    ...deadlineMeta,
    done_at: row.done_at ?? null,
  };
}

async function listDirectionQueue({
  userId,
  roleId,
  roleCode,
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

  if (!VALID_HANDLING_STATUSES.has(normalizedStatus)) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Trạng thái hàng chờ chỉ đạo không hợp lệ.",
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
  const isPtp = roleCode === "PTP" ? 1 : 0;

  const pool = await getPool();
  await assertDirectPermission(pool, userId, roleId);

  const [dueSoonDays, summaryResult, listResult] = await Promise.all([
    fetchDueSoonDays(pool),
    pool
      .request()
      .input("user_id", sql.Int, userId)
      .input("role_id", sql.Int, roleId)
      .input("is_ptp", sql.Bit, isPtp)
      .input("today", sql.Date, effectiveToday)
      .query(`
        DECLARE @t DATE = ISNULL(@today, CAST(SYSDATETIME() AS DATE));
        DECLARE @due_soon INT = ISNULL(dbo.fn_setting_int('DUE_SOON_WORKING_DAYS'), 2);
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN h.status = 'PENDING' THEN 1 ELSE 0 END) AS pending,
          SUM(CASE WHEN h.status = 'PENDING'
                    AND COALESCE(h.due_date, d.due_date) IS NOT NULL
                    AND COALESCE(h.due_date, d.due_date) < @t
                   THEN 1 ELSE 0 END) AS overdue,
          SUM(CASE WHEN h.status = 'PENDING'
                    AND COALESCE(h.due_date, d.due_date) IS NOT NULL
                    AND COALESCE(h.due_date, d.due_date) >= @t
                    AND dbo.fn_working_days_between(@t, COALESCE(h.due_date, d.due_date)) <= @due_soon
                   THEN 1 ELSE 0 END) AS due_soon,
          SUM(CASE WHEN h.status = 'PENDING' AND d.urgency IN ('URGENT', 'TOP_URGENT', 'EXPRESS') THEN 1 ELSE 0 END) AS urgent
        FROM dbo.document_handlings h
        JOIN dbo.documents d ON d.document_id = h.document_id
        JOIN dbo.fn_visible_documents(@user_id, @role_id) vd ON vd.document_id = d.document_id
        WHERE h.handling_type = 'DIRECTION'
          AND h.to_user_id = @user_id
          AND (
            @is_ptp = 0
            OR EXISTS (SELECT 1 FROM dbo.leader_fields lf WHERE lf.user_id = @user_id AND lf.field_id = d.field_id)
          );
      `),
    pool
      .request()
      .input("user_id", sql.Int, userId)
      .input("role_id", sql.Int, roleId)
      .input("is_ptp", sql.Bit, isPtp)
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
          h.handling_id,
          h.document_id,
          h.parent_handling_id,
          h.handling_type,
          h.status AS handling_status,
          h.from_user_id,
          uf.full_name AS from_user_name,
          uf.position_title AS from_user_position,
          h.instruction AS transfer_note,
          h.created_at AS transferred_at,
          h.done_at,
          COALESCE(h.due_date, d.due_date) AS effective_due_date,
          dbo.fn_working_days_between(@t, COALESCE(h.due_date, d.due_date)) AS working_days_left,
          CASE WHEN COALESCE(h.due_date, d.due_date) IS NOT NULL AND COALESCE(h.due_date, d.due_date) < @t THEN 1 ELSE 0 END AS is_past_due,
          d.book_number,
          d.symbol,
          d.doc_type_id,
          dt.name AS doc_type_name,
          d.summary,
          d.field_id,
          f.name AS field_name,
          d.issuing_org_id,
          o.name AS issuing_org_name,
          d.issued_date,
          d.received_at,
          d.urgency,
          d.security_level,
          d.status AS doc_status,
          d.row_ver,
          vd.can_download,
          @t AS eval_today,
          COUNT(*) OVER () AS total_rows
        FROM dbo.document_handlings h
        JOIN dbo.documents d ON d.document_id = h.document_id
        JOIN dbo.fn_visible_documents(@user_id, @role_id) vd ON vd.document_id = d.document_id
        JOIN dbo.document_types dt ON dt.doc_type_id = d.doc_type_id
        JOIN dbo.fields f ON f.field_id = d.field_id
        JOIN dbo.users uf ON uf.user_id = h.from_user_id
        LEFT JOIN dbo.organizations o ON o.org_id = d.issuing_org_id
        WHERE h.handling_type = 'DIRECTION'
          AND h.to_user_id = @user_id
          AND (
            @is_ptp = 0
            OR EXISTS (SELECT 1 FROM dbo.leader_fields lf WHERE lf.user_id = @user_id AND lf.field_id = d.field_id)
          )
          AND (@status_filter IS NULL OR h.status = @status_filter)
          AND (@field_id IS NULL OR d.field_id = @field_id)
          AND (@urgency IS NULL OR d.urgency = @urgency)
          AND (
            @keyword IS NULL
            OR d.summary LIKE N'%' + @keyword + N'%'
            OR ISNULL(d.symbol, N'') LIKE N'%' + @keyword + N'%'
          )
        ORDER BY
          CASE d.urgency WHEN 'EXPRESS' THEN 0 WHEN 'TOP_URGENT' THEN 1 WHEN 'URGENT' THEN 2 ELSE 3 END ASC,
          CASE WHEN COALESCE(h.due_date, d.due_date) IS NULL THEN 1 ELSE 0 END ASC,
          COALESCE(h.due_date, d.due_date) ASC,
          h.created_at ASC,
          h.handling_id ASC
        OFFSET @offset ROWS FETCH NEXT @page_size ROWS ONLY;
      `),
  ]);

  const rows = listResult.recordset || [];
  const totalRows = rows.length > 0 ? Number(rows[0].total_rows) : 0;
  const evalToday = formatDateOnly(rows[0]?.eval_today) || effectiveToday;
  const s = summaryResult.recordset?.[0] || {};

  return {
    items: rows.map((row) => mapDirectionRow(row, dueSoonDays, evalToday)),
    summary: {
      total: Number(s.total || 0),
      pending: Number(s.pending || 0),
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

async function listDirectionRecipients({ userId, roleId, roleCode, fieldId }) {
  const parsedFieldId = parsePositiveInt(fieldId, "Mã lĩnh vực");
  const pool = await getPool();
  await assertDirectPermission(pool, userId, roleId);

  const result = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_code", sql.VarChar(20), roleCode)
    .input("field_id", sql.Int, parsedFieldId)
    .query(`
      SELECT
        u.user_id,
        u.username,
        u.full_name,
        u.position_title,
        r.role_id,
        r.code AS role_code,
        r.name AS role_name,
        r.role_level,
        r.rank_no,
        r.field_id,
        f.name AS field_name,
        ur.is_default
      FROM dbo.users u
      JOIN dbo.user_roles ur ON ur.user_id = u.user_id
      JOIN dbo.roles r ON r.role_id = ur.role_id
      LEFT JOIN dbo.fields f ON f.field_id = r.field_id
      WHERE u.is_active = 1
        AND u.user_id <> @user_id
        AND (
          (@role_code = 'PCT' AND r.rank_no > 1)
          OR (@role_code = 'TP' AND r.rank_no > 2)
          OR (
            @role_code = 'PTP'
            AND r.role_level = 'STAFF'
            AND EXISTS (SELECT 1 FROM dbo.leader_fields lf WHERE lf.user_id = @user_id AND lf.field_id = r.field_id)
          )
        )
        AND (@field_id IS NULL OR r.field_id = @field_id OR r.field_id IS NULL)
      ORDER BY r.rank_no ASC, u.user_id ASC, ur.is_default DESC
    `);

  const byUser = new Map();
  for (const row of result.recordset || []) {
    let entry = byUser.get(row.user_id);
    if (!entry) {
      entry = {
        user_id: row.user_id,
        username: row.username,
        full_name: row.full_name,
        position_title: row.position_title ?? null,
        role_id: row.role_id,
        role_code: row.role_code,
        role_name: row.role_name,
        role_level: row.role_level,
        rank_no: row.rank_no,
        field_id: row.field_id ?? null,
        field_name: row.field_name ?? null,
        roles: [],
      };
      byUser.set(row.user_id, entry);
    }
    entry.roles.push({
      role_id: row.role_id,
      role_code: row.role_code,
      role_name: row.role_name,
      field_id: row.field_id ?? null,
      field_name: row.field_name ?? null,
      is_default: Boolean(row.is_default),
    });
  }

  return Array.from(byUser.values());
}

async function fetchDocumentContextLists(pool, { userId, roleId, documentId, canDownload }) {
  const [historyResult, attachmentsResult, auditTrail] = await Promise.all([
    pool
      .request()
      .input("document_id", sql.Int, documentId)
      .query(`
        SELECT
          h.handling_id,
          h.parent_handling_id,
          h.from_user_id,
          uf.full_name AS from_user_name,
          h.to_user_id,
          ut.full_name AS to_user_name,
          h.handling_type,
          h.instruction,
          h.due_date,
          h.status,
          h.created_at,
          h.done_at
        FROM dbo.document_handlings h
        JOIN dbo.users uf ON uf.user_id = h.from_user_id
        JOIN dbo.users ut ON ut.user_id = h.to_user_id
        WHERE h.document_id = @document_id
        ORDER BY h.created_at ASC, h.handling_id ASC
      `),
    pool
      .request()
      .input("document_id", sql.Int, documentId)
      .query(`
        SELECT
          a.attachment_id,
          a.document_id,
          a.version_id,
          a.original_name,
          a.mime_type,
          a.file_ext,
          a.size_bytes,
          a.uploaded_by,
          u.full_name AS uploaded_by_name,
          a.uploaded_at
        FROM dbo.attachments a
        JOIN dbo.users u ON u.user_id = a.uploaded_by
        WHERE a.document_id = @document_id AND a.is_deleted = 0
        ORDER BY a.uploaded_at DESC, a.attachment_id DESC
      `),
    fetchAuditTrail(pool, {
      userId,
      roleId,
      entityType: "DOCUMENT",
      entityId: documentId,
    }),
  ]);

  return {
    handling_history: (historyResult.recordset || []).map((item) => ({
      ...item,
      due_date: formatDateOnly(item.due_date),
    })),
    attachments: (attachmentsResult.recordset || []).map((att) => ({
      ...att,
      can_download: Boolean(canDownload),
    })),
    audit_trail: auditTrail,
  };
}

async function getDirectionDetail({
  userId,
  roleId,
  roleCode,
  handlingId,
  today,
}) {
  const parsedHandlingId = parsePositiveInt(handlingId, "Mã bước chỉ đạo");
  if (!parsedHandlingId) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Mã bước chỉ đạo không hợp lệ.",
      50400,
    );
  }
  const effectiveToday = parseIsoDate(today, "Ngày mốc (today)");

  const pool = await getPool();
  await assertDirectPermission(pool, userId, roleId);

  const [dueSoonDays, detailResult] = await Promise.all([
    fetchDueSoonDays(pool),
    pool
      .request()
      .input("user_id", sql.Int, userId)
      .input("role_id", sql.Int, roleId)
      .input("handling_id", sql.Int, parsedHandlingId)
      .input("today", sql.Date, effectiveToday)
      .query(`
        DECLARE @t DATE = ISNULL(@today, CAST(SYSDATETIME() AS DATE));
        SELECT
          h.handling_id,
          h.document_id,
          h.parent_handling_id,
          h.handling_type,
          h.status AS handling_status,
          h.from_user_id,
          h.to_user_id,
          uf.full_name AS from_user_name,
          uf.position_title AS from_user_position,
          h.instruction AS transfer_note,
          h.created_at AS transferred_at,
          h.done_at,
          COALESCE(h.due_date, d.due_date) AS effective_due_date,
          dbo.fn_working_days_between(@t, COALESCE(h.due_date, d.due_date)) AS working_days_left,
          CASE WHEN COALESCE(h.due_date, d.due_date) IS NOT NULL AND COALESCE(h.due_date, d.due_date) < @t THEN 1 ELSE 0 END AS is_past_due,
          d.book_number,
          d.symbol,
          d.doc_type_id,
          dt.name AS doc_type_name,
          d.summary,
          d.field_id,
          f.name AS field_name,
          d.issuing_org_id,
          o.name AS issuing_org_name,
          d.issued_date,
          d.received_at,
          d.urgency,
          d.security_level,
          d.status AS doc_status,
          d.row_ver,
          vd.document_id AS visible_doc_id,
          vd.can_download,
          CASE WHEN EXISTS (
            SELECT 1 FROM dbo.leader_fields lf WHERE lf.user_id = @user_id AND lf.field_id = d.field_id
          ) THEN 1 ELSE 0 END AS ptp_owns_field,
          @t AS eval_today
        FROM dbo.document_handlings h
        JOIN dbo.documents d ON d.document_id = h.document_id
        JOIN dbo.document_types dt ON dt.doc_type_id = d.doc_type_id
        JOIN dbo.fields f ON f.field_id = d.field_id
        JOIN dbo.users uf ON uf.user_id = h.from_user_id
        LEFT JOIN dbo.organizations o ON o.org_id = d.issuing_org_id
        LEFT JOIN dbo.fn_visible_documents(@user_id, @role_id) vd ON vd.document_id = d.document_id
        WHERE h.handling_id = @handling_id;
      `),
  ]);

  const row = detailResult.recordset?.[0];
  if (!row) {
    throw new AppError(
      404,
      "NOT_FOUND",
      "Không tìm thấy bước chuyển chỉ đạo văn bản.",
      50404,
    );
  }

  if (
    row.to_user_id !== userId ||
    row.visible_doc_id === null ||
    (roleCode === "PTP" && !row.ptp_owns_field)
  ) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Văn bản cần chỉ đạo này không thuộc thẩm quyền của bạn.",
      50403,
    );
  }

  const evalToday = formatDateOnly(row.eval_today) || effectiveToday;
  const contextLists = await fetchDocumentContextLists(pool, {
    userId,
    roleId,
    documentId: row.document_id,
    canDownload: row.can_download,
  });

  return {
    ...mapDirectionRow(row, dueSoonDays, evalToday),
    ...contextLists,
  };
}

function validateDirectionPayload({
  toUserId,
  handlingType = "MAIN",
  instruction,
  dueDate,
  rowVer,
}) {
  const parsedToUserId = parsePositiveInt(toUserId, "Người nhận chỉ đạo");
  if (!parsedToUserId) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Vui lòng chọn người nhận xử lý.",
      50400,
    );
  }

  const normalizedType =
    typeof handlingType === "string" && handlingType.trim().length > 0
      ? handlingType.trim().toUpperCase()
      : "MAIN";
  if (!VALID_HANDLING_TYPES.has(normalizedType)) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Loại xử lý không hợp lệ (DIRECTION, MAIN, COORDINATE hoặc INFO).",
      50400,
    );
  }

  const cleanInstruction = normalizeOptionalText(instruction, 1000);
  if (!cleanInstruction) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Vui lòng nhập ý kiến chỉ đạo.",
      50400,
    );
  }

  const parsedDueDate = parseIsoDate(dueDate, "Hạn xử lý (due_date)");
  const rowVerBuffer = hexToBuffer(rowVer);

  return {
    parsedToUserId,
    normalizedType,
    cleanInstruction,
    parsedDueDate,
    rowVerBuffer,
  };
}

async function directFromQueue({
  userId,
  roleId,
  roleCode,
  handlingId,
  toUserId,
  handlingType = "MAIN",
  instruction,
  dueDate,
  rowVer,
  today,
}) {
  const parsedHandlingId = parsePositiveInt(handlingId, "Mã bước chỉ đạo");
  if (!parsedHandlingId) {
    throw new AppError(
      400,
      "BAD_REQUEST",
      "Mã bước chỉ đạo không hợp lệ.",
      50400,
    );
  }

  const {
    parsedToUserId,
    normalizedType,
    cleanInstruction,
    parsedDueDate,
    rowVerBuffer,
  } = validateDirectionPayload({
    toUserId,
    handlingType,
    instruction,
    dueDate,
    rowVer,
  });

  const pool = await getPool();
  const txResult = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("handling_id", sql.Int, parsedHandlingId)
    .input("to_user_id", sql.Int, parsedToUserId)
    .input("handling_type", sql.VarChar(12), normalizedType)
    .input("instruction", sql.NVarChar(1000), cleanInstruction)
    .input("due_date", sql.Date, parsedDueDate)
    .input("row_ver", sql.VarBinary(8), rowVerBuffer)
    .query(`
      SET XACT_ABORT ON;
      IF dbo.fn_has_permission(@user_id, @role_id, 'F12_DIRECT_DOCUMENT', 'G') = 0
        THROW 50403, N'Vai trò hiện tại không có quyền chỉ đạo / chuyển văn bản.', 1;

      BEGIN TRY
        BEGIN TRAN;
        DECLARE @doc_id INT, @to_user INT, @htype VARCHAR(12), @hstatus VARCHAR(10), @cur_ver BINARY(8);
        SELECT
          @doc_id = h.document_id,
          @to_user = h.to_user_id,
          @htype = h.handling_type,
          @hstatus = h.status
        FROM dbo.document_handlings h WITH (UPDLOCK, ROWLOCK)
        WHERE h.handling_id = @handling_id;

        IF @doc_id IS NULL
          THROW 50404, N'Không tìm thấy bước chuyển chỉ đạo văn bản.', 1;
        IF @to_user <> @user_id
          THROW 50403, N'Văn bản cần chỉ đạo này không thuộc thẩm quyền của bạn.', 1;
        IF @htype <> 'DIRECTION'
          THROW 50400, N'Bước xử lý này không phải lượt chờ chỉ đạo.', 1;
        IF @hstatus <> 'PENDING'
          THROW 50409, N'Văn bản này đã được chỉ đạo hoặc thu hồi trước đó.', 1;

        SELECT @cur_ver = d.row_ver
        FROM dbo.documents d WITH (UPDLOCK, ROWLOCK)
        WHERE d.document_id = @doc_id;

        IF @row_ver IS NOT NULL AND @row_ver <> @cur_ver
          THROW 50409, N'Văn bản vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;

        DECLARE @new_handling_id INT;
        EXEC dbo.sp_direct_document
          @user_id = @user_id,
          @role_id = @role_id,
          @document_id = @doc_id,
          @to_user_id = @to_user_id,
          @handling_type = @handling_type,
          @instruction = @instruction,
          @due_date = @due_date,
          @handling_id = @new_handling_id OUTPUT;

        COMMIT;
        SELECT @new_handling_id AS new_handling_id, @doc_id AS document_id;
      END TRY
      BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
      END CATCH;
    `);

  const created = txResult.recordset?.[0] || {};
  const direction = await getDirectionDetail({
    userId,
    roleId,
    roleCode,
    handlingId: parsedHandlingId,
    today,
  });

  return {
    new_handling_id: created.new_handling_id,
    direction,
  };
}

async function directDocument({
  userId,
  roleId,
  documentId,
  toUserId,
  handlingType = "MAIN",
  instruction,
  dueDate,
  rowVer,
}) {
  const parsedDocumentId = parsePositiveInt(documentId, "Mã văn bản");
  if (!parsedDocumentId) {
    throw new AppError(400, "BAD_REQUEST", "Mã văn bản không hợp lệ.", 50400);
  }

  const {
    parsedToUserId,
    normalizedType,
    cleanInstruction,
    parsedDueDate,
    rowVerBuffer,
  } = validateDirectionPayload({
    toUserId,
    handlingType,
    instruction,
    dueDate,
    rowVer,
  });

  const pool = await getPool();
  const txResult = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, parsedDocumentId)
    .input("to_user_id", sql.Int, parsedToUserId)
    .input("handling_type", sql.VarChar(12), normalizedType)
    .input("instruction", sql.NVarChar(1000), cleanInstruction)
    .input("due_date", sql.Date, parsedDueDate)
    .input("row_ver", sql.VarBinary(8), rowVerBuffer)
    .query(`
      SET XACT_ABORT ON;
      IF dbo.fn_has_permission(@user_id, @role_id, 'F12_DIRECT_DOCUMENT', 'G') = 0
        THROW 50403, N'Vai trò hiện tại không có quyền chỉ đạo / chuyển văn bản.', 1;

      BEGIN TRY
        BEGIN TRAN;
        DECLARE @cur_ver BINARY(8), @dir CHAR(3);
        SELECT @cur_ver = d.row_ver, @dir = d.direction
        FROM dbo.documents d WITH (UPDLOCK, ROWLOCK)
        WHERE d.document_id = @document_id;

        IF @dir IS NULL OR @dir <> 'IN'
          THROW 50404, N'Không tìm thấy văn bản đến.', 1;
        IF @row_ver IS NOT NULL AND @row_ver <> @cur_ver
          THROW 50409, N'Văn bản vừa được cập nhật bởi người khác, vui lòng tải lại.', 1;

        DECLARE @new_handling_id INT;
        EXEC dbo.sp_direct_document
          @user_id = @user_id,
          @role_id = @role_id,
          @document_id = @document_id,
          @to_user_id = @to_user_id,
          @handling_type = @handling_type,
          @instruction = @instruction,
          @due_date = @due_date,
          @handling_id = @new_handling_id OUTPUT;

        COMMIT;
        SELECT @new_handling_id AS new_handling_id;
      END TRY
      BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
      END CATCH;
    `);

  const newHandlingId = txResult.recordset?.[0]?.new_handling_id;
  const docResult = await pool
    .request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("document_id", sql.Int, parsedDocumentId)
    .query(`
      SELECT d.document_id, d.status, d.due_date, d.row_ver, vd.can_download
      FROM dbo.documents d
      LEFT JOIN dbo.fn_visible_documents(@user_id, @role_id) vd ON vd.document_id = d.document_id
      WHERE d.document_id = @document_id
    `);

  const docRow = docResult.recordset?.[0] || {};
  const contextLists = await fetchDocumentContextLists(pool, {
    userId,
    roleId,
    documentId: parsedDocumentId,
    canDownload: docRow.can_download,
  });

  return {
    new_handling_id: newHandlingId,
    document_id: parsedDocumentId,
    status: docRow.status,
    due_date: formatDateOnly(docRow.due_date),
    row_ver: bufferToHex(docRow.row_ver),
    ...contextLists,
  };
}

module.exports = {
  listDirectionQueue,
  listDirectionRecipients,
  getDirectionDetail,
  directFromQueue,
  directDocument,
};
