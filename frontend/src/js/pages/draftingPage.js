/**
 * Trang "Soạn thảo theo mẫu NĐ 30" (bổ sung, API /api/drafting):
 *   chọn mẫu dạng thẻ -> điền các thành phần thể thức -> xem trước khổ A4 ->
 *   "Kiểm tra thể thức" (quy tắc, không dùng AI) -> "Xuất .docx" -> "Lưu dự thảo" thành văn bản đi
 *   (trình ký tiếp theo luồng Văn bản đi có sẵn).
 * Các ô nhập cập nhật store.drafting.content và chỉ vẽ lại khung xem trước (giữ con trỏ khi gõ).
 */
import { hasPermission, store } from "../state/store.js";
import { getLookupFields } from "../services/documentService.js";
import { esc, pill } from "../utils/dom.js";
import { renderSendDownPanel } from "./sendDownPanel.js";

const QUOC_HIEU = "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM";
const TIEU_NGU = "Độc lập - Tự do - Hạnh phúc";
const LINE_FIELDS = new Set(["kinh_gui", "can_cu", "noi_nhan"]);

export function draftValue(field) {
  const c = store.drafting.content || {};
  const v = c[field];
  return LINE_FIELDS.has(field) ? (Array.isArray(v) ? v.join("\n") : v || "") : v ?? "";
}

/** Cập nhật một trường từ ô nhập (giá trị chuỗi); trường nhiều dòng tách theo dòng. */
export function setDraftField(field, value) {
  const d = store.drafting;
  d.content = { ...(d.content || {}), [field]: LINE_FIELDS.has(field) ? String(value).split(/\r?\n/) : value };
  d.dirty = true;
  d.check = null;
}

function currentTemplate() {
  return (store.drafting.templates || []).find((t) => t.code === store.drafting.code) || null;
}

/* ------------------------------ Xem trước khổ A4 ------------------------------ */
export function renderDraftPreview() {
  const c = store.drafting.content || {};
  const tpl = currentTemplate();
  if (!tpl) return "";
  const isCV = tpl.code === "CV";
  const lines = (arr) => (Array.isArray(arr) ? arr : []).filter((x) => String(x).trim());
  const kg = lines(c.kinh_gui);
  const body = String(c.noi_dung || "")
    .split(/\r?\n/)
    .map((l) => {
      const dieu = l.trim().match(/^(Điều\s+\d+\.)(.*)$/);
      if (dieu) return `<p class="a4-p"><b>${esc(dieu[1])}</b>${esc(dieu[2])}</p>`;
      if (/^(I|II|III|IV|V|VI|VII|VIII|IX|X)\.\s/.test(l.trim())) return `<p class="a4-p"><b>${esc(l)}</b></p>`;
      return `<p class="a4-p">${esc(l) || "&nbsp;"}</p>`;
    })
    .join("");
  return `<div class="a4" aria-label="Xem trước văn bản">
    <div class="a4-head">
      <div class="a4-left">
        <div>${esc(String(c.co_quan_chu_quan || "").toUpperCase())}</div>
        <div><b>${esc(String(c.co_quan_ban_hanh || "").toUpperCase())}</b></div>
        <div class="a4-rule"></div>
        <div>${esc(c.so_ky_hieu || "")}</div>
        ${isCV && c.trich_yeu ? `<div class="a4-small">${esc(c.trich_yeu)}</div>` : ""}
      </div>
      <div class="a4-right">
        <div><b>${QUOC_HIEU}</b></div>
        <div><b>${TIEU_NGU}</b></div>
        <div class="a4-rule"></div>
        <div><i>${esc(c.dia_danh_ngay || "")}</i></div>
      </div>
    </div>
    ${!isCV ? `<div class="a4-title"><b>${esc(tpl.ten_loai)}</b><div><b>${esc(c.trich_yeu || "")}</b></div><div class="a4-rule short"></div></div>` : ""}
    ${kg.length === 1 ? `<p class="a4-center">Kính gửi: ${esc(kg[0])}</p>` : kg.length > 1
      ? `<div class="a4-center">Kính gửi:${kg.map((l) => `<div>- ${esc(l.replace(/^-\s*/, ""))}</div>`).join("")}</div>` : ""}
    ${lines(c.can_cu).map((l) => `<p class="a4-p"><i>${esc(l)}</i></p>`).join("")}
    ${tpl.code === "QD" ? '<p class="a4-center"><b>QUYẾT ĐỊNH:</b></p>' : ""}
    ${body}
    <div class="a4-foot">
      <div class="a4-noinhan"><b><i>Nơi nhận:</i></b>${lines(c.noi_nhan).map((l) => `<div>${esc(l)}</div>`).join("")}</div>
      <div class="a4-sign">
        ${c.quyen_han ? `<div><b>${esc(`${c.quyen_han} ${String(c.ky_thay_cho || "").toUpperCase()}`)}</b></div>` : ""}
        <div><b>${esc(String(c.chuc_vu || "").toUpperCase())}</b></div>
        <div class="a4-gap"></div>
        <div><b>${esc(c.nguoi_ky || "")}</b></div>
      </div>
    </div>
  </div>`;
}

function field(name, label, { type = "text", rows = 0, hint = "", ro = false } = {}) {
  const issueCount = (store.drafting.check?.issues || []).filter((i) => i.field === name && i.severity === "error").length;
  const cls = issueCount ? "fm-col has-issue" : "fm-col";
  const input = rows
    ? `<textarea data-draft-field="${name}" rows="${rows}" ${ro ? "readonly" : ""}>${esc(draftValue(name))}</textarea>`
    : `<input type="${type}" data-draft-field="${name}" value="${esc(draftValue(name))}" ${ro ? "readonly" : ""} />`;
  return `<label class="${cls}"><span>${esc(label)}${issueCount ? ` <span class="err-text">(${issueCount} lỗi)</span>` : ""}</span>${input}
    ${hint ? `<small class="mu">${esc(hint)}</small>` : ""}</label>`;
}

function checkPanel() {
  const r = store.drafting.check;
  if (!r) return '<p class="mu">Bấm <strong>Kiểm tra thể thức</strong> để rà soát theo Nghị định 30/2020/NĐ-CP.</p>';
  return `<div class="check-head">${r.summary.passed ? pill("Đạt thể thức", "gr") : pill(`${r.summary.errors} lỗi`, "rd")}
      ${r.summary.warnings ? pill(`${r.summary.warnings} lưu ý`, "am") : ""}
      <span class="mu">${r.summary.rules_checked} quy tắc · ${esc(r.method)}</span></div>
    <ul class="issue-list">${r.issues.map((i, idx) => `<li class="${i.severity}">
      <span>${i.severity === "error" ? "✖" : "⚠"} ${esc(i.message)}</span>
      ${i.suggestion && !store.drafting.readOnly ? `<button type="button" class="btn sm" data-action="draft-apply-fix" data-index="${idx}">Sửa thành: ${esc(i.suggestion)}</button>` : ""}
      <small class="mu">${esc(i.code)}</small></li>`).join("")}</ul>`;
}

function templateCards() {
  const d = store.drafting;
  return `<div class="tpl-cards">${(d.templates || []).map((t) => `<button type="button"
      class="tpl-card ${d.code === t.code ? "on" : ""}" data-action="draft-template" data-code="${t.code}" ${d.docId ? "disabled" : ""}>
      <strong>${esc(t.name)}</strong><span class="mu">${esc(t.use_when)}</span></button>`).join("")}</div>`;
}

export function renderDraftingPage() {
  const d = store.drafting;
  if (d.loading) return '<div class="pn"><div class="empty">Đang tải mẫu văn bản...</div></div>';
  if (d.error && !d.templates?.length) return `<div class="err">${esc(d.error)}</div>`;
  const tpl = currentTemplate();
  const ro = d.readOnly;
  const canSave = hasPermission("F13_DRAFT_CREATE", "S");
  const fields = getLookupFields();
  return `<div>
    ${d.docId
      ? `<section class="pn"><h2><span>Dự thảo văn bản đi #${d.docId}</span>${pill(d.doc?.status || "", "am")}</h2>
          <p class="mu">${ro ? "Bạn chỉ xem được (không phải người soạn, hoặc văn bản đã trình / đã ký)." : "Sửa nội dung rồi bấm Lưu; trình ký ở trang chi tiết văn bản."}
          ${d.doc?.updated_at ? ` Lưu lần cuối ${esc(new Date(d.doc.updated_at).toLocaleString("vi-VN"))} bởi ${esc(d.doc.updated_by_name || "")}.` : ""}</p>
          <div class="btn-row-wrap"><button type="button" class="btn sm" data-action="open-doc" data-id="${d.docId}">Mở chi tiết văn bản</button>
            <button type="button" class="btn sm" data-action="draft-new">Soạn văn bản mới</button></div></section>`
      : `<section class="pn"><h2><span>1. Chọn mẫu văn bản</span></h2>${templateCards()}</section>`}
    ${store.error ? `<div class="err" role="alert">${esc(store.error)}</div>` : ""}
    ${tpl ? `<div class="draft-layout">
      <section class="pn" aria-label="Nội dung văn bản">
        <h2><span>2. Điền thành phần thể thức – ${esc(tpl.name)}</span></h2>
        <div class="fm">
          <div class="fm-grid-2">
            ${field("co_quan_chu_quan", "Cơ quan chủ quản", { ro })}
            ${field("co_quan_ban_hanh", "Cơ quan ban hành", { ro })}
            ${field("so_ky_hieu", "Số, ký hiệu", { ro, hint: "Để trống số, Văn thư cấp số khi phát hành. VD: Số:    /KH-VHXH" })}
            <label class="fm-col"><span>Địa danh, ngày tháng</span>
              <input type="text" data-draft-field="dia_danh_ngay" value="${esc(draftValue("dia_danh_ngay"))}" ${ro ? "readonly" : ""} />
              ${ro ? "" : `<button type="button" class="btn sm" data-action="draft-fill-date">Điền ngày hôm nay đúng thể thức</button>`}</label>
          </div>
          ${field("trich_yeu", tpl.code === "CV" ? "Trích yếu (bắt đầu bằng V/v)" : "Trích yếu nội dung", { ro })}
          ${["CV", "TTR", "BC"].includes(tpl.code) ? field("kinh_gui", "Kính gửi (mỗi nơi một dòng)", { rows: 2, ro }) : ""}
          ${["QD", "KH"].includes(tpl.code) ? field("can_cu", "Căn cứ (mỗi căn cứ một dòng, dòng cuối kết thúc bằng dấu chấm)", { rows: 3, ro }) : ""}
          ${field("noi_dung", "Nội dung", { rows: 10, ro })}
          <div class="fm-grid-3">
            <label class="fm-col"><span>Quyền hạn ký</span>
              <select data-draft-field="quyen_han" ${ro ? "disabled" : ""}>
                ${["", "KT.", "TL.", "TM.", "TUQ.", "Q."].map((q) => `<option value="${q}" ${draftValue("quyen_han") === q ? "selected" : ""}>${q || "(ký trực tiếp)"}</option>`).join("")}
              </select></label>
            ${field("ky_thay_cho", "Ký thay cho (VD: TRƯỞNG PHÒNG)", { ro })}
            ${field("chuc_vu", "Chức vụ người ký", { ro })}
          </div>
          ${field("nguoi_ky", "Họ tên người ký", { ro })}
          ${field("noi_nhan", "Nơi nhận (mỗi nơi một dòng, bắt đầu bằng \"- \")", { rows: 3, ro })}
        </div>
      </section>
      <div>
        <section class="pn" aria-label="Kiểm tra và lưu">
          <h2><span>3. Kiểm tra, xuất, lưu</span></h2>
          <div class="btn-row-wrap">
            <button type="button" class="btn p" data-action="draft-check" ${store.docBusy ? "disabled" : ""}>Kiểm tra thể thức</button>
            <button type="button" class="btn" data-action="draft-export" ${store.docBusy ? "disabled" : ""}>Xuất .docx</button>
          </div>
          ${!ro && canSave ? (d.docId
            ? `<div class="btn-row-wrap"><button type="button" class="btn p" data-action="draft-save" ${store.docBusy ? "disabled" : ""}>Lưu nội dung dự thảo</button>
                ${d.dirty ? '<span class="err-text">Có thay đổi chưa lưu</span>' : ""}</div>`
            : `<form class="fm" data-form="draft-create">
                <div class="fm-grid-2">
                  <label class="fm-col"><span>Lĩnh vực *</span><select name="field_id" required>
                    ${fields.map((f) => `<option value="${f.field_id}" ${String(f.field_id) === String(store.activeRole?.field_id || "") ? "selected" : ""}>${esc(f.name)}</option>`).join("")}
                  </select></label>
                  <label class="fm-col"><span>Độ khẩn</span><select name="urgency">
                    <option value="NORMAL">Thường</option><option value="URGENT">Khẩn</option><option value="EXPRESS">Hỏa tốc</option></select></label>
                </div>
                <div><button type="submit" class="btn p" ${store.docBusy ? "disabled" : ""}>Lưu thành dự thảo văn bản đi</button></div>
              </form>`) : !canSave ? '<p class="mu">Vai trò hiện tại không soạn dự thảo văn bản đi; vẫn kiểm tra và xuất .docx được.</p>' : ""}
          <div id="draft-check-panel">${checkPanel()}</div>
        </section>
        <section class="pn" aria-label="Xem trước">
          <h2><span>Xem trước (khổ A4)</span></h2>
          <div id="draft-preview">${renderDraftPreview()}</div>
        </section>
      </div>
    </div>` : '<div class="empty">Chọn một mẫu văn bản ở trên để bắt đầu soạn.</div>'}
    ${d.docId ? `<div style="margin-top:18px">${renderSendDownPanel(d.docId, d.sends, { title: "4. Gửi xuống cấp dưới", direction: "OUT", status: d.doc?.status })}</div>`
      : tpl && canSave ? '<p class="mu" style="margin-top:12px">Lưu thành dự thảo xong sẽ hiện bước <strong>4. Gửi xuống cấp dưới</strong> (để biết, xử lý hoặc giao việc).</p>' : ""}
  </div>`;
}
