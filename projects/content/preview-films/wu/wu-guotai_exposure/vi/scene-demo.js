// Cam lộ (Wu Guotai, Wu). The text of scene-demo.js. HP, seats and cards are made up and are listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const T = {"owner": "Ngô Quốc Thái", "s1": "Người chơi 1", "s2": "Người chơi 2", "s3": "Người chơi 3", "s4": "Người chơi 4", "hp": "Sinh lực", "hand": "Bài trên tay", "equip": "Trang bị", "disc": "Chồng bài bỏ", "phase": "Giai đoạn ra bài", "dying": "Hấp hối", "brk": "Quá Hà Sách Kiều", "badge": "1 < 2", "whoSize": 44, "skill": "Cam lộ", "c1": "Giai đoạn ra bài của Ngô Quốc Thái: dùng Cam lộ", "c2": "Chọn hai người chơi; chênh lệch 1 nhỏ hơn Sinh lực đã mất 2", "c3": "Hoán đổi toàn bộ trang bị", "c4": "Mỗi người nhận trang bị của người kia", "c5": "Mỗi lượt một lần"};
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

const XMARK = (cls, left, top) => '<p class="' + cls + '" style="position:absolute;margin:0;left:' + left + 'px;top:' + top + 'px;font-family:var(--display);font-size:120px;font-weight:700;color:var(--accent);opacity:0">✕</p>';

const TOOL = (cls, name) => '<div class="sha ' + cls + '"><span style="font-size:24px;text-align:center;padding:0 6px">' + name + '</span></div>';


// Wu Guotai panel (120,250,560x440); Seat 1 (1260,70,560x300), Seat 2 (1260,430,560x300): equipment tiles at left 36 + i*110, top 170.
const SLOT = (panelTop, i) => ({ x: 1260 + 36 + i * 84 + 35, y: panelTop + 252 + 46 });
kit.scene('demo', {
  init(kit) {
    const tile = (cls, left, top) => '<div class="cback ' + cls + '" style="left:' + left + 'px;top:' + top + 'px;display:flex;align-items:center;justify-content:center;font-size:20px;text-align:center"></div>';
    kit.stage.append(kit.h('<div class="ground">' +
      PANEL('demo-wg', 120, 250, 560, 440, T.owner, PIPS(3, [1, 2], 'p'), '<div class="chip" style="left:36px;top:218px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:218px;opacity:0">' + T.skill + '</div>') +
      '<p class="lbl demo-ph" style="position:absolute;margin:0;left:120px;top:200px;width:560px;color:var(--accent);opacity:0">' + T.phase + '</p>' +
      POP('demo-badge', 330, 590, T.badge) +
      PANEL('demo-s1', 1260, 70, 560, 350, T.s1, PIPS(4, [], 'o'), '<p class="lbl" style="left:36px;top:200px">' + T.equip + '</p>' + LBL('demo-n1', 'left:300px;top:200px')) +
      PANEL('demo-s2', 1260, 440, 560, 350, T.s2, PIPS(4, [], 'q'), '<p class="lbl" style="left:36px;top:200px">' + T.equip + '</p>' + LBL('demo-n2', 'left:300px;top:200px')) +
      '<div class="ring demo-r1" style="left:1244px;top:54px;width:592px;height:382px;opacity:0"></div><div class="ring demo-r2" style="left:1244px;top:424px;width:592px;height:382px;opacity:0"></div>' +
      '<div class="cback demo-a0" style="left:0;top:0;width:70px;height:92px"></div><div class="cback demo-b0" style="left:0;top:0;width:70px;height:92px"></div><div class="cback demo-b1" style="left:0;top:0;width:70px;height:92px"></div>' + CAPS(5) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.ph = g('.demo-ph'); this.badge = g('.demo-badge'); this.r1 = g('.demo-r1'); this.r2 = g('.demo-r2'); this.wg = g('.demo-wg');
    this.c1 = grab(kit, '.demo-n1'); this.c2 = grab(kit, '.demo-n2'); this.a0 = g('.demo-a0'); this.b0 = g('.demo-b0'); this.b1 = g('.demo-b1'); this.cap = grabCaps(kit, 5);
  },
  render(t) {
    this.ph.opacity = eo(seg(t, 0.0, 0.3)) * (1 - eio(seg(t, 1.2, 1.5)));
    this.lit.opacity = eo(seg(t, 0.2, 0.5)) * (1 - eio(seg(t, 6.2, 6.5)));
    // beat 2: both seats are chosen, the difference is below her missing HP
    const ring = eo(seg(t, 1.5, 1.8)) * (1 - eio(seg(t, 5.0, 5.3)));
    this.r1.opacity = ring; this.r2.opacity = ring;
    popAt(this.badge, t, 1.7);
    // tiles: Seat 1 wears 1 (a0), Seat 2 wears 2 (b0, b1); beats 3-4 swap them
    const lift = eio(seg(t, 3.2, 3.8)) * 26;
    const m = eio(seg(t, 4.6, 5.8));
    const A0 = SLOT(70, 0), B0 = SLOT(440, 0), B1 = SLOT(440, 1), A0to = SLOT(440, 0), B0to = SLOT(70, 0), B1to = SLOT(70, 1);
    const put = (st, from, to) => { const p = flight(from, to, m, 50); st.transform = 'translate(' + (p.x - 35) + 'px,' + (p.y - 46 - lift * (1 - m)) + 'px)'; };
    put(this.a0, A0, A0to); put(this.b0, B0, B0to); put(this.b1, B1, B1to);
    this.b1.opacity = 1;
    const n1 = t < 5.8 ? 1 : 2, n2 = t < 5.8 ? 2 : 1;
    this.c1.textContent = '× ' + n1; this.c2.textContent = '× ' + n2;
    showCaps(this.cap, t, [[0.0, 0.4, 1.4, 1.7], [1.5, 1.9, 3.1, 3.4], [3.2, 3.6, 4.5, 4.8], [4.6, 5.0, 6.1, 6.4], [6.2, 6.6, 99, 100]]);
  },
});
