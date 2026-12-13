import { FIELDS, TASK_STATUS } from "../config/constants.js";
import { store } from "../state/store.js";
import { getTaskDeadlineState } from "../utils/date.js";
import { esc } from "../utils/dom.js";

const csvCell = value => `"${String(value ?? "").replaceAll('"','""')}"`;
export function exportMeetingReport() {
  const tasks = store.reportTasks || [];
  const approvals = store.reportApprovals || [];
  const rows = [["Loại","Mã","Tên/Nội dung","Lĩnh vực","Người xử lý","Trạng thái","Hạn xử lý","Tiến độ"]];
  tasks.forEach(t => rows.push(["Nhiệm vụ",t.code,t.title,t.fieldName||FIELDS[t.f],t.assigneeName,TASK_STATUS[t.st]||t.st,t.due?.toLocaleDateString("vi-VN"),`${t.pr||0}%`]));
  approvals.forEach(a => { const doc=a.document||{}; const submitter=a.submitter||{}; rows.push(["Hồ sơ chờ ký",doc.symbol||doc.document_code||`HS${a.document_id||""}`,doc.summary||"",doc.field_name||FIELDS[doc.field_id],submitter.full_name||"",a.status||"PENDING",doc.due_date||"","—"]); });
  const csv = "\uFEFF" + rows.map(row=>row.map(csvCell).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a"); a.href=url; a.download=`bao-cao-giao-ban-${new Date().toISOString().slice(0,10)}.csv`; a.click(); URL.revokeObjectURL(url);
}

export function renderMeetingReportPage() {
  if (store.reportLoading) return '<section class="pn"><div class="empty">Đang tổng hợp số liệu giao ban...</div></section>';
  if (store.reportError) return `<div class="err" role="alert">${esc(store.reportError)} <button class="btn sm" data-action="reload-report">Thử lại</button></div>`;
  const tasks=store.reportTasks||[]; const approvals=store.reportApprovals||[];
  const fields=[1,2,3,4,5,6];
  const total=tasks.length, done=tasks.filter(t=>t.st==="DONE").length, active=tasks.filter(t=>t.st==="NEW"||t.st==="IN_PROGRESS").length, overdue=tasks.filter(t=>getTaskDeadlineState(t)==="OVERDUE").length;
  const pct=total?Math.round(done/total*100):0;
  return `<div class="feature-page">
    <div class="feature-toolbar"><div class="btn-row"><button class="btn" data-action="reload-report">Làm mới số liệu</button><button class="btn p" data-action="export-meeting-report">Xuất báo cáo CSV</button></div></div>
    <section class="pn report-period"><div><strong>Thời điểm tổng hợp</strong><p class="mu">${new Date().toLocaleString("vi-VN")}</p></div><div><strong>Phạm vi</strong><p class="mu">Toàn Phòng Văn hóa – Xã hội · Theo dữ liệu người dùng hiện có quyền xem</p></div></section>
    <div class="feature-stats"><article class="pn"><span>Tổng nhiệm vụ</span><strong>${total}</strong></article><article class="pn"><span>Đã hoàn thành</span><strong class="stat-green">${done}</strong></article><article class="pn"><span>Đang thực hiện</span><strong>${active}</strong></article><article class="pn"><span>Quá hạn</span><strong class="stat-red">${overdue}</strong></article></div>
    <section class="pn report-progress"><div class="feature-panel-head"><div><h3>Tỷ lệ hoàn thành nhiệm vụ</h3><p class="mu">Tính trên danh sách nhiệm vụ được API trả về.</p></div><strong class="report-percent">${pct}%</strong></div><div class="report-track"><span style="width:${pct}%"></span></div></section>
    <section class="pn feature-table"><div class="feature-panel-head"><div><h3>Tổng hợp theo lĩnh vực</h3><p class="mu">Số nhiệm vụ hoàn thành, đang làm và quá hạn.</p></div></div><div class="table-scroll"><table class="data-table"><thead><tr><th>Lĩnh vực</th><th>Tổng</th><th>Hoàn thành</th><th>Đang làm</th><th>Quá hạn</th></tr></thead><tbody>${fields.map(id=>{const list=tasks.filter(t=>Number(t.f)===id);return `<tr><td>${esc(FIELDS[id])}</td><td>${list.length}</td><td>${list.filter(t=>t.st==="DONE").length}</td><td>${list.filter(t=>t.st==="NEW"||t.st==="IN_PROGRESS").length}</td><td class="${list.some(t=>getTaskDeadlineState(t)==="OVERDUE")?"stat-red":""}">${list.filter(t=>getTaskDeadlineState(t)==="OVERDUE").length}</td></tr>`}).join("")}</tbody></table></div></section>
    <section class="pn feature-table"><div class="feature-panel-head"><div><h3>Tình hình theo chuyên viên</h3><p class="mu">Danh sách nhiệm vụ đang được giao xử lý.</p></div></div><div class="table-scroll"><table class="data-table"><thead><tr><th>Chuyên viên</th><th>Lĩnh vực</th><th>Tổng</th><th>Hoàn thành</th><th>Đang làm</th><th>Quá hạn</th></tr></thead><tbody>${[...new Set(tasks.map(t=>t.assigneeName||"Chưa phân công"))].sort().map(name=>{const list=tasks.filter(t=>(t.assigneeName||"Chưa phân công")===name);return `<tr><td>${esc(name)}</td><td>${esc([...new Set(list.map(t=>t.fieldName||FIELDS[t.f]))].join(", "))}</td><td>${list.length}</td><td>${list.filter(t=>t.st==="DONE").length}</td><td>${list.filter(t=>t.st==="NEW"||t.st==="IN_PROGRESS").length}</td><td>${list.filter(t=>getTaskDeadlineState(t)==="OVERDUE").length}</td></tr>`}).join("")||'<tr><td colspan="6">Chưa có dữ liệu nhiệm vụ.</td></tr>'}</tbody></table></div></section>
    <section class="pn feature-table"><div class="feature-panel-head"><div><h3>Hồ sơ chờ ký</h3><p class="mu">Dữ liệu hàng chờ trình ký do API trả về tại thời điểm tổng hợp.</p></div><strong>${approvals.length}</strong></div>${approvals.length?`<div class="table-scroll"><table class="data-table"><thead><tr><th>Văn bản/hồ sơ</th><th>Nội dung</th><th>Lĩnh vực</th><th>Người trình</th></tr></thead><tbody>${approvals.map(a=>`<tr><td>${esc(a.document?.symbol||a.document?.document_code||`Hồ sơ #${a.document_id||"—"}`)}</td><td>${esc(a.document?.summary||"—")}</td><td>${esc(a.document?.field_name||FIELDS[a.document?.field_id]||"—")}</td><td>${esc(a.submitter?.full_name||"—")}</td></tr>`).join("")}</tbody></table></div>`:'<div class="empty">API không trả về hồ sơ chờ ký trong lần tổng hợp này.</div>'}</section>
  </div>`;
}
