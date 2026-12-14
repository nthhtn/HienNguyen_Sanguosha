// Huyễn hoặc (Fa Zheng, Shu). The text of scene-demo.js. HP, hands, seats and ranks are made up and are listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const T = {"owner": "Pháp Chính", "s1": "Người chơi 1", "s2": "Người chơi 2", "s3": "Người chơi 3", "hp": "Sinh lực", "hand": "Bài trên tay", "pile": "Chồng bài rút", "phase": "Giai đoạn ra bài", "give": "Đưa 1 lá Cơ", "lose": "Mất 1 Sinh lực", "whoSize": 48, "skill": "Huyễn hoặc", "c1": "Giai đoạn ra bài của Pháp Chính: dùng Huyễn hoặc", "c2": "Đưa 1 lá Cơ (♥) cho Người chơi 1", "c3": "Rồi bắt buộc lấy 1 lá trên tay hoặc trang bị của Người chơi 1", "c4": "Lấy ngẫu nhiên 1 lá bài trên tay", "c5": "Đưa lá đó cho Người chơi 2 (trừ Người chơi 1)"};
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


// Fa Zheng panel (120..680), Seat 1 panel (1260,70), Seat 2 panel (1260,430).
const FZ = { x: 540, y: 500 }, S1 = { x: 1700, y: 235 }, S2 = { x: 1700, y: 570 };
const B1 = (i) => ({ x: 1260 + 300 + 48 + i * 52, y: 70 + 96 + 65 });   // centre of Seat 1's i-th hand card
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      PANEL('demo-fz', 120, 310, 560, 300, T.owner, PIPS(3, [], 'p'), '<div class="chip" style="left:36px;top:218px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:218px;opacity:0">' + T.skill + '</div>') +
      PANEL('demo-a', 1260, 70, 560, 280, T.s1, PIPS(4, [], 'o'), LBL('demo-ha', 'left:36px;top:206px') + BACK('demo-b0', 300, 96) + BACK('demo-b1', 352, 96) + BACK('demo-b2', 404, 96)) +
      PANEL('demo-b', 1260, 430, 560, 280, T.s2, PIPS(4, [], 'q'), LBL('demo-hb', 'left:36px;top:206px')) +
      '<div class="ring demo-ring" style="left:1244px;top:54px;width:592px;height:312px;opacity:0"></div>' +
      '<p class="lbl demo-ph" style="position:absolute;margin:0;left:120px;top:250px;width:560px;color:var(--accent);opacity:0">' + T.phase + '</p>' +
      CARD('demo-heart', '♥', '3', true) + '<div class="sha bk demo-pick"></div>' + CARD('demo-face', '♣', '9', false) + CAPS(5) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.fz = g('.demo-fz'); this.lit = g('.demo-lit'); this.ph = g('.demo-ph'); this.ring = g('.demo-ring'); this.heart = g('.demo-heart'); this.pick = g('.demo-pick'); this.face = g('.demo-face');
    this.ha = grab(kit, '.demo-ha'); this.hb = grab(kit, '.demo-hb'); this.b = [0, 1, 2].map((i) => g('.demo-b' + i)); this.cap = grabCaps(kit, 5);
  },
  render(t) {
    // beat 1: Play Phase, Dazzle lights
    this.ph.opacity = eo(seg(t, 0.0, 0.3)) * (1 - eio(seg(t, 1.4, 1.7)));
    this.lit.opacity = eo(seg(t, 0.2, 0.5)) * (1 - eio(seg(t, 3.0, 3.3)));
    // beat 2: a heart card goes from Fa Zheng to Seat 1
    const a = eio(seg(t, 1.5, 2.3)), fa = flight(FZ, S1, a, 60);
    place(this.heart, fa.x, fa.y, lerp(0.9, 0.74, a), lerp(0, 4, a));
    this.heart.opacity = t < 1.5 ? 0 : 1 - eio(seg(t, 2.3, 2.6));
    this.ha.textContent = T.hand + (t < 2.3 ? ' 3' : t < 4.2 ? ' 4' : ' 3');
    // beat 3: must take a card from Seat 1: its hand is picked at random
    this.ring.opacity = eo(seg(t, 3.0, 3.3)) * (1 - eio(seg(t, 4.6, 4.9)));
    const flick = t >= 3.3 && t < 4.2 ? Math.floor((t - 3.3) / 0.15) % 3 : t >= 4.2 && t < 4.4 ? 1 : -1;
    this.b.forEach((s, i) => { s.outline = flick === i ? '5px solid var(--accent)' : 'none'; s.opacity = (i === 1 && t >= 4.4) ? 0 : 1; });
    // beat 4: the card moves to Fa Zheng and turns face up
    const c = eio(seg(t, 4.4, 5.2)), fc = flight(B1(1), FZ, c, 70);
    const fl = seg(t, 5.2, 5.6), sx = Math.abs(1 - 2 * fl);
    place(this.pick, fc.x, fc.y, lerp(0.7, 0.9, c), 0, sx); place(this.face, fc.x, fc.y, lerp(0.7, 0.9, c), 0, sx);
    this.pick.opacity = t >= 4.4 && fl < 0.5 ? 1 : 0;
    // beat 5: Fa Zheng gives it to Seat 2, not Seat 1
    const d = eio(seg(t, 6.2, 7.0)), fd = flight(FZ, S2, d, 60);
    const pos = t < 6.2 ? FZ : fd;
    place(this.face, pos.x, pos.y, 0.9, 0, t < 5.2 ? 0.0001 : (fl < 0.5 ? 0.0001 : Math.abs(1 - 2 * fl)));
    this.face.opacity = t >= 5.2 ? 1 : 0;
    this.hb.textContent = T.hand + (t < 7.0 ? ' 1' : ' 2');
    showCaps(this.cap, t, [[0.0, 0.4, 1.4, 1.7], [1.5, 1.8, 3.0, 3.3], [3.0, 3.4, 4.3, 4.6], [4.4, 4.8, 6.0, 6.3], [6.1, 6.4, 99, 100]]);
  },
});
