import {
  DOC_STATUS_LABELS,
  FIELDS,
  URGENCY_LABELS,
} from "../config/constants.js";
import { getDocumentBooks, getDocumentTypes } from "../services/documentService.js";
import { store } from "../state/store.js";
import { formatDate } from "../utils/date.js";
import { esc, pill } from "../utils/dom.js";

export function renderRegistryPage() {
  const books = getDocumentBooks();
  const docTypes = getDocumentTypes();
  const docs = store.documentItems || [];
  const f = store.docFilters;
  const canToggleBook = ["TP", "CV_NV"].includes(store.roleCode);

  return `<div class="book-cards" style="margin-bottom:18px">
    ${books
      .map((b) => {
        const isSelected = store.activeBookTab === b.code;
        return `<div class="book-card ${isSelected ? "on" : ""}">
          <button
            type="button"
            class="book-card-btn"
            data-action="select-book-tab"
            data-code="${esc(b.code)}"
            data-book-id="${b.book_id}"
          >
            <div class="book-card-head">
              <strong>${esc(b.code)}</strong>
              ${pill(b.is_active ? `Số cuối: ${b.last_number}` : "Đã khóa", b.is_active ? "gr" : "rd")}
            </div>
            <div class="book-card-name">${esc(b.name)}</div>
          </button>
          ${
            canToggleBook
              ? `<div style="margin-top:8px">
                  <button
                    type="button"
                    class="btn sm"
                    data-action="toggle-book-lock"
                    data-book-id="${b.book_id}"
                    ${!b.is_active && store.roleCode !== "TP" ? "disabled title='Chỉ Trưởng phòng được mở lại sổ đã khóa'" : ""}
                  >
                    ${b.is_active ? "Khóa sổ" : "Mở lại sổ"}
                  </button>
                </div>`
              : ""
          }
        </div>`;
      })
      .join("")}
  </div>

  <section class="pn" style="margin-bottom:18px" aria-label="Bộ lọc tra cứu sổ văn bản">
    <h2>
      <span>Tra cứu sổ văn bản</span>
      <button type="button" class="btn sm" data-action="reset-doc-filters">Đặt lại bộ lọc</button>
    </h2>
    <div class="registry-filter-grid">
      <select aria-label="Chiều văn bản" data-doc-filter="direction">
        <option value="">Tất cả chiều (Đến & Đi)</option>
        <option value="IN" ${f.direction === "IN" ? "selected" : ""}>Văn bản đến (IN)</option>
        <option value="OUT" ${f.direction === "OUT" ? "selected" : ""}>Văn bản đi (OUT)</option>
      </select>

      <select aria-label="Loại văn bản" data-doc-filter="docTypeId">
        <option value="">Mọi loại văn bản</option>
        ${docTypes
          .map((t) => `<option value="${t.doc_type_id}" ${String(f.docTypeId) === String(t.doc_type_id) ? "selected" : ""}>${esc(t.name)}</option>`)
          .join("")}
      </select>

      <select aria-label="Lĩnh vực" data-doc-filter="fieldId">
        <option value="">Mọi lĩnh vực</option>
        ${Object.entries(FIELDS)
          .map(([id, name]) => `<option value="${id}" ${String(f.fieldId) === id ? "selected" : ""}>${esc(name)}</option>`)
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
        placeholder="Số sổ, ký hiệu, trích yếu..."
      />
    </div>
  </section>

  <section class="pn" aria-label="Kết quả tra cứu sổ văn bản">
    <h2>
      <span>Kết quả tra cứu (${docs.length} văn bản)</span>
    </h2>
    <div class="table-wrap">
      <table class="reg-table">
        <thead>
          <tr>
            <th>Sổ / Số</th>
            <th>Số ký hiệu</th>
            <th>Ngày</th>
            <th>Cơ quan / Nơi nhận</th>
            <th>Trích yếu</th>
            <th>Lĩnh vực</th>
            <th>Trạng thái</th>
          </tr>
        </thead>
        <tbody>
          ${
            docs.length
              ? docs
                  .map(
                    (doc) => `<tr class="reg-row" data-action="open-doc" data-id="${doc.document_id}">
                      <td>
                        ${
                          doc.formatted_book_number
                            ? `<strong>${esc(doc.formatted_book_number)}</strong><div class="mu">${esc(doc.book_code)}</div>`
                            : '<span class="mu">Chưa vào sổ</span>'
                        }
                      </td>
                      <td>
                        <strong>${esc(doc.symbol || doc.sym)}</strong>
                        ${doc.sec ? `<div>${pill("Mật", "rd")}</div>` : ""}
                      </td>
                      <td>${formatDate(doc.issued_date || doc.received_at)}</td>
                      <td>${esc(doc.org || "—")}</td>
                      <td>${esc(doc.summary)}</td>
                      <td>${esc(FIELDS[doc.field_id] || "—")}</td>
                      <td>${pill(DOC_STATUS_LABELS[doc.status] || doc.status, doc.status === "ISSUED" || doc.status === "COMPLETED" ? "gr" : "")}</td>
                    </tr>`,
                  )
                  .join("")
              : '<tr><td colspan="7" class="empty">Không có bản ghi văn bản nào khớp điều kiện tra cứu.</td></tr>'
          }
        </tbody>
      </table>
    </div>
  </section>`;
}