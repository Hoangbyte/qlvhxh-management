import { esc } from "../utils/dom.js";

const STORAGE_KEY = "qlvhxh.meetings.v1";
const pad = (n) => String(n).padStart(2, "0");
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => dateKey(new Date());
const parseLocal = (value) => {
  const [y, m, d] = String(value || "").split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d) : new Date();
};
const formatDate = (value) => parseLocal(value).toLocaleDateString("vi-VN", {
  weekday: "short", day: "2-digit", month: "2-digit", year: "numeric",
});
const formatTime = (value) => String(value || "").slice(0, 5);
const uid = () => globalThis.crypto?.randomUUID?.() || `mtg-${Date.now()}-${Math.random().toString(36).slice(2)}`;

function loadMeetings() {
  try {
    const rows = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}
function saveMeetings(rows) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
}
function escapeAttr(value) { return esc(String(value ?? "")); }
function statusOf(item) {
  if (item.status === "CANCELLED") return ["Đã hủy", "cancelled"];
  if (item.status === "DONE") return ["Đã kết thúc", "done"];
  if (`${item.date}T${item.endTime}` < `${today()}T${new Date().toTimeString().slice(0,5)}`) return ["Đã qua", "done"];
  return ["Sắp diễn ra", "upcoming"];
}
function meetingRow(item) {
  const [status, cls] = statusOf(item);
  return `<article class="meeting-row">
    <div class="meeting-date"><strong>${escapeAttr(item.startTime)}</strong><span>${escapeAttr(item.date)}</span></div>
    <div class="meeting-info">
      <div class="meeting-title-line"><strong>${escapeAttr(item.title)}</strong><span class="meeting-status ${cls}">${status}</span></div>
      <p>${escapeAttr(item.location || "Chưa xác định địa điểm")} · ${escapeAttr(item.organizer || "Chưa phân công chủ trì")}</p>
      <small>${escapeAttr(item.attendees || "Chưa cập nhật thành phần")} ${item.reminder ? `· Nhắc trước ${item.reminder} phút` : ""}</small>
      ${item.notes ? `<p class="meeting-notes">${escapeAttr(item.notes)}</p>` : ""}
    </div>
    <div class="meeting-actions">
      <button class="btn sm" data-action="edit-meeting" data-id="${escapeAttr(item.id)}">Sửa</button>
      <button class="btn sm" data-action="delete-meeting" data-id="${escapeAttr(item.id)}">Xóa</button>
    </div>
  </article>`;
}
function monthLabel(date) {
  return date.toLocaleDateString("vi-VN", { month: "long", year: "numeric" });
}
function renderCalendar(rows, cursor) {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    const key = dateKey(day);
    const count = rows.filter((m) => m.date === key && m.status !== "CANCELLED").length;
    cells.push(`<button type="button" class="calendar-day ${day.getMonth() !== cursor.getMonth() ? "muted" : ""} ${key === today() ? "is-today" : ""} ${key === storeSelectedDate ? "selected" : ""}" data-action="select-meeting-day" data-date="${key}">
      <span>${day.getDate()}</span>${count ? `<i>${count} cuộc họp</i>` : ""}
    </button>`);
  }
  return `<div class="meeting-calendar">
    <div class="calendar-week">${["T2","T3","T4","T5","T6","T7","CN"].map((d) => `<span>${d}</span>`).join("")}</div>
    <div class="calendar-grid">${cells.join("")}</div>
  </div>`;
}
let storeSelectedDate = today();
let storeCursor = parseLocal(today());
let editingId = null;
let showForm = false;

function renderForm(item = {}) {
  return `<section class="pn meeting-form-panel" id="meeting-editor">
    <h2>${item.id ? "Cập nhật cuộc họp" : "Tạo lịch họp mới"}</h2>
    <form class="fm" data-form="meeting">
      <div class="fm-grid-2">
        <label class="fm-col">Tên cuộc họp *<input name="title" required maxlength="180" value="${escapeAttr(item.title)}" placeholder="Ví dụ: Giao ban lãnh đạo tuần"/></label>
        <label class="fm-col">Chủ trì<input name="organizer" maxlength="120" value="${escapeAttr(item.organizer)}" placeholder="Họ và tên"/></label>
        <label class="fm-col">Ngày họp *<input type="date" name="date" required value="${escapeAttr(item.date || storeSelectedDate || today())}"/></label>
        <label class="fm-col">Địa điểm<input name="location" maxlength="180" value="${escapeAttr(item.location)}" placeholder="Phòng họp / địa chỉ"/></label>
        <label class="fm-col">Bắt đầu *<input type="time" name="startTime" required value="${escapeAttr(item.startTime || "08:00")}"/></label>
        <label class="fm-col">Kết thúc *<input type="time" name="endTime" required value="${escapeAttr(item.endTime || "09:00")}"/></label>
        <label class="fm-col">Thành phần tham dự<input name="attendees" maxlength="500" value="${escapeAttr(item.attendees)}" placeholder="Lãnh đạo, trưởng các bộ phận..."/></label>
        <label class="fm-col">Nhắc trước
          <select name="reminder">
            ${[0,5,10,15,30,60,1440].map((n) => `<option value="${n}" ${(Number(item.reminder ?? 15) === n) ? "selected" : ""}>${n === 0 ? "Không nhắc" : n === 1440 ? "1 ngày" : `${n} phút`}</option>`).join("")}
          </select>
        </label>
      </div>
      <label class="fm-col">Nội dung / ghi chú<textarea name="notes" rows="3" maxlength="2000" placeholder="Nội dung chuẩn bị, tài liệu cần mang theo...">${escapeAttr(item.notes)}</textarea></label>
      <div class="btn-row-wrap">
        <span class="mu">* Trường bắt buộc. Dữ liệu lịch được lưu trên trình duyệt này.</span>
        <div class="btn-row-wrap">
          <button type="button" class="btn" data-action="cancel-meeting-edit">Hủy</button>
          <button type="submit" class="btn p">${item.id ? "Lưu thay đổi" : "Tạo cuộc họp"}</button>
        </div>
      </div>
    </form>
  </section>`;
}

export function resetMeetingEditor() { editingId = null; showForm = false; }
export function saveMeetingFromForm(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  if (data.endTime <= data.startTime) throw new Error("Thời gian kết thúc phải sau thời gian bắt đầu.");
  const rows = loadMeetings();
  const current = rows.find((m) => m.id === editingId);
  const item = {
    id: editingId || uid(),
    title: data.title.trim(), organizer: data.organizer.trim(),
    date: data.date, location: data.location.trim(),
    startTime: data.startTime, endTime: data.endTime,
    attendees: data.attendees.trim(), reminder: Number(data.reminder || 0),
    notes: data.notes.trim(), status: current?.status || "PLANNED",
    updatedAt: new Date().toISOString(),
  };
  const next = current ? rows.map((m) => m.id === editingId ? item : m) : [...rows, item];
  saveMeetings(next);
  storeSelectedDate = item.date;
  storeCursor = parseLocal(item.date);
  resetMeetingEditor();
}
export function editMeeting(id) {
  const item = loadMeetings().find((m) => m.id === id);
  if (!item) return false;
  editingId = id; showForm = true; return true;
}
export function deleteMeeting(id) {
  saveMeetings(loadMeetings().filter((m) => m.id !== id));
}
export function selectMeetingDate(date) {
  storeSelectedDate = date;
}
export function changeMeetingMonth(delta) {
  storeCursor = new Date(storeCursor.getFullYear(), storeCursor.getMonth() + delta, 1);
}
export function toggleMeetingForm() { showForm = !showForm; editingId = null; }
export function renderMeetingsPage() {
  const rows = loadMeetings().sort((a,b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`));
  const upcoming = rows.filter((m) => m.status !== "CANCELLED" && m.date >= today());
  const todayRows = rows.filter((m) => m.date === today() && m.status !== "CANCELLED");
  const monthRows = rows.filter((m) => m.date.startsWith(`${storeCursor.getFullYear()}-${pad(storeCursor.getMonth()+1)}`) && m.status !== "CANCELLED");
  const selectedRows = rows.filter((m) => m.date === storeSelectedDate);
  const editItem = editingId ? rows.find((m) => m.id === editingId) : null;
  return `<div class="meetings-page">
    <div class="meeting-toolbar"><button class="btn p" data-action="new-meeting">＋ Tạo lịch họp</button></div>
    <div class="meeting-stats">
      <div class="pn"><span>Cuộc họp hôm nay</span><strong>${todayRows.length}</strong></div>
      <div class="pn"><span>Lịch sắp tới</span><strong>${upcoming.length}</strong></div>
      <div class="pn"><span>Trong tháng</span><strong>${monthRows.length}</strong></div>
    </div>
    ${showForm ? renderForm(editItem || {}) : ""}
    <div class="meeting-layout">
      <section class="pn meeting-calendar-panel">
        <div class="meeting-panel-head"><div><h3>Lịch công tác</h3><p class="mu">${monthLabel(storeCursor)}</p></div><div class="btn-row-wrap"><button class="btn sm" data-action="meeting-month-prev" aria-label="Tháng trước">‹</button><button class="btn sm" data-action="meeting-month-today">Hôm nay</button><button class="btn sm" data-action="meeting-month-next" aria-label="Tháng sau">›</button></div></div>
        ${renderCalendar(rows, storeCursor)}
      </section>
      <section class="pn meeting-list-panel">
        <div class="meeting-panel-head"><div><h3>${storeSelectedDate === today() ? "Lịch hôm nay" : "Lịch ngày đã chọn"}</h3><p class="mu">${formatDate(storeSelectedDate)}</p></div><span class="pill">${selectedRows.length} cuộc họp</span></div>
        ${selectedRows.length ? selectedRows.map(meetingRow).join("") : `<div class="empty">Không có cuộc họp trong ngày này.<br/><button class="btn sm" data-action="new-meeting">＋ Thêm cuộc họp</button></div>`}
      </section>
    </div>
    <section class="pn meeting-upcoming">
      <div class="meeting-panel-head"><div><h3>Các cuộc họp sắp tới</h3><p class="mu">Danh sách theo thời gian bắt đầu</p></div><button class="btn sm" data-action="request-notification">Bật thông báo trình duyệt</button></div>
      ${upcoming.length ? upcoming.slice(0,12).map(meetingRow).join("") : '<div class="empty">Chưa có lịch họp sắp tới.</div>'}
      <p class="meeting-disclaimer">Lưu ý: Lịch hiện được lưu cục bộ trên trình duyệt, chưa đồng bộ giữa các tài khoản hoặc thiết bị. Nhắc lịch trong ứng dụng cần mở trang này; thông báo trình duyệt tùy thuộc quyền thông báo của trình duyệt.</p>
    </section>
  </div>`;
}


// Đưa lịch đang chọn và lịch hiển thị về ngày hiện tại.
export function goToMeetingToday() {
  storeSelectedDate = today();
  storeCursor = parseLocal(today());
}

// Kiểm tra các lịch đến hạn nhắc. Mỗi lịch chỉ phát thông báo một lần
// cho mỗi mốc bắt đầu, tránh lặp thông báo ở các lần kiểm tra 30 giây.
export function checkMeetingReminders() {
  if (typeof window === "undefined" || !("Notification" in window)) return;

  const now = new Date();
  const rows = loadMeetings();
  let notified = {};
  try {
    notified = JSON.parse(localStorage.getItem(`${STORAGE_KEY}.notified`) || "{}");
  } catch {
    notified = {};
  }

  let changed = false;
  for (const item of rows) {
    if (!item || item.status === "CANCELLED" || item.status === "DONE") continue;
    const reminderMinutes = Number(item.reminder || 0);
    if (reminderMinutes <= 0 || !item.date || !item.startTime) continue;

    const startAt = new Date(`${item.date}T${item.startTime}:00`);
    if (Number.isNaN(startAt.getTime())) continue;

    const diffMs = startAt.getTime() - now.getTime();
    const reminderMs = reminderMinutes * 60 * 1000;
    const key = `${item.id || item.title}:${item.date}:${item.startTime}`;
    if (diffMs > reminderMs || diffMs < 0 || notified[key]) continue;

    if (Notification.permission === "granted") {
      new Notification("Nhắc lịch họp", {
        body: `${item.title} bắt đầu lúc ${formatTime(item.startTime)}${item.location ? ` · ${item.location}` : ""}`,
        tag: key,
      });
      notified[key] = new Date().toISOString();
      changed = true;
    }
  }

  if (changed) {
    try {
      localStorage.setItem(`${STORAGE_KEY}.notified`, JSON.stringify(notified));
    } catch {
      // Không làm gián đoạn ứng dụng nếu trình duyệt chặn localStorage.
    }
  }
}
