// Tâm chiến (Ma Su, Shu). The text of scene-demo.js. HP, hands, seats and ranks are made up and are listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const T = {"owner": "Mã Tốc", "s2": "Người chơi 2", "hp": "Sinh lực", "hand": "Bài trên tay", "pile": "Chồng bài rút", "disc": "Chồng bài bỏ", "equip": "Trang bị", "out": "Trận vong", "whoSize": 48, "skill": "Tâm chiến", "c1": "Bài trên tay (5) nhiều hơn Sinh lực tối đa (3): dùng Tâm chiến", "c2": "Xem 3 lá trên cùng bộ bài", "c3": "Lật các lá Cơ ♥ cho mọi người thấy và lấy vào tay", "c4": "Xếp lại lá còn lại lên trên bộ bài"};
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


// Ma Su panel (120,250,560x520); hand backs at left 36 + i*56, top 340. Draw pile centre (1500,260); the row of three at y 540.
const MS = { x: 540, y: 500 }, PILE = { x: 1500, y: 260 };
const ROW = [{ x: 1100, y: 560 }, { x: 1320, y: 560 }, { x: 1540, y: 560 }];
const SLOT = (i) => ({ x: 120 + 36 + i * 56 + 48, y: 250 + 340 + 65 });
kit.scene('demo', {
  init(kit) {
    let backs = ''; for (let i = 0; i < 7; i++) backs += BACK('demo-b' + i, 36 + i * 56, 340);
    kit.stage.append(kit.h('<div class="ground">' +
      PANEL('demo-ms', 120, 250, 560, 520, T.owner, PIPS(3, [], 'p'), '<div class="chip" style="left:36px;top:218px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:218px;opacity:0">' + T.skill + '</div>' + LBL('demo-h', 'left:36px;top:290px') + backs) +
      POP('demo-badge', 440, 120, '5 > 3') +
      '<p class="lbl" style="position:absolute;margin:0;left:1360px;top:60px;width:280px;text-align:center">' + T.pile + '</p>' +
      '<div class="sha bk demo-pile"></div>' +
      '<div class="sha bk demo-k0"></div><div class="sha bk demo-k1"></div><div class="sha bk demo-k2"></div>' +
      CARD('demo-f0', '♥', '7', true) + CARD('demo-f1', '♠', '4', false) + CARD('demo-f2', '♥', 'Q', true) + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.badge = g('.demo-badge'); this.pile = g('.demo-pile'); this.h = grab(kit, '.demo-h');
    this.k = [0, 1, 2].map((i) => g('.demo-k' + i)); this.f = [0, 1, 2].map((i) => g('.demo-f' + i)); this.b = [0, 1, 2, 3, 4, 5, 6].map((i) => g('.demo-b' + i)); this.cap = grabCaps(kit, 4);
  },
  render(t) {
    // beat 1: hand 5 > max HP 3, the skill lights
    this.badge.opacity = eo(seg(t, 0.2, 0.5)) * (1 - eio(seg(t, 1.3, 1.6)));
    this.badge.transform = 'translateY(' + lerp(10, 0, eo(seg(t, 0.2, 0.5))) + 'px)';
    this.lit.opacity = eo(seg(t, 0.3, 0.6)) * (1 - eio(seg(t, 5.6, 5.9)));
    this.b.forEach((s, i) => { s.opacity = i < 5 ? 1 : (t >= 4.5 ? 1 : 0); });
    this.h.textContent = T.hand + (t < 4.5 ? ' 5' : ' 7');
    place(this.pile, PILE.x, PILE.y, 0.8, 0);
    // beat 2: the top three cards lift off the pile, turn face up in a row
    for (let i = 0; i < 3; i++) {
      const t0 = 1.5 + i * 0.12, a = eio(seg(t, t0, t0 + 0.7)), fl = eio(seg(t, t0 + 0.7, t0 + 1.1)), sx = Math.abs(1 - 2 * fl);
      let pos = flight(PILE, ROW[i], a, 40), sc = lerp(0.8, 0.95, a);
      // beat 3: hearts (cards 0 and 2) go to the hand; beat 4: the spade goes back on top
      let o = 1, fo = 1;
      if (i !== 1) {
        const m = eio(seg(t, 3.7 + (i === 2 ? 0.15 : 0), 4.5 + (i === 2 ? 0.15 : 0)));
        pos = m > 0 ? flight(ROW[i], SLOT(5 + (i === 2 ? 1 : 0)), m, 60) : pos; sc = m > 0 ? lerp(0.95, 0.7, m) : sc;
        o = t >= 4.5 + (i === 2 ? 0.15 : 0) ? 0 : 1;
      } else {
        const r = eio(seg(t, 5.2, 6.0));
        pos = r > 0 ? flight(ROW[1], PILE, r, 50) : pos; sc = r > 0 ? lerp(0.95, 0.8, r) : sc;
        o = t >= 6.0 ? 0 : 1;
      }
      const back = t < t0 ? 0 : (fl < 0.5 ? 1 : 0), face = t < t0 ? 0 : (fl < 0.5 ? 0 : 1);
      place(this.k[i], pos.x, pos.y, sc, 0, sx); this.k[i].opacity = back * o;
      place(this.f[i], pos.x, pos.y, sc, 0, sx); this.f[i].opacity = face * o;
      this.f[i].outline = i !== 1 && t >= 3.2 ? '6px solid var(--accent)' : 'none';
    }
    showCaps(this.cap, t, [[0.0, 0.4, 1.4, 1.7], [1.6, 2.0, 3.1, 3.4], [3.2, 3.6, 5.0, 5.3], [5.2, 5.6, 99, 100]]);
  },
});
