window.orderAdmin = (() => {
  const M = OrderModel,
    e = escapeHtml;
  const icons = {
    center: 'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z M8 8h8M8 12h8M8 16h5',
    goods: 'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
    companies: 'M3 21h18M5 21V3h10v18M15 9h5v12M8 7h4m-4 4h4m-4 4h4',
    staff:
      'M16 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4a4 4 0 0 1 0 7M18 15q4 1 4 6',
    patterns: 'M3 6l5-3q4 6 8 0l5 3 1 5-5 1v9H7v-9l-5-1z',
    plus: 'M5 12h14M12 5v14',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
    down: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    back: 'M20 12H4m7-7-7 7 7 7',
    clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
    check: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
    draft: 'M4 20l4-1L21 6l-3-3L5 16zM14 7l3 3M13 20h8',
    next: 'M9 5l7 7-7 7',
    prev: 'M15 5l-7 7 7 7',
    close: 'M6 6l12 12M6 18 18 6',
    dashboard: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    appointments: 'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4',
    'after-sales': 'M4 10a8 8 0 1 1 2 8M4 4v6h6',
    alterations: 'M9 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 9l12 11M8 15 20 4',
    logout: 'M11 4H4v16h7M9 12h12m-5-5 5 5-5 5',
  };
  const icon = (key) =>
    `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key] || icons.center}"/></svg>`;
  for (const btn of [...navButtons, document.querySelector('#logout')]) {
    const k = btn.dataset.view || 'logout';
    btn.insertAdjacentHTML(
      'afterbegin',
      icon(
        {
          employees: 'staff',
          tailors: 'staff',
          products: 'goods',
          roles: 'staff',
          subaccounts: 'staff',
          departments: 'companies',
        }[k] || k,
      ),
    );
  }
  const $ = (sel, node = document) => node.querySelector(sel);
  const all = (sel, node = document) => [...node.querySelectorAll(sel)];
  let db,
    raw,
    root,
    view,
    order,
    tab,
    filter = {},
    page = 1;
  const byId = (list, id) => list.find((v) => v.id === id);
  const client = (id) => byId(db.clients, id);
  const person = (m) => byId(db.staff, m.person);
  const current = () => client(order.client);
  const writable = () => current().active && order.state !== '已完成';
  const operator = () => currentUser.username;
  function load() {
    raw = localStorage.getItem(M.key);
    db = raw ? JSON.parse(raw) : M.seed();
    if (!raw) {
      raw = JSON.stringify(db);
      localStorage.setItem(M.key, raw);
    }
  }
  function save(note = '已保存') {
    if (!isOwner() || raw !== localStorage.getItem(M.key)) throw Error('其他視窗已更新資料，請重新載入頁面');
    const next = JSON.stringify(db);
    try {
      localStorage.setItem(M.key, next);
    } catch {
      const selected = order?.id;
      load();
      order = byId(db.orders, selected);
      all('dialog.v2').forEach((d) => d.close());
      render();
      showToast('本機空間不足，未能保存變更');
      return;
    }
    raw = next;
    all('dialog.v2').forEach((d) => d.close());
    render();
    showToast(note);
  }
  // Assign event handlers only to the nodes in the freshly rendered fragment.
  let serial = 0;
  const pending = new Map();
  function action(fn) {
    pending.set(++serial, fn);
    return `data-act="${serial}"`;
  }
  function bind(node) {
    for (const b of all('[data-act]', node)) {
      const k = +b.dataset.act;
      if (!pending.has(k)) continue;
      const fn = pending.get(k);
      pending.delete(k);
      b.onclick = (ev) => {
        ev.stopPropagation();
        if (isOwner()) fn(b);
      };
    }
  }
  const button = (text, fn, cls = 'link', key = '', disabled = false) =>
    `<button type="button" class="${cls}" ${action(fn)} ${disabled ? 'disabled' : ''}>${key ? icon(key) : ''}${e(text)}</button>`;
  const plus = (label, fn) => button(label, fn, 'primary', 'plus');
  const secondary = (text, fn, key) => button(text, fn, 'outline', key);
  const tag = (label, tone = '') => `<span class="tag ${tone}">${e(label)}</span>`;
  const state = (s) =>
    tag(
      s,
      {
        辦理中: 'blue',
        已完成: 'green',
        草稿: 'amber',
        啟用: 'green',
        衝突: 'red',
        失敗: 'red',
        新增: 'green',
        複用: 'blue',
      }[s],
    );
  const sub = (a, b) => `<strong>${e(a)}</strong><small>${e(b)}</small>`;
  const row = (...bits) => `<div class="flex">${bits.join('')}</div>`;
  const bar = (a, b = '') => `<div class="bar">${a}${b}</div>`;
  const box = (body) => `<div class="box">${body}</div>`;
  const title = (t, actions = '', desc = '') =>
    bar(`<div><h1>${e(t)}</h1>${desc ? `<small>${e(desc)}</small>` : ''}</div>`, actions);
  const table = (heads, rows, empty = '暫無符合條件的資料') =>
    `<div class="scroll"><table><thead><tr>${heads.map((h) => `<th>${e(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('') || `<tr><td class="empty" colspan="${heads.length}">${e(empty)}</td></tr>`}</tbody></table></div>`;
  const field = (name, control) => `<label><span>${e(name)}</span>${control}</label>`;
  const input = (k, v = '', opts = 'required') => `<input name="${e(k)}" value="${e(v)}" ${opts}>`;
  const num = (k, v, min = 0, max = 999) => input(k, v, `type="number" required min="${min}" max="${max}"`);
  const options = (list, val) =>
    list
      .map((item) => {
        const [v, t] = Array.isArray(item) ? item : [item, item];
        return `<option value="${e(v)}" ${v === val ? 'selected' : ''}>${e(t)}</option>`;
      })
      .join('');
  const select = (k, list, v, extra = 'required') => `<select name="${k}" ${extra}>${options(list, v)}</select>`;
  const grid = (...args) => `<div class="grid2">${args.join('')}</div>`;
  const checked = (k, v, label, yes = false) =>
    `<label class="tick"><input type="checkbox" name="${k}" value="${e(v)}" ${yes ? 'checked' : ''}>${e(label)}</label>`;
  function problem(d, msg) {
    const a = $('.error', d);
    a.textContent = msg;
    a.hidden = false;
    a.scrollIntoView({ block: 'nearest' });
  }
  function modal(name, html, submit, ok = '保存', wide = false) {
    const d = document.createElement('dialog');
    d.className = 'v2' + (wide ? ' wide' : '');
    d.setAttribute('aria-label', name);
    d.innerHTML = `<form><header>${bar(`<h2>${e(name)}</h2>`, `<button class="quiet" type="button" aria-label="關閉" ${action(() => d.close())}>${icon('close')}</button>`)}</header><section>${html}</section><footer><div class="error" role="alert" hidden></div>${row(
      button(submit ? '取消' : '關閉', () => d.close(), 'quiet'),
      submit ? `<button class="primary" type="submit">${e(ok)}</button>` : '',
    )}</footer></form>`;
    document.body.append(d);
    bind(d);
    d.onclose = () => d.remove();
    $('form', d).onsubmit = async (ev) => {
      ev.preventDefault();
      if (!submit || !isOwner()) return;
      const data = new FormData(ev.target),
        v = Object.fromEntries([...data].map(([k, x]) => [k, typeof x === 'string' ? x.trim() : x]));
      const missing = all('[required]:enabled', d).find((el) => !el.value.trim());
      if (missing) {
        missing.focus();
        problem(d, '請填齊必填欄位');
        return;
      }
      const b = $('button[type=submit]', d);
      b.disabled = true;
      try {
        await submit(v, d, data);
      } catch (err) {
        problem(d, err.message);
      } finally {
        b.disabled = false;
      }
    };
    d.showModal();
    return d;
  }
  function download(name, rows) {
    const text = rows
      .map((r) => r.map((v) => csvEscape(/^[=+@-]/.test(String(v)) ? "'" + v : (v ?? ''))).join(','))
      .join('\r\n');
    downloadCsvBlob(new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' }), name + '.csv');
  }
  function open(name) {
    document
      .querySelector('.admin-shell')
      .classList.toggle('modern', ['center', 'staff', 'companies', 'goods'].includes(name));
    if (!isOwner() || !['center', 'staff', 'companies', 'goods'].includes(name)) return;
    load();
    view = name;
    root = $('#view-' + view);
    order = null;
    reset();
  }
  function reset() {
    page = 1;
    filter = {};
    render();
    window.scrollTo(0, 0);
  }
  function detail(o, t = '員工名單') {
    order = o;
    tab = t;
    view = 'center';
    reset();
  }
  const matches = (...v) =>
    v
      .join(' ')
      .toLowerCase()
      .includes((filter.q || '').trim().toLowerCase());
  const search = (hint) =>
    `<div class="search">${icon('search')}${input('q', filter.q, `type="search" aria-label="${hint}" placeholder="${hint}" data-filter`)}</div>`;
  const dropdown = (name, label, list) =>
    select(name, [['', label], ...list], filter[name], `aria-label="${label}" data-filter`);
  const clients = () => db.clients.map((c) => [c.id, c.name + ' · ' + c.id]);
  const tools = (...items) => `<div class="tools">${items.join('')}</div>`;
  function list(heads, items, format, empty) {
    const size = 10,
      last = Math.max(1, Math.ceil(items.length / size));
    page = Math.min(last, page);
    const jump = (n) => () => {
      page = n;
      render();
    };
    return (
      table(heads, items.slice((page - 1) * size, page * size).map(format), empty) +
      `<div class="pager">共 ${items.length} 項${row(`<button class="quiet" aria-label="上一頁" ${action(jump(page - 1))} ${page <= 1 ? 'disabled' : ''}>${icon('prev')}</button>`, `<b>${page}</b> / ${last}`, `<button class="quiet" aria-label="下一頁" ${action(jump(page + 1))} ${page >= last ? 'disabled' : ''}>${icon('next')}</button>`)}</div>`
    );
  }
  function render() {
    if (!root || !isOwner()) return;
    const content = order
      ? orderPage()
      : { center: orders, staff: staffPage, companies: companies, goods: goodsPage }[view]();
    root.innerHTML = content;
    bind(root);
    for (const el of all('[data-filter]', root))
      el.oninput = () => {
        const pos = el.selectionStart;
        filter[el.name] = el.value;
        page = 1;
        render();
        const next = $('[name="' + el.name + '"]', root);
        next.focus({ preventScroll: true });
        if (pos != null) next.setSelectionRange(pos, pos);
      };
  }
  function orders() {
    const filtered = db.orders.filter(
      (o) =>
        (!filter.client || o.client === filter.client) &&
        (!filter.state || o.state === filter.state) &&
        matches(o.name, o.id, client(o.client).name),
    );
    const stats = [
      ['全部訂單', 'center', 'blue'],
      ['辦理中', 'clock', 'purple'],
      ['草稿', 'draft', 'amber'],
      ['已完成', 'check', 'green'],
    ];
    const cards = stats
      .map(
        ([name, k, tone], i) =>
          `<div class="stat"><span class="tile ${tone}">${icon(k)}</span><div>${e(name)}<strong>${db.orders.filter((o) => !i || o.state === name).length}</strong></div></div>`,
      )
      .join('');
    const rows = list(['訂單名稱 / 編號', '企業客戶', '訂單日期', '狀態', '服裝確認人數', '操作'], filtered, (o) => {
      const n = o.people.length,
        done = o.people.filter((m) => m.stage).length;
      return [
        button(o.name, () => detail(o), 'name') + `<small>${e(o.id)}</small>`,
        e(client(o.client).name),
        e(o.date),
        state(o.state),
        `<div class="progress"><progress value="${done}" max="${n || 1}"></progress>${done} / ${n}</div>`,
        row(
          button('管理', () => detail(o)),
          button('配置', () => detail(o, '商品與規則')),
        ),
      ];
    });
    return (
      title(
        '訂單管理',
        row(
          secondary(
            '匯出訂單',
            () =>
              download('訂單', [
                ['訂單編號', '名稱', '客戶', '日期', '狀態', '名單人數', '已確認'],
                ...filtered.map((o) => [
                  o.id,
                  o.name,
                  client(o.client).name,
                  o.date,
                  o.state,
                  o.people.length,
                  o.people.filter((m) => m.stage).length,
                ]),
              ]),
            'down',
          ),
          plus('新增訂單', () => orderEditor()),
        ),
      ) +
      `<div class="stats">${cards}</div>` +
      box(
        tools(
          search('搜尋訂單名稱或編號'),
          dropdown('client', '全部客戶', clients()),
          dropdown('state', '全部狀態', ['辦理中', '草稿', '已完成']),
          button('重設', reset, 'quiet'),
        ) + rows,
      )
    );
  }
  function orderEditor(o) {
    modal(
      o ? '編輯訂單' : '新增訂單',
      field(
        '所屬客戶',
        o
          ? e(current().name)
          : select(
              'client',
              clients().filter(([k]) => client(k).active),
              filter.client,
            ),
      ) +
        field('訂單名稱', input('name', o?.name)) +
        grid(
          field('訂單編號', o ? e(o.id) : input('id', M.id('ORD'))),
          field('訂單日期', input('date', o?.date || M.today(), 'type="date" required')),
        ),
      (v) => {
        if (o) Object.assign(o, { name: v.name, date: v.date });
        else {
          if (byId(db.orders, v.id)) throw Error('訂單編號已存在');
          order = { ...v, people: [], rules: [], state: '草稿' };
          db.orders.unshift(order);
          tab = '員工名單';
          filter = {};
          page = 1;
        }
        save(o ? '訂單已更新' : '草稿已建立，請加入員工及配置商品');
      },
      o ? '保存' : '建立草稿',
    );
  }
  function orderPage() {
    const draft = order.state === '草稿',
      edit = writable();
    const tabs = ['員工名單', '商品與規則', '服裝明細', '量身版本', '執行進度'];
    const actions =
      edit && draft
        ? row(
            secondary('編輯訂單', () => orderEditor(order)),
            button(
              '開放辦理',
              () =>
                modal(
                  '核對並開放辦理',
                  `<p>${e(order.name)} · ${order.people.length} 人 · ${order.rules.length} 項選擇</p>` +
                    rulesTable(false) +
                    '<p>開放後鎖定商品及選擇規則，可繼續加入員工。</p>',
                  () => {
                    M.checkConfig({ ...db, goods: catalogGoods() }, order);
                    order.state = '辦理中';
                    save('已開放辦理');
                  },
                  '確認開放',
                  true,
                ),
              'primary',
            ),
          )
        : !current().active
          ? tag('客戶已停用', 'red')
          : edit && order.people.every((m) => m.stage === 6)
            ? button(
                '完成訂單',
                () => {
                  order.state = '已完成';
                  save();
                },
                'primary',
              )
            : '';
    return (
      bar(
        button(
          '訂單管理',
          () => {
            order = null;
            reset();
          },
          'link',
          'back',
        ),
        state(order.state),
      ) +
      title(order.name, actions, [order.id, current().name, order.date, order.people.length + ' 人'].join('  ·  ')) +
      box(
        `<div class="tabs">${tabs.map((t) => button(t, () => detail(order, t), t === tab ? 'chosen' : 'quiet')).join('')}</div>` +
          {
            員工名單: () => roster(false),
            商品與規則: config,
            服裝明細: linesPage,
            量身版本: versionsPage,
            執行進度: () => roster(true),
          }[tab](),
      )
    );
  }
  function goOrder(id) {
    switchView('center');
    detail(byId(db.orders, id));
  }

  function companies() {
    return (
      title(
        '企業客戶',
        plus('新增客戶', () => companyEditor()),
      ) +
      box(
        tools(search('搜尋客戶名稱或編號')) +
          list(
            ['企業客戶 / 編號', '單位', '員工', '訂單', '狀態', '操作'],
            db.clients.filter((c) => matches(c.name, c.id)),
            (c) => [
              sub(c.name, c.id),
              new Set(c.org.map((g) => g.unit)).size,
              button(db.staff.filter((p) => p.client === c.id).length + ' 人', () => {
                switchView('staff');
                filter.client = c.id;
                render();
              }),
              button(db.orders.filter((o) => o.client === c.id).length + ' 單', () => {
                switchView('center');
                filter.client = c.id;
                render();
              }),
              state(c.active ? '啟用' : '已停用'),
              row(
                button('企業入口', () => qr(c)),
                button('組織及資料', () => companyEditor(c)),
                button(c.active ? '停用' : '啟用', () => toggle(c)),
              ),
            ],
          ),
      )
    );
  }
  function toggle(item) {
    modal(
      item.active ? '確認停用' : '確認啟用',
      `<p>${e(item.name)}</p>` +
        (item.active
          ? item.org
            ? '停用後將暫停辦理此客戶的訂單，歷史資料仍可查閱。'
            : '停用後不能在新訂單選用，已有訂單及明細保留原規格。'
          : ''),
      () => {
        if (!item.org)
          return updateProduct(item, (target) => {
            target.active = !item.active;
          });
        item.active = !item.active;
        save();
      },
      '確認',
    );
  }
  function companyEditor(c) {
    const line = (v = {}) =>
      row(
        input('unit', v.unit, 'required aria-label="單位" placeholder="單位"'),
        input('dept', v.dept, 'required aria-label="部門" placeholder="部門"'),
        button('移除', (b) => b.parentElement.remove()),
      );
    const d = modal(
      c ? '組織及資料' : '新增客戶',
      grid(field('客戶編號', c ? e(c.id) : input('id')), field('企業名稱', input('name', c?.name))) +
        bar(
          '<h3>單位與部門</h3>',
          secondary('新增一行', () => {
            $('#org', d).insertAdjacentHTML('beforeend', line());
            bind(d);
          }),
        ) +
        `<div class="stack" id="org">${(c?.org || [{}]).map(line).join('')}</div>`,
      (v, d, data) => {
        if (!c && client(v.id)) throw Error('客戶編號已存在');
        const org = data.getAll('unit').map((unit, i) => ({ unit: unit.trim(), dept: data.getAll('dept')[i].trim() }));
        if (!org.length || new Set(org.map((x) => JSON.stringify(x))).size !== org.length)
          throw Error('組織不可為空或重複');
        if (c && db.staff.some((p) => p.client === c.id && !org.some((g) => g.unit === p.unit && g.dept === p.dept)))
          throw Error('此組織仍有在職員工，請先確認調動');
        if (c) Object.assign(c, { name: v.name, org });
        else db.clients.unshift({ id: v.id, name: v.name, org, active: true });
        save();
      },
    );
  }
  function qr(c) {
    const url = new URL('v2/entry.html', location.href);
    url.searchParams.set('client', c.id);
    const code = qrcode(0, 'M');
    code.addData(url.href);
    code.make();
    modal(
      '企業入口 · ' + c.name,
      `<div class="qr">${code.createSvgTag(4, 4)}</div><a href="${e(url.href)}" target="_blank" rel="noopener">${e(url.href)}</a><small>本機預覽，請在同一瀏覽器開啟。跨裝置不共享演示資料。</small>` +
        secondary('複製連結', async (b) => {
          try {
            await navigator.clipboard.writeText(url.href);
            b.textContent = '已複製';
          } catch {
            b.textContent = '請手動複製上方連結';
          }
        }),
    );
  }
  const orgText = (p) => p.unit + ' · ' + p.dept;
  const orgSelect = (c, p) =>
    select(
      'org',
      c.org.map((g, i) => [i, orgText(g)]),
      p ? c.org.findIndex((g) => g.unit === p.unit && g.dept === p.dept) : 0,
    );
  function staffPage() {
    const people = db.staff.filter(
      (p) => (!filter.client || filter.client === p.client) && matches(p.no, p.name, p.id, p.unit, p.dept),
    );
    return (
      title(
        '員工檔案',
        plus('新增員工', () => addPerson()),
      ) +
      box(
        tools(
          search('搜尋姓名、工號或單位'),
          dropdown('client', '全部客戶', clients()),
          button('重設', reset, 'quiet'),
        ) +
          list(['姓名 / 工號', '企業', '現單位 / 部門', '參與訂單', '量身版本', '操作'], people, (p) => {
            const links = M.members(db, p);
            return [
              sub(p.name, p.no),
              e(client(p.client).name),
              sub(p.unit, p.dept),
              links.length,
              links.reduce((n, x) => n + x.member.versions.length, 0),
              row(
                button('查看檔案', () => profile(p)),
                button('調動', () => transfer(p), 'link', '', !client(p.client).active),
              ),
            ];
          }),
      )
    );
  }
  function profile(p) {
    const links = M.members(db, p);
    let d;
    d = modal(
      '員工檔案 · ' + p.name,
      sub(client(p.client).name + ' · ' + p.no + ' · ' + p.gender, '永久 ID · ' + p.id) +
        bar(
          sub('現單位及部門', orgText(p)),
          button('確認調動', () => transfer(p), 'outline', '', !client(p.client).active),
        ) +
        '<h3>參與訂單</h3>' +
        table(
          ['訂單', '當時單位', '擬交付單位', '進度', '量身版本'],
          links.map(({ order: o, member: m }) => [
            button(o.name, () => {
              d.close();
              goOrder(o.id);
            }),
            e(m.unit),
            e(m.delivery),
            M.stages[m.stage],
            row(...m.versions.map((v) => button('V' + v.no, () => viewVersion(v)))) || '—',
          ]),
        ) +
        '<h3>調動記錄</h3>' +
        table(
          ['日期', '原組織', '調往', '操作人'],
          p.moves.map((a) => [a.date, e(orgText(a)), e(a.toUnit + ' · ' + a.toDept), e(a.operator)]),
          '尚無調動',
        ),
      null,
      '',
      true,
    );
  }
  function transfer(p) {
    const c = client(p.client);
    modal(
      '確認調動',
      sub(p.name + ' · ' + p.no, orgText(p)) +
        field('新單位與部門', orgSelect(c, p)) +
        '<small>原訂單的姓名、組織及擬交付單位保持不變。</small>',
      (v) => {
        M.transfer(c, p, c.org[v.org], operator());
        save('已更新檔案，歷史訂單保持不變');
      },
      '確認調動',
    );
  }
  function addPerson(o) {
    const available = clients().filter(([k]) => client(k).active);
    const c = o ? current() : client(available.find(([k]) => k === filter.client)?.[0] || available[0]?.[0]);
    if (!c?.active) {
      showToast('請先啟用客戶');
      return;
    }
    const d = modal(
      '新增員工',
      (o ? sub(o.name, c.name) : field('企業客戶', select('client', available, c.id))) +
        grid(
          field('員工編號', input('no')),
          field('姓名', input('name')),
          field('性別', select('gender', ['男', '女'])),
          field('單位與部門', orgSelect(c)),
        ),
      (v) => {
        const target = client(v.client || c.id);
        const data = { no: v.no, name: v.name, gender: v.gender, ...target.org[v.org] };
        const result = M.classify(db, target, o, data);
        if (result.reason) throw Error(result.reason);
        if (o && o.state === '辦理中') M.checkAudience(o, data.gender);
        M.enroll(db, target, o, data);

        save(result.status + '員工成功');
      },
      o ? '加入訂單' : '建立檔案',
    );
    if (!o)
      $('[name=client]', d).onchange = (ev) => {
        $('[name=org]', d).outerHTML = orgSelect(client(ev.target.value));
      };
  }
  function pick() {
    const c = current(),
      people = db.staff.filter((p) => p.client === c.id && !order.people.some((m) => m.person === p.id));
    const d = modal(
      '從檔案加入 · ' + c.name,
      bar(
        select('unit', [['', '全部單位'], ...new Set(people.map((p) => p.unit))], null, 'aria-label="按單位篩選"'),
        checked('all', '1', '全選篩選結果'),
      ) +
        table(
          ['姓名', '工號', '單位', '部門'],
          people.map((p) => [checked('person', p.id, p.name), e(p.no), e(p.unit), e(p.dept)]),
          '所有員工均已加入此單',
        ),
      (v, d, data) => {
        const ids = data.getAll('person');
        if (!ids.length) throw Error('請勾選員工');
        const copy = { ...order, people: [...order.people] };
        ids.forEach((id) => M.attach(copy, byId(db.staff, id)));
        if (copy.state === '辦理中') ids.forEach((id) => M.checkAudience(order, byId(db.staff, id).gender));
        order.people = copy.people;
        save('已加入 ' + ids.length + ' 人');
      },
      '加入訂單',
      true,
    );
    const boxes = all('[name=person]', d),
      toggle = $('[name=all]', d);
    toggle.onchange = () => boxes.forEach((b) => (b.checked = !b.closest('tr').hidden && toggle.checked));
    $('[name=unit]', d).onchange = (ev) => {
      toggle.checked = false;
      boxes.forEach((b, i) => {
        b.checked = false;
        b.closest('tr').hidden = !!ev.target.value && people[i].unit !== ev.target.value;
      });
    };
  }
  const rosterHeaders = ['員工編號', '姓名', '性別', '單位', '部門'];
  function importFile(progress = false) {
    const headers = progress ? ['員工編號', '目標狀態', '日期'] : rosterHeaders;
    const d = modal(
      progress ? '導入執行進度' : '導入員工名單',
      sub(order.name, current().name + ' · ' + order.id) +
        field(
          '選擇 Excel 或 CSV（工號欄請設為文字）',
          '<input type="file" name="file" required accept=".csv,.xlsx,.tsv">',
        ) +
        `<small>${headers.join(' / ')}${progress ? ' · 可逐步導入預約、下單、工廠交付及已交付。預約或下單請填 YYYY-MM-DD。' : ''}</small>` +
        secondary(
          '下載模板',
          () =>
            download('匯入模板', [
              headers,
              progress
                ? ['0001', '預約量身', '2026-12-19']
                : ['0001', '陳嘉儀', '女', current().org[0].unit, current().org[0].dept],
            ]),
          'down',
        ),
      async (v) => {
        const buffer = await v.file.arrayBuffer();
        const data =
          new Uint8Array(buffer)[0] === 80 && new Uint8Array(buffer)[1] === 75
            ? await parseXlsxRows(buffer, { preserveRowNumbers: true, preserveZeroPadding: true, reject1904: progress })
            : new TextDecoder()
                .decode(buffer)
                .replace(/^\ufeff/, '')
                .split(/\r?\n/)
                .map((s) => splitDelimitedLine(s, s.includes('\t') ? '\t' : ','));
        if (!d.open) return;
        const aliases = ['员工编号', '姓名', '性别', '单位', '部门', '目标状态', '日期'];
        const cols = headers.map((h, i) =>
          data[0]?.findIndex((a) =>
            [h, aliases[progress && i ? i + 4 : i], ...(i === 0 ? ['工號', '工号'] : [])].includes(a.trim()),
          ),
        );
        if (cols.some((i) => !(i >= 0))) throw Error('表頭不符，請使用模板');
        const records = data
          .slice(1)
          .map((r, i) => ({ line: r.rowNumber || i + 2, values: cols.map((j) => (r[j] || '').trim()) }))
          .filter((r) => r.values.some(Boolean));
        if (!records.length) throw Error('沒有資料行');
        if (progress)
          for (const { values } of records) {
            const serial = Number(values[2]);
            if (Number.isInteger(serial) && serial >= 61 && serial < 2958466)
              values[2] = new Date((serial - 25569) * 86400000).toISOString().slice(0, 10);
          }
        d.close();
        preview(records, progress);
      },
      '預覽核對',
    );
  }
  function preview(records, progress) {
    const c = current(),
      items = records.map((r) =>
        Object.fromEntries(
          (progress ? ['no', 'stage', 'date'] : ['no', 'name', 'gender', 'unit', 'dept']).map((k, i) => [
            k,
            r.values[i],
          ]),
        ),
      );
    function status(i) {
      const v = items[i];
      if (progress) {
        const m = order.people.find((m) => person(m).no === v.no);
        const error = (reason) => ({ status: '失敗', reason, origin: m && M.stages[m.stage] });
        if (!m || items.some((x) => x !== v && x.no === v.no)) return error('本單查無工號或同批重複');
        const stage = M.stages.indexOf(v.stage);
        if (
          [2, 4].includes(stage) &&
          (!/^\d{4}-\d\d-\d\d$/.test(v.date) ||
            !Number.isFinite(Date.parse(v.date)) ||
            new Date(v.date).toISOString().slice(0, 10) !== v.date)
        )
          return error('日期格式須為 YYYY-MM-DD');
        try {
          M.advance(M.clone(m), stage, v.date);
          return { status: '更新', origin: M.stages[m.stage], apply: () => M.advance(m, stage, v.date) };
        } catch (err) {
          return error(err.message);
        }
      }
      const result = M.classify(db, c, order, v, items);
      if (order.state === '辦理中' && !result.reason) {
        try {
          M.checkAudience(order, v.gender);
        } catch (err) {
          return { status: '失敗', reason: err.message };
        }
      }
      return {
        ...result,
        origin: result.old && [result.old.no, result.old.name, result.old.gender, orgText(result.old)].join(' '),
        apply: () => M.enroll(db, c, order, v),
      };
    }
    const checks = items.map((_, i) => status(i));
    const summary = (progress ? ['更新', '失敗'] : ['新增', '複用', '重複', '衝突', '失敗'])
      .map((s) => s + ' ' + checks.filter((r) => r.status === s).length)
      .join('　');
    const d = modal(
      '導入預覽 · ' + order.name,
      `<strong>${summary}</strong><small>直接修正異常行後重新核對。確認時只寫入通過的行。</small>` +
        table(
          ['行號', '結果', '原值', ...(progress ? ['工號', '狀態', '日期'] : rosterHeaders)],
          records.map((r, i) => [
            r.line,
            state(checks[i].status) + '<small class="cause">' + e(checks[i].reason) + '</small>',
            '<div class="original">' + e(checks[i].origin || '—') + '</div>',
            ...r.values.map((v, j) => input(i + '-' + j, v, `class="cell" aria-label="第${r.line}行第${j + 1}欄"`)),
          ]),
        ) +
        secondary('重新核對', () => {
          const form = new FormData($('form', d));
          records.forEach((r, i) => (r.values = r.values.map((_, j) => form.get(i + '-' + j).trim())));
          d.close();
          preview(records, progress);
        }),
      () => {
        const pass = checks.filter((r) => !r.reason);
        if (!pass.length) throw Error('沒有可導入的資料，請修正後重新核對');
        pass.forEach((r) => r.apply());
        save(summary);
      },
      '確認導入',
      true,
    );
    d.classList.add('preview');
    d.oninput = () => {
      $('[type=submit]', d).disabled = true;
      problem(d, '已修改資料，請重新核對');
    };
  }

  const genders = ['通用', '男', '女'];
  const spec = (s) => [s.size, s.color, s.fabric, s.style].join(' · ');
  // Configured products are owned by the original catalog. Do not duplicate their
  // editable schemas in V2 storage. Existing simple products stay local until edited.
  function catalogGoods() {
    const products = (loadStore().products || []).map((p) => ({
      ...p,
      shared: true,
      active: p.active !== false,
      category: p.category || '',
      use: p.use || '企業制服',
      mode: p.mode || '定製',
      pattern: p.patterns.map((x) => x.name).join(' / '),
      skus: (p.skus || []).filter((s) => Boolean(s.recordOnly) === (p.mode === '淨體')),
    }));
    return [...products.reverse(), ...db.goods.filter((g) => !products.some((p) => p.id === g.id))];
  }
  function editProduct(g) {
    if (!g) return ProductCatalog.edit();
    const existing = byId(loadStore().products || [], g.id);
    if (existing) return ProductCatalog.edit(existing);
    const pattern = g.pattern ? { id: 'base-' + g.id, name: g.pattern } : null;
    ProductCatalog.edit({
      ...g,
      gender: g.gender === '通用' ? '' : g.gender,
      patterns: pattern ? [pattern] : [],
      garmentId: pattern?.id || '',
      garmentName: pattern ? g.name : '',
      fields: g.fields.map((f, i) => ({
        id: f.id,
        name: f.name,
        type: 'number',
        sort: i + 1,
        sourceFieldId: pattern ? f.id : undefined,
        defaults: pattern ? { [pattern.id]: String(f.base) } : {},
        required: true,
      })),
      skus: g.skus.map((s) => ({ ...s, recordOnly: g.mode === '淨體' })),
    });
  }
  function updateProduct(g, mutate) {
    if (!g.shared) {
      mutate(g);
      save();
      return;
    }
    const store = loadStore(),
      product = byId(store.products, g.id);
    if (!product) throw Error('產品已更新，請重新載入');
    product.skus ||= [];
    mutate(product);
    saveStore(store);
    all('dialog.v2').forEach((d) => d.close());
    render();
    showToast('配置已更新，已保存的訂單明細維持不變');
  }
  function goodsPage() {
    const goods = catalogGoods().filter(
      (g) =>
        matches(g.name, g.id, g.category, g.garmentName, ...g.skus.map((s) => s.id + ' ' + spec(s))) &&
        (!filter.gender || g.gender === filter.gender) &&
        (!filter.use || g.use === filter.use) &&
        (!filter.mode || g.mode === filter.mode),
    );
    return (
      title(
        '產品配置',
        plus('創建產品', () => editProduct()),
        '按性別配置師傅量身時使用的版型和字段，實物規格在 SKU 中維護。',
      ) +
      box(
        tools(
          search('搜尋產品、版型來源或 SKU'),
          dropdown('gender', '全部性別', genders),
          dropdown('use', '全部用途', ['企業制服', '校服']),
          dropdown('mode', '全部方式', ['定製', '標準尺碼', '直接配發', '淨體']),
          button('重設', reset, 'quiet'),
        ) +
          list(
            ['產品名稱 / ID', '歸屬性別', '服裝來源', '適用版型', '量體字段', '處理方式', '狀態', '操作'],
            goods,
            (g) => [
              sub(g.name, g.id),
              e(g.gender),
              e(g.garmentName || (g.shared ? '自主配置' : '原有商品')),
              g.patterns?.length ? button(g.patterns.length + ' 個', () => skuPage(g)) : e(g.pattern || '—'),
              g.fields.length + ' 項',
              sub(g.mode, g.use),
              state(g.active ? '啟用' : '已停用'),
              row(
                button('編輯', () => editProduct(g)),
                button('查看 SKU', () => skuPage(g)),
                button(g.active ? '停用' : '啟用', () => toggle(g)),
              ),
            ],
          ),
      )
    );
  }
  const skuFields = () =>
    grid(
      ...['面料', '款式', '顏色', '標準規格 / 尺碼'].map((x, i) =>
        field(x, input(['fabric', 'style', 'color', 'size'][i])),
      ),
    );
  const skuFrom = ({ fabric, style, color, size }) => ({ id: M.id('SKU'), fabric, style, color, size });
  function skuPage(g) {
    const orders = db.orders.filter((o) => o.rules.some((r) => r.parts.some((p) => p.good === g.id)));
    modal(
      g.name + ' · ' + g.id,
      bar(
        sub(g.mode, g.pattern || g.use),
        g.active && g.mode !== '淨體'
          ? plus('新增 SKU', () =>
              modal('新增 SKU · ' + g.name, skuFields(), (v) => {
                const s = skuFrom(v);
                if (g.skus.some((k) => spec(k) === spec(s))) throw Error('已有相同規格，請直接複用');
                updateProduct(g, (product) => product.skus.push(s));
                skuPage(byId(catalogGoods(), g.id));
              }),
            )
          : '',
      ) +
        table(
          ['SKU 編號', '面料', '款式', '顏色', '規格'],
          g.skus.map((s) => [e(s.id), e(s.fabric), e(s.style), e(s.color), e(s.size)]),
          '尚未新增 SKU。產品配置已保存，加入實物訂單前請先新增規格。',
        ) +
        (g.fields.length
          ? table(
              ['量身欄位', '類型', '版型基準 / 選項'],
              g.fields.map((f) => [
                e(f.name),
                { text: '文本', number: '數字', select: '單選', multiselect: '多選' }[f.type] || '數字',
                e(
                  g.shared
                    ? ['select', 'multiselect'].includes(f.type)
                      ? f.options
                      : g.patterns.map((p) => p.name + ' · ' + (f.defaults[p.id] ?? '—')).join(' / ') || '直接錄入'
                    : g.mode === '淨體'
                      ? '—'
                      : f.base + ' ' + f.unit,
                ),
              ]),
            )
          : '') +
        '<h3>引用訂單</h3>' +
        row(
          ...orders.map((o) =>
            button(o.name, () => {
              all('dialog.v2').forEach((d) => d.close());
              goOrder(o.id);
            }),
          ),
          orders.length ? '' : '尚無引用',
        ),
      null,
      '',
      true,
    );
  }
  function ruleDetail(r) {
    const parts = r.parts
      .map(
        (a) =>
          sub(
            a.name + ' × ' + a.qty,
            a.good + ' · ' + a.mode + ' · ' + (a.patterns?.map((p) => p.name).join(' / ') || a.pattern || '無版型'),
          ) +
          table(
            ['SKU', '面料', '款式', '顏色', '規格'],
            a.skus.map((s) => [e(s.id), e(s.fabric), e(s.style), e(s.color), e(s.size)]),
          ) +
          (a.fields.length
            ? '<small>' +
              a.fields
                .map((f) => e(f.name + (a.mode === '淨體' || f.type ? '' : ' ' + f.base + ' ' + f.unit)))
                .join('、') +
              '</small>'
            : ''),
      )
      .join('');
    modal(r.name + ' · 訂單配置', parts, null, '', true);
  }
  function rulesTable(edit) {
    return table(
      ['選擇項目', '適用對象', '單品與數量', '可選規格 / 版型', '數量限制', '分組限制', ...(edit ? ['操作'] : [])],
      order.rules.map((r) => [
        button(r.name, () => ruleDetail(r), 'name') + '<small>' + (r.parts.length > 1 ? '組合' : '單品') + '</small>',
        e(r.gender),
        r.parts.map((a) => e(a.name) + ' × ' + a.qty).join('<br>'),
        r.parts
          .map((a) =>
            e(a.patterns?.map((p) => p.name).join(' / ') || a.pattern || a.skus.map((s) => s.size).join(' / ')),
          )
          .join('<br>'),
        r.min === r.max ? '固定 ' + r.min : r.min + ' – ' + r.max,
        r.group ? e(r.group) + ' · ' + r.floor + ' – ' + r.limit : '—',
        ...(edit
          ? [
              row(
                button('編輯', () => ruleEditor(r)),
                button('移除', () =>
                  modal(
                    '移除選擇項目',
                    e(r.name),
                    () => {
                      order.rules.splice(order.rules.indexOf(r), 1);
                      save();
                    },
                    '移除',
                  ),
                ),
              ),
            ]
          : []),
      ]),
      '尚未配置商品，請新增單品或組合',
    );
  }
  function config() {
    const edit = writable() && order.state === '草稿';
    return (
      tools(
        edit ? plus('新增單品或組合', () => ruleEditor()) : '<small>已鎖定開放時的商品與選擇規則</small>',
        edit
          ? secondary('複用其他訂單', () => {
              const others = db.orders.filter((o) => o !== order && o.rules.length);
              modal(
                '複用商品與規則',
                field(
                  '來源訂單',
                  select(
                    'from',
                    others.map((o) => [o.id, client(o.client).name + ' · ' + o.name]),
                  ),
                ) + '<small>僅複用配置，將取代草稿內現有規則。</small>',
                (v) => {
                  order.rules = M.clone(byId(others, v.from).rules);
                  save();
                },
              );
            })
          : '',
      ) +
      rulesTable(edit) +
      `<div class="tools"><small>組合按子項計件，淨體採集不計件。同組合計上限設為 1 可限制互斥選擇。</small></div>`
    );
  }
  function ruleEditor(r) {
    const items = catalogGoods().filter((g) => g.active);
    const d = modal(
      r ? '編輯選擇項目' : '新增單品或組合',
      grid(
        field('項目名稱', input('name', r?.name)),
        field('適用對象', select('gender', genders, r?.gender)),
        field('最少份數（0 為選填）', num('min', r?.min ?? 1)),
        field('最多份數', num('max', r?.max ?? 1, 1)),
      ) +
        '<h3>商品及允許的 SKU</h3>' +
        table(
          ['商品', '每份數量', '允許規格 · 勾選即加入'],
          items.map((g, i) => {
            const a = r?.parts.find((p) => p.good === g.id);
            return [
              sub(
                g.name,
                g.gender + ' · ' + g.mode + (g.patterns?.length ? ' · ' + g.patterns.length + ' 個版型' : ''),
              ),
              num('qty' + i, a?.qty || 1, 1),
              `<div class="stack">${
                !g.skus.length
                  ? '請先在產品配置新增 SKU'
                  : g.skus
                      .map((s) =>
                        checked(
                          'sku' + i,
                          s.id,
                          spec(s) + ' · ' + s.id,
                          a?.skus.some((k) => s.id === k.id),
                        ),
                      )
                      .join('')
              }</div>`,
            ];
          }),
        ) +
        field('任選 / 互斥組名（選填，同名共用限制）', input('group', r?.group, '')) +
        grid(field('同組最少份數', num('floor', r?.floor ?? 0)), field('同組最多份數', num('limit', r?.limit ?? 1, 1))),
      (v, d, data) => {
        const parts = items.flatMap((g, i) => {
          const skus = g.skus.filter((s) => data.getAll('sku' + i).includes(s.id));
          if (!skus.length) return [];
          if (!M.eligible(g.gender, v)) throw Error(g.name + ' · 請選擇相符的適用對象');
          return [
            M.clone({
              good: g.id,
              name: g.name,
              qty: +v['qty' + i],
              skus,
              pattern: g.shared ? '' : g.pattern,
              patterns: g.patterns,
              mode: g.mode,
              fields: g.fields,
            }),
          ];
        });
        if (!parts.length) throw Error('請至少勾選一項 SKU');
        if (+v.min > +v.max || (v.group && +v.floor > +v.limit)) throw Error('最少份數不能大於最多份數');
        const item = {
          name: v.name,
          id: r?.id || M.id('R'),
          gender: v.gender,
          min: +v.min,
          max: +v.max,
          parts,
          group: v.group,
          floor: +v.floor,
          limit: +v.limit,
        };
        if (r) Object.assign(r, item);
        else order.rules.push(item);
        save();
      },
      '保存規則',
      true,
    );
  }

  const matchMember = (m) =>
    matches(m.name, person(m).no, m.unit, person(m).unit) && (!filter.stage || +filter.stage === m.stage);
  const memberTitle = (m) => m.name + ' · ' + person(m).no;
  function roster(progress) {
    const draft = order.state === '草稿',
      edit = writable();
    const members = order.people.filter(matchMember);
    const heads = [
      '工號',
      '姓名',
      '訂單單位',
      '現單位',
      '擬交付單位',
      '進度',
      '件數',
      '預約時間',
      '生產版本',
      '預計交付日',
      '訂單員工 ID',
      '永久 ID',
    ];
    const exportRows = () =>
      download(order.name + '名單進度', [
        heads,
        ...members.map((m) => [
          person(m).no,
          m.name,
          m.unit,
          person(m).unit,
          m.delivery,
          M.stages[m.stage],
          M.count(m.lines),
          m.appointment,
          m.production?.version.id,
          m.production?.date,
          m.id,
          m.person,
        ]),
      ]);
    const actions = progress
      ? row(
          secondary('匯出進度', exportRows, 'down'),
          edit && !draft ? button('導入進度', () => importFile(true), 'primary') : '',
        )
      : row(
          secondary('匯出名單', exportRows, 'down'),
          edit ? secondary('導入名單', () => importFile()) : '',
          edit ? secondary('新增員工', () => addPerson(order)) : '',
          edit ? plus('從檔案加入', pick) : '',
        );
    return (
      tools(
        search('搜尋姓名、工號或單位'),
        dropdown(
          'stage',
          '全部進度',
          M.stages.map((s, i) => [String(i), s]),
        ),
        actions,
      ) +
      list(
        progress
          ? ['員工 / 工號', '服裝', '預約時間', '量身版本', '預計交付', '執行進度', '操作']
          : ['員工 / 工號', '訂單單位 / 部門', '現單位', '擬交付單位', '進度', '服裝', '操作'],
        members,
        (m) => {
          const p = person(m),
            v = byId(m.versions, m.version);
          const name = button(m.name, () => profile(p), 'name') + `<small>${e(p.no)}</small>`;
          const stage = tag(M.stages[m.stage], m.stage === 6 ? 'green' : m.stage ? 'blue' : '');
          const next = () => (m.stage === 0 ? choose(m) : m.stage === 2 ? measurement(m) : advance(m));
          const change =
            edit && !draft && m.stage < 6
              ? button(['確認服裝', '預約', '量身', '下單到工廠', '工廠交付', '確認交付'][m.stage], next)
              : '';
          const qty = button(M.count(m.lines) + ' 件', () => trace(m), 'link', '', !m.stage);
          return progress
            ? [
                name,
                qty,
                e(m.appointment?.replace('T', ' ') || '—'),
                v ? button('V' + v.no, () => viewVersion(v)) : '—',
                e(m.production?.date || '—'),
                stage,
                change || '—',
              ]
            : [
                name,
                sub(m.unit, m.dept),
                e(p.unit),
                e(m.delivery),
                stage,
                qty,
                row(
                  change,
                  m.stage ? button('明細', () => trace(m)) : '',
                  edit && !draft && [1, 3].includes(m.stage) ? button('量身建檔', () => measurement(m)) : '',
                  draft ? button('檔案', () => profile(p)) : '',
                ),
              ];
        },
        order.people.length ? '查無符合條件的員工' : '尚未加入員工，請從檔案選取、新增或導入名單',
      )
    );
  }
  function advance(m) {
    const next = m.stage + 1;
    modal(
      M.stages[next],
      sub(memberTitle(m), order.name) +
        (next === 2
          ? field('預約時間', input('date', '', 'required type="datetime-local"'))
          : next === 4
            ? field('預計交付日期', input('date', '', 'required type="date"')) +
              '<small>確認後保存生產尺寸及服裝快照。本原型不處理下單後更正。</small>'
            : '確認更新此員工的執行進度？'),
      (v) => {
        M.advance(m, next, v.date);
        save('進度已更新');
      },
      '確認',
    );
  }
  function choose(m) {
    const p = person(m),
      rules = order.rules.filter((r) => M.eligible(r.gender, p));
    const d = modal(
      '確認服裝 · ' + memberTitle(m),
      sub(order.name, current().name + ' · ' + p.gender) +
        table(
          ['選擇項目', '份數', '單品 / 每份', '規格'],
          rules.map((r, i) => {
            const c = m.choices[r.id];
            return [
              sub(
                r.name,
                (r.min === r.max ? '固定 ' + r.min : r.min + ' – ' + r.max + ' 份') +
                  (r.group ? ' · ' + r.group + ' 合計 ' + r.floor + ' – ' + r.limit : ''),
              ),
              input(
                'q' + i,
                c?.qty ?? (m.stage ? 0 : r.group ? r.min : r.max),
                `type="number" required min="${r.min}" max="${r.max}" aria-label="${e(r.name)}份數" ${r.max === r.min ? 'readonly' : ''}`,
              ),
              `<div class="stack">${r.parts.map((a) => `<div>${e(a.name)} × ${a.qty}</div>`).join('')}</div>`,
              `<div class="stack">${r.parts
                .map((a, j) =>
                  select(
                    's' + i + '_' + j,
                    a.skus.map((s) => [s.id, spec(s)]),
                    c?.skus[j] || a.skus[2]?.id,
                    `aria-label="${e(a.name)}規格"`,
                  ),
                )
                .join('')}</div>`,
            ];
          }),
        ) +
        '<strong id="piece-count"></strong><small>按子項計件。改選會保留原明細，需重新確認量身版本。</small>',
      (v) => {
        const choices = Object.fromEntries(
          rules.map((r, i) => [r.id, { qty: +v['q' + i], skus: r.parts.map((_, j) => v['s' + i + '_' + j]) }]),
        );
        const changed = M.select(order, m, p, choices);
        save(changed ? '已確認 ' + M.count(m.lines) + ' 件' : '選擇相同，未重複加件');
      },
      '提交確認',
      true,
    );
    d.oninput = () => {
      $('#piece-count', d).textContent =
        '實物合計 ' +
        rules.reduce(
          (n, r, i) => n + Number($('[name=q' + i + ']', d).value) * M.count(r.parts.filter((p) => p.mode !== '淨體')),
          0,
        ) +
        ' 件';
    };
    d.oninput();
  }
  function lineRows(lines) {
    return table(
      ['單品', '來源', 'SKU', '規格', '數量', '處理方式'],
      lines.map((l) => [
        sub(l.name, l.product),
        e(l.label),
        e(l.sku.id),
        e(spec(l.sku)),
        l.qty,
        e(l.pattern || l.mode),
      ]),
      '無實物單品',
    );
  }
  function trace(m) {
    const edit = writable() && m.stage < 4;
    const choices = (data) =>
      Object.entries(data)
        .map(([k, v]) => byId(order.rules, k)?.name + ' × ' + v.qty)
        .join('、');
    const v = m.production?.version || byId(m.versions, m.version);
    modal(
      '服裝明細 · ' + memberTitle(m),
      bar(sub(order.name, m.id + ' · ' + M.stages[m.stage]), tag(M.count(m.lines) + ' 件', 'blue')) +
        e(choices(m.choices)) +
        lineRows(m.lines) +
        row(
          edit ? secondary('改選服裝', () => choose(m)) : '',
          edit ? secondary('新增量身版本', () => measurement(m)) : '',
          v ? button((m.production ? '生產快照' : '採用版本') + ' V' + v.no, () => viewVersion(v)) : '',
        ) +
        m.history
          .map((h) => `<details><summary>已失效 · ${e(choices(h.choices))}</summary>${lineRows(h.lines)}</details>`)
          .join(''),
      null,
      '',
      true,
    );
  }
  function linesPage() {
    const lines = order.people
      .flatMap((m) => m.lines.map((l) => ({ m, l, v: m.production?.version || byId(m.versions, m.version) })))
      .filter(({ m, l }) => matches(m.name, person(m).no, l.name, l.label, l.sku.id));
    const exportLines = () =>
      download(order.name + '服裝明細', [
        [
          '訂單',
          '訂單員工',
          '永久 ID',
          '工號',
          '姓名',
          '明細 ID',
          '來源',
          '商品 ID',
          '商品',
          'SKU',
          '規格',
          '數量',
          '版型',
          '採用版本',
          '尺寸',
        ],
        ...lines.map(({ m, l, v }) => [
          order.id,
          m.id,
          m.person,
          person(m).no,
          m.name,
          l.id,
          l.label,
          l.product,
          l.name,
          l.sku.id,
          spec(l.sku),
          l.qty,
          l.pattern,
          v?.id,
          v?.data
            .filter((f) => f.product === l.product)
            .map((f) => f.name + f.final + f.unit)
            .join('、'),
        ]),
      ]);
    return (
      tools(
        search('搜尋工號、商品、來源或 SKU'),
        `<strong>共 ${M.count(lines.map((x) => x.l))} 件</strong>`,
        secondary('匯出明細', exportLines, 'down'),
      ) +
      list(['員工', '商品 / SKU', '選擇來源', '規格', '件數', '採用版本', '操作'], lines, ({ m, l, v }) => [
        sub(m.name, person(m).no),
        sub(l.name, l.sku.id),
        e(l.label),
        sub(l.sku.size, l.sku.color + ' · ' + l.sku.fabric),
        l.qty,
        v ? button('V' + v.no + (m.production ? ' · 生產' : ''), () => viewVersion(v)) : '—',
        button('追溯', () => trace(m)),
      ])
    );
  }
  const versions = (p) =>
    M.members(db, p)
      .flatMap(({ member }) => member.versions)
      .reverse();
  function versionsPage() {
    return (
      tools(search('搜尋員工或工號')) +
      list(['員工', '最新版本', '日期', '操作人', '來源版本', '操作'], order.people.filter(matchMember), (m) => {
        const v = byId(m.versions, m.version);
        return [
          sub(m.name, person(m).no),
          v ? button('V' + v.no, () => viewVersion(v)) : '—',
          v?.date || '—',
          e(v?.operator || '—'),
          e(v?.source || '—'),
          row(
            m.draft ? tag('有草稿', 'amber') : '',
            button('歷次檔案', () => profile(person(m))),
            writable() && m.stage > 0 && m.stage < 4 ? button('新增 / 複製', () => measurement(m)) : '',
          ),
        ];
      })
    );
  }
  function viewVersion(v) {
    const source = versions(byId(db.staff, v.person)).find((x) => x.id === v.source);
    modal(
      '量身版本 V' + v.no + ' · ' + byId(db.staff, v.person).name,
      sub(byId(db.orders, v.order).name + ' · ' + v.date + ' · ' + v.operator, v.id) +
        (source
          ? button('複製自 ' + byId(db.orders, source.order).name + ' V' + source.no, () => viewVersion(source))
          : '獨立建檔') +
        table(
          ['商品', '版型', '欄位', '基準', '微調', '淨體 / 生產結果'],
          v.data.map((f) => [
            e(f.garment),
            e(f.pattern || '—'),
            e(f.name),
            f.body || f.base === '' ? '—' : e(f.base),
            f.body || f.base === '' || f.value === '' ? '—' : (f.value > 0 ? '+' : '') + e(f.value),
            f.final === '' ? '—' : e(f.final) + ' ' + e(f.unit),
          ]),
          '標準尺碼或直接配發，無需額外尺寸',
        ),
      null,
      '',
      true,
    );
  }
  function measurement(m) {
    const history = versions(person(m)),
      draft = m.draft,
      selected = { ...draft?.selected };
    const parts = M.measurementParts(order, m).filter((p) => p.patterns?.length);
    let fs = [];
    function read() {
      const data = new FormData($('form', d));
      return Object.fromEntries(fs.map((f, i) => [f.key, data.getAll('val' + i).join(',')]));
    }
    function saveDraft() {
      const form = $('form', d);
      m.draft = {
        source: form.elements.source.value,
        operator: form.elements.operator.value,
        selected,
        values: read(),
      };
      save('已暫存本單量身草稿');
    }
    const d = modal(
      '量身建檔 · ' + memberTitle(m),
      sub(order.name, current().name + ' · ' + person(m).id) +
        grid(
          field(
            '來源版本',
            select(
              'source',
              [
                ['', '空白新增'],
                ...history.map((v) => [v.id, byId(db.orders, v.order).name + ' · V' + v.no + ' · ' + v.date]),
              ],
              draft?.source || '',
              '',
            ),
          ),
          field('師傅 / 操作人', input('operator', draft?.operator ?? operator())),
        ) +
        '<small>僅複製相同產品、欄位類型及單位的數值，微調按本單基準重新計算。缺項請補錄。</small>' +
        grid(
          ...parts.map((part, i) =>
            field(
              part.name + ' · 適用版型',
              select(
                'pattern' + i,
                [['', '請選擇版型'], ...part.patterns.map((p) => [p.id, p.name])],
                selected[part.good],
              ),
            ),
          ),
        ) +
        '<div class="measure-rows"></div>' +
        bar('<small>保存將新增本單版本並標記完成量身，原版本保持不變。</small>', secondary('暫存草稿', saveDraft)),
      (v) => {
        M.measure(order, m, read(), byId(history, v.source), v.operator, M.today(), selected);
        save('量身版本已保存');
      },
      '保存新版本',
      true,
    );
    function control(f, i, v) {
      const k = 'val' + i,
        attrs = `aria-label="${e(f.name)}" ${!f.type || f.required ? 'required' : ''}`;
      if (f.type === 'select') return select(k, [['', '請選擇'], ...f.options], v, attrs);
      if (f.type === 'multiselect')
        return row(...f.options.map((x) => checked(k, x, x, String(v).split(',').includes(x))));
      if (f.type === 'text') return input(k, v, attrs);
      return input(k, v, `type="number" step="any" ${attrs}`);
    }
    function update() {
      const vals = read();
      fs.forEach((f, i) => {
        const v = vals[f.key],
          n = !f.type || f.type === 'number';
        $('#result' + i, d).textContent = !v
          ? '—'
          : n
            ? Number((Number(v) + (f.body ? 0 : f.base)).toFixed(6)) + ' ' + f.unit
            : v;
      });
    }
    function draw(values = {}) {
      fs = M.fields(order, m, selected);
      $('.measure-rows', d).innerHTML = table(
        ['商品', '版型', '欄位', '基準', '淨體值 / 微調 / 選項', '結果'],
        fs.map((f, i) => [
          e(f.garment),
          e(f.pattern || '—'),
          e(f.name) +
            (f.required ? ' *' : '') +
            (f.hint ? `<small>${e(f.hint)}</small>` : '') +
            (f.warningEnabled ? '<small class="warn">請留意放量並試穿</small>' : ''),
          e(f.base === '' ? '—' : f.base),
          control(f, i, values[f.key] ?? f.initial),
          `<output id="result${i}"></output>`,
        ]),
        '無額外量身欄位',
      );
      update();
    }
    draw(draft?.values);
    parts.forEach((part, i) => {
      $('[name=pattern' + i + ']', d).onchange = (ev) => {
        const vals = read();
        selected[part.good] = ev.target.value;
        for (const f of fs) if (f.product === part.good && !f.options.length) delete vals[f.key];
        draw(vals);
      };
    });
    $('[name=source]', d).onchange = (ev) => {
      const src = byId(history, ev.target.value);
      parts.forEach((part, i) => {
        const id = src?.patterns?.[part.good]?.id;
        selected[part.good] = part.patterns.some((p) => p.id === id) ? id : '';
        $('[name=pattern' + i + ']', d).value = selected[part.good];
      });
      const vals = {};
      for (const f of M.fields(order, m, selected)) {
        const prior = src?.data.find((a) => a.key === f.key && a.body === f.body);
        if (prior) vals[f.key] = prior.value;
      }
      draw(vals);
    };
    d.oninput = update;
  }
  if (isOwner()) open('center');
  return {
    open,
    refreshProducts() {
      if (view === 'goods') reset();
    },
  };
})();
