/**
 * 3.2 – Tổng hợp giao ban và báo cáo theo lĩnh vực.
 * Xem số liệu theo kỳ, kiểm tra đối chiếu, xuất CSV / in; Trưởng phòng lưu và chốt báo cáo.
 */
import { hasPermission, store } from "../state/store.js";
import { formatDate, formatDbDateTime } from "../utils/date.js";
import { esc, pill } from "../utils/dom.js";
import { getLookupFields } from "../services/documentService.js";

export function canViewBriefing() {
  return hasPermission("F21_BRIEFING_REPORT", ["X", "S"]);
}
export function canSaveBriefing() {
  return hasPermission("F21_BRIEFING_REPORT", "S");
}

const num = (v) => (v === null || v === undefined ? "—" : String(v));

function fieldTable(rows, { withDocs = true } = {}) {
  return `<div class="table-wrap"><table class="reg-table briefing-table">
    <thead><tr>
      <th>Lĩnh vực</th><th>Tổng việc</th><th>Xong đúng hạn</th><th>Xong trễ</th><th>Đang làm</th><th>Quá hạn</th>
      ${withDocs ? "<th>Tỷ lệ HT</th><th>Chờ ký</th><th>VB đến</th><th>VB đi</th>" : ""}
    </tr></thead>
    <tbody>
      ${rows
        .map((r) => {
          const isTotal = r.field_code === "TOTAL";
          return `<tr${isTotal ? ' class="total-row"' : ""}>
            <td>${isTotal ? `<strong>${esc(r.field_name)}</strong>` : esc(r.field_name)}</td>
            <td>${num(r.tasks_total)}</td><td>${num(r.tasks_done_on_time)}</td><td>${num(r.tasks_done_late)}</td>
            <td>${num(r.tasks_in_progress)}</td>
            <td>${r.tasks_overdue ? pill(String(r.tasks_overdue), "rd") : "0"}</td>
            ${
              withDocs
                ? `<td>${r.completion_rate === null || r.completion_rate === undefined ? "—" : `${r.completion_rate}%`}</td>
                   <td>${num(r.pending_approvals)}</td><td>${num(r.docs_in)}</td><td>${num(r.docs_out)}</td>`
                : ""
            }
          </tr>`;
        })
        .join("")}
    </tbody>
  </table></div>`;
}

function assigneeTable(rows) {
  if (!rows.length) return '<div class="empty">Không có nhiệm vụ trong kỳ.</div>';
  return `<div class="table-wrap"><table class="reg-table briefing-table">
    <thead><tr><th>Lĩnh vực</th><th>Người xử lý</th><th>Tổng</th><th>Đúng hạn</th><th>Trễ</th><th>Đang làm</th><th>Quá hạn</th></tr></thead>
    <tbody>
      ${rows
        .map(
          (r) => `<tr><td>${esc(r.field_name)}</td><td>${esc(r.assignee_name)}</td><td>${num(r.tasks_total)}</td>
            <td>${num(r.tasks_done_on_time)}</td><td>${num(r.tasks_done_late)}</td><td>${num(r.tasks_in_progress)}</td>
            <td>${r.tasks_overdue ? pill(String(r.tasks_overdue), "rd") : "0"}</td></tr>`,
        )
        .join("")}
    </tbody>
  </table></div>`;
}

function renderSavedReport() {
  const r = store.briefing.report;
  if (!r) return "";
  const rate = (x) =>
    x.tasks_total ? Math.round((1000 * (x.tasks_done_on_time + x.tasks_done_late)) / x.tasks_total) / 10 : null;
  const fieldLines = r.lines
    .filter((l) => l.assignee_id === null || l.assignee_id === undefined)
    .map((l) => ({ ...l, completion_rate: rate(l) }));
  // dòng tổng tính lại từ số liệu đã chốt
  const keys = ["tasks_total", "tasks_done_on_time", "tasks_done_late", "tasks_in_progress", "tasks_overdue",
    "pending_approvals", "docs_in", "docs_out"];
  const total = { field_code: "TOTAL", field_name: "TỔNG CỘNG" };
  for (const k of keys) total[k] = fieldLines.reduce((sum, l) => sum + Number(l[k] || 0), 0);
  total.completion_rate = rate(total);
  if (fieldLines.length > 1) fieldLines.push(total);
  const personLines = r.lines.filter((l) => l.assignee_id !== null && l.assignee_id !== undefined);
  return `<section class="pn print-area" style="margin-bottom:18px" aria-label="Báo cáo đã lưu">
    <h2>
      <span>${esc(r.title)} ${pill(r.status === "FINAL" ? "Đã chốt" : "Bản nháp", r.status === "FINAL" ? "gr" : "am")}</span>
      <span class="btn-row-wrap no-print">
        <button type="button" class="btn sm" data-action="briefing-export-report" data-id="${r.report_id}">Xuất CSV</button>
        <button type="button" class="btn sm" data-action="briefing-print">In</button>
        <button type="button" class="btn sm" data-action="briefing-close-report">Đóng</button>
      </span>
    </h2>
    <p class="mu" style="padding:0 18px">Kỳ ${formatDate(r.period_from)} – ${formatDate(r.period_to)} · ${esc(r.field_name || "Toàn phòng")} ·
      Lập bởi ${esc(r.created_by_name)} lúc ${esc(formatDbDateTime(r.created_at))}
      ${r.finalized_at ? ` · Chốt lúc ${esc(formatDbDateTime(r.finalized_at))}` : ""}</p>
    ${r.note ? `<p style="padding:0 18px"><strong>Nhận xét, kiến nghị:</strong> ${esc(r.note)}</p>` : ""}
    ${fieldTable(fieldLines)}
    <h3 style="padding:0 18px">Theo người xử lý</h3>
    ${assigneeTable(personLines)}
    ${
      r.status === "DRAFT" && canSaveBriefing()
        ? `<form class="fm no-print" data-form="briefing-finalize" data-id="${r.report_id}" style="border-top:1px solid var(--ln-soft)">
            <label class="fm-col"><span>Nhận xét, kiến nghị khi chốt</span>
              <textarea name="note" rows="2" maxlength="4000">${esc(r.note || "")}</textarea></label>
            <div><button type="submit" class="btn p" ${store.docBusy ? "disabled" : ""}>Chốt báo cáo</button></div>
          </form>`
        : ""
    }
  </section>`;
}

export function renderBriefingPage() {
  const b = store.briefing;
  const s = b.summary;
  const fields = getLookupFields();
  const canSave = canSaveBriefing();

  return `<section class="pn no-print" style="margin-bottom:18px" aria-label="Chọn kỳ báo cáo">
    <h2><span>Kỳ báo cáo giao ban</span></h2>
    <form class="fm" data-form="briefing-load">
      <div class="fm-grid-3">
        <label class="fm-col"><span>Từ ngày</span><input type="date" name="from" value="${esc(b.from)}" required /></label>
        <label class="fm-col"><span>Đến ngày</span><input type="date" name="to" value="${esc(b.to)}" required /></label>
        <label class="fm-col"><span>Lĩnh vực</span>
          <select name="field_id"><option value="">Toàn phòng</option>
            ${fields.map((f) => `<option value="${f.field_id}" ${String(b.fieldId) === String(f.field_id) ? "selected" : ""}>${esc(f.name)}</option>`).join("")}
          </select></label>
      </div>
      <div class="btn-row-wrap">
        <button type="submit" class="btn p">Xem số liệu</button>
        <button type="button" class="btn" data-action="briefing-preset" data-preset="week">Tuần này</button>
        <button type="button" class="btn" data-action="briefing-preset" data-preset="month">Tháng này</button>
      </div>
    </form>
  </section>

  ${store.error ? `<div class="err" role="alert" style="margin-bottom:12px">${esc(store.error)}</div>` : ""}
  ${b.error ? `<div class="err" role="alert" style="margin-bottom:12px">${esc(b.error)}</div>` : ""}
  ${renderSavedReport()}

  ${
    b.loading
      ? '<div class="pn"><div class="empty">Đang tổng hợp số liệu...</div></div>'
      : s
        ? `<section class="pn print-area" style="margin-bottom:18px" aria-label="Số liệu giao ban">
            <h2>
              <span>Tổng hợp giao ban ${formatDate(s.period.from)} – ${formatDate(s.period.to)}
                ${s.reconciliation.ok ? pill("Số liệu đã đối chiếu khớp", "gr") : pill("Số liệu lệch – xem ghi chú", "rd")}</span>
              <span class="btn-row-wrap no-print">
                <button type="button" class="btn sm" data-action="briefing-export">Xuất CSV (Excel)</button>
                <button type="button" class="btn sm" data-action="briefing-print">In báo cáo</button>
              </span>
            </h2>
            <p class="mu" style="padding:0 18px">
              Mỗi nhiệm vụ thuộc đúng một cột: Tổng = Xong đúng hạn + Xong trễ + Đang làm + Quá hạn. Dòng TỔNG CỘNG = cộng các lĩnh vực.
              Lấy số liệu lúc ${esc(new Date(s.generated_at).toLocaleString("vi-VN"))}.
              ${s.reconciliation.ok ? "" : `<br/><strong>Lệch:</strong> ${esc(s.reconciliation.issues.join("; "))}`}
            </p>
            <h3 style="padding:0 18px">I. Theo lĩnh vực</h3>
            ${fieldTable(s.by_field)}
            <h3 style="padding:0 18px">II. Theo người xử lý</h3>
            ${assigneeTable(s.by_assignee)}
            <h3 style="padding:0 18px">III. Việc quá hạn / hoàn thành trễ</h3>
            ${
              s.late_tasks.length
                ? `<div class="table-wrap"><table class="reg-table briefing-table">
                    <thead><tr><th>Mã</th><th>Nhiệm vụ</th><th>Lĩnh vực</th><th>Người xử lý</th><th>Hạn</th><th>Tình trạng</th><th>Số ngày trễ</th></tr></thead>
                    <tbody>${s.late_tasks
                      .map(
                        (t) => `<tr><td>${esc(t.task_code)}</td><td>${esc(t.title)}</td><td>${esc(t.field_name)}</td>
                          <td>${esc(t.assignee_name)}</td><td>${formatDate(t.due_date)}</td>
                          <td>${pill(t.tinh_trang, t.tinh_trang === "Quá hạn" ? "rd" : "am")}</td><td>${num(t.so_ngay_tre)}</td></tr>`,
                      )
                      .join("")}</tbody></table></div>`
                : '<div class="empty">Không có việc quá hạn hoặc hoàn thành trễ trong kỳ.</div>'
            }
            ${
              canSave
                ? `<form class="fm no-print" data-form="briefing-save" style="border-top:1px solid var(--ln-soft)">
                    <div class="fm-grid-2">
                      <label class="fm-col"><span>Tiêu đề báo cáo</span>
                        <input type="text" name="title" maxlength="300" value="Báo cáo giao ban ${esc(formatDate(s.period.from))} – ${esc(formatDate(s.period.to))}" /></label>
                      <label class="fm-col"><span>Nhận xét, kiến nghị</span>
                        <input type="text" name="note" maxlength="4000" /></label>
                    </div>
                    <div class="fm-checkbox-row"><label><input type="checkbox" name="finalize" value="1" />
                      <span>Chốt luôn (không sửa được nữa)</span></label></div>
                    <div><button type="submit" class="btn p" ${store.docBusy ? "disabled" : ""}>Lưu báo cáo (ảnh chụp số liệu)</button></div>
                  </form>`
                : ""
            }
          </section>`
        : '<div class="pn"><div class="empty">Chọn kỳ báo cáo rồi bấm "Xem số liệu".</div></div>'
  }

  <section class="pn no-print" aria-label="Báo cáo đã lưu">
    <h2><span>Báo cáo giao ban đã lưu (${b.reports.length})</span></h2>
    ${
      b.reports.length
        ? b.reports
            .map(
              (r) => `<button type="button" class="row" data-action="briefing-open-report" data-id="${r.report_id}">
                <b>${esc(r.title)}</b>
                ${pill(r.status === "FINAL" ? "Đã chốt" : "Bản nháp", r.status === "FINAL" ? "gr" : "am")}
                <span class="mu">Kỳ ${formatDate(r.period_from)} – ${formatDate(r.period_to)} · ${esc(r.field_name || "Toàn phòng")} · ${esc(r.created_by_name)}</span>
                <span class="mu">${esc(formatDbDateTime(r.created_at))}</span>
              </button>`,
            )
            .join("")
        : '<div class="empty">Chưa có báo cáo nào được lưu.</div>'
    }
  </section>`;
}
