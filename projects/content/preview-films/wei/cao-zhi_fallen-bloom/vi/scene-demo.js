// Lạc anh (Cao Zhi, Wei) in the deck's order. The text of scene-demo.js. Ranks, suits, HP, hand sizes and seats are made up
// and are listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const T = {"owner": "Tào Thực", "other": "Người chơi 2", "hp": "Sinh lực", "skill": "Lạc anh", "hand": "Bài trên tay", "zone": "Chồng bài bỏ", "tag": "Chồng Tướng", "sha": "Sát", "wine": "Tửu", "boost": "Sát +1", "whoSize": 64, "c1": "Một người chơi khác bỏ một lá chuồn", "c2": "Tào Thực có thể dùng Lạc anh", "c3": "Tào Thực lấy lá đó vào bài trên tay", "c4": "Lá chuồn đã dùng thì không được lấy"};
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

const THEIR = (n, step) => { let h = ''; for (let i = 0; i < n; i++) h += '<div class="cback demo-tb' + i + '" style="left:' + (300 + i * step) + 'px;top:96px"></div>'; return h; };
const SLOT = { x: 1548, y: 461 }, SLOT2 = { x: 1600, y: 461 }, ZONEC = { x: 960, y: 590 }, HAND2 = { x: 448, y: 631 };
const SHA = (cls) => '<div class="sha ' + cls + '"><b style="font-size:80px">♣</b><span>9</span><span style="font-size:24px">' + T.sha + '</span></div>';
const CROSS = '<svg style="position:absolute;left:0;top:0" width="1920" height="1080"><path class="demo-x1" pathLength="1" d="M910 535 L1010 645" style="' + ARROW_STYLE + '"/><path class="demo-x2" pathLength="1" d="M1010 535 L910 645" style="' + ARROW_STYLE + '"/></svg>';
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      OWNER({ pips: PIPS(3, [], 'p'), hand: 2, backs: OWN_BACKS(2) }) +
      OTHER({ pips: PIPS(4, [], 'o'), hand: true, backs: THEIR(3, 52) }) + ZONE(T.zone) +
      '<div class="cback demo-nb" style="left:' + (140 + 260) + 'px;top:' + (220 + 346) + 'px"></div>' +
      '<div class="sha bk demo-a"></div>' + CARD('demo-af', '♣', '7', false) + '<div class="sha bk demo-b"></div>' + SHA('demo-bf') + CROSS + CAPS(4) + '</div>'));
    this.lit = grab(kit, '.demo-lit').style; this.h1 = grab(kit, '.demo-h1'); this.h2 = grab(kit, '.demo-h2'); this.nb = grab(kit, '.demo-nb').style;
    this.a = grab(kit, '.demo-a').style; this.af = grab(kit, '.demo-af').style; this.b = grab(kit, '.demo-b').style; this.bf = grab(kit, '.demo-bf').style;
    this.tb0 = grab(kit, '.demo-tb0').style; this.tb1 = grab(kit, '.demo-tb1').style;
    this.x1 = grab(kit, '.demo-x1').style; this.x2 = grab(kit, '.demo-x2').style; this.cap = grabCaps(kit, 4);
  },
  render(t) {
    // beat 1: Seat 2 discards a club card, which turns face up on the way to the Discard Pile
    const p1 = eio(seg(t, 0.3, 1.1)), fl1 = seg(t, 0.3, 0.7), s1 = Math.abs(1 - 2 * fl1);
    // beat 3: Cao Zhi takes it into his hand
    const p2 = eio(seg(t, 3.0, 3.8));
    const a = p2 > 0 ? { x: lerp(ZONEC.x, HAND2.x, p2), y: lerp(ZONEC.y, HAND2.y, p2) - Math.sin(Math.PI * p2) * 70 } : flight(SLOT, ZONEC, p1, 90);
    const sa = lerp(lerp(0.74, 0.9, p1), 0.74, p2);
    place(this.a, a.x, a.y, sa, p2 > 0 ? lerp(-4, 0, p2) : lerp(0, -4, p1), s1); place(this.af, a.x, a.y, sa, p2 > 0 ? lerp(-4, 0, p2) : lerp(0, -4, p1), s1);
    const gone = t >= 3.8;
    this.a.opacity = t < 0.3 || gone ? 0 : (fl1 < 0.5 ? 1 : 0); this.af.opacity = t < 0.3 || gone ? 0 : (fl1 < 0.5 ? 0 : 1);
    this.nb.opacity = gone ? 1 : 0; this.tb0.opacity = t < 0.3 ? 1 : 0; this.tb1.opacity = t < 4.6 ? 1 : 0;
    // beat 4: Seat 2 plays a club Sha, which stays on the Discard Pile
    const p3 = eio(seg(t, 4.6, 5.4)), fl3 = seg(t, 4.6, 5.0), s3 = Math.abs(1 - 2 * fl3), b = flight(SLOT2, ZONEC, p3, 90);
    place(this.b, b.x, b.y, lerp(0.74, 0.9, p3), lerp(0, 4, p3), s3); place(this.bf, b.x, b.y, lerp(0.74, 0.9, p3), lerp(0, 4, p3), s3);
    this.b.opacity = t < 4.6 ? 0 : (fl3 < 0.5 ? 1 : 0); this.bf.opacity = t < 4.6 ? 0 : (fl3 < 0.5 ? 0 : 1);
    this.x1.strokeDashoffset = 1 - eo(seg(t, 5.7, 6.0)); this.x2.strokeDashoffset = 1 - eo(seg(t, 5.9, 6.2));
    this.lit.opacity = eo(seg(t, 1.6, 2.0)) * (1 - eio(seg(t, 4.2, 4.5)));       // beat 2: the optional skill lights
    this.h1.textContent = T.hand + (gone ? ' 3' : ' 2');
    this.h2.textContent = T.hand + (t < 0.3 ? ' 3' : t < 4.6 ? ' 2' : ' 1');
    showCaps(this.cap, t, [[0.0, 0.4, 1.5, 1.8], [1.5, 1.9, 2.9, 3.2], [3.0, 3.4, 4.4, 4.7], [4.6, 5.0, 99, 100]]);
  },
});
