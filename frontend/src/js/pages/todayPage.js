import {
  canApproveDocuments,
  canApproveExtensions,
  isLeader,
  store,
} from "../state/store.js";
import { getTodayMidnight, hoursSinceDb, timeAgo } from "../utils/date.js";
import { esc, pill } from "../utils/dom.js";
import { renderWaitingDocRow } from "./docsPage.js";

// 3.4 – Hiển thị câu trả lời Hỏi tình hình: câu trả lời, phạm vi, bộ lọc, thời điểm dữ liệu, danh sách bấm được
function renderQuickAskAnswer() {
  const qa = store.quickAsk || {};
  if (qa.loading) return '<span class="mu">Đang tra cứu dữ liệu...</span>';
  if (qa.error) return `<span class="err-text">${esc(qa.error)}</span>`;
  const r = qa.result;
  if (!r) return "";
  const asOf = r.as_of ? new Date(r.as_of).toISOString().replace("T", " ").slice(0, 16) : "";
  return `<div class="qa-result">
    <p><strong>${esc(r.answer)}</strong></p>
    <p class="mu qa-meta">Phạm vi: ${esc(r.scope)}${r.filters ? ` · Bộ lọc: ${esc(r.filters)}` : ""}${asOf ? ` · Dữ liệu lúc ${esc(asOf)}` : ""}</p>
    ${(r.items || [])
      .map(
        (i) => `<button type="button" class="row" data-action="quick-ask-open" data-type="${esc(i.type)}" data-id="${Number(i.id)}">
          <b>${esc(i.title)}</b><span></span><span class="mu" style="grid-column:1/-1">${esc(i.detail || "")}</span></button>`,
      )
      .join("")}
    ${
      r.examples?.length
        ? `<div class="chips">${r.examples
            .map((q) => `<button type="button" data-action="quick-ask-chip" data-question="${esc(q)}">${esc(q)}</button>`)
            .join("")}</div>`
        : ""
    }
    ${
      r.link
        ? `<button type="button" class="btn sm" data-action="quick-ask-link" data-view="${esc(r.link.view)}"
            ${r.link.deadline ? `data-deadline="${esc(r.link.deadline)}"` : ""} ${r.link.k ? `data-k="${esc(r.link.k)}"` : ""}>Xem đầy đủ</button>`
        : ""
    }
  </div>`;
}

function buildSummaryCards() {
  const leader = isLeader();
  const canAppr = canApproveDocuments();
  const canExt = canApproveExtensions();
  const apiCards = store.todayCards || {};

  const activeSummary = (leader ? store.scopeSummary : store.mineSummary) || {
    overdue: 0,
    due_soon: 0,
  };
  const mineSummary = store.mineSummary || {
    total: 0,
    done: 0,
    cancelled: 0,
  };
  const myActiveTasks = Math.max(
    0,
    Number(mineSummary.total || 0) -
      Number(mineSummary.done || 0) -
      Number(mineSummary.cancelled || 0),
  );

  const cards = [];

  if (canAppr) {
    const apprCount = Number(apiCards.pending_sign || 0);
    cards.push({
      label: "Hồ sơ chờ ký",
      value: apprCount,
      variant: "",
      action: "nav",
      view: "appr",
    });
  }

  cards.push(
    {
      label: "Việc quá hạn",
      value: Number(activeSummary.overdue || 0),
      variant: "rd",
      action: "nav-tasks-filter",
      dl: "OVERDUE",
      all: leader ? "1" : "0",
      title: "Việc quá hạn",
    },
    {
      label: "Việc sắp hạn",
      value: Number(activeSummary.due_soon || 0),
      variant: "am",
      action: "nav-tasks-filter",
      dl: "DUE_SOON",
      all: leader ? "1" : "0",
      title: "Việc sắp hạn",
    },
  );

  if (leader) {
    cards.push({
      label: "Văn bản cần chỉ đạo",
      value: Number(apiCards.need_direction_docs ?? store.directionTotal ?? 0),
      variant: "",
      action: "nav-docs-dir",
    });
  }

  cards.push({
    label: "Hồ sơ chờ tôi",
    value: Number(store.waitingTotal || apiCards.waiting_me || 0),
    variant: "",
    action: "nav",
    view: "docs",
  });

  if (leader) {
    const pendingExtCount = canExt ? Number(apiCards.pending_extensions || 0) : 0;
    cards.push({
      label: "Đề xuất gia hạn chờ duyệt",
      value: pendingExtCount,
      variant: "",
      action: "nav",
      view: "extensions",
    });
  }

  cards.push({
    label: "Việc đang giao cho tôi",
    value: myActiveTasks,
    variant: "",
    action: "nav",
    view: "mine",
  });

  return cards;
}

export function renderTodayPage() {
  const leader = isLeader();
  const allNotes = store.notifications || [];
  const unreadCount = store.unreadNotifications || 0;
  const shownNotes = store.showAllNotes ? allNotes : allNotes.slice(0, 5);
  const waitingDocs = (store.waitingDocs || []).slice(0, 4);

  const dueSoonThreshold =
    store.mineSummary?.due_soon_working_days ??
    store.scopeSummary?.due_soon_working_days ??
    2;

  const quickPrompts = leader
    ? [
        "Việc nào đang quá hạn?",
        "Hồ sơ nào đang chờ ký?",
        "Tiến độ từng lĩnh vực hôm nay?",
      ]
    : [
        "Việc nào của tôi sắp đến hạn?",
        "Hồ sơ nào đang chờ tôi xử lý?",
        "Tôi còn bao nhiêu việc quá hạn?",
      ];

  const todayStr = getTodayMidnight().toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "numeric",
    month: "numeric",
    year: "numeric",
  });

  const cards = buildSummaryCards();

  return `<p class="today-sub">
    ${esc(todayStr)} · Số liệu ${leader ? "toàn phòng" : "của riêng bạn"} · Ngưỡng sắp hạn: ≤ ${dueSoonThreshold} ngày làm việc
  </p>

  <div class="band">
    ${cards
      .map(
        (c) => `<button
          type="button"
          class="cell ${c.variant}"
          data-action="${c.action}"
          ${c.view ? `data-view="${c.view}"` : ""}
          ${c.dl ? `data-dl="${c.dl}"` : ""}
          ${c.all ? `data-all="${c.all}"` : ""}
          ${c.title ? `data-title="${esc(c.title)}"` : ""}
          ${c.sprintLabel ? `data-label="${esc(c.sprintLabel)}" data-sprint="${c.sprintNum}"` : ""}
        >
          <strong>${c.value}</strong>
          <span>${esc(c.label)}</span>
        </button>`,
      )
      .join("")}
  </div>

  <div class="cols">
    <div>
      <section class="pn" aria-label="Hồ sơ chờ tôi">
        <h2>
          <span>Hồ sơ chờ tôi</span>
          <button type="button" class="btn sm" data-action="nav" data-view="docs">Xem tất cả</button>
        </h2>
        ${
          waitingDocs.length
            ? waitingDocs.map(renderWaitingDocRow).join("")
            : '<div class="empty">Không có hồ sơ nào đang chờ bạn xử lý.</div>'
        }
      </section>

      <section class="pn" style="margin-top:18px" aria-label="Hỏi tình hình">
        <h2><span>Hỏi tình hình</span></h2>
        <div class="ask">
          <input
            type="text"
            id="quick-ask-input"
            placeholder="Nhập câu hỏi về việc quá hạn, hồ sơ, tiến độ…"
          />
          <button type="button" class="btn p" data-action="quick-ask">Gửi</button>
        </div>
        <div class="chips">
          ${quickPrompts
            .map(
              (q) =>
                `<button type="button" data-action="quick-ask-chip" data-question="${esc(q)}">${esc(q)}</button>`,
            )
            .join("")}
        </div>
        <div class="ask-answer" id="quick-ask-answer" aria-live="polite">${renderQuickAskAnswer()}</div>
      </section>
    </div>

    <section class="pn" aria-label="Thông báo">
      <h2>
        <span class="pn-title-group">
          <span>Thông báo</span>
          ${unreadCount ? pill(`${unreadCount} chưa đọc`) : ""}
        </span>
        <button type="button" class="btn sm" data-action="read-all-notes" ${unreadCount ? "" : "disabled"}>
          Đánh dấu đã đọc
        </button>
      </h2>
      ${
        shownNotes.length
          ? shownNotes
              .map(
                (n) => `<button type="button" class="row" data-action="read-note"
                    data-uid="${esc(n.notification_id)}"
                    data-entity-type="${esc(n.entity_type || "")}"
                    data-entity-id="${Number(n.entity_id) || ""}">
                  <span style="${n.is_read ? "" : "font-weight:700"}">
                    ${n.is_read ? "" : '<i class="dot"></i>'}${esc(n.title)}
                  </span>
                  <span class="mu">${timeAgo(hoursSinceDb(n.created_at))}</span>
                  <span class="mu" style="grid-column:1/-1">${esc(n.message)}</span>
                </button>`,
              )
              .join("")
          : '<div class="empty">Chưa có thông báo nào.</div>'
      }
      ${
        allNotes.length > 5
          ? `<button type="button" class="row" data-action="toggle-all-notes">
              <span class="mu">${
                store.showAllNotes
                  ? "Thu gọn danh sách thông báo"
                  : `Xem thêm ${allNotes.length - 5} thông báo`
              }</span>
            </button>`
          : ""
      }
    </section>
  </div>`;
}
