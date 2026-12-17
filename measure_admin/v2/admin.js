window.orderAdmin = (() => {
  const M = OrderModel,
    e = escapeHtml;
  const icons = {
    orders: 'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z M8 8h8M8 12h8M8 16h5',
    goods: 'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
    categories: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 17.5h7 M17.5 14v7',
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
    `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key] || icons.orders}"/></svg>`;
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
  const writable = () => isOwner() && current().active && order.state !== '已完成';
  const operator = () => currentUser.username;
  let scope;
  const canRead = (id) => isOwner() || scope?.has(id);
  function canOpen(name) {
    if (isOwner()) return true;
    if (name === 'staff') return hasPermission('employee_view');
    if (name === 'orders') return hasPermission('order_view');
    if (name === 'companies') return hasPermission('client_manage');
    if (name === 'categories') return hasPermission('client_category_manage');
    return false;
  }
  function load() {
    raw = localStorage.getItem(M.key);
    db = raw ? JSON.parse(raw) : M.seed();
    if (raw) M.prepareClients(db);
    // Link and persist the complete directory. Apply the account scope only when reading it.
    const store = loadFullStore();
    scope = M.clientScope(db.clients, currentUser, store.subaccounts || []);
    const firstLink = !store.archiveOrdersLinked;
    M.linkOrders(db, store, catalogGoods());
    const next = JSON.stringify(db);
    if (next !== raw) localStorage.setItem(M.key, next);
    raw = next;
    if (firstLink) saveStore(store);
  }
  function save(note = '已保存') {
    if (!isOwner() && !['companies', 'categories'].includes(view)) return;
    if (!canOpen(view) || raw !== localStorage.getItem(M.key)) throw Error('其他視窗已更新資料，請重新載入頁面');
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
    const scope = view;
    for (const b of all('[data-act]', node)) {
      const k = +b.dataset.act;
      if (!pending.has(k)) continue;
      const fn = pending.get(k);
      pending.delete(k);
      b.onclick = (ev) => {
        ev.stopPropagation();
        if (scope === view && canOpen(scope)) fn(b);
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
    const scope = view;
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
      if (!submit || scope !== view || !canOpen(scope)) return;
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
    const modern = ['staff', 'companies', 'categories', 'goods'].includes(name);
    $('.admin-shell').classList.toggle('modern', modern);
    view = name;
    if (!modern && name !== 'orders') return;
    if (canOpen(name)) load();
    else if (modern) return;
    order = null;
    if (name === 'orders') {
      root = $('#order-roster');
      root.hidden = true;
      $('#order-list').hidden = false;
      orderClientFilter.value = '';
      renderOrders();
      return;
    }
    root = $('#view-' + view);
    reset();
  }
  function reset() {
    page = 1;
    filter = {};
    render();
    window.scrollTo(0, 0);
  }
  function detail(o, t = '員工名單') {
    if (!o || !canRead(o.client) || !canOpen('orders') || !canOpen('staff')) return;
    order = o;
    tab = t;
    $('#order-list').hidden = true;
    root.hidden = false;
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
  const clients = () => db.clients.filter((c) => canRead(c.id)).map((c) => [c.id, c.name + ' · ' + c.code]);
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
    if (!root || !canOpen(view) || (view === 'orders' && !order)) return;
    const content = order
      ? orderPage()
      : { staff: staffPage, companies, categories: categoriesPage, goods: goodsPage }[view]();
    root.innerHTML = content;
    bind(root);
    for (const el of all('[data-filter]', root))
      el.oninput = () => {
        const pos = el.selectionStart;
        filter[el.name] = el.value;
        if (el.name === 'category') delete filter.subcategory;
        page = 1;
        render();
        const next = $('[name="' + el.name + '"]', root);
        next.focus({ preventScroll: true });
        if (pos != null) next.setSelectionRange(pos, pos);
      };
  }
  function orderPage() {
    const tabs = ['員工名單', '服裝明細', '量身版本', '執行進度'];
    return (
      bar(
        button(
          '訂單列表',
          () => {
            order = null;
            root.hidden = true;
            $('#order-list').hidden = false;
            renderOrders();
          },
          'link',
          'back',
        ),
        state(order.state),
      ) +
      title(order.name, '', [order.number, current().name, order.people.length + ' 人'].join('  ·  ')) +
      box(
        `<div class="tabs">${tabs.map((t) => button(t, () => detail(order, t), t === tab ? 'chosen' : 'quiet')).join('')}</div>` +
          { 員工名單: () => roster(false), 服裝明細: linesPage, 量身版本: versionsPage, 執行進度: () => roster(true) }[
            tab
          ](),
      )
    );
  }
  function goOrder(id) {
    switchView('orders');
    detail(byId(db.orders, id));
  }

  const uniqueValues = (values) => [...new Set(values.filter(Boolean))];
  const categories = () => uniqueValues(db.clientCategories.map((pair) => pair.category));
  const subcategories = (category) =>
    uniqueValues(
      db.clientCategories.filter((pair) => !category || pair.category === category).map((pair) => pair.subcategory),
    );

  function companies() {
    const showOrders = hasPermission('order_view');
    const showStaff = hasPermission('employee_view');
    const accounts = loadStore().subaccounts || [];
    const maintainers = (c) =>
      accounts
        .filter((a) => c.maintainerIds.includes(a.id))
        .map((a) => a.name || a.username)
        .join('、');
    const countLink = (count, allowed, action) => (allowed ? button(count, action) : '—');
    const clients = db.clients.filter(
      (c) =>
        (!filter.category || c.category === filter.category) &&
        (!filter.subcategory || c.subcategory === filter.subcategory) &&
        (!filter.region || c.region === filter.region) &&
        matches(c.name, c.code, c.category, c.subcategory, c.region, c.remark, maintainers(c), ...c.org.map(orgText)),
    );
    return (
      title(
        '企業客戶',
        plus('新增客戶', () => companyEditor()),
      ) +
      box(
        tools(
          search('搜尋名稱、代號、單位或維護人'),
          dropdown('category', '全部一級分類', categories()),
          dropdown('subcategory', '全部二級分類', subcategories(filter.category)),
          dropdown('region', '全部地區', M.regions),
          button('重設', reset, 'quiet'),
        ) +
          list(
            ['客戶名稱 / 代號', '客戶分類', '所在地區', '維護人', '單位', '員工', '訂單', '備註', '狀態', '操作'],
            clients,
            (c) => [
              button(c.name, () => companyEditor(c), 'name') + `<small>${e(c.code)}</small>`,
              c.category
                ? `<span class="category-path">${e(c.category)} <span> / </span> ${e(c.subcategory)}</span>`
                : '未分類',
              e(c.region || '—'),
              maintainers(c)
                ? `<span class="client-remark" title="${e(maintainers(c))}">${e(maintainers(c))}</span>`
                : '<small>未指派</small>',
              button(c.org.length + ' 個', () => companyEditor(c, true)),
              countLink(db.staff.filter((p) => p.client === c.id).length + ' 人', showStaff && canRead(c.id), () => {
                switchView('staff');
                filter.client = c.id;
                render();
              }),
              countLink(db.orders.filter((o) => o.client === c.id).length + ' 單', showOrders && canRead(c.id), () => {
                switchView('orders');
                orderClientFilter.value = c.id;
                renderOrders();
              }),
              `<span class="client-remark" title="${e(c.remark)}">${e(c.remark || '—')}</span>`,
              state(c.active ? '啟用' : '已停用'),
              row(
                button('編輯', () => companyEditor(c)),
                isOwner() ? button('企業入口', () => qr(c)) : '',
                isOwner() ? button(c.active ? '停用' : '啟用', () => toggle(c)) : '',
              ),
            ],
          ),
      )
    );
  }
  function toggle(item) {
    modal(
      item.active ? '確認停用' : '確認啟用',
      `<p>${e(item.name)}</p>` + (item.active ? '停用後將暫停辦理此客戶的訂單，歷史資料仍可查閱。' : ''),
      () => {
        item.active = !item.active;
        save();
      },
      '確認',
    );
  }
  function categoriesPage() {
    const groups = categories().filter((name) => matches(name, ...subcategories(name)));
    return (
      title(
        '客戶分類',
        plus('新增分類', () => categoryEditor()),
      ) +
      box(
        tools(search('搜尋一級或二級分類'), button('重設', reset, 'quiet')) +
          list(
            ['一級分類', '二級分類', '關聯客戶', '操作'],
            groups,
            (name) => {
              const labels = subcategories(name);
              const used = db.clients.filter((c) => c.category === name).length;
              return [
                `<strong>${e(name)}</strong>`,
                `<div class="category-children">${labels.map((label) => tag(label, 'blue')).join('')}</div>`,
                used + ' 家',
                row(
                  button('編輯', () => categoryEditor(name)),
                  used ? '' : button('移除', () => removeCategory(name)),
                ),
              ];
            },
            filter.q ? '沒有符合的分類' : '尚未設定客戶分類',
          ),
      )
    );
  }

  function removeCategory(name) {
    modal(
      '移除客戶分類',
      `<p>確定移除「${e(name)}」及其二級分類？</p>`,
      () => {
        M.editCategories(
          db,
          db.clientCategories.map((pair, origin) => ({ ...pair, origin })).filter((pair) => pair.category !== name),
        );
        save('已移除分類');
      },
      '確認移除',
    );
  }

  function categoryEditor(name = '') {
    const allPairs = db.clientCategories.map((pair, origin) => ({ ...pair, origin }));
    const children = allPairs.filter((pair) => pair.category === name);
    function line(pair = {}) {
      const used = db.clients.filter((c) => c.category === pair.category && c.subcategory === pair.subcategory).length;
      const remove = used
        ? `<small>${used} 家客戶</small>`
        : button('移除', (b) => b.closest('[data-origin]').remove());
      return `<div class="flex" data-origin="${pair.origin ?? -1}">
        ${input('subcategory', pair.subcategory, 'required aria-label="二級分類" placeholder="例如：中國銀行"')}
        ${remove}
      </div>`;
    }
    const d = modal(
      name ? '編輯客戶分類' : '新增客戶分類',
      field('一級分類', input('category', name, 'required placeholder="例如：企業、學校"')) +
        bar(
          '<h3>二級分類</h3>',
          secondary(
            '新增二級分類',
            () => {
              const rows = $('.category-lines', d);
              rows.insertAdjacentHTML('beforeend', line());
              bind(rows);
              $('div:last-child input', rows).focus();
            },
            'plus',
          ),
        ) +
        `<div class="stack category-lines">${children.length ? children.map(line).join('') : line()}</div>` +
        (name ? '<small>更名會同步更新關聯客戶。已使用的分類不能移除。</small>' : ''),
      (v) => {
        if (v.category !== name && categories().includes(v.category)) throw Error('一級分類已存在，請從列表編輯該分類');
        const next = all('[data-origin]', d).map((el) => ({
          origin: +el.dataset.origin,
          category: v.category,
          subcategory: $('input', el).value,
        }));
        if (!next.length) throw Error('請至少新增一個二級分類');
        const rest = allPairs.filter((pair) => pair.category !== name);
        rest.splice(name ? children[0].origin : 0, 0, ...next);
        M.editCategories(db, rest);
        filter = {};
        page = 1;
        save('已保存客戶分類');
      },
      '保存分類',
    );
    d.classList.add('category-editor');
  }

  function companyEditor(c, focusOrg = false) {
    if (!db.clientCategories.length) {
      showToast('請先在「客戶分類」建立分類');
      return;
    }
    const regionPrompt =
      c?.region && !M.regions.includes(c.region) ? '請重新選擇（原為' + c.region + '）' : '請選擇地區';
    const childOptions = (parent) => [
      ['', parent ? '請選擇二級分類' : '請先選擇一級分類'],
      ...(parent ? subcategories(parent) : []),
    ];
    const directory = c?.org || [];
    const showStaff = isOwner() || (canRead(c?.id) && hasPermission('employee_view'));
    const accounts = loadStore().subaccounts || [];
    const assigned = (a) => c?.maintainerIds.includes(a.id);
    const choices = accounts
      .map(
        (a) => `<label class="tick">
      <input type="checkbox" name="maintainer" value="${e(a.id)}" ${assigned(a) ? 'checked' : ''} ${a.status !== 'enabled' && !assigned(a) ? 'disabled' : ''}>
      <span>${e(a.name)} <small>${e(a.username)}${a.status === 'enabled' ? '' : ' · 已停用'}</small></span>
    </label>`,
      )
      .join('');
    const maintainers = isOwner()
      ? `<div class="maintainers" role="group" aria-labelledby="maintainer-title">
          ${bar(
            row('<h3 id="maintainer-title">維護人</h3>', '<small id="maintainer-count" aria-live="polite"></small>'),
            accounts.length > 6 ? '<input type="search" placeholder="搜尋姓名或賬號" aria-label="搜尋維護人">' : '',
          )}
          <small>可多選。子賬號須同時獲指派及具備相應角色權限，才可查看此企業的訂單、員工及量體記錄。</small>
          ${choices ? `<div class="maintainer-list">${choices}<small hidden role="status">找不到符合的子賬號</small></div>` : '<p>尚無子賬號，請先到「子賬號管理」新增。</p>'}
        </div>`
      : field(
          '維護人',
          e(
            accounts
              .filter(assigned)
              .map((a) => a.name)
              .join('、') || '未指派',
          ),
        );
    const companyPeople = c ? db.staff.filter((p) => p.client === c.id) : [];
    const line = (v = {}, origin = -1) => {
      const count = companyPeople.filter((p) => p.unit === v.unit).length;
      return `<tr data-origin="${origin}">
        <td><input type="checkbox" aria-label="選取單位"></td>
        <td>${input('unit', v.unit, 'required aria-label="單位" placeholder="單位名稱"')}</td>
        <td>${showStaff ? count + ' 人' : '—'}</td>
        <td>${
          count && showStaff
            ? '<span title="請先調動員工再移除">—</span>'
            : button('移除', (b) => {
                b.closest('tr').remove();
                refresh();
              })
        }</td>
      </tr>`;
    };
    const entries = () => all('#org tbody tr', d);
    const selection = () => entries().filter((tr) => $('input[type=checkbox]', tr).checked);
    function refresh() {
      const n = entries().length,
        selected = selection().length;
      const check = $('#org-all', d);
      check.checked = n > 0 && n === selected;
      check.indeterminate = selected > 0 && selected < n;
      check.disabled = !n;
      $('#org-total', d).textContent = selected ? `已選 ${selected} / ${n} 項` : `共 ${n} 項`;
      $('#org-edit button', d).disabled = !selected;
      $('#org-empty', d).hidden = n > 0;
    }
    function append(items) {
      const body = $('#org tbody', d);
      const start = body.rows.length;
      body.insertAdjacentHTML('beforeend', items.map((item) => line(item)).join(''));
      bind(body);
      refresh();
      $('[name=unit]', body.rows[start]).focus();
    }
    const d = modal(
      c ? '編輯企業檔案' : '新增客戶',
      '<h3>基本資料</h3>' +
        `<div class="client-fields">
        ${field('客戶名稱', input('name', c?.name, 'required placeholder="例如：中國銀行澳門分行"'))}
        ${field('客戶代號', input('code', c?.code, 'required placeholder="例如：BOC_macau"'))}
        ${field('所在地區', select('region', [['', regionPrompt], ...M.regions], c?.region))}
        ${field('一級分類', select('category', [['', '請選擇一級分類'], ...categories()], c?.category))}
        ${field('二級分類', select('subcategory', childOptions(c?.category), c?.subcategory, c?.category ? 'required' : 'required disabled'))}
        ${field('備註（選填）', `<textarea name="remark" rows="1" placeholder="填寫備註">${e(c?.remark)}</textarea>`)}
      </div>` +
        maintainers +
        '<div class="org-panel">' +
        bar(
          row('<h3>單位</h3>', '<small id="org-total" aria-live="polite"></small>'),
          row(
            `<span id="org-edit">${secondary('批量修改', () => batchEdit(selection(), refresh))}</span>`,
            secondary('批量新增', () => batchAdd(append)),
            secondary('新增一行', () => append([{}]), 'plus'),
          ),
        ) +
        '<small>勾選多行可批量更名。更名會更新員工現有檔案，歷史訂單保持原名。</small>' +
        `<div class="scroll"><table id="org">
        <thead><tr><th><input id="org-all" type="checkbox" aria-label="全選單位"></th><th>單位名稱</th><th>現有員工</th><th>操作</th></tr></thead>
        <tbody>${directory.map(line).join('')}</tbody></table>
        <p id="org-empty">尚未設定單位，可新增一行或批量新增。</p>
      </div></div>`,
      (v, dialog, data) => {
        const rows = entries().map((tr) => ({
          origin: +tr.dataset.origin,
          unit: $('[name=unit]', tr).value,
        }));
        const record = M.editClient(db, c, v, rows);
        if (isOwner()) {
          const selected = new Set(data.getAll('maintainer'));
          record.maintainerIds = accounts
            .filter((a) => selected.has(a.id) && (a.status === 'enabled' || assigned(a)))
            .map((a) => a.id);
        }
        if (!c || ['category', 'subcategory', 'region'].some((k) => filter[k] && filter[k] !== v[k])) {
          filter = {};
          page = 1;
        }
        save('已保存企業檔案');
      },
      '保存檔案',
      true,
    );
    d.classList.add('client-editor');
    if (isOwner()) {
      const panel = $('.maintainers', d);
      panel.onchange = () => {
        const n = all('[name=maintainer]:checked', panel).length;
        $('#maintainer-count', panel).textContent = n ? `已選 ${n} 人` : '未指派 · 僅主賬號可查看';
      };
      panel.onchange();
      const query = $('input[type=search]', panel);
      if (query) {
        query.onkeydown = (ev) => {
          if (ev.key === 'Enter') ev.preventDefault();
        };
        query.oninput = () => {
          const term = query.value.trim().toLowerCase();
          for (const label of all('label', panel)) label.hidden = !label.textContent.toLowerCase().includes(term);
          $('[role=status]', panel).hidden = !!$('label:not([hidden])', panel);
        };
      }
    }
    const parent = $('[name=category]', d),
      child = $('[name=subcategory]', d);
    parent.onchange = () => {
      child.disabled = !parent.value;
      child.innerHTML = options(childOptions(parent.value));
    };
    $('#org', d).onchange = (ev) => {
      if (ev.target.id === 'org-all')
        for (const tr of entries()) $('input[type=checkbox]', tr).checked = ev.target.checked;
      refresh();
    };
    refresh();
    if (focusOrg) $('.org-panel', d).scrollIntoView({ block: 'start' });
  }

  function batchEdit(rows, refresh) {
    const fields = rows.map((tr) => $('[name=unit]', tr));
    const d = modal(
      '批量修改單位',
      `<p>已選 ${fields.length} 個單位。請按附表順序每行填寫一個名稱，可直接貼上 Excel 的一欄資料。</p>` +
        field(
          '單位名稱',
          `<textarea name="units" rows="7" required>${e(fields.map((el) => el.value).join('\n'))}</textarea>`,
        ),
      () => {
        const values = $('[name=units]', d)
          .value.trim()
          .split(/\r?\n/)
          .map((s) => s.trim());
        if (values.length !== fields.length || values.some((v) => !v || v.includes('\t')))
          throw Error(`請填寫 ${fields.length} 行，每行一個單位名稱`);
        if (new Set(values).size !== values.length) throw Error('單位名稱不能重複');
        fields.forEach((el, i) => {
          el.value = values[i];
          $('input[type=checkbox]', rows[i]).checked = false;
        });
        d.close();
        refresh();
      },
      '套用至附表',
    );
  }

  function batchAdd(append) {
    const d = modal(
      '批量新增單位',
      bar(
        '<small>每行一個單位，可直接從 Excel 複製一欄。</small>',
        button('下載模板', () => download('單位名單', [['單位名稱'], ['南灣分行'], ['北區分行']])),
      ) +
        field('貼上資料', '<textarea rows="6" name="rows" placeholder="南灣分行&#10;北區分行"></textarea>') +
        field('或選擇 Excel / CSV 檔案', '<input type="file" name="file" accept=".xlsx,.csv,.tsv">'),
      async (v) => {
        if (v.file.size && v.rows) throw Error('請只使用貼上或檔案其中一種方式');
        let rows;
        if (v.file.size && v.file.name.toLowerCase().endsWith('.xlsx'))
          rows = await parseXlsxRows(await v.file.arrayBuffer(), { preserveZeroPadding: true });
        else {
          const text = v.file.size ? await v.file.text() : $('[name=rows]', d).value;
          rows = text
            .replace(/^\ufeff/, '')
            .split(/\r?\n/)
            .map((s) => splitDelimitedLine(s, s.includes('\t') ? '\t' : s.includes('，') ? '，' : ','));
        }
        if (!d.open) return;
        const items = M.orgRows(rows);
        d.close();
        append(items);
      },
      '加入附表',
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
  const orgText = (p) => p.unit;
  const orgSelect = (c, p) =>
    select(
      'org',
      c.org.length ? c.org.map((g, i) => [i, orgText(g)]) : [['', '請先在企業檔案新增單位']],
      p ? c.org.findIndex((g) => g.unit === p.unit) : 0,
    );
  const visibleMemberships = (p) =>
    M.members(db, p).filter(({ order }) => order.client === p.client && canRead(order.client));
  function staffPage() {
    const showOrders = canOpen('orders');
    const people = db.staff.filter(
      (p) => canRead(p.client) && (!filter.client || filter.client === p.client) && matches(p.no, p.name, p.id, p.unit),
    );
    return (
      title('員工檔案', isOwner() ? plus('新增員工', () => addPerson()) : '') +
      box(
        tools(
          search('搜尋姓名、工號或單位'),
          dropdown('client', '全部客戶', clients()),
          button('重設', reset, 'quiet'),
        ) +
          list(['姓名 / 工號', '企業', '現單位', '參與訂單', '量身版本', '操作'], people, (p) => {
            const links = visibleMemberships(p);
            return [
              sub(p.name, p.no),
              e(client(p.client).name),
              e(p.unit),
              showOrders ? links.length : '—',
              links.reduce((n, x) => n + x.member.versions.length, 0),
              row(
                button('查看檔案', () => profile(p)),
                isOwner() ? button('調動', () => transfer(p), 'link', '', !client(p.client).active) : '',
              ),
            ];
          }),
      )
    );
  }
  function profile(p) {
    if (!canRead(p.client) || !canOpen('staff')) return;
    const showOrders = canOpen('orders');
    const links = visibleMemberships(p);
    let d;
    d = modal(
      '員工檔案 · ' + p.name,
      sub(client(p.client).name + ' · ' + p.no + ' · ' + p.gender, '永久 ID · ' + p.id) +
        bar(
          sub('現單位', orgText(p)),
          isOwner() ? button('確認調動', () => transfer(p), 'outline', '', !client(p.client).active) : '',
        ) +
        '<h3>參與訂單</h3>' +
        table(
          ['訂單', '當時單位', '擬交付單位', '進度', '量身版本'],
          links.map(({ order: o, member: m }) => [
            showOrders
              ? button(o.name, () => {
                  d.close();
                  goOrder(o.id);
                })
              : '—',
            e(m.unit),
            e(m.delivery),
            showOrders ? M.stages[m.stage] : '—',
            row(...m.versions.map((v) => button('V' + v.no, () => viewVersion(v)))) || '—',
          ]),
        ) +
        '<h3>調動記錄</h3>' +
        table(
          ['日期', '原組織', '調往', '操作人'],
          p.moves.map((a) => [a.date, e(orgText(a)), e(a.toUnit), e(a.operator)]),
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
        field('新單位', orgSelect(c, p)) +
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
          field('單位', orgSelect(c)),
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
          ['姓名', '工號', '單位'],
          people.map((p) => [checked('person', p.id, p.name), e(p.no), e(p.unit)]),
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
  const rosterHeaders = ['員工編號', '姓名', '性別', '單位'];
  function importFile(progress = false) {
    const headers = progress ? ['員工編號', '目標狀態', '日期'] : rosterHeaders;
    const d = modal(
      progress ? '導入執行進度' : '導入員工名單',
      sub(order.name, current().name + ' · ' + order.number) +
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
                : ['0001', '陳嘉儀', '女', current().org[0]?.unit || '單位名稱'],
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
          (progress ? ['no', 'stage', 'date'] : ['no', 'name', 'gender', 'unit']).map((k, i) => [k, r.values[i]]),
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
  const spec = (s) => [s.size, s.color, s.fabric, s.style].filter(Boolean).join(' · ');
  // Configured products are owned by the original catalog. Do not duplicate their
  // editable schemas in V2 storage. Existing simple products stay local until edited.
  function catalogGoods() {
    const products = (loadStore().products || []).map((p) => {
      const recordOnly = p.mode === '淨體';
      const skus = (p.skus || []).filter((s) => Boolean(s.recordOnly) === recordOnly);
      // Orders need a stable reference even for products without separately defined specifications.
      if (!skus.length) {
        skus.push({ id: 'SKU-' + p.id, size: recordOnly ? '僅記錄' : '預設規格', recordOnly });
      }
      return { ...p, shared: true, active: p.active !== false, mode: p.mode || '定製', skus };
    });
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
  function goodsPage() {
    const goods = catalogGoods().filter(
      (g) => matches(g.name, g.id, g.garmentName) && (!filter.gender || g.gender === filter.gender),
    );
    return (
      title(
        '產品配置',
        plus('創建產品', () => editProduct()),
        '按性別配置師傅量身時使用的版型和字段。',
      ) +
      box(
        tools(
          search('搜尋產品名稱、ID 或服裝來源'),
          dropdown('gender', '全部性別', genders),
          button('重設', reset, 'quiet'),
        ) +
          list(['產品名稱 / ID', '歸屬性別', '服裝來源', '適用版型', '量體字段', '操作'], goods, (g) => [
            sub(g.name, g.id),
            e(g.gender),
            e(g.garmentName || (g.shared ? '自主配置' : '原有商品')),
            g.patterns?.length ? g.patterns.length + ' 個' : e(g.pattern || '—'),
            g.fields.length + ' 項',
            button('編輯', () => editProduct(g)),
          ]),
      )
    );
  }
  const matchMember = (m) =>
    matches(m.name, person(m).no, m.unit, person(m).unit) && (!filter.stage || +filter.stage === m.stage);
  const memberTitle = (m) => m.name + ' · ' + person(m).no;
  function roster(progress) {
    const edit = writable();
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
    const actions = !isOwner()
      ? ''
      : progress
        ? row(
            secondary('匯出進度', exportRows, 'down'),
            edit ? button('導入進度', () => importFile(true), 'primary') : '',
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
          : ['員工 / 工號', '訂單單位', '現單位', '擬交付單位', '進度', '服裝', '操作'],
        members,
        (m) => {
          const p = person(m),
            v = byId(m.versions, m.version);
          const name = button(m.name, () => profile(p), 'name') + `<small>${e(p.no)}</small>`;
          const stage = tag(M.stages[m.stage], m.stage === 6 ? 'green' : m.stage ? 'blue' : '');
          const next = () => (m.stage === 0 ? choose(m) : m.stage === 2 ? measurement(m) : advance(m));
          const change =
            edit && m.stage < 6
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
                e(m.unit),
                e(p.unit),
                e(m.delivery),
                stage,
                qty,
                row(
                  change,
                  m.stage ? button('明細', () => trace(m)) : '',
                  edit && [1, 3].includes(m.stage) ? button('量身建檔', () => measurement(m)) : '',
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
    const p = person(m);
    const items = OrderGarments.items(order, p.gender);
    const limits = OrderGarments.limits(order, p.gender);
    const d = modal(
      '確認服裝 · ' + memberTitle(m),
      sub(order.name, current().name + ' · ' + p.gender) +
        limits.map((rule) => `<p>${e(rule.text)}</p>`).join('') +
        table(
          ['服裝單品', '件數', '規格'],
          items.map((g, i) => {
            const choice = m.choices[g.id];
            const skus = g.product.skus;
            const fixed = g.quantity_editable === false;
            const qty = g.default_quantity || 1;
            return [
              e(g.name),
              input(
                'q' + i,
                choice?.qty ?? (m.stage ? 0 : qty),
                `type="number" required min="0" aria-label="${e(g.name)}件數" ${fixed ? `step="${qty}" max="${qty}"` : ''}`,
              ),
              select(
                's' + i,
                skus.map((s) => [s.id, spec(s)]),
                choice?.skus[0] || skus[2]?.id,
                `aria-label="${e(g.name)}規格"`,
              ),
            ];
          }),
        ) +
        '<strong id="piece-count"></strong><small>不選的單品填 0。改選後需重新確認量身版本。</small>',
      (v) => {
        const choices = Object.fromEntries(items.map((g, i) => [g.id, { qty: +v['q' + i], skus: [v['s' + i]] }]));
        const changed = M.select(order, m, p, choices);
        save(changed ? '已確認 ' + M.count(m.lines) + ' 件' : '選擇相同，未重複加件');
      },
      '提交確認',
      true,
    );
    d.oninput = () => {
      const count = items.reduce(
        (n, g, i) => n + (g.product.mode === '淨體' ? 0 : Number($('[name=q' + i + ']', d).value)),
        0,
      );
      $('#piece-count', d).textContent = '實物合計 ' + count + ' 件';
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
        .map(([k, v]) => (byId(order.garments, k)?.name || '已移除單品') + ' × ' + v.qty)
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
          order.number,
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
        isOwner() ? secondary('匯出明細', exportLines, 'down') : '',
      ) +
      list(['員工', '商品 / SKU', '選擇來源', '規格', '件數', '採用版本', '操作'], lines, ({ m, l, v }) => [
        sub(m.name, person(m).no),
        sub(l.name, l.sku.id),
        e(l.label),
        sub(l.sku.size, [l.sku.color, l.sku.fabric].filter(Boolean).join(' · ')),
        l.qty,
        v ? button('V' + v.no + (m.production ? ' · 生產' : ''), () => viewVersion(v)) : '—',
        button('追溯', () => trace(m)),
      ])
    );
  }
  const versions = (p) =>
    visibleMemberships(p)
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
    const p = byId(db.staff, v.person);
    const sourceOrder = byId(db.orders, v.order);
    if (!p || !sourceOrder || !canOpen('staff') || !canRead(p.client) || sourceOrder.client !== p.client) return;
    const source = versions(p).find((x) => x.id === v.source);
    const showOrders = canOpen('orders');
    modal(
      '量身版本 V' + v.no + ' · ' + byId(db.staff, v.person).name,
      sub((showOrders ? sourceOrder.name + ' · ' : '') + v.date + ' · ' + v.operator, v.id) +
        (source
          ? button('複製自 ' + (showOrders ? byId(db.orders, source.order).name + ' ' : '') + 'V' + source.no, () =>
              viewVersion(source),
            )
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
  return {
    open,
    syncOrders: load,
    clients() {
      const directory = readClientDirectory();
      const allowed = assignedClients();
      return allowed ? directory.filter((c) => allowed.has(c.id)) : directory;
    },
    hasMembers: (id) => db.orders.some((o) => o.recordId === id && o.people.length),
    roster(id) {
      if (!canOpen('orders') || !canOpen('staff')) return;
      load();
      const selected = db.orders.find((o) => o.recordId === id);
      if (selected) detail(selected);
    },
    refreshProducts() {
      if (view === 'goods') reset();
    },
  };
})();
if (currentUser) window.orderAdmin.open(document.querySelector('.nav button.is-active')?.dataset.view);
