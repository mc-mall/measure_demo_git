(() => {
  const $ = (id) => document.getElementById(id),
    P = MCPrint,
    e = escapeHtml;
  const dialog = $("sale-dialog"),
    body = $("sale-body"),
    printer = $("sale-printer"),
    submit = $("sale-submit"),
    error = $("sale-error"),
    login = $("login-printer");
  let device = "",
    user,
    employee,
    mode,
    busy = false;
  function fitKeyboard() {
    if (!dialog.open || !window.visualViewport) return;
    const { height, offsetTop } = window.visualViewport;
    dialog.style.top = offsetTop + "px";
    dialog.style.bottom = Math.max(0, innerHeight - offsetTop - height) + "px";
    $("sale-form").style.maxHeight = Math.max(200, height - 40) + "px";
    if (body.contains(document.activeElement)) document.activeElement.scrollIntoView({ block: "nearest" });
  }
  window.visualViewport?.addEventListener("resize", fitKeyboard);
  window.visualViewport?.addEventListener("scroll", fitKeyboard);
  function options(select, id) {
    const devices = P.devices().filter(P.available);
    select.replaceChildren(
      new Option(devices.length ? "選擇打印機" : "暫無可用打印機", ""),
      ...devices.map((p) => new Option(p.name, p.id)),
    );
    select.value = devices.some((p) => p.id === id) ? id : "";
    if (select === printer && mode === "create") select.add(new Option("先建單，稍後打印", "__later"));
  }
  function updateMenu() {
    const current = P.devices().find((p) => p.id === device);
    $("printer-menu").textContent = current
      ? P.available(current)
        ? current.name
        : "打印機不可用"
      : "選擇打印機";
  }
  options(login, "");
  window.addEventListener("storage", (ev) => {
    if (ev.key !== P.deviceKey) return;
    options(login, login.value);
    options(printer, printer.value);
    updateMenu();
    if (dialog.open && mode === "create" && body.querySelector(".sale-product")) updateTotal();
    if (dialog.open && !printer.value) error.textContent = "請重新選擇可用打印機。";
  });
  $("login-form").addEventListener("submit", (ev) => {
    const username = ev.target.elements.username.value.trim();
    user = { username, id: loadAdminStore()?.tailors?.find((t) => t.username === username)?.id || username };
    device = login.value;
    updateMenu();
  });
  function open(kind, title, subtitle, action) {
    mode = kind;
    $("sale-title").textContent = title;
    $("sale-person").textContent = subtitle;
    error.textContent = "";
    submit.textContent = action;
    body.replaceChildren();
    options(printer, device);
    if (!dialog.open) dialog.showModal();
    fitKeyboard();
  }
  $("sale-close").onclick = () => dialog.close();
  dialog.oncancel = (ev) => {
    if (busy) ev.preventDefault();
  };
  function partsFor(name) {
    if (/連衣裙|連身裙|洋裝/.test(name)) return ["肩寬", "胸圍", "腰圍", "臀圍", "袖長", "袖肥", "裙長", "裙擺"];
    if (/褲|裤/.test(name)) return ["腰圍", "臀圍", "褲長", "大腿圍", "小腿圍", "腳口", "總浪", "中檔"];
    if (/裙/.test(name)) return ["腰圍", "臀圍", "裙長", "裙擺", "開衩"];
    if (/外套|西裝|西装|大衣|西服/.test(name))
      return ["肩寬", "胸圍", "中腰", "臀圍", "袖長", "袖肥", "衣長", "後中長"];
    return ["領圍", "胸圍", "腰圍", "袖長", "袖肥", "肩寬", "衣長", "擺圍"];
  }

  function amountButtons(sign, limit) {
    const amounts = [1, 2, 3, 4].map((n) => sign + n + " cm");
    return [...amounts, limit]
      .map((value) => `<button type="button" data-amount="${value}" aria-pressed="false">${value}</button>`)
      .join("");
  }

  function piece(name) {
    const parts = partsFor(name)
      .map((part) => `<button type="button" data-part="${part}" aria-pressed="false">${part}</button>`)
      .join("");
    return `<div class="piece">
      <details class="quick-picker" open>
        <summary><strong class="piece-title"></strong><span class="picker-toggle"></span></summary>
        <div class="quick-columns">
          <section class="part-panel" aria-label="選擇修改部位">
            <h4>1 · 選擇修改部位</h4>
            <div class="part-buttons">${parts}<button type="button" data-op="other">其他</button></div>
          </section>
          <section class="amount-panel" aria-label="選擇調整方式">
            <h4>2 · 選擇調整方式 <span class="active-part" aria-live="polite">請先選部位</span></h4>
            <fieldset disabled>
              <div class="decrease">${amountButtons("-", "盡小")}</div>
              <div class="increase">${amountButtons("+", "盡大")}</div>
            </fieldset>
          </section>
        </div>
      </details>
      <div class="change-list" aria-live="polite"></div>
    </div>`;
  }

  function selectedRow(piece, part) {
    return [...piece.querySelectorAll(".change-row")].find((row) => row.dataset.key === part);
  }

  function highlight(piece, part) {
    piece.dataset.current = part;
    piece.querySelector(".active-part").textContent = part || "請先選部位";
    piece.querySelector(".amount-panel fieldset").disabled = !part;
    const current = part && selectedRow(piece, part)?.querySelector(".change-value").value;
    for (const button of piece.querySelectorAll("[data-part]"))
      button.setAttribute("aria-pressed", button.dataset.part === part);
    for (const button of piece.querySelectorAll("[data-amount]"))
      button.setAttribute("aria-pressed", button.dataset.amount === current);
  }

  function applyChange(piece, part, amount) {
    const list = piece.querySelector(".change-list");
    let row = part && selectedRow(piece, part);
    if (!row) {
      row = document.createElement("div");
      row.className = "change-row";
      row.dataset.key = part;
      row.innerHTML = `<input class="change-part" aria-label="修改部位" placeholder="修改部位" maxlength="25" required>
        <input class="change-value" aria-label="修改量或要求" placeholder="文字要求，如換拉鏈" maxlength="80" required>
        <button type="button" data-op="remove" aria-label="移除修改項">×</button>`;
      list.append(row);
    }
    const [partInput, valueInput] = row.querySelectorAll("input");
    partInput.value = part;
    partInput.readOnly = Boolean(part);
    valueInput.readOnly = Boolean(part);
    if (amount) valueInput.value = amount;
    highlight(piece, part);
    if (!part) partInput.focus();
    row.scrollIntoView({ block: "nearest" });
  }
  printer.onchange = () => {
    error.textContent = "";
    if (mode === "create" && body.querySelector(".sale-product")) updateTotal();
  };
  function sync(card) {
    const checked = card.querySelector(".choose").checked;
    const fields = card.querySelector(".garment-fields"),
      qty = card.querySelector(".quantity"),
      split = card.querySelector(".split");
    fields.hidden = fields.disabled = !checked;
    qty.disabled = !checked;
    split.parentElement.hidden = !(qty.valueAsNumber > 1);
    card.querySelector('[data-op="minus"]').disabled = !checked || qty.valueAsNumber <= 1;
    card.querySelector('[data-op="plus"]').disabled = !checked || qty.valueAsNumber >= Number(qty.max);
    const count = split.checked && qty.valueAsNumber > 1 && qty.validity.valid ? qty.valueAsNumber : 1;
    const pieces = card.querySelector(".pieces");
    while (pieces.children.length < count) pieces.append(pieces.firstElementChild.cloneNode(true));
    [...pieces.children].forEach((node, i) => {
      node.hidden = i >= count;
      node.querySelectorAll("input").forEach((input) => (input.disabled = node.hidden));
      const title = card.querySelector(".choose").parentElement.textContent.trim();
      node.querySelector(".piece-title").textContent = count > 1 ? title + " · 第 " + (i + 1) + " 件" : "本次修改";
      node.querySelector(".quick-picker").open = true;
    });
    updateTotal();
  }
  function updateTotal() {
    const total = [...body.querySelectorAll(".quantity:enabled")].reduce((n, q) => n + (q.valueAsNumber || 0), 0);
    submit.textContent = total ? "確認創建並打印 " + total + " 張" : "確認創建並打印";
    if (printer.value === "__later") submit.textContent = "確認創建 · 待打印";
    submit.disabled = !total;
  }
  function currentEmployee(store) {
    return store.employees.find(
      (p) => p.employee_id === state.employee.employee_id && p.order_id === state.employee.order_id,
    );
  }
  function employeeTitle(person) {
    return [person.name, person.employee_id, person.unit_name, person.order_id].filter(Boolean).join(" · ");
  }
  $("open-sale").onclick = () => {
    const store = loadAdminStore();
    employee = currentEmployee(store);
    if (!employee) return showToast("找不到員工，請重新選擇。");
    const products = MeasureWorkflow.afterSaleGarments(store, employee);
    open("create", "創建售後單", employeeTitle(employee), "確認創建並打印");
    submit.disabled = true;
    if (!products.length) {
      body.textContent = "沒有可售後的服裝。請在管理後台核對訂單的售後產品、員工所選服裝及剩餘次數。";
      return;
    }
    body.innerHTML = `<p>勾選實收服裝後，可連續選擇多個部位。提交即簽收。</p>
   ${products
     .map(
       (g) => `<div class="sale-product" data-id="${e(g.id)}">
   <div class="sale-row"><label><input class="choose" type="checkbox"> ${e(g.name)}</label>
   <div class="sale-quantity"><span>最多 ${g.quantity} 件</span>
     <button type="button" data-op="minus" aria-label="減少${e(g.name)}件數">−</button>
     <input class="quantity" aria-label="${e(g.name)}實收數量" type="number" inputmode="numeric" min="1" max="${g.quantity}" value="1" required>
     <button type="button" data-op="plus" aria-label="增加${e(g.name)}件數">＋</button>
   </div></div>
   <fieldset class="garment-fields"><label><input type="checkbox" class="split"> 分件設定</label><div class="pieces">${piece(g.name)}</div></fieldset></div>`,
     )
     .join("")}
   <label class="field"><span>備註（選填）</span><input id="sale-note" maxlength="240"></label>`;
    body.querySelectorAll(".sale-product").forEach(sync);
  };
  body.oninput = (ev) => {
    error.textContent = "";
    if (ev.target.matches(".quantity,.choose,.split")) sync(ev.target.closest(".sale-product"));
    if (ev.target.matches(".choose:checked")) {
      ev.target.closest(".sale-product").scrollIntoView({ block: "nearest" });
    }
  };
  function validateChanges() {
    for (const piece of body.querySelectorAll(".garment-fields:not([hidden]) .piece:not([hidden])")) {
      for (const input of piece.querySelectorAll(".change-value:not([readonly])")) {
        if (/^[+−-]?\s*[0-9.]+\s*(cm|厘米|公分)?$/i.test(input.value.trim())) {
          input.focus();
          error.textContent = "請從調整方式選擇數值，其他項目請填寫文字要求。";
          return false;
        }
      }
      const part = piece.dataset.current;
      if (piece.querySelector(".change-row") && (!part || selectedRow(piece, part))) continue;
      piece.querySelector("details").open = true;
      const target = part ? piece.querySelector("[data-amount]") : piece.querySelector("[data-part]");
      target.focus({ preventScroll: true });
      piece.querySelector(".quick-columns").scrollIntoView({ block: "nearest" });
      const name = piece.closest(".sale-product").querySelector(".choose").parentElement.textContent.trim();
      error.textContent = part
        ? name + " · 請選擇「" + part + "」的調整方式，或再點一次部位取消。"
        : name + " · 請選擇修改部位和調整方式。";
      return false;
    }
    return true;
  }
  function selection() {
    return [...body.querySelectorAll(".choose:checked")].map((check) => {
      const card = check.closest(".sale-product"),
        quantity = card.querySelector(".quantity").valueAsNumber;
      const rows = [...card.querySelectorAll(".piece:not([hidden])")].map((node) =>
        [...node.querySelectorAll(".change-row")].map((row) => {
          const [part, value] = [...row.querySelectorAll("input")].map((input) => input.value.trim());
          return { part, value };
        }),
      );
      if (
        !Number.isSafeInteger(quantity) ||
        quantity < 1 ||
        quantity > Number(card.querySelector(".quantity").max)
      )
        throw Error("請核對實收數量。");
      const pieces = rows.length === 1 ? Array(quantity).fill(rows[0]) : rows;
      return {
        garment_id: card.dataset.id,
        quantity,
        pieces,
        demand: rows.map((r, i) => (rows.length > 1 ? "第 " + (i + 1) + " 件：" : "") + P.describe(r)).join("；"),
      };
    });
  }
  function printStatus(task) {
    const last = task.printAttempts?.at(-1);
    if (!last) return "已有條碼";
    return last.status === "pending" ? "待打印" : "已模擬打印 · " + last.printerName;
  }
  function labelRow(task, record, showEmployee = false) {
    const item = task.items[0];
    const row = document.createElement("div");
    row.className = "sale-label";
    const { unit, total } = P.piecePosition(task, record);
    const pending = task.printAttempts?.at(-1)?.status === "pending";
    row.innerHTML = `<div class="sale-row">
        <div class="label-info"><strong>${showEmployee ? e(task.employee_name) + " · " : ""}${e(item.garment_name)}（${e(unit)}/${e(total)}）</strong>
          <span>${e(item.alteration)}</span>
          <small role="status">${e(printStatus(task))}</small>
        </div>
        <button type="button" data-retry="${e(task.id)}">${pending ? "打印貼紙" : "補打貼紙"}</button>
      </div>`;
    const button = row.querySelector("[data-retry]");
    button.onclick = () =>
      run({
        button,
        person: { employee_id: record.employee_id, order_id: record.order_id },
        saleId: record.id,
        taskId: task.id,
        barcode: item.barcode,
      });
    return row;
  }

  function saleCard({ record, tasks }, expanded, query) {
    const card = document.createElement("details");
    card.className = "sale-product sale-record";
    card.open = expanded;
    const source = { tailor: "師傅代建", employee: "員工提交", admin: "門市代建" }[record.source];
    const items = record.items || [];
    const status =
      record.status === "門市收貨" && MeasureWorkflow.readyForFactory(record) ? "已簽收" : record.status;
    const labels = tasks.filter(P.printable);
    const matched = labels.filter((task) => String(task.items[0].barcode).toLowerCase() === query);
    card.innerHTML = `<summary>
        <span><strong>${e(record.id)}</strong><small>${e([record.created_at, source].filter(Boolean).join(" · "))}</small></span>
        <span class="sale-stage">${e(status || "未記錄")}</span>
      </summary>
      <div class="sale-lines">${items
        .map(
          (item) =>
            `<div><strong>${e(item.garment_name)} × ${e(item.quantity)}</strong>
        <span>${e(item.demand)}</span>
        <small>${item.closed ? "已關閉" : MeasureWorkflow.receivedQuantity(record, item) ? "已收 " + e(MeasureWorkflow.receivedLabel(record, item)) : e(MeasureWorkflow.receivedLabel(record, item))}</small></div>`,
        )
        .join("")}</div>
      ${record.remark ? `<p>備註 · ${e(record.remark)}</p>` : ""}
      <h3>${matched.length ? "符合條碼的貼紙" : "改衣貼紙"} · ${matched.length || labels.length} 張</h3>`;
    if (!labels.length) {
      const hint = document.createElement("p");
      hint.textContent = tasks.length ? "未找到原條碼，暫時無法補打。" : "尚未生成改衣任務，暫無可補打的貼紙。";
      card.append(hint);
    }
    for (const task of matched.length ? matched : labels) card.append(labelRow(task, record));
    return card;
  }

  $("employee-sales").onclick = () => {
    const store = loadAdminStore();
    const person = currentEmployee(store);
    if (!person) return showToast("找不到員工，請重新選擇。");
    const sales = P.salesFor(store, person);
    open("history", "售後單查詢", employeeTitle(person), "完成");
    submit.disabled = false;
    if (!sales.length) {
      body.textContent = "此員工在目前訂單中尚無售後單。";
      return;
    }
    body.innerHTML = `<div class="sale-lookup"><input type="search" aria-label="搜尋售後單" placeholder="搜尋售後單號、服裝或條碼">
      <span role="status"></span></div><div class="sale-results"></div>`;
    const search = body.querySelector("input");
    const results = body.querySelector(".sale-results");
    const count = body.querySelector(".sale-lookup span");
    function filter() {
      const query = search.value.trim().toLowerCase();
      const matches = sales.filter(({ record, tasks }) =>
        [
          record.id,
          ...(record.items || []).map((item) => item.garment_name),
          ...tasks.map((task) => task.items?.[0]?.barcode),
        ].some((value) => value && String(value).toLowerCase().includes(query)),
      );
      count.textContent = "共 " + matches.length + " 單";
      results.replaceChildren(...matches.map((sale, i) => saleCard(sale, i === 0, query)));
      if (!matches.length) results.textContent = "未找到相符的售後單。";
    }
    search.oninput = filter;
    search.onkeydown = (ev) => {
      if (ev.key === "Enter") ev.preventDefault();
    };
    filter();
  };

  function history(saleId) {
    const store = loadAdminStore();
    const tasks = (store.alterationTasks || []).filter(
      (t) =>
        P.printable(t) &&
        (saleId
          ? t.source_after_sale_id === saleId
          : t.printAttempts?.some((attempt) => (attempt.operator || t.created_by) === user.username)),
    );
    open(
      "history",
      saleId ? "已簽收 · " + tasks.length + " 個改衣任務" : "打印機與標籤",
      saleId || "本賬號最近 30 張標籤及所有待打印項目",
      "完成",
    );
    submit.disabled = false;
    tasks.forEach((task, i) => {
      if (!saleId && i >= 30 && task.printAttempts.at(-1).status !== "pending") return;
      const record = store.afterSales.find(
        (r) =>
          r.id === task.source_after_sale_id && r.employee_id === task.employee_id && r.order_id === task.order_id,
      );
      if (!record) return;
      const row = labelRow(task, record, true);
      row.classList.add("sale-product");
      body.append(row);
    });
    if (!body.childElementCount) body.textContent = "暫無打印記錄。";
  }
  $("printer-menu").onclick = () => history();
  body.onclick = (ev) => {
    const button = ev.target.closest("button");
    if (!button || busy) return;
    const { op, part, amount } = button.dataset;
    const piece = button.closest(".piece");
    if (button.dataset.retry) return;
    error.textContent = "";
    if (op === "minus" || op === "plus") {
      const card = button.closest(".sale-product");
      const qty = card.querySelector(".quantity");
      if (op === "minus") qty.stepDown();
      else qty.stepUp();
      sync(card);
    } else if (part) {
      highlight(piece, piece.dataset.current === part && !selectedRow(piece, part) ? "" : part);
    } else if (amount) {
      applyChange(piece, piece.dataset.current, amount);
    } else if (op === "other") {
      applyChange(piece, "", "");
    } else if (op === "remove") {
      const row = button.closest(".change-row");
      const focus = piece.querySelector("[data-part][aria-pressed=true]") || piece.querySelector("[data-part]");
      row.remove();
      if (row.dataset.key === piece.dataset.current) highlight(piece, "");
      if (!piece.querySelector(".change-row")) piece.querySelector("details").open = true;
      (piece.querySelector("details").open ? focus : piece.querySelector("summary")).focus();
    }
  };
  $("sale-form").onsubmit = (ev) => {
    ev.preventDefault();
    if (mode === "history") {
      device = printer.value;
      updateMenu();
      dialog.close();
      return;
    }
    if (validateChanges()) run();
  };
  async function run(retry) {
    if (busy) return;
    error.textContent = "";
    const target = printer.value === "__later" ? "" : printer.value;
    if (!printer.value) {
      error.textContent = "請先選擇可用打印機。";
      printer.focus();
      return;
    }
    busy = true;
    submit.disabled = true;
    $("sale-close").disabled = true;
    let saved = false;
    try {
      const selected = retry ? null : selection();
      const result = await MeasureWorkflow.withAfterSaleLock(() => {
        const store = loadAdminStore();
        const changed = retry
          ? P.reprint(store, retry.person, retry, target, user)
          : P.create(store, employee, selected, $("sale-note").value.trim(), user, target).record;
        saveAdminStore(store);
        return changed;
      });
      saved = true;
      if (target) device = target;
      updateMenu();
      if (retry) {
        const row = retry.button.closest(".sale-label");
        row.querySelector('[role="status"]').textContent =
          retry.button.textContent + "成功 · " + printStatus(result);
        retry.button.textContent = "補打貼紙";
      } else {
        history(result.id);
      }
    } catch (err) {
      if (saved) {
        mode = "history";
        submit.textContent = "完成";
        body.textContent = "已保存，請從打印機查看記錄。";
      }
      error.textContent = err.message;
    } finally {
      busy = false;
      submit.disabled = false;
      $("sale-close").disabled = false;
    }
  }
})();
