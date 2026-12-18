/**
 * 3.3 – Lịch họp lãnh đạo và nhắc lịch.
 * Danh sách / chi tiết cuộc họp từ /api/meetings. Trưởng phòng, Phó Trưởng phòng lập và sửa lịch;
 * người được mời xác nhận tham dự / báo vắng; lãnh đạo giao việc sau họp.
 */
import { hasPermission, store } from "../state/store.js";
import { formatDate } from "../utils/date.js";
import { esc, pill } from "../utils/dom.js";
import { canAssignTasks } from "./trackingPage.js";

export function canEditMeetings() {
  return hasPermission("F22_MEETING", ["S", "C"]);
}

const STATUS = { SCHEDULED: ["Sắp diễn ra", "am"], DONE: ["Đã họp", "gr"], CANCELLED: ["Đã hủy", "rd"] };
const ROLE = { CHAIR: "Chủ trì", SECRETARY: "Thư ký", MEMBER: "Thành phần", GUEST: "Khách mời" };
const ATTEND = {
  INVITED: ["Chưa xác nhận", ""],
  ACCEPTED: ["Tham dự", "gr"],
  DECLINED: ["Báo vắng", "rd"],
  ATTENDED: ["Có mặt", "gr"],
  ABSENT: ["Vắng", "rd"],
};
const REMIND = [[0, "Không nhắc"], [15, "15 phút"], [30, "30 phút"], [60, "1 giờ"], [120, "2 giờ"], [1440, "1 ngày"]];

/** "YYYY-MM-DDTHH:mm" -> "HH:mm dd/MM/yyyy" (giờ địa phương như đã lưu) */
export function fmtLocal(text) {
  if (!text) return "—";
  const [d, t] = String(text).split("T");
  const [y, m, day] = d.split("-");
  return `${t?.slice(0, 5) || ""} ${day}/${m}/${y}`;
}

function nextHour(offsetDays = 1, hour = 8) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(hour)}:00`;
}

function renderMeetingForm() {
  const m = store.meetings;
  const editing = m.editing; // null = tạo mới
  const users = m.options?.users || [];
  const chosen = new Map((editing?.participants || []).map((p) => [p.user_id, p.participant_role]));
  const chair = editing?.chaired_by ?? store.user?.id;
  const docs = (editing?.documents || []).map((d) => d.document_id).join(", ");

  return `<section class="pn" style="margin-bottom:18px" aria-label="Biểu mẫu lịch họp">
    <h2><span>${editing ? "Sửa lịch họp" : "Lập lịch họp mới"}</span></h2>
    <form class="fm" data-form="save-meeting" data-id="${editing?.meeting_id || ""}">
      <label class="fm-col"><span>Tên cuộc họp *</span>
        <input type="text" name="title" required maxlength="300" value="${esc(editing?.title || "")}" /></label>
      <div class="fm-grid-3">
        <label class="fm-col"><span>Bắt đầu *</span>
          <input type="datetime-local" name="start_at" required value="${esc(editing?.start_at || nextHour(1, 8))}" /></label>
        <label class="fm-col"><span>Kết thúc *</span>
          <input type="datetime-local" name="end_at" required value="${esc(editing?.end_at || nextHour(1, 10))}" /></label>
        <label class="fm-col"><span>Nhắc trước</span>
          <select name="remind_before_minutes">
            ${REMIND.map(([v, l]) => `<option value="${v}" ${Number(editing?.remind_before_minutes ?? 30) === v ? "selected" : ""}>${l}</option>`).join("")}
          </select></label>
      </div>
      <div class="fm-grid-2">
        <label class="fm-col"><span>Địa điểm</span>
          <input type="text" name="location" maxlength="200" value="${esc(editing?.location || "")}" /></label>
        <label class="fm-col"><span>Chủ trì *</span>
          <select name="chaired_by" required>
            ${users.map((u) => `<option value="${u.user_id}" ${u.user_id === chair ? "selected" : ""}>${esc(u.full_name)} – ${esc(u.position_title || "")}</option>`).join("")}
          </select></label>
      </div>
      <label class="fm-col"><span>Nội dung</span>
        <textarea name="content" rows="2" maxlength="8000">${esc(editing?.content || "")}</textarea></label>
      <fieldset class="fm-col participant-box">
        <legend>Thành phần dự họp (đánh dấu người được mời; chủ trì tự động có mặt)</legend>
        ${users
          .map(
            (u) => `<label class="participant-item">
              <input type="checkbox" name="participant" value="${u.user_id}" ${chosen.has(u.user_id) ? "checked" : ""} />
              <span>${esc(u.full_name)}</span>
              <select name="role_${u.user_id}" aria-label="Vai trò của ${esc(u.full_name)}">
                ${["MEMBER", "SECRETARY", "GUEST"].map((r) => `<option value="${r}" ${chosen.get(u.user_id) === r ? "selected" : ""}>${ROLE[r]}</option>`).join("")}
              </select>
            </label>`,
          )
          .join("")}
      </fieldset>
      <label class="fm-col"><span>Tài liệu họp: mã văn bản trong hệ thống, cách nhau bằng dấu phẩy (VD: 1, 6)</span>
        <input type="text" name="document_ids" value="${esc(docs)}" /></label>
      <div class="btn-row-wrap">
        <button type="submit" class="btn p" ${store.docBusy ? "disabled" : ""}>${editing ? "Lưu thay đổi" : "Lập lịch và gửi giấy mời"}</button>
        <button type="button" class="btn" data-action="meeting-form-close">Hủy</button>
      </div>
    </form>
  </section>`;
}

export function renderMeetingsPage() {
  const m = store.meetings;
  const canEdit = canEditMeetings();
  return `<div class="page-toolbar" style="margin-bottom:14px">
    <div class="doc-tabs" role="tablist" style="margin:0">
      <button type="button" class="doc-tab ${m.scope === "upcoming" ? "on" : ""}" data-action="meetings-scope" data-scope="upcoming">Sắp diễn ra</button>
      <button type="button" class="doc-tab ${m.scope === "past" ? "on" : ""}" data-action="meetings-scope" data-scope="past">Đã qua / đã hủy</button>
    </div>
    ${canEdit ? `<button type="button" class="btn p" data-action="meeting-form-new">${m.formOpen && !m.editing ? "Đóng biểu mẫu" : "+ Lập lịch họp"}</button>` : ""}
  </div>
  ${store.error ? `<div class="err" role="alert" style="margin-bottom:12px">${esc(store.error)}</div>` : ""}
  ${canEdit && m.formOpen ? renderMeetingForm() : ""}
  <section class="pn" aria-label="Danh sách cuộc họp">
    <h2><span>${m.scope === "upcoming" ? "Lịch họp sắp diễn ra" : "Cuộc họp đã qua / đã hủy"} (${m.items.length})</span></h2>
    ${m.error ? `<div class="err" role="alert">${esc(m.error)}</div>` : ""}
    ${
      m.loading
        ? '<div class="empty">Đang tải lịch họp...</div>'
        : m.items.length
          ? m.items
              .map((x) => {
                const [label, variant] = STATUS[x.status] || [x.status, ""];
                const att = x.my_attendance ? ATTEND[x.my_attendance] : null;
                return `<button type="button" class="row" data-action="open-meeting" data-id="${x.meeting_id}">
                  <b>${esc(x.title)}</b>
                  ${pill(label, variant)}
                  <span class="mu">${esc(fmtLocal(x.start_at))} – ${esc(fmtLocal(x.end_at).slice(0, 5))} · ${esc(x.location || "Chưa có địa điểm")} · Chủ trì: ${esc(x.chaired_by_name || "—")} · ${x.participant_count} người${x.task_count ? ` · ${x.task_count} việc sau họp` : ""}</span>
                  <span>${att ? pill(`Bạn: ${att[0]}`, att[1]) : ""}</span>
                </button>`;
              })
              .join("")
          : '<div class="empty">Không có cuộc họp nào.</div>'
    }
  </section>`;
}

export function renderMeetingDetailPage() {
  const m = store.meetings;
  if (m.detailLoading) return '<div class="pn"><div class="empty">Đang tải cuộc họp...</div></div>';
  if (m.detailError) return `<div class="err" role="alert">${esc(m.detailError)}</div>`;
  const d = m.detail;
  if (!d) return '<div class="empty">Không tìm thấy cuộc họp.</div>';
  const [label, variant] = STATUS[d.status] || [d.status, ""];
  const scheduled = d.status === "SCHEDULED";
  const started = d.start_at && d.start_at <= new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  return `${store.error ? `<div class="err" role="alert" style="margin-bottom:12px">${esc(store.error)}</div>` : ""}
  ${d.can_edit && m.formOpen && m.editing ? renderMeetingForm() : ""}
  <section class="pn" aria-label="Chi tiết cuộc họp">
    <h2><span>${esc(d.title)}</span>${pill(label, variant)}</h2>
    <dl class="kv">
      <dt>Thời gian</dt><dd>${esc(fmtLocal(d.start_at))} – ${esc(fmtLocal(d.end_at))}</dd>
      <dt>Địa điểm</dt><dd>${esc(d.location || "—")}</dd>
      <dt>Chủ trì</dt><dd>${esc(d.chaired_by_name || "—")}</dd>
      <dt>Nội dung</dt><dd>${esc(d.content || "—")}</dd>
      <dt>Nhắc lịch</dt><dd>${d.remind_before_minutes ? `Trước ${d.remind_before_minutes} phút` : "Không nhắc"}</dd>
      <dt>Người lập</dt><dd>${esc(d.created_by_name)}</dd>
      ${d.conclusion ? `<dt>Kết luận</dt><dd>${esc(d.conclusion)}</dd>` : ""}
      ${d.cancel_reason ? `<dt>Lý do hủy</dt><dd>${esc(d.cancel_reason)}</dd>` : ""}
      <dt>Tài liệu họp</dt>
      <dd>${
        d.documents.length
          ? d.documents
              .map((doc) => `<button type="button" class="btn sm" data-action="open-doc" data-id="${doc.document_id}">${esc(doc.symbol || "Văn bản")} – ${esc(doc.summary)}</button>`)
              .join(" ")
          : "Không có"
      }</dd>
    </dl>
    ${
      d.is_participant && scheduled
        ? `<div class="btn-row-wrap" style="padding:12px 18px">
            <span class="mu">Xác nhận của bạn: ${esc((ATTEND[d.my_attendance] || [d.my_attendance])[0] || "")}</span>
            <button type="button" class="btn p sm" data-action="meeting-respond" data-value="ACCEPTED">Tham dự</button>
            <button type="button" class="btn sm" data-action="meeting-respond" data-value="DECLINED">Báo vắng</button>
          </div>`
        : ""
    }
    ${
      d.can_edit && scheduled
        ? `<div class="btn-row-wrap" style="padding:12px 18px">
            <button type="button" class="btn" data-action="meeting-form-edit">Sửa lịch họp</button>
          </div>
          <form class="fm" data-form="meeting-status" data-id="${d.meeting_id}" style="border-top:1px solid var(--ln-soft)">
            <label class="fm-col"><span>Kết luận cuộc họp (khi kết thúc) hoặc lý do hủy</span>
              <textarea name="note" rows="2" maxlength="8000"></textarea></label>
            <div class="btn-row-wrap">
              <button type="submit" class="btn p" value="DONE" ${started ? "" : "disabled title='Cuộc họp chưa diễn ra'"}>Kết thúc cuộc họp</button>
              <button type="submit" class="btn btn-danger" value="CANCELLED">Hủy cuộc họp</button>
            </div>
          </form>`
        : ""
    }
  </section>

  <section class="pn" style="margin-top:18px" aria-label="Thành phần dự họp">
    <h2><span>Thành phần dự họp (${d.participants.length})</span></h2>
    ${d.participants
      .map((p) => {
        const [al, av] = ATTEND[p.attendance] || [p.attendance, ""];
        return `<div class="row"><b>${esc(p.full_name)}</b>${pill(al, av)}
          <span class="mu">${esc(ROLE[p.participant_role] || p.participant_role)} · ${esc(p.position_title || "")}</span><span></span></div>`;
      })
      .join("")}
  </section>

  <section class="pn" style="margin-top:18px" aria-label="Nhiệm vụ sau họp">
    <h2><span>Nhiệm vụ giao sau họp (${d.tasks.length})</span></h2>
    ${
      d.tasks.length
        ? d.tasks
            .map((t) => `<button type="button" class="row" data-action="open-task" data-id="${t.task_id}">
              <b>${esc(t.task_code)} – ${esc(t.title)}</b>${pill(t.status === "DONE" ? "Hoàn thành" : t.deadline_state === "OVERDUE" ? "Quá hạn" : "Đang theo dõi", t.status === "DONE" ? "gr" : t.deadline_state === "OVERDUE" ? "rd" : "")}
              <span class="mu">${esc(t.assignee_name)} · hạn ${formatDate(t.due_date)}</span><span></span></button>`)
            .join("")
        : '<div class="empty">Chưa có nhiệm vụ nào giao từ cuộc họp này.</div>'
    }
    ${
      canAssignTasks() && d.status !== "CANCELLED"
        ? `<form class="fm" data-form="meeting-assign-task" data-id="${d.meeting_id}" style="border-top:1px solid var(--ln-soft)">
            <div class="fm-grid-3">
              <label class="fm-col"><span>Việc giao sau họp *</span><input type="text" name="title" required maxlength="300" /></label>
              <label class="fm-col"><span>Người xử lý *</span>
                <select name="assignee_id" required>
                  ${(store.tracking.assignees || []).map((a) => `<option value="${a.user_id}" data-field="${a.field_id || ""}">${esc(a.full_name)} – ${esc(a.role_name)}</option>`).join("")}
                </select></label>
              <label class="fm-col"><span>Hạn *</span><input type="date" name="due_date" required /></label>
            </div>
            <label class="fm-col"><span>Lĩnh vực *</span>
              <select name="field_id" required>
                ${(store.tracking.fields || []).map((f) => `<option value="${f.field_id}">${esc(f.name)}</option>`).join("")}
              </select></label>
            <div><button type="submit" class="btn p" ${store.docBusy ? "disabled" : ""}>Giao việc</button></div>
          </form>`
        : ""
    }
  </section>`;
}
