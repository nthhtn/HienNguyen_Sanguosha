// Hãm trận (Gao Shun, Qun). The text of scene-demo.js. HP, seats and cards are made up and are listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const T = {"owner": "Cao Thuận", "s1": "Người chơi 1", "s2": "Người chơi 2", "hp": "Sinh lực", "hand": "Bài trên tay", "disc": "Chồng bài bỏ", "armor": "Giáp", "ignore": "Bỏ qua giáp và tầm", "limit": "Sát vào Người chơi 2: 0 / 1", "boost": "Tăng sát thương", "wine": "Tửu", "whoSize": 48, "skill": "Hãm trận", "c1": "Cao Thuận dùng Hãm trận, đấu điểm với Người chơi 2", "c2": "Thắng: 13 lớn hơn 5", "c3": "Với Người chơi 2: bỏ qua giáp và tầm", "c4": "Sát vào Người chơi 2 trúng, bỏ qua giáp", "c5": "Không giới hạn số Sát vào Người chơi 2"};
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


// Gao Shun panel (120,250,560x440); Seat 2 (1260,70,560x420); compete cards meet at (860,360) and (1060,360); Discard Pile zone (780,600,360x190).
const GS = { x: 540, y: 480 }, S2 = { x: 1700, y: 250 }, A = { x: 860, y: 360 }, B = { x: 1060, y: 360 }, DZ = { x: 960, y: 715 };
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      PANEL('demo-gs', 120, 250, 560, 440, T.owner, PIPS(4, [], 'p'), '<div class="chip" style="left:36px;top:218px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:218px;opacity:0">' + T.skill + '</div><p class="lbl" style="left:36px;top:310px">' + T.limit + '</p>') +
      PANEL('demo-s2', 1260, 70, 560, 420, T.s2, PIPS(4, [], 'q'), '<p class="lbl" style="left:36px;top:210px">' + T.armor + '</p><div class="tray" style="left:36px;top:250px;width:96px;height:130px"></div><div class="chip lit demo-ig" style="left:170px;top:290px;opacity:0">' + T.ignore + '</div>') +
      '<div class="zone" style="left:780px;top:600px;width:360px;height:190px"><p>' + T.disc + '</p></div>' +
      '<div class="sha bk demo-ka"></div><div class="sha bk demo-kb"></div>' + CARD('demo-fa', '♠', 'K', false) + CARD('demo-fb', '♥', '5', true) +
      POP('demo-cmp', 910, 140, '13 > 5') + CARD('demo-s1c', '♠', '7', false) + CARD('demo-s2c', '♣', '9', false) + POP('demo-dmg', 1660, 150, '-1') + CAPS(5) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.ig = g('.demo-ig'); this.ka = g('.demo-ka'); this.kb = g('.demo-kb'); this.fa = g('.demo-fa'); this.fb = g('.demo-fb'); this.cmp = g('.demo-cmp');
    this.c1 = g('.demo-s1c'); this.c2 = g('.demo-s2c'); this.dmg = g('.demo-dmg'); this.q3 = g('.demo-q3'); this.s2 = g('.demo-s2'); this.cap = grabCaps(kit, 5);
  },
  render(t) {
    this.lit.opacity = eo(seg(t, 0.1, 0.4)) * (1 - eio(seg(t, 7.3, 7.6)));
    // beat 1: both put a card face down in the middle; beat 2: they turn, 13 beats 5, both are discarded
    const m = eio(seg(t, 0.3, 1.4)), fm = eio(seg(t, 1.7, 2.3)), sx = Math.abs(1 - 2 * fm), d = eio(seg(t, 3.0, 3.8));
    const pa = t < 3.0 ? flight(GS, A, m, 50) : flight(A, DZ, d, 40), pb = t < 3.0 ? flight(S2, B, m, 50) : flight(B, { x: DZ.x + 40, y: DZ.y }, d, 40);
    place(this.ka, pa.x, pa.y, 0.75, 0, sx); place(this.kb, pb.x, pb.y, 0.75, 0, sx); place(this.fa, pa.x, pa.y, 0.75, 0, sx); place(this.fb, pb.x, pb.y, 0.75, 0, sx);
    const shown = t >= 0.3 && fm >= 0.5;
    this.ka.opacity = t >= 0.3 && !shown ? 1 : 0; this.kb.opacity = t >= 0.3 && !shown ? 1 : 0;
    this.fa.opacity = shown ? 1 : 0; this.fb.opacity = shown ? 1 : 0;
    popAt(this.cmp, t, 2.4);
    // beat 3: against Seat 2 his Sha ignore armor and distance
    this.ig.opacity = eo(seg(t, 3.4, 3.7));
    // beat 4: a Sha at Seat 2 hits, armor ignored; beat 5: a second Sha, no limit
    const a = eio(seg(t, 4.7, 5.6)), fa = flight(GS, S2, a, 60);
    place(this.c1, fa.x, fa.y, lerp(0.9, 0.74, a), lerp(0, 4, a)); this.c1.opacity = t < 4.7 ? 0 : 1 - eio(seg(t, 5.6, 5.9));
    const b = eio(seg(t, 6.2, 7.1)), fb = flight(GS, S2, b, 60);
    place(this.c2, fb.x, fb.y, lerp(0.9, 0.74, b), lerp(0, 4, b)); this.c2.opacity = t < 6.2 ? 0 : 1 - eio(seg(t, 7.1, 7.4));
    this.q3.opacity = 1 - eo(seg(t, 5.6, 5.8));
    this.s2.transform = 'translateX(' + shake(t, 5.6) + 'px)';
    popAt(this.dmg, t, 5.6);
    showCaps(this.cap, t, [[0.0, 0.4, 1.7, 2.0], [1.6, 2.0, 3.1, 3.4], [3.2, 3.6, 4.6, 4.9], [4.6, 5.0, 6.0, 6.3], [6.0, 6.4, 99, 100]]);
  },
});
