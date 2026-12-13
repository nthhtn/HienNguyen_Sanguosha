// Ân oán (Fa Zheng, Shu). The text of scene-demo.js. HP, hands, seats and ranks are made up and are listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const T = {"owner": "Pháp Chính", "s1": "Người chơi 1", "s2": "Người chơi 2", "s3": "Người chơi 3", "hp": "Sinh lực", "hand": "Bài trên tay", "pile": "Chồng bài rút", "phase": "Giai đoạn ra bài", "give": "Đưa 1 lá Cơ", "lose": "Mất 1 Sinh lực", "whoSize": 48, "skill": "Ân oán", "c1": "Người chơi 2 dùng Đào cứu Pháp Chính", "c2": "Ân oán: người hồi sinh lực rút 1 lá mỗi điểm", "c3": "Người chơi 3 dùng Sát vào Pháp Chính", "c4": "Ân oán: Người chơi 3 phải chọn", "c5": "Giao 1 lá Cơ (♥) cho Pháp Chính"};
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

const PANEL = (cls, x, y, w, h, name, pips, extra) => '<div class="seat ' + cls + '" style="left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px"><p class="who" style="left:36px;top:30px;font-size:' + T.whoSize + 'px">' + name + '</p>' +
  (pips === null ? '' : '<p class="lbl" style="left:36px;top:110px">' + T.hp + '</p><div class="pips" style="left:36px;top:150px">' + pips + '</div>') + (extra || '') + '</div>';
const POP = (cls, left, top, text) => '<p class="' + cls + '" style="position:absolute;margin:0;left:' + left + 'px;top:' + top + 'px;font-family:var(--display);font-size:84px;font-weight:700;color:var(--accent);opacity:0">' + text + '</p>';
const LBL = (cls, extra) => '<p class="lbl ' + cls + '" style="' + extra + '"></p>';
const BACK = (cls, x, y) => '<div class="cback ' + cls + '" style="left:' + x + 'px;top:' + y + 'px"></div>';


// Centres: Fa Zheng panel (400,480), Seat 2 panel (1540,200), Seat 3 panel (1540,590).
const FZ = { x: 540, y: 500 }, S2 = { x: 1700, y: 200 }, S3 = { x: 1700, y: 560 }, PILE = { x: 1000, y: 200 }, S2SLOT = { x: 1700, y: 250 };
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      PANEL('demo-fz', 120, 310, 560, 300, T.owner, PIPS(3, [1, 2], 'p'), '<div class="chip" style="left:36px;top:218px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:218px;opacity:0">' + T.skill + '</div>') +
      PANEL('demo-a', 1260, 70, 560, 250, T.s2, PIPS(4, [], 'o'), LBL('demo-ha', 'left:36px;top:206px')) +
      PANEL('demo-b', 1260, 380, 560, 410, T.s3, PIPS(4, [], 'q'),
        '<div class="chip demo-opt1" style="left:36px;top:214px;opacity:0">' + T.give + '</div><div class="chip demo-opt2" style="left:36px;top:274px;opacity:0">' + T.lose + '</div>' + LBL('demo-hb', 'left:36px;top:350px')) +
      '<p class="lbl" style="position:absolute;margin:0;left:860px;top:80px;width:280px;text-align:center">' + T.pile + '</p>' +
      '<div class="sha bk demo-pile"></div><div class="sha bk demo-draw"></div>' +
      CARD('demo-peach', '♥', '4', true) + CARD('demo-sha', '♠', '7', false) + CARD('demo-give', '♥', '5', true) +
      POP('demo-heal', 520, 240, '+1') + POP('demo-dmg', 520, 240, '-1') + CAPS(5) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.fz = g('.demo-fz'); this.lit = g('.demo-lit'); this.pip = g('.demo-p1'); this.heal = g('.demo-heal'); this.dmg = g('.demo-dmg');
    this.peach = g('.demo-peach'); this.sha = g('.demo-sha'); this.give = g('.demo-give'); this.pile = g('.demo-pile'); this.draw = g('.demo-draw');
    this.ha = grab(kit, '.demo-ha'); this.hb = grab(kit, '.demo-hb'); this.o1 = g('.demo-opt1'); this.o2 = g('.demo-opt2'); this.cap = grabCaps(kit, 5);
  },
  render(t) {
    // beat 1: Seat 2 plays Peach on Fa Zheng, HP 1 -> 2
    const a = eio(seg(t, 0.2, 1.0)), fa = flight(S2, FZ, a, 60);
    place(this.peach, fa.x, fa.y, lerp(0.74, 0.9, a), lerp(0, -4, a));
    this.peach.opacity = t < 0.2 ? 0 : 1 - eio(seg(t, 1.0, 1.3));
    const healed = eo(seg(t, 1.0, 1.2)), hurt = eo(seg(t, 3.9, 4.1));
    this.pip.opacity = Math.max(0, healed - hurt);
    popAt(this.heal, t, 1.0);
    // beat 2: Grudge lights, the healer (Seat 2) draws 1 card from the Draw Pile
    this.lit.opacity = eo(seg(t, 1.7, 2.0)) * (1 - eio(seg(t, 3.0, 3.3)));
    place(this.pile, PILE.x, PILE.y + 70, 0.7, 0);
    const d = eio(seg(t, 2.0, 2.9)), fd = flight({ x: PILE.x, y: PILE.y + 70 }, S2SLOT, d, 50);
    place(this.draw, fd.x, fd.y, lerp(0.7, 0.74, d), 0);
    this.draw.opacity = t < 2.0 || t >= 2.9 ? 0 : 1;
    this.ha.textContent = T.hand + (t < 2.9 ? ' 2' : ' 3');
    // beat 3: Seat 3 uses Sha on Fa Zheng, HP 2 -> 1
    const b = eio(seg(t, 3.3, 4.0)), fb = flight(S3, FZ, b, 70);
    place(this.sha, fb.x, fb.y, lerp(0.74, 0.9, b), lerp(0, 5, b));
    this.sha.opacity = t < 3.3 ? 0 : 1 - eio(seg(t, 4.0, 4.3));
    this.fz.transform = 'translateX(' + shake(t, 4.0) + 'px)';
    popAt(this.dmg, t, 4.0);
    // beat 4: Seat 3 must choose: give a heart or lose 1 HP
    const c = eo(seg(t, 4.9, 5.2));
    this.o1.opacity = c * (t < 6.4 ? 1 : 1); this.o2.opacity = c * (1 - 0.55 * eo(seg(t, 6.3, 6.5)));
    this.o1.background = t >= 6.2 ? 'var(--accent)' : 'transparent'; this.o1.color = t >= 6.2 ? 'var(--ground)' : 'inherit'; this.o1.borderColor = t >= 6.2 ? 'var(--accent)' : '';
    // beat 5: Seat 3 gives a heart card to Fa Zheng
    const e = eio(seg(t, 6.4, 7.2)), fe = flight(S3, FZ, e, 60);
    place(this.give, fe.x, fe.y, lerp(0.74, 0.9, e), lerp(0, -4, e));
    this.give.opacity = t < 6.4 ? 0 : 1;
    this.hb.textContent = T.hand + (t < 6.4 ? ' 3' : ' 2');
    showCaps(this.cap, t, [[0.0, 0.4, 1.5, 1.8], [1.6, 2.0, 3.1, 3.4], [3.2, 3.6, 4.7, 5.0], [4.8, 5.2, 6.2, 6.5], [6.3, 6.6, 99, 100]]);
  },
});
