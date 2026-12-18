import "../css/variable.css";
import "../css/style.css";
import "../css/layout/app-shell.css";
import "../css/layout/login.css";
import "../css/layout/today.css";
import "../css/layout/tasks.css";
import "../css/layout/documents.css";
import "../css/layout/extra.css";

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
import { canAssignTasks, renderTrackingPage } from "./pages/trackingPage.js";
import { canViewBriefing, renderBriefingPage } from "./pages/briefingPage.js";
import { canEditMeetings, renderMeetingDetailPage, renderMeetingsPage } from "./pages/meetingsPage.js";
// Bổ sung: vòng đời nhiệm vụ, tài khoản, quản trị, soạn thảo NĐ 30
import { renderAccountPage, renderAdminPage } from "./pages/adminPage.js";
import { renderDraftingPage } from "./pages/draftingPage.js";
import { renderMyQueue } from "./pages/taskLifecyclePanel.js";
import { createExtraHandlers } from "./extraHandlers.js";
import { fetchDocumentSends } from "./services/extraService.js";
import {
  askQuestion,
  assignTask,
  briefingReportCsvPath,
  briefingSummaryCsvPath,
  cancelTask,
  createBriefingReport,
  downloadCsv,
  fetchAssignees,
  fetchBriefingReport,
  fetchBriefingReports,
  fetchBriefingSummary,
  fetchMeeting,
  fetchMeetingOptions,
  fetchMeetings,
  fetchTracking,
  fetchTrackingTasks,
  finalizeBriefingReport,
  reassignTask,
  respondMeeting,
  saveMeeting,
  setBookStatus,
  setMeetingStatus,
  updateHandlingStatus,
} from "./services/sprint3Service.js";
import { fetchApprovals, decideApproval, fetchExtensions, decideExtension } from "./services/workflowService.js";
import { setUnauthorizedHandler } from "./services/api.js";
import {
  fetchCurrentSession,
  demoLogin,
  fetchDemoAccounts,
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

// Khối xử lý phần bổ sung (các hàm truyền vào đều là khai báo function nên dùng được trước khi định nghĩa)
const extra = createExtraHandlers({ renderApp, navigate, openDetail, runDocAction, refreshSession, forceLogout, ensureAssignees });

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
      viewHtml = renderMyQueue() + renderTasksPage();
      break;
    case "tasks":
      viewHtml = renderTasksPage();
      break;
    case "account":
      viewHtml = renderAccountPage();
      break;
    case "admin":
      viewHtml = renderAdminPage();
      break;
    case "drafting":
      viewHtml = renderDraftingPage();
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
    case "tracking":
      viewHtml = renderTrackingPage();
      break;
    case "briefing":
      viewHtml = renderBriefingPage();
      break;
    case "meetings":
      viewHtml = renderMeetingsPage();
      break;
    case "meeting":
      viewHtml = renderMeetingDetailPage();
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
    const [detail] = await Promise.all([fetchTaskDetail(taskId), extra.loadTaskLifecycle(taskId)]);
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
    const [detail, sends] = await Promise.all([
      fetchDocumentDetail(documentId),
      fetchDocumentSends(documentId).catch(() => []),
      ensureAssignees(),
    ]);
    if (reqId === store.docRequestId && sid === store.sessionId) {
      store.docDetail = detail;
      store.docSends = sends;
    }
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

/* ------------------------- Sprint 3 – tải dữ liệu ------------------------- */
async function ensureAssignees() {
  if (!canAssignTasks() || store.tracking.assignees.length) return;
  try {
    const data = await fetchAssignees();
    store.tracking.assignees = data.assignees || [];
    store.tracking.fields = data.fields || [];
  } catch {
    // không có quyền giao việc thì bỏ qua
  }
}

async function loadTracking() {
  const tr = store.tracking;
  const sid = store.sessionId;
  tr.loading = true;
  tr.error = "";
  renderApp();
  try {
    const [summary, list] = await Promise.all([
      fetchTracking({}),
      fetchTrackingTasks(tr.filters),
      ensureAssignees(),
    ]);
    if (sid !== store.sessionId) return;
    tr.summary = summary;
    tr.items = list.items;
    tr.total = list.total;
  } catch (error) {
    tr.error = error.message || "Không tải được số liệu theo dõi nhiệm vụ.";
  } finally {
    tr.loading = false;
    if (store.view === "tracking") renderApp();
  }
}

function isoDate(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function briefingPreset(kind) {
  const today = new Date();
  const from = new Date(today);
  if (kind === "month") from.setDate(1);
  else from.setDate(today.getDate() - ((today.getDay() + 6) % 7)); // thứ Hai tuần này
  store.briefing.from = isoDate(from);
  store.briefing.to = isoDate(today);
}

async function loadBriefing({ withSummary = true } = {}) {
  const b = store.briefing;
  if (!b.from || !b.to) briefingPreset("week");
  b.loading = withSummary;
  b.error = "";
  renderApp();
  try {
    await loadDocumentLookups().catch(() => null);
    const [summary, reports] = await Promise.all([
      withSummary ? fetchBriefingSummary({ from: b.from, to: b.to, fieldId: b.fieldId }) : Promise.resolve(b.summary),
      fetchBriefingReports(),
    ]);
    b.summary = summary;
    b.reports = reports || [];
  } catch (error) {
    b.error = error.message || "Không tải được số liệu giao ban.";
  } finally {
    b.loading = false;
    if (store.view === "briefing") renderApp();
  }
}

async function loadMeetings() {
  const m = store.meetings;
  m.loading = true;
  m.error = "";
  renderApp();
  try {
    m.items = await fetchMeetings(m.scope);
    if (canEditMeetings() && !m.options) m.options = await fetchMeetingOptions();
  } catch (error) {
    m.error = error.message || "Không tải được lịch họp.";
  } finally {
    m.loading = false;
    if (store.view === "meetings") renderApp();
  }
}

async function loadMeetingDetail(id) {
  const m = store.meetings;
  m.detail = null;
  m.detailLoading = true;
  m.detailError = "";
  m.formOpen = false;
  m.editing = null;
  renderApp();
  try {
    const [detail] = await Promise.all([fetchMeeting(id), ensureAssignees()]);
    m.detail = detail;
    if (detail.can_edit && !m.options) m.options = await fetchMeetingOptions();
  } catch (error) {
    m.detailError =
      error.status === 404 ? "Không tìm thấy cuộc họp hoặc bạn không được mời." : error.message || "Không tải được cuộc họp.";
  } finally {
    m.detailLoading = false;
    if (store.view === "meeting") renderApp();
  }
}

/** Sau một thao tác ghi: tải lại đúng màn hình đang mở và số liệu thanh bên. */
async function refreshAfterDocChange() {
  if (store.view === "tracking") {
    await loadTracking();
  } else if (store.view === "task" && store.params.id) {
    await loadTaskDetail(store.params.id);
  } else if (store.view === "briefing") {
    await loadBriefing({ withSummary: Boolean(store.briefing.summary) });
  } else if (store.view === "meetings") {
    await loadMeetings();
  } else if (store.view === "meeting" && store.params.id) {
    await loadMeetingDetail(store.params.id);
  } else if (store.view === "registry") {
    await loadDocumentItems();
  } else if (store.view === "doc" && store.params.id) {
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
  // Đăng nhập bằng mật khẩu tạm: chỉ vào được trang Tài khoản của tôi cho tới khi đổi mật khẩu
  if (store.user?.must_change_password && view !== "account") {
    view = "account";
    params = {};
  }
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
    if (view === "mine") void extra.loadMyQueue();
  } else if (view === "admin") {
    void extra.loadAdmin();
  } else if (view === "drafting") {
    void extra.loadDrafting(params);
  } else if (["incoming", "registry", "outgoing"].includes(view)) {
    store.incomingFormOpen = false;
    store.outgoingFormOpen = false;
    store.docFilters = { ...store.docFilters, direction: "", bookId: "", status: "", keyword: "" };
    void loadDocumentItems();
  } else if (view === "docs") {
    void loadSidebarData();
  } else if (view === "tracking") {
    store.tracking.formOpen = false;
    void loadTracking();
  } else if (view === "briefing") {
    void loadBriefing({ withSummary: true });
  } else if (view === "meetings") {
    store.meetings.formOpen = false;
    store.meetings.editing = null;
    void loadMeetings();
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
    void ensureAssignees().then(() => store.view === "task" && renderApp());
  } else if (view === "meeting") {
    void loadMeetingDetail(params.id);
  } else if (view === "doc") {
    void loadDocDetail(params.id);
  } else if (view === "drafting") {
    void extra.loadDrafting(params);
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
    if (store.view === "mine") void extra.loadMyQueue();
  } else if (store.view === "drafting") {
    void extra.loadDrafting(store.params);
  } else if (store.view === "admin") {
    void extra.loadAdmin();
  } else if (store.view === "appr") {
    void loadApprovals();
  } else if (store.view === "extensions") {
    void loadExtensions();
  } else if (["incoming", "registry", "outgoing"].includes(store.view)) {
    void loadDocumentItems();
  } else if (store.view === "docs") {
    void loadSidebarData();
  } else if (store.view === "tracking") {
    void loadTracking();
  } else if (store.view === "briefing") {
    void loadBriefing({ withSummary: Boolean(store.briefing.summary) });
  } else if (store.view === "meetings") {
    void loadMeetings();
  } else if (store.view === "meeting" && store.params.id) {
    void loadMeetingDetail(store.params.id);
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
    navigate(store.user?.must_change_password ? "account" : "today");
  } catch (error) {
    store.error = error.message;
    renderApp();
  } finally {
    store.authBusy = false;
    if (!store.user) renderApp();
  }
}

// Chế độ trình diễn: tải danh sách tài khoản mẫu cho trang đăng nhập
async function loadDemoAccounts() {
  try {
    const data = await fetchDemoAccounts();
    store.demo = { enabled: Boolean(data?.demo_mode), accounts: data?.accounts || [], loaded: true };
  } catch {
    store.demo = { enabled: false, accounts: [], loaded: true };
  }
  if (!store.user) renderApp();
}

async function handleDemoLogin(userId, roleId) {
  store.authBusy = true;
  store.error = "";
  renderApp();
  try {
    const sessionData = await demoLogin({ userId, roleId });
    applySession(sessionData);
    navigate("today");
    toast(`Đã vào với vai trò ${store.activeRole?.name || ""} (chế độ trình diễn)`);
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
  void loadDemoAccounts();
}

async function handleTaskUpdateSubmit(form) {
  const taskId = Number(form.dataset.id);
  const task = store.taskDetail;
  if (!task || task.id !== taskId) return;

  const newStatus = form.querySelector('input[name="st"]:checked')?.value;
  const progressPercent = Number($("#task-progress-range", form)?.value ?? 0);
  const note = $("#task-progress-note", form)?.value.trim() || "";
  const lateReasonEl = $("#task-late-reason", form);
  const lateReason = lateReasonEl?.value.trim() || "";
  if (lateReasonEl && !lateReason) {
    store.error = "Nhiệm vụ đã quá hạn: vui lòng ghi lý do chậm và biện pháp khắc phục.";
    renderApp();
    return;
  }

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
      lateReason,
    });
    store.taskDetail = updated;
    await extra.loadTaskLifecycle(taskId);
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

// 3.4 – Hỏi tình hình: gửi câu hỏi lên API, kết quả hiển thị trong ô trả lời của trang Hôm nay
async function handleQuickAsk(presetQuestion) {
  const input = $("#quick-ask-input");
  if (!input) return;
  if (presetQuestion !== undefined) input.value = presetQuestion;
  const q = input.value.trim();
  if (!q) {
    store.quickAsk = { loading: false, result: null, error: "Vui lòng nhập câu hỏi hoặc chọn một gợi ý." };
    renderApp();
    return;
  }
  store.quickAsk = { loading: true, result: null, error: "", question: q };
  renderApp();
  try {
    const result = await askQuestion(q);
    store.quickAsk = { loading: false, result, error: "", question: q };
  } catch (error) {
    store.quickAsk = { loading: false, result: null, error: error.message || "Không trả lời được.", question: q };
  }
  renderApp();
  const again = $("#quick-ask-input");
  if (again) again.value = q;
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
    case "demo-login":
      void handleDemoLogin(target.dataset.userId, target.dataset.roleId);
      break;

    case "toggle-password":
      store.showPassword = !store.showPassword;
      renderApp();
      break;

    case "check-health":
      void refreshHealthStatus();
      void loadDemoAccounts();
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

    /* ---------------- Sprint 3 ---------------- */
    case "toggle-assign-form":
      store.tracking.formOpen = !store.tracking.formOpen;
      store.error = "";
      renderApp();
      break;

    case "tracking-filter":
      store.tracking.filters[target.dataset.key] =
        store.tracking.filters[target.dataset.key] === target.dataset.value ? "" : target.dataset.value;
      void loadTracking();
      break;

    case "tracking-reset":
      store.tracking.filters = { fieldId: "", assigneeId: "", status: "", deadline: "", keyword: "" };
      void loadTracking();
      break;

    case "briefing-preset":
      briefingPreset(target.dataset.preset);
      void loadBriefing({ withSummary: true });
      break;

    case "briefing-export":
      downloadCsv(briefingSummaryCsvPath(store.briefing), `giao-ban_${store.briefing.from}_${store.briefing.to}.csv`)
        .then(() => toast("Đã tải báo cáo CSV"))
        .catch((error) => toast(error.message));
      break;

    case "briefing-export-report":
      downloadCsv(briefingReportCsvPath(target.dataset.id), `bao-cao-giao-ban_${target.dataset.id}.csv`)
        .then(() => toast("Đã tải báo cáo CSV"))
        .catch((error) => toast(error.message));
      break;

    case "briefing-print":
      window.print();
      break;

    case "briefing-open-report":
      fetchBriefingReport(target.dataset.id)
        .then((report) => {
          store.briefing.report = report;
          renderApp();
          window.scrollTo(0, 0);
        })
        .catch((error) => toast(error.message));
      break;

    case "briefing-close-report":
      store.briefing.report = null;
      renderApp();
      break;

    case "meetings-scope":
      store.meetings.scope = target.dataset.scope;
      void loadMeetings();
      break;

    case "meeting-form-new":
      store.meetings.formOpen = !(store.meetings.formOpen && !store.meetings.editing);
      store.meetings.editing = null;
      store.error = "";
      renderApp();
      break;

    case "meeting-form-edit":
      store.meetings.formOpen = true;
      store.meetings.editing = store.meetings.detail;
      store.error = "";
      renderApp();
      window.scrollTo(0, 0);
      break;

    case "meeting-form-close":
      store.meetings.formOpen = false;
      store.meetings.editing = null;
      renderApp();
      break;

    case "open-meeting":
      openDetail("meeting", { id: Number(target.dataset.id) });
      break;

    case "meeting-respond":
      void runDocAction(
        () => respondMeeting(store.meetings.detail.meeting_id, target.dataset.value),
        target.dataset.value === "ACCEPTED" ? "Đã xác nhận tham dự" : "Đã báo vắng",
      );
      break;

    case "quick-ask-open": {
      const type = target.dataset.type;
      const id = Number(target.dataset.id);
      if (type === "TASK") openDetail("task", { id });
      else if (type === "DOCUMENT") openDetail("doc", { id });
      else if (type === "MEETING") openDetail("meeting", { id });
      else if (type === "FIELD") {
        store.tracking.filters = { fieldId: String(id), assigneeId: "", status: "", deadline: "", keyword: "" };
        navigate("tracking");
      }
      break;
    }

    case "quick-ask-link": {
      if (target.dataset.view === "tracking") {
        store.tracking.filters = { fieldId: "", assigneeId: "", status: "", deadline: target.dataset.deadline || "", keyword: "" };
      }
      navigate(target.dataset.view, target.dataset.k ? { k: target.dataset.k } : {});
      break;
    }

    case "handling-start":
      void runDocAction(() => updateHandlingStatus(target.dataset.id, "IN_PROGRESS"), "Đã chuyển sang Đang xử lý");
      break;

    case "book-lock": {
      const activate = target.dataset.active === "1";
      const reason = window.prompt(activate ? "Lý do mở lại sổ:" : "Lý do khóa sổ:");
      if (reason === null) break;
      void runDocAction(() => setBookStatus(target.dataset.bookId, activate, reason), activate ? "Đã mở lại sổ" : "Đã khóa sổ");
      break;
    }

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
      } else if (entityType === "MEETING" && entityId) {
        openDetail("meeting", { id: entityId });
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
      extra.handleClick(action, target);
      break;
  }
});

document.addEventListener("change", (event) => {
  const trackingFilterEl = event.target.closest("[data-tracking-filter]");
  if (trackingFilterEl) {
    store.tracking.filters[trackingFilterEl.dataset.trackingFilter] = trackingFilterEl.value;
    void loadTracking();
    return;
  }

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
  if (extra.handleInput(event)) return;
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
  if (formType === "decide-approval" || formType === "decide-extension" || formType === "meeting-status") {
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
  } else if (formType === "assign-task") {
    const v = Object.fromEntries(new FormData(form).entries());
    void runDocAction(async () => {
      const r = await assignTask({
        title: v.title, field_id: Number(v.field_id), assignee_id: Number(v.assignee_id),
        due_date: v.due_date, priority: v.priority, description: v.description || undefined,
      });
      store.tracking.formOpen = false;
      return r;
    }, "Đã giao việc và gửi thông báo cho người xử lý");
  } else if (formType === "reassign-task") {
    const v = Object.fromEntries(new FormData(form).entries());
    void runDocAction(
      () => reassignTask(form.dataset.id, {
        new_assignee_id: Number(v.new_assignee_id), reason: v.reason,
        new_due_date: v.new_due_date || undefined, row_ver: store.taskDetail?.rowVer,
      }),
      "Đã chuyển việc",
    );
  } else if (formType === "cancel-task") {
    const reason = new FormData(form).get("reason");
    if (!window.confirm("Hủy nhiệm vụ này? Thao tác không hoàn tác được.")) return;
    void runDocAction(() => cancelTask(form.dataset.id, { reason, row_ver: store.taskDetail?.rowVer }), "Đã hủy việc");
  } else if (formType === "briefing-load") {
    const v = Object.fromEntries(new FormData(form).entries());
    store.briefing.from = v.from;
    store.briefing.to = v.to;
    store.briefing.fieldId = v.field_id || "";
    void loadBriefing({ withSummary: true });
  } else if (formType === "briefing-save") {
    const v = Object.fromEntries(new FormData(form).entries());
    const b = store.briefing;
    void runDocAction(async () => {
      const report = await createBriefingReport({
        title: v.title, from: b.from, to: b.to, field_id: b.fieldId || undefined, note: v.note, finalize: Boolean(v.finalize),
      });
      b.report = report;
      return report;
    }, (r) => (r?.status === "FINAL" ? "Đã lưu và chốt báo cáo giao ban" : "Đã lưu báo cáo giao ban (bản nháp)"));
  } else if (formType === "briefing-finalize") {
    const note = new FormData(form).get("note");
    void runDocAction(async () => {
      const report = await finalizeBriefingReport(form.dataset.id, note);
      store.briefing.report = report;
      return report;
    }, "Đã chốt báo cáo giao ban");
  } else if (formType === "save-meeting") {
    const fd = new FormData(form);
    const v = Object.fromEntries(fd.entries());
    const participants = fd.getAll("participant").map((id) => ({ user_id: Number(id), role: fd.get(`role_${id}`) || "MEMBER" }));
    const documentIds = String(v.document_ids || "").split(/[,;\s]+/).map(Number).filter((n) => Number.isInteger(n) && n > 0);
    const id = form.dataset.id ? Number(form.dataset.id) : null;
    void runDocAction(async () => {
      const saved = await saveMeeting(id, {
        title: v.title, content: v.content, location: v.location, start_at: v.start_at, end_at: v.end_at,
        chaired_by: Number(v.chaired_by), remind_before_minutes: Number(v.remind_before_minutes),
        participants, document_ids: documentIds,
      });
      store.meetings.formOpen = false;
      store.meetings.editing = null;
      if (!id) {
        store.view = "meeting";
        store.params = { id: saved.meeting_id };
        store.backStack = { view: "meetings", params: {}, filters: { ...store.filters } };
      }
      return saved;
    }, id ? "Đã lưu lịch họp và báo thành phần dự họp" : "Đã lập lịch họp và gửi giấy mời");
  } else if (formType === "meeting-status") {
    const status = form.dataset.decision;
    const note = new FormData(form).get("note");
    if (status === "CANCELLED" && !window.confirm("Hủy cuộc họp và báo cho thành phần dự họp?")) return;
    void runDocAction(() => setMeetingStatus(form.dataset.id, status, note), status === "DONE" ? "Đã ghi kết thúc cuộc họp" : "Đã hủy cuộc họp");
  } else if (formType === "meeting-assign-task") {
    const v = Object.fromEntries(new FormData(form).entries());
    void runDocAction(
      () => assignTask({
        title: v.title, field_id: Number(v.field_id), assignee_id: Number(v.assignee_id),
        due_date: v.due_date, meeting_id: Number(form.dataset.id),
      }),
      "Đã giao việc sau họp",
    );
  } else if (formType === "handling-done") {
    const note = new FormData(form).get("note");
    void runDocAction(() => updateHandlingStatus(form.dataset.id, "DONE", note), "Đã hoàn thành xử lý hồ sơ");
  } else if (formType === "decide-approval") {
    void handleApprovalDecision(form);
  } else if (formType === "decide-extension") {
    void handleExtensionDecision(form);
  } else {
    extra.handleSubmit(formType, form, event);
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
/* ----------------------- Bổ sung: kết nối khối xử lý mới ----------------------- */
async function refreshSession() {
  const context = await fetchCurrentSession();
  applySession(context);
}

function forceLogout(message) {
  clearSession();
  clearDocumentCaches();
  store.view = "login";
  store.error = "";
  renderApp();
  toast(message);
  void refreshHealthStatus();
  void loadDemoAccounts();
}

setUnauthorizedHandler((msg) => {
  clearSession();
  store.view = "login";
  store.error = msg || "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  renderApp();
  void refreshHealthStatus();
  void loadDemoAccounts();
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
  void loadDemoAccounts();
}

void initialize();
