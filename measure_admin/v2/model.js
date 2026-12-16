// V2 demo records are intentionally separate from the three legacy clients.
const OrderModel = (() => {
  const key = 'mc-measure-orders-v2';
  const stages = ['待確認', '服裝確認', '預約量身', '完成量身', '已下單到工廠', '工廠交付，待派送', '已交付'];
  const id = (prefix) =>
    prefix +
    '-' +
    Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36))
      .join('')
      .toUpperCase();
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const today = () => new Date().toLocaleDateString('sv-SE');
  const count = (list) => list.reduce((n, l) => n + l.qty, 0);
  const eligible = (gender, p) => gender === '通用' || gender === p.gender;
  const members = (db, p) =>
    db.orders.flatMap((order) => order.people.filter((m) => m.person === p.id).map((member) => ({ order, member })));
  const inOrg = (client, v) => client.org.some((r) => r.unit === v.unit && r.dept === v.dept);
  function classify(db, client, order, input, batch = [input]) {
    const old = db.staff.find((p) => p.client === client.id && p.no === input.no);
    const result = (status, reason = '') => ({ status, reason, old });
    if (!input.no || !input.name || !input.unit || !input.dept || !['男', '女'].includes(input.gender))
      return result('失敗', '請填齊資料，性別須為男或女');
    if (batch.some((p) => p !== input && p.no === input.no)) return result('衝突', '同批工號重複');
    if (old && (old.name !== input.name || old.gender !== input.gender)) return result('衝突', '同號身份不符，請核實');
    if (old && (old.unit !== input.unit || old.dept !== input.dept))
      return result('衝突', '組織不符，請先在員工檔案確認調動');
    if (!inOrg(client, input)) return result('失敗', '客戶未設定此單位及部門');
    if (!old) return result('新增');
    return !order || order.people.some((m) => m.person === old.id) ? result('重複', '已存在') : result('複用');
  }
  function attach(order, p) {
    if (order.client !== p.client || order.people.some((m) => m.person === p.id)) return false;
    order.people.push({
      id: id('OE'),
      person: p.id,
      name: p.name,
      unit: p.unit,
      dept: p.dept,
      delivery: p.unit,
      stage: 0,
      lines: [],
      choices: {},
      versions: [],
      history: [],
    });
    return true;
  }
  function enroll(db, client, order, input) {
    const { old, status } = classify(db, client, order, input);
    if (!client.active || !['新增', '複用'].includes(status)) throw Error('不可加入 · ' + status);
    const p = old || { ...input, client: client.id, id: id('EMP'), moves: [] };
    if (!old) db.staff.push(p);
    if (order) attach(order, p);
    return p;
  }
  function transfer(client, p, target, operator) {
    if (p.client !== client.id || !inOrg(client, target)) throw Error('未找到所選組織');
    if (p.unit === target.unit && p.dept === target.dept) throw Error('請選擇不同單位或部門');
    p.moves.push({ unit: p.unit, dept: p.dept, toUnit: target.unit, toDept: target.dept, date: today(), operator });
    p.unit = target.unit;
    p.dept = target.dept;
  }
  function checkConfig(db, order) {
    if (!order.people.length) throw Error('請先加入員工');
    if (!order.rules.length) throw Error('請先配置商品與選擇規則');
    for (const rule of order.rules) {
      if (!rule.parts.length || rule.min > rule.max || rule.min < 0 || rule.max < 1)
        throw Error(rule.name + ' · 請檢查數量限制');
      for (const part of rule.parts) {
        const item = db.goods.find((g) => g.id === part.good);
        if (!item?.active || !part.skus.length || !part.skus.every((s) => item.skus.some((k) => k.id === s.id)))
          throw Error(rule.name + ' · 請檢查商品狀態及 SKU');
        if (item.gender !== '通用' && rule.gender !== item.gender) throw Error(item.name + ' · 請調整適用對象');
      }
    }
    for (const gender of new Set(order.people.map((m) => db.staff.find((p) => p.id === m.person).gender))) {
      checkAudience(order, gender);
    }
  }
  function checkAudience(order, gender) {
    const rules = order.rules.filter((r) => eligible(r.gender, { gender }));
    if (!rules.length) throw Error(gender + ' · 尚無適用商品');
    for (const group of new Set(rules.map((r) => r.group).filter(Boolean))) {
      const set = rules.filter((r) => r.group === group);
      if (
        set.some((r) => r.limit !== set[0].limit || r.floor !== set[0].floor) ||
        set.reduce((n, r) => n + r.min, 0) > set[0].limit ||
        set.reduce((n, r) => n + r.max, 0) < set[0].floor
      )
        throw Error(group + ' · 組內限制不一致或無法滿足');
    }
  }
  function select(order, m, p, choices) {
    if (
      order.state !== '辦理中' ||
      m.stage >= 4 ||
      !order.people.includes(m) ||
      m.person !== p.id ||
      p.client !== order.client
    )
      throw Error('請核對訂單、員工及辦理狀態');
    const lines = [],
      groups = new Map(),
      next = {};
    for (const r of order.rules) {
      const choice = choices[r.id] || { qty: 0, skus: [] };
      if (!eligible(r.gender, p)) {
        if (choice.qty) throw Error(r.name + ' · 不適用');
        continue;
      }
      const qty = choice.qty;
      if (!Number.isInteger(qty) || qty < r.min || qty > r.max)
        throw Error(r.name + ' · 請選 ' + r.min + ' 至 ' + r.max + ' 份');
      if (r.group) groups.set(r.group, (groups.get(r.group) || 0) + qty);
      if (!qty) continue;
      next[r.id] = clone(choice);
      r.parts.forEach((part, i) => {
        const sku = part.skus.find((s) => s.id === choice.skus[i]);
        if (!sku) throw Error(r.name + ' · 請選擇' + part.name + '的規格');
        if (part.mode !== '淨體')
          lines.push({
            id: id('D'),
            member: m.id,
            source: r.id,
            label: r.name,
            product: part.good,
            name: part.name,
            sku: clone(sku),
            mode: part.mode,
            qty: part.qty * qty,
            pattern: part.pattern,
            active: true,
          });
      });
    }
    for (const [group, n] of groups) {
      const r = order.rules.find((r) => r.group === group && eligible(r.gender, p));
      if (n < r.floor || n > r.limit) throw Error(group + ' · 合計須選 ' + r.floor + ' 至 ' + r.limit + ' 份');
    }
    if (!Object.keys(next).length) throw Error('請至少選擇一項');
    if (JSON.stringify(next) === JSON.stringify(m.choices)) return false;
    if (m.stage)
      m.history.push({ choices: m.choices, lines: m.lines.map((l) => ({ ...l, active: false })), version: m.version });
    delete m.draft;
    m.choices = next;
    m.lines = lines;
    m.stage = m.appointment ? 2 : 1;
    m.version = null;
    return true;
  }
  function measurementParts(order, m) {
    const result = new Map();
    for (const rule of order.rules.filter((r) => m.choices[r.id])) {
      for (const part of rule.parts) {
        if (part.fields.length || part.patterns?.length) result.set(part.good, part);
      }
    }
    return [...result.values()];
  }
  function fields(order, m, selected = {}) {
    return measurementParts(order, m).flatMap((part) => {
      const pattern = part.patterns?.find((p) => p.id === selected[part.good]);
      return part.fields.map((f) => {
        const numeric = !f.type || f.type === 'number';
        const unit = f.unit ?? (numeric ? 'cm' : '');
        const key = JSON.stringify([part.good, f.id, f.name, unit, ...(f.type ? [f.type] : [])]);
        const preset = f.type ? (f.defaults?.[pattern?.id] ?? '') : f.base;
        const body = numeric && (part.mode === '淨體' || preset === '' || preset == null);
        const base = numeric && !body ? Number(preset) : '';
        const initial = !numeric ? preset : body ? (f.body ?? '') : f.type ? '0' : '';
        return {
          ...f,
          unit,
          key,
          base,
          initial,
          body,
          product: part.good,
          garment: part.name,
          pattern: pattern?.name || part.pattern,
          patternId: pattern?.id || '',
          options: ['select', 'multiselect'].includes(f.type)
            ? String(f.options)
                .split(/[,，、\n]/)
                .map((s) => s.trim())
                .filter(Boolean)
            : [],
        };
      });
    });
  }
  function measure(order, m, values, source, operator, date = today(), selected = {}) {
    if (!order.people.includes(m) || m.stage < 1 || m.stage >= 4 || (source && source.person !== m.person))
      throw Error('無法為此員工建立版本');
    const patterns = {};
    for (const part of measurementParts(order, m)) {
      if (!part.patterns?.length) continue;
      const pattern = part.patterns.find((p) => p.id === selected[part.good]);
      if (!pattern) throw Error('請選擇' + part.name + '的版型');
      patterns[part.good] = clone(pattern);
    }
    const data = fields(order, m, selected).map((f) => {
      const value = String(values[f.key] ?? '').trim();
      if (!value) {
        if (f.required || !f.type) throw Error('請補錄 ' + f.name);
        return { ...f, value: '', final: '' };
      }
      if (f.type && f.type !== 'number') {
        if (
          (f.type === 'select' && !f.options.includes(value)) ||
          (f.type === 'multiselect' && value.split(',').some((x) => !f.options.includes(x)))
        )
          throw Error('請檢查 ' + f.name + ' 的選項');
        return { ...f, value, final: value };
      }
      if (!Number.isFinite(Number(value))) throw Error('請補錄 ' + f.name);
      const final = Number((Number(value) + (f.body ? 0 : f.base)).toFixed(6));
      if (final < 0 || (!f.type && final === 0)) throw Error(f.name + ' · 尺寸無效');
      if (!f.body && ((f.min !== '' && final < Number(f.min)) || (f.max !== '' && final > Number(f.max))))
        throw Error(f.name + ' · 成衣尺寸超出配置範圍');
      return { ...f, value: Number(value), final };
    });
    for (const line of m.lines) if (patterns[line.product]) line.pattern = patterns[line.product].name;
    const v = {
      id: id('V'),
      person: m.person,
      order: order.id,
      no: m.versions.length + 1,
      date,
      operator,
      source: source?.id || '',
      patterns,
      data,
    };
    delete m.draft;
    m.versions.push(v);
    m.version = v.id;
    m.stage = 3;
    return v;
  }
  function advance(m, stage, date) {
    if (!Number.isInteger(stage) || stage !== m.stage + 1 || stage < 2 || !stages[stage])
      throw Error('請按執行順序更新進度');
    if (stage === 2) {
      if (!date) throw Error('請填寫預約時間');
      m.appointment = date;
    }
    if (stage === 3 && !m.version) throw Error('請先保存量身版本');
    if (stage === 4) {
      if (m.draft) throw Error('仍有量身草稿，請先完成量身建檔');
      if (!date) throw Error('請填寫預計交付日期');
      m.production = clone({ version: m.versions.find((v) => v.id === m.version), lines: m.lines, date });
    }
    m.stage = stage;
  }
  function seed() {
    const clients = ['中國銀行澳門分行', '澳設集團', '濠江中學', '海灣酒店'].map((name, i) => ({
      name,
      id: ['BOC', 'MC', 'HJ', 'HB'][i],
      active: true,
      org: (i ? ['總部', '分部'] : ['南灣分行', '北區分行', '氹仔分行']).flatMap((unit) =>
        (i === 2 ? ['中一', '中二'] : ['客戶服務部', '營運部', '行政部']).map((dept) => ({ unit, dept })),
      ),
    }));
    const goods = [
      [
        '西裝外套',
        '外套',
        '定製',
        '藏青',
        '羊毛混紡',
        '單排扣',
        ['定製'],
        [
          ['袖長', 60],
          ['肩寬', 44],
          ['胸圍', 100],
        ],
      ],
      [
        '西褲',
        '下裝',
        '定製',
        '藏青',
        '羊毛混紡',
        '直筒',
        ['定製'],
        [
          ['腰圍', 80],
          ['褲長', 101],
        ],
      ],
      ['長袖襯衫', '上裝', '標準尺碼', '白色', '精梳棉', '尖領', ['38', '39', '40', '41', '42']],
      ['針織毛衣', '上裝', '標準尺碼', '深藍', '羊毛', 'V 領', ['S', 'M', 'L', 'XL']],
      ['領帶', '配飾', '直接配發', '酒紅', '真絲', '斜紋', ['均碼']],
      [
        '淨體採集',
        '量身',
        '淨體',
        '—',
        '—',
        '—',
        ['僅記錄'],
        [
          ['淨胸圍', 0],
          ['淨腰圍', 0],
        ],
      ],
      ['校服短袖襯衫', '上裝', '標準尺碼', '白色', '棉混紡', '翻領', ['150', '155', '160', '165', '170']],
      ['短袖襯衫', '上裝', '標準尺碼', '白色', '精梳棉', '尖領', ['38', '39', '40', '41', '42']],
    ].map(([name, category, mode, color, fabric, style, sizes, fs = []], i) => ({
      id: 'P00' + (i + 1),
      name,
      category,
      mode,
      use: i === 6 ? '校服' : '企業制服',
      gender: '通用',
      active: true,
      pattern: fs.length && i !== 5 ? '48 版' : '',
      fields: fs.map(([name, base], j) => ({ id: 'F' + j, name, base, unit: 'cm' })),
      skus: sizes.map((size, j) => ({ id: 'SKU-' + (i + 1) + '0' + (j + 1), color, fabric, style, size })),
    }));
    const rule = (name, min, max, ...parts) => ({
      id: id('R'),
      name,
      min,
      max,
      gender: '通用',
      parts: parts.map(([i, qty]) => {
        const g = goods[i];
        return clone({
          good: g.id,
          name: g.name,
          mode: g.mode,
          qty,
          skus: g.skus,
          pattern: g.pattern,
          fields: g.fields,
        });
      }),
    });
    const suit = rule('套餐 A', 1, 1, [0, 1], [1, 2]),
      body = rule('淨體採集', 1, 1, [5, 1]);
    const winter = [
      suit,
      rule('長袖襯衫', 1, 3, [2, 1]),
      rule('針織毛衣', 0, 1, [3, 1]),
      rule('固定領帶', 1, 1, [4, 1]),
      body,
    ];
    const summer = [rule('薄款外套', 1, 1, [0, 1]), rule('短袖襯衫', 1, 3, [7, 1]), rule('西褲', 1, 2, [1, 1]), body];
    const db = { clients, goods, staff: [], orders: [] };
    const names = [
      '陳嘉儀',
      '李國輝',
      '何美玲',
      '黃俊傑',
      '張詠欣',
      '林志豪',
      '周雅雯',
      '梁家明',
      '鄭思敏',
      '王浩然',
      '劉佩珊',
      '吳文軒',
      '楊慧琳',
      '徐凱文',
      '許嘉怡',
      '馮子健',
      '馬穎欣',
      '郭偉成',
      '朱嘉琪',
      '蔡明輝',
      '葉欣怡',
      '杜子軒',
      '趙文靜',
      '莫志強',
    ];
    for (const [id, client, name, date, rules, n, confirmed, state] of [
      ['boc_macau_aw', 0, '中銀秋冬裝制服', '2026-11-18', winter, 24, 16, '辦理中'],
      ['boc_macau', 0, '中銀夏裝制服', '2026-04-08', summer, 24, 24, '已完成'],
      ['mc_staff_26', 1, '行政人員冬季制服', '2026-11-10', winter, 16, 9, '辦理中'],
      ['hj_spring_27', 2, '初中春季校服', '2026-12-10', [rule('校服襯衫', 2, 3, [6, 1])], 12, 0, '草稿'],
      ['hb_front_26', 3, '前廳接待制服', '2026-10-21', winter, 10, 8, '辦理中'],
      ['mc_summer_26', 1, '集團夏季制服', '2026-03-15', summer, 15, 15, '已完成'],
    ]) {
      const c = clients[client],
        o = { id, client: c.id, name, date, state: '辦理中', rules: clone(rules), people: [] };
      db.orders.push(o);
      for (let i = 0; i < n; i++) {
        const p = enroll(db, c, o, {
          no: String(i + 1).padStart(4, '0'),
          name: names[(i + client * 4) % names.length],
          gender: i % 2 ? '男' : '女',
          ...c.org[i % c.org.length],
        });
        if (i >= confirmed) continue;
        const m = o.people[i];
        select(
          o,
          m,
          p,
          Object.fromEntries(
            o.rules.map((r) => [r.id, { qty: r.max, skus: r.parts.map((a) => (a.skus[2] || a.skus[0]).id) }]),
          ),
        );
        const stage = state === '已完成' ? 6 : (i % 6) + 1;
        if (stage >= 2) advance(m, 2, date + 'T10:00');
        if (stage >= 3)
          measure(
            o,
            m,
            Object.fromEntries(fields(o, m).map((f) => [f.key, f.body ? 88 + (i % 8) : f.name === '袖長' ? 1 : 0])),
            null,
            '張師傅',
            date,
          );
        for (let j = 4; j <= stage; j++) advance(m, j, state === '已完成' ? '2026-06-15' : '2027-01-15');
      }
      o.state = state;
    }
    return db;
  }
  return {
    key,
    stages,
    id,
    clone,
    today,
    count,
    eligible,
    members,
    classify,
    attach,
    enroll,
    transfer,
    checkConfig,
    checkAudience,
    select,
    fields,
    measurementParts,
    measure,
    advance,
    seed,
  };
})();
if (typeof module !== 'undefined') module.exports = OrderModel;
