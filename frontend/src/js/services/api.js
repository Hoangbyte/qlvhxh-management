import { API_BASE_URL } from "../config/constants.js";
import { store } from "../state/store.js";

export class ApiError extends Error {
  constructor(status, code, message, sqlError = undefined) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.sqlError = sqlError;
  }
}

let onUnauthorizedCallback = null;

export function setUnauthorizedHandler(fn) {
  onUnauthorizedCallback = typeof fn === "function" ? fn : null;
}

/**
 * Hàm gọi API thống nhất theo quy ước docs/API_CONVENTION.md:
 * - Gửi Header Authorization: Bearer <session_id> khi auth = true
 * - Chuẩn hóa phản hồi { success, data, meta } hoặc { success: false, error: { code, message, sql_error } }
 */
export async function apiRequest(path, { auth = false, skipUnauthorizedHook = false, ...options } = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (auth && store.sessionId) {
    headers.set("Authorization", `Bearer ${store.sessionId}`);
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Không thể kết nối tới máy chủ backend. Vui lòng kiểm tra server và cấu hình CORS.",
    );
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError(
      response.status,
      "INVALID_RESPONSE",
      "Máy chủ trả về dữ liệu phản hồi không hợp lệ.",
    );
  }

  if (!response.ok || payload?.success !== true) {
    const code = payload?.error?.code || "API_ERROR";
    const message =
      payload?.error?.message || `Máy chủ phản hồi lỗi HTTP ${response.status}.`;
    const sqlError = payload?.error?.sql_error;

    if (response.status === 401 && auth && !skipUnauthorizedHook && onUnauthorizedCallback) {
      onUnauthorizedCallback(message);
    }

    throw new ApiError(response.status, code, message, sqlError);
  }

  return {
    data: payload.data,
    meta: payload.meta,
  };
}
