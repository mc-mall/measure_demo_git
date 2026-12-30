(() => {
  const dialog = document.querySelector("#printer-new"),
    form = dialog.querySelector("form"),
    rows = document.querySelector("#printer-rows");
  const P = MCPrint;
  function render() {
    rows.innerHTML = P.devices()
      .map(
        (p, i) => `<tr data-index="${i}"><td>${escapeHtml(p.name)}</td><td>${escapeHtml(p.id)}</td>
  <td>${p.bound ? "已綁定" : "未綁定"} · ${p.enabled ? "啟用" : "停用"} · ${p.online ? "在線" : "離線"}</td>
  <td><div class="row-actions"><button data-change="bound" class="secondary">${p.bound ? "解綁" : "綁定"}</button>
  <button data-change="enabled" class="secondary">${p.enabled ? "停用" : "啟用"}</button></div></td></tr>`,
      )
      .join("");
  }
  function save(list) {
    localStorage.setItem(P.deviceKey, JSON.stringify(list));
    render();
  }
  document.querySelector("#add-printer").onclick = () => {
    form.reset();
    form.querySelector("p").textContent = "";
    dialog.showModal();
  };
  form.querySelector("button").onclick = () => dialog.close();
  form.onsubmit = (event) => {
    event.preventDefault();
    if (!isOwner()) return;
    const list = P.devices(),
      id = form.elements.serial.value.trim().toUpperCase(),
      name = form.elements.title.value.trim();
    if (!id || !name || list.some((p) => p.id === id || p.name === name)) {
      form.querySelector("p").textContent = "請填寫不重複的設備名稱及編號。";
      return;
    }
    save([...list, { id, name, enabled: true, bound: true, online: true }]);
    dialog.close();
  };
  rows.onclick = (event) => {
    const key = event.target.dataset.change;
    if (!["bound", "enabled"].includes(key) || !isOwner()) return;
    const list = P.devices(),
      device = list[event.target.closest("tr").dataset.index];
    device[key] = !device[key];
    save(list);
  };
  window.addEventListener("storage", (event) => {
    if (event.key === P.deviceKey) render();
  });
  render();
})();
