const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  window.QLVHXH_API_BASE_URL ||
  "http://localhost:8080"
).replace(/\/+$/, "");
const PAGE_SIZE = 20;
const NOTIFICATION_PAGE_SIZE = 5;
const FIELD_NAMES = {
  1: "Nội vụ",
  2: "Y tế",
  3: "Giáo dục",
  4: "Văn hóa – Xã hội",
  5: "Khoa học & Công nghệ",
  6: "Dân tộc – Tôn giáo",
};
const TASK_STATUSES = {
  NEW: "Mới giao",
  IN_PROGRESS: "Đang làm",
  DONE: "Hoàn thành",
  CANCELLED: "Đã hủy",
};
const DEADLINE_LABELS = {
  OVERDUE: "Quá hạn",
  DUE_SOON: "Sắp hạn",
  ON_TRACK: "Còn hạn",
  DONE: "Hoàn thành",
  CANCELLED: "Đã hủy",
};
const DOCUMENT_STATUSES = {
  RECEIVED: "Mới tiếp nhận",
  REGISTERED: "Đã vào sổ",
  WAIT_DIRECTION: "Chờ chỉ đạo",
  PROCESSING: "Đang xử lý",
  COMPLETED: "Hoàn thành",
  DRAFT: "Dự thảo",
  PENDING_APPROVAL: "Chờ duyệt",
  RETURNED: "Bị trả lại",
  APPROVED: "Đã duyệt",
  ISSUED: "Đã phát hành",
  CANCELLED: "Đã hủy",
};
const PRIORITY_LABELS = {
  LOW: "Thấp",
  NORMAL: "Bình thường",
  HIGH: "Cao",
  URGENT: "Khẩn",
};
const REASON_LABELS = {
  HANDLE_MAIN: "Xử lý chính",
  HANDLE_COORDINATE: "Phối hợp",
  DRAFT_RETURNED: "Dự thảo bị trả lại",
  TO_REGISTER: "Chưa vào sổ",
};
const TASK_FILTER_STATUSES = ["NEW", "IN_PROGRESS", "DONE", "CANCELLED"];
const DEADLINE_FILTERS = ["OVERDUE", "DUE_SOON", "ON_TRACK"];
const $ = (selector, root = document) => root.querySelector(selector);
const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);

class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const emptyResource = () => ({
  data: null,
  items: [],
  meta: null,
  loading: false,
  error: "",
});

const S = {
  sessionId: null,
  user: null,
  activeRole: null,
  availableRoles: [],
  demoEnabled: false,
  demoRoles: [],
  demoError: "",
  authError: "",
  authBusy: false,
  identityVersion: 0,
  navigationVersion: 0,
  requestIds: Object.create(null),
  view: "login",
  params: {},
  filters: { status: "", deadline_state: "", field_id: "", keyword: "" },
  back: null,
  menuOpen: false,
  dashboard: { data: null, loading: false, error: "" },
  waiting: { ...emptyResource(), pageSize: PAGE_SIZE },
  signatures: { ...emptyResource(), pageSize: PAGE_SIZE },
  direction: { ...emptyResource(), pageSize: PAGE_SIZE },
  document: { data: null, loading: false, error: "" },
  notifications: {
    items: [],
    unreadTotal: null,
    meta: null,
    pageSize: NOTIFICATION_PAGE_SIZE,
    readFilter: "all",
    loading: false,
    error: "",
  },
  taskList: { items: [], summary: null, meta: null, loading: false, error: "" },
  taskDetail: { data: null, loading: false, error: "" },
  conflictReload: false,
  savingTask: false,
  questionMessage: "",
};

function invalidateRequests() {
  for (const key of Object.keys(S.requestIds)) {
    S.requestIds[key]++;
  }
}

function clearBusinessState() {
  invalidateRequests();
  S.dashboard = { data: null, loading: false, error: "" };
  S.waiting = { ...emptyResource(), pageSize: PAGE_SIZE };
  S.signatures = { ...emptyResource(), pageSize: PAGE_SIZE };
  S.direction = { ...emptyResource(), pageSize: PAGE_SIZE };
  S.document = { data: null, loading: false, error: "" };
  S.notifications = {
    items: [],
    unreadTotal: null,
    meta: null,
    pageSize: NOTIFICATION_PAGE_SIZE,
    readFilter: "all",
    loading: false,
    error: "",
  };
  S.taskList = { items: [], summary: null, meta: null, loading: false, error: "" };
  S.taskDetail = { data: null, loading: false, error: "" };
  S.conflictReload = false;
  S.savingTask = false;
  S.questionMessage = "";
}

function beginIdentityTransition() {
  S.identityVersion++;
  S.navigationVersion++;
  clearBusinessState();
  S.authBusy = false;
  S.filters = { status: "", deadline_state: "", field_id: "", keyword: "" };
  S.params = {};
  S.back = null;
  S.menuOpen = false;
}

function beginRequest(key) {
  S.requestIds[key] = (S.requestIds[key] || 0) + 1;
  return {
    id: S.requestIds[key],
    identityVersion: S.identityVersion,
    navigationVersion: S.navigationVersion,
    sessionId: S.sessionId,
  };
}

function requestIsCurrent(key, request, ignoreNavigation = false) {
  return (
    S.requestIds[key] === request.id &&
    S.identityVersion === request.identityVersion &&
    S.sessionId === request.sessionId &&
    (ignoreNavigation || S.navigationVersion === request.navigationVersion)
  );
}

function expireSession(sessionId, message) {
  if (!sessionId || S.sessionId !== sessionId) return;
  beginIdentityTransition();
  sessionStorage.removeItem("qlvhxh.session_id");
  S.sessionId = null;
  S.user = null;
  S.activeRole = null;
  S.availableRoles = [];
  S.view = "login";
  S.params = {};
  S.back = null;
  S.authError = message || "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  S.menuOpen = false;
  render();
}

async function api(path, { auth = false, token = null, ...options } = {}) {
  const sessionId = token || (auth ? S.sessionId : null);
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (auth && sessionId) {
    headers.set("Authorization", `Bearer ${sessionId}`);
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Không thể kết nối tới backend.");
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new ApiError(
      response.status,
      "INVALID_RESPONSE",
      "Backend trả về phản hồi không hợp lệ.",
    );
  }
  if (!response.ok || result.success !== true) {
    const error = new ApiError(
      response.status,
      result.error?.code || "API_ERROR",
      result.error?.message || `Backend phản hồi HTTP ${response.status}.`,
    );
    if (auth && response.status === 401) {
      expireSession(
        sessionId,
        "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
      );
    }
    throw error;
  }
  return {
    ...(result.data || {}),
    ...(result.meta ? { meta: result.meta } : {}),
  };
}

function dateOnly(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

function formatDate(value) {
  const date = dateOnly(value);
  return date ? date.toLocaleDateString("vi-VN") : "—";
}

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? esc(value)
    : date.toLocaleString("vi-VN");
}

function formatBytes(value) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function applySession(data) {
  S.sessionId = data.session_id || S.sessionId;
  S.user = { ...data.user };
  S.activeRole = data.active_role;
  S.availableRoles = data.available_roles || [];
  if (S.sessionId) {
    sessionStorage.setItem("qlvhxh.session_id", S.sessionId);
  }
}

function showToast(message) {
  const element = $("#toast");
  element.textContent = message;
  element.classList.add("on");
  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => element.classList.remove("on"), 2800);
}

function taskFromApi(task) {
  return {
    ...task,
    task_id: String(task.task_id),
    field_id: Number(task.field_id),
    progress_percent: Number(task.progress_percent),
    start_date: dateOnly(task.start_date),
    due_date: dateOnly(task.due_date),
    updates: (task.updates || []).map((update) => ({
      ...update,
      created_at: new Date(update.created_at),
    })),
  };
}

function tokenCurrent(request, ignoreNavigation = false) {
  return (
    S.identityVersion === request.identityVersion &&
    S.sessionId === request.sessionId &&
    (ignoreNavigation || S.navigationVersion === request.navigationVersion)
  );
}

async function loadDashboard({ background = false } = {}) {
  const request = beginRequest("dashboard");
  S.dashboard.loading = true;
  S.dashboard.error = "";
  render();
  try {
    const data = await api("/api/dashboard/today", { auth: true });
    if (requestIsCurrent("dashboard", request, background)) {
      S.dashboard.data = data;
    }
  } catch (error) {
    if (requestIsCurrent("dashboard", request, background)) {
      S.dashboard.error = error.message;
      if (error.status === 403 || error.status === 404) {
        S.dashboard.data = null;
      }
    }
  } finally {
    if (requestIsCurrent("dashboard", request, background)) {
      S.dashboard.loading = false;
      render();
    }
  }
}

async function loadWaitingDocuments() {
  const request = beginRequest("waiting");
  S.waiting = { ...S.waiting, items: [], meta: null, loading: true, error: "" };
  render();
  try {
    const result = await api(
      `/api/dashboard/waiting-documents?page=1&page_size=${PAGE_SIZE}`,
      { auth: true },
    );
    if (requestIsCurrent("waiting", request)) {
      S.waiting.items = result.items || [];
      S.waiting.meta = result.meta || null;
    }
  } catch (error) {
    if (requestIsCurrent("waiting", request)) {
      S.waiting.error = error.message;
      if (error.status === 403 || error.status === 404) {
        S.waiting.items = [];
        S.waiting.meta = null;
      }
    }
  } finally {
    if (requestIsCurrent("waiting", request)) {
      S.waiting.loading = false;
      render();
    }
  }
}

async function loadNotifications({
  append = false,
  pageSize = S.notifications.pageSize,
  readFilter = S.notifications.readFilter,
} = {}) {
  const request = beginRequest("notifications");
  const page = append ? (S.notifications.meta?.page || 1) + 1 : 1;
  if (
    append &&
    S.notifications.meta &&
    page > Math.ceil(S.notifications.meta.total_rows / S.notifications.meta.page_size)
  ) {
    return;
  }
  S.notifications.loading = true;
  S.notifications.error = "";
  if (!append) {
    S.notifications.pageSize = pageSize;
    S.notifications.items = [];
    S.notifications.meta = null;
  }
  render();
  try {
    const query = new URLSearchParams({
      page: String(page),
      page_size: String(pageSize),
    });
    if (readFilter !== "all") query.set("is_read", readFilter);
    const result = await api(`/api/notifications?${query}`, { auth: true });
    if (requestIsCurrent("notifications", request)) {
      const newItems = result.items || [];
      S.notifications.items = append
        ? [...S.notifications.items, ...newItems]
        : newItems;
      S.notifications.unreadTotal = Number(result.unread_total || 0);
      S.notifications.meta = result.meta || null;
      S.notifications.pageSize = pageSize;
      S.notifications.readFilter = readFilter;
    }
  } catch (error) {
    if (requestIsCurrent("notifications", request)) {
      S.notifications.error = error.message;
      if (error.status === 403 || error.status === 404) {
        S.notifications.items = [];
        S.notifications.unreadTotal = null;
        S.notifications.meta = null;
      }
    }
  } finally {
    if (requestIsCurrent("notifications", request)) {
      S.notifications.loading = false;
      render();
    }
  }
}

function loadTodayData() {
  void loadDashboard();
  void loadWaitingDocuments();
  void loadNotifications({
    pageSize: NOTIFICATION_PAGE_SIZE,
    readFilter: "all",
  });
}

function taskListContext() {
  if (
    S.view === "task" &&
    (S.back?.view === "tasks" || S.back?.view === "mine")
  ) {
    return S.back;
  }
  return { view: S.view, params: S.params, filters: S.filters };
}

function taskScope(context = taskListContext()) {
  return context.view === "tasks" && context.params.scope === "all"
    ? "all"
    : "mine";
}

function taskQueryString() {
  const context = taskListContext();
  const query = new URLSearchParams({
    scope: taskScope(context),
    page: String(context.params.page || 1),
    page_size: String(PAGE_SIZE),
  });
  for (const key of ["status", "deadline_state", "field_id", "keyword"]) {
    const value = context.filters[key];
    if (value) query.set(key, value);
  }
  return query.toString();
}

async function loadTaskList() {
  const request = beginRequest("taskList");
  S.taskList = { items: [], summary: null, meta: null, loading: true, error: "" };
  render();
  try {
    const result = await api(`/api/tasks?${taskQueryString()}`, { auth: true });
    if (requestIsCurrent("taskList", request)) {
      S.taskList.items = (result.items || []).map(taskFromApi);
      S.taskList.summary = result.summary || null;
      S.taskList.meta = result.meta || null;
    }
  } catch (error) {
    if (requestIsCurrent("taskList", request)) {
      S.taskList.error = error.message;
      if (error.status === 403 || error.status === 404) {
        S.taskList.items = [];
        S.taskList.meta = null;
      }
    }
  } finally {
    if (requestIsCurrent("taskList", request)) {
      S.taskList.loading = false;
      render();
    }
  }
}

async function loadTaskDetail(taskId) {
  const request = beginRequest("taskDetail");
  S.taskDetail = { data: null, loading: true, error: "" };
  S.conflictReload = false;
  render();
  try {
    const data = await api(`/api/tasks/${encodeURIComponent(taskId)}`, {
      auth: true,
    });
    if (requestIsCurrent("taskDetail", request)) {
      S.taskDetail.data = taskFromApi(data);
    }
  } catch (error) {
    if (requestIsCurrent("taskDetail", request)) {
      S.taskDetail.error = error.message;
      if (error.status === 403 || error.status === 404) {
        S.taskDetail.data = null;
      }
    }
  } finally {
    if (requestIsCurrent("taskDetail", request)) {
      S.taskDetail.loading = false;
      render();
    }
  }
}

async function loadDocumentList(kind, page = 1) {
  const state = kind === "direction" ? S.direction : S.waiting;
  const requestKey = kind === "direction" ? "direction" : "waiting";
  const path =
    kind === "direction"
      ? "/api/dashboard/today/needs-direction"
      : "/api/dashboard/waiting-documents";
  const request = beginRequest(requestKey);
  state.items = [];
  state.meta = null;
  state.loading = true;
  state.error = "";
  render();
  try {
    const result = await api(`${path}?page=${page}&page_size=${PAGE_SIZE}`, {
      auth: true,
    });
    if (requestIsCurrent(requestKey, request)) {
      state.items = result.items || [];
      state.meta = result.meta || null;
    }
  } catch (error) {
    if (requestIsCurrent(requestKey, request)) {
      state.error = error.message;
      if (error.status === 403 || error.status === 404) {
        state.items = [];
        state.meta = null;
      }
    }
  } finally {
    if (requestIsCurrent(requestKey, request)) {
      state.loading = false;
      render();
    }
  }
}

async function loadSignatures(page = 1) {
  const request = beginRequest("signatures");
  S.signatures = {
    ...S.signatures,
    items: [],
    meta: null,
    loading: true,
    error: "",
  };
  render();
  try {
    const result = await api(
      `/api/dashboard/today/pending-signatures?page=${page}&page_size=${PAGE_SIZE}`,
      { auth: true },
    );
    if (requestIsCurrent("signatures", request)) {
      S.signatures.items = result.items || [];
      S.signatures.meta = result.meta || null;
    }
  } catch (error) {
    if (requestIsCurrent("signatures", request)) {
      S.signatures.error = error.message;
      if (error.status === 403 || error.status === 404) {
        S.signatures.items = [];
        S.signatures.meta = null;
      }
    }
  } finally {
    if (requestIsCurrent("signatures", request)) {
      S.signatures.loading = false;
      render();
    }
  }
}

async function loadDocumentDetail(documentId) {
  const request = beginRequest("document");
  S.document = { data: null, loading: true, error: "" };
  render();
  try {
    const data = await api(`/api/documents/${encodeURIComponent(documentId)}`, {
      auth: true,
    });
    if (requestIsCurrent("document", request)) S.document.data = data;
  } catch (error) {
    if (requestIsCurrent("document", request)) {
      S.document.error = error.message;
      if (error.status === 403 || error.status === 404) S.document.data = null;
    }
  } finally {
    if (requestIsCurrent("document", request)) {
      S.document.loading = false;
      render();
    }
  }
}

function loadCurrentData() {
  loadTodayData();
  void loadTaskList();
}

function loadCurrentView() {
  if (S.view === "today") loadTodayData();
  if (S.view === "mine" || S.view === "tasks") void loadTaskList();
  if (S.view === "docs") {
    void loadDocumentList(S.params.kind || "waiting", Number(S.params.page) || 1);
  }
  if (S.view === "appr") void loadSignatures(Number(S.params.page) || 1);
  if (S.view === "doc") void loadDocumentDetail(S.params.id);
  if (S.view === "task") void loadTaskDetail(S.params.id);
  if (S.view === "notifications") {
    void loadNotifications({ pageSize: PAGE_SIZE });
  }
}

function snapshot() {
  const params = { ...S.params };
  if (S.view === "docs") {
    const state = params.kind === "direction" ? S.direction : S.waiting;
    params.page = state.meta?.page || params.page || 1;
  } else if (S.view === "appr") {
    params.page = S.signatures.meta?.page || params.page || 1;
  }
  return {
    view: S.view,
    params,
    filters: { ...S.filters },
  };
}

function navigate(view, params = {}) {
  S.navigationVersion++;
  S.view = view;
  S.params = { ...params };
  S.back = null;
  S.menuOpen = false;
  S.authError = "";
  if (view === "tasks" || view === "mine") {
    S.params.page = Math.max(1, Number(S.params.page) || 1);
    S.filters = {
      status: S.params.status || "",
      deadline_state: S.params.deadline_state || "",
      field_id: S.params.field_id || "",
      keyword: S.params.keyword || "",
    };
  }
  render();
  window.scrollTo(0, 0);
  loadCurrentView();
}

function goTo(view, params = {}) {
  S.back = snapshot();
  S.navigationVersion++;
  S.view = view;
  S.params = { ...params };
  render();
  window.scrollTo(0, 0);
  loadCurrentView();
}

function goBack() {
  if (!S.back) return navigate("today");
  const previous = S.back;
  S.back = null;
  S.navigationVersion++;
  S.view = previous.view;
  S.params = previous.params;
  S.filters = previous.filters;
  render();
  loadCurrentView();
}

async function startSession(data, { alreadyTransitioned = false } = {}) {
  if (!alreadyTransitioned) beginIdentityTransition();
  applySession(data);
  S.authError = "";
  S.view = "today";
  S.params = {};
  S.back = null;
  S.menuOpen = false;
  render();
  loadCurrentData();
}

async function doLogin(event) {
  event.preventDefault();
  const username = $("#un")?.value.trim();
  const password = $("#pw")?.value;
  if (!username || !password) {
    S.authError = "Nhập tài khoản và mật khẩu.";
    render();
    return;
  }
  S.authBusy = true;
  S.authError = "";
  render();
  try {
    const data = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    await startSession(data);
  } catch (error) {
    S.authError = error.message;
  } finally {
    S.authBusy = false;
    render();
  }
}

async function restorePreviousSession(token, message) {
  if (!token || S.sessionId !== token) {
    S.authError = message;
    render();
    return;
  }
  const identityVersion = S.identityVersion;
  try {
    const context = await api("/api/auth/me", { auth: true, token });
    if (S.sessionId !== token || S.identityVersion !== identityVersion) return;
    applySession(context);
    S.view = "today";
    S.authError = message;
    render();
    loadCurrentData();
  } catch (error) {
    if (
      S.sessionId === token &&
      S.identityVersion === identityVersion &&
      error.status !== 401
    ) {
      S.authError = error.message;
      render();
    }
  }
}

async function quickLogin(roleId, userId) {
  const previousToken = S.sessionId;
  beginIdentityTransition();
  const identityVersion = S.identityVersion;
  if (previousToken) {
    S.view = "today";
  }
  S.authBusy = true;
  S.authError = "";
  render();
  try {
    const data = await api("/api/auth/demo-login", {
      method: "POST",
      auth: Boolean(previousToken),
      body: JSON.stringify({ role_id: roleId, user_id: userId }),
    });
    if (identityVersion !== S.identityVersion) return;
    await startSession(data, { alreadyTransitioned: true });
  } catch (error) {
    if (identityVersion !== S.identityVersion) return;
    await restorePreviousSession(previousToken, error.message);
  } finally {
    if (identityVersion === S.identityVersion) {
      S.authBusy = false;
      render();
    }
  }
}

async function pickRole(roleId) {
  const previousToken = S.sessionId;
  beginIdentityTransition();
  const identityVersion = S.identityVersion;
  S.view = "today";
  S.authBusy = true;
  S.menuOpen = false;
  S.authError = "";
  render();
  try {
    const data = await api("/api/auth/switch-role", {
      method: "POST",
      auth: true,
      body: JSON.stringify({ role_id: Number(roleId) }),
    });
    if (identityVersion !== S.identityVersion) return;
    await startSession(data, { alreadyTransitioned: true });
    showToast(`Đã đổi sang vai trò ${S.activeRole.name}`);
  } catch (error) {
    if (identityVersion !== S.identityVersion) return;
    await restorePreviousSession(previousToken, error.message);
  } finally {
    if (identityVersion === S.identityVersion) {
      S.authBusy = false;
      render();
    }
  }
}

async function logout() {
  const previousToken = S.sessionId;
  beginIdentityTransition();
  sessionStorage.removeItem("qlvhxh.session_id");
  S.sessionId = null;
  S.user = null;
  S.activeRole = null;
  S.availableRoles = [];
  S.view = "login";
  S.params = {};
  S.back = null;
  S.menuOpen = false;
  S.authError = "";
  render();
  if (!previousToken) return;
  try {
    await api("/api/auth/logout", { method: "POST", auth: true, token: previousToken });
  } catch {
    showToast("Đã thoát khỏi giao diện nhưng chưa xác nhận thu hồi phiên.");
  }
}

async function loadDemoRoles() {
  try {
    const data = await api("/api/auth/demo-accounts");
    S.demoEnabled = Boolean(data.demo_mode);
    S.demoRoles = S.demoEnabled ? data.roles || [] : [];
    S.demoError = "";
  } catch (error) {
    S.demoEnabled = false;
    S.demoRoles = [];
    S.demoError = error.message;
  }
  if (!S.user) render();
}

async function initialize() {
  void loadDemoRoles();
  const sessionId = sessionStorage.getItem("qlvhxh.session_id");
  if (!sessionId) {
    render();
    return;
  }
  beginIdentityTransition();
  S.sessionId = sessionId;
  const identityVersion = S.identityVersion;
  try {
    const context = await api("/api/auth/me", { auth: true });
    if (S.identityVersion !== identityVersion || S.sessionId !== sessionId) return;
    applySession(context);
    S.view = "today";
    render();
    loadCurrentData();
  } catch (error) {
    if (S.sessionId === sessionId && S.identityVersion === identityVersion) {
      sessionStorage.removeItem("qlvhxh.session_id");
      S.sessionId = null;
      S.user = null;
      S.activeRole = null;
      S.availableRoles = [];
      S.authError = error.status === 401 ? "" : error.message;
      render();
    }
  }
}

async function saveTask(form) {
  const task = S.taskDetail.data;
  if (!task || S.savingTask) return;
  const status = form.querySelector('input[name="new_status"]:checked')?.value;
  const progress = Number(form.querySelector("#pr")?.value);
  const note = form.querySelector("#nt")?.value.trim() || "";
  if (!["IN_PROGRESS", "DONE"].includes(status)) {
    S.taskDetail.error = "Chọn trạng thái tiến độ hợp lệ.";
    return render();
  }
  if (status === "IN_PROGRESS" && (!Number.isInteger(progress) || progress < 0 || progress > 99)) {
    S.taskDetail.error = "Tiến độ phải từ 0 đến 99%; chọn Hoàn thành cho 100%.";
    return render();
  }

  const request = beginRequest("saveTask");
  S.savingTask = true;
  S.taskDetail.error = "";
  S.conflictReload = false;
  render();
  try {
    await api(`/api/tasks/${encodeURIComponent(task.task_id)}/progress`, {
      method: "PATCH",
      auth: true,
      body: JSON.stringify({
        new_status: status,
        progress_percent: status === "DONE" ? 100 : progress,
        note,
        row_ver: task.row_ver,
      }),
    });
    if (!requestIsCurrent("saveTask", request, true)) return;
    if (S.navigationVersion === request.navigationVersion) {
      showToast("Đã cập nhật tiến độ.");
      void loadDashboard({ background: true });
      void loadTaskList();
      void loadTaskDetail(task.task_id);
      void loadNotifications({ pageSize: S.notifications.pageSize });
    }
  } catch (error) {
    if (requestIsCurrent("saveTask", request)) {
      S.taskDetail.error = error.message;
      if (error.status === 409) {
        S.conflictReload = true;
        S.taskDetail.error =
          "Nhiệm vụ đã được cập nhật ở nơi khác. Tải lại chi tiết trước khi tiếp tục.";
      }
      render();
    }
  } finally {
    if (requestIsCurrent("saveTask", request, true)) {
      S.savingTask = false;
      render();
    }
  }
}

async function markNotification(notificationId, navigationTarget) {
  const request = beginRequest("markNotification");
  try {
    await api(
      `/api/notifications/${encodeURIComponent(notificationId)}/read`,
      { method: "PATCH", auth: true },
    );
    if (!requestIsCurrent("markNotification", request, true)) return;
    void loadDashboard({ background: true });
    if (S.navigationVersion !== request.navigationVersion) {
      void loadNotifications({ pageSize: S.notifications.pageSize });
      return;
    }
    await loadNotifications({ pageSize: S.notifications.pageSize });
    if (S.navigationVersion !== request.navigationVersion) return;
    const target = parseNavigationTarget(navigationTarget);
    if (target) goTo(target.view, target.params);
    else showToast("Đã đánh dấu đã đọc; thông báo không có đích được phép mở.");
  } catch (error) {
    if (requestIsCurrent("markNotification", request)) {
      S.notifications.error = error.message;
      render();
    }
  }
}

async function markAllNotifications() {
  const request = beginRequest("markAllNotifications");
  S.notifications.error = "";
  render();
  try {
    await api("/api/notifications/read-all", { method: "POST", auth: true });
    if (!requestIsCurrent("markAllNotifications", request, true)) return;
    void loadDashboard({ background: true });
    if (S.navigationVersion !== request.navigationVersion) {
      void loadNotifications({ pageSize: S.notifications.pageSize });
      return;
    }
    await loadNotifications({ pageSize: S.notifications.pageSize });
  } catch (error) {
    if (requestIsCurrent("markAllNotifications", request)) {
      S.notifications.error = error.message;
      render();
    }
  }
}

function parseNavigationTarget(value) {
  if (typeof value !== "string") return null;
  const taskMatch = /^\/api\/tasks\/([1-9]\d*)$/.exec(value);
  if (taskMatch) return { view: "task", params: { id: taskMatch[1] } };
  const documentMatch = /^\/api\/documents\/([1-9]\d*)$/.exec(value);
  if (documentMatch) return { view: "doc", params: { id: documentMatch[1] } };
  return null;
}

async function submitQuestion(form) {
  const input = form.querySelector("#q");
  if (input) input.value = "";
  S.questionMessage =
    "Hỏi tình hình là giao diện Sprint 1. Câu trả lời theo dữ liệu và quyền sẽ được triển khai ở Sprint 3.";
  render();
}

function onFilterChange(key, value) {
  S.filters[key] = value;
  S.params.page = 1;
  void loadTaskList();
}

function onTaskSearch(form) {
  const input = form.querySelector("[name=keyword]");
  S.filters.keyword = input?.value.trim() || "";
  S.params.page = 1;
  void loadTaskList();
}

function pagination(meta, actionName) {
  if (!meta) return "";
  const page = Number(meta.page) || 1;
  const pageSize = Number(meta.page_size) || PAGE_SIZE;
  const total = Number(meta.total_rows) || 0;
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  return `<div class="row pagination"><span class="mu">Trang ${page} · ${total} kết quả</span><span><button class="btn" data-action="${actionName}" data-delta="-1" ${page <= 1 ? "disabled" : ""}>Trước</button> <button class="btn" data-action="${actionName}" data-delta="1" ${page >= lastPage ? "disabled" : ""}>Sau</button></span></div>`;
}

function statusPill(status, color = "") {
  const label = TASK_STATUSES[status] || DOCUMENT_STATUSES[status] || status || "—";
  return `<span class="pill ${color}">${esc(label)}</span>`;
}

function taskFilterForm() {
  return `<form class="flt" data-form="task-search">
    <select aria-label="Trạng thái" data-filter="status">
      <option value="">Mọi trạng thái</option>
      ${TASK_FILTER_STATUSES.map((status) => `<option value="${status}" ${S.filters.status === status ? "selected" : ""}>${TASK_STATUSES[status]}</option>`).join("")}
    </select>
    <select aria-label="Hạn xử lý" data-filter="deadline_state">
      <option value="">Mọi hạn</option>
      ${DEADLINE_FILTERS.map((state) => `<option value="${state}" ${S.filters.deadline_state === state ? "selected" : ""}>${DEADLINE_LABELS[state]}</option>`).join("")}
    </select>
    <select aria-label="Lĩnh vực" data-filter="field_id">
      <option value="">Mọi lĩnh vực</option>
      ${Object.entries(FIELD_NAMES).map(([id, name]) => `<option value="${id}" ${S.filters.field_id === id ? "selected" : ""}>${esc(name)}</option>`).join("")}
    </select>
    <input type="text" name="keyword" aria-label="Từ khóa" placeholder="Tìm mã hoặc tiêu đề" value="${esc(S.filters.keyword)}">
    <button class="btn" type="submit">Lọc</button>
  </form>`;
}

function taskListView() {
  if (S.taskList.loading) return `<div class="pn"><div class="empty">Đang tải nhiệm vụ...</div></div>`;
  if (S.taskList.error && !S.taskList.meta) {
    return `<div class="err" role="alert">${esc(S.taskList.error)} <button class="btn" data-action="retry-task-list">Thử lại</button></div>`;
  }
  const all = taskScope() === "all";
  const items = S.taskList.items;
  return `${taskFilterForm()}${S.taskList.error ? `<div class="err" role="alert">${esc(S.taskList.error)}</div>` : ""}
    <div class="pn">${items.length ? items.map((task) => `
      <button class="row" data-action="open-task" data-id="${esc(task.task_id)}">
        <b>${esc(task.title)}</b>${statusPill(task.deadline_state, task.deadline_state === "OVERDUE" ? "rd" : task.deadline_state === "DUE_SOON" ? "am" : "")}
        <span class="mu">${esc(task.task_code)} · ${esc(task.field_name || FIELD_NAMES[task.field_id] || "")} · Giao bởi ${esc(task.assigned_by_name || "")}${all ? ` · Xử lý: ${esc(task.assignee_name || "")}` : ""} · ${esc(task.deadline_label || DEADLINE_LABELS[task.deadline_state] || "")}</span>
        <span style="display:flex;gap:8px;align-items:center"><span class="bar" aria-label="Tiến độ ${task.progress_percent}%"><i style="width:${Math.max(0, Math.min(100, task.progress_percent))}%"></i></span>${statusPill(task.status, task.status === "DONE" ? "gr" : "")}</span>
      </button>`).join("") : `<div class="empty">Không có nhiệm vụ phù hợp bộ lọc ở trang này.</div>`}
      ${pagination(S.taskList.meta, "task-page")}
    </div>`;
}

function listState(state, retryAction, emptyText, rows, kind) {
  if (state.loading && !state.meta) {
    return `<div class="pn"><div class="empty">Đang tải...</div></div>`;
  }
  if (state.error && !state.meta) {
    return `<div class="pn"><div class="empty err" role="alert">${esc(state.error)} <button class="btn" data-action="${retryAction}">Thử lại</button></div></div>`;
  }
  if (!state.items.length) {
    return `<div class="pn">${state.error ? `<div class="err" role="alert">${esc(state.error)}</div>` : ""}<div class="empty">${emptyText}</div>${listPagination(state.meta, kind)}</div>`;
  }
  return `<div class="pn">${state.error ? `<div class="err" role="alert">${esc(state.error)}</div>` : ""}${rows}
    ${listPagination(state.meta, kind)}
  </div>`;
}

function listPagination(meta, kind) {
  if (!meta) return "";
  const page = Number(meta.page) || 1;
  const pageSize = Number(meta.page_size) || PAGE_SIZE;
  const total = Number(meta.total_rows) || 0;
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const approvalTotal = kind === "signatures" && meta.approval_request_total !== undefined
    ? ` · ${Number(meta.approval_request_total)} lượt trình`
    : "";
  return `<div class="row pagination"><span class="mu">Trang ${page} · ${total} văn bản${approvalTotal}</span>
    <span><button class="btn" data-action="list-page" data-kind="${kind}" data-delta="-1" ${page <= 1 ? "disabled" : ""}>Trước</button>
    <button class="btn" data-action="list-page" data-kind="${kind}" data-delta="1" ${page >= lastPage ? "disabled" : ""}>Sau</button></span></div>`;
}

function documentRows(items, { direction = false } = {}) {
  return items.map((item) => {
    const reference = item.reference || item.symbol || `Văn bản ${item.document_id}`;
    const reason = direction
      ? "Cần chỉ đạo"
      : item.reason || REASON_LABELS[item.reason_code] || item.reason_code || "";
    const actor = item.returned_by_name
      ? `Trả bởi ${item.returned_by_name}`
      : item.from_user_name
        ? `Gửi bởi ${item.from_user_name}`
        : "";
    return `<button class="row" data-action="open-document" data-id="${esc(item.document_id)}">
      <b>${esc(reference)} ${item.security_level && item.security_level !== "NORMAL" ? `<span class="pill rd">${esc(item.security_level)}</span>` : ""}</b>
      <span>${item.due_date ? `Hạn ${formatDate(item.due_date)}` : "Không đặt hạn"}</span>
      <span class="mu">${esc(item.summary)} · ${esc(reason)}${actor ? ` · ${esc(actor)}` : ""}</span>
      ${item.instruction ? `<span class="mu">Chỉ đạo: ${esc(item.instruction)}</span>` : ""}
      ${item.reason_detail ? `<span class="mu">Ý kiến trả lại: ${esc(item.reason_detail)}</span>` : ""}
      ${statusPill(item.status)}
    </button>`;
  }).join("");
}

function documentListView() {
  const kind = S.params.kind === "direction" ? "direction" : "waiting";
  const state = kind === "direction" ? S.direction : S.waiting;
  const retryAction = kind === "direction" ? "retry-direction" : "retry-waiting";
  const empty = kind === "direction"
    ? "Không có văn bản nào cần chỉ đạo."
    : "Không có hồ sơ nào đang chờ bạn xử lý.";
  return listState(
    state,
    retryAction,
    empty,
    documentRows(state.items, { direction: kind === "direction" }),
    kind,
  );
}

function signatureListView() {
  return listState(
    S.signatures,
    "retry-signatures",
    "Không có hồ sơ nào đang chờ ký.",
    S.signatures.items.map((item) => `
      <button class="row" data-action="open-document" data-id="${esc(item.document_id)}">
        <b>${esc(item.reference || `Văn bản ${item.document_id}`)}</b>${statusPill(item.status, "am")}
        <span class="mu">${esc(item.summary)} · Trình bởi ${esc(item.submitted_by_name)} · Người duyệt ${esc(item.approver_name)}</span>
        <span class="mu">${formatDateTime(item.submitted_at)} · ${Number(item.approval_request_count) || 0} lượt trình</span>
      </button>`).join(""),
    "signatures",
  );
}

function attachmentRows(items) {
  if (!items?.length) return "Không có tệp đính kèm.";
  return `<ul>${items.map((item) => `
    <li>${esc(item.original_name)} · ${esc(item.mime_type)} · ${formatBytes(item.size_bytes)} · ${esc(item.uploaded_by_name || "—")} · ${formatDateTime(item.uploaded_at)}${item.version_no ? ` · Phiên bản ${esc(item.version_no)}` : ""}</li>`).join("")}</ul>`;
}

function documentDetailView() {
  const state = S.document;
  if (state.loading) return `<div class="pn"><div class="empty">Đang tải chi tiết văn bản...</div></div>`;
  if (state.error || !state.data) {
    return `<div class="pn"><div class="empty">${state.error ? `<span class="err" role="alert">${esc(state.error)}</span>` : "Không tìm thấy văn bản."}<br><button class="btn" data-action="retry-document">Thử lại</button></div></div>`;
  }
  const document = state.data;
  const fields = [
    ["Trích yếu", document.summary],
    ["Chiều văn bản", document.direction],
    ["Trạng thái", DOCUMENT_STATUSES[document.status] || document.status],
    ["Mức độ", document.security_level],
    ["Độ khẩn", document.urgency],
    ["Lĩnh vực", document.field_name],
    ["Loại văn bản", document.document_type_name],
    ["Cơ quan ban hành", document.issuing_org_name],
    ["Người tạo", document.created_by_name],
    ["Người ký", document.signed_by_name],
    ["Người phát hành", document.issued_by_name],
    ["Ngày đến", formatDateTime(document.received_at)],
    ["Ngày ban hành", formatDate(document.issued_date)],
    ["Hạn xử lý", formatDate(document.due_date)],
    ["Ý kiến chỉ đạo", document.instruction],
  ].filter(([, value]) => value !== null && value !== undefined && value !== "");
  return `<div class="pn"><h2>${esc(document.reference || `Văn bản ${document.document_id}`)}</h2>
    <dl class="kv">${fields.map(([label, value]) => `<dt>${esc(label)}</dt><dd>${esc(value)}</dd>`).join("")}
      <dt>Tệp đính kèm</dt><dd>${attachmentRows(document.attachments)}</dd>
    </dl><div class="fm"><span class="mu">Chỉ xem metadata. Tải tệp và chỉnh sửa văn bản thuộc Sprint 2.</span></div></div>`;
}

function taskDetailView() {
  const state = S.taskDetail;
  if (state.loading) return `<div class="pn"><div class="empty">Đang tải chi tiết nhiệm vụ...</div></div>`;
  if (state.error || !state.data) {
    return `<div class="pn"><div class="empty">${state.error ? `<span class="err" role="alert">${esc(state.error)}</span>` : "Không tìm thấy nhiệm vụ."}<br><button class="btn" data-action="retry-task">Thử lại</button></div></div>`;
  }
  const task = state.data;
  const finished = ["DONE", "CANCELLED"].includes(task.status);
  const attachments = task.attachments || [];
  const detail = [
    ["Mã", task.task_code],
    ["Lĩnh vực", task.field_name || FIELD_NAMES[task.field_id]],
    ["Người giao", task.assigned_by_name],
    ["Người xử lý", task.assignee_name],
    ["Ưu tiên", PRIORITY_LABELS[task.priority] || task.priority],
    ["Thời gian", `${formatDate(task.start_date)} – ${formatDate(task.due_date)}`],
    ["Nội dung", task.description || "Chưa có mô tả"],
    ["Tệp đính kèm", attachments.length ? attachments.map((item) => esc(item.original_name)).join(", ") : "Không có"],
    ["Tiến độ", `${task.progress_percent}%`],
  ];
  return `<div class="cols"><div class="pn"><h2>${esc(task.title)} ${statusPill(task.deadline_state, task.deadline_state === "OVERDUE" ? "rd" : task.deadline_state === "DUE_SOON" ? "am" : "")}</h2>
    <dl class="kv">${detail.map(([label, value]) => `<dt>${esc(label)}</dt><dd>${esc(value)}</dd>`).join("")}</dl></div>
    <div><div class="pn"><h2>Cập nhật tiến độ</h2>${finished ? `<div class="empty">Nhiệm vụ đã kết thúc, không thể cập nhật.</div>` : task.is_mine ? `
      <form class="fm" data-form="progress">
        <label><input type="radio" name="new_status" value="IN_PROGRESS" checked> Đang làm</label>
        <label><input type="radio" name="new_status" value="DONE"> Hoàn thành</label>
        <label>Tiến độ <input type="range" id="pr" min="0" max="99" step="1" value="${Math.min(99, task.progress_percent)}"><b data-progress-value>${Math.min(99, task.progress_percent)}%</b></label>
        <textarea id="nt" rows="3" maxlength="1000" placeholder="Ghi chú kết quả hoặc vướng mắc"></textarea>
        ${state.error ? `<div class="err" role="alert">${esc(state.error)}</div>` : ""}
        ${S.conflictReload ? `<div><button class="btn" type="button" data-action="reload-task">Tải lại nhiệm vụ</button></div>` : ""}
        <button class="btn p" type="submit" ${S.savingTask ? "disabled" : ""}>${S.savingTask ? "Đang lưu..." : "Lưu cập nhật"}</button>
      </form>` : `<div class="empty">Chỉ người được giao mới cập nhật tiến độ. Chế độ chỉ đọc.</div>`}</div>
      <div class="pn" style="margin-top:16px"><h2>Lịch sử cập nhật</h2>${task.updates?.length ? task.updates.map((update) => `
        <div class="row"><span>${esc(TASK_STATUSES[update.old_status] || update.old_status)} → ${esc(TASK_STATUSES[update.new_status] || update.new_status)}, ${Number(update.progress_percent)}%${update.note ? ` · ${esc(update.note)}` : ""}</span>
        <span class="mu">${esc(update.updated_by_name || "")} · ${formatDateTime(update.created_at)}</span></div>`).join("") : `<div class="empty">Chưa có cập nhật nào.</div>`}</div>
    </div></div>`;
}

function notificationRows(items) {
  return items.map((item) => `
    <button class="row" data-action="open-notification"
      data-notification-id="${esc(item.notification_id)}"
      data-navigation-target="${esc(item.navigation_target || "")}">
      <span style="${item.is_read ? "" : "font-weight:700"}">${item.is_read ? "" : '<i class="dot"></i>'}${esc(item.title)}</span>
      <span class="mu">${formatDateTime(item.created_at)}</span>
      <span class="mu" style="grid-column:1/-1">${esc(item.message || "")}</span>
    </button>`).join("");
}

function notificationPanel({ compact = false } = {}) {
  const state = S.notifications;
  const items = state.items;
  const total = Number(state.meta?.total_rows) || 0;
  const hasMore = items.length < total;
  if (state.loading && !state.meta) {
    return `<div class="pn"><div class="empty">Đang tải thông báo...</div></div>`;
  }
  if (state.error && !state.meta) {
    return `<div class="pn"><div class="empty err" role="alert">${esc(state.error)}<br><button class="btn" data-action="retry-notifications">Thử lại</button></div></div>`;
  }
  const shown = compact ? items.slice(0, 5) : items;
  return `<div class="pn"><h2>Thông báo ${state.unreadTotal ? statusPill(`${state.unreadTotal} chưa đọc`, "rd") : ""}
      <button class="btn" data-action="mark-all" ${state.unreadTotal ? "" : "disabled"}>Đánh dấu đã đọc</button>
    </h2>
    ${compact ? "" : `<label class="mu">Lọc trạng thái <select data-notification-filter aria-label="Lọc thông báo">
      <option value="all" ${state.readFilter === "all" ? "selected" : ""}>Tất cả</option>
      <option value="false" ${state.readFilter === "false" ? "selected" : ""}>Chưa đọc</option>
      <option value="true" ${state.readFilter === "true" ? "selected" : ""}>Đã đọc</option>
    </select></label>`}
    ${state.error ? `<div class="err" role="alert">${esc(state.error)}</div>` : ""}
    ${shown.length ? notificationRows(shown) : `<div class="empty">Chưa có thông báo.</div>`}
    ${hasMore ? `<div class="row"><span class="mu">Đã tải ${shown.length} / ${total}</span><button class="btn" data-action="load-more-notifications" ${state.loading ? "disabled" : ""}>${state.loading ? "Đang tải..." : "Tải thêm"}</button></div>` : ""}
  </div>`;
}

function questionPanel() {
  const suggestions = isLeader()
    ? ["Việc nào đang quá hạn?", "Hồ sơ nào đang chờ ký?", "Tiến độ từng lĩnh vực hôm nay?"]
    : ["Việc nào của tôi sắp đến hạn?", "Hồ sơ nào đang chờ xử lý?", "Tôi còn bao nhiêu việc quá hạn?"];
  return `<div class="pn" style="margin-top:16px"><h2>Hỏi tình hình</h2>
    <form class="ask" data-form="question"><input type="text" id="q" placeholder="Nhập câu hỏi (tính năng trả lời ở Sprint 3)"><button class="btn p" type="submit">Gửi</button></form>
    <div class="chips">${suggestions.map((question) => `<button type="button" data-action="question-suggestion" data-question="${esc(question)}">${esc(question)}</button>`).join("")}</div>
    <div class="mu" style="padding:0 18px 16px" aria-live="polite">${esc(S.questionMessage || "Hỏi tình hình hiện chỉ là giao diện. Trả lời dựa trên dữ liệu và quyền sẽ có ở Sprint 3.")}</div>
  </div>`;
}

function isLeader() {
  return S.activeRole?.role_level === "LEADER";
}

function addCard(cards, label, value, className = "", action = "", detail = "") {
  if (value === null || value === undefined) return;
  const content = `<strong>${esc(value)}</strong><span>${esc(label)}${detail ? ` · ${esc(detail)}` : ""}</span>`;
  cards.push(action
    ? `<button class="cell ${className}" data-action="${action}">${content}</button>`
    : `<div class="cell ${className}" aria-disabled="true">${content} <span class="tag">Sprint 2</span></div>`);
}

function cardsView() {
  const cards = S.dashboard.data?.cards;
  if (!cards) return "";
  const html = [];
  addCard(html, "Hồ sơ chờ ký", cards.pending_sign_documents, "", "open-signatures",
    cards.pending_sign_approval_requests == null ? "" : `${cards.pending_sign_approval_requests} lượt trình`);
  addCard(html, "Việc quá hạn", cards.overdue_tasks, "rd", "open-overdue");
  addCard(html, "Việc sắp hạn", cards.due_soon_tasks, "am", "open-due-soon");
  addCard(html, "Văn bản cần chỉ đạo", cards.need_direction_docs, "", "open-direction");
  addCard(html, "Hồ sơ chờ tôi", cards.waiting_me, "", "open-waiting");
  addCard(html, "Đề xuất gia hạn chờ duyệt", cards.pending_extensions);
  addCard(html, "Việc đang giao cho tôi", cards.my_open_tasks, "", "open-mine");
  return { html: `<div class="band">${html.join("")}</div>` };
}

function taskScopeLabel(scope) {
  if (scope === "DEPARTMENT") return "Toàn phòng";
  if (scope === "PERSONAL") return "Cá nhân";
  return esc(scope || "");
}

function dashboardView() {
  const state = S.dashboard;
  const cardData = cardsView();
  const date = state.data ? formatDate(state.data.effective_date) : "";
  const waitingItems = S.waiting.items.slice(0, 4);
  const dashboardStatus = state.loading && !state.data
    ? `<div class="pn"><div class="empty">Đang tải dashboard...</div></div>`
    : state.error && !state.data
      ? `<div class="pn"><div class="empty err" role="alert">${esc(state.error)}<br><button class="btn" data-action="retry-dashboard">Thử lại</button></div></div>`
      : state.error
        ? `<div class="err" role="alert">${esc(state.error)}</div>`
        : "";
  return `${dashboardStatus}
    ${state.data ? `<p class="mu" style="margin:-8px 0 12px">${esc(date)} · Số liệu ${taskScopeLabel(state.data.scope)}</p>${cardData.html}` : ""}
    <div class="cols"><div>
      <div class="pn"><h2>Hồ sơ chờ tôi <button class="btn" data-action="open-waiting">Xem tất cả</button></h2>
        ${S.waiting.loading && !S.waiting.meta ? `<div class="empty">Đang tải hồ sơ...</div>` : S.waiting.error && !S.waiting.meta
          ? `<div class="empty err" role="alert">${esc(S.waiting.error)}<br><button class="btn" data-action="retry-waiting">Thử lại</button></div>`
          : waitingItems.length ? documentRows(waitingItems) : `<div class="empty">Không có hồ sơ nào đang chờ bạn.</div>`}
      </div>${questionPanel()}
    </div><div>${notificationPanel({ compact: true })}</div></div>`;
}

function notificationView() {
  return `${notificationPanel()}${S.notifications.meta ? `<div class="mu" style="padding:10px">Đã tải ${S.notifications.items.length} / ${S.notifications.meta.total_rows} thông báo.</div>` : ""}`;
}

function loginView() {
  return `<div class="lg"><section><h1 style="font-size:24px;line-height:1.25;margin:0 0 6px">Quản lý Phòng Văn hóa – Xã hội</h1>
      <p class="mu" style="margin:0 0 18px">Đăng nhập để xem việc hôm nay, thông báo và hồ sơ đang chờ bạn.</p>
      <form data-form="login" novalidate><label>Tài khoản<input type="text" id="un" autocomplete="username"></label>
        <label>Mật khẩu<input type="password" id="pw" autocomplete="current-password"></label>
        ${S.authError ? `<div class="err" role="alert">${esc(S.authError)}</div>` : ""}
        <button class="btn p" type="submit" ${S.authBusy ? "disabled" : ""}>${S.authBusy ? "Đang xử lý..." : "Đăng nhập"}</button></form>
    </section><section><div class="pill am">Tài khoản trình diễn từ máy chủ</div>
      <h2 style="font-size:16px;margin:8px 0 0">Chọn nhanh vai trò được cấp</h2>
      <p class="mu" style="margin:2px 0 0">Các vai trò và tài khoản mẫu do API cung cấp.</p>
      ${S.demoError ? `<div class="err" role="alert">${esc(S.demoError)}</div>` : ""}
      <div class="roles">${S.demoRoles.map((role) => `<button class="rc ${role.role_level === "LEADER" ? "ld" : ""}" data-action="quick-login" data-role-id="${esc(role.role_id)}" data-user-id="${esc(role.user_id)}" ${S.authBusy ? "disabled" : ""}>
        <b>${esc(role.role_name)}</b><div class="mu">${esc(role.full_name)}</div>
      </button>`).join("") || '<div class="empty">Không có vai trò trình diễn khả dụng.</div>'}</div>
    </section></div>`;
}

function demoBar() {
  return `<div class="demo"><b>Chế độ trình diễn</b>
    ${S.demoEnabled ? S.demoRoles.map((role) => `<button class="chip ${S.user?.user_id === role.user_id && S.activeRole?.role_id === role.role_id ? "on" : ""}"
      data-action="quick-login" data-role-id="${esc(role.role_id)}" data-user-id="${esc(role.user_id)}" ${S.authBusy ? "disabled" : ""}>${esc(role.role_name)} · ${esc(role.full_name)}</button>`).join("") : ""}
    ${S.demoError ? `<span class="demo-note">${esc(S.demoError)}</span>` : ""}
  </div>`;
}

function sideBar() {
  const cards = S.dashboard.data?.cards || {};
  const navButton = (view, label, badge = "") => `<button class="nv ${S.view === view ? "on" : ""}" data-action="navigate" data-view="${view}">${label}${badge}</button>`;
  const sprintButton = (label, sprint) => `<button class="nv dim" type="button" disabled>${label}<span class="tag">S${sprint}</span></button>`;
  const waitingCount = cards.waiting_me;
  return `<aside><div class="brand">Phòng Văn hóa – Xã hội</div><div class="grp">Công việc</div>
    ${navButton("today", "Hôm nay")}
    ${navButton("mine", "Việc của tôi")}
    ${navButton("docs", "Hồ sơ chờ xử lý", waitingCount !== null && waitingCount !== undefined ? `<span class="bd">${esc(waitingCount)}</span>` : "")}
    ${S.dashboard.data && cards.pending_sign_documents !== null && cards.pending_sign_documents !== undefined ? navButton("appr", "Hồ sơ chờ ký", `<span class="bd">${esc(cards.pending_sign_documents)}</span>`) : ""}
    <div class="grp">Văn bản</div>${sprintButton("Văn bản đến", 2)}${sprintButton("Sổ và tra cứu văn bản", 2)}${sprintButton("Văn bản đi và soạn thảo", 2)}
    <div class="grp">Điều hành</div>${sprintButton("Theo dõi nhiệm vụ", 3)}${isLeader() ? sprintButton("Tổng hợp giao ban", 3) : ""}${sprintButton("Lịch họp lãnh đạo", 3)}
  </aside>`;
}

const TITLES = {
  today: "Hôm nay",
  mine: "Việc của tôi",
  tasks: "Danh sách việc",
  docs: "Hồ sơ chờ xử lý",
  appr: "Hồ sơ chờ ký",
  doc: "Chi tiết hồ sơ",
  task: "Chi tiết nhiệm vụ",
  notifications: "Thông báo",
};

function topBar() {
  const unread = S.notifications.unreadTotal ?? S.dashboard.data?.cards?.unread_notifications ?? 0;
  return `<div class="top"><h1>${S.back ? '<button class="btn" data-action="back" aria-label="Quay lại">‹ Quay lại</button> ' : ""}${esc(S.params.title || TITLES[S.view] || "")}</h1>
    <button class="btn" data-action="navigate" data-view="notifications">Thông báo ${unread ? `<span class="bd">${esc(unread)}</span>` : ""}</button>
    <button class="btn" data-action="toggle-menu"><span class="mu">${esc(S.user?.full_name)} · </span>${esc(S.activeRole?.name)} ▾</button>
    <button class="btn" data-action="logout">Đăng xuất</button>
    ${S.menuOpen ? `<div class="pop"><div class="mu" style="padding:6px 8px">Vai trò được cấp cho tài khoản</div>
      ${S.availableRoles.map((role) => `<button data-action="switch-role" data-role-id="${esc(role.role_id)}" ${S.authBusy ? "disabled" : ""}>${S.activeRole?.role_id === role.role_id ? "✓ " : ""}${esc(role.name)}</button>`).join("")}
      ${S.availableRoles.length < 2 ? '<div class="mu" style="padding:6px 8px">Tài khoản này chỉ có một vai trò.</div>' : ""}
      ${S.authError ? `<div class="err" role="alert">${esc(S.authError)}</div>` : ""}
    </div>` : ""}
  </div>`;
}

function taskPage() {
  return taskListView();
}

function mainView() {
  if (S.view === "today") return dashboardView();
  if (S.view === "mine" || S.view === "tasks") return taskPage();
  if (S.view === "docs") return documentListView();
  if (S.view === "appr") return signatureListView();
  if (S.view === "doc") return documentDetailView();
  if (S.view === "task") return taskDetailView();
  if (S.view === "notifications") return notificationView();
  return dashboardView();
}

function render() {
  const app = $("#app");
  const authenticated = Boolean(S.user && S.sessionId);
  document.body.classList.toggle("login-view", !authenticated);
  app.innerHTML = authenticated
    ? `${demoBar()}<div class="app">${sideBar()}<main>${topBar()}${mainView()}</main></div>`
    : loginView();
}

function retryCurrentView() {
  if (S.view === "today") loadTodayData();
  else if (S.view === "mine" || S.view === "tasks") void loadTaskList();
  else if (S.view === "docs") void loadDocumentList(S.params.kind || "waiting");
  else if (S.view === "appr") void loadSignatures();
  else if (S.view === "doc") void loadDocumentDetail(S.params.id);
  else if (S.view === "task") void loadTaskDetail(S.params.id);
  else if (S.view === "notifications") void loadNotifications({ pageSize: PAGE_SIZE });
}

function onClick(event) {
  const target = event.target.closest("[data-action]");
  if (!target || target.disabled) return;
  const action = target.dataset.action;
  if (action === "navigate") {
    const view = target.dataset.view;
    if (view === "notifications") {
      S.notifications.pageSize = PAGE_SIZE;
      navigate(view);
    } else if (view === "docs") {
      navigate(view, { kind: "waiting" });
    } else {
      navigate(view);
    }
  } else if (action === "back") {
    goBack();
  } else if (action === "logout") {
    void logout();
  } else if (action === "toggle-menu") {
    S.menuOpen = !S.menuOpen;
    render();
  } else if (action === "quick-login") {
    void quickLogin(target.dataset.roleId, target.dataset.userId);
  } else if (action === "switch-role") {
    void pickRole(target.dataset.roleId);
  } else if (action === "open-task") {
    goTo("task", { id: target.dataset.id });
  } else if (action === "open-document") {
    goTo("doc", { id: target.dataset.id });
  } else if (action === "open-signatures") {
    navigate("appr");
  } else if (action === "open-direction") {
    navigate("docs", { kind: "direction" });
  } else if (action === "open-waiting") {
    navigate("docs", { kind: "waiting" });
  } else if (action === "open-overdue" || action === "open-due-soon") {
    const deadlineState = action === "open-overdue" ? "OVERDUE" : "DUE_SOON";
    navigate("tasks", {
      scope: S.dashboard.data?.scope === "DEPARTMENT" ? "all" : "mine",
      title: deadlineState === "OVERDUE" ? "Việc quá hạn" : "Việc sắp hạn",
      deadline_state: deadlineState,
    });
  } else if (action === "open-mine") {
    navigate("mine");
  } else if (action === "retry-dashboard") {
    void loadDashboard();
  } else if (action === "retry-waiting") {
    if (S.view === "today") void loadWaitingDocuments();
    else void loadDocumentList("waiting", S.params.page || S.waiting.meta?.page || 1);
  } else if (action === "retry-direction") {
    void loadDocumentList(
      "direction",
      S.params.page || S.direction.meta?.page || 1,
    );
  } else if (action === "retry-signatures") {
    void loadSignatures(S.params.page || S.signatures.meta?.page || 1);
  } else if (action === "retry-task-list") {
    void loadTaskList();
  } else if (action === "retry-task") {
    void loadTaskDetail(S.params.id);
  } else if (action === "reload-task") {
    void loadTaskDetail(S.params.id);
  } else if (action === "retry-document") {
    void loadDocumentDetail(S.params.id);
  } else if (action === "retry-notifications") {
    void loadNotifications({ pageSize: S.notifications.pageSize });
  } else if (action === "load-more-notifications") {
    void loadNotifications({ append: true, pageSize: S.notifications.pageSize });
  } else if (action === "mark-all") {
    void markAllNotifications();
  } else if (action === "open-notification") {
    void markNotification(
      target.dataset.notificationId,
      target.dataset.navigationTarget,
    );
  } else if (action === "task-page") {
    S.params.page = Math.max(1, (Number(S.params.page) || 1) + Number(target.dataset.delta));
    void loadTaskList();
  } else if (action === "list-page") {
    const kind = target.dataset.kind;
    const state =
      kind === "direction" ? S.direction : kind === "signatures" ? S.signatures : S.waiting;
    const page = Math.max(
      1,
      (Number(state.meta?.page) || 1) + Number(target.dataset.delta),
    );
    S.params.page = page;
    if (kind === "signatures") void loadSignatures(page);
    else void loadDocumentList(kind, page);
  } else if (action === "question-suggestion") {
    S.questionMessage =
      "Hỏi tình hình là giao diện Sprint 1. Câu trả lời theo dữ liệu và quyền sẽ có ở Sprint 3.";
    render();
    const input = $("#q");
    if (input) input.value = target.dataset.question || "";
  }
}

document.addEventListener("click", onClick);
document.addEventListener("change", (event) => {
  const filter = event.target.closest("[data-filter]");
  if (filter) onFilterChange(filter.dataset.filter, filter.value);
  if (event.target.matches("[data-notification-filter]")) {
    void loadNotifications({
      pageSize: PAGE_SIZE,
      readFilter: event.target.value,
    });
  }
  if (event.target.matches('input[name="new_status"]')) {
    const range = $("#pr");
    if (range) range.disabled = event.target.value === "DONE";
  }
});
document.addEventListener("input", (event) => {
  if (event.target.id === "pr") {
    const output = $("[data-progress-value]");
    if (output) output.textContent = `${event.target.value}%`;
  }
});
document.addEventListener("submit", (event) => {
  const form = event.target;
  if (form.matches('[data-form="login"]')) {
    void doLogin(event);
  } else if (form.matches('[data-form="task-search"]')) {
    event.preventDefault();
    onTaskSearch(form);
  } else if (form.matches('[data-form="progress"]')) {
    event.preventDefault();
    void saveTask(form);
  } else if (form.matches('[data-form="question"]')) {
    event.preventDefault();
    void submitQuestion(form);
  }
});

render();
void initialize();
