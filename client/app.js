const views = document.querySelectorAll(".view");
const flowSteps = document.querySelectorAll(".flow-stepper li");
const resetSteps = document.querySelectorAll(".reset-stepper li");
const flowPages = document.querySelectorAll(".flow-page");
const resetPages = document.querySelectorAll(".reset-page");
const appointmentDialog = document.getElementById("my-appointments-dialog");
const appointmentTrigger = document.getElementById("my-appointments");
const appointmentStatus = document.getElementById("my-appointments-status");
const flowResult = document.getElementById("flow-result");
let currentEmployee = null;
let resetCodeSent = false;
let signatureDirty = false;

let selectedAfterSaleId = "";
let selectedAfterSaleOrderId = "";
let afterSaleListScrollY = 0;
const appointmentSelectorState = { address: "", date: "", slotId: "", calendarMonth: "", calendarOpen: false };
const sharedAdminStoreKey = "mc-measure-admin-prototype-state";
const styleGallery = {
  "full-outfit": { name: "整套制服", images: ["./assets/model-full-outfit.svg", "./assets/model-full-outfit-detail.svg", "./assets/model-full-outfit-back.svg"], captions: ["正面全套上身效果", "面料與搭配細節", "背面版型效果"] },
  shirt: { name: "襯衫", images: ["./assets/model-shirt.svg", "./assets/model-shirt.svg#detail"] , captions: ["正面上身效果", "領口與門襟細節"] },
  jacket: { name: "西裝外套", images: ["./assets/model-jacket.svg", "./assets/model-jacket.svg#detail"], captions: ["正面上身效果", "修身肩線細節"] },
  trousers: { name: "西褲", images: ["./assets/model-trousers.svg", "./assets/model-trousers.svg#detail"], captions: ["正面穿着效果", "褲腰與褲腳細節"] },
  skirt: { name: "半裙", images: ["./assets/model-trousers.svg", "./assets/model-trousers.svg#detail"], captions: ["搭配示意效果", "面料與腰頭細節"] },
  vest: { name: "馬甲", images: ["./assets/model-jacket.svg", "./assets/model-jacket.svg#detail"], captions: ["搭配示意效果", "前襟細節"] },
};
let styleModalState = { key: "", index: 0 };

function escapeClientHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function maskPhone(phone) {
  const value = String(phone || "");
  return value ? `${value.slice(0, 4)} **** ${value.slice(-4)}` : "未提供手機號";
}

const entryQuery = new URLSearchParams(location.search);
const isDemo = entryQuery.get("demo") === "1";
const storage = isDemo ? sessionStorage : localStorage;
const directoryKey = OrderModel.key;
let session = null;
let account = null;
let lastOrderKey = "";
const drafts = new Map();

function loadSharedAdminStore() {
  return JSON.parse(storage.getItem(sharedAdminStoreKey));
}

function directory() {
  return JSON.parse(storage.getItem(directoryKey));
}

// Keep existing demo sessions intact. New sessions include two completed orders
// with service records so the cross-order list can be tried immediately.
function addDemoHistory(db, store) {
  if (store.orders.some(order => order.order_id === "BOC-25-AW")) return;
  const person = db.staff.find(p => p.client === "BOC" && p.no === "0017");
  for (const [season, label, received, garments] of [
    ["AW", "秋冬裝", "2025-11-20", [["西褲", 2, "藏青", "秋冬厚款", "定製"], ["西裝外套", 1, "藏青", "單排扣", "定製"]]],
    ["SS", "夏裝", "2025-06-16", [["西褲", 2, "藏青", "夏季薄款", "定製"], ["短袖襯衫", 3, "白色", "尖領", "40 碼"]]],
  ]) {
    const number = "BOC-25-" + season;
    const order = { id: number, order_id: number, client_id: "BOC", company_name: "中銀 2025 " + label, garments: [], after_sale_products: [] };
    const archive = { id: number, recordId: number, number, name: order.company_name, client: "BOC", date: received, state: "已完成", people: [] };
    OrderModel.attach(archive, person);
    const member = archive.people[0];
    member.stage = 6;
    member.received_at = received;
    garments.forEach(([name, qty, color, style, size], index) => {
      const id = number + "-" + (index + 1);
      order.garments.push({ id, name, gender: person.gender, default_quantity: qty });
      order.after_sale_products.push({ garment_id: id, limit: 1 });
      member.lines.push({ source: id, name, qty, sku: { id, color, style, size } });
    });
    const winter = season === "AW";
    const created = winter ? "2025-11-24 09:30:00" : "2025-06-20 11:00:00";
    const garment = order.garments[winter ? 0 : 1];
    const item = { garment_id: garment.id, garment_name: garment.name, quantity: 1, demand: winter ? "褲腳縮短 2 cm" : "更換大一碼" };
    store.afterSales.push({
      id: winter ? "AS20251124001" : "AS20250620001", order_id: number, employee_id: person.no,
      employee_name: person.name, employee_gender: person.gender, employee_unit: person.unit,
      source: "employee", created_at: created, updated_at: created, items: [item],
      status: winter ? "提交售後" : "完成派送",
      ...(!winter && { receipt: { operator: "澳門門市", received_at: created, items: [item] } }),
    });
    db.orders.push(archive);
    store.orders.push(order);
  }
  storage.setItem(directoryKey, JSON.stringify(db));
  storage.setItem(sharedAdminStoreKey, JSON.stringify(store));
}

function initializeData() {
  const existing = loadSharedAdminStore();
  const db = directory();
  if (db && existing) return;
  if (db || existing?.archiveOrdersLinked) throw Error("訂單與員工檔案資料不完整，請聯絡管理員核對。");
  const store = existing || MeasureWorkflow.normalize(MeasureWorkflow.seedStore());
  const initial = OrderModel.seed();
  if (!existing) {
    if (isDemo) {
      // A separate tab session allows both seasons to be edited without
      // reopening completed orders in the shared directory.
      const person = initial.staff.find(p => p.client === "BOC" && p.no === "0017");
      Object.assign(person, { height_cm: "165", weight_kg: "55", phone: "+85361234567" });
      for (const order of initial.orders.filter(o => o.client === "BOC")) {
        order.state = "辦理中";
        order.people = order.people.filter(m => m.person !== person.id);
        OrderModel.attach(order, person);
      }
    }
    OrderModel.linkOrders(initial, store, []);
    if (isDemo) {
      for (const order of store.orders.filter(o => o.client_id === "BOC")) {
        order.after_sale_products = order.garments.map(g => ({ garment_id: g.id, limit: 2 }));
        for (const slot of store.appointmentSlots.filter(s => s.order_id === "ORDER001")) {
          store.appointmentSlots.push({ ...slot, id: clientUid("APS"), order_id: order.order_id });
        }
      }
    }
    storage.setItem(sharedAdminStoreKey, JSON.stringify(store));
  } else {
    // An existing V1 installation has no archive yet. Leave its orders intact
    // until the admin opens the directory and runs the normal linking step.
    for (const id of new Set(existing.orders.map(o => o.client_id).filter(Boolean))) {
      if (!initial.clients.some(c => c.id === id)) {
        initial.clients.push({ id, name: id, active: true, org: (existing.departments || []).map(unit => ({ unit })) });
      }
    }
  }
  storage.setItem(directoryKey, JSON.stringify(initial));
}

function entryClient() {
  const orderId = entryQuery.get("order");
  const order = orderId && registrationOrder(orderId);
  return entryQuery.get("client") ?? (order?.client_id || "");
}

function renderCompanies() {
  const fixed = entryClient();
  const clients = directory().clients.filter(c => c.active && (!fixed || c.id === fixed));
  const options = clients.map(c => `<option value="${escapeClientHtml(c.id)}">${escapeClientHtml(c.name)}</option>`).join("");
  for (const select of document.querySelectorAll('select[name$="client_id"]')) {
    const value = select.value;
    select.innerHTML = options;
    if (clients.some(c => c.id === value)) select.value = value;
    select.disabled = !clients.length;
  }
  if (!clients.length || (entryQuery.has("client") && !fixed)) throw Error("此企業入口已失效，請聯絡管理員。");
  renderUnits();
}

function renderUnits() {
  const id = document.getElementById("registration-client-select").value;
  const client = directory().clients.find(c => c.id === id);
  const units = document.getElementById("registration-department-select");
  units.innerHTML = (client?.org || []).map(({unit}) => `<option>${escapeClientHtml(unit)}</option>`).join("");
  if (!units.options.length) units.innerHTML = '<option value="">請聯絡管理員設定單位</option>';
}

function openRegistration() {
  document.getElementById("registration-client-select").value = document.querySelector('[name="client_id"]').value;
  renderUnits();
  switchView("register");
}

function identify(clientId, no, store = loadSharedAdminStore()) {
  const db = directory();
  const fixed = entryClient();
  if (!db || !store || (fixed && clientId !== fixed)) return null;
  return EmployeeOrders.resolve(db, store, clientId, no);
}

function refreshAccount(store = loadSharedAdminStore()) {
  if (!session) return false;
  const found = identify(session.clientId, session.no, store);
  if (!found || found.person.id !== session.id || found.person.name !== session.name) {
    logout();
    showNotice(document.getElementById("login-result"), "error", "請重新登入", "企業或員工資料已變更。");
    return false;
  }
  account = found;
  for (const key of drafts.keys()) if (!account.links.some(l => l.key === key)) drafts.delete(key);
  return true;
}

function asEmployee(link, store) {
  const { employee: row, order, member, key } = link;
  const info = EmployeeOrders.summary(link, store, MeasureWorkflow);
  const p = account.person;
  return {
    key, orderId: order.order_id, employeeId: p.no, name: p.name, gender: p.gender, department: row.unit_name || p.unit,
    phone: row.phone || p.phone || "", email: row.email || p.email || "",
    height: row.height_cm || p.height_cm || "", weight: row.weight_kg || p.weight_kg || "",
    ...info, lines: member?.lines || [],
  };
}

function activeLink(store) {
  if (!currentEmployee || !refreshAccount(store)) return null;
  const link = account.links.find(l => l.key === currentEmployee.key);
  if (!link) {
    showChoices("此訂單已不可用，請重新選擇。");
    return null;
  }
  return link;
}

function saveRecord(store, link) {
  store.employees ||= [];
  if (!store.employees.includes(link.employee)) store.employees.push(link.employee);
  storage.setItem(sharedAdminStoreKey, JSON.stringify(store));
}

function registrationOrder(orderId) {
  return loadSharedAdminStore()?.orders.find(o => o.order_id === orderId);
}

function nowClientText() {
  return new Date().toLocaleString("zh-CN", { hour12: false }).replaceAll("/", "-");
}

function clientUid(prefix) {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
}

function renderChoices(store) {
  const { person, client, links } = account;
  document.getElementById("company-title").textContent = client.name + (isDemo ? " · 示例" : "");
  document.getElementById("employee-caption").textContent = [person.name, person.no, person.unit].filter(Boolean).join(" · ");
  const list = document.getElementById("order-choices");
  const focused = list.contains(document.activeElement) && document.activeElement.dataset.chooseOrder;
  const entries = links.map(link => ({ link, ...EmployeeOrders.summary(link, store, MeasureWorkflow) }));
  entries.sort((a, b) => Number(a.closed) - Number(b.closed) || String(b.link.archive?.date || "").localeCompare(a.link.archive?.date || ""));
  list.innerHTML = entries.length ? `<p class="choice-count">選擇訂單 <span>${entries.length}</span></p>` + entries.map(({link, stage, closed, appointment, confirmed}) => {
    const { order, archive } = link;
    const recent = link.key === lastOrderKey;
    const booked = (store.appointments || []).find(b => b.order_id === order.order_id && b.employee_id === person.no && b.status === "booked");
    const slot = booked && store.appointmentSlots?.find(s => s.id === booked.slot_id && s.order_id === order.order_id);
    const time = slot ? clientAppointmentTime(slot) : appointment;
    let status = confirmed ? "待預約" : "待確認服裝";
    if (closed) status = "已完成";
    else if (stage >= 3) status = MeasureWorkflow.forward[stage - 1];
    else if (confirmed && (time || stage === 2)) status = "已預約";
    if (confirmed || closed) drafts.delete(link.key);
    let note = confirmed ? "選擇量身時間" : "確認服裝款式與數量";
    if (closed) note = "查看服裝明細與售後";
    else if (stage >= 3) note = "查看交付進度";
    else if (drafts.has(link.key)) note = "繼續填寫服裝確認";
    else if (time) note = "量身預約 · " + time;
    return `<button type="button" class="order-choice" ${recent ? 'aria-current="true"' : ""} data-choose-order="${escapeClientHtml(order.order_id)}">
      ${recent ? '<span class="recent-order">剛才查看</span>' : ""}
      <span class="choice-top"><strong>${escapeClientHtml(order.company_name)}</strong><span class="choice-status ${closed ? "done" : ""}">${escapeClientHtml(status)}</span></span>
      <span class="choice-meta">${escapeClientHtml([archive?.date, order.order_id].filter(Boolean).join(" · "))}</span>
      <span class="choice-bottom"><span>${escapeClientHtml(note)}</span><span aria-hidden="true">→</span></span>
    </button>`;
  }).join("") : '<div class="empty-state"><strong>暫無可辦理的訂單</strong><span>企業將你加入訂單名單後，訂單會顯示在這裡。</span></div>';
  if (!document.getElementById("service-panel").hidden) renderAfterSaleList(document.getElementById("all-service-records"));
  if (focused) [...list.querySelectorAll("button")].find(b => b.dataset.chooseOrder === focused)?.focus({preventScroll: true});
}

function saveDraft() {
  if (!currentEmployee || currentEmployee.confirmed || currentEmployee.closed) return;
  const form = document.getElementById("confirm-form");
  if (!form.dataset.edited) return;
  const page = [...flowPages].findIndex(page => page.classList.contains("is-active"));
  drafts.set(currentEmployee.key, {
    fields: Object.fromEntries(new FormData(form)), skus: getSelectedSkus(), page: Math.min(page, 2),
  });
}

function restoreDraft(employee) {
  const draft = drafts.get(employee.key);
  if (!draft || employee.confirmed || employee.closed) return;
  const form = document.getElementById("confirm-form");
  form.dataset.edited = "1";
  for (const name of ["height_cm", "weight_kg", "phone", "email", "is_pregnant"]) form.elements[name].value = draft.fields[name];
  form.elements.is_pregnant.dispatchEvent(new Event("change"));
  for (const row of form.querySelectorAll(".sku-row")) {
    const choice = row.querySelector('[name="sku"]');
    const sku = draft.skus.find(s => s.skuId === choice.value);
    if (!sku) continue;
    choice.checked = true;
    choice.dispatchEvent(new Event("input", { bubbles: true }));
    const qty = row.querySelector(".sku-qty");
    if (!qty.readOnly) qty.value = sku.quantity || "";
  }
  updateSkuTotal();
  const data = getConfirmFormData();
  const page = validateInfo(data) ? 0 : draft.page === 2 && !data.isPregnant && validateSku() ? 1 : draft.page;
  if (page === 2) renderSummary(document.getElementById("confirm-summary"), data);
  setFlowPage(page);
}

function clearOrder() {
  currentEmployee = null;
  selectedAfterSaleId = "";
  selectedAfterSaleOrderId = "";
  afterSaleListScrollY = 0;
  document.getElementById("client-after-sale-dialog").close();
  appointmentDialog.close();
  closeAppointmentModal();
  closeStyleModal();
  document.body.classList.remove("calendar-open");
  appointmentSelectorState.calendarOpen = false;
  document.getElementById("confirm-form").reset();
  delete document.getElementById("confirm-form").dataset.edited;
  clearSignature();
  for (const id of ["locked-summary", "completed-summary", "confirm-summary", "client-after-sale-detail", "client-return-items", "client-appointment-slots", "client-appointment-records", "client-after-sale-records", "client-order-cards"]) {
    document.getElementById(id).replaceChildren();
  }
}

function logout() {
  document.getElementById("all-service-records").replaceChildren();
  drafts.clear();
  session = account = null;
  lastOrderKey = "";
  clearOrder();
  document.getElementById("order-choices").replaceChildren();
  document.getElementById("registration-form").reset();
  document.getElementById("registration-result").hidden = true;
  document.getElementById("client-after-sale-form").reset();
  document.getElementById("login-result").hidden = true;
  document.querySelector('[name="password"]').value = "";
  switchView("login");
}

function showChoices(message = "", section = "orders") {
  const store = loadSharedAdminStore();
  if (!refreshAccount(store)) return;
  clearOrder();
  const notice = document.getElementById("choice-notice");
  notice.hidden = !message;
  if (message) showNotice(notice, "", "請核對訂單", message);
  const service = section === "service";
  document.getElementById("order-choices").hidden = service;
  document.getElementById("service-panel").hidden = !service;
  if (!service) document.getElementById("all-service-records").replaceChildren();
  document.getElementById("choices-title").textContent = service ? "我的售後" : "我的訂單";
  document.querySelectorAll("[data-section]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.section === section));
  });
  renderChoices(store);
  switchView("choices");
  document.getElementById("choices-title").focus({preventScroll: true});
}

function openOrder(number) {
  const store = loadSharedAdminStore();
  if (!refreshAccount(store)) return;
  const link = account.links.find(l => l.order.order_id === number);
  if (!link) return showChoices("此訂單已不可用，請選擇其他訂單。");
  clearOrder();
  lastOrderKey = link.key;
  const employee = asEmployee(link, store);
  resetFlowForEmployee(employee);
  restoreDraft(employee);
  renderOrderHeading(link);
  switchView("orders");
  document.getElementById("orders-title").focus({preventScroll: true});
}

function renderOrderHeading(link) {
  document.getElementById("active-order-name").textContent = link.order.company_name;
  document.getElementById("orders-title").textContent = link.order.company_name;
  document.getElementById("order-number").textContent = [account.client.name, link.order.order_id].join(" · ");
  updateNavigation(document.getElementById("view-orders").classList.contains("is-active"));
  if (currentEmployee.signature) {
    renderSummary(document.getElementById("locked-summary"), { ...currentEmployee.signature, employee: currentEmployee }, true);
  } else {
    const rows = currentEmployee.lines.map(line => `<div><strong>${escapeClientHtml(line.name)}</strong><span>${escapeClientHtml(line.sku?.size)}</span><em>${escapeClientHtml(line.qty)} 件</em></div>`);
    document.getElementById("locked-summary").innerHTML = rows.length ? `<div class="sku-confirm-list">${rows.join("")}</div>` : '<p>此訂單沒有服裝明細。</p>';
  }
}

function getEmployeeOrders() {
  return currentEmployee ? account.links.filter(l => l.key === currentEmployee.key).map(l => l.order) : [];
}

function getEmployeeAfterSaleRecords() {
  return EmployeeOrders.afterSales(account, loadSharedAdminStore(), currentEmployee?.orderId);
}

function afterSaleStatusClass(status) {
  if (["門市收貨", "已下單到工廠", "工廠交付，待派送"].includes(status)) return "processed";
  if (status === "完成派送") return "completed";
  return "registered";
}

function renderClientOrders() {
  const profile = document.getElementById("client-profile-card");
  const cards = document.getElementById("client-order-cards");
  const records = document.getElementById("client-after-sale-records");
  const startAfterSale = document.getElementById("client-start-after-sale");
  const employeeOrders = getEmployeeOrders();
  startAfterSale.hidden = !employeeOrders.length;
  if (!currentEmployee) {
    profile.innerHTML = '<div class="empty-state"><strong>請先登入</strong><span>登入後即可查看訂單、售後申請及量身預約。</span></div>';
    cards.innerHTML = '<button class="primary-action" type="button" data-jump="login">前往登入</button>';
    records.innerHTML = "";
    return;
  }

  profile.innerHTML = `<div><span>當前員工</span><strong>${escapeClientHtml(currentEmployee.employeeId)} · ${escapeClientHtml(currentEmployee.name)}</strong></div><div><span>性別 / 訂單單位</span><strong>${escapeClientHtml(currentEmployee.gender)} / ${escapeClientHtml(currentEmployee.department)}</strong></div>`;
  const store = loadSharedAdminStore();
  const employee = store.employees?.find(item => item.employee_id === currentEmployee.employeeId && item.order_id === currentEmployee.orderId) || {};
  cards.innerHTML = employeeOrders.length ? employeeOrders.map((order) => `
    <article class="client-order-card">
      <div class="button-row">
        <button class="${currentEmployee.confirmed || currentEmployee.closed ? "secondary" : "primary"}-action" type="button" data-open-confirmation>${currentEmployee.confirmed || currentEmployee.closed ? "查看服裝明細" : "服裝確認"}</button>
        <button class="${currentEmployee.confirmed && !currentEmployee.closed ? "primary" : "secondary"}-action" type="button" data-open-appointment="${escapeClientHtml(order.order_id)}">${currentEmployee.closed || currentEmployee.stage >= 3 ? "預約記錄" : "量身預約"}</button>
      </div>
      ${currentEmployee.appointment ? `<p>檔案預約時間：${escapeClientHtml(currentEmployee.appointment)}</p>` : ""}
      ${renderWorkflow(MeasureWorkflow.forward, currentEmployee.stage ?? MeasureWorkflow.progress(store, employee), "訂單執行進度")}
      ${currentEmployee.delivery || employee?.estimated_delivery_date ? `<p class="estimated-delivery">預計交付日期：<strong>${escapeClientHtml(currentEmployee.delivery || employee.estimated_delivery_date)}</strong></p>` : ""}
      ${(employee?.order_progress_history || []).length ? `<details class="order-progress-history"><summary>訂單進度更新記錄（${employee.order_progress_history.length}）</summary><ol>${[...employee.order_progress_history].reverse().map(item => `<li><strong>${escapeClientHtml(item.status)}</strong><span>${escapeClientHtml(item.changed_at)} · ${escapeClientHtml(item.operator || "管理後台")}</span>${item.estimated_delivery_date ? `<span>預計交付日期：${escapeClientHtml(item.estimated_delivery_date)}</span>` : ""}</li>`).join("")}</ol></details>` : ""}
    </article>`).join("") : '<div class="empty-state"><strong>暫無可選訂單</strong><span>請聯絡工作人員核對員工的歸屬訂單。</span></div>';

  renderAfterSaleList(records);
}

function renderAfterSaleList(records) {
  const employeeRecords = getEmployeeAfterSaleRecords();
  records.innerHTML = employeeRecords.length ? employeeRecords.map((record) => {
    const completed = Math.max(0, MeasureWorkflow.after.indexOf(record.status) + 1);
    const title = (record.items || []).map(item => item.garment_name + " × " + item.quantity).join("、");
    return `<button type="button" class="after-sale-record-card after-sale-list-item" data-open-after-sale="${escapeClientHtml(record.id)}" data-service-order="${escapeClientHtml(record.order_id)}">
      <span class="after-sale-list-head"><strong>${escapeClientHtml(title || record.id)}</strong><span class="after-sale-list-arrow" aria-hidden="true">›</span></span>
      <span class="after-sale-list-meta">${escapeClientHtml([record.orderName, record.order_id].filter(Boolean).join(" · "))}</span>
      <span class="after-sale-list-meta">申請編號：${escapeClientHtml(record.id)}</span>
      <span class="after-sale-list-meta">提交時間：${escapeClientHtml(record.created_at)}</span>
      <span class="after-sale-list-progress"><span>目前進度</span><span class="after-sale-status status-${afterSaleStatusClass(record.status)}">${escapeClientHtml(record.status)}</span><span class="after-sale-step-count">${record.status === "已關閉" ? "已結束" : `${completed} / ${MeasureWorkflow.after.length}`}</span></span>
      <span class="after-sale-mini-progress" aria-hidden="true">${MeasureWorkflow.after.map((_, index) => `<span class="${index < completed ? "done" : ""}"></span>`).join("")}</span>
      ${record.estimated_delivery_date ? `<span class="after-sale-list-meta">預計交付日期：<strong>${escapeClientHtml(record.estimated_delivery_date)}</strong></span>` : ""}
      <span class="after-sale-list-link">查看申請詳情</span>
    </button>`;
  }).join("") : '<div class="empty-state"><strong>暫無售後申請</strong><span>提交退換或改衫申請後，可在這裡查看進度。</span></div>';
}

function renderClientAfterSaleDetail() {
  const target = document.getElementById("client-after-sale-detail");
  const record = getEmployeeAfterSaleRecords().find(item => item.id === selectedAfterSaleId &&
    (currentEmployee || item.order_id === selectedAfterSaleOrderId));
  if (!record) {
    target.innerHTML = '<div class="empty-state"><strong>申請記錄不存在或已更新</strong><span>請返回我的訂單重新選擇。</span></div>';
    return;
  }
  target.innerHTML = `<article class="after-sale-record-card after-sale-detail-card">
    <div class="record-card-head"><h2>${escapeClientHtml(record.id)}</h2><span class="after-sale-status status-${afterSaleStatusClass(record.status)}">${escapeClientHtml(record.status)}</span></div>
    <p>${escapeClientHtml(record.orderName)}</p>
    <p>訂單號：${escapeClientHtml(record.order_id)}</p><p>提交時間：${escapeClientHtml(record.created_at)}</p>
    ${record.status === "已關閉" ? "<p>此售後申請已全部關閉。</p>" : renderWorkflow(MeasureWorkflow.after, Math.max(0, MeasureWorkflow.after.indexOf(record.status) + 1), "完整售後進度")}
    ${record.estimated_delivery_date ? `<p class="estimated-delivery">預計交付日期：<strong>${escapeClientHtml(record.estimated_delivery_date)}</strong></p>` : ""}
    ${record.status === "提交售後" ? '<p class="after-sale-detail-tip">請攜帶以下服裝到門市退還，等待現場簽收。</p>' : ""}
    <section class="after-sale-detail-section"><h3>退換明細</h3><div class="record-item-list">${(record.items || []).map(item => `<div><strong>${escapeClientHtml(item.garment_name)}${item.closed ? " · 已關閉" : ""}</strong>${item.closed ? `<span>關閉原因：${escapeClientHtml(item.closed.reason)}</span>` : ""}<div class="return-quantity-pair"><span>申請數量<strong>${escapeClientHtml(item.quantity || 0)} 件</strong></span><span>簽收數量<strong>${escapeClientHtml(MeasureWorkflow.receivedLabel(record, item))}</strong></span></div><span class="after-sale-long-text">修改要求：${escapeClientHtml(item.demand || "-")}</span></div>`).join("")}</div></section>
    <section class="after-sale-detail-section"><h3>申請備註</h3><p class="after-sale-long-text">${escapeClientHtml(record.remark || "無補充備註")}</p></section>
    ${record.receipt ? `<section class="after-sale-detail-section"><h3>門市簽收</h3><p>最近簽收人：${escapeClientHtml(record.receipt.operator)}</p><p>最近簽收時間：${escapeClientHtml(record.receipt.received_at)}</p><p class="after-sale-long-text">簽收備註：${escapeClientHtml(record.receipt.remark || "無補充備註")}</p></section>` : ""}
  </article>`;

}

function clientAppointmentBookings(store, slotId) {
  return (store?.appointments || []).filter((item) => item.slot_id === slotId && item.status === "booked");
}

function clientAppointmentTime(slot) {
  return `${slot.date} ${slot.start_time}–${slot.end_time}`;
}

function employeeBookedAppointments(store, orderId) {
  if (!currentEmployee) return [];
  const orderSlots = (store?.appointmentSlots || []).filter((slot) => clientSlotOrderId(slot, store) === orderId);
  const slotIds = new Set(orderSlots.map((slot) => slot.id));
  return (store?.appointments || []).filter((item) => item.employee_id === currentEmployee.employeeId && item.status === "booked" && (item.order_id ? item.order_id === orderId : slotIds.has(item.slot_id)));
}

function clientSlotOrderId(slot, store) {
  if (slot.order_id) return slot.order_id;
  return store?.orders?.length === 1 ? store.orders[0].order_id : "";
}

function appointmentMonthLabel(monthValue) {
  const [year, month] = monthValue.split("-").map(Number);
  return `${year} 年 ${month} 月`;
}

function renderAppointmentCalendar(dates) {
  const months = [...new Set(dates.map((date) => date.slice(0, 7)))].sort();
  if (!months.includes(appointmentSelectorState.calendarMonth)) {
    appointmentSelectorState.calendarMonth = appointmentSelectorState.date?.slice(0, 7) || months[0];
  }
  const monthValue = appointmentSelectorState.calendarMonth;
  const [year, month] = monthValue.split("-").map(Number);
  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const availableDates = new Set(dates);
  const cells = Array.from({ length: firstWeekday }, () => '<span class="appointment-calendar-day is-empty"></span>');
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = `${monthValue}-${String(day).padStart(2, "0")}`;
    const enabled = availableDates.has(date);
    cells.push(`<button class="appointment-calendar-day ${appointmentSelectorState.date === date ? "is-selected" : ""}" type="button" data-select-appointment-date="${date}" ${enabled ? "" : "disabled"} aria-label="${date}">${day}</button>`);
  }
  const monthIndex = months.indexOf(monthValue);
  return `<div class="appointment-calendar">
    <div class="appointment-calendar-head">
      <button type="button" data-calendar-month="${months[monthIndex - 1] || ""}" ${monthIndex <= 0 ? "disabled" : ""} aria-label="上一個月">‹</button>
      <strong>${appointmentMonthLabel(monthValue)}</strong>
      <button type="button" data-calendar-month="${months[monthIndex + 1] || ""}" ${monthIndex < 0 || monthIndex >= months.length - 1 ? "disabled" : ""} aria-label="下一個月">›</button>
    </div>
    <div class="appointment-calendar-week"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div>
    <div class="appointment-calendar-grid">${cells.join("")}</div>
  </div>`;
}

function showAppointmentModal(title, message, tone = "success", buttonLabel = "知道了") {
  const modal = document.getElementById("appointment-modal");
  document.getElementById("appointment-modal-title").textContent = title;
  document.getElementById("appointment-modal-message").textContent = message;
  modal.dataset.tone = tone;
  modal.querySelector(".appointment-modal-icon").textContent = tone === "notice" ? "i" : "✓";
  modal.querySelector("button[data-close-appointment-modal]").textContent = buttonLabel;
  modal.hidden = false;
  document.body.classList.add("modal-open");
  modal.querySelector("button[data-close-appointment-modal]").focus();
}

function closeAppointmentModal() {
  document.getElementById("appointment-modal").hidden = true;
  document.body.classList.remove("modal-open");
}

function renderStyleGallery() {
  const gallery = styleGallery[styleModalState.key];
  if (!gallery) return;
  const index = styleModalState.index;
  document.getElementById("style-modal-title").textContent = `${gallery.name}樣式`;
  const image = document.getElementById("style-modal-image");
  image.src = gallery.images[index];
  image.alt = `${gallery.name}${gallery.captions[index]}`;
  document.getElementById("style-modal-caption").textContent = gallery.captions[index];
  document.getElementById("style-modal-counter").textContent = `${index + 1} / ${gallery.images.length}`;
  document.getElementById("style-gallery-dots").innerHTML = gallery.images.map((_, dotIndex) => `<button type="button" class="style-gallery-dot ${dotIndex === index ? "is-active" : ""}" data-style-index="${dotIndex}" aria-label="第 ${dotIndex + 1} 張圖片"></button>`).join("");
}

function openStyleModal(key) {
  if (!styleGallery[key]) return;
  styleModalState = { key, index: 0 };
  renderStyleGallery();
  const modal = document.getElementById("style-modal");
  modal.hidden = false;
  document.body.classList.add("modal-open");
  modal.querySelector(".style-modal-close").focus();
}

function closeStyleModal() {
  document.getElementById("style-modal").hidden = true;
  document.body.classList.remove("modal-open");
}

appointmentTrigger.addEventListener("click", () => {
  syncClientOrderProgress();
  if (!currentEmployee || !document.getElementById("view-appointments").classList.contains("is-active")) return;
  appointmentStatus.textContent = "";
  appointmentDialog.showModal();
});

document.getElementById("close-my-appointments").addEventListener("click", () => appointmentDialog.close());
appointmentDialog.addEventListener("close", () => {
  if (document.getElementById("view-appointments").classList.contains("is-active")) {
    appointmentTrigger.focus({ preventScroll: true });
  }
});

function openAppointmentView(orderId) {
  if (orderId !== currentEmployee?.orderId || !activeLink(loadSharedAdminStore())) return;
  appointmentSelectorState.address = "";
  appointmentSelectorState.date = "";
  appointmentSelectorState.slotId = "";
  appointmentSelectorState.calendarMonth = "";
  appointmentSelectorState.calendarOpen = false;
  switchView("appointments");
}

function renderClientAppointments() {
  const profile = document.getElementById("appointment-profile-card");
  const slotList = document.getElementById("client-appointment-slots");
  const recordList = document.getElementById("client-appointment-records");
  const store = loadSharedAdminStore();
  if (!currentEmployee) {
    profile.innerHTML = '<div class="empty-state"><strong>請先登入</strong><span>登入後即可查看可預約時段並登記。</span></div>';
    slotList.innerHTML = '<button class="primary-action" type="button" data-jump="login">前往登入</button>';
    recordList.innerHTML = "";
    return;
  }
  const appointmentOrderId = currentEmployee.orderId;
  const appointmentOrder = store?.orders?.find(order => order.order_id === appointmentOrderId);
  profile.innerHTML = `<div><span>預約員工</span><strong>${escapeClientHtml(currentEmployee.employeeId)} · ${escapeClientHtml(currentEmployee.name)}</strong></div><div><span>對應訂單</span><strong>${escapeClientHtml(appointmentOrderId)}${appointmentOrder ? ` · ${escapeClientHtml(appointmentOrder.company_name)}` : ""}</strong></div>`;
  const orderSlots = [...(store?.appointmentSlots || [])].filter((slot) => clientSlotOrderId(slot, store) === appointmentOrderId);
  const myAppointments = employeeBookedAppointments(store, appointmentOrderId);
  const readOnly = currentEmployee.closed || currentEmployee.stage >= 3 || !!currentEmployee.appointment;
  const availableSlots = readOnly ? [] : orderSlots.filter((slot) => {
    if (slot.status !== "enabled") return false;
    if (myAppointments.some((item) => item.slot_id === slot.id)) return false;
    const booked = clientAppointmentBookings(store, slot.id).length;
    if (booked >= Number(slot.max_bookings) && !slot.allow_overbook) return false;
    const cancelledBefore = (store?.appointments || []).some((item) => item.slot_id === slot.id && item.employee_id === currentEmployee.employeeId && item.status === "cancelled");
    if (cancelledBefore && !slot.allow_overbook) return false;
    return true;
  }).sort((a, b) => `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`));
  if (availableSlots.length) {
    const addresses = [...new Set(availableSlots.map((slot) => String(slot.address || "未設置地址").trim()))];
    if (!addresses.includes(appointmentSelectorState.address)) appointmentSelectorState.address = addresses[0];
    const addressSlots = availableSlots.filter((slot) => String(slot.address || "未設置地址").trim() === appointmentSelectorState.address);
    const dates = [...new Set(addressSlots.map((slot) => slot.date))].sort();
    if (!dates.includes(appointmentSelectorState.date)) appointmentSelectorState.date = dates[0];
    if (!dates.some((date) => date.startsWith(appointmentSelectorState.calendarMonth))) appointmentSelectorState.calendarMonth = appointmentSelectorState.date.slice(0, 7);
    const timeSlots = addressSlots.filter((slot) => slot.date === appointmentSelectorState.date);
    if (!timeSlots.some((slot) => slot.id === appointmentSelectorState.slotId)) appointmentSelectorState.slotId = "";
    slotList.innerHTML = `<section class="appointment-selector-card">
      <label class="appointment-selector-row"><span>量體地址</span><select id="appointment-address-select" aria-label="量體地址">${addresses.map((address) => `<option value="${escapeClientHtml(address)}" ${address === appointmentSelectorState.address ? "selected" : ""}>${escapeClientHtml(address)}</option>`).join("")}</select></label>
      <button class="appointment-selector-row appointment-date-row" type="button" data-open-appointment-calendar><span>預約日期</span><strong>${escapeClientHtml(appointmentSelectorState.date)}</strong></button>
      <div class="appointment-time-selector">
        <h2>預約時間段</h2>
        <div class="appointment-time-grid">${timeSlots.map((slot) => {
          const booked = clientAppointmentBookings(store, slot.id).length;
          const capacityText = `已預約 ${booked}/${Number(slot.max_bookings)}`;
          return `<button class="appointment-time-option ${appointmentSelectorState.slotId === slot.id ? "is-selected" : ""}" type="button" aria-pressed="${appointmentSelectorState.slotId === slot.id}" data-select-appointment-slot="${escapeClientHtml(slot.id)}"><strong>${escapeClientHtml(slot.start_time)}–${escapeClientHtml(slot.end_time)}</strong><span>${capacityText}</span></button>`;
        }).join("")}</div>
      </div>
      <button class="primary-action appointment-confirm-button" type="button" data-confirm-appointment ${appointmentSelectorState.slotId ? "" : "disabled"}>確認預約</button>
      ${appointmentSelectorState.calendarOpen ? `<div class="appointment-calendar-modal" role="dialog" aria-modal="true" aria-labelledby="appointment-calendar-title">
        <button class="appointment-calendar-backdrop" type="button" data-close-appointment-calendar aria-label="關閉日期選擇"></button>
        <div class="appointment-calendar-dialog">
          <div class="appointment-calendar-title"><strong id="appointment-calendar-title">選擇預約日期</strong><button type="button" data-close-appointment-calendar aria-label="關閉">×</button></div>
          ${renderAppointmentCalendar(dates)}
        </div>
      </div>` : ""}
    </section>`;
  } else {
    appointmentSelectorState.address = "";
    appointmentSelectorState.date = "";
    appointmentSelectorState.slotId = "";
    appointmentSelectorState.calendarMonth = "";
    appointmentSelectorState.calendarOpen = false;
    slotList.innerHTML = readOnly
      ? '<div class="empty-state"><strong>本單不開放預約</strong><span>請點選「我的預約」查看記錄。</span></div>'
      : `<div class="empty-state"><strong>暫無可預約時段</strong><span>${escapeClientHtml(appointmentOrderId)} 目前沒有可登記的服務時間。</span></div>`;
  }
  document.body.classList.toggle("calendar-open", appointmentSelectorState.calendarOpen);
  const count = myAppointments.length + Number(!!currentEmployee.appointment);
  const badge = document.getElementById("my-appointments-count");
  badge.hidden = !count;
  badge.textContent = count ? String(count) : "";
  document.getElementById("my-appointments-order").textContent = [
    currentEmployee.name, appointmentOrder?.company_name, appointmentOrderId,
  ].filter(Boolean).join(" · ");
  const focusedBooking = document.activeElement?.dataset.cancelAppointment;
  recordList.innerHTML = myAppointments.length ? myAppointments.map((booking) => {
    const slot = orderSlots.find(item => item.id === booking.slot_id);
    return `<article class="appointment-record-card"><div><strong>${slot ? escapeClientHtml(clientAppointmentTime(slot)) : "時段已調整"}</strong><span>${slot ? escapeClientHtml(slot.address) : "請聯絡門店確認最新安排"}</span></div>${readOnly ? "" : `<button class="cancel-booking" type="button" data-cancel-appointment="${escapeClientHtml(booking.id)}">取消預約</button>`}</article>`;
  }).join("") : '<div class="empty-state"><strong>本單暫無預約</strong></div>';
  if (currentEmployee.appointment) {
    if (!myAppointments.length) recordList.innerHTML = "";
    recordList.insertAdjacentHTML("beforeend", `<article class="appointment-record-card"><div><strong>${escapeClientHtml(currentEmployee.appointment)}</strong><span>檔案預約 · 如需更改請聯絡門市</span></div></article>`);
  }
  if (appointmentDialog.open && focusedBooking) {
    const button = [...recordList.querySelectorAll("[data-cancel-appointment]")].find(item => item.dataset.cancelAppointment === focusedBooking);
    (button || document.getElementById("close-my-appointments")).focus({ preventScroll: true });
  }
}

function canBook(link, store) {
  const info = EmployeeOrders.summary(link, store, MeasureWorkflow);
  return !info.closed && !info.appointment && info.stage < 3;
}

function bookAppointment(slotId) {
  if (!currentEmployee) {
    switchView("login");
    return;
  }
  const store = loadSharedAdminStore();
  const link = activeLink(store);
  if (!link || !canBook(link, store)) return;
  const slot = store?.appointmentSlots?.find((item) => item.id === slotId);
  const appointmentOrderId = currentEmployee.orderId;
  if (!store || !slot || slot.status !== "enabled" || clientSlotOrderId(slot, store) !== appointmentOrderId) {
    window.alert("該時段已暫停或不存在，請刷新後重新選擇。");
    renderClientAppointments();
    return;
  }
  store.appointments = Array.isArray(store.appointments) ? store.appointments : [];
  if (store.appointments.some((item) => item.slot_id === slotId && item.employee_id === currentEmployee.employeeId && item.status === "booked")) {
    window.alert("您已預約此時段，無需重複登記。");
    renderClientAppointments();
    return;
  }
  const cancelledBefore = store.appointments.some((item) => item.slot_id === slotId && item.employee_id === currentEmployee.employeeId && item.status === "cancelled");
  if (cancelledBefore && !slot.allow_overbook) {
    window.alert("該預約取消後不可重新登記，請選擇其他可預約時段。");
    renderClientAppointments();
    return;
  }
  const booked = clientAppointmentBookings(store, slotId).length;
  if (booked >= Number(slot.max_bookings) && !slot.allow_overbook) {
    window.alert("該時段剛剛已滿額，請選擇其他服務時間。");
    renderClientAppointments();
    return;
  }
  if (!window.confirm(`確認預約 ${clientAppointmentTime(slot)}？\n地址：${slot.address}`)) return;
  store.appointments.push({
    id: clientUid("APB"),
    slot_id: slotId,
    employee_id: currentEmployee.employeeId,
    employee_name: currentEmployee.name,
    employee_unit: currentEmployee.department,
    order_id: appointmentOrderId,
    status: "booked",
    created_at: nowClientText(),
  });
  saveRecord(store, link);
  renderClientAppointments();
  showAppointmentModal("預約登記成功", "門店將按此時段安排店員和裁縫師。");
}

function cancelAppointment(bookingId) {
  const store = loadSharedAdminStore();
  const link = activeLink(store);
  if (!link || !appointmentDialog.open) return;
  const booking = employeeBookedAppointments(store, currentEmployee.orderId).find(item => item.id === bookingId);
  if (!booking || !canBook(link, store)) {
    syncClientOrderProgress();
    appointmentStatus.textContent = "預約狀態已變更，請重新核對。";
    return;
  }
  const slot = store.appointmentSlots?.find(item => item.id === booking.slot_id && clientSlotOrderId(item, store) === currentEmployee.orderId);
  const time = slot ? clientAppointmentTime(slot) : "此時段";
  if (!window.confirm(`確定取消 ${time} 的預約？取消後名額會立即釋放。`)) return;
  booking.status = "cancelled";
  booking.cancelled_at = nowClientText();
  saveRecord(store, link);
  renderClientAppointments();
  appointmentStatus.textContent = "預約已取消，名額已釋放。";
}

function persistSignatureConfirmation(data) {
  const store = loadSharedAdminStore();
  const link = activeLink(store);
  if (!link || data.employee.key !== link.key) return false;
  const { closed, confirmed } = EmployeeOrders.summary(link, store, MeasureWorkflow);
  if (closed || confirmed) return false;
  const employee = link.employee;
  employee.signature_confirmation = {
    heightCm: data.heightCm,
    weightKg: data.weightKg,
    isPregnant: data.isPregnant,
    phone: data.phone,
    email: data.email,
    measurementRequired: data.measurementRequired,
    selectedSkuList: data.selectedSkuList,
    signatureImage: data.signatureImage,
    signedAt: data.signedAt,
    confirmStatus: "confirmed",
  };
  employee.verification_status = "verified";
  employee.verified_at = data.signedAt;
  saveRecord(store, link);
  drafts.delete(link.key);
  currentEmployee = asEmployee(link, store);
  return true;
}

function updateNavigation(detail) {
  document.querySelector(".order-nav").hidden = !currentEmployee;
  document.getElementById("order-back").textContent = detail ? (account?.links.length > 1 ? "‹ 切換訂單" : "‹ 我的訂單") : "‹ 訂單詳情";
  document.getElementById("active-order-name").hidden = detail;
  document.getElementById("switch-order").hidden = detail || account?.links.length < 2;
}

function switchView(viewName) {
  updateNavigation(viewName === "orders");
  views.forEach((view) => {
    view.classList.toggle("is-active", view.id === `view-${viewName}`);
  });
  if (viewName === "orders") renderClientOrders();
  if (viewName === "after-sale-detail") renderClientAfterSaleDetail();
  if (viewName === "appointments") renderClientAppointments();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setSteps(stepItems, index) {
  stepItems.forEach((item, itemIndex) => {
    item.classList.toggle("is-current", itemIndex === index);
  });
}

function setFlowPage(index) {
  flowPages.forEach((page, pageIndex) => {
    page.classList.toggle("is-active", pageIndex === index);
  });
  setSteps(flowSteps, index);
  flowResult.hidden = true;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setResetPage(index) {
  resetPages.forEach((page, pageIndex) => {
    page.classList.toggle("is-active", pageIndex === index);
  });
  setSteps(resetSteps, index);
}

function showNotice(element, type, title, message) {
  element.hidden = false;
  element.className = `notice ${type || ""}`.trim();
  element.innerHTML = `<strong>${title}</strong><span>${message}</span>`;
}

function getConfirmFormData() {
  const formData = new FormData(document.getElementById("confirm-form"));
  const isPregnant = formData.get("is_pregnant") === "yes";
  return {
    employee: currentEmployee,
    heightCm: formData.get("height_cm").trim(),
    weightKg: formData.get("weight_kg").trim(),
    isPregnant,
    phone: formData.get("phone").trim(),
    email: formData.get("email").trim(),
    measurementRequired: !isPregnant,
    selectedSkuList: isPregnant ? [] : getSelectedSkus(),
  };
}

function getSelectedSkus() {
  return [...document.querySelectorAll(".sku-row")].flatMap((row) => {
    const checkbox = row.querySelector('input[type="checkbox"]');
    const qtyInput = row.querySelector(".sku-qty");
    if (!checkbox.checked) {
      return [];
    }
    return [{
      skuId: checkbox.value,
      skuName: checkbox.dataset.name,
      skuType: checkbox.dataset.type,
      quantity: Number(qtyInput.value),
    }];
  });
}

function getSkuTotal() {
  return getSelectedSkus().reduce((sum, sku) => sum + sku.quantity, 0);
}

function updateSkuTotal() {
  const total = getSkuTotal();
  document.getElementById("sku-total").textContent = `${total} 件`;
}

function renderSummary(target, data, includeSignature = false) {
  const skuMarkup = data.selectedSkuList.length
    ? data.selectedSkuList.map((sku) => `<div><strong>${escapeClientHtml(sku.skuName)}</strong><span>${escapeClientHtml(sku.skuType)}</span><em>${escapeClientHtml(sku.quantity)} 件</em></div>`).join("")
    : `<div><strong>SKU</strong><span>孕婦員工不參與 SKU 選擇</span><em>0 件</em></div>`;

  target.innerHTML = `
    <dl class="confirm-list">
      <div><dt>姓名</dt><dd>${escapeClientHtml(data.employee.name)}</dd></div>
      <div><dt>員工編號</dt><dd>${escapeClientHtml(data.employee.employeeId)}</dd></div>
      <div><dt>訂單單位</dt><dd>${escapeClientHtml(data.employee.department)}</dd></div>
      <div><dt>身高</dt><dd>${data.isPregnant ? "無需填寫" : `${escapeClientHtml(data.heightCm)} cm`}</dd></div>
      <div><dt>體重</dt><dd>${data.isPregnant ? "無需填寫" : `${escapeClientHtml(data.weightKg)} kg`}</dd></div>
      <div><dt>懷孕</dt><dd>${data.isPregnant ? "是" : "否"}</dd></div>
      <div><dt>手機</dt><dd>${escapeClientHtml(data.phone || "未填寫")}</dd></div>
      <div><dt>郵箱</dt><dd>${escapeClientHtml(data.email || "未填寫")}</dd></div>
      ${data.signedAt ? `<div><dt>簽字時間</dt><dd>${escapeClientHtml(data.signedAt)}</dd></div>` : ""}
    </dl>
    <div class="sku-confirm-list">${skuMarkup}</div>
    ${includeSignature && data.signatureImage ? `<img class="signature-preview" src="${escapeClientHtml(data.signatureImage)}" alt="電子簽名" />` : ""}
    ${includeSignature ? `<p class="locked-note">如需修改，請聯絡我司工作人員。</p>` : ""}
  `;
}

function resetFlowForEmployee(employee) {
  currentEmployee = employee;
  const form = document.getElementById("confirm-form");
  form.elements.height_cm.value = employee.height;
  form.elements.weight_kg.value = employee.weight;
  appointmentSelectorState.address = "";
  appointmentSelectorState.date = "";
  appointmentSelectorState.slotId = "";
  appointmentSelectorState.calendarMonth = "";
  appointmentSelectorState.calendarOpen = false;
  document.getElementById("employee-id-text").textContent = employee.employeeId;
  document.getElementById("employee-name-text").textContent = employee.name;
  document.getElementById("employee-gender-text").textContent = employee.gender;
  document.getElementById("department-text").textContent = employee.department;
  document.querySelector('[name="phone"]').value = employee.phone || "";
  document.querySelector('[name="email"]').value = employee.email || "";
  document.querySelector('[name="is_pregnant"]').value = "no";
  document.querySelector(".pregnancy-field").hidden = employee.gender !== "女";
  document.querySelector("#confirm-form .info-measure-fields").hidden = false;
  document.getElementById("pregnant-tip").hidden = true;
  const order = registrationOrder(employee.orderId);
  const limits = OrderGarments.limits(order, employee.gender);
  document.getElementById("sku-limits").textContent = limits.map(rule => rule.text).join("。") || "請按需要選擇服裝。";
  document.querySelector(".sku-list").innerHTML = OrderGarments.items(order, employee.gender).map(item => {
    const qty = Number(item.default_quantity) || 1;
    const fixed = item.quantity_editable === false;
    return `<label class="sku-row">
      <input type="checkbox" name="sku" value="${escapeClientHtml(item.id)}" data-name="${escapeClientHtml(item.name)}" data-type="${escapeClientHtml(employee.gender)}士服裝" />
      <span><strong>${escapeClientHtml(item.name)}</strong><em>${fixed ? "固定" : "預設"} ${qty} 件</em></span>
      <input class="sku-qty" type="number" min="1" data-qty="${qty}" inputmode="numeric" placeholder="數量" ${fixed ? "readonly" : ""} disabled />
    </label>`;
  }).join("") || "<p>此訂單暫無適用的服裝，請聯絡管理員。</p>";
  updateSkuTotal();
  clearSignature();
  setFlowPage(0);
}

function validateInfo(data) {
  if (!data.isPregnant) {
    const height = Number(data.heightCm);
    const weight = Number(data.weightKg);
    if (!Number.isInteger(height) || height < 100 || height > 230) {
      return "請輸入 100-230 之間的整數身高。";
    }
    if (!/^\d+(\.\d)?$/.test(data.weightKg) || weight < 30 || weight > 200) {
      return "請輸入 30-200 之間、最多 1 位小數的體重。";
    }
  }
  if (data.isPregnant && !data.phone) {
    return "請留下聯絡電話。";
  }
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    return "請輸入正確的郵箱格式。";
  }
  if (data.phone && !/^\+(86\d{11}|852[5-9]\d{7}|8536\d{7})$/.test(data.phone)) {
    return "手機號需包含 +86 / +852 / +853 區號，且不可包含空格或橫線。";
  }
  return "";
}

function validateSku() {
  const order = registrationOrder(currentEmployee.orderId);
  if (!order) return "找不到此訂單，請聯絡管理員。";
  const quantities = new Map(getSelectedSkus().map(sku => [sku.skuId, sku.quantity]));
  return OrderGarments.validate(order, currentEmployee.gender, quantities);
}

document.querySelectorAll("[data-section]").forEach(button => {
  button.addEventListener("click", () => {
    showChoices("", button.dataset.section);
    button.focus({ preventScroll: true });
  });
});

document.getElementById("order-choices").addEventListener("click", event => {
  const choice = event.target.closest("[data-choose-order]");
  if (choice) openOrder(choice.dataset.chooseOrder);
});
document.getElementById("logout").addEventListener("click", logout);
document.getElementById("confirm-form").addEventListener("input", event => {
  event.currentTarget.dataset.edited = "1";
});
document.getElementById("switch-order").addEventListener("click", () => {
  saveDraft();
  showChoices();
});
document.getElementById("order-back").addEventListener("click", () => {
  if (document.getElementById("view-orders").classList.contains("is-active")) {
    saveDraft();
    showChoices();
  } else {
    syncClientOrderProgress();
    if (currentEmployee) switchView("orders");
  }
});
document.querySelectorAll("[data-jump]").forEach(button => {
  button.addEventListener("click", () => {
    if (button.dataset.jump === "register") return openRegistration();
    if (button.dataset.jump === "reset") {
      document.getElementById("reset-form").reset();
      resetCodeSent = false;
      document.getElementById("send-code").textContent = "獲取驗證碼";
      document.getElementById("reset-result").hidden = true;
      document.querySelector('[name="reset_client_id"]').value = document.querySelector('[name="client_id"]').value;
      setResetPage(0);
    }
    switchView(button.dataset.jump);
  });
});

document.getElementById("login-form").addEventListener("submit", event => {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const clientId = formData.get("client_id");
  const no = formData.get("employee_id").trim();
  const result = document.getElementById("login-result");
  const found = identify(clientId, no);
  if (!found || !formData.get("password").trim()) {
    showNotice(result, "error", "登入失敗", "請核對企業、員工編號及密碼。");
    return;
  }
  session = { clientId, no, id: found.person.id, name: found.person.name };
  event.currentTarget.elements.password.value = "";
  result.hidden = true;
  const number = entryQuery.get("order");
  if (number) {
    const link = found.links.find(l => l.order.order_id === number);
    const token = entryQuery.get("token");
    if (link && (!token || token === (link.order.registration_token || MeasureWorkflow.registrationToken(number)))) return openOrder(number);
    return showChoices("原連結已失效或你未參與該訂單。");
  }
  showChoices("", entryQuery.get("section") === "service" ? "service" : "orders");
});

document.getElementById("registration-client-select").addEventListener("change", renderUnits);
document.getElementById("registration-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  const result = document.getElementById("registration-result");
  const db = directory();
  const client = db.clients.find(c => c.id === data.registration_client_id && c.active);
  const employeeId = String(data.registration_employee_id || "").trim();
  const name = String(data.registration_name || "").trim();
  const gender = String(data.registration_gender || "").trim();
  const department = String(data.registration_department || "").trim();
  const height = Number(data.registration_height_cm);
  const weight = Number(data.registration_weight_kg);
  const phone = String(data.registration_phone || "").trim();
  const email = String(data.registration_email || "").trim();
  let error = "";
  if (!client || (entryClient() && client.id !== entryClient())) error = "請重新選擇所屬企業。";
  else if (!employeeId || !name) error = "請填寫員工編號和姓名。";
  else if (!["男", "女"].includes(gender)) error = "請選擇性別。";
  else if (!client.org.some(o => o.unit === department)) error = "請選擇所屬單位。";
  else if (!Number.isInteger(height) || height < 50 || height > 250) error = "身高需為 50-250 cm 的整數。";
  else if (!Number.isFinite(weight) || weight < 20 || weight > 300) error = "體重需為 20-300 kg。";
  else if (!/^\+(86\d{11}|852[5-9]\d{7}|8536\d{7})$/.test(phone)) error = "聯絡電話需使用 +86、+852 或 +853，且格式正確。";
  else if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) error = "請輸入正確的電子郵箱格式。";
  const existing = client && identify(client.id, employeeId)?.person;
  if (!error && existing && (!existing.id || existing.registered_at)) error = "此企業已有該員工編號，請返回登入。";
  if (!error && existing && (existing.name !== name || existing.gender !== gender || existing.unit !== department || (existing.phone && existing.phone !== phone))) {
    error = "資料與企業檔案不符，請核對或聯絡管理員。";
  }
  if (error) {
    showNotice(result, "error", "註冊未完成", error);
    return;
  }
  try {
    const person = existing
      ? db.staff.find(p => p.id === existing.id && p.client === client.id)
      : OrderModel.enroll(db, client, null, { no: employeeId, name, gender, unit: department });
    Object.assign(person, { height_cm: String(height), weight_kg: String(weight), phone, email, registered_at: nowClientText() });
    storage.setItem(directoryKey, JSON.stringify(db));
  } catch {
    return showNotice(result, "error", "註冊未完成", "請核對企業檔案或聯絡管理員。");
  }
  result.hidden = true;
  event.currentTarget.reset();
  document.querySelector('[name="client_id"]').value = client.id;
  document.querySelector('[name="employee_id"]').value = employeeId;
  showNotice(document.getElementById("login-result"), "success", "註冊成功", "資料已保存，請輸入任意非空密碼登入。初始密碼可使用員工編號。 ");
  switchView("login");
});

document.getElementById("client-order-cards").addEventListener("click", (event) => {
  if (event.target.closest('[data-jump="login"]')) {
    switchView("login");
    return;
  }
  const appointmentButton = event.target.closest("[data-open-appointment]");
  if (appointmentButton) {
    openAppointmentView(appointmentButton.dataset.openAppointment);
    return;
  }
  if (event.target.closest("[data-open-confirmation]")) {
    syncClientOrderProgress();
    if (!currentEmployee) return;
    if (currentEmployee.confirmed || currentEmployee.closed) switchView("locked");
    else switchView("flow");
  }
});

document.getElementById("client-appointment-slots").addEventListener("click", (event) => {
  const jump = event.target.closest("[data-jump]");
  if (jump) {
    switchView(jump.dataset.jump);
    return;
  }
  const slotButton = event.target.closest("[data-select-appointment-slot]");
  if (slotButton) {
    appointmentSelectorState.slotId = slotButton.dataset.selectAppointmentSlot;
    event.currentTarget.querySelectorAll("[data-select-appointment-slot]").forEach(button => {
      button.classList.toggle("is-selected", button === slotButton);
      button.setAttribute("aria-pressed", String(button === slotButton));
    });
    event.currentTarget.querySelector("[data-confirm-appointment]").disabled = false;
    return;
  }
  if (event.target.closest("[data-open-appointment-calendar]")) {
    appointmentSelectorState.calendarOpen = true;
    appointmentSelectorState.calendarMonth = appointmentSelectorState.date.slice(0, 7);
    renderClientAppointments();
    return;
  }
  if (event.target.closest("[data-close-appointment-calendar]")) {
    appointmentSelectorState.calendarOpen = false;
    renderClientAppointments();
    return;
  }
  const dateButton = event.target.closest("[data-select-appointment-date]");
  if (dateButton) {
    appointmentSelectorState.date = dateButton.dataset.selectAppointmentDate;
    appointmentSelectorState.slotId = "";
    appointmentSelectorState.calendarOpen = false;
    renderClientAppointments();
    return;
  }
  const monthButton = event.target.closest("[data-calendar-month]");
  if (monthButton && !monthButton.disabled) {
    appointmentSelectorState.calendarMonth = monthButton.dataset.calendarMonth;
    renderClientAppointments();
    return;
  }
  if (event.target.closest("[data-confirm-appointment]") && appointmentSelectorState.slotId) bookAppointment(appointmentSelectorState.slotId);
});

document.getElementById("client-appointment-slots").addEventListener("change", (event) => {
  if (event.target.id === "appointment-address-select") {
    appointmentSelectorState.address = event.target.value;
    appointmentSelectorState.date = "";
    appointmentSelectorState.slotId = "";
    appointmentSelectorState.calendarMonth = "";
    appointmentSelectorState.calendarOpen = false;
    renderClientAppointments();
  }
});

document.getElementById("appointment-modal").addEventListener("click", (event) => {
  if (event.target.closest("[data-close-appointment-modal]")) closeAppointmentModal();
});

document.getElementById("style-modal").addEventListener("click", (event) => {
  if (event.target.closest("[data-close-style-modal]")) {
    closeStyleModal();
    return;
  }
  const gallery = styleGallery[styleModalState.key];
  if (!gallery) return;
  if (event.target.closest("[data-style-prev]")) styleModalState.index = (styleModalState.index - 1 + gallery.images.length) % gallery.images.length;
  if (event.target.closest("[data-style-next]")) styleModalState.index = (styleModalState.index + 1) % gallery.images.length;
  const dot = event.target.closest("[data-style-index]");
  if (dot) styleModalState.index = Number(dot.dataset.styleIndex);
  renderStyleGallery();
});

document.addEventListener("click", (event) => {
  const preview = event.target.closest("[data-style-preview]");
  if (!preview) return;
  event.preventDefault();
  event.stopPropagation();
  openStyleModal(preview.dataset.stylePreview);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !document.getElementById("appointment-modal").hidden) closeAppointmentModal();
  const styleModal = document.getElementById("style-modal");
  if (!styleModal.hidden) {
    if (event.key === "Escape") closeStyleModal();
    const gallery = styleGallery[styleModalState.key];
    if (event.key === "ArrowLeft") styleModalState.index = (styleModalState.index - 1 + gallery.images.length) % gallery.images.length;
    if (event.key === "ArrowRight") styleModalState.index = (styleModalState.index + 1) % gallery.images.length;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") renderStyleGallery();
  }
  if (event.key === "Escape" && appointmentSelectorState.calendarOpen) {
    appointmentSelectorState.calendarOpen = false;
    renderClientAppointments();
  }
});

document.getElementById("client-appointment-records").addEventListener("click", (event) => {
  const button = event.target.closest("[data-cancel-appointment]");
  if (button) cancelAppointment(button.dataset.cancelAppointment);
});

document.querySelector('[name="is_pregnant"]').addEventListener("change", (event) => {
  const isPregnant = event.target.value === "yes";
  document.querySelector("#confirm-form .info-measure-fields").hidden = isPregnant;
  document.getElementById("pregnant-tip").hidden = !isPregnant;
});

document.getElementById("save-info").addEventListener("click", () => {
  const data = getConfirmFormData();
  const error = validateInfo(data);
  if (error) {
    showNotice(flowResult, "error", "資料校驗失敗", error);
    return;
  }
  if (data.isPregnant) {
    renderSummary(document.getElementById("confirm-summary"), data);
    setFlowPage(2);
    return;
  }
  setFlowPage(1);
});

document.querySelector(".sku-list").addEventListener("input", (event) => {
  const checkbox = event.target;
  if (checkbox.type === "checkbox") {
    const qty = checkbox.closest(".sku-row").querySelector(".sku-qty");
    qty.disabled = !checkbox.checked;
    qty.value = checkbox.checked ? qty.dataset.qty : "";
  }
  updateSkuTotal();
});

document.getElementById("save-sku").addEventListener("click", () => {
  const error = validateSku();
  if (error) {
    showNotice(flowResult, "error", "請核對服裝數量", escapeClientHtml(error));
    return;
  }
  const data = getConfirmFormData();
  renderSummary(document.getElementById("confirm-summary"), data);
  setFlowPage(2);
});

document.querySelectorAll("[data-flow-back]").forEach((button) => {
  button.addEventListener("click", () => {
    const current = [...flowPages].findIndex((page) => page.classList.contains("is-active"));
    const data = getConfirmFormData();
    if (current === 2 && data.isPregnant) {
      setFlowPage(0);
      return;
    }
    setFlowPage(Math.max(0, current - 1));
  });
});

document.getElementById("go-signature").addEventListener("click", () => {
  if (!window.confirm("請確認以上服裝品類及數量無誤。簽字確認後，系統將記錄您的確認結果和簽字時間，您將無法自行修改。如需修改，請聯絡我司工作人員處理。")) {
    return;
  }
  setFlowPage(3);
});

const canvas = document.getElementById("signature-pad");
const ctx = canvas.getContext("2d");
ctx.lineWidth = 3;
ctx.lineCap = "round";
ctx.strokeStyle = "#1d2835";
let drawing = false;

function getCanvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  const source = event.touches ? event.touches[0] : event;
  return {
    x: (source.clientX - rect.left) * (canvas.width / rect.width),
    y: (source.clientY - rect.top) * (canvas.height / rect.height),
  };
}

function startDrawing(event) {
  event.preventDefault();
  drawing = true;
  signatureDirty = true;
  const point = getCanvasPoint(event);
  ctx.beginPath();
  ctx.moveTo(point.x, point.y);
}

function draw(event) {
  if (!drawing) return;
  event.preventDefault();
  const point = getCanvasPoint(event);
  ctx.lineTo(point.x, point.y);
  ctx.stroke();
}

function stopDrawing() {
  drawing = false;
}

function clearSignature() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  signatureDirty = false;
}

canvas.addEventListener("mousedown", startDrawing);
canvas.addEventListener("mousemove", draw);
canvas.addEventListener("mouseup", stopDrawing);
canvas.addEventListener("mouseleave", stopDrawing);
canvas.addEventListener("touchstart", startDrawing, { passive: false });
canvas.addEventListener("touchmove", draw, { passive: false });
canvas.addEventListener("touchend", stopDrawing);

document.getElementById("clear-signature").addEventListener("click", clearSignature);

document.getElementById("back-confirm").addEventListener("click", () => {
  flowResult.hidden = true;
  setFlowPage(2);
});

document.getElementById("submit-signature").addEventListener("click", () => {
  if (!signatureDirty) {
    showNotice(flowResult, "error", "請簽字確認", "請簽字確認");
    return;
  }

  const data = getConfirmFormData();
  const error = !data.isPregnant && validateSku();
  if (error) {
    setFlowPage(1);
    showNotice(flowResult, "error", "請核對服裝數量", escapeClientHtml(error));
    return;
  }
  const confirmedData = {
    ...data,
    signatureImage: canvas.toDataURL("image/png"),
    signedAt: new Date().toLocaleString("zh-HK", { hour12: false }),
    confirmStatus: "confirmed",
  };
  if (!persistSignatureConfirmation(confirmedData)) {
    syncClientOrderProgress();
    return;
  }
  renderSummary(document.getElementById("completed-summary"), confirmedData, true);
  renderSummary(document.getElementById("locked-summary"), confirmedData, true);
  setFlowPage(4);
});

document.getElementById("check-employee").addEventListener("click", () => {
  const form = document.getElementById("reset-form");
  const formData = new FormData(form);
  const clientId = formData.get("reset_client_id");
  const employeeId = formData.get("reset_employee_id").trim();
  const result = document.getElementById("reset-result");
  const employee = identify(clientId, employeeId)?.person;

  if (!employee) {
    showNotice(result, "error", "未找到員工", "未找到該員工賬號，請聯絡管理員。");
    return;
  }

  document.getElementById("masked-phone").querySelector("strong").textContent = maskPhone(employee.phone);
  result.hidden = true;
  setResetPage(1);
});

try {
  initializeData();
  if (isDemo) addDemoHistory(directory(), loadSharedAdminStore());
  renderCompanies();
  const entry = document.getElementById("demo-entry");
  entry.hidden = !!entryClient() || isDemo;
  if (isDemo) {
    const form = document.getElementById("login-form");
    form.elements.client_id.value = "BOC";
    form.elements.employee_id.value = "0017";
    form.elements.password.value = "demo";
    document.getElementById("login-title").textContent = "中銀多訂單示例";
    document.querySelector("#view-login .section-head p:last-child").textContent = "已填入示例帳號，資料只保留在此分頁。";
    entry.hidden = false;
    entry.href = "./";
    entry.textContent = "返回一般登入";
  }
  if (entryQuery.get("register") === "1") openRegistration();
} catch (error) {
  document.getElementById("login-form").hidden = true;
  document.getElementById("demo-entry").hidden = true;
  showNotice(document.getElementById("login-result"), "error", "未能載入企業資料", escapeClientHtml(error.message));
}

document.getElementById("send-code").addEventListener("click", (event) => {
  event.currentTarget.textContent = "驗證碼已發送";
  resetCodeSent = true;
  showNotice(document.getElementById("reset-result"), "", "驗證碼已發送", "原型模式下請輸入任意 6 位數字。");
});

document.getElementById("reset-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const verifyCode = formData.get("verify_code").trim();
  const newPassword = formData.get("new_password").trim();
  const confirmPassword = formData.get("confirm_password").trim();
  const result = document.getElementById("reset-result");

  if (!resetCodeSent) {
    showNotice(result, "error", "請先獲取驗證碼", "請點擊獲取驗證碼後再提交新密碼。");
    return;
  }
  if (!/^\d{6}$/.test(verifyCode)) {
    showNotice(result, "error", "驗證碼錯誤", "驗證碼錯誤或已過期。");
    return;
  }
  if (newPassword.length < 6 || newPassword.length > 20) {
    showNotice(result, "error", "密碼格式錯誤", "請輸入 6-20 位新密碼。");
    return;
  }
  if (newPassword !== confirmPassword) {
    showNotice(result, "error", "兩次密碼不一致", "兩次輸入的密碼不一致。");
    return;
  }

  result.hidden = true;
  setResetPage(2);
});

document.getElementById("back-login").addEventListener("click", () => {
  const result = document.getElementById("reset-result");
  const sendCode = document.getElementById("send-code");

  document.getElementById("reset-form").reset();
  sendCode.textContent = "獲取驗證碼";
  resetCodeSent = false;
  result.hidden = true;
  setResetPage(0);
  switchView("login");
});

function renderWorkflow(labels, completed, title) {
  return `<section class="workflow"><h3>${title}</h3><p>${completed === labels.length ? "全部完成" : `下一步：${labels[completed]}`}</p><ol>${labels.map((label, index) => `<li class="${index < completed ? "done" : index === completed ? "next" : ""}" ${index === completed ? 'aria-current="step"' : ""}><span>${index < completed ? "✓" : index + 1}</span><div>${label}<small>${index < completed ? "已完成" : index === completed ? "待完成" : "待開始"}</small></div></li>`).join("")}</ol></section>`;
}
function openClientAfterSale() {
  if (!currentEmployee) return switchView("login");
  const store = loadSharedAdminStore();
  const link = activeLink(store);
  if (!link) return;
  const garments = MeasureWorkflow.afterSaleGarments(store, EmployeeOrders.afterSaleEmployee(link));
  document.getElementById("client-after-sale-form").reset();
  document.getElementById("client-after-sale-title").textContent = link.order.company_name + " · 售後及改衫";
  document.getElementById("client-after-sale-error").textContent = "";
  document.getElementById("client-return-items").innerHTML = garments.length ? garments.map(item => `
    <div class="return-item" data-return-garment="${escapeClientHtml(item.id)}">
      <label><input type="checkbox" class="return-check"> ${escapeClientHtml(item.name)}（本次最多 ${item.quantity} 件 · 剩餘 ${item.remaining} 件次）</label>
      <label>退換數量<input class="return-quantity" type="number" min="1" max="${item.quantity}" step="1" value="1" disabled></label>
      <label>修改 / 換貨要求<textarea class="return-demand" rows="2" maxlength="1000" placeholder="例如：袖長縮短 2cm" disabled></textarea></label>
    </div>`).join("") : "<p>此訂單暫無可申請售後的產品，請聯絡門市。</p>";
  document.getElementById("submit-client-after-sale").disabled = !garments.length;
  document.getElementById("client-after-sale-dialog").showModal();
}
document.addEventListener("click", event => {
  const detailButton = event.target.closest("[data-open-after-sale]");
  if (detailButton) {
    selectedAfterSaleId = detailButton.dataset.openAfterSale;
    selectedAfterSaleOrderId = detailButton.dataset.serviceOrder;
    afterSaleListScrollY = window.scrollY;
    switchView("after-sale-detail");
    document.getElementById("after-sale-detail-title").focus({preventScroll: true});
  }
  if (event.target.closest("[data-back-after-sales]")) {
    const previousId = selectedAfterSaleId;
    const previousOrder = selectedAfterSaleOrderId;
    const previousY = afterSaleListScrollY;
    if (currentEmployee) switchView("orders");
    else showChoices("", "service");
    const selected = [...document.querySelectorAll(".view.is-active [data-open-after-sale]")].find(button => button.dataset.openAfterSale === previousId && button.dataset.serviceOrder === previousOrder);
    selected?.focus({preventScroll: true});
    window.scrollTo({top: previousY, behavior: "instant"});
  }
  if (event.target.closest("[data-start-after-sale]")) openClientAfterSale();
  if (event.target.closest("[data-close-client-after-sale]")) document.getElementById("client-after-sale-dialog").close();
});
document.getElementById("client-return-items").addEventListener("change", event => {
  if (!event.target.matches(".return-check")) return;
  event.target.closest(".return-item").querySelectorAll(".return-quantity, .return-demand").forEach(input => {input.disabled = !event.target.checked; input.required = event.target.checked;});
});
document.getElementById("client-after-sale-form").addEventListener("submit", event => {
  event.preventDefault();
  if (!currentEmployee) return;
  const form = event.currentTarget;
  const { key } = currentEmployee;
  const selected = [...form.querySelectorAll("[data-return-garment]")].filter(row => row.querySelector(".return-check").checked).map(row => {
    return { garment_id: row.dataset.returnGarment, quantity: row.querySelector(".return-quantity").valueAsNumber, demand: row.querySelector(".return-demand").value.trim() };
  });
  if (!selected.length || selected.some(item => !item.demand)) {
    document.getElementById("client-after-sale-error").textContent = "請勾選服裝，填寫有效數量與具體修改要求。";
    return;
  }
  if (!confirm("確認提交售後申請？提交後請攜帶所選服裝到門市退還。")) return;
  MeasureWorkflow.withAfterSaleLock(() => {
    const dialog = form.closest("dialog");
    if (!dialog.open) return;
    const store = loadSharedAdminStore();
    const link = activeLink(store);
    if (!link || link.key !== key) return;
    const employee = link.employee;
    const items = MeasureWorkflow.validateAfterSaleItems(MeasureWorkflow.afterSaleGarments(store, EmployeeOrders.afterSaleEmployee(link)), selected);
    if (!items) {
      document.getElementById("client-after-sale-error").textContent = "可售後產品或額度已變動，請重新開啟申請選擇服裝。";
      return;
    }
    const createdAt = nowClientText();
    const record = {id: clientUid("AS"), employee_id: employee.employee_id, employee_name: employee.name, employee_gender: employee.gender, employee_unit: employee.unit_name, order_id: employee.order_id, items, remark: document.getElementById("client-return-remark").value.trim(), status: "提交售後", source: "employee", created_at: createdAt, updated_at: createdAt, status_history: [{status: "提交售後", changed_at: createdAt, operator: employee.name}]};
    store.afterSales ||= [];
    store.afterSales.push(record);
    saveRecord(store, link);
    dialog.close();
    renderClientOrders();
    showAppointmentModal("售後申請已提交", "請將所選服裝帶到門市，門市同事將現場核對並簽收。");
  });
});
function syncClientOrderProgress() {
  if (!session) return;
  const store = loadSharedAdminStore();
  if (!currentEmployee) {
    if (refreshAccount(store)) {
      renderChoices(store);
      if (document.getElementById("view-after-sale-detail").classList.contains("is-active")) renderClientAfterSaleDetail();
    }
    return;
  }
  const link = activeLink(store);
  if (!link) return;
  const updated = asEmployee(link, store);
  const changed = updated.confirmed !== currentEmployee.confirmed || updated.closed !== currentEmployee.closed;
  if (changed) {
    drafts.delete(link.key);
    return openOrder(updated.orderId);
  }
  currentEmployee = updated;
  renderOrderHeading(link);
  renderClientOrders();
  if (document.getElementById("view-appointments").classList.contains("is-active")) renderClientAppointments();
  if (document.getElementById("view-after-sale-detail").classList.contains("is-active")) renderClientAfterSaleDetail();
}
window.addEventListener("storage", event => {
  if (event.storageArea === storage && [sharedAdminStoreKey, directoryKey, null].includes(event.key)) syncClientOrderProgress();
});
window.addEventListener("focus", syncClientOrderProgress);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") syncClientOrderProgress();
});
