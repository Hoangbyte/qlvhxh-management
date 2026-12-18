/**
 * Sprint 3 – kiểm thử API THẬT (backend + SQL Server đã chạy 01 -> 14). GHI DỮ LIỆU.
 * Bật bằng: $env:LIVE_API = "1"; $env:LIVE_WRITE = "1"; npm test
 *   3.1 theo dõi nhiệm vụ, giao / chuyển / hủy việc
 *   3.2 tổng hợp giao ban, xuất CSV, lưu và chốt báo cáo
 *   3.3 lịch họp: lập, mời, xác nhận, sửa, hủy, quyền xem
 *   3.4 hỏi tình hình theo quyền
 *   LỖI-01 trạng thái xử lý hồ sơ; khóa / mở sổ
 */
const { describe, it, before } = require("node:test");
const assert = require("node:assert/strict");

const BASE = process.env.API_BASE || "http://localhost:8080";
const LIVE = process.env.LIVE_API === "1" && process.env.LIVE_WRITE === "1";
const skip = LIVE ? false : "Đặt LIVE_API=1 và LIVE_WRITE=1 (CSDL dựng lại được) để chạy";

async function api(path, { token, method = "GET", body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const type = res.headers.get("content-type") || "";
  const json = type.includes("application/json") ? await res.json() : null;
  // giữ nguyên BOM (res.text() tự bỏ BOM)
  const text = json ? null : new TextDecoder("utf-8", { ignoreBOM: true }).decode(await res.arrayBuffer());
  return { status: res.status, json, text, type };
}

async function tokenOf(username) {
  const r = await api("/api/auth/login", { method: "POST", body: { username, password: "Demo@123" } });
  assert.equal(r.status, 200, `Đăng nhập ${username}: ${r.status}`);
  return r.json.data.session_id;
}

function localPlus(minutes) {
  const d = new Date(Date.now() + minutes * 60000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function isoPlusDays(days) {
  const d = new Date(Date.now() + days * 86400000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

describe("Sprint 3 – API thật", { skip }, () => {
  const t = {};
  before(async () => {
    for (const u of ["pct.vhxh", "tp.vhxh", "ptp.vhxh", "cv.noivu", "cv.yte", "cv.giaoduc", "cv.vhxh"]) {
      t[u] = await tokenOf(u);
    }
  });

  describe("3.1 Theo dõi nhiệm vụ", () => {
    const s = {};
    it("TP xem số liệu theo lĩnh vực / người xử lý; CV chỉ thấy việc của mình", async () => {
      const tp = await api("/api/tasks/tracking", { token: t["tp.vhxh"] });
      assert.equal(tp.status, 200, JSON.stringify(tp.json));
      assert.ok(tp.json.data.by_field.length >= 5);
      assert.ok(tp.json.data.by_field.some((f) => f.overdue > 0));
      const cv = await api("/api/tasks/tracking", { token: t["cv.yte"] });
      assert.equal(cv.status, 200);
      assert.ok(cv.json.data.by_assignee.every((a) => a.assignee_name === "Hoàng Minh Đức"));
    });

    it("Danh sách người được giao: TP có, CV bị chặn 403; PTP chỉ thấy mảng phụ trách", async () => {
      const tp = await api("/api/tasks/assignees", { token: t["tp.vhxh"] });
      assert.equal(tp.status, 200);
      assert.ok(tp.json.data.assignees.some((a) => a.user_id === 5));
      assert.ok(!tp.json.data.assignees.some((a) => a.user_id === 1), "không giao cho cấp trên");
      const ptp = await api("/api/tasks/assignees", { token: t["ptp.vhxh"] });
      assert.deepEqual(ptp.json.data.fields.map((f) => f.field_id), [2, 3, 5]);
      const cv = await api("/api/tasks/assignees", { token: t["cv.yte"] });
      assert.equal(cv.status, 403);
    });

    it("TP giao việc (201) -> CV Y tế thấy trong Việc của tôi; lọc theo người xử lý", async () => {
      const r = await api("/api/tasks", {
        token: t["tp.vhxh"], method: "POST",
        body: { title: "Kiểm thử 3.1: rà soát hồ sơ y tế", field_id: 2, assignee_id: 5, due_date: isoPlusDays(5), priority: "HIGH" },
      });
      assert.equal(r.status, 201, JSON.stringify(r.json));
      s.taskId = r.json.data.task_id;
      const mine = await api("/api/tasks?scope=mine&page_size=100", { token: t["cv.yte"] });
      assert.ok(mine.json.data.items.some((x) => x.task_id === s.taskId));
      const filtered = await api("/api/tasks?scope=all&assignee_id=5&priority=HIGH&page_size=100", { token: t["tp.vhxh"] });
      assert.equal(filtered.status, 200);
      assert.ok(filtered.json.data.items.every((x) => x.assignee_id === 5 && x.priority === "HIGH"));
      const bad = await api("/api/tasks", { token: t["tp.vhxh"], method: "POST", body: { title: "x", field_id: 2, assignee_id: 5, due_date: isoPlusDays(-1) } });
      assert.equal(bad.status, 400);
    });

    it("Chuyển việc: thiếu lý do 400, row_ver cũ 409, đúng thì đổi người xử lý; hủy việc", async () => {
      const detail = await api(`/api/tasks/${s.taskId}`, { token: t["tp.vhxh"] });
      const rowVer = detail.json.data.row_ver ?? detail.json.data.task?.row_ver;
      const noReason = await api(`/api/tasks/${s.taskId}/reassign`, { token: t["tp.vhxh"], method: "POST", body: { new_assignee_id: 6 } });
      assert.equal(noReason.status, 400);
      const ok = await api(`/api/tasks/${s.taskId}/reassign`, {
        token: t["tp.vhxh"], method: "POST", body: { new_assignee_id: 6, reason: "Phân công lại theo lịch trực", row_ver: rowVer },
      });
      assert.equal(ok.status, 200, JSON.stringify(ok.json));
      assert.equal(ok.json.data.assignee_id, 6);
      if (rowVer) {
        const stale = await api(`/api/tasks/${s.taskId}/reassign`, {
          token: t["tp.vhxh"], method: "POST", body: { new_assignee_id: 5, reason: "x", row_ver: rowVer },
        });
        assert.equal(stale.status, 409);
      }
      const cvCancel = await api(`/api/tasks/${s.taskId}/cancel`, { token: t["cv.giaoduc"], method: "POST", body: { reason: "x" } });
      assert.equal(cvCancel.status, 403);
      const cancel = await api(`/api/tasks/${s.taskId}/cancel`, { token: t["tp.vhxh"], method: "POST", body: { reason: "Giao trùng" } });
      assert.equal(cancel.status, 200);
      assert.equal(cancel.json.data.status, "CANCELLED");
    });
  });

  describe("3.2 Tổng hợp giao ban", () => {
    const from = isoPlusDays(-30);
    const to = isoPlusDays(0);
    it("TP xem số liệu đối chiếu khớp; CV bị chặn 403; kỳ sai 400", async () => {
      const r = await api(`/api/briefing/summary?from=${from}&to=${to}`, { token: t["tp.vhxh"] });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.equal(r.json.data.reconciliation.ok, true, JSON.stringify(r.json.data.reconciliation));
      assert.equal(r.json.data.by_field.at(-1).field_code, "TOTAL");
      assert.ok(r.json.data.late_tasks.length > 0);
      assert.equal((await api(`/api/briefing/summary?from=${from}&to=${to}`, { token: t["cv.yte"] })).status, 403);
      assert.equal((await api(`/api/briefing/summary?from=${to}&to=${from}`, { token: t["tp.vhxh"] })).status, 400);
    });

    it("Xuất CSV có BOM, đủ 3 phần", async () => {
      const r = await api(`/api/briefing/summary/export?from=${from}&to=${to}`, { token: t["pct.vhxh"] });
      assert.equal(r.status, 200);
      assert.match(r.type, /text\/csv/);
      assert.equal(r.text.charCodeAt(0), 0xfeff);
      assert.match(r.text, /I\. THEO LĨNH VỰC/);
      assert.match(r.text, /III\. VIỆC QUÁ HẠN/);
    });

    it("TP lưu báo cáo, PCT không chốt được, TP chốt; xuất CSV báo cáo đã lưu", async () => {
      const created = await api("/api/briefing/reports", {
        token: t["tp.vhxh"], method: "POST", body: { title: "Giao ban kiểm thử", from, to, note: "Nhận xét thử" },
      });
      assert.equal(created.status, 201, JSON.stringify(created.json));
      const id = created.json.data.report_id;
      assert.equal(created.json.data.status, "DRAFT");
      assert.ok(created.json.data.lines.length >= 6);
      const pct = await api(`/api/briefing/reports/${id}/finalize`, { token: t["pct.vhxh"], method: "POST", body: {} });
      assert.equal(pct.status, 403);
      const fin = await api(`/api/briefing/reports/${id}/finalize`, { token: t["tp.vhxh"], method: "POST", body: {} });
      assert.equal(fin.status, 200);
      assert.equal(fin.json.data.status, "FINAL");
      const list = await api("/api/briefing/reports", { token: t["ptp.vhxh"] });
      assert.ok(list.json.data.some((x) => x.report_id === id));
      const csv = await api(`/api/briefing/reports/${id}/export`, { token: t["tp.vhxh"] });
      assert.equal(csv.status, 200);
      assert.match(csv.text, /Đã chốt/);
    });
  });

  describe("3.3 Lịch họp", () => {
    const s = {};
    it("CV không lập lịch (403); TP lập lịch mời CV Y tế (201)", async () => {
      assert.equal((await api("/api/meetings/options", { token: t["cv.yte"] })).status, 403);
      const opts = await api("/api/meetings/options", { token: t["tp.vhxh"] });
      assert.equal(opts.status, 200);
      const body = {
        title: "Họp kiểm thử Sprint 3", content: "Rà soát nhiệm vụ", location: "Phòng họp 2",
        start_at: localPlus(60 * 24 * 6), end_at: localPlus(60 * 24 * 6 + 60), chaired_by: 2, remind_before_minutes: 60,
        participants: [{ user_id: 5 }, { user_id: 4, role: "SECRETARY" }], document_ids: [1],
      };
      assert.equal((await api("/api/meetings", { token: t["cv.yte"], method: "POST", body })).status, 403);
      const r = await api("/api/meetings", { token: t["tp.vhxh"], method: "POST", body });
      assert.equal(r.status, 201, JSON.stringify(r.json));
      s.id = r.json.data.meeting_id;
      assert.equal(r.json.data.participants.find((p) => p.user_id === 2).participant_role, "CHAIR");
      assert.equal(r.json.data.documents.length, 1);
      const dup = await api("/api/meetings", { token: t["ptp.vhxh"], method: "POST", body: { ...body, participants: [] } });
      assert.equal(dup.status, 409, "chủ trì trùng giờ");
    });

    it("CV Y tế thấy và xác nhận tham dự; CV VHXH không được mời -> 404", async () => {
      const list = await api("/api/meetings?scope=upcoming", { token: t["cv.yte"] });
      assert.ok(list.json.data.some((m) => m.meeting_id === s.id));
      const resp = await api(`/api/meetings/${s.id}/respond`, { token: t["cv.yte"], method: "POST", body: { attendance: "ACCEPTED" } });
      assert.equal(resp.status, 200);
      assert.equal(resp.json.data.my_attendance, "ACCEPTED");
      assert.equal((await api(`/api/meetings/${s.id}`, { token: t["cv.vhxh"] })).status, 404);
      const notes = await api("/api/notifications?page_size=50", { token: t["cv.yte"] });
      assert.ok(notes.json.data.items.some((n) => n.entity_type === "MEETING" && n.entity_id === s.id));
    });

    it("TP sửa lịch, giao việc sau họp; hủy thiếu lý do 400, có lý do -> CANCELLED", async () => {
      const upd = await api(`/api/meetings/${s.id}`, {
        token: t["tp.vhxh"], method: "PUT",
        body: { title: "Họp kiểm thử Sprint 3 (đổi phòng)", location: "Hội trường", start_at: localPlus(60 * 24 * 6),
          end_at: localPlus(60 * 24 * 6 + 90), chaired_by: 2, participants: [{ user_id: 5 }, { user_id: 6 }] },
      });
      assert.equal(upd.status, 200, JSON.stringify(upd.json));
      assert.ok(upd.json.data.participants.some((p) => p.user_id === 6));
      assert.ok(!upd.json.data.participants.some((p) => p.user_id === 4));
      const task = await api("/api/tasks", {
        token: t["tp.vhxh"], method: "POST",
        body: { title: "Việc sau họp", field_id: 3, assignee_id: 6, due_date: isoPlusDays(10), meeting_id: s.id },
      });
      assert.equal(task.status, 201);
      const detail = await api(`/api/meetings/${s.id}`, { token: t["tp.vhxh"] });
      assert.ok(detail.json.data.tasks.some((x) => x.task_id === task.json.data.task_id));
      assert.equal((await api(`/api/meetings/${s.id}/status`, { token: t["tp.vhxh"], method: "POST", body: { status: "CANCELLED" } })).status, 400);
      const c = await api(`/api/meetings/${s.id}/status`, { token: t["tp.vhxh"], method: "POST", body: { status: "CANCELLED", note: "Lãnh đạo bận" } });
      assert.equal(c.status, 200);
      assert.equal(c.json.data.status, "CANCELLED");
    });
  });

  describe("3.4 Hỏi tình hình", () => {
    it("TP hỏi việc quá hạn: trả lời toàn phòng, nêu bộ lọc và thời điểm", async () => {
      const r = await api("/api/quick-ask", { token: t["tp.vhxh"], method: "POST", body: { question: "Việc nào đang quá hạn?" } });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.equal(r.json.data.intent, "OVERDUE_TASKS");
      assert.equal(r.json.data.scope, "toàn phòng");
      assert.ok(r.json.data.items.length > 0);
      assert.ok(r.json.data.filters && r.json.data.as_of);
    });

    it("CV Y tế hỏi cùng câu chỉ thấy việc của mình", async () => {
      const r = await api("/api/quick-ask", { token: t["cv.yte"], method: "POST", body: { question: "viec nao qua han" } });
      assert.equal(r.status, 200);
      assert.equal(r.json.data.scope, "của riêng bạn");
      assert.ok(r.json.data.items.every((i) => i.detail.startsWith("Hoàng Minh Đức")));
    });

    it("Lọc theo lĩnh vực, hồ sơ chờ ký, câu hỏi pháp lý bị từ chối, câu trống 400", async () => {
      const yt = await api("/api/quick-ask", { token: t["tp.vhxh"], method: "POST", body: { question: "Lĩnh vực Giáo dục có việc nào quá hạn?" } });
      assert.ok(yt.json.data.items.every((i) => i.detail.includes("Giáo dục")));
      const sign = await api("/api/quick-ask", { token: t["tp.vhxh"], method: "POST", body: { question: "Hồ sơ nào đang chờ ký?" } });
      assert.equal(sign.json.data.intent, "PENDING_SIGN");
      const legal = await api("/api/quick-ask", { token: t["tp.vhxh"], method: "POST", body: { question: "Theo nghị định 30 có được ký thay không?" } });
      assert.equal(legal.json.data.intent, "OUT_OF_SCOPE");
      assert.equal((await api("/api/quick-ask", { token: t["tp.vhxh"], method: "POST", body: { question: "  " } })).status, 400);
    });
  });

  describe("LỖI-01 trạng thái xử lý hồ sơ và khóa sổ", () => {
    it("CV Y tế: Đang xử lý -> Đã xử lý (có kết quả); người khác 404", async () => {
      assert.equal((await api("/api/documents/handlings/2/status", { token: t["cv.giaoduc"], method: "POST", body: { status: "IN_PROGRESS" } })).status, 404);
      const a = await api("/api/documents/handlings/2/status", { token: t["cv.yte"], method: "POST", body: { status: "IN_PROGRESS" } });
      assert.equal(a.status, 200, JSON.stringify(a.json));
      assert.ok(a.json.data.started_at);
      const waiting = await api("/api/dashboard/waiting-documents?page_size=50", { token: t["cv.yte"] });
      assert.ok(waiting.json.data.items.find((d) => d.document_id === 1)?.handling_started_at);
      assert.equal((await api("/api/documents/handlings/2/status", { token: t["cv.yte"], method: "POST", body: { status: "DONE" } })).status, 400);
      const b = await api("/api/documents/handlings/2/status", { token: t["cv.yte"], method: "POST", body: { status: "DONE", note: "Đã tham mưu kế hoạch" } });
      assert.equal(b.status, 200);
      assert.equal(b.json.data.status, "DONE");
      assert.equal(b.json.data.document_status, "COMPLETED");
    });

    it("Văn thư khóa sổ; không tự mở lại (403); TP mở lại", async () => {
      const lock = await api("/api/documents/books/2/status", { token: t["cv.noivu"], method: "POST", body: { is_active: false, reason: "Khóa thử" } });
      assert.equal(lock.status, 200, JSON.stringify(lock.json));
      assert.equal(lock.json.data.is_active, false);
      assert.equal((await api("/api/documents/books/2/status", { token: t["cv.noivu"], method: "POST", body: { is_active: true, reason: "x" } })).status, 403);
      const open = await api("/api/documents/books/2/status", { token: t["tp.vhxh"], method: "POST", body: { is_active: true, reason: "Mở lại" } });
      assert.equal(open.status, 200);
      assert.equal(open.json.data.is_active, true);
    });
  });
});
