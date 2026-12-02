/**
 * Dữ liệu nghiệp vụ Hồ sơ văn bản, Trình ký và Thông báo đồng bộ với 03_seed_data.sql.
 * Ghi chú: Các endpoint /api/documents và /api/notifications sẽ được nối trực tiếp ở Sprint 2.
 */

const DOCUMENTS_DATA = [
  {
    id: 1,
    sym: "1520/SYT-NVY",
    org: "Sở Y tế",
    sum: "V/v tăng cường công tác phòng, chống bệnh sốt xuất huyết",
    to: 5,
    r: "HANDLE_MAIN",
    due: 2,
    sec: 0,
    ins: "Giao CV Y tế tham mưu kế hoạch triển khai, báo cáo trước hạn.",
    files: ["1520_SYT_phong_chong_SXH.pdf"],
    st: "PENDING",
  },
  {
    id: 8,
    sym: "901/SGDĐT-KHTC",
    org: "Sở Giáo dục và Đào tạo",
    sum: "V/v báo cáo số liệu đầu năm học 2026–2027",
    to: 6,
    r: "HANDLE_MAIN",
    due: -2,
    sec: 0,
    ins: "CV Giáo dục tổng hợp số liệu từ các trường.",
    files: ["901_SGDDT_KHTC.pdf"],
    st: "PENDING",
  },
  {
    id: 6,
    sym: "58/SNV-CCVC",
    org: "Sở Nội vụ",
    sum: "V/v rà soát, bổ sung quy hoạch cán bộ giai đoạn 2026–2031",
    to: 4,
    r: "HANDLE_MAIN",
    due: 3,
    sec: 1,
    ins: "Văn bản MẬT – CV Nội vụ trực tiếp xử lý, không sao chụp.",
    files: ["58_SNV_quy_hoach_can_bo.pdf"],
    st: "PENDING",
  },
  {
    id: 7,
    sym: "1602/GM-SYT",
    org: "Sở Y tế",
    sum: "Giấy mời dự hội nghị triển khai tiêm chủng mở rộng",
    to: 4,
    r: "TO_REGISTER",
    due: null,
    sec: 0,
    ins: "",
    files: ["1602_GM_SYT.pdf"],
    st: "PENDING",
  },
  {
    id: 11,
    sym: "Dự thảo KH Ngày hội Đại đoàn kết",
    org: "Phòng quản lý hành chính Xã",
    sum: "Kế hoạch tổ chức Ngày hội Đại đoàn kết toàn dân tộc tại các thôn",
    to: 7,
    r: "DRAFT_RETURNED",
    due: 1,
    sec: 0,
    ins: "Bổ sung dự toán kinh phí và phân công cụ thể cho từng thôn.",
    files: ["KH_Ngay_hoi_DDK_v1.docx"],
    st: "PENDING",
  },
  {
    id: 3,
    sym: "312/UBND-KGVX",
    org: "Ủy ban nhân dân tỉnh",
    sum: "V/v tổ chức Ngày hội Đại đoàn kết toàn dân tộc năm 2026",
    to: 1,
    r: "DIRECTION",
    due: 3,
    sec: 0,
    ins: "Văn bản khẩn của UBND tỉnh, kính trình PCT cho ý kiến.",
    files: ["312_UBND_KGVX.pdf"],
    st: "PENDING",
  },
  {
    id: 2,
    sym: "845/SGDĐT-GDTrH",
    org: "Sở Giáo dục và Đào tạo",
    sum: "Kế hoạch tổ chức kỳ thi chọn học sinh giỏi năm học 2026–2027",
    to: 2,
    r: "DIRECTION",
    due: 7,
    sec: 0,
    ins: "",
    files: ["845_SGDDT_GDTrH.pdf"],
    st: "PENDING",
  },
];

const APPROVAL_ITEMS = [
  {
    id: 4,
    title: "Tờ trình đề nghị công nhận sáng kiến cấp cơ sở năm 2026",
    submittedBy: "Bùi Ngọc Lan (CV KH & CN)",
    approverIds: [1],
  },
  {
    id: 1,
    title: "Báo cáo kết quả chuẩn bị kỳ thi chọn học sinh giỏi",
    submittedBy: "Vũ Thu Hà (CV Giáo dục)",
    approverIds: [2, 3],
  },
];

const NOTIFICATIONS_DATA = [
  [1, "Có văn bản cần cho ý kiến chỉ đạo", "312/UBND-KGVX – Tổ chức Ngày hội Đại đoàn kết toàn dân tộc", "DOC", 3, 0, 63],
  [1, "Có dự thảo trình lên chờ bạn duyệt", "Tờ trình đề nghị công nhận sáng kiến cấp cơ sở năm 2026", "APR", 4, 0, 32],
  [2, "Có dự thảo chờ bạn duyệt ký", "Báo cáo kết quả chuẩn bị kỳ thi chọn học sinh giỏi", "APR", 1, 0, 33],
  [2, "Có văn bản cần cho ý kiến chỉ đạo", "845/SGDĐT-GDTrH – Kỳ thi chọn học sinh giỏi", "DOC", 2, 1, 110],
  [3, "Bạn được ủy quyền ký duyệt", "Từ Trưởng phòng Trần Thị Bình, thời hạn 30 ngày", "DEL", 0, 1, 120],
  [3, "Có dự thảo chờ duyệt (theo ủy quyền)", "Báo cáo kết quả chuẩn bị kỳ thi chọn học sinh giỏi", "APR", 1, 0, 33],
  [3, "Có đề xuất xin gia hạn nhiệm vụ", "NV000003 – Tổng hợp số liệu đầu năm học 2026–2027", "EXT", 1, 0, 39],
  [4, "Bạn được giao xử lý một văn bản", "58/SNV-CCVC – Rà soát quy hoạch cán bộ (MẬT)", "DOC", 6, 1, 64],
  [4, "Có văn bản đến chưa vào sổ", "1602/GM-SYT – Giấy mời hội nghị tiêm chủng mở rộng", "DOC", 7, 0, 1],
  [4, "Nhiệm vụ sắp đến hạn", "NV000012 – Rà soát hồ sơ đề nghị khen thưởng cuối năm (hạn hôm nay)", "TASK", 12, 0, 6],
  [5, "Bạn được giao nhiệm vụ mới", "NV000001 – Tham mưu kế hoạch phòng, chống sốt xuất huyết", "TASK", 1, 1, 168],
  [5, "Bạn được giao xử lý một văn bản", "1520/SYT-NVY – Phòng, chống bệnh sốt xuất huyết", "DOC", 1, 0, 160],
  [5, "Nhiệm vụ đã quá hạn", "NV000002 – Báo cáo kết quả tiêm chủng mở rộng tháng", "TASK", 2, 0, 6],
  [6, "Nhiệm vụ đã quá hạn", "NV000003 – Tổng hợp số liệu đầu năm học 2026–2027", "TASK", 3, 0, 6],
  [6, "Bạn được giao xử lý một văn bản", "901/SGDĐT-KHTC – Báo cáo số liệu đầu năm học", "DOC", 8, 1, 300],
  [7, "Dự thảo bị trả lại", "Bổ sung dự toán kinh phí và phân công cụ thể cho từng thôn.", "DOC", 11, 0, 39],
  [8, "Kết quả đề xuất gia hạn", "Đồng ý gia hạn nhiệm vụ NV000007", "EXT", 2, 1, 38],
  [9, "Kết quả đề xuất gia hạn", "Từ chối: Đề nghị hoàn thành đúng hạn để kịp tổng hợp báo cáo quý.", "EXT", 3, 0, 34],
  [9, "Nhiệm vụ đã quá hạn", "NV000009 – Thống kê cơ sở tín ngưỡng trên địa bàn", "TASK", 9, 0, 6],
].map((row, idx) => ({
  uid: idx + 1,
  userId: row[0],
  title: row[1],
  message: row[2],
  entityType: row[3],
  entityId: row[4],
  read: Boolean(row[5]),
  hoursAgo: row[6],
}));

export function getWaitingDocuments(userId) {
  return DOCUMENTS_DATA.filter(
    (d) => d.to === userId && d.r !== "DIRECTION" && d.st !== "DONE",
  );
}

export function getDirectionDocuments(userId) {
  return DOCUMENTS_DATA.filter(
    (d) => d.to === userId && d.r === "DIRECTION" && d.st !== "DONE",
  );
}

export function getDocumentById(docId) {
  return DOCUMENTS_DATA.find((d) => d.id === Number(docId)) || null;
}

export function updateDocumentStatus(docId, newStatus) {
  const doc = getDocumentById(docId);
  if (!doc) return null;
  doc.st = newStatus;
  return doc;
}

export function getPendingApprovals(userId, roleCode, canApprove) {
  if (!canApprove) return [];
  return APPROVAL_ITEMS.filter((item) => item.approverIds.includes(userId));
}

export function getUserNotifications(userId) {
  return NOTIFICATIONS_DATA.filter((n) => n.userId === userId);
}

export function getUnreadNotificationCount(userId) {
  return getUserNotifications(userId).filter((n) => !n.read).length;
}

export function markNotificationRead(uid) {
  const note = NOTIFICATIONS_DATA.find((n) => n.uid === Number(uid));
  if (note) note.read = true;
  return note || null;
}

export function markAllNotificationsRead(userId) {
  getUserNotifications(userId).forEach((n) => {
    n.read = true;
  });
}
