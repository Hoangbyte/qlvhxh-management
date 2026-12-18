const express = require("express");
const directionService = require("../services/directionService");
const { requireAuth } = require("../middleware/authMiddleware");
const { sendSuccess } = require("../utils/apiResponse");

const router = express.Router();

router.use(requireAuth);

router.get("/recipients", async (req, res, next) => {
  try {
    const data = await directionService.listDirectionRecipients({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      roleCode: req.auth.active_role.code,
      fieldId: req.query.field_id,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const result = await directionService.listDirectionQueue({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      roleCode: req.auth.active_role.code,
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
    const data = await directionService.getDirectionDetail({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      roleCode: req.auth.active_role.code,
      handlingId: req.params.id,
      today: req.query.today,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

async function handleDirectFromQueue(req, res, next) {
  try {
    const body = req.body || {};
    const data = await directionService.directFromQueue({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      roleCode: req.auth.active_role.code,
      handlingId: req.params.id,
      toUserId: body.to_user_id,
      handlingType: body.handling_type || "MAIN",
      instruction: body.instruction,
      dueDate: body.due_date,
      rowVer: body.row_ver,
      today: body.today ?? req.query.today,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
}

router.post("/:id/direct", handleDirectFromQueue);
router.post("/:id/decide", handleDirectFromQueue);

router.post("/document/:documentId", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await directionService.directDocument({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      documentId: req.params.documentId,
      toUserId: body.to_user_id,
      handlingType: body.handling_type || "MAIN",
      instruction: body.instruction,
      dueDate: body.due_date,
      rowVer: body.row_ver,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
