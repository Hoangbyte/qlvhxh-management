const express = require("express");
const approvalService = require("../services/approvalService");
const { requireAuth } = require("../middleware/authMiddleware");
const { sendSuccess } = require("../utils/apiResponse");

const router = express.Router();

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const result = await approvalService.listApprovals({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      status: req.query.status,
      fieldId: req.query.field_id,
      urgency: req.query.urgency,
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
    const data = await approvalService.getApprovalDetail({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      approvalId: req.params.id,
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
      const data = await approvalService.decideApproval({
        userId: req.auth.user.user_id,
        roleId: req.auth.active_role.role_id,
        approvalId: req.params.id,
        decision: fixedDecision || body.decision,
        note: body.note ?? body.decision_note ?? body.reason,
        forwardTo: body.forward_to,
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
router.post("/:id/return", makeDecisionHandler("RETURN"));
router.post("/:id/forward", makeDecisionHandler("FORWARD"));

module.exports = router;
