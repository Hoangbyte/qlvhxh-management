const express = require("express");
const deadlineService = require("../services/deadlineService");
const taskAssignService = require("../services/taskAssignService");
const taskLifecycleService = require("../services/taskLifecycleService");
const { requireAuth } = require("../middleware/authMiddleware");
const { sendSuccess } = require("../utils/apiResponse");

const router = express.Router();

function getClientIp(req) {
  const forwarded = req.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim().length > 0) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || null;
}

router.use(requireAuth);

router.get("/working-days", async (req, res, next) => {
  try {
    const data = await deadlineService.calculateWorkingDays({
      fromDate: req.query.from_date,
      toDate: req.query.to_date,
      status: req.query.status,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

async function handleGetDeadlineSettings(req, res, next) {
  try {
    const data = await deadlineService.getDeadlineSettings();
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
}

async function handleUpdateDeadlineSettings(req, res, next) {
  try {
    const body = req.body || {};
    const data = await deadlineService.updateDeadlineSettings({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      roleCode: req.auth.active_role.code,
      dueSoonWorkingDays: body.due_soon_working_days,
      ipAddress: getClientIp(req),
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
}

router.get("/deadline-settings", handleGetDeadlineSettings);
router.get("/settings", handleGetDeadlineSettings);
router.put("/deadline-settings", handleUpdateDeadlineSettings);
router.put("/settings", handleUpdateDeadlineSettings);

router.get("/calendar", async (req, res, next) => {
  try {
    const data = await deadlineService.getCalendarDays({
      fromDate: req.query.from_date,
      toDate: req.query.to_date,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

async function handleGetAlerts(req, res, next) {
  try {
    const result = await deadlineService.listTasksWithDeadline({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      scope: req.query.scope || "visible",
      deadlineState: "ALERT",
      status: req.query.status,
      fieldId: req.query.field_id,
      assigneeId: req.query.assignee_id,
      priority: req.query.priority,
      keyword: req.query.keyword,
      today: req.query.today,
      page: req.query.page,
      pageSize: req.query.page_size,
    });
    return sendSuccess(
      res,
      { items: result.items, summary: result.summary },
      200,
      result.meta,
    );
  } catch (error) {
    return next(error);
  }
}

router.get("/alerts", handleGetAlerts);
router.get("/overdue", handleGetAlerts);

async function handleGenerateDeadlineNotifications(req, res, next) {
  try {
    const body = req.body || {};
    const data = await deadlineService.generateDeadlineNotifications({
      roleCode: req.auth.active_role.code,
      today: body.today ?? req.query.today,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
}

router.post("/deadline-notifications", handleGenerateDeadlineNotifications);
router.post("/notify", handleGenerateDeadlineNotifications);

// 3.1 – Theo dõi nhiệm vụ: danh sách người được giao, số liệu theo lĩnh vực / người xử lý
router.get("/assignees", async (req, res, next) => {
  try {
    const data = await taskAssignService.listAssignees({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

router.get("/tracking", async (req, res, next) => {
  try {
    const data = await taskAssignService.getTrackingSummary({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      fieldId: req.query.field_id,
      today: req.query.today,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

// 3.1 – Giao việc (sp_assign_task). Body: title, field_id, assignee_id, due_date, priority?, description?,
// document_id?, meeting_id?
router.post("/", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await taskAssignService.assignTask({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      title: body.title,
      description: body.description,
      fieldId: body.field_id,
      assigneeId: body.assignee_id,
      dueDate: body.due_date,
      priority: body.priority,
      documentId: body.document_id,
      meetingId: body.meeting_id,
      parentTaskId: body.parent_task_id,
    });
    return sendSuccess(res, data, 201);
  } catch (error) {
    return next(error);
  }
});

// 3.1 – Chuyển việc (sp_reassign_task). Body: new_assignee_id, reason, new_due_date?, row_ver?
router.post("/:id/reassign", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await taskAssignService.reassignTask({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      taskId: req.params.id,
      newAssigneeId: body.new_assignee_id,
      reason: body.reason,
      newDueDate: body.new_due_date,
      rowVer: body.row_ver,
      ipAddress: getClientIp(req),
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

// 3.1 – Hủy việc (sp_cancel_task). Body: reason, row_ver?
router.post("/:id/cancel", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await taskAssignService.cancelTask({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      taskId: req.params.id,
      reason: body.reason,
      rowVer: body.row_ver,
      ipAddress: getClientIp(req),
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

/* ---------------- Vòng đời nhiệm vụ (bổ sung, CSDL file 16) ---------------- */
function ctx(req) {
  return { userId: req.auth.user.user_id, roleId: req.auth.active_role.role_id, ipAddress: getClientIp(req) };
}

// Việc mình đã giao đang chờ mình: kết quả chờ đánh giá, việc bị trả lại
router.get("/my-queue", async (req, res, next) => {
  try {
    return sendSuccess(res, await taskLifecycleService.listMyQueue(ctx(req)));
  } catch (error) {
    return next(error);
  }
});

router.get("/:id/lifecycle", async (req, res, next) => {
  try {
    return sendSuccess(res, await taskLifecycleService.getLifecycle({ ...ctx(req), taskId: req.params.id }));
  } catch (error) {
    return next(error);
  }
});

// Nhận việc. Body: row_ver?
router.post("/:id/accept", async (req, res, next) => {
  try {
    const body = req.body || {};
    return sendSuccess(res, await taskLifecycleService.acceptTask({ ...ctx(req), taskId: req.params.id, rowVer: body.row_ver }));
  } catch (error) {
    return next(error);
  }
});

// Trả lại việc giao sai. Body: reason, row_ver?
router.post("/:id/return", async (req, res, next) => {
  try {
    const body = req.body || {};
    return sendSuccess(
      res,
      await taskLifecycleService.returnTask({ ...ctx(req), taskId: req.params.id, reason: body.reason, rowVer: body.row_ver }),
    );
  } catch (error) {
    return next(error);
  }
});

// Nộp kết quả. Body: result_note, evidence_note?, evidence_document_id?, reply_symbol? (ít nhất 1 minh chứng), row_ver?
router.post("/:id/submit-result", async (req, res, next) => {
  try {
    const body = req.body || {};
    return sendSuccess(
      res,
      await taskLifecycleService.submitResult({
        ...ctx(req),
        taskId: req.params.id,
        resultNote: body.result_note,
        evidenceNote: body.evidence_note,
        evidenceDocumentId: body.evidence_document_id,
        replySymbol: body.reply_symbol,
        rowVer: body.row_ver,
      }),
    );
  } catch (error) {
    return next(error);
  }
});

// Đánh giá kết quả. Body: decision (PASS | FAIL), note (bắt buộc khi FAIL), row_ver?
router.post("/:id/evaluate", async (req, res, next) => {
  try {
    const body = req.body || {};
    return sendSuccess(
      res,
      await taskLifecycleService.evaluateResult({
        ...ctx(req),
        taskId: req.params.id,
        decision: body.decision,
        note: body.note,
        rowVer: body.row_ver,
      }),
    );
  } catch (error) {
    return next(error);
  }
});

// Giao tiếp việc con. Body: title, assignee_id, due_date, description?, priority?, field_id? (mặc định theo việc cha)
router.post("/:id/subtasks", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await taskLifecycleService.assignSubtask({
      ...ctx(req),
      parentTaskId: req.params.id,
      title: body.title,
      description: body.description,
      fieldId: body.field_id,
      assigneeId: body.assignee_id,
      dueDate: body.due_date,
      priority: body.priority,
    });
    return sendSuccess(res, data, 201);
  } catch (error) {
    return next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const result = await deadlineService.listTasksWithDeadline({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      scope: req.query.scope || "mine",
      deadlineState: req.query.deadline_state,
      status: req.query.status,
      fieldId: req.query.field_id,
      assigneeId: req.query.assignee_id,
      priority: req.query.priority,
      keyword: req.query.keyword,
      today: req.query.today,
      page: req.query.page,
      pageSize: req.query.page_size,
    });
    return sendSuccess(
      res,
      { items: result.items, summary: result.summary },
      200,
      result.meta,
    );
  } catch (error) {
    return next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const data = await deadlineService.getTaskDeadlineDetail({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      taskId: req.params.id,
      today: req.query.today,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

async function handleUpdateProgress(req, res, next) {
  try {
    const body = req.body || {};
    const data = await deadlineService.updateTaskProgress({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      taskId: req.params.id,
      newStatus: body.new_status ?? body.status,
      progressPercent: body.progress_percent ?? body.progress,
      note: body.note ?? body.result_note,
      rowVer: body.row_ver,
      today: body.today ?? req.query.today,
      lateReason: body.late_reason,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
}

router.patch("/:id/progress", handleUpdateProgress);
router.put("/:id/progress", handleUpdateProgress);

module.exports = router;
