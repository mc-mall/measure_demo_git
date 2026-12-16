// A contract can constrain several item totals. It never creates a garment.
const OrderGarments = (() => {
  function items(order, gender) {
    return (order.garments || []).filter(item => item.gender === gender);
  }

  function limits(order, gender) {
    const names = new Map(items(order, gender).map(item => [item.id, item.name]));
    return (order.quantity_rules || []).filter(rule => rule.gender === gender).map(rule => {
      const label = rule.garment_ids.map(id => names.get(id)).join(" + ");
      return { ...rule, text: `${label}，合計${rule.operator === "eq" ? "剛好" : "不多於"} ${rule.quantity} 件` };
    });
  }

  function validate(order, gender, quantities) {
    const allowed = new Map(items(order, gender).map(item => [item.id, item]));
    for (const [id, quantity] of quantities) {
      const item = allowed.get(id);
      if (!item) return "服裝不適用，請重新選擇。";
      if (!Number.isSafeInteger(quantity) || quantity < 1) return item.name + "的數量必須為正整數。";
      if (item.quantity_editable === false && quantity !== Number(item.default_quantity || 1))
        return item.name + "的數量固定為 " + (item.default_quantity || 1) + " 件。";
    }
    for (const rule of limits(order, gender)) {
      const total = rule.garment_ids.reduce((sum, id) => sum + (quantities.get(id) || 0), 0);
      if (rule.operator === "eq" ? total !== Number(rule.quantity) : total > rule.quantity)
        return rule.text + "，目前已選 " + total + " 件。";
    }
    return quantities.size ? "" : "請至少選擇一件服裝。";
  }
  return { items, limits, validate };
})();
if (typeof module !== "undefined") module.exports = OrderGarments;
