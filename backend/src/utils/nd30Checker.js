/**
 * Kiểm tra thể thức văn bản hành chính theo Nghị định 30/2020/NĐ-CP – CHỈ dùng quy tắc, không dùng AI.
 * Đầu vào: mã mẫu + nội dung có cấu trúc (xem nd30Templates.normalizeContent).
 * Đầu ra: danh sách lỗi { code, field, severity: "error" | "warning", message, suggestion? }.
 * Mỗi quy tắc là một hàm nhỏ, độc lập, có mã riêng để dễ kiểm thử và giải thích.
 */
const { getTemplate, QUYEN_HAN, TEMPLATES } = require("./nd30Templates");

const PLACEHOLDER = /\.\.\.|…/;
const UPPER_VN = /^[^a-zàáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]*$/;
const HOC_HAM = /^(GS|PGS|TS|ThS|CN|KS|BS|Th\.S)\.?\s/i;

function isUpper(text) {
  return UPPER_VN.test(text);
}

function issue(code, field, severity, message, suggestion) {
  return suggestion ? { code, field, severity, message, suggestion } : { code, field, severity, message };
}

/* ----------------------------- Từng nhóm quy tắc ----------------------------- */

function ruleRequiredFilled(c) {
  const out = [];
  const labels = {
    co_quan_chu_quan: "Tên cơ quan chủ quản",
    co_quan_ban_hanh: "Tên cơ quan ban hành",
    so_ky_hieu: "Số, ký hiệu",
    dia_danh_ngay: "Địa danh, ngày tháng",
    trich_yeu: "Trích yếu",
    noi_dung: "Nội dung",
    chuc_vu: "Chức vụ người ký",
    nguoi_ky: "Họ tên người ký",
  };
  for (const [field, label] of Object.entries(labels)) {
    const v = (c[field] || "").trim();
    if (!v) out.push(issue("TRUONG_BAT_BUOC", field, "error", `${label}: chưa có.`));
    else if (field !== "so_ky_hieu" && PLACEHOLDER.test(v)) {
      out.push(issue("CON_CHO_TRONG", field, "error", `${label}: còn chỗ "..." chưa điền.`));
    }
  }
  for (const field of ["kinh_gui", "can_cu", "noi_nhan"]) {
    if ((c[field] || []).some((l) => PLACEHOLDER.test(l))) {
      out.push(issue("CON_CHO_TRONG", field, "error", `Mục ${field === "kinh_gui" ? "Kính gửi" : field === "can_cu" ? "Căn cứ" : "Nơi nhận"} còn chỗ "..." chưa điền.`));
    }
  }
  return out;
}

function ruleCoQuan(c) {
  const out = [];
  const cq = (c.co_quan_ban_hanh || "").trim();
  const cqcq = (c.co_quan_chu_quan || "").trim();
  if (cq && !isUpper(cq)) {
    out.push(issue("CO_QUAN_IN_HOA", "co_quan_ban_hanh", "error", "Tên cơ quan ban hành viết bằng chữ in hoa.", cq.toUpperCase()));
  }
  if (cqcq && !isUpper(cqcq)) {
    out.push(issue("CO_QUAN_CHU_QUAN_IN_HOA", "co_quan_chu_quan", "error", "Tên cơ quan chủ quản viết bằng chữ in hoa.", cqcq.toUpperCase()));
  }
  if (/\b(UBND|HĐND|VHXH|P\.)\b/.test(cq)) {
    out.push(issue("CO_QUAN_KHONG_VIET_TAT", "co_quan_ban_hanh", "error",
      "Tên cơ quan ban hành phải viết đầy đủ, không viết tắt (chỉ cơ quan chủ quản được viết tắt như \"UBND\")."));
  }
  return out;
}

function ruleSoKyHieu(c, tpl) {
  const out = [];
  const raw = (c.so_ky_hieu || "").trim();
  if (!raw) return out;
  const m = raw.match(/^Số:\s*(\S*?)\s*\/\s*(.+)$/);
  if (!m) {
    return [issue("SO_KY_HIEU_DINH_DANG", "so_ky_hieu", "error",
      `Số, ký hiệu phải có dạng "Số: 05/${tpl.abbreviation ? `${tpl.abbreviation}-VHXH` : "VHXH"}" (từ "Số" viết hoa chữ đầu, có dấu hai chấm).`)];
  }
  const [, number, symbol] = m;
  if (number) {
    if (!/^\d+$/.test(number)) {
      out.push(issue("SO_CHU_SO_A_RAP", "so_ky_hieu", "error", "Số của văn bản ghi bằng chữ số Ả Rập."));
    } else if (Number(number) < 10 && !number.startsWith("0")) {
      out.push(issue("SO_THEM_SO_0", "so_ky_hieu", "error", "Số nhỏ hơn 10 phải thêm số 0 phía trước (VD: 05).",
        raw.replace(`${number}/`, `0${number}/`)));
    }
  }
  if (/\s/.test(symbol.trim()) || /\s[-/]|[-/]\s/.test(raw.replace(/^Số:\s*\S*/, ""))) {
    out.push(issue("KY_HIEU_KHONG_CACH", "so_ky_hieu", "error", "Giữa các nhóm chữ của ký hiệu dùng dấu gạch nối (-), không có khoảng trắng."));
  }
  const parts = symbol.trim().split("-");
  if (tpl.abbreviation) {
    if (parts[0] !== tpl.abbreviation) {
      out.push(issue("KY_HIEU_KHOP_TEN_LOAI", "so_ky_hieu", "error",
        `Chữ viết tắt tên loại phải là "${tpl.abbreviation}" (${tpl.name}).`,
        `Số: ${number}/${[tpl.abbreviation, ...parts.slice(1)].join("-")}`));
    }
    if (parts.length < 2 || !parts[1]) {
      out.push(issue("KY_HIEU_CO_CO_QUAN", "so_ky_hieu", "error", "Ký hiệu phải có chữ viết tắt tên cơ quan ban hành sau tên loại (VD: KH-VHXH)."));
    }
  } else if (parts.some((p) => Object.values(TEMPLATES).some((t) => t.abbreviation && t.abbreviation === p))) {
    out.push(issue("CONG_VAN_KHONG_TEN_LOAI", "so_ky_hieu", "warning", "Công văn không ghi chữ viết tắt tên loại trong ký hiệu."));
  }
  const symbolUpperPart = tpl.abbreviation ? parts.slice(1).join("-") : parts.join("-");
  if (symbolUpperPart && !isUpper(symbolUpperPart)) {
    out.push(issue("KY_HIEU_IN_HOA", "so_ky_hieu", "error", "Chữ viết tắt tên cơ quan trong ký hiệu viết in hoa."));
  }
  return out;
}

function ruleDiaDanhNgay(c) {
  const out = [];
  const raw = (c.dia_danh_ngay || "").trim();
  if (!raw || PLACEHOLDER.test(raw)) return out;
  const m = raw.match(/^(.+?),\s*ngày\s+(\S+)\s+tháng\s+(\S+)\s+năm\s+(\S+)$/);
  if (!m) {
    return [issue("DIA_DANH_NGAY_DINH_DANG", "dia_danh_ngay", "error",
      'Địa danh, ngày tháng phải có dạng "<Địa danh>, ngày 05 tháng 01 năm 2027".')];
  }
  const [, place, d, mo, y] = m;
  if (/\d/.test(place)) {
    out.push(issue("DIA_DANH_KHONG_CHU_SO", "dia_danh_ngay", "error",
      'Phần trước "ngày" là địa danh (tên xã, phường nơi cơ quan đóng trụ sở), không ghi ngày tháng bằng số.',
      `...${raw.slice(raw.indexOf(","))}`));
  }
  if (place.split(/\s+/).some((w) => w && w[0] !== w[0].toUpperCase())) {
    out.push(issue("DIA_DANH_VIET_HOA", "dia_danh_ngay", "error", "Địa danh viết hoa chữ cái đầu của mỗi âm tiết."));
  }
  if (!/^\d+$/.test(d) || !/^\d+$/.test(mo) || !/^\d{4}$/.test(y)) {
    out.push(issue("NGAY_THANG_CHU_SO", "dia_danh_ngay", "error", "Ngày, tháng, năm ghi bằng chữ số Ả Rập."));
    return out;
  }
  const dn = Number(d), mn = Number(mo), yn = Number(y);
  const date = new Date(yn, mn - 1, dn);
  if (mn < 1 || mn > 12 || date.getDate() !== dn || date.getMonth() !== mn - 1) {
    out.push(issue("NGAY_THANG_HOP_LE", "dia_danh_ngay", "error", "Ngày tháng không tồn tại."));
  }
  const fixes = [];
  if (dn < 10 && d.length < 2) fixes.push(`ngày ${dn} → ngày 0${dn}`);
  if (mn < 3 && mo.length < 2) fixes.push(`tháng ${mn} → tháng 0${mn}`);
  if (fixes.length) {
    out.push(issue("NGAY_THANG_THEM_SO_0", "dia_danh_ngay", "error",
      `Ngày nhỏ hơn 10 và tháng 1, 2 phải thêm số 0 phía trước: ${fixes.join("; ")}.`,
      `${place}, ngày ${dn < 10 ? `0${dn}` : dn} tháng ${mn < 3 ? `0${mn}` : mn} năm ${yn}`));
  }
  if (mn >= 3 && mo.startsWith("0")) {
    out.push(issue("THANG_KHONG_THEM_0", "dia_danh_ngay", "warning", `Tháng ${mn} không cần số 0 phía trước.`));
  }
  return out;
}

function ruleTrichYeu(c, tpl) {
  const out = [];
  const t = (c.trich_yeu || "").trim();
  if (!t || PLACEHOLDER.test(t)) return out;
  if (tpl.code === "CV" && !/^V\/v\s/.test(t)) {
    out.push(issue("CONG_VAN_V_V", "trich_yeu", "error", 'Trích yếu của công văn bắt đầu bằng "V/v" (viết tắt "về việc").',
      `V/v ${t.replace(/^(v\/v|V\/V|về việc)\s*/i, "")}`));
  }
  if (/[.;,:]$/.test(t)) {
    out.push(issue("TRICH_YEU_KHONG_DAU_CUOI", "trich_yeu", "error", "Cuối trích yếu không có dấu chấm, dấu phẩy.", t.replace(/[.;,:]+$/, "")));
  }
  if (t.length > 250) out.push(issue("TRICH_YEU_NGAN_GON", "trich_yeu", "warning", "Trích yếu nên ngắn gọn (dưới 250 ký tự)."));
  return out;
}

function ruleKinhGui(c, tpl) {
  const lines = (c.kinh_gui || []).map((l) => l.trim()).filter(Boolean);
  if (["CV", "TTR"].includes(tpl.code) && lines.length === 0) {
    return [issue("KINH_GUI_CO", "kinh_gui", "error", `${tpl.name} phải ghi "Kính gửi" nơi nhận.`)];
  }
  return [];
}

function ruleCanCu(c, tpl) {
  const out = [];
  const lines = (c.can_cu || []).map((l) => l.trim()).filter(Boolean);
  if (tpl.code !== "QD") return out;
  if (!lines.length) return [issue("CAN_CU_CO", "can_cu", "error", "Quyết định phải có phần căn cứ ban hành.")];
  lines.forEach((l, i) => {
    if (!/^(Căn cứ|Theo đề nghị|Xét đề nghị)/.test(l)) {
      out.push(issue("CAN_CU_MO_DAU", "can_cu", "warning", `Dòng căn cứ ${i + 1} nên bắt đầu bằng "Căn cứ" hoặc "Theo đề nghị".`));
    }
    const last = i === lines.length - 1;
    if (!last && !l.endsWith(";")) {
      out.push(issue("CAN_CU_CHAM_PHAY_CUOI_DONG", "can_cu", "error", `Cuối dòng căn cứ ${i + 1} phải có dấu chấm phẩy (;).`));
    }
    if (last && !l.endsWith(".")) {
      out.push(issue("CAN_CU_DONG_CUOI_DAU_CHAM", "can_cu", "error", "Dòng căn cứ cuối cùng kết thúc bằng dấu chấm (.)."));
    }
  });
  return out;
}

function ruleNoiDung(c, tpl) {
  const out = [];
  const body = (c.noi_dung || "").trim();
  if (!body) return out;
  if (tpl.code === "QD" && !/(^|\n)\s*Điều 1\./.test(body)) {
    out.push(issue("QUYET_DINH_CO_DIEU_1", "noi_dung", "error", 'Nội dung quyết định phải có "Điều 1." (viết hoa chữ "Điều", có dấu chấm sau số).'));
  }
  const dieu = [...body.matchAll(/(^|\n)\s*Điều\s+(\d+)\./g)].map((m) => Number(m[2]));
  if (dieu.length && dieu.some((n, i) => n !== i + 1)) {
    out.push(issue("DIEU_SO_THU_TU_LIEN_TUC", "noi_dung", "error", "Số thứ tự các Điều phải liên tục 1, 2, 3..."));
  }
  if (/(^|\n)\s*điều\s+\d+\./.test(body)) {
    out.push(issue("DIEU_VIET_HOA", "noi_dung", "error", 'Chữ "Điều" ở đầu điều khoản phải viết hoa.'));
  }
  return out;
}

function ruleNguoiKy(c) {
  const out = [];
  const qh = c.quyen_han || "";
  const cv = (c.chuc_vu || "").trim();
  const name = (c.nguoi_ky || "").trim();
  if (!QUYEN_HAN.includes(qh)) out.push(issue("QUYEN_HAN_KY", "quyen_han", "error", "Quyền hạn ký chỉ là TM., KT., TL., TUQ. hoặc Q."));
  const thay = (c.ky_thay_cho || "").trim();
  if (qh && !thay) {
    out.push(issue("QUYEN_HAN_CO_CHUC_VU", "ky_thay_cho", "error", `Sau "${qh}" phải ghi chức vụ người đứng đầu hoặc tên tập thể (VD: ${qh} TRƯỞNG PHÒNG).`));
  } else if (qh && !isUpper(thay)) {
    out.push(issue("QUYEN_HAN_IN_HOA", "ky_thay_cho", "error", "Dòng quyền hạn ký viết in hoa.", thay.toUpperCase()));
  }
  if (cv && !isUpper(cv)) out.push(issue("CHUC_VU_IN_HOA", "chuc_vu", "error", "Chức vụ người ký viết in hoa.", cv.toUpperCase()));
  if (qh === "KT." && cv && !/^PHÓ\s/.test(cv)) {
    out.push(issue("KY_THAY_LA_CAP_PHO", "chuc_vu", "error", '"KT." (ký thay) thì chức vụ dòng dưới là cấp phó (VD: PHÓ TRƯỞNG PHÒNG).'));
  }
  if (!qh && /^PHÓ\s/.test(cv)) {
    const head = cv.replace(/^PHÓ\s+/, "");
    out.push(issue("CAP_PHO_KY_THAY", "quyen_han", "warning",
      `Cấp phó ký thay người đứng đầu thì chọn quyền hạn "KT." và ghi "KT. ${head}" phía trên chức vụ "${cv}".`));
  }
  if (name && HOC_HAM.test(name)) {
    out.push(issue("HO_TEN_KHONG_HOC_HAM", "nguoi_ky", "warning", "Họ tên người ký văn bản hành chính không ghi học hàm, học vị.", name.replace(HOC_HAM, "")));
  }
  if (name && name.split(/\s+/).some((w) => w[0] !== w[0].toUpperCase())) {
    out.push(issue("HO_TEN_VIET_HOA", "nguoi_ky", "error", "Họ tên người ký viết hoa chữ cái đầu mỗi âm tiết."));
  }
  return out;
}

function ruleNoiNhan(c) {
  const out = [];
  const lines = (c.noi_nhan || []).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return [issue("NOI_NHAN_CO", "noi_nhan", "error", 'Phải có mục "Nơi nhận" (ít nhất dòng "- Lưu: VT, ...").')];
  const luuIndex = lines.findIndex((l) => /^-?\s*Lưu\s*:/.test(l));
  lines.forEach((l, i) => {
    if (!l.startsWith("- ")) {
      out.push(issue("NOI_NHAN_GACH_DAU_DONG", "noi_nhan", "error", `Dòng nơi nhận ${i + 1} phải bắt đầu bằng gạch đầu dòng "- ".`));
    }
    if (i !== luuIndex && !l.endsWith(";")) {
      out.push(issue("NOI_NHAN_CHAM_PHAY", "noi_nhan", "error", `Cuối dòng nơi nhận ${i + 1} phải có dấu chấm phẩy (;).`, `${l.replace(/[.,:;]+$/, "")};`));
    }
  });
  if (luuIndex < 0) {
    out.push(issue("NOI_NHAN_CO_DONG_LUU", "noi_nhan", "error", 'Nơi nhận phải có dòng "- Lưu: VT, <đơn vị soạn thảo>." ở cuối.', "- Lưu: VT, VHXH."));
  } else {
    const luu = lines[luuIndex].replace(/^-\s*/, "");
    if (luuIndex !== lines.length - 1) {
      out.push(issue("NOI_NHAN_LUU_CUOI", "noi_nhan", "error", 'Dòng "Lưu" đặt cuối cùng của mục Nơi nhận.'));
    }
    if (!/^Lưu:\s*VT(,\s*[^,;.]+)*\.$/.test(luu)) {
      out.push(issue("NOI_NHAN_DONG_LUU_DINH_DANG", "noi_nhan", "error",
        'Dòng Lưu có dạng "- Lưu: VT, VHXH." (VT = Văn thư, sau đó là đơn vị soạn thảo) và kết thúc bằng dấu chấm.'));
    }
  }
  return out;
}

const RULES = [ruleRequiredFilled, ruleCoQuan, ruleSoKyHieu, ruleDiaDanhNgay, ruleTrichYeu, ruleKinhGui, ruleCanCu, ruleNoiDung, ruleNguoiKy, ruleNoiNhan];

/** Số quy tắc (mã lỗi) bộ kiểm tra có thể phát hiện – hiển thị cho người dùng biết phạm vi kiểm tra. */
const RULE_CODES = [
  "TRUONG_BAT_BUOC", "CON_CHO_TRONG", "CO_QUAN_IN_HOA", "CO_QUAN_CHU_QUAN_IN_HOA", "CO_QUAN_KHONG_VIET_TAT",
  "SO_KY_HIEU_DINH_DANG", "SO_CHU_SO_A_RAP", "SO_THEM_SO_0", "KY_HIEU_KHONG_CACH", "KY_HIEU_KHOP_TEN_LOAI",
  "KY_HIEU_CO_CO_QUAN", "CONG_VAN_KHONG_TEN_LOAI", "KY_HIEU_IN_HOA", "DIA_DANH_NGAY_DINH_DANG", "DIA_DANH_VIET_HOA",
  "NGAY_THANG_CHU_SO", "NGAY_THANG_HOP_LE", "DIA_DANH_KHONG_CHU_SO", "NGAY_THANG_THEM_SO_0", "THANG_KHONG_THEM_0", "CONG_VAN_V_V",
  "TRICH_YEU_KHONG_DAU_CUOI", "TRICH_YEU_NGAN_GON", "KINH_GUI_CO", "CAN_CU_CO", "CAN_CU_MO_DAU",
  "CAN_CU_CHAM_PHAY_CUOI_DONG", "CAN_CU_DONG_CUOI_DAU_CHAM", "QUYET_DINH_CO_DIEU_1", "DIEU_SO_THU_TU_LIEN_TUC",
  "DIEU_VIET_HOA", "QUYEN_HAN_KY", "QUYEN_HAN_CO_CHUC_VU", "QUYEN_HAN_IN_HOA", "CHUC_VU_IN_HOA", "KY_THAY_LA_CAP_PHO", "CAP_PHO_KY_THAY", "HO_TEN_KHONG_HOC_HAM",
  "HO_TEN_VIET_HOA", "NOI_NHAN_CO", "NOI_NHAN_GACH_DAU_DONG", "NOI_NHAN_CHAM_PHAY", "NOI_NHAN_CO_DONG_LUU",
  "NOI_NHAN_LUU_CUOI", "NOI_NHAN_DONG_LUU_DINH_DANG",
];

function checkFormat(templateCode, content) {
  const tpl = getTemplate(templateCode);
  if (!tpl) throw new Error(`Mẫu văn bản không hợp lệ: ${templateCode}`);
  const issues = RULES.flatMap((rule) => rule(content || {}, tpl));
  const errors = issues.filter((i) => i.severity === "error").length;
  return {
    template_code: tpl.code,
    issues,
    summary: { errors, warnings: issues.length - errors, rules_checked: RULE_CODES.length, passed: errors === 0 },
    method: "Kiểm tra theo quy tắc NĐ 30/2020/NĐ-CP, không dùng AI",
  };
}

module.exports = { checkFormat, RULE_CODES, _rules: { ruleSoKyHieu, ruleDiaDanhNgay, ruleNoiNhan, ruleCanCu, ruleNguoiKy } };
