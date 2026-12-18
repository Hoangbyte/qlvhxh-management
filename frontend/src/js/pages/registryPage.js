/**
 * 2.1.4 – Sổ và tra cứu văn bản. Sổ lấy từ /api/documents/books, kết quả từ /api/documents
 * (CSDL lọc theo quyền xem: chuyên viên chỉ thấy lĩnh vực mình, văn bản mật chỉ người có quyền).
 */
import { DOC_STATUS_LABELS, URGENCY_LABELS } from "../config/constants.js";
import {
  getDocumentBooks,
  getDocumentTypes,
  getLookupFields,
} from "../services/documentService.js";
import { hasPermission, store } from "../state/store.js";
import { formatDate } from "../utils/date.js";
import { esc, pill } from "../utils/dom.js";
import { securityPill } from "./incomingDocsPage.js";

export function renderRegistryPage() {
  const books = getDocumentBooks();
  const docTypes = getDocumentTypes();
  const fields = getLookupFields();
  const docs = store.documentItems || [];
  const f = store.docFilters;
  // Khóa sổ: Văn thư, Trưởng phòng (F09 / C); mở lại: chỉ Trưởng phòng
  const canLock = hasPermission("F09_INCOMING_REGISTER", "C");
  const canReopen = store.roleCode === "TP";

  return `<div class="book-cards" style="margin-bottom:18px">
    ${
      books.length
        ? books
            .map((b) => {
              const isSelected = String(store.docFilters.bookId) === String(b.book_id);
              return `<div class="book-card ${isSelected ? "on" : ""}">
                <button
                  type="button"
                  class="book-card-btn"
                  data-action="select-book-tab"
                  data-book-id="${b.book_id}"
                  aria-pressed="${isSelected}"
                >
                  <div class="book-card-head">
                    <strong>${esc(b.code)} · ${esc(b.book_year)}</strong>
                    ${pill(b.is_active ? `Số cuối: ${b.last_number}` : "Đã khóa", b.is_active ? "gr" : "rd")}
                  </div>
                  <div class="book-card-name">${esc(b.name)}</div>
                </button>
                ${
                  canLock && (b.is_active || canReopen)
                    ? `<div style="margin-top:8px"><button type="button" class="btn sm" data-action="book-lock"
                        data-book-id="${b.book_id}" data-active="${b.is_active ? "0" : "1"}" ${store.docBusy ? "disabled" : ""}>
                        ${b.is_active ? "Khóa sổ" : "Mở lại sổ"}</button></div>`
                    : ""
                }
              </div>`;
            })
            .join("")
        : '<div class="empty">Chưa tải được danh sách sổ văn bản.</div>'
    }
  </div>

  <section class="pn" style="margin-bottom:18px" aria-label="Bộ lọc tra cứu sổ văn bản">
    <h2>
      <span>Tra cứu sổ văn bản</span>
      <button type="button" class="btn sm" data-action="reset-doc-filters">Đặt lại bộ lọc</button>
    </h2>
    <div class="registry-filter-grid">
      <select aria-label="Chiều văn bản" data-doc-filter="direction">
        <option value="">Tất cả chiều (Đến & Đi)</option>
        <option value="IN" ${f.direction === "IN" ? "selected" : ""}>Văn bản đến</option>
        <option value="OUT" ${f.direction === "OUT" ? "selected" : ""}>Văn bản đi</option>
      </select>

      <select aria-label="Loại văn bản" data-doc-filter="docTypeId">
        <option value="">Mọi loại văn bản</option>
        ${docTypes
          .map((t) => `<option value="${t.doc_type_id}" ${String(f.docTypeId) === String(t.doc_type_id) ? "selected" : ""}>${esc(t.name)}</option>`)
          .join("")}
      </select>

      <select aria-label="Lĩnh vực" data-doc-filter="fieldId">
        <option value="">Mọi lĩnh vực</option>
        ${fields
          .map((x) => `<option value="${x.field_id}" ${String(f.fieldId) === String(x.field_id) ? "selected" : ""}>${esc(x.name)}</option>`)
          .join("")}
      </select>

      <select aria-label="Độ khẩn" data-doc-filter="urgency">
        <option value="">Mọi độ khẩn</option>
        ${Object.entries(URGENCY_LABELS)
          .map(([k, v]) => `<option value="${k}" ${f.urgency === k ? "selected" : ""}>${esc(v)}</option>`)
          .join("")}
      </select>

      <input type="date" aria-label="Từ ngày" data-doc-filter="fromDate" value="${esc(f.fromDate)}" />
      <input type="date" aria-label="Đến ngày" data-doc-filter="toDate" value="${esc(f.toDate)}" />

      <input
        type="text"
        aria-label="Từ khóa"
        data-doc-filter="keyword"
        value="${esc(f.keyword)}"
        placeholder="Ký hiệu, trích yếu... (Enter)"
      />
    </div>
  </section>

  <section class="pn" aria-label="Kết quả tra cứu sổ văn bản">
    <h2>
      <span>Kết quả tra cứu (${store.documentsTotal || docs.length} văn bản)</span>
    </h2>
    ${store.documentsError ? `<div class="err" role="alert">${esc(store.documentsError)}</div>` : ""}
    <div class="table-wrap">
      <table class="reg-table">
        <thead>
          <tr>
            <th>Sổ / Số</th>
            <th>Số ký hiệu</th>
            <th>Ngày</th>
            <th>Cơ quan ban hành</th>
            <th>Trích yếu</th>
            <th>Lĩnh vực</th>
            <th>Trạng thái</th>
          </tr>
        </thead>
        <tbody>
          ${
            store.documentsLoading
              ? '<tr><td colspan="7" class="empty">Đang tra cứu...</td></tr>'
              : docs.length
                ? docs
                    .map(
                      (doc) => `<tr class="reg-row" data-action="open-doc" data-id="${doc.document_id}">
                        <td>
                          ${
                            doc.book_number
                              ? `<strong>${esc(doc.formatted_book_number)}</strong><div class="mu">${esc(doc.book_code)}</div>`
                              : '<span class="mu">Chưa vào sổ</span>'
                          }
                        </td>
                        <td>
                          <strong>${esc(doc.symbol || "—")}</strong>
                          <div>${doc.direction === "OUT" ? pill("Đi") : pill("Đến")} ${securityPill(doc)}</div>
                        </td>
                        <td>${formatDate(String(doc.issued_date || doc.received_at || "").slice(0, 10))}</td>
                        <td>${esc(doc.org || "—")}</td>
                        <td>${esc(doc.summary)}</td>
                        <td>${esc(doc.field_name || "—")}</td>
                        <td>${pill(DOC_STATUS_LABELS[doc.status] || doc.status, doc.status === "ISSUED" || doc.status === "COMPLETED" ? "gr" : "")}</td>
                      </tr>`,
                    )
                    .join("")
                : '<tr><td colspan="7" class="empty">Không có văn bản nào khớp điều kiện tra cứu.</td></tr>'
          }
        </tbody>
      </table>
    </div>
  </section>`;
}
