/**
 * Chi tiết văn bản / hồ sơ – dữ liệu từ GET /api/documents/:id.
 * Backend trả 404 nếu văn bản không tồn tại hoặc nằm ngoài quyền xem (đặc tả §1.3),
 * và chỉ trả danh sách tệp khi người xem có quyền tải (can_download).
 */
import {
  DOC_STATUS_LABELS,
  HANDLING_TYPE_LABELS,
  RECEIVED_VIA_LABELS,
  SECURITY_LABELS,
  URGENCY_LABELS,
} from "../config/constants.js";
import { store } from "../state/store.js";
import { formatDate, formatDbDateTime } from "../utils/date.js";
import { renderSendDownPanel } from "./sendDownPanel.js";
import { esc, pill } from "../utils/dom.js";
import { canReceiveIncoming, securityPill } from "./incomingDocsPage.js";
import { APPROVERS, canIssueOutgoing } from "./outgoingDocsPage.js";

function formatSize(bytes) {
  const n = Number(bytes || 0);
  if (n >= 1048576) return `${(n / 1048576).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

function dateOnly(value) {
  return value ? formatDate(String(value).slice(0, 10)) : "—";
}

function renderHandlings(doc) {
  if (!doc.handlings?.length) return '<div class="empty">Chưa có luân chuyển xử lý.</div>';
  return `<div class="table-wrap"><table class="reg-table">
    <thead><tr><th>Loại</th><th>Từ</th><th>Đến</th><th>Ý kiến / Chỉ đạo</th><th>Hạn</th><th>Trạng thái</th></tr></thead>
    <tbody>
      ${doc.handlings
        .map(
          (h) => `<tr>
            <td>${esc(HANDLING_TYPE_LABELS[h.handling_type] || h.handling_type)}</td>
            <td>${esc(h.from_user_name)}</td>
            <td>${esc(h.to_user_name)}</td>
            <td>${esc(h.instruction || "—")}</td>
            <td>${dateOnly(h.due_date)}</td>
            <td>${pill(
              h.status === "DONE" ? "Đã xử lý" : h.status === "RECALLED" ? "Thu hồi" : h.started_at ? "Đang xử lý" : "Chờ xử lý",
              h.status === "DONE" ? "gr" : h.started_at ? "" : "am",
            )}${h.result_note ? `<div class="mu">${esc(h.result_note)}</div>` : ""}</td>
          </tr>`,
        )
        .join("")}
    </tbody>
  </table></div>`;
}

function renderAttachments(doc) {
  if (!doc.can_download) {
    return '<span class="secret-notice">Bạn được xem trích yếu nhưng không có quyền tải tệp của văn bản này.</span>';
  }
  if (!doc.attachments?.length) return '<span class="mu">Chưa có tệp đính kèm.</span>';
  return doc.attachments
    .map(
      (a) => `<div class="attachment-row">
        <button type="button" class="btn sm" data-action="download-attachment" data-id="${a.attachment_id}">
          Tải về
        </button>
        <span class="attachment-name">${esc(a.original_name)}</span>
        <span class="mu">${formatSize(a.size_bytes)} · ${esc(a.uploaded_by_name || "")} · ${esc(formatDbDateTime(a.uploaded_at))}${a.version_no ? ` · phiên bản ${a.version_no}` : ""}</span>
      </div>`,
    )
    .join("");
}

// LỖI-01 – Người được giao cập nhật: Chờ xử lý -> Đang xử lý -> Đã xử lý (ghi kết quả)
function renderMyHandlings(doc) {
  const mine = (doc.handlings || []).filter(
    (h) => h.to_user_id === store.user?.id && h.status === "PENDING" && ["MAIN", "COORDINATE"].includes(h.handling_type),
  );
  if (!mine.length) return "";
  return mine
    .map(
      (h) => `<form class="fm" data-form="handling-done" data-id="${h.handling_id}" style="border-top:1px solid var(--ln-soft)">
        <p style="margin:0"><strong>Bạn được giao ${h.handling_type === "MAIN" ? "xử lý chính" : "phối hợp"}</strong>
          ${h.instruction ? ` – ${esc(h.instruction)}` : ""} · ${h.started_at ? pill("Đang xử lý") : pill("Chờ xử lý", "am")}</p>
        <label class="fm-col"><span>Kết quả xử lý${h.handling_type === "MAIN" ? " *" : ""}</span>
          <textarea name="note" rows="2" maxlength="1000" ${h.handling_type === "MAIN" ? "required" : ""}></textarea></label>
        <div class="btn-row-wrap">
          ${h.started_at ? "" : `<button type="button" class="btn" data-action="handling-start" data-id="${h.handling_id}" ${store.docBusy ? "disabled" : ""}>Bắt đầu xử lý</button>`}
          <button type="submit" class="btn p" ${store.docBusy ? "disabled" : ""}>Hoàn thành xử lý</button>
        </div>
      </form>`,
    )
    .join("");
}

function renderActions(doc) {
  const isIn = doc.direction === "IN";
  const isOwner = doc.created_by === store.user?.id;
  const canReceive = canReceiveIncoming();
  const blocks = [];

  if (isIn && canReceive && doc.status === "RECEIVED") {
    blocks.push(`<button type="button" class="btn p" data-action="register-incoming" data-id="${doc.document_id}" ${store.docBusy ? "disabled" : ""}>
      Vào sổ đến
    </button>`);
  }
  if (isIn && canReceive && doc.status !== "COMPLETED") {
    blocks.push(`<button type="button" class="btn" data-action="toggle-doc-edit">
      ${store.docEditOpen ? "Đóng sửa thông tin" : doc.status === "RECEIVED" ? "Sửa thông tin" : "Hiệu chỉnh (có lý do)"}
    </button>`);
  }
  if (!isIn && canIssueOutgoing() && ["APPROVED", "SIGNED", "NUMBERED"].includes(doc.status)) {
    blocks.push(`<button type="button" class="btn p" data-action="issue-outgoing" data-id="${doc.document_id}" ${store.docBusy ? "disabled" : ""}>
      Cấp số & Phát hành
    </button>`);
  }

  let submitForm = "";
  if (!isIn && isOwner && ["DRAFT", "RETURNED"].includes(doc.status)) {
    const approvers = APPROVERS.filter((a) => a.user_id !== store.user?.id);
    submitForm = `<form class="fm" data-form="submit-outgoing" data-id="${doc.document_id}" style="border-top:1px solid var(--ln-soft)">
      <label class="fm-col">
        <span>Trình lãnh đạo duyệt ký</span>
        <select name="approver_id">
          ${approvers.map((a) => `<option value="${a.user_id}">${esc(a.label)}</option>`).join("")}
        </select>
      </label>
      <div><button type="submit" class="btn p" ${store.docBusy ? "disabled" : ""}>Trình ký</button></div>
    </form>`;
  }

  let editForm = "";
  if (isIn && canReceive && store.docEditOpen && doc.status !== "COMPLETED") {
    const registered = doc.status !== "RECEIVED";
    editForm = `<form class="fm" data-form="update-incoming" data-id="${doc.document_id}" style="border-top:1px solid var(--ln-soft)">
      <input type="hidden" name="row_ver" value="${esc(doc.row_ver || "")}" />
      <label class="fm-col">
        <span>Trích yếu</span>
        <textarea name="summary" rows="2" maxlength="500">${esc(doc.summary)}</textarea>
      </label>
      <div class="fm-grid-2">
        <label class="fm-col">
          <span>Độ khẩn</span>
          <select name="urgency">
            ${Object.entries(URGENCY_LABELS)
              .map(([k, v]) => `<option value="${k}" ${doc.urgency === k ? "selected" : ""}>${esc(v)}</option>`)
              .join("")}
          </select>
        </label>
        <label class="fm-col">
          <span>Hạn xử lý</span>
          <input type="date" name="due_date" value="${esc(doc.due_date ? String(doc.due_date).slice(0, 10) : "")}" />
        </label>
      </div>
      ${
        registered
          ? `<label class="fm-col">
              <span>Lý do hiệu chỉnh * (văn bản đã vào sổ: cơ quan, số ký hiệu, ngày văn bản, ngày nhận đã khóa)</span>
              <input type="text" name="reason" required maxlength="500" />
            </label>`
          : ""
      }
      <div class="btn-row-wrap">
        <button type="submit" class="btn p" ${store.docBusy ? "disabled" : ""}>Lưu thay đổi</button>
      </div>
    </form>`;
  }

  const canUpload = (isIn && canReceive) || (!isIn && isOwner && ["DRAFT", "RETURNED"].includes(doc.status));
  const uploadForm = canUpload
    ? `<form class="fm" data-form="upload-attachment" data-id="${doc.document_id}" style="border-top:1px solid var(--ln-soft)">
        <label class="fm-col">
          <span>Thêm tệp đính kèm (PDF, Word, Excel, ảnh, ZIP; tối đa 20 MB)</span>
          <input type="file" name="attachment" required accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.zip" />
        </label>
        <div><button type="submit" class="btn" ${store.docBusy ? "disabled" : ""}>Tải tệp lên</button></div>
      </form>`
    : "";

  return `${blocks.length ? `<div class="btn-row-wrap" style="padding:12px 18px">${blocks.join("")}</div>` : ""}
    ${editForm}${submitForm}${uploadForm}`;
}

export function renderDocDetailPage() {
  if (store.docDetailLoading) {
    return '<div class="empty">Đang tải chi tiết văn bản...</div>';
  }
  if (store.docDetailError) {
    return `<div class="err" role="alert">${esc(store.docDetailError)}</div>`;
  }
  const doc = store.docDetail;
  if (!doc) {
    return '<div class="empty">Không tìm thấy thông tin hồ sơ.</div>';
  }
  const isIn = doc.direction === "IN";

  return `<section class="pn" aria-label="Chi tiết văn bản">
    <h2>
      <span>${esc(doc.display_symbol)} ${securityPill(doc)}
        ${doc.urgency && doc.urgency !== "NORMAL" ? pill(URGENCY_LABELS[doc.urgency] || doc.urgency, "rd") : ""}</span>
      ${pill(DOC_STATUS_LABELS[doc.status] || doc.status, ["ISSUED", "COMPLETED"].includes(doc.status) ? "gr" : "am")}
    </h2>

    ${store.error ? `<div class="err" role="alert">${esc(store.error)}</div>` : ""}

    ${
      !isIn
        ? `<div class="btn-row-wrap">
            <button type="button" class="btn" data-action="open-drafting" data-id="${doc.document_id}">
              Nội dung theo mẫu NĐ 30 (soạn, kiểm tra thể thức, xuất .docx)</button>
          </div>`
        : ""
    }

    <dl class="kv">
      <dt>Chiều văn bản</dt>
      <dd>${isIn ? "Văn bản đến" : "Văn bản đi"}</dd>

      <dt>Sổ / Số</dt>
      <dd>${doc.book_number ? `${esc(doc.formatted_book_number)} – ${esc(doc.book_name || doc.book_code)}` : "Chưa vào sổ / chưa cấp số"}</dd>

      <dt>Loại văn bản</dt>
      <dd>${esc(doc.doc_type_name || "—")}</dd>

      <dt>Lĩnh vực</dt>
      <dd>${esc(doc.field_name || "—")}</dd>

      ${
        isIn
          ? `<dt>Cơ quan ban hành</dt><dd>${esc(doc.org || "—")}</dd>
             <dt>Ngày văn bản</dt><dd>${dateOnly(doc.issued_date)}</dd>
             <dt>Ngày nhận</dt><dd>${esc(formatDbDateTime(doc.received_at))}${doc.received_via ? ` · ${esc(RECEIVED_VIA_LABELS[doc.received_via] || doc.received_via)}` : ""}</dd>
             <dt>Người ký</dt><dd>${esc(doc.signer_name || "—")}</dd>`
          : `<dt>Người soạn</dt><dd>${esc(doc.created_by_name || "—")}</dd>
             <dt>Người ký duyệt</dt><dd>${esc(doc.signed_by_name || "—")}</dd>
             <dt>Phát hành</dt><dd>${doc.issued_at ? `${esc(formatDbDateTime(doc.issued_at))} · ${esc(doc.issued_by_name || "")}` : "Chưa phát hành"}</dd>
             <dt>Phiên bản hiện tại</dt><dd>${esc(doc.current_version_no ?? 0)}</dd>`
      }

      <dt>Trích yếu nội dung</dt>
      <dd>${esc(doc.summary)}</dd>

      <dt>Mức tiếp cận / độ mật</dt>
      <dd>${esc(SECURITY_LABELS[doc.security_level] || doc.security_level || "Thường")}</dd>

      <dt>Hạn xử lý</dt>
      <dd>${doc.due_date ? dateOnly(doc.due_date) : "Không đặt hạn"}</dd>

      ${doc.verification_note ? `<dt>Ghi chú xác minh</dt><dd>${esc(doc.verification_note)}</dd>` : ""}

      <dt>Tệp đính kèm</dt>
      <dd>${renderAttachments(doc)}</dd>
    </dl>

    ${renderMyHandlings(doc)}
    ${renderActions(doc)}
  </section>

  <section class="pn" style="margin-top:18px" aria-label="Luân chuyển xử lý">
    <h2><span>Luân chuyển xử lý</span></h2>
    ${renderHandlings(doc)}
  </section>

  <div style="margin-top:18px">${renderSendDownPanel(doc.document_id, store.docSends, { direction: doc.direction, status: doc.status })}</div>

  ${
    doc.versions?.length
      ? `<section class="pn" style="margin-top:18px" aria-label="Phiên bản dự thảo">
          <h2><span>Phiên bản dự thảo</span></h2>
          ${doc.versions
            .map(
              (v) => `<div class="row">
                <b>Phiên bản ${esc(v.version_no)}</b>
                <span class="mu">${esc(formatDbDateTime(v.created_at))}</span>
                <span class="mu" style="grid-column:1/-1">${esc(v.created_by_name)} · ${esc(v.change_note || "")}</span>
              </div>`,
            )
            .join("")}
        </section>`
      : ""
  }`;
}
