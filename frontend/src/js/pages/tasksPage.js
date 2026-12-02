import { FIELDS, TASK_STATUS } from "../config/constants.js";
import { store } from "../state/store.js";
import {
  getTaskDeadlineBadge,
  getTaskDeadlineLabel,
  getTaskDeadlineState,
} from "../utils/date.js";
import { esc, pill, progressBar } from "../utils/dom.js";

function renderFilters(tasks) {
  const availableFields = [...new Set(tasks.map((t) => t.f).filter(Boolean))].sort(
    (a, b) => a - b,
  );
  const f = store.filters;

  return `<div class="flt" role="search" aria-label="Lọc danh sách nhiệm vụ">
    <select aria-label="Trạng thái" data-filter="status">
      <option value="">Mọi trạng thái</option>
      ${Object.entries(TASK_STATUS)
        .map(
          ([key, label]) =>
            `<option value="${key}" ${f.status === key ? "selected" : ""}>${esc(label)}</option>`,
        )
        .join("")}
    </select>

    <select aria-label="Hạn xử lý" data-filter="deadline">
      <option value="">Mọi hạn xử lý</option>
      <option value="OVERDUE" ${f.deadline === "OVERDUE" ? "selected" : ""}>Quá hạn</option>
      <option value="DUE_SOON" ${f.deadline === "DUE_SOON" ? "selected" : ""}>Sắp hạn</option>
      <option value="ON_TRACK" ${f.deadline === "ON_TRACK" ? "selected" : ""}>Còn hạn</option>
    </select>

    <select aria-label="Lĩnh vực" data-filter="fieldId">
      <option value="">Mọi lĩnh vực</option>
      ${availableFields
        .map(
          (id) =>
            `<option value="${id}" ${Number(f.fieldId) === id ? "selected" : ""}>${esc(
              FIELDS[id] || `Lĩnh vực ${id}`,
            )}</option>`,
        )
        .join("")}
    </select>

    <input
      type="text"
      aria-label="Tìm theo mã hoặc tên nhiệm vụ"
      data-filter="keyword"
      value="${esc(f.keyword)}"
      placeholder="Tìm mã NV hoặc tiêu đề..."
    />
  </div>`;
}

export function renderTasksPage() {
  const isAllScope = store.view === "tasks" && Boolean(store.params.all);
  const scopeParam = isAllScope ? "all" : "mine";

  if (store.taskLoading) {
    return '<div class="pn"><div class="empty">Đang tải danh sách nhiệm vụ...</div></div>';
  }

  if (store.taskError) {
    return `<div class="err" role="alert">
      <span>${esc(store.taskError)}</span>
      <button type="button" class="btn sm" data-action="reload-tasks" data-scope="${scopeParam}">Thử lại</button>
    </div>`;
  }

  const baseList = store.taskItems || [];
  const f = store.filters;
  const kw = f.keyword.trim().toLowerCase();

  const filtered = baseList
    .filter((t) => {
      if (f.status && t.st !== f.status) return false;
      if (f.deadline && getTaskDeadlineState(t) !== f.deadline) return false;
      if (f.fieldId && t.f !== Number(f.fieldId)) return false;
      if (kw) {
        const hay = `${t.code || ""} ${t.title || ""}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const aDone = a.st === "DONE" || a.st === "CANCELLED" ? 1 : 0;
      const bDone = b.st === "DONE" || b.st === "CANCELLED" ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return (a.due?.getTime() || 0) - (b.due?.getTime() || 0);
    });

  return `${renderFilters(baseList)}
  <div class="pn">
    ${
      filtered.length
        ? filtered
            .map((t) => {
              const badge = getTaskDeadlineBadge(t);
              const statusVariant =
                t.st === "DONE" ? "gr" : t.st === "IN_PROGRESS" ? "" : "am";
              return `<button type="button" class="row" data-action="open-task" data-id="${t.id}">
                <b>${esc(t.title)}</b>
                ${pill(badge.text, badge.variant)}
                <span class="mu">
                  ${esc(t.code || `NV${String(t.id).padStart(6, "0")}`)} ·
                  ${esc(t.fieldName || FIELDS[t.f] || "")} ·
                  Giao bởi ${esc(t.byName || "—")}${
                    isAllScope ? ` · Xử lý: ${esc(t.assigneeName || "—")}` : ""
                  } ·
                  ${esc(getTaskDeadlineLabel(t))}
                </span>
                <span class="task-meta-right">
                  ${progressBar(t.pr)}
                  ${pill(TASK_STATUS[t.st] || t.st, statusVariant)}
                </span>
              </button>`;
            })
            .join("")
        : '<div class="empty">Không có nhiệm vụ nào khớp bộ lọc hiện tại.</div>'
    }
  </div>`;
}
