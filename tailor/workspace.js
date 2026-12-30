// Read-only views of the employee and the saved version. Never use the live form as a preview.
const TailorDesk = (() => {
  const paths = {
    rail: "M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2ZM9 3v18m7-12-3 3 3 3",
    order: "M3 21V7l9-5 9 5v14M7 21V10h10v11M7 7h10",
    search: "M17 10a7 7 0 11-14 0 7 7 0 0114 0Zm-2 5 6 6",
    next: "M5 12h14m-6-6 6 6-6 6",
    down: "m6 9 6 6 6-6",
    chart: "M3 20h18M6 17V9m6 8V3m6 14V6",
    user: "M16 8a4 4 0 11-8 0 4 4 0 018 0ZM5 20a7 7 0 0114 0",
    history: "M3 4v6h6M3 10a9 9 0 119 11 9 9 0 01-8-5m8-9v5l4 2",
    pin: "M8 3h8l-1 8 4 3v1H5v-1l4-3-1-8Zm4 12v6",
    edit: "M3 21h18M4 16l12-12a2 2 0 013 0l1 1a2 2 0 010 3L8 20H4v-4Zm10-9 4 4",
    copy: "M9 9h11v12H9zM5 15H3V3h11v2",
    plus: "M12 4v16M4 12h16",
    note: "M5 3h12l3 3v15H5zM9 8h6m-6 4h7m-7 4h4",
    info: "M21 12a9 9 0 11-18 0 9 9 0 0118 0Zm-9-1v5m0-9v.5",
    check: "m5 12 5 5L19 7",
    right: "m9 5 7 7-7 7",
  };
  const icon = (name) =>
    `<svg aria-hidden="true" class="desk-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="${paths[name]}"/></svg>`;

  function profile(person) {
    const e = escapeHtml;
    const size = (title, value, unit) => `<div class="person-fact"><small>${title}</small>
      <strong>${e(value || "—")}</strong> ${value ? unit : ""}</div>`;
    return `<div class="person-identity">
      <span class="person-avatar" aria-hidden="true">${e(Array.from(person.customer_name || person.employee_id)[0])}</span>
      <div class="person-label"><div class="person-name"><h2>${e(person.customer_name || "未填寫姓名")}</h2></div>
        <span>員工編號 ${e(person.employee_id)}　·　${e(person.gender)}</span></div></div>
      <button type="button" class="person-fact" data-edit-profile="department" aria-label="修改部門，${e(person.department)}">
        <small>部門</small><strong>${e(person.department)} ${icon("right")}</strong></button>
      ${size("身高", person.height_cm, "cm")}${size("體重", person.weight_kg, "kg")}
      <button type="button" class="person-edit" data-edit-profile="size" aria-label="編輯身高體重">編輯</button>`;
  }

  function version({ record, version }, latest) {
    const date = (record.created_at || record.measured_at || "—").slice(0, 10).replaceAll("-", "/");
    return `<b>V${version}</b><span class="version-date">${latest ? "<em>最新</em>" : ""}${escapeHtml(date)}</span>
      <span class="version-author">${escapeHtml(record.tailor_name || "未記錄")}</span>`;
  }

  function sections(record, groups) {
    const products = record.product_measurements || [];
    const result = products.map((product) => ({
      name: product.product_name,
      pattern: product.pattern_name,
      fields: (product.fields || []).map((field) => ({
        name: field.name,
        value: field.value,
        cm: field.type === "number",
        mode: field.mode,
      })),
    }));
    const covered = new Set(products.flatMap((p) => (p.fields || []).map((f) => p.product_id + "." + f.field_id)));
    const titles = {
      suit: "上衣",
      pants: "褲裝",
      shirt: "襯衫",
      skirt: "一步裙",
      dress: "連衣裙",
      other: "其他產品",
    };
    const values = record.measurements || {};
    for (const [key, definitions] of Object.entries(groups)) {
      const fields = [];
      for (const [id, name, type] of definitions) {
        if (covered.has(id) || !Object.hasOwn(values, id)) continue;
        covered.add(id);
        fields.push({ name, value: values[id], cm: type === "number" || type === "signed_number" });
      }
      if (fields.length) result.push({ name: titles[key] || key, fields });
    }
    const rest = Object.entries(values)
      .filter(([id]) => !covered.has(id))
      .map(([id, value]) => ({ name: record.measurement_labels?.[id] || id, value }));
    if (rest.length) result.push({ name: "其他量體資料", fields: rest });
    return result;
  }

  function preview(entry, groups, selectedProduct) {
    const root = document.getElementById("archive-preview");
    const e = escapeHtml;
    root.scrollTop = 0;
    if (!entry) {
      root.innerHTML = '<p class="desk-blank">錄入第一份檔案後，可在這裡查看量體明細。</p>';
      return;
    }
    const { record, version } = entry;
    const products = sections(record, groups);
    const stamp = (record.created_at || record.measured_at || "")
      .slice(0, 16)
      .replaceAll("-", "/")
      .replace("T", " ");
    const bodyNotes = Array.isArray(record.body_notes) ? record.body_notes.join("、") : record.body_notes;
    const notes = record.final_remark || [bodyNotes, record.remark].filter(Boolean).join(" · ");
    root.innerHTML = `<div class="version-summary"><b>V${version}</b><span>${e(stamp)}</span><span>裁縫師 ${e(record.tailor_name || "未記錄")}</span></div>
      <div class="version-products" role="group" aria-label="檔案產品">
       ${products.map((p, i) => `<button type="button" data-preview-product="${i}"><span>${e(p.name)}</span></button>`).join("")}
      </div>
      <div class="version-data"></div>
      <div class="version-note">${icon("note")}<b>整件備註</b><span>${e(notes || "未填寫整件備註")}</span></div>`;
    const list = root.querySelector(".version-products");
    const data = root.querySelector(".version-data");
    const buttons = [...list.querySelectorAll("button")];
    function select(i) {
      const product = products[i];
      buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(i === index)));
      if (buttons[i]) {
        const button = buttons[i];
        if (
          button.offsetLeft < list.scrollLeft ||
          button.offsetLeft + button.offsetWidth > list.scrollLeft + list.clientWidth
        )
          list.scrollLeft = button.offsetLeft - 4;
      }
      const size = product?.fields.find((field) => /^(尺碼|尺码|size)$/i.test(field.name))?.value;
      data.innerHTML = product
        ? `<div class="product-title"><h4>${e(product.name)}</h4><span>${product.pattern ? `版型　${e(product.pattern)}` : `尺碼　${e(size || "未設定尺碼")}`}</span></div>
        <dl>${product.fields
          .map(({ name, value, cm, mode }, index) => {
            const filled = value !== "" && value != null;
            const kind = mode === "body" ? "淨體" : mode === "adjustment" ? "成衣" : "";
            const label = kind && !name?.includes(kind) ? `${name}（${kind}）` : name;
            return `<div><dt>${index + 1}. ${e(label)}</dt><dd>${filled ? e(value) : "—"}${cm && filled ? " <small>cm</small>" : ""}</dd></div>`;
          })
          .join("")}</dl>`
        : "";
      if (!product?.fields.length) data.insertAdjacentHTML("beforeend", '<p class="desk-blank">暫無量體數值</p>');
    }
    buttons.forEach((button, i) => button.addEventListener("click", () => select(i)));
    select(
      Math.max(
        0,
        products.findIndex((p) => p.name === selectedProduct),
      ),
    );
  }

  return { icon, profile, version, preview, sections };
})();
