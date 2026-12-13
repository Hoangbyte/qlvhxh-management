export const quickAskState = {
  requestId: 0,
  status: "IDLE",
  question: "",
  answer: "",
  items: [],
  count: null,
  intent: null,
  filters: {},
  scope: null,
  queried_at: null,
  truncated: false,
};

export function resetQuickAsk() {
  Object.assign(quickAskState, {
    requestId: quickAskState.requestId + 1,
    status: "IDLE",
    question: "",
    answer: "",
    items: [],
    count: null,
    intent: null,
    filters: {},
    scope: null,
    queried_at: null,
    truncated: false,
  });
}

export async function submitQuickAsk(question, request, render) {
  resetQuickAsk();
  const id = quickAskState.requestId;
  Object.assign(quickAskState, { status: "LOADING", question, answer: "Đang tra cứu…" });
  render();

  let result;
  try {
    result = await request(question);
  } catch (error) {
    const answer = error.status === 403
      ? "Vai trò hiện tại không có quyền tra cứu nội dung này."
      : error.status === 401
        ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."
        : "Không thể tra cứu lúc này. Vui lòng thử lại.";
    result = { status: "ERROR", answer, items: [], truncated: false };
  }
  if (id !== quickAskState.requestId) return;
  const { status, answer, items = [], truncated = false, count = null, intent = null,
    filters = {}, scope = null, queried_at = null } = result;
  Object.assign(quickAskState, { status, answer, items, truncated, count, intent, filters, scope, queried_at });
  render();
}
