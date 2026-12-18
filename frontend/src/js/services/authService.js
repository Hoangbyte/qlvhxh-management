import { apiRequest } from "./api.js";

export async function loginWithCredentials({ username, password, roleId, roleCode }) {
  const { data } = await apiRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      username,
      password,
      ...(roleId ? { role_id: roleId } : {}),
      ...(roleCode ? { role_code: roleCode } : {}),
    }),
  });
  return data;
}

export async function fetchCurrentSession() {
  const { data } = await apiRequest("/api/auth/me", {
    auth: true,
    skipUnauthorizedHook: true,
  });
  return data;
}

export async function switchUserRole(roleId) {
  const { data } = await apiRequest("/api/auth/switch-role", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ role_id: Number(roleId) }),
  });
  return data;
}

export async function fetchUserPermissions() {
  const { data } = await apiRequest("/api/auth/permissions", {
    auth: true,
  });
  return data;
}

export async function logoutSession() {
  const { data } = await apiRequest("/api/auth/logout", {
    method: "POST",
    auth: true,
    skipUnauthorizedHook: true,
  });
  return data;
}

/** Chế độ trình diễn: danh sách tài khoản mẫu (trả rỗng khi DEMO_MODE tắt). */
export async function fetchDemoAccounts() {
  const { data } = await apiRequest("/api/auth/demo-accounts");
  return data;
}

/** Chế độ trình diễn: đăng nhập nhanh không cần mật khẩu bằng tài khoản mẫu. */
export async function demoLogin({ userId, roleId }) {
  const { data } = await apiRequest("/api/auth/demo-login", {
    method: "POST",
    body: JSON.stringify({ user_id: Number(userId), ...(roleId ? { role_id: Number(roleId) } : {}) }),
  });
  return data;
}
