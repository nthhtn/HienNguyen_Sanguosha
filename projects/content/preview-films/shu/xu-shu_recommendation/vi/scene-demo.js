// Cử tiến (Xu Shu, Shu). The text of scene-demo.js. HP, hands, seats and cards are made up and are listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const T = {"owner": "Từ Thứ", "s1": "Người chơi 1", "s2": "Người chơi 2", "s3": "Người chơi 3", "hp": "Sinh lực", "hand": "Bài trên tay", "pile": "Chồng bài rút", "disc": "Chồng bài bỏ", "judg": "Phán quyết", "phase": "Giai đoạn ra bài", "basic": "3 × Cơ bản", "whoSize": 48, "tool_duel": "Quyết Đấu", "tool_cap": "Lạc Bất Tư Thục", "tool_steal": "Thuận Thủ Khiên Dương", "skill": "Cử tiến", "c1": "Giai đoạn ra bài của Từ Thứ: dùng Cử tiến", "c2": "Bỏ 3 lá bài, chọn Người chơi 1", "c3": "Người chơi 1 rút 3 lá bài", "c4": "3 lá cùng loại: Từ Thứ hồi 1 Sinh lực"};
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

const TOOL = (cls, name) => '<div class="sha ' + cls + '"><span style="font-size:24px;text-align:center;padding:0 6px">' + name + '</span></div>';
const XMARK = (cls, left, top) => '<p class="' + cls + '" style="position:absolute;margin:0;left:' + left + 'px;top:' + top + 'px;font-family:var(--display);font-size:120px;font-weight:700;color:var(--accent);opacity:0">✕</p>';


// Xu Shu panel (120,250,560x520), Seat 1 (1260,70,560x420); pile (1000,250); discard zone (780,600,360x190).
const XS = { x: 540, y: 500 }, PILE = { x: 1000, y: 250 }, DZ = { x: 960, y: 715 };
const XB = (i) => ({ x: 120 + 36 + i * 56 + 48, y: 250 + 340 + 65 }), SB = (i) => ({ x: 1260 + 36 + i * 56 + 48, y: 70 + 260 + 65 });
kit.scene('demo', {
  init(kit) {
    let xb = ''; for (let i = 0; i < 4; i++) xb += BACK('demo-x' + i, 36 + i * 56, 340);
    let sb = ''; for (let i = 0; i < 4; i++) sb += BACK('demo-sb' + i, 36 + i * 56, 260);
    kit.stage.append(kit.h('<div class="ground">' +
      PANEL('demo-xs', 120, 250, 560, 520, T.owner, PIPS(3, [2], 'p'), '<div class="chip" style="left:36px;top:218px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:218px;opacity:0">' + T.skill + '</div>' + LBL('demo-hx', 'left:36px;top:290px') + xb) +
      PANEL('demo-sp', 1260, 70, 560, 420, T.s1, PIPS(4, [], 'q'), LBL('demo-hs', 'left:36px;top:210px') + sb) +
      '<div class="ring demo-ring" style="left:1244px;top:54px;width:592px;height:452px;opacity:0"></div>' +
      '<p class="lbl demo-ph" style="position:absolute;margin:0;left:120px;top:200px;width:560px;color:var(--accent);opacity:0">' + T.phase + '</p>' +
      '<p class="lbl" style="position:absolute;margin:0;left:820px;top:110px;width:360px;text-align:center">' + T.pile + '</p>' +
      '<div class="sha bk demo-pile"></div><div class="sha bk demo-dr0"></div><div class="sha bk demo-dr1"></div><div class="sha bk demo-dr2"></div>' +
      '<div class="zone" style="left:780px;top:600px;width:360px;height:190px"><p>' + T.disc + '</p></div>' +
      CARD('demo-f1', '♠', '7', false) + CARD('demo-f2', '♥', '4', true) + CARD('demo-f3', '♣', '9', false) +
      '<p class="lbl demo-basic" style="position:absolute;margin:0;left:780px;top:560px;width:360px;text-align:center;color:var(--accent);opacity:0">' + T.basic + '</p>' +
      POP('demo-heal', 520, 130, '+1') + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.ring = g('.demo-ring'); this.ph = g('.demo-ph'); this.pile = g('.demo-pile'); this.basic = g('.demo-basic'); this.heal = g('.demo-heal'); this.p2 = g('.demo-p2');
    this.hx = grab(kit, '.demo-hx'); this.hs = grab(kit, '.demo-hs'); this.x = [0, 1, 2, 3].map((i) => g('.demo-x' + i)); this.s = [0, 1, 2, 3].map((i) => g('.demo-sb' + i));
    this.f = [1, 2, 3].map((i) => g('.demo-f' + i)); this.dr = [0, 1, 2].map((i) => g('.demo-dr' + i)); this.cp = grabCaps(kit, 4);
  },
  render(t) {
    // beat 1: Play Phase, Recommendation lights
    this.ph.opacity = eo(seg(t, 0.0, 0.3)) * (1 - eio(seg(t, 1.2, 1.5)));
    this.lit.opacity = eo(seg(t, 0.2, 0.5)) * (1 - eio(seg(t, 6.9, 7.2)));
    place(this.pile, PILE.x, PILE.y, 0.8, 0);
    // beat 2: three cards leave his hand for the Discard Pile, face up
    for (let i = 0; i < 3; i++) {
      const t0 = 1.5 + i * 0.2, m = eio(seg(t, t0, t0 + 0.8)), from = XB(i + 1), to = { x: DZ.x - 90 + i * 90, y: DZ.y };
      const p = flight(from, to, m, 70);
      place(this.f[i], p.x, p.y, lerp(0.7, 0.8, m), 0);
      this.f[i].opacity = t < t0 ? 0 : 1;
      this.x[i + 1].opacity = t < t0 ? 1 : 0;
    }
    this.hx.textContent = T.hand + (t < 1.5 ? ' 4' : ' 1');
    this.basic.opacity = eo(seg(t, 3.0, 3.3)) * (1 - eio(seg(t, 7.0, 7.4)));
    // beat 3: Seat 1 is chosen and draws 3
    this.ring.opacity = eo(seg(t, 3.2, 3.5)) * (1 - eio(seg(t, 7.2, 7.5)));
    // beat 3b: three cards fly from the Draw Pile to Seat 1
    for (let i = 0; i < 3; i++) {
      const t0 = 4.2 + i * 0.2, d = eio(seg(t, t0, t0 + 0.8)), p = flight(PILE, SB(i + 1), d, 50);
      place(this.dr[i], p.x, p.y, lerp(0.8, 0.7, d), 0);
      this.dr[i].opacity = t < t0 || t >= t0 + 0.8 ? 0 : 1;
      this.s[i + 1].opacity = t < t0 + 0.8 ? 0 : 1;
    }
    this.s[0].opacity = 1;
    this.hs.textContent = T.hand + (t < 4.2 + 0.8 ? ' 1' : t < 4.2 + 0.4 + 0.8 ? ' 2' : t < 4.2 + 0.8 + 0.8 ? ' 3' : ' 4');
    // beat 4: three cards of one type: he recovers 1 HP
    this.p2.opacity = eo(seg(t, 6.1, 6.3));
    popAt(this.heal, t, 6.1);
    showCaps(this.cp, t, [[0.0, 0.4, 1.4, 1.7], [1.5, 1.9, 3.1, 3.4], [3.2, 3.6, 6.0, 6.3], [6.1, 6.5, 99, 100]]);
  },
});
