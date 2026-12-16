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
  M.transfer(c, p, c.org[3], 'admin');
  assert.notEqual(p.unit, original);
  for (const { member } of links) {
    assert.equal(member.unit, original);
    assert.equal(member.delivery, original);
    assert.equal(member.person, p.id);
  }
  assert.equal(M.classify(db, c, winter, { ...p, unit: original }).status, '衝突');
  const draft = { client: c.id, people: [] };
  const n = db.staff.length;
  M.enroll(db, c, draft, { no: p.no, name: p.name, gender: p.gender, unit: p.unit, dept: p.dept });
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
    shirt = changes[o.rules[1].id];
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
  const part = o.rules[0].parts[0],
    item = db.goods[0];
  assert.equal(part.good, s.rules[0].parts[0].good);
  item.skus.push({ ...item.skus[0], id: 'new', fabric: 'different' });
  item.active = false;
  assert.equal(part.skus.length, 1);
  assert.equal(o.people[0].lines[0].sku.id, part.skus[0].id);
  assert.throws(() => M.checkConfig(db, o), /商品狀態/);
});

test('A06: mutually exclusive group and required specification checks', () => {
  const db = M.seed(),
    [o] = db.orders,
    [p] = db.staff,
    m = o.people[0];
  const rules = o.rules.slice(1, 3);
  for (const r of rules) Object.assign(r, { min: 0, group: '任選', floor: 1, limit: 1 });
  M.checkConfig(db, o);
  const choices = M.clone(m.choices);
  assert.throws(() => M.select(o, m, p, choices), /任選/);
  choices[rules[0].id].qty = 0;
  choices[rules[1].id].skus = ['unknown'];
  assert.throws(() => M.select(o, m, p, choices), /規格/);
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
  const order = { id: 'o', rules: [{ id: 'r', parts: [part] }], people: [member] };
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
