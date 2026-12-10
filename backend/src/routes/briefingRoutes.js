/**
 * 3.2 – Tổng hợp giao ban.
 *   GET  /api/briefing/summary?from&to&field_id        số liệu (3 bảng + kết quả đối chiếu)
 *   GET  /api/briefing/summary/export?from&to&field_id tải CSV (mở bằng Excel)
 *   GET  /api/briefing/reports                         báo cáo đã lưu
 *   POST /api/briefing/reports  { title, from, to, field_id?, note?, finalize? }   (Trưởng phòng)
 *   GET  /api/briefing/reports/:id                     xem lại số liệu đã chốt
 *   GET  /api/briefing/reports/:id/export              tải CSV báo cáo đã lưu
 *   POST /api/briefing/reports/:id/finalize { note? }  chốt báo cáo (Trưởng phòng)
 */
const express = require("express");
const briefingService = require("../services/briefingService");
const { requireAuth } = require("../middleware/authMiddleware");
const { sendSuccess } = require("../utils/apiResponse");
const { getClientIp } = require("../utils/workflowHelpers");

const router = express.Router();
router.use(requireAuth);

const ctx = (req) => ({ userId: req.auth.user.user_id, roleId: req.auth.active_role.role_id });

function sendCsv(res, filename, content) {
  res.set({
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "private, no-store",
  });
  return res.send(content);
}

router.get("/summary", async (req, res, next) => {
  try {
    const data = await briefingService.getSummary({
      ...ctx(req),
      from: req.query.from,
      to: req.query.to,
      fieldId: req.query.field_id,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

router.get("/summary/export", async (req, res, next) => {
  try {
    const data = await briefingService.getSummary({
      ...ctx(req),
      from: req.query.from,
      to: req.query.to,
      fieldId: req.query.field_id,
    });
    return sendCsv(res, `giao-ban_${data.period.from}_${data.period.to}.csv`, briefingService.summaryToCsv(data));
  } catch (error) {
    return next(error);
  }
});

router.get("/reports", async (req, res, next) => {
  try {
    return sendSuccess(res, await briefingService.listReports(ctx(req)));
  } catch (error) {
    return next(error);
  }
});

router.post("/reports", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await briefingService.createReport({
      ...ctx(req),
      title: body.title,
      from: body.from,
      to: body.to,
      fieldId: body.field_id,
      note: body.note,
      finalize: body.finalize,
    });
    return sendSuccess(res, data, 201);
  } catch (error) {
    return next(error);
  }
});

router.get("/reports/:id", async (req, res, next) => {
  try {
    return sendSuccess(res, await briefingService.getReport({ ...ctx(req), reportId: req.params.id }));
  } catch (error) {
    return next(error);
  }
});

router.get("/reports/:id/export", async (req, res, next) => {
  try {
    const report = await briefingService.getReport({ ...ctx(req), reportId: req.params.id });
    return sendCsv(res, `bao-cao-giao-ban_${report.report_id}.csv`, briefingService.reportToCsv(report));
  } catch (error) {
    return next(error);
  }
});

router.post("/reports/:id/finalize", async (req, res, next) => {
  try {
    const data = await briefingService.finalizeReport({
      ...ctx(req),
      reportId: req.params.id,
      note: (req.body || {}).note,
      ipAddress: getClientIp(req),
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
