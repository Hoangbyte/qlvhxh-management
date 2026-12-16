/**
 * Hằng số danh mục & mã trạng thái đồng bộ với CSDL QLVHXH (01_schema.sql & 03_seed_data.sql)
 * và đặc tả nghiệp vụ (DAC_TA_VAN_BAN_VA_PHAN_QUYEN.md).
 */

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  window.QLVHXH_API_BASE_URL ||
  "http://localhost:8080"
).replace(/\/+$/, "");

export const SESSION_STORAGE_KEY = "qlvhxh.session_id";
export const DEFAULT_DUE_SOON_DAYS = 2;

/** 6 lĩnh vực chuyên môn (dbo.fields) */
export const FIELDS = {
  1: "Nội vụ",
  2: "Y tế",
  3: "Giáo dục",
  4: "Văn hóa – Xã hội",
  5: "Khoa học và Công nghệ",
  6: "Dân tộc – Tôn giáo",
};

/** 9 vai trò nghiệp vụ (dbo.roles) */
export const ROLES = {
  PCT: { name: "Phó Chủ tịch UBND phụ trách VH – XH", shortName: "Phó Chủ tịch", level: "LEADER", fieldId: null },
  TP: { name: "Trưởng phòng VH – XH", shortName: "Trưởng phòng", level: "LEADER", fieldId: null },
  PTP: { name: "Phó Trưởng phòng VH – XH", shortName: "Phó Trưởng phòng", level: "LEADER", fieldId: null },
  CV_NV: { name: "Chuyên viên Nội vụ", shortName: "CV Nội vụ", level: "STAFF", fieldId: 1 },
  CV_YT: { name: "Chuyên viên Y tế", shortName: "CV Y tế", level: "STAFF", fieldId: 2 },
  CV_GD: { name: "Chuyên viên Giáo dục", shortName: "CV Giáo dục", level: "STAFF", fieldId: 3 },
  CV_VHXH: { name: "Chuyên viên Văn hóa – Xã hội", shortName: "CV Văn hóa – Xã hội", level: "STAFF", fieldId: 4 },
  CV_KHCN: { name: "Chuyên viên Khoa học & Công nghệ", shortName: "CV KH & CN", level: "STAFF", fieldId: 5 },
  CV_DTTG: { name: "Chuyên viên Dân tộc – Tôn giáo", shortName: "CV Dân tộc – Tôn giáo", level: "STAFF", fieldId: 6 },
};

/** Trạng thái nhiệm vụ (dbo.tasks.status) */
export const TASK_STATUS = {
  NEW: "Mới giao (chưa nhận)",
  IN_PROGRESS: "Đang làm",
  SUBMITTED: "Chờ đánh giá",
  RETURNED: "Bị trả lại",
  DONE: "Hoàn thành",
  CANCELLED: "Đã hủy",
};

/** Mức ưu tiên nhiệm vụ (dbo.tasks.priority) */
export const PRIORITY_LABELS = {
  LOW: "Thấp",
  NORMAL: "Bình thường",
  HIGH: "Cao",
  URGENT: "Khẩn",
};

/** Trạng thái hạn xử lý (deadline_state) */
export const DEADLINE_SHORT_LABELS = {
  OVERDUE: "Quá hạn",
  DUE_SOON: "Sắp hạn",
  ON_TRACK: "Còn hạn",
  DONE: "Hoàn thành",
  CANCELLED: "Đã hủy",
};

export const DEADLINE_BADGE_CLASS = {
  OVERDUE: "rd",
  DUE_SOON: "am",
  DONE: "gr",
  ON_TRACK: "",
  CANCELLED: "",
};

/** Trạng thái xử lý hồ sơ (Sprint 1 local workflow trước khi nối API văn bản Sprint 2) */
export const DOC_HANDLING_STATUS = {
  PENDING: "Chờ xử lý",
  DOING: "Đang xử lý",
  DONE: "Đã xử lý",
};

/** Vai trò / luồng xử lý hồ sơ văn bản (dbo.document_handlings & documents) */
export const DOC_WORKFLOW_LABELS = {
  HANDLE_MAIN: "Xử lý chính",
  HANDLE_COORDINATE: "Phối hợp",
  DRAFT_RETURNED: "Dự thảo bị trả lại",
  TO_REGISTER: "Chưa vào sổ",
  DIRECTION: "Cần chỉ đạo",
};

/** Trạng thái đề xuất gia hạn (dbo.extension_requests.status) */
export const EXTENSION_STATUS = {
  PENDING: "Chờ duyệt",
  APPROVED: "Đồng ý gia hạn",
  REJECTED: "Từ chối",
};

/** Nhãn hiển thị cho mức độ khẩn và trạng thái văn bản Sprint 2 */
export const URGENCY_LABELS = {
  NORMAL: "Thường",
  URGENT: "Khẩn",
  TOP_URGENT: "Thượng khẩn",
  EXPRESS: "Hỏa tốc",
};

/** Mức tiếp cận / độ mật (dbo.documents.security_level, đặc tả 2.1.1) */
export const SECURITY_LABELS = {
  NORMAL: "Thường",
  RESTRICTED: "Hạn chế",
  CONFIDENTIAL: "Mật",
  SECRET: "Tối mật",
  TOP_SECRET: "Tuyệt mật",
};

/** Phương thức nhận văn bản đến */
export const RECEIVED_VIA_LABELS = {
  POST: "Bưu chính",
  EMAIL: "Thư điện tử",
  SYSTEM: "Trục liên thông",
  HAND: "Nhận trực tiếp",
  FAX: "Fax",
};

/** Loại xử lý trong document_handlings */
export const HANDLING_TYPE_LABELS = {
  DIRECTION: "Trình chỉ đạo",
  MAIN: "Xử lý chính",
  COORDINATE: "Phối hợp",
  INFO: "Để biết",
};

export const DOC_STATUS_LABELS = {
  RECEIVED: "Chưa vào sổ",
  REGISTERED: "Đã vào sổ",
  WAIT_DIRECTION: "Chờ chỉ đạo",
  PROCESSING: "Đang xử lý",
  COMPLETED: "Hoàn thành",
  DRAFT: "Bản nháp",
  PENDING_APPROVAL: "Chờ duyệt",
  RETURNED: "Trả lại sửa",
  APPROVED: "Đã duyệt",
  SIGNED: "Đã ký",
  NUMBERED: "Đã cấp số",
  READY_TO_SEND: "Chờ phát hành",
  ISSUED: "Đã phát hành",
  CANCELLED: "Đã hủy",
};

/** Tiêu đề trang */
export const VIEW_TITLES = {
  today: "Hôm nay",
  mine: "Việc của tôi",
  tasks: "Danh sách nhiệm vụ",
  docs: "Hồ sơ chờ xử lý",
  appr: "Hồ sơ chờ ký",
  task: "Chi tiết nhiệm vụ",
  doc: "Chi tiết hồ sơ",
  incoming: "Văn bản đến",
  registry: "Sổ và tra cứu văn bản",
  outgoing: "Văn bản đi và soạn thảo",
  extensions: "Đề xuất gia hạn",
  tracking: "Theo dõi nhiệm vụ",
  briefing: "Tổng hợp giao ban",
  meetings: "Lịch họp lãnh đạo",
  meeting: "Chi tiết cuộc họp",
  drafting: "Soạn thảo theo mẫu NĐ 30",
  admin: "Quản trị hệ thống",
  account: "Tài khoản của tôi",
};
