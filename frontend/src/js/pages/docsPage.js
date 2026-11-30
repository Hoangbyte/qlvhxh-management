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
  const canAppr = canApproveDocuments();
  const list = getPendingApprovals(store.user.id, store.roleCode, canAppr);

  return `<div class="pn">
    ${
      list.length
        ? list
            .map(
              (item) => `<button
                type="button"
                class="row"
                data-action="sprint-info"
                data-label="Duyệt hoặc trả lại dự thảo (bắt buộc nhập lý do)"
                data-sprint="2"
              >
                <b>${esc(item.title)}</b>
                ${pill("Chờ duyệt", "am")}
                <span class="mu">
                  Trình bởi ${esc(item.submittedBy)}${
                    store.roleCode === "PTP" ? " · Duyệt thay theo ủy quyền của Trưởng phòng" : ""
                  }
                </span>
              </button>`,
            )
            .join("")
        : '<div class="empty">Hiện không có hồ sơ dự thảo nào chờ bạn ký duyệt.</div>'
    }
  </div>`;
}
