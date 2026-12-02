import { EXTENSION_STATUS, FIELDS } from "../config/constants.js";
import { canApproveExtensions, store } from "../state/store.js";
import { formatDate } from "../utils/date.js";
import { esc, pill } from "../utils/dom.js";

export function renderExtensionsPage() {
  const items = store.extensionItems || [];
  const canDecide = canApproveExtensions();

  if (store.extensionLoading) {
    return '<section class="pn"><div class="empty">Đang tải đề xuất gia hạn...</div></section>';
  }
  if (store.extensionError) {
    return `<div class="err" role="alert">
      <span>${esc(store.extensionError)}</span>
      <button type="button" class="btn sm" data-action="reload-extensions">Thử lại</button>
    </div>`;
  }

  return `<section class="pn" aria-label="Đề xuất gia hạn nhiệm vụ">
    <h2>
      <span>${canDecide ? "Hàng chờ duyệt gia hạn" : "Đề xuất gia hạn của tôi"} (${items.length})</span>
      <button type="button" class="btn sm" data-action="reload-extensions">Làm mới</button>
    </h2>
    ${
      items.length
        ? items.map((item) => {
            const status = item.status || "PENDING";
            const variant = status === "APPROVED" ? "gr" : status === "REJECTED" ? "rd" : "am";
            return `<article class="extension-card">
              <div class="approval-item-head">
                <div>
                  <strong>${esc(item.task_code)} · ${esc(item.task_title)}</strong>
                  <div class="mu">Đề xuất bởi ${esc(item.requested_by_name || "—")} · Người giao: ${esc(item.assigned_by_name || "—")}</div>
                </div>
                ${pill(EXTENSION_STATUS[status] || status, variant)}
              </div>
              <dl class="kv extension-kv">
                <dt>Lĩnh vực</dt><dd>${esc(item.field_name || FIELDS[item.field_id] || "—")}</dd>
                <dt>Hạn hiện tại</dt><dd>${formatDate(item.old_due_date)}</dd>
                <dt>Hạn đề xuất</dt><dd><strong>${formatDate(item.proposed_due_date)}</strong></dd>
                <dt>Lý do</dt><dd>${esc(item.reason || "—")}</dd>
              </dl>
              ${
                canDecide && status === "PENDING"
                  ? `<form class="approval-actions" data-form="decide-extension"
                      data-request-id="${Number(item.request_id)}"
                      data-row-ver="${esc(item.row_ver || "")}">
                      <label class="fm-col">
                        <span>Ý kiến lãnh đạo (bắt buộc khi từ chối)</span>
                        <textarea name="note" rows="2" placeholder="Nhập ý kiến phê duyệt hoặc lý do từ chối..."></textarea>
                      </label>
                      <div class="btn-row-wrap">
                        <button type="submit" class="btn p" value="APPROVE">Đồng ý gia hạn</button>
                        <button type="submit" class="btn btn-danger" value="REJECT">Từ chối</button>
                      </div>
                    </form>`
                  : item.decision_note
                    ? `<div class="doc-footer-note">Ý kiến xử lý: ${esc(item.decision_note)}</div>`
                    : ""
              }
            </article>`;
          }).join("")
        : '<div class="empty">Chưa có đề xuất gia hạn nào.</div>'
    }
  </section>`;
}
