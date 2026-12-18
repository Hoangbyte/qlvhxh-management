/**
 * Dựng tệp .docx đúng bố cục thể thức NĐ 30/2020/NĐ-CP (Phụ lục I):
 *   khổ A4, lề trên/dưới 20 mm, trái 30 mm, phải 15 mm; phông Times New Roman;
 *   khối đầu 2 cột (cơ quan + số ký hiệu | Quốc hiệu, Tiêu ngữ + địa danh ngày tháng);
 *   tên loại + trích yếu căn giữa; nội dung căn đều, thụt đầu dòng 1 cm;
 *   khối cuối 2 cột (Nơi nhận | quyền hạn, chức vụ, họ tên người ký).
 * Dùng thư viện "docx" (npm), chỉ chạy trong backend.
 */
const {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} = require("docx");
const { getTemplate, QUOC_HIEU, TIEU_NGU } = require("./nd30Templates");

const FONT = "Times New Roman";
const MM = 56.7; // 1 mm = 56.7 twip
const pt = (n) => n * 2; // docx dùng nửa point

function run(text, opts = {}) {
  return new TextRun({ text, font: FONT, size: pt(opts.size || 14), bold: opts.bold, italics: opts.italics,
    underline: opts.underline ? {} : undefined });
}

function para(children, opts = {}) {
  return new Paragraph({
    children: Array.isArray(children) ? children : [children],
    alignment: opts.align || AlignmentType.LEFT,
    spacing: { before: opts.before ?? 0, after: opts.after ?? 0, line: opts.line ?? 240 },
    indent: opts.firstLine ? { firstLine: opts.firstLine } : undefined,
    border: opts.bottomLine ? { bottom: { style: BorderStyle.SINGLE, size: 6, color: "000000", space: 1 } } : undefined,
  });
}

/** Đường kẻ ngắn nằm giữa (dưới tên cơ quan, tiêu ngữ, trích yếu): một đoạn rỗng có viền dưới, thụt hai bên. */
function shortLine(inset, after = 120) {
  return new Paragraph({
    children: [new TextRun({ text: "", size: 2 })],
    spacing: { before: 0, after, line: 120 },
    indent: { left: inset, right: inset },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "000000", space: 1 } },
  });
}

const NO_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  insideVertical: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
};

function cell(children, widthPct) {
  return new TableCell({ children, width: { size: widthPct, type: WidthType.PERCENTAGE }, borders: NO_BORDERS });
}

function twoColumns(left, right, leftPct = 40) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: NO_BORDERS,
    rows: [new TableRow({ children: [cell(left, leftPct), cell(right, 100 - leftPct)] })],
  });
}

/** Tạo Buffer .docx từ nội dung đã chuẩn hóa (nd30Templates.normalizeContent). */
async function buildDocx(templateCode, c) {
  const tpl = getTemplate(templateCode);
  if (!tpl) throw new Error(`Mẫu văn bản không hợp lệ: ${templateCode}`);
  const isCongVan = tpl.code === "CV";
  const C = AlignmentType.CENTER;

  // Khối đầu
  const left = [
    para(run((c.co_quan_chu_quan || "").toUpperCase(), { size: 12 }), { align: C }),
    para(run((c.co_quan_ban_hanh || "").toUpperCase(), { size: 12, bold: true }), { align: C }),
    shortLine(18 * MM),
    para(run(c.so_ky_hieu || "", { size: 13 }), { align: C }),
  ];
  if (isCongVan && c.trich_yeu) left.push(para(run(c.trich_yeu, { size: 12 }), { align: C, before: 60 }));
  const right = [
    para(run(QUOC_HIEU, { size: 12, bold: true }), { align: C }),
    para(run(TIEU_NGU, { size: 13, bold: true }), { align: C }),
    shortLine(24 * MM),
    para(run(c.dia_danh_ngay || "", { size: 14, italics: true }), { align: C }),
  ];
  const children = [twoColumns(left, right, 43)];

  // Tên loại, trích yếu
  if (!isCongVan) {
    children.push(para(run(tpl.ten_loai, { size: 14, bold: true }), { align: C, before: 360 }));
    if (c.trich_yeu) {
      children.push(para(run(c.trich_yeu, { size: 14, bold: true }), { align: C }));
      children.push(shortLine(62 * MM, 240));
    }
  }

  // Kính gửi
  const kg = (c.kinh_gui || []).filter((l) => l.trim());
  if (kg.length === 1) {
    children.push(para([run("Kính gửi: "), run(kg[0])], { align: C, before: 240, after: 240 }));
  } else if (kg.length > 1) {
    children.push(para(run("Kính gửi:"), { align: C, before: 240 }));
    kg.forEach((l, i) => children.push(para(run(`- ${l.replace(/^-\s*/, "")}${i === kg.length - 1 ? "." : ";"}`), { align: C })));
    children.push(para(run(""), { after: 120 }));
  }

  // Căn cứ (Quyết định: in nghiêng) + tên cơ quan "QUYẾT ĐỊNH:"
  const cc = (c.can_cu || []).filter((l) => l.trim());
  cc.forEach((l) => children.push(para(run(l, { italics: tpl.code === "QD" }), { align: AlignmentType.JUSTIFIED, firstLine: 10 * MM, after: 60 })));
  if (tpl.code === "QD") children.push(para(run("QUYẾT ĐỊNH:", { bold: true }), { align: C, before: 120, after: 120 }));

  // Nội dung
  for (const line of String(c.noi_dung || "").split(/\r?\n/)) {
    const isHeading = /^(I|II|III|IV|V|VI|VII|VIII|IX|X)\.\s/.test(line.trim());
    const isDieu = /^Điều\s+\d+\./.test(line.trim());
    const runs = isDieu
      ? [run(line.trim().match(/^Điều\s+\d+\./)[0], { bold: true }), run(line.trim().replace(/^Điều\s+\d+\./, ""))]
      : [run(line, { bold: isHeading })];
    children.push(para(runs, { align: AlignmentType.JUSTIFIED, firstLine: 10 * MM, after: 120, line: 276 }));
  }

  // Khối cuối: nơi nhận | người ký
  const nn = (c.noi_nhan || []).filter((l) => l.trim());
  const leftEnd = [para(run("Nơi nhận:", { size: 12, bold: true, italics: true }))];
  nn.forEach((l) => leftEnd.push(para(run(l, { size: 11 }))));
  const rightEnd = [];
  if (c.quyen_han) {
    // VD: "KT. TRƯỞNG PHÒNG" rồi dòng dưới "PHÓ TRƯỞNG PHÒNG"; "TM. ỦY BAN NHÂN DÂN" rồi "CHỦ TỊCH"
    const head = `${c.quyen_han} ${(c.ky_thay_cho || "").toUpperCase()}`.trim();
    rightEnd.push(para(run(head, { bold: true }), { align: C }));
  }
  rightEnd.push(para(run((c.chuc_vu || "").toUpperCase(), { bold: true }), { align: C }));
  for (let i = 0; i < 4; i++) rightEnd.push(para(run("")));
  rightEnd.push(para(run(c.nguoi_ky || "", { bold: true }), { align: C }));
  children.push(para(run(""), { after: 120 }));
  children.push(twoColumns(leftEnd, rightEnd, 50));

  const doc = new Document({
    creator: "QLVHXH",
    title: `${tpl.name}${c.trich_yeu ? ` – ${c.trich_yeu}` : ""}`,
    styles: { default: { document: { run: { font: FONT, size: pt(14) } } } },
    sections: [{
      properties: {
        page: {
          size: { width: 210 * MM, height: 297 * MM },
          margin: { top: 20 * MM, bottom: 20 * MM, left: 30 * MM, right: 15 * MM },
        },
      },
      children,
    }],
  });
  return Packer.toBuffer(doc);
}

module.exports = { buildDocx };
