/**
 * 3.1 – Theo dõi nhiệm vụ và cảnh báo quá hạn.
 * Lãnh đạo: theo dõi toàn phòng theo lĩnh vực, người xử lý, trạng thái, hạn; giao việc mới.
 * Chuyên viên: chỉ thấy việc của mình (backend lọc theo fn_visible_tasks).
 */
import { PRIORITY_LABELS, TASK_STATUS } from "../config/constants.js";
import { hasPermission, isLeader, store } from "../state/store.js";
import { formatDate, getTaskDeadlineBadge } from "../utils/date.js";
import { esc, pill, progressBar } from "../utils/dom.js";

export function canAssignTasks() {
  return hasPermission("F17_TASK_ASSIGN", "G");
}

function isoToday(offset = 0) {
  const d = new Date(Date.now() + offset * 86400000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function renderAssignForm() {
  const tr = store.tracking;
  const fields = tr.fields || [];
  const assignees = tr.assignees || [];
  return `<section class="pn" style="margin-bottom:18px" aria-label="Giao việc mới">
    <h2><span>Giao việc mới</span></h2>
    <form class="fm" data-form="assign-task">
      <label class="fm-col">
        <span>Tên nhiệm vụ *</span>
        <input type="text" name="title" required maxlength="300" placeholder="VD: Tổng hợp báo cáo tiêm chủng tháng 12" />
      </label>
      <div class="fm-grid-3">
        <label class="fm-col">
          <span>Lĩnh vực *</span>
          <select name="field_id" required>
            ${fields.map((f) => `<option value="${f.field_id}">${esc(f.name)}</option>`).join("")}
          </select>
        </label>
        <label class="fm-col">
          <span>Người xử lý *</span>
          <select name="assignee_id" required>
            ${assignees
              .map((a) => `<option value="${a.user_id}">${esc(a.full_name)} – ${esc(a.role_name)}</option>`)
              .join("")}
          </select>
        </label>
        <label class="fm-col">
          <span>Hạn xử lý *</span>
          <input type="date" name="due_date" required min="${isoToday()}" value="${isoToday(5)}" />
        </label>
      </div>
      <div class="fm-grid-2">
        <label class="fm-col">
          <span>Mức ưu tiên</span>
          <select name="priority">
            ${Object.entries(PRIORITY_LABELS)
              .map(([k, v]) => `<option value="${k}" ${k === "NORMAL" ? "selected" : ""}>${esc(v)}</option>`)
              .join("")}
          </select>
        </label>
        <label class="fm-col">
          <span>Mô tả / yêu cầu</span>
          <input type="text" name="description" maxlength="2000" />
        </label>
      </div>
      <div class="btn-row-wrap">
        <button type="submit" class="btn p" ${store.docBusy ? "disabled" : ""}>Giao việc</button>
        <button type="button" class="btn" data-action="toggle-assign-form">Hủy</button>
      </div>
    </form>
  </section>`;
}

function renderSummary() {
  const s = store.tracking.summary;
  if (!s) return "";
  const totals = s.by_field.reduce(
    (acc, f) => ({
      open: acc.open + f.open_tasks,
      overdue: acc.overdue + f.overdue,
      dueSoon: acc.dueSoon + f.due_soon,
      done: acc.done + f.done,
    }),
    { open: 0, overdue: 0, dueSoon: 0, done: 0 },
  );
  return `<div class="band" style="margin-bottom:18px">
      <button type="button" class="cell" data-action="tracking-filter" data-key="deadline" data-value="">
        <strong>${totals.open}</strong><span>Việc đang mở</span></button>
      <button type="button" class="cell rd" data-action="tracking-filter" data-key="deadline" data-value="OVERDUE">
        <strong>${totals.overdue}</strong><span>Quá hạn</span></button>
      <button type="button" class="cell am" data-action="tracking-filter" data-key="deadline" data-value="DUE_SOON">
        <strong>${totals.dueSoon}</strong><span>Sắp hạn</span></button>
      <button type="button" class="cell" data-action="tracking-filter" data-key="status" data-value="DONE">
        <strong>${totals.done}</strong><span>Đã hoàn thành</span></button>
    </div>
    <div class="cols" style="margin-bottom:18px">
      <section class="pn" aria-label="Theo lĩnh vực">
        <h2><span>Theo lĩnh vực</span></h2>
        <div class="table-wrap"><table class="reg-table">
          <thead><tr><th>Lĩnh vực</th><th>Đang mở</th><th>Quá hạn</th><th>Sắp hạn</th><th>Đã xong</th><th>Tiến độ TB</th></tr></thead>
          <tbody>
            ${s.by_field
              .map(
                (f) => `<tr class="reg-row" data-action="tracking-filter" data-key="fieldId" data-value="${f.field_id}">
                  <td><strong>${esc(f.field_name)}</strong></td>
                  <td>${f.open_tasks}</td>
                  <td>${f.overdue ? pill(String(f.overdue), "rd") : "0"}</td>
                  <td>${f.due_soon ? pill(String(f.due_soon), "am") : "0"}</td>
                  <td>${f.done}</td>
                  <td>${f.avg_progress === null ? "—" : `${f.avg_progress}%`}</td>
                </tr>`,
              )
              .join("")}
          </tbody>
        </table></div>
      </section>
      <section class="pn" aria-label="Theo người xử lý">
        <h2><span>Theo người xử lý</span></h2>
        <div class="table-wrap"><table class="reg-table">
          <thead><tr><th>Người xử lý</th><th>Đang mở</th><th>Quá hạn</th><th>Sắp hạn</th><th>Đã xong</th></tr></thead>
          <tbody>
            ${s.by_assignee
              .map(
                (a) => `<tr class="reg-row" data-action="tracking-filter" data-key="assigneeId" data-value="${a.assignee_id}">
                  <td><strong>${esc(a.assignee_name)}</strong><div class="mu">${esc(a.field_name || "")}</div></td>
                  <td>${a.open_tasks}</td>
                  <td>${a.overdue ? pill(String(a.overdue), "rd") : "0"}</td>
                  <td>${a.due_soon ? pill(String(a.due_soon), "am") : "0"}</td>
                  <td>${a.done}</td>
                </tr>`,
              )
              .join("")}
          </tbody>
        </table></div>
      </section>
    </div>`;
}

export function renderTrackingPage() {
  const tr = store.tracking;
  const f = tr.filters;
  const leader = isLeader();
  const canAssign = canAssignTasks();
  const fieldOptions = (tr.summary?.by_field || []).map((x) => [x.field_id, x.field_name]);
  const assigneeOptions = (tr.summary?.by_assignee || []).map((x) => [x.assignee_id, x.assignee_name]);

  return `<div class="page-toolbar" style="margin-bottom:14px">
    <p class="mu" style="margin:0">
      ${leader ? "Theo dõi nhiệm vụ toàn phòng" : "Theo dõi nhiệm vụ của bạn"} theo lĩnh vực, người xử lý, trạng thái và hạn.
      Cảnh báo quá hạn / sắp hạn được gửi vào Thông báo hằng ngày.
    </p>
    ${
      canAssign
        ? `<button type="button" class="btn p" data-action="toggle-assign-form">
            ${tr.formOpen ? "Đóng biểu mẫu" : "+ Giao việc"}</button>`
        : ""
    }
  </div>
  ${store.error ? `<div class="err" role="alert" style="margin-bottom:12px">${esc(store.error)}</div>` : ""}
  ${canAssign && tr.formOpen ? renderAssignForm() : ""}
  ${tr.error ? `<div class="err" role="alert">${esc(tr.error)}</div>` : ""}
  ${renderSummary()}

  <div class="flt" role="search" aria-label="Lọc nhiệm vụ">
    <select aria-label="Lĩnh vực" data-tracking-filter="fieldId">
      <option value="">Mọi lĩnh vực</option>
      ${fieldOptions.map(([id, name]) => `<option value="${id}" ${String(f.fieldId) === String(id) ? "selected" : ""}>${esc(name)}</option>`).join("")}
    </select>
    ${
      leader
        ? `<select aria-label="Người xử lý" data-tracking-filter="assigneeId">
            <option value="">Mọi người xử lý</option>
            ${assigneeOptions.map(([id, name]) => `<option value="${id}" ${String(f.assigneeId) === String(id) ? "selected" : ""}>${esc(name)}</option>`).join("")}
          </select>`
        : ""
    }
    <select aria-label="Trạng thái" data-tracking-filter="status">
      <option value="">Mọi trạng thái</option>
      ${Object.entries(TASK_STATUS).map(([k, v]) => `<option value="${k}" ${f.status === k ? "selected" : ""}>${esc(v)}</option>`).join("")}
    </select>
    <select aria-label="Hạn xử lý" data-tracking-filter="deadline">
      <option value="">Mọi hạn</option>
      <option value="OVERDUE" ${f.deadline === "OVERDUE" ? "selected" : ""}>Quá hạn</option>
      <option value="DUE_SOON" ${f.deadline === "DUE_SOON" ? "selected" : ""}>Sắp hạn</option>
      <option value="ON_TRACK" ${f.deadline === "ON_TRACK" ? "selected" : ""}>Còn hạn</option>
    </select>
    <input type="text" data-tracking-filter="keyword" value="${esc(f.keyword)}" placeholder="Mã hoặc tên nhiệm vụ (Enter)" />
    <button type="button" class="btn" data-action="tracking-reset">Đặt lại</button>
  </div>

  <section class="pn" aria-label="Danh sách nhiệm vụ">
    <h2><span>Nhiệm vụ (${tr.total})</span></h2>
    ${
      tr.loading
        ? '<div class="empty">Đang tải...</div>'
        : tr.items.length
          ? `<div class="table-wrap"><table class="reg-table">
              <thead><tr><th>Mã</th><th>Nhiệm vụ</th><th>Người xử lý</th><th>Hạn</th><th>Tiến độ</th><th>Trạng thái</th></tr></thead>
              <tbody>
                ${tr.items
                  .map((t) => {
                    const badge = getTaskDeadlineBadge(t);
                    return `<tr class="reg-row" data-action="open-task" data-id="${t.id}">
                      <td>${esc(t.code)}</td>
                      <td><strong>${esc(t.title)}</strong><div class="mu">${esc(t.fieldName || "")} · ${esc(PRIORITY_LABELS[t.pri] || t.pri)}</div></td>
                      <td>${esc(t.assigneeName || "")}</td>
                      <td>${formatDate(t.due)}<div>${pill(badge.text, badge.variant)}</div></td>
                      <td style="min-width:120px">${progressBar(t.pr)}<span class="mu">${t.pr}%</span></td>
                      <td>${pill(TASK_STATUS[t.st] || t.st, t.st === "DONE" ? "gr" : t.st === "CANCELLED" ? "rd" : "")}</td>
                    </tr>`;
                  })
                  .join("")}
              </tbody>
            </table></div>`
          : '<div class="empty">Không có nhiệm vụ nào phù hợp bộ lọc.</div>'
    }
  </section>`;
}

/** Khối lãnh đạo chuyển việc / hủy việc, chèn vào trang chi tiết nhiệm vụ. */
export function renderTaskLeaderActions(t) {
  if (!canAssignTasks() || !t || ["DONE", "CANCELLED"].includes(t.st)) return "";
  const assignees = (store.tracking.assignees || []).filter((a) => a.user_id !== t.to);
  // Việc bị trả lại: giao lại ở khối "Việc bị trả lại"; việc chờ đánh giá: đánh giá trước rồi mới chuyển
  const canReassign = !["RETURNED", "SUBMITTED"].includes(t.st);
  return `<section class="pn" style="margin-top:18px" aria-label="Điều hành nhiệm vụ">
    <h2><span>Điều hành: ${canReassign ? "chuyển việc / " : ""}hủy việc</span></h2>
    ${canReassign ? `<form class="fm" data-form="reassign-task" data-id="${t.id}">
      <div class="fm-grid-3">
        <label class="fm-col">
          <span>Chuyển cho</span>
          <select name="new_assignee_id" required>
            ${assignees.map((a) => `<option value="${a.user_id}">${esc(a.full_name)} – ${esc(a.role_name)}</option>`).join("")}
          </select>
        </label>
        <label class="fm-col">
          <span>Hạn mới (bỏ trống = giữ hạn cũ)</span>
          <input type="date" name="new_due_date" min="${isoToday()}" />
        </label>
        <label class="fm-col">
          <span>Lý do *</span>
          <input type="text" name="reason" required maxlength="500" />
        </label>
      </div>
      <div class="btn-row-wrap"><button type="submit" class="btn p" ${store.docBusy ? "disabled" : ""}>Chuyển việc</button></div>
    </form>` : ""}
    <form class="fm" data-form="cancel-task" data-id="${t.id}" style="border-top:1px solid var(--ln-soft)">
      <label class="fm-col">
        <span>Lý do hủy việc *</span>
        <input type="text" name="reason" required maxlength="500" />
      </label>
      <div><button type="submit" class="btn btn-danger" ${store.docBusy ? "disabled" : ""}>Hủy việc</button></div>
    </form>
  </section>`;
}
