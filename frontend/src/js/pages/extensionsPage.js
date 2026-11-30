import { EXTENSION_STATUS, FIELDS } from "../config/constants.js";
import { canApproveExtensions, store } from "../state/store.js";
import { formatDate } from "../utils/date.js";
import { esc, pill } from "../utils/dom.js";

export function renderExtensionsPage() {
  const canDecide = canApproveExtensions();
  const activeTab = canDecide ? store.extensionTab : "mine";
  const items = store.extensionItems || [];
  const summary = store.extensionSummary || { pending: 0, approved: 0, rejected: 0, total: 0 };

  const selectedItem =
    items.find((it) => Number(it.request_id) === Number(store.selectedExtensionId)) ||
    items[0] ||
    null;

  const confirmModal = store.confirmExtensionModal;

  return `${
    canDecide
      ? `<div class="doc-tabs" role="tablist">
          <button
            type="button"
            class="doc-tab ${activeTab === "queue" ? "on" : ""}"
            data-action="switch-ext-tab"
            data-tab="queue"
          >
            Hàng chờ duyệt gia hạn (${summary.pending ?? 0})
          </button>
          <button
            type="button"
            class="doc-tab ${activeTab === "mine" ? "on" : ""}"
            data-action="switch-ext-tab"
            data-tab="mine"
          >
            Đề xuất của tôi
          </button>
        </div>`
      : ""
  }

  ${
    confirmModal
      ? `<div class="confirm-banner" role="alertdialog" aria-label="Xác nhận quyết định gia hạn">
          <div>
            <strong>
              ${
                confirmModal.decision === "APPROVE"
                  ? `Xác nhận ĐỒNG Ý gia hạn nhiệm vụ ${esc(confirmModal.taskCode)} đến ${formatDate(confirmModal.proposedDueDate)}?`
                  : `Xác nhận TỪ CHỐI đề xuất gia hạn nhiệm vụ ${esc(confirmModal.taskCode)}?`
              }
            </strong>
            <div class="mu">
              ${confirmModal.note ? `Ý kiến phản hồi: ${esc(confirmModal.note)}` : "Không có ghi chú bổ sung."}
            </div>
          </div>
          <div class="btn-row-wrap">
            <button type="button" class="btn p" data-action="confirm-decide-extension" ${store.workflowBusy ? "disabled" : ""}>
              ${store.workflowBusy ? "Đang xử lý..." : "Xác nhận"}
            </button>
            <button type="button" class="btn" data-action="cancel-confirm-extension" ${store.workflowBusy ? "disabled" : ""}>
              Hủy
            </button>
          </div>
        </div>`
      : ""
  }

  <div class="flt">
    <select aria-label="Lọc trạng thái gia hạn" data-action="filter-ext-status">
      <option value="PENDING" ${store.extensionStatusFilter === "PENDING" ? "selected" : ""}>Chờ duyệt</option>
      <option value="APPROVED" ${store.extensionStatusFilter === "APPROVED" ? "selected" : ""}>Đồng ý gia hạn</option>
      <option value="REJECTED" ${store.extensionStatusFilter === "REJECTED" ? "selected" : ""}>Từ chối</option>
      <option value="ALL" ${store.extensionStatusFilter === "ALL" ? "selected" : ""}>Tất cả trạng thái</option>
    </select>
    <button type="button" class="btn" data-action="reload-extensions">Làm mới</button>
  </div>

  ${
    store.extensionLoading
      ? '<div class="pn"><div class="empty">Đang tải danh sách đề xuất gia hạn...</div></div>'
      : store.extensionError
        ? `<div class="err" role="alert">
            <span>${esc(store.extensionError)}</span>
            <button type="button" class="btn sm" data-action="reload-extensions">Thử lại</button>
          </div>`
        : `<div class="cols">
            <section class="pn" aria-label="Danh sách đề xuất gia hạn">
              <h2>
                <span>Danh sách đề xuất (${items.length})</span>
                ${pill(`${summary.pending ?? 0} chờ duyệt`, "am")}
              </h2>
              ${
                items.length
                  ? items
                      .map((it) => {
                        const isSelected = selectedItem && Number(it.request_id) === Number(selectedItem.request_id);
                        const variant =
                          it.status === "APPROVED" ? "gr" : it.status === "REJECTED" ? "rd" : "am";
                        return `<button
                          type="button"
                          class="row ${isSelected ? "row-selected" : ""}"
                          data-action="select-extension"
                          data-id="${it.request_id}"
                        >
                          <b>${esc(it.task_code)} · ${esc(it.task_title)}</b>
                          ${pill(EXTENSION_STATUS[it.status] || it.status, variant)}
                          <span class="mu">
                            Đề xuất bởi ${esc(it.requested_by_name)} · Hạn cũ ${formatDate(it.old_due_date)} → Hạn mới ${formatDate(it.proposed_due_date)}
                          </span>
                        </button>`;
                      })
                      .join("")
                  : '<div class="empty">Không có đề xuất gia hạn nào phù hợp bộ lọc.</div>'
              }
            </section>

            <section class="pn" aria-label="Chi tiết đề xuất gia hạn">
              <h2><span>Chi tiết & Phê duyệt</span></h2>
              ${
                !selectedItem
                  ? '<div class="empty">Chọn một đề xuất bên trái để xem chi tiết.</div>'
                  : `<dl class="kv">
                      <dt>Nhiệm vụ</dt>
                      <dd>
                        <strong>${esc(selectedItem.task_code)}</strong> – ${esc(selectedItem.task_title)}
                        <div style="margin-top:6px">
                          <button type="button" class="btn sm" data-action="open-task" data-id="${selectedItem.task_id}">
                            Mở chi tiết nhiệm vụ
                          </button>
                        </div>
                      </dd>

                      <dt>Lĩnh vực</dt>
                      <dd>${esc(selectedItem.field_name || FIELDS[selectedItem.field_id] || "—")}</dd>

                      <dt>Người đề xuất</dt>
                      <dd>${esc(selectedItem.requested_by_name)}</dd>

                      <dt>Hạn hiện tại</dt>
                      <dd>${formatDate(selectedItem.old_due_date)}</dd>

                      <dt>Hạn đề xuất mới</dt>
                      <dd><strong>${formatDate(selectedItem.proposed_due_date)}</strong> (+${selectedItem.extension_calendar_days ?? 0} ngày)</dd>

                      <dt>Lý do xin gia hạn</dt>
                      <dd>${esc(selectedItem.reason)}</dd>

                      <dt>Trạng thái</dt>
                      <dd>${pill(EXTENSION_STATUS[selectedItem.status] || selectedItem.status, selectedItem.status === "APPROVED" ? "gr" : selectedItem.status === "REJECTED" ? "rd" : "am")}</dd>
                    </dl>

                    ${
                      canDecide && activeTab === "queue" && selectedItem.status === "PENDING"
                        ? `<form
                            class="fm"
                            style="border-top:1px solid var(--ln-soft)"
                            data-form="request-decide-extension"
                            data-request-id="${selectedItem.request_id}"
                            data-row-ver="${esc(selectedItem.row_ver || "")}"
                            data-task-code="${esc(selectedItem.task_code || "")}"
                            data-proposed-due="${esc(selectedItem.proposed_due_date || "")}"
                          >
                            <label class="fm-col">
                              <span>Ý kiến lãnh đạo (bắt buộc nếu từ chối)</span>
                              <textarea name="note" rows="3" placeholder="Nhập lý do phê duyệt hoặc từ chối gia hạn..."></textarea>
                            </label>
                            <div class="btn-row-wrap">
                              <button type="submit" value="APPROVE" class="btn p" ${store.workflowBusy ? "disabled" : ""}>
                                Đồng ý gia hạn
                              </button>
                              <button type="submit" value="REJECT" class="btn btn-danger" ${store.workflowBusy ? "disabled" : ""}>
                                Từ chối
                              </button>
                            </div>
                          </form>`
                        : selectedItem.decision_note
                          ? `<div class="doc-footer-note">Phản hồi của lãnh đạo (${esc(selectedItem.decided_by_name || "")}): ${esc(selectedItem.decision_note)}</div>`
                          : ""
                    }`
              }
            </section>
          </div>`
  }`;
}