// Hvort húsið er sýnt: núverandi hús, eða raunmyndahúsið (drög) með ?hus=raun.
if(document.getElementById('hus').classList.contains('hus-raun'))import('./raun.js?v=20270102c');
else import('./hus.js?v=20261231b');
