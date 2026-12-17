/**
 * Gọi API phần bổ sung (CSDL file 16, 18):
 *   - Vòng đời nhiệm vụ: /api/tasks/:id/lifecycle|accept|return|submit-result|evaluate|subtasks, /api/tasks/my-queue
 *   - Tài khoản: /api/auth/change-password, /api/admin/users..., /api/admin/audit-logs, /api/admin/demo-data
 *   - Soạn thảo NĐ 30: /api/drafting/...
 */
import { API_BASE_URL } from "../config/constants.js";
import { store } from "../state/store.js";
import { ApiError, apiRequest } from "./api.js";

const post = (path, body, method = "POST") =>
  apiRequest(path, { auth: true, method, body: JSON.stringify(body || {}) }).then((r) => r.data);
const get = (path) => apiRequest(path, { auth: true }).then((r) => r.data);

function qs(params) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== "") p.set(k, String(v).trim());
  }
  const text = p.toString();
  return text ? `?${text}` : "";
}

/* ----------------------------- Vòng đời nhiệm vụ ----------------------------- */
export const fetchTaskLifecycle = (id) => get(`/api/tasks/${Number(id)}/lifecycle`);
export const fetchMyQueue = () => get("/api/tasks/my-queue");
export const acceptTask = (id, rowVer) => post(`/api/tasks/${Number(id)}/accept`, { row_ver: rowVer });
export const returnTask = (id, reason, rowVer) => post(`/api/tasks/${Number(id)}/return`, { reason, row_ver: rowVer });
export const submitTaskResult = (id, body) => post(`/api/tasks/${Number(id)}/submit-result`, body);
export const evaluateTaskResult = (id, decision, note, rowVer) =>
  post(`/api/tasks/${Number(id)}/evaluate`, { decision, note, row_ver: rowVer });
export const createSubtask = (id, body) => post(`/api/tasks/${Number(id)}/subtasks`, body);

/* ----------------------------- Tài khoản, nhật ký ----------------------------- */
export const changePassword = (currentPassword, newPassword) =>
  post("/api/auth/change-password", { current_password: currentPassword, new_password: newPassword });
export const fetchAdminUsers = () => get("/api/admin/users");
export const createAdminUser = (body) => post("/api/admin/users", body);
export const updateAdminUser = (id, body) => post(`/api/admin/users/${Number(id)}`, body, "PUT");
export const resetAdminPassword = (id) => post(`/api/admin/users/${Number(id)}/reset-password`, {});
export const setAdminUserActive = (id, isActive, reason) =>
  post(`/api/admin/users/${Number(id)}/status`, { is_active: isActive, reason });
export async function fetchAuditLogs(filters = {}) {
  const { data, meta } = await apiRequest(`/api/admin/audit-logs${qs(filters)}`, { auth: true });
  return { ...data, meta };
}
export const fetchDemoInfo = () => get("/api/admin/demo-data");
export const resetDemoData = () => post("/api/admin/demo-data/reset", {});

/* ----------------------------- Soạn thảo NĐ 30 ----------------------------- */
export const fetchTemplates = () => get("/api/drafting/templates").then((d) => d.templates || []);
export const checkDraftFormat = (templateCode, content) => post("/api/drafting/check", { template_code: templateCode, content });
export const createDraftDocument = (body) => post("/api/drafting/documents", body);
export const fetchDraftDocument = (id) => get(`/api/drafting/documents/${Number(id)}`);
export const sendDocumentDown = (id, body) => post(`/api/drafting/documents/${Number(id)}/send`, body);
export const fetchDocumentSends = (id) => get(`/api/drafting/documents/${Number(id)}/sends`).then((d) => d.sends || []);
export const saveDraftDocument = (id, templateCode, content) =>
  post(`/api/drafting/documents/${Number(id)}`, { template_code: templateCode, content }, "PUT");

/** Tải tệp nhị phân (.docx) từ API rồi cho trình duyệt lưu. */
async function downloadBinary(path, { method = "GET", body, fallbackName = "van-ban.docx" } = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${store.sessionId}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Không thể kết nối tới máy chủ để tải tệp.");
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new ApiError(response.status, payload?.error?.code || "API_ERROR",
      payload?.error?.message || `Không tải được tệp (HTTP ${response.status}).`);
  }
  const disposition = response.headers.get("content-disposition") || "";
  const match = disposition.match(/filename="([^"]+)"/);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = match ? match[1] : fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const exportDraftDocx = (templateCode, content) =>
  downloadBinary("/api/drafting/export", { method: "POST", body: { template_code: templateCode, content } });
export const exportSavedDraftDocx = (id) => downloadBinary(`/api/drafting/documents/${Number(id)}/export`);
