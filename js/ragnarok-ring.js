/* <ragnarok-ring> — the Jarvis Ragnarök core as a web component.
   <ragnarok-ring size="340" label="KJARNI" mode="core|gauge|tala" value="0.6" active></ragnarok-ring>
   Attributes: size (px), label, sub (small text under label), mode, value (0-1, gauge only),
   variant (optional "forged" with slimmer arcs and engraved bronze),
   active (speeds everything up, e.g. while listening), bearings (show 000-330 marks), density (0.2-2, particle multiplier).
   Fires 'toggle' on click when mode="tala". Set .active = true/false from JS. */
(() => {
  const CSS = `
  :host{display:inline-block;position:relative;contain:layout}
  .w{position:relative;width:100%;height:100%;font-family:'Chakra Petch','JetBrains Mono',monospace;cursor:default}
  :host([mode="tala"]) .w{cursor:pointer}
  .l{position:absolute;border-radius:50%}
  .haze{inset:3%;background:radial-gradient(circle,rgba(255,150,40,.5) 0%,rgba(210,80,20,.22) 32%,transparent 64%);animation:pulse 3s ease-in-out infinite}
  .r1{inset:10%;background:conic-gradient(from 0deg,#ffb347 0 38deg,transparent 38deg 52deg,#c9982f 52deg 70deg,transparent 70deg 74deg,#ff8c2a 74deg 140deg,transparent 140deg 168deg,#e6b04a 168deg 176deg,transparent 176deg 190deg,#ffcf6a 190deg 262deg,transparent 262deg 300deg,#d2691e 300deg 318deg,transparent 318deg 324deg,#ffb347 324deg 360deg);-webkit-mask:radial-gradient(circle,transparent calc(50% - 7px),#000 calc(50% - 6px),#000 calc(50% - 1px),transparent 50%);mask:radial-gradient(circle,transparent calc(50% - 7px),#000 calc(50% - 6px),#000 calc(50% - 1px),transparent 50%);filter:drop-shadow(0 0 8px rgba(255,140,40,.9));animation:spin 140s linear infinite}
  .r2{inset:13%;background:conic-gradient(from 90deg,transparent 0 20deg,#ff9a3a 20deg 30deg,transparent 30deg 95deg,#ffd98a 95deg 160deg,transparent 160deg 200deg,#b5651d 200deg 215deg,transparent 215deg 250deg,#ffb347 250deg 330deg,transparent 330deg);-webkit-mask:radial-gradient(circle,transparent calc(50% - 3px),#000 calc(50% - 2px),#000 50%);mask:radial-gradient(circle,transparent calc(50% - 3px),#000 calc(50% - 2px),#000 50%);filter:drop-shadow(0 0 6px rgba(255,170,60,.9));animation:spinr 110s linear infinite}
  .r3{inset:8%;background:repeating-conic-gradient(from 0deg,#ff8c2a 0deg 1deg,transparent 1deg 5.5deg,#ffcf6a 5.5deg 6deg,transparent 6deg 17deg);-webkit-mask:radial-gradient(circle,transparent calc(50% - 5px),#000 calc(50% - 4px),#000 50%);mask:radial-gradient(circle,transparent calc(50% - 5px),#000 calc(50% - 4px),#000 50%);opacity:.8;animation:spin 300s linear infinite,flicker 8s steps(1) infinite}
  .face{inset:17%;background:radial-gradient(circle at 50% 50%,#050505 55%,rgba(60,20,5,.9) 80%,rgba(120,40,8,.5) 100%);box-shadow:inset 0 0 40px rgba(255,120,30,.35)}
  .comet{inset:13%;border:4px solid transparent;border-top-color:#fff0c0;border-right-color:rgba(255,120,40,.6);animation:spin 18s linear infinite;filter:drop-shadow(0 0 10px rgba(255,140,40,1))}
  .arc{inset:17%;-webkit-mask:radial-gradient(circle,transparent calc(50% - 5px),#000 calc(50% - 4px),#000 50%);mask:radial-gradient(circle,transparent calc(50% - 5px),#000 calc(50% - 4px),#000 50%);filter:drop-shadow(0 0 6px rgba(255,140,40,.9))}
  .needle{position:absolute;left:50%;top:50%;width:2px;height:28%;margin-left:-1px;transform-origin:50% 0;background:linear-gradient(180deg,#fff6d8,#ff9a3a 60%,transparent);box-shadow:0 0 6px rgba(255,160,60,.9)}
  .hub{position:absolute;left:50%;top:50%;width:8px;height:8px;margin:-4px;border-radius:50%;background:radial-gradient(circle,#fff6d8,#ff8c2a);box-shadow:0 0 10px #ff9a3a}
  canvas{position:absolute;inset:6%;width:88%;height:88%;border-radius:50%}
  .txt{position:absolute;inset:32%;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding-bottom:12%;box-sizing:border-box;gap:4px;text-align:center;pointer-events:none;color:#ffcf6a;text-shadow:0 0 3px #000,0 0 6px #000,0 0 10px rgba(255,140,40,.9);font-weight:600;letter-spacing:.3em}
  .txt small{font-size:max(7px,.6em);letter-spacing:.2em;color:#ffcf6a;font-weight:600;text-shadow:0 0 3px #000,0 0 6px #000}
  .gl{position:absolute;left:-10%;right:-10%;top:100%;margin-top:4px;text-align:center;font-weight:600;letter-spacing:.06em;color:#f3e4bf;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  :host([mode="gauge"]){margin-bottom:18px}
  .b{position:absolute;transform:translate(-50%,-50%);font-size:9px;letter-spacing:.14em;color:#ff9a3a;text-shadow:0 0 6px rgba(255,120,30,.8)}
  :host([active]) .r1{animation-duration:30s}:host([active]) .r2{animation-duration:22s}:host([active]) .comet{animation-duration:4s}
  /* J.A.R.V.I.S. Ragnarök — forged bronze assembly, fine emissive rings.
     Variant is opt-in so the shared Kjarni/Vélarrými/Sites component is unchanged. */
  :host([variant="forged"]) .haze{inset:0;background:radial-gradient(circle,rgba(255,119,30,.12),rgba(120,29,8,.08) 46%,transparent 69%);animation-duration:5s}
  :host([variant="forged"]) .forge,:host([variant="forged"]) .etch{inset:0;width:100%;height:100%;border-radius:0;pointer-events:none}
  :host([variant="forged"]) .etch{animation:spinr 96s linear infinite}
  :host([variant="forged"]) .r1{inset:9.4%;background:conic-gradient(from 14deg,transparent 0deg 15deg,#8e2709 16deg,#ff8a35 22deg,#ffe8ac 24deg 38deg,#ff6c1c 54deg,#7e2208 65deg,transparent 68deg 87deg,#8c411b 88deg,#edb46e 99deg 124deg,#995020 143deg,transparent 146deg 177deg,#9b2c0b 178deg,#ff8b32 187deg,#fff2c1 191deg 204deg,#ff6521 215deg,#842009 220deg,transparent 223deg 263deg,#7e3512 265deg,#dca15c 280deg 303deg,#9d3b12 313deg,transparent 315deg 360deg);
    -webkit-mask:radial-gradient(circle closest-side,transparent calc(100% - 5px),#000 calc(100% - 4px),#000 calc(100% - 1px),transparent 100%);mask:radial-gradient(circle closest-side,transparent calc(100% - 5px),#000 calc(100% - 4px),#000 calc(100% - 1px),transparent 100%);
    animation-duration:75s;filter:drop-shadow(0 0 6px #ff6a23)}
  :host([variant="forged"]) .r2{inset:11.5%;background:conic-gradient(from 60deg,transparent 0deg 20deg,#e99645 20deg 65deg,transparent 65deg 94deg,#dcaa6f 94deg 145deg,transparent 145deg 180deg,#ea6325 180deg 222deg,transparent 222deg 258deg,#e2c390 258deg 290deg,transparent 290deg 360deg);
    -webkit-mask:radial-gradient(circle closest-side,transparent calc(100% - 3px),#000 calc(100% - 2px),#000 calc(100% - .5px),transparent 100%);mask:radial-gradient(circle closest-side,transparent calc(100% - 3px),#000 calc(100% - 2px),#000 calc(100% - .5px),transparent 100%);
    animation-duration:54s;filter:drop-shadow(0 0 3px rgba(255,113,44,.7))}
  :host([variant="forged"]) .r3{inset:5.9%;background:repeating-conic-gradient(from 0deg,rgba(245,168,84,.76) 0deg .5deg,transparent .5deg 6deg);
    -webkit-mask:radial-gradient(circle closest-side,transparent calc(100% - 5px),#000 calc(100% - 4px),#000 calc(100% - .6px),transparent 100%);mask:radial-gradient(circle closest-side,transparent calc(100% - 5px),#000 calc(100% - 4px),#000 calc(100% - .6px),transparent 100%);opacity:.58;animation:spin 165s linear infinite}
  :host([variant="forged"]) .face{inset:17.5%;background:radial-gradient(circle,#020101 48%,#080302 83%,#1b0904 96%,#351408);box-shadow:inset 0 0 15px rgba(255,96,26,.14),0 0 1px 1px #9b552843}
  :host([variant="forged"]) .comet{inset:16.2%;border-width:1.5px;border-top-color:#ffe5a4;border-right-color:rgba(255,100,23,.52);filter:drop-shadow(0 0 6px #ff6a23);animation-duration:31s}
  :host([variant="forged"]) .orbital{inset:9.1%;animation:spin 38s linear infinite}
  :host([variant="forged"]) .orbital::before{content:"";position:absolute;left:50%;top:0;width:4px;height:4px;transform:translate(-50%,-50%);border-radius:50%;background:#fff3c6;box-shadow:0 0 4px 1px #ffbb70,0 0 16px 3px #ff601b}
  :host([variant="forged"]) .b{color:#d4a26d;font-size:9px;letter-spacing:.13em;text-shadow:none}
  :host([variant="forged"][active]) .r1{animation-duration:24s}
  :host([variant="forged"][active]) .r2{animation-duration:20s}
  :host([variant="forged"][active]) .comet{animation-duration:9s}
  :host([variant="forged"][active]) .orbital{animation-duration:12s}
  /* Blackened Norse reactor shell — the live arcs, embers and bearings remain separate. */
  :host([variant="forged"]) .armor{position:absolute;inset:4.4%;width:91.2%;height:91.2%;pointer-events:none;object-fit:contain;opacity:0;animation:spin 165s linear infinite;filter:drop-shadow(0 0 5px rgba(255,76,20,.22))}
  :host([variant="forged"]) .has-armor .armor{opacity:1}
  :host([variant="forged"]) .has-armor .forge,:host([variant="forged"]) .has-armor .etch{visibility:hidden}
  :host([variant="forged"]) .has-armor .r1{inset:19.7%;animation-duration:70s;filter:drop-shadow(0 0 6px #ff4f16)}
  :host([variant="forged"]) .has-armor .r2{inset:21.2%;animation-duration:50s}
  :host([variant="forged"]) .has-armor .r3{inset:18.5%;opacity:.54}
  :host([variant="forged"]) .has-armor .face{inset:23%;background:radial-gradient(circle,#020101 48%,#0c0302 86%,#260c04);box-shadow:inset 0 0 12px #ff57161c}
  :host([variant="forged"]) .has-armor .comet{inset:22.4%;animation-duration:38s}
  :host([variant="forged"]) .has-armor .orbital{inset:19.5%;animation-duration:42s}
  :host([variant="forged"][active]) .has-armor .armor{animation-duration:88s}
  :host([variant="forged"][active]) .has-armor .r1{animation-duration:24s}
  :host([variant="forged"][active]) .has-armor .r2{animation-duration:20s}
  :host([variant="forged"][active]) .has-armor .comet{animation-duration:9s}
  :host([variant="forged"][active]) .has-armor .orbital{animation-duration:12s}
  @keyframes spin{to{transform:rotate(360deg)}}@keyframes spinr{to{transform:rotate(-360deg)}}
  @keyframes pulse{0%,100%{opacity:.6;transform:scale(1)}50%{opacity:1;transform:scale(1.05)}}
  @keyframes flicker{0%,92%,100%{opacity:1}93%{opacity:.4}95%{opacity:1}97%{opacity:.6}}`;

  class RagnarokRing extends HTMLElement {
    static get observedAttributes() { return ['size', 'label', 'sub', 'mode', 'value', 'active', 'bearings', 'density', 'variant']; }
    constructor() { super(); this.attachShadow({ mode: 'open' }); this._active = this.hasAttribute('active'); }
    get active() { return this.hasAttribute('active'); }
    set active(v) { v ? this.setAttribute('active', '') : this.removeAttribute('active'); }
    connectedCallback() { this.render(); this.addEventListener('click', this._click = () => { if (this.getAttribute('mode') === 'tala') { this.active = !this.active; this.dispatchEvent(new CustomEvent('toggle', { detail: { active: this.active }, bubbles: true })); } }); }
    disconnectedCallback() { cancelAnimationFrame(this.raf); this.removeEventListener('click', this._click); }
    attributeChangedCallback(n) { if (n === 'active') return; if (this.isConnected) this.render(); }
    render() {
      cancelAnimationFrame(this.raf);
      const size = +this.getAttribute('size') || 340, mode = this.getAttribute('mode') || 'core';
      const forged = this.getAttribute('variant') === 'forged';
      const label = this.getAttribute('label') || '', sub = this.getAttribute('sub') || '';
      const value = Math.max(0, Math.min(1, +this.getAttribute('value') || 0));
      const fs = Math.max(mode === "gauge" ? 9 : 11, Math.round(size * 0.04));
      this.style.width = this.style.height = size + 'px';
      let bearings = '';
      if (this.hasAttribute('bearings')) for (let i = 0; i < 12; i++) { const d = i * 30, r = (d - 90) * Math.PI / 180, R = forged ? 47 : 44; bearings += `<span class="b" style="left:${50 + Math.cos(r) * R}%;top:${50 + Math.sin(r) * R}%">${String(d).padStart(3, '0')}</span>`; }
      const gauge = mode === 'gauge' ? `<div class="l arc" style="background:conic-gradient(from -135deg,#fff0c0 0deg,#ff9a3a ${value * 270}deg,transparent ${value * 270}deg)"></div><div class="needle" style="transform:rotate(${-135 + value * 270}deg)"></div><div class="hub"></div>` : '';
      this.shadowRoot.innerHTML = `<style>${CSS}</style><div class="w">
        <div class="l haze"></div>${forged ? `<canvas class="forge" width="${size * 2}" height="${size * 2}"></canvas><canvas class="etch" width="${size * 2}" height="${size * 2}"></canvas>` : ''}
        <div class="l r1"></div><div class="l r2"></div><div class="l r3"></div><div class="l face"></div><div class="l comet"></div>${forged ? '<div class="l orbital"></div>' : ''}
        <canvas class="particles" width="${size * 2}" height="${size * 2}"></canvas>${gauge}${bearings}
        ${mode === "gauge" ? `<div class="gl" style="font-size:${fs}px">${label}</div>` : `<div class="txt" style="font-size:${fs}px">${label}${sub ? `<small>${sub}</small>` : ''}</div>`}</div>`;
      if (forged) {
        const wrap=this.shadowRoot.querySelector('.w');
        const armor=document.createElement('img');
        armor.className='armor'; armor.alt=''; armor.setAttribute('aria-hidden','true');
        // Keep the procedural outer layer if the image is not available.
        armor.addEventListener('load',()=>wrap.classList.add('has-armor'),{once:true});
        armor.src='/assets/ragnarok-reactor-frame.webp?v=1';
        wrap.insertBefore(armor,wrap.querySelector('.particles').nextSibling);
        this.drawForge(this.shadowRoot.querySelector('.forge'), false);
        this.drawForge(this.shadowRoot.querySelector('.etch'), true);
      }
      this.startCanvas(this.shadowRoot.querySelector('.particles'), +this.getAttribute('density') || (mode === 'core' ? 1 : 0.3), forged);
    }
    // Draw textured, forged-metal trim once. Only the narrow etched band rotates
    // as a composited layer; the dark engraved facets and bevels don't consume
    // canvas drawing time per frame.
    drawForge(cv, etched) {
      const x = cv.getContext('2d'), k = cv.width / 1000, C = 500, TAU = Math.PI * 2;
      x.setTransform(k, 0, 0, k, 0, 0);
      x.clearRect(0, 0, 1000, 1000);
      const arc = (r,a,b,stroke,w=1) => {
        x.beginPath(); x.arc(C,C,r,a,b); x.strokeStyle=stroke; x.lineWidth=w; x.stroke();
      };
      const circle = (r,stroke,w=1) => arc(r,0,TAU,stroke,w);
      const sector = (r0,r1,a,b,fill) => {
        x.beginPath(); x.arc(C,C,r1,a,b); x.arc(C,C,r0,b,a,true); x.closePath();
        x.fillStyle=fill; x.fill();
      };
      const dot = (px,py,r,fill) => { x.beginPath(); x.arc(px,py,r,0,TAU); x.fillStyle=fill; x.fill(); };
      const at = (a,r) => [C+Math.cos(a)*r,C+Math.sin(a)*r];
      const patina = x.createLinearGradient(90,100,890,880);
      patina.addColorStop(0,'#2b180e'); patina.addColorStop(.2,'#846045');
      patina.addColorStop(.31,'#21150e'); patina.addColorStop(.53,'#513423');
      patina.addColorStop(.71,'#100c08'); patina.addColorStop(.89,'#9e6c45'); patina.addColorStop(1,'#20130d');

      if (etched) {
        sector(346,381,0,TAU,'#100906');
        circle(346,'#61341b',1.8); circle(349,'#21120a',1.2);
        circle(380,'#846245',1.5); circle(377,'#2d170c',1.8);
        // Small angular inscriptions. Drawn as geometric engraved lines so the
        // band is independent of font support and remains legible at any scale.
        const marks=[
          [[-5,9,-5,-9],[-5,-8,6,-4],[-5,-2,3,1]],
          [[-6,9,-6,-9],[-6,-8,5,-8],[5,-8,5,0],[5,0,-6,1]],
          [[0,9,0,-9],[-6,-4,0,-9],[6,-4,0,-9]],
          [[-5,9,-5,-9],[-5,-9,6,0],[6,0,-5,9]],
          [[-5,-8,6,9],[6,-8,-5,9],[0,-10,0,10]],
          [[-6,0,0,-8],[0,-8,6,0],[6,0,0,8],[0,8,-6,0]],
          [[-6,9,6,-9],[-6,-9,6,9]],
          [[0,9,0,-9],[-6,-6,0,0],[6,-6,0,0]],
          [[-6,9,-6,-9],[-6,-3,6,-8],[-6,3,6,8]],
          [[-6,-7,0,0],[0,0,6,-7],[0,0,0,9]],
          [[-6,-8,-6,9],[-6,0,6,0],[6,-8,6,9]],
          [[-6,9,0,-8],[0,-8,6,9],[0,-8,0,9]]
        ];
        for(let i=0;i<24;i++){
          const a = i*TAU/24;
          const a0 = a+.04, a1 = a+TAU/24-.04;
          arc(353,a0,a1,'#5a341d',.75);
          arc(374,a0,a1,'#4a2a18',.8);
          x.save(); x.translate(...at(a-TAU/4,363)); x.rotate(a);
          // A very soft highlight under an engraved copper symbol.
          x.lineCap='round'; x.lineJoin='round';
          const glyph=marks[i%marks.length];
          x.beginPath(); for(const seg of glyph){x.moveTo(seg[0],seg[1]);x.lineTo(seg[2],seg[3]);}
          x.strokeStyle='rgba(213,69,16,.16)'; x.lineWidth=5; x.stroke();
          x.strokeStyle=i%4===0?'#ffd3a1':'#c68a4d'; x.lineWidth=1.9; x.stroke();
          x.restore();
        }
        return;
      }

      // Thin dark plates, each with burnished high points and beveled edges.
      sector(410,432,0,TAU,'#0a0604');
      sector(412,429,0,TAU,patina);
      circle(433,'#633a20',1.1); circle(430,'#d2a476',1.2);
      circle(411,'#c08653',1.3); circle(408,'#381d10',1.5);
      circle(394,'#61371e',1.2); circle(387,'#2c170c',1);
      // A hot metal seam below each segmented plate, with a burnt-orange halo.
      for(let i=0;i<6;i++){
        const a=i*TAU/6+.12, b=a+.21;
        arc(407,a-.025,b+.025,'rgba(127,21,3,.42)',14);
        arc(407,a,b,'rgba(238,62,12,.35)',7);
        x.shadowBlur=9; x.shadowColor='#ff4714';
        arc(407,a,b,'#f15420',2.7); arc(406,a+.03,b-.045,'#ffd3a3',1.2);
        x.shadowBlur=0;
      }
      for(let i=0;i<12;i++){
        const a=i*TAU/12+.022, b=(i+1)*TAU/12-.022;
        sector(415,426,a,b,i%3===0?'#362014':'#1b120d');
        arc(426,a,b,'#a28260',.85); arc(415,a,b,'#5e3723',.8);
        arc(420,a+.025,a+.1,'rgba(242,157,73,.46)',1.1);
        // Chisel marks along the metal, very local and low contrast.
        for(let j=1;j<13;j++){
          const q=a+(b-a)*j/14, q1=q+.021;
          const [x0,y0]=at(q,416.5),[x1,y1]=at(q1,425);
          x.beginPath();x.moveTo(x0,y0);x.lineTo(x1,y1);x.lineWidth=.75;
          x.strokeStyle=j%4===0?'#66503b':'#493323';x.stroke();
        }
        const [px,py]=at((a+b)/2,423);
        dot(px,py,2.3,'#080604'); dot(px-.4,py-.6,1.15,'#9d6741');
      }
      // Corner spurs on the diagonals, outside the ring like a forged compass.
      for(let i=0;i<4;i++){
        const ang=Math.PI/4+i*Math.PI/2;
        x.save();x.translate(C,C);x.rotate(ang);
        const g=x.createLinearGradient(-22,0,22,0);
        g.addColorStop(0,'#130906');g.addColorStop(.36,'#866246');g.addColorStop(.5,'#ffe5a4');
        g.addColorStop(.6,'#a14b1b');g.addColorStop(1,'#241309');
        x.beginPath();x.moveTo(0,-462);x.lineTo(12,-436);x.lineTo(23,-420);
        x.lineTo(10,-424);x.lineTo(0,-406);x.lineTo(-10,-424);x.lineTo(-23,-420);x.lineTo(-12,-436);x.closePath();
        x.fillStyle=g;x.fill();x.strokeStyle='#6e421f';x.lineWidth=1.25;x.stroke();
        x.beginPath();x.moveTo(0,-458);x.lineTo(0,-423);x.strokeStyle='#ffd792';x.lineWidth=1.35;
        x.shadowColor='#ff641c';x.shadowBlur=6;x.stroke();x.shadowBlur=0;
        x.restore();
      }
    }
    startCanvas(cv, k, forged) {
      const ctx = cv.getContext('2d'), W = cv.width, C = W / 2, R = W * 0.35;
      const pts = Array.from({ length: Math.round(700 * k) }, () => ({ a: Math.random() * 6.28, r: Math.sqrt(Math.random()) * R, s: 0.6 + Math.random() * 1.6, w: (Math.random() - 0.5) * 0.004, ph: Math.random() * 6.28 }));
      const arcs = Array.from({ length: Math.round(42 * Math.max(k, forged ? 0.34 : 0.6)) }, () => ({ r: R * (0.55 + Math.random() * 0.55), a: Math.random() * 6.28, len: 0.1 + Math.random() * 1.2, w: 1 + Math.random() * 3, sp: (Math.random() - 0.5) * 0.0025, ph: Math.random() * 6.28, hot: Math.random() > 0.6 }));
      const embers = Array.from({ length: Math.round(90 * Math.max(k, forged ? 0.24 : 0.5)) }, () => ({ x: Math.random() * W, y: Math.random() * W, vy: 0.3 + Math.random() * 0.9, s: 0.5 + Math.random() * 1.5, ph: Math.random() * 6.28 }));
      const sc = W / 680; let t = 0;
      const draw = () => {
        // The component is hidden when Jarvis uses the classic theme.
        // Skip the forged ring's work while hidden, without altering the shared variant.
        if (forged && !this.getClientRects().length) { this.raf = requestAnimationFrame(draw); return; }
        t += 0.016; ctx.clearRect(0, 0, W, W);
        const sp = this.active ? 3 : 1;
        for (const a of arcs) {
          a.a += a.sp * sp; const fl = 0.5 + 0.5 * Math.sin(t * (0.8 + a.w * 0.3) + a.ph); if (fl < 0.12) continue;
          ctx.beginPath(); ctx.arc(C, C, a.r + Math.sin(t + a.ph) * 2, a.a, a.a + a.len); ctx.lineWidth = a.w * sc;
          ctx.strokeStyle = a.hot ? `rgba(255,${200 + 40 * fl | 0},140,${(0.35 + 0.6 * fl).toFixed(2)})` : `rgba(${230 + 25 * fl | 0},${110 + 60 * fl | 0},30,${(0.25 + 0.5 * fl).toFixed(2)})`;
          ctx.shadowBlur = 14 * sc; ctx.shadowColor = 'rgba(255,140,40,0.9)'; ctx.stroke();
        }
        ctx.shadowBlur = 0;
        for (const e of embers) {
          e.y -= e.vy * sp * sc; e.x += Math.sin(t * 2 + e.ph) * 0.4; if (e.y < 0) { e.y = W; e.x = Math.random() * W; }
          if (Math.hypot(e.x - C, e.y - C) > R * 1.15) continue;
          const q = 0.4 + 0.6 * Math.abs(Math.sin(t * 3 + e.ph));
          ctx.fillStyle = `rgba(255,${120 + 100 * q | 0},40,${(0.3 + 0.6 * q).toFixed(2)})`; ctx.beginPath(); ctx.arc(e.x, e.y, e.s * sc, 0, 6.28); ctx.fill();
        }
        for (const p of pts) {
          p.a += p.w * sp; const x = C + Math.cos(p.a) * p.r, y = C + Math.sin(p.a) * p.r, q = 1 - p.r / R, tw = 0.5 + 0.5 * Math.sin(t * 2 + p.ph);
          ctx.fillStyle = `rgba(255,${Math.round(175 + 60 * q)},${Math.round(70 + 90 * q)},${(0.25 + 0.7 * q * tw).toFixed(2)})`;
          ctx.beginPath(); ctx.arc(x, y, p.s * sc * (this.active ? 1.4 : 1), 0, 6.28); ctx.fill();
        }
        if (!forged) {
        const g = ctx.createRadialGradient(C, C, 0, C, C, (40 + (this.active ? 14 * Math.sin(t * 6) : 6 * Math.sin(t * 2))) * sc);
        g.addColorStop(0, 'rgba(255,250,225,1)'); g.addColorStop(0.3, 'rgba(255,190,80,0.8)'); g.addColorStop(0.7, 'rgba(230,90,20,0.35)'); g.addColorStop(1, 'rgba(200,60,10,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(C, C, 90 * sc, 0, 6.28); ctx.fill();
        ctx.lineWidth = 2.5 * sc; ctx.shadowBlur = 18 * sc; ctx.shadowColor = 'rgba(255,200,90,1)';
        for (let i = 0; i < 5; i++) { const rr = (14 + i * 9 + Math.sin(t * 2 + i) * 4) * sc, st = t * (1.2 + i * 0.3) + i; ctx.beginPath(); ctx.arc(C, C, rr, st, st + 1.6 + Math.sin(t + i)); ctx.strokeStyle = `rgba(255,${210 - i * 20},${120 - i * 18},${0.9 - i * 0.12})`; ctx.stroke(); }
        ctx.shadowBlur = 0;
        }
        this.raf = requestAnimationFrame(draw);
      };
      draw();
    }
  }
  if (!customElements.get('ragnarok-ring')) customElements.define('ragnarok-ring', RagnarokRing);
})();
