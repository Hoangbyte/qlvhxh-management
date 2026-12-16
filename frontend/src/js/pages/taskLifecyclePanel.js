/**
 * Khối "vòng đời nhiệm vụ" trên trang Chi tiết nhiệm vụ (bổ sung, API /api/tasks/:id/lifecycle):
 *   Nhận việc / Trả lại việc giao sai, Việc bị trả lại + Giao lại, Nộp kết quả có minh chứng,
 *   Đánh giá Đạt / Chưa đạt, lịch sử nộp kết quả, việc cha / việc con và giao tiếp việc con.
 */
import { TASK_STATUS } from "../config/constants.js";
import { store } from "../state/store.js";
import { formatDate, formatDateTime } from "../utils/date.js";
import { esc, pill, progressBar } from "../utils/dom.js";

const DECISION = { PENDING: ["Chờ đánh giá", "am"], PASSED: ["Đạt", "gr"], FAILED: ["Chưa đạt", "rd"], CANCELLED: ["Đã hủy", ""] };

function isoToday() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function busy() {
  return store.docBusy ? "disabled" : "";
}

function acceptBlock(t, lc) {
  if (!lc.actions.can_accept) return "";
  return `<section class="pn lc-banner lc-am" aria-label="Nhận việc">
    <h2><span>Việc mới giao – bạn chưa xác nhận nhận việc</span></h2>
    <p class="mu">Bấm <strong>Nhận việc</strong> để bắt đầu. Nếu việc giao không đúng người, lĩnh vực hoặc thẩm quyền,
      chọn <strong>Trả lại việc giao sai</strong> và ghi lý do (chỉ trả lại được khi chưa nhận).</p>
    <div class="btn-row-wrap">
      <button type="button" class="btn p" data-action="task-accept" data-id="${t.id}" ${busy()}>Nhận việc</button>
    </div>
    <form class="fm" data-form="task-return" data-id="${t.id}">
      <label class="fm-col"><span>Lý do trả lại *</span>
        <input type="text" name="reason" required maxlength="500" placeholder="VD: Không thuộc lĩnh vực được phân công" />
      </label>
      <div><button type="submit" class="btn btn-danger" ${busy()}>Trả lại việc giao sai</button></div>
    </form>
  </section>`;
}

function returnedBlock(t, lc) {
  if (t.st !== "RETURNED") return "";
  const assignees = (store.tracking.assignees || []).filter((a) => a.user_id !== lc.returned_by);
  return `<section class="pn lc-banner lc-rd" aria-label="Việc bị trả lại">
    <h2><span>↩ Việc bị trả lại</span></h2>
    <dl class="kv">
      <dt>Người trả</dt><dd>${esc(lc.returned_by_name || "—")}</dd>
      <dt>Lúc</dt><dd>${formatDateTime(lc.returned_at)}</dd>
      <dt>Lý do</dt><dd><strong>${esc(lc.return_reason || "")}</strong></dd>
    </dl>
    ${
      lc.actions.can_reassign_back
        ? `<form class="fm" data-form="reassign-task" data-id="${t.id}">
            <div class="fm-grid-3">
              <label class="fm-col"><span>Giao lại cho *</span>
                <select name="new_assignee_id" required>
                  ${assignees.map((a) => `<option value="${a.user_id}">${esc(a.full_name)} – ${esc(a.role_name)}</option>`).join("")}
                </select>
              </label>
              <label class="fm-col"><span>Hạn mới (bỏ trống = giữ)</span><input type="date" name="new_due_date" min="${isoToday()}" /></label>
              <label class="fm-col"><span>Ghi chú *</span><input type="text" name="reason" required maxlength="500" value="Giao lại đúng người phụ trách" /></label>
            </div>
            <div class="btn-row-wrap"><button type="submit" class="btn p" ${busy()}>Giao lại</button>
              <span class="mu">Hoặc hủy việc ở khối Điều hành bên dưới.</span></div>
          </form>`
        : '<p class="mu">Việc đang chờ người giao xử lý (giao lại hoặc hủy).</p>'
    }
  </section>`;
}

function submitBlock(t, lc) {
  if (!lc.actions.can_submit) return "";
  return `<section class="pn" aria-label="Nộp kết quả">
    <h2><span>Nộp kết quả</span>${lc.review_required ? pill("Người giao sẽ đánh giá", "") : ""}</h2>
    <form class="fm" data-form="task-submit-result" data-id="${t.id}">
      <label class="fm-col"><span>Nội dung kết quả *</span>
        <textarea name="result_note" rows="3" required maxlength="1000" placeholder="Đã làm gì, kết quả ra sao"></textarea>
      </label>
      <p class="mu">Minh chứng: ghi <strong>ít nhất 1</strong> trong 3 ô dưới.</p>
      <div class="fm-grid-3">
        <label class="fm-col"><span>Mô tả minh chứng</span>
          <input type="text" name="evidence_note" maxlength="1000" placeholder="VD: Biên bản kiểm tra lưu tại tủ hồ sơ" /></label>
        <label class="fm-col"><span>Số, ký hiệu văn bản trả lời / báo cáo</span>
          <input type="text" name="reply_symbol" maxlength="60" placeholder="VD: 15/BC-VHXH" /></label>
        <label class="fm-col"><span>Mã văn bản trong hệ thống</span>
          <input type="number" name="evidence_document_id" min="1" placeholder="VD: 12" /></label>
      </div>
      <div><button type="submit" class="btn p" ${busy()}>Nộp kết quả</button></div>
    </form>
  </section>`;
}

function evaluateBlock(t, lc) {
  if (!lc.actions.can_evaluate) return "";
  const r = (lc.results || []).find((x) => x.decision === "PENDING");
  return `<section class="pn lc-banner lc-am" aria-label="Đánh giá kết quả">
    <h2><span>Kết quả chờ bạn đánh giá</span></h2>
    ${r ? `<dl class="kv">
      <dt>Người nộp</dt><dd>${esc(r.submitted_by_name)} · ${formatDateTime(r.submitted_at)}</dd>
      <dt>Kết quả</dt><dd>${esc(r.result_note)}</dd>
      <dt>Minh chứng</dt><dd>${resultEvidence(r)}</dd>
    </dl>` : ""}
    <form class="fm" data-form="task-evaluate" data-id="${t.id}">
      <label class="fm-col"><span>Nhận xét (bắt buộc khi Chưa đạt)</span>
        <input type="text" name="note" maxlength="1000" /></label>
      <div class="btn-row-wrap">
        <button type="submit" class="btn p" name="decision" value="PASS" ${busy()}>Đạt – hoàn thành</button>
        <button type="submit" class="btn btn-danger" name="decision" value="FAIL" ${busy()}>Chưa đạt – làm tiếp</button>
      </div>
    </form>
  </section>`;
}

function resultEvidence(r) {
  const parts = [];
  if (r.evidence_note) parts.push(esc(r.evidence_note));
  if (r.reply_symbol) parts.push(`VB trả lời: <strong>${esc(r.reply_symbol)}</strong>`);
  if (r.evidence_document_id) {
    parts.push(`<button type="button" class="btn sm" data-action="open-doc" data-id="${r.evidence_document_id}">
      ${esc(r.evidence_document_symbol || `Văn bản #${r.evidence_document_id}`)}</button>`);
  }
  return parts.join(" · ") || "—";
}

function resultsHistory(lc) {
  if (!lc.results?.length) return "";
  return `<section class="pn" aria-label="Lịch sử nộp kết quả">
    <h2><span>Lịch sử nộp kết quả và đánh giá</span></h2>
    ${lc.results.map((r) => {
      const [label, variant] = DECISION[r.decision] || [r.decision, ""];
      return `<div class="ext-item">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <strong>${formatDateTime(r.submitted_at)} – ${esc(r.submitted_by_name)}</strong>${pill(label, variant)}
        </div>
        <span>${esc(r.result_note)}</span>
        <span class="mu">Minh chứng: ${resultEvidence(r)}</span>
        ${r.decided_at ? `<span class="mu">Đánh giá: ${esc(r.decided_by_name || "")} · ${formatDateTime(r.decided_at)}${r.decision_note ? ` – ${esc(r.decision_note)}` : ""}</span>` : ""}
      </div>`;
    }).join("")}
  </section>`;
}

function treeBlock(t, lc) {
  const assignees = store.tracking.assignees || [];
  const canSub = lc.actions.can_assign_subtask;
  if (!lc.parent && !lc.children?.length && !canSub) return "";
  const due = t.due ? new Date(t.due.getTime() - t.due.getTimezoneOffset() * 60000).toISOString().slice(0, 10) : "";
  return `<section class="pn" aria-label="Tiến độ các cấp">
    <h2><span>Tiến độ các cấp</span></h2>
    ${lc.parent ? `<div class="row"><span>Việc cấp trên:
        <button type="button" class="btn sm" data-action="open-task" data-id="${lc.parent.task_id}">${esc(lc.parent.task_code)}</button>
        ${esc(lc.parent.title)}</span></div>` : ""}
    ${(lc.children || []).map((c) => `<div class="row">
        <span><button type="button" class="btn sm" data-action="open-task" data-id="${c.task_id}">${esc(c.task_code)}</button>
          ${esc(c.title)} – <span class="mu">${esc(c.assignee_name)}</span></span>
        <span style="display:flex;gap:8px;align-items:center">${progressBar(c.progress_percent)} ${c.progress_percent}%
          ${pill(TASK_STATUS[c.status] || c.status, c.deadline_state === "OVERDUE" ? "rd" : c.status === "DONE" ? "gr" : "")}
          <span class="mu">hạn ${formatDate(c.due_date)}</span></span>
      </div>`).join("")}
    ${!lc.parent && !(lc.children || []).length ? '<div class="empty">Chưa giao tiếp việc con nào.</div>' : ""}
    ${canSub ? `<form class="fm" data-form="task-subtask" data-id="${t.id}" style="border-top:1px solid var(--ln-soft)">
        <strong>Giao tiếp việc con cho cấp dưới</strong>
        <div class="fm-grid-3">
          <label class="fm-col"><span>Tên việc con *</span><input type="text" name="title" required maxlength="300" /></label>
          <label class="fm-col"><span>Giao cho *</span>
            <select name="assignee_id" required>
              ${assignees.map((a) => `<option value="${a.user_id}">${esc(a.full_name)} – ${esc(a.role_name)}</option>`).join("")}
            </select></label>
          <label class="fm-col"><span>Hạn (không sau ${formatDate(t.due)}) *</span>
            <input type="date" name="due_date" required min="${isoToday()}" max="${due}" /></label>
        </div>
        <label class="fm-col"><span>Yêu cầu cụ thể</span><input type="text" name="description" maxlength="2000" /></label>
        <div><button type="submit" class="btn p" ${busy()}>Giao việc con</button></div>
      </form>` : ""}
  </section>`;
}

/** Khối hiển thị phía trên cột phải của trang chi tiết nhiệm vụ. */
export function renderLifecycleTop(t) {
  const lc = store.taskLifecycle;
  if (!lc || lc.task_id !== t.id) return "";
  return acceptBlock(t, lc) + returnedBlock(t, lc) + evaluateBlock(t, lc);
}

/** Khối hiển thị phía dưới (nộp kết quả, lịch sử, việc con). */
export function renderLifecycleBottom(t) {
  const lc = store.taskLifecycle;
  if (!lc || lc.task_id !== t.id) return "";
  return submitBlock(t, lc) + resultsHistory(lc) + treeBlock(t, lc);
}

/** Hàng chờ của người giao việc: việc bị trả lại, kết quả chờ đánh giá (trang Việc của tôi). */
export function renderMyQueue() {
  const q = store.myQueue;
  if (!q || !q.items?.length) return "";
  return `<section class="pn lc-banner lc-am" style="margin-bottom:18px" aria-label="Việc đã giao chờ tôi xử lý">
    <h2><span>Việc đã giao đang chờ tôi</span>
      ${q.returned ? pill(`${q.returned} bị trả lại`, "rd") : ""} ${q.to_review ? pill(`${q.to_review} chờ đánh giá`, "am") : ""}</h2>
    ${q.items.map((x) => `<div class="row">
      <span><button type="button" class="btn sm" data-action="open-task" data-id="${x.task_id}">${esc(x.task_code)}</button>
        ${esc(x.title)} – <span class="mu">${esc(x.assignee_name)}</span></span>
      <span>${x.status === "RETURNED"
        ? `${pill("↩ Bị trả lại", "rd")} <span class="mu">${esc(x.return_reason || "")}</span>`
        : `${pill("Chờ đánh giá", "am")} <span class="mu">nộp ${formatDateTime(x.submitted_at)}</span>`}</span>
    </div>`).join("")}
  </section>`;
}
