const questionForms = [
  ["OVERDUE_TASKS", /^(?:toi con )?(?:(?:co )?bao nhieu (?:viec|nhiem vu)(?: cua toi)?|(?:viec|nhiem vu)(?: nao)?(?: cua toi)?) (?:dang )?(?:bi )?(?:qua han|tre han)$/],
  ["DUE_SOON_TASKS", /^(?:toi con )?(?:(?:co )?bao nhieu (?:viec|nhiem vu)(?: cua toi)?|(?:viec|nhiem vu)(?: nao)?(?: cua toi)?) (?:dang )?(?:sap den han|sap toi han|sap het han)$/],
  ["PENDING_SIGNATURES", /^(?:(?:co )?bao nhieu (?:ho so|van ban)|(?:ho so|van ban)(?: nao)?) (?:dang )?(?:cho (?:toi )?ky|doi (?:toi )?ky)$/],
  ["FIELD_PROGRESS", /^(?:xem )?tien do(?: cong viec| nhiem vu)?(?: cua toi)? (?:theo|tung|cac) linh vuc(?: hom nay)?$/],
];

function parseQuickAsk(question) {
  const normalized = question.toLowerCase().normalize("NFD")
    .replace(/\p{M}/gu, "").replace(/đ/g, "d")
    .trim().replace(/[?.!]+$/, "").trim().replace(/\s+/g, " ");
  const match = questionForms.find(([, pattern]) => pattern.test(normalized));
  if (!match) return null;
  return { intent: match[0], personal: /(?:^toi |\bcua toi\b|\b(?:cho|doi) toi ky$)/.test(normalized) };
}

module.exports = { parseQuickAsk };
