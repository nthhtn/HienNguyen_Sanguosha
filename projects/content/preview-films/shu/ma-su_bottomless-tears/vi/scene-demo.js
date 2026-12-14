// Huy lệ (Ma Su, Shu). The text of scene-demo.js. HP, hands, seats and ranks are made up and are listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const T = {"owner": "Mã Tốc", "s2": "Người chơi 2", "hp": "Sinh lực", "hand": "Bài trên tay", "pile": "Chồng bài rút", "disc": "Chồng bài bỏ", "equip": "Trang bị", "out": "Trận vong", "whoSize": 48, "skill": "Huy lệ", "c1": "Người chơi 2 dùng Sát với Mã Tốc (1 Sinh lực)", "c2": "Mã Tốc trận vong, Người chơi 2 là người giết", "c3": "Huy lệ: người giết phải bỏ hết bài của mình", "c4": "Người chơi 2 không còn lá bài nào"};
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
  '<p class="lbl" style="left:36px;top:110px">' + T.hp + '</p><div class="pips" style="left:36px;top:150px">' + pips + '</div>' + (extra || '') + '</div>';
const POP = (cls, left, top, text) => '<p class="' + cls + '" style="position:absolute;margin:0;left:' + left + 'px;top:' + top + 'px;font-family:var(--display);font-size:84px;font-weight:700;color:var(--accent);opacity:0">' + text + '</p>';
const LBL = (cls, extra) => '<p class="lbl ' + cls + '" style="' + extra + '"></p>';
const BACK = (cls, x, y) => '<div class="cback ' + cls + '" style="left:' + x + 'px;top:' + y + 'px"></div>';


// Ma Su panel (120,360,560x260), Seat 2 panel (1260,70,560x600); the Discard Pile zone sits between them.
const MS = { x: 540, y: 490 }, S2 = { x: 1700, y: 250 }, DZONE = { x: 960, y: 700 };
const HB = (i) => ({ x: 1260 + 36 + i * 112 + 48, y: 70 + 330 + 65 }), EQ = { x: 1260 + 36 + 48, y: 70 + 520 + 65 };
kit.scene('demo', {
  init(kit) {
    let hand = ''; for (let i = 0; i < 4; i++) hand += BACK('demo-h' + i, 36 + i * 112, 330);
    kit.stage.append(kit.h('<div class="ground">' +
      PANEL('demo-ms', 120, 360, 560, 300, T.owner, PIPS(3, [1, 2], 'p'), '<div class="chip" style="left:36px;top:218px">' + T.skill + '</div>') +
      '<p class="lbl demo-out" style="position:absolute;margin:0;left:150px;top:300px;width:500px;color:var(--accent);font-size:34px;opacity:0">' + T.out + '</p>' +
      PANEL('demo-s2', 1260, 70, 560, 680, T.s2, PIPS(4, [], 'q'), LBL('demo-hh', 'left:36px;top:290px') + hand + '<p class="lbl" style="left:36px;top:480px">' + T.equip + '</p>' + BACK('demo-e0', 36, 520)) +
      '<div class="chip lit demo-lit" style="left:156px;top:578px;opacity:0">' + T.skill + '</div>' +
      '<div class="ring demo-ring" style="left:1244px;top:54px;width:592px;height:712px;opacity:0"></div>' +
      '<div class="zone" style="left:780px;top:600px;width:360px;height:190px"><p>' + T.disc + '</p></div>' +
      CARD('demo-sha', '♠', '7', false) + POP('demo-dmg', 500, 290, '-1') + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.ms = g('.demo-ms'); this.out = g('.demo-out'); this.lit = g('.demo-lit'); this.ring = g('.demo-ring'); this.sha = g('.demo-sha'); this.dmg = g('.demo-dmg');
    this.hh = grab(kit, '.demo-hh'); this.p1 = g('.demo-p0'); this.h = [0, 1, 2, 3].map((i) => g('.demo-h' + i)); this.e = g('.demo-e0'); this.cap = grabCaps(kit, 4);
  },
  render(t) {
    // beat 1: Seat 2 uses Sha on Ma Su (1 HP), the last pip empties
    const a = eio(seg(t, 0.3, 1.1)), fa = flight(S2, MS, a, 60);
    place(this.sha, fa.x, fa.y, lerp(0.74, 0.9, a), lerp(0, -4, a));
    this.sha.opacity = t < 0.3 ? 0 : 1 - eio(seg(t, 1.1, 1.4));
    this.ms.transform = 'translateX(' + shake(t, 1.1) + 'px)';
    popAt(this.dmg, t, 1.1);
    this.p1.opacity = 1 - eo(seg(t, 1.1, 1.3));
    // beat 2: Ma Su is eliminated, Seat 2 is marked as the killer
    this.ms.opacity = 1 - 0.5 * eo(seg(t, 2.0, 2.4));
    this.out.opacity = eo(seg(t, 2.0, 2.4));
    this.ring.opacity = eo(seg(t, 2.3, 2.6)) * (1 - eio(seg(t, 5.6, 5.9)));
    // beat 3: the skill lights, all five cards of the killer go to the discard pile
    this.lit.opacity = eo(seg(t, 3.7, 4.0));
    const cards = this.h.concat([this.e]);
    cards.forEach((s, i) => {
      const t0 = 4.1 + i * 0.18, m = eio(seg(t, t0, t0 + 0.7));
      const from = i < 4 ? HB(i) : EQ;
      const to = { x: DZONE.x - 90 + i * 45, y: DZONE.y + 20 };
      const p = flight(from, to, m, 60);
      s.transform = 'translate(' + (p.x - from.x) + 'px,' + (p.y - from.y) + 'px) scale(' + lerp(1, 0.8, m) + ')';
          });
    this.hh.textContent = T.hand + (t < 4.1 ? ' 4' : t < 4.1 + 3 * 0.18 + 0.7 ? ' 4' : ' 0');
    showCaps(this.cap, t, [[0.0, 0.4, 1.7, 2.0], [1.9, 2.3, 3.5, 3.8], [3.6, 4.0, 5.5, 5.8], [5.6, 6.0, 99, 100]]);
  },
});
