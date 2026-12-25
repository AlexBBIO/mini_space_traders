// The shop's buttons. Prices and buying are in economy.js.
function syncShop() { // called every frame with the rest of the HUD
  $('pool').innerHTML = `<b>${G.reserve}</b> freighter${G.reserve === 1 ? '' : 's'} in reserve · <b>${G.licences}</b> route licence${G.licences === 1 ? '' : 's'} free · <span class="next">upgrade in ${fmtT(WEEK - G.t % WEEK)}</span>`;
  for (const [k, id] of [['ship', 'buy-ship'], ['lic', 'buy-lic']]) {
    const c = cost(k), b = $(id); b.disabled = G.credits < c; b.lastElementChild.textContent = '◈' + c; }
  syncKit();
}
for (const k of ['ship', 'lic']) $('buy-' + k).addEventListener('click', () => { if (buy(k) && k === 'ship' && G.sel) addShip(G.sel); });
