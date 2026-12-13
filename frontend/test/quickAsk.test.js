import assert from "node:assert/strict";
import { test } from "node:test";
import { quickAskState, resetQuickAsk, submitQuickAsk } from "../src/js/state/quickAsk.js";

test("session and active-role resets clear protected state and discard prior responses", async () => {
  let rendered = 0;
  let complete;
  const prior = submitQuickAsk("Câu hỏi cũ", () => new Promise((resolve) => { complete = resolve; }),
    () => { rendered += 1; });
  assert.equal(quickAskState.status, "LOADING");
  resetQuickAsk();
  assert.equal(quickAskState.question, "");
  await submitQuickAsk("Câu hỏi mới", async () => ({ status: "EMPTY", answer: "Không có", items: [] }), () => {});
  complete({ status: "OK", answer: "Dữ liệu của vai trò cũ", items: [{ field_id: 1 }] });
  await prior;
  assert.equal(rendered, 1);
  assert.equal(quickAskState.answer, "Không có");
  assert.deepEqual(quickAskState.items, []);
  resetQuickAsk();
  assert.equal(quickAskState.answer, "");
});

test("stale authentication failure cannot replace a newer result", async () => {
  let rejectRequest;
  const prior = submitQuickAsk("Câu hỏi cũ", () => new Promise((_, reject) => { rejectRequest = reject; }), () => {});
  resetQuickAsk();
  rejectRequest({ status: 401 });
  await prior;
  assert.equal(quickAskState.status, "IDLE");
});

test("retains query metadata and clears it on reset", async () => {
  await submitQuickAsk("Việc nào quá hạn?", async () => ({
    status: "OK", answer: "Có 1 việc", intent: "OVERDUE_TASKS",
    filters: { deadline_state: "OVERDUE" }, scope: "OWN",
    queried_at: "2026-12-13T10:00:00.000Z", items: [{ task_id: 1 }],
  }), () => {});
  assert.equal(quickAskState.scope, "OWN");
  assert.equal(quickAskState.filters.deadline_state, "OVERDUE");
  assert.equal(quickAskState.queried_at, "2026-12-13T10:00:00.000Z");
  resetQuickAsk();
  assert.deepEqual(quickAskState.filters, {});
  assert.equal(quickAskState.scope, null);
  assert.equal(quickAskState.queried_at, null);
  assert.equal(quickAskState.intent, null);
});

import { renderQuickAskResult } from "../src/js/pages/quickAskView.js";

test("renders authorized totals, escaped items, metadata and truncation", () => {
  const html = renderQuickAskResult({ status: "OK", intent: "OVERDUE_TASKS", scope: "OWN", count: 11,
    items: [{ task_code: "T1", title: "<img src=x>" }], truncated: true,
    filters: { deadline_state: "OVERDUE" }, queried_at: "2026-12-13T10:00:00Z" });
  assert.match(html, /11 nhiệm vụ quá hạn/);
  assert.match(html, /&lt;img src=x&gt;/);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /Hiển thị 1 kết quả/);
  assert.match(html, /Phạm vi:/);
  assert.match(html, /Bộ lọc:/);
  assert.match(html, /Tra cứu lúc:/);
});

test("renders field status table and hides items for errors and idle", () => {
  const items = [{ field_name: "Y tế", new_count: 0, in_progress_count: 1, done_count: 1, cancelled_count: 1 }];
  const html = renderQuickAskResult({ status: "OK", intent: "FIELD_PROGRESS", count: 3, items });
  assert.match(html, /<table/);
  assert.match(html, /Y tế/);
  assert.match(html, /trạng thái hiện tại/);
  assert.doesNotMatch(renderQuickAskResult({ status: "ERROR", answer: "Từ chối", items }), /Y tế/);
  assert.equal(renderQuickAskResult({ status: "IDLE", items }), "");
});

test("retains total and clears it when switching context", async () => {
  await submitQuickAsk("Việc quá hạn", async () => ({ status: "OK", count: 11, items: [] }), () => {});
  assert.equal(quickAskState.count, 11);
  resetQuickAsk();
  assert.equal(quickAskState.count, null);
});
