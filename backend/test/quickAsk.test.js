const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");
const { setPoolProvider } = require("../src/config/db");
const { app } = require("../server");
const { parseQuickAsk } = require("../src/services/quickAskIntent");
const { quickAsk } = require("../src/services/quickAskService");

const context = (scope = "ALL", omit) => ({
  user: { user_id: 7 },
  active_role: { role_id: 3 },
  permissions: Object.entries({
    F23_QUICK_ASK: scope, F06_MY_TASKS: "OWN", F20_PROGRESS_TRACKING: scope,
    F08_PENDING_APPROVAL: "ASSIGNED",
  }).filter(([code]) => code !== omit).map(([function_code, scope]) => ({
    function_code, scope, action: "X", is_usable_now: true,
  })),
});

function mockQueries(run) {
  setPoolProvider(() => ({
    request() {
      const values = {};
      return {
        input(name, type, value) {
          values[name] = value;
          return this;
        },
        async query(sql) {
          return { recordset: run(sql, values) };
        },
      };
    },
  }));
}

afterEach(() => setPoolProvider(null));

test("Quick Ask endpoint requires authentication before touching the database", async () => {
  setPoolProvider(() => assert.fail("unexpected SQL"));
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise((resolve, reject) => server.once("listening", resolve).once("error", reject));
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/quick-ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "Việc nào quá hạn?" }),
    });
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error.code, "UNAUTHORIZED");
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("recognizes bounded Vietnamese intents and preserves personal scope", () => {
  const cases = [
    ["  VIỆC nào đang bị trễ hạn? ", "OVERDUE_TASKS", false],
    ["Việc của tôi sắp đến hạn?", "DUE_SOON_TASKS", true],
    ["Viec nao sap toi han?", "DUE_SOON_TASKS", false],
    ["Văn bản nào đợi tôi ký?", "PENDING_SIGNATURES", true],
    ["Tiến độ từng lĩnh vực hôm nay?".normalize("NFD"), "FIELD_PROGRESS", false],
  ];
  for (const [text, intent, personal] of cases) {
    assert.deepEqual(parseQuickAsk(text), { intent, personal });
  }
});

test("rejects ambiguity and unsupported filters without querying", async () => {
  setPoolProvider(() => assert.fail("unexpected SQL"));
  for (const text of ["Hồ sơ nào đang chờ tôi xử lý?", "Việc nào quá hạn tuần này?",
    "Tiến độ theo lĩnh vực Giáo dục?", "Việc nào quá hạn và sắp đến hạn?", "Tư vấn pháp luật"]) {
    assert.equal((await quickAsk(context(), text)).status, "UNSUPPORTED");
  }
});

test("denies feature and each source permission before querying", async () => {
  setPoolProvider(() => assert.fail("unexpected SQL"));
  for (const [permission, question] of [
    ["F23_QUICK_ASK", "Việc nào quá hạn?"],
    ["F06_MY_TASKS", "Việc nào quá hạn?"],
    ["F08_PENDING_APPROVAL", "Hồ sơ nào chờ ký?"],
    ["F20_PROGRESS_TRACKING", "Tiến độ theo lĩnh vực?"],
  ]) {
    await assert.rejects(quickAsk(context("ALL", permission), question), { status: 403 });
  }
});

test("binds active identity, applies OWN before counting, and distinguishes empty", async () => {
  mockQueries((sql, values) => {
    assert.match(sql, /COUNT\(\*\)[\s\S]+fn_visible_tasks[\s\S]+is_mine = 1/);
    assert.equal(values.user_id, 7);
    assert.equal(values.role_id, 3);
    assert.equal(values.deadline_state, "OVERDUE");
    assert.equal(values.item_limit, 10);
    return values.only_mine ? [] : [{ task_id: 1, task_code: "T1", title: "Nhiệm vụ", total_count: 29 }];
  });
  const all = await quickAsk(context(), "Việc nào quá hạn?");
  assert.equal(all.scope, "ALL");
  assert.equal(all.count, 29);
  assert.deepEqual(all.items, [{ task_id: 1, task_code: "T1", title: "Nhiệm vụ" }]);
  assert.equal(all.truncated, true);
  for (const result of [
    await quickAsk(context("OWN"), "Việc nào quá hạn?"),
    await quickAsk(context(), "Việc nào của tôi quá hạn?"),
  ]) {
    assert.equal(result.scope, "OWN");
    assert.equal(result.status, "EMPTY");
  }
});

test("groups authorized task status counts and retains total across the bound", async () => {
  mockQueries((sql, values) => {
    assert.equal(values.field_limit, 20);
    assert.equal(values.only_mine, true);
    assert.match(sql, /fn_visible_tasks[\s\S]+is_mine = 1[\s\S]+GROUP BY field_id, field_name/);
    return [{ field_id: 2, field_name: "Y tế", task_count: 3, new_count: 2,
      in_progress_count: 0, done_count: 1, cancelled_count: 0, total_count: 25, field_count: 21 }];
  });
  const result = await quickAsk(context("OWN"), "Tiến độ theo lĩnh vực?");
  assert.equal(result.count, 25);
  assert.equal(result.items[0].done_count, 1);
  assert.equal(result.items[0].total_count, undefined);
  assert.equal(result.truncated, true);
});

test("reuses pending approval SQL and excludes classified or ineligible rows before counting", async () => {
  const fixtures = [
    { visible: true, direct: true }, { visible: true, canSign: true },
    { visible: false, direct: true }, { visible: false, canSign: true },
    { visible: true, canSign: false }, { visible: true, direct: true, ownSubmission: true },
  ];
  mockQueries((sql, values) => {
    if (sql.includes("fn_has_permission")) return [{ allowed: 1 }];
    if (!sql.includes("FROM dbo.approval_requests")) return [];
    assert.match(sql, /dbo\.fn_visible_documents\(@user_id, @role_id\)/);
    assert.match(sql, /dl\.from_user_id = a\.approver_id AND dl\.can_sign = 1/);
    assert.match(sql, /vd\.document_id IS NOT NULL/);
    assert.match(sql, /@only_assigned = 0 OR a\.approver_id = @user_id/);
    assert.match(sql, /a\.submitted_by <> @user_id AND d\.created_by <> @user_id/);
    const visible = fixtures.filter((row) => row.visible && !row.ownSubmission &&
      (row.direct || (!values.only_assigned && row.canSign)));
    if (values.status_filter) return visible.map((row, index) => ({
      approval_id: index + 1, document_id: index + 1, status: "PENDING",
      summary: "Hồ sơ được phép xem", total_rows: visible.length,
    }));
    return [{ pending: visible.length }];
  });
  const result = await quickAsk(context(), "Hồ sơ nào chờ ký?");
  assert.equal(result.count, 2);
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].summary, "Hồ sơ được phép xem");
  assert.equal((await quickAsk(context("OWN"), "Hồ sơ nào chờ ký?")).count, 1);
});

test("rejects invalid input and propagates a query failure instead of returning empty", async () => {
  const failure = new Error("query failed");
  mockQueries(() => { throw failure; });
  for (const input of [null, {}, " ", "a".repeat(201)]) {
    await assert.rejects(quickAsk(context(), input), { status: 400 });
  }
  await assert.rejects(quickAsk(context(), "Việc nào quá hạn?"), failure);
});
