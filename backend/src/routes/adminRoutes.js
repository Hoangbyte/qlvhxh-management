/**
 * /api/admin – Quản trị tài khoản, nhật ký thao tác, khôi phục dữ liệu mẫu (bổ sung, CSDL file 16, 18).
 */
const express = require("express");
const adminService = require("../services/adminService");
const { requireAuth } = require("../middleware/authMiddleware");
const { sendSuccess } = require("../utils/apiResponse");
const { getClientIp } = require("../utils/workflowHelpers");

const router = express.Router();
router.use(requireAuth);

function ctx(req) {
  return { userId: req.auth.user.user_id, roleId: req.auth.active_role.role_id, ipAddress: getClientIp(req) };
}

function wrap(handler, status = 200) {
  return async (req, res, next) => {
    try {
      const result = await handler(req);
      if (result && result.__meta) {
        const { __meta, ...data } = result;
        return sendSuccess(res, data, status, __meta);
      }
      return sendSuccess(res, result, status);
    } catch (error) {
      return next(error);
    }
  };
}

// Danh sách tài khoản + danh mục vai trò, lĩnh vực (F26 X)
router.get("/users", wrap((req) => adminService.listUsers(ctx(req))));

// Tạo tài khoản. Body: username, full_name, role_ids[], default_role_id?, position_title?, email?, phone?,
// leader_field_ids[]? -> trả temp_password MỘT lần
router.post("/users", wrap((req) => adminService.createUser({ ...ctx(req), body: req.body || {} }), 201));

// Sửa hồ sơ. Body: full_name, position_title?, email?, phone?, leader_field_ids[]?
router.put("/users/:id", wrap((req) => adminService.updateUser({ ...ctx(req), targetUserId: req.params.id, body: req.body || {} })));

// Cấp lại mật khẩu tạm -> trả temp_password MỘT lần, đăng xuất mọi phiên của người đó
router.post("/users/:id/reset-password", wrap((req) => adminService.resetPassword({ ...ctx(req), targetUserId: req.params.id })));

// Khóa / mở khóa. Body: is_active (bool), reason (bắt buộc khi khóa)
router.post("/users/:id/status", wrap((req) =>
  adminService.setUserActive({
    ...ctx(req),
    targetUserId: req.params.id,
    isActive: req.body?.is_active,
    reason: req.body?.reason,
  })));

// Nhật ký thao tác (F25 X). Query: from_date, to_date, actor_id, action, entity_type, entity_id, keyword, page, page_size
router.get("/audit-logs", wrap(async (req) => {
  const r = await adminService.searchAuditLogs({ ...ctx(req), query: req.query || {} });
  return { items: r.items, actions: r.actions, __meta: r.meta };
}));

// Khôi phục dữ liệu mẫu (F26 D, chỉ khi DEMO_MODE = 1 ở cả máy chủ và CSDL)
router.get("/demo-data", wrap((req) => adminService.demoSnapshotInfo(ctx(req))));
router.post("/demo-data/reset", wrap((req) =>
  adminService.resetDemoData({ ...ctx(req), envDemoMode: String(process.env.DEMO_MODE ?? "1").trim() === "1" })));

module.exports = router;
