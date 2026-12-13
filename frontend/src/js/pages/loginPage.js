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

    <details class="lg-quick-login">
      <summary>
        <span>Đăng nhập nhanh 9 vai trò</span>
        <span class="lg-demo-tag">CHẾ ĐỘ TRÌNH DIỄN</span>
      </summary>
      <p class="lg-quick-note">Chọn một vai trò để đăng nhập bằng tài khoản demo tương ứng.</p>
      <div class="lg-role-grid">
        ${[
          ["pct.vhxh", "Nguyễn Văn An", "Phó Chủ tịch UBND phụ trách VH – XH"],
          ["tp.vhxh", "Trần Thị Bình", "Trưởng phòng Văn hóa – Xã hội"],
          ["ptp.vhxh", "Lê Văn Cường", "Phó Trưởng phòng Văn hóa – Xã hội"],
          ["cv.noivu", "Phạm Thị Dung", "Chuyên viên Nội vụ"],
          ["cv.yte", "Hoàng Minh Đức", "Chuyên viên Y tế"],
          ["cv.giaoduc", "Vũ Thu Hà", "Chuyên viên Giáo dục"],
          ["cv.vhxh", "Đỗ Quang Hùng", "Chuyên viên Văn hóa – Xã hội"],
          ["cv.khcn", "Bùi Ngọc Lan", "Chuyên viên Khoa học & Công nghệ"],
          ["cv.dttg", "Ngô Đức Minh", "Chuyên viên Dân tộc – Tôn giáo"],
        ].map(([username, name, role]) => `
          <button type="button" class="lg-role-option" data-action="quick-login" data-username="${username}" ${store.authBusy ? "disabled" : ""}>
            <strong>${name}</strong>
            <span>${role}</span>
            <small>${username}</small>
          </button>
        `).join("")}
      </div>
      <p class="lg-quick-password">Mật khẩu dùng chung: <code>Demo@123</code></p>
    </details>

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
