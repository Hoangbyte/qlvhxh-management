/**
 * Mẫu văn bản hành chính theo Nghị định 30/2020/NĐ-CP (Phụ lục I, III) cho Phòng Văn hóa – Xã hội.
 * Mỗi mẫu là một bộ trường có cấu trúc; mã mẫu trùng document_types.code trong CSDL.
 * Nội dung mặc định có dấu "..." ở chỗ cán bộ phải tự điền (bộ kiểm tra thể thức sẽ nhắc).
 */

const COMMON = {
  co_quan_chu_quan: "ỦY BAN NHÂN DÂN XÃ ...",
  co_quan_ban_hanh: "PHÒNG VĂN HÓA - XÃ HỘI",
  dia_danh_ngay: "",
  quyen_han: "",            // "", "TM.", "KT.", "TL.", "TUQ.", "Q."
  ky_thay_cho: "TRƯỞNG PHÒNG", // dòng ghi sau quyền hạn: KT. TRƯỞNG PHÒNG
  chuc_vu: "TRƯỞNG PHÒNG",
  nguoi_ky: "",
  kinh_gui: [],
  can_cu: [],
};

const TEMPLATES = {
  CV: {
    code: "CV",
    name: "Công văn",
    ten_loai: "",
    abbreviation: null,          // công văn không có tên loại: Số: 12/UBND-VHXH hoặc Số: 12/VHXH
    use_when: "Trao đổi, đề nghị, hướng dẫn, đôn đốc, trả lời cơ quan khác; không có tên loại, trích yếu bắt đầu bằng \"V/v\".",
    defaults: {
      ...COMMON,
      so_ky_hieu: "Số:    /VHXH",
      trich_yeu: "V/v ...",
      kinh_gui: ["..."],
      noi_dung: "Thực hiện ..., Phòng Văn hóa - Xã hội đề nghị ... như sau:\n1. ...\n2. ...\nĐề nghị các đơn vị quan tâm, phối hợp thực hiện./.",
      noi_nhan: ["- Như trên;", "- Lưu: VT, VHXH."],
    },
  },
  QD: {
    code: "QD",
    name: "Quyết định",
    ten_loai: "QUYẾT ĐỊNH",
    abbreviation: "QĐ",
    use_when: "Quyết định cá biệt: thành lập tổ công tác, phân công nhiệm vụ, phê duyệt danh sách...",
    defaults: {
      ...COMMON,
      so_ky_hieu: "Số:    /QĐ-VHXH",
      trich_yeu: "Về việc ...",
      can_cu: [
        "Căn cứ Luật Tổ chức chính quyền địa phương ngày 19 tháng 02 năm 2025;",
        "Căn cứ ...;",
        "Theo đề nghị của ....",
      ],
      noi_dung: "Điều 1. ...\nĐiều 2. Quyết định này có hiệu lực kể từ ngày ký.\nĐiều 3. ... chịu trách nhiệm thi hành Quyết định này./.",
      noi_nhan: ["- Như Điều 3;", "- Lưu: VT, VHXH."],
    },
  },
  TB: {
    code: "TB",
    name: "Thông báo",
    ten_loai: "THÔNG BÁO",
    abbreviation: "TB",
    use_when: "Thông báo kết luận cuộc họp, thông báo lịch, thông báo một nội dung cho nhiều nơi biết.",
    defaults: {
      ...COMMON,
      so_ky_hieu: "Số:    /TB-VHXH",
      trich_yeu: "Kết luận của Trưởng phòng tại cuộc họp ...",
      noi_dung: "Ngày ..., Phòng Văn hóa - Xã hội tổ chức họp ... Sau khi nghe ..., Trưởng phòng kết luận như sau:\n1. ...\n2. ...",
      noi_nhan: ["- ...;", "- Lưu: VT, VHXH."],
    },
  },
  BC: {
    code: "BC",
    name: "Báo cáo",
    ten_loai: "BÁO CÁO",
    abbreviation: "BC",
    use_when: "Báo cáo kết quả thực hiện nhiệm vụ, báo cáo định kỳ tháng, quý, năm; báo cáo trả lời cấp trên.",
    defaults: {
      ...COMMON,
      so_ky_hieu: "Số:    /BC-VHXH",
      trich_yeu: "Kết quả thực hiện ... năm ...",
      kinh_gui: [],
      noi_dung: "I. KẾT QUẢ THỰC HIỆN\n1. ...\n2. ...\nII. TỒN TẠI, HẠN CHẾ VÀ NGUYÊN NHÂN\n...\nIII. NHIỆM VỤ, GIẢI PHÁP THỜI GIAN TỚI\n...\nIV. ĐỀ XUẤT, KIẾN NGHỊ\n...",
      noi_nhan: ["- ...;", "- Lưu: VT, VHXH."],
    },
  },
  KH: {
    code: "KH",
    name: "Kế hoạch",
    ten_loai: "KẾ HOẠCH",
    abbreviation: "KH",
    use_when: "Kế hoạch tổ chức một hoạt động, phong trào; kế hoạch triển khai văn bản cấp trên.",
    defaults: {
      ...COMMON,
      so_ky_hieu: "Số:    /KH-VHXH",
      trich_yeu: "Tổ chức ... năm ...",
      noi_dung: "Thực hiện ..., Phòng Văn hóa - Xã hội xây dựng Kế hoạch ... như sau:\nI. MỤC ĐÍCH, YÊU CẦU\n1. Mục đích\n...\n2. Yêu cầu\n...\nII. NỘI DUNG, THỜI GIAN THỰC HIỆN\n...\nIII. KINH PHÍ\n...\nIV. TỔ CHỨC THỰC HIỆN\n...",
      noi_nhan: ["- ...;", "- Lưu: VT, VHXH."],
    },
  },
  TTR: {
    code: "TTR",
    name: "Tờ trình",
    ten_loai: "TỜ TRÌNH",
    abbreviation: "TTr",
    use_when: "Trình cấp trên xem xét, phê duyệt một đề án, kế hoạch, kinh phí, danh sách...",
    defaults: {
      ...COMMON,
      so_ky_hieu: "Số:    /TTr-VHXH",
      trich_yeu: "Về việc đề nghị phê duyệt ...",
      kinh_gui: ["Ủy ban nhân dân xã ..."],
      noi_dung: "Căn cứ ...;\nPhòng Văn hóa - Xã hội kính trình Ủy ban nhân dân xã xem xét, phê duyệt ... với các nội dung sau:\n1. ...\n2. ...\nKính trình Ủy ban nhân dân xã xem xét, quyết định./.",
      noi_nhan: ["- Như trên;", "- Lưu: VT, VHXH."],
    },
  },
  GM: {
    code: "GM",
    name: "Giấy mời",
    ten_loai: "GIẤY MỜI",
    abbreviation: "GM",
    use_when: "Mời dự họp, hội nghị, làm việc: ghi rõ thành phần, thời gian, địa điểm, nội dung.",
    defaults: {
      ...COMMON,
      so_ky_hieu: "Số:    /GM-VHXH",
      trich_yeu: "Họp ...",
      noi_dung: "Phòng Văn hóa - Xã hội trân trọng kính mời:\n...\nTới dự: ...\nThời gian: ... giờ ..., ngày ... tháng ... năm ...\nĐịa điểm: ...\nRất mong ... sắp xếp thời gian đến dự./.",
      noi_nhan: ["- Như thành phần mời;", "- Lưu: VT, VHXH."],
    },
  },
};

const QUOC_HIEU = "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM";
const TIEU_NGU = "Độc lập - Tự do - Hạnh phúc";
const QUYEN_HAN = ["", "TM.", "KT.", "TL.", "TUQ.", "Q."];

function listTemplates() {
  return Object.values(TEMPLATES).map((t) => ({
    code: t.code,
    name: t.name,
    ten_loai: t.ten_loai,
    abbreviation: t.abbreviation,
    use_when: t.use_when,
    defaults: JSON.parse(JSON.stringify(t.defaults)),
  }));
}

function getTemplate(code) {
  return TEMPLATES[String(code || "").toUpperCase()] || null;
}

/** "Thọ Xuân, ngày 05 tháng 01 năm 2027" đúng NĐ 30 (ngày < 10 và tháng 1, 2 thêm số 0). */
function formatPlaceDate(place, date = new Date()) {
  const d = date.getDate();
  const m = date.getMonth() + 1;
  const dd = d < 10 ? `0${d}` : String(d);
  const mm = m < 3 ? `0${m}` : String(m);
  return `${place}, ngày ${dd} tháng ${mm} năm ${date.getFullYear()}`;
}

/** Chuẩn hóa nội dung gửi lên: chỉ giữ các trường biết, cắt độ dài, mảng dòng. */
function normalizeContent(templateCode, content) {
  const tpl = getTemplate(templateCode);
  if (!tpl) return null;
  const src = content && typeof content === "object" ? content : {};
  const s = (v, max = 500) => (typeof v === "string" ? v.slice(0, max) : "");
  const lines = (v, maxItems = 40) =>
    (Array.isArray(v) ? v : typeof v === "string" ? v.split(/\r?\n/) : [])
      .map((x) => s(String(x ?? ""), 500))
      .slice(0, maxItems);
  return {
    co_quan_chu_quan: s(src.co_quan_chu_quan, 200),
    co_quan_ban_hanh: s(src.co_quan_ban_hanh, 200),
    so_ky_hieu: s(src.so_ky_hieu, 80),
    dia_danh_ngay: s(src.dia_danh_ngay, 120),
    ten_loai: tpl.ten_loai,
    trich_yeu: s(src.trich_yeu, 500),
    kinh_gui: lines(src.kinh_gui, 15),
    can_cu: lines(src.can_cu, 20),
    noi_dung: s(src.noi_dung, 20000),
    quyen_han: QUYEN_HAN.includes(src.quyen_han) ? src.quyen_han : "",
    ky_thay_cho: s(src.ky_thay_cho, 120),
    chuc_vu: s(src.chuc_vu, 120),
    nguoi_ky: s(src.nguoi_ky, 100),
    noi_nhan: lines(src.noi_nhan, 30),
  };
}

module.exports = { TEMPLATES, QUOC_HIEU, TIEU_NGU, QUYEN_HAN, listTemplates, getTemplate, formatPlaceDate, normalizeContent };
