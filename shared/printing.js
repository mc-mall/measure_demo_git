// Local prototype. Each print attempt belongs to one garment, including retries.
window.MCPrint = (() => {
  const deviceKey = "mc-label-printers-v1";
  function devices() {
    return (
      JSON.parse(localStorage.getItem(deviceKey) || "null") ??
      ["01", "02"].map((n) => ({
        id: "DEMO-" + n,
        name: "便攜標籤打印機 " + n,
        enabled: true,
        bound: true,
        online: true,
      }))
    );
  }
  const available = (p) => p.bound && p.enabled && p.online;
  function makeTask(record, item, key, taskId, barcode, now, user, handoverId) {
    return {
      id: taskId,
      source_after_sale_id: record.id,
      source_after_sale_item_key: key,
      employee_id: record.employee_id,
      employee_name: record.employee_name,
      employee_gender: record.employee_gender,
      employee_unit: record.employee_unit,
      order_id: record.order_id,
      store_name: record.employee_unit || "门市",
      type: "普通改衣",
      status: "待分配",
      location: record.employee_unit || "门市",
      tailor_org: "",
      tailor_name: "",
      requires_fee: false,
      fee_amount: "",
      paid: false,
      created_by: user.username,
      created_at: now,
      updated_at: now,
      items: [
        {
          id: `${taskId}-01`,
          barcode,
          sku_id: item.garment_id,
          garment_name: item.garment_name,
          quantity: 1,
          alteration: item.demand,
          status: "待分配",
          location: record.employee_unit || "门市",
          completed: false,
          anomaly: false,
        },
      ],
      handovers: [
        {
          id: handoverId,
          type: record.source === "tailor" ? "現場收衣" : "门市收衣",
          from: record.employee_name,
          to: record.employee_unit || "门市",
          operator: user.username,
          operator_id: user.id,
          handover_at: now,
          location: record.employee_unit || "门市",
          expected_quantity: 1,
          actual_quantity: 1,
          barcodes: [barcode],
          remark: `由售后单 ${record.id} 签收明细拆分`,
        },
      ],
      anomalies: [],
      history: [
        { action: `由售后单 ${record.id} 拆分生成`, operator: user.username, operator_id: user.id, at: now },
      ],
    };
  }
  // A sale may predate the printer log, or have no alteration tasks yet.
  function salesFor(store, person) {
    const matches = (row) => row.order_id === person.order_id && row.employee_id === person.employee_id;
    const bySale = new Map();
    for (const task of store.alterationTasks || []) {
      const id = task.source_after_sale_id;
      if (!id || !matches(task)) continue;
      if (!bySale.has(id)) bySale.set(id, []);
      bySale.get(id).push(task);
    }
    return (store.afterSales || [])
      .filter(matches)
      .sort((a, b) =>
        String(b.created_at || "").localeCompare(String(a.created_at || ""), "en", { numeric: true }),
      )
      .map((record) => ({ record, tasks: bySale.get(record.id) || [] }));
  }
  function piecePosition(task, record, item = task.items[0]) {
    const product = record?.items?.find((g) => g.garment_id === item.sku_id);
    const unit = item.unit || Number(task.source_after_sale_item_key?.split("-").pop()) || 1;
    return { unit, total: item.total || product?.quantity || 1 };
  }
  function printable(task) {
    return task.items?.length === 1 && !!String(task.items[0]?.barcode || "").trim();
  }
  function reprint(store, person, ref, printerId, user) {
    const sale = salesFor(store, person).find((s) => s.record.id === ref.saleId);
    const task = sale?.tasks.find((t) => t.id === ref.taskId);
    if (!task || !printable(task) || task.items[0].barcode !== ref.barcode)
      throw Error("原改衣任務或條碼已變動，請重新查詢售後單。");
    if (!devices().some((device) => device.id === printerId && available(device)))
      throw Error("打印機不可用，請重新選擇。");
    send([task], printerId, user);
    return task;
  }
  function send(tasks, printerId, user) {
    const printer = devices().find((p) => p.id === printerId);
    const ok = !!printer && available(printer);
    for (const task of tasks) {
      (task.printAttempts ||= []).push({
        printerId,
        operator: user?.username || task.created_by,
        operator_id: user?.id,
        printerName: printer?.name,
        barcode: task.items[0].barcode,
        at: new Date().toISOString(),
        status: ok ? "simulated" : "pending",
      });
    }
    return ok;
  }
  function create(store, employee, selected, remark, user, printerId) {
    const { employee_id, order_id } = employee;
    const person = store.employees.find((e) => e.order_id === order_id && e.employee_id === employee_id);
    const items =
      person && MeasureWorkflow.validateAfterSaleItems(MeasureWorkflow.afterSaleGarments(store, person), selected);
    if (!items) throw Error("員工或可售後數量已變動，請重新開啟。");
    const stamp = Date.now() + String(crypto.getRandomValues(new Uint32Array(1))[0] % 100000).padStart(5, "0");
    const now = new Date().toLocaleString("zh-CN", { hour12: false }).replaceAll("/", "-");
    const actor = { operator: user.username, operator_id: user.id };
    const receipt = {
      ...actor,
      received_at: now,
      remark: "師傅現場收衣",
      items: items.map(({ garment_id, garment_name, quantity }) => ({ garment_id, garment_name, quantity })),
    };
    const status = "門市收貨";
    const record = {
      id: "AS" + stamp,
      source: "tailor",
      employee_id,
      order_id,
      employee_name: person.name,
      employee_gender: person.gender,
      employee_unit: person.unit_name,
      items,
      remark,
      status,
      created_at: now,
      updated_at: now,
      receipt,
      receipts: [receipt],
      status_history: [{ ...actor, status, action: "師傅現場建單並簽收", changed_at: now }],
    };
    const tasks = [];
    items.forEach((item, i) => {
      const pieces = selected[i].pieces;
      if (
        !pieces ||
        pieces.length !== item.quantity ||
        pieces.some((rows) => !rows.length || rows.some((r) => !r.part.trim() || !r.value.trim()))
      )
        throw Error("請填妥每件服裝的修改要求。");
      pieces.forEach((rows, index) => {
        const code = stamp + String(tasks.length + 1).padStart(4, "0");
        const task = makeTask(
          record,
          item,
          item.garment_id + "-" + i + "-" + (index + 1),
          "ALT" + code,
          code,
          now,
          user,
          "HOV" + code,
        );
        Object.assign(task.items[0], {
          changes: rows,
          alteration: describe(rows),
          unit: index + 1,
          total: item.quantity,
        });
        tasks.push(task);
      });
    });
    record.alteration_tasks_generated_at = now;
    record.status_history.push({
      ...actor,
      status,
      action: "生成 " + tasks.length + " 個改衣任務",
      changed_at: now,
    });
    (store.afterSales ||= []).unshift(record);
    (store.alterationTasks ||= []).unshift(...tasks);
    send(tasks, printerId, user);
    return { record, tasks };
  }
  function describe(rows) {
    return rows.map((r) => r.part + " " + r.value).join("；");
  }
  function label(task, item, record) {
    const card = document.createElement("article");
    card.className = "mc-ticket";
    const line = (tag, str) => {
      const node = document.createElement(tag);
      node.textContent = str;
      card.append(node);
      return node;
    };
    const { unit, total } = piecePosition(task, record, item);
    line("strong", item.garment_name + " (" + unit + "/" + total + ")");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    JsBarcode(svg, item.barcode, {
      format: "CODE128",
      displayValue: false,
      height: 54,
      margin: 0,
      marginLeft: 24,
      marginRight: 24,
    });
    card.append(svg);
    line("div", item.barcode);
    line("b", "員工：" + task.employee_id + " " + task.employee_name);
    const rows = item.changes || [{ part: item.alteration, value: "" }];
    line("div", "本次修改").append(
      Object.assign(document.createElement("span"), { textContent: "共 " + rows.length + " 項" }),
    );
    rows.forEach((r) =>
      line("section", r.part).append(Object.assign(document.createElement("span"), { textContent: r.value })),
    );
    line("div", "申請第 " + unit + " 件");
    line("footer", record ? "售後單：" + record.id : "任務：" + task.id);
    if (record) line("footer", "產品：" + record.items.map((g) => g.garment_name + " ×" + g.quantity).join("、"));
    return card;
  }
  return {
    deviceKey,
    devices,
    available,
    makeTask,
    create,
    send,
    label,
    describe,
    salesFor,
    piecePosition,
    printable,
    reprint,
  };
})();
