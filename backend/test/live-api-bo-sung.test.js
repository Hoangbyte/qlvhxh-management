/**
 * Kiểm thử API THẬT cho phần bổ sung (CSDL đã chạy 01 -> 18, backend đang chạy). GHI DỮ LIỆU.
 * Bật bằng: $env:LIVE_API = "1"; $env:LIVE_WRITE = "1"; npm test
 * Đầu và cuối bộ kiểm thử gọi "Khôi phục dữ liệu mẫu" nên chạy được nhiều lần, không ảnh hưởng bộ khác.
 */
const { describe, it, before, after } = require("node:test");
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
  if (type.includes("application/json")) return { status: res.status, json: await res.json(), type };
  return { status: res.status, buf: Buffer.from(await res.arrayBuffer()), type, headers: res.headers };
}

async function login(username, password = "Demo@123") {
  return api("/api/auth/login", { method: "POST", body: { username, password } });
}

async function tokenOf(username) {
  const r = await login(username);
  assert.equal(r.status, 200, `Đăng nhập ${username}: ${JSON.stringify(r.json)}`);
  return r.json.data.session_id;
}

function isoPlusDays(days) {
  const d = new Date(Date.now() + days * 86400000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

async function resetDemo() {
  const tp = await tokenOf("tp.vhxh");
  const r = await api("/api/admin/demo-data/reset", { token: tp, method: "POST" });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r;
}

describe("Bổ sung – API thật", { skip }, () => {
  const t = {};
  async function relogin() {
    for (const u of ["pct.vhxh", "tp.vhxh", "ptp.vhxh", "cv.yte", "cv.giaoduc", "cv.vhxh", "cv.dttg"]) t[u] = await tokenOf(u);
  }
  before(async () => {
    await resetDemo();
    await relogin();
  });
  after(async () => {
    await resetDemo();
  });

  describe("Vòng đời nhiệm vụ", () => {
    it("Nhận việc: chỉ người được giao; lifecycle báo nút được bấm", async () => {
      const lc = await api("/api/tasks/4/lifecycle", { token: t["cv.giaoduc"] });
      assert.equal(lc.status, 200, JSON.stringify(lc.json));
      assert.equal(lc.json.data.actions.can_accept, true);
      assert.equal((await api("/api/tasks/4/accept", { token: t["cv.yte"], method: "POST", body: {} })).status, 403);
      const a = await api("/api/tasks/4/accept", { token: t["cv.giaoduc"], method: "POST", body: {} });
      assert.equal(a.status, 200, JSON.stringify(a.json));
      assert.equal(a.json.data.status, "IN_PROGRESS");
      assert.equal((await api("/api/tasks/4/accept", { token: t["cv.giaoduc"], method: "POST", body: {} })).status, 409);
    });

    it("Trả lại việc giao sai -> TP thấy trong hàng chờ, giao lại -> Mới giao", async () => {
      assert.equal((await api("/api/tasks/10/return", { token: t["cv.dttg"], method: "POST", body: {} })).status, 400);
      const r = await api("/api/tasks/10/return", { token: t["cv.dttg"], method: "POST", body: { reason: "Không thuộc lĩnh vực" } });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.equal(r.json.data.status, "RETURNED");
      const mine = await api("/api/tasks?scope=mine&page_size=100", { token: t["cv.dttg"] });
      assert.ok(!mine.json.data.items.some((x) => x.task_id === 10), "việc đã trả không còn trong Việc của tôi");
      const q = await api("/api/tasks/my-queue", { token: t["tp.vhxh"] });
      assert.ok(q.json.data.items.some((x) => x.task_id === 10 && x.status === "RETURNED" && x.return_reason));
      const lc = await api("/api/tasks/10/lifecycle", { token: t["tp.vhxh"] });
      assert.equal(lc.json.data.actions.can_reassign_back, true);
      const g = await api("/api/tasks/10/reassign", { token: t["tp.vhxh"], method: "POST", body: { new_assignee_id: 7, reason: "Giao đúng lĩnh vực" } });
      assert.equal(g.status, 200, JSON.stringify(g.json));
      assert.equal(g.json.data.status, "NEW");
    });

    it("Việc quá hạn báo tiến độ phải có lý do chậm", async () => {
      const no = await api("/api/tasks/2/progress", { token: t["cv.yte"], method: "PATCH", body: { new_status: "IN_PROGRESS", progress_percent: 80 } });
      assert.equal(no.status, 400);
      const ok = await api("/api/tasks/2/progress", {
        token: t["cv.yte"], method: "PATCH",
        body: { new_status: "IN_PROGRESS", progress_percent: 80, note: "Đang tổng hợp", late_reason: "Trạm Y tế gửi số liệu chậm" },
      });
      assert.equal(ok.status, 200, JSON.stringify(ok.json));
      const lc = await api("/api/tasks/2/lifecycle", { token: t["cv.yte"] });
      assert.ok(lc.json.data.events.some((e) => e.late_reason === "Trạm Y tế gửi số liệu chậm"));
    });

    it("Nộp kết quả có minh chứng -> Chờ đánh giá -> Chưa đạt -> nộp lại -> Đạt -> Hoàn thành", async () => {
      assert.equal((await api("/api/tasks/1/submit-result", { token: t["cv.yte"], method: "POST", body: { result_note: "Xong" } })).status, 400);
      const s1 = await api("/api/tasks/1/submit-result", {
        token: t["cv.yte"], method: "POST", body: { result_note: "Đã trình kế hoạch", reply_symbol: "15/KH-VHXH" },
      });
      assert.equal(s1.status, 200, JSON.stringify(s1.json));
      assert.equal(s1.json.data.status, "SUBMITTED");
      const q = await api("/api/tasks/my-queue", { token: t["tp.vhxh"] });
      assert.ok(q.json.data.to_review >= 1);
      assert.equal((await api("/api/tasks/1/evaluate", { token: t["ptp.vhxh"], method: "POST", body: { decision: "PASS" } })).status, 403);
      assert.equal((await api("/api/tasks/1/evaluate", { token: t["tp.vhxh"], method: "POST", body: { decision: "FAIL" } })).status, 400);
      const f = await api("/api/tasks/1/evaluate", { token: t["tp.vhxh"], method: "POST", body: { decision: "FAIL", note: "Thiếu dự toán" } });
      assert.equal(f.json.data.status, "IN_PROGRESS");
      await api("/api/tasks/1/submit-result", { token: t["cv.yte"], method: "POST", body: { result_note: "Bổ sung dự toán", evidence_note: "Bản kế hoạch có dự toán" } });
      const p = await api("/api/tasks/1/evaluate", { token: t["tp.vhxh"], method: "POST", body: { decision: "PASS", note: "Đạt" } });
      assert.equal(p.json.data.status, "DONE");
      const lc = await api("/api/tasks/1/lifecycle", { token: t["cv.yte"] });
      assert.equal(lc.json.data.results.length, 2);
      assert.deepEqual(lc.json.data.results.map((r) => r.decision), ["PASSED", "FAILED"]);
      const d = await api("/api/tasks/1", { token: t["cv.yte"] });
      assert.equal(d.json.data.status, "DONE");
    });

    it("Giao tiếp việc con: TP giao từ NV14 cho CV VHXH; PTP không giao được từ việc không phải của mình", async () => {
      const due = isoPlusDays(3);
      assert.equal((await api("/api/tasks/14/subtasks", { token: t["ptp.vhxh"], method: "POST",
        body: { title: "X", assignee_id: 5, due_date: due } })).status, 403);
      const c = await api("/api/tasks/14/subtasks", { token: t["tp.vhxh"], method: "POST",
        body: { title: "Tổng hợp số liệu văn hóa quý IV", assignee_id: 7, due_date: due } });
      assert.equal(c.status, 201, JSON.stringify(c.json));
      const lc = await api("/api/tasks/14/lifecycle", { token: t["tp.vhxh"] });
      assert.ok(lc.json.data.children.some((x) => x.task_id === c.json.data.task_id));
      const child = await api(`/api/tasks/${c.json.data.task_id}/lifecycle`, { token: t["cv.vhxh"] });
      assert.equal(child.json.data.parent.task_id, 14);
    });
  });

  describe("Tài khoản và nhật ký", () => {
    const s = {};
    it("Danh sách tài khoản: TP được, CV 403", async () => {
      const r = await api("/api/admin/users", { token: t["tp.vhxh"] });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.ok(r.json.data.users.length >= 9);
      assert.ok(r.json.data.roles.length === 9);
      assert.equal((await api("/api/admin/users", { token: t["cv.yte"] })).status, 403);
    });

    it("Tạo tài khoản -> mật khẩu tạm -> bắt buộc đổi mật khẩu trước khi dùng", async () => {
      const c = await api("/api/admin/users", { token: t["tp.vhxh"], method: "POST",
        body: { username: "cv.thu", full_name: "Nguyễn Thu", role_ids: [5], email: "cv.thu@demo.local" } });
      assert.equal(c.status, 201, JSON.stringify(c.json));
      assert.equal(c.json.data.temp_password.length, 10);
      s.id = c.json.data.user_id;
      const dup = await api("/api/admin/users", { token: t["tp.vhxh"], method: "POST", body: { username: "cv.thu", full_name: "X", role_ids: [5] } });
      assert.equal(dup.status, 409);
      const l = await login("cv.thu", c.json.data.temp_password);
      assert.equal(l.status, 200, JSON.stringify(l.json));
      const tok = l.json.data.session_id;
      const me = await api("/api/auth/me", { token: tok });
      assert.equal(me.json.data.user.must_change_password, true);
      const blocked = await api("/api/tasks", { token: tok });
      assert.equal(blocked.status, 403);
      assert.equal(blocked.json.error.code, "PASSWORD_CHANGE_REQUIRED");
      assert.equal((await api("/api/auth/change-password", { token: tok, method: "POST",
        body: { current_password: c.json.data.temp_password, new_password: "abc" } })).status, 400);
      assert.equal((await api("/api/auth/change-password", { token: tok, method: "POST",
        body: { current_password: "sai", new_password: "Thu@2026xyz" } })).status, 400);
      const ok = await api("/api/auth/change-password", { token: tok, method: "POST",
        body: { current_password: c.json.data.temp_password, new_password: "Thu@2026xyz" } });
      assert.equal(ok.status, 200, JSON.stringify(ok.json));
      assert.equal((await api("/api/tasks", { token: tok })).status, 200);
      s.token = tok;
    });

    it("Cấp lại mật khẩu tạm: phiên cũ mất hiệu lực, mật khẩu cũ không dùng được", async () => {
      const r = await api(`/api/admin/users/${s.id}/reset-password`, { token: t["tp.vhxh"], method: "POST", body: {} });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.equal((await api("/api/auth/me", { token: s.token })).status, 401);
      assert.equal((await login("cv.thu", "Thu@2026xyz")).status, 401);
      assert.equal((await login("cv.thu", r.json.data.temp_password)).status, 200);
      assert.equal((await api("/api/admin/users/1/reset-password", { token: t["tp.vhxh"], method: "POST", body: {} })).status, 403);
    });

    it("Khóa tài khoản phải có lý do; khóa thì không đăng nhập được; mở lại được", async () => {
      assert.equal((await api(`/api/admin/users/${s.id}/status`, { token: t["tp.vhxh"], method: "POST", body: { is_active: false } })).status, 400);
      const lock = await api(`/api/admin/users/${s.id}/status`, { token: t["tp.vhxh"], method: "POST", body: { is_active: false, reason: "Chuyển công tác" } });
      assert.equal(lock.status, 200, JSON.stringify(lock.json));
      const users = await api("/api/admin/users", { token: t["tp.vhxh"] });
      assert.equal(users.json.data.users.find((u) => u.user_id === s.id).is_active, false);
      const unlock = await api(`/api/admin/users/${s.id}/status`, { token: t["tp.vhxh"], method: "POST", body: { is_active: true } });
      assert.equal(unlock.status, 200);
    });

    it("Nhật ký thao tác: TP lọc theo hành động; CV 403", async () => {
      const r = await api("/api/admin/audit-logs?action=ACCOUNT_CREATE&page_size=10", { token: t["tp.vhxh"] });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.ok(r.json.data.items.length >= 1);
      assert.ok(r.json.data.items.every((x) => x.action === "ACCOUNT_CREATE"));
      assert.ok(r.json.meta.total >= 1);
      const k = await api(`/api/admin/audit-logs?entity_type=TASK&entity_id=1`, { token: t["pct.vhxh"] });
      assert.ok(k.json.data.items.some((x) => x.action === "EVALUATE"));
      assert.equal((await api("/api/admin/audit-logs", { token: t["cv.yte"] })).status, 403);
      assert.equal((await api("/api/admin/audit-logs?action=HACK", { token: t["tp.vhxh"] })).status, 400);
    });
  });

  describe("Soạn thảo NĐ 30", () => {
    const good = {
      co_quan_chu_quan: "ỦY BAN NHÂN DÂN XÃ AN HÒA",
      co_quan_ban_hanh: "PHÒNG VĂN HÓA - XÃ HỘI",
      so_ky_hieu: "Số:    /KH-VHXH",
      dia_danh_ngay: "An Hòa, ngày 05 tháng 01 năm 2027",
      trich_yeu: "Phòng, chống dịch sốt xuất huyết năm 2027",
      noi_dung: "I. MỤC ĐÍCH\nChủ động phòng, chống dịch.",
      chuc_vu: "TRƯỞNG PHÒNG",
      nguoi_ky: "Trần Thị Bình",
      noi_nhan: ["- Trạm Y tế xã;", "- Lưu: VT, VHXH."],
    };
    const s = {};
    it("7 mẫu; kiểm tra thể thức trả lỗi theo quy tắc", async () => {
      const r = await api("/api/drafting/templates", { token: t["cv.yte"] });
      assert.equal(r.json.data.templates.length, 7);
      const ok = await api("/api/drafting/check", { token: t["cv.yte"], method: "POST", body: { template_code: "KH", content: good } });
      assert.equal(ok.json.data.summary.passed, true, JSON.stringify(ok.json.data.issues));
      const bad = await api("/api/drafting/check", { token: t["cv.yte"], method: "POST",
        body: { template_code: "KH", content: { ...good, dia_danh_ngay: "An Hòa, ngày 5 tháng 1 năm 2027" } } });
      assert.ok(bad.json.data.issues.some((i) => i.code === "NGAY_THANG_THEM_SO_0"));
    });
    it("Xuất .docx từ nội dung đang soạn", async () => {
      const r = await api("/api/drafting/export", { token: t["cv.yte"], method: "POST", body: { template_code: "KH", content: good } });
      assert.equal(r.status, 200);
      assert.match(r.type, /wordprocessingml/);
      assert.equal(r.buf.subarray(0, 2).toString(), "PK");
      assert.match(r.headers.get("content-disposition"), /attachment; filename="KH_/);
    });
    it("Lưu thành dự thảo văn bản đi, chỉ người soạn sửa được, xuất lại", async () => {
      const c = await api("/api/drafting/documents", { token: t["cv.yte"], method: "POST", body: { template_code: "KH", content: good, field_id: 2 } });
      assert.equal(c.status, 201, JSON.stringify(c.json));
      s.id = c.json.data.document_id;
      assert.equal(c.json.data.status, "DRAFT");
      assert.equal(c.json.data.can_edit, true);
      const g = await api(`/api/drafting/documents/${s.id}`, { token: t["cv.yte"] });
      assert.equal(g.json.data.content.trich_yeu, good.trich_yeu);
      const other = await api(`/api/drafting/documents/${s.id}`, { token: t["tp.vhxh"], method: "PUT", body: { template_code: "KH", content: good } });
      assert.ok([403, 404].includes(other.status));
      const u = await api(`/api/drafting/documents/${s.id}`, { token: t["cv.yte"], method: "PUT",
        body: { template_code: "KH", content: { ...good, trich_yeu: "Phòng, chống dịch sốt xuất huyết, tay chân miệng năm 2027" } } });
      assert.equal(u.status, 200, JSON.stringify(u.json));
      assert.equal(u.json.data.summary, "Phòng, chống dịch sốt xuất huyết, tay chân miệng năm 2027");
      const x = await api(`/api/drafting/documents/${s.id}/export`, { token: t["cv.yte"] });
      assert.equal(x.status, 200);
      assert.equal(x.buf.subarray(0, 2).toString(), "PK");
    });
  });

  describe("Gửi văn bản xuống cấp dưới", () => {
    it("PCT soạn thông báo -> gửi TP xử lý, CV Y tế để biết, CV GD giao việc; người nhận xem được dự thảo", async () => {
      const content = {
        co_quan_chu_quan: "ỦY BAN NHÂN DÂN XÃ AN HÒA", co_quan_ban_hanh: "PHÒNG VĂN HÓA - XÃ HỘI", so_ky_hieu: "Số:    /TB-VHXH",
        dia_danh_ngay: "An Hòa, ngày 05 tháng 01 năm 2027", trich_yeu: "Kết luận cuộc họp triển khai y tế học đường",
        noi_dung: "1. Giao Trưởng phòng chủ trì.", chuc_vu: "PHÓ CHỦ TỊCH", nguoi_ky: "Nguyễn Văn An", noi_nhan: ["- Như trên;", "- Lưu: VT, VHXH."],
      };
      const c = await api("/api/drafting/documents", { token: t["pct.vhxh"], method: "POST", body: { template_code: "TB", content, field_id: 2 } });
      assert.equal(c.status, 201, JSON.stringify(c.json));
      const id = c.json.data.document_id;
      assert.equal((await api(`/api/drafting/documents/${id}`, { token: t["cv.yte"] })).status, 404, "chưa gửi thì CV chưa xem được dự thảo");
      const due = isoPlusDays(5);
      const h = await api(`/api/drafting/documents/${id}/send`, { token: t["pct.vhxh"], method: "POST",
        body: { to_user_ids: [2], purpose: "HANDLE", instruction: "Triển khai trong tuần", due_date: due } });
      assert.equal(h.status, 201, JSON.stringify(h.json));
      await api(`/api/drafting/documents/${id}/send`, { token: t["pct.vhxh"], method: "POST", body: { to_user_ids: [5], purpose: "INFO" } });
      const tk = await api(`/api/drafting/documents/${id}/send`, { token: t["pct.vhxh"], method: "POST",
        body: { to_user_ids: [6], purpose: "TASK", due_date: due, task_title: "Rà soát y tế học đường" } });
      assert.ok(tk.json.data.sent[0].task_id);
      assert.equal(tk.json.data.sends.length, 3);
      assert.equal((await api(`/api/drafting/documents/${id}`, { token: t["cv.yte"] })).status, 200);
      const waiting = await api("/api/dashboard/waiting-documents?page_size=50", { token: t["tp.vhxh"] });
      assert.ok(waiting.json.data.items.some((d) => d.document_id === id), "TP thấy văn bản trong Hồ sơ chờ xử lý");
      const task = await api(`/api/tasks/${tk.json.data.sent[0].task_id}`, { token: t["cv.giaoduc"] });
      assert.equal(task.json.data.document_id, id);
      assert.equal((await api(`/api/drafting/documents/${id}/send`, { token: t["cv.yte"], method: "POST",
        body: { to_user_ids: [6], purpose: "INFO" } })).status, 403);
      assert.equal((await api(`/api/drafting/documents/${id}/send`, { token: t["tp.vhxh"], method: "POST",
        body: { to_user_ids: [1], purpose: "INFO" } })).status, 400, "không gửi lên cấp trên");
    });
  });

  describe("Khôi phục dữ liệu mẫu", () => {
    it("CV 403; TP xem thông tin bản chụp, khôi phục -> mọi phiên bị thu hồi, tài khoản mới tạo biến mất", async () => {
      assert.equal((await api("/api/admin/demo-data/reset", { token: t["cv.yte"], method: "POST" })).status, 403);
      const info = await api("/api/admin/demo-data", { token: t["tp.vhxh"] });
      assert.equal(info.json.data.available, true);
      const r = await api("/api/admin/demo-data/reset", { token: t["tp.vhxh"], method: "POST" });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.ok(r.json.data.duration_ms < 60000);
      assert.ok(r.json.data.overdue_tasks >= 1);
      assert.equal((await api("/api/auth/me", { token: t["tp.vhxh"] })).status, 401);
      assert.equal((await login("cv.thu", "Thu@2026xyz")).status, 401);
      await relogin();
      const task1 = await api("/api/tasks/1", { token: t["cv.yte"] });
      assert.equal(task1.json.data.status, "IN_PROGRESS");
    });
  });
});
