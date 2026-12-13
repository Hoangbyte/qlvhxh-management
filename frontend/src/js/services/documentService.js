import { addDaysFromToday } from "../utils/date.js";

const CURRENT_YEAR = new Date().getFullYear();

const ISSUING_ORGS = [
  { org_id: 1, name: "Ủy ban nhân dân tỉnh" },
  { org_id: 2, name: "Sở Y tế" },
  { org_id: 3, name: "Sở Giáo dục và Đào tạo" },
  { org_id: 4, name: "Sở Nội vụ" },
  { org_id: 5, name: "Sở Văn hóa, Thể thao và Du lịch" },
  { org_id: 6, name: "Sở Khoa học và Công nghệ" },
  { org_id: 7, name: "Ban Dân tộc – Tôn giáo" },
  { org_id: 8, name: "Phòng quản lý hành chính Xã" },
];

const DOC_TYPES = [
  { doc_type_id: 1, code: "QD", abbr: "QĐ", name: "Quyết định" },
  { doc_type_id: 2, code: "CV", abbr: "CV", name: "Công văn" },
  { doc_type_id: 3, code: "TB", abbr: "TB", name: "Thông báo" },
  { doc_type_id: 4, code: "BC", abbr: "BC", name: "Báo cáo" },
  { doc_type_id: 5, code: "KH", abbr: "KH", name: "Kế hoạch" },
  { doc_type_id: 6, code: "TTR", abbr: "TTr", name: "Tờ trình" },
  { doc_type_id: 7, code: "GM", abbr: "GM", name: "Giấy mời" },
];

const DOCUMENT_BOOKS = [
  {
    book_id: 1,
    code: "SDEN",
    name: `Sổ văn bản đến thường ${CURRENT_YEAR}`,
    direction: "IN",
    book_year: CURRENT_YEAR,
    is_secret: false,
    is_active: true,
    last_number: 14,
  },
  {
    book_id: 2,
    code: "SDI",
    name: `Sổ văn bản đi thường ${CURRENT_YEAR}`,
    direction: "OUT",
    book_year: CURRENT_YEAR,
    is_secret: false,
    is_active: true,
    last_number: 9,
  },
  {
    book_id: 3,
    code: "SDEN_MAT",
    name: `Sổ văn bản đến mật ${CURRENT_YEAR}`,
    direction: "IN",
    book_year: CURRENT_YEAR,
    is_secret: true,
    is_active: true,
    last_number: 3,
  },
  {
    book_id: 4,
    code: "SDI_MAT",
    name: `Sổ văn bản đi mật ${CURRENT_YEAR}`,
    direction: "OUT",
    book_year: CURRENT_YEAR,
    is_secret: true,
    is_active: true,
    last_number: 1,
  },
];

function padNumber(num) {
  const n = Number(num);
  return n < 10 ? `0${n}` : String(n);
}

function toIsoDate(d) {
  if (!d) return "";
  if (typeof d === "string") return d.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const DOCUMENTS_STORE = [
  {
    document_id: 1,
    id: 1,
    direction: "IN",
    book_id: 1,
    book_code: "SDEN",
    book_number: 12,
    formatted_book_number: "12",
    sym: "1520/SYT-NVY",
    symbol: "1520/SYT-NVY",
    issuing_org_id: 2,
    org: "Sở Y tế",
    doc_type_id: 2,
    doc_type_name: "Công văn",
    field_id: 2,
    sum: "V/v tăng cường công tác phòng, chống bệnh sốt xuất huyết",
    summary: "V/v tăng cường công tác phòng, chống bệnh sốt xuất huyết",
    to: 5,
    created_by: 4,
    r: "HANDLE_MAIN",
    status: "PROCESSING",
    st: "PENDING",
    urgency: "URGENT",
    access_class: "PUBLIC",
    state_secret_level: "NONE",
    sec: 0,
    issued_date: toIsoDate(addDaysFromToday(-4)),
    received_at: `${toIsoDate(addDaysFromToday(-3))} 08:40`,
    due: 2,
    due_date: toIsoDate(addDaysFromToday(2)),
    ins: "Giao CV Y tế tham mưu kế hoạch triển khai, báo cáo trước hạn.",
    files: ["1520_SYT_phong_chong_SXH.pdf"],
    receipts: [{ receipt_no: 1, received_at: `${toIsoDate(addDaysFromToday(-3))} 08:40`, channel: "Trục liên thông", note: "Bản chính điện tử" }],
    audit_logs: [],
  },
  {
    document_id: 8,
    id: 8,
    direction: "IN",
    book_id: 1,
    book_code: "SDEN",
    book_number: 13,
    formatted_book_number: "13",
    sym: "901/SGDĐT-KHTC",
    symbol: "901/SGDĐT-KHTC",
    issuing_org_id: 3,
    org: "Sở Giáo dục và Đào tạo",
    doc_type_id: 2,
    doc_type_name: "Công văn",
    field_id: 3,
    sum: "V/v báo cáo số liệu đầu năm học 2026–2027",
    summary: "V/v báo cáo số liệu đầu năm học 2026–2027",
    to: 6,
    created_by: 4,
    r: "HANDLE_MAIN",
    status: "PROCESSING",
    st: "PENDING",
    urgency: "NORMAL",
    access_class: "PUBLIC",
    state_secret_level: "NONE",
    sec: 0,
    issued_date: toIsoDate(addDaysFromToday(-7)),
    received_at: `${toIsoDate(addDaysFromToday(-6))} 14:15`,
    due: -2,
    due_date: toIsoDate(addDaysFromToday(-2)),
    ins: "CV Giáo dục tổng hợp số liệu từ các trường.",
    files: ["901_SGDDT_KHTC.pdf"],
    receipts: [{ receipt_no: 1, received_at: `${toIsoDate(addDaysFromToday(-6))} 14:15`, channel: "Văn thư điện tử", note: "" }],
    audit_logs: [],
  },
  {
    document_id: 6,
    id: 6,
    direction: "IN",
    book_id: 3,
    book_code: "SDEN_MAT",
    book_number: 3,
    formatted_book_number: "03",
    sym: "58/SNV-CCVC",
    symbol: "58/SNV-CCVC",
    issuing_org_id: 4,
    org: "Sở Nội vụ",
    doc_type_id: 2,
    doc_type_name: "Công văn",
    field_id: 1,
    sum: "V/v rà soát, bổ sung quy hoạch cán bộ giai đoạn 2026–2031",
    summary: "V/v rà soát, bổ sung quy hoạch cán bộ giai đoạn 2026–2031",
    to: 4,
    created_by: 4,
    r: "HANDLE_MAIN",
    status: "PROCESSING",
    st: "PENDING",
    urgency: "URGENT",
    access_class: "RESTRICTED",
    state_secret_level: "CONFIDENTIAL",
    sec: 1,
    issued_date: toIsoDate(addDaysFromToday(-3)),
    received_at: `${toIsoDate(addDaysFromToday(-2))} 09:20`,
    due: 3,
    due_date: toIsoDate(addDaysFromToday(3)),
    ins: "Văn bản MẬT – CV Nội vụ trực tiếp xử lý, không sao chụp.",
    files: ["58_SNV_quy_hoach_can_bo.pdf"],
    receipts: [{ receipt_no: 1, received_at: `${toIsoDate(addDaysFromToday(-2))} 09:20`, channel: "Giao nhận trực tiếp", note: "Phong bì niêm phong" }],
    audit_logs: [],
  },
  {
    document_id: 7,
    id: 7,
    direction: "IN",
    book_id: null,
    book_code: null,
    book_number: null,
    formatted_book_number: null,
    sym: "1602/GM-SYT",
    symbol: "1602/GM-SYT",
    issuing_org_id: 2,
    org: "Sở Y tế",
    doc_type_id: 7,
    doc_type_name: "Giấy mời",
    field_id: 2,
    sum: "Giấy mời dự hội nghị triển khai tiêm chủng mở rộng",
    summary: "Giấy mời dự hội nghị triển khai tiêm chủng mở rộng",
    to: 4,
    created_by: 4,
    r: "TO_REGISTER",
    status: "RECEIVED",
    st: "PENDING",
    urgency: "NORMAL",
    access_class: "PUBLIC",
    state_secret_level: "NONE",
    sec: 0,
    issued_date: toIsoDate(addDaysFromToday(-1)),
    received_at: `${toIsoDate(addDaysFromToday(0))} 08:10`,
    due: null,
    due_date: "",
    ins: "",
    files: ["1602_GM_SYT.pdf"],
    receipts: [{ receipt_no: 1, received_at: `${toIsoDate(addDaysFromToday(0))} 08:10`, channel: "Trục liên thông", note: "Chờ văn thư vào sổ đến" }],
    audit_logs: [],
  },
  {
    document_id: 3,
    id: 3,
    direction: "IN",
    book_id: 1,
    book_code: "SDEN",
    book_number: 14,
    formatted_book_number: "14",
    sym: "312/UBND-KGVX",
    symbol: "312/UBND-KGVX",
    issuing_org_id: 1,
    org: "Ủy ban nhân dân tỉnh",
    doc_type_id: 2,
    doc_type_name: "Công văn",
    field_id: 4,
    sum: "V/v tổ chức Ngày hội Đại đoàn kết toàn dân tộc năm 2026",
    summary: "V/v tổ chức Ngày hội Đại đoàn kết toàn dân tộc năm 2026",
    to: 1,
    created_by: 4,
    r: "DIRECTION",
    status: "WAIT_DIRECTION",
    st: "PENDING",
    urgency: "EXPRESS",
    access_class: "PUBLIC",
    state_secret_level: "NONE",
    sec: 0,
    issued_date: toIsoDate(addDaysFromToday(-2)),
    received_at: `${toIsoDate(addDaysFromToday(-1))} 10:05`,
    due: 3,
    due_date: toIsoDate(addDaysFromToday(3)),
    ins: "Văn bản khẩn của UBND tỉnh, kính trình PCT cho ý kiến.",
    files: ["312_UBND_KGVX.pdf"],
    receipts: [{ receipt_no: 1, received_at: `${toIsoDate(addDaysFromToday(-1))} 10:05`, channel: "Trục liên thông", note: "" }],
    audit_logs: [],
  },
  {
    document_id: 2,
    id: 2,
    direction: "IN",
    book_id: 1,
    book_code: "SDEN",
    book_number: 11,
    formatted_book_number: "11",
    sym: "845/SGDĐT-GDTrH",
    symbol: "845/SGDĐT-GDTrH",
    issuing_org_id: 3,
    org: "Sở Giáo dục và Đào tạo",
    doc_type_id: 5,
    doc_type_name: "Kế hoạch",
    field_id: 3,
    sum: "Kế hoạch tổ chức kỳ thi chọn học sinh giỏi năm học 2026–2027",
    summary: "Kế hoạch tổ chức kỳ thi chọn học sinh giỏi năm học 2026–2027",
    to: 2,
    created_by: 4,
    r: "DIRECTION",
    status: "WAIT_DIRECTION",
    st: "PENDING",
    urgency: "NORMAL",
    access_class: "PUBLIC",
    state_secret_level: "NONE",
    sec: 0,
    issued_date: toIsoDate(addDaysFromToday(-5)),
    received_at: `${toIsoDate(addDaysFromToday(-4))} 15:00`,
    due: 7,
    due_date: toIsoDate(addDaysFromToday(7)),
    ins: "",
    files: ["845_SGDDT_GDTrH.pdf"],
    receipts: [{ receipt_no: 1, received_at: `${toIsoDate(addDaysFromToday(-4))} 15:00`, channel: "Trục liên thông", note: "" }],
    audit_logs: [],
  },
  {
    document_id: 11,
    id: 11,
    direction: "OUT",
    book_id: null,
    book_code: null,
    book_number: null,
    formatted_book_number: null,
    sym: "Dự thảo KH Ngày hội Đại đoàn kết",
    symbol: "",
    issuing_org_id: 8,
    org: "Phòng quản lý hành chính Xã",
    doc_type_id: 5,
    doc_type_name: "Kế hoạch",
    field_id: 4,
    sum: "Kế hoạch tổ chức Ngày hội Đại đoàn kết toàn dân tộc tại các thôn",
    summary: "Kế hoạch tổ chức Ngày hội Đại đoàn kết toàn dân tộc tại các thôn",
    to: 7,
    created_by: 7,
    r: "DRAFT_RETURNED",
    status: "RETURNED",
    st: "PENDING",
    urgency: "NORMAL",
    access_class: "PUBLIC",
    state_secret_level: "NONE",
    sec: 0,
    issued_date: "",
    received_at: "",
    due: 1,
    due_date: toIsoDate(addDaysFromToday(1)),
    ins: "Bổ sung dự toán kinh phí và phân công cụ thể cho từng thôn.",
    files: ["KH_Ngay_hoi_DDK_v1.docx"],
    recipients: [{ name: "Các thôn trên địa bàn xã", channel: "Trục liên thông", delivery_status: "WAITING" }],
    audit_logs: [],
  },
  {
    document_id: 12,
    id: 12,
    direction: "OUT",
    book_id: null,
    book_code: null,
    book_number: null,
    formatted_book_number: null,
    sym: "Dự thảo BC-VHXH (Đã duyệt ký)",
    symbol: "",
    issuing_org_id: 8,
    org: "Phòng quản lý hành chính Xã",
    doc_type_id: 4,
    doc_type_name: "Báo cáo",
    field_id: 2,
    sum: "Báo cáo tổng kết chiến dịch vệ sinh môi trường phòng chống dịch bệnh",
    summary: "Báo cáo tổng kết chiến dịch vệ sinh môi trường phòng chống dịch bệnh",
    to: 4,
    created_by: 5,
    r: "OUTGOING_DRAFT",
    status: "SIGNED",
    st: "PENDING",
    urgency: "URGENT",
    access_class: "PUBLIC",
    state_secret_level: "NONE",
    sec: 0,
    issued_date: "",
    received_at: "",
    due: 1,
    due_date: toIsoDate(addDaysFromToday(1)),
    ins: "Trưởng phòng đã ký duyệt, chuyển Văn thư cấp số và phát hành.",
    files: ["BC_Ve_sinh_moi_truong_signed.pdf"],
    recipients: [
      { name: "Sở Y tế", channel: "Trục liên thông", delivery_status: "WAITING" },
      { name: "Thường trực UBND xã", channel: "Bản giấy nội bộ", delivery_status: "WAITING" },
    ],
    audit_logs: [],
  },
  {
    document_id: 13,
    id: 13,
    direction: "OUT",
    book_id: 2,
    book_code: "SDI",
    book_number: 9,
    formatted_book_number: "09",
    sym: "09/TB-VHXH",
    symbol: "09/TB-VHXH",
    issuing_org_id: 8,
    org: "Phòng quản lý hành chính Xã",
    doc_type_id: 3,
    doc_type_name: "Thông báo",
    field_id: 3,
    sum: "Thông báo lịch kiểm tra công tác phổ cập giáo dục năm 2026",
    summary: "Thông báo lịch kiểm tra công tác phổ cập giáo dục năm 2026",
    to: 6,
    created_by: 6,
    r: "OUTGOING_ISSUED",
    status: "ISSUED",
    st: "DONE",
    urgency: "NORMAL",
    access_class: "PUBLIC",
    state_secret_level: "NONE",
    sec: 0,
    issued_date: toIsoDate(addDaysFromToday(-2)),
    received_at: "",
    due: null,
    due_date: "",
    ins: "Đã phát hành đầy đủ cho các trường học.",
    files: ["09_TB_VHXH_Pho_cap_GD.pdf"],
    recipients: [
      { name: "Trường Tiểu học xã", channel: "Trục liên thông", delivery_status: "CONFIRMED" },
      { name: "Trường THCS xã", channel: "Trục liên thông", delivery_status: "DELIVERED" },
    ],
    audit_logs: [],
  },
];

let nextDocId = 20;

export function getDocumentBooks() {
  return DOCUMENT_BOOKS;
}

export function getDocumentTypes() {
  return DOC_TYPES;
}

export function getIssuingOrgs() {
  return ISSUING_ORGS;
}

export function canSeeDocument(doc, context = {}) {
  const roleCode = context.roleCode;
  const userId = context.user?.id ?? context.user?.user_id;
  const delegations = context.activeDelegations || [];

  const isConfidential =
    Boolean(doc.sec) ||
    doc.access_class === "RESTRICTED" ||
    (doc.state_secret_level && doc.state_secret_level !== "NONE");

  if (!isConfidential) return true;
  if (roleCode === "PCT" || roleCode === "TP") return true;
  if (doc.to === userId || doc.created_by === userId) return true;
  if (roleCode === "PTP") {
    return delegations.some((d) => Boolean(d.can_view_confidential));
  }
  return false;
}

export function getDocumentById(docId) {
  return DOCUMENTS_STORE.find((d) => d.document_id === Number(docId) || d.id === Number(docId)) || null;
}

export function getWaitingDocuments(userId) {
  return DOCUMENTS_STORE.filter(
    (d) =>
      d.to === Number(userId) &&
      d.r !== "DIRECTION" &&
      d.st !== "DONE" &&
      d.status !== "ISSUED" &&
      d.status !== "COMPLETED",
  );
}

export function getDirectionDocuments(userId) {
  return DOCUMENTS_STORE.filter(
    (d) => d.to === Number(userId) && d.r === "DIRECTION" && d.st !== "DONE",
  );
}

export async function searchDocuments(query = {}, context = {}) {
  const kw = String(query.keyword || "").trim().toLowerCase();

  const items = DOCUMENTS_STORE.filter((doc) => {
    if (!canSeeDocument(doc, context)) return false;
    if (query.direction && doc.direction !== query.direction) return false;
    if (query.bookId && String(doc.book_id || "") !== String(query.bookId)) return false;
    if (query.year) {
      const refDate = doc.issued_date || doc.received_at || `${CURRENT_YEAR}`;
      if (!String(refDate).startsWith(String(query.year))) return false;
    }
    if (query.docTypeId && String(doc.doc_type_id) !== String(query.docTypeId)) return false;
    if (query.fieldId && String(doc.field_id) !== String(query.fieldId)) return false;
    if (query.urgency && doc.urgency !== query.urgency) return false;
    if (query.status && doc.status !== query.status) return false;
    if (query.fromDate) {
      const d = (doc.issued_date || doc.received_at || "").slice(0, 10);
      if (d && d < query.fromDate) return false;
    }
    if (query.toDate) {
      const d = (doc.issued_date || doc.received_at || "").slice(0, 10);
      if (d && d > query.toDate) return false;
    }
    if (kw) {
      const hay = `${doc.symbol || ""} ${doc.sym || ""} ${doc.summary || ""} ${doc.org || ""}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  }).sort((a, b) => {
    const urgRank = { EXPRESS: 0, URGENT: 1, NORMAL: 2 };
    const ua = urgRank[a.urgency] ?? 2;
    const ub = urgRank[b.urgency] ?? 2;
    if (ua !== ub) return ua - ub;
    return b.document_id - a.document_id;
  });

  return {
    items,
    source: "local-sprint2",
  };
}

export function registerIncomingDocument(docId, actor) {
  const doc = getDocumentById(docId);
  if (!doc) throw new Error("Không tìm thấy hồ sơ văn bản đến.");
  if (doc.direction !== "IN") throw new Error("Chỉ văn bản đến mới thực hiện vào sổ đến.");
  if (doc.book_number) {
    throw new Error(`Văn bản đã được vào sổ (${doc.book_code} – số ${doc.formatted_book_number}).`);
  }

  const isSecret =
    Boolean(doc.sec) ||
    doc.access_class === "RESTRICTED" ||
    (doc.state_secret_level && doc.state_secret_level !== "NONE");
  const targetCode = isSecret ? "SDEN_MAT" : "SDEN";
  const book = DOCUMENT_BOOKS.find((b) => b.code === targetCode && b.book_year === CURRENT_YEAR);

  if (!book) throw new Error(`Không tìm thấy sổ ${targetCode} năm ${CURRENT_YEAR}.`);
  if (!book.is_active) {
    throw new Error(`${book.name} đang ở trạng thái KHÓA. Vui lòng liên hệ Trưởng phòng để mở lại sổ.`);
  }

  book.last_number += 1;
  doc.book_id = book.book_id;
  doc.book_code = book.code;
  doc.book_number = book.last_number;
  doc.formatted_book_number = padNumber(book.last_number);
  doc.status = "REGISTERED";
  doc.r = "DIRECTION";
  doc.to = 2; // Chuyển hàng chờ chỉ đạo Trưởng phòng
  doc.registered_at = new Date().toLocaleString("vi-VN");
  doc.registered_by = actor?.full_name || "Văn thư";
  doc.audit_logs.unshift({
    at: doc.registered_at,
    actor: `${actor?.full_name || "Văn thư"} (${actor?.roleName || ""})`,
    action: `Vào sổ ${book.code} – Số đến ${doc.formatted_book_number}`,
  });

  return doc;
}

export function issueOutgoingDocument(docId, actor) {
  const doc = getDocumentById(docId);
  if (!doc) throw new Error("Không tìm thấy dự thảo văn bản đi.");
  if (doc.direction !== "OUT") throw new Error("Chỉ áp dụng cấp số phát hành cho văn bản đi.");
  if (doc.status === "ISSUED" && doc.symbol) {
    throw new Error(`Văn bản đã được cấp số ${doc.symbol} và phát hành.`);
  }
  if (!["APPROVED", "SIGNED", "NUMBERED"].includes(doc.status)) {
    throw new Error("Dự thảo phải được Lãnh đạo duyệt/ký trước khi cấp số phát hành.");
  }

  const isSecret =
    Boolean(doc.sec) ||
    doc.access_class === "RESTRICTED" ||
    (doc.state_secret_level && doc.state_secret_level !== "NONE");
  const targetCode = isSecret ? "SDI_MAT" : "SDI";
  const book = DOCUMENT_BOOKS.find((b) => b.code === targetCode && b.book_year === CURRENT_YEAR);

  if (!book) throw new Error(`Không tìm thấy sổ ${targetCode} năm ${CURRENT_YEAR}.`);
  if (!book.is_active) {
    throw new Error(`${book.name} đang ở trạng thái KHÓA, không thể cấp số đi.`);
  }

  const docType = DOC_TYPES.find((t) => t.doc_type_id === Number(doc.doc_type_id));
  const abbr = docType?.abbr || "CV";

  book.last_number += 1;
  const formattedNo = padNumber(book.last_number);
  const generatedSymbol = `${formattedNo}/${abbr}-VHXH`;

  doc.book_id = book.book_id;
  doc.book_code = book.code;
  doc.book_number = book.last_number;
  doc.formatted_book_number = formattedNo;
  doc.symbol = generatedSymbol;
  doc.sym = generatedSymbol;
  doc.status = "ISSUED";
  doc.st = "DONE";
  doc.r = "OUTGOING_ISSUED";
  doc.issued_date = toIsoDate(new Date());
  doc.issued_at = new Date().toLocaleString("vi-VN");
  doc.issued_by = actor?.full_name || "Văn thư";
  (doc.recipients || []).forEach((rec) => {
    rec.delivery_status = "DELIVERED";
  });
  doc.audit_logs.unshift({
    at: doc.issued_at,
    actor: `${actor?.full_name || "Văn thư"} (${actor?.roleName || ""})`,
    action: `Cấp số ${generatedSymbol} (${book.code}) và phát hành văn bản đi`,
  });

  return doc;
}

export function toggleBookStatus(bookId, actorName) {
  const book = DOCUMENT_BOOKS.find((b) => b.book_id === Number(bookId));
  if (!book) throw new Error("Không tìm thấy sổ văn bản.");
  book.is_active = !book.is_active;
  book.updated_by = actorName || "Quản trị sổ";
  return book;
}

export function receiveIncomingDocument(payload, actor) {
  const summary = String(payload.summary || "").trim();
  if (!summary) throw new Error("Vui lòng nhập trích yếu nội dung văn bản đến.");
  if (summary.length > 500) throw new Error("Trích yếu không được vượt quá 500 ký tự.");

  const issuingOrgId = Number(payload.issuing_org_id || 0);
  const orgObj = ISSUING_ORGS.find((o) => o.org_id === issuingOrgId);
  if (!orgObj) throw new Error("Vui lòng chọn cơ quan ban hành gửi đến.");

  const symbol = String(payload.symbol || "").trim();
  const issuedDate = String(payload.issued_date || "").trim();
  const verificationNote = String(payload.verification_note || "").trim();

  if ((!symbol || !issuedDate) && !verificationNote) {
    throw new Error("Văn bản thiếu số ký hiệu hoặc ngày ban hành bắt buộc nhập ghi chú xác minh.");
  }

  // Kiểm tra trùng lặp (issuing_org_id + symbol + issued_date)
  if (symbol && issuedDate) {
    const duplicate = DOCUMENTS_STORE.find(
      (d) =>
        d.direction === "IN" &&
        d.issuing_org_id === issuingOrgId &&
        String(d.symbol || "").toLowerCase() === symbol.toLowerCase() &&
        d.issued_date === issuedDate,
    );
    if (duplicate) {
      if (!payload.add_receipt_if_duplicate) {
        throw new Error(
          `Trùng văn bản đến ${duplicate.symbol} (${orgObj.name}, ngày ${issuedDate}). Tích chọn "Ghi nhận thêm lần nhận nếu trùng" để lưu lần nhận bổ sung.`,
        );
      }
      duplicate.receipts = duplicate.receipts || [];
      duplicate.receipts.push({
        receipt_no: duplicate.receipts.length + 1,
        received_at: new Date().toLocaleString("vi-VN"),
        channel: "Nhận bổ sung",
        note: verificationNote || `Ghi nhận bởi ${actor?.full_name || "Văn thư"}`,
      });
      return { doc: duplicate, isDuplicateReceipt: true };
    }
  }

  const docTypeId = Number(payload.doc_type_id || 2);
  const docType = DOC_TYPES.find((t) => t.doc_type_id === docTypeId);
  const fieldId = Number(payload.field_id || 1);
  const accessClass = payload.access_class === "RESTRICTED" ? "RESTRICTED" : "PUBLIC";
  const secretLevel = payload.state_secret_level || "NONE";
  const isSecret = accessClass === "RESTRICTED" || secretLevel !== "NONE";

  const newId = nextDocId++;
  const nowStr = new Date().toLocaleString("vi-VN");
  const newDoc = {
    document_id: newId,
    id: newId,
    direction: "IN",
    book_id: null,
    book_code: null,
    book_number: null,
    formatted_book_number: null,
    sym: symbol || "(Chờ xác minh số)",
    symbol: symbol || "(Chờ xác minh số)",
    issuing_org_id: issuingOrgId,
    org: orgObj.name,
    doc_type_id: docTypeId,
    doc_type_name: docType?.name || "Công văn",
    field_id: fieldId,
    sum: summary,
    summary,
    to: Number(actor?.id || 4),
    created_by: Number(actor?.id || 4),
    r: "TO_REGISTER",
    status: "RECEIVED",
    st: "PENDING",
    urgency: payload.urgency || "NORMAL",
    access_class: accessClass,
    state_secret_level: secretLevel,
    sec: isSecret ? 1 : 0,
    issued_date: issuedDate,
    received_at: nowStr,
    due: payload.due_date ? 3 : null,
    due_date: payload.due_date || "",
    ins: verificationNote,
    files: payload.attachment_name ? [String(payload.attachment_name).trim()] : [],
    receipts: [
      {
        receipt_no: 1,
        received_at: nowStr,
        channel: "Tiếp nhận trực tiếp",
        note: verificationNote,
      },
    ],
    audit_logs: [
      {
        at: nowStr,
        actor: `${actor?.full_name || "Văn thư"} (${actor?.roleName || ""})`,
        action: "Tiếp nhận văn bản đến",
      },
    ],
  };

  DOCUMENTS_STORE.unshift(newDoc);

  if (payload.register_now) {
    registerIncomingDocument(newId, actor);
  }

  return { doc: newDoc, isDuplicateReceipt: false };
}

export function createOutgoingDraft(payload, actor) {
  const summary = String(payload.summary || "").trim();
  if (!summary) throw new Error("Vui lòng nhập trích yếu dự thảo văn bản đi.");

  const docTypeId = Number(payload.doc_type_id || 2);
  const docType = DOC_TYPES.find((t) => t.doc_type_id === docTypeId);
  const fieldId = Number(payload.field_id || 1);
  const submitNow = Boolean(payload.submit_now);
  const approverId = Number(payload.approver_id || 2);
  const recipientsList = String(payload.recipients_text || "")
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((name) => ({
      name,
      channel: "Trục liên thông",
      delivery_status: "WAITING",
    }));

  const newId = nextDocId++;
  const nowStr = new Date().toLocaleString("vi-VN");
  const draft = {
    document_id: newId,
    id: newId,
    direction: "OUT",
    book_id: null,
    book_code: null,
    book_number: null,
    formatted_book_number: null,
    sym: `Dự thảo ${docType?.abbr || "VB"} #${newId}`,
    symbol: "",
    issuing_org_id: 8,
    org: "Phòng quản lý hành chính Xã",
    doc_type_id: docTypeId,
    doc_type_name: docType?.name || "Công văn",
    field_id: fieldId,
    sum: summary,
    summary,
    to: submitNow ? approverId : Number(actor?.id || 5),
    created_by: Number(actor?.id || 5),
    r: "OUTGOING_DRAFT",
    status: submitNow ? "PENDING_APPROVAL" : "DRAFT",
    st: "PENDING",
    urgency: payload.urgency || "NORMAL",
    access_class: "PUBLIC",
    state_secret_level: "NONE",
    sec: 0,
    issued_date: "",
    received_at: "",
    due: null,
    due_date: "",
    ins: submitNow ? "Đã gửi trình lãnh đạo xem xét, phê duyệt ký." : "Bản nháp đang soạn thảo.",
    files: payload.attachment_name ? [String(payload.attachment_name).trim()] : [],
    recipients: recipientsList,
    audit_logs: [
      {
        at: nowStr,
        actor: `${actor?.full_name || "Chuyên viên"} (${actor?.roleName || ""})`,
        action: submitNow ? "Tạo dự thảo và gửi trình duyệt ký" : "Tạo bản nháp dự thảo văn bản đi",
      },
    ],
  };

  DOCUMENTS_STORE.unshift(draft);
  return draft;
}

export function updateLocalDocStatus(docId, newStatus) {
  const doc = getDocumentById(docId);
  if (!doc) return null;
  doc.st = newStatus;
  if (newStatus === "DONE" && doc.direction === "IN") {
    doc.status = "COMPLETED";
  }
  return doc;
}

export function updateDocumentMetadata(docId, { summary, urgency, due_date, reason }, actor) {
  const doc = getDocumentById(docId);
  if (!doc) throw new Error("Không tìm thấy hồ sơ văn bản.");

  const cleanSummary = String(summary ?? doc.summary).trim();
  if (!cleanSummary) throw new Error("Trích yếu không được để trống.");

  const isRegistered = Boolean(doc.book_number);
  const cleanReason = String(reason || "").trim();
  if (isRegistered && !cleanReason) {
    throw new Error("Văn bản đã vào sổ: bắt buộc nhập lý do hiệu chỉnh thông tin hành chính.");
  }

  doc.summary = cleanSummary;
  doc.sum = cleanSummary;
  if (urgency) doc.urgency = urgency;
  doc.due_date = due_date || "";
  doc.audit_logs = doc.audit_logs || [];
  doc.audit_logs.unshift({
    at: new Date().toLocaleString("vi-VN"),
    actor: `${actor?.full_name || "Cán bộ"} (${actor?.roleName || ""})`,
    action: `Hiệu chỉnh thông tin${cleanReason ? `: ${cleanReason}` : ""}`,
  });

  return doc;
}