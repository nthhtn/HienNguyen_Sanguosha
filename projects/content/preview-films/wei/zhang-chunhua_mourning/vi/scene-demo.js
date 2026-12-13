// Thương thệ (Zhang Chunhua, Wei). The text of scene-demo.js. HP, hands, seats and ranks are made up and are listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const T = {"owner": "Trương Xuân Hoa", "other": "Người chơi 2", "hp": "Sinh lực", "hand": "Bài trên tay", "pile": "Chồng bài rút", "discard": "Chồng bài bỏ", "phase": "Giai đoạn bỏ bài", "hpLoss": "Mất Sinh lực", "onDamage": "Khi chịu sát thương", "sha": "Sát", "whoSize": 48, "skill": "Thương thệ", "c1": "Nàng chịu sát thương: Sinh lực đã mất tăng lên", "c2": "Thương thệ: rút bài cho bằng Sinh lực đã mất", "c3": "Trong giai đoạn bỏ bài của nàng thì không kích hoạt"};
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const WEAPON = (cls) => '<div class="sha ' + cls + '"><span style="font-size:26px">' + T.weapon + '</span></div>';
// n pips, those listed in `lost` already empty; each inner dot has a class so a scene can empty one later.
const PIPS = (n, lost, tag) => { let h = ''; for (let i = 0; i < n; i++) h += '<span class="pip"><i class="demo-' + tag + i + '"' + (lost.indexOf(i) >= 0 ? ' style="opacity:0"' : '') + '></i></span>'; return h; };
const OWN_BACKS = (n) => { let h = ''; for (let i = 0; i < n; i++) h += '<div class="cback" style="left:' + (36 + i * 112) + 'px;top:346px"></div>'; return h; };
const THEIR_BACKS = (n, step) => { let h = ''; for (let i = 0; i < n; i++) h += '<div class="cback" style="left:' + (300 + i * step) + 'px;top:96px"></div>'; return h; };
const OWNER = (o) => '<div class="seat demo-s1" style="left:140px;top:220px;width:560px;height:' + (o.hand === undefined ? 340 : 500) + 'px"><p class="who" style="left:36px;top:30px;font-size:' + T.whoSize + 'px">' + T.owner + '</p>' +
  '<p class="lbl" style="left:36px;top:124px">' + T.hp + '</p><div class="pips" style="left:36px;top:164px">' + o.pips + '</div>' +
  '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div>' +
  (o.hand === undefined ? '' : '<p class="lbl demo-h1" style="left:36px;top:306px"></p>' + o.backs) + '</div>';
const OTHER = (o) => '<div class="seat demo-s2" style="left:1200px;top:300px;width:560px;height:260px"><p class="who" style="left:36px;top:30px;font-size:' + T.whoSize + 'px">' + T.other + '</p>' +
  '<p class="lbl" style="left:36px;top:124px">' + T.hp + '</p><div class="pips" style="left:36px;top:164px">' + o.pips + '</div>' +
  (o.hand ? '<p class="lbl demo-h2" style="left:36px;top:216px"></p>' : '') + (o.backs || '') + '</div>';
const ZONE = (label) => '<div class="zone" style="left:780px;top:470px;width:360px;height:240px"><p>' + label + '</p></div>';
const DMG = (left, top) => '<p class="demo-dmg" style="position:absolute;margin:0;left:' + left + 'px;top:' + top + 'px;font-family:var(--display);font-size:84px;font-weight:700;color:var(--accent)">-1</p>';
const ARROW_STYLE = 'fill:none;stroke:var(--accent);stroke-width:8;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 1;stroke-dashoffset:1';
const ARROW = (shaft, head) => '<svg style="position:absolute;left:0;top:0" width="1920" height="1080"><path class="demo-sh" pathLength="1" d="' + shaft + '" style="' + ARROW_STYLE + '"/><path class="demo-hd" pathLength="1" d="' + head + '" style="' + ARROW_STYLE + '"/></svg>';
const TO_OWNER = ARROW('M1190 430 L730 430', 'M758 404 L712 430 L758 456');     // from Seat 2 to the owner
const TO_OTHER = ARROW('M712 430 L1170 430', 'M1142 404 L1188 430 L1142 456');   // from the owner to Seat 2
const CAPS = (n) => { let h = ''; for (let i = 1; i <= n; i++) h += '<p class="cap demo-c' + i + '">' + T['c' + i] + '</p>'; return h; };
const grab = (kit, sel) => kit.stage.querySelector(sel);
const grabCaps = (kit, n) => Array.from({ length: n }, (_, i) => grab(kit, '.demo-c' + (i + 1)).style);
const shake = (t, t0) => (t > t0 ? Math.sin((t - t0) * 55) * 14 * (1 - seg(t, t0, t0 + 0.6)) : 0);
const popAt = (st, t, t0) => { st.opacity = eo(seg(t, t0, t0 + 0.2)) * (1 - eio(seg(t, t0 + 0.9, t0 + 1.3))); st.transform = 'translateY(' + lerp(0, -50, eo(seg(t, t0, t0 + 1.2))) + 'px)'; };
const flight = (a, b, p, lift) => ({ x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p) - Math.sin(Math.PI * p) * (lift === undefined ? 90 : lift) });
const showCaps = (caps, t, win) => win.forEach((w, i) => { const a = eo(seg(t, w[0], w[1])); caps[i].opacity = a * (1 - eio(seg(t, w[2], w[3]))); caps[i].transform = 'translateY(' + lerp(18, 0, a) + 'px)'; });
const drawArrow = (sh, hd, t, a, fadeAt) => { sh.strokeDashoffset = 1 - eo(seg(t, a, a + 0.4)); hd.strokeDashoffset = 1 - eo(seg(t, a + 0.35, a + 0.55)); const o = 1 - eio(seg(t, fadeAt, fadeAt + 0.4)); sh.opacity = o; hd.opacity = o; };

const PILE = { x: 960, y: 450 }, SLOT1 = { x: 336, y: 631 }, TABLE = { x: 960, y: 695 };
const ZONE2 = '<div class="zone" style="left:780px;top:590px;width:360px;height:200px"><p>' + T.discard + '</p></div>';
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' + OWNER({ pips: PIPS(3, [2], 'p'), hand: 1, backs: OWN_BACKS(1) }) + OTHER({ pips: PIPS(4, [], 'o') }) + TO_OWNER +
      '<div class="cback demo-nb" style="left:' + (140 + 148) + 'px;top:' + (220 + 346) + 'px"></div><div class="sha bk demo-pile"></div><div class="sha bk demo-c"></div>' +
      '<p class="lbl" style="position:absolute;margin:0;left:820px;top:312px;width:280px;text-align:center">' + T.pile + '</p>' + ZONE2 +
      '<p class="lbl demo-ph" style="position:absolute;margin:0;left:140px;top:170px;width:560px;color:var(--accent)">' + T.phase + '</p>' + DMG(580, 330) + CAPS(3) + '</div>'));
    this.s1 = grab(kit, '.demo-s1').style; this.lit = grab(kit, '.demo-lit').style; this.h1 = grab(kit, '.demo-h1'); this.nb = grab(kit, '.demo-nb').style;
    this.pile = grab(kit, '.demo-pile').style; this.c = grab(kit, '.demo-c').style; this.ph = grab(kit, '.demo-ph').style; this.pip = grab(kit, '.demo-p1').style;
    this.dmg = grab(kit, '.demo-dmg').style; this.sh = grab(kit, '.demo-sh').style; this.hd = grab(kit, '.demo-hd').style; this.cap = grabCaps(kit, 3);
  },
  render(t) {
    // beat 1: Seat 2 hits her: her lost HP grows from 1 to 2
    drawArrow(this.sh, this.hd, t, 0.2, 1.4);
    this.s1.transform = 'translateX(' + shake(t, 0.6) + 'px)';
    this.pip.opacity = 1 - eo(seg(t, 0.7, 0.9));
    popAt(this.dmg, t, 0.6);
    // beat 2: Mourning draws a card from the Draw Pile up to her lost HP
    place(this.pile, PILE.x, PILE.y, 0.8, 0);
    const p = eio(seg(t, 2.0, 2.8)), f = flight(PILE, SLOT1, p, 60);
    place(this.c, f.x, f.y, lerp(0.8, 0.74, p), lerp(0, -3, p));
    const drawn = t >= 2.8, discarding = t >= 3.9;
    this.c.opacity = t < 2.0 || drawn ? 0 : 1;
    this.nb.opacity = drawn && !discarding ? 1 : 0;
    this.lit.opacity = eo(seg(t, 1.6, 2.0)) * (1 - eio(seg(t, 3.0, 3.3)));
    // beat 3: in her Discard Phase she discards and nothing triggers
    this.ph.opacity = eo(seg(t, 3.4, 3.8));
    const q = eio(seg(t, 3.9, 4.6)), g = flight(SLOT1, TABLE, q, 60);
    this.h1.textContent = T.hand + (t < 2.8 ? ' 1' : t < 3.9 ? ' 2' : ' 1');
    showCaps(this.cap, t, [[0.0, 0.4, 1.5, 1.8], [1.6, 2.0, 3.3, 3.6], [3.4, 3.8, 99, 100]]);
    if (discarding) { place(this.c, g.x, g.y, lerp(0.74, 0.9, q), lerp(-3, 4, q)); this.c.opacity = 1; }
  },
});
