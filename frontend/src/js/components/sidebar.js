import emblemUrl from "../../assets/img/emblem-vhxh.svg";
import { getWaitingDocuments } from "../services/docMockService.js";
import { canApproveDocuments, isLeader, store } from "../state/store.js";
import { esc } from "../utils/dom.js";

function navItem(viewKey, label, badgeHtml = "") {
  const active = store.view === viewKey ? "on" : "";
  return `<button type="button" class="nv ${active}" data-action="nav" data-view="${viewKey}">
    <span>${esc(label)}</span>${badgeHtml}
  </button>`;
}

function futureSprintItem(label, sprintNumber) {
  return `<button type="button" class="nv dim" data-action="sprint-info" data-label="${esc(label)}" data-sprint="${sprintNumber}">
    <span>${esc(label)}</span><span class="tag">S${sprintNumber}</span>
  </button>`;
}

export function renderSidebar() {
  const waitingCount = getWaitingDocuments(store.user.id).length;
  const leader = isLeader();
  const canAppr = canApproveDocuments();

  return `<aside aria-label="Điều hướng chính">
    <div class="brand">
      <img src="${emblemUrl}" alt="Biểu trưng Phòng quản lý hành chính Xã" />
      <div class="brand-text">
        <strong>Phòng Hành chính Xã</strong>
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

    <div class="grp">Điều hành</div>
    ${futureSprintItem("Theo dõi nhiệm vụ", 3)}
    ${leader ? futureSprintItem("Tổng hợp giao ban", 3) : ""}
    ${futureSprintItem("Lịch họp lãnh đạo", 3)}
  </aside>`;
}
