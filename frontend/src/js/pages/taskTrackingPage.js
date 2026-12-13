import { FIELDS, TASK_STATUS } from "../config/constants.js";
import { store } from "../state/store.js";
import { getTaskDeadlineBadge, getTaskDeadlineLabel, getTaskDeadlineState } from "../utils/date.js";
import { esc, pill, progressBar } from "../utils/dom.js";

const count = (items, fn) => items.filter(fn).length;

export function renderTaskTrackingPage() {
  const tasks = store.taskItems || [];
  if (store.taskLoading) return '<section class="pn"><div class="empty">Đang tải dữ liệu nhiệm vụ toàn phòng...</div></section>';
  if (store.taskError) return `<div class="err" role="alert">${esc(store.taskError)} <button class="btn sm" data-action="reload-tasks" data-scope="all">Tải lại</button></div>`;
  const f = store.filters;
  const fields = [...new Set(tasks.map(t => t.f).filter(Boolean))].sort((a,b)=>a-b);
  const filtered = tasks.filter(t => (!f.status || t.st === f.status) && (!f.deadline || getTaskDeadlineState(t) === f.deadline) && (!f.fieldId || t.f === Number(f.fieldId)) && (!f.assignee || String(t.to) === f.assignee) && (!f.keyword || `${t.code} ${t.title} ${t.assigneeName}`.toLowerCase().includes(f.keyword.toLowerCase()))).sort((a,b) => (a.due?.getTime()||0)-(b.due?.getTime()||0));
  const overdue = count(tasks, t => getTaskDeadlineState(t) === "OVERDUE");
  const soon = count(tasks, t => getTaskDeadlineState(t) === "DUE_SOON");
  const done = count(tasks, t => t.st === "DONE");
  const people = [...new Map(tasks.map(t => [String(t.to ?? ""), {id:t.to,name:t.assigneeName||"Chưa phân công"}])).values()];
  return `<div class="feature-page">
    <div class="feature-stats">
      <article class="pn"><span>Tổng nhiệm vụ</span><strong>${tasks.length}</strong></article>
      <article class="pn"><span>Đang quá hạn</span><strong class="stat-red">${overdue}</strong></article>
      <article class="pn"><span>Sắp đến hạn</span><strong class="stat-amber">${soon}</strong></article>
      <article class="pn"><span>Đã hoàn thành</span><strong class="stat-green">${done}</strong></article>
    </div>
    <section class="pn feature-filter"><div class="flt">
      <select data-filter="fieldId" aria-label="Lọc lĩnh vực"><option value="">Tất cả lĩnh vực</option>${fields.map(id=>`<option value="${id}" ${Number(f.fieldId)===id?"selected":""}>${esc(FIELDS[id]||`Lĩnh vực ${id}`)}</option>`).join("")}</select>
      <select data-filter="assignee" aria-label="Lọc chuyên viên"><option value="">Tất cả người xử lý</option>${people.map(p=>`<option value="${esc(p.id??"")}" ${String(f.assignee||"")===String(p.id??"")?"selected":""}>${esc(p.name)}</option>`).join("")}</select>
      <select data-filter="status" aria-label="Lọc trạng thái"><option value="">Mọi trạng thái</option>${Object.entries(TASK_STATUS).map(([k,v])=>`<option value="${k}" ${f.status===k?"selected":""}>${v}</option>`).join("")}</select>
      <select data-filter="deadline" aria-label="Lọc hạn"><option value="">Mọi hạn xử lý</option><option value="OVERDUE" ${f.deadline==="OVERDUE"?"selected":""}>Quá hạn</option><option value="DUE_SOON" ${f.deadline==="DUE_SOON"?"selected":""}>Sắp hạn</option><option value="ON_TRACK" ${f.deadline==="ON_TRACK"?"selected":""}>Còn hạn</option></select>
      <input data-filter="keyword" value="${esc(f.keyword)}" placeholder="Tìm mã hoặc tên nhiệm vụ..." aria-label="Tìm nhiệm vụ" />
    </div></section>
    <section class="pn feature-table"><div class="feature-panel-head"><div><h3>Danh sách nhiệm vụ (${filtered.length})</h3><p class="mu">Chọn một nhiệm vụ để xem nội dung, lịch sử và tiến độ chi tiết.</p></div><button class="btn" data-action="reload-tasks" data-scope="all">Làm mới dữ liệu</button></div>
      ${filtered.length ? `<div class="table-scroll"><table class="data-table"><thead><tr><th>Nhiệm vụ</th><th>Lĩnh vực</th><th>Người xử lý</th><th>Hạn xử lý</th><th>Tiến độ</th><th>Trạng thái</th><th></th></tr></thead><tbody>${filtered.map(t=>{const b=getTaskDeadlineBadge(t);return `<tr><td><strong>${esc(t.title)}</strong><small>${esc(t.code||`NV${t.id}`)} · Giao bởi ${esc(t.byName||"—")}</small></td><td>${esc(t.fieldName||FIELDS[t.f]||"—")}</td><td>${esc(t.assigneeName||"Chưa phân công")}</td><td>${esc(getTaskDeadlineLabel(t))}<small>${b.text}</small></td><td><div class="table-progress">${progressBar(t.pr)} <b>${Number(t.pr)||0}%</b></div></td><td>${pill(TASK_STATUS[t.st]||t.st,t.st==="DONE"?"gr":b.variant)}</td><td><button class="btn sm" data-action="open-task" data-id="${t.id}">Chi tiết</button></td></tr>`}).join("")}</tbody></table></div>` : '<div class="empty">Không có nhiệm vụ phù hợp bộ lọc.</div>'}
    </section>
  </div>`;
}
