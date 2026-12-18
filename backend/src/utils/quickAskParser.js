/**
 * 3.4 – Phân tích câu hỏi "Hỏi tình hình" bằng quy tắc từ khóa (không dùng AI, không suy đoán).
 * Trả { intent, fieldId, scopeWord, legal } để service truy vấn đúng dữ liệu trong quyền người hỏi.
 *
 * Ý định hỗ trợ:
 *   OVERDUE_TASKS   việc quá hạn / trễ hạn
 *   DUE_SOON_TASKS  việc sắp đến hạn
 *   MY_TASKS        việc đang làm / còn bao nhiêu việc
 *   PENDING_SIGN    hồ sơ chờ ký / chờ duyệt
 *   WAITING_DOCS    hồ sơ chờ tôi xử lý
 *   DIRECTION_DOCS  văn bản cần chỉ đạo
 *   FIELD_PROGRESS  tiến độ theo lĩnh vực
 *   MEETINGS        lịch họp sắp tới
 *   EXTENSIONS      đề xuất gia hạn
 *   INCOMING_UNREGISTERED  văn bản đến chưa vào sổ
 *   OUT_OF_SCOPE    câu hỏi pháp lý / ngoài dữ liệu hệ thống
 *   UNKNOWN
 */

/** Bỏ dấu tiếng Việt, chữ thường, gọn khoảng trắng. */
function normalize(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const FIELD_KEYWORDS = [
  { fieldId: 1, words: ["noi vu"] },
  { fieldId: 2, words: ["y te"] },
  { fieldId: 3, words: ["giao duc"] },
  { fieldId: 4, words: ["van hoa", "vhxh", "van hoa xa hoi"] },
  { fieldId: 5, words: ["khoa hoc", "khcn", "cong nghe"] },
  { fieldId: 6, words: ["dan toc", "ton giao", "dttg"] },
];

const LEGAL_WORDS = [
  "luat", "nghi dinh", "thong tu", "phap ly", "phap luat", "xu phat", "xu ly vi pham",
  "co hop phap", "co dung quy dinh", "quy dinh nao", "can cu phap",
];

// Thứ tự quan trọng: ý định cụ thể đứng trước ý định chung.
const INTENTS = [
  { intent: "DIRECTION_DOCS", words: ["chi dao", "can chi dao", "cho y kien"] },
  { intent: "PENDING_SIGN", words: ["cho ky", "trinh ky", "cho duyet", "ky duyet", "phe duyet"] },
  { intent: "INCOMING_UNREGISTERED", words: ["chua vao so", "vao so"] },
  { intent: "EXTENSIONS", words: ["gia han"] },
  { intent: "MEETINGS", words: ["lich hop", "cuoc hop", "hop "] },
  { intent: "OVERDUE_TASKS", words: ["qua han", "tre han", "bi tre", "cham tien do"] },
  { intent: "DUE_SOON_TASKS", words: ["sap han", "sap den han", "den han", "gan han"] },
  { intent: "FIELD_PROGRESS", words: ["tien do", "linh vuc", "ket qua thuc hien", "ty le hoan thanh"] },
  { intent: "WAITING_DOCS", words: ["ho so cho", "cho xu ly", "cho toi", "van ban cho", "ho so nao"] },
  { intent: "MY_TASKS", words: ["viec cua toi", "bao nhieu viec", "con viec", "dang lam", "nhiem vu"] },
];

function parseQuestion(question) {
  const text = ` ${normalize(question)} `;
  const legal = LEGAL_WORDS.some((w) => text.includes(` ${w} `) || text.includes(` ${w}`));
  let fieldId = null;
  for (const f of FIELD_KEYWORDS) {
    if (f.words.some((w) => text.includes(` ${w} `) || text.includes(` ${w}`))) {
      fieldId = f.fieldId;
      break;
    }
  }
  if (legal) return { intent: "OUT_OF_SCOPE", fieldId, legal: true, normalized: text.trim() };

  const match = INTENTS.find((i) => i.words.some((w) => text.includes(` ${w}`)));
  let intent = match ? match.intent : "UNKNOWN";
  // "lĩnh vực Y tế có việc nào quá hạn" -> vẫn là quá hạn; chỉ hỏi "lĩnh vực" chung -> tiến độ
  if (intent === "UNKNOWN" && fieldId) intent = "FIELD_PROGRESS";
  return { intent, fieldId, legal: false, normalized: text.trim() };
}

module.exports = { parseQuestion, normalize };
