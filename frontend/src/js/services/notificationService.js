const NOTIFICATIONS_DATA = [
  [1, "Có văn bản cần cho ý kiến chỉ đạo", "312/UBND-KGVX – Tổ chức Ngày hội Đại đoàn kết toàn dân tộc", "DIR", 3, 0, 63],
  [1, "Có dự thảo trình lên chờ bạn duyệt", "Tờ trình đề nghị công nhận sáng kiến cấp cơ sở năm 2026", "APR", 4, 0, 32],
  [2, "Có dự thảo chờ bạn duyệt ký", "Báo cáo kết quả chuẩn bị kỳ thi chọn học sinh giỏi", "APR", 1, 0, 33],
  [2, "Có văn bản cần cho ý kiến chỉ đạo", "845/SGDĐT-GDTrH – Kỳ thi chọn học sinh giỏi", "DIR", 2, 1, 110],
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

let nextUid = NOTIFICATIONS_DATA.length + 1;

export function getUserNotifications(userId) {
  return NOTIFICATIONS_DATA.filter((n) => n.userId === Number(userId));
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

export function pushLocalNotification({ userId, title, message, entityType = "DOC", entityId = 0 }) {
  const item = {
    uid: nextUid++,
    userId: Number(userId),
    title,
    message,
    entityType,
    entityId: Number(entityId) || 0,
    read: false,
    hoursAgo: 0,
  };
  NOTIFICATIONS_DATA.unshift(item);
  return item;
}