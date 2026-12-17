const adminStoreKey = "mc-measure-admin-prototype-state";
const adminSessionKey = "mc-measure-admin-prototype-session";
const views = [...document.querySelectorAll(".view")];
const navButtons = [...document.querySelectorAll(".nav button")];
const toast = document.getElementById("toast");
const remoteMode = false;
let storeCache = seedStore();
const recordPagination = {
  男: { page: 1, pageSize: 15 },
  女: { page: 1, pageSize: 15 },
};
const employeePagination = { page: 1, pageSize: 15 };
const afterSalePagination = { page: 1, pageSize: 15 };
const alterationPagination = { page: 1, pageSize: 15 };
const alterationSelection = new Set();
const alterationAssignmentState = { taskIds: new Set(), currentTaskId: "" };
const alterationReturnState = { taskIds: new Set() };
const alterationQcAssignmentState = { taskIds: new Set(), currentTaskId: "" };
const alterationQcReturnState = { taskIds: new Set() };
const orderEditorState = { step: 1, garments: [], quantityRules: [], afterSaleLimits: new Map() };
const signatureDetailState = { orderId: "", page: 1, pageSize: 15 };
const appointmentSelection = new Set();
let currentUser = readSessionUser();

const measurementLabels = {
  shirt_collar: "上衣領圍（襯衫）",
  suit_chest_body: "上衣胸圍（淨體）",
  suit_size: "上衣尺碼",
  suit_fit: "上衣版型",
  suit_body_notes: "上衣特體",
  suit_belly: "上衣肚圍（淨體）",
  suit_shoulder: "上衣肩寬",
  suit_chest_garment: "上衣胸圍（成衣）",
  suit_mid_waist_garment: "上衣中腰（成衣）",
  suit_sleeve_length: "上衣袖長（外套）",
  suit_inner_sleeve_length: "上衣袖長（內上衣）",
  suit_sleeve_width: "上衣袖肥",
  suit_back_center_length: "上衣後中長（外套）",
  suit_inner_back_center_length: "上衣後中長（內上衣）",
  pants_waist: "褲子腰圍",
  pants_size: "褲子尺碼",
  pants_fit: "褲子習慣",
  pants_body_notes: "褲子特體",
  pants_hip_body: "褲子臀圍（淨體）",
  pants_crotch_body: "褲子橫檔（淨體）",
  pants_calf: "褲子小腿圍（淨體）",
  pants_leg_opening: "褲子腳口（成衣）",
  pants_length: "褲長",
  pants_total_rise: "褲子總浪",
  pants_waist_garment: "褲子腰圍（成衣）",
  pants_hip_garment: "褲子臀圍（成衣）",
  pants_crotch_garment: "褲子橫檔（成衣）",
  pants_total_rise_garment: "褲子總浪（成衣）",
  pants_mid: "褲子中檔（成衣）",
  pants_leg_opening_garment: "褲子腳口（成衣）",
  pants_length_garment: "褲長（成衣）",
  skirt_length: "一步裙裙長",
  dress_front_length: "連衣裙裙長（前長）",
  tie_length: "領帶",
  sweater_size: "毛衣尺碼",
};

const analysisGarments = {
  suit: {
    label: "上衣",
    fields: ["shirt_collar", "suit_chest_body", "suit_belly", "suit_shoulder", "suit_chest_garment", "suit_mid_waist_garment", "suit_sleeve_length", "suit_inner_sleeve_length", "suit_sleeve_width", "suit_back_center_length", "suit_inner_back_center_length"],
  },
  pants: {
    label: "褲子",
    fields: ["pants_waist", "pants_hip_body", "pants_crotch_body", "pants_calf", "pants_leg_opening", "pants_length", "pants_total_rise", "pants_waist_garment", "pants_hip_garment", "pants_crotch_garment", "pants_total_rise_garment", "pants_mid", "pants_leg_opening_garment", "pants_length_garment"],
  },
  skirt: { label: "一步裙", fields: ["skirt_length"] },
  dress: { label: "連衣裙", fields: ["dress_front_length"] },
};

const comparisonState = { step: 1, garmentSignature: "", results: [], stats: null, config: null };

// The matrix mirrors the backend's permission model while keeping each key
// mapped to an existing prototype capability. New actions can be added here
// without changing the role editor or storage shape.
const rolePermissionMatrix = [
  { group: "工作台", pages: [{ name: "總覽", permissions: [{ key: "dashboard_view", label: "查詢" }] }] },
  { group: "客戶管理", pages: [
    { name: "企業客戶", permissions: [{ key: "client_manage", label: "查詢 / 新增 / 編輯" }] },
    { name: "客戶分類", permissions: [{ key: "client_category_manage", label: "維護分類" }] },
  ] },
  { group: "量體管理", pages: [
    { name: "員工管理", permissions: [{ key: "employee_view", label: "查詢" }] },
    { name: "男士量體記錄", permissions: [{ key: "record_view_male", label: "查詢" }, { key: "record_export", label: "導出" }, { key: "measurement_followup", label: "跟進" }] },
    { name: "女士量體記錄", permissions: [{ key: "record_view_female", label: "查詢" }, { key: "record_export", label: "導出" }, { key: "measurement_followup", label: "跟進" }] },
    { name: "預約管理", permissions: [{ key: "appointment_view", label: "查詢" }, { key: "appointment_export", label: "導出" }, { key: "appointment_manage", label: "新增 / 編輯" }] },
  ] },
  { group: "訂單與售後", pages: [
    { name: "裁縫師管理", permissions: [{ key: "tailor_view", label: "查詢" }] },
    { name: "訂單管理", permissions: [{ key: "order_view", label: "查詢" }] },
    { name: "售後管理", permissions: [{ key: "after_sales", label: "查詢 / 處理" }, { key: "after_sales_export", label: "導出" }] },
    { name: "改衣管理", permissions: [{ key: "alteration_view", label: "查詢 / 建單" }, { key: "alteration_process", label: "交接 / 狀態" }, { key: "alteration_anomaly", label: "異常處理" }, { key: "alteration_export", label: "導出" }] },
  ] },
];

const allRolePermissionKeys = rolePermissionMatrix.flatMap((group) => group.pages.flatMap((page) => page.permissions.map((permission) => permission.key)));

function seedStore() { return MeasureWorkflow.normalize(MeasureWorkflow.seedStore()); }

function ownerSession(username = "主賬號") {
  return { id: "owner", name: "系統管理員", username, role: "owner", permissions: ["employee_view", "measurement_followup", "record_export"] };
}

function readSessionUser() {
  const raw = localStorage.getItem(adminSessionKey);
  if (!raw) return null;
  if (raw === "1") return ownerSession();
  try {
    const value = JSON.parse(raw);
    return value?.username ? value : null;
  } catch {
    return null;
  }
}

async function hashPassword(value) {
  const bytes = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function isOwner() {
  return currentUser?.role === "owner";
}

function accountRoleIds(account) {
  if (Array.isArray(account?.role_ids)) return [...new Set(account.role_ids.filter(Boolean))];
  return account?.role_id ? [account.role_id] : [];
}

function rolesForAccount(account, store = loadFullStore()) {
  const roleIds = new Set(accountRoleIds(account));
  return (store.roles || []).filter((role) => roleIds.has(role.id));
}

function effectivePermissions(user = currentUser, store = loadFullStore()) {
  if (!user) return [];
  if (user.role === "owner") return allRolePermissionKeys;
  const account = store.subaccounts?.find(item => item.id === user.id);
  if (!account || account.status !== "enabled") return [];
  const roles = rolesForAccount(account, store);
  const hasRoleBinding = accountRoleIds(account).length > 0;
  const enabledRoles = roles.filter((role) => role.status === "enabled");
  if (hasRoleBinding && !enabledRoles.length) return [];
  const permissions = [...new Set(hasRoleBinding ? enabledRoles.flatMap((role) => role.permissions || []) : (account.permissions || []))];
  // Keep accounts created before role management usable during migration.
  if (permissions.includes("employee_view")) permissions.push("record_view_male", "record_view_female");
  return [...new Set(permissions)];
}

function hasPermission(permission) {
  return effectivePermissions().includes(permission);
}

function accessibleOrders(store = loadStore()) {
  return store.orders;
}

function accessibleEmployees(store = loadStore()) {
  const allowed = new Set(accessibleOrders(store).map((order) => order.order_id));
  return store.employees.filter((employee) => allowed.has(employee.order_id));
}

function accessibleMeasurements(store = loadStore()) {
  const allowed = new Set(accessibleOrders(store).map((order) => order.order_id));
  return store.measurements.filter((record) => allowed.has(record.employee?.order_id));
}

// Both order lists and secondary entry points (exports, appointments and service
// dialogs) read the same account-specific view of the shared prototype data.
const completeStores = new WeakMap();
let directorySnapshot;
let clientDirectory = [];
function readClientDirectory() {
  const raw = localStorage.getItem(OrderModel.key);
  if (raw !== directorySnapshot) {
    directorySnapshot = raw;
    try {
      const clients = JSON.parse(raw || "{}").clients;
      clientDirectory = Array.isArray(clients) ? clients : [];
    } catch {
      clientDirectory = [];
    }
  }
  return clientDirectory;
}

function assignedClients(store = loadFullStore()) {
  return OrderModel.clientScope(readClientDirectory(), currentUser, store.subaccounts || []);
}

function loadStore() {
  const store = loadFullStore();
  if (isOwner()) return store;
  const { view, complete } = OrderModel.businessView(store, assignedClients(store));
  completeStores.set(view, complete);
  return view;
}

function loadFullStore() {
  if (remoteMode) return storeCache;
  const raw = localStorage.getItem(adminStoreKey);
  if (!raw) {
    const seeded = seedStore();
    saveStore(seeded);
    return seeded;
  }
  try {
    const stored = JSON.parse(raw);
    const loaded = MeasureWorkflow.normalize({ ...seedStore(), ...stored, alterationTasks: Array.isArray(stored.alterationTasks) ? stored.alterationTasks : [] });
    let changed = false;
    const fallbackOrderId = loaded.orders?.length === 1 ? loaded.orders[0].order_id : "";
    loaded.appointmentSlots = (loaded.appointmentSlots || []).map((slot) => {
      if (slot.order_id || !fallbackOrderId) return slot;
      changed = true;
      return { ...slot, order_id: fallbackOrderId };
    });
    if (changed) saveStore(loaded);
    return loaded;
  } catch {
    const seeded = seedStore();
    saveStore(seeded);
    return seeded;
  }
}

function saveStore(store) {
  const complete = completeStores.get(store);
  if (complete) store = complete();
  storeCache = store;
  if (remoteMode) {
    fetch("/api/admin/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(store),
    }).catch(() => showToast("保存到服務器失敗，請確認本機服務仍在運行。"));
    return;
  }
  localStorage.setItem(adminStoreKey, JSON.stringify(store));
}

async function syncFromServer() {
  if (!remoteMode) return;
  const res = await fetch("/api/admin/state");
  if (!res.ok) throw new Error("讀取服務器資料失敗");
  storeCache = await res.json();
}

function showToast(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    toast.hidden = true;
  }, 2200);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function nowText() {
  return new Date().toLocaleString("zh-CN", { hour12: false }).replaceAll("/", "-");
}

function uid(prefix) {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
}

function initialAdminView() {
  if (isOwner()) return "orders";
  const priority = ["companies", "categories", "employees", "after-sales", "alterations", "records-male"];
  return priority.find(name => navButtons.some(btn => btn.dataset.view === name && !btn.hidden))
    || navButtons.find(btn => !btn.hidden)?.dataset.view || "dashboard";
}

function switchView(name) {
  const navView = (view) => view === "signatures" ? "orders" : view;
  const targetButton = navButtons.find((button) => button.dataset.view === navView(name));
  if (!targetButton || targetButton.hidden) name = initialAdminView();
  views.forEach((view) => view.classList.toggle("is-active", view.id === `view-${name}`));
  navButtons.forEach((button) => button.classList.toggle("is-active", button.dataset.view === navView(name)));
  document.getElementById("view-title").textContent = navButtons.find((button) => button.dataset.view === name)?.textContent || "總覽";
  window.orderAdmin?.open(name);
}

function applyAccessPolicy() {
  document.querySelectorAll("[data-owner-only]").forEach((element) => { element.hidden = !isOwner(); });
  document.querySelectorAll("[data-permission]").forEach((element) => { element.hidden = !hasPermission(element.dataset.permission); });
  document.querySelectorAll("[data-export-records]").forEach((button) => { button.hidden = !hasPermission("record_export"); });
  const userBox = document.getElementById("current-user");
  userBox.hidden = !currentUser;
  document.getElementById("current-user-name").textContent = currentUser?.name || currentUser?.username || "";
  const account = !isOwner() && loadFullStore().subaccounts.find(a => a.id === currentUser?.id);
  const roleName = isOwner() ? "主賬號 · 全部權限" : (rolesForAccount(account).map((role) => role.name).join("、") || "子賬號 · 舊權限");
  document.getElementById("current-user-role").textContent = roleName;
  userBox.dataset.initial = isOwner() ? "管" : (currentUser?.name || currentUser?.username || "").slice(0, 1);
  document.querySelectorAll(".nav-section").forEach(heading => {
    let next = heading.nextElementSibling;
    while (next?.matches("button[hidden]")) next = next.nextElementSibling;
    heading.hidden = !next?.matches("button[data-view]");
  });
  const active = navButtons.find((button) => button.classList.contains("is-active"));
  if (active?.hidden) switchView(initialAdminView());
}

function orderLabel(orderId) {
  const order = loadStore().orders.find((item) => item.order_id === orderId);
  return order ? `${order.order_id} / ${order.company_name}` : orderId;
}

function renderTable(targetId, headers, rows, emptyText = "暫無資料") {
  const target = document.getElementById(targetId);
  if (!rows.length) {
    target.innerHTML = `<thead><tr>${headers.map((item) => `<th>${item}</th>`).join("")}</tr></thead><tbody><tr><td colspan="${headers.length}">${emptyText}</td></tr></tbody>`;
    return;
  }
  target.innerHTML = `<thead><tr>${headers.map((item) => `<th>${item}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody>`;
}

function renderOrderSelect() {
  const selects = [document.getElementById("employee-order-select"), document.getElementById("import-order-select"), document.getElementById("appointment-order-select")].filter(Boolean);
  const store = loadStore();
  const orders = accessibleOrders(store);
  const options = orders.map((order) => `<option value="${escapeHtml(order.order_id)}">${escapeHtml(order.order_id)} / ${escapeHtml(order.company_name)}</option>`).join("");
  selects.forEach((select) => {
    select.innerHTML = options;
  });
  const departmentSelect = document.getElementById("employee-department-select");
  if (departmentSelect) {
    const current = departmentSelect.value;
    departmentSelect.innerHTML = (store.departments || []).map((department) => `<option value="${escapeHtml(department)}">${escapeHtml(department)}</option>`).join("");
    if ((store.departments || []).includes(current)) departmentSelect.value = current;
  }
  document.querySelectorAll(".export-order-select").forEach((exportSelect) => {
    const current = exportSelect.value;
    exportSelect.innerHTML = `<option value="">全部訂單</option>${options}`;
    exportSelect.value = orders.some((order) => order.order_id === current) ? current : "";
  });
  const employeeFilterOrder = document.getElementById("employee-filter-order");
  if (employeeFilterOrder) {
    const current = employeeFilterOrder.value;
    employeeFilterOrder.innerHTML = `<option value="">全部訂單</option>${options}`;
    employeeFilterOrder.value = orders.some((order) => order.order_id === current) ? current : "";
  }
}

function renderMetrics() {
  const store = loadStore();
  document.getElementById("metric-tailors").textContent = isOwner() ? store.tailors.length : "—";
  document.getElementById("metric-orders").textContent = accessibleOrders(store).length;
  document.getElementById("metric-employees").textContent = accessibleEmployees(store).length;
  document.getElementById("metric-records").textContent = accessibleMeasurements(store).length;
}

function renderTailors() {
  const rows = loadStore().tailors.map((item) => `
    <tr>
      <td>${item.name}</td><td>${item.username}</td><td>${item.has_password ? "已設置" : "未設置"}</td>
      <td><div class="row-actions">${isOwner() ? `<button type="button" data-edit-tailor="${item.id}">編輯</button><button class="danger" type="button" data-delete-tailor="${item.id}">刪除</button>` : "-"}</div></td>
    </tr>
  `);
  renderTable("tailor-table", ["姓名", "登入賬號", "密碼狀態", "操作"], rows);
}

function orderClientOptions(label, selected, editing = false) {
  const options = window.orderAdmin?.clients() || [];
  return `<option value="">${label}</option>` + options
    .filter(c => !editing || c.active || c.id === selected)
    .map(c => `<option value="${escapeHtml(c.id)}" ${selected === c.id ? "selected" : ""}>${escapeHtml(c.name)} · ${escapeHtml(c.code || c.id)}</option>`).join("");
}

const orderClientFilter = document.getElementById("order-client-filter");
orderClientFilter.onchange = renderOrders;

function renderOrders() {
  const clients = new Map((window.orderAdmin?.clients() || []).map(c => [c.id, c.name]));
  orderClientFilter.innerHTML = orderClientOptions("全部企業客戶", orderClientFilter.value);
  const orders = loadStore().orders.filter(item => !orderClientFilter.value || item.client_id === orderClientFilter.value);
  const canReadRoster = hasPermission("employee_view");
  const rows = orders.map(item => {
    const number = escapeHtml(item.order_id);
    const id = escapeHtml(item.id);
    const signatures = `<button type="button" data-open-signatures="${number}">簽字明細</button>`;
    const roster = canReadRoster && clients.has(item.client_id) ? `<button type="button" data-order-roster="${id}">員工名單</button>` : "";
    const actions = isOwner() ? `
      ${roster}
      <button type="button" data-order-progress="${number}">變更訂單進度</button>
      ${signatures}
      <button type="button" data-edit-order="${id}">修改</button>` : roster + signatures;
    return `<tr>
      <td>${number}<br>${escapeHtml(item.company_name)}</td>
      <td>${escapeHtml(clients.get(item.client_id) || "未關聯")}</td>
      <td>${garmentSummary(item, "男")}</td><td>${garmentSummary(item, "女")}</td><td>${quantityRuleSummary(item)}</td>
      <td><div class="row-actions">${actions}</div></td>
    </tr>`;
  });
  renderTable("order-table", ["訂單號 / 名稱", "企業客戶", "男士服裝配置", "女士服裝配置", "組合數量限制", "操作"], rows);
}

function employeeIsVerified(employee) {
  return employee.verification_status === "verified" && employee.signature_confirmation?.confirmStatus === "confirmed";
}

function confirmedQuantityItems(employee) {
  if (!employeeIsVerified(employee)) return [];
  const selectedSkuList = employee.signature_confirmation?.selectedSkuList;
  if (!Array.isArray(selectedSkuList)) return [];
  return selectedSkuList.map((item) => ({
    name: String(item.skuName || item.skuType || item.skuId || "服裝"),
    quantity: Number(item.quantity) || 0,
  })).filter((item) => item.quantity > 0);
}

function confirmedQuantitySummary(employee, html = false) {
  const items = confirmedQuantityItems(employee);
  if (!items.length) return employeeIsVerified(employee) ? "未選擇服裝" : "尚未確認";
  if (!html) return items.map((item) => `${item.name} × ${item.quantity}`).join("；");
  return `<div class="confirmed-quantity-list">${items.map((item) => `<span>${escapeHtml(item.name)} × ${item.quantity}</span>`).join("")}</div>`;
}

function filteredSignatureEmployees() {
  const name = document.getElementById("signature-filter-name").value.trim().toLowerCase();
  const employeeId = document.getElementById("signature-filter-employee").value.trim().toLowerCase();
  return loadStore().employees.filter((item) => {
    if (item.order_id !== signatureDetailState.orderId) return false;
    if (name && !String(item.name || "").toLowerCase().includes(name)) return false;
    if (employeeId && !String(item.employee_id || "").toLowerCase().includes(employeeId)) return false;
    return true;
  });
}

function renderSignatureDetails() {
  if (!signatureDetailState.orderId) return;
  const order = loadStore().orders.find((item) => item.order_id === signatureDetailState.orderId);
  const employees = filteredSignatureEmployees();
  const totalPages = Math.max(1, Math.ceil(employees.length / signatureDetailState.pageSize));
  signatureDetailState.page = Math.min(signatureDetailState.page, totalPages);
  const start = (signatureDetailState.page - 1) * signatureDetailState.pageSize;
  const rows = employees.slice(start, start + signatureDetailState.pageSize).map((item) => {
    const verified = employeeIsVerified(item);
    return `<tr><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.employee_id)}</td><td>${confirmedQuantitySummary(item, true)}</td><td><span class="status-badge ${verified ? "verified" : "unverified"}">${verified ? "已驗證" : "未驗證"}</span></td><td>${verified ? `<button class="danger" type="button" data-revoke-signature="${item.id}">撤銷驗證</button>` : "-"}</td></tr>`;
  });
  document.getElementById("signature-order-subtitle").textContent = order ? `${order.order_id} / ${order.company_name}｜共 ${employees.length} 名員工` : signatureDetailState.orderId;
  renderTable("signature-table", ["客戶姓名", "員工編號", "確認數量", "驗證狀態", "操作"], rows, "暫無員工明細");
  document.getElementById("signature-pagination").innerHTML = `<span>共 ${employees.length} 條，第 ${signatureDetailState.page} / ${totalPages} 頁，每頁最多 15 條</span><div><button class="secondary" type="button" data-signature-page="prev" ${signatureDetailState.page <= 1 ? "disabled" : ""}>上一頁</button><button class="secondary" type="button" data-signature-page="next" ${signatureDetailState.page >= totalPages ? "disabled" : ""}>下一頁</button></div>`;
}

function openSignatureDetails(orderId) {
  if (!hasPermission("order_view") || !accessibleOrders().some(order => order.order_id === orderId)) return;
  signatureDetailState.orderId = orderId;
  signatureDetailState.page = 1;
  document.getElementById("signature-filter-name").value = "";
  document.getElementById("signature-filter-employee").value = "";
  renderSignatureDetails();
  switchView("signatures");
  document.getElementById("view-title").textContent = "簽字明細";
}

function exportSignatureDetails() {
  const rows = filteredSignatureEmployees();
  const lines = [
    ["訂單號", "公司名", "客戶姓名", "員工編號", "確認數量", "驗證狀態", "簽字時間"].map(csvEscape).join(","),
    ...rows.map((item) => [signatureDetailState.orderId, orderLabel(signatureDetailState.orderId).split(" / ")[1] || "", item.name, item.employee_id, confirmedQuantitySummary(item), employeeIsVerified(item) ? "已驗證" : "未驗證", item.signature_confirmation?.signedAt || ""].map(csvEscape).join(",")),
  ];
  downloadCsvBlob(new Blob([`\ufeff${lines.join("\n")}`], { type: "text/csv;charset=utf-8" }), `${signatureDetailState.orderId}_簽字明細.csv`);
}

function garmentSummary(order, gender) {
  const garments = Array.isArray(order.garments) ? order.garments.filter((item) => item.gender === gender) : [];
  if (!garments.length) return "未配置";
  return garments.map((item) => `${escapeHtml(item.name)} × ${Number(item.default_quantity) || 1}${item.quantity_editable ? "（可改）" : "（固定）"}`).join("<br>");
}

function quantityRuleSummary(order) {
  const rules = Array.isArray(order.quantity_rules) ? order.quantity_rules : [];
  if (!rules.length) return "無限制";
  const garments = Array.isArray(order.garments) ? order.garments : [];
  return rules.map((rule) => {
    const garmentIds = Array.isArray(rule.garment_ids) ? rule.garment_ids : [];
    const names = garmentIds.map((id) => garments.find((item) => item.id === id)?.name).filter(Boolean);
    return `${rule.gender}士：${names.map(escapeHtml).join(" + ")}，合計${rule.operator === "eq" ? "剛好" : "不多於"} ${Number(rule.quantity) || 1} 件`;
  }).join("<br>");
}

function renderEmployees() {
  const employeeId = document.getElementById("employee-filter-id").value.trim().toLowerCase();
  const employeeName = document.getElementById("employee-filter-name").value.trim().toLowerCase();
  const orderId = document.getElementById("employee-filter-order").value;
  const employees = accessibleEmployees().filter((item) => {
    if (employeeId && !String(item.employee_id || "").toLowerCase().includes(employeeId)) return false;
    if (employeeName && !String(item.name || "").toLowerCase().includes(employeeName)) return false;
    if (orderId && item.order_id !== orderId) return false;
    return true;
  });
  const totalPages = Math.max(1, Math.ceil(employees.length / employeePagination.pageSize));
  employeePagination.page = Math.min(employeePagination.page, totalPages);
  const start = (employeePagination.page - 1) * employeePagination.pageSize;
  const rows = employees.slice(start, start + employeePagination.pageSize).map((item) => `
    <tr>
      <td>${item.employee_id}</td><td>${item.name}</td><td>${item.gender}</td><td>${item.height_cm || "-"}</td><td>${item.weight_kg || "-"}</td><td>${item.unit_name}</td><td>${orderLabel(item.order_id)}</td><td>${employeeRecords(item).length}</td>
      <td><div class="row-actions"><button type="button" data-open-archive="${item.id}">量體檔案</button>${isOwner() ? `<button type="button" data-edit-employee="${item.id}">編輯</button><button class="danger" type="button" data-delete-employee="${item.id}">刪除</button>` : ""}</div></td>
    </tr>
  `);
  renderTable("employee-table", ["員工編號", "姓名", "性別", "身高", "體重", "單位名字", "歸屬訂單 / 公司", "量體版本", "操作"], rows);
  document.getElementById("employee-pagination").innerHTML = `
    <span>共 ${employees.length} 條，第 ${employeePagination.page} / ${totalPages} 頁</span>
    <div>
      <button class="secondary" type="button" data-employee-page="prev" ${employeePagination.page <= 1 ? "disabled" : ""}>上一頁</button>
      <button class="secondary" type="button" data-employee-page="next" ${employeePagination.page >= totalPages ? "disabled" : ""}>下一頁</button>
    </div>`;
}

function employeeRecords(employee) {
  return accessibleMeasurements()
    .filter((record) => !record.archive_removed_at && record.employee?.order_id === employee.order_id && record.employee?.employee_id === employee.employee_id)
    .sort((a, b) => Number(b.version || 0) - Number(a.version || 0));
}

function versionLabel(recordOrVersion) {
  const version = typeof recordOrVersion === "object" ? recordOrVersion?.version : recordOrVersion;
  return version ? `V${Number(version).toFixed(1)}` : "-";
}

function recordStage(record) {
  if (record.stage) return record.stage;
  if (record.source === "import") return "批量導入";
  return Number(record.version || 0) <= 1 ? "原始量體" : "量體提交";
}

function recordDifference(record, records) {
  const previous = records.find((item) => Number(item.version || 0) < Number(record.version || 0));
  if (!previous) return "首個版本";
  const changes = Object.keys(measurementLabels).flatMap((key) => {
    const before = previous.measurements?.[key] ?? "";
    const after = record.measurements?.[key] ?? "";
    if (String(before) === String(after)) return [];
    const beforeNumber = Number(before);
    const afterNumber = Number(after);
    const delta = before !== "" && after !== "" && Number.isFinite(beforeNumber) && Number.isFinite(afterNumber)
      ? `（${afterNumber - beforeNumber > 0 ? "+" : ""}${(afterNumber - beforeNumber).toFixed(1)}）`
      : "";
    return [{ text: `${measurementLabels[key]}：${before || "-"} → ${after || "-"}${delta}`, magnitude: Number.isFinite(beforeNumber) && Number.isFinite(afterNumber) ? Math.abs(afterNumber - beforeNumber) : -1 }];
  }).sort((a, b) => b.magnitude - a.magnitude);
  return changes.length ? changes.map((item) => item.text).join("；") : "無差異";
}

function openArchive(employeeId) {
  const employee = loadStore().employees.find((item) => item.id === employeeId);
  if (!employee) return;
  document.getElementById("archive-title").textContent = `${employee.name} · 量體檔案`;
  document.getElementById("archive-subtitle").textContent = `${employee.employee_id}｜${orderLabel(employee.order_id)}｜共 ${employeeRecords(employee).length} 個版本`;
  const records = employeeRecords(employee);
  const rows = records.map((record) => `<tr><td>${versionLabel(record)}</td><td>${record.created_at || record.measured_at || "-"}</td><td>${recordStage(record)}</td><td>${record.tailor_name || "-"}</td><td>${recordRemark(record) || "-"}</td><td>${followupCell(record)}</td><td>${recordDifference(record, records)}</td><td><div class="row-actions">${hasPermission("measurement_followup") ? `<button type="button" data-followup-record="${record.measurement_id}">跟進</button>` : ""}${isOwner() ? `<button type="button" data-edit-record="${record.measurement_id}">修改</button><button class="danger" type="button" data-delete-record="${record.measurement_id}">刪除檔案版本</button>` : ""}</div></td></tr>`);
  renderTable("archive-table", ["版本", "創建時間", "數據階段", "裁縫師", "備註", "跟進事項", "較上一版差異", "操作"], rows, "該員工暫無量體版本");
  const dialog = document.getElementById("archive-dialog");
  dialog.dataset.employeeId = employeeId;
  if (!dialog.open) dialog.showModal();
}

function openRecordEditor(measurementId) {
  const record = loadStore().measurements.find((item) => item.measurement_id === measurementId);
  if (!record) return;
  const form = document.getElementById("record-edit-form");
  form.elements.measurement_id.value = measurementId;
  form.elements.remark.value = recordRemark(record);
  document.getElementById("record-edit-subtitle").textContent = `${record.employee?.customer_name || "-"}｜${versionLabel(record)}｜${record.created_at || record.measured_at || "-"}`;
  document.getElementById("record-measurement-fields").innerHTML = Object.entries(measurementLabels).map(([key, label]) => `<label><span>${label}</span><input name="${key}" value="${String(record.measurements?.[key] || "").replaceAll('"', '&quot;')}" /></label>`).join("");
  document.getElementById("record-edit-dialog").showModal();
}

function measurementSummary(record) {
  if (record.product_measurements?.length) return record.product_measurements.map(product => `${product.product_name}${product.pattern_name ? `［${product.pattern_name}］` : ''}：${product.fields.map(field => `${field.name} ${field.value === '' ? '未填寫' : field.value}${field.mode === 'body' ? '（淨體）' : field.mode === 'adjustment' ? `（版型 ${field.baseline}，加減 ${field.adjustment || '0'}，成衣）` : ''}`).join('、')}`).join('；');
  const entries = Object.entries(record.measurements || {});
  if (!entries.length) return "未填寫量體字段";
  return entries.map(([key, value]) => `${measurementLabels[key] || key}: ${value}`).join("；");
}

function recordRemark(record) {
  return record.final_remark || record.remark || "";
}

function followupCell(record) {
  const status = record.followup_status || "未標記";
  const statusClass = status === "已完成" ? "" : (status === "未標記" ? "is-disabled" : "is-pending");
  const details = [record.followup_owner, record.followup_due_date ? `下次：${record.followup_due_date}` : "", record.followup_note].filter(Boolean);
  return `<div class="followup-meta"><span class="status-pill ${statusClass}">${escapeHtml(status)}</span>${details.map((item) => `<small>${escapeHtml(item)}</small>`).join("")}</div>`;
}

function afterSaleItemSummary(record) {
  return (record.items || []).map((item) => `${escapeHtml(item.garment_name)} × ${Number(item.quantity) || 0}${item.closed ? "（已關閉）" : ""}`).join("<br>") || "-";
}

function afterSaleStatusLabel(record) {
  return record.source === "admin" && record.status === "門市收貨" ? "已簽收" : (record.status || "未記錄");
}

function afterSaleDateKey(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  return match ? `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}` : "";
}

let filteredAfterSales = [];
function renderAfterSales() {
  const store = loadStore();
  const keyword = document.getElementById("after-sale-filter-keyword").value.trim().toLowerCase();
  const unit = document.getElementById("after-sale-filter-unit").value.trim().toLowerCase();
  const startDate = document.getElementById("after-sale-filter-start").value;
  const endDate = document.getElementById("after-sale-filter-end").value;
  const status = document.getElementById("after-sale-filter-status").value;
  const records = (store.afterSales || []).filter((record) => {
    const haystack = `${record.id} ${record.employee_id} ${record.employee_name}`.toLowerCase();
    const recordUnit = String(record.employee_unit || "").toLowerCase();
    const recordDate = afterSaleDateKey(record.created_at);
    return (!keyword || haystack.includes(keyword))
      && (!unit || recordUnit.includes(unit))
      && (!startDate || (recordDate && recordDate >= startDate))
      && (!endDate || (recordDate && recordDate <= endDate))
      && (!status || (status === "已簽收" ? record.status === "門市收貨" : record.status === status));
  }).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  filteredAfterSales = records;
  const totalPages = Math.max(1, Math.ceil(records.length / afterSalePagination.pageSize));
  afterSalePagination.page = Math.min(afterSalePagination.page, totalPages);
  const start = (afterSalePagination.page - 1) * afterSalePagination.pageSize;
  const pageRecords = records.slice(start, start + afterSalePagination.pageSize);
  const selectableCount = pageRecords.filter((record) => !["完成派送", "已關閉"].includes(record.status)).length;
  const rows = pageRecords.map((record) => `
    <tr>
      <td><input class="after-sale-row-check" type="checkbox" value="${escapeHtml(record.id)}" aria-label="選擇 ${escapeHtml(record.id)}" ${["完成派送", "已關閉"].includes(record.status) ? "disabled" : ""} /></td>
      <td>${escapeHtml(record.id)}</td><td>${escapeHtml(record.created_at)}</td><td>${escapeHtml(record.employee_id)}</td><td>${escapeHtml(record.employee_name)}</td><td>${escapeHtml(orderLabel(record.order_id))}</td><td>${afterSaleItemSummary(record)}</td><td><span class="after-sale-status status-${record.status === "提交售後" ? "registered" : record.status === "完成派送" ? "completed" : "processed"}">${escapeHtml(afterSaleStatusLabel(record))}</span></td><td><button type="button" data-after-sale-detail="${escapeHtml(record.id)}">查看詳情 / 處理</button></td>
    </tr>`);
  renderTable("after-sale-table", [`<label class="table-check-all"><input id="after-sale-check-page" type="checkbox" aria-label="勾選當前頁" ${selectableCount ? "" : "disabled"} /><span>選擇</span></label>`, "登記編號", "登記時間", "員工編號", "姓名", "訂單 / 公司", "服裝 / 數量", "狀態", "操作"], rows, "暫無售後申請");
  document.getElementById("after-sale-pagination").innerHTML = `
    <span>共 ${records.length} 條，第 ${afterSalePagination.page} / ${totalPages} 頁</span>
    <div><label class="pagination-size"><span>每頁</span><select id="after-sale-page-size"><option value="15" ${afterSalePagination.pageSize === 15 ? "selected" : ""}>15 條/頁</option><option value="50" ${afterSalePagination.pageSize === 50 ? "selected" : ""}>50 條/頁</option><option value="100" ${afterSalePagination.pageSize === 100 ? "selected" : ""}>100 條/頁</option></select></label><button class="secondary" type="button" data-after-sale-page="prev" ${afterSalePagination.page <= 1 ? "disabled" : ""}>上一頁</button><button class="secondary" type="button" data-after-sale-page="next" ${afterSalePagination.page >= totalPages ? "disabled" : ""}>下一頁</button></div>`;
  updateAfterSaleSelection();
}

function updateAfterSaleSelection() {
  const selectable = [...document.querySelectorAll(".after-sale-row-check:not(:disabled)")];
  const count = selectable.filter((input) => input.checked).length;
  const checkPage = document.getElementById("after-sale-check-page");
  if (checkPage) {
    checkPage.checked = selectable.length > 0 && count === selectable.length;
    checkPage.indeterminate = count > 0 && count < selectable.length;
  }
  document.getElementById("after-sale-selected-count").textContent = `已選 ${count} 項`;
}

function openAfterSaleDetail(recordId) {
  if (!hasPermission("after_sales")) return;
  const record = (loadStore().afterSales || []).find((item) => item.id === recordId);
  if (!record) return;
  document.getElementById("after-sale-detail-title").textContent = `售後詳情 · ${record.id}`;
  document.getElementById("after-sale-detail-subtitle").textContent = `${record.employee_id} · ${record.employee_name}｜${orderLabel(record.order_id)}`;
  const signed = ["門市收貨", "已下單到工廠", "工廠交付，待派送", "完成派送", "已關閉"].includes(record.status) && MeasureWorkflow.receiptBatches(record).length > 0;
  const taskCount = (loadStore().alterationTasks || []).filter(task => task.source_after_sale_id === record.id).length;
  const canGenerate = isOwner() || hasPermission("alteration_view");
  document.getElementById("after-sale-detail-content").innerHTML = `
    <div class="after-sale-detail-actions">${signed && canGenerate ? `<button type="button" data-generate-alteration-tasks="${escapeHtml(record.id)}">${taskCount ? `已生成 ${taskCount} 个改衣任务，继续拆分` : "按签收数量拆分生成改衣任务"}</button>` : ""}</div><div class="after-sale-detail-meta"><div><span>狀態</span><strong>${escapeHtml(afterSaleStatusLabel(record))}</strong></div><div><span>預計交付日期</span><strong>${escapeHtml(record.estimated_delivery_date || "未填寫")}</strong></div><div><span>登記時間</span><strong>${escapeHtml(record.created_at)}</strong></div><div><span>最後更新</span><strong>${escapeHtml(record.updated_at || record.created_at)}</strong></div></div>
    <div class="table-wrap"><table><thead><tr><th>服裝</th><th>申請數量</th><th>累計簽收</th><th>換貨 / 修改需求</th><th>服裝處理</th></tr></thead><tbody>${(record.items || []).map((item) => `<tr><td>${escapeHtml(item.garment_name)}</td><td>${Number(item.quantity) || 0}</td><td>${escapeHtml(MeasureWorkflow.receivedLabel(record, item))}</td><td class="wrap-cell">${escapeHtml(item.demand)}</td><td>${item.closed ? `已關閉<br>${escapeHtml(item.closed.reason)}<br>${escapeHtml(item.closed.operator)} · ${escapeHtml(item.closed.closed_at)}` : ["提交售後", "門市收貨"].includes(record.status) ? `<button type="button" data-close-sale-item="${escapeHtml(record.id)}" data-item-index="${record.items.indexOf(item)}">關閉此服裝申請</button>` : "處理中"}</td></tr>`).join("")}</tbody></table></div>
    <p class="after-sale-detail-remark"><strong>補充說明：</strong>${escapeHtml(record.remark || "-")}</p>
    <div class="after-sale-history"><h4>狀態記錄</h4><div class="table-wrap"><table><thead><tr><th>時間</th><th>狀態 / 操作</th><th>操作人</th></tr></thead><tbody>${(record.status_history || []).map(item => `<tr><td>${escapeHtml(item.changed_at)}</td><td>${escapeHtml(item.action || item.status)}</td><td>${escapeHtml(item.operator || "未記錄")}</td></tr>`).join("")}</tbody></table></div></div>`;
  const stage = MeasureWorkflow.after.indexOf(record.status);
  const batches = MeasureWorkflow.receiptBatches(record);
  document.getElementById("after-sale-detail-content").innerHTML += `<section class="after-sale-history"><h4>簽收記錄（${batches.length} 次）</h4>${batches.map((batch, index) => `<div><strong>第 ${index + 1} 次 · ${escapeHtml(batch.received_at)}</strong><p>操作人：${escapeHtml(batch.operator || "未記錄")}</p><p>${(batch.items || []).filter(item => item.quantity > 0).map(item => `${escapeHtml(item.garment_name)} × ${item.quantity}`).join("、")}</p><p>備註：${escapeHtml(batch.remark || "-")}</p></div>`).join("") || "<p>暫無簽收記錄</p>"}</section>`;
  if (stage >= 0 && stage <= 1 && record.items.some(item => MeasureWorkflow.remainingQuantity(record, item) > 0)) document.getElementById("after-sale-detail-content").innerHTML += `<section class="receipt-panel"><h4>新增簽收</h4><p>填寫本次收到的數量，未帶來的填 0；累計數量不得超過申請數量。</p>${record.items.map((item, index) => MeasureWorkflow.remainingQuantity(record, item) > 0 ? `<label>${escapeHtml(item.garment_name)}（申請 ${item.quantity}，已收 ${MeasureWorkflow.receivedQuantity(record, item) || 0}，待收 ${MeasureWorkflow.remainingQuantity(record, item)}）<input type="number" data-receipt-item="${index}" min="0" max="${MeasureWorkflow.remainingQuantity(record, item)}" step="1" value="0"></label>` : "").join("")}<p>操作人：${escapeHtml(currentUser.username)}</p><label>本次簽收備註<textarea id="receipt-remark" rows="2"></textarea></label><button type="button" data-receive-after-sale="${escapeHtml(record.id)}">確認本次簽收</button></section>`;
  if (stage > 0 && stage < 4) document.getElementById("after-sale-detail-content").innerHTML += stage === 1 && !MeasureWorkflow.readyForFactory(record) ? "<p>請收齊仍需處理的服裝，或關閉不需送廠的服裝申請，再下單到工廠。</p>" : `<button type="button" data-advance-after-sale="${escapeHtml(record.id)}">確認${MeasureWorkflow.after[stage + 1]}</button>`;
  document.getElementById("after-sale-detail-dialog").showModal();
}

const adminAfterSaleState = { employeeId: "" };

function renderAdminAfterSaleEmployeeResults() {
  const store = loadStore();
  const orderId = document.getElementById("admin-after-sale-order").value;
  const keyword = document.getElementById("admin-after-sale-employee-search").value.trim().toLowerCase();
  const results = accessibleEmployees(store).filter(employee => employee.order_id === orderId && (!keyword || `${employee.employee_id} ${employee.name}`.toLowerCase().includes(keyword)));
  document.getElementById("admin-after-sale-employee-results").innerHTML = results.length ? results.slice(0, 8).map(employee => `<button type="button" class="after-sale-employee-result" data-admin-after-sale-employee="${escapeHtml(employee.employee_id)}"><strong>${escapeHtml(employee.employee_id)}</strong><span>${escapeHtml(employee.name)} · ${escapeHtml(employee.unit_name || "未填写单位")}</span></button>`).join("") : `<p class="dialog-tip">未找到匹配员工，请检查员工号和订单。</p>`;
}

function renderAdminAfterSaleItems(employeeId) {
  const store = loadStore();
  const orderId = document.getElementById("admin-after-sale-order").value;
  const employee = accessibleEmployees(store).find(item => item.employee_id === employeeId && item.order_id === orderId);
  if (!employee) return;
  adminAfterSaleState.employeeId = employeeId;
  document.getElementById("admin-after-sale-selected").hidden = false;
  document.getElementById("admin-after-sale-selected").innerHTML = `<strong>已选择员工：${escapeHtml(employee.employee_id)} · ${escapeHtml(employee.name)}</strong><span>${escapeHtml(employee.unit_name || "未填写单位")} · ${escapeHtml(employee.order_id)}</span>`;
  const items = MeasureWorkflow.afterSaleGarments(store, employee);
  document.getElementById("admin-after-sale-items").innerHTML = items.length ? items.map(item => `
    <div class="after-sale-admin-item" data-admin-after-sale-product="${escapeHtml(item.id)}">
      <label class="after-sale-admin-item-check"><input class="admin-after-sale-item-check" type="checkbox" /><span><strong>${escapeHtml(item.name)}</strong><small>本次最多 ${item.quantity} 件 · 剩餘 ${item.remaining} 件次</small></span></label>
      <label><span>數量</span><input class="admin-after-sale-item-quantity" type="number" min="1" max="${item.quantity}" step="1" value="1" disabled /></label>
      <label class="after-sale-demand"><span>售後要求</span><textarea class="admin-after-sale-item-demand" rows="2" placeholder="例如：褲長縮短 2cm" disabled></textarea></label>
    </div>`).join("") : '<p class="dialog-tip">此員工在本訂單暫無可申請售後的產品。</p>';
  document.getElementById("admin-after-sale-submit").disabled = !items.length;
  document.getElementById("admin-after-sale-error").hidden = true;
}

function resetAdminAfterSaleEmployee() {
  adminAfterSaleState.employeeId = "";
  document.getElementById("admin-after-sale-employee-search").value = "";
  document.getElementById("admin-after-sale-selected").hidden = true;
  document.getElementById("admin-after-sale-items").innerHTML = '<p class="dialog-tip">請先選擇員工，系統會帶出該員工在此訂單下可售後的服裝。</p>';
  document.getElementById("admin-after-sale-error").hidden = true;
  document.getElementById("admin-after-sale-submit").disabled = true;
  renderAdminAfterSaleEmployeeResults();
}

function openAdminAfterSaleDialog() {
  const store = loadStore();
  const form = document.getElementById("admin-after-sale-form");
  form.reset();
  form.elements.order_id.innerHTML = accessibleOrders(store).map(order => `<option value="${escapeHtml(order.order_id)}">${escapeHtml(order.order_id)} · ${escapeHtml(order.company_name)}</option>`).join("");
  resetAdminAfterSaleEmployee();
  document.getElementById("after-sale-create-dialog").showModal();
}

function submitAdminAfterSale(form) {
  if (!form.closest("dialog").open) return;
  const store = loadStore();
  const employee = accessibleEmployees(store).find(item => item.employee_id === adminAfterSaleState.employeeId && item.order_id === form.elements.order_id.value);
  const error = document.getElementById("admin-after-sale-error");
  if (!employee) { error.textContent = "請先搜尋並選擇員工。"; error.hidden = false; return; }
  const selected = [...form.querySelectorAll(".admin-after-sale-item-check:checked")].map(check => {
    const row = check.closest("[data-admin-after-sale-product]");
    return {
      garment_id: row.dataset.adminAfterSaleProduct,
      quantity: row.querySelector(".admin-after-sale-item-quantity").valueAsNumber,
      demand: row.querySelector(".admin-after-sale-item-demand").value.trim(),
    };
  });
  const saleItems = MeasureWorkflow.validateAfterSaleItems(MeasureWorkflow.afterSaleGarments(store, employee), selected);
  if (!saleItems) { error.textContent = "請勾選目前可售後的服裝，並填寫有效數量及售後要求。若額度已變動，請重新選擇員工。"; error.hidden = false; return; }
  const now = nowText();
  const id = `ASADMIN${now.replace(/[^0-9]/g, "").slice(0, 12)}${String((store.afterSales || []).filter(item => item.source === "admin").length + 1).padStart(3, "0")}`;
  const record = { id, source: "admin", employee_id: employee.employee_id, employee_name: employee.name, employee_gender: employee.gender, employee_unit: employee.unit_name, order_id: employee.order_id, items: saleItems, remark: form.elements.remark.value.trim(), status: "門市收貨", created_at: now, updated_at: now, receipt: { operator: currentUser.username, operator_id: currentUser.id, received_at: now, remark: "后台新建售后单，门店提交即签收", items: saleItems.map(item => ({ garment_id: item.garment_id, garment_name: item.garment_name, quantity: item.quantity })) }, receipts: [{ operator: currentUser.username, operator_id: currentUser.id, received_at: now, remark: "后台新建售后单，门店提交即签收", items: saleItems.map(item => ({ garment_id: item.garment_id, garment_name: item.garment_name, quantity: item.quantity })) }], status_history: [{ status: "門市收貨", action: "后台新建售后单并完成门店签收", changed_at: now, operator: currentUser.username, operator_id: currentUser.id }] };
  store.afterSales ||= [];
  store.afterSales.unshift(record);
  saveStore(store);
  form.closest("dialog").close();
  renderAll();
  showToast(`售后单 ${id} 已提交并标记为已签收。`);
}

function generateAlterationTasksFromAfterSale(recordId) {
  const store = loadStore();
  const record = (store.afterSales || []).find(item => item.id === recordId);
  if (!record || !["門市收貨", "已簽收", "已下單到工廠", "工廠交付，待派送", "完成派送", "已關閉"].includes(record.status) || !MeasureWorkflow.receiptBatches(record).length) return showToast("只有已签收且有实际签收记录的售后单可以拆分改衣任务。");
  const existing = new Set((store.alterationTasks || []).filter(task => task.source_after_sale_id === record.id).map(task => task.source_after_sale_item_key));
  let created = 0;
  (record.items || []).forEach((item, itemIndex) => {
    const received = MeasureWorkflow.receivedQuantity(record, item) || 0;
    for (let unit = 1; unit <= received; unit += 1) {
      const key = `${item.garment_id || item.garment_name}-${itemIndex}-${unit}`;
      if (existing.has(key) || item.closed) continue;
      const now = nowText();
      const taskId = `ALT${now.replace(/[^0-9]/g, "").slice(0, 12)}${String((store.alterationTasks || []).length + created + 1).padStart(3, "0")}`;
      const barcode = `ALT-${taskId.slice(3)}-01`;
      const task = { id: taskId, source_after_sale_id: record.id, source_after_sale_item_key: key, employee_id: record.employee_id, employee_name: record.employee_name, employee_gender: record.employee_gender, employee_unit: record.employee_unit, order_id: record.order_id, store_name: record.employee_unit || "门市", type: "普通改衣", status: "待分配", location: record.employee_unit || "门市", tailor_org: "", tailor_name: "", requires_fee: false, fee_amount: "", paid: false, created_by: currentUser.username, created_at: now, updated_at: now, items: [{ id: `${taskId}-01`, barcode, sku_id: item.garment_id, garment_name: item.garment_name, quantity: 1, alteration: item.demand, status: "待分配", location: record.employee_unit || "门市", completed: false, anomaly: false }], handovers: [{ id: uid("HOV"), type: "门市收衣", from: record.employee_name, to: record.employee_unit || "门市", operator: currentUser.username, operator_id: currentUser.id, handover_at: now, location: record.employee_unit || "门市", expected_quantity: 1, actual_quantity: 1, barcodes: [barcode], remark: `由售后单 ${record.id} 签收明细拆分` }], anomalies: [], history: [{ action: `由售后单 ${record.id} 拆分生成`, operator: currentUser.username, operator_id: currentUser.id, at: now }] };
      store.alterationTasks ||= [];
      store.alterationTasks.unshift(task);
      created += 1;
    }
  });
  if (!created) return showToast("该售后单的签收服装已全部生成改衣任务，未重复创建。");
  record.alteration_tasks_generated_at = nowText();
  record.alteration_task_count = (store.alterationTasks || []).filter(task => task.source_after_sale_id === record.id).length;
  record.status_history ||= [];
  record.status_history.push({ status: record.status, action: `拆分生成 ${created} 个改衣任务`, changed_at: nowText(), operator: currentUser.username, operator_id: currentUser.id });
  saveStore(store);
  renderAll();
  openAfterSaleDetail(record.id);
  showToast(`已按签收数量生成 ${created} 个一物一码改衣任务。`);
}

function requestFactoryDeliveryDate(context) {
  const dialog = document.getElementById("factory-delivery-dialog");
  const form = document.getElementById("factory-delivery-form");
  const input = document.getElementById("factory-delivery-date");
  document.getElementById("factory-delivery-context").textContent = context;
  form.reset();
  input.setCustomValidity("");
  dialog.returnValue = "";
  return new Promise(resolve => {
    input.oninput = () => input.setCustomValidity("");
    form.onsubmit = event => {
      event.preventDefault();
      input.setCustomValidity(MeasureWorkflow.validDeliveryDate(input.value) ? "" : "請填寫有效的預計交付日期。");
      if (form.reportValidity()) dialog.close(input.value);
    };
    document.getElementById("cancel-factory-delivery").onclick = () => dialog.close("");
    dialog.addEventListener("close", () => resolve(dialog.returnValue || null), {once: true});
    dialog.showModal();
  });
}

async function applyAfterSaleStatus() {
  if (!hasPermission("after_sales")) return;
  const ids = [...document.querySelectorAll(".after-sale-row-check:checked")].map(input => input.value);
  const status = document.getElementById("after-sale-batch-status").value;
  const store = loadStore();
  const records = (store.afterSales || []).filter(record => ids.includes(record.id));
  if (!records.length || !status) return showToast("請選擇記錄與下一階段。");
  if (records.some(record => MeasureWorkflow.after.indexOf(record.status) < 1 || MeasureWorkflow.after[MeasureWorkflow.after.indexOf(record.status) + 1] !== status)) return showToast("請逐筆核對門市收貨；批量處理僅支持已收貨記錄順序進入下一階段。");
  if (status === "已下單到工廠" && records.some(record => !MeasureWorkflow.readyForFactory(record))) return showToast("仍有服裝未收齊，請完成簽收或關閉其申請。");
  let deliveryDate;
  if (status === "已下單到工廠") {
    deliveryDate = await requestFactoryDeliveryDate(`為 ${records.length} 筆售後填寫預計交付日期。`);
    if (!deliveryDate) return;
  } else if (!confirm(`確認將 ${records.length} 筆售後更新為「${status}」？`)) return;
  records.forEach(record => advanceAfterSale(record, status, deliveryDate));
  saveStore(store);
  renderAfterSales();
  showToast("售後進度已更新。");
}
function advanceAfterSale(record, status, deliveryDate) {
  if (status === "已下單到工廠") {
    if (!MeasureWorkflow.validDeliveryDate(deliveryDate)) throw new Error("請填寫有效的預計交付日期。");
    record.estimated_delivery_date = deliveryDate;
  }
  record.status = status;
  record.updated_at = nowText();
  record.status_history ||= [];
  record.status_history.push({status, ...(status === "已下單到工廠" ? {estimated_delivery_date: deliveryDate} : {}), changed_at: record.updated_at, operator: currentUser.username, operator_id: currentUser.id});
}

let filteredAlterations = [];
const alterationStatuses = ["門市已收衣", "待分配", "改衣中", "師傅已交回", "門市驗收", "待派送", "支行代簽", "已完成", "員工中止", "門市確認退回", "待處理異常"];

function alterationItemQuantity(task) {
  const expected = (task.items || []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const latest = [...(task.handovers || [])].reverse().find(item => ["師傅交回", "門市驗收", "支行代簽"].includes(item.type));
  return { expected, actual: latest ? Number(latest.actual_quantity) || 0 : expected };
}

function alterationItemSummary(task) {
  return (task.items || []).map(item => `${item.garment_name} × ${Number(item.quantity) || 0}`).join("；") || "未建立服裝明細";
}

function alterationStatusClass(status) {
  if (["已完成", "支行代簽"].includes(status)) return "status-completed";
  if (["待處理異常", "員工中止"].includes(status)) return "status-alert";
  if (["改衣中", "门市质检", "待派送"].includes(status)) return "status-processing";
  return "status-registered";
}

function renderAlterations() {
  if (!document.getElementById("alteration-table")) return;
  const store = loadStore();
  const keyword = document.getElementById("alteration-filter-keyword").value.trim().toLowerCase();
  const status = document.getElementById("alteration-filter-status").value;
  const type = document.getElementById("alteration-filter-type").value;
  const anomalyOnly = document.getElementById("alteration-filter-anomaly").checked;
  filteredAlterations = (store.alterationTasks || []).filter(task => {
    const haystack = [task.id, task.employee_id, task.employee_name, task.order_id, task.tailor_name, task.store_name].join(" ").toLowerCase();
    return (!keyword || haystack.includes(keyword)) && (!status || task.status === status) && (!type || task.type === type) && (!anomalyOnly || (task.anomalies || []).some(item => !item.closed_at));
  });
  const totalPages = Math.max(1, Math.ceil(filteredAlterations.length / alterationPagination.pageSize));
  alterationPagination.page = Math.min(alterationPagination.page, totalPages);
  const start = (alterationPagination.page - 1) * alterationPagination.pageSize;
  const pageRecords = filteredAlterations.slice(start, start + alterationPagination.pageSize);
  const rows = pageRecords.map(task => {
    const quantities = alterationItemQuantity(task);
    const unresolved = (task.anomalies || []).filter(item => !item.closed_at).length;
    return `<tr><td><input class="alteration-row-check" type="checkbox" value="${escapeHtml(task.id)}" aria-label="选择 ${escapeHtml(task.id)}" ${alterationSelection.has(task.id) ? "checked" : ""} /></td><td><strong>${escapeHtml(task.id)}</strong><small class="table-subtext">${escapeHtml(task.created_at || "")}</small></td><td>${escapeHtml(task.employee_id)}<small class="table-subtext">${escapeHtml(task.employee_name)} · ${escapeHtml(task.order_id)}</small></td><td>${escapeHtml(task.type)}</td><td class="wrap-cell">${escapeHtml(alterationItemSummary(task))}<small class="table-subtext">理論 ${quantities.expected} 件 · 交接最新 ${quantities.actual} 件</small></td><td><span class="alteration-status ${alterationStatusClass(task.status)}">${escapeHtml(task.status)}</span></td><td>${escapeHtml(task.tailor_name || "未分配")}<small class="table-subtext">QC：${escapeHtml(task.qc_name || "未分配")}</small><small class="table-subtext">${escapeHtml(task.location || "未記錄")}</small></td><td>${task.requires_fee ? `${task.paid ? "已收款" : "待收款"} · ${escapeHtml(task.fee_amount || "待定")}` : "免費"}</td><td>${unresolved ? `<span class="status-pill is-pending">${unresolved} 項</span>` : "-"}</td><td><button type="button" data-alteration-detail="${escapeHtml(task.id)}">查看 / 處理</button></td></tr>`;
  });
  renderTable("alteration-table", [`<label class="table-check-all"><input id="alteration-check-page" type="checkbox" aria-label="选择当前页" /><span>选择</span></label>`, "改衣任務", "員工 / 訂單", "任務類型", "服裝明細 / 數量", "狀態", "師傅 / QC / 位置", "收款", "異常", "操作"], rows, "暫無改衣任務");
  document.getElementById("alteration-pagination").innerHTML = `<div>共 ${filteredAlterations.length} 筆 · 第 ${alterationPagination.page} / ${totalPages} 頁</div><div><label class="pagination-size"><span>每頁</span><select id="alteration-page-size"><option value="15" ${alterationPagination.pageSize === 15 ? "selected" : ""}>15 條/頁</option><option value="50" ${alterationPagination.pageSize === 50 ? "selected" : ""}>50 條/頁</option></select></label><button class="secondary" type="button" data-alteration-page="prev" ${alterationPagination.page <= 1 ? "disabled" : ""}>上一頁</button><button class="secondary" type="button" data-alteration-page="next" ${alterationPagination.page >= totalPages ? "disabled" : ""}>下一頁</button></div>`;
  const pending = (store.alterationTasks || []).filter(task => task.status === "待處理異常" || (task.anomalies || []).some(item => !item.closed_at)).length;
  document.getElementById("alteration-summary").innerHTML = `<div><span>任務總數</span><strong>${(store.alterationTasks || []).length}</strong></div><div><span>師傅在手</span><strong>${(store.alterationTasks || []).filter(task => task.status === "改衣中").length}</strong></div><div><span>門市質檢</span><strong>${(store.alterationTasks || []).filter(task => task.status === "门市质检").length}</strong></div><div><span>待派送</span><strong>${(store.alterationTasks || []).filter(task => task.status === "待派送").length}</strong></div><div class="is-warning"><span>待處理異常</span><strong>${pending}</strong></div>`;
  updateAlterationSelection();
}

function updateAlterationSelection() {
  document.querySelectorAll(".alteration-row-check").forEach(input => {
    if (input.checked) alterationSelection.add(input.value);
    else alterationSelection.delete(input.value);
  });
  const count = alterationSelection.size;
  const countNode = document.getElementById("alteration-selected-count");
  const printButton = document.getElementById("print-alteration-barcodes");
  if (countNode) countNode.textContent = `已选 ${count} 个任务`;
  if (printButton) printButton.disabled = count === 0;
  const pageChecks = [...document.querySelectorAll(".alteration-row-check")];
  const pageCheck = document.getElementById("alteration-check-page");
  if (pageCheck) {
    pageCheck.checked = pageChecks.length > 0 && pageChecks.every(input => input.checked);
    pageCheck.indeterminate = pageChecks.some(input => input.checked) && !pageCheck.checked;
  }
}

function alterationBarcodePattern(value) {
  let pattern = "101";
  for (const char of String(value || "")) {
    const bits = char.charCodeAt(0).toString(2).padStart(8, "0");
    pattern += bits.split("").map(bit => bit === "1" ? "11" : "0").join("") + "0";
  }
  return `${pattern}101`;
}

function printAlterationBarcodes() {
  const tasks = (loadStore().alterationTasks || []).filter(task => alterationSelection.has(task.id));
  const labels = tasks.flatMap(task => (task.items || []).map(item => ({ task, item })));
  if (!labels.length) return showToast("请先选择要打印的改衣任务。");
  const popup = window.open("", "alteration-barcode-print", "width=900,height=700");
  if (!popup) return showToast("浏览器阻止了打印预览窗口，请允许弹窗后重试。");
  const labelMarkup = labels.map(({ task, item }) => {
    const location = task.store_name || task.employee_unit || "门市";
    const employee = [task.employee_id, task.employee_name].filter(Boolean).join(" ");
    const pattern = alterationBarcodePattern(item.barcode);
    const bars = [...pattern].map(bit => `<i class="${bit === "1" ? "is-dark" : ""}"></i>`).join("");
    return `<article class="label"><div class="label-head"><span>${escapeHtml(location)}</span><strong>${escapeHtml(employee)}</strong></div><div class="label-change"><strong>${escapeHtml(item.garment_name)}：</strong>${escapeHtml(item.alteration)}</div><div class="barcode"><div class="barcode-bars" aria-label="条码 ${escapeHtml(item.barcode)}">${bars}</div><div class="barcode-value">${escapeHtml(item.barcode)}</div></div><div class="label-foot"><span>任务 ${escapeHtml(task.id)}</span><span>${escapeHtml(item.sku_id || "")} · 1 件</span></div></article>`;
  }).join("");
  popup.document.write(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>改衣条码打印</title><style>@page{size:auto;margin:10mm}*{box-sizing:border-box}body{margin:0;color:#111;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei","Segoe UI",sans-serif}.toolbar{padding:12px 0;text-align:right}.toolbar button{border:1px solid #c9d1e0;border-radius:6px;padding:7px 15px;background:#f4f6fa;color:#24324b;font:600 14px inherit;cursor:pointer}.labels{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10mm 8mm}.label{min-height:58mm;border:1px solid #777;padding:6mm 7mm 4mm;break-inside:avoid;background:#fff}.label-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;font-size:15px;line-height:1.25}.label-head span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.label-head strong{flex:0 0 auto;font-weight:500;white-space:nowrap}.label-change{min-height:1.4em;margin-top:5mm;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:15px;line-height:1.4}.label-change strong{font-weight:500}.barcode{margin:5mm auto 0;text-align:center}.barcode-bars{display:flex;width:82%;height:24mm;margin:0 auto;align-items:stretch;overflow:hidden}.barcode-bars i{display:block;flex:1 1 1px;min-width:1px;background:#fff}.barcode-bars i.is-dark{background:#111}.barcode-value{margin-top:1mm;font:700 18px/1.1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:2px;white-space:nowrap}.label-foot{display:flex;justify-content:space-between;gap:10px;margin-top:3mm;color:#656b75;font-size:10px;line-height:1.2}.label-foot span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}@media print{.toolbar{display:none}.labels{gap:8mm 6mm}}</style></head><body><div class="toolbar"><button onclick="window.print()">打印</button></div><main class="labels">${labelMarkup}</main></body></html>`);
  popup.document.close();
  popup.focus();
  popup.setTimeout(() => popup.print(), 300);
}

function alterationTask(taskId) {
  return (loadStore().alterationTasks || []).find(item => item.id === taskId);
}

function openAlterationDetail(taskId) {
  const task = alterationTask(taskId);
  if (!task) return;
  const quantities = alterationItemQuantity(task);
  document.getElementById("alteration-detail-title").textContent = `改衣任務 · ${task.id}`;
  document.getElementById("alteration-detail-subtitle").textContent = `${task.employee_id} · ${task.employee_name}｜${task.order_id} · ${task.store_name || "未記錄門市"}`;
  const canProcess = isOwner() || hasPermission("alteration_process");
  const actions = [];
  if (canProcess && ["門市已收衣", "待分配"].includes(task.status)) actions.push(`<button class="secondary" type="button" data-alteration-action="stop" data-alteration-id="${escapeHtml(task.id)}">員工中止</button>`);
  if (canProcess && task.requires_fee && !task.paid) actions.push(`<button class="secondary" type="button" data-alteration-action="paid" data-alteration-id="${escapeHtml(task.id)}">登記已收款</button>`);
  if (isOwner() || hasPermission("alteration_anomaly")) actions.push(`<button class="danger" type="button" data-alteration-action="anomaly" data-alteration-id="${escapeHtml(task.id)}">登記異常</button>`);
  const anomalyRows = (task.anomalies || []).map(item => `<tr><td>${escapeHtml(item.type)}</td><td>${escapeHtml(item.description)}</td><td>${escapeHtml(item.created_by)} · ${escapeHtml(item.created_at)}</td><td>${item.closed_at ? `已關閉：${escapeHtml(item.conclusion)}<br>${escapeHtml(item.closed_by)} · ${escapeHtml(item.closed_at)}` : `<span class="status-pill is-pending">待處理</span> ${isOwner() || hasPermission("alteration_anomaly") ? `<button type="button" data-alteration-action="close-anomaly" data-alteration-id="${escapeHtml(task.id)}" data-anomaly-id="${escapeHtml(item.id)}">填寫處理結論</button>` : ""}`}</td></tr>`).join("");
  const history = (task.history || []).map(item => `<tr><td>${escapeHtml(item.at)}</td><td>${escapeHtml(item.action)}</td><td>${escapeHtml(item.operator || "未記錄")}</td></tr>`).join("");
  const handovers = (task.handovers || []).map(item => `<tr><td>${escapeHtml(item.type)}</td><td>${escapeHtml(item.from || "-")}</td><td>${escapeHtml(item.to || "-")}</td><td>${escapeHtml(item.handover_at || "-")}</td><td>${Number(item.expected_quantity) || 0} / ${Number(item.actual_quantity) || 0}</td><td>${escapeHtml(item.location || "-")}<small class="table-subtext">${escapeHtml(item.remark || "")}</small></td></tr>`).join("");
  document.getElementById("alteration-detail-content").innerHTML = `<div class="alteration-detail-actions">${actions.join("")}</div><div class="alteration-detail-meta"><div><span>狀態</span><strong>${escapeHtml(task.status)}</strong></div><div><span>當前位置</span><strong>${escapeHtml(task.location || "未記錄")}</strong></div><div><span>師傅 / 加工組織</span><strong>${escapeHtml(task.tailor_name || "未分配")} · ${escapeHtml(task.tailor_org || "-")}</strong></div><div><span>QC</span><strong>${escapeHtml(task.qc_name || "未分配")}</strong></div><div><span>數量核對</span><strong>理論 ${quantities.expected} 件 · 最新交接 ${quantities.actual} 件 · 差異 ${quantities.actual - quantities.expected}</strong></div><div><span>收款</span><strong>${task.requires_fee ? `${task.paid ? "已收款" : "待收款"} · ${escapeHtml(task.fee_amount || "待定")}` : "免費改衣"}</strong></div><div><span>創建記錄</span><strong>${escapeHtml(task.created_by || "-")} · ${escapeHtml(task.created_at || "-")}</strong></div></div><h4>逐件服裝與條碼</h4><div class="table-wrap"><table><thead><tr><th>內部編號</th><th>條碼</th><th>SKU / 服裝</th><th>修改內容</th><th>數量</th><th>狀態 / 位置</th></tr></thead><tbody>${(task.items || []).map(item => `<tr><td>${escapeHtml(item.id)}</td><td><code>${escapeHtml(item.barcode)}</code></td><td>${escapeHtml(item.sku_id)} / ${escapeHtml(item.garment_name)}</td><td class="wrap-cell">${escapeHtml(item.alteration)}</td><td>${Number(item.quantity) || 0}</td><td>${escapeHtml(item.status)}<small class="table-subtext">${escapeHtml(item.location || "-")}</small></td></tr>`).join("")}</tbody></table></div><section class="alteration-detail-section"><h4>交接记录</h4><div class="table-wrap"><table><thead><tr><th>类型</th><th>交出方</th><th>接收方</th><th>时间</th><th>应交 / 实交</th><th>地点 / 备注</th></tr></thead><tbody>${handovers || '<tr><td colspan="6">暂无交接记录</td></tr>'}</tbody></table></div></section><section class="alteration-detail-section"><h4>异常记录</h4><div class="table-wrap"><table><thead><tr><th>类型</th><th>说明</th><th>创建</th><th>处理</th></tr></thead><tbody>${anomalyRows || '<tr><td colspan="4">暂无异常记录</td></tr>'}</tbody></table></div></section><section class="alteration-detail-section"><h4>审计历史</h4><div class="table-wrap"><table><thead><tr><th>时间</th><th>操作</th><th>操作人</th></tr></thead><tbody>${history || '<tr><td colspan="3">暂无历史记录</td></tr>'}</tbody></table></div></section>`;
  document.getElementById("alteration-detail-dialog").showModal();
}

function recordAlterationHistory(task, action) {
  task.updated_at = nowText();
  task.history ||= [];
  task.history.push({ action, operator: currentUser.username, operator_id: currentUser.id, at: task.updated_at });
}

function addAlterationHandover(task, type, from, to, remark = "") {
  const quantities = alterationItemQuantity(task);
  task.handovers ||= [];
  task.handovers.push({ id: uid("HOV"), type, from, to, operator: currentUser.username, operator_id: currentUser.id, handover_at: nowText(), location: task.location, expected_quantity: quantities.expected, actual_quantity: quantities.expected, barcodes: (task.items || []).flatMap(item => Array(Number(item.quantity) || 0).fill(item.barcode)), remark });
}

function renderAlterationAssignmentScans() {
  const store = loadStore();
  const tasks = [...alterationAssignmentState.taskIds].map(taskId => (store.alterationTasks || []).find(task => task.id === taskId)).filter(Boolean);
  renderTable("alteration-assignment-scan-table", ["任务编号", "条码", "员工 / 服装", "当前状态", "操作"], tasks.map(task => {
    const item = task.items?.[0] || {};
    return `<tr><td>${escapeHtml(task.id)}</td><td><code>${escapeHtml(item.barcode || "")}</code></td><td>${escapeHtml(task.employee_id)} · ${escapeHtml(task.employee_name)}<small class="table-subtext">${escapeHtml(item.garment_name || "")}</small></td><td>${escapeHtml(task.status)}</td><td><button class="secondary" type="button" data-remove-alteration-scan="${escapeHtml(task.id)}">移除</button></td></tr>`;
  }), "请扫描任务条码");
}

function openAlterationAssignment(taskId = "", initialTaskIds = []) {
  if (!isOwner() && !hasPermission("alteration_process")) return;
  const store = loadStore();
  alterationAssignmentState.taskIds = new Set(initialTaskIds);
  alterationAssignmentState.currentTaskId = taskId;
  const task = (store.alterationTasks || []).find(item => item.id === taskId);
  if (task?.items?.[0]?.barcode && ["門市已收衣", "待分配"].includes(task.status)) alterationAssignmentState.taskIds.add(task.id);
  alterationAssignmentState.taskIds = new Set([...alterationAssignmentState.taskIds].filter(id => {
    const selected = (store.alterationTasks || []).find(item => item.id === id);
    return selected && ["門市已收衣", "待分配"].includes(selected.status);
  }));
  const select = document.getElementById("alteration-assign-tailor");
  select.innerHTML = (store.tailors || []).map(tailor => `<option value="${escapeHtml(tailor.id)}">${escapeHtml(tailor.name)} · ${escapeHtml(tailor.username || "")}</option>`).join("");
  document.getElementById("alteration-assign-error").hidden = true;
  renderAlterationAssignmentScans();
  document.getElementById("alteration-assign-dialog").showModal();
  document.getElementById("alteration-barcode-scan").focus();
}

function addAlterationBarcodeScan(value) {
  const barcode = String(value || "").trim();
  if (!barcode) return;
  const error = document.getElementById("alteration-assign-error");
  const store = loadStore();
  const match = (store.alterationTasks || []).find(task => task.items?.some(item => item.barcode === barcode));
  if (!match) {
    error.textContent = `未找到条码 ${barcode} 对应的改衣任务。`;
    error.hidden = false;
  } else if (!["門市已收衣", "待分配"].includes(match.status)) {
    error.textContent = `任务 ${match.id} 当前为“${match.status}”，不能再次分配。`;
    error.hidden = false;
  } else if (alterationAssignmentState.taskIds.has(match.id)) {
    error.textContent = `任务 ${match.id} 已在待分配清单中，未重复加入。`;
    error.hidden = false;
  } else {
    alterationAssignmentState.taskIds.add(match.id);
    error.hidden = true;
    renderAlterationAssignmentScans();
  }
  document.getElementById("alteration-barcode-scan").value = "";
  document.getElementById("alteration-barcode-scan").focus();
}

function confirmAlterationAssignment(form) {
  const tailorId = form.elements.tailor_id.value;
  const store = loadStore();
  const tailor = (store.tailors || []).find(item => item.id === tailorId);
  const taskIds = [...alterationAssignmentState.taskIds];
  const error = document.getElementById("alteration-assign-error");
  if (!tailor || !taskIds.length) {
    error.textContent = "请先选择师傅并扫描至少一个任务条码。";
    error.hidden = false;
    return;
  }
  const selected = (store.alterationTasks || []).filter(task => taskIds.includes(task.id));
  if (selected.length !== taskIds.length || selected.some(task => !["門市已收衣", "待分配"].includes(task.status))) {
    error.textContent = "待分配清单中有任务状态已变化，请重新扫描。";
    error.hidden = false;
    return;
  }
  selected.forEach(task => {
    task.tailor_org = task.tailor_org || "自雇团队";
    task.tailor_name = tailor.name;
    task.status = "改衣中";
    task.location = task.tailor_org || task.tailor_name;
    (task.items || []).forEach(item => { item.status = task.status; item.location = task.location; });
    addAlterationHandover(task, "交給師傅", task.store_name || "門市", task.tailor_name, "分配完成，直接进入改衣中");
    recordAlterationHistory(task, `分配師傅并进入改衣中：${task.tailor_name}`);
  });
  saveStore(store);
  const currentTaskId = alterationAssignmentState.currentTaskId;
  alterationAssignmentState.taskIds = new Set();
  alterationAssignmentState.currentTaskId = "";
  alterationSelection.clear();
  document.getElementById("alteration-assign-dialog").close();
  renderAll();
  if (currentTaskId) openAlterationDetail(currentTaskId);
  showToast(`已将 ${selected.length} 个单件任务分配给 ${tailor.name}，状态已更新为改衣中。`);
}

function renderAlterationReturnScans() {
  const store = loadStore();
  const tasks = [...alterationReturnState.taskIds].map(taskId => (store.alterationTasks || []).find(task => task.id === taskId)).filter(Boolean);
  renderTable("alteration-return-scan-table", ["任务编号", "条码", "员工 / 服装", "当前状态", "操作"], tasks.map(task => {
    const item = task.items?.[0] || {};
    return `<tr><td>${escapeHtml(task.id)}</td><td><code>${escapeHtml(item.barcode || "")}</code></td><td>${escapeHtml(task.employee_id)} · ${escapeHtml(task.employee_name)}<small class="table-subtext">${escapeHtml(item.garment_name || "")}</small></td><td>${escapeHtml(task.status)}</td><td><button class="secondary" type="button" data-remove-alteration-return="${escapeHtml(task.id)}">移除</button></td></tr>`;
  }), "请扫描师傅交回的任务条码");
}

function openAlterationReturnDialog(initialTaskIds = []) {
  if (!isOwner() && !hasPermission("alteration_process")) return;
  const store = loadStore();
  alterationReturnState.taskIds = new Set(initialTaskIds.filter(taskId => {
    const task = (store.alterationTasks || []).find(item => item.id === taskId);
    return task?.status === "改衣中";
  }));
  document.getElementById("alteration-return-error").hidden = true;
  renderAlterationReturnScans();
  document.getElementById("alteration-return-dialog").showModal();
  document.getElementById("alteration-return-scan").focus();
}

function addAlterationReturnScan(value) {
  const barcode = String(value || "").trim();
  if (!barcode) return;
  const error = document.getElementById("alteration-return-error");
  const store = loadStore();
  const match = (store.alterationTasks || []).find(task => task.items?.some(item => item.barcode === barcode));
  if (!match) {
    error.textContent = `未找到条码 ${barcode} 对应的改衣任务。`;
    error.hidden = false;
  } else if (match.status !== "改衣中") {
    error.textContent = `任务 ${match.id} 当前为“${match.status}”，不能登记师傅交回。`;
    error.hidden = false;
  } else if (alterationReturnState.taskIds.has(match.id)) {
    error.textContent = `任务 ${match.id} 已在待签收清单中，未重复加入。`;
    error.hidden = false;
  } else {
    alterationReturnState.taskIds.add(match.id);
    error.hidden = true;
    renderAlterationReturnScans();
  }
  document.getElementById("alteration-return-scan").value = "";
  document.getElementById("alteration-return-scan").focus();
}

function confirmAlterationReturn() {
  const store = loadStore();
  const taskIds = [...alterationReturnState.taskIds];
  const error = document.getElementById("alteration-return-error");
  if (!taskIds.length) {
    error.textContent = "请至少扫描一个师傅交回的任务条码。";
    error.hidden = false;
    return;
  }
  const selected = (store.alterationTasks || []).filter(task => taskIds.includes(task.id));
  if (selected.length !== taskIds.length || selected.some(task => task.status !== "改衣中")) {
    error.textContent = "待签收清单中有任务状态已变化，请重新扫描。";
    error.hidden = false;
    return;
  }
  selected.forEach(task => {
    const storeName = task.store_name || "門市";
    task.status = "门市质检";
    task.location = storeName;
    (task.items || []).forEach(item => { item.status = task.status; item.location = task.location; item.completed = false; });
    addAlterationHandover(task, "師傅交回", task.tailor_name || "師傅", storeName, "扫码签收，待门市质检");
    recordAlterationHistory(task, "師傅交回門市，进入门市质检");
  });
  saveStore(store);
  alterationReturnState.taskIds = new Set();
  alterationSelection.clear();
  document.getElementById("alteration-return-dialog").close();
  renderAll();
  showToast(`已签收 ${selected.length} 个任务，状态更新为门市质检。`);
}

function renderAlterationQcAssignmentScans() {
  const store = loadStore();
  const tasks = [...alterationQcAssignmentState.taskIds].map(taskId => (store.alterationTasks || []).find(task => task.id === taskId)).filter(Boolean);
  renderTable("alteration-qc-assignment-scan-table", ["任务编号", "条码", "员工 / 服装", "当前状态", "操作"], tasks.map(task => {
    const item = task.items?.[0] || {};
    return `<tr><td>${escapeHtml(task.id)}</td><td><code>${escapeHtml(item.barcode || "")}</code></td><td>${escapeHtml(task.employee_id)} · ${escapeHtml(task.employee_name)}<small class="table-subtext">${escapeHtml(item.garment_name || "")}</small></td><td>${escapeHtml(task.status)}</td><td><button class="secondary" type="button" data-remove-alteration-qc-scan="${escapeHtml(task.id)}">移除</button></td></tr>`;
  }), "请扫描门市质检条码");
}

function openAlterationQcAssignment(taskId = "", initialTaskIds = []) {
  if (!isOwner() && !hasPermission("alteration_process")) return;
  const store = loadStore();
  alterationQcAssignmentState.taskIds = new Set(initialTaskIds);
  alterationQcAssignmentState.currentTaskId = taskId;
  const task = (store.alterationTasks || []).find(item => item.id === taskId);
  if (task?.items?.[0]?.barcode && task.status === "门市质检" && !task.qc_name) alterationQcAssignmentState.taskIds.add(task.id);
  alterationQcAssignmentState.taskIds = new Set([...alterationQcAssignmentState.taskIds].filter(id => {
    const selected = (store.alterationTasks || []).find(item => item.id === id);
    return selected && selected.status === "门市质检" && !selected.qc_name;
  }));
  const select = document.getElementById("alteration-qc-assign-inspector");
  select.innerHTML = (store.qcs || []).map(qc => `<option value="${escapeHtml(qc.id)}">${escapeHtml(qc.name)}${qc.username ? ` · ${escapeHtml(qc.username)}` : ""}</option>`).join("");
  document.getElementById("alteration-qc-assign-error").hidden = true;
  renderAlterationQcAssignmentScans();
  document.getElementById("alteration-qc-assign-dialog").showModal();
  document.getElementById("alteration-qc-barcode-scan").focus();
}

function addAlterationQcBarcodeScan(value) {
  const barcode = String(value || "").trim();
  if (!barcode) return;
  const error = document.getElementById("alteration-qc-assign-error");
  const store = loadStore();
  const match = (store.alterationTasks || []).find(task => task.items?.some(item => item.barcode === barcode));
  if (!match) {
    error.textContent = `未找到条码 ${barcode} 对应的改衣任务。`;
    error.hidden = false;
  } else if (match.status !== "门市质检") {
    error.textContent = `任务 ${match.id} 当前为“${match.status}”，不能分配 QC。`;
    error.hidden = false;
  } else if (match.qc_name) {
    error.textContent = `任务 ${match.id} 已分配 QC：${match.qc_name}。`;
    error.hidden = false;
  } else if (alterationQcAssignmentState.taskIds.has(match.id)) {
    error.textContent = `任务 ${match.id} 已在待分配清单中，未重复加入。`;
    error.hidden = false;
  } else {
    alterationQcAssignmentState.taskIds.add(match.id);
    error.hidden = true;
    renderAlterationQcAssignmentScans();
  }
  document.getElementById("alteration-qc-barcode-scan").value = "";
  document.getElementById("alteration-qc-barcode-scan").focus();
}

function confirmAlterationQcAssignment(form) {
  const qcId = form.elements.qc_id.value;
  const store = loadStore();
  const qc = (store.qcs || []).find(item => item.id === qcId);
  const taskIds = [...alterationQcAssignmentState.taskIds];
  const error = document.getElementById("alteration-qc-assign-error");
  if (!qc || !taskIds.length) {
    error.textContent = "请先选择 QC 并扫描至少一个任务条码。";
    error.hidden = false;
    return;
  }
  const selected = (store.alterationTasks || []).filter(task => taskIds.includes(task.id));
  if (selected.length !== taskIds.length || selected.some(task => task.status !== "门市质检" || task.qc_name)) {
    error.textContent = "待分配清单中有任务状态或 QC 已变化，请重新扫描。";
    error.hidden = false;
    return;
  }
  selected.forEach(task => {
    const storeName = task.store_name || "門市";
    task.qc_id = qc.id;
    task.qc_name = qc.name;
    task.location = storeName;
    (task.items || []).forEach(item => { item.status = task.status; item.location = task.location; });
    addAlterationHandover(task, "分配QC", storeName, task.qc_name, "门市质检任务已分配");
    recordAlterationHistory(task, `分配QC：${task.qc_name}`);
  });
  saveStore(store);
  const currentTaskId = alterationQcAssignmentState.currentTaskId;
  alterationQcAssignmentState.taskIds = new Set();
  alterationQcAssignmentState.currentTaskId = "";
  alterationSelection.clear();
  document.getElementById("alteration-qc-assign-dialog").close();
  renderAll();
  if (currentTaskId) openAlterationDetail(currentTaskId);
  showToast(`已将 ${selected.length} 个单件任务分配给 ${qc.name}。`);
}

function renderAlterationQcReturnScans() {
  const store = loadStore();
  const tasks = [...alterationQcReturnState.taskIds].map(taskId => (store.alterationTasks || []).find(task => task.id === taskId)).filter(Boolean);
  renderTable("alteration-qc-return-scan-table", ["任务编号", "条码", "员工 / 服装", "QC", "操作"], tasks.map(task => {
    const item = task.items?.[0] || {};
    return `<tr><td>${escapeHtml(task.id)}</td><td><code>${escapeHtml(item.barcode || "")}</code></td><td>${escapeHtml(task.employee_id)} · ${escapeHtml(task.employee_name)}<small class="table-subtext">${escapeHtml(item.garment_name || "")}</small></td><td>${escapeHtml(task.qc_name || "未分配")}</td><td><button class="secondary" type="button" data-remove-alteration-qc-return="${escapeHtml(task.id)}">移除</button></td></tr>`;
  }), "请扫描 QC 交回条码");
}

function openAlterationQcReturnDialog(initialTaskIds = []) {
  if (!isOwner() && !hasPermission("alteration_process")) return;
  const store = loadStore();
  alterationQcReturnState.taskIds = new Set(initialTaskIds.filter(taskId => {
    const task = (store.alterationTasks || []).find(item => item.id === taskId);
    return task?.status === "门市质检" && task.qc_name;
  }));
  document.getElementById("alteration-qc-return-error").hidden = true;
  renderAlterationQcReturnScans();
  document.getElementById("alteration-qc-return-dialog").showModal();
  document.getElementById("alteration-qc-return-scan").focus();
}

function addAlterationQcReturnScan(value) {
  const barcode = String(value || "").trim();
  if (!barcode) return;
  const error = document.getElementById("alteration-qc-return-error");
  const store = loadStore();
  const match = (store.alterationTasks || []).find(task => task.items?.some(item => item.barcode === barcode));
  if (!match) {
    error.textContent = `未找到条码 ${barcode} 对应的改衣任务。`;
    error.hidden = false;
  } else if (match.status !== "门市质检") {
    error.textContent = `任务 ${match.id} 当前为“${match.status}”，不能登记 QC 交回。`;
    error.hidden = false;
  } else if (!match.qc_name) {
    error.textContent = `任务 ${match.id} 尚未分配 QC，不能登记交回。`;
    error.hidden = false;
  } else if (alterationQcReturnState.taskIds.has(match.id)) {
    error.textContent = `任务 ${match.id} 已在待回收清单中，未重复加入。`;
    error.hidden = false;
  } else {
    alterationQcReturnState.taskIds.add(match.id);
    error.hidden = true;
    renderAlterationQcReturnScans();
  }
  document.getElementById("alteration-qc-return-scan").value = "";
  document.getElementById("alteration-qc-return-scan").focus();
}

function confirmAlterationQcReturn() {
  const store = loadStore();
  const taskIds = [...alterationQcReturnState.taskIds];
  const error = document.getElementById("alteration-qc-return-error");
  if (!taskIds.length) {
    error.textContent = "请至少扫描一个 QC 交回的任务条码。";
    error.hidden = false;
    return;
  }
  const selected = (store.alterationTasks || []).filter(task => taskIds.includes(task.id));
  if (selected.length !== taskIds.length || selected.some(task => task.status !== "门市质检" || !task.qc_name)) {
    error.textContent = "待回收清单中有任务状态或 QC 已变化，请重新扫描。";
    error.hidden = false;
    return;
  }
  selected.forEach(task => {
    const storeName = task.store_name || "門市";
    task.status = "待派送";
    task.location = storeName;
    (task.items || []).forEach(item => { item.status = task.status; item.location = task.location; item.completed = true; });
    addAlterationHandover(task, "QC交回", task.qc_name, storeName, "扫码回收，质检完成");
    recordAlterationHistory(task, "QC 交回门市，质检完成，进入待派送");
  });
  saveStore(store);
  alterationQcReturnState.taskIds = new Set();
  alterationSelection.clear();
  document.getElementById("alteration-qc-return-dialog").close();
  renderAll();
  showToast(`已回收 ${selected.length} 个任务，状态更新为待派送。`);
}

function processAlteration(taskId, action, anomalyId = "") {
  const store = loadStore();
  const task = (store.alterationTasks || []).find(item => item.id === taskId);
  if (!task) return;
  if (action === "stop") {
    if (!confirm("確認員工中止改衣？系统将保留原任务并进入退回员工流程。")) return; task.status = "員工中止"; task.location = task.store_name || "門市"; (task.items || []).forEach(item => item.status = task.status); recordAlterationHistory(task, "員工中止改衣（交師傅前）");
  } else if (action === "paid") {
    const amount = prompt("請確認實收手工費金額", task.fee_amount || ""); if (amount === null || !amount.trim()) return; task.fee_amount = amount.trim(); task.paid = true; task.paid_by = currentUser.username; task.paid_at = nowText(); recordAlterationHistory(task, `登記手工費已收款：${task.fee_amount}`);
  } else if (action === "anomaly") {
    const type = prompt("異常类型（数量差异 / 错衣 / 损坏 / 遗失 / 其他）", "數量差異"); if (type === null || !type.trim()) return; const description = prompt("請填寫異常說明", ""); if (description === null || !description.trim()) return; task.anomalies ||= []; task.anomalies.push({ id: uid("EXC"), type: type.trim(), description: description.trim(), created_by: currentUser.username, created_at: nowText() }); task.status = "待處理異常"; recordAlterationHistory(task, `登記異常：${type.trim()}`);
  } else if (action === "close-anomaly") {
    const anomaly = (task.anomalies || []).find(item => item.id === anomalyId && !item.closed_at); if (!anomaly) return; const conclusion = prompt("請填寫异常处理结论（必填）", ""); if (conclusion === null || !conclusion.trim()) return; anomaly.conclusion = conclusion.trim(); anomaly.closed_by = currentUser.username; anomaly.closed_at = nowText(); recordAlterationHistory(task, `關閉異常：${conclusion.trim()}`); if (!(task.anomalies || []).some(item => !item.closed_at)) task.status = task.items.some(item => item.completed) ? "待派送" : task.status;
  }
  saveStore(store); renderAll(); openAlterationDetail(taskId);
}

function openAlterationTaskDialog() {
  const form = document.getElementById("alteration-task-form");
  const store = loadStore();
  form.reset();
  form.elements.order_id.innerHTML = accessibleOrders(store).map(order => `<option value="${escapeHtml(order.order_id)}">${escapeHtml(order.order_id)} · ${escapeHtml(order.company_name)}</option>`).join("");
  form.elements.order_id.value = accessibleOrders(store)[0]?.order_id || "";
  populateAlterationTaskEmployees(form, store);
  populateAlterationTaskProducts(form, store);
  document.getElementById("alteration-task-dialog").showModal();
}

function populateAlterationTaskEmployees(form, store, selectedEmployeeId = "") {
  const orderId = form.elements.order_id.value;
  const employees = accessibleEmployees(store).filter(employee => employee.order_id === orderId);
  form.elements.employee_id.innerHTML = employees.map(employee => `<option value="${escapeHtml(employee.employee_id)}">${escapeHtml(employee.employee_id)} · ${escapeHtml(employee.name)}</option>`).join("");
  form.elements.employee_id.value = employees.some(employee => employee.employee_id === selectedEmployeeId)
    ? selectedEmployeeId
    : (employees[0]?.employee_id || "");
}

function alterationTaskProducts(store, orderId, employeeId) {
  const order = (store.orders || []).find(item => item.order_id === orderId);
  const employee = (store.employees || []).find(item => item.employee_id === employeeId && item.order_id === orderId);
  if (!order) return [];
  if (employee) return MeasureWorkflow.garments(store, employee).map(item => ({ id: item.id, name: item.name }));
  return (order.garments || []).map(item => ({ id: item.id, name: item.name }));
}

function populateAlterationTaskProducts(form, store, selectedSkuId = "") {
  const products = alterationTaskProducts(store, form.elements.order_id.value, form.elements.employee_id.value);
  form.elements.sku_id.innerHTML = products.map(product => `<option value="${escapeHtml(product.id)}">${escapeHtml(product.id)} · ${escapeHtml(product.name)}</option>`).join("");
  form.elements.sku_id.value = products.some(product => product.id === selectedSkuId)
    ? selectedSkuId
    : (products[0]?.id || "");
}

function submitAlterationTask(form) {
  const data = Object.fromEntries(new FormData(form));
  const store = loadStore();
  const employee = store.employees.find(item => item.employee_id === data.employee_id && item.order_id === data.order_id);
  const product = alterationTaskProducts(store, data.order_id, data.employee_id).find(item => item.id === data.sku_id);
  if (!employee || !product || !data.alteration.trim() || !Number.isInteger(Number(data.quantity)) || Number(data.quantity) < 1) return showToast("請完整填寫订单、员工、改衣产品、数量和修改内容。");
  const createdAt = nowText();
  const id = `ALT${createdAt.replace(/[^0-9]/g, "").slice(0, 12)}${String((store.alterationTasks || []).length + 1).padStart(3, "0")}`;
  const quantity = Number(data.quantity);
  const storeName = employee.unit_name || "門市";
  const tasks = Array.from({ length: quantity }, (_, index) => {
    const taskId = `${id}-${String(index + 1).padStart(2, "0")}`;
    const barcode = `ALT-${taskId.slice(3)}-01`;
    const item = { id: `${taskId}-01`, barcode, sku_id: product.id, garment_name: product.name, quantity: 1, alteration: data.alteration.trim(), status: "門市已收衣", location: storeName, completed: false, anomaly: false };
    return { id: taskId, employee_id: employee.employee_id, employee_name: employee.name, employee_gender: employee.gender, employee_unit: employee.unit_name, order_id: data.order_id || employee.order_id, store_name: storeName, type: data.requires_fee === "on" ? "收費改衣" : data.type, status: "門市已收衣", location: storeName, tailor_org: "", tailor_name: "", requires_fee: data.requires_fee === "on", fee_amount: data.fee_amount.trim(), paid: false, created_by: currentUser.username, created_at: createdAt, updated_at: createdAt, items: [item], handovers: [{ id: uid("HOV"), type: "門市收衣", from: employee.name, to: storeName, operator: currentUser.username, operator_id: currentUser.id, handover_at: createdAt, location: storeName, expected_quantity: 1, actual_quantity: 1, barcodes: [barcode], remark: "現場清點完成" }], anomalies: [], history: [{ action: "建立改衣任務", operator: currentUser.username, operator_id: currentUser.id, at: createdAt }] };
  });
  store.alterationTasks ||= [];
  store.alterationTasks.unshift(...tasks);
  saveStore(store);
  form.closest("dialog").close();
  renderAll();
  showToast(`已建立 ${tasks.length} 个单件改衣任务。`);
}

function renderRecords(gender) {
  const view = document.getElementById(gender === "男" ? "view-records-male" : "view-records-female");
  const nameQuery = view.querySelector(".record-name-search").value.trim().toLowerCase();
  const employeeQuery = view.querySelector(".record-employee-search").value.trim().toLowerCase();
  const records = accessibleMeasurements().filter((record) => {
    if (record.employee?.gender !== gender) return false;
    const name = String(record.employee?.customer_name || "").toLowerCase();
    const employeeId = String(record.employee?.employee_id || "").toLowerCase();
    return (!nameQuery || name.includes(nameQuery)) && (!employeeQuery || employeeId.includes(employeeQuery));
  });
  const paging = recordPagination[gender];
  const totalPages = Math.max(1, Math.ceil(records.length / paging.pageSize));
  paging.page = Math.min(paging.page, totalPages);
  const start = (paging.page - 1) * paging.pageSize;
  const rows = records
    .slice(start, start + paging.pageSize)
    .map((record) => `
      <tr>
        <td>${versionLabel(record)}</td><td>${record.measurement_id}</td><td>${record.created_at || record.measured_at || "-"}</td><td>${record.tailor_name || "-"}</td><td>${record.employee?.employee_id || "-"}</td><td>${record.employee?.customer_name || "-"}</td><td>${orderLabel(record.employee?.order_id)}</td><td>${record.body_notes?.join("、") || "-"}</td><td>${escapeHtml(measurementSummary(record))}</td><td>${followupCell(record)}</td><td>${hasPermission("measurement_followup") ? `<button type="button" data-followup-record="${record.measurement_id}">跟進</button>` : "-"}</td>
      </tr>
    `);
  renderTable(gender === "男" ? "male-record-table" : "female-record-table", ["版本", "記錄ID", "創建時間", "裁縫師", "員工編號", "姓名", "訂單 / 公司", "特殊體型", "量體字段", "跟進事項", "操作"], rows, "暫無量體記錄");
  const target = document.querySelector(`[data-record-pagination="${gender}"]`);
  target.innerHTML = `
    <span>共 ${records.length} 條，第 ${paging.page} / ${totalPages} 頁</span>
    <div>
      <button class="secondary" type="button" data-record-page="${gender}" data-page-action="prev" ${paging.page <= 1 ? "disabled" : ""}>上一頁</button>
      <button class="secondary" type="button" data-record-page="${gender}" data-page-action="next" ${paging.page >= totalPages ? "disabled" : ""}>下一頁</button>
    </div>`;
}

function renderSubaccounts() {
  const accounts = loadStore().subaccounts || [];
  const store = loadStore();
  const rows = accounts.map((account) => {
    const roles = rolesForAccount(account, store);
    const roleNames = roles.map((role) => `${escapeHtml(role.name)}${role.status === "disabled" ? ' <span class="status-pill is-disabled">已停用</span>' : ""}`).join("、");
    return `<tr><td><strong>${escapeHtml(account.name)}</strong><small class="table-subtext">${escapeHtml(account.username)}</small></td><td>${roleNames || "未綁定角色"}</td><td><span class="status-pill ${account.status === "enabled" ? "" : "is-disabled"}">${account.status === "enabled" ? "已啟用" : "已停用"}</span></td><td>${escapeHtml(account.last_login_at || "從未登入")}</td><td><div class="row-actions"><button type="button" data-edit-subaccount="${account.id}">編輯</button><button class="secondary" type="button" data-toggle-subaccount="${account.id}">${account.status === "enabled" ? "停用" : "啟用"}</button><button class="danger" type="button" data-delete-subaccount="${account.id}">刪除</button></div></td></tr>`;
  });
  renderTable("subaccount-table", ["子賬號 / 登入賬號", "角色", "賬號狀態", "最近登入", "操作"], rows, "暫無子賬號");
}

function renderRolePermissionMatrix(selected = []) {
  const selectedSet = new Set(selected);
  const rows = rolePermissionMatrix.flatMap((group) => group.pages.map((page, pageIndex) => {
    const pageKeys = page.permissions.map((permission) => permission.key);
    const pageChecked = pageKeys.every((key) => selectedSet.has(key));
    const groupKeys = group.pages.flatMap((item) => item.permissions.map((permission) => permission.key));
    const groupChecked = groupKeys.every((key) => selectedSet.has(key));
    const groupCell = pageIndex === 0 ? `<td class="permission-group-cell" rowspan="${group.pages.length}"><label><input type="checkbox" data-role-group="${escapeHtml(group.group)}" ${groupChecked ? "checked" : ""} /><span>${escapeHtml(group.group)}</span></label></td>` : "";
    const pageCell = `<td class="permission-page-cell"><label><input type="checkbox" data-role-page="${escapeHtml(page.name)}" ${pageChecked ? "checked" : ""} /><span>${escapeHtml(page.name)}</span></label></td>`;
    const actionCells = page.permissions.map((permission) => `<label class="permission-action"><input type="checkbox" name="role_permission" value="${escapeHtml(permission.key)}" ${selectedSet.has(permission.key) ? "checked" : ""} /><span>${escapeHtml(permission.label)}</span></label>`).join("");
    return `<tr data-role-group-row="${escapeHtml(group.group)}" data-role-page-row="${escapeHtml(page.name)}">${groupCell}${pageCell}<td class="permission-actions-cell">${actionCells}</td></tr>`;
  }));
  renderTable("permission-matrix-table", ["歸屬", "頁面", "接口"], rows, "暫無可配置權限");
}

function renderRoles() {
  const store = loadStore();
  const accounts = store.subaccounts || [];
  const rows = (store.roles || []).map((role) => {
    const accountCount = accounts.filter((account) => accountRoleIds(account).includes(role.id)).length;
    const permissionCount = (role.permissions || []).filter((permission) => allRolePermissionKeys.includes(permission)).length;
    return `<tr><td><strong>${escapeHtml(role.name)}</strong><small class="table-subtext">${escapeHtml(role.id)}</small></td><td><span class="status-pill ${role.status === "enabled" ? "" : "is-disabled"}">${role.status === "enabled" ? "已啟用" : "已停用"}</span></td><td>${permissionCount} 項</td><td>${accountCount} 個</td><td>${escapeHtml(role.updated_at || "未修改")}</td><td><div class="row-actions"><button type="button" data-edit-role="${escapeHtml(role.id)}">編輯權限</button><button class="secondary" type="button" data-toggle-role="${escapeHtml(role.id)}">${role.status === "enabled" ? "停用" : "啟用"}</button><button class="danger" type="button" data-delete-role="${escapeHtml(role.id)}">刪除</button></div></td></tr>`;
  });
  renderTable("role-table", ["角色名稱", "狀態", "權限數", "綁定子賬號", "最近修改", "操作"], rows, "暫無角色");
}

function renderSubaccountRoleSelect(account = null) {
  const select = document.getElementById("subaccount-role-select");
  if (!select) return;
  const roles = loadStore().roles || [];
  const selectedIds = new Set(accountRoleIds(account));
  if (!selectedIds.size) {
    const defaultRole = roles.find((role) => role.status === "enabled") || roles[0];
    if (defaultRole) selectedIds.add(defaultRole.id);
  }
  select.innerHTML = roles.map((role) => `<option value="${escapeHtml(role.id)}" ${selectedIds.has(role.id) ? "selected" : ""}>${escapeHtml(role.name)}${role.status === "disabled" ? "（已停用）" : ""}</option>`).join("");
  updateSubaccountRoleSummary();
}

function updateSubaccountRoleSummary() {
  const select = document.getElementById("subaccount-role-select");
  const summary = document.getElementById("subaccount-role-summary");
  if (!select || !summary) return;
  const roles = (loadStore().roles || []).filter((role) => [...select.selectedOptions].some((option) => option.value === role.id));
  const enabledRoles = roles.filter((role) => role.status === "enabled");
  const permissions = new Set(enabledRoles.flatMap((role) => role.permissions || []));
  summary.textContent = roles.length
    ? `已選 ${roles.length} 個角色 · 繼承 ${permissions.size} 項權限${enabledRoles.length ? "" : "；所選角色均已停用，無法登入"}`
    : "請至少選擇一個角色。";
}

function appointmentBookings(store, slotId) {
  return (store.appointments || []).filter((item) => item.slot_id === slotId && item.status === "booked");
}

function appointmentSlotTime(slot) {
  return `${slot.date} ${slot.start_time}–${slot.end_time}`;
}

function appointmentBookingGender(store, booking) {
  if (booking.employee_gender) return booking.employee_gender;
  const employee = (store.employees || []).find((item) => item.employee_id === booking.employee_id && (!booking.order_id || item.order_id === booking.order_id));
  return employee?.gender || "-";
}

function updateAppointmentSelection(slots = loadStore().appointmentSlots || []) {
  const validIds = new Set(slots.map((slot) => slot.id));
  [...appointmentSelection].forEach((slotId) => {
    if (!validIds.has(slotId)) appointmentSelection.delete(slotId);
  });
  const checkboxes = [...document.querySelectorAll(".appointment-slot-check")];
  const checkAll = document.getElementById("appointment-check-all");
  if (checkAll) {
    checkAll.checked = checkboxes.length > 0 && checkboxes.every((input) => input.checked);
    checkAll.indeterminate = checkboxes.some((input) => input.checked) && !checkAll.checked;
  }
  const count = appointmentSelection.size;
  document.getElementById("appointment-selected-count").textContent = `已選 ${count} 個時段`;
  document.getElementById("export-appointment-details").disabled = count === 0;
}

function renderAppointments() {
  const store = loadStore();
  const slots = [...(store.appointmentSlots || [])].sort((a, b) => `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`));
  const totalBookings = (store.appointments || []).filter((item) => item.status === "booked").length;
  const overbookedSlots = slots.filter((slot) => appointmentBookings(store, slot.id).length > Number(slot.max_bookings)).length;
  document.getElementById("appointment-summary").innerHTML = `<div><span>已配置時段</span><strong>${slots.length}</strong></div><div><span>當前預約人次</span><strong>${totalBookings}</strong></div><div><span>超額時段</span><strong class="${overbookedSlots ? "is-warning" : ""}">${overbookedSlots}</strong></div>`;
  const rows = slots.map((slot) => {
    const booked = appointmentBookings(store, slot.id).length;
    const overbooked = Math.max(0, booked - Number(slot.max_bookings));
    const capacityText = `${booked} / ${slot.max_bookings}${overbooked ? `（超額 ${overbooked}）` : ""}`;
    return `<tr><td><input class="appointment-slot-check" type="checkbox" value="${escapeHtml(slot.id)}" aria-label="選擇 ${escapeHtml(appointmentSlotTime(slot))}" ${appointmentSelection.has(slot.id) ? "checked" : ""} /></td><td>${escapeHtml(orderLabel(slot.order_id))}</td><td>${escapeHtml(slot.address)}</td><td>${escapeHtml(appointmentSlotTime(slot))}</td><td><strong class="${overbooked ? "capacity-over" : ""}">${capacityText}</strong></td><td>${slot.allow_overbook ? '<span class="status-pill is-pending">支持</span>' : "不支持"}</td><td><span class="status-pill ${slot.status === "enabled" ? "" : "is-disabled"}">${slot.status === "enabled" ? "開放中" : "已暫停"}</span></td><td><div class="row-actions"><button type="button" data-view-appointment-slot="${slot.id}">預約明細</button>${isOwner() || hasPermission("appointment_manage") ? `<button type="button" data-edit-appointment-slot="${slot.id}">編輯</button><button class="danger" type="button" data-delete-appointment-slot="${slot.id}">刪除</button>` : ""}</div></td></tr>`;
  });
  renderTable("appointment-slot-table", [`<label class="table-check-all"><input id="appointment-check-all" type="checkbox" aria-label="勾選全部時段" ${slots.length ? "" : "disabled"} /><span>選擇</span></label>`, "對應訂單", "預約地址", "服務時間", "已預約 / 最大值", "超額預約", "狀態", "操作"], rows, "暫無預約時段");
  updateAppointmentSelection(slots);
}

function openAppointmentSlotEditor(slot = null) {
  const form = document.getElementById("appointment-slot-form");
  form.reset();
  form.elements.id.value = slot?.id || "";
  form.elements.order_id.value = slot?.order_id || loadStore().orders[0]?.order_id || "";
  form.elements.address.value = slot?.address || "";
  form.elements.date.value = slot?.date || seedDate(1);
  form.elements.start_time.value = slot?.start_time || "10:00";
  form.elements.end_time.value = slot?.end_time || "12:00";
  form.elements.max_bookings.value = slot?.max_bookings || 10;
  form.elements.status.value = slot?.status || "enabled";
  form.elements.allow_overbook.checked = Boolean(slot?.allow_overbook);
  document.getElementById("appointment-slot-dialog-title").textContent = slot ? "編輯預約時段" : "新增預約時段";
  document.getElementById("appointment-slot-error").hidden = true;
  document.getElementById("appointment-slot-dialog").showModal();
}

function openAppointmentDetails(slotId) {
  const store = loadStore();
  const slot = (store.appointmentSlots || []).find((item) => item.id === slotId);
  if (!slot) return;
  const bookings = appointmentBookings(store, slotId).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  document.getElementById("appointment-detail-subtitle").textContent = `${orderLabel(slot.order_id)}｜${slot.address}｜${appointmentSlotTime(slot)}｜${bookings.length} / ${slot.max_bookings} 人`;
  const rows = bookings.map((booking, index) => `<tr><td>${index + 1}</td><td>${escapeHtml(booking.employee_id)}</td><td>${escapeHtml(booking.employee_name)}</td><td>${escapeHtml(appointmentBookingGender(store, booking))}</td><td>${escapeHtml(booking.employee_unit || "-")}</td><td>${escapeHtml(booking.order_id || "-")}</td><td>${escapeHtml(booking.created_at)}</td></tr>`);
  renderTable("appointment-detail-table", ["序號", "員工編號", "姓名", "性別", "單位", "訂單", "登記時間"], rows, "此時段暫無員工預約");
  document.getElementById("appointment-detail-dialog").showModal();
}

function exportAppointmentDetails() {
  if (!hasPermission("appointment_export")) return;
  const store = loadStore();
  const selectedSlots = (store.appointmentSlots || [])
    .filter((slot) => appointmentSelection.has(slot.id))
    .sort((a, b) => `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`));
  if (!selectedSlots.length) {
    showToast("請先勾選需要導出明細的預約時段。");
    return;
  }
  const rows = selectedSlots.flatMap((slot) => appointmentBookings(store, slot.id)
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
    .map((booking, index) => {
      const order = (store.orders || []).find((item) => item.order_id === slot.order_id);
      return [slot.id, slot.order_id, order?.company_name || "", slot.address, slot.date, slot.start_time, slot.end_time, index + 1, booking.employee_id, booking.employee_name, appointmentBookingGender(store, booking), booking.employee_unit || "", booking.created_at];
    }));
  if (!rows.length) {
    showToast("所選時段暫無預約明細，未生成導出文件。");
    return;
  }
  const headers = ["時段編號", "訂單號", "公司名", "預約地址", "服務日期", "開始時間", "結束時間", "時段內序號", "員工編號", "姓名", "性別", "單位", "登記時間"];
  const lines = [headers, ...rows].map((row) => row.map(csvEscape).join(","));
  downloadCsvBlob(new Blob([`\ufeff${lines.join("\n")}`], { type: "text/csv;charset=utf-8" }), `預約明細_${new Date().toISOString().slice(0, 10)}.csv`);
  showToast(`已導出 ${selectedSlots.length} 個時段，共 ${rows.length} 條預約明細。`);
}

function openSubaccountEditor(account = null) {
  const form = document.getElementById("subaccount-form");
  form.reset();
  form.elements.id.value = account?.id || "";
  form.elements.name.value = account?.name || "";
  form.elements.username.value = account?.username || "";
  form.elements.password.value = "";
  form.elements.password.required = !account;
  form.elements.status.value = account?.status || "enabled";
  renderSubaccountRoleSelect(account);
  document.getElementById("subaccount-dialog-title").textContent = account ? "編輯子賬號" : "新增子賬號";
  document.getElementById("subaccount-password-tip").textContent = account ? "留空表示不修改密碼" : "至少 6 位；原型僅保存哈希值";
  document.getElementById("subaccount-form-error").hidden = true;
  document.getElementById("subaccount-dialog").showModal();
}

function openRoleEditor(role = null) {
  const form = document.getElementById("role-form");
  form.reset();
  form.elements.id.value = role?.id || "";
  form.elements.name.value = role?.name || "";
  form.querySelectorAll('input[name="status"]').forEach((input) => { input.checked = input.value === (role?.status || "enabled"); });
  renderRolePermissionMatrix(role?.permissions || []);
  document.getElementById("role-dialog-title").textContent = role ? "編輯角色權限" : "新增角色";
  document.getElementById("role-form-error").hidden = true;
  document.getElementById("role-dialog").showModal();
}

function openFollowupEditor(measurementId) {
  const record = accessibleMeasurements().find((item) => item.measurement_id === measurementId);
  if (!record || !hasPermission("measurement_followup")) return;
  const form = document.getElementById("followup-form");
  form.elements.measurement_id.value = measurementId;
  form.elements.followup_status.value = record.followup_status || "待跟進";
  form.elements.followup_due_date.value = record.followup_due_date || "";
  form.elements.followup_note.value = record.followup_note || "";
  document.getElementById("followup-subtitle").textContent = `${record.employee?.customer_name || "-"}｜${record.employee?.employee_id || "-"}｜${versionLabel(record)}`;
  document.getElementById("followup-dialog").showModal();
}

function renderAll() {
  renderOrderSelect();
  renderMetrics();
  renderEmployees();
  const departmentTable = document.getElementById("department-table");
  if (departmentTable) renderTable("department-table", ["部門", "操作"], (loadStore().departments || []).map((department) => `<tr><td>${escapeHtml(department)}</td><td><button class="danger" type="button" data-delete-department="${escapeHtml(department)}">刪除</button></td></tr>`));
  renderRecords("男");
  renderRecords("女");
  if (isOwner() || hasPermission("tailor_view")) renderTailors();
  else document.getElementById("tailor-table").innerHTML = "";
  if (isOwner() || hasPermission("order_view")) renderOrders();
  else document.getElementById("order-table").innerHTML = "";
  if (isOwner() || hasPermission("appointment_view")) renderAppointments();
  else document.getElementById("appointment-slot-table").innerHTML = "";
  if (isOwner()) {
    renderAfterSales();
    renderSignatureDetails();
    renderSubaccounts();
    renderRoles();
  } else {
    ["after-sale-table", "signature-table", "subaccount-table", "role-table"].forEach((id) => { document.getElementById(id).innerHTML = ""; });
  }
  if (hasPermission("after_sales")) renderAfterSales();
  if (isOwner() || hasPermission("alteration_view")) renderAlterations();
  else {
    const alterationTable = document.getElementById("alteration-table");
    if (alterationTable) alterationTable.innerHTML = "";
  }
  applyAccessPolicy();
}

function upsert(collection, item) {
  const store = loadStore();
  const list = store[collection];
  const index = list.findIndex((row) => row.id === item.id);
  if (index >= 0) list[index] = item;
  else list.push(item);
  saveStore(store);
  if (collection === "orders") window.orderAdmin.syncOrders();
  renderAll();
}

function removeItem(collection, id) {
  if (collection !== "tailors" && collection !== "employees") return;
  const store = loadStore();
  store[collection] = store[collection].filter((item) => item.id !== id);
  saveStore(store);
  renderAll();
}

function fillForm(formId, item) {
  const form = document.getElementById(formId);
  Object.entries(item).forEach(([key, value]) => {
    const field = form.elements[key];
    if (field && key !== "password") field.value = value;
  });
}

function setOrderStep(step) {
  orderEditorState.step = step;
  document.querySelectorAll("[data-order-step]").forEach((section) => section.classList.toggle("is-active", Number(section.dataset.orderStep) === step));
  document.querySelectorAll("[data-order-step-indicator]").forEach((item) => item.classList.toggle("is-active", Number(item.dataset.orderStepIndicator) === step));
  document.getElementById("order-step-prev").hidden = step === 1;
  document.getElementById("order-step-next").hidden = step === 2;
  document.getElementById("order-save").hidden = step === 1;
  document.getElementById("order-type-error").hidden = true;
  document.getElementById("order-after-sale-error").hidden = true;
  document.getElementById("order-rule-error").hidden = true;
  document.getElementById("order-dialog").scrollTop = 0;
}

function renderGarmentTypeLists() {
  [["男", "male-garment-types"], ["女", "female-garment-types"]].forEach(([gender, targetId]) => {
    const target = document.getElementById(targetId);
    const garments = orderEditorState.garments.filter((item) => item.gender === gender);
    target.innerHTML = garments.length ? garments.map((item) => `
      <div class="garment-type-row" data-garment-row="${item.id}">
        <input type="text" value="${escapeHtml(item.name)}" placeholder="例如：${gender === "男" ? "西裝外套" : "半裙"}" aria-label="${gender}士服裝類型" />
        <button type="button" data-remove-garment="${item.id}" aria-label="刪除${escapeHtml(item.name || "此類型")}">×</button>
      </div>
    `).join("") : `<p class="garment-empty">尚未配置${gender}士服裝，可按“新增類型”添加。</p>`;
  });
}

function syncGarmentTypeInputs() {
  document.querySelectorAll("[data-garment-row]").forEach((row) => {
    const garment = orderEditorState.garments.find((item) => item.id === row.dataset.garmentRow);
    if (garment) garment.name = row.querySelector("input").value;
  });
}

function showOrderError(targetId, message) {
  const target = document.getElementById(targetId);
  target.textContent = message;
  target.hidden = false;
}

function validateOrderTypes() {
  const form = document.getElementById("order-form");
  if (!form.elements.order_id.reportValidity() || !form.elements.client_id.reportValidity() || !form.elements.company_name.reportValidity()) return false;
  syncGarmentTypeInputs();
  if (!orderEditorState.garments.length) {
    showOrderError("order-type-error", "請至少配置一個男士或女士服裝類型。");
    return false;
  }
  if (orderEditorState.garments.some((item) => !item.name.trim())) {
    showOrderError("order-type-error", "服裝類型名稱不能留空，請填寫或刪除空白項目。");
    return false;
  }
  const hasDuplicate = ["男", "女"].some((gender) => {
    const names = orderEditorState.garments.filter((item) => item.gender === gender).map((item) => item.name.trim().toLowerCase());
    return new Set(names).size !== names.length;
  });
  if (hasDuplicate) {
    showOrderError("order-type-error", "同一性別下不能配置重複的服裝類型。");
    return false;
  }
  orderEditorState.garments.forEach((item) => { item.name = item.name.trim(); });
  return true;
}

function renderAfterSaleProducts() {
  const { garments, afterSaleLimits } = orderEditorState;
  document.getElementById("order-after-sale-products").innerHTML = ["男", "女"].map(gender => {
    const products = garments.filter(item => item.gender === gender);
    if (!products.length) return "";
    return `
      <section class="quantity-gender-group" aria-label="${gender}士售後產品">
        <div class="quantity-gender-head"><span class="gender-badge ${gender === "男" ? "male" : "female"}">${gender}</span><strong>${gender}士服裝</strong><span class="after-sale-limit-heading">每件可售後次數</span></div>
        ${products.map(item => {
          const enabled = afterSaleLimits.has(item.id);
          return `<div class="after-sale-product-row" data-after-sale-product="${escapeHtml(item.id)}">
            <label class="toggle-field"><input class="after-sale-product-check" type="checkbox" ${enabled ? "checked" : ""} /><span>${escapeHtml(item.name)}</span></label>
            <input class="after-sale-product-limit" type="number" min="1" step="1" value="${escapeHtml(afterSaleLimits.get(item.id) ?? "")}" aria-label="${gender}士${escapeHtml(item.name)}每件可售後次數" ${enabled ? "" : "disabled"} />
          </div>`;
        }).join("")}
      </section>`;
  }).join("");
}

function syncAfterSaleProductInputs() {
  const { afterSaleLimits } = orderEditorState;
  document.querySelectorAll("[data-after-sale-product]").forEach(row => {
    const id = row.dataset.afterSaleProduct;
    if (row.querySelector(".after-sale-product-check").checked) {
      afterSaleLimits.set(id, row.querySelector(".after-sale-product-limit").value);
    } else {
      afterSaleLimits.delete(id);
    }
  });
}

function renderQuantityRules() {
  const target = document.getElementById("quantity-rule-list");
  document.getElementById("order-rule-error").hidden = true;
  if (!orderEditorState.quantityRules.length) {
    target.innerHTML = '<p class="garment-empty">暫無組合限制</p>';
    return;
  }
  target.innerHTML = orderEditorState.quantityRules.map((rule, index) => {
    const genderGarments = orderEditorState.garments.filter((item) => item.gender === rule.gender);
    return `
      <section class="quantity-rule-card" data-quantity-rule="${rule.id}">
        <div class="quantity-rule-head"><strong>限制規則 ${index + 1}</strong><button type="button" data-remove-quantity-rule="${rule.id}">刪除規則</button></div>
        <div class="quantity-rule-fields">
          <label><span>適用性別</span><select class="rule-gender"><option value="男" ${rule.gender === "男" ? "selected" : ""}>男士</option><option value="女" ${rule.gender === "女" ? "selected" : ""}>女士</option></select></label>
          <fieldset class="rule-garment-options">
            <legend>組合服裝類型（至少選 2 項）</legend>
            <div>${genderGarments.map((garment) => `<label><input type="checkbox" value="${garment.id}" ${rule.garment_ids.includes(garment.id) ? "checked" : ""} /><span>${escapeHtml(garment.name)}</span></label>`).join("")}</div>
          </fieldset>
          <label><span>限制條件</span><select class="rule-operator"><option value="lte" ${rule.operator === "lte" ? "selected" : ""}>不多於</option><option value="eq" ${rule.operator === "eq" ? "selected" : ""}>剛好</option></select></label>
          <label><span>限制數量</span><div class="quantity-with-unit"><input class="rule-quantity" type="number" min="1" max="99" step="1" value="${Number.isFinite(rule.quantity) ? rule.quantity : ""}" /><span>件</span></div></label>
        </div>
      </section>
    `;
  }).join("");
}

function syncQuantityRuleInputs(validate = false) {
  let valid = true;
  document.querySelectorAll("[data-quantity-rule]").forEach((row) => {
    const rule = orderEditorState.quantityRules.find((item) => item.id === row.dataset.quantityRule);
    if (!rule) return;
    rule.gender = row.querySelector(".rule-gender").value;
    rule.garment_ids = [...row.querySelectorAll('.rule-garment-options input[type="checkbox"]:checked')].map((input) => input.value);
    rule.operator = row.querySelector(".rule-operator").value;
    rule.quantity = row.querySelector(".rule-quantity").valueAsNumber;
    if (validate && rule.garment_ids.length < 2) valid = false;
    if (validate && (!Number.isInteger(rule.quantity) || rule.quantity < 1 || rule.quantity > 99)) valid = false;
  });
  if (!valid) {
    showOrderError("order-rule-error", "每條限制規則需選擇至少 2 個服裝類型，並填寫 1 至 99 的整數數量。");
    document.getElementById("order-rule-error").focus();
  }
  return valid;
}

function openEntityDialog(type, item = null) {
  const form = document.getElementById(`${type}-form`);
  const dialog = document.getElementById(`${type}-dialog`);
  const labels = { tailor: "裁縫師", order: "訂單", employee: "員工" };
  form.reset();
  form.elements.id.value = "";
  if (type === "order") {
    const selected = item ? item.client_id : window.orderAdmin.clients().find(c => c.id === orderClientFilter.value && c.active)?.id;
    form.elements.client_id.innerHTML = orderClientOptions("請選擇企業客戶", selected, true);
  }
  if (item) fillForm(`${type}-form`, item);
  const action = item ? (type === "order" ? "修改" : "編輯") : "新增";
  document.getElementById(`${type}-dialog-title`).textContent = `${action}${labels[type]}`;
  if (type === "order") {
    document.getElementById("order-after-sale-products").innerHTML = "";
    document.getElementById("quantity-rule-list").innerHTML = "";
    orderEditorState.garments = Array.isArray(item?.garments) ? item.garments.map((garment) => ({
      ...garment,
      id: garment.id || uid("G"),
      gender: garment.gender,
      name: garment.name || "",
    })) : [];
    const afterSaleProducts = Array.isArray(item?.after_sale_products) ? item.after_sale_products : [];
    orderEditorState.afterSaleLimits = new Map(afterSaleProducts.map(product => [product.garment_id, product.limit]));
    orderEditorState.quantityRules = Array.isArray(item?.quantity_rules) ? item.quantity_rules.map((rule) => ({
      ...rule,
      id: rule.id || uid("R"),
      gender: rule.gender === "女" ? "女" : "男",
      garment_ids: Array.isArray(rule.garment_ids) ? [...rule.garment_ids] : [],
      operator: rule.operator === "eq" ? "eq" : "lte",
      quantity: Number(rule.quantity) || 1,
    })) : [];
    renderGarmentTypeLists();
    setOrderStep(1);
  }
  dialog.showModal();
}

function csvEscape(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

function splitDelimitedLine(line, delimiter) {
  const values = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];
    if (char === '"' && quoted && next === '"') {
      current += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      values.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  values.push(current.trim());
  return values;
}

function normalizeEmployeeRows(rows) {
  if (rows.length < 2) throw new Error("文件至少需要包含表頭和一行員工資料。");
  const headers = rows[0].map((header) => String(header || "").replace(/\s+/g, ""));
  const headerMap = {
    employee_id: ["員工編號", "员工编号", "employee_id", "employeeid"],
    name: ["姓名", "name"],
    gender: ["性別", "性别", "gender"],
    unit_name: ["單位名字", "单位名字", "單位名稱", "单位名称", "unit_name", "unitname"],
    height_cm: ["身高", "身高cm", "height_cm", "height"],
    weight_kg: ["體重", "体重", "體重kg", "体重kg", "weight_kg", "weight"],
  };
  const indexes = Object.fromEntries(Object.entries(headerMap).map(([key, aliases]) => [
    key,
    headers.findIndex((header) => aliases.map((item) => item.toLowerCase()).includes(header.toLowerCase())),
  ]));
  const required = ["employee_id", "name", "gender", "unit_name"];
  const missing = required.filter((key) => indexes[key] < 0);
  if (missing.length) {
    const label = { employee_id: "員工編號", name: "姓名", gender: "性別", unit_name: "單位名字" };
    throw new Error(`缺少必填表頭：${missing.map((key) => label[key]).join("、")}。`);
  }
  return rows.slice(1).filter((values) => values.some((value) => String(value || "").trim())).flatMap((values, rowIndex) => {
    const pick = (key) => (indexes[key] >= 0 ? values[indexes[key]]?.trim() || "" : "");
    const gender = pick("gender");
    if (!["男", "女"].includes(gender)) throw new Error(`第 ${rowIndex + 2} 行性別需為「男」或「女」。`);
    const row = {
      employee_id: pick("employee_id"),
      name: pick("name"),
      gender,
      unit_name: pick("unit_name"),
      height_cm: pick("height_cm"),
      weight_kg: pick("weight_kg"),
    };
    const emptyRequired = required.filter((key) => !row[key]);
    if (emptyRequired.length) throw new Error(`第 ${rowIndex + 2} 行存在必填字段未填。`);
    return row;
  });
}

function parseEmployeeText(text) {
  const lines = text.replace(/^\ufeff/, "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length < 2) throw new Error("文件至少需要包含表頭和一行員工資料。");
  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  return normalizeEmployeeRows(lines.map((line) => splitDelimitedLine(line, delimiter)));
}

function findZipEntry(entries, path) {
  return entries.find((entry) => entry.name === path);
}

function readTextXml(xml) {
  return [...xml.getElementsByTagName("t")].map((node) => node.textContent || "").join("");
}

function cellColumnIndex(cellRef) {
  const letters = String(cellRef || "").replace(/[0-9]/g, "");
  return [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("當前瀏覽器不支持直接解析 Excel，請另存為 CSV 後再導入。");
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unzipXlsx(buffer) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let eocd = -1;
  for (let index = bytes.length - 22; index >= 0; index -= 1) {
    if (view.getUint32(index, true) === 0x06054b50) {
      eocd = index;
      break;
    }
  }
  if (eocd < 0) throw new Error("Excel 文件結構不完整。");
  const centralSize = view.getUint32(eocd + 12, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  const entries = [];
  let offset = centralOffset;
  while (offset < centralOffset + centralSize) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const fileNameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.slice(offset + 46, offset + 46 + fileNameLength));
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = bytes.slice(dataStart, dataStart + compressedSize);
    const data = method === 0 ? compressed : await inflateRaw(compressed);
    entries.push({ name, data });
    offset += 46 + fileNameLength + extraLength + commentLength;
  }
  return entries;
}

async function parseXlsxRows(buffer, options = {}) {
  const entries = await unzipXlsx(buffer);
  const decoder = new TextDecoder();
  const parser = new DOMParser();
  const workbook = findZipEntry(entries, "xl/workbook.xml");
  if (options.reject1904 && workbook) {
    const properties = parser.parseFromString(decoder.decode(workbook.data), "application/xml").getElementsByTagName("workbookPr")[0];
    if (["1", "true"].includes(properties?.getAttribute("date1904"))) throw new Error("請將 Excel 1904 日期系統轉為標準 1900 日期系統，或另存 CSV 後導入。");
  }
  // Import employee numbers as displayed when a workbook uses a fixed-width zero mask.
  const stylesEntry = options.preserveZeroPadding && findZipEntry(entries, "xl/styles.xml");
  const padWidths = [];
  if (stylesEntry) {
    const styles = parser.parseFromString(decoder.decode(stylesEntry.data), "application/xml");
    const formats = new Map([...styles.getElementsByTagName("numFmt")].map(node => [node.getAttribute("numFmtId"), node.getAttribute("formatCode")]));
    for (const style of styles.getElementsByTagName("cellXfs")[0]?.children || []) {
      const format = formats.get(style.getAttribute("numFmtId")) || "";
      padWidths.push(/^0{2,32}$/.test(format) ? format.length : 0);
    }
  }
  const sharedEntry = findZipEntry(entries, "xl/sharedStrings.xml");
  const sharedStrings = sharedEntry
    ? [...parser.parseFromString(decoder.decode(sharedEntry.data), "application/xml").getElementsByTagName("si")].map(readTextXml)
    : [];
  const sheetEntry = findZipEntry(entries, "xl/worksheets/sheet1.xml") || entries.find((entry) => /^xl\/worksheets\/sheet\d+\.xml$/.test(entry.name));
  if (!sheetEntry) throw new Error("Excel 文件未找到工作表。");
  const sheetXml = parser.parseFromString(decoder.decode(sheetEntry.data), "application/xml");
  const rows = [...sheetXml.getElementsByTagName("row")].map((row) => {
    const values = [];
    [...row.getElementsByTagName("c")].forEach((cell) => {
      const index = cellColumnIndex(cell.getAttribute("r"));
      const inline = cell.getElementsByTagName("is")[0];
      const valueNode = cell.getElementsByTagName("v")[0];
      let value = "";
      if (inline) value = readTextXml(inline);
      else if (valueNode) value = cell.getAttribute("t") === "s" ? sharedStrings[Number(valueNode.textContent)] || "" : valueNode.textContent || "";
      const width = padWidths[Number(cell.getAttribute("s"))];
      if (width && [null, "n"].includes(cell.getAttribute("t")) && /^\d+$/.test(value)) value = value.padStart(width, "0");
      values[index >= 0 ? index : values.length] = value.trim();
    });
    if (options.preserveRowNumbers) values.rowNumber = Number(row.getAttribute("r"));
    return values;
  });
  return rows;
}

async function parseEmployeeXlsx(buffer) {
  return normalizeEmployeeRows(await parseXlsxRows(buffer));
}

async function parseEmployeeFile(file) {
  const buffer = await file.arrayBuffer();
  const signature = new Uint8Array(buffer.slice(0, 4));
  if (signature[0] === 0x50 && signature[1] === 0x4b) return parseEmployeeXlsx(buffer);
  return parseEmployeeText(new TextDecoder("utf-8").decode(buffer));
}

function tabularTextRows(text) {
  const lines = text.replace(/^\ufeff/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) throw new Error("文件至少需要包含表頭和一行量體資料。");
  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  return lines.map((line) => splitDelimitedLine(line, delimiter));
}

async function parseTabularFile(file) {
  const buffer = await file.arrayBuffer();
  const signature = new Uint8Array(buffer.slice(0, 4));
  return signature[0] === 0x50 && signature[1] === 0x4b
    ? parseXlsxRows(buffer)
    : tabularTextRows(new TextDecoder("utf-8").decode(buffer));
}

function normalizeHeader(value) {
  return String(value || "").replace(/^\ufeff/, "").replace(/[\s_（）()\-\/]/g, "").toLowerCase();
}

function measurementImportRecords(rows) {
  const store = loadStore();
  const headers = (rows[0] || []).map(normalizeHeader);
  const findIndex = (...aliases) => headers.findIndex((header) => aliases.map(normalizeHeader).includes(header));
  const orderIndex = findIndex("訂單號", "订单号", "order_id", "orderid");
  const employeeIndex = findIndex("員工編號", "员工编号", "employee_id", "employeeid");
  if (orderIndex < 0 || employeeIndex < 0) throw new Error("缺少必填表頭：訂單號、員工編號。");
  const measurementIndexes = Object.fromEntries(Object.entries(measurementLabels).map(([key, label]) => [key, findIndex(key, label)]));
  const remarkIndex = findIndex("備註", "备注", "remark", "final_remark");
  const tailorIndex = findIndex("裁縫師", "裁缝师", "tailor_name");
  const stageIndex = findIndex("數據階段", "数据阶段", "stage");
  const createdAt = new Date().toLocaleString("zh-CN", { hour12: false }).replaceAll("/", "-");
  const nextVersions = new Map();
  store.measurements.forEach((record) => {
    const key = `${record.employee?.order_id}::${record.employee?.employee_id}`;
    nextVersions.set(key, Math.max(nextVersions.get(key) || 0, Number(record.version || 0)));
  });
  return rows.slice(1).filter((values) => values.some((value) => String(value || "").trim())).flatMap((values, rowIndex) => {
    const orderId = String(values[orderIndex] || "").trim();
    const employeeId = String(values[employeeIndex] || "").trim();
    const employee = store.employees.find((item) => item.order_id === orderId && item.employee_id === employeeId);
    if (!employee) throw new Error(`第 ${rowIndex + 2} 行找不到員工：${orderId} / ${employeeId}。`);
    const measurements = Object.fromEntries(Object.entries(measurementIndexes).filter(([, index]) => index >= 0 && String(values[index] || "").trim()).map(([key, index]) => [key, String(values[index]).trim()]));
    if (!Object.keys(measurements).length) return [];
    const key = `${orderId}::${employeeId}`;
    const version = (nextVersions.get(key) || 0) + 1;
    nextVersions.set(key, version);
    return [{
      measurement_id: uid("MS"),
      version,
      source: "import",
      stage: stageIndex >= 0 ? String(values[stageIndex] || "").trim() : "批量導入",
      created_at: createdAt,
      measured_at: createdAt,
      tailor_name: tailorIndex >= 0 ? String(values[tailorIndex] || "").trim() : "",
      employee: { order_id: orderId, employee_id: employeeId, customer_id: employee.id, customer_name: employee.name, gender: employee.gender, department: employee.unit_name, height_cm: employee.height_cm, weight_kg: employee.weight_kg },
      measurements,
      final_remark: remarkIndex >= 0 ? String(values[remarkIndex] || "").trim() : "",
    }];
  });
}

function exportMeasurementTemplate() {
  const store = loadStore();
  const measurementKeys = Object.keys(measurementLabels);
  const headers = ["訂單號", "員工編號", "姓名", "性別", "基於版本", "新版本", "數據階段", "裁縫師", ...Object.values(measurementLabels), "產品版型量身明細", "備註"];
  const rows = store.employees.map((employee) => {
    const latest = employeeRecords(employee)[0];
    const allVersions = store.measurements.filter((record) => record.employee?.order_id === employee.order_id && record.employee?.employee_id === employee.employee_id).map((record) => Number(record.version || 0));
    const nextVersion = Math.max(0, ...allVersions) + 1;
    const stage = nextVersion === 1 ? "原始量體" : nextVersion === 2 ? "工廠返回" : "最終版";
    return [
      employee.order_id,
      employee.employee_id,
      employee.name,
      employee.gender,
      latest ? versionLabel(latest) : "-",
      versionLabel(nextVersion),
      stage,
      latest?.tailor_name || "",
      ...measurementKeys.map((key) => latest?.measurements?.[key] || ""),
      latest ? recordRemark(latest) : "",
    ];
  });
  const lines = [headers, ...rows].map((row) => row.map(csvEscape).join(","));
  const date = new Date().toISOString().slice(0, 10);
  downloadCsvBlob(new Blob([`\ufeff${lines.join("\n")}`], { type: "text/csv;charset=utf-8" }), `量體檔案導入模板_${date}.csv`);
  showToast(`已導出 ${rows.length} 名員工的量體檔案模板。`);
}

function selectedAnalysisGarments() {
  return [...document.querySelectorAll('input[name="analysis_garment"]:checked')].map((input) => input.value);
}

function comparisonModeConfig() {
  const mode = document.querySelector('input[name="comparison_mode"]:checked').value;
  if (mode === "v1_v2") return { mode, from: 1, to: 2, label: "V1.0 原始量體 vs V2.0 工廠返回" };
  if (mode === "v2_v3") return { mode, from: 2, to: 3, label: "V2.0 工廠返回 vs V3.0 最終版" };
  if (mode === "custom") {
    const from = Number(document.getElementById("analysis-version-from").value);
    const to = Number(document.getElementById("analysis-version-to").value);
    return { mode, from, to, label: `${versionLabel(from)} vs ${versionLabel(to)}` };
  }
  return { mode, from: null, to: null, label: "上一有效版本 vs 最新有效版本" };
}

function resetComparisonWizard() {
  comparisonState.step = 1;
  comparisonState.garmentSignature = "";
  comparisonState.results = [];
  comparisonState.stats = null;
  document.getElementById("analysis-result-search").value = "";
  document.querySelector('input[name="comparison_mode"][value="v1_v2"]').checked = true;
  document.querySelectorAll('input[name="analysis_garment"]').forEach((input) => { input.checked = false; });
  document.getElementById("analysis-match-mode").value = "any";
  const maxVersion = Math.max(3, ...loadStore().measurements.map((record) => Number(record.version || 0)));
  const versionOptions = Array.from({ length: maxVersion }, (_, index) => `<option value="${index + 1}">${versionLabel(index + 1)}</option>`).join("");
  document.getElementById("analysis-version-from").innerHTML = versionOptions;
  document.getElementById("analysis-version-to").innerHTML = versionOptions;
  document.getElementById("analysis-version-from").value = "1";
  document.getElementById("analysis-version-to").value = "2";
  document.getElementById("analysis-custom-versions").hidden = true;
  document.getElementById("analysis-condition-list").innerHTML = "";
  setComparisonStep(1);
}

function setComparisonStep(step) {
  comparisonState.step = step;
  document.querySelectorAll("[data-analysis-step]").forEach((section) => section.classList.toggle("is-active", Number(section.dataset.analysisStep) === step));
  document.querySelectorAll("[data-analysis-step-indicator]").forEach((item) => item.classList.toggle("is-active", Number(item.dataset.analysisStepIndicator) === step));
  document.getElementById("analysis-prev").hidden = step === 1;
  document.getElementById("analysis-next").hidden = step === 4;
  document.getElementById("analysis-run").hidden = step !== 4;
  document.getElementById("analysis-error").hidden = true;
}

function showAnalysisError(message) {
  const error = document.getElementById("analysis-error");
  error.textContent = message;
  error.hidden = false;
}

function renderAnalysisConditions() {
  const garments = selectedAnalysisGarments();
  const signature = garments.join("|");
  if (signature === comparisonState.garmentSignature && document.getElementById("analysis-condition-list").children.length) return;
  comparisonState.garmentSignature = signature;
  const rows = garments.flatMap((garment) => analysisGarments[garment].fields.map((field) => ({ garment, field })));
  document.getElementById("analysis-condition-list").innerHTML = rows.map(({ garment, field }) => `
    <div class="analysis-condition-row" data-analysis-condition data-garment="${garment}" data-field="${field}">
      <label class="analysis-field-toggle"><input type="checkbox" class="analysis-condition-enabled" /><span>${analysisGarments[garment].label} · ${measurementLabels[field]}</span></label>
      <label><span>差異方向</span><select class="analysis-direction"><option value="absolute">絕對差異</option><option value="increase">增加</option><option value="decrease">減少</option></select></label>
      <label><span>最小差異 cm</span><input class="analysis-min" type="number" min="0" step="0.1" placeholder="例如 3" /></label>
      <label><span>最大差異 cm</span><input class="analysis-max" type="number" min="0" step="0.1" placeholder="可留空" /></label>
    </div>`).join("");
}

function collectAnalysisConditions() {
  const conditions = [...document.querySelectorAll("[data-analysis-condition]")].filter((row) => row.querySelector(".analysis-condition-enabled").checked).map((row) => ({
    garment: row.dataset.garment,
    field: row.dataset.field,
    direction: row.querySelector(".analysis-direction").value,
    minRaw: row.querySelector(".analysis-min").value.trim(),
    maxRaw: row.querySelector(".analysis-max").value.trim(),
  }));
  if (!conditions.length) throw new Error("請至少勾選一個需要分析的數值字段。");
  conditions.forEach((condition) => {
    if (condition.minRaw === "" && condition.maxRaw === "") throw new Error(`${measurementLabels[condition.field]} 請至少填寫最小或最大差異。`);
    condition.min = condition.minRaw === "" ? 0 : Number(condition.minRaw);
    condition.max = condition.maxRaw === "" ? Infinity : Number(condition.maxRaw);
    if (!Number.isFinite(condition.min) || condition.min < 0 || condition.max < condition.min) throw new Error(`${measurementLabels[condition.field]} 的差異區間不正確。`);
  });
  return conditions;
}

function conditionDescription(condition) {
  const direction = { absolute: "絕對差異", increase: "增加", decrease: "減少" }[condition.direction];
  const range = condition.max === Infinity ? `≥ ${condition.min}cm` : `${condition.min}–${condition.max}cm`;
  return `${analysisGarments[condition.garment].label} · ${measurementLabels[condition.field]}：${direction} ${range}`;
}

function renderAnalysisSummary() {
  const version = comparisonModeConfig();
  const garments = selectedAnalysisGarments();
  const conditions = collectAnalysisConditions();
  const matchMode = document.getElementById("analysis-match-mode").value;
  comparisonState.config = { version, garments, conditions, matchMode };
  document.getElementById("analysis-summary").innerHTML = `
    <p><strong>比較版本：</strong>${version.label}</p>
    <p><strong>服裝類型：</strong>${garments.map((item) => analysisGarments[item].label).join("、")}</p>
    <p><strong>匹配方式：</strong>${matchMode === "any" ? "任一條件滿足" : "全部條件滿足"}</p>
    <p><strong>差異條件：</strong><br>${conditions.map(conditionDescription).join("<br>")}</p>`;
}

function validateComparisonStep(step) {
  if (step === 1) {
    const version = comparisonModeConfig();
    if (version.mode === "custom" && version.from === version.to) throw new Error("基準版本和目標版本不能相同。");
  }
  if (step === 2 && !selectedAnalysisGarments().length) throw new Error("請至少選擇一種服裝類型。");
  if (step === 3) renderAnalysisSummary();
}

function analysisVersionPair(employee, versionConfig) {
  const records = employeeRecords(employee);
  if (versionConfig.mode === "previous_latest") return records.length >= 2 ? { before: records[1], after: records[0] } : null;
  const before = records.find((record) => Number(record.version) === versionConfig.from);
  const after = records.find((record) => Number(record.version) === versionConfig.to);
  return before && after ? { before, after } : null;
}

function evaluateAnalysisCondition(condition, before, after) {
  const beforeValue = Number(before.measurements?.[condition.field]);
  const afterValue = Number(after.measurements?.[condition.field]);
  const beforeRaw = before.measurements?.[condition.field];
  const afterRaw = after.measurements?.[condition.field];
  if (beforeRaw === "" || beforeRaw == null || afterRaw === "" || afterRaw == null || !Number.isFinite(beforeValue) || !Number.isFinite(afterValue)) return { valid: false };
  const delta = afterValue - beforeValue;
  const magnitude = condition.direction === "absolute" ? Math.abs(delta) : condition.direction === "increase" ? delta : -delta;
  const directionValid = condition.direction === "absolute" || magnitude >= 0;
  return { valid: true, matched: directionValid && magnitude >= condition.min && magnitude <= condition.max, beforeValue, afterValue, delta, magnitude };
}

function runComparisonAnalysis() {
  const config = comparisonState.config;
  const store = loadStore();
  const results = [];
  const stats = { total: store.employees.length, evaluated: 0, matched: 0, versionMissing: 0, fieldMissing: 0 };
  store.employees.forEach((employee) => {
    const pair = analysisVersionPair(employee, config.version);
    if (!pair) { stats.versionMissing += 1; return; }
    const evaluations = config.conditions.map((condition) => ({ condition, ...evaluateAnalysisCondition(condition, pair.before, pair.after) }));
    const valid = evaluations.filter((item) => item.valid);
    const fieldIncomplete = config.matchMode === "all" ? valid.length !== evaluations.length : valid.length === 0;
    if (fieldIncomplete) { stats.fieldMissing += 1; return; }
    stats.evaluated += 1;
    const employeeMatched = config.matchMode === "all" ? evaluations.every((item) => item.matched) : evaluations.some((item) => item.matched);
    if (!employeeMatched) return;
    stats.matched += 1;
    evaluations.filter((item) => config.matchMode === "all" || item.matched).forEach((item) => results.push({
      employeeId: employee.id,
      employeeCode: employee.employee_id,
      employeeName: employee.name,
      orderId: employee.order_id,
      garment: analysisGarments[item.condition.garment].label,
      field: measurementLabels[item.condition.field],
      beforeVersion: versionLabel(pair.before),
      afterVersion: versionLabel(pair.after),
      beforeValue: item.beforeValue,
      afterValue: item.afterValue,
      delta: item.delta,
      magnitude: item.magnitude,
    }));
  });
  results.sort((a, b) => b.magnitude - a.magnitude);
  comparisonState.results = results;
  comparisonState.stats = stats;
  renderAnalysisResults();
  document.getElementById("comparison-dialog").close();
  document.getElementById("analysis-results-dialog").showModal();
}

function renderAnalysisResults() {
  const stats = comparisonState.stats;
  const query = document.getElementById("analysis-result-search").value.trim().toLowerCase();
  const results = comparisonState.results.filter((item) => !query || item.employeeCode.toLowerCase().includes(query) || item.employeeName.toLowerCase().includes(query));
  document.getElementById("analysis-result-description").textContent = `${comparisonState.config.version.label}｜${comparisonState.config.matchMode === "any" ? "任一條件滿足" : "全部條件滿足"}`;
  document.getElementById("analysis-metrics").innerHTML = `
    <article><span>員工總數</span><strong>${stats.total}</strong></article>
    <article><span>參與比較</span><strong>${stats.evaluated}</strong></article>
    <article><span>命中員工</span><strong>${stats.matched}</strong></article>
    <article><span>版本缺失 / 字段缺失</span><strong>${stats.versionMissing} / ${stats.fieldMissing}</strong></article>`;
  const rows = results.map((item) => `<tr><td>${item.employeeCode}</td><td>${item.employeeName}</td><td>${orderLabel(item.orderId)}</td><td>${item.garment}</td><td>${item.field}</td><td>${item.beforeVersion}：${item.beforeValue}</td><td>${item.afterVersion}：${item.afterValue}</td><td class="${item.magnitude >= 3 ? "delta-large" : ""}">${item.delta > 0 ? "+" : ""}${item.delta.toFixed(1)}cm</td><td><button type="button" data-analysis-open-archive="${item.employeeId}">查看檔案</button></td></tr>`);
  renderTable("analysis-result-table", ["員工編號", "姓名", "歸屬訂單", "服裝類型", "字段", "基準值", "目標值", "差值", "操作"], rows, "沒有員工符合當前分析條件");
}

function exportAnalysisResults() {
  const headers = ["員工編號", "姓名", "歸屬訂單", "服裝類型", "字段", "基準版本", "基準值", "目標版本", "目標值", "差值cm"];
  const rows = comparisonState.results.map((item) => [item.employeeCode, item.employeeName, item.orderId, item.garment, item.field, item.beforeVersion, item.beforeValue, item.afterVersion, item.afterValue, item.delta.toFixed(1)]);
  const lines = [headers, ...rows].map((row) => row.map(csvEscape).join(","));
  downloadCsvBlob(new Blob([`\ufeff${lines.join("\n")}`], { type: "text/csv;charset=utf-8" }), `量體對比分析_${new Date().toISOString().slice(0, 10)}.csv`);
}

async function importMeasurements() {
  const input = document.getElementById("measurement-import-file");
  const file = input.files[0];
  if (!file) return showToast("請先選擇量體記錄文件。");
  try {
    const records = measurementImportRecords(await parseTabularFile(file));
    if (!records.length) throw new Error("文件中沒有已填寫的量體數據。");
    const store = loadStore();
    store.measurements.push(...records);
    saveStore(store);
    input.value = "";
    document.getElementById("measurement-import-dialog").close();
    renderAll();
    showToast(`成功導入 ${records.length} 條量體記錄，已自動生成新版本。`);
  } catch (error) {
    showToast(`導入失敗：${error.message}`);
  }
}

async function importEmployees() {
  const orderId = document.getElementById("import-order-select").value;
  const file = document.getElementById("employee-import-file").files[0];
  if (!orderId) {
    showToast("請先選擇歸屬訂單 / 公司。");
    return;
  }
  if (!file) {
    showToast("請先選擇員工導入文件。");
    return;
  }
  try {
    const rows = await parseEmployeeFile(file);
    const store = loadStore();
    let inserted = 0;
    let updated = 0;
    rows.forEach((row) => {
      const existingIndex = store.employees.findIndex((item) => item.order_id === orderId && item.employee_id === row.employee_id);
      const existing = existingIndex >= 0 ? store.employees[existingIndex] : null;
      const next = { ...existing, ...row, order_id: orderId, id: existing?.id || uid("E"), verification_status: existing?.verification_status || "unverified", signature_confirmation: existing?.signature_confirmation || null };
      if (existingIndex >= 0) {
        store.employees[existingIndex] = next;
        updated += 1;
      } else {
        store.employees.push(next);
        inserted += 1;
      }
    });
    saveStore(store);
    document.getElementById("employee-import-file").value = "";
    document.getElementById("employee-import-dialog").close();
    renderAll();
    showToast(`導入完成：新增 ${inserted} 筆，更新 ${updated} 筆。`);
  } catch (error) {
    showToast(`導入失敗：${error.message}`);
  }
}

function getExportFilters(forcedGender = "", panel = document) {
  const orderId = panel.querySelector(".export-order-select")?.value || "";
  const startDate = panel.querySelector(".export-start-date")?.value || "";
  const endDate = panel.querySelector(".export-end-date")?.value || "";
  if (startDate && endDate && startDate > endDate) {
    showToast("開始日期不可晚於結束日期。");
    return null;
  }
  return {
    orderId,
    gender: forcedGender,
    startDate,
    endDate,
  };
}

function recordDate(record) {
  return String(record.measured_at || "").slice(0, 10);
}

function recordMatchesExportFilters(record, filters) {
  if (filters.orderId && record.employee?.order_id !== filters.orderId) return false;
  if (filters.gender && record.employee?.gender !== filters.gender) return false;
  const measuredDate = recordDate(record);
  if (filters.startDate && (!measuredDate || measuredDate < filters.startDate)) return false;
  if (filters.endDate && (!measuredDate || measuredDate > filters.endDate)) return false;
  return true;
}

function exportFilename(filters) {
  const parts = [
    filters.orderId || "全部訂單",
    filters.gender || "全部性別",
    filters.startDate && filters.endDate ? `${filters.startDate}_至_${filters.endDate}` : filters.startDate || filters.endDate || "",
  ].filter(Boolean);
  return `${parts.join("_")}量體記錄.csv`;
}

async function exportRemoteRecords(filters) {
  const params = new URLSearchParams();
  if (filters.orderId) params.set("order_id", filters.orderId);
  if (filters.gender) params.set("gender", filters.gender);
  if (filters.startDate) params.set("start_date", filters.startDate);
  if (filters.endDate) params.set("end_date", filters.endDate);
  const res = await fetch(`/api/admin/measurements/export?${params.toString()}`);
  if (!res.ok) throw new Error("導出失敗，請稍後再試。");
  const blob = await res.blob();
  downloadCsvBlob(blob, exportFilename(filters));
}

function downloadCsvBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function exportRecords(forcedGender = "", panel = document) {
  const filters = getExportFilters(forcedGender, panel);
  if (!filters) return;
  if (remoteMode) {
    try {
      await exportRemoteRecords(filters);
    } catch (error) {
      showToast(error.message);
    }
    return;
  }
  const records = accessibleMeasurements().filter((record) => recordMatchesExportFilters(record, filters));
  const headers = ["記錄ID", "性別", "量體時間", "裁縫師", "訂單號", "公司", "員工編號", "姓名", ...Object.values(measurementLabels), "產品版型量身明細", "備註"];
  const keys = Object.keys(measurementLabels);
  const lines = [
    headers.map(csvEscape).join(","),
    ...records.map((record) => {
      const row = [
        record.measurement_id,
        record.employee?.gender,
        record.measured_at,
        record.tailor_name,
        record.employee?.order_id,
        orderLabel(record.employee?.order_id).split(" / ")[1] || "",
        record.employee?.employee_id,
        record.employee?.customer_name,
        ...keys.map((key) => record.measurements?.[key] || ""),
        record.product_measurements?.length ? measurementSummary(record) : "",
        recordRemark(record),
      ];
      return row.map(csvEscape).join(",");
    }),
  ];
  downloadCsvBlob(new Blob([`\ufeff${lines.join("\n")}`], { type: "text/csv;charset=utf-8" }), exportFilename(filters));
}

document.getElementById("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  const store = loadFullStore();
  const account = (store.subaccounts || []).find((item) => item.username.toLowerCase() === data.username.trim().toLowerCase());
  const error = document.getElementById("login-error");
  if (account) {
    if (account.status !== "enabled") {
      error.textContent = "賬號已停用，請聯絡系統管理員。";
      error.hidden = false;
      return;
    }
    const accountRoles = rolesForAccount(account, store);
    if (accountRoleIds(account).length && !accountRoles.some((role) => role.status === "enabled")) {
      error.textContent = "所屬角色已停用，請聯絡系統管理員。";
      error.hidden = false;
      return;
    }
    if (await hashPassword(data.password) !== account.password_hash) {
      error.textContent = "登入賬號或密碼不正確。";
      error.hidden = false;
      return;
    }
    account.last_login_at = nowText();
    saveStore(store);
    currentUser = { id: account.id, name: account.name, username: account.username, role: "subaccount", role_ids: accountRoleIds(account), role_id: accountRoleIds(account)[0] || "", permissions: [...(account.permissions || [])] };
  } else {
    currentUser = ownerSession(data.username.trim());
  }
  localStorage.setItem(adminSessionKey, JSON.stringify(currentUser));
  error.hidden = true;
  document.getElementById("login-view").hidden = true;
  document.getElementById("admin-shell").hidden = false;
  document.getElementById("login-form").reset();
  applyAccessPolicy();
  switchView(initialAdminView());
  renderAll();
});

document.getElementById("logout").addEventListener("click", () => {
  localStorage.removeItem(adminSessionKey);
  currentUser = null;
  // Clear previously rendered dialogs, filters and in-memory selections on account changes.
  location.reload();
});

navButtons.forEach((button) => {
  button.addEventListener("click", () => switchView(button.dataset.view));
});

document.getElementById("open-appointment-slot-editor").addEventListener("click", () => openAppointmentSlotEditor());
document.getElementById("export-appointment-details").addEventListener("click", exportAppointmentDetails);
document.getElementById("appointment-slot-table").addEventListener("change", (event) => {
  if (event.target.id === "appointment-check-all") {
    document.querySelectorAll(".appointment-slot-check").forEach((input) => {
      input.checked = event.target.checked;
      if (event.target.checked) appointmentSelection.add(input.value);
      else appointmentSelection.delete(input.value);
    });
    updateAppointmentSelection();
    return;
  }
  if (!event.target.matches(".appointment-slot-check")) return;
  if (event.target.checked) appointmentSelection.add(event.target.value);
  else appointmentSelection.delete(event.target.value);
  updateAppointmentSelection();
});
document.getElementById("appointment-slot-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  const store = loadStore();
  const error = document.getElementById("appointment-slot-error");
  const maxBookings = Number(data.max_bookings);
  const allowOverbook = form.elements.allow_overbook.checked;
  const existingBookings = data.id ? appointmentBookings(store, data.id).length : 0;
  const orderExists = store.orders.some((order) => order.order_id === data.order_id);
  const overlaps = (store.appointmentSlots || []).some((slot) => slot.id !== data.id && slot.order_id === data.order_id && slot.status === "enabled" && data.status === "enabled" && slot.address.trim().toLowerCase() === data.address.trim().toLowerCase() && slot.date === data.date && data.start_time < slot.end_time && data.end_time > slot.start_time);
  let message = "";
  if (!orderExists) message = "請選擇有效的對應訂單。";
  else if (data.end_time <= data.start_time) message = "結束時間必須晚於開始時間。";
  else if (!Number.isInteger(maxBookings) || maxBookings < 1) message = "可預約最大值必須是大於 0 的整數。";
  else if (!allowOverbook && maxBookings < existingBookings) message = `此時段已有 ${existingBookings} 人預約；不支持超額時，最大值不可低於當前人數。`;
  else if (overlaps) message = "同一地址在該日期已有重疊的開放時段，請調整服務時間。";
  if (message) {
    error.textContent = message;
    error.hidden = false;
    return;
  }
  const slot = {
    id: data.id || uid("APS"),
    order_id: data.order_id,
    address: data.address.trim(),
    date: data.date,
    start_time: data.start_time,
    end_time: data.end_time,
    max_bookings: maxBookings,
    allow_overbook: allowOverbook,
    status: data.status,
  };
  store.appointmentSlots ||= [];
  const index = store.appointmentSlots.findIndex((item) => item.id === slot.id);
  if (index >= 0) store.appointmentSlots[index] = slot;
  else store.appointmentSlots.push(slot);
  saveStore(store);
  document.getElementById("appointment-slot-dialog").close();
  renderAll();
  showToast(data.id ? "預約時段已更新。" : "預約時段已新增，員工端可立即查看。");
});

document.getElementById("apply-after-sale-status").addEventListener("click", applyAfterSaleStatus);
document.getElementById("open-admin-after-sale").addEventListener("click", openAdminAfterSaleDialog);
document.getElementById("admin-after-sale-order").addEventListener("change", resetAdminAfterSaleEmployee);
document.getElementById("admin-after-sale-employee-search").addEventListener("input", renderAdminAfterSaleEmployeeResults);
document.getElementById("admin-after-sale-items").addEventListener("change", event => {
  if (!event.target.matches(".admin-after-sale-item-check")) return;
  const row = event.target.closest("[data-admin-after-sale-product]");
  row.querySelector(".admin-after-sale-item-quantity").disabled = !event.target.checked;
  row.querySelector(".admin-after-sale-item-demand").disabled = !event.target.checked;
});
document.getElementById("admin-after-sale-form").addEventListener("submit", event => {
  event.preventDefault();
  const form = event.currentTarget;
  if (hasPermission("after_sales") || isOwner()) MeasureWorkflow.withAfterSaleLock(() => submitAdminAfterSale(form));
});
document.getElementById("alteration-table").addEventListener("change", event => {
  if (event.target.id === "alteration-check-page") {
    document.querySelectorAll(".alteration-row-check").forEach(input => {
      input.checked = event.target.checked;
      if (input.checked) alterationSelection.add(input.value); else alterationSelection.delete(input.value);
    });
  }
  if (event.target.matches(".alteration-row-check") || event.target.id === "alteration-check-page") updateAlterationSelection();
});
document.getElementById("print-alteration-barcodes").addEventListener("click", printAlterationBarcodes);
document.querySelectorAll("#after-sale-filter-keyword, #after-sale-filter-unit, #after-sale-filter-start, #after-sale-filter-end, #after-sale-filter-status").forEach((field) => {
  field.addEventListener(field.tagName === "SELECT" ? "change" : "input", () => {
    afterSalePagination.page = 1;
    renderAfterSales();
  });
});
document.getElementById("clear-after-sale-filters").addEventListener("click", () => {
  document.getElementById("after-sale-filter-keyword").value = "";
  document.getElementById("after-sale-filter-unit").value = "";
  document.getElementById("after-sale-filter-start").value = "";
  document.getElementById("after-sale-filter-end").value = "";
  document.getElementById("after-sale-filter-status").value = "";
  afterSalePagination.page = 1;
  renderAfterSales();
});
document.getElementById("after-sale-table").addEventListener("change", (event) => {
  if (event.target.id === "after-sale-check-page") {
    document.querySelectorAll(".after-sale-row-check:not(:disabled)").forEach((input) => {
      input.checked = event.target.checked;
    });
    updateAfterSaleSelection();
    return;
  }
  if (event.target.matches(".after-sale-row-check")) updateAfterSaleSelection();
});
document.getElementById("after-sale-pagination").addEventListener("change", (event) => {
  if (event.target.id !== "after-sale-page-size") return;
  afterSalePagination.pageSize = Number(event.target.value);
  afterSalePagination.page = 1;
  renderAfterSales();
});
document.querySelectorAll("#alteration-filter-keyword, #alteration-filter-type, #alteration-filter-status, #alteration-filter-anomaly").forEach((field) => {
  field.addEventListener(field.tagName === "SELECT" || field.type === "checkbox" ? "change" : "input", () => {
    alterationPagination.page = 1;
    renderAlterations();
  });
});
document.getElementById("clear-alteration-filters").addEventListener("click", () => {
  document.getElementById("alteration-filter-keyword").value = "";
  document.getElementById("alteration-filter-type").value = "";
  document.getElementById("alteration-filter-status").value = "";
  document.getElementById("alteration-filter-anomaly").checked = false;
  alterationPagination.page = 1;
  renderAlterations();
});
document.getElementById("alteration-pagination").addEventListener("change", (event) => {
  if (event.target.id !== "alteration-page-size") return;
  alterationPagination.pageSize = Number(event.target.value);
  alterationPagination.page = 1;
  renderAlterations();
});
document.getElementById("open-alteration-task").addEventListener("click", () => {
  if (!isOwner() && !hasPermission("alteration_view")) return;
  openAlterationTaskDialog();
});
document.getElementById("alteration-task-form").addEventListener("submit", event => {
  event.preventDefault();
  if (isOwner() || hasPermission("alteration_view")) submitAlterationTask(event.currentTarget);
});
document.getElementById("alteration-task-form").elements.order_id.addEventListener("change", event => {
  const form = event.currentTarget.form;
  const store = loadStore();
  populateAlterationTaskEmployees(form, store);
  populateAlterationTaskProducts(form, store);
});
document.getElementById("alteration-task-form").elements.employee_id.addEventListener("change", event => {
  const form = event.currentTarget.form;
  populateAlterationTaskProducts(form, loadStore());
});
document.getElementById("alteration-assign-form").addEventListener("submit", event => {
  event.preventDefault();
  if (isOwner() || hasPermission("alteration_process")) confirmAlterationAssignment(event.currentTarget);
});
document.getElementById("open-alteration-assign").addEventListener("click", () => {
  openAlterationAssignment("", [...alterationSelection]);
});
document.getElementById("open-alteration-return").addEventListener("click", () => {
  openAlterationReturnDialog([...alterationSelection]);
});
document.getElementById("alteration-return-form").addEventListener("submit", event => {
  event.preventDefault();
  if (isOwner() || hasPermission("alteration_process")) confirmAlterationReturn();
});
document.getElementById("alteration-qc-assign-form").addEventListener("submit", event => {
  event.preventDefault();
  if (isOwner() || hasPermission("alteration_process")) confirmAlterationQcAssignment(event.currentTarget);
});
document.getElementById("open-alteration-qc-assign").addEventListener("click", () => {
  openAlterationQcAssignment("", [...alterationSelection]);
});
document.getElementById("open-alteration-qc-return").addEventListener("click", () => {
  openAlterationQcReturnDialog([...alterationSelection]);
});
document.getElementById("alteration-qc-return-form").addEventListener("submit", event => {
  event.preventDefault();
  if (isOwner() || hasPermission("alteration_process")) confirmAlterationQcReturn();
});
document.getElementById("alteration-barcode-scan").addEventListener("keydown", event => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  addAlterationBarcodeScan(event.currentTarget.value);
});
document.getElementById("alteration-return-scan").addEventListener("keydown", event => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  addAlterationReturnScan(event.currentTarget.value);
});
document.getElementById("alteration-qc-barcode-scan").addEventListener("keydown", event => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  addAlterationQcBarcodeScan(event.currentTarget.value);
});
document.getElementById("alteration-qc-return-scan").addEventListener("keydown", event => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  addAlterationQcReturnScan(event.currentTarget.value);
});
document.getElementById("export-alterations").addEventListener("click", () => {
  if (!isOwner() && !hasPermission("alteration_export")) return;
  if (!filteredAlterations.length) return showToast("當前篩選沒有可導出的改衣任務。");
  const rows = [["改衣任務編號", "員工編號", "姓名", "訂單", "任務類型", "狀態", "門市", "位置", "師傅", "加工組織", "服裝內部編號", "條碼", "SKU", "服裝", "數量", "修改內容", "需要收費", "已收款", "異常數"]];
  filteredAlterations.forEach(task => (task.items || []).forEach(item => rows.push([task.id, task.employee_id, task.employee_name, task.order_id, task.type, task.status, task.store_name, task.location, task.tailor_name, task.tailor_org, item.id, item.barcode, item.sku_id, item.garment_name, item.quantity, item.alteration, task.requires_fee ? "是" : "否", task.paid ? "是" : "否", (task.anomalies || []).length])));
  downloadCsvBlob(new Blob(["\ufeff" + rows.map(row => row.map(csvEscape).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }), "改衣任務.csv");
});
document.querySelectorAll(".record-name-search, .record-employee-search").forEach((input) => {
  input.addEventListener("input", () => {
    const gender = input.closest(".view").id === "view-records-male" ? "男" : "女";
    recordPagination[gender].page = 1;
    renderRecords(gender);
  });
});

document.querySelectorAll("#employee-filter-id, #employee-filter-name, #employee-filter-order").forEach((field) => {
  field.addEventListener(field.tagName === "SELECT" ? "change" : "input", () => {
    employeePagination.page = 1;
    renderEmployees();
  });
});

document.querySelectorAll("#signature-filter-name, #signature-filter-employee").forEach((field) => {
  field.addEventListener("input", () => {
    signatureDetailState.page = 1;
    renderSignatureDetails();
  });
});

document.getElementById("clear-signature-filters").addEventListener("click", () => {
  document.getElementById("signature-filter-name").value = "";
  document.getElementById("signature-filter-employee").value = "";
  signatureDetailState.page = 1;
  renderSignatureDetails();
});

document.getElementById("back-to-orders").addEventListener("click", () => {
  const selected = orderClientFilter.value;
  switchView("orders");
  orderClientFilter.value = selected;
  renderOrders();
});
document.getElementById("export-signatures").addEventListener("click", exportSignatureDetails);

document.getElementById("clear-employee-filters").addEventListener("click", () => {
  document.getElementById("employee-filter-id").value = "";
  document.getElementById("employee-filter-name").value = "";
  document.getElementById("employee-filter-order").value = "";
  employeePagination.page = 1;
  renderEmployees();
});

document.getElementById("tailor-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  const current = loadStore().tailors.find((item) => item.id === data.id);
  if (!current && !data.password) {
    showToast("新增裁縫師時請設置登入密碼");
    return;
  }
  upsert("tailors", {
    id: data.id || uid("T"),
    name: data.name,
    username: data.username,
    has_password: Boolean(data.password || current?.has_password),
  });
  event.currentTarget.reset();
  document.getElementById("tailor-dialog").close();
  showToast("裁縫師已保存");
});

function saveOrderDraft(form) {
  if (!form.closest("dialog").open || orderEditorState.step !== 2) return;
  for (const id of ["order-rule-error", "order-after-sale-error"]) {
    document.getElementById(id).hidden = true;
  }
  if (!syncQuantityRuleInputs(true)) return;
  syncAfterSaleProductInputs();
  const invalidLimit = [...form.querySelectorAll(".after-sale-product-limit:enabled")]
    .find(input => !Number.isSafeInteger(input.valueAsNumber) || input.valueAsNumber < 1);
  if (invalidLimit) {
    showOrderError("order-after-sale-error", "請為已勾選的售後產品填寫大於 0 的整數次數。");
    invalidLimit.focus();
    return;
  }
  const data = Object.fromEntries(new FormData(form));
  const orders = loadStore().orders;
  const duplicate = orders.some((item) => item.order_id === data.order_id.trim() && item.id !== data.id);
  if (duplicate) {
    setOrderStep(1);
    showOrderError("order-type-error", "訂單號已存在，請使用其他訂單號。");
    return;
  }
  const previous = orders.find(item => item.id === data.id);
  if (previous?.client_id && previous.client_id !== data.client_id && window.orderAdmin.hasMembers(previous.id)) {
    setOrderStep(1);
    showOrderError("order-type-error", "此訂單已有員工檔案，不能轉至其他企業客戶。");
    return;
  }
  if (orderClientFilter.value) orderClientFilter.value = data.client_id;
  upsert("orders", {
    ...previous,
    client_id: data.client_id,
    id: data.id || uid("O"),
    order_id: data.order_id.trim(),
    company_name: data.company_name.trim(),
    garments: orderEditorState.garments.map((item) => ({ ...item })),
    quantity_rules: orderEditorState.quantityRules.map((item) => ({ ...item, garment_ids: [...item.garment_ids] })),
    after_sale_products: orderEditorState.garments.filter(item => orderEditorState.afterSaleLimits.has(item.id))
      .map(item => ({ garment_id: item.id, limit: Number(orderEditorState.afterSaleLimits.get(item.id)) })),
  });
  form.reset();
  form.closest("dialog").close();
  showToast("訂單已保存");
}

document.getElementById("order-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (orderEditorState.step === 1) {
    document.getElementById("order-type-error").hidden = true;
    if (!validateOrderTypes()) return;
    const garmentIds = new Set(orderEditorState.garments.map((item) => item.id));
    orderEditorState.quantityRules.forEach((rule) => { rule.garment_ids = rule.garment_ids.filter((id) => garmentIds.has(id)); });
    renderQuantityRules();
    renderAfterSaleProducts();
    setOrderStep(2);
    return;
  }
  const form = event.currentTarget;
  MeasureWorkflow.withAfterSaleLock(() => saveOrderDraft(form));
});

document.getElementById("order-step-prev").addEventListener("click", () => {
  syncQuantityRuleInputs();
  syncAfterSaleProductInputs();
  renderGarmentTypeLists();
  setOrderStep(1);
});

document.getElementById("order-after-sale-products").addEventListener("change", event => {
  if (!event.target.matches(".after-sale-product-check")) return;
  const input = event.target.closest("[data-after-sale-product]").querySelector(".after-sale-product-limit");
  input.disabled = !event.target.checked;
});

document.getElementById("quantity-rule-list").addEventListener("change", (event) => {
  const genderSelect = event.target.closest(".rule-gender");
  if (!genderSelect) return;
  const row = genderSelect.closest("[data-quantity-rule]");
  syncQuantityRuleInputs(false);
  const rule = orderEditorState.quantityRules.find((item) => item.id === row.dataset.quantityRule);
  if (!rule) return;
  rule.gender = genderSelect.value;
  rule.garment_ids = [];
  renderQuantityRules();
});

document.getElementById("employee-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  const current = loadStore().employees.find((item) => item.id === data.id);
  const identityChanged = current && (current.order_id !== data.order_id || current.employee_id !== data.employee_id);
  upsert("employees", {
    ...current,
    ...data,
    id: data.id || uid("E"),
    verification_status: identityChanged ? "unverified" : current?.verification_status || "unverified",
    signature_confirmation: identityChanged ? null : current?.signature_confirmation || null,
    verified_at: identityChanged ? "" : current?.verified_at || "",
    order_progress: identityChanged ? 0 : current?.order_progress || 0,
    estimated_delivery_date: identityChanged ? "" : current?.estimated_delivery_date || "",
    order_progress_history: identityChanged ? [] : current?.order_progress_history || [],
  });
  event.currentTarget.reset();
  document.getElementById("employee-dialog").close();
  renderOrderSelect();
  showToast("員工已保存");
});

document.getElementById("import-employees").addEventListener("click", importEmployees);
document.getElementById("import-measurements").addEventListener("click", importMeasurements);
document.getElementById("export-measurement-template").addEventListener("click", exportMeasurementTemplate);
document.getElementById("open-subaccount-editor").addEventListener("click", () => openSubaccountEditor());
document.getElementById("open-role-editor").addEventListener("click", () => openRoleEditor());
document.getElementById("subaccount-role-select").addEventListener("change", updateSubaccountRoleSummary);
document.getElementById("subaccount-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const store = loadStore();
  const existing = (store.subaccounts || []).find((account) => account.id === data.get("id"));
  const error = document.getElementById("subaccount-form-error");
  const username = String(data.get("username") || "").trim();
  const password = String(data.get("password") || "");
  const roleIds = [...new Set(data.getAll("role_ids").filter(Boolean))];
  const roles = (store.roles || []).filter((item) => roleIds.includes(item.id));
  const enabledRoles = roles.filter((role) => role.status === "enabled");
  const inheritedPermissions = [...new Set(enabledRoles.flatMap((role) => role.permissions || []))];
  const duplicate = (store.subaccounts || []).some((account) => account.id !== data.get("id") && account.username.toLowerCase() === username.toLowerCase());
  if (duplicate || !roles.length || !enabledRoles.length || (!existing && password.length < 6) || (existing && password && password.length < 6)) {
    error.textContent = duplicate ? "登入賬號已存在，請更換。" : !roles.length ? "請至少選擇一個有效角色。" : !enabledRoles.length ? "所選角色均已停用，請至少保留一個啟用角色。" : "登入密碼至少需要 6 位。";
    error.hidden = false;
    return;
  }
  const account = {
    id: existing?.id || uid("A"),
    name: String(data.get("name") || "").trim(),
    username,
    password_hash: password ? await hashPassword(password) : existing?.password_hash,
    status: data.get("status"),
    role_ids: roleIds,
    role_id: roleIds[0] || "",
    // Keep the old field as a fallback for accounts opened by an older build.
    permissions: inheritedPermissions,
    last_login_at: existing?.last_login_at || "",
  };
  store.subaccounts ||= [];
  if (existing) store.subaccounts[store.subaccounts.findIndex((item) => item.id === existing.id)] = account;
  else store.subaccounts.push(account);
  saveStore(store);
  document.getElementById("subaccount-dialog").close();
  renderAll();
  showToast("子賬號已保存，可使用新賬號登入。");
});
document.getElementById("role-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const store = loadStore();
  const existing = (store.roles || []).find((role) => role.id === data.get("id"));
  const name = String(data.get("name") || "").trim();
  const duplicate = (store.roles || []).some((role) => role.id !== data.get("id") && role.name.toLowerCase() === name.toLowerCase());
  const permissions = [...new Set(data.getAll("role_permission"))];
  const error = document.getElementById("role-form-error");
  if (duplicate) {
    error.textContent = "角色名稱已存在，請更換。";
    error.hidden = false;
    return;
  }
  if (!permissions.length) {
    error.textContent = "請至少選擇一項接口權限。";
    error.hidden = false;
    return;
  }
  const role = { id: existing?.id || uid("ROLE"), name, status: data.get("status") === "disabled" ? "disabled" : "enabled", permissions, updated_at: nowText() };
  store.roles ||= [];
  if (existing) store.roles[store.roles.findIndex((item) => item.id === existing.id)] = role;
  else store.roles.push(role);
  saveStore(store);
  document.getElementById("role-dialog").close();
  renderAll();
  showToast("角色權限已保存。");
});
document.getElementById("role-select-all").addEventListener("click", () => {
  document.querySelectorAll('#permission-matrix-table input[type="checkbox"]').forEach((input) => { input.checked = true; });
});
document.getElementById("role-clear-all").addEventListener("click", () => {
  document.querySelectorAll('#permission-matrix-table input[type="checkbox"]').forEach((input) => { input.checked = false; });
});
document.getElementById("permission-matrix-table").addEventListener("change", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.type !== "checkbox") return;
  const row = input.closest("tr");
  if (input.dataset.roleGroup) {
    document.querySelectorAll(`[data-role-group-row="${CSS.escape(input.dataset.roleGroup)}"] input[type="checkbox"]`).forEach((item) => { item.checked = input.checked; });
  } else if (input.dataset.rolePage) {
    row?.querySelectorAll('input[name="role_permission"]').forEach((item) => { item.checked = input.checked; });
  }
  document.querySelectorAll("[data-role-page]").forEach((pageInput) => {
    const pageRow = pageInput.closest("tr");
    const actions = [...(pageRow?.querySelectorAll('input[name="role_permission"]') || [])];
    pageInput.checked = actions.length > 0 && actions.every((item) => item.checked);
  });
  document.querySelectorAll("[data-role-group]").forEach((groupInput) => {
    const groupRows = [...document.querySelectorAll(`[data-role-group-row="${CSS.escape(groupInput.dataset.roleGroup)}"]` )];
    groupInput.checked = groupRows.length > 0 && groupRows.every((groupRow) => [...groupRow.querySelectorAll('input[name="role_permission"]')].every((item) => item.checked));
  });
});
document.getElementById("followup-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  const store = loadStore();
  const record = store.measurements.find((item) => item.measurement_id === data.measurement_id);
  if (!record || !accessibleMeasurements(store).some((item) => item.measurement_id === data.measurement_id) || !hasPermission("measurement_followup")) return;
  record.followup_status = data.followup_status;
  record.followup_due_date = data.followup_due_date;
  record.followup_note = String(data.followup_note || "").trim();
  record.followup_owner = currentUser?.name || currentUser?.username || "管理員";
  record.followup_updated_at = nowText();
  saveStore(store);
  document.getElementById("followup-dialog").close();
  renderAll();
  if (document.getElementById("archive-dialog").open) openArchive(document.getElementById("archive-dialog").dataset.employeeId);
  showToast("量體事項跟進記錄已更新。");
});
document.getElementById("open-comparison-analysis").addEventListener("click", () => {
  resetComparisonWizard();
  document.getElementById("comparison-dialog").showModal();
});
document.querySelectorAll('input[name="comparison_mode"]').forEach((input) => input.addEventListener("change", () => {
  document.getElementById("analysis-custom-versions").hidden = input.value !== "custom";
}));
document.getElementById("analysis-next").addEventListener("click", () => {
  try {
    validateComparisonStep(comparisonState.step);
    if (comparisonState.step === 2) renderAnalysisConditions();
    setComparisonStep(comparisonState.step + 1);
  } catch (error) {
    showAnalysisError(error.message);
  }
});
document.getElementById("analysis-prev").addEventListener("click", () => setComparisonStep(comparisonState.step - 1));
document.getElementById("analysis-run").addEventListener("click", runComparisonAnalysis);
document.getElementById("analysis-result-search").addEventListener("input", renderAnalysisResults);
document.getElementById("export-analysis-results").addEventListener("click", exportAnalysisResults);

document.getElementById("record-edit-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  const store = loadStore();
  const record = store.measurements.find((item) => item.measurement_id === data.measurement_id);
  if (!record) return;
  record.measurements = { ...Object.fromEntries(Object.entries(record.measurements || {}).filter(([key]) => !Object.hasOwn(measurementLabels, key))), ...Object.fromEntries(Object.keys(measurementLabels).filter((key) => String(data[key] || "").trim()).map((key) => [key, String(data[key]).trim()])) };
  record.final_remark = String(data.remark || "").trim();
  record.updated_at = new Date().toLocaleString("zh-CN", { hour12: false }).replaceAll("/", "-");
  saveStore(store);
  document.getElementById("record-edit-dialog").close();
  renderAll();
  const archive = document.getElementById("archive-dialog");
  if (archive.open) openArchive(archive.dataset.employeeId);
  showToast("量體版本已修改。");
});

document.body.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const store = loadStore();
  if (button.dataset.addGarment) {
    syncGarmentTypeInputs();
    orderEditorState.garments.push({ id: uid("G"), gender: button.dataset.addGarment, name: "", default_quantity: 1, quantity_editable: true });
    renderGarmentTypeLists();
    const targetId = button.dataset.addGarment === "男" ? "male-garment-types" : "female-garment-types";
    document.querySelector(`#${targetId} [data-garment-row]:last-child input`)?.focus();
  }
  if (button.dataset.removeGarment) {
    syncGarmentTypeInputs();
    orderEditorState.garments = orderEditorState.garments.filter((item) => item.id !== button.dataset.removeGarment);
    orderEditorState.afterSaleLimits.delete(button.dataset.removeGarment);
    renderGarmentTypeLists();
  }
  if (button.hasAttribute("data-add-quantity-rule")) {
    syncQuantityRuleInputs(false);
    const eligibleGender = ["女", "男"].find((gender) => orderEditorState.garments.filter((item) => item.gender === gender).length >= 2);
    if (!eligibleGender) {
      showOrderError("order-rule-error", "至少需为同一性别配置 2 个服装类型，才能添加组合限制。");
    } else {
      orderEditorState.quantityRules.push({ id: uid("R"), gender: eligibleGender, garment_ids: [], operator: "lte", quantity: 4 });
      renderQuantityRules();
    }
  }
  if (button.dataset.removeQuantityRule) {
    syncQuantityRuleInputs(false);
    orderEditorState.quantityRules = orderEditorState.quantityRules.filter((item) => item.id !== button.dataset.removeQuantityRule);
    renderQuantityRules();
  }
  if (button.dataset.openSignatures) openSignatureDetails(button.dataset.openSignatures);
  if (button.id === "add-department") {
    const department = window.prompt("請輸入部門名稱", "");
    const store = loadStore();
    if (department?.trim() && !(store.departments || []).includes(department.trim())) { store.departments ||= []; store.departments.push(department.trim()); saveStore(store); renderAll(); showToast("部門已新增"); }
  }
  if (button.dataset.deleteDepartment) {
    const store = loadStore();
    if ((store.departments || []).length <= 1) showToast("至少保留一個部門");
    else if (window.confirm(`確定刪除部門「${button.dataset.deleteDepartment}」？`)) { store.departments = store.departments.filter(item => item !== button.dataset.deleteDepartment); saveStore(store); renderAll(); showToast("部門已刪除"); }
  }
  if (button.dataset.afterSaleDetail) openAfterSaleDetail(button.dataset.afterSaleDetail);
  if (button.dataset.adminAfterSaleEmployee) renderAdminAfterSaleItems(button.dataset.adminAfterSaleEmployee);
  if (button.dataset.generateAlterationTasks) {
    if (isOwner() || hasPermission("alteration_view")) generateAlterationTasksFromAfterSale(button.dataset.generateAlterationTasks);
  }
  if (button.dataset.afterSalePage) {
    afterSalePagination.page += button.dataset.afterSalePage === "next" ? 1 : -1;
    renderAfterSales();
  }
  if (button.dataset.alterationDetail) openAlterationDetail(button.dataset.alterationDetail);
  if (button.dataset.removeAlterationScan) {
    alterationAssignmentState.taskIds.delete(button.dataset.removeAlterationScan);
    renderAlterationAssignmentScans();
    document.getElementById("alteration-barcode-scan")?.focus();
  }
  if (button.dataset.removeAlterationReturn) {
    alterationReturnState.taskIds.delete(button.dataset.removeAlterationReturn);
    renderAlterationReturnScans();
    document.getElementById("alteration-return-scan")?.focus();
  }
  if (button.dataset.removeAlterationQcScan) {
    alterationQcAssignmentState.taskIds.delete(button.dataset.removeAlterationQcScan);
    renderAlterationQcAssignmentScans();
    document.getElementById("alteration-qc-barcode-scan")?.focus();
  }
  if (button.dataset.removeAlterationQcReturn) {
    alterationQcReturnState.taskIds.delete(button.dataset.removeAlterationQcReturn);
    renderAlterationQcReturnScans();
    document.getElementById("alteration-qc-return-scan")?.focus();
  }
  if (button.dataset.alterationAction) {
    if (button.dataset.alterationAction === "assign" || button.dataset.alterationAction === "receive" || button.dataset.alterationAction === "return" || button.dataset.alterationAction === "verify" || button.dataset.alterationAction === "stop" || button.dataset.alterationAction === "paid") {
      if (!isOwner() && !hasPermission("alteration_process")) return;
    } else if (!isOwner() && !hasPermission("alteration_anomaly")) return;
    processAlteration(button.dataset.alterationId, button.dataset.alterationAction, button.dataset.anomalyId || "");
  }
  if (button.dataset.alterationPage) {
    alterationPagination.page += button.dataset.alterationPage === "next" ? 1 : -1;
    renderAlterations();
  }
  if (button.dataset.revokeSignature) {
    const employee = store.employees.find((item) => item.id === button.dataset.revokeSignature);
    if (employee && window.confirm(`確定撤銷 ${employee.name} 的驗證？撤銷後員工可重新修改數量並簽字。`)) {
      employee.verification_status = "unverified";
      employee.signature_confirmation = null;
      employee.verified_at = "";
      saveStore(store);
      renderSignatureDetails();
      showToast("驗證已撤銷，員工可重新確認數量並簽字。");
    }
  }
  if (button.dataset.openEditor) openEntityDialog(button.dataset.openEditor);
  if (button.dataset.editTailor) openEntityDialog("tailor", store.tailors.find((item) => item.id === button.dataset.editTailor));
  if (button.dataset.deleteTailor) removeItem("tailors", button.dataset.deleteTailor);
  if (button.dataset.orderRoster) window.orderAdmin.roster(button.dataset.orderRoster);
  if (button.dataset.editOrder) openEntityDialog("order", store.orders.find((item) => item.id === button.dataset.editOrder));
  if (button.dataset.editEmployee) openEntityDialog("employee", store.employees.find((item) => item.id === button.dataset.editEmployee));
  if (button.dataset.deleteEmployee) removeItem("employees", button.dataset.deleteEmployee);
  if (button.dataset.openArchive) openArchive(button.dataset.openArchive);
  if (button.dataset.followupRecord) openFollowupEditor(button.dataset.followupRecord);
  if (button.dataset.editSubaccount) openSubaccountEditor((store.subaccounts || []).find((account) => account.id === button.dataset.editSubaccount));
  if (button.dataset.viewAppointmentSlot) openAppointmentDetails(button.dataset.viewAppointmentSlot);
  if (button.dataset.editAppointmentSlot) openAppointmentSlotEditor((store.appointmentSlots || []).find((slot) => slot.id === button.dataset.editAppointmentSlot));
  if (button.dataset.deleteAppointmentSlot) {
    const booked = appointmentBookings(store, button.dataset.deleteAppointmentSlot).length;
    if (booked) {
      showToast(`此時段已有 ${booked} 人預約，請先暫停時段，不能直接刪除。`);
    } else if (window.confirm("確定刪除此預約時段？")) {
      store.appointmentSlots = (store.appointmentSlots || []).filter((slot) => slot.id !== button.dataset.deleteAppointmentSlot);
      saveStore(store);
      renderAll();
      showToast("預約時段已刪除。");
    }
  }
  if (button.dataset.toggleSubaccount) {
    const account = (store.subaccounts || []).find((item) => item.id === button.dataset.toggleSubaccount);
    if (account) account.status = account.status === "enabled" ? "disabled" : "enabled";
    saveStore(store);
    renderAll();
    showToast(`子賬號已${account?.status === "enabled" ? "啟用" : "停用"}。`);
  }
  if (button.dataset.deleteSubaccount) {
    if (!window.confirm("確定刪除此子賬號？刪除後將無法再登入。")) return;
    store.subaccounts = (store.subaccounts || []).filter((account) => account.id !== button.dataset.deleteSubaccount);
    saveStore(store);
    renderAll();
    showToast("子賬號已刪除。");
  }
  if (button.dataset.analysisOpenArchive) {
    document.getElementById("analysis-results-dialog").close();
    openArchive(button.dataset.analysisOpenArchive);
  }
  if (button.dataset.openImport) document.getElementById(`${button.dataset.openImport === "employees" ? "employee" : "measurement"}-import-dialog`).showModal();
  if (button.dataset.editRecord) openRecordEditor(button.dataset.editRecord);
  if (button.dataset.deleteRecord) {
    if (!window.confirm("確定從該員工的量體檔案中移除此版本？原始量體記錄將繼續保留。")) return;
    const nextStore = loadStore();
    const record = nextStore.measurements.find((item) => item.measurement_id === button.dataset.deleteRecord);
    if (record) record.archive_removed_at = new Date().toLocaleString("zh-CN", { hour12: false }).replaceAll("/", "-");
    saveStore(nextStore);
    renderAll();
    openArchive(document.getElementById("archive-dialog").dataset.employeeId);
    showToast("檔案版本已移除，原始量體記錄仍然保留。");
  }
  if (button.hasAttribute("data-close-archive")) document.getElementById("archive-dialog").close();
  if (button.hasAttribute("data-close-record-edit")) document.getElementById("record-edit-dialog").close();
  if (button.hasAttribute("data-close-subaccount")) document.getElementById("subaccount-dialog").close();
  if (button.hasAttribute("data-close-role")) document.getElementById("role-dialog").close();
  if (button.hasAttribute("data-close-appointment-slot")) document.getElementById("appointment-slot-dialog").close();
  if (button.hasAttribute("data-close-appointment-detail")) document.getElementById("appointment-detail-dialog").close();
  if (button.hasAttribute("data-close-followup")) document.getElementById("followup-dialog").close();
  if (button.hasAttribute("data-close-import")) button.closest("dialog").close();
  if (button.hasAttribute("data-close-entity")) button.closest("dialog").close();
  if (button.hasAttribute("data-close-comparison")) document.getElementById("comparison-dialog").close();
  if (button.hasAttribute("data-close-analysis-results")) document.getElementById("analysis-results-dialog").close();
  if (button.hasAttribute("data-close-after-sale-detail")) document.getElementById("after-sale-detail-dialog").close();
  if (button.hasAttribute("data-close-after-sale-create")) document.getElementById("after-sale-create-dialog").close();
  if (button.hasAttribute("data-close-alteration-detail")) document.getElementById("alteration-detail-dialog").close();
  if (button.hasAttribute("data-close-alteration-task")) document.getElementById("alteration-task-dialog").close();
  if (button.hasAttribute("data-close-alteration-assign")) document.getElementById("alteration-assign-dialog").close();
  if (button.hasAttribute("data-close-alteration-return")) document.getElementById("alteration-return-dialog").close();
  if (button.hasAttribute("data-close-alteration-qc-assign")) document.getElementById("alteration-qc-assign-dialog").close();
  if (button.hasAttribute("data-close-alteration-qc-return")) document.getElementById("alteration-qc-return-dialog").close();
  if (button.dataset.exportRecords) exportRecords(button.dataset.exportRecords, button.closest("[data-record-export-panel]"));
  if (button.dataset.recordPage) {
    const paging = recordPagination[button.dataset.recordPage];
    paging.page += button.dataset.pageAction === "next" ? 1 : -1;
    renderRecords(button.dataset.recordPage);
  }
  if (button.dataset.employeePage) {
    employeePagination.page += button.dataset.employeePage === "next" ? 1 : -1;
    renderEmployees();
  }
  if (button.dataset.signaturePage) {
    signatureDetailState.page += button.dataset.signaturePage === "next" ? 1 : -1;
    renderSignatureDetails();
  }
  if (button.hasAttribute("data-clear-export-filters")) {
    const panel = button.closest("[data-record-export-panel]");
    panel.querySelector(".export-order-select").value = "";
    panel.querySelector(".export-start-date").value = "";
    panel.querySelector(".export-end-date").value = "";
  }
});

loadStore();
if (currentUser && !isOwner()) {
  const sessionAccount = (loadStore().subaccounts || []).find((account) => account.id === currentUser.id);
  const sessionRoles = sessionAccount ? rolesForAccount(sessionAccount) : [];
  if (!sessionAccount || sessionAccount.status !== "enabled" || (accountRoleIds(sessionAccount).length > 0 && !sessionRoles.some((role) => role.status === "enabled"))) {
    currentUser = null;
    localStorage.removeItem(adminSessionKey);
  }
}
if (currentUser) {
  document.getElementById("login-view").hidden = true;
  document.getElementById("admin-shell").hidden = false;
  applyAccessPolicy();
  switchView(initialAdminView());
}
(async () => {
  try {
    await syncFromServer();
  } catch (error) {
    showToast(error.message);
  }
  if (currentUser) renderAll();
})();

function openOrderProgress(orderId) {
  if (!isOwner()) return;
  const store = loadStore();
  const dialog = document.getElementById("order-progress-dialog");
  const order = store.orders.find(item => item.order_id === orderId);
  dialog.dataset.orderId = orderId;
  document.getElementById("order-progress-subtitle").textContent = `${orderId} · ${order?.company_name || ""}`;
  document.getElementById("order-progress-batch-stage").innerHTML = '<option value="">選擇下一階段</option>' + MeasureWorkflow.forward.map((status, index) => `<option value="${index + 1}">${escapeHtml(status)}</option>`).join("");
  const employees = store.employees.filter(employee => employee.order_id === orderId);
  document.getElementById("order-progress-content").innerHTML = `<table><thead><tr><th>選擇</th><th>員工</th><th>已完成階段</th><th>變更進度</th><th>預計交付日期</th><th>更新記錄</th></tr></thead><tbody>${employees.map(employee => {
    const stage = MeasureWorkflow.progress(store, employee);
    return `<tr><td><input type="checkbox" class="order-progress-check" value="${escapeHtml(employee.id)}" aria-label="選擇 ${escapeHtml(employee.employee_id)}" ${stage >= 6 ? "disabled" : ""}></td><td>${escapeHtml(employee.employee_id)} · ${escapeHtml(employee.name)}</td><td>${stage ? escapeHtml(MeasureWorkflow.forward[stage - 1]) : "尚未確認服裝"}（${stage} / 6）</td><td>${stage < 6 ? `<button type="button" data-advance-order="${escapeHtml(employee.id)}">確認${escapeHtml(MeasureWorkflow.forward[stage])}</button>` : "流程已完成"}</td><td>${escapeHtml(employee.estimated_delivery_date || "未填寫")}</td><td>${(employee.order_progress_history || []).map(item => `${escapeHtml(item.status)} · ${escapeHtml(item.changed_at)}<br>操作人：${escapeHtml(item.operator || "未記錄")}${item.estimated_delivery_date ? `<br>預計交付：${escapeHtml(item.estimated_delivery_date)}` : ""}`).join("<hr>") || "暫無後台更新記錄"}</td></tr>`;
  }).join("") || '<tr><td colspan="6">此訂單暫無員工</td></tr>'}</tbody></table>`;
  if (!dialog.open) dialog.showModal();
}

async function advanceOrderProgress(ids, targetStage) {
  if (!isOwner()) return;
  const orderId = document.getElementById("order-progress-dialog").dataset.orderId;
  const store = loadStore();
  const employees = store.employees.filter(item => item.order_id === orderId && ids.includes(item.id));
  if (!employees.length || employees.length !== ids.length || !Number.isInteger(targetStage) || targetStage < 1 || targetStage > 6) return showToast("請選擇員工與下一階段。");
  if (employees.some(employee => MeasureWorkflow.progress(store, employee) + 1 !== targetStage)) return showToast("請選擇同一進度的員工，並按流程順序進入下一階段。");
  const status = MeasureWorkflow.forward[targetStage - 1];
  let deliveryDate;
  if (targetStage === 4) {
    deliveryDate = await requestFactoryDeliveryDate(`${employees.length === 1 ? employees[0].employee_id + " · " + employees[0].name : employees.length + " 名員工"}，確認${status}。`);
    if (!deliveryDate) return;
    if (!MeasureWorkflow.validDeliveryDate(deliveryDate)) return showToast("請填寫有效的預計交付日期。");
  } else if (!confirm(`確認將 ${employees.length} 名員工的訂單進度更新為「${status}」？`)) return;
  // Re-read after the dialog so a concurrent employee/tailor update is never overwritten.
  const latest = loadStore();
  const selected = latest.employees.filter(item => item.order_id === orderId && ids.includes(item.id));
  if (!isOwner() || selected.length !== ids.length || selected.some(employee => MeasureWorkflow.progress(latest, employee) + 1 !== targetStage)) {
    openOrderProgress(orderId);
    return showToast("訂單進度已變動，請核對後重新操作。");
  }
  const changedAt = nowText();
  selected.forEach(employee => {
    employee.order_progress = targetStage;
    if (targetStage === 4) employee.estimated_delivery_date = deliveryDate;
    employee.order_progress_history ||= [];
    employee.order_progress_history.push({status, changed_at: changedAt, operator: currentUser.username, operator_id: currentUser.id, source: "admin", ...(targetStage === 4 ? {estimated_delivery_date: deliveryDate} : {})});
  });
  saveStore(latest);
  openOrderProgress(orderId);
  showToast(`已更新 ${selected.length} 名員工的訂單進度，員工端可同步查看。`);
}

document.addEventListener("click", async event => {
  const button = event.target.closest("button");
  if (!button || !currentUser) return;
  if ((button.dataset.orderProgress || button.dataset.advanceOrder) && !isOwner()) return;
  if (button.dataset.orderProgress) openOrderProgress(button.dataset.orderProgress);
  if (button.id === "apply-order-progress") {
    const ids = [...document.querySelectorAll(".order-progress-check:checked")].map(input => input.value);
    await advanceOrderProgress(ids, Number(document.getElementById("order-progress-batch-stage").value));
    return;
  }
  if (button.dataset.advanceOrder) {
    const store = loadStore();
    const employee = store.employees.find(item => item.id === button.dataset.advanceOrder);
    if (employee) await advanceOrderProgress([employee.id], MeasureWorkflow.progress(store, employee) + 1);
    return;
  }
  if (button.dataset.editRole) openRoleEditor(loadStore().roles.find((role) => role.id === button.dataset.editRole));
  if (button.dataset.toggleRole) {
    const store = loadStore();
    const role = (store.roles || []).find((item) => item.id === button.dataset.toggleRole);
    if (role) {
      role.status = role.status === "enabled" ? "disabled" : "enabled";
      role.updated_at = nowText();
      saveStore(store);
      renderAll();
      showToast(`角色已${role.status === "enabled" ? "啟用" : "停用"}。`);
    }
    return;
  }
  if (button.dataset.deleteRole) {
    const store = loadStore();
    const bound = (store.subaccounts || []).some((account) => accountRoleIds(account).includes(button.dataset.deleteRole));
    if (bound) return showToast("此角色仍有子賬號綁定，請先改綁其他角色。");
    if (!confirm("確定刪除此角色？刪除後無法恢復。")) return;
    store.roles = (store.roles || []).filter((role) => role.id !== button.dataset.deleteRole);
    saveStore(store);
    renderAll();
    showToast("角色已刪除。");
    return;
  }
  const id = button.dataset.receiveAfterSale || button.dataset.advanceAfterSale || button.dataset.closeSaleItem;
  if (!id || !hasPermission("after_sales")) return;
  const store = loadStore();
  const record = store.afterSales.find(item => item.id === id);
  if (!record) return;
  const stage = MeasureWorkflow.after.indexOf(record.status);
  if (button.dataset.closeSaleItem) {
    const item = record.items[Number(button.dataset.itemIndex)];
    if (!item || item.closed || stage < 0 || stage > 1) return showToast("此服裝目前不可關閉。");
    const reason = prompt(`關閉「${item.garment_name}」申請，請填寫原因（例如：現場退換）。`);
    if (reason === null) return;
    if (!reason.trim()) return showToast("關閉原因必填。");
    item.closed = {reason: reason.trim(), operator: currentUser.username, operator_id: currentUser.id, closed_at: nowText()};
    record.updated_at = nowText();
    if (record.items.every(item => item.closed)) record.status = "已關閉";
    record.status_history ||= [];
    record.status_history.push({status: record.status, action: `關閉服裝：${item.garment_name}；${reason.trim()}`, changed_at: record.updated_at, operator: currentUser.username, operator_id: currentUser.id});
  } else if (button.dataset.receiveAfterSale) {
    if (stage < 0 || stage > 1) return showToast("此申請已進入後續階段，不可新增簽收。");
    const fields = [...document.querySelectorAll("[data-receipt-item]")];
    const entries = fields.map(input => ({item: record.items[Number(input.dataset.receiptItem)], quantity: input.value.trim() === "" ? NaN : Number(input.value)}));
    if (!entries.length || entries.some(({item, quantity}) => !item || item.closed || !Number.isInteger(quantity) || quantity < 0 || quantity > MeasureWorkflow.remainingQuantity(record, item))) return showToast("本次簽收數量須為整數，且不得超過待收數量。");
    if (!entries.some(entry => entry.quantity > 0)) return showToast("本次至少簽收一件服裝。");
    if (!confirm(entries.filter(entry => entry.quantity > 0).map(({item, quantity}) => `${item.garment_name}：本次 ${quantity} 件`).join("\n") + "\n確認本次簽收？")) return;
    record.receipts = [...MeasureWorkflow.receiptBatches(record), {operator: currentUser.username, operator_id: currentUser.id, received_at: nowText(), remark: document.getElementById("receipt-remark").value.trim(), items: entries.map(({item, quantity}) => ({garment_id: item.garment_id, garment_name: item.garment_name, quantity}))}];
    record.receipt = {...record.receipts.at(-1), items: record.items.map(item => ({garment_id: item.garment_id, garment_name: item.garment_name, quantity: MeasureWorkflow.receivedQuantity(record, item)}))};
    advanceAfterSale(record, "門市收貨");
    record.status_history.at(-1).action = `第 ${record.receipts.length} 次簽收`;
  } else {
    if (stage < 1 || stage >= 4 || (stage === 1 && !MeasureWorkflow.readyForFactory(record))) return showToast("請先收齊仍需處理的服裝或關閉其申請。");
    let deliveryDate;
    if (stage === 1) {
      deliveryDate = await requestFactoryDeliveryDate(`售後 ${record.id} · ${record.employee_name}`);
      if (!deliveryDate) return;
    } else if (!confirm(`確認${MeasureWorkflow.after[stage + 1]}？`)) return;
    advanceAfterSale(record, MeasureWorkflow.after[stage + 1], deliveryDate);
  }
  saveStore(store);
  document.getElementById("after-sale-detail-dialog").close();
  renderAfterSales();
  openAfterSaleDetail(id);
});
document.getElementById("export-after-sales").addEventListener("click", () => {
  if (!hasPermission("after_sales_export")) return;
  renderAfterSales();
  if (!filteredAfterSales.length) return showToast("當前篩選沒有可導出的售後明細。");
  const rows = [["售後編號", "訂單", "員工編號", "姓名", "性別", "單位", "提交時間", "服裝", "申請數量", "簽收數量", "修改要求", "申請備註", "進度", "簽收人", "簽收時間", "簽收備註", "服裝狀態", "關閉原因", "關閉操作人", "待送廠數量"]];
  filteredAfterSales.forEach(record => (record.items || []).forEach(item => rows.push([record.id, record.order_id, record.employee_id, record.employee_name, record.employee_gender, record.employee_unit, record.created_at, item.garment_name, item.quantity, MeasureWorkflow.receivedQuantity(record, item) ?? MeasureWorkflow.receivedLabel(record, item), item.demand, record.remark, record.status, record.receipt?.operator, record.receipt?.received_at, record.receipt?.remark, item.closed ? "已關閉" : "處理中", item.closed?.reason, item.closed?.operator, item.closed ? 0 : MeasureWorkflow.receivedQuantity(record, item) ?? "未記錄"])));
  const safeCell = value => csvEscape(/^[=+@\-\t\r]/.test(String(value || "")) ? "'" + value : value);
  downloadCsvBlob(new Blob(["\ufeff" + rows.map(row => row.map(safeCell).join(",")).join("\r\n")], {type: "text/csv;charset=utf-8"}), "售後明細.csv");
});
window.addEventListener("storage", event => {
  if (!currentUser) return;
  if (event.key === adminSessionKey || event.key === null) {
    location.reload();
    return;
  }
  if (!isOwner() && event.key === OrderModel.key) {
    location.reload();
    return;
  }
  if (event.key !== adminStoreKey) return;
  if (!isOwner()) {
    const previous = JSON.parse(event.oldValue || "{}");
    const next = JSON.parse(event.newValue || "{}");
    if (["orders", "roles", "subaccounts"].some(key => JSON.stringify(previous[key]) !== JSON.stringify(next[key]))) {
      location.reload();
      return;
    }
  }
  renderAll();
});
