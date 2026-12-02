import {
  DOC_STATUS_LABELS,
  FIELDS,
  URGENCY_LABELS,
} from "../config/constants.js";
import { getDocumentTypes, getIssuingOrgs } from "../services/documentService.js";
import { store } from "../state/store.js";
import { formatDate } from "../utils/date.js";
import { esc, pill } from "../utils/dom.js";

export function renderIncomingDocsPage() {
  const canReceive = ["CV_NV", "TP"].includes(store.roleCode);
  const docs = store.documentItems || [];
  const f = store.docFilters;
  const orgs = getIssuingOrgs();
  const docTypes = getDocumentTypes();

  return `<div class="page-toolbar" style="margin-bottom:14px">
    <p class="mu" style="margin:0">
      Tiếp nhận văn bản đến, kiểm tra trùng lặp, cấp số sổ đến (SDEN / SDEN_MAT) và trình lãnh đạo chỉ đạo.
    </p>
    ${
      canReceive
        ? `<button type="button" class="btn p" data-action="toggle-incoming-form">
            ${store.incomingFormOpen ? "Đóng biểu mẫu tiếp nhận" : "+ Tiếp nhận văn bản đến"}
          </button>`
        : ""
    }
  </div>

  ${
    canReceive && store.incomingFormOpen
      ? `<section class="pn" style="margin-bottom:18px" aria-label="Biểu mẫu tiếp nhận văn bản đến">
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
                <input type="text" name="symbol" placeholder="VD: 1650/SYT-NVY" />
              </label>

              <label class="fm-col">
                <span>Ngày ban hành</span>
                <input type="date" name="issued_date" />
              </label>
            </div>

            <div class="fm-grid-3">
              <label class="fm-col">
                <span>Loại văn bản *</span>
                <select name="doc_type_id">
                  ${docTypes.map((t) => `<option value="${t.doc_type_id}" ${t.doc_type_id === 2 ? "selected" : ""}>${esc(t.name)}</option>`).join("")}
                </select>
              </label>

              <label class="fm-col">
                <span>Lĩnh vực chuyên môn *</span>
                <select name="field_id">
                  ${Object.entries(FIELDS)
                    .map(([id, name]) => `<option value="${id}">${esc(name)}</option>`)
                    .join("")}
                </select>
              </label>

              <label class="fm-col">
                <span>Độ khẩn</span>
                <select name="urgency">
                  <option value="NORMAL">Thường</option>
                  <option value="URGENT">Khẩn</option>
                  <option value="EXPRESS">Hỏa tốc</option>
                </select>
              </label>
            </div>

            <div class="fm-grid-3">
              <label class="fm-col">
                <span>Mức tiếp cận</span>
                <select name="access_class">
                  <option value="PUBLIC">Thường (PUBLIC)</option>
                  <option value="RESTRICTED">Hạn chế nội bộ (RESTRICTED)</option>
                </select>
              </label>

              <label class="fm-col">
                <span>Độ mật (dữ liệu giả lập)</span>
                <select name="state_secret_level">
                  <option value="NONE">Không mật</option>
                  <option value="CONFIDENTIAL">Mật</option>
                  <option value="SECRET">Tối mật</option>
                </select>
              </label>

              <label class="fm-col">
                <span>Hạn xử lý (nếu có)</span>
                <input type="date" name="due_date" />
              </label>
            </div>

            <label class="fm-col">
              <span>Trích yếu nội dung *</span>
              <textarea name="summary" rows="2" required placeholder="Nhập trích yếu văn bản đến (1–500 ký tự)..."></textarea>
            </label>

            <div class="fm-grid-2">
              <label class="fm-col">
                <span>Tên tệp đính kèm (nếu có)</span>
                <input type="text" name="attachment_name" placeholder="VD: 1650_SYT_NVY.pdf" />
              </label>

              <label class="fm-col">
                <span>Ghi chú xác minh (bắt buộc nếu thiếu số/ngày)</span>
                <input type="text" name="verification_note" placeholder="Ghi chú tình trạng bản gốc..." />
              </label>
            </div>

            <div class="fm-checkbox-row">
              <label>
                <input type="checkbox" name="register_now" value="1" checked />
                <span>Cấp số vào sổ đến ngay sau khi tiếp nhận</span>
              </label>
              <label>
                <input type="checkbox" name="add_receipt_if_duplicate" value="1" />
                <span>Ghi nhận thêm lần nhận nếu phát hiện trùng số ký hiệu</span>
              </label>
            </div>

            <div class="btn-row-wrap">
              <button type="submit" class="btn p">Lưu tiếp nhận văn bản</button>
              <button type="button" class="btn" data-action="toggle-incoming-form">Hủy</button>
            </div>
          </form>
        </section>`
      : ""
  }

  <div class="flt" role="search">
    <select aria-label="Trạng thái văn bản đến" data-doc-filter="status">
      <option value="">Mọi trạng thái</option>
      <option value="RECEIVED" ${f.status === "RECEIVED" ? "selected" : ""}>Chưa vào sổ</option>
      <option value="REGISTERED" ${f.status === "REGISTERED" ? "selected" : ""}>Đã vào sổ</option>
      <option value="WAIT_DIRECTION" ${f.status === "WAIT_DIRECTION" ? "selected" : ""}>Chờ chỉ đạo</option>
      <option value="PROCESSING" ${f.status === "PROCESSING" ? "selected" : ""}>Đang xử lý</option>
      <option value="COMPLETED" ${f.status === "COMPLETED" ? "selected" : ""}>Hoàn tất</option>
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
      placeholder="Tìm số ký hiệu, cơ quan gửi hoặc trích yếu..."
    />

    <button type="button" class="btn" data-action="reset-doc-filters">Đặt lại</button>
  </div>

  <section class="pn" aria-label="Danh sách văn bản đến">
    <h2>
      <span>Danh sách văn bản đến (${docs.length})</span>
    </h2>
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
                        <strong>${esc(doc.symbol || doc.sym)}</strong>
                        ${doc.formatted_book_number ? pill(`Số đến: ${doc.formatted_book_number}/${doc.book_code}`) : pill("Chưa vào sổ", "am")}
                        ${doc.sec ? pill("Mật", "rd") : ""}
                        ${doc.urgency !== "NORMAL" ? pill(URGENCY_LABELS[doc.urgency] || doc.urgency, "rd") : ""}
                      </span>
                      ${pill(DOC_STATUS_LABELS[doc.status] || doc.status, doc.status === "COMPLETED" ? "gr" : "")}
                    </div>
                    <div class="doc-list-summary">${esc(doc.summary)}</div>
                    <div class="mu">
                      ${esc(doc.org)} · Lĩnh vực: ${esc(FIELDS[doc.field_id] || "—")} · Nhận lúc: ${esc(doc.received_at || "—")}
                      ${doc.due_date ? ` · Hạn: ${formatDate(doc.due_date)}` : ""}
                    </div>
                  </button>
                  <div class="doc-list-actions btn-row-wrap">
                    ${
                      canReceive && !doc.book_number
                        ? `<button type="button" class="btn p sm" data-action="register-incoming" data-id="${doc.document_id}">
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