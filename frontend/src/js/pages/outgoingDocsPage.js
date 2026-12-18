/**
 * 2.2.3 – Trang Văn bản đi: soạn dự thảo, trình ký, Văn thư cấp số & phát hành.
 * Dữ liệu từ API /api/documents (2.2.2). Số và ký hiệu văn bản đi do CSDL tự cấp.
 */
import { DOC_STATUS_LABELS, URGENCY_LABELS } from "../config/constants.js";
import { getDocumentTypes, getLookupFields } from "../services/documentService.js";
import { hasPermission, store } from "../state/store.js";
import { formatDate } from "../utils/date.js";
import { esc, pill } from "../utils/dom.js";
import { securityPill } from "./incomingDocsPage.js";

/** Người được soạn dự thảo (F13 hành động S). */
export function canCreateDraft() {
  return hasPermission("F13_DRAFT_CREATE", "S");
}

/** Chỉ Văn thư (CV Nội vụ, F16 hành động C) được cấp số & phát hành – quy tắc 2.2.4. */
export function canIssueOutgoing() {
  return hasPermission("F16_DOCUMENT_ISSUE", "C");
}

/** Lãnh đạo nhận trình ký (sp_submit_draft chỉ nhận Trưởng phòng hoặc Phó Chủ tịch). */
export const APPROVERS = [
  { user_id: 2, label: "Trưởng phòng VH – XH (Trần Thị Bình)" },
  { user_id: 1, label: "Phó Chủ tịch UBND (Nguyễn Văn An)" },
];

function renderDraftForm() {
  const docTypes = getDocumentTypes();
  const allFields = getLookupFields();
  // Chuyên viên chỉ soạn trong lĩnh vực của mình; lãnh đạo chọn tự do.
  const ownField = store.activeRole?.role_level === "STAFF" ? store.activeRole?.field_id : null;
  const fields = ownField ? allFields.filter((f) => f.field_id === ownField) : allFields;
  const approvers = APPROVERS.filter((a) => a.user_id !== store.user?.id);

  return `<section class="pn" style="margin-bottom:18px" aria-label="Biểu mẫu soạn dự thảo văn bản đi">
    <h2><span>Soạn thảo dự thảo văn bản đi</span></h2>
    <form class="fm" data-form="create-outgoing">
      <div class="fm-grid-3">
        <label class="fm-col">
          <span>Loại văn bản *</span>
          <select name="doc_type_id" required>
            ${docTypes.map((t) => `<option value="${t.doc_type_id}">${esc(t.name)} (${esc(t.abbreviation || t.code)})</option>`).join("")}
          </select>
        </label>
        <label class="fm-col">
          <span>Lĩnh vực *</span>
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

      <label class="fm-col">
        <span>Trích yếu dự thảo *</span>
        <textarea name="summary" rows="2" required maxlength="500" placeholder="Nhập trích yếu nội dung văn bản đi..."></textarea>
      </label>

      <div class="fm-grid-2">
        <label class="fm-col">
          <span>Tệp dự thảo (Word / PDF, tối đa 20 MB)</span>
          <input type="file" name="attachment" accept=".pdf,.doc,.docx,.xls,.xlsx,.zip" />
        </label>
        <label class="fm-col">
          <span>Lãnh đạo duyệt ký</span>
          <select name="approver_id">
            ${approvers.map((a) => `<option value="${a.user_id}">${esc(a.label)}</option>`).join("")}
          </select>
        </label>
      </div>

      <div class="fm-checkbox-row">
        <label>
          <input type="checkbox" name="submit_now" value="1" checked />
          <span>Trình lãnh đạo duyệt ký ngay sau khi tạo</span>
        </label>
      </div>

      <div class="btn-row-wrap">
        <button type="submit" class="btn p" ${store.docBusy ? "disabled" : ""}>
          ${store.docBusy ? "Đang lưu..." : "Lưu dự thảo"}
        </button>
        <button type="button" class="btn" data-action="toggle-outgoing-form">Hủy</button>
      </div>
    </form>
  </section>`;
}

export function renderOutgoingDocsPage() {
  const canDraft = canCreateDraft();
  const canIssue = canIssueOutgoing();
  const docs = store.documentItems || [];
  const f = store.docFilters;

  return `<div class="page-toolbar" style="margin-bottom:14px">
    <p class="mu" style="margin:0">
      Soạn thảo dự thảo văn bản đi, trình lãnh đạo duyệt ký; Văn thư cấp số đi tự động và phát hành.
    </p>
    ${
      canDraft
        ? `<button type="button" class="btn p" data-action="toggle-outgoing-form">
            ${store.outgoingFormOpen ? "Đóng biểu mẫu soạn thảo" : "+ Soạn dự thảo văn bản đi"}
          </button>`
        : ""
    }
  </div>

  ${store.error ? `<div class="err" role="alert" style="margin-bottom:12px">${esc(store.error)}</div>` : ""}
  ${canDraft && store.outgoingFormOpen ? renderDraftForm() : ""}

  <div class="flt" role="search">
    <select aria-label="Trạng thái văn bản đi" data-doc-filter="status">
      <option value="">Mọi trạng thái</option>
      ${["DRAFT", "PENDING_APPROVAL", "RETURNED", "APPROVED", "SIGNED", "NUMBERED", "ISSUED"]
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
      placeholder="Tìm số ký hiệu đi hoặc trích yếu dự thảo... (Enter)"
    />

    <button type="button" class="btn" data-action="reset-doc-filters">Đặt lại</button>
  </div>

  <section class="pn" aria-label="Danh sách văn bản đi và dự thảo">
    <h2>
      <span>Danh sách văn bản đi & dự thảo (${store.documentsTotal || docs.length})</span>
    </h2>
    ${store.documentsError ? `<div class="err" role="alert">${esc(store.documentsError)}</div>` : ""}
    ${
      store.documentsLoading
        ? '<div class="empty">Đang tải danh sách văn bản đi...</div>'
        : docs.length
          ? docs
              .map((doc) => {
                const readyToIssue = canIssue && ["APPROVED", "SIGNED", "NUMBERED"].includes(doc.status);
                const statusVariant =
                  doc.status === "ISSUED" ? "gr" : doc.status === "RETURNED" ? "rd" : "am";
                return `<div class="doc-list-item">
                  <button type="button" class="doc-list-main" data-action="open-doc" data-id="${doc.document_id}">
                    <div class="doc-list-top">
                      <span>
                        <strong>${esc(doc.symbol || (doc.status === "ISSUED" ? doc.display_symbol : "Dự thảo (chưa có số)"))}</strong>
                        ${doc.book_number ? pill(`Số đi: ${doc.formatted_book_number}/${doc.book_code}`) : ""}
                        ${securityPill(doc)}
                        ${doc.urgency && doc.urgency !== "NORMAL" ? pill(URGENCY_LABELS[doc.urgency] || doc.urgency, "rd") : ""}
                      </span>
                      ${pill(DOC_STATUS_LABELS[doc.status] || doc.status, statusVariant)}
                    </div>
                    <div class="doc-list-summary">${esc(doc.summary)}</div>
                    <div class="mu">
                      Loại: ${esc(doc.doc_type_name || "—")} · Lĩnh vực: ${esc(doc.field_name || "—")}
                      ${doc.issued_date ? ` · Ngày ban hành: ${formatDate(String(doc.issued_date).slice(0, 10))}` : ""}
                      ${doc.attachment_count ? ` · ${doc.attachment_count} tệp` : ""}
                    </div>
                  </button>
                  <div class="doc-list-actions btn-row-wrap">
                    ${
                      readyToIssue
                        ? `<button type="button" class="btn p sm" data-action="issue-outgoing" data-id="${doc.document_id}" ${store.docBusy ? "disabled" : ""}>
                            Cấp số & Phát hành
                          </button>`
                        : ""
                    }
                    <button type="button" class="btn sm" data-action="open-doc" data-id="${doc.document_id}">Chi tiết</button>
                  </div>
                </div>`;
              })
              .join("")
          : '<div class="empty">Không có dự thảo hoặc văn bản đi nào phù hợp bộ lọc.</div>'
    }
  </section>`;
}
