// Bổ ích (Wu Guotai, Wu). The text of scene-demo.js. HP, seats and cards are made up and are listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const T = {"owner": "Ngô Quốc Thái", "s1": "Người chơi 1", "s2": "Người chơi 2", "s3": "Người chơi 3", "s4": "Người chơi 4", "hp": "Sinh lực", "hand": "Bài trên tay", "equip": "Trang bị", "disc": "Chồng bài bỏ", "phase": "Giai đoạn ra bài", "dying": "Hấp hối", "brk": "Quá Hà Sách Kiều", "badge": "1 < 2", "whoSize": 44, "skill": "Bổ ích", "c1": "Người chơi 3 hấp hối; Ngô Quốc Thái dùng Bổ ích", "c2": "Lật cho xem một lá bài trên tay của người đó", "c3": "Không phải lá Cơ bản: bị bỏ", "c4": "Người chơi 3 hồi 1 Sinh lực", "c5": "Nếu là lá Cơ bản, người đó giữ lại lá bài"};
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


// Wu Guotai panel (120,250,560x300); Seat 3 (1260,70,560x330), Seat 4 (1260,430,560x330); Discard Pile zone (780,600,360x190).
const WG = { x: 540, y: 400 }, DZ = { x: 960, y: 720 }, MID = { x: 960, y: 400 };
const HB = (top, i) => ({ x: 1260 + 36 + i * 56 + 48, y: top + 235 + 65 });
kit.scene('demo', {
  init(kit) {
    const backs = (pre) => { let h = ''; for (let i = 0; i < 3; i++) h += BACK(pre + i, 36 + i * 56, 235); return h; };
    kit.stage.append(kit.h('<div class="ground">' +
      PANEL('demo-wg', 120, 250, 560, 300, T.owner, PIPS(3, [], 'p'), '<div class="chip" style="left:36px;top:218px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:218px;opacity:0">' + T.skill + '</div>') +
      PANEL('demo-s3', 1260, 40, 560, 370, T.s3, PIPS(3, [0, 1, 2], 'o'), LBL('demo-h3', 'left:36px;top:200px') + backs('demo-x') + '<p class="lbl demo-d3" style="left:300px;top:110px;color:var(--accent);font-size:30px">' + T.dying + '</p>') +
      PANEL('demo-s4', 1260, 420, 560, 370, T.s4, PIPS(3, [0, 1, 2], 'q'), LBL('demo-h4', 'left:36px;top:200px') + backs('demo-y') + '<p class="lbl" style="left:300px;top:110px;color:var(--accent);font-size:30px">' + T.dying + '</p>') +
      '<div class="zone" style="left:780px;top:600px;width:360px;height:190px"><p>' + T.disc + '</p></div>' +
      '<div class="sha bk demo-pk"></div>' + TOOL('demo-brk', T.brk) + '<div class="sha bk demo-pk2"></div>' + CARD('demo-sha', '♠', '7', false) + POP('demo-heal', 1660, 140, '+1') + CAPS(5) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.pk = g('.demo-pk'); this.brk = g('.demo-brk'); this.pk2 = g('.demo-pk2'); this.sha = g('.demo-sha'); this.heal = g('.demo-heal'); this.d3 = g('.demo-d3'); this.p0 = g('.demo-o0');
    this.h3 = grab(kit, '.demo-h3'); this.h4 = grab(kit, '.demo-h4'); this.x = [0, 1, 2].map((i) => g('.demo-x' + i)); this.y = [0, 1, 2].map((i) => g('.demo-y' + i)); this.cap = grabCaps(kit, 5);
  },
  render(t) {
    // beat 1: Seat 3 is dying, Amend lights
    this.d3.opacity = eo(seg(t, 0.1, 0.4)) * (1 - eo(seg(t, 4.9, 5.1)));
    this.lit.opacity = eo(seg(t, 0.8, 1.1)) * (1 - eio(seg(t, 7.2, 7.5)));
    // beat 2: a random hand card of Seat 3 is revealed (a Tool); beat 3: not Basic, so it is discarded
    const from = HB(40, 1);
    const r = eio(seg(t, 1.6, 2.4)), fr = flight(from, MID, r, 40), flip = eio(seg(t, 2.4, 2.8)), sx = Math.abs(1 - 2 * flip);
    const d = eio(seg(t, 3.4, 4.4)), fd = flight(MID, DZ, d, 50);
    const pos = t < 3.4 ? fr : fd;
    place(this.pk, pos.x, pos.y, lerp(0.7, 0.9, r) * (1 - 0.1 * d), 0, sx); place(this.brk, pos.x, pos.y, lerp(0.7, 0.9, r) * (1 - 0.1 * d), 0, sx);
    this.pk.opacity = t >= 1.6 && flip < 0.5 ? 1 : 0;
    this.brk.opacity = t >= 1.6 && flip >= 0.5 ? 1 : 0;
    this.x[1].opacity = t < 1.6 ? 1 : 0;
    this.h3.textContent = T.hand + (t < 1.6 ? ' 3' : ' 2');
    // beat 4: Seat 3 recovers 1 HP
    this.p0.opacity = eo(seg(t, 4.7, 4.9));
    popAt(this.heal, t, 4.7);
    // beat 5: Seat 4's revealed card is Basic: it goes back to its hand
    const from4 = HB(420, 1), r4 = eio(seg(t, 6.0, 6.7)), f4 = flight(from4, MID, r4, 40), flip4 = eio(seg(t, 6.7, 7.0)), sx4 = Math.abs(1 - 2 * flip4), back = eio(seg(t, 7.4, 8.2));
    const p4 = t < 7.4 ? f4 : flight(MID, from4, back, 40);
    place(this.pk2, p4.x, p4.y, lerp(0.7, 0.9, r4) * (1 - 0.2 * back), 0, sx4); place(this.sha, p4.x, p4.y, lerp(0.7, 0.9, r4) * (1 - 0.2 * back), 0, sx4);
    this.pk2.opacity = t >= 6.0 && t < 8.2 && flip4 < 0.5 ? 1 : 0;
    this.sha.opacity = t >= 6.0 && t < 8.2 && flip4 >= 0.5 ? 1 : 0;
    this.y[1].opacity = t >= 6.0 && t < 8.2 ? 0 : 1;
    showCaps(this.cap, t, [[0.0, 0.4, 1.5, 1.8], [1.6, 2.0, 3.1, 3.4], [3.3, 3.7, 4.5, 4.8], [4.6, 5.0, 5.9, 6.2], [6.0, 6.4, 99, 100]]);
  },
});
