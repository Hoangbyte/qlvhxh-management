import "../css/variable.css";
import "../css/style.css";
import "../css/layout/app-shell.css";
import "../css/layout/login.css";
import "../css/layout/today.css";
import "../css/layout/tasks.css";
import "../css/layout/documents.css";

import { renderSidebar } from "./components/sidebar.js";
import { renderTopbar } from "./components/topbar.js";
import { SESSION_STORAGE_KEY } from "./config/constants.js";
import { renderDocDetailPage } from "./pages/docDetailPage.js";
import { renderApprovalsPage, renderDocsPage } from "./pages/docsPage.js";
import { renderIncomingDocsPage } from "./pages/incomingDocsPage.js";
import { renderLoginPage } from "./pages/loginPage.js";
import { renderOutgoingDocsPage } from "./pages/outgoingDocsPage.js";
import { renderRegistryPage } from "./pages/registryPage.js";
import { renderTaskDetailPage } from "./pages/taskDetailPage.js";
import { renderTasksPage } from "./pages/tasksPage.js";
import { renderTodayPage } from "./pages/todayPage.js";
import { renderExtensionsPage } from "./pages/extensionsPage.js";
import { fetchApprovals, decideApproval, fetchExtensions, decideExtension } from "./services/workflowService.js";
import { setUnauthorizedHandler } from "./services/api.js";
import {
  fetchCurrentSession,
  loginWithCredentials,
  logoutSession,
  switchUserRole,
} from "./services/authService.js";
import {
  fetchDirectionDocuments,
  fetchNotifications,
  fetchTodayCards,
  fetchWaitingDocuments,
  markAllNotificationsRead,
  markNotificationRead,
} from "./services/notificationService.js";
import {
  checkBackendHealth,
  fetchTaskDetail,
  fetchTasks,
  patchTaskProgress,
} from "./services/taskService.js";
import {
  clearDocumentCaches,
  createOutgoingDraft,
  downloadAttachment,
  fetchDocumentBooks,
  fetchDocumentDetail,
  issueOutgoingDocument,
  loadDocumentLookups,
  receiveIncomingDocument,
  registerIncomingDocument,
  searchDocuments,
  submitOutgoingDocument,
  updateIncomingDocument,
  uploadAttachment,
} from "./services/documentService.js";
import { applySession, canApproveExtensions, clearSession, isLeader, store } from "./state/store.js";
import { $, toast } from "./utils/dom.js";

function renderApp() {
  const appEl = $("#app");
  if (!appEl) return;

  const isAuthenticated = Boolean(store.user && store.activeRole);
  document.body.classList.toggle("login-view", !isAuthenticated);

  if (!isAuthenticated) {
    appEl.innerHTML = renderLoginPage();
    return;
  }

  let viewHtml = "";
  switch (store.view) {
    case "today":
      viewHtml = renderTodayPage();
      break;
    case "mine":
    case "tasks":
      viewHtml = renderTasksPage();
      break;
    case "docs":
      viewHtml = renderDocsPage();
      break;
    case "appr":
      viewHtml = renderApprovalsPage();
      break;
    case "task":
      viewHtml = renderTaskDetailPage();
      break;
    case "doc":
      viewHtml = renderDocDetailPage();
      break;
    case "incoming":
      viewHtml = renderIncomingDocsPage();
      break;
    case "registry":
      viewHtml = renderRegistryPage();
      break;
    case "outgoing":
      viewHtml = renderOutgoingDocsPage();
      break;
    case "extensions":
      viewHtml = renderExtensionsPage();
      break;
    default:
      viewHtml = renderTodayPage();
  }

  appEl.innerHTML = `<div class="app">
    ${renderSidebar()}
    <main>
      ${renderTopbar()}
      ${viewHtml}
    </main>
  </div>`;
}

async function refreshHealthStatus() {
  store.health = {
    state: "pending",
    message: "Đang kiểm tra kết nối máy chủ...",
  };
  if (!store.user) renderApp();

  try {
    const data = await checkBackendHealth();
    if (data?.database === "connected") {
      store.health = {
        state: "ok",
        message: "Máy chủ & SQL Server đã kết nối",
      };
    } else {
      store.health = {
        state: "error",
        message: "Phản hồi kiểm tra kết nối không hợp lệ",
      };
    }
  } catch (error) {
    store.health = {
      state: "error",
      message: error.message || "Không thể kết nối tới backend",
    };
  }

  if (!store.user) renderApp();
}

/** Thông báo + hồ sơ chờ + số liệu Hôm nay từ API (dùng cho topbar, sidebar, trang Hôm nay). */
async function loadSidebarData() {
  if (!store.sessionId) return;
  const sid = store.sessionId;
  const leader = isLeader();
  const results = await Promise.allSettled([
    fetchNotifications({ pageSize: 20 }),
    fetchWaitingDocuments({ pageSize: 50 }),
    leader ? fetchDirectionDocuments({ pageSize: 50 }) : Promise.resolve({ items: [], total: 0 }),
    fetchTodayCards(),
  ]);
  if (sid !== store.sessionId) return;
  const [notes, waiting, direction, cards] = results;
  if (notes.status === "fulfilled") {
    store.notifications = notes.value.items;
    store.unreadNotifications = notes.value.unreadTotal;
  }
  if (waiting.status === "fulfilled") {
    store.waitingDocs = waiting.value.items;
    store.waitingTotal = waiting.value.total;
  }
  if (direction.status === "fulfilled") {
    store.directionDocs = direction.value.items;
    store.directionTotal = direction.value.total;
  }
  if (cards.status === "fulfilled") store.todayCards = cards.value;
  renderApp();
}

async function loadDashboardSummaries() {
  if (!store.sessionId) return;
  void loadSidebarData();
  try {
    const minePromise = fetchTasks({ scope: "mine", pageSize: 50 });
    const scopePromise = isLeader()
      ? fetchTasks({ scope: "all", pageSize: 50 })
      : null;

    const [mineRes, scopeRes] = await Promise.all([minePromise, scopePromise]);
    store.mineSummary = mineRes.summary;
    store.scopeSummary = scopeRes ? scopeRes.summary : mineRes.summary;
    if (store.view === "today") renderApp();
  } catch {
    // Lỗi kết nối đã được xử lý qua interceptor nếu 401
  }
}

async function loadTaskList(scopeName = "mine") {
  const reqId = ++store.taskRequestId;
  const sid = store.sessionId;
  store.taskLoading = true;
  store.taskError = "";
  renderApp();

  try {
    const res = await fetchTasks({ scope: scopeName, pageSize: 100 });
    if (reqId === store.taskRequestId && sid === store.sessionId) {
      store.taskItems = res.items;
      if (scopeName === "mine") {
        store.mineSummary = res.summary;
      } else {
        store.scopeSummary = res.summary;
      }
    }
  } catch (error) {
    if (reqId === store.taskRequestId && sid === store.sessionId) {
      store.taskError = error.message;
    }
  } finally {
    if (reqId === store.taskRequestId && sid === store.sessionId) {
      store.taskLoading = false;
      renderApp();
    }
  }
}

async function loadTaskDetail(taskId) {
  const reqId = ++store.detailRequestId;
  const sid = store.sessionId;
  store.taskDetail = null;
  store.detailLoading = true;
  store.taskError = "";
  store.conflictReload = false;
  renderApp();

  try {
    const detail = await fetchTaskDetail(taskId);
    if (reqId === store.detailRequestId && sid === store.sessionId) {
      store.taskDetail = detail;
    }
  } catch (error) {
    if (reqId === store.detailRequestId && sid === store.sessionId) {
      store.taskError = error.message;
    }
  } finally {
    if (reqId === store.detailRequestId && sid === store.sessionId) {
      store.detailLoading = false;
      renderApp();
    }
  }
}

async function loadDocumentItems() {
  const reqId = ++store.docRequestId;
  const sid = store.sessionId;
  store.documentsLoading = true;
  store.documentsError = "";
  renderApp();

  const query = { ...store.docFilters };
  if (store.view === "incoming") query.direction = "IN";
  if (store.view === "outgoing") query.direction = "OUT";
  if (store.view !== "registry") query.bookId = "";

  try {
    // Danh mục và sổ chỉ cần tải một lần cho các biểu mẫu / thẻ sổ.
    await Promise.all([
      loadDocumentLookups(),
      store.view === "registry" ? fetchDocumentBooks() : Promise.resolve(),
    ]);
    const result = await searchDocuments(query);
    if (reqId === store.docRequestId && sid === store.sessionId) {
      store.documentItems = result.items;
      store.documentsTotal = result.total;
    }
  } catch (error) {
    if (reqId === store.docRequestId && sid === store.sessionId) {
      store.documentItems = [];
      store.documentsTotal = 0;
      store.documentsError = error.message || "Không tải được danh sách văn bản.";
    }
  } finally {
    if (reqId === store.docRequestId && sid === store.sessionId) {
      store.documentsLoading = false;
      renderApp();
    }
  }
}

async function loadDocDetail(documentId) {
  const reqId = ++store.docRequestId;
  const sid = store.sessionId;
  store.docDetail = null;
  store.docDetailLoading = true;
  store.docDetailError = "";
  store.docEditOpen = false;
  renderApp();
  try {
    const detail = await fetchDocumentDetail(documentId);
    if (reqId === store.docRequestId && sid === store.sessionId) store.docDetail = detail;
  } catch (error) {
    if (reqId === store.docRequestId && sid === store.sessionId) {
      store.docDetailError =
        error.status === 404
          ? "Không tìm thấy văn bản hoặc bạn không có quyền xem văn bản này."
          : error.message || "Không tải được chi tiết văn bản.";
    }
  } finally {
    if (reqId === store.docRequestId && sid === store.sessionId) {
      store.docDetailLoading = false;
      renderApp();
    }
  }
}

/** Sau một thao tác ghi: tải lại đúng màn hình đang mở và số liệu thanh bên. */
async function refreshAfterDocChange() {
  if (store.view === "doc" && store.params.id) {
    await loadDocDetail(store.params.id);
  } else if (["incoming", "registry", "outgoing"].includes(store.view)) {
    await loadDocumentItems();
  }
  void loadSidebarData();
}

/** Chạy một thao tác văn bản: khóa nút, báo lỗi từ API (409/403/400) lên màn hình. */
async function runDocAction(fn, successMessage) {
  if (store.docBusy) return;
  store.docBusy = true;
  store.error = "";
  renderApp();
  try {
    const result = await fn();
    store.docBusy = false;
    const message = typeof successMessage === "function" ? successMessage(result) : successMessage;
    if (message) toast(message);
    await refreshAfterDocChange();
    return result;
  } catch (error) {
    store.docBusy = false;
    store.error = error.message || "Thao tác không thành công.";
    renderApp();
    return undefined;
  }
}

function resetDocumentFilters() {
  store.docFilters = {
    direction: "",
    bookId: "",
    year: "",
    docTypeId: "",
    fieldId: "",
    urgency: "",
    status: "",
    fromDate: "",
    toDate: "",
    keyword: "",
  };
  void loadDocumentItems();
}

async function loadApprovals() {
  store.approvalLoading = true;
  store.approvalError = "";
  renderApp();
  try {
    const result = await fetchApprovals({ status: "PENDING", pageSize: 100 });
    store.approvalItems = result.items || [];
    store.approvalSummary = result.summary || null;
  } catch (error) {
    store.approvalError = error.message || "Không tải được danh sách trình ký.";
  } finally {
    store.approvalLoading = false;
    if (store.view === "appr") renderApp();
  }
}

async function loadExtensions() {
  store.extensionLoading = true;
  store.extensionError = "";
  renderApp();
  try {
    const result = await fetchExtensions({
      scope: canApproveExtensions() ? "queue" : "mine",
      status: "ALL",
      pageSize: 100,
    });
    store.extensionItems = result.items || [];
    store.extensionSummary = result.summary || null;
  } catch (error) {
    store.extensionError = error.message || "Không tải được danh sách đề xuất gia hạn.";
  } finally {
    store.extensionLoading = false;
    if (store.view === "extensions") renderApp();
  }
}

async function handleApprovalDecision(form) {
  const approvalId = Number(form.dataset.approvalId);
  const decision = form.dataset.decision || "APPROVE";
  const note = form.querySelector('[name="note"]')?.value.trim() || "";
  if (decision === "RETURN" && !note) {
    store.approvalError = "Vui lòng nhập lý do trả lại dự thảo.";
    renderApp();
    return;
  }
  try {
    await decideApproval(approvalId, {
      decision,
      note,
      rowVer: form.dataset.rowVer || null,
    });
    toast(decision === "APPROVE" ? "Đã phê duyệt văn bản." : "Đã trả lại dự thảo.");
    await loadApprovals();
  } catch (error) {
    store.approvalError = error.message || "Không thể cập nhật lượt trình ký.";
    renderApp();
  }
}

async function handleExtensionDecision(form) {
  const requestId = Number(form.dataset.requestId);
  const decision = form.dataset.decision || "APPROVE";
  const note = form.querySelector('[name="note"]')?.value.trim() || "";
  if (decision === "REJECT" && !note) {
    store.extensionError = "Vui lòng nhập lý do từ chối gia hạn.";
    renderApp();
    return;
  }
  try {
    await decideExtension(requestId, {
      decision,
      note,
      rowVer: form.dataset.rowVer || null,
    });
    toast(decision === "APPROVE" ? "Đã duyệt gia hạn." : "Đã từ chối đề xuất gia hạn.");
    await loadExtensions();
  } catch (error) {
    store.extensionError = error.message || "Không thể xử lý đề xuất gia hạn.";
    renderApp();
  }
}

function navigate(view, params = {}) {
  store.view = view;
  store.params = params;
  store.backStack = null;
  store.rolePopoverOpen = false;
  store.error = "";
  store.taskError = "";
  store.filters = {
    status: "",
    deadline: params.dl || "",
    fieldId: "",
    keyword: "",
  };
  renderApp();
  window.scrollTo(0, 0);

  if (view === "today") {
    void loadDashboardSummaries();
  } else if (view === "mine" || view === "tasks") {
    const scopeName = view === "tasks" && params.all ? "all" : "mine";
    void loadTaskList(scopeName);
  } else if (["incoming", "registry", "outgoing"].includes(view)) {
    store.incomingFormOpen = false;
    store.outgoingFormOpen = false;
    store.docFilters = { ...store.docFilters, direction: "", bookId: "", status: "", keyword: "" };
    void loadDocumentItems();
  } else if (view === "docs") {
    void loadSidebarData();
  } else if (view === "appr") {
    void loadApprovals();
  } else if (view === "extensions") {
    void loadExtensions();
  }
}

function openDetail(view, params) {
  store.backStack = {
    view: store.view,
    params: { ...store.params },
    filters: { ...store.filters },
  };
  store.view = view;
  store.params = params;
  store.rolePopoverOpen = false;
  store.error = "";
  store.taskError = "";
  renderApp();
  window.scrollTo(0, 0);

  if (view === "task") {
    void loadTaskDetail(params.id);
  } else if (view === "doc") {
    void loadDocDetail(params.id);
  }
}

function goBack() {
  if (!store.backStack) {
    navigate("today");
    return;
  }
  const prev = store.backStack;
  store.view = prev.view;
  store.params = prev.params;
  store.filters = prev.filters || { status: "", deadline: "", fieldId: "", keyword: "" };
  store.backStack = null;
  store.error = "";
  renderApp();

  if (store.view === "today") {
    void loadDashboardSummaries();
  } else if (store.view === "mine" || store.view === "tasks") {
    const scopeName = store.view === "tasks" && store.params.all ? "all" : "mine";
    void loadTaskList(scopeName);
  } else if (store.view === "appr") {
    void loadApprovals();
  } else if (store.view === "extensions") {
    void loadExtensions();
  } else if (["incoming", "registry", "outgoing"].includes(store.view)) {
    void loadDocumentItems();
  } else if (store.view === "docs") {
    void loadSidebarData();
  }
}

async function handleLoginSubmit(form) {
  const username = $("#login-username", form)?.value.trim() || "";
  const password = $("#login-password", form)?.value || "";

  if (!username || !password) {
    store.error = "Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.";
    renderApp();
    return;
  }

  store.authBusy = true;
  store.error = "";
  renderApp();

  try {
    const sessionData = await loginWithCredentials({ username, password });
    applySession(sessionData);
    store.showPassword = false;
    navigate("today");
  } catch (error) {
    store.error = error.message;
    renderApp();
  } finally {
    store.authBusy = false;
    if (!store.user) renderApp();
  }
}

async function handleSwitchRole(roleId) {
  store.authBusy = true;
  store.error = "";
  renderApp();

  try {
    const sessionData = await switchUserRole(roleId);
    applySession(sessionData);
    clearDocumentCaches();
    store.rolePopoverOpen = false;
    navigate("today");
    toast(`Đã chuyển sang vai trò ${store.activeRole.name}`);
  } catch (error) {
    store.error = error.message;
    store.rolePopoverOpen = true;
    renderApp();
  } finally {
    store.authBusy = false;
  }
}

async function handleLogout() {
  let warning = "";
  try {
    await logoutSession();
  } catch (error) {
    warning = `Đã thoát khỏi giao diện (${error.message})`;
  }
  clearSession();
  clearDocumentCaches();
  store.view = "login";
  store.error = warning;
  renderApp();
  void refreshHealthStatus();
}

async function handleTaskUpdateSubmit(form) {
  const taskId = Number(form.dataset.id);
  const task = store.taskDetail;
  if (!task || task.id !== taskId) return;

  const newStatus = form.querySelector('input[name="st"]:checked')?.value;
  const progressPercent = Number($("#task-progress-range", form)?.value ?? 0);
  const note = $("#task-progress-note", form)?.value.trim() || "";

  if (newStatus === "IN_PROGRESS" && progressPercent === 100) {
    store.error = "Tiến độ 100% cần chọn trạng thái Hoàn thành.";
    renderApp();
    return;
  }

  store.savingTask = true;
  store.error = "";
  store.conflictReload = false;
  renderApp();

  try {
    const updated = await patchTaskProgress(taskId, {
      newStatus,
      progressPercent: newStatus === "DONE" ? 100 : progressPercent,
      note,
      rowVer: task.rowVer,
    });
    store.taskDetail = updated;
    void loadDashboardSummaries();
    toast("Đã cập nhật tiến độ nhiệm vụ");
  } catch (error) {
    store.error = error.message;
    if (error.status === 409) {
      store.conflictReload = true;
      store.error =
        "Nhiệm vụ đã được cập nhật bởi phiên khác. Vui lòng tải lại dữ liệu mới nhất.";
    }
  } finally {
    store.savingTask = false;
    renderApp();
  }
}

function handleQuickAsk(presetQuestion) {
  const input = $("#quick-ask-input");
  const answerEl = $("#quick-ask-answer");
  if (!input || !answerEl) return;

  if (presetQuestion !== undefined) {
    input.value = presetQuestion;
  }
  const q = input.value.trim();
  if (!q) {
    answerEl.textContent = "Vui lòng nhập nội dung câu hỏi hoặc chọn một gợi ý phía trên.";
    return;
  }
  answerEl.textContent =
    "Chức năng Hỏi tình hình đã hoàn thiện giao diện ở Sprint 1. Bộ máy tra cứu dữ liệu thực theo phân quyền sẽ được tích hợp ở Sprint 3.";
}

/* ==========================================================================
   Event Delegation trên toàn ứng dụng
   ========================================================================== */
document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]");

  // Đóng popover chọn vai trò khi click ra ngoài
  if (store.rolePopoverOpen && !event.target.closest(".pop") && target?.dataset.action !== "toggle-role-pop") {
    store.rolePopoverOpen = false;
    renderApp();
  }

  if (!target) return;
  const action = target.dataset.action;

  switch (action) {
    case "toggle-password":
      store.showPassword = !store.showPassword;
      renderApp();
      break;

    case "check-health":
      void refreshHealthStatus();
      break;

    case "nav":
      navigate(target.dataset.view);
      break;

    case "nav-tasks-filter":
      navigate("tasks", {
        dl: target.dataset.dl || "",
        all: target.dataset.all === "1",
        title: target.dataset.title || "Danh sách nhiệm vụ",
      });
      break;

    case "nav-docs-dir":
      navigate("docs", { k: "dir" });
      break;

    case "reload-approvals":
      void loadApprovals();
      break;

    case "reload-extensions":
      void loadExtensions();
      break;

    case "toggle-incoming-form":
      store.incomingFormOpen = !store.incomingFormOpen;
      store.error = "";
      renderApp();
      break;

    case "toggle-outgoing-form":
      store.outgoingFormOpen = !store.outgoingFormOpen;
      store.error = "";
      renderApp();
      break;

    case "register-incoming":
      void runDocAction(
        () => registerIncomingDocument(target.dataset.id),
        (r) => `Đã vào sổ văn bản đến: số ${r?.book_number ?? ""}`,
      );
      break;

    case "issue-outgoing":
      void runDocAction(
        () => issueOutgoingDocument(target.dataset.id),
        (r) => `Đã cấp số và phát hành: ${r?.symbol || `số ${r?.book_number ?? ""}`}`,
      );
      break;

    case "select-book-tab": {
      const bookId = String(target.dataset.bookId || "");
      store.docFilters.bookId = store.docFilters.bookId === bookId ? "" : bookId;
      void loadDocumentItems();
      break;
    }

    case "toggle-doc-edit":
      store.docEditOpen = !store.docEditOpen;
      store.error = "";
      renderApp();
      break;

    case "download-attachment":
      if (store.docDetail) {
        const att = (store.docDetail.attachments || []).find(
          (a) => String(a.attachment_id) === String(target.dataset.id),
        );
        if (att) {
          downloadAttachment(store.docDetail.document_id, att).catch((error) => {
            store.error = error.message;
            renderApp();
          });
        }
      }
      break;

    case "reset-doc-filters":
      resetDocumentFilters();
      break;

    case "open-task":
      openDetail("task", { id: Number(target.dataset.id) });
      break;

    case "open-doc":
      openDetail("doc", { id: Number(target.dataset.id) });
      break;

    case "go-back":
      goBack();
      break;

    case "toggle-role-pop":
      store.rolePopoverOpen = !store.rolePopoverOpen;
      store.error = "";
      renderApp();
      break;

    case "switch-role":
      void handleSwitchRole(target.dataset.roleId);
      break;

    case "logout":
      void handleLogout();
      break;

    case "reload-tasks":
      void loadTaskList(target.dataset.scope || "mine");
      break;

    case "reload-task-detail":
      void loadTaskDetail(Number(target.dataset.id));
      break;

    case "quick-ask":
      handleQuickAsk();
      break;

    case "quick-ask-chip":
      handleQuickAsk(target.dataset.question);
      break;

    case "read-all-notes":
      markAllNotificationsRead()
        .then(() => {
          toast("Đã đánh dấu tất cả thông báo là đã đọc");
          return loadSidebarData();
        })
        .catch((error) => toast(error.message));
      break;

    case "read-note": {
      const entityType = target.dataset.entityType;
      const entityId = Number(target.dataset.entityId) || 0;
      void markNotificationRead(target.dataset.uid)
        .catch(() => {})
        .then(() => loadSidebarData());
      if (entityType === "TASK" && entityId) {
        openDetail("task", { id: entityId });
      } else if (entityType === "DOCUMENT" && entityId) {
        openDetail("doc", { id: entityId });
      } else if (entityType === "APPROVAL") {
        navigate("appr");
      } else if (entityType === "EXTENSION") {
        navigate("extensions");
      }
      break;
    }

    case "toggle-all-notes":
      store.showAllNotes = !store.showAllNotes;
      renderApp();
      break;

    case "sprint-info": {
      event.preventDefault();
      toast("Tác vụ này chưa có API xử lý trong phiên bản hiện tại.");
      break;
    }

    default:
      break;
  }
});

document.addEventListener("change", (event) => {
  const docFilterEl = event.target.closest("[data-doc-filter]");
  if (docFilterEl) {
    store.docFilters[docFilterEl.dataset.docFilter] = docFilterEl.value;
    void loadDocumentItems();
    return;
  }

  const filterEl = event.target.closest("[data-filter]");
  if (filterEl) {
    const key = filterEl.dataset.filter;
    store.filters[key] = filterEl.value;
    renderApp();
    return;
  }

  const action = event.target.dataset?.action;
  if (action === "task-status-radio") {
    const range = $("#task-progress-range");
    const valLabel = $("#task-progress-value");
    if (!range || !valLabel) return;
    const isDone = event.target.value === "DONE";
    range.disabled = isDone;
    if (isDone) {
      range.value = "100";
      valLabel.textContent = "100%";
    }
  }
});

document.addEventListener("input", (event) => {
  const filterEl = event.target.closest("[data-filter='keyword']");
  if (filterEl) {
    store.filters.keyword = filterEl.value;
    const pos = filterEl.selectionStart;
    renderApp();
    const nextInput = document.querySelector("[data-filter='keyword']");
    if (nextInput) {
      nextInput.focus();
      if (typeof pos === "number") nextInput.setSelectionRange(pos, pos);
    }
    return;
  }

  if (event.target.dataset?.action === "task-progress-range") {
    const valLabel = $("#task-progress-value");
    if (valLabel) valLabel.textContent = `${event.target.value}%`;
  }
});

document.addEventListener("submit", (event) => {
  const form = event.target.closest("[data-form]");
  if (!form) return;
  event.preventDefault();

  const formType = form.dataset.form;
  if (formType === "decide-approval" || formType === "decide-extension") {
    form.dataset.decision = event.submitter?.value || "APPROVE";
  }
  if (formType === "login") {
    void handleLoginSubmit(form);
  } else if (formType === "update-task") {
    void handleTaskUpdateSubmit(form);
  } else if (formType === "receive-incoming") {
    const fd = new FormData(form);
    const file = fd.get("attachment");
    const values = Object.fromEntries(fd.entries());
    void runDocAction(async () => {
      const created = await receiveIncomingDocument(values);
      if (file && file.size > 0 && !created.is_duplicate) {
        await uploadAttachment(created.document_id, file, { kind: "MAIN" });
      }
      store.incomingFormOpen = false;
      return created;
    }, (r) =>
      r?.is_duplicate
        ? "Văn bản đã có trong hệ thống: đã ghi thêm một lần nhận."
        : r?.book_number
          ? `Đã tiếp nhận và vào sổ đến số ${r.book_number}.`
          : "Đã tiếp nhận văn bản đến.");
  } else if (formType === "create-outgoing") {
    const fd = new FormData(form);
    const file = fd.get("attachment");
    const values = Object.fromEntries(fd.entries());
    void runDocAction(async () => {
      const draft = await createOutgoingDraft(values);
      if (file && file.size > 0) {
        await uploadAttachment(draft.document_id, file, { kind: "MAIN" });
      }
      let submitted = null;
      if (values.submit_now) {
        submitted = await submitOutgoingDocument(draft.document_id, values.approver_id);
      }
      store.outgoingFormOpen = false;
      return { draft, submitted };
    }, (r) => (r?.submitted ? "Đã tạo dự thảo và trình lãnh đạo duyệt ký." : "Đã lưu dự thảo."));
  } else if (formType === "submit-outgoing") {
    const approverId = form.querySelector('[name="approver_id"]')?.value;
    void runDocAction(
      () => submitOutgoingDocument(form.dataset.id, approverId),
      "Đã trình lãnh đạo duyệt ký.",
    );
  } else if (formType === "update-incoming") {
    const values = Object.fromEntries(new FormData(form).entries());
    void runDocAction(async () => {
      const r = await updateIncomingDocument(form.dataset.id, values);
      store.docEditOpen = false;
      return r;
    }, "Đã lưu thông tin văn bản đến.");
  } else if (formType === "upload-attachment") {
    const file = new FormData(form).get("attachment");
    if (!file || !file.size) {
      store.error = "Vui lòng chọn tệp cần tải lên.";
      renderApp();
      return;
    }
    void runDocAction(() => uploadAttachment(form.dataset.id, file), "Đã tải tệp lên.");
  } else if (formType === "decide-approval") {
    void handleApprovalDecision(form);
  } else if (formType === "decide-extension") {
    void handleExtensionDecision(form);
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.id === "quick-ask-input") {
    event.preventDefault();
    handleQuickAsk();
  }
});

/* ==========================================================================
   Khởi tạo ứng dụng & khôi phục phiên đăng nhập
   ========================================================================== */
setUnauthorizedHandler((msg) => {
  clearSession();
  store.view = "login";
  store.error = msg || "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  renderApp();
  void refreshHealthStatus();
});

async function initialize() {
  renderApp();
  const savedSessionId = sessionStorage.getItem(SESSION_STORAGE_KEY);

  if (savedSessionId) {
    store.sessionId = savedSessionId;
    try {
      const context = await fetchCurrentSession();
      applySession(context);
      navigate("today");
      return;
    } catch (error) {
      clearSession();
      if (error.status !== 401) {
        store.error = error.message;
      }
    }
  }

  renderApp();
  void refreshHealthStatus();
}

void initialize();
