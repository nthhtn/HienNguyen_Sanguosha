// Trí trì (Chen Gong, Qun). The text of scene-demo.js. HP, seats and cards are made up and are listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const T = {"owner": "Trần Cung", "s1": "Người chơi 1", "s2": "Người chơi 2", "s3": "Người chơi 3", "hp": "Sinh lực", "hand": "Bài trên tay", "phase": "Giai đoạn ra bài", "target": "Mục tiêu", "opt1": "Tấn công Người chơi 3", "opt2": "Rút 1 lá bài", "until": "Đến hết lượt", "turn": "Lượt của Người chơi 2", "duel": "Quyết Đấu", "whoSize": 48, "skill": "Trí trì", "c1": "Ngoài lượt Trần Cung, Người chơi 2 đánh Sát trúng ông", "c2": "Trí trì: đến hết lượt, ông được miễn nhiễm", "c3": "Sát thứ hai không có hiệu lực", "c4": "Cẩm nang không trì hoãn cũng không có hiệu lực", "c5": "Hết lượt: miễn nhiễm kết thúc"};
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


// Chen Gong panel (120,250,560x440); Seat 2 (1260,70,560x330).
const CG = { x: 540, y: 470 }, S2 = { x: 1640, y: 220 };
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      PANEL('demo-cg', 120, 250, 560, 440, T.owner, PIPS(3, [], 'p'), '<div class="chip" style="left:36px;top:218px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:218px;opacity:0">' + T.skill + '</div>' +
        '<p class="lbl demo-until" style="left:36px;top:300px;color:var(--accent);font-size:32px;opacity:0">' + T.until + '</p>') +
      PANEL('demo-s2', 1260, 70, 560, 330, T.s2, PIPS(4, [], 'o'), '<p class="lbl demo-turn" style="left:36px;top:210px;color:var(--accent);font-size:30px">' + T.turn + '</p>') +
      CARD('demo-sha1', '♠', '7', false) + CARD('demo-sha2', '♣', '9', false) + TOOL('demo-duel', T.duel) +
      XMARK('demo-x1', 480, 360) + XMARK('demo-x2', 480, 360) + POP('demo-dmg', 500, 330, '-1') + CAPS(5) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.until = g('.demo-until'); this.turn = grab(kit, '.demo-turn'); this.s1 = g('.demo-sha1'); this.s2c = g('.demo-sha2'); this.duel = g('.demo-duel');
    this.x1 = g('.demo-x1'); this.x2 = g('.demo-x2'); this.dmg = g('.demo-dmg'); this.p2 = g('.demo-p2'); this.cg = g('.demo-cg'); this.cap = grabCaps(kit, 5);
  },
  render(t) {
    // beat 1: Seat 2's Sha hits him outside his turn, HP 3 -> 2
    const a = eio(seg(t, 0.2, 1.2)), fa = flight(S2, CG, a, 60);
    place(this.s1, fa.x, fa.y, lerp(0.74, 0.9, a), 0);
    this.s1.opacity = t < 0.2 ? 0 : 1 - eio(seg(t, 1.2, 1.5));
    this.p2.opacity = 1 - eo(seg(t, 1.2, 1.4));
    this.cg.transform = 'translateX(' + shake(t, 1.2) + 'px)';
    popAt(this.dmg, t, 1.2);
    // beat 2: Delayed Wisdom lights: immune until the end of the turn
    this.lit.opacity = eo(seg(t, 1.7, 2.0)) * (1 - eio(seg(t, 6.6, 6.9)));
    this.until.opacity = eo(seg(t, 1.9, 2.2)) * (1 - eio(seg(t, 6.5, 6.8)));
    // beat 3: a second Sha has no effect
    const b = eio(seg(t, 3.3, 4.1)), fb = flight(S2, CG, b, 60);
    place(this.s2c, fb.x, fb.y, lerp(0.74, 0.9, b), 0);
    this.s2c.opacity = t < 3.3 ? 0 : 1 - eio(seg(t, 4.2, 4.6));
    popAt(this.x1, t, 4.1);
    // beat 4: a non-delay Tool has no effect either
    const c = eio(seg(t, 4.9, 5.7)), fc = flight(S2, CG, c, 60);
    place(this.duel, fc.x, fc.y, lerp(0.74, 0.9, c), 0);
    this.duel.opacity = t < 4.9 ? 0 : 1 - eio(seg(t, 5.8, 6.2));
    popAt(this.x2, t, 5.7);
    showCaps(this.cap, t, [[0.0, 0.4, 1.5, 1.8], [1.6, 2.0, 3.1, 3.4], [3.2, 3.6, 4.7, 5.0], [4.8, 5.2, 6.3, 6.6], [6.4, 6.8, 99, 100]]);
  },
});
