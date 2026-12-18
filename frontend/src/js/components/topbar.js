import { VIEW_TITLES } from "../config/constants.js";
import { store } from "../state/store.js";
import { formatDate } from "../utils/date.js";
import { esc } from "../utils/dom.js";

export function renderTopbar() {
  const unread = Number(store.unreadNotifications || 0);
  const roles = store.availableRoles || [];
  const pageTitle =
    store.view === "tasks" && store.params.title
      ? store.params.title
      : VIEW_TITLES[store.view] || "Hệ thống quản lý";

  const activeDeleg = store.activeDelegations?.[0];

  return `<header class="top">
    <h1>
      ${
        store.backStack
          ? '<button type="button" class="btn sm" data-action="go-back" aria-label="Quay lại">‹ Quay lại</button>'
          : ""
      }
      <span>${esc(pageTitle)}</span>
    </h1>

    <button type="button" class="btn" data-action="nav" data-view="today" aria-label="Thông báo chưa đọc">
      Thông báo ${unread ? `<span class="bd">${unread}</span>` : ""}
    </button>

    <button type="button" class="btn" data-action="toggle-role-pop" aria-expanded="${store.rolePopoverOpen}">
      <span class="mu">${esc(store.user.full_name)} ·</span>
      <span>${esc(store.activeRole.name)} ▾</span>
    </button>

    <button type="button" class="btn" data-action="nav" data-view="account" title="Đổi mật khẩu">Tài khoản</button>
    <button type="button" class="btn" data-action="logout">Đăng xuất</button>

    ${
      store.rolePopoverOpen
        ? `<div class="pop" role="dialog" aria-label="Chuyển đổi vai trò">
            <div class="pop-head">Vai trò được cấp cho tài khoản</div>
            ${store.error ? `<div class="err" role="alert">${esc(store.error)}</div>` : ""}
            ${roles
              .map(
                (r) => `<button type="button" data-action="switch-role" data-role-id="${r.role_id}" ${store.authBusy ? "disabled" : ""}>
                  <span>${r.role_id === store.activeRole.role_id ? "✓ " : ""}${esc(r.name)}</span>
                  ${r.field_name ? `<span class="tag">${esc(r.field_name)}</span>` : ""}
                </button>`,
              )
              .join("")}
            ${
              roles.length < 2
                ? '<div class="pop-note">Tài khoản này chỉ được cấp một vai trò.</div>'
                : ""
            }
            ${
              activeDeleg
                ? `<div class="pop-deleg">
                    <strong>Đang nhận ủy quyền:</strong>
                    ${activeDeleg.can_sign ? "Ký duyệt văn bản" : ""}${
                      activeDeleg.can_sign && activeDeleg.can_approve_extension ? ", " : ""
                    }${activeDeleg.can_approve_extension ? "Duyệt gia hạn" : ""}
                    (đến ${formatDate(activeDeleg.valid_to)}).
                  </div>`
                : ""
            }
          </div>`
        : ""
    }
  </header>`;
}
