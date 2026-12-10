/**
 * 2.1.4 – Trang Văn bản đến: tiếp nhận, chống trùng, vào sổ. Dữ liệu từ API /api/documents.
 */
import {
  DOC_STATUS_LABELS,
  RECEIVED_VIA_LABELS,
  SECURITY_LABELS,
  URGENCY_LABELS,
} from "../config/constants.js";
import {
  getDocumentTypes,
  getIssuingOrgs,
  getLookupFields,
} from "../services/documentService.js";
import { hasPermission, store } from "../state/store.js";
import { formatDate, formatDbDateTime } from "../utils/date.js";
import { esc, pill } from "../utils/dom.js";

/** CV Nội vụ (Văn thư) và Trưởng phòng được tiếp nhận / vào sổ (F09 hành động S hoặc C). */
export function canReceiveIncoming() {
  return hasPermission("F09_INCOMING_REGISTER", ["S", "C"]);
}

export function securityPill(doc) {
  if (doc.is_secret) return pill(SECURITY_LABELS[doc.security_level] || "Mật", "rd");
  if (doc.is_restricted) return pill("Hạn chế", "am");
  return "";
}

function renderReceiveForm() {
  const orgs = getIssuingOrgs();
  const docTypes = getDocumentTypes();
  const fields = getLookupFields();
  const today = new Date().toISOString().slice(0, 10);

  return `<section class="pn" style="margin-bottom:18px" aria-label="Biểu mẫu tiếp nhận văn bản đến">
    <h2><span>Tiếp nhận văn bản đến mới (Nghị định 30/2020/NĐ-CP)</span></h2>
    <form class="fm" data-form="receive-incoming">
      <div class="fm-grid-3">
        <label class="fm-col">
          <span>Cơ quan ban hành *</span>
          <select name="issuing_org_id" required>
            ${orgs.map((o) => `<option value="${o.org_id}">${esc(o.name)}</option>`).join("")}
          </select>
        </label>
        <label class="fm-col">
          <span>Số ký hiệu gốc</span>
          <input type="text" name="symbol" maxlength="60" placeholder="VD: 1650/SYT-NVY" />
        </label>
        <label class="fm-col">
          <span>Ngày văn bản</span>
          <input type="date" name="issued_date" max="${today}" />
        </label>
      </div>

      <div class="fm-grid-3">
        <label class="fm-col">
          <span>Loại văn bản *</span>
          <select name="doc_type_id" required>
            ${docTypes.map((t) => `<option value="${t.doc_type_id}">${esc(t.name)}</option>`).join("")}
          </select>
        </label>
        <label class="fm-col">
          <span>Lĩnh vực chuyên môn *</span>
          <select name="field_id" required>
            ${fields.map((f) => `<option value="${f.field_id}">${esc(f.name)}</option>`).join("")}
          </select>
        </label>
        <label class="fm-col">
          <span>Độ khẩn</span>
          <select name="urgency">
            ${Object.entries(URGENCY_LABELS)
              .map(([k, v]) => `<option value="${k}">${esc(v)}</option>`)
              .join("")}
          </select>
        </label>
      </div>

      <div class="fm-grid-3">
        <label class="fm-col">
          <span>Mức tiếp cận</span>
          <select name="access_class">
            <option value="PUBLIC">Thường</option>
            <option value="RESTRICTED">Hạn chế nội bộ</option>
          </select>
        </label>
        <label class="fm-col">
          <span>Độ mật</span>
          <select name="state_secret_level">
            <option value="NONE">Không mật</option>
            <option value="CONFIDENTIAL">Mật</option>
            <option value="SECRET">Tối mật</option>
            <option value="TOP_SECRET">Tuyệt mật</option>
          </select>
        </label>
        <label class="fm-col">
          <span>Hạn xử lý (nếu có)</span>
          <input type="date" name="due_date" min="${today}" />
        </label>
      </div>

      <div class="fm-grid-3">
        <label class="fm-col">
          <span>Phương thức nhận</span>
          <select name="received_via">
            <option value="">— Chọn —</option>
            ${Object.entries(RECEIVED_VIA_LABELS)
              .map(([k, v]) => `<option value="${k}">${esc(v)}</option>`)
              .join("")}
          </select>
        </label>
        <label class="fm-col">
          <span>Người ký</span>
          <input type="text" name="signer_name" maxlength="100" placeholder="VD: Phó Giám đốc Sở" />
        </label>
        <label class="fm-col">
          <span>Số tờ</span>
          <input type="number" name="page_count" min="1" max="32767" />
        </label>
      </div>

      <label class="fm-col">
        <span>Trích yếu nội dung *</span>
        <textarea name="summary" rows="2" required maxlength="500" placeholder="Nhập trích yếu văn bản đến (1–500 ký tự)..."></textarea>
      </label>

      <div class="fm-grid-2">
        <label class="fm-col">
          <span>Tệp văn bản (PDF, Word, Excel, ảnh; tối đa 20 MB)</span>
          <input type="file" name="attachment" accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.zip" />
        </label>
        <label class="fm-col">
          <span>Lý do cần xác minh (bắt buộc nếu thiếu số ký hiệu hoặc ngày)</span>
          <input type="text" name="verification_note" maxlength="500" placeholder="VD: Bản fax mờ, chưa đọc được số..." />
        </label>
      </div>

      <div class="fm-checkbox-row">
        <label>
          <input type="checkbox" name="register_now" value="1" checked />
          <span>Vào sổ đến ngay sau khi tiếp nhận (hệ thống tự chọn sổ thường / mật)</span>
        </label>
        <label>
          <input type="checkbox" name="add_receipt_if_duplicate" value="1" />
          <span>Nếu trùng văn bản đã nhận thì chỉ ghi thêm một lần nhận</span>
        </label>
      </div>

      <div class="btn-row-wrap">
        <button type="submit" class="btn p" ${store.docBusy ? "disabled" : ""}>
          ${store.docBusy ? "Đang lưu..." : "Lưu tiếp nhận văn bản"}
        </button>
        <button type="button" class="btn" data-action="toggle-incoming-form">Hủy</button>
      </div>
    </form>
  </section>`;
}

export function renderIncomingDocsPage() {
  const canReceive = canReceiveIncoming();
  const docs = store.documentItems || [];
  const f = store.docFilters;

  return `<div class="page-toolbar" style="margin-bottom:14px">
    <p class="mu" style="margin:0">
      Tiếp nhận văn bản đến, kiểm tra trùng lặp, cấp số sổ đến và trình lãnh đạo chỉ đạo.
    </p>
    ${
      canReceive
        ? `<button type="button" class="btn p" data-action="toggle-incoming-form">
            ${store.incomingFormOpen ? "Đóng biểu mẫu tiếp nhận" : "+ Tiếp nhận văn bản đến"}
          </button>`
        : ""
    }
  </div>

  ${store.error ? `<div class="err" role="alert" style="margin-bottom:12px">${esc(store.error)}</div>` : ""}
  ${canReceive && store.incomingFormOpen ? renderReceiveForm() : ""}

  <div class="flt" role="search">
    <select aria-label="Trạng thái văn bản đến" data-doc-filter="status">
      <option value="">Mọi trạng thái</option>
      ${["RECEIVED", "REGISTERED", "WAIT_DIRECTION", "PROCESSING", "COMPLETED"]
        .map((k) => `<option value="${k}" ${f.status === k ? "selected" : ""}>${esc(DOC_STATUS_LABELS[k])}</option>`)
        .join("")}
    </select>

    <select aria-label="Độ khẩn" data-doc-filter="urgency">
      <option value="">Mọi độ khẩn</option>
      ${Object.entries(URGENCY_LABELS)
        .map(([k, v]) => `<option value="${k}" ${f.urgency === k ? "selected" : ""}>${esc(v)}</option>`)
        .join("")}
    </select>

    <input
      type="text"
      data-doc-filter="keyword"
      value="${esc(f.keyword)}"
      placeholder="Tìm số ký hiệu, cơ quan gửi hoặc trích yếu... (Enter)"
    />

    <button type="button" class="btn" data-action="reset-doc-filters">Đặt lại</button>
  </div>

  <section class="pn" aria-label="Danh sách văn bản đến">
    <h2>
      <span>Danh sách văn bản đến (${store.documentsTotal || docs.length})</span>
    </h2>
    ${store.documentsError ? `<div class="err" role="alert">${esc(store.documentsError)}</div>` : ""}
    ${
      store.documentsLoading
        ? '<div class="empty">Đang tải danh sách văn bản đến...</div>'
        : docs.length
          ? docs
              .map(
                (doc) => `<div class="doc-list-item">
                  <button type="button" class="doc-list-main" data-action="open-doc" data-id="${doc.document_id}">
                    <div class="doc-list-top">
                      <span>
                        <strong>${esc(doc.display_symbol)}</strong>
                        ${doc.book_number ? pill(`Số đến: ${doc.formatted_book_number}/${doc.book_code}`) : pill("Chưa vào sổ", "am")}
                        ${securityPill(doc)}
                        ${doc.urgency && doc.urgency !== "NORMAL" ? pill(URGENCY_LABELS[doc.urgency] || doc.urgency, "rd") : ""}
                      </span>
                      ${pill(DOC_STATUS_LABELS[doc.status] || doc.status, doc.status === "COMPLETED" ? "gr" : "")}
                    </div>
                    <div class="doc-list-summary">${esc(doc.summary)}</div>
                    <div class="mu">
                      ${esc(doc.org || "—")} · Lĩnh vực: ${esc(doc.field_name || "—")} · Nhận lúc: ${esc(formatDbDateTime(doc.received_at))}
                      ${doc.due_date ? ` · Hạn: ${formatDate(String(doc.due_date).slice(0, 10))}` : ""}
                      ${doc.attachment_count ? ` · ${doc.attachment_count} tệp` : ""}
                    </div>
                  </button>
                  <div class="doc-list-actions btn-row-wrap">
                    ${
                      canReceive && doc.status === "RECEIVED"
                        ? `<button type="button" class="btn p sm" data-action="register-incoming" data-id="${doc.document_id}" ${store.docBusy ? "disabled" : ""}>
                            Vào sổ đến
                          </button>`
                        : ""
                    }
                    <button type="button" class="btn sm" data-action="open-doc" data-id="${doc.document_id}">Chi tiết</button>
                  </div>
                </div>`,
              )
              .join("")
          : '<div class="empty">Không có văn bản đến nào phù hợp bộ lọc hiện tại.</div>'
    }
  </section>`;
}
