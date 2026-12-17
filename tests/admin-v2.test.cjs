const { test } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../measure_admin/v2/model.js');

test('A01–03: permanent identity, order snapshots and cross-company numbers', () => {
  const db = M.seed(),
    [winter, summer] = db.orders,
    [c, other] = db.clients,
    [p] = db.staff;
  const links = M.members(db, p);
  assert.equal(links.length, 2);
  assert.notEqual(winter.people[0].id, summer.people[0].id);
  assert.equal(M.attach(winter, p), false);
  assert.equal(M.classify(db, c, winter, p).status, '重複');
  assert.equal(M.classify(db, c, winter, { ...p, name: '其他' }).status, '衝突');
  assert.equal(M.classify(db, c, winter, { ...p, no: '' }).status, '失敗');
  assert.equal(M.classify(db, c, winter, p, [p, { ...p }]).status, '衝突');
  assert.equal(M.classify(db, c, winter, { ...p, no: '1' }).status, '新增');
  const q = db.staff.find((x) => x.client === other.id && x.no === p.no);
  assert.notEqual(p.id, q.id);
  assert.equal(M.attach(winter, q), false);
  const original = p.unit;
  M.transfer(c, p, c.org[1], 'admin');
  assert.notEqual(p.unit, original);
  for (const { member } of links) {
    assert.equal(member.unit, original);
    assert.equal(member.delivery, original);
    assert.equal(member.person, p.id);
  }
  assert.equal(M.classify(db, c, winter, { ...p, unit: original }).status, '衝突');
  const draft = { client: c.id, people: [] };
  const n = db.staff.length;
  M.enroll(db, c, draft, { no: p.no, name: p.name, gender: p.gender, unit: p.unit });
  assert.equal(db.staff.length, n);
  assert.equal(draft.people[0].unit, p.unit);
});

test('A04–06: repeat, replace and reject selections without changing other orders', () => {
  const db = M.seed(),
    [o, s] = db.orders,
    [p] = db.staff,
    m = o.people[0],
    original = M.clone(s);
  const ids = m.lines.map((l) => l.id);
  assert.equal(M.count(m.lines), 8);
  assert.deepEqual(
    m.lines.map((l) => l.qty),
    [1, 2, 3, 1, 1],
  );
  assert.equal(M.select(o, m, p, m.choices), false);
  assert.deepEqual(
    m.lines.map((l) => l.id),
    ids,
  );
  const changes = M.clone(m.choices),
    shirt = changes[m.lines[2].source];
  o.quantity_rules = [
    { gender: p.gender, garment_ids: [m.lines[2].source, m.lines[3].source], operator: 'lte', quantity: 4 },
  ];
  shirt.qty = 4;
  assert.throws(() => M.select(o, m, p, changes), /長袖襯衫/);
  assert.equal(M.count(m.lines), 8);
  shirt.qty = 2;
  M.select(o, m, p, changes);
  assert.equal(M.count(m.lines), 7);
  assert.equal(m.history.length, 1);
  assert.ok(m.history[0].lines.every((l) => !l.active));
  M.advance(m, 2, '2026-12-21T09:00');
  assert.deepEqual(s, original);
  assert.throws(() => M.select(o, m, db.staff[1], changes));
});

test('A05: catalog and order SKU snapshots remain independent', () => {
  const db = M.seed(),
    [o, s] = db.orders;
  const part = o.garments[0].product,
    item = db.goods[0];
  assert.equal(part.good, s.garments[0].product.good);
  item.skus.push({ ...item.skus[0], id: 'new', fabric: 'different' });
  item.active = false;
  assert.equal(part.skus.length, 1);
  assert.equal(o.people[0].lines[0].sku.id, part.skus[0].id);
  assert.equal(part.active, true);
});

test('A06: overlapping contract limits never bundle or duplicate single garments', () => {
  const db = M.seed(),
    p = db.staff[0];
  const row = {
    id: 'test',
    order_id: 'D1',
    client_id: p.client,
    company_name: '制服',
    garments: ['半裙', '上衣', '西褲'].map((name, i) => ({ id: 'g' + i, gender: '女', name, default_quantity: 1 })),
    quantity_rules: [
      { gender: '女', garment_ids: ['g0', 'g1'], operator: 'lte', quantity: 3 },
      { gender: '女', garment_ids: ['g1', 'g2'], operator: 'eq', quantity: 4 },
      { gender: '男', garment_ids: ['other'], operator: 'eq', quantity: 8 },
    ],
  };
  const catalog = row.garments.map((g, i) => ({
    ...g,
    id: 'p' + i,
    skus: [{ id: 's' + i }],
    patterns: [{ id: 'a' + i, name: '版' + i }],
    fields: [{ id: 'length', name: '長度', type: 'number', defaults: { ['a' + i]: 60 + i } }],
  }));
  const store = { orders: [row], archiveOrdersLinked: true };
  M.linkOrders(db, store, catalog);
  const o = db.orders[0];
  M.attach(o, p);
  const m = o.people[0];
  const choices = (skirt, top, pants) =>
    Object.fromEntries([skirt, top, pants].map((qty, i) => ['g' + i, { qty, skus: ['s' + i] }]));
  assert.throws(() => M.select(o, m, p, choices(2, 2, 2)), /半裙.*上衣/);
  assert.throws(() => M.select(o, m, p, choices(1, 2, 1)), /上衣.*西褲/);
  assert.throws(() => M.select(o, m, p, { ...choices(1, 2, 2), g1: { qty: 2, skus: ['wrong'] } }), /規格/);
  assert.equal(m.lines.length, 0);
  M.select(o, m, p, choices(1, 2, 2));
  assert.deepEqual(
    m.lines.map((l) => [l.name, l.qty]),
    [
      ['半裙', 1],
      ['上衣', 2],
      ['西褲', 2],
    ],
  );
  const selected = { p0: 'a0', p1: 'a1', p2: 'a2' };
  const fields = M.fields(o, m, selected);
  const vals = Object.fromEntries(fields.map((f, i) => [f.key, i]));
  M.measure(o, m, vals, null, '師傅', '2026-12-16', selected);
  assert.deepEqual(
    m.lines.map((l) => l.pattern),
    ['版0', '版1', '版2'],
  );
  assert.deepEqual(
    m.versions[0].data.map((f) => f.final),
    [60, 62, 64],
  );
  row.order_id = 'D2';
  M.linkOrders(db, store, catalog);
  assert.equal(db.orders[0].number, 'D2');
  assert.equal(db.orders[0].people[0].versions.length, 1);
});

test('linking orders keeps existing records intact, imports once and respects deletion', () => {
  const db = M.seed();
  const existing = {
    id: 'O001',
    order_id: db.orders[0].id,
    company_name: '舊單',
    garments: [],
    after_sale_products: [{ garment_id: 'g', limit: 2 }],
  };
  const store = { orders: [M.clone(existing)] };
  M.linkOrders(db, store, db.goods);
  assert.deepEqual(store.orders[0], existing);
  assert.equal(new Set(store.orders.map((o) => o.order_id)).size, 7);
  assert.equal(db.orders[0].people.length, 24);
  store.orders.splice(1, 1);
  M.linkOrders(db, store, db.goods);
  assert.equal(store.orders.length, 6);
  assert.equal(db.orders.length, 5);
});

test('A07–08: production snapshot, compatible fields and copy provenance', () => {
  const db = M.seed(),
    [o, s] = db.orders,
    m = o.people[0],
    source = s.people[0].versions[0];
  const original = M.clone(source);
  assert.throws(() => M.measure(o, m, {}, source, 'A'), /補錄/);
  const vals = Object.fromEntries(source.data.map((f) => [f.key, f.value]));
  assert.throws(() => M.measure(o, m, vals, s.people[1].versions[0], 'A'));
  const copy = M.measure(o, m, vals, source, 'A');
  assert.equal(copy.source, source.id);
  assert.equal(copy.data[0].final, 61);
  assert.notEqual(copy.id, source.id);
  const changed = M.measure(o, m, { ...vals, [copy.data[0].key]: 2 }, copy, 'B');
  assert.equal(changed.no, 2);
  assert.equal(changed.data[0].final, 62);
  M.advance(m, 4, '2027-01-15');
  changed.data[0].final = 70;
  assert.equal(m.production.version.data[0].final, 62);
  assert.throws(() => M.select(o, m, db.staff[0], m.choices));
  assert.throws(() => M.measure(o, m, vals, copy, 'B'));
  assert.deepEqual(source, original);
  M.advance(m, 5);
  M.advance(m, 6);
  assert.equal(M.stages[m.stage], '已交付');
});

test('product configuration keeps each pattern baseline, common options and custom field validation', () => {
  const part = {
    good: 'shirt',
    name: '襯衫',
    mode: '定製',
    patterns: [
      { id: 'a', name: '40' },
      { id: 'b', name: '42' },
    ],
    fields: [
      {
        id: 'collar',
        name: '領圍',
        type: 'number',
        defaults: { a: '40', b: '42' },
        min: '35',
        max: '44',
        required: true,
      },
      { id: 'note', name: '備註', type: 'text', defaults: { a: '加長' }, required: false },
      { id: 'cuff', name: '袖口', type: 'select', options: '直角,圓角', required: true },
      { id: 'shape', name: '特體', type: 'multiselect', options: '平肩,挺胸,溜肩', required: true },
    ],
  };
  const member = { person: 'E', choices: { r: { qty: 1 } }, lines: [{ product: 'shirt' }], stage: 1, versions: [] };
  const order = { id: 'o', garments: [{ id: 'r', product: part }], people: [member] };
  const fs = M.fields(order, member, { shirt: 'a' });
  assert.equal(fs[0].base, 40);
  assert.equal(fs[1].initial, '加長');
  const values = Object.fromEntries(fs.map((f, i) => [f.key, ['1', '加長', '圓角', '平肩,挺胸'][i]]));
  const record = (pattern, overrides = {}) =>
    M.measure(order, member, { ...values, ...overrides }, null, '師傅', '2026-12-16', { shirt: pattern });
  assert.throws(() => record('removed'), /版型/);
  assert.throws(() => record('a', { [fs[0].key]: '5' }), /範圍/);
  assert.throws(() => record('a', { [fs[2].key]: '' }), /補錄/);
  assert.throws(() => record('a', { [fs[3].key]: '平肩,未知' }), /選項/);
  assert.equal(member.versions.length, 0);
  const first = record('a');
  assert.deepEqual(
    first.data.map((f) => f.final),
    [41, '加長', '圓角', '平肩,挺胸'],
  );
  assert.equal(record('b').data[0].final, 43);
  assert.equal(first.patterns.shirt.name, '40');
  assert.equal(member.lines[0].pattern, '42');
});

test('former multi-item selections split once without replacing employee measurements', () => {
  const db = M.seed();
  const p = db.staff[0],
    order = db.orders[0],
    member = order.people[0];
  db.orders = [order];
  order.people = [member];
  const parts = order.garments.slice(0, 2).map((g, i) => ({ ...g.product, qty: i + 1 }));
  const choice = { qty: 1, skus: parts.map((part) => part.skus[0].id) };
  const lines = member.lines.slice(0, 2).map((l) => ({ ...l, source: 'old', label: '旧组合' }));
  order.rules = [{ id: 'old', gender: '通用', max: 1, parts }];
  delete order.garments;
  member.lines = lines;
  member.choices = { old: choice };
  member.history = [M.clone({ lines, choices: member.choices })];
  member.versions = [{ id: 'V1' }];
  const store = { orders: [] };
  M.linkOrders(db, store, db.goods);
  assert.equal(store.orders[0].garments.length, 4);
  assert.equal(order.archivedRules[0].id, 'old');
  assert.deepEqual(order.quantity_rules, []);
  assert.deepEqual(
    member.lines.map((l) => l.label),
    ['西裝外套', '西褲'],
  );
  assert.deepEqual(member.history[0].choices, member.choices);
  assert.equal(M.select(order, member, p, member.choices), false);
  assert.deepEqual(member.versions, [{ id: 'V1' }]);
  assert.deepEqual(
    M.measurementParts(order, member).map((a) => a.name),
    ['西裝外套', '西褲'],
  );
});

test('customer profiles keep legacy IDs and only accept existing category pairs and fixed regions', () => {
  const db = M.seed();
  const legacy = { id: 'CUSTOM', name: '原客戶', active: false, org: [] };
  db.clients.push(legacy);
  M.prepareClients(db);
  assert.equal(legacy.code, 'CUSTOM');
  const values = {
    name: '教業中學',
    code: ' School_1 ',
    region: '澳門',
    category: '學校',
    subcategory: '教業中學',
    remark: '冬季校服',
  };
  const c = M.editClient(db, null, values, []);
  assert.equal(c.code, 'School_1');
  assert.equal(c.remark, values.remark);
  assert.notEqual(c.id, c.code);
  assert.throws(() => M.editClient(db, null, { ...values, code: 'school_1' }, []), /代號已存在/);
  const beforeId = legacy.id;
  assert.deepEqual(M.regions, ['澳門', '香港', '內地', '台灣', '海外']);
  const draft = { ...values, code: 'CUSTOM2', category: '社團', subcategory: '校友會', region: '海外' };
  assert.throws(() => M.editClient(db, legacy, { ...values, code: 'CUSTOM2', region: '新加坡' }, []), /地區/);
  assert.throws(() => M.editClient(db, legacy, draft, []), /分類/);
  assert.throws(() => M.editClient(db, legacy, { ...draft, category: '學校', subcategory: '中國銀行' }, []), /分類/);
  assert.equal(
    db.clientCategories.some((pair) => pair.category === '社團'),
    false,
  );
  M.editCategories(db, [
    ...db.clientCategories.map((pair, origin) => ({ ...pair, origin })),
    { category: '社團', subcategory: '校友會' },
  ]);
  M.editClient(db, legacy, draft, []);
  M.prepareClients(db);
  assert.equal(legacy.id, beforeId);
  assert.equal(legacy.active, false);
  assert.equal(legacy.region, '海外');
  assert.equal(db.clientCategories.filter((p) => p.subcategory === '校友會').length, 1);
});

test('renaming either category level updates linked clients without changing unrelated records', () => {
  const db = M.seed();
  const draft = db.clientCategories.map((pair, origin) => ({ ...pair, origin }));
  const old = M.clone(db.clients);
  const bank = draft.find((row) => row.subcategory === '中國銀行');
  assert.throws(
    () =>
      M.editCategories(
        db,
        draft.filter((r) => r !== bank),
      ),
    /仍在使用/,
  );
  assert.throws(() => M.editCategories(db, [...draft, bank]), /重複/);
  assert.deepEqual(db.clients, old);
  for (const row of draft) if (row.category === '企業') row.category = '公司';
  bank.subcategory = '中銀';
  M.editCategories(db, draft.reverse());
  assert.equal(db.clients[0].category, '公司');
  assert.equal(db.clients[0].subcategory, '中銀');
  assert.equal(db.clients[1].category, '公司');
  assert.deepEqual(db.clients[2], old[2]);
});

test('bulk org editing is atomic and preserves order staff snapshots and transfer history', () => {
  const db = M.seed(),
    c = db.clients[0],
    p = db.staff[0];
  const original = M.clone(db);
  const rows = c.org.map((g, origin) => ({ ...g, origin }));
  const additions = M.orgRows([['单位'], ['新分行 '], [], ['西分行']]);
  assert.deepEqual(additions, [{ unit: '新分行' }, { unit: '西分行' }]);
  assert.throws(() => M.orgRows([['單位名稱'], ['新分行', '行政部']]), /第 2 行/);
  assert.throws(() => M.orgRows([['單位']]), /單位名稱/);
  assert.throws(() => M.editClient(db, c, c, [...rows, rows[1]]), /重複/);
  assert.throws(() => M.editClient(db, c, c, rows.slice(1)), /仍有員工/);
  assert.deepEqual(db, original);
  for (const r of rows) if (r.unit === p.unit) r.unit = '南灣總行';
  M.editClient(db, c, { ...c, code: 'NEW_BANK' }, [...additions, ...rows.reverse()]);
  assert.equal(c.org.length, 5);
  assert.equal(c.id, original.clients[0].id);
  assert.equal(p.unit, '南灣總行');
  assert.deepEqual(p.moves, []);
  assert.equal(db.staff[3].unit, '南灣總行');
  assert.equal(db.staff[1].unit, original.staff[1].unit);
  assert.deepEqual(db.orders, original.orders);
  assert.equal(M.members(db, p).length, 2);
  assert.equal(M.classify(db, c, null, { ...p, no: 'NEW', ...additions[0] }).status, '新增');
});

test('old branch departments collapse to one unit without rewriting signed order snapshots', () => {
  const db = M.seed(),
    c = db.clients[0],
    p = db.staff[0],
    order = db.orders[0];
  c.org = [
    { unit: '南灣分行', dept: '行政部' },
    { unit: '南灣分行', dept: '營運部' },
    { unit: '北區分行', dept: '行政部' },
    { unit: '氹仔分行', dept: '行政部' },
  ];
  c.region = '澳门';
  p.dept = '行政部';
  order.people[0].dept = '行政部';
  const snapshots = M.clone(db.orders);
  M.prepareClients(db);
  M.prepareClients(db);
  assert.deepEqual(c.org, [{ unit: '南灣分行' }, { unit: '北區分行' }, { unit: '氹仔分行' }]);
  assert.equal(c.region, '澳門');
  assert.equal(c.previousOrg.length, 4);
  assert.equal(M.classify(db, c, order, { name: p.name, gender: p.gender, no: p.no, unit: p.unit }).status, '重複');
  assert.throws(() => M.transfer(c, p, c.org[0], 'admin'), /不同單位/);
  M.transfer(c, p, c.org[1], 'admin');
  assert.equal(p.unit, '北區分行');
  assert.deepEqual(db.orders, snapshots);
});

test('maintainers are assigned by stable account id per company, never by name or category', () => {
  const db = M.seed();
  const [bank, group, school] = db.clients;
  delete school.maintainerIds;
  bank.maintainerIds = ['A', 'B'];
  group.maintainerIds = ['B'];
  M.prepareClients(db);
  assert.deepEqual(school.maintainerIds, []);
  const accounts = ['A', 'B', 'C'].map((id) => ({ id, name: '同名', status: 'enabled' }));
  const scope = (id) => [...M.clientScope(db.clients, { id, role: 'subaccount' }, accounts)];
  assert.equal(M.clientScope(db.clients, { role: 'owner' }, accounts), null);
  assert.deepEqual(scope('A'), [bank.id]);
  assert.deepEqual(scope('B'), [bank.id, group.id]);
  assert.deepEqual(scope('C'), []);
  M.editClient(
    db,
    bank,
    { ...bank, code: 'NEW', maintainerIds: ['C'] },
    bank.org.map((row, origin) => ({ ...row, origin })),
  );
  assert.deepEqual(scope('A'), [bank.id]);
  assert.deepEqual(scope('C'), []);
  bank.maintainerIds = ['B'];
  assert.deepEqual(scope('A'), []);
  accounts[1].status = 'disabled';
  assert.deepEqual(scope('B'), []);
  accounts.splice(1, 1);
  assert.deepEqual(scope('B'), []);
});

test('shared admin data follows order ownership even for identical employee numbers and unlinked orders', () => {
  const orders = [{ order_id: '1', client_id: 'B' }, { order_id: '2', client_id: 'A' }, { order_id: '3' }];
  const employees = orders.map(({ order_id }) => ({ id: 'E' + order_id, order_id, employee_id: '001' }));
  const store = {
    orders,
    employees,
    measurements: employees.map((employee) => ({ measurement_id: 'M' + employee.id, employee })),
    appointmentSlots: orders.map(({ order_id }) => ({ id: 'S' + order_id, order_id })),
    appointments: [{ slot_id: 'S1' }, { slot_id: 'S2' }, { slot_id: 'S2', order_id: '1' }],
    afterSales: employees.map((e) => ({ ...e })),
    alterationTasks: employees.map((e) => ({ ...e })),
  };
  const { view, complete } = M.businessView(store, new Set(['A']));
  for (const key of ['orders', 'employees', 'afterSales', 'alterationTasks', 'appointmentSlots']) {
    assert.deepEqual(
      view[key].map((row) => row.order_id),
      ['2'],
    );
  }
  assert.deepEqual(
    view.measurements.map((row) => row.measurement_id),
    ['ME2'],
  );
  assert.deepEqual(view.appointments, [{ slot_id: 'S2' }]);
  const before = M.clone(store);
  view.measurements[0].followup_note = 'done';
  view.appointmentSlots.splice(0, 1);
  view.alterationTasks.unshift({ id: 'new', order_id: '2' });
  const saved = complete();
  before.measurements[1].followup_note = 'done';
  before.appointmentSlots.splice(1, 1);
  before.alterationTasks.unshift({ id: 'new', order_id: '2' });
  assert.deepEqual(saved, before);
  const empty = M.businessView(saved, new Set());
  for (const key of Object.keys(store)) assert.deepEqual(empty.view[key], []);
  assert.deepEqual(empty.complete(), saved);
});

test('ambiguous legacy order numbers do not expose employees or measurements', () => {
  const employee = { order_id: 'DUP', employee_id: '001' };
  const { view } = M.businessView(
    {
      orders: [
        { order_id: 'DUP', client_id: 'A' },
        { order_id: 'DUP', client_id: 'B' },
      ],
      employees: [employee],
      measurements: [{ employee }],
    },
    new Set(['A']),
  );
  assert.deepEqual(view.orders, [{ order_id: 'DUP', client_id: 'A' }]);
  assert.deepEqual(view.employees, []);
  assert.deepEqual(view.measurements, []);
});
