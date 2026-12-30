// The directory owns company identities and memberships. Historic H5 records use
// the order number and employee number, so only join unambiguous numbers.
const EmployeeOrders = (() => {
  function resolve(db, store, clientId, no) {
    const client = db.clients.find(c => c.id === clientId && c.active);
    if (!client || !no) return null;
    const people = db.staff.filter(p => p.client === clientId && p.no === no);
    if (people.length > 1) return null;
    const person = people[0];
    const numbers = new Map();
    for (const order of store.orders) {
      numbers.set(order.order_id, numbers.has(order.order_id) ? null : order);
    }
    const links = [];
    let identity = person;
    for (const order of numbers.values()) {
      if (!order?.order_id || order.client_id !== clientId) continue;
      const archive = db.orders.find(o => o.recordId && o.recordId === order.id);
      if (archive && (archive.client !== clientId || archive.state === '草稿')) continue;
      const member = person && archive?.people.find(m => m.person === person.id);
      const rows = (store.employees || []).filter(r => r.order_id === order.order_id && r.employee_id === no);
      if (rows.length > 1) continue;
      const row = rows[0];
      // A materialized H5 row must not restore a withdrawn archive membership.
      if (row?.person_id && row.person_id !== person?.id) continue;
      if (row?.member_id && row.member_id !== member?.id) continue;
      if (!member && !row) continue;
      if (row && identity && (row.name !== identity.name || row.gender !== identity.gender) && !row.member_id) return null;
      identity ||= { no, name: row.name, gender: row.gender, unit: row.unit_name, phone: row.phone };
      const employee = row || {
        id: member.id, person_id: person.id, member_id: member.id,
        order_id: order.order_id, employee_id: no, name: member.name,
        gender: person.gender, unit_name: member.unit, verification_status: 'unverified',
      };
      links.push({ order, archive, member, employee, key: JSON.stringify([order.id, order.order_id, member?.id, employee.id]) });
    }
    if (!identity) return null;
    return { client, person: identity, links };
  }

  function summary(link, store, workflow) {
    const { employee, member, archive } = link;
    const signature = employee.verification_status === 'verified' && employee.signature_confirmation;
    const progressRow = member?.stage ? { ...employee, verification_status: 'verified' } : employee;
    const stage = Math.max(member?.stage || 0, workflow.progress(store, progressRow));
    const closed = archive?.state === '已完成' || stage >= 6;
    const confirmed = !!signature || !!member?.stage;
    return {
      stage, closed, confirmed, signature,
      appointment: member?.appointment?.replace('T', ' '),
      delivery: employee.estimated_delivery_date || member?.production?.date,
    };
  }

  function afterSaleEmployee({ employee, member }) {
    if (employee.signature_confirmation || !member?.stage) return employee;
    const selectedSkuList = member.lines.map(line => ({
      skuId: line.source, skuName: line.name, quantity: line.qty,
    }));
    return { ...employee, signature_confirmation: { selectedSkuList } };
  }

  function afterSales(account, store, orderId) {
    if (!account) return [];
    const orders = new Map(account.links.map(({ order }) => [order.order_id, order.company_name]));
    return (store.afterSales || [])
      .filter(record => record.employee_id === account.person.no && orders.has(record.order_id) &&
        (!orderId || record.order_id === orderId))
      .map(record => ({ ...record, orderName: orders.get(record.order_id) }))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  }

  return { resolve, summary, afterSaleEmployee, afterSales };
})();
if (typeof module !== 'undefined') module.exports = EmployeeOrders;
