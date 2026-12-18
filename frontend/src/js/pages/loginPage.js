import emblemUrl from "../../assets/img/emblem-vhxh.svg";
import { store } from "../state/store.js";
import { esc } from "../utils/dom.js";

/** Chế độ trình diễn: bảng chọn nhanh tài khoản mẫu (chỉ hiện khi DEMO_MODE=1). */
function renderDemoPanel() {
  const demo = store.demo;
  if (!demo.enabled || !demo.accounts.length) return "";
  // mỗi tài khoản một thẻ, theo vai trò mặc định; vai trò kiêm nhiệm đổi sau khi vào hệ thống
  const seen = new Set();
  const cards = demo.accounts.filter((a) => {
    if (!a.is_default || seen.has(a.user_id)) return false;
    seen.add(a.user_id);
    return true;
  });
  return `<section class="demo-panel" aria-label="Chọn nhanh vai trò mẫu">
    <h2>Chọn nhanh vai trò mẫu <span class="demo-tag">Chế độ trình diễn</span></h2>
    <p class="demo-intro">
      Dùng khi trình diễn: bấm vào một người để vào hệ thống với vai trò đó, không cần mật khẩu.
      Danh sách xếp theo cấp, lãnh đạo trước; tài khoản khác đăng nhập bằng tên đăng nhập và mật khẩu ở bên trái.
    </p>
    <div class="demo-grid">
      ${cards
        .map(
          (a, i) => `<button type="button" class="demo-card" data-action="demo-login"
              data-user-id="${a.user_id}" data-role-id="${a.role_id}" ${store.authBusy ? "disabled" : ""}
              title="Tên đăng nhập: ${esc(a.username)}">
            <span class="demo-no">${i + 1}</span>
            <span class="demo-who">
              <strong>${esc(a.full_name)}</strong>
              <span>${esc(a.role_name)}</span>
            </span>
          </button>`,
        )
        .join("")}
    </div>
    <p class="demo-note">Mật khẩu chung của tài khoản mẫu: <code>Demo@123</code>. Tắt chế độ này khi dùng thật (<code>DEMO_MODE=0</code> trong <code>.env</code>).</p>
  </section>`;
}

export function renderLoginPage() {
  const healthClass =
    store.health.state === "ok"
      ? "ok"
      : store.health.state === "error"
        ? "err-state"
        : "";

  return `<div class="lg-layout ${store.demo.enabled && store.demo.accounts.length ? "has-demo" : ""}">
  <div class="lg-card">
    <div class="lg-header">
      <img class="lg-emblem" src="${emblemUrl}" alt="Biểu trưng Phòng Văn hóa – Xã hội" />
      <p class="lg-eyebrow">UBND xã · Phòng Văn hóa – Xã hội</p>
      <h1>Hệ thống Quản lý Điều hành</h1>
      <p>Đăng nhập bằng tài khoản cán bộ được cấp để theo dõi công việc, hồ sơ văn bản và thông báo.</p>
    </div>

    <form class="lg-form" data-form="login" novalidate>
      <label class="lg-field" for="login-username">
        <span>Tên đăng nhập</span>
        <input
          type="text"
          id="login-username"
          name="username"
          autocomplete="username"
          placeholder="Nhập tên đăng nhập"
          required
        />
      </label>

      <label class="lg-field" for="login-password">
        <span>Mật khẩu</span>
        <div class="lg-pw-wrap">
          <input
            type="${store.showPassword ? "text" : "password"}"
            id="login-password"
            name="password"
            autocomplete="current-password"
            placeholder="Nhập mật khẩu"
            required
          />
          <button
            type="button"
            class="lg-pw-toggle"
            data-action="toggle-password"
            aria-label="${store.showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}"
          >
            ${store.showPassword ? "Ẩn" : "Hiện"}
          </button>
        </div>
      </label>

      ${store.error ? `<div class="err" role="alert">${esc(store.error)}</div>` : ""}

      <button type="submit" class="btn p lg-submit" ${store.authBusy ? "disabled" : ""}>
        ${store.authBusy ? "Đang xác thực..." : "Đăng nhập"}
      </button>
    </form>

    <div class="lg-footer">
      <span class="health-badge ${healthClass}" role="status" aria-live="polite">
        <i class="health-dot"></i>
        <span>${esc(store.health.message)}</span>
      </span>
      <button
        type="button"
        class="btn sm"
        data-action="check-health"
        ${store.health.state === "pending" ? "disabled" : ""}
      >
        Kiểm tra kết nối
      </button>
    </div>
  </div>
  ${renderDemoPanel()}
  </div>`;
}
