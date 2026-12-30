const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
function fixture() {
  const db = new Map();
  const ctx = {
    crypto: require("node:crypto").webcrypto,
    localStorage: { getItem: (k) => db.get(k), setItem: (k, v) => db.set(k, v) },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const file of ["workflow", "printing"])
    vm.runInContext(fs.readFileSync(require.resolve("../shared/" + file + ".js"), "utf8"), ctx);
  const { MeasureWorkflow: w, MCPrint: p } = ctx,
    store = w.read(),
    person = store.employees[0];
  store.orders[0].after_sale_products = [{ garment_id: "G004", limit: 1 }];
  store.afterSales = [];
  const pieces = ["-1 cm", "-3 cm"].map((value) => [{ part: "裙長", value }]);
  const selected = [{ garment_id: "G004", quantity: 2, demand: pieces.map(p.describe).join("；"), pieces }];
  const create = (device = "DEMO-02") =>
    p.create(store, person, selected, "", { id: "T001", username: "tailor-demo" }, device);
  return { w, p, store, person, create, db, selected };
}
test("on-site receipt shares quotas, creates one task per piece and preserves individual changes", () => {
  const { w, store, person, create } = fixture();
  const { record, tasks } = create();
  assert.equal(w.receivedQuantity(record, record.items[0]), 2);
  assert.equal(tasks.length, 2);
  assert.equal(new Set(tasks.map((t) => t.items[0].barcode)).size, 2);
  tasks.forEach((t, i) => {
    assert.equal(t.source_after_sale_id, record.id);
    assert.equal(t.source_after_sale_item_key, "G004-0-" + (i + 1));
    assert.equal(t.items[0].alteration, i ? "裙長 -3 cm" : "裙長 -1 cm");
    assert.equal(t.printAttempts[0].printerId, "DEMO-02");
  });
  assert.equal(w.afterSaleGarments(store, person).length, 0);
  assert.throws(() => create());
  assert.equal(store.afterSales.length, 1);
});
test("offline printer, single retry, same barcode and no additional task", () => {
  const { store, p, db, create } = fixture();
  const devices = p.devices();
  devices[1].online = false;
  db.set(p.deviceKey, JSON.stringify(devices));
  const { tasks } = create(),
    count = store.alterationTasks.length;
  assert.equal(tasks[0].printAttempts[0].status, "pending");
  assert.ok(p.send([tasks[0]], "DEMO-01"));
  assert.equal(tasks[0].printAttempts[1].barcode, tasks[0].printAttempts[0].barcode);
  assert.equal(tasks[1].printAttempts.length, 1);
  assert.equal(store.alterationTasks.length, count);
  assert.equal(store.afterSales.length, 1);
});
test("invalid piece details leave no receipt or tasks", () => {
  const { store, selected, create } = fixture(),
    before = JSON.stringify(store);
  selected[0].pieces.pop();
  assert.throws(() => create());
  assert.equal(JSON.stringify(store), before);
});

test("employee lookup includes unprinted submissions and isolates the employee and order", () => {
  const { p, store, person, create } = fixture();
  const { record, tasks } = create();
  const submission = { ...record, id: "SUBMIT", source: "employee", status: "提交售後", created_at: "2026-01-01" };
  store.afterSales.push(
    submission,
    { ...submission, id: "B", order_id: "OTHER" },
    { ...submission, id: "C", employee_id: "OTHER" },
  );
  store.alterationTasks.push({ ...tasks[0], employee_id: "OTHER" }, { ...tasks[1], order_id: "OTHER" });
  const sales = p.salesFor(store, person);
  assert.equal(sales.length, 2);
  assert.equal(sales.find((s) => s.record === submission).tasks.length, 0);
  assert.equal(sales.find((s) => s.record === record).tasks.length, 2);
});

test("another tailor can reprint a store-created label with no prior print log, using the original barcode", () => {
  const { p, store, person, create } = fixture();
  const { record, tasks } = create();
  record.source = "admin";
  const original = tasks[1];
  original.created_by = "store";
  delete original.printAttempts;
  delete original.items[0].unit;
  delete original.items[0].total;
  assert.equal(p.piecePosition(original, record).unit, 2);
  assert.equal(p.piecePosition(original, record).total, 2);
  const ref = { saleId: record.id, taskId: original.id, barcode: original.items[0].barcode };
  const before = JSON.stringify(store);
  const operator = { username: "other-tailor", id: "T002" };
  for (const different of [
    { ...person, order_id: "OTHER" },
    { ...person, employee_id: "OTHER" },
  ])
    assert.throws(() => p.reprint(store, different, ref, "DEMO-02", operator));
  for (const invalid of [
    { ...ref, barcode: "stale" },
    { ...ref, saleId: "wrong" },
    { ...ref, taskId: "missing" },
  ])
    assert.throws(() => p.reprint(store, person, invalid, "DEMO-02", operator));
  assert.throws(() => p.reprint(store, person, ref, "MISSING", operator));
  assert.equal(JSON.stringify(store), before);
  const result = p.reprint(store, person, ref, "DEMO-01", operator);
  assert.equal(result, original);
  assert.equal(result.printAttempts.length, 1);
  const [attempt] = result.printAttempts;
  assert.equal(attempt.operator, "other-tailor");
  assert.equal(attempt.printerId, "DEMO-01");
  assert.equal(attempt.barcode, ref.barcode);
  delete result.printAttempts;
  assert.equal(JSON.stringify(store), before);
});
