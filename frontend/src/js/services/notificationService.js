/**
 * Thông báo và số liệu "Hôm nay" lấy từ API thật (thay cho dữ liệu demo cũ).
 *   GET   /api/notifications                 danh sách + unread_total
 *   PATCH /api/notifications/:id/read        đánh dấu một thông báo đã đọc
 *   POST  /api/notifications/read-all        đánh dấu tất cả đã đọc
 *   GET   /api/dashboard/today               các ô số liệu Hôm nay
 *   GET   /api/dashboard/waiting-documents   hồ sơ chờ tôi xử lý
 *   GET   /api/dashboard/today/needs-direction  văn bản cần chỉ đạo (lãnh đạo)
 */
import { apiRequest } from "./api.js";

export async function fetchNotifications({ pageSize = 20 } = {}) {
  const { data, meta } = await apiRequest(`/api/notifications?page_size=${pageSize}`, {
    auth: true,
  });
  return {
    items: data?.items || [],
    unreadTotal: Number(data?.unread_total || 0),
    total: Number(meta?.total_rows || 0),
  };
}

export async function markNotificationRead(notificationId) {
  await apiRequest(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {
    auth: true,
    method: "PATCH",
  });
}

export async function markAllNotificationsRead() {
  await apiRequest("/api/notifications/read-all", { auth: true, method: "POST" });
}

export async function fetchTodayCards() {
  const { data } = await apiRequest("/api/dashboard/today", { auth: true });
  return data?.cards || {};
}

export async function fetchWaitingDocuments({ pageSize = 50 } = {}) {
  const { data, meta } = await apiRequest(
    `/api/dashboard/waiting-documents?page_size=${pageSize}`,
    { auth: true },
  );
  return { items: data?.items || [], total: Number(meta?.total_rows || 0) };
}

export async function fetchDirectionDocuments({ pageSize = 50 } = {}) {
  const { data, meta } = await apiRequest(
    `/api/dashboard/today/needs-direction?page_size=${pageSize}`,
    { auth: true },
  );
  return { items: data?.items || [], total: Number(meta?.total_rows || 0) };
}
