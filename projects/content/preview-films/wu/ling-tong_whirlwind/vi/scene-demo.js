// Whirlwind (Ling Tong, Wu). The text of scene-demo.js. HP, seats and cards are made up and are listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const T = {"owner": "Lăng Thống", "s2": "Người chơi 2", "s3": "Người chơi 3", "hp": "Sinh lực", "equip": "Trang bị", "disc": "Chồng bài bỏ", "weapon": "Vũ khí", "brk": "Quá Hà Sách Kiều", "opt1": "Tấn công", "opt2": "Gây sát thương", "whoSize": 48, "skill": "Toàn phong", "c1": "Người chơi 2 dùng Quá Hà Sách Kiều với Lăng Thống", "c2": "Lăng Thống mất bài trang bị", "c3": "Toàn phong: chọn tấn công hoặc gây sát thương", "c4": "Tấn công Người chơi 3, không cần lá Sát", "c5": "Người chơi 3 mất 1 Sinh lực"};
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


// Ling Tong panel (120,250,560x500); Seat 2 (1260,70,560x230); Seat 3 (1260,430,560x330); Discard Pile zone (780,600,360x190).
const LT = { x: 540, y: 460 }, S2 = { x: 1700, y: 170 }, S3 = { x: 1700, y: 600 }, WP = { x: 120 + 36 + 65, y: 250 + 410 }, DZ = { x: 960, y: 720 };
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      PANEL('demo-lt', 120, 250, 560, 500, T.owner, PIPS(4, [], 'p'), '<div class="chip" style="left:36px;top:218px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:218px;opacity:0">' + T.skill + '</div><p class="lbl" style="left:36px;top:290px">' + T.equip + '</p><div class="tray" style="left:36px;top:330px;width:130px;height:130px"></div>' +
        '<div class="chip demo-o1" style="left:230px;top:330px;opacity:0">' + T.opt1 + '</div><div class="chip demo-o2" style="left:230px;top:400px;opacity:0">' + T.opt2 + '</div>') +
      PANEL('demo-a', 1260, 70, 560, 230, T.s2, PIPS(4, [], 'o'), '') +
      PANEL('demo-b', 1260, 430, 560, 330, T.s3, PIPS(4, [], 'q'), '') +
      '<div class="zone" style="left:780px;top:600px;width:360px;height:190px"><p>' + T.disc + '</p></div>' +
      TOOL('demo-brk', T.brk) + TOOL('demo-wp', T.weapon) + CARD('demo-sha', '♠', '7', false) + POP('demo-dmg', 1660, 470, '-1') + CAPS(5) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.o1 = g('.demo-o1'); this.o2 = g('.demo-o2'); this.brk = g('.demo-brk'); this.wp = g('.demo-wp'); this.sha = g('.demo-sha'); this.dmg = g('.demo-dmg');
    this.q3 = g('.demo-q3'); this.b = g('.demo-b'); this.lt = g('.demo-lt'); this.cap = grabCaps(kit, 5);
  },
  render(t) {
    // beat 1: Seat 2 plays Break at Ling Tong
    const a = eio(seg(t, 0.2, 1.2)), fa = flight(S2, LT, a, 60);
    place(this.brk, fa.x, fa.y, lerp(0.74, 0.9, a), 0);
    this.brk.opacity = t < 0.2 ? 0 : 1 - eio(seg(t, 1.3, 1.7));
    // the weapon sits in his equipment, then leaves for the Discard Pile (beat 2)
    const w = eio(seg(t, 1.7, 2.7)), fw = flight(WP, DZ, w, 70);
    place(this.wp, fw.x, fw.y, lerp(0.7, 0.8, w), 0);
    this.wp.opacity = 1;
    this.lt.transform = 'translateX(' + shake(t, 1.7) + 'px)';
    // beat 3: Whirlwind lights, two options show
    this.lit.opacity = eo(seg(t, 3.0, 3.3)) * (1 - eio(seg(t, 7.2, 7.5)));
    const o = eo(seg(t, 3.2, 3.6));
    this.o1.opacity = o; this.o2.opacity = o * (1 - 0.55 * eo(seg(t, 4.6, 4.8)));
    const chosen = t >= 4.4;
    this.o1.background = chosen ? 'var(--accent)' : 'transparent'; this.o1.color = chosen ? 'var(--ground)' : 'inherit'; this.o1.borderColor = chosen ? 'var(--accent)' : '';
    // beat 4: a Sha with no card flies to Seat 3
    const c = eio(seg(t, 4.8, 5.8)), fc = flight(LT, S3, c, 80);
    place(this.sha, fc.x, fc.y, lerp(0.9, 0.74, c), lerp(0, 6, c));
    this.sha.opacity = t < 4.8 ? 0 : 1 - eio(seg(t, 5.8, 6.1));
    // beat 5: Seat 3 takes 1 damage
    this.q3.opacity = 1 - eo(seg(t, 6.2, 6.4));
    this.b.transform = 'translateX(' + shake(t, 6.2) + 'px)';
    popAt(this.dmg, t, 6.2);
    showCaps(this.cap, t, [[0.0, 0.4, 1.5, 1.8], [1.6, 2.0, 2.9, 3.2], [3.0, 3.4, 4.3, 4.6], [4.4, 4.8, 6.1, 6.4], [6.2, 6.6, 99, 100]]);
  },
});
