/**
 * Tasks 2.3.4 và 2.4.1 – Kiểm thử Sprint 2 gọi API THẬT (backend + SQL Server đang chạy).
 *
 * Bật bằng:  $env:LIVE_API = "1"   (mặc định bị bỏ qua để không làm hỏng `npm test` của nhóm)
 *
 * NGUYÊN TẮC: chỉ có ca "bị chặn / sai dữ liệu" (401, 400, 403, 409) hoặc chỉ đọc (GET).
 * Không có ca nào cố tình duyệt, vào sổ, gia hạn thành công, nên không làm đổi dữ liệu mẫu.
 * Ca thành công (TC04, TC07, TC17, TC22) đã có trong 04_demo_queries_and_tests.sql
 * (chạy bằng SSMS, tự ROLLBACK).
 * Nếu một ca "phải bị chặn" lại FAIL, hệ thống có thể đã ghi dữ liệu thật:
 * báo cho nhóm và dựng lại dữ liệu mẫu (03_seed_data.sql) trước khi chạy tiếp.
 *
 * Giả định lấy từ dữ liệu mẫu hiện tại (nếu seed đổi thì sửa các hằng số bên dưới):
 *   approval 1 = lượt trình ký của CV Giáo dục, chờ Trưởng phòng
 *   extension 1 = đề xuất gia hạn của CV Giáo dục, đang chờ
 *   task 4 = nhiệm vụ của CV Giáo dục
 *   document 1 = văn bản đến đã vào sổ; 6 = văn bản MẬT; 7 = văn bản đến chưa vào sổ
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const BASE = process.env.API_BASE || "http://localhost:8080";
const LIVE = process.env.LIVE_API === "1";
const PASSWORD = "Demo@123";
const skip = LIVE ? false : "Đặt LIVE_API=1 và chạy backend để kiểm thử với API thật";

const APPROVAL_ID = 1;
const EXTENSION_ID = 1;
const TASK_ID = 4;
const DOC_SECRET = 6;
const DOC_REGISTERED = 1;
const DOC_UNREGISTERED = 7;
const BOOK_ID = 1;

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

async function tokenOf(username) {
  const r = await api("/api/auth/login", {
    method: "POST",
    body: { username, password: PASSWORD },
  });
  assert.equal(r.status, 200, `Đăng nhập ${username} phải thành công, nhận ${r.status}`);
  return r.json.data.session_id;
}

describe("Sprint 2 – kiểm thử API thật (Tasks 2.3.4, 2.4.1)", { skip }, () => {
  describe("Task 2.3.4 – quyền duyệt và gia hạn", () => {
    it("API-C01 (SQL-TC01) CV Y tế bấm duyệt dự thảo bị chặn 403", async () => {
      const token = await tokenOf("cv.yte");
      const r = await api(`/api/approvals/${APPROVAL_ID}/approve`, { token, method: "POST", body: {} });
      assert.equal(r.status, 403);
    });

    it("API-C02 (SQL-TC02) Trưởng phòng trả lại không nhập lý do bị 400", async () => {
      const token = await tokenOf("tp.vhxh");
      const r = await api(`/api/approvals/${APPROVAL_ID}/return`, { token, method: "POST", body: {} });
      assert.equal(r.status, 400);
    });

    it("API-C03 (SQL-TC14) xin gia hạn với hạn mới ≤ hạn cũ bị 400", async () => {
      const token = await tokenOf("cv.giaoduc");
      const r = await api("/api/extensions", {
        token,
        method: "POST",
        body: { task_id: TASK_ID, proposed_due_date: "2000-01-01", reason: "Kiểm thử hạn không hợp lệ" },
      });
      assert.equal(r.status, 400);
    });

    it("API-C04 (SQL-TC15) từ chối gia hạn không nhập lý do bị 400", async () => {
      const token = await tokenOf("tp.vhxh");
      const r = await api(`/api/extensions/${EXTENSION_ID}/reject`, { token, method: "POST", body: {} });
      assert.equal(r.status, 400);
    });

    it("API-C05 (SQL-TC16) PCT duyệt gia hạn nhiệm vụ không do mình giao bị 403", async () => {
      const token = await tokenOf("pct.vhxh");
      const r = await api(`/api/extensions/${EXTENSION_ID}/approve`, { token, method: "POST", body: {} });
      assert.equal(r.status, 403);
    });

    it("API-C06 chuyên viên không xem được hồ sơ chờ ký (403)", async () => {
      const token = await tokenOf("cv.giaoduc");
      const r = await api("/api/approvals", { token });
      assert.equal(r.status, 403);
    });

    it("API-C07 gọi duyệt/gia hạn khi chưa đăng nhập trả 401", async () => {
      const a = await api(`/api/approvals/${APPROVAL_ID}/approve`, { method: "POST", body: {} });
      const e = await api(`/api/extensions/${EXTENSION_ID}/approve`, { method: "POST", body: {} });
      assert.equal(a.status, 401);
      assert.equal(e.status, 401);
    });
  });

  describe("Task 2.3.4 – văn bản mật và tệp đính kèm", () => {
    it("API-A02 (SQL-TC12) văn bản mật: CV Y tế bị chặn 403", async () => {
      const token = await tokenOf("cv.yte");
      const r = await api(`/api/documents/${DOC_SECRET}`, { token });
      // Backend cố ý trả 404 để không tiết lộ văn bản mật có tồn tại; chấp nhận cả 403.
      assert.ok([403, 404].includes(r.status), `Phải bị chặn (403 hoặc 404), nhận ${r.status}`);
    });

    it("API-A03 văn bản mật: CV Nội vụ (được giao) xem được, không lộ đường dẫn tệp", async () => {
      const token = await tokenOf("cv.noivu");
      const r = await api(`/api/documents/${DOC_SECRET}`, { token });
      assert.equal(r.status, 200);
      const text = JSON.stringify(r.json);
      assert.equal(text.includes("storage_path"), false);
      assert.equal(text.includes("stored_name"), false);
    });

    it("API-A06 (SQL-TC12) văn bản mật không xuất hiện trong danh sách của CV Y tế", async () => {
      const token = await tokenOf("cv.yte");
      const r = await api("/api/documents?page_size=100", { token });
      assert.equal(r.status, 200);
      const items = Array.isArray(r.json.data) ? r.json.data : [];
      assert.equal(items.some((d) => (d.document_id ?? d.id) === DOC_SECRET), false);
    });

    // API-A01, A04: chưa có route tải tệp trong backend/src/routes (chỉ có metadata
    // trong GET /api/documents/:id). Bổ sung khi nhóm làm xong.
    it("API-A01/A04 tải tệp đính kèm", { skip: "Đã kiểm thử trong live-api-sprint2-flows.test.js (A01, A04) vì có ghi dữ liệu" }, () => {});
  });

  describe("Task 2.4.1 – văn bản đến: vào sổ và tra cứu", () => {
    it("API-B01a (SQL-TC08) CV Y tế (không phải đầu mối) vào sổ bị chặn 403", async () => {
      const token = await tokenOf("cv.yte");
      const r = await api(`/api/documents/incoming/${DOC_UNREGISTERED}/register`, {
        token,
        method: "POST",
        body: { book_id: BOOK_ID },
      });
      assert.equal(r.status, 403);
    });

    it("API-B01b (SQL-TC06) vào sổ lại văn bản đã vào sổ bị 409", async () => {
      const token = await tokenOf("cv.noivu");
      const r = await api(`/api/documents/incoming/${DOC_REGISTERED}/register`, {
        token,
        method: "POST",
        body: { book_id: BOOK_ID },
      });
      assert.equal(r.status, 409);
    });

    it("API-B02 CV Nội vụ xem được sổ văn bản đến (200)", async () => {
      const token = await tokenOf("cv.noivu");
      const r = await api("/api/documents/registers/incoming", { token });
      assert.equal(r.status, 200);
    });

    it("API-B03 (SQL-TC13) Trưởng phòng tra cứu không dấu 'sot xuat huyet' có kết quả", async () => {
      const token = await tokenOf("tp.vhxh");
      const r = await api("/api/documents?keyword=sot%20xuat%20huyet", { token });
      assert.equal(r.status, 200);
      assert.ok(Array.isArray(r.json.data) && r.json.data.length >= 1);
    });
  });

  // Task 2.4.1 – luồng văn bản đi (soạn, trình, phát hành): backend chưa có route
  // dự thảo/phát hành. Phần này vẫn kiểm bằng SQL-TC22 (SSMS) cho tới khi API xong.
  describe("Task 2.4.1 – văn bản đi", () => {
    it("API-B04/B05/B06 soạn, trình ký, phát hành", { skip: "Đã kiểm thử trong live-api-sprint2-flows.test.js (B04–B06) vì có ghi dữ liệu" }, () => {});
  });
});
