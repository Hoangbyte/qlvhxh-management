/**
 * Sprint 3 – kiểm thử đơn vị không cần CSDL:
 *   3.4 phân tích câu hỏi Hỏi tình hình (quickAskParser)
 *   3.2 đối chiếu số liệu và xuất CSV giao ban (briefingService)
 *   3.3 đọc thời gian họp (meetingService.parseLocalDateTime)
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { parseQuestion, normalize } = require("../src/utils/quickAskParser");
const briefing = require("../src/services/briefingService");
const { parseLocalDateTime } = require("../src/services/meetingService");

describe("3.4 – phân tích câu hỏi Hỏi tình hình", () => {
  const cases = [
    ["Việc nào đang quá hạn?", "OVERDUE_TASKS", null],
    ["việc nào sắp đến hạn", "DUE_SOON_TASKS", null],
    ["Hồ sơ nào đang chờ ký?", "PENDING_SIGN", null],
    ["Hồ sơ nào đang chờ tôi xử lý?", "WAITING_DOCS", null],
    ["Tiến độ từng lĩnh vực hôm nay?", "FIELD_PROGRESS", null],
    ["Lĩnh vực Y tế có việc nào quá hạn?", "OVERDUE_TASKS", 2],
    ["Tình hình giáo dục thế nào", "FIELD_PROGRESS", 3],
    ["Lịch họp tuần này?", "MEETINGS", null],
    ["Có đề xuất gia hạn nào đang chờ?", "EXTENSIONS", null],
    ["Văn bản nào cần chỉ đạo?", "DIRECTION_DOCS", null],
    ["Văn bản đến nào chưa vào sổ?", "INCOMING_UNREGISTERED", null],
    ["Tôi còn bao nhiêu việc?", "MY_TASKS", null],
    ["Theo Nghị định 30 thì có được ký thay không?", "OUT_OF_SCOPE", null],
    ["Thời tiết hôm nay", "UNKNOWN", null],
  ];
  for (const [question, intent, fieldId] of cases) {
    it(`"${question}" -> ${intent}`, () => {
      const parsed = parseQuestion(question);
      assert.equal(parsed.intent, intent);
      if (fieldId !== null) assert.equal(parsed.fieldId, fieldId);
    });
  }

  it("bỏ dấu tiếng Việt, kể cả chữ đ", () => {
    assert.equal(normalize("  Đã QUÁ hạn!! "), "da qua han");
  });
});

describe("3.2 – đối chiếu và xuất CSV giao ban", () => {
  const row = (name, code, t, a, b, c, d) => ({
    field_name: name, field_code: code, tasks_total: t, tasks_done_on_time: a, tasks_done_late: b,
    tasks_in_progress: c, tasks_overdue: d, pending_approvals: 0, docs_in: 0, docs_out: 0, completion_rate: null,
  });

  it("số liệu khớp thì ok = true", () => {
    const r = briefing.reconcile([row("Y tế", "YT", 3, 1, 0, 1, 1), row("Giáo dục", "GD", 2, 0, 1, 1, 0),
      row("TỔNG CỘNG", "TOTAL", 5, 1, 1, 2, 1)]);
    assert.equal(r.ok, true);
  });

  it("phát hiện dòng không cộng đủ và dòng tổng lệch", () => {
    const r = briefing.reconcile([row("Y tế", "YT", 4, 1, 0, 1, 1), row("TỔNG CỘNG", "TOTAL", 3, 1, 0, 1, 1)]);
    assert.equal(r.ok, false);
    assert.ok(r.issues.length >= 2);
  });

  it("CSV có BOM UTF-8, chặn chèn công thức Excel và bọc dấu phẩy", () => {
    assert.equal(briefing.csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
    assert.equal(briefing.csvCell("a, b"), '"a, b"');
    const csv = briefing.summaryToCsv({
      period: { from: "2026-12-01", to: "2026-12-10" },
      generated_at: "2026-12-10T08:00:00Z",
      reconciliation: { ok: true, issues: [] },
      by_field: [row("Y tế", "YT", 1, 1, 0, 0, 0)],
      by_assignee: [],
      late_tasks: [],
    });
    assert.equal(csv.charCodeAt(0), 0xfeff);
    assert.match(csv, /Y tế,1,1,0,0,0/);
  });
});

describe("3.3 – thời gian họp", () => {
  it("nhận YYYY-MM-DDTHH:mm, giữ nguyên giờ đã nhập", () => {
    assert.equal(parseLocalDateTime("2026-12-15T08:30", "x").toISOString(), "2026-12-15T08:30:00.000Z");
  });
  it("từ chối ngày không tồn tại hoặc sai định dạng", () => {
    assert.throws(() => parseLocalDateTime("2026-02-30T08:00", "x"));
    assert.throws(() => parseLocalDateTime("15/12/2026 08:00", "x"));
  });
});
