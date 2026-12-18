/**
 * Sprint 3 – gọi API điều hành:
 *   3.1 /api/tasks (giao, chuyển, hủy việc; số liệu theo dõi)
 *   3.2 /api/briefing (tổng hợp giao ban, xuất CSV, báo cáo đã lưu)
 *   3.3 /api/meetings (lịch họp)
 *   3.4 /api/quick-ask (Hỏi tình hình)
 *   LỖI-01 /api/documents/handlings/:id/status ; khóa sổ /api/documents/books/:id/status
 */
import { API_BASE_URL } from "../config/constants.js";
import { store } from "../state/store.js";
import { ApiError, apiRequest } from "./api.js";
import { mapTaskFromApi } from "./taskService.js";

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

/* ------------------------------- 3.1 ------------------------------- */
export const fetchTracking = ({ fieldId } = {}) => get(`/api/tasks/tracking${qs({ field_id: fieldId })}`);

export async function fetchTrackingTasks({ fieldId, assigneeId, status, deadline, priority, keyword } = {}) {
  const { data, meta } = await apiRequest(
    `/api/tasks${qs({
      scope: "visible",
      field_id: fieldId,
      assignee_id: assigneeId,
      status,
      deadline_state: deadline,
      priority,
      keyword,
      page_size: 100,
    })}`,
    { auth: true },
  );
  return { items: (data.items || []).map(mapTaskFromApi), summary: data.summary, total: Number(meta?.total_rows || 0) };
}

export const fetchAssignees = () => get("/api/tasks/assignees");
export const assignTask = (body) => post("/api/tasks", body);
export const reassignTask = (taskId, body) => post(`/api/tasks/${Number(taskId)}/reassign`, body);
export const cancelTask = (taskId, body) => post(`/api/tasks/${Number(taskId)}/cancel`, body);

/* ------------------------------- 3.2 ------------------------------- */
export const fetchBriefingSummary = ({ from, to, fieldId }) =>
  get(`/api/briefing/summary${qs({ from, to, field_id: fieldId })}`);
export const fetchBriefingReports = () => get("/api/briefing/reports");
export const fetchBriefingReport = (id) => get(`/api/briefing/reports/${Number(id)}`);
export const createBriefingReport = (body) => post("/api/briefing/reports", body);
export const finalizeBriefingReport = (id, note) => post(`/api/briefing/reports/${Number(id)}/finalize`, { note });

/** Tải tệp CSV có xác thực (Excel mở được tiếng Việt nhờ BOM). */
export async function downloadCsv(path, filename) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { headers: { Authorization: `Bearer ${store.sessionId}` } });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Không thể kết nối tới máy chủ để tải báo cáo.");
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new ApiError(response.status, payload?.error?.code || "API_ERROR",
      payload?.error?.message || `Không tải được báo cáo (HTTP ${response.status}).`);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const briefingSummaryCsvPath = ({ from, to, fieldId }) =>
  `/api/briefing/summary/export${qs({ from, to, field_id: fieldId })}`;
export const briefingReportCsvPath = (id) => `/api/briefing/reports/${Number(id)}/export`;

/* ------------------------------- 3.3 ------------------------------- */
export const fetchMeetings = (scope = "upcoming") => get(`/api/meetings${qs({ scope })}`);
export const fetchMeeting = (id) => get(`/api/meetings/${Number(id)}`);
export const fetchMeetingOptions = () => get("/api/meetings/options");
export const saveMeeting = (id, body) => (id ? post(`/api/meetings/${Number(id)}`, body, "PUT") : post("/api/meetings", body));
export const setMeetingStatus = (id, status, note) => post(`/api/meetings/${Number(id)}/status`, { status, note });
export const respondMeeting = (id, attendance) => post(`/api/meetings/${Number(id)}/respond`, { attendance });

/* ------------------------------- 3.4 ------------------------------- */
export const askQuestion = (question) => post("/api/quick-ask", { question });

/* ------------------------------- LỖI-01, khóa sổ ------------------------------- */
export const updateHandlingStatus = (handlingId, status, note) =>
  post(`/api/documents/handlings/${Number(handlingId)}/status`, { status, note });
export const setBookStatus = (bookId, isActive, reason) =>
  post(`/api/documents/books/${Number(bookId)}/status`, { is_active: isActive, reason });
