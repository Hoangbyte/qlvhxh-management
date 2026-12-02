import { DOC_HANDLING_STATUS, DOC_WORKFLOW_LABELS } from "../config/constants.js";
import {
  getDirectionDocuments,
  getPendingApprovals,
  getWaitingDocuments,
} from "../services/docMockService.js";
import { canApproveDocuments, isLeader, store } from "../state/store.js";
import { addDaysFromToday, formatDate } from "../utils/date.js";
import { esc, pill } from "../utils/dom.js";

function renderDocRow(doc) {
  const isOverdue = doc.due !== null && doc.due < 0;
  return `<button type="button" class="row" data-action="open-doc" data-id="${doc.id}">
    <b>${esc(doc.sym)} ${doc.sec ? pill("Mật", "rd") : ""}</b>
    ${
      doc.due === null
        ? "<span></span>"
        : pill(
            isOverdue ? `Quá hạn ${-doc.due} ngày` : `Hạn ${formatDate(addDaysFromToday(doc.due))}`,
            isOverdue ? "rd" : "",
          )
    }
    <span class="mu">${esc(doc.org)} · ${esc(doc.sum)} · ${esc(DOC_WORKFLOW_LABELS[doc.r] || doc.r)}</span>
    <span>${pill(DOC_HANDLING_STATUS[doc.st] || doc.st, doc.st === "DOING" ? "am" : "")}</span>
  </button>`;
}

export function renderDocsPage() {
  const leader = isLeader();
  const isDirectionTab = store.params.k === "dir";
  const userId = store.user.id;
  const list = isDirectionTab
    ? getDirectionDocuments(userId)
    : getWaitingDocuments(userId);

  return `${
    leader
      ? `<div class="doc-tabs" role="tablist">
          <button
            type="button"
            class="doc-tab ${!isDirectionTab ? "on" : ""}"
            data-action="nav"
            data-view="docs"
          >
            Hồ sơ chờ xử lý (${getWaitingDocuments(userId).length})
          </button>
          <button
            type="button"
            class="doc-tab ${isDirectionTab ? "on" : ""}"
            data-action="nav-docs-dir"
          >
            Văn bản cần chỉ đạo (${getDirectionDocuments(userId).length})
          </button>
        </div>`
      : ""
  }
  <div class="pn">
    ${
      list.length
        ? list.map(renderDocRow).join("")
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
