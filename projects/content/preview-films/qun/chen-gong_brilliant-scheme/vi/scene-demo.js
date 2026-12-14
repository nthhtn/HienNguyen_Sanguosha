// Minh sách (Chen Gong, Qun). The text of scene-demo.js. HP, seats and cards are made up and are listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const T = {"owner": "Trần Cung", "s1": "Người chơi 1", "s2": "Người chơi 2", "s3": "Người chơi 3", "hp": "Sinh lực", "hand": "Bài trên tay", "phase": "Giai đoạn ra bài", "target": "Mục tiêu", "opt1": "Tấn công Người chơi 3", "opt2": "Rút 1 lá bài", "until": "Đến hết lượt", "turn": "Lượt của Người chơi 2", "duel": "Quyết Đấu", "whoSize": 48, "skill": "Minh sách", "c1": "Trần Cung đưa một lá Sát cho Người chơi 1", "c2": "Trần Cung chọn Người chơi 3, trong tầm tấn công của Người chơi 1", "c3": "Người chơi 1 chọn: tấn công hoặc rút 1 lá bài", "c4": "Tấn công Người chơi 3, vẫn giữ lá Sát", "c5": "Người chơi 3 chịu 1 sát thương"};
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


// Chen Gong panel (120,250,560x440); Seat 1 (1260,70,560x330); Seat 3 (1260,430,560x330).
const CG = { x: 540, y: 470 }, S1 = { x: 1640, y: 200 }, S3 = { x: 1640, y: 580 };
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      PANEL('demo-cg', 120, 250, 560, 440, T.owner, PIPS(3, [], 'p'), '<div class="chip" style="left:36px;top:218px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:218px;opacity:0">' + T.skill + '</div>') +
      PANEL('demo-s1', 1260, 70, 560, 330, T.s1, PIPS(4, [], 'o'), '<div class="chip demo-ch1" style="left:36px;top:190px;opacity:0">' + T.opt1 + '</div><div class="chip demo-ch2" style="left:36px;top:250px;opacity:0">' + T.opt2 + '</div>') +
      PANEL('demo-s3', 1260, 430, 560, 330, T.s3, PIPS(4, [], 'q'), '<p class="lbl demo-tg" style="left:300px;top:110px;color:var(--accent);font-size:30px;opacity:0">' + T.target + '</p>') +
      '<div class="ring demo-ring" style="left:1244px;top:414px;width:592px;height:362px;opacity:0"></div>' +
      CARD('demo-g', '♠', '7', false) + CARD('demo-sha', '♠', '9', false) + POP('demo-dmg', 1660, 470, '-1') + CAPS(5) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.o1 = g('.demo-ch1'); this.o2 = g('.demo-ch2'); this.ring = g('.demo-ring'); this.tg = g('.demo-tg'); this.g = g('.demo-g'); this.sha = g('.demo-sha'); this.dmg = g('.demo-dmg');
    this.q3 = g('.demo-q3'); this.s3 = g('.demo-s3'); this.cap = grabCaps(kit, 5);
  },
  render(t) {
    // beat 1: he gives a Sha to Seat 1 (it stays in that hand)
    this.lit.opacity = eo(seg(t, 0.1, 0.4)) * (1 - eio(seg(t, 7.3, 7.6)));
    const a = eio(seg(t, 0.3, 1.5)), fa = flight(CG, { x: 1740, y: 150 }, a, 70);
    place(this.g, fa.x, fa.y, lerp(0.9, 0.55, a), lerp(0, 4, a));
    this.g.opacity = t < 0.3 ? 0 : 1;
    // beat 2: he names Seat 3, in Seat 1's range
    const ring = eo(seg(t, 1.9, 2.2)) * (1 - eio(seg(t, 6.4, 6.7)));
    this.ring.opacity = ring; this.tg.opacity = ring;
    // beat 3: Seat 1 chooses: attack
    const o = eo(seg(t, 3.5, 3.8));
    this.o1.opacity = o; this.o2.opacity = o * (1 - 0.55 * eo(seg(t, 4.6, 4.8)));
    const chosen = t >= 4.5;
    this.o1.background = chosen ? 'var(--accent)' : 'transparent'; this.o1.color = chosen ? 'var(--ground)' : 'inherit'; this.o1.borderColor = chosen ? 'var(--accent)' : '';
    // beat 4: a Sha flies from Seat 1 to Seat 3; the given card stays
    const c = eio(seg(t, 5.1, 6.1)), fc = flight(S1, S3, c, 70);
    place(this.sha, fc.x, fc.y, lerp(0.7, 0.74, c), lerp(0, 6, c));
    this.sha.opacity = t < 5.1 ? 0 : 1 - eio(seg(t, 6.1, 6.4));
    // beat 5: Seat 3 takes 1 damage
    this.q3.opacity = 1 - eo(seg(t, 6.5, 6.7));
    this.s3.transform = 'translateX(' + shake(t, 6.5) + 'px)';
    popAt(this.dmg, t, 6.5);
    showCaps(this.cap, t, [[0.0, 0.4, 1.7, 2.0], [1.8, 2.2, 3.3, 3.6], [3.4, 3.8, 4.9, 5.2], [5.0, 5.4, 6.3, 6.6], [6.4, 6.8, 99, 100]]);
  },
});
