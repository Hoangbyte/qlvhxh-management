/**
 * Hồ sơ chờ xử lý / Văn bản cần chỉ đạo – dữ liệu từ /api/dashboard/waiting-documents
 * và /api/dashboard/today/needs-direction (thay cho dữ liệu demo cũ).
 */
import { DOC_STATUS_LABELS, DOC_WORKFLOW_LABELS } from "../config/constants.js";
import { isLeader, store } from "../state/store.js";
import { formatDate } from "../utils/date.js";
import { esc, pill } from "../utils/dom.js";

function daysUntil(dateText) {
  if (!dateText) return null;
  const [y, m, d] = String(dateText).slice(0, 10).split("-").map(Number);
  const due = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((due - today) / 86400000);
}

/** Một dòng hồ sơ (dùng chung cho trang Hồ sơ chờ xử lý và trang Hôm nay). */
export function renderWaitingDocRow(item) {
  const left = daysUntil(item.due_date);
  const isOverdue = left !== null && left < 0;
  const isSecret = ["CONFIDENTIAL", "SECRET", "TOP_SECRET"].includes(item.security_level);
  const reason = item.reason || DOC_WORKFLOW_LABELS[item.reason_code] || (item.handling_id ? "Cần chỉ đạo" : "");
  return `<button type="button" class="row" data-action="open-doc" data-id="${Number(item.document_id)}">
    <b>${esc(item.reference || `Văn bản #${item.document_id}`)} ${isSecret ? pill("Mật", "rd") : item.security_level === "RESTRICTED" ? pill("Hạn chế", "am") : ""}</b>
    ${
      left === null
        ? "<span></span>"
        : pill(isOverdue ? `Quá hạn ${-left} ngày` : `Hạn ${formatDate(String(item.due_date).slice(0, 10))}`, isOverdue ? "rd" : "")
    }
    <span class="mu">${esc(item.summary)}${reason ? ` · ${esc(reason)}` : ""}${item.from_user_name ? ` · Từ: ${esc(item.from_user_name)}` : ""}</span>
    <span>${item.handling_started_at ? pill("Đang xử lý") : item.handling_id ? pill("Chờ xử lý", "am") : pill(DOC_STATUS_LABELS[item.status] || item.status || "", "")}</span>
  </button>`;
}

export function renderDocsPage() {
  const leader = isLeader();
  const isDirectionTab = store.params.k === "dir";
  const list = isDirectionTab ? store.directionDocs : store.waitingDocs;

  return `${
    leader
      ? `<div class="doc-tabs" role="tablist">
          <button type="button" class="doc-tab ${!isDirectionTab ? "on" : ""}" data-action="nav" data-view="docs">
            Hồ sơ chờ xử lý (${store.waitingTotal})
          </button>
          <button type="button" class="doc-tab ${isDirectionTab ? "on" : ""}" data-action="nav-docs-dir">
            Văn bản cần chỉ đạo (${store.directionTotal})
          </button>
        </div>`
      : ""
  }
  <div class="pn">
    ${store.documentsError ? `<div class="err" role="alert">${esc(store.documentsError)}</div>` : ""}
    ${
      store.documentsLoading
        ? '<div class="empty">Đang tải hồ sơ...</div>'
        : list.length
          ? list.map(renderWaitingDocRow).join("")
          : `<div class="empty">${
              isDirectionTab
                ? "Không có văn bản nào đang chờ ý kiến chỉ đạo."
                : "Không có hồ sơ nào đang chờ bạn xử lý."
            }</div>`
    }
  </div>`;
}

export function renderApprovalsPage() {
  const items = store.approvalItems || [];
  if (store.approvalLoading) {
    return '<section class="pn"><div class="empty">Đang tải hồ sơ trình ký từ SQL Server...</div></section>';
  }
  if (store.approvalError) {
    return `<div class="err" role="alert">
      <span>${esc(store.approvalError)}</span>
      <button type="button" class="btn sm" data-action="reload-approvals">Thử lại</button>
    </div>`;
  }

  return `<section class="pn" aria-label="Danh sách hồ sơ chờ ký">
    <h2>
      <span>Hồ sơ chờ ký (${items.length})</span>
      <button type="button" class="btn sm" data-action="reload-approvals">Làm mới</button>
    </h2>
    ${
      items.length
        ? items.map((item) => {
            const doc = item.document || {};
            const submitter = item.submitter || {};
            const approver = item.approver || {};
            return `<article class="approval-item">
              <div class="approval-item-head">
                <div>
                  <strong>${esc(doc.summary || `Văn bản #${item.document_id}`)}</strong>
                  <div class="mu">Trình bởi ${esc(submitter.full_name || "—")} · Người duyệt: ${esc(approver.full_name || "—")}</div>
                </div>
                ${pill(item.status === "PENDING" ? "Chờ duyệt" : item.status, "am")}
              </div>
              <div class="mu approval-meta">
                Phiên bản ${esc(item.version_no ?? "—")} · Bước ${esc(item.step_no ?? "—")}
                ${doc.doc_type_name ? ` · ${esc(doc.doc_type_name)}` : ""}
                ${doc.field_name ? ` · ${esc(doc.field_name)}` : ""}
              </div>
              ${
                item.status === "PENDING"
                  ? `<form class="approval-actions" data-form="decide-approval"
                      data-approval-id="${Number(item.approval_id)}"
                      data-row-ver="${esc(item.row_ver || "")}">
                      <label class="fm-col">
                        <span>Ý kiến (bắt buộc khi trả lại)</span>
                        <textarea name="note" rows="2" placeholder="Nhập ý kiến phê duyệt hoặc lý do trả lại..."></textarea>
                      </label>
                      <div class="btn-row-wrap">
                        <button type="submit" class="btn p" value="APPROVE">Phê duyệt</button>
                        <button type="submit" class="btn btn-danger" value="RETURN">Trả lại sửa</button>
                      </div>
                    </form>`
                  : `<div class="doc-footer-note">${esc(item.decision?.decision_note || "")}</div>`
              }
            </article>`;
          }).join("")
        : '<div class="empty">Không có hồ sơ nào đang chờ bạn ký duyệt.</div>'
    }
  </section>`;
}
