// Secret Plan (Wang Yi, Wei). Cards, HP and seats are made up and listed as such in the hand-over.
const T = {"owner":"Vương Dị","other":"Người chơi 2","skill":"Bí kế","hp":"Sinh lực","hand":"Bài trên tay","judgment":"Phán xét","pile":"Chồng bài rút","whoSize":56,"c1":"Cuối lượt: bị thương, bà có thể phán xét","c2":"Lá phán xét màu đen","c3":"Bà rút 2 lá, bằng số Sinh lực đã mất","c4":"Bà đưa cả hai lá cho một người chơi"};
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
    const owner = PANEL('demo-s1', 140, 220, 560, 500, T.owner, T.whoSize, 3, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div><p class="lbl demo-h1" style="left:36px;top:306px"></p></div>';
    const other = PANEL('demo-s2', 1200, 300, 560, 260, T.other, T.whoSize, 3, 'o') + '<p class="lbl demo-h2" style="left:36px;top:216px"></p></div>';
    kit.stage.append(kit.h('<div class="ground">' + owner + other +
      '<p class="lbl" style="position:absolute;margin:0;left:884px;top:440px">' + T.pile + '</p><p class="lbl" style="position:absolute;margin:0;left:884px;top:100px">' + T.judgment + '</p>' +
      BK('demo-pile') + BK('demo-jb') + FACE('demo-j', '\u2663', '9', false) + BK('demo-d1') + BK('demo-d2') + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.pile = g('.demo-pile'); this.jb = g('.demo-jb'); this.j = g('.demo-j'); this.d1 = g('.demo-d1'); this.d2 = g('.demo-d2'); this.h1 = grab(kit, '.demo-h1'); this.h2 = grab(kit, '.demo-h2');
    this.pip1 = g('.demo-p1'); this.pip2 = g('.demo-p2'); this.cap = Array.from({ length: 4 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    const PILE = { x: 960, y: 330 }, J = { x: 960, y: 215 };
    place(this.pile, PILE.x, PILE.y, 0.74, 0);
    this.pip1.opacity = 0; this.pip2.opacity = 0; // two of her three pips are already lost
    this.lit.opacity = fade(t, 0.2, 0.5, 6.8, 7.2);
    // beat 2: the judgment card
    const a = eio(seg(t, 1.5, 2.1)), f = seg(t, 2.0, 2.5), up = f >= 0.5, sx = Math.abs(1 - 2 * f);
    const jx = lerp(PILE.x, J.x, a), jy = lerp(PILE.y, J.y, a) - Math.sin(Math.PI * a) * 40;
    place(this.jb, jx, jy, lerp(0.74, 0.9, a), 0, sx); place(this.j, jx, jy, lerp(0.74, 0.9, a), 0, sx);
    this.jb.opacity = t < 1.5 ? 0 : up ? 0 : 1; this.j.opacity = t < 1.5 ? 0 : up ? 1 : 0;
    this.j.opacity = (t < 1.5 ? 0 : up ? 1 : 0) * (1 - eio(seg(t, 4.2, 4.6)));
    // beat 3: she draws 2; beat 4: both go to Seat 2
    const draws = [3.0, 3.25].map((t0, i) => ({ p: eio(seg(t, t0, t0 + 0.6)), s: SLOT(i) }));
    const gives = [4.7, 4.95].map((t0) => eio(seg(t, t0, t0 + 0.7)));
    [this.d1, this.d2].forEach((st, i) => {
      const s = draws[i].s, p = draws[i].p, q = gives[i];
      const x = t < 4.7 ? lerp(PILE.x, s.x, p) : lerp(s.x, 1400 + i * 60, q), y = (t < 4.7 ? lerp(PILE.y, s.y, p) - Math.sin(Math.PI * p) * 60 : lerp(s.y, 430, q) - Math.sin(Math.PI * q) * 80);
      place(st, x, y, 0.74, 0);
      st.opacity = (t >= 3.0 + i * 0.25 ? 1 : 0) * (1 - eio(seg(t, 5.8, 6.1)));
    });
    const n1 = t < 3.6 ? 0 : t < 3.85 ? 1 : t < 4.7 ? 2 : t < 5.4 ? 1 : 0;
    this.h1.textContent = T.hand + ' ' + (t < 3.6 ? 0 : t < 3.85 ? 1 : t < 4.7 ? 2 : t < 5.4 ? 1 : 0);
    this.h2.textContent = T.hand + ' ' + (t < 5.4 ? 1 : t < 5.65 ? 2 : 3);
    showCaps(this.cap, t, [[0.0, 0.4, 1.3, 1.6], [1.5, 1.9, 2.9, 3.2], [3.0, 3.4, 4.5, 4.8], [4.7, 5.1, 99, 100]]);
  },
});
