import {
  DEADLINE_BADGE_CLASS,
  DEADLINE_SHORT_LABELS,
  DEFAULT_DUE_SOON_DAYS,
} from "../config/constants.js";

export function getTodayMidnight() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export function addDaysFromToday(offsetDays) {
  const d = getTodayMidnight();
  d.setDate(d.getDate() + offsetDays);
  return d;
}

export function parseDateOnly(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  const parts = String(value).slice(0, 10).split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function formatDate(value) {
  const d = value instanceof Date ? value : parseDateOnly(value);
  if (!d || Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("vi-VN");
}

export function formatDateTime(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (!d || Number.isNaN(d.getTime())) return "—";
  return `${d.toLocaleDateString("vi-VN")} ${d.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

/**
 * Đếm ngày làm việc cơ bản (Thứ 2 – Thứ 6, không tự suy đoán ngày lễ)
 * dùng dự phòng khi dữ liệu chưa có working_days_left từ backend.
 */
export function calcWorkingDaysLeft(dueDate) {
  const t0 = getTodayMidnight();
  let count = 0;
  const cur = new Date(t0);
  while (cur < dueDate) {
    cur.setDate(cur.getDate() + 1);
    const dayOfWeek = cur.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      count += 1;
    }
  }
  return count;
}

export function getTaskDeadlineState(task, dueSoonThreshold = DEFAULT_DUE_SOON_DAYS) {
  if (task.deadline_state) return task.deadline_state;
  if (task.st === "DONE") return "DONE";
  if (task.st === "CANCELLED") return "CANCELLED";
  const t0 = getTodayMidnight();
  if (!task.due) return "ON_TRACK";
  if (task.due < t0) return "OVERDUE";
  return calcWorkingDaysLeft(task.due) <= dueSoonThreshold ? "DUE_SOON" : "ON_TRACK";
}

export function getTaskDeadlineLabel(task) {
  if (task.deadline_label) return task.deadline_label;
  const state = getTaskDeadlineState(task);
  const t0 = getTodayMidnight();
  if (state === "DONE") return "Đã hoàn thành";
  if (state === "CANCELLED") return "Đã hủy";
  if (state === "OVERDUE") {
    const lateDays = task.due ? Math.round((t0 - task.due) / 864e5) : 0;
    return lateDays > 0 ? `Quá hạn ${lateDays} ngày` : "Quá hạn";
  }
  const left = task.due ? calcWorkingDaysLeft(task.due) : 0;
  if (state === "DUE_SOON") {
    return left === 0 ? "Hạn hôm nay" : `Còn ${left} ngày làm việc`;
  }
  return `Còn ${left} ngày làm việc`;
}

export function getTaskDeadlineBadge(task) {
  const state = getTaskDeadlineState(task);
  return {
    text: DEADLINE_SHORT_LABELS[state] || state,
    variant: DEADLINE_BADGE_CLASS[state] || "",
  };
}

export function timeAgo(hours) {
  if (hours < 1) return "Vừa xong";
  if (hours < 24) return `${Math.round(hours)} giờ trước`;
  return `${Math.round(hours / 24)} ngày trước`;
}

/**
 * Hiển thị thời điểm lấy từ CSDL. Cột DATETIME2 lưu giờ địa phương nhưng driver mssql trả về
 * kèm "Z", nên lấy nguyên phần ngày giờ trong chuỗi, không đổi múi giờ lần nữa.
 */
export function formatDbDateTime(value) {
  if (!value) return "—";
  const text = typeof value === "string" ? value : new Date(value).toISOString();
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(text);
  if (!m) return "—";
  return m[4] ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : `${m[3]}/${m[2]}/${m[1]}`;
}

/** Số giờ đã trôi qua kể từ thời điểm lưu trong CSDL (giờ địa phương). */
export function hoursSinceDb(value) {
  if (!value) return 0;
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(value));
  if (!m) return 0;
  const local = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return Math.max(0, (Date.now() - local.getTime()) / 3600000);
}
