import emblemUrl from "../../assets/img/emblem-vhxh.svg";
import { canApproveDocuments, hasPermission, store } from "../state/store.js";
import { esc } from "../utils/dom.js";

function navItem(viewKey, label, badgeHtml = "") {
  const active = store.view === viewKey ? "on" : "";
  return `<button type="button" class="nv ${active}" data-action="nav" data-view="${viewKey}">
    <span>${esc(label)}</span>${badgeHtml}
  </button>`;
}

export function renderSidebar() {
  const waitingCount = Number(store.waitingTotal || 0);
  const canAppr = canApproveDocuments();
  const canBriefing = hasPermission("F21_BRIEFING_REPORT", ["X", "S"]);
  const canAdmin = hasPermission("F26_ACCOUNT_ADMIN", "X") || hasPermission("F25_AUDIT_LOG", "X");

  return `<aside aria-label="Điều hướng chính">
    <div class="brand">
      <img src="${emblemUrl}" alt="Biểu trưng Phòng Văn hóa – Xã hội" />
      <div class="brand-text">
        <strong>Phòng Văn hóa – Xã hội</strong>
        <span>Hệ thống điều hành nội bộ</span>
      </div>
    </div>

    <div class="grp">Công việc</div>
    ${navItem("today", "Hôm nay")}
    ${navItem("mine", "Việc của tôi")}
    ${navItem("docs", "Hồ sơ chờ xử lý", waitingCount ? `<span class="bd">${waitingCount}</span>` : "")}
    ${
      canAppr
        ? navItem(
            "appr",
            "Hồ sơ chờ ký",
            store.roleCode === "PTP" ? '<span class="tag">Ủy quyền</span>' : "",
          )
        : ""
    }
    ${navItem("extensions", "Đề xuất gia hạn")}

    <div class="grp">Văn bản</div>
    ${navItem("incoming", "Văn bản đến")}
    ${navItem("registry", "Sổ và tra cứu văn bản")}
    ${navItem("outgoing", "Văn bản đi và soạn thảo")}
    ${navItem("drafting", "Soạn thảo theo mẫu NĐ 30")}

    <div class="grp">Điều hành</div>
    ${navItem("tracking", "Theo dõi nhiệm vụ")}
    ${canBriefing ? navItem("briefing", "Tổng hợp giao ban") : ""}
    ${navItem("meetings", "Lịch họp lãnh đạo")}

    <div class="grp">Hệ thống</div>
    ${canAdmin ? navItem("admin", "Quản trị hệ thống") : ""}
    ${navItem("account", "Tài khoản của tôi", store.user?.must_change_password ? '<span class="bd">!</span>' : "")}
  </aside>`;
}
