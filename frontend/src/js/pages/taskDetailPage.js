import {
  EXTENSION_STATUS,
  FIELDS,
  PRIORITY_LABELS,
  TASK_STATUS,
} from "../config/constants.js";
import { store } from "../state/store.js";
import {
  formatDate,
  formatDateTime,
  getTaskDeadlineBadge,
  getTaskDeadlineLabel,
} from "../utils/date.js";
import { esc, pill, progressBar } from "../utils/dom.js";
import { renderTaskLeaderActions } from "./trackingPage.js";
import { renderLifecycleBottom, renderLifecycleTop } from "./taskLifecyclePanel.js";

export function renderTaskDetailPage() {
  const t = store.taskDetail;

  if (store.detailLoading) {
    return '<div class="pn"><div class="empty">Đang tải chi tiết nhiệm vụ...</div></div>';
  }

  if (store.taskError) {
    return `<div class="err" role="alert">
      <span>${esc(store.taskError)}</span>
      <button type="button" class="btn sm" data-action="reload-task-detail" data-id="${Number(store.params.id)}">
        Thử lại
      </button>
    </div>`;
  }

  if (!t) {
    return '<div class="empty">Không tìm thấy thông tin nhiệm vụ.</div>';
  }

  const isMine = t.is_mine === true || t.to === store.user.id;
  // SUBMITTED (chờ đánh giá) và RETURNED (bị trả lại) cũng không cập nhật tiến độ được
  const isFinished = ["DONE", "CANCELLED", "SUBMITTED", "RETURNED"].includes(t.st);
  const lc = store.taskLifecycle && store.taskLifecycle.task_id === t.id ? store.taskLifecycle : null;
  const reviewRequired = lc ? lc.review_required : false;
  const lateRequired = Boolean(lc?.actions?.late_reason_required);
  const badge = getTaskDeadlineBadge(t);
  const statusVariant = t.st === "DONE" ? "gr" : t.st === "RETURNED" ? "rd" : t.st === "IN_PROGRESS" ? "" : "am";

  return `<div class="cols">
    <section class="pn" aria-label="Thông tin nhiệm vụ">
      <h2>
        <span>${esc(t.title)}</span>
        ${pill(badge.text, badge.variant)}
      </h2>
      <dl class="kv">
        <dt>Mã nhiệm vụ</dt>
        <dd>${esc(t.code || `NV${String(t.id).padStart(6, "0")}`)}</dd>

        <dt>Lĩnh vực</dt>
        <dd>${esc(t.fieldName || FIELDS[t.f] || "—")}</dd>

        <dt>Người giao</dt>
        <dd>${esc(t.byName || "—")}</dd>

        <dt>Người xử lý</dt>
        <dd>${esc(t.assigneeName || "—")}</dd>

        <dt>Mức ưu tiên</dt>
        <dd>${esc(PRIORITY_LABELS[t.pri] || t.pri || "Bình thường")}</dd>

        <dt>Thời gian thực hiện</dt>
        <dd>${formatDate(t.start)} – ${formatDate(t.due)} (${esc(getTaskDeadlineLabel(t))})</dd>

        <dt>Nội dung yêu cầu</dt>
        <dd>${esc(t.desc || "Chưa có mô tả chi tiết")}</dd>

        <dt>Tệp đính kèm</dt>
        <dd>${t.files.length ? t.files.map(esc).join(", ") : "Không có tệp đính kèm"}</dd>

        <dt>Tiến độ hiện tại</dt>
        <dd style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          ${progressBar(t.pr)}
          <strong>${t.pr}%</strong>
          ${pill(TASK_STATUS[t.st] || t.st, statusVariant)}
        </dd>
      </dl>
    </section>

    <div>
      ${renderLifecycleTop(t)}
      <section class="pn" aria-label="Cập nhật tiến độ">
        <h2><span>Cập nhật tiến độ</span></h2>
        ${
          isFinished
            ? `<div class="empty">${t.st === "SUBMITTED" ? "Kết quả đã nộp, đang chờ người giao đánh giá." : t.st === "RETURNED" ? "Việc đã trả lại người giao." : "Nhiệm vụ đã kết thúc, không thể cập nhật thêm."}</div>`
            : !isMine
              ? '<div class="empty">Chỉ người được giao mới có quyền cập nhật tiến độ. Bạn đang xem ở chế độ chỉ đọc.</div>'
              : `<form class="fm" data-form="update-task" data-id="${t.id}">
                  <div class="radio-group">
                    <label>
                      <input type="radio" name="st" value="IN_PROGRESS" checked data-action="task-status-radio" />
                      <span>Đang làm</span>
                    </label>
                    ${
                      reviewRequired
                        ? '<span class="mu">Làm xong thì dùng khối <strong>Nộp kết quả</strong> bên dưới.</span>'
                        : `<label>
                      <input type="radio" name="st" value="DONE" data-action="task-status-radio" />
                      <span>Hoàn thành</span>
                    </label>`
                    }
                  </div>

                  <label class="progress-control" for="task-progress-range">
                    <span>Tiến độ</span>
                    <input
                      type="range"
                      id="task-progress-range"
                      min="0"
                      max="100"
                      step="5"
                      value="${t.pr}"
                      data-action="task-progress-range"
                    />
                    <strong id="task-progress-value">${t.pr}%</strong>
                  </label>

                  <textarea
                    id="task-progress-note"
                    rows="3"
                    placeholder="Nhập ghi chú kết quả thực hiện hoặc vướng mắc (nếu có)..."
                  ></textarea>

                  ${
                    lateRequired
                      ? `<label class="fm-col"><span class="err-text">Việc đã quá hạn – lý do chậm và biện pháp khắc phục *</span>
                          <textarea id="task-late-reason" rows="2" required maxlength="1000"
                            placeholder="VD: Chờ số liệu của Trạm Y tế; đã đôn đốc, hoàn thành trước thứ Sáu"></textarea></label>`
                      : ""
                  }

                  ${store.error ? `<div class="err" role="alert">${esc(store.error)}</div>` : ""}

                  ${
                    store.conflictReload
                      ? `<div>
                          <button type="button" class="btn" data-action="reload-task-detail" data-id="${t.id}">
                            Tải lại dữ liệu mới nhất
                          </button>
                        </div>`
                      : ""
                  }

                  <div>
                    <button type="submit" class="btn p" ${store.savingTask ? "disabled" : ""}>
                      ${store.savingTask ? "Đang lưu..." : "Lưu cập nhật"}
                    </button>
                  </div>
                </form>`
        }
      </section>

      <section class="pn" style="margin-top:18px" aria-label="Lịch sử cập nhật">
        <h2><span>Lịch sử cập nhật</span></h2>
        ${
          t.hist.length
            ? t.hist
                .map(
                  (h) => `<div class="row">
                    <span>
                      ${esc(TASK_STATUS[h.from] || h.from)} → <strong>${esc(
                        TASK_STATUS[h.to] || h.to,
                      )}</strong> (${h.pr}%)${h.note ? ` · ${esc(h.note)}` : ""}
                      ${(() => {
                        const late = (lc?.events || []).find((e) => e.update_id === h.id && e.late_reason);
                        return late ? `<br><span class="err-text">Lý do chậm: ${esc(late.late_reason)}</span>` : "";
                      })()}
                    </span>
                    <span class="mu">${esc(h.who || "")} · ${formatDateTime(h.at)}</span>
                  </div>`,
                )
                .join("")
            : '<div class="empty">Chưa có lịch sử cập nhật tiến độ.</div>'
        }
      </section>

      ${
        t.extensionRequests?.length
          ? `<section class="pn" style="margin-top:18px" aria-label="Đề xuất gia hạn">
              <h2><span>Lịch sử đề xuất gia hạn</span></h2>
              ${t.extensionRequests
                .map(
                  (ext) => `<div class="ext-item">
                    <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
                      <strong>Xin gia hạn đến ${formatDate(ext.proposed_due_date)}</strong>
                      ${pill(
                        EXTENSION_STATUS[ext.status] || ext.status,
                        ext.status === "APPROVED" ? "gr" : ext.status === "REJECTED" ? "rd" : "am",
                      )}
                    </div>
                    <span class="mu">Lý do: ${esc(ext.reason)}</span>
                    ${
                      ext.decision_note
                        ? `<span class="mu">Phản hồi: ${esc(ext.decision_note)}</span>`
                        : ""
                    }
                  </div>`,
                )
                .join("")}
            </section>`
          : ""
      }
      ${renderLifecycleBottom(t)}
      ${renderTaskLeaderActions(t)}
    </div>
  </div>`;
}
