/**
 * Task 1.5.1 – Kiểm thử Sprint 1 gọi API THẬT (backend + SQL Server đang chạy).
 *
 * Khác với auth.test.js / sprint1.test.js (dùng SQL giả lập), file này gửi request
 * thật tới http://localhost:8080, nên chứng minh được hành vi trên CSDL thật.
 *
 * Mặc định BỊ BỎ QUA để `npm test` không lỗi trên máy chưa dựng hệ thống.
 * Chạy thật (PowerShell, trong thư mục backend, backend đã chạy ở cổng 8080):
 *
 *     $env:LIVE_API = "1"
 *     npm test
 *
 * Tùy chọn:
 *     $env:API_BASE = "http://localhost:8080"   # đổi địa chỉ API
 *     $env:LIVE_LOCK_TEST = "1"                 # chạy thêm ca KHÓA tài khoản (làm đổi dữ liệu, xem cuối file)
 *
 * Các ca trong file này KHÔNG làm đổi dữ liệu mẫu, trừ ca khóa tài khoản (tùy chọn).
 * Mã TC-xx tương ứng docs/TEST_CASES_SPRINT1.md.
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const BASE = process.env.API_BASE || "http://localhost:8080";
const LIVE = process.env.LIVE_API === "1";
const PASSWORD = "Demo@123";
const skip = LIVE ? false : "Đặt LIVE_API=1 và chạy backend để kiểm thử với API thật";

const USERS = [
  "pct.vhxh", "tp.vhxh", "ptp.vhxh", "cv.noivu", "cv.yte",
  "cv.giaoduc", "cv.vhxh", "cv.khcn", "cv.dttg",
];

async function api(path, { token, method = "GET", body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* response không phải JSON */
  }
  return { status: res.status, json };
}

async function login(username, password = PASSWORD) {
  return api("/api/auth/login", { method: "POST", body: { username, password } });
}

async function tokenOf(username) {
  const r = await login(username);
  assert.equal(r.status, 200, `Đăng nhập ${username} phải thành công, nhận ${r.status}`);
  return r.json.data.session_id;
}

describe("Sprint 1 – kiểm thử API thật (Task 1.5.1)", { skip }, () => {
  // ---------------- 1. Đăng nhập ----------------
  describe("Đăng nhập (Backlog dòng 1)", () => {
    it("TC-01 đăng nhập đúng trả 200, có session_id, vào đúng vai trò Trưởng phòng", async () => {
      const r = await login("tp.vhxh");
      assert.equal(r.status, 200);
      assert.equal(r.json.success, true);
      assert.ok(r.json.data.session_id, "phải có session_id");
      assert.equal(r.json.data.active_role.code, "TP");
    });

    it("TC-02 sai mật khẩu trả 401", async () => {
      const r = await login("tp.vhxh", "SaiMatKhau1");
      assert.equal(r.status, 401);
      assert.equal(r.json.success, false);
    });

    it("TC-03 sai tên tài khoản trả 401, cùng thông báo như sai mật khẩu (không lộ tài khoản)", async () => {
      const wrongUser = await login("khong.ton.tai");
      const wrongPass = await login("tp.vhxh", "SaiMatKhau1");
      assert.equal(wrongUser.status, 401);
      assert.equal(wrongUser.json.error.message, wrongPass.json.error.message);
    });

    it("TC-04 bỏ trống tài khoản hoặc mật khẩu trả 400", async () => {
      const r1 = await api("/api/auth/login", { method: "POST", body: { username: "", password: PASSWORD } });
      const r2 = await api("/api/auth/login", { method: "POST", body: { username: "tp.vhxh", password: "" } });
      assert.equal(r1.status, 400);
      assert.equal(r2.status, 400);
    });

    it("TC-07 gọi API khi chưa đăng nhập trả 401", async () => {
      const r = await api("/api/dashboard/today");
      assert.equal(r.status, 401);
    });

    it("TC-07b token giả trả 401", async () => {
      const r = await api("/api/dashboard/today", { token: "00000000-0000-0000-0000-000000000000" });
      assert.equal(r.status, 401);
    });

    it("TC-09 đăng xuất xong thì token cũ không dùng được nữa", async () => {
      const token = await tokenOf("cv.khcn");
      assert.equal((await api("/api/auth/me", { token })).status, 200);
      assert.equal((await api("/api/auth/logout", { token, method: "POST" })).status, 200);
      assert.equal((await api("/api/auth/me", { token })).status, 401);
    });
  });

  // ---------------- 3. Đổi vai trò ----------------
  describe("Đổi vai trò (Backlog dòng 3)", () => {
    it("TC-13 cv.vhxh đổi sang CV Dân tộc – Tôn giáo được, cùng phiên", async () => {
      const token = await tokenOf("cv.vhxh");
      const r = await api("/api/auth/switch-role", { token, method: "POST", body: { role_code: "CV_DTTG" } });
      assert.equal(r.status, 200);
      assert.equal(r.json.data.active_role.code, "CV_DTTG");
      assert.equal(r.json.data.session_id, token);
      await api("/api/auth/logout", { token, method: "POST" });
    });

    it("TC-14 cv.vhxh đổi lên Trưởng phòng bị chặn 403, vai trò không đổi", async () => {
      const token = await tokenOf("cv.vhxh");
      const r = await api("/api/auth/switch-role", { token, method: "POST", body: { role_code: "TP" } });
      assert.equal(r.status, 403);
      const me = await api("/api/auth/me", { token });
      assert.equal(me.json.data.active_role.code, "CV_VHXH");
      await api("/api/auth/logout", { token, method: "POST" });
    });

    it("TC-15 tài khoản chỉ có một vai trò thì available_roles chỉ có 1", async () => {
      const token = await tokenOf("cv.yte");
      const me = await api("/api/auth/me", { token });
      assert.equal(me.json.data.available_roles.length, 1);
      await api("/api/auth/logout", { token, method: "POST" });
    });
  });

  // ---------------- 4. Dashboard Hôm nay ----------------
  describe("Dashboard Hôm nay (Backlog dòng 4)", () => {
    it("TC-11 cả 9 tài khoản mẫu đều mở được Hôm nay (200)", async () => {
      for (const u of USERS) {
        const token = await tokenOf(u);
        const r = await api("/api/dashboard/today", { token });
        assert.equal(r.status, 200, `${u} nhận ${r.status}`);
        await api("/api/auth/logout", { token, method: "POST" });
      }
    });

    it("TC-16/17 lãnh đạo xem cả phòng, chuyên viên chỉ xem của mình", async () => {
      const tp = await tokenOf("tp.vhxh");
      const cv = await tokenOf("cv.yte");
      const rTp = await api("/api/dashboard/today", { token: tp });
      const rCv = await api("/api/dashboard/today", { token: cv });
      assert.equal(rTp.json.data.scope, "DEPARTMENT");
      assert.equal(rCv.json.data.scope, "PERSONAL");
      assert.ok(
        rTp.json.data.cards.overdue_tasks >= rCv.json.data.cards.overdue_tasks,
        "số việc quá hạn của cả phòng phải >= số của một chuyên viên",
      );
      await api("/api/auth/logout", { token: tp, method: "POST" });
      await api("/api/auth/logout", { token: cv, method: "POST" });
    });

    it("TC-19 thẻ riêng của lãnh đạo: chuyên viên không có 'văn bản cần chỉ đạo' và 'chờ ký'", async () => {
      const cv = await tokenOf("cv.giaoduc");
      const r = await api("/api/dashboard/today", { token: cv });
      assert.equal(r.json.data.cards.need_direction_docs, null);
      assert.equal(r.json.data.cards.pending_sign, null);
      await api("/api/auth/logout", { token: cv, method: "POST" });
    });
  });

  // ---------------- 5. Thông báo ----------------
  describe("Thông báo (Backlog dòng 5)", () => {
    it("TC-21 tổng chưa đọc không phụ thuộc kích thước trang", async () => {
      const token = await tokenOf("cv.dttg");
      const small = await api("/api/notifications?page_size=1", { token });
      const big = await api("/api/notifications?page_size=20", { token });
      assert.equal(small.status, 200);
      assert.equal(small.json.data.unread_total, big.json.data.unread_total);
      await api("/api/auth/logout", { token, method: "POST" });
    });

    it("TC-23 không đánh dấu đọc được thông báo của người khác (404)", async () => {
      const owner = await tokenOf("cv.dttg");
      const other = await tokenOf("cv.yte");
      const list = await api("/api/notifications?page_size=5", { token: owner });
      const ownerNotif = list.json.data.items[0];
      assert.ok(ownerNotif, "cv.dttg phải có ít nhất 1 thông báo trong dữ liệu mẫu");
      const r = await api(`/api/notifications/${ownerNotif.notification_id ?? ownerNotif.id}/read`, {
        token: other,
        method: "PATCH",
      });
      assert.equal(r.status, 404);
      await api("/api/auth/logout", { token: owner, method: "POST" });
      await api("/api/auth/logout", { token: other, method: "POST" });
    });
  });

  // ---------------- 6. Việc của tôi ----------------
  describe("Việc của tôi (Backlog dòng 6)", () => {
    it("TC-25 chuyên viên chỉ thấy việc giao cho mình", async () => {
      const token = await tokenOf("cv.yte");
      const me = await api("/api/auth/me", { token });
      const uid = me.json.data.user.user_id;
      const r = await api("/api/tasks?scope=mine&page_size=50", { token });
      assert.equal(r.status, 200);
      assert.ok(r.json.data.items.length > 0, "CV Y tế có việc trong dữ liệu mẫu");
      for (const t of r.json.data.items) {
        assert.equal(t.assignee_id, uid, `việc ${t.task_code ?? t.task_id} không thuộc về cv.yte`);
      }
      await api("/api/auth/logout", { token, method: "POST" });
    });

    it("TC-28 tiến độ 101 bị từ chối 400", async () => {
      const token = await tokenOf("cv.yte");
      const r = await api("/api/tasks/1/progress", {
        token,
        method: "PATCH",
        body: { new_status: "IN_PROGRESS", progress_percent: 101 },
      });
      assert.equal(r.status, 400);
      await api("/api/auth/logout", { token, method: "POST" });
    });

    it("TC-29 chuyên viên không cập nhật được việc của người khác (403)", async () => {
      const token = await tokenOf("cv.yte");
      const r = await api("/api/tasks/3/progress", {
        token,
        method: "PATCH",
        body: { new_status: "IN_PROGRESS", progress_percent: 10 },
      });
      assert.equal(r.status, 403);
      await api("/api/auth/logout", { token, method: "POST" });
    });
  });

  // ---------------- 7. Hồ sơ chờ xử lý / văn bản mật ----------------
  describe("Hồ sơ chờ xử lý (Backlog dòng 7)", () => {
    it("TC-35 văn bản mật số 6: CV Nội vụ (được giao) xem được, CV Y tế bị chặn, không lộ đường dẫn tệp", async () => {
      const nv = await tokenOf("cv.noivu");
      const yt = await tokenOf("cv.yte");
      const rNv = await api("/api/documents/6", { token: nv });
      const rYt = await api("/api/documents/6", { token: yt });
      assert.equal(rNv.status, 200);
      // LỖI-09: thống nhất trả 404 (đặc tả §1.3)
      assert.equal(rYt.status, 404);
      assert.ok(!JSON.stringify(rNv.json).includes("storage_path"), "không được trả storage_path");
      await api("/api/auth/logout", { token: nv, method: "POST" });
      await api("/api/auth/logout", { token: yt, method: "POST" });
    });

    it("TC-32 danh sách hồ sơ chờ xử lý trả 200 với cả 9 vai trò", async () => {
      for (const u of USERS) {
        const token = await tokenOf(u);
        const r = await api("/api/dashboard/waiting-documents", { token });
        assert.equal(r.status, 200, `${u} nhận ${r.status}`);
        await api("/api/auth/logout", { token, method: "POST" });
      }
    });
  });

  // ---------------- 8. Hồ sơ chờ ký ----------------
  describe("Hồ sơ chờ ký / duyệt (Backlog dòng 8)", () => {
    it("TC-36 chuyên viên bị chặn 403; PCT, Trưởng phòng xem được 200", async () => {
      for (const u of ["cv.giaoduc", "cv.yte", "cv.noivu"]) {
        const token = await tokenOf(u);
        const r = await api("/api/dashboard/today/pending-signatures", { token });
        assert.equal(r.status, 403, `${u} phải bị chặn, nhận ${r.status}`);
        await api("/api/auth/logout", { token, method: "POST" });
      }
      for (const u of ["pct.vhxh", "tp.vhxh"]) {
        const token = await tokenOf(u);
        const r = await api("/api/dashboard/today/pending-signatures", { token });
        assert.equal(r.status, 200, `${u} phải xem được, nhận ${r.status}`);
        await api("/api/auth/logout", { token, method: "POST" });
      }
    });

    it("TC-38 Phó phòng xem được khi dữ liệu mẫu đang có ủy quyền", async () => {
      const token = await tokenOf("ptp.vhxh");
      const r = await api("/api/dashboard/today/pending-signatures", { token });
      assert.equal(r.status, 200);
      await api("/api/auth/logout", { token, method: "POST" });
    });
  });

  // ---------------- Ca làm đổi dữ liệu: chỉ chạy khi bật LIVE_LOCK_TEST=1 ----------------
  describe("TC-05 khóa tài khoản sau 5 lần sai (tùy chọn)", {
    skip: LIVE && process.env.LIVE_LOCK_TEST === "1"
      ? false
      : "Đặt LIVE_LOCK_TEST=1 để chạy; ca này làm khóa tài khoản cv.khcn",
  }, () => {
    it("sai 5 lần thì khóa (403), nhập đúng vẫn bị chặn", async () => {
      let last;
      for (let i = 0; i < 5; i += 1) last = await login("cv.khcn", "SaiMatKhau1");
      assert.equal(last.status, 403, "lần sai thứ 5 phải báo khóa");
      const right = await login("cv.khcn", PASSWORD);
      assert.equal(right.status, 403, "đang khóa thì nhập đúng cũng bị chặn");
    });

    it("TC-44 (LỖI-02) gửi 10 yêu cầu sai CÙNG LÚC vẫn bị khóa", async () => {
      // dùng cv.dttg; sau khi chạy cần mở khóa giống ghi chú bên dưới
      const results = await Promise.all(
        Array.from({ length: 10 }, () => login("cv.dttg", "SaiMatKhau1")),
      );
      const statuses = results.map((r) => r.status);
      assert.ok(statuses.includes(403), `phải có ít nhất một yêu cầu báo khóa, nhận ${statuses}`);
      const right = await login("cv.dttg", PASSWORD);
      assert.equal(right.status, 403, "sau 10 lần sai song song tài khoản phải đang bị khóa");
    });
    /*
     * SAU KHI CHẠY phải mở khóa lại trong SSMS, nếu không cv.khcn không đăng nhập được 15 phút
     * và các ca khác dùng cv.khcn sẽ lỗi (TC-44 thì cv.dttg):
     *   UPDATE dbo.users SET failed_login_count = 0, locked_until = NULL WHERE username = 'cv.khcn';
     */
  });
});
