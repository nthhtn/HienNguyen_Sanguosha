// Tửu thi (Cao Zhi, Wei) in the deck's order. The text of scene-demo.js. Ranks, suits, HP, hand sizes and seats are made up
// and are listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const T = {"owner": "Tào Thực", "other": "Người chơi 2", "hp": "Sinh lực", "skill": "Tửu thi", "hand": "Bài trên tay", "zone": "Chồng bài bỏ", "tag": "Chồng Tướng", "sha": "Sát", "wine": "Tửu", "boost": "Sát +1", "whoSize": 64, "c1": "Mặt Tướng của Tào Thực đang ngửa", "c2": "Lật mặt úp: dùng Tửu", "c3": "Tửu: Sát kế tiếp gây thêm 1 sát thương", "c4": "Tào Thực chịu sát thương lúc đang úp", "c5": "Sau sát thương, Tào Thực có thể lật ngửa lại"};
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

const WINE = (cls) => '<div class="sha ' + cls + '"><b style="font-size:40px">' + T.wine + '</b></div>';
const OWNER2 = OWNER({ pips: PIPS(3, [], 'p') }).replace(/<\/div>$/, '<div class="chip lit demo-lit2" style="left:36px;top:290px">' + T.boost + '</div></div>').replace('height:340px', 'height:390px');
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' + OWNER2 + OTHER({ pips: PIPS(4, [], 'o') }) +
      '<div class="chip demo-tag" style="left:140px;top:628px">' + T.tag + '</div>' + WINE('demo-w') + TO_OWNER + DMG(580, 330) + CAPS(5) + '</div>'));
    this.s1 = grab(kit, '.demo-s1').style; this.lit = grab(kit, '.demo-lit').style; this.lit2 = grab(kit, '.demo-lit2').style; this.tag = grab(kit, '.demo-tag').style;
    this.w = grab(kit, '.demo-w').style; this.pip = grab(kit, '.demo-p2').style; this.dmg = grab(kit, '.demo-dmg').style;
    this.sh = grab(kit, '.demo-sh').style; this.hd = grab(kit, '.demo-hd').style; this.cap = grabCaps(kit, 5);
  },
  render(t) {
    // beat 2: he flips face down; beat 5: after the damage he flips face up (the panel and its tag follow)
    const down = seg(t, 1.5, 2.1), up = seg(t, 6.2, 6.8), sx = t < 4 ? Math.abs(1 - 2 * down) : Math.abs(1 - 2 * up);
    const isDown = (t >= 1.5 + 0.3 && t < 6.2 + 0.3);
    const t4 = 4.5;                                                     // beat 4: Seat 2 hits him while he is face down
    this.s1.transform = 'translateX(' + shake(t, t4) + 'px) scaleX(' + sx + ')';
    this.s1.opacity = isDown ? 0.55 : 1;
    this.tag.opacity = eo(seg(t, 2.0, 2.3)) * (1 - eio(seg(t, 6.6, 6.9)));
    this.lit.opacity = Math.max(eo(seg(t, 1.4, 1.8)) * (1 - eio(seg(t, 3.4, 3.8))), eo(seg(t, 5.9, 6.2)));
    // beat 3: the Wine is used (no card from the hand) and boosts the next Sha
    const p = eio(seg(t, 2.3, 3.0)), w = flight({ x: 730, y: 430 }, { x: 960, y: 590 }, p, 60);
    place(this.w, w.x, w.y, lerp(0.74, 0.9, p), lerp(0, 3, p));
    this.w.opacity = eo(seg(t, 2.3, 2.5)) * (1 - eio(seg(t, 4.0, 4.4)));
    this.lit2.opacity = eo(seg(t, 3.0, 3.4)) * (1 - eio(seg(t, 4.0, 4.4)));
    drawArrow(this.sh, this.hd, t, t4 - 0.2, t4 + 1.0);
    this.pip.opacity = 1 - eo(seg(t, t4 + 0.1, t4 + 0.3));
    popAt(this.dmg, t, t4);
    showCaps(this.cap, t, [[0.0, 0.4, 1.4, 1.7], [1.5, 1.9, 2.4, 2.7], [2.9, 3.3, 4.3, 4.6], [4.4, 4.8, 5.9, 6.2], [6.1, 6.5, 99, 100]]);
  },
});
