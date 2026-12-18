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
      urgency: req.query.urgency,
      bookId: req.query.book_id,
      year: req.query.year,
      page: req.query.page,
      pageSize: req.query.page_size,
    });
    return sendSuccess(res, result.items, 200, result.meta);
  } catch (error) {
    return next(error);
  }
});

router.get("/lookups", async (req, res, next) => {
  try {
    const data = await documentService.listDocumentLookups({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
    });
    return sendSuccess(res, data);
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

// LỖI-01 – Cập nhật trạng thái xử lý hồ sơ. Body: { status: IN_PROGRESS | DONE, note }
router.post("/handlings/:id/status", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await documentService.updateHandlingStatus({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      handlingId: req.params.id,
      status: body.status,
      note: body.note,
      ipAddress: getClientIp(req),
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

// Khóa / mở lại sổ. Body: { is_active: boolean, reason }
router.post("/books/:id/status", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await documentService.setBookStatus({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      bookId: req.params.id,
      isActive: body.is_active,
      reason: body.reason,
      ipAddress: getClientIp(req),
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

// 2.1.3 – Tiếp nhận văn bản đến (sp_receive_incoming).
// Body: doc_type_id, field_id, summary, issuing_org_id (bắt buộc);
//       symbol, issued_date (thiếu thì phải có verification_note);
//       received_at, signer_name, security_level | access_class + state_secret_level,
//       urgency, due_date, page_count, copy_count, received_via, note,
//       add_receipt_if_duplicate, register, book_id, request_key.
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
      accessClass: body.access_class,
      stateSecretLevel: body.state_secret_level,
      urgency: body.urgency,
      dueDate: body.due_date,
      pageCount: body.page_count,
      copyCount: body.copy_count,
      receivedVia: body.received_via,
      note: body.note,
      verificationNote: body.verification_note,
      addReceiptIfDuplicate: body.add_receipt_if_duplicate,
      register: body.register,
      bookId: body.book_id,
      requestKey: body.request_key,
      ipAddress: getClientIp(req),
    });
    return sendSuccess(res, data, data.is_duplicate ? 200 : 201);
  } catch (error) {
    return next(error);
  }
});

// 2.1.3 – Sửa văn bản đến (sp_update_incoming). Trường bỏ trống = giữ nguyên.
// Đã vào sổ: không sửa được cơ quan ban hành, số ký hiệu, ngày văn bản, ngày nhận; bắt buộc "reason".
// Gửi kèm row_ver (lấy từ GET /api/documents/:id) để chống ghi đè khi hai người cùng sửa.
async function handleUpdateIncoming(req, res, next) {
  try {
    const body = req.body || {};
    const data = await documentService.updateIncomingDocument({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      documentId: req.params.id,
      rowVer: body.row_ver,
      reason: body.reason,
      symbol: body.symbol,
      docTypeId: body.doc_type_id,
      summary: body.summary,
      fieldId: body.field_id,
      issuingOrgId: body.issuing_org_id,
      issuedDate: body.issued_date,
      receivedAt: body.received_at,
      signerName: body.signer_name,
      securityLevel: body.security_level,
      accessClass: body.access_class,
      stateSecretLevel: body.state_secret_level,
      urgency: body.urgency,
      dueDate: body.due_date,
      pageCount: body.page_count,
      copyCount: body.copy_count,
      receivedVia: body.received_via,
      note: body.note,
      ipAddress: getClientIp(req),
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
}

router.put("/incoming/:id", handleUpdateIncoming);
router.patch("/incoming/:id", handleUpdateIncoming);

// 2.1.3 – Xác minh văn bản đến thiếu số ký hiệu / ngày (sp_verify_incoming).
router.post("/incoming/:id/verify", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await documentService.verifyIncomingDocument({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      documentId: req.params.id,
      verificationNote: body.verification_note,
      symbol: body.symbol,
      issuedDate: body.issued_date,
      ipAddress: getClientIp(req),
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});

// 2.1.3 – Vào sổ văn bản đến. book_id bỏ trống = tự chọn sổ đến của năm nhận.
router.post("/incoming/:id/register", async (req, res, next) => {
  try {
    const body = req.body || {};
    const data = await documentService.registerIncomingDocument({
      userId: req.auth.user.user_id,
      roleId: req.auth.active_role.role_id,
      documentId: req.params.id,
      bookId: body.book_id,
      requestKey: body.request_key,
      ipAddress: getClientIp(req),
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
      reason: body.reason ?? body.note,
      forwardTo: body.forward_to,
      rowVer: body.row_ver,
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
      ipAddress: req.ip,
    });
    return sendSuccess(res, data);
  } catch (error) {
    return next(error);
  }
});
module.exports = router;