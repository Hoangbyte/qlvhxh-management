import { esc } from "../utils/dom.js";

const scopeLabels = {
  ALL: "Toàn bộ nhiệm vụ được phép xem", OWN: "Nhiệm vụ được giao cho bạn",
  ASSIGNED: "Hồ sơ được giao ký", ASSIGNED_OR_DELEGATED: "Hồ sơ được giao hoặc được ủy quyền ký",
};
const intentLabels = {
  OVERDUE_TASKS: "nhiệm vụ quá hạn", DUE_SOON_TASKS: "nhiệm vụ sắp đến hạn",
  PENDING_SIGNATURES: "hồ sơ chờ ký", FIELD_PROGRESS: "nhiệm vụ trong thống kê",
};
const number = (value) => Number.isSafeInteger(Number(value)) && Number(value) >= 0 ? Number(value) : 0;

function renderMeta({ intent, filters = {}, scope, queried_at }) {
  const labels = [];
  if (filters.deadline_state === "OVERDUE") labels.push("Quá hạn");
  if (filters.deadline_state === "DUE_SOON") labels.push("Sắp đến hạn");
  if (filters.approval_status === "PENDING") labels.push("Chờ ký");
  if (intent === "FIELD_PROGRESS") labels.push("Theo lĩnh vực và trạng thái hiện tại");
  const date = queried_at ? new Date(queried_at) : null;
  const timestamp = date && Number.isFinite(date.getTime())
    ? date.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", second: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }) : "";
  if (!scope && !labels.length && !timestamp) return "";
  return `<div class="qa-meta">${scope ? `<span><b>Phạm vi:</b> ${esc(scopeLabels[scope] || scope)}</span>` : ""}
    ${labels.length ? `<span><b>Bộ lọc:</b> ${esc(labels.join(" · "))}</span>` : ""}
    ${timestamp ? `<span><b>Tra cứu lúc:</b> ${esc(timestamp)} (giờ Việt Nam)</span>` : ""}</div>`;
}

function renderItems(intent, items) {
  if (!items.length) return "";
  if (intent === "FIELD_PROGRESS") {
    return `<div class="qa-table-wrap" tabindex="0" role="region" aria-label="Thống kê theo lĩnh vực"><table class="qa-table">
      <thead><tr><th scope="col">Lĩnh vực</th><th scope="col">Mới</th><th scope="col">Đang làm</th><th scope="col">Hoàn thành</th><th scope="col">Đã hủy</th></tr></thead>
      <tbody>${items.map(item => `<tr><th scope="row">${esc(item.field_name)}</th><td>${number(item.new_count)}</td><td>${number(item.in_progress_count)}</td><td>${number(item.done_count)}</td><td>${number(item.cancelled_count)}</td></tr>`).join("")}</tbody></table></div>`;
  }
  return `<ul class="qa-list">${items.map(item => intent === "PENDING_SIGNATURES"
    ? `<li><span class="qa-code">Hồ sơ #${esc(item.document_id)}</span><strong>${esc(item.summary)}</strong></li>`
    : `<li><span class="qa-code">${esc(item.task_code)}</span><strong>${esc(item.title)}</strong></li>`).join("")}</ul>`;
}

export function renderQuickAskResult(state) {
  const { status, intent, scope, count, answer, items = [], truncated } = state;
  if (status === "IDLE") return "";
  const label = intentLabels[intent];
  const validCount = count !== null && count !== undefined && Number.isSafeInteger(Number(count)) && Number(count) >= 0;
  const success = status === "OK" || status === "EMPTY";
  const title = ({ LOADING: "Đang tra cứu", EMPTY: "Không có kết quả", UNSUPPORTED: "Câu hỏi chưa được hỗ trợ", ERROR: "Không thể tra cứu" })[status] || "Kết quả tra cứu";
  let message = esc(answer);
  if (success && label && validCount) {
    const subject = scope === "OWN" || intent === "PENDING_SIGNATURES" ? "Bạn hiện có" : "Trong phạm vi được phép xem, hiện có";
    message = Number(count) === 0 ? `${subject} <strong>0 ${label}</strong>.` : `${subject} <strong>${number(count)} ${label}</strong>.`;
    if (Number(count) === 0 && scope === "OWN") message = `Bạn hiện không có ${label} nào.`;
    if (Number(count) === 0 && intent === "PENDING_SIGNATURES") message = "Bạn hiện không có hồ sơ nào chờ ký.";
    if (intent === "FIELD_PROGRESS") message += " Thống kê theo trạng thái hiện tại.";
  }
  const variant = status === "ERROR" || status === "UNSUPPORTED" ? "notice" : status === "EMPTY" ? "empty" : status === "OK" && intent === "OVERDUE_TASKS" ? "overdue" : "normal";
  return `<div class="qa-result qa-result--${variant}"><div class="qa-heading">${title}</div><div class="qa-message">${message}</div>
    ${success ? renderItems(intent, items) : ""}
    ${success && truncated ? `<div class="qa-note">Hiển thị ${items.length} ${intent === "FIELD_PROGRESS" ? "lĩnh vực" : "kết quả"} đầu tiên.</div>` : ""}
    ${renderMeta(state)}</div>`;
}
