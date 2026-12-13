const { getPool, sql } = require("../config/db");
const { listApprovals } = require("./approvalService");
const { parseQuickAsk } = require("./quickAskIntent");
const { AppError } = require("../utils/apiResponse");

const MAX_QUESTION_LENGTH = 200;
const FIELD_LIMIT = 20;
const ITEM_LIMIT = 10;

function permissionScope(auth, feature) {
  const permission = auth.permissions.find((entry) =>
    entry.function_code === feature && entry.action === "X" && entry.is_usable_now);
  return permission?.scope?.trim();
}

function forbidden() {
  return new AppError(403, "FORBIDDEN", "Vai trò hiện tại không có quyền tra cứu nội dung này.");
}

function authorize(auth, featureScope, parsed) {
  if (parsed.intent === "PENDING_SIGNATURES") {
    if (permissionScope(auth, "F08_PENDING_APPROVAL") !== "ASSIGNED") throw forbidden();
    // The approval queue is always personal and includes eligible delegated work.
    return featureScope === "OWN" ? "ASSIGNED" : "ASSIGNED_OR_DELEGATED";
  }

  const progressScope = permissionScope(auth, "F20_PROGRESS_TRACKING");
  if (parsed.intent === "FIELD_PROGRESS") {
    if (!["ALL", "OWN"].includes(progressScope)) throw forbidden();
  } else if (!["ALL", "OWN"].includes(permissionScope(auth, "F06_MY_TASKS"))) {
    throw forbidden();
  }
  return featureScope === "ALL" && progressScope === "ALL" && !parsed.personal ? "ALL" : "OWN";
}

async function retrieve(auth, intent, scope) {
  const userId = auth.user.user_id;
  const roleId = auth.active_role.role_id;

  if (intent === "PENDING_SIGNATURES") {
    const { items, meta } = await listApprovals({
      userId, roleId, status: "PENDING", pageSize: ITEM_LIMIT, onlyAssigned: scope === "ASSIGNED",
    });
    return {
      count: meta.total_rows,
      items: items.map(({ approval_id, document }) => ({
        approval_id, document_id: document.document_id, summary: document.summary,
      })),
      truncated: meta.total_rows > items.length,
    };
  }

  const pool = await getPool();
  const request = pool.request()
    .input("user_id", sql.Int, userId)
    .input("role_id", sql.Int, roleId)
    .input("only_mine", sql.Bit, scope === "OWN");

  if (intent === "FIELD_PROGRESS") {
    const { recordset } = await request.input("field_limit", sql.Int, FIELD_LIMIT).query(`
      WITH field_counts AS (
        SELECT field_id, field_name, COUNT(*) AS task_count,
          COUNT(CASE WHEN status = 'NEW' THEN 1 END) AS new_count,
          COUNT(CASE WHEN status = 'IN_PROGRESS' THEN 1 END) AS in_progress_count,
          COUNT(CASE WHEN status = 'DONE' THEN 1 END) AS done_count,
          COUNT(CASE WHEN status = 'CANCELLED' THEN 1 END) AS cancelled_count
        FROM dbo.fn_visible_tasks(@user_id, @role_id, CAST(SYSDATETIME() AS DATE))
        WHERE (@only_mine = 0 OR is_mine = 1)
        GROUP BY field_id, field_name
      )
      SELECT TOP (@field_limit) field_id, field_name, task_count, new_count, in_progress_count,
        done_count, cancelled_count, SUM(task_count) OVER () AS total_count,
        COUNT(*) OVER () AS field_count
      FROM field_counts
      ORDER BY field_name, field_id;
    `);
    return {
      count: recordset[0]?.total_count ?? 0,
      items: recordset.map(({ total_count, field_count, ...field }) => field),
      truncated: (recordset[0]?.field_count ?? 0) > FIELD_LIMIT,
    };
  }

  const deadlineState = intent === "OVERDUE_TASKS" ? "OVERDUE" : "DUE_SOON";
  const { recordset } = await request.input("deadline_state", sql.VarChar(12), deadlineState)
    .input("item_limit", sql.Int, ITEM_LIMIT).query(`
    SELECT TOP (@item_limit) task_id, task_code, title,
      COUNT(*) OVER () AS total_count
    FROM dbo.fn_visible_tasks(@user_id, @role_id, CAST(SYSDATETIME() AS DATE))
    WHERE (@only_mine = 0 OR is_mine = 1) AND deadline_state = @deadline_state
    ORDER BY due_date, task_id;
  `);
  const count = recordset[0]?.total_count ?? 0;
  return {
    count, items: recordset.map(({ total_count, ...item }) => item),
    truncated: count > recordset.length,
  };
}

const labels = {
  OVERDUE_TASKS: "nhiệm vụ quá hạn",
  DUE_SOON_TASKS: "nhiệm vụ sắp đến hạn",
  PENDING_SIGNATURES: "hồ sơ chờ ký trong hàng đợi của bạn",
  FIELD_PROGRESS: "nhiệm vụ trong thống kê theo lĩnh vực",
};

function formatResult(parsed, scope, result, queriedAt) {
  const prefix = scope === "OWN" ? "Trong công việc được giao cho bạn" : "Trong phạm vi bạn được xem";
  const answer = result.count
    ? `${prefix}, có ${result.count} ${labels[parsed.intent]}.`
    : `${prefix}, không có ${labels[parsed.intent]}.`;
  return {
    status: result.count ? "OK" : "EMPTY",
    intent: parsed.intent,
    answer,
    filters: {
      personal_requested: parsed.personal,
      ...(parsed.intent === "FIELD_PROGRESS" ? { group_by: ["field", "status"] } : {}),
      ...(parsed.intent === "PENDING_SIGNATURES" ? { approval_status: "PENDING" } : {}),
      ...(parsed.intent === "OVERDUE_TASKS" ? { deadline_state: "OVERDUE" } : {}),
      ...(parsed.intent === "DUE_SOON_TASKS" ? { deadline_state: "DUE_SOON" } : {}),
    },
    scope,
    queried_at: queriedAt,
    ...result,
  };
}

async function quickAsk(auth, question) {
  const featureScope = permissionScope(auth, "F23_QUICK_ASK");
  if (!["ALL", "OWN"].includes(featureScope)) throw forbidden();
  if (typeof question !== "string" || !question.trim() || question.length > MAX_QUESTION_LENGTH) {
    throw new AppError(400, "BAD_REQUEST", "Câu hỏi phải có từ 1 đến 200 ký tự.");
  }

  const parsed = parseQuickAsk(question);
  const queriedAt = new Date().toISOString();
  if (!parsed) {
    return {
      status: "UNSUPPORTED", intent: null,
      answer: "Chưa hỗ trợ câu hỏi hoặc bộ lọc này. Hãy hỏi về việc quá hạn, sắp đến hạn, hồ sơ chờ ký hoặc tiến độ theo lĩnh vực.",
      filters: {}, scope: null, queried_at: queriedAt, count: null, items: [], truncated: false,
    };
  }

  const scope = authorize(auth, featureScope, parsed);
  const result = await retrieve(auth, parsed.intent, scope);
  return formatResult(parsed, scope, result, queriedAt);
}

module.exports = { quickAsk };
