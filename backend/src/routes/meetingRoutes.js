/**
 * 3.3 – Lịch họp lãnh đạo.
 *   GET  /api/meetings?scope=upcoming|past|all&from&to   danh sách cuộc họp được xem
 *   GET  /api/meetings/options                             cán bộ để chọn chủ trì / thành phần
 *   GET  /api/meetings/:id                                 chi tiết (thành phần, tài liệu, việc sau họp)
 *   POST /api/meetings                                     lập lịch (TP, PTP)
 *   PUT  /api/meetings/:id                                 sửa lịch
 *   POST /api/meetings/:id/status   { status: DONE|CANCELLED, note }
 *   POST /api/meetings/:id/respond  { attendance: ACCEPTED|DECLINED }
 */
const express = require("express");
const meetingService = require("../services/meetingService");
const { requireAuth } = require("../middleware/authMiddleware");
const { sendSuccess } = require("../utils/apiResponse");
const { getClientIp } = require("../utils/workflowHelpers");

const router = express.Router();
router.use(requireAuth);

const ctx = (req) => ({ userId: req.auth.user.user_id, roleId: req.auth.active_role.role_id });

router.get("/", async (req, res, next) => {
  try {
    void meetingService.generateReminders().catch(() => {});
    const data = await meetingService.listMeetings({
      ...ctx(req),
      scope: req.query.scope,
      from: req.query.from,
      to: req.query.to,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

router.get("/options", async (req, res, next) => {
  try {
    return sendSuccess(res, await meetingService.listMeetingOptions(ctx(req)));
  } catch (error) {
    return next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    return sendSuccess(res, await meetingService.getMeeting({ ...ctx(req), meetingId: req.params.id }));
  } catch (error) {
    return next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const data = await meetingService.saveMeeting({ ...ctx(req), body: req.body, ipAddress: getClientIp(req) });
    return sendSuccess(res, data, 201);
  } catch (error) {
    return next(error);
  }
});

router.put("/:id", async (req, res, next) => {
  try {
    const data = await meetingService.saveMeeting({
      ...ctx(req),
      meetingId: req.params.id,
      body: req.body,
      ipAddress: getClientIp(req),
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

router.post("/:id/status", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await meetingService.setMeetingStatus({
      ...ctx(req),
      meetingId: req.params.id,
      status: body.status,
      note: body.note,
      ipAddress: getClientIp(req),
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

router.post("/:id/respond", async (req, res, next) => {
  try {
    const data = await meetingService.respondMeeting({
      ...ctx(req),
      meetingId: req.params.id,
      attendance: (req.body || {}).attendance,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
