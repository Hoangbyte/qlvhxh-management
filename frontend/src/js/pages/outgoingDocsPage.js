import {
  DOC_STATUS_LABELS,
  FIELDS,
  URGENCY_LABELS,
} from "../config/constants.js";
import { getDocumentTypes } from "../services/documentService.js";
import { store } from "../state/store.js";
import { formatDate } from "../utils/date.js";
import { esc, pill } from "../utils/dom.js";

export function renderOutgoingDocsPage() {
  const canIssue = ["CV_NV", "TP"].includes(store.roleCode);
  const docs = store.documentItems || [];
  const f = store.docFilters;
  const docTypes = getDocumentTypes();

  return `<div class="page-toolbar" style="margin-bottom:14px">
    <p class="mu" style="margin:0">
      Soạn thảo dự thảo văn bản đi, trình lãnh đạo duyệt ký, cấp số đi tự động (SDI / SDI_MAT) và theo dõi phát hành.
    </p>
    <button type="button" class="btn p" data-action="toggle-outgoing-form">
      ${store.outgoingFormOpen ? "Đóng biểu mẫu soạn thảo" : "+ Soạn dự thảo văn bản đi"}
    </button>
  </div>

  ${
    store.outgoingFormOpen
      ? `<section class="pn" style="margin-bottom:18px" aria-label="Biểu mẫu soạn dự thảo văn bản đi">
          <h2><span>Soạn thảo dự thảo văn bản đi</span></h2>
          <form class="fm" data-form="create-outgoing">
            <div class="fm-grid-3">
              <label class="fm-col">
                <span>Loại văn bản *</span>
                <select name="doc_type_id">
                  ${docTypes.map((t) => `<option value="${t.doc_type_id}">${esc(t.name)} (${esc(t.abbr)})</option>`).join("")}
                </select>
              </label>

              <label class="fm-col">
                <span>Lĩnh vực *</span>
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

            <label class="fm-col">
              <span>Trích yếu dự thảo *</span>
              <textarea name="summary" rows="2" required placeholder="Nhập trích yếu nội dung văn bản đi..."></textarea>
            </label>

            <div class="fm-grid-2">
              <label class="fm-col">
                <span>Nơi nhận (cách nhau bằng dấu phẩy hoặc xuống dòng)</span>
                <textarea name="recipients_text" rows="2" placeholder="VD: Sở Y tế, Thường trực UBND xã, Các thôn..."></textarea>
              </label>

              <div class="fm-col">
                <label class="fm-col">
                  <span>Tệp dự thảo đính kèm</span>
                  <input type="text" name="attachment_name" placeholder="VD: Du_thao_BC_VHXH.docx" />
                </label>
                <label class="fm-col">
                  <span>Lãnh đạo duyệt ký</span>
                  <select name="approver_id">
                    <option value="2">Trần Thị Bình (Trưởng phòng VH – XH)</option>
                    <option value="1">Nguyễn Văn An (Phó Chủ tịch UBND)</option>
                  </select>
                </label>
              </div>
            </div>

            <div class="fm-checkbox-row">
              <label>
                <input type="checkbox" name="submit_now" value="1" checked />
                <span>Gửi trình duyệt ký ngay sau khi tạo</span>
              </label>
            </div>

            <div class="btn-row-wrap">
              <button type="submit" class="btn p">Lưu dự thảo</button>
              <button type="button" class="btn" data-action="toggle-outgoing-form">Hủy</button>
            </div>
          </form>
        </section>`
      : ""
  }

  <div class="flt" role="search">
    <select aria-label="Trạng thái văn bản đi" data-doc-filter="status">
      <option value="">Mọi trạng thái</option>
      <option value="DRAFT" ${f.status === "DRAFT" ? "selected" : ""}>Bản nháp</option>
      <option value="PENDING_APPROVAL" ${f.status === "PENDING_APPROVAL" ? "selected" : ""}>Chờ duyệt ký</option>
      <option value="RETURNED" ${f.status === "RETURNED" ? "selected" : ""}>Trả lại sửa</option>
      <option value="SIGNED" ${f.status === "SIGNED" ? "selected" : ""}>Đã ký (chờ cấp số)</option>
      <option value="ISSUED" ${f.status === "ISSUED" ? "selected" : ""}>Đã phát hành</option>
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
      placeholder="Tìm số ký hiệu đi hoặc trích yếu dự thảo..."
    />

    <button type="button" class="btn" data-action="reset-doc-filters">Đặt lại</button>
  </div>

  <section class="pn" aria-label="Danh sách văn bản đi và dự thảo">
    <h2>
      <span>Danh sách văn bản đi & dự thảo (${docs.length})</span>
    </h2>
    ${
      store.documentsLoading
        ? '<div class="empty">Đang tải danh sách văn bản đi...</div>'
        : docs.length
          ? docs
              .map((doc) => {
                const readyToIssue = canIssue && ["APPROVED", "SIGNED", "NUMBERED"].includes(doc.status);
                const statusVariant =
                  doc.status === "ISSUED"
                    ? "gr"
                    : doc.status === "RETURNED"
                      ? "rd"
                      : "am";
                return `<div class="doc-list-item">
                  <button type="button" class="doc-list-main" data-action="open-doc" data-id="${doc.document_id}">
                    <div class="doc-list-top">
                      <span>
                        <strong>${esc(doc.symbol || doc.sym)}</strong>
                        ${doc.sec ? pill("Mật", "rd") : ""}
                        ${doc.urgency !== "NORMAL" ? pill(URGENCY_LABELS[doc.urgency] || doc.urgency, "rd") : ""}
                      </span>
                      ${pill(DOC_STATUS_LABELS[doc.status] || doc.status, statusVariant)}
                    </div>
                    <div class="doc-list-summary">${esc(doc.summary)}</div>
                    <div class="mu">
                      Loại: ${esc(doc.doc_type_name)} · Lĩnh vực: ${esc(FIELDS[doc.field_id] || "—")}
                      ${doc.issued_date ? ` · Ngày ban hành: ${formatDate(doc.issued_date)}` : ""}
                    </div>
                  </button>
                  <div class="doc-list-actions btn-row-wrap">
                    ${
                      readyToIssue
                        ? `<button type="button" class="btn p sm" data-action="issue-outgoing" data-id="${doc.document_id}">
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