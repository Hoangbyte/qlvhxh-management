const { getPool } = require("../config/db");
const { getSessionContext } = require("../services/authService");
const { AppError } = require("../utils/apiResponse");

function extractBearerToken(req) {
  const authHeader = req.headers?.authorization;
  if (typeof authHeader !== "string") {
    return null;
  }

  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return null;
  }

  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

async function requireAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw new AppError(401, "UNAUTHORIZED", "Vui lòng đăng nhập để tiếp tục.");
    }

    const pool = await getPool();
    req.auth = await getSessionContext(pool, token, { touch: true });
    // File 16: đăng nhập bằng mật khẩu tạm thì chỉ được dùng các API /api/auth/* (xem phiên,
    // đổi mật khẩu, đăng xuất) cho tới khi đổi mật khẩu.
    if (req.auth?.user?.must_change_password && !String(req.originalUrl || "").startsWith("/api/auth/")) {
      throw new AppError(
        403,
        "PASSWORD_CHANGE_REQUIRED",
        "Bạn đang dùng mật khẩu tạm. Vui lòng đổi mật khẩu trước khi tiếp tục.",
        50403,
      );
    }
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  extractBearerToken,
  requireAuth,
};
