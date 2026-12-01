import emblemUrl from "../../assets/img/emblem-vhxh.svg";
import { store } from "../state/store.js";
import { esc } from "../utils/dom.js";

export function renderLoginPage() {
  const healthClass =
    store.health.state === "ok"
      ? "ok"
      : store.health.state === "error"
        ? "err-state"
        : "";

  return `<div class="lg-card">
    <div class="lg-header">
      <img class="lg-emblem" src="${emblemUrl}" alt="Biểu trưng Phòng quản lý hành chính Xã" />
      <p class="lg-eyebrow">UBND Xã · Phòng quản lý hành chính Xã</p>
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
  </div>`;
}
