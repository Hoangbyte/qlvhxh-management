/**
 * Khối "Gửi xuống cấp dưới" (bổ sung, API POST /api/drafting/documents/:id/send) dùng chung cho
 * trang Soạn thảo theo mẫu và trang Chi tiết văn bản (văn bản đi và văn bản đến đã vào sổ).
 * Mục đích: Để biết | Xử lý / triển khai (vào Hồ sơ chờ xử lý của người nhận) | Giao việc (tạo nhiệm vụ kèm văn bản).
 */
import { TASK_STATUS } from "../config/constants.js";
import { store } from "../state/store.js";
import { formatDate, formatDateTime } from "../utils/date.js";
import { esc, pill } from "../utils/dom.js";
import { canAssignTasks } from "./trackingPage.js";

const PURPOSE = {
  INFO: "Để biết",
  HANDLE: "Xử lý / triển khai",
  TASK: "Giao việc (tạo nhiệm vụ)",
};
const SEND_TYPE = { INFO: "Để biết", MAIN: "Xử lý chính", COORDINATE: "Phối hợp", TASK: "Nhiệm vụ" };
const HANDLING_STATUS = { PENDING: "Chờ xử lý", DONE: "Đã xử lý", RECALLED: "Đã thu hồi" };

function isoPlus(days) {
  const d = new Date(Date.now() + days * 86400000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function sendStatus(s) {
  if (s.kind === "TASK") {
    return pill(TASK_STATUS[s.status] || s.status, s.status === "DONE" ? "gr" : s.status === "RETURNED" ? "rd" : "am");
  }
  if (s.type === "INFO") return pill("Đã gửi", "");
  if (s.status === "PENDING") return pill(s.started_at ? "Đang xử lý" : "Chờ xử lý", "am");
  return pill(HANDLING_STATUS[s.status] || s.status, s.status === "DONE" ? "gr" : "");
}

/** Danh sách đã gửi của văn bản. */
export function renderSendsList(sends) {
  if (!sends?.length) return '<div class="empty">Chưa gửi cho ai.</div>';
  return sends.map((s) => `<div class="row">
      <span><strong>${esc(s.to_name)}</strong> · ${esc(SEND_TYPE[s.type] || s.type)}
        ${s.task_code ? `<button type="button" class="btn sm" data-action="open-task" data-id="${s.ref_id}">${esc(s.task_code)}</button>` : ""}
        ${s.instruction ? `<br><span class="mu">${esc(s.instruction)}</span>` : ""}
        ${s.result_note ? `<br><span class="mu">Kết quả: ${esc(s.result_note)}</span>` : ""}</span>
      <span>${sendStatus(s)} ${s.due_date ? `<span class="mu">hạn ${formatDate(s.due_date)}</span>` : ""}
        <span class="mu">· ${esc(s.from_name)} gửi ${formatDateTime(s.created_at)}</span></span>
    </div>`).join("");
}

/**
 * @param {number} docId
 * @param {object[]} sends  danh sách đã gửi
 * @param {{title?: string, direction?: string, status?: string}} opts
 */
export function renderSendDownPanel(docId, sends, opts = {}) {
  const title = opts.title || "Gửi xuống cấp dưới";
  if (!canAssignTasks()) {
    return `<section class="pn" aria-label="${esc(title)}">
      <h2><span>${esc(title)}</span></h2>
      <p class="mu">Chỉ lãnh đạo (Phó Chủ tịch, Trưởng phòng, Phó Trưởng phòng) gửi văn bản xuống cấp dưới.
        Chuyên viên soạn xong thì mở chi tiết văn bản → <strong>Trình ký</strong>.</p>
      ${sends?.length ? renderSendsList(sends) : ""}
    </section>`;
  }
  if (opts.direction === "IN" && opts.status === "RECEIVED") {
    return `<section class="pn" aria-label="${esc(title)}"><h2><span>${esc(title)}</span></h2>
      <p class="mu">Văn bản đến chưa vào sổ: Văn thư vào sổ xong mới gửi xử lý được.</p></section>`;
  }
  const people = store.tracking.assignees || [];
  return `<section class="pn" aria-label="${esc(title)}">
    <h2><span>${esc(title)}</span></h2>
    <form class="fm" data-form="doc-send" data-id="${docId}">
      <fieldset class="fm-col"><legend>Gửi cho (chỉ cán bộ cấp dưới) *</legend>
        <div class="chk-grid">${people.map((a) => `<label><input type="checkbox" name="to_user_ids" value="${a.user_id}" />
          ${esc(a.full_name)} <span class="mu">– ${esc(a.role_name)}</span></label>`).join("") || '<span class="mu">Không có cán bộ cấp dưới.</span>'}</div>
      </fieldset>
      <div class="radio-group">
        ${Object.entries(PURPOSE).map(([k, v], i) => `<label><input type="radio" name="purpose" value="${k}" ${i === 1 ? "checked" : ""} /> <span>${v}</span></label>`).join("")}
      </div>
      <div class="fm-grid-3">
        <label class="fm-col"><span>Hạn (bắt buộc khi Xử lý / Giao việc)</span>
          <input type="date" name="due_date" min="${isoPlus(0)}" value="${isoPlus(5)}" /></label>
        <label class="fm-col"><span>Tên nhiệm vụ (khi Giao việc; bỏ trống = "Triển khai: trích yếu")</span>
          <input type="text" name="task_title" maxlength="300" /></label>
        <label class="fm-col"><span>Ý kiến chỉ đạo / yêu cầu</span>
          <input type="text" name="instruction" maxlength="1000" placeholder="VD: Triển khai trong tuần, báo cáo trước thứ Sáu" /></label>
      </div>
      <div><button type="submit" class="btn p" ${store.docBusy ? "disabled" : ""}>Gửi</button></div>
    </form>
    <div class="sends-head"><strong>Đã gửi</strong></div>
    ${renderSendsList(sends)}
  </section>`;
}
