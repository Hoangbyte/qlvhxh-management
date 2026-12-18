/**
 * /api/drafting – Soạn thảo văn bản theo mẫu NĐ 30/2020/NĐ-CP (bổ sung, không dùng AI).
 */
const express = require("express");
const draftingService = require("../services/draftingService");
const { requireAuth } = require("../middleware/authMiddleware");
const { sendSuccess } = require("../utils/apiResponse");
const { getClientIp } = require("../utils/workflowHelpers");

const router = express.Router();
router.use(requireAuth);

function ctx(req) {
  return { userId: req.auth.user.user_id, roleId: req.auth.active_role.role_id, ipAddress: getClientIp(req) };
}

function sendDocx(res, { buffer, fileName }) {
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`);
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).send(buffer);
}

// 7 mẫu văn bản: mã, tên, dùng khi nào, nội dung mặc định
router.get("/templates", (req, res) => sendSuccess(res, { templates: draftingService.listTemplates() }));

// Kiểm tra thể thức. Body: template_code, content
router.post("/check", (req, res, next) => {
  try {
    const body = req.body || {};
    return sendSuccess(res, draftingService.check({ templateCode: body.template_code, content: body.content }));
  } catch (error) {
    return next(error);
  }
});

// Xuất .docx từ nội dung đang soạn. Body: template_code, content
router.post("/export", async (req, res, next) => {
  try {
    const body = req.body || {};
    return sendDocx(res, await draftingService.exportDocx({ ...ctx(req), templateCode: body.template_code, content: body.content }));
  } catch (error) {
    return next(error);
  }
});

// Lưu thành dự thảo văn bản đi mới. Body: template_code, content, field_id, urgency?
router.post("/documents", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await draftingService.createDraft({
      ...ctx(req),
      templateCode: body.template_code,
      content: body.content,
      fieldId: body.field_id,
      urgency: body.urgency,
    });
    return sendSuccess(res, data, 201);
  } catch (error) {
    return next(error);
  }
});

router.get("/documents/:id", async (req, res, next) => {
  try {
    return sendSuccess(res, await draftingService.getDraft({ ...ctx(req), documentId: req.params.id }));
  } catch (error) {
    return next(error);
  }
});

// Lưu lại nội dung dự thảo. Body: template_code, content
router.put("/documents/:id", async (req, res, next) => {
  try {
    const body = req.body || {};
    return sendSuccess(
      res,
      await draftingService.updateDraft({ ...ctx(req), documentId: req.params.id, templateCode: body.template_code, content: body.content }),
    );
  } catch (error) {
    return next(error);
  }
});

// Gửi văn bản xuống cấp dưới. Body: to_user_ids[], purpose (INFO | HANDLE | TASK), instruction?, due_date?, task_title?
// Dùng được cho văn bản đi (soạn ở đây) và văn bản đến (đã vào sổ).
router.post("/documents/:id/send", async (req, res, next) => {
  try {
    const b = req.body || {};
    const data = await draftingService.sendDown({
      ...ctx(req),
      documentId: req.params.id,
      toUserIds: b.to_user_ids,
      purpose: b.purpose,
      instruction: b.instruction,
      dueDate: b.due_date,
      taskTitle: b.task_title,
    });
    return sendSuccess(res, data, 201);
  } catch (error) {
    return next(error);
  }
});

router.get("/documents/:id/sends", async (req, res, next) => {
  try {
    return sendSuccess(res, { sends: await draftingService.listSends({ ...ctx(req), documentId: req.params.id }) });
  } catch (error) {
    return next(error);
  }
});

router.get("/documents/:id/export", async (req, res, next) => {
  try {
    return sendDocx(res, await draftingService.exportSavedDocx({ ...ctx(req), documentId: req.params.id }));
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
