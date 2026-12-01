const express = require("express");
const extensionService = require("../services/extensionService");
const { requireAuth } = require("../middleware/authMiddleware");
const { sendSuccess } = require("../utils/apiResponse");

const router = express.Router();

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const result = await extensionService.listExtensions({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      roleCode: req.auth.active_role.code,
      roleLevel: req.auth.active_role.role_level,
      scope: req.query.scope,
      status: req.query.status,
      fieldId: req.query.field_id,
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

router.post("/", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await extensionService.createExtensionRequest({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      roleCode: req.auth.active_role.code,
      taskId: body.task_id,
      proposedDueDate: body.proposed_due_date ?? body.proposed_date,
      reason: body.reason,
      today: body.today ?? req.query.today,
    });
    return sendSuccess(res, data, 201);
  } catch (error) {
    return next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const data = await extensionService.getExtensionDetail({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      roleCode: req.auth.active_role.code,
      requestId: req.params.id,
      today: req.query.today,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

function makeDecisionHandler(fixedDecision = null) {
  return async (req, res, next) => {
    try {
      const body = req.body || {};
      const data = await extensionService.decideExtension({
        userId: req.auth.user.user_id,
        roleId: req.auth.active_role.role_id,
        roleCode: req.auth.active_role.code,
        requestId: req.params.id,
        decision: fixedDecision || body.decision,
        note: body.note ?? body.decision_note ?? body.reason,
        rowVer: body.row_ver,
        today: body.today ?? req.query.today,
      });
      return sendSuccess(res, data);
    } catch (error) {
      return next(error);
    }
  };
}

router.post("/:id/decide", makeDecisionHandler(null));
router.post("/:id/approve", makeDecisionHandler("APPROVE"));
router.post("/:id/reject", makeDecisionHandler("REJECT"));

module.exports = router;
