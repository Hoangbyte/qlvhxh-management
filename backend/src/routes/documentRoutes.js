const express = require("express");
const documentService = require("../services/documentService");
const { requireAuth } = require("../middleware/authMiddleware");
const { sendSuccess } = require("../utils/apiResponse");
const { getClientIp } = require("../utils/workflowHelpers");

const router = express.Router();

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const result = await documentService.searchDocuments({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      direction: req.query.direction,
      keyword: req.query.keyword,
      bookNumber: req.query.book_number,
      orgId: req.query.org_id,
      fieldId: req.query.field_id,
      docTypeId: req.query.doc_type_id,
      status: req.query.status,
      dateFrom: req.query.date_from,
      dateTo: req.query.date_to,
      page: req.query.page,
      pageSize: req.query.page_size,
    });
    return sendSuccess(res, result.items, 200, result.meta);
  } catch (error) {
    return next(error);
  }
});

router.get("/books", async (req, res, next) => {
  try {
    const data = await documentService.listDocumentBooks({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      direction: req.query.direction,
      bookYear: req.query.book_year,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

router.get("/registers/incoming", async (req, res, next) => {
  try {
    const data = await documentService.listIncomingRegister({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      bookYear: req.query.book_year,
      bookCode: req.query.book_code,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

router.get("/registers/outgoing", async (req, res, next) => {
  try {
    const data = await documentService.listOutgoingRegister({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      bookYear: req.query.book_year,
      bookCode: req.query.book_code,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const data = await documentService.getDocumentDetail({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      documentId: req.params.id,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

router.post("/incoming", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await documentService.createIncomingDocument({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      symbol: body.symbol,
      docTypeId: body.doc_type_id,
      summary: body.summary,
      fieldId: body.field_id,
      issuingOrgId: body.issuing_org_id,
      issuedDate: body.issued_date,
      receivedAt: body.received_at,
      signerName: body.signer_name,
      securityLevel: body.security_level,
      urgency: body.urgency,
      dueDate: body.due_date,
      ipAddress: getClientIp(req),
    });
    return sendSuccess(res, data, 201);
  } catch (error) {
    return next(error);
  }
});

async function handleUpdateIncoming(req, res, next) {
  try {
    const body = req.body || {};
    const data = await documentService.updateIncomingDocument({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      documentId: req.params.id,
      symbol: body.symbol,
      docTypeId: body.doc_type_id,
      summary: body.summary,
      fieldId: body.field_id,
      issuingOrgId: body.issuing_org_id,
      issuedDate: body.issued_date,
      signerName: body.signer_name,
      securityLevel: body.security_level,
      urgency: body.urgency,
      dueDate: body.due_date,
      ipAddress: getClientIp(req),
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
}

router.put("/incoming/:id", handleUpdateIncoming);
router.patch("/incoming/:id", handleUpdateIncoming);

router.post("/incoming/:id/register", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await documentService.registerIncomingDocument({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      documentId: req.params.id,
      bookId: body.book_id,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});
router.get("/:id/versions", async (req, res, next) => {
  try {
    const data = await documentService.listDocumentVersions({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      documentId: req.params.id,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

router.post("/outgoing/drafts", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await documentService.createOutgoingDraft({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      docTypeId: body.doc_type_id,
      summary: body.summary,
      fieldId: body.field_id,
      securityLevel: body.security_level,
      urgency: body.urgency,
      dueDate: body.due_date,
      changeNote: body.change_note,
    });
    return sendSuccess(res, data, 201);
  } catch (error) {
    return next(error);
  }
});

router.put("/outgoing/:id", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await documentService.updateOutgoingDraft({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      documentId: req.params.id,
      docTypeId: body.doc_type_id,
      summary: body.summary,
      fieldId: body.field_id,
      securityLevel: body.security_level,
      urgency: body.urgency,
      dueDate: body.due_date,
      changeNote: body.change_note,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

router.post("/outgoing/:id/submit", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await documentService.submitOutgoingDocument({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      documentId: req.params.id,
      approverUserId: body.approver_user_id,
      note: body.note,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

router.post("/outgoing/:id/review", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await documentService.reviewOutgoingDocument({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      documentId: req.params.id,
      decision: body.decision,
      reason: body.reason,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

router.post("/outgoing/:id/issue", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await documentService.issueOutgoingDocument({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      documentId: req.params.id,
      bookId: body.book_id,
      symbol: body.symbol,
      recipients: body.recipients,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});
module.exports = router;