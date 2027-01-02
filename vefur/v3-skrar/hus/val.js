// Raunmyndahúsið er sjálfgefið. Gamla húsið (hus.js) tekur við með ?hus=gamla, eða þegar hitt næst ekki:
// skrifta, stílblað eða fyrsta mynd berst ekki, eða vafrinn ræður ekki við hana. Kaflinn stendur því aldrei auður.
const hus=document.getElementById('hus');
function gamla(){ hus.dispatchEvent(new Event('hus-gamla')); return import('./hus.js?v=20261231b') }
if(hus.classList.contains('hus-raun'))import('./raun.js?v=20270102f').then(m=>m.tilbuid).then(ok=>ok||gamla(),gamla);
else gamla();
