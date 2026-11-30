import { DOC_HANDLING_STATUS, DOC_WORKFLOW_LABELS } from "../config/constants.js";
import { getDocumentById } from "../services/docMockService.js";
import { canViewConfidentialDoc, store } from "../state/store.js";
import { addDaysFromToday, formatDate } from "../utils/date.js";
import { esc, pill } from "../utils/dom.js";

export function renderDocDetailPage() {
  const doc = getDocumentById(store.params.id);
  if (!doc) {
    return '<div class="empty">Không tìm thấy thông tin hồ sơ.</div>';
  }

  const canUpdateStatus =
    doc.to === store.user.id &&
    ["HANDLE_MAIN", "HANDLE_COORDINATE"].includes(doc.r);

  const canAccessFiles = canViewConfidentialDoc(doc);

  return `<section class="pn" aria-label="Chi tiết hồ sơ">
    <h2>
      <span>${esc(doc.sym)} ${doc.sec ? pill("Văn bản mật", "rd") : ""}</span>
      ${pill(DOC_HANDLING_STATUS[doc.st] || doc.st, doc.st === "DOING" ? "am" : "")}
    </h2>

    <dl class="kv">
      <dt>Cơ quan ban hành</dt>
      <dd>${esc(doc.org || "—")}</dd>

      <dt>Trích yếu nội dung</dt>
      <dd>${esc(doc.sum)}</dd>

      <dt>Nhiệm vụ xử lý</dt>
      <dd>${esc(DOC_WORKFLOW_LABELS[doc.r] || doc.r)}</dd>

      <dt>Hạn xử lý</dt>
      <dd>${doc.due === null ? "Không đặt hạn" : formatDate(addDaysFromToday(doc.due))}</dd>

      <dt>Ý kiến chỉ đạo</dt>
      <dd>${esc(doc.ins || "Chưa có ý kiến chỉ đạo")}</dd>

      <dt>Tệp đính kèm</dt>
      <dd>
        ${
          canAccessFiles
            ? doc.files.length
              ? doc.files
                  .map(
                    (f) =>
                      `<a href="#" data-action="sprint-info" data-label="Tải tệp đính kèm có kiểm soát quyền" data-sprint="2">${esc(
                        f,
                      )}</a>`,
                  )
                  .join(", ")
              : "Không có tệp đính kèm"
            : '<span class="secret-notice">Văn bản mật: Chỉ Lãnh đạo có thẩm quyền hoặc cán bộ được giao trực tiếp mới được xem/tải tệp.</span>'
        }
      </dd>
    </dl>

    ${
      canUpdateStatus
        ? `<form class="fm" style="border-top:1px solid var(--ln-soft)" data-form="update-doc" data-id="${doc.id}">
            <label for="doc-status-select">
              <span>Cập nhật trạng thái xử lý</span>
              <select id="doc-status-select" name="status">
                ${Object.entries(DOC_HANDLING_STATUS)
                  .map(
                    ([key, label]) =>
                      `<option value="${key}" ${doc.st === key ? "selected" : ""}>${esc(
                        label,
                      )}</option>`,
                  )
                  .join("")}
              </select>
            </label>
            <div>
              <button type="submit" class="btn p">Lưu trạng thái</button>
            </div>
          </form>`
        : '<div class="doc-footer-note">Nghiệp vụ luân chuyển tiếp theo (chỉ đạo, vào sổ văn bản đến, chỉnh sửa & trình lại dự thảo) được triển khai ở Sprint 2.</div>'
    }
  </section>`;
}
