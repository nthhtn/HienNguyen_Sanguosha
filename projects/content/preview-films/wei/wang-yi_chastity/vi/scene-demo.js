// Chastity (Wang Yi, Wei). Cards, HP and seats are made up and listed as such in the hand-over.
const T = {"owner":"Vương Dị","skill":"Trinh liệt","hp":"Sinh lực","zone":"Chồng bài bỏ","judgment":"Phán xét","pile":"Chồng bài rút","capture":"Lạc Bất Tư Thục","play":"Giai đoạn ra bài","whoSize":56,"c1":"Lá phán xét của bà được lật","c2":"Trinh liệt: lật lá phán xét thứ hai","c3":"Lá thứ hai là lá phán xét","c4":"Cơ: bà giữ giai đoạn ra bài"};
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIPS = (n, tag) => { let h = ''; for (let i = 0; i < n; i++) h += '<span class="pip"><i class="demo-' + tag + i + '"></i></span>'; return h; };
const SLOT = (n) => ({ x: 224 + 112 * n, y: 631 });
const grab = (kit, sel) => kit.stage.querySelector(sel);
const showCaps = (caps, t, win) => win.forEach((w, i) => { const a = eo(seg(t, w[0], w[1])); caps[i].opacity = a * (1 - eio(seg(t, w[2], w[3]))); caps[i].transform = 'translateY(' + lerp(18, 0, a) + 'px)'; });
const fade = (t, a, b, c, d) => eo(seg(t, a, b)) * (1 - eio(seg(t, c, d)));
const shake = (t, t0) => (t > t0 ? Math.sin((t - t0) * 55) * 14 * (1 - seg(t, t0, t0 + 0.6)) : 0);
const popAt = (st, t, t0) => { st.opacity = eo(seg(t, t0, t0 + 0.2)) * (1 - eio(seg(t, t0 + 0.9, t0 + 1.3))); st.transform = 'translateY(' + lerp(0, -50, eo(seg(t, t0, t0 + 1.2))) + 'px)'; };
const LINE = 'fill:none;stroke:var(--accent);stroke-width:8;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 1;stroke-dashoffset:1;opacity:0';
const PATH = (cls, d) => '<path class="' + cls + '" pathLength="1" d="' + d + '" style="' + LINE + '"/>';
const drawLine = (st, t, a, b, fadeAt) => { st.strokeDashoffset = 1 - eo(seg(t, a, b)); st.opacity = t < a ? 0 : 1 - eio(seg(t, fadeAt, fadeAt + 0.4)); };
const RED = (cls, glyph, rank) => '<div class="sha ' + cls + '"><b class="red" style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const BK = (cls) => '<div class="sha bk ' + cls + '"></div>';
const CHIP = (cls, x, y, text, lit) => '<div class="chip' + (lit ? ' lit' : '') + ' ' + cls + '" style="left:' + x + 'px;top:' + y + 'px">' + text + '</div>';
const CAPS = (n) => { let h = ''; for (let i = 1; i <= n; i++) h += '<p class="cap demo-c' + i + '">' + T['c' + i] + '</p>'; return h; };
const PANEL = (cls, x, y, w, h, name, size, pips, tag) => '<div class="seat ' + cls + '" style="left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px"><p class="who" style="left:36px;top:30px;font-size:' + size + 'px">' + name + '</p>' +
  '<p class="lbl" style="left:36px;top:' + (h > 300 ? 124 : 110) + 'px">' + T.hp + '</p><div class="pips" style="left:36px;top:' + (h > 300 ? 164 : 148) + 'px">' + PIPS(pips, tag) + '</div>';

const FACE = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
kit.scene('demo', {
  init(kit) {
    const owner = PANEL('demo-s1', 140, 220, 560, 340, T.owner, T.whoSize, 3, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div></div>';
    const zone = '<div class="zone" style="left:780px;top:470px;width:360px;height:240px"><p>' + T.zone + '</p></div><p class="lbl" style="position:absolute;margin:0;left:1380px;top:60px">' + T.judgment + '</p><p class="lbl" style="position:absolute;margin:0;left:884px;top:440px;display:none">.</p>';
    kit.stage.append(kit.h('<div class="ground">' + owner + zone +
      '<p class="lbl" style="position:absolute;margin:0;left:1350px;top:480px">' + T.pile + '</p>' +
      BK('demo-pile') + BK('demo-k1b') + FACE('demo-k1', '\u2660', '5', false) + BK('demo-k2b') + FACE('demo-k2', '\u2665', 'K', true) +
      CHIP('demo-cap', 140, 600, T.capture) + CHIP('demo-play', 140, 660, T.play, true) +
      CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.pile = g('.demo-pile'); this.c1b = g('.demo-k1b'); this.c1 = g('.demo-k1'); this.c2b = g('.demo-k2b'); this.c2 = g('.demo-k2'); this.play = g('.demo-play'); this.capc = g('.demo-cap');
    this.cap = Array.from({ length: 4 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    const PILE = { x: 1480, y: 650 }, J = { x: 1480, y: 250 }, D = { x: 960, y: 640 };
    place(this.pile, PILE.x, PILE.y, 0.74, 0);
    this.capc.opacity = 1;
    // card 1: flipped to the judgment spot (beat 1), then discarded (beat 2)
    const a = eio(seg(t, 0.3, 1.0)), f1 = seg(t, 0.9, 1.4), d1 = eio(seg(t, 2.4, 3.1));
    const x1 = t < 2.4 ? lerp(PILE.x, J.x, a) : lerp(J.x, D.x, d1), y1 = (t < 2.4 ? lerp(PILE.y, J.y, a) - Math.sin(Math.PI * a) * 60 : lerp(J.y, D.y, d1) - Math.sin(Math.PI * d1) * 50);
    const sx1 = Math.abs(1 - 2 * f1), up1 = f1 >= 0.5;
    place(this.c1b, x1, y1, lerp(0.74, 1, a), 0, sx1); place(this.c1, x1, y1, lerp(0.74, 1, a), 0, sx1);
    this.c1b.opacity = t < 0.3 ? 0 : up1 ? 0 : 1; this.c1.opacity = t < 0.3 ? 0 : up1 ? 1 : 0;
    // card 2: flies in (beat 2), flips (beat 3)
    const b = eio(seg(t, 2.0, 2.8)), f2 = seg(t, 3.4, 3.9), up2 = f2 >= 0.5, sx2 = Math.abs(1 - 2 * f2);
    place(this.c2b, lerp(PILE.x, J.x, b), lerp(PILE.y, J.y, b) - Math.sin(Math.PI * b) * 60, lerp(0.74, 1, b), 0, sx2);
    place(this.c2, lerp(PILE.x, J.x, b), lerp(PILE.y, J.y, b) - Math.sin(Math.PI * b) * 60, lerp(0.74, 1, b), 0, sx2);
    this.c2b.opacity = t < 2.0 ? 0 : up2 ? 0 : 1; this.c2.opacity = t < 2.0 ? 0 : up2 ? 1 : 0;
    this.lit.opacity = fade(t, 1.6, 2.0, 99, 100);
    this.play.opacity = eo(seg(t, 5.0, 5.4));
    this.play.transform = '';
    showCaps(this.cap, t, [[0.0, 0.4, 1.4, 1.7], [1.8, 2.2, 3.2, 3.5], [3.5, 3.9, 4.8, 5.1], [5.0, 5.4, 99, 100]]);
  },
});
