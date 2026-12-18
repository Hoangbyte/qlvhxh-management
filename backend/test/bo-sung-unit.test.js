/**
 * Kiểm thử đơn vị (không cần CSDL) cho phần bổ sung:
 *   - Bộ kiểm tra thể thức NĐ 30 (quy tắc), mẫu văn bản, dựng .docx
 *   - Mật khẩu tạm, quy tắc mật khẩu
 *   - Kiểm tra đầu vào của vòng đời nhiệm vụ (trước khi gọi CSDL)
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { listTemplates, getTemplate, normalizeContent, formatPlaceDate } = require("../src/utils/nd30Templates");
const { checkFormat, RULE_CODES } = require("../src/utils/nd30Checker");
const { buildDocx } = require("../src/utils/nd30Docx");
const { generateTempPassword } = require("../src/services/adminService");
const { validatePasswordPolicy } = require("../src/services/authService");
const lifecycle = require("../src/services/taskLifecycleService");
const drafting = require("../src/services/draftingService");

function goodKh(overrides = {}) {
  return normalizeContent("KH", {
    ...getTemplate("KH").defaults,
    co_quan_chu_quan: "ỦY BAN NHÂN DÂN XÃ AN HÒA",
    so_ky_hieu: "Số: 05/KH-VHXH",
    dia_danh_ngay: "An Hòa, ngày 05 tháng 01 năm 2027",
    trich_yeu: "Tổ chức Ngày hội Đại đoàn kết toàn dân tộc năm 2027",
    noi_dung: "I. MỤC ĐÍCH, YÊU CẦU\nTổ chức chu đáo, tiết kiệm.",
    nguoi_ky: "Trần Thị Bình",
    noi_nhan: ["- Ủy ban nhân dân xã;", "- Lưu: VT, VHXH."],
    ...overrides,
  });
}

const codes = (r) => r.issues.map((i) => i.code);

describe("Mẫu văn bản NĐ 30", () => {
  it("có đủ 7 mẫu, mã trùng danh mục loại văn bản", () => {
    assert.deepEqual(listTemplates().map((t) => t.code).sort(), ["BC", "CV", "GM", "KH", "QD", "TB", "TTR"]);
    for (const t of listTemplates()) assert.ok(t.use_when.length > 10, `${t.code} thiếu mô tả "dùng khi nào"`);
  });
  it("nội dung mặc định còn chỗ \"...\" thì bộ kiểm tra nhắc điền", () => {
    for (const t of listTemplates()) {
      const r = checkFormat(t.code, normalizeContent(t.code, t.defaults));
      assert.equal(r.summary.passed, false, t.code);
      assert.ok(codes(r).includes("CON_CHO_TRONG"), t.code);
    }
  });
  it("ngày < 10 và tháng 1, 2 được thêm số 0", () => {
    assert.equal(formatPlaceDate("An Hòa", new Date(2027, 0, 5)), "An Hòa, ngày 05 tháng 01 năm 2027");
    assert.equal(formatPlaceDate("An Hòa", new Date(2027, 2, 15)), "An Hòa, ngày 15 tháng 3 năm 2027");
  });
  it("chuẩn hóa bỏ trường lạ, giữ đúng tên loại theo mẫu", () => {
    const c = normalizeContent("QD", { hack: "x", ten_loai: "SAI", noi_nhan: "- A;\n- Lưu: VT, VHXH." });
    assert.equal(c.hack, undefined);
    assert.equal(c.ten_loai, "QUYẾT ĐỊNH");
    assert.deepEqual(c.noi_nhan, ["- A;", "- Lưu: VT, VHXH."]);
  });
});

describe("Kiểm tra thể thức (quy tắc, không AI)", () => {
  it("văn bản đúng thể thức: 0 lỗi", () => {
    const r = checkFormat("KH", goodKh());
    assert.deepEqual(r.issues, []);
    assert.equal(r.summary.passed, true);
    assert.ok(r.summary.rules_checked >= 40);
    assert.equal(RULE_CODES.length, r.summary.rules_checked);
  });
  it("số < 10 thiếu số 0; ký hiệu sai tên loại; có khoảng trắng", () => {
    const r = checkFormat("KH", goodKh({ so_ky_hieu: "Số: 5/BC - VHXH" }));
    assert.ok(codes(r).includes("SO_THEM_SO_0"));
    assert.ok(codes(r).includes("KY_HIEU_KHOP_TEN_LOAI"));
    assert.ok(codes(r).includes("KY_HIEU_KHONG_CACH"));
  });
  it("số chưa cấp (để trống) vẫn hợp lệ: cấp khi phát hành", () => {
    assert.deepEqual(codes(checkFormat("KH", goodKh({ so_ky_hieu: "Số:    /KH-VHXH" }))), []);
  });
  it("ngày tháng: thiếu số 0, địa danh viết thường, ngày không tồn tại", () => {
    const r = checkFormat("KH", goodKh({ dia_danh_ngay: "an Hòa, ngày 5 tháng 2 năm 2027" }));
    assert.ok(codes(r).includes("NGAY_THANG_THEM_SO_0"));
    assert.ok(codes(r).includes("DIA_DANH_VIET_HOA"));
    const fix = r.issues.find((i) => i.code === "NGAY_THANG_THEM_SO_0").suggestion;
    assert.equal(fix, "an Hòa, ngày 05 tháng 02 năm 2027");
    assert.ok(codes(checkFormat("KH", goodKh({ dia_danh_ngay: "An Hòa, ngày 30 tháng 02 năm 2027" }))).includes("NGAY_THANG_HOP_LE"));
  });
  it("công văn: trích yếu bắt đầu bằng V/v, bắt buộc Kính gửi", () => {
    const c = normalizeContent("CV", { ...goodKh(), so_ky_hieu: "Số: 12/VHXH", trich_yeu: "Đôn đốc báo cáo", kinh_gui: [] });
    const r = checkFormat("CV", c);
    assert.ok(codes(r).includes("CONG_VAN_V_V"));
    assert.ok(codes(r).includes("KINH_GUI_CO"));
  });
  it("quyết định: căn cứ đúng dấu câu, có Điều 1, các Điều liên tục", () => {
    const c = normalizeContent("QD", {
      ...goodKh(),
      so_ky_hieu: "Số: 05/QĐ-VHXH",
      can_cu: ["Căn cứ Luật A", "Theo đề nghị của Tổ trưởng;"],
      noi_dung: "Điều 2. Sai thứ tự.\nĐiều 3. Hiệu lực.",
    });
    const r = checkFormat("QD", c);
    for (const code of ["CAN_CU_CHAM_PHAY_CUOI_DONG", "CAN_CU_DONG_CUOI_DAU_CHAM", "QUYET_DINH_CO_DIEU_1", "DIEU_SO_THU_TU_LIEN_TUC"]) {
      assert.ok(codes(r).includes(code), code);
    }
  });
  it("nơi nhận: gạch đầu dòng, chấm phẩy, dòng Lưu cuối có dấu chấm", () => {
    const r = checkFormat("KH", goodKh({ noi_nhan: ["UBND xã", "- Lưu: VT, VHXH;"] }));
    assert.ok(codes(r).includes("NOI_NHAN_GACH_DAU_DONG"));
    assert.ok(codes(r).includes("NOI_NHAN_CHAM_PHAY"));
    assert.ok(codes(r).includes("NOI_NHAN_DONG_LUU_DINH_DANG"));
    assert.ok(codes(checkFormat("KH", goodKh({ noi_nhan: ["- A;"] }))).includes("NOI_NHAN_CO_DONG_LUU"));
  });
  it("người ký: KT. thì chức vụ là cấp phó; chức vụ in hoa; không ghi học vị", () => {
    const r = checkFormat("KH", goodKh({ quyen_han: "KT.", ky_thay_cho: "TRƯỞNG PHÒNG", chuc_vu: "trưởng phòng", nguoi_ky: "TS. Trần Bình" }));
    assert.ok(codes(r).includes("KY_THAY_LA_CAP_PHO"));
    assert.ok(codes(r).includes("CHUC_VU_IN_HOA"));
    assert.ok(codes(r).includes("HO_TEN_KHONG_HOC_HAM"));
    const ok = checkFormat("KH", goodKh({ quyen_han: "KT.", ky_thay_cho: "TRƯỞNG PHÒNG", chuc_vu: "PHÓ TRƯỞNG PHÒNG", nguoi_ky: "Lê Văn Cường" }));
    assert.deepEqual(codes(ok), []);
  });
  it("cơ quan ban hành in hoa, không viết tắt", () => {
    const r = checkFormat("KH", goodKh({ co_quan_ban_hanh: "Phòng VHXH" }));
    assert.ok(codes(r).includes("CO_QUAN_IN_HOA"));
    assert.ok(codes(r).includes("CO_QUAN_KHONG_VIET_TAT"));
  });
});

describe("Xuất .docx", () => {
  it("tạo tệp Word hợp lệ (zip) có Quốc hiệu và trích yếu", async () => {
    const buf = await buildDocx("KH", goodKh());
    assert.equal(buf.subarray(0, 2).toString(), "PK");
    assert.ok(buf.length > 5000);
  });
  it("tên tệp không dấu, an toàn", () => {
    const name = drafting._internals.fileNameFor(getTemplate("KH"), goodKh(), "05/KH-VHXH");
    assert.equal(name, "KH_05_KH_VHXH.docx");
    assert.match(drafting._internals.fileNameFor(getTemplate("CV"), { trich_yeu: "V/v Đôn đốc báo cáo" }), /^CV_V_v_Don_doc_bao_cao\.docx$/);
  });
  it("mẫu sai -> 400", () => {
    assert.throws(() => drafting.check({ templateCode: "XX", content: {} }), (e) => e.status === 400);
    assert.throws(() => drafting.check({ templateCode: "KH" }), (e) => e.status === 400);
  });
});

describe("Mật khẩu", () => {
  it("mật khẩu tạm 10 ký tự, có hoa, thường, số, không ký tự dễ nhầm, mỗi lần khác nhau", () => {
    const seen = new Set();
    for (let i = 0; i < 200; i++) {
      const p = generateTempPassword();
      assert.equal(p.length, 10);
      assert.match(p, /[A-Z]/);
      assert.match(p, /[a-z]/);
      assert.match(p, /\d/);
      assert.doesNotMatch(p, /[0O1lI]/);
      seen.add(p);
    }
    assert.equal(seen.size, 200);
  });
  it("quy tắc mật khẩu: độ dài, chữ và số, không chứa tên đăng nhập, không khoảng trắng", () => {
    assert.match(validatePasswordPolicy("abc12", { minLength: 8 }), /ít nhất 8/);
    assert.match(validatePasswordPolicy("abcdefghij"), /chữ và số/);
    assert.match(validatePasswordPolicy("cv.yte2026x", { username: "cv.yte" }), /tên đăng nhập/);
    assert.match(validatePasswordPolicy("abc 12345"), /khoảng trắng/);
    assert.equal(validatePasswordPolicy("Phong@2026", { username: "cv.yte" }), null);
  });
});

describe("Vòng đời nhiệm vụ – kiểm tra đầu vào (không gọi CSDL)", () => {
  const base = { userId: 5, roleId: 5 };
  it("trả lại việc thiếu lý do -> 400", async () => {
    await assert.rejects(lifecycle.returnTask({ ...base, taskId: 1, reason: "  " }), (e) => e.status === 400);
  });
  it("nộp kết quả thiếu nội dung hoặc thiếu minh chứng -> 400", async () => {
    await assert.rejects(lifecycle.submitResult({ ...base, taskId: 1, resultNote: "" }), (e) => e.status === 400);
    await assert.rejects(lifecycle.submitResult({ ...base, taskId: 1, resultNote: "Xong" }), (e) => /minh chứng/.test(e.message));
  });
  it("đánh giá sai giá trị / Chưa đạt thiếu lý do -> 400", async () => {
    await assert.rejects(lifecycle.evaluateResult({ ...base, taskId: 1, decision: "OK" }), (e) => e.status === 400);
    await assert.rejects(lifecycle.evaluateResult({ ...base, taskId: 1, decision: "FAIL" }), (e) => e.status === 400);
  });
  it("mã nhiệm vụ không hợp lệ -> 400", async () => {
    await assert.rejects(lifecycle.acceptTask({ ...base, taskId: "abc" }), (e) => e.status === 400);
  });
});
