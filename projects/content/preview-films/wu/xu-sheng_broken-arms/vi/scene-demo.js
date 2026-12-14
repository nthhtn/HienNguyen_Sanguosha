// Broken Arms (Xu Sheng, Wu). The text of scene-demo.js. HP, seats and cards are made up and are listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const T = {"owner": "Từ Thịnh", "s2": "Người chơi 2", "hp": "Sinh lực", "hand": "Bài trên tay", "pile": "Chồng bài rút", "use": "Dùng", "dont": "Không", "down": "Mặt úp", "xlabel": "X = 3", "whoSize": 48, "skill": "Phá quân", "c1": "Từ Thịnh dùng Sát với Người chơi 2", "c2": "Người chơi 2 chịu 1 sát thương", "c3": "Phá quân: bắt lật mặt rồi rút bài", "c4": "Người chơi 2 bị lật mặt", "c5": "Rút 3 lá bài, bằng Sinh lực còn lại"};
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


// Xu Sheng panel (120,250,560x440); Seat 2 (1260,70,560x470); Draw Pile centre (1000,250).
const XS = { x: 540, y: 470 }, S2 = { x: 1700, y: 300 }, PILE = { x: 1000, y: 260 };
const SB = (i) => ({ x: 1260 + 36 + i * 56 + 48, y: 70 + 330 + 65 });
kit.scene('demo', {
  init(kit) {
    let sb = ''; for (let i = 0; i < 4; i++) sb += BACK('demo-sb' + i, 36 + i * 56, 330);
    kit.stage.append(kit.h('<div class="ground">' +
      PANEL('demo-xs', 120, 250, 560, 440, T.owner, PIPS(4, [], 'p'), '<div class="chip" style="left:36px;top:218px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:218px;opacity:0">' + T.skill + '</div>' +
        '<div class="chip demo-u1" style="left:36px;top:300px;opacity:0">' + T.use + '</div><div class="chip demo-u2" style="left:200px;top:300px;opacity:0">' + T.dont + '</div>') +
      PANEL('demo-s2', 1260, 70, 560, 470, T.s2, PIPS(4, [], 'q'), LBL('demo-hs', 'left:36px;top:290px') + sb) +
      '<div class="demo-cover" style="position:absolute;left:1260px;top:70px;width:560px;height:470px;border-radius:28px;background:rgba(0,0,0,0.55);opacity:0"></div>' +
      '<p class="lbl demo-down" style="position:absolute;margin:0;left:1260px;top:290px;width:560px;text-align:center;color:var(--accent);font-size:44px;opacity:0">' + T.down + '</p>' +
      '<p class="lbl" style="position:absolute;margin:0;left:860px;top:110px;width:280px;text-align:center">' + T.pile + '</p>' +
      '<div class="sha bk demo-pile"></div><div class="sha bk demo-dr0"></div><div class="sha bk demo-dr1"></div><div class="sha bk demo-dr2"></div>' +
      CARD('demo-sha', '♠', '7', false) + POP('demo-dmg', 1660, 150, '-1') +
      '<p class="demo-x" style="position:absolute;margin:0;left:640px;top:400px;font-family:var(--display);font-size:72px;font-weight:700;color:var(--accent);opacity:0">' + T.xlabel + '</p>' + CAPS(5) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.u1 = g('.demo-u1'); this.u2 = g('.demo-u2'); this.cover = g('.demo-cover'); this.down = g('.demo-down'); this.pile = g('.demo-pile'); this.sha = g('.demo-sha'); this.dmg = g('.demo-dmg'); this.x = g('.demo-x');
    this.s2 = g('.demo-s2'); this.q3 = g('.demo-q3'); this.hs = grab(kit, '.demo-hs'); this.sb = [0, 1, 2, 3].map((i) => g('.demo-sb' + i)); this.dr = [0, 1, 2].map((i) => g('.demo-dr' + i)); this.cap = grabCaps(kit, 5);
  },
  render(t) {
    place(this.pile, PILE.x, PILE.y, 0.8, 0);
    // beat 1: Xu Sheng plays Sha at Seat 2
    const a = eio(seg(t, 0.2, 1.2)), fa = flight(XS, S2, a, 70);
    place(this.sha, fa.x, fa.y, lerp(0.9, 0.74, a), lerp(0, 5, a));
    this.sha.opacity = t < 0.2 ? 0 : 1 - eio(seg(t, 1.3, 1.6));
    // beat 2: it hits, HP 4 -> 3
    this.q3.opacity = 1 - eo(seg(t, 1.5, 1.7));
    this.s2.transform = 'translateX(' + shake(t, 1.5) + 'px)';
    popAt(this.dmg, t, 1.5);
    // beat 3: Broken Arms lights, Use is chosen
    this.lit.opacity = eo(seg(t, 2.8, 3.1)) * (1 - eio(seg(t, 7.2, 7.5)));
    const o = eo(seg(t, 3.0, 3.3));
    this.u1.opacity = o * (1 - eio(seg(t, 5.0, 5.3))); this.u2.opacity = o * (1 - 0.55 * eo(seg(t, 3.8, 4.0))) * (1 - eio(seg(t, 5.0, 5.3)));
    const chosen = t >= 3.7;
    this.u1.background = chosen ? 'var(--accent)' : 'transparent'; this.u1.color = chosen ? 'var(--ground)' : 'inherit'; this.u1.borderColor = chosen ? 'var(--accent)' : '';
    // beat 4: Seat 2's General is flipped
    this.cover.opacity = eo(seg(t, 4.4, 4.8)); this.down.opacity = eo(seg(t, 4.5, 4.9));
    // beat 5: X = its HP, so it draws 3
    this.x.opacity = eo(seg(t, 5.6, 5.9)) * (1 - eio(seg(t, 7.4, 7.7)));
    for (let i = 0; i < 3; i++) {
      const t0 = 5.9 + i * 0.25, d = eio(seg(t, t0, t0 + 0.8)), p = flight(PILE, SB(i + 1), d, 60);
      place(this.dr[i], p.x, p.y, lerp(0.8, 0.7, d), 0);
      this.dr[i].opacity = t < t0 || t >= t0 + 0.8 ? 0 : 1;
      this.sb[i + 1].opacity = t < t0 + 0.8 ? 0 : 1;
    }
    this.sb[0].opacity = 1;
    this.hs.textContent = T.hand + (t < 6.7 ? ' 1' : t < 6.95 ? ' 2' : t < 7.2 ? ' 3' : ' 4');
    showCaps(this.cap, t, [[0.0, 0.4, 1.3, 1.6], [1.4, 1.8, 2.7, 3.0], [2.8, 3.2, 4.3, 4.6], [4.4, 4.8, 5.5, 5.8], [5.6, 6.0, 99, 100]]);
  },
});
