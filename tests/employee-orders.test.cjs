const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const M = require('../measure_admin/v2/model.js');
const { resolve, summary, afterSaleEmployee } = require('../client/employee-orders.js');

const context = { localStorage: { getItem: () => null, setItem() {} } };
context.window = context;
vm.runInNewContext(fs.readFileSync(require.resolve('../shared/workflow.js'), 'utf8'), context);
const workflow = context.MeasureWorkflow;

function setup() {
  const db = M.seed();
  const store = workflow.seedStore();
  M.linkOrders(db, store, []);
  return { db, store };
}

test('one company identity lists only its own linked orders and preserves leading zeroes', () => {
  const { db, store } = setup();
  const bank = resolve(db, store, 'BOC', '0001');
  const group = resolve(db, store, 'MC', '0001');
  assert.notEqual(bank.person.id, group.person.id);
  assert.deepEqual([...bank.links.map(l => l.order.order_id)], ['boc_macau_aw', 'boc_macau']);
  assert.deepEqual([...group.links.map(l => l.order.order_id)], ['mc_staff_26', 'mc_summer_26']);
  assert.equal(resolve(db, store, 'BOC', '1'), null);
  assert.equal(resolve(db, store, 'BOC', 'EMP001'), null);
  assert.equal(resolve(db, store, 'MC', 'EMP001').links[0].order.order_id, 'ORDER001');
  db.clients[0].active = false;
  assert.equal(resolve(db, store, 'BOC', '0001'), null);
});

test('a new profile cannot self-assign orders, a withdrawn membership cannot be restored by a saved H5 row', () => {
  const { db, store } = setup();
  const person = M.enroll(db, db.clients[0], null, { no: '0091', name: '李美麗', unit: '南灣分行', gender: '女' });
  const visible = () => resolve(db, store, 'BOC', person.no).links;
  assert.equal(visible().length, 0);
  const winter = db.orders.find(o => o.number === 'boc_macau_aw');
  M.attach(winter, person);
  const link = visible()[0];
  store.employees.push(link.employee);
  assert.equal(visible()[0].key, link.key);
  winter.people.pop();
  assert.equal(visible().length, 0);
});

test('legacy order memberships require the same company and an unambiguous employee and order number', () => {
  const { db, store } = setup();
  const row = store.employees[0];
  store.orders.push({ id: 'O2', order_id: 'TWO', client_id: 'MC' }, { id: 'O3', order_id: 'THREE', client_id: 'BOC' });
  store.employees.push({ ...row, id: 'B', order_id: 'TWO' }, { ...row, id: 'C', order_id: 'THREE' });
  const visible = () => resolve(db, store, 'MC', 'EMP001');
  assert.equal(visible().links.length, 2);
  store.orders.push({ order_id: 'TWO', client_id: 'BOC' });
  assert.equal(visible().links.length, 1);
  store.orders.pop();
  store.employees.find(e => e.id === 'B').name = '不同員工';
  assert.equal(visible(), null);
});

test('archived confirmations use their own garment quantities, stage and appointment', () => {
  const { db, store } = setup();
  const [winter, summer] = resolve(db, store, 'BOC', '0017').links;
  assert.equal(summary(winter, store, workflow).confirmed, false);
  assert.equal(summary(summer, store, workflow).closed, true);
  assert.equal(summary(summer, store, workflow).stage, 6);
  assert.equal(afterSaleEmployee(summer).signature_confirmation.selectedSkuList.length, summer.member.lines.length);
  const [other] = resolve(db, store, 'BOC', '0001').links;
  store.appointments.push({ employee_id: '0001', order_id: other.order.order_id, status: 'booked' });
  assert.equal(summary(other, store, workflow).stage, 2);
  assert.equal(summary(winter, store, workflow).stage, 0);
});

test('confirmation and booking changes under the same employee number stay with one order', () => {
  const { db, store } = setup();
  const [a, b] = resolve(db, store, 'BOC', '0017').links;
  const before = summary(b, store, workflow);
  a.employee.verification_status = 'verified';
  a.employee.signature_confirmation = { selectedSkuList: [{ skuId: 'shirt', quantity: 2 }] };
  store.employees.push(a.employee);
  store.appointments.push({ employee_id: '0017', order_id: a.order.order_id, status: 'booked' });
  const [winter, summer] = resolve(db, store, 'BOC', '0017').links;
  assert.equal(summary(winter, store, workflow).stage, 2);
  assert.deepEqual(summary(summer, store, workflow), before);
  store.appointments.at(-1).status = 'cancelled';
  assert.equal(summary(winter, store, workflow).stage, 1);
});

test('after-sale summary lists only the current employee’s participating orders, newest first', () => {
  const { db, store } = setup();
  const account = resolve(db, store, 'BOC', '0001');
  const [winter, summer] = account.links.map(link => link.order);
  store.afterSales = [
    { id: 'summer', order_id: summer.order_id, employee_id: '0001', created_at: '2025-06-05' },
    { id: 'other employee', order_id: winter.order_id, employee_id: '0002', created_at: '2026-01-01' },
    { id: 'other company', order_id: 'mc_staff_26', employee_id: '0001', created_at: '2025-12-01' },
    { id: 'winter', order_id: winter.order_id, employee_id: '0001', created_at: '2025-11-05' },
  ];
  const summary = require('../client/employee-orders.js').afterSales;
  assert.deepEqual(summary(account, store).map(row => row.id), ['winter', 'summer']);
  assert.equal(summary(account, store)[0].orderName, winter.company_name);
  assert.deepEqual(summary(account, store, summer.order_id).map(row => row.id), ['summer']);
  assert.deepEqual(summary(account, store, 'mc_staff_26'), []);
  assert.deepEqual(summary(null, store), []);
  account.links.shift();
  assert.deepEqual(summary(account, store).map(row => row.id), ['summer']);
});
