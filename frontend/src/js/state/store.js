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
  view: "login", // login | today | mine | tasks | tracking | report | docs | appr | task | doc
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
    assignee: "",
  },

  reportTasks: [],
  reportApprovals: [],
  reportLoading: false,
  reportError: "",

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

  // Dữ liệu văn bản dùng bộ dữ liệu demo phía frontend.
  documentItems: [],
  documentsLoading: false,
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

  // Dữ liệu nghiệp vụ lấy trực tiếp từ API backend.
  approvalItems: [],
  approvalSummary: null,
  approvalLoading: false,
  approvalError: "",
  extensionItems: [],
  extensionSummary: null,
  extensionLoading: false,
  extensionError: "",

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
