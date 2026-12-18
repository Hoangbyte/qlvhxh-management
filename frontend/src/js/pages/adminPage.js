/**
 * Trang "Tài khoản của tôi" (đổi mật khẩu) và "Quản trị hệ thống" (bổ sung):
 *   - Tab Tài khoản: danh sách, tạo tài khoản (mật khẩu tạm hiện MỘT lần), cấp lại mật khẩu, khóa / mở khóa
 *   - Tab Nhật ký thao tác: lọc theo ngày, hành động, từ khóa; phân trang
 *   - Tab Dữ liệu mẫu: khôi phục dữ liệu trình diễn về đầu kịch bản
 * Quyền: F26_ACCOUNT_ADMIN (X xem, C quản lý, D khôi phục), F25_AUDIT_LOG (X). Backend kiểm tra lại.
 */
import { hasPermission, store } from "../state/store.js";
import { formatDateTime } from "../utils/date.js";
import { esc, pill } from "../utils/dom.js";

const ACTION_LABELS = {
  LOGIN: "Đăng nhập", LOGIN_FAILED: "Đăng nhập sai", LOGOUT: "Đăng xuất", SWITCH_ROLE: "Đổi vai trò",
  CREATE: "Tạo", UPDATE: "Sửa", DELETE: "Xóa", VIEW: "Xem", DOWNLOAD: "Tải tệp", UPLOAD: "Tải lên",
  REGISTER: "Vào sổ", DIRECT: "Chỉ đạo", SUBMIT: "Trình / nộp", APPROVE: "Duyệt", RETURN: "Trả lại",
  FORWARD: "Chuyển", ISSUE: "Phát hành", ASSIGN: "Giao / chuyển việc", UPDATE_PROGRESS: "Cập nhật tiến độ",
  EXT_REQUEST: "Xin gia hạn", EXT_APPROVE: "Đồng ý gia hạn", EXT_REJECT: "Từ chối gia hạn",
  DELEGATE_ON: "Bật ủy quyền", DELEGATE_OFF: "Tắt ủy quyền", REPORT: "Báo cáo", ACCESS_DENIED: "Bị từ chối",
  SIGN: "Ký", NUMBER: "Cấp số", VERIFY: "Kiểm tra", ADD_RECEIPT: "Ghi nhận lần nhận",
  REGISTER_EXCEPTION: "Vào sổ ngoại lệ", BOOK_OPEN: "Mở sổ", BOOK_CLOSE: "Khóa sổ",
  ACCEPT: "Nhận việc", EVALUATE: "Đánh giá kết quả", PASSWORD_CHANGE: "Đổi mật khẩu",
  PASSWORD_RESET: "Cấp lại mật khẩu", ACCOUNT_CREATE: "Tạo tài khoản", ACCOUNT_UPDATE: "Sửa tài khoản",
  ACCOUNT_LOCK: "Khóa tài khoản", ACCOUNT_UNLOCK: "Mở khóa tài khoản", EXPORT: "Xuất tệp", DEMO_RESET: "Khôi phục dữ liệu mẫu",
};

export const canViewAdmin = () => hasPermission("F26_ACCOUNT_ADMIN", "X") || hasPermission("F25_AUDIT_LOG", "X");

/* ------------------------------- Tài khoản của tôi ------------------------------- */
export function renderAccountPage() {
  const u = store.user || {};
  return `<div class="cols">
    <section class="pn" aria-label="Thông tin tài khoản">
      <h2><span>Thông tin tài khoản</span></h2>
      <dl class="kv">
        <dt>Họ tên</dt><dd>${esc(u.full_name)}</dd>
        <dt>Tên đăng nhập</dt><dd>${esc(u.username)}</dd>
        <dt>Chức danh</dt><dd>${esc(u.position_title || "—")}</dd>
        <dt>Vai trò đang dùng</dt><dd>${esc(store.activeRole?.name || "")}</dd>
        <dt>Email</dt><dd>${esc(u.email || "—")}</dd>
      </dl>
    </section>
    <section class="pn" aria-label="Đổi mật khẩu">
      <h2><span>Đổi mật khẩu</span></h2>
      ${u.must_change_password ? `<div class="err" role="alert">Bạn đang dùng <strong>mật khẩu tạm</strong> do Trưởng phòng cấp.
        Hãy đặt mật khẩu của riêng mình để tiếp tục sử dụng hệ thống.</div>` : ""}
      <form class="fm" data-form="change-password">
        <label class="fm-col"><span>Mật khẩu hiện tại *</span>
          <input type="password" name="current_password" required autocomplete="current-password" /></label>
        <label class="fm-col"><span>Mật khẩu mới * (ít nhất 8 ký tự, có chữ và số, không chứa tên đăng nhập)</span>
          <input type="password" name="new_password" required minlength="8" autocomplete="new-password" /></label>
        <label class="fm-col"><span>Nhập lại mật khẩu mới *</span>
          <input type="password" name="confirm_password" required minlength="8" autocomplete="new-password" /></label>
        ${store.error ? `<div class="err" role="alert">${esc(store.error)}</div>` : ""}
        <p class="mu">Đổi xong, các phiên đăng nhập khác của tài khoản sẽ bị đăng xuất.</p>
        <div><button type="submit" class="btn p" ${store.docBusy ? "disabled" : ""}>Đổi mật khẩu</button></div>
      </form>
    </section>
  </div>`;
}

/* ------------------------------- Quản trị hệ thống ------------------------------- */
function tabs() {
  const a = store.admin;
  const items = [
    hasPermission("F26_ACCOUNT_ADMIN", "X") && ["users", "Tài khoản"],
    hasPermission("F25_AUDIT_LOG", "X") && ["audit", "Nhật ký thao tác"],
    hasPermission("F26_ACCOUNT_ADMIN", "D") && ["demo", "Dữ liệu mẫu"],
  ].filter(Boolean);
  return `<div class="tabs" role="tablist">${items
    .map(([k, label]) => `<button type="button" role="tab" class="tab ${a.tab === k ? "on" : ""}" data-action="admin-tab" data-tab="${k}">${label}</button>`)
    .join("")}</div>`;
}

function usersTab() {
  const a = store.admin;
  const canManage = hasPermission("F26_ACCOUNT_ADMIN", "C");
  const myRank = Number(store.activeRole?.rank_no || 0);
  const grantable = (a.roles || []).filter((r) => r.rank_no > myRank);
  const temp = a.tempPassword;
  return `
    ${temp ? `<section class="pn temp-pass" aria-live="polite">
        <h2><span>Mật khẩu tạm của <strong>${esc(temp.username)}</strong></span></h2>
        <p>Mật khẩu tạm: <code class="tp-code">${esc(temp.password)}</code></p>
        <p class="mu">Chỉ hiện <strong>một lần</strong>. Hãy chuyển trực tiếp cho cán bộ; khi đăng nhập lần đầu, hệ thống bắt buộc đổi mật khẩu.
          Mật khẩu tạm hết hạn sau 72 giờ.</p>
        <button type="button" class="btn sm" data-action="admin-hide-temp">Đã ghi lại, ẩn đi</button>
      </section>` : ""}
    ${canManage ? `<section class="pn" aria-label="Tạo tài khoản">
      <h2><span>Tạo tài khoản</span>
        <button type="button" class="btn sm" data-action="admin-toggle-create">${a.createOpen ? "Đóng" : "+ Tạo tài khoản"}</button></h2>
      ${a.createOpen ? `<form class="fm" data-form="admin-create-user">
        <div class="fm-grid-3">
          <label class="fm-col"><span>Tên đăng nhập * (chữ thường không dấu)</span>
            <input name="username" required pattern="[a-z0-9._]{3,50}" placeholder="vd: cv.thuy" /></label>
          <label class="fm-col"><span>Họ tên *</span><input name="full_name" required maxlength="100" /></label>
          <label class="fm-col"><span>Chức danh</span><input name="position_title" maxlength="150" /></label>
          <label class="fm-col"><span>Email</span><input name="email" type="email" maxlength="150" /></label>
          <label class="fm-col"><span>Điện thoại</span><input name="phone" maxlength="20" /></label>
        </div>
        <fieldset class="fm-col"><legend>Vai trò * (vai trò đầu tiên được chọn là mặc định)</legend>
          <div class="chk-grid">${grantable.map((r) => `<label><input type="checkbox" name="role_ids" value="${r.role_id}" /> ${esc(r.name)}</label>`).join("")}</div>
        </fieldset>
        <fieldset class="fm-col"><legend>Lĩnh vực phụ trách (chỉ dùng cho Phó Trưởng phòng)</legend>
          <div class="chk-grid">${(a.fields || []).map((f) => `<label><input type="checkbox" name="leader_field_ids" value="${f.field_id}" /> ${esc(f.name)}</label>`).join("")}</div>
        </fieldset>
        <div><button type="submit" class="btn p" ${store.docBusy ? "disabled" : ""}>Tạo và cấp mật khẩu tạm</button></div>
      </form>` : ""}
    </section>` : ""}
    <section class="pn" aria-label="Danh sách tài khoản">
      <h2><span>Danh sách tài khoản (${(a.users || []).length})</span></h2>
      <div class="table-wrap"><table class="reg-table">
        <thead><tr><th>Tên đăng nhập</th><th>Họ tên</th><th>Vai trò</th><th>Trạng thái</th><th>Đăng nhập gần nhất</th><th>Việc đang mở</th>${canManage ? "<th>Thao tác</th>" : ""}</tr></thead>
        <tbody>${(a.users || []).map((u) => {
          const manageable = canManage && u.user_id !== store.user.id && u.top_rank > myRank;
          return `<tr>
            <td>${esc(u.username)}${u.is_demo_account ? ' <span class="tag">mẫu</span>' : ""}</td>
            <td>${esc(u.full_name)}<div class="mu">${esc(u.position_title || "")}</div></td>
            <td>${u.roles.map((r) => `${esc(r.name)}${r.is_default ? " ★" : ""}`).join("<br>")}
              ${u.leader_fields.length ? `<div class="mu">Phụ trách: ${u.leader_fields.map((f) => esc(f.name)).join(", ")}</div>` : ""}</td>
            <td>${u.is_active ? pill("Hoạt động", "gr") : pill("Đã khóa", "rd")}
              ${u.must_change_password ? `<div>${pill("Mật khẩu tạm", "am")}</div>` : ""}</td>
            <td>${u.last_login_at ? formatDateTime(u.last_login_at) : "—"}</td>
            <td>${Number(u.open_tasks || 0)}</td>
            ${canManage ? `<td>${manageable ? `<div class="btn-row-wrap">
                <button type="button" class="btn sm" data-action="admin-reset-password" data-id="${u.user_id}" data-username="${esc(u.username)}">Cấp lại MK</button>
                <button type="button" class="btn sm ${u.is_active ? "btn-danger" : ""}" data-action="admin-toggle-active"
                  data-id="${u.user_id}" data-active="${u.is_active ? "1" : "0"}" data-open="${Number(u.open_tasks || 0)}">${u.is_active ? "Khóa" : "Mở khóa"}</button>
              </div>` : '<span class="mu">—</span>'}</td>` : ""}
          </tr>`;
        }).join("")}</tbody>
      </table></div>
    </section>`;
}

function auditTab() {
  const au = store.admin.audit;
  const f = au.filters;
  const actions = au.actions?.length ? au.actions : Object.keys(ACTION_LABELS);
  const meta = au.meta || { page: 1, total_pages: 1, total: 0 };
  return `<section class="pn" aria-label="Nhật ký thao tác">
    <h2><span>Nhật ký thao tác</span><span class="mu">Chỉ được thêm, không sửa / xóa được</span></h2>
    <form class="fm" data-form="admin-audit-filter">
      <div class="fm-grid-3">
        <label class="fm-col"><span>Từ ngày</span><input type="date" name="from_date" value="${esc(f.from_date || "")}" /></label>
        <label class="fm-col"><span>Đến ngày</span><input type="date" name="to_date" value="${esc(f.to_date || "")}" /></label>
        <label class="fm-col"><span>Hành động</span><select name="action"><option value="">Tất cả</option>
          ${actions.map((x) => `<option value="${x}" ${f.action === x ? "selected" : ""}>${esc(ACTION_LABELS[x] || x)}</option>`).join("")}</select></label>
        <label class="fm-col"><span>Đối tượng</span><select name="entity_type"><option value="">Tất cả</option>
          ${["TASK", "DOCUMENT", "USER", "MEETING", "APPROVAL"].map((x) => `<option ${f.entity_type === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>
        <label class="fm-col"><span>Mã đối tượng</span><input type="number" min="1" name="entity_id" value="${esc(f.entity_id || "")}" /></label>
        <label class="fm-col"><span>Từ khóa (người làm, nội dung)</span><input name="keyword" value="${esc(f.keyword || "")}" /></label>
      </div>
      <div class="btn-row-wrap"><button type="submit" class="btn p">Lọc</button>
        <button type="button" class="btn" data-action="admin-audit-reset">Bỏ lọc</button>
        <span class="mu">${meta.total} dòng</span></div>
    </form>
    ${au.loading ? '<div class="empty">Đang tải...</div>' : `<div class="table-wrap"><table class="reg-table">
      <thead><tr><th>Thời gian</th><th>Người làm</th><th>Hành động</th><th>Đối tượng</th><th>Chi tiết</th><th>IP</th></tr></thead>
      <tbody>${(au.items || []).map((x) => `<tr>
        <td>${formatDateTime(x.created_at)}</td>
        <td>${esc(x.actor_name || "(không xác định)")}<div class="mu">${esc(x.actor_role || "")}</div></td>
        <td>${pill(ACTION_LABELS[x.action] || x.action, x.action === "ACCESS_DENIED" || x.action === "LOGIN_FAILED" ? "rd" : "")}</td>
        <td>${x.entity_type ? `${esc(x.entity_type)} #${x.entity_id ?? ""}` : "—"}</td>
        <td class="audit-detail">${x.detail ? esc(typeof x.detail === "string" ? x.detail : JSON.stringify(x.detail)) : ""}</td>
        <td class="mu">${esc(x.ip_address || "")}</td>
      </tr>`).join("") || '<tr><td colspan="6"><div class="empty">Không có dòng nào.</div></td></tr>'}</tbody>
    </table></div>
    <div class="btn-row-wrap">
      <button type="button" class="btn sm" data-action="admin-audit-page" data-page="${meta.page - 1}" ${meta.page <= 1 ? "disabled" : ""}>‹ Trước</button>
      <span class="mu">Trang ${meta.page} / ${meta.total_pages}</span>
      <button type="button" class="btn sm" data-action="admin-audit-page" data-page="${meta.page + 1}" ${meta.page >= meta.total_pages ? "disabled" : ""}>Sau ›</button>
    </div>`}
  </section>`;
}

function demoTab() {
  const d = store.admin.demo;
  return `<section class="pn" aria-label="Khôi phục dữ liệu mẫu">
    <h2><span>Khôi phục dữ liệu mẫu</span></h2>
    ${!d ? '<div class="empty">Đang tải...</div>' : !d.available
      ? '<div class="err">Chưa có bản chụp dữ liệu mẫu. Quản trị CSDL cần chạy <code>18_demo_snapshot.sql</code>.</div>'
      : `<dl class="kv">
          <dt>Bản chụp lúc</dt><dd>${formatDateTime(d.captured_at)} (${d.days_since_capture} ngày trước)</dd>
          <dt>Số bảng</dt><dd>${d.table_count}</dd>
          <dt>Chế độ trình diễn</dt><dd>${d.demo_mode ? pill("Đang bật", "gr") : pill("Đang tắt", "rd")}</dd>
        </dl>
        <p>Đưa toàn bộ văn bản, nhiệm vụ, lịch họp, thông báo, nhật ký và tài khoản về <strong>đầu kịch bản demo</strong>.
          Ngày tháng được dời theo hôm nay nên các việc quá hạn / sắp hạn giữ nguyên như lúc dựng dữ liệu.</p>
        <p class="err-text">Mọi người (kể cả bạn) sẽ bị đăng xuất. Dữ liệu nhập thêm sau bản chụp sẽ mất.</p>
        <button type="button" class="btn btn-danger" data-action="admin-demo-reset" ${store.docBusy || !d.demo_mode ? "disabled" : ""}>
          Khôi phục dữ liệu mẫu</button>`}
  </section>`;
}

export function renderAdminPage() {
  const a = store.admin;
  if (!canViewAdmin()) return '<div class="empty">Vai trò hiện tại không có quyền quản trị.</div>';
  return `<div>
    ${tabs()}
    ${store.error ? `<div class="err" role="alert">${esc(store.error)}</div>` : ""}
    ${a.error ? `<div class="err" role="alert">${esc(a.error)}</div>` : ""}
    ${a.loading ? '<div class="pn"><div class="empty">Đang tải...</div></div>'
      : a.tab === "audit" ? auditTab() : a.tab === "demo" ? demoTab() : usersTab()}
  </div>`;
}
