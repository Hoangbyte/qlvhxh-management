import { ROLES, SESSION_STORAGE_KEY } from "../config/constants.js";

/**
 * Trạng thái tập trung của ứng dụng Frontend QLVHXH.
 */
export const store = {
  // Phiên đăng nhập & phân quyền từ API /api/auth/*
  sessionId: null,
  user: null,
  roleCode: null,
  activeRole: null,
  availableRoles: [],
  activeDelegations: [],
  permissions: [],

  // Trạng thái điều hướng
  view: "login", // login | today | mine | tasks | docs | appr | task | doc
  params: {},
  backStack: null,
  rolePopoverOpen: false,
  showAllNotes: false,

  // Bộ lọc danh sách nhiệm vụ
  filters: {
    status: "",
    deadline: "",
    fieldId: "",
    keyword: "",
  },

  // Dữ liệu nhiệm vụ từ API /api/tasks
  taskItems: [],
  mineSummary: null,
  scopeSummary: null,
  taskDetail: null,
  taskLoading: false,
  detailLoading: false,
  taskError: "",
  taskRequestId: 0,
  detailRequestId: 0,
  conflictReload: false,
  savingTask: false,

  // Dữ liệu văn bản Sprint 2 lấy từ API /api/documents (2.1.4, 2.2.3).
  documentItems: [],
  documentsTotal: 0,
  documentsLoading: false,
  documentsError: "",
  docRequestId: 0,
  docDetail: null,
  docDetailLoading: false,
  docDetailError: "",
  docBusy: false,
  docEditOpen: false,
  // Sprint 3 – 3.1 Theo dõi nhiệm vụ
  tracking: {
    summary: null,
    items: [],
    total: 0,
    loading: false,
    error: "",
    formOpen: false,
    assignees: [],
    fields: [],
    filters: { fieldId: "", assigneeId: "", status: "", deadline: "", keyword: "" },
  },
  // Sprint 3 – 3.2 Tổng hợp giao ban
  briefing: { from: "", to: "", fieldId: "", summary: null, loading: false, error: "", reports: [], report: null },
  // Sprint 3 – 3.3 Lịch họp
  meetings: {
    scope: "upcoming",
    items: [],
    loading: false,
    error: "",
    detail: null,
    detailLoading: false,
    detailError: "",
    formOpen: false,
    editing: null,
    options: null,
  },
  // Sprint 3 – 3.4 Hỏi tình hình
  quickAsk: { loading: false, result: null, error: "" },
  // Bổ sung: vòng đời nhiệm vụ, quản trị, soạn thảo NĐ 30
  taskLifecycle: null,
  myQueue: null,
  admin: {
    tab: "users", users: [], roles: [], fields: [], loading: false, error: "", createOpen: false, tempPassword: null,
    audit: { items: [], meta: null, filters: {}, actions: [], loading: false, page: 1 },
    demo: null,
  },
  drafting: {
    templates: [], code: "", content: null, check: null, docId: null, doc: null,
    loading: false, error: "", readOnly: false, dirty: false, sends: [],
  },
  docSends: [],
  // Thông báo và số liệu Hôm nay từ API /api/notifications, /api/dashboard/*
  notifications: [],
  unreadNotifications: 0,
  todayCards: null,
  waitingDocs: [],
  waitingTotal: 0,
  directionDocs: [],
  directionTotal: 0,
  docFilters: {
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
  },
  activeBookTab: "",
  incomingFormOpen: false,
  outgoingFormOpen: false,

  // Dữ liệu nghiệp vụ Sprint 2 lấy trực tiếp từ API backend.
  approvalItems: [],
  approvalSummary: null,
  approvalLoading: false,
  approvalError: "",
  extensionItems: [],
  extensionSummary: null,
  extensionLoading: false,
  extensionError: "",

  // Chế độ trình diễn: danh sách tài khoản mẫu để chọn nhanh ở trang đăng nhập
  demo: { enabled: false, accounts: [], loaded: false },
  // Trạng thái xác thực & kiểm tra kết nối
  authBusy: false,
  showPassword: false,
  error: "",
  health: {
    state: "pending", // pending | ok | error
    message: "Đang kiểm tra kết nối máy chủ...",
  },
};

export function applySession(data) {
  store.sessionId = data.session_id || store.sessionId;
  store.user = {
    ...data.user,
    id: data.user.user_id,
    name: data.user.full_name,
  };
  store.activeRole = data.active_role;
  store.roleCode = data.active_role?.code || null;
  store.availableRoles = data.available_roles || [];
  store.activeDelegations = data.active_delegations || [];
  store.permissions = data.permissions || [];

  if (store.sessionId) {
    sessionStorage.setItem(SESSION_STORAGE_KEY, store.sessionId);
  }
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_STORAGE_KEY);
  store.sessionId = null;
  store.user = null;
  store.roleCode = null;
  store.activeRole = null;
  store.availableRoles = [];
  store.activeDelegations = [];
  store.permissions = [];
  store.taskItems = [];
  store.mineSummary = null;
  store.scopeSummary = null;
  store.taskDetail = null;
  store.rolePopoverOpen = false;
  store.backStack = null;
  store.taskRequestId += 1;
  store.detailRequestId += 1;
  store.docRequestId += 1;
  store.documentItems = [];
  store.docDetail = null;
  store.notifications = [];
  store.unreadNotifications = 0;
  store.todayCards = null;
  store.waitingDocs = [];
  store.waitingTotal = 0;
  store.directionDocs = [];
  store.directionTotal = 0;
  store.tracking = { ...store.tracking, summary: null, items: [], total: 0, assignees: [], fields: [], formOpen: false,
    filters: { fieldId: "", assigneeId: "", status: "", deadline: "", keyword: "" } };
  store.briefing = { ...store.briefing, summary: null, reports: [], report: null };
  store.meetings = { ...store.meetings, items: [], detail: null, formOpen: false, editing: null, options: null };
  store.quickAsk = { loading: false, result: null, error: "" };
  store.taskLifecycle = null;
  store.myQueue = null;
  store.admin = { ...store.admin, tab: "users", users: [], tempPassword: null, createOpen: false, demo: null,
    audit: { items: [], meta: null, filters: {}, actions: [], loading: false, page: 1 } };
  store.drafting = { ...store.drafting, code: "", content: null, check: null, docId: null, doc: null, dirty: false };
}

/**
 * Kiểm tra vai trò đang hoạt động có quyền chức năng hay không, theo danh sách quyền
 * backend trả về khi đăng nhập (/api/auth/me). Chỉ dùng để ẩn/hiện nút; backend vẫn kiểm tra lại.
 * actions: một ký tự hoặc mảng ký tự hành động (X, S, C, G, D).
 */
export function hasPermission(functionCode, actions = null) {
  const list = Array.isArray(actions) ? actions : actions ? [actions] : null;
  return (store.permissions || []).some(
    (p) =>
      p.function_code === functionCode &&
      p.is_usable_now !== false &&
      (!list || list.includes(p.action)),
  );
}

/** Kiểm tra vai trò hiện tại có thuộc nhóm Lãnh đạo (PCT, TP, PTP) hay không */
export function isLeader() {
  if (store.activeRole?.role_level) {
    return store.activeRole.role_level === "LEADER";
  }
  return ROLES[store.roleCode]?.level === "LEADER";
}

/** Kiểm tra quyền duyệt / ký hồ sơ (F08_PENDING_APPROVAL) dựa trên vai trò và ủy quyền hiệu lực */
export function canApproveDocuments() {
  if (store.permissions.length > 0) {
    const perm = store.permissions.find(
      (p) => p.function_code === "F08_PENDING_APPROVAL" && p.action === "X",
    );
    if (perm) return Boolean(perm.is_usable_now);
  }
  if (store.roleCode === "PCT" || store.roleCode === "TP") return true;
  if (store.roleCode === "PTP") {
    return store.activeDelegations.some((d) => Boolean(d.can_sign));
  }
  return false;
}

/** Kiểm tra quyền duyệt gia hạn (F19_EXTENSION_DECIDE) */
export function canApproveExtensions() {
  if (store.permissions.length > 0) {
    const perm = store.permissions.find(
      (p) => p.function_code === "F19_EXTENSION_DECIDE" && p.action === "D",
    );
    if (perm) return Boolean(perm.is_usable_now);
  }
  if (store.roleCode === "PCT" || store.roleCode === "TP") return true;
  if (store.roleCode === "PTP") {
    return store.activeDelegations.some((d) => Boolean(d.can_approve_extension));
  }
  return false;
}

/**
 * Kiểm tra quyền xem & tải tệp văn bản mật (Mục 3.2 DAC_TA_VAN_BAN_VA_PHAN_QUYEN.md):
 * - PCT hoặc TP: toàn quyền
 * - Người được giao xử lý trực tiếp: được xem
 * - PTP: chỉ khi có ủy quyền còn hiệu lực với can_view_confidential = true
 */
export function canViewConfidentialDoc(doc) {
  if (!doc?.sec) return true;
  if (store.roleCode === "PCT" || store.roleCode === "TP") return true;
  if (doc.to === store.user?.id) return true;
  if (store.roleCode === "PTP") {
    return store.activeDelegations.some((d) => Boolean(d.can_view_confidential));
  }
  return false;
}
