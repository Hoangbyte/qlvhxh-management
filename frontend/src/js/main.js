import "../css/variable.css";
import "../css/style.css";
import "../css/layout/app-shell.css";
import "../css/layout/login.css";
import "../css/layout/today.css";
import "../css/layout/tasks.css";
import "../css/layout/documents.css";
import "../css/layout/meetings.css";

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
import { renderMeetingsPage, saveMeetingFromForm, editMeeting, deleteMeeting, selectMeetingDate, changeMeetingMonth, goToMeetingToday, checkMeetingReminders, toggleMeetingForm, resetMeetingEditor } from "./pages/meetingsPage.js";
import { renderTaskTrackingPage } from "./pages/taskTrackingPage.js";
import { renderMeetingReportPage, exportMeetingReport } from "./pages/meetingReportPage.js";
import { fetchApprovals, decideApproval, fetchExtensions, decideExtension } from "./services/workflowService.js";
import { setUnauthorizedHandler } from "./services/api.js";
import {
  fetchCurrentSession,
  loginWithCredentials,
  logoutSession,
  switchUserRole,
} from "./services/authService.js";
import {
  markAllNotificationsRead,
  markNotificationRead,
  updateDocumentStatus,
} from "./services/docMockService.js";
import {
  checkBackendHealth,
  fetchTaskDetail,
  fetchTasks,
  patchTaskProgress,
} from "./services/taskService.js";
import {
  createOutgoingDraft,
  getDocumentBooks,
  issueOutgoingDocument,
  receiveIncomingDocument,
  registerIncomingDocument,
  searchDocuments,
  toggleBookStatus,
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
    case "meetings":
      viewHtml = renderMeetingsPage();
      break;
    case "tracking":
      viewHtml = renderTaskTrackingPage();
      break;
    case "report":
      viewHtml = renderMeetingReportPage();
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

async function loadDashboardSummaries() {
  if (!store.sessionId) return;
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
  store.documentsLoading = true;
  renderApp();

  const query = { ...store.docFilters };
  if (store.view === "incoming") query.direction = "IN";
  if (store.view === "outgoing") query.direction = "OUT";
  if (store.view === "registry" && store.activeBookTab) {
    query.bookId = store.docFilters.bookId;
  }

  try {
    const result = await searchDocuments(query, {
      roleCode: store.roleCode,
      user: store.user,
      activeDelegations: store.activeDelegations,
    });
    store.documentItems = result.items;
  } finally {
    store.documentsLoading = false;
    renderApp();
  }
}

function getDocumentActor() {
  return { ...store.user, roleName: store.activeRole?.name || "" };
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
  store.activeBookTab = "";
  void loadDocumentItems();
}

async function loadMeetingReport() {
  if (!isLeader()) { store.reportError = "Bạn không có quyền xem báo cáo giao ban toàn phòng."; store.reportLoading = false; renderApp(); return; }
  store.reportLoading = true; store.reportError = ""; renderApp();
  try {
    const [taskResult, approvalResult] = await Promise.all([
      fetchTasks({ scope: "all", page: 1, pageSize: 100 }),
      fetchApprovals({ status: "PENDING", page: 1, pageSize: 100 }),
    ]);
    store.reportTasks = taskResult.items || [];
    store.reportApprovals = approvalResult.items || [];
  } catch (error) {
    store.reportError = error.message || "Không thể tổng hợp dữ liệu giao ban.";
  } finally {
    store.reportLoading = false;
    if (store.view === "report") renderApp();
  }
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
    assignee: "",
  };
  renderApp();
  window.scrollTo(0, 0);

  if (view === "today") {
    void loadDashboardSummaries();
  } else if (view === "mine" || view === "tasks") {
    const scopeName = view === "tasks" && params.all ? "all" : "mine";
    void loadTaskList(scopeName);
  } else if (["incoming", "registry", "outgoing"].includes(view)) {
    void loadDocumentItems();
  } else if (view === "appr") {
    void loadApprovals();
  } else if (view === "extensions") {
    void loadExtensions();
  } else if (view === "tracking") {
    void loadTaskList("all");
  } else if (view === "report") {
    void loadMeetingReport();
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
  store.filters = prev.filters || { status: "", deadline: "", fieldId: "", keyword: "", assignee: "" };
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
  }
}

async function handleQuickLogin(username) {
  if (!username || store.authBusy) return;
  const password = "Demo@123";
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
    "Mình đã nhận câu hỏi. Bạn có thể hỏi về công việc được giao, nhiệm vụ sắp đến hạn, nhiệm vụ quá hạn hoặc hồ sơ đang chờ xử lý.";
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

    case "quick-login":
      void handleQuickLogin(target.dataset.username);
      break;

    case "check-health":
      void refreshHealthStatus();
      break;

    case "nav":
      navigate(target.dataset.view);
      break;

    case "new-meeting":
      toggleMeetingForm();
      renderApp();
      document.querySelector("#meeting-editor")?.scrollIntoView({ behavior: "smooth", block: "start" });
      break;

    case "cancel-meeting-edit":
      resetMeetingEditor();
      renderApp();
      break;

    case "edit-meeting":
      if (editMeeting(target.dataset.id)) {
        renderApp();
        document.querySelector("#meeting-editor")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      break;

    case "delete-meeting":
      if (window.confirm("Bạn có chắc chắn muốn xóa lịch họp này?")) {
        deleteMeeting(target.dataset.id);
        renderApp();
        toast("Đã xóa lịch họp.");
      }
      break;

    case "select-meeting-day":
      selectMeetingDate(target.dataset.date);
      renderApp();
      break;

    case "meeting-month-prev":
      changeMeetingMonth(-1);
      renderApp();
      break;

    case "meeting-month-next":
      changeMeetingMonth(1);
      renderApp();
      break;

    case "meeting-month-today":
      goToMeetingToday();
      renderApp();
      break;

    case "request-notification":
      if (!("Notification" in window)) {
        toast("Trình duyệt này không hỗ trợ thông báo.");
      } else {
        Notification.requestPermission().then((permission) => {
          toast(permission === "granted" ? "Đã cho phép thông báo trình duyệt." : "Chưa được cấp quyền thông báo.");
          if (permission === "granted") checkMeetingReminders();
        });
      }
      break;

    case "reload-report":
      void loadMeetingReport();
      break;

    case "export-meeting-report":
      exportMeetingReport();
      toast("Đã xuất báo cáo CSV từ dữ liệu đang hiển thị.");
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
      try {
        registerIncomingDocument(target.dataset.id, getDocumentActor());
        void loadDocumentItems();
        toast("Đã vào sổ văn bản đến trong dữ liệu demo");
      } catch (error) {
        store.error = error.message;
        renderApp();
      }
      break;

    case "issue-outgoing":
      try {
        issueOutgoingDocument(target.dataset.id, getDocumentActor());
        void loadDocumentItems();
        toast("Đã cấp số trong dữ liệu demo");
      } catch (error) {
        store.error = error.message;
        renderApp();
      }
      break;

    case "select-book-tab": {
      const book = getDocumentBooks().find((item) => item.code === target.dataset.code);
      store.activeBookTab = store.activeBookTab === target.dataset.code ? "" : target.dataset.code;
      store.docFilters.bookId = store.activeBookTab ? String(book?.book_id || "") : "";
      void loadDocumentItems();
      break;
    }

    case "toggle-book-lock":
      try {
        const book = toggleBookStatus(target.dataset.bookId, store.user?.full_name);
        renderApp();
        toast(`${book.name}: ${book.is_active ? "đã mở" : "đã khóa"} trong dữ liệu demo`);
      } catch (error) {
        store.error = error.message;
        renderApp();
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
      markAllNotificationsRead(store.user.id);
      renderApp();
      toast("Đã đánh dấu tất cả thông báo là đã đọc");
      break;

    case "read-note": {
      const note = markNotificationRead(target.dataset.uid);
      if (note?.entityType === "TASK" && note.entityId) {
        openDetail("task", { id: note.entityId });
      } else if (note?.entityType === "DOC" && note.entityId) {
        openDetail("doc", { id: note.entityId });
      } else {
        renderApp();
        toast("Thông báo này chưa liên kết tới một trang chi tiết.");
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

document.addEventListener("keydown", (event) => {
  const filterEl = event.target.closest("[data-filter='keyword']");
  if (store.view === "tracking" && filterEl && event.key === "Enter") {
    event.preventDefault();
    store.filters.keyword = filterEl.value;
    renderApp();
  }
});

document.addEventListener("input", (event) => {
  const filterEl = event.target.closest("[data-filter='keyword']");
  if (filterEl) {
    store.filters.keyword = filterEl.value;
    // Trang Theo dõi nhiệm vụ không render lại toàn bộ DOM trong lúc nhập.
    // Kết quả được cập nhật khi nhấn Enter hoặc khi ô tìm kiếm mất focus.
    if (store.view === "tracking") return;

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
  if (formType === "meeting") {
    try {
      saveMeetingFromForm(form);
      renderApp();
      toast("Đã lưu lịch họp.");
    } catch (error) {
      toast(error.message || "Không thể lưu lịch họp.");
    }
  } else if (formType === "login") {
    void handleLoginSubmit(form);
  } else if (formType === "update-task") {
    void handleTaskUpdateSubmit(form);
  } else if (formType === "receive-incoming") {
    try {
      receiveIncomingDocument(Object.fromEntries(new FormData(form).entries()), getDocumentActor());
      store.incomingFormOpen = false;
      store.error = "";
      void loadDocumentItems();
      toast("Đã tiếp nhận văn bản vào dữ liệu demo trên trình duyệt");
    } catch (error) {
      store.error = error.message;
      renderApp();
    }
  } else if (formType === "create-outgoing") {
    try {
      createOutgoingDraft(Object.fromEntries(new FormData(form).entries()), getDocumentActor());
      store.outgoingFormOpen = false;
      store.error = "";
      void loadDocumentItems();
      toast("Đã tạo dự thảo trong dữ liệu demo trên trình duyệt");
    } catch (error) {
      store.error = error.message;
      renderApp();
    }
  } else if (formType === "decide-approval") {
    void handleApprovalDecision(form);
  } else if (formType === "decide-extension") {
    void handleExtensionDecision(form);
  } else if (formType === "update-doc") {
    const docId = Number(form.dataset.id);
    const status = $("#doc-status-select", form)?.value || "PENDING";
    updateDocumentStatus(docId, status);
    if (status === "DONE") {
      toast("Đã hoàn tất xử lý hồ sơ");
      goBack();
    } else {
      toast("Đã lưu trạng thái xử lý hồ sơ");
      renderApp();
    }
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
window.setInterval(() => {
  if (store.user) checkMeetingReminders();
}, 30000);
