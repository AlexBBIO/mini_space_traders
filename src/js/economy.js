// Credits: what things cost, what a delivery pays, and buying. The shop's buttons are in shop.js; upgrades cost nothing and are in upgrades.js.
const r5 = v => Math.round(v / 5) * 5;
const COST = { ship: n => r5(60 * 1.22 ** n), lic: n => r5(70 * 1.33 ** n) };
// Prices follow the buyer's queue. Each delivery makes the next unit cheaper.
const DISTRESS_PREMIUM = 2;
const RELAY_VALUE = 2; // planning estimate for helping an onward sale; a handoff earns no credits itself
function salePrice(p, g, orders, worldOrders = totalOrders(p)) {
  return (4 + orders) * (G.rush && G.rush.p === p && G.rush.g === g ? 2 : 1) + (worldOrders >= crit(p) ? DISTRESS_PREMIUM : 0);
}
function settleOrder(p, g) {
  const n = ordersOf(p, g), pay = salePrice(p, g, n);
  p.orders[g] = n - 1; G.credits += pay; G.earned += pay; G.delivered++; sfx('deliver', g);
  const f = G.floats.find(f => f.p === p && f.amt && f.t < .4);
  if (f) { f.amt += pay; f.text = '+' + f.amt; f.t = 0; }
  else G.floats.push({ p, amt: pay, text: '+' + pay, t: 0 });
}
const cost = k => COST[k](G.bought[k]);
function buy(k) {
  const c = cost(k); if (G.credits < c) return false;
  G.credits -= c; G.bought[k]++;
  if (k === 'ship') G.reserve++; else G.licences++;
  sfx('buy'); if (LOG.run && !manual) LOG.run.purchases.push({ t: Math.round(G.t), item: k });
  return true;
}
