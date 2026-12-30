// Employee archives reference the original order and its individual garments.
const OrderModel = (() => {
  const garments = typeof module !== 'undefined' ? require('../../shared/order-garments.js') : OrderGarments;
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
  // An editable customer code is distinct from the key used by orders, staff and entry links.
  const clientSamples = {
    BOC: ['企業', '中國銀行', '澳門', 'BOC_macau'],
    MC: ['企業', '澳設集團', '澳門', 'MC'],
    HJ: ['學校', '濠江中學', '澳門', 'HJ'],
    HB: ['企業', '海灣酒店', '香港', 'HB'],
  };
  const regions = Object.freeze(['澳門', '香港', '內地', '台灣', '海外']);
  const sameCategory = (a, b) => a.category === b.category && a.subcategory === b.subcategory;
  // Page permissions remain independent of the companies assigned to an account.
  function clientScope(clients, user, accounts) {
    if (user?.role === 'owner') return null;
    if (!user?.id || !accounts.some((a) => a.id === user.id && a.status === 'enabled')) return new Set();
    return new Set(
      clients
        .filter((c) => c.id && Array.isArray(c.maintainerIds) && c.maintainerIds.includes(user.id))
        .map((c) => c.id),
    );
  }

  // Legacy dialogs edit a store and then save it. Keep hidden rows out of that view
  // and restore them in their original positions on write, including after a deletion.
  function businessView(store, scope) {
    const assigned = (o) => scope.has(o.client_id);
    const numbers = new Set(
      store.orders
        .filter(assigned)
        .map((o) => o.order_id)
        .filter(Boolean),
    );
    // A legacy row only carries the order number. Never attribute an ambiguous number.
    for (const o of store.orders) if (!assigned(o)) numbers.delete(o.order_id);
    const linked = (row) => numbers.has(row.order_id);
    const slots = new Set((store.appointmentSlots || []).filter(linked).map((s) => s.id));
    const filters = {
      orders: assigned,
      employees: linked,
      measurements: (r) => !!r.employee && linked(r.employee),
      afterSales: linked,
      ...(store.uniformChecks ? { uniformChecks: assigned } : {}),
      alterationTasks: linked,
      appointmentSlots: linked,
      appointments: (r) => slots.has(r.slot_id) && (!r.order_id || linked(r)),
    };
    const view = { ...store };
    for (const [key, allowed] of Object.entries(filters)) view[key] = (store[key] || []).filter(allowed);
    function complete() {
      const result = { ...view };
      for (const [key, allowed] of Object.entries(filters)) {
        const rows = store[key] || [];
        // Only the appointment editor replaces whole rows. Other dialogs update
        // objects in place, and historic imports can reuse IDs across orders.
        const id = (row) => (key === 'appointmentSlots' ? row.id : row);
        const updates = new Map(view[key].map((row) => [id(row), row]));
        const kept = [];
        for (const row of rows) {
          if (!allowed(row)) kept.push(row);
          else if (updates.has(id(row))) kept.push(updates.get(id(row)));
          updates.delete(id(row));
        }
        const added = [...updates.values()].filter(allowed);
        result[key] = ['afterSales', 'alterationTasks'].includes(key) ? [...added, ...kept] : [...kept, ...added];
      }
      return result;
    }
    return { view, complete };
  }

  function prepareClients(db) {
    const aliases = new Map([
      ['澳门', '澳門'],
      ['内地', '內地'],
      ['台湾', '台灣'],
      ['臺灣', '台灣'],
    ]);
    db.clientCategories ??= [{ category: '學校', subcategory: '教業中學' }];
    for (const c of db.clients) {
      const [category, subcategory, region, code] = Object.hasOwn(clientSamples, c.id) ? clientSamples[c.id] : [];
      c.code ??=
        code &&
        !db.clients.some((other) => other !== c && (other.code || other.id).toLowerCase() === code.toLowerCase())
          ? code
          : c.id;
      c.category ??= category || '';
      c.subcategory ??= subcategory || '';
      c.region ??= region || '';
      c.region = aliases.get(c.region) || c.region;
      c.remark ??= '';
      if (!Array.isArray(c.maintainerIds)) c.maintainerIds = [];
      // Preserve the old directory for reference. Current membership uses the unit only.
      if (c.org.some((g) => 'dept' in g)) {
        c.previousOrg ??= c.org;
        c.org = [...new Set(c.org.map((g) => g.unit))].map((unit) => ({ unit }));
      }
      if (c.category && c.subcategory && !db.clientCategories.some((pair) => sameCategory(pair, c)))
        db.clientCategories.push({ category: c.category, subcategory: c.subcategory });
    }
  }

  // Form row origins refer to the saved list, so a rename never depends on the new text.
  function editCategories(db, rows) {
    const pairs = rows.map(({ category, subcategory }) => ({
      category: category.trim(),
      subcategory: subcategory.trim(),
    }));
    for (const [i, pair] of pairs.entries()) {
      if (!pair.category || !pair.subcategory) throw Error('請填齊兩級分類');
      if (pairs.findIndex((other) => sameCategory(pair, other)) !== i)
        throw Error('客戶分類重複，請檢查第 ' + (i + 1) + ' 行');
    }
    const changes = [];
    for (const c of db.clients) {
      const origin = db.clientCategories.findIndex((pair) => sameCategory(pair, c));
      if (origin < 0) continue;
      const index = rows.findIndex((row) => row.origin === origin);
      if (index < 0) throw Error(c.name + ' 仍在使用此分類，請先更改客戶分類');
      changes.push([c, pairs[index]]);
    }
    for (const [c, pair] of changes) Object.assign(c, pair);
    db.clientCategories = pairs;
  }

  function orgRows(rows) {
    const items = [];
    for (const [index, row] of rows.entries()) {
      const cells = Array.from(row || [], (v) => String(v ?? '').trim());
      if (!cells.some(Boolean)) continue;
      const [unit, ...extra] = cells;
      if (!unit || extra.some(Boolean)) throw Error(`第 ${index + 1} 行請只提供一欄單位名稱`);
      if (!items.length && ['單位', '单位', '單位名稱', '单位名称'].includes(unit)) continue;
      items.push({ unit });
    }
    if (!items.length) throw Error('請貼上單位名稱或選擇檔案');
    return items;
  }

  function editClient(db, current, values, rows) {
    const profile = {};
    for (const key of ['name', 'code', 'region', 'category', 'subcategory', 'remark'])
      profile[key] = (values[key] || '').trim();
    if (!profile.name || !profile.code || !profile.region || !profile.category || !profile.subcategory)
      throw Error('請填齊客戶名稱、代號、所在地區及兩級分類');
    if (!regions.includes(profile.region)) throw Error('請從清單選擇所在地區');
    if (!db.clientCategories.some((pair) => sameCategory(pair, profile))) throw Error('請選擇已設定的客戶分類');
    if (db.clients.some((c) => c !== current && c.code.toLowerCase() === profile.code.toLowerCase()))
      throw Error('客戶代號已存在，請使用其他代號');
    const org = rows.map(({ unit }) => ({ unit: unit.trim() }));
    const seen = new Set();
    for (const [i, g] of org.entries()) {
      if (!g.unit) throw Error(`第 ${i + 1} 行請填寫單位名稱`);
      const key = g.unit;
      if (seen.has(key)) throw Error(`第 ${i + 1} 行重複了「${g.unit}」`);
      seen.add(key);
    }
    const changes = [];
    if (current) {
      for (const p of db.staff.filter((p) => p.client === current.id)) {
        const origin = current.org.findIndex((g) => g.unit === p.unit);
        const i = rows.findIndex((r) => r.origin === origin);
        if (origin < 0 || i < 0) throw Error(`「${p.unit}」仍有員工，請先調動員工再移除`);
        changes.push([p, org[i]]);
      }
    }
    // Validate all rows before changing the current directory. Order snapshots stay untouched.
    for (const [p, g] of changes) Object.assign(p, g);
    const record = current || { id: id('CLIENT'), active: true, maintainerIds: [] };
    Object.assign(record, profile, { org });
    if (!current) db.clients.unshift(record);
    return record;
  }
  const inOrg = (client, v) => client.org.some((r) => r.unit === v.unit);
  function classify(db, client, order, input, batch = [input]) {
    const old = db.staff.find((p) => p.client === client.id && p.no === input.no);
    const result = (status, reason = '') => ({ status, reason, old });
    if (!input.no || !input.name || !input.unit || !['男', '女'].includes(input.gender))
      return result('失敗', '請填齊資料，性別須為男或女');
    if (batch.some((p) => p !== input && p.no === input.no)) return result('衝突', '同批工號重複');
    if (old && (old.name !== input.name || old.gender !== input.gender)) return result('衝突', '同號身份不符，請核實');
    if (old && old.unit !== input.unit) return result('衝突', '組織不符，請先在員工檔案確認調動');
    if (!inOrg(client, input)) return result('失敗', '客戶未設定此單位');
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
    if (p.unit === target.unit) throw Error('請選擇不同單位');
    p.moves.push({ unit: p.unit, toUnit: target.unit, date: today(), operator });
    p.unit = target.unit;
    delete p.dept;
  }
  // Convert the former prototype's choices once, keeping existing employee and version IDs.
  function splitSelections(order, staff) {
    const items = [];
    for (const rule of order.rules) {
      for (const gender of ['男', '女'].filter((g) => eligible(rule.gender, { gender: g }))) {
        rule.parts.forEach((part, index) => {
          let item = items.find((g) => g.gender === gender && g.product.good === part.good);
          if (!item) {
            item = {
              id: id('G'),
              gender,
              name: part.name,
              default_quantity: 0,
              quantity_editable: true,
              product: part,
            };
            items.push(item);
          }
          item.default_quantity += rule.max * part.qty;
          for (const m of order.people) {
            if (staff.find((p) => p.id === m.person)?.gender !== gender) continue;
            for (const entry of [m, ...m.history]) {
              const choice = entry.choices[rule.id];
              if (!choice) continue;
              const qty = (entry.choices[item.id]?.qty || 0) + choice.qty * part.qty;
              entry.choices[item.id] = { qty, skus: [choice.skus[index]] };
              for (const line of entry.lines.filter((l) => l.source === rule.id && l.product === part.good)) {
                line.source = item.id;
                line.label = item.name;
              }
            }
          }
        });
      }
      for (const m of order.people) for (const entry of [m, ...m.history]) delete entry.choices[rule.id];
    }
    // Keep the old per-set limits for reference only. They are not piece limits.
    order.archivedRules = order.rules;
    delete order.rules;
    order.garments = items;
    order.quantity_rules = [];
  }

  // The shared order is authoritative. Only the archive keeps measurement snapshots.
  function linkOrders(db, store, catalog) {
    if (!store.archiveOrdersLinked) {
      for (const o of db.orders) {
        let number = o.number || o.id;
        for (let n = 2; store.orders.some((row) => row.order_id === number); n++) number = o.id + '-' + n;
        if (o.rules) splitSelections(o, db.staff);
        o.recordId = id('O');
        store.orders.push({
          id: o.recordId,
          order_id: number,
          client_id: o.client,
          company_name: o.name,
          garments: o.garments.map(({ product, ...g }) => g),
          quantity_rules: o.quantity_rules,
        });
      }
      store.archiveOrdersLinked = true;
    }
    db.orders = store.orders
      .filter((row) => db.clients.some((c) => c.id === row.client_id))
      .map((row) => {
        const prior = db.orders.find((o) => o.recordId === row.id);
        const order = prior || { id: row.id, recordId: row.id, date: today(), people: [] };
        order.name = row.company_name;
        order.number = row.order_id;
        order.client = row.client_id;
        if (order.state !== '已完成') order.state = '辦理中';
        order.quantity_rules = row.quantity_rules || [];
        order.garments = (row.garments || []).map((g) => {
          const saved = order.garments?.find(
            (a) => a.id === g.id && a.name === g.name && a.gender === g.gender,
          )?.product;
          if (saved && !saved.unconfigured) return { ...g, product: saved };
          const match =
            catalog.find((p) => p.gender === g.gender && p.name === g.name) ||
            catalog.find((p) => p.gender === '通用' && p.name === g.name);
          const product = match
            ? { ...clone(match), good: match.id }
            : {
                good: g.id,
                name: g.name,
                fields: [],
                skus: [{ id: g.id, size: '預設規格' }],
                unconfigured: true,
              };
          return { ...g, product };
        });
        return order;
      });
  }
  function checkAudience(order, gender) {
    if (!garments.items(order, gender).length) throw Error(gender + ' · 尚無適用服裝');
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
    const quantities = new Map(
      Object.entries(choices)
        .filter(([, c]) => c.qty !== 0)
        .map(([k, c]) => [k, c.qty]),
    );
    const error = garments.validate(order, p.gender, quantities);
    if (error) throw Error(error);
    const lines = [],
      next = {};
    for (const item of garments.items(order, p.gender)) {
      const qty = quantities.get(item.id);
      if (!qty) continue;
      const part = item.product;
      const sku = part.skus.find((s) => s.id === choices[item.id].skus[0]);
      if (!sku) throw Error(item.name + ' · 請選擇規格');
      next[item.id] = { qty, skus: [sku.id] };
      if (part.mode !== '淨體')
        lines.push({
          id: id('D'),
          member: m.id,
          source: item.id,
          label: item.name,
          product: part.good,
          name: item.name,
          sku: clone(sku),
          mode: part.mode,
          qty,
          pattern: part.pattern,
          active: true,
        });
    }
    if (
      Object.keys(next).length === Object.keys(m.choices).length &&
      Object.entries(next).every(([k, v]) => m.choices[k]?.qty === v.qty && m.choices[k].skus[0] === v.skus[0])
    )
      return false;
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
    for (const item of order.garments) {
      if (!m.choices[item.id]) continue;
      const part = item.product;
      if (part.fields.length || part.patterns?.length) result.set(part.good, part);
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
      org: (i ? ['總部', '分部'] : ['南灣分行', '北區分行', '氹仔分行']).map((unit) => ({ unit })),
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
    const singles = (...rows) =>
      ['男', '女'].flatMap((gender) =>
        rows.map(([i, quantity]) => {
          const product = goods[i];
          return {
            id: id('G'),
            name: product.name,
            gender,
            default_quantity: quantity,
            quantity_editable: true,
            product: { ...clone(product), good: product.id },
          };
        }),
      );
    const winter = singles([0, 1], [1, 2], [2, 3], [3, 1], [4, 1], [5, 1]);
    const summer = singles([0, 1], [7, 3], [1, 2], [5, 1]);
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
    for (const [id, client, name, date, items, n, confirmed, state] of [
      ['boc_macau_aw', 0, '中銀秋冬裝制服', '2026-11-18', winter, 24, 16, '辦理中'],
      ['boc_macau', 0, '中銀夏裝制服', '2026-04-08', summer, 24, 24, '已完成'],
      ['mc_staff_26', 1, '行政人員冬季制服', '2026-11-10', winter, 16, 9, '辦理中'],
      ['hj_spring_27', 2, '初中春季校服', '2026-12-10', singles([6, 3]), 12, 0, '草稿'],
      ['hb_front_26', 3, '前廳接待制服', '2026-10-21', winter, 10, 8, '辦理中'],
      ['mc_summer_26', 1, '集團夏季制服', '2026-03-15', summer, 15, 15, '已完成'],
    ]) {
      const c = clients[client],
        o = { id, client: c.id, name, date, state: '辦理中', garments: clone(items), quantity_rules: [], people: [] };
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
            garments
              .items(o, p.gender)
              .map((g) => [g.id, { qty: g.default_quantity, skus: [(g.product.skus[2] || g.product.skus[0]).id] }]),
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
    prepareClients(db);
    return db;
  }
  return {
    regions,
    clientScope,
    businessView,
    prepareClients,
    editCategories,
    editClient,
    orgRows,
    key,
    stages,
    id,
    clone,
    today,
    count,
    members,
    classify,
    attach,
    enroll,
    transfer,
    linkOrders,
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
