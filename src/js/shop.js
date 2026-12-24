// The shop's buttons. Prices and buying are in economy.js.
function syncShop() { // called every frame with the rest of the HUD
  $('pool').innerHTML = `<b>${G.reserve}</b> freighter${G.reserve === 1 ? '' : 's'} in reserve · <b>${G.licences}</b> route licence${G.licences === 1 ? '' : 's'} free`;
  for (const [k, id] of [['ship', 'buy-ship'], ['lic', 'buy-lic'], ['hold', 'buy-hold'], ['eng', 'buy-eng'], ['depot', 'buy-depot']]) {
    const c = cost(k), b = $(id); b.disabled = c == null || G.credits < c; b.lastElementChild.textContent = c == null ? 'max' : '◈' + c; }
  $('buy-depot').setAttribute('aria-pressed', placing);
}
for (const k of ['ship', 'lic', 'hold', 'eng']) $('buy-' + k).addEventListener('click', () => { if (buy(k) && k === 'ship' && G.sel) addShip(G.sel); });
$('buy-depot').addEventListener('click', () => { placing = !placing && G.credits >= cost('depot'); });
