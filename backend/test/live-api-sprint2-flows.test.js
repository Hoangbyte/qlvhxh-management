/**
 * Task 2.4.2 – Kiểm thử API THẬT cho các luồng thành công Sprint 2:
 *   B04–B06  soạn dự thảo -> sửa (phiên bản) -> trình ký -> duyệt -> phát hành (2.2.2 + 2.3.1 + 2.2.4 + 2.1.2)
 *   A01, A04 tải lên / tải về tệp đính kèm theo quyền (2.1.5)
 *   B07      tiếp nhận văn bản đến -> vào sổ (2.1.3 + 2.1.2)
 *
 * CHÚ Ý: file này GHI DỮ LIỆU (tạo văn bản, cấp số). Chỉ chạy trên CSDL dựng lại được
 * (chạy lại 01 -> 03 -> 05 migration -> 05/07/08/10/12 trước và sau khi test).
 * Bật bằng: $env:LIVE_API = "1"; $env:LIVE_WRITE = "1"; npm test
 *
 * Dữ liệu mẫu dùng: cv.yte (CV Y tế, lĩnh vực 2), tp.vhxh (Trưởng phòng),
 * cv.noivu (CV Nội vụ = Văn thư), cv.giaoduc (CV Giáo dục, lĩnh vực 3), loại văn bản 4 = Báo cáo.
 */
const { describe, it, before } = require("node:test");
const assert = require("node:assert/strict");

const BASE = process.env.API_BASE || "http://localhost:8080";
const LIVE = process.env.LIVE_API === "1" && process.env.LIVE_WRITE === "1";
const PASSWORD = "Demo@123";
const skip = LIVE ? false : "Đặt LIVE_API=1 và LIVE_WRITE=1 (CSDL dựng lại được) để chạy";

const DOC_TYPE_BC = 4;
const FIELD_YTE = 2;
const FIELD_NOIVU = 1;
const TP_USER_ID = 2;

async function api(path, { token, method = "GET", body, raw, contentType } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (raw !== undefined) {
    headers["Content-Type"] = contentType || "application/octet-stream";
    payload = raw;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${path}`, { method, headers, body: payload });
  const type = res.headers.get("content-type") || "";
  let json = null;
  let bytes = null;
  if (type.includes("application/json")) json = await res.json();
  else bytes = Buffer.from(await res.arrayBuffer());
  return { status: res.status, json, bytes, headers: res.headers };
}

async function tokenOf(username) {
  const r = await api("/api/auth/login", { method: "POST", body: { username, password: PASSWORD } });
  assert.equal(r.status, 200, `Đăng nhập ${username} phải thành công, nhận ${r.status}`);
  return r.json.data.session_id;
}

describe("Task 2.4.2 – luồng thành công Sprint 2 (API thật, có ghi dữ liệu)", { skip }, () => {
  const t = {};
  before(async () => {
    t.yte = await tokenOf("cv.yte");
    t.tp = await tokenOf("tp.vhxh");
    t.vt = await tokenOf("cv.noivu");
    t.gd = await tokenOf("cv.giaoduc");
  });

  describe("B04–B06 văn bản đi", () => {
    const s = {};

    it("B04a CV Y tế tạo dự thảo (201, DRAFT, phiên bản 1)", async () => {
      const r = await api("/api/documents/outgoing/drafts", {
        token: t.yte,
        method: "POST",
        body: { doc_type_id: DOC_TYPE_BC, field_id: FIELD_YTE, summary: "Báo cáo kiểm thử 2.4.2 – phòng chống dịch" },
      });
      assert.equal(r.status, 201, JSON.stringify(r.json));
      assert.equal(r.json.data.status, "DRAFT");
      assert.equal(r.json.data.current_version_no, 1);
      s.docId = r.json.data.document_id;
    });

    it("B04b không soạn dự thảo ngoài lĩnh vực của mình (403)", async () => {
      const r = await api("/api/documents/outgoing/drafts", {
        token: t.yte,
        method: "POST",
        body: { doc_type_id: DOC_TYPE_BC, field_id: FIELD_NOIVU, summary: "Sai lĩnh vực" },
      });
      assert.equal(r.status, 403);
    });

    it("B04c sửa dự thảo tạo phiên bản 2; người khác sửa bị chặn", async () => {
      const ok = await api(`/api/documents/outgoing/${s.docId}`, {
        token: t.yte,
        method: "PUT",
        body: { summary: "Báo cáo kiểm thử 2.4.2 – bản sửa", change_note: "Sửa trích yếu" },
      });
      assert.equal(ok.status, 200, JSON.stringify(ok.json));
      assert.equal(ok.json.data.current_version_no, 2);
      assert.equal(ok.json.data.summary, "Báo cáo kiểm thử 2.4.2 – bản sửa");

      const other = await api(`/api/documents/outgoing/${s.docId}`, {
        token: t.tp,
        method: "PUT",
        body: { summary: "Người khác sửa" },
      });
      assert.ok([403, 409].includes(other.status), `nhận ${other.status}`);

      const versions = await api(`/api/documents/${s.docId}/versions`, { token: t.yte });
      assert.equal(versions.status, 200);
      assert.equal(versions.json.data.length, 2);
    });

    it("A01 tải lên tệp PDF cho dự thảo (201) và xem danh sách", async () => {
      const pdf = Buffer.from("%PDF-1.4\n% kiem thu 2.4.2\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
      const q = new URLSearchParams({ filename: "bao-cao-2.4.2.pdf", attachment_kind: "MAIN" });
      const up = await api(`/api/documents/${s.docId}/attachments?${q}`, {
        token: t.yte,
        method: "POST",
        raw: pdf,
        contentType: "application/pdf",
      });
      assert.equal(up.status, 201, JSON.stringify(up.json));
      s.attId = up.json.data.attachment_id;
      s.pdf = pdf;
      assert.equal(up.json.data.storage_path, undefined);

      const list = await api(`/api/documents/${s.docId}/attachments`, { token: t.yte });
      assert.equal(list.status, 200);
      assert.ok(list.json.data.items.some((a) => a.attachment_id === s.attId));
    });

    it("A04 người soạn tải về đúng nội dung; CV Giáo dục không thấy (404)", async () => {
      const dl = await api(`/api/documents/${s.docId}/attachments/${s.attId}`, { token: t.yte });
      assert.equal(dl.status, 200);
      assert.ok(dl.bytes.equals(s.pdf));
      const denied = await api(`/api/documents/${s.docId}/attachments/${s.attId}`, { token: t.gd });
      assert.equal(denied.status, 404); // LỖI-09
    });

    it("B05a trình Trưởng phòng ký: PENDING_APPROVAL và có trong Hồ sơ chờ ký", async () => {
      const r = await api(`/api/documents/outgoing/${s.docId}/submit`, {
        token: t.yte,
        method: "POST",
        body: { approver_user_id: TP_USER_ID },
      });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.equal(r.json.data.status, "PENDING_APPROVAL");
      assert.ok(r.json.data.approval_id > 0);
      s.approvalId = r.json.data.approval_id;

      const queue = await api("/api/approvals?page_size=100", { token: t.tp });
      assert.equal(queue.status, 200);
      const items = queue.json.data.items || queue.json.data;
      assert.ok(items.some((a) => a.approval_id === s.approvalId), "TP phải thấy hồ sơ vừa trình");
    });

    it("B05b chuyên viên không tự duyệt (403); trả lại thiếu lý do (400)", async () => {
      const self = await api(`/api/documents/outgoing/${s.docId}/review`, {
        token: t.yte,
        method: "POST",
        body: { decision: "APPROVE" },
      });
      assert.equal(self.status, 403);
      const noReason = await api(`/api/documents/outgoing/${s.docId}/review`, {
        token: t.tp,
        method: "POST",
        body: { decision: "RETURN" },
      });
      assert.equal(noReason.status, 400);
    });

    it("B05c Trưởng phòng duyệt (200) -> văn bản APPROVED", async () => {
      const r = await api(`/api/documents/outgoing/${s.docId}/review`, {
        token: t.tp,
        method: "POST",
        body: { decision: "APPROVE", note: "Đồng ý" },
      });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      const again = await api(`/api/documents/outgoing/${s.docId}/review`, {
        token: t.tp,
        method: "POST",
        body: { decision: "APPROVE" },
      });
      assert.equal(again.status, 409, "Không duyệt hai lần");
    });

    it("B06a người không phải Văn thư phát hành bị chặn (403)", async () => {
      const r = await api(`/api/documents/outgoing/${s.docId}/issue`, { token: t.yte, method: "POST", body: {} });
      assert.equal(r.status, 403);
    });

    it("B06b Văn thư phát hành: ISSUED, hệ thống tự cấp số và ký hiệu", async () => {
      const r = await api(`/api/documents/outgoing/${s.docId}/issue`, { token: t.vt, method: "POST", body: {} });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      assert.equal(r.json.data.status, "ISSUED");
      assert.ok(r.json.data.book_number > 0);
      assert.match(r.json.data.symbol, /^\d{2,}\/BC-VHXH$/);
      const again = await api(`/api/documents/outgoing/${s.docId}/issue`, { token: t.vt, method: "POST", body: {} });
      assert.equal(again.status, 409, "Không phát hành hai lần");
    });
  });

  describe("B07 văn bản đến", () => {
    it("Văn thư tiếp nhận văn bản đến (201), sửa (200) rồi vào sổ (200, có số đến)", async () => {
      const today = new Date().toISOString().slice(0, 10);
      const created = await api("/api/documents/incoming", {
        token: t.vt,
        method: "POST",
        body: {
          symbol: `242/KT-${Date.now() % 100000}`,
          doc_type_id: 1,
          summary: "Văn bản đến kiểm thử 2.4.2",
          field_id: FIELD_NOIVU,
          issuing_org_id: 1,
          issued_date: today,
        },
      });
      assert.equal(created.status, 201, JSON.stringify(created.json));
      const id = created.json.data.document_id;

      const upd = await api(`/api/documents/incoming/${id}`, {
        token: t.vt,
        method: "PUT",
        body: { summary: "Văn bản đến kiểm thử 2.4.2 – đã sửa" },
      });
      assert.equal(upd.status, 200, JSON.stringify(upd.json));

      const books = await api("/api/documents/books?direction=IN", { token: t.vt });
      assert.equal(books.status, 200, JSON.stringify(books.json));
      const list = books.json.data.items || books.json.data;
      const year = new Date().getFullYear();
      const book = list.find((b) => b.code === "SDEN" && Number(b.book_year) === year) || list[0];
      assert.ok(book, "Phải có sổ văn bản đến");

      const reg = await api(`/api/documents/incoming/${id}/register`, {
        token: t.vt,
        method: "POST",
        body: { book_id: book.book_id },
      });
      assert.equal(reg.status, 200, JSON.stringify(reg.json));
      assert.ok(reg.json.data.book_number > 0);
    });

    // 2.1.3 sau khi chuyển sang sp_receive_incoming / sp_update_incoming / sp_verify_incoming
    const s7 = {};
    const symbol7 = `713/KT-${Date.now() % 100000}`;
    const today7 = new Date().toISOString().slice(0, 10);
    const body7 = {
      symbol: symbol7,
      doc_type_id: 1,
      summary: "Văn bản đến kiểm thử chống trùng",
      field_id: FIELD_NOIVU,
      issuing_org_id: 1,
      issued_date: today7,
      received_via: "EMAIL",
    };

    it("B07b gửi trùng (cùng cơ quan, số ký hiệu, ngày) bị chặn 409; add_receipt_if_duplicate ghi thêm lần nhận", async () => {
      const first = await api("/api/documents/incoming", { token: t.vt, method: "POST", body: body7 });
      assert.equal(first.status, 201, JSON.stringify(first.json));
      s7.id = first.json.data.document_id;
      assert.match(first.json.data.row_ver, /^0x[0-9A-Fa-f]{16}$/);

      // cùng số ký hiệu nhưng có khoảng trắng: vẫn bị coi là trùng
      const dup = await api("/api/documents/incoming", {
        token: t.vt,
        method: "POST",
        body: { ...body7, symbol: symbol7.replace("/", " / ") },
      });
      assert.equal(dup.status, 409, JSON.stringify(dup.json));

      const receipt = await api("/api/documents/incoming", {
        token: t.vt,
        method: "POST",
        body: { ...body7, add_receipt_if_duplicate: true },
      });
      assert.equal(receipt.status, 200, JSON.stringify(receipt.json));
      assert.equal(receipt.json.data.is_duplicate, true);
      assert.equal(receipt.json.data.document_id, s7.id);
    });

    it("B07c thiếu số ký hiệu phải ghi lý do xác minh (400), có lý do thì tạo được và xác minh bổ sung số", async () => {
      const missing = { ...body7, symbol: undefined, summary: "Văn bản đến thiếu số" };
      const noNote = await api("/api/documents/incoming", { token: t.vt, method: "POST", body: missing });
      assert.equal(noNote.status, 400);
      const withNote = await api("/api/documents/incoming", {
        token: t.vt,
        method: "POST",
        body: { ...missing, verification_note: "Bản fax mờ, chưa đọc được số" },
      });
      assert.equal(withNote.status, 201, JSON.stringify(withNote.json));
      const verify = await api(`/api/documents/incoming/${withNote.json.data.document_id}/verify`, {
        token: t.vt,
        method: "POST",
        body: { verification_note: "Đã gọi điện xác nhận số", symbol: `${symbol7}-B` },
      });
      assert.equal(verify.status, 200, JSON.stringify(verify.json));
    });

    it("B07d row_ver cũ bị từ chối (409); vào sổ tự chọn sổ, bấm lại cùng request_key không cấp số mới", async () => {
      const detail = await api(`/api/documents/${s7.id}`, { token: t.vt });
      assert.equal(detail.status, 200);
      const oldVer = detail.json.data.row_ver;
      const upd = await api(`/api/documents/incoming/${s7.id}`, {
        token: t.vt,
        method: "PUT",
        body: { summary: "Sửa lần 1", row_ver: oldVer },
      });
      assert.equal(upd.status, 200, JSON.stringify(upd.json));
      const stale = await api(`/api/documents/incoming/${s7.id}`, {
        token: t.vt,
        method: "PUT",
        body: { summary: "Sửa bằng bản cũ", row_ver: oldVer },
      });
      assert.equal(stale.status, 409);

      const key = `reg-${s7.id}-${Date.now()}`;
      const reg1 = await api(`/api/documents/incoming/${s7.id}/register`, {
        token: t.vt, method: "POST", body: { request_key: key },
      });
      assert.equal(reg1.status, 200, JSON.stringify(reg1.json));
      const reg2 = await api(`/api/documents/incoming/${s7.id}/register`, {
        token: t.vt, method: "POST", body: { request_key: key },
      });
      assert.equal(reg2.status, 200, JSON.stringify(reg2.json));
      assert.equal(reg2.json.data.book_number, reg1.json.data.book_number);
    });

    it("B07f danh mục cho giao diện và lọc theo độ khẩn / sổ (2.1.4)", async () => {
      const lk = await api("/api/documents/lookups", { token: t.vt });
      assert.equal(lk.status, 200, JSON.stringify(lk.json));
      assert.equal(lk.json.data.doc_types.find((x) => x.doc_type_id === 1)?.name, "Công văn");
      assert.ok(lk.json.data.organizations.length >= 5);
      assert.equal(lk.json.data.fields.length, 6);

      const urgent = await api("/api/documents?urgency=URGENT&page_size=100", { token: t.vt });
      assert.equal(urgent.status, 200);
      assert.ok(urgent.json.data.every((d) => d.urgency === "URGENT"));

      const detail = await api(`/api/documents/${s7.id}`, { token: t.vt });
      const byBook = await api(`/api/documents?book_id=${detail.json.data.book_id}&page_size=100`, { token: t.vt });
      assert.equal(byBook.status, 200);
      assert.ok(byBook.json.data.some((d) => d.document_id === s7.id));
      assert.ok(byBook.json.data.every((d) => d.book_code === detail.json.data.book_code));

      const bad = await api("/api/documents?urgency=RAT_GAP", { token: t.vt });
      assert.equal(bad.status, 400);
    });

    it("B07e đã vào sổ: đổi số ký hiệu bị khóa (409), hiệu chỉnh thiếu lý do (400), có lý do thì được (200)", async () => {
      const locked = await api(`/api/documents/incoming/${s7.id}`, {
        token: t.vt, method: "PUT", body: { symbol: "1/DOI-SO", reason: "thử" },
      });
      assert.equal(locked.status, 409);
      const noReason = await api(`/api/documents/incoming/${s7.id}`, {
        token: t.vt, method: "PUT", body: { summary: "Hiệu chỉnh" },
      });
      assert.equal(noReason.status, 400);
      const ok = await api(`/api/documents/incoming/${s7.id}`, {
        token: t.vt, method: "PUT", body: { summary: "Hiệu chỉnh trích yếu", reason: "Sai chính tả" },
      });
      assert.equal(ok.status, 200, JSON.stringify(ok.json));
    });
  });
});
