const express = require("express");
const meetingService = require("../services/meetingService");
const { requireAuth } = require("../middleware/authMiddleware");
const sprint1Service = require("../services/sprint1Service");
const { sendSuccess } = require("../utils/apiResponse");

const router = express.Router();
const dashboardRouter = express.Router();
const documentsRouter = express.Router();
const notificationsRouter = express.Router();

dashboardRouter.use(requireAuth);
documentsRouter.use(requireAuth);
notificationsRouter.use(requireAuth);

dashboardRouter.get("/today", async (req, res, next) => {
  try {
    const data = await sprint1Service.getTodayCards({
      auth: req.auth,
      today: req.query.today,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

dashboardRouter.get("/today/pending-signatures", async (req, res, next) => {
  try {
    const result = await sprint1Service.listPendingSignatures({
      auth: req.auth,
      page: req.query.page,
      pageSize: req.query.page_size,
    });
    return sendSuccess(res, { items: result.items }, 200, result.meta);
  } catch (error) {
    return next(error);
  }
});

dashboardRouter.get("/today/needs-direction", async (req, res, next) => {
  try {
    const result = await sprint1Service.listDirectionDocuments({
      auth: req.auth,
      page: req.query.page,
      pageSize: req.query.page_size,
    });
    return sendSuccess(res, { items: result.items }, 200, result.meta);
  } catch (error) {
    return next(error);
  }
});

dashboardRouter.get("/waiting-documents", async (req, res, next) => {
  try {
    const result = await sprint1Service.listWaitingDocuments({
      auth: req.auth,
      page: req.query.page,
      pageSize: req.query.page_size,
    });
    return sendSuccess(res, { items: result.items }, 200, result.meta);
  } catch (error) {
    return next(error);
  }
});

documentsRouter.get("/:id", async (req, res, next) => {
  try {
    const data = await sprint1Service.getDocumentDetail({
      auth: req.auth,
      documentId: req.params.id,
      ip: req.ip,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

notificationsRouter.get("/", async (req, res, next) => {
  try {
    // 3.1 / 3.3: sinh cảnh báo hạn nhiệm vụ và nhắc lịch họp trước khi đọc (chống trùng bằng dedupe_key)
    await meetingService.generateReminders().catch(() => null);
    const result = await sprint1Service.listNotifications({
      auth: req.auth,
      page: req.query.page,
      pageSize: req.query.page_size,
      isRead: req.query.is_read,
    });
    return sendSuccess(
      res,
      { items: result.items, unread_total: result.unread_total },
      200,
      result.meta,
    );
  } catch (error) {
    return next(error);
  }
});

notificationsRouter.patch("/:id/read", async (req, res, next) => {
  try {
    const data = await sprint1Service.markNotificationRead({
      auth: req.auth,
      notificationId: req.params.id,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

notificationsRouter.post("/read-all", async (req, res, next) => {
  try {
    const data = await sprint1Service.markAllNotificationsRead({
      auth: req.auth,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

router.use("/dashboard", dashboardRouter);
router.use("/documents", documentsRouter);
router.use("/notifications", notificationsRouter);

module.exports = router;
