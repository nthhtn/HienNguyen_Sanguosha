// Paternal Souls (Guan Xing and Zhang Bao, Shu). Cards and seats are made up and listed as such in the hand-over.
const T = {"owner":"Guan Xing and Zhang Bao","other":"Seat 2","skill":"Paternal Souls","hp":"HP","hand":"Hand","sha":"Sha","pile":"Draw Pile","roar":"Roar","saint":"Fighting Saint","whoSize":38,"c1":"Paternal Souls: skip the draw","c2":"Flip the top 2 cards: red and black","c3":"Not the same colour: Roar, Fighting Saint","c4":"Red card as Sha, as many as they like","c5":"Both last until the end of the turn"};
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
const SHA = (cls) => '<div class="sha ' + cls + '"><span style="font-size:40px;font-weight:700">' + T.sha + '</span></div>';
kit.scene('demo', {
  init(kit) {
    const owner = PANEL('demo-s1', 140, 220, 560, 440, T.owner, T.whoSize, 4, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div>' +
      '<div class="chip demo-g1" style="left:36px;top:300px">' + T.roar + '</div><div class="chip lit demo-g1l" style="left:36px;top:300px">' + T.roar + '</div>' +
      '<div class="chip demo-g2" style="left:230px;top:300px">' + T.saint + '</div><div class="chip lit demo-g2l" style="left:230px;top:300px">' + T.saint + '</div><p class="lbl demo-h1" style="left:36px;top:366px"></p></div>';
    const other = PANEL('demo-s2', 1200, 300, 560, 260, T.other, T.whoSize, 4, 'o') + '</div>';
    kit.stage.append(kit.h('<div class="ground">' + owner + other +
      '<p class="lbl" style="position:absolute;margin:0;left:884px;top:440px">' + T.pile + '</p>' +
      BK('demo-pile') + BK('demo-r1b') + FACE('demo-r1', '\u2665', '9', true) + BK('demo-r2b') + FACE('demo-r2', '\u2660', '6', false) + SHA('demo-sha1') + SHA('demo-sha2') + CAPS(5) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.pile = g('.demo-pile'); this.h1 = grab(kit, '.demo-h1');
    this.r = [g('.demo-r1b'), g('.demo-r1'), g('.demo-r2b'), g('.demo-r2')]; this.sha = [g('.demo-sha1'), g('.demo-sha2')];
    this.g1 = g('.demo-g1l'); this.g2 = g('.demo-g2l');
    this.cap = Array.from({ length: 5 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    const PILE = { x: 960, y: 330 };
    place(this.pile, PILE.x, PILE.y, 0.74, 0);
    this.lit.opacity = fade(t, 0.2, 0.5, 99, 100);
    // beat 2: the two cards leave the pile and flip face up beside it; beat 3: they go to the hand
    const SHOW = [{ x: 880, y: 250 }, { x: 1040, y: 250 }];
    [0, 1].forEach((i) => {
      const t0 = 1.4 + i * 0.2, a = eio(seg(t, t0, t0 + 0.5)), f = seg(t, t0 + 0.5, t0 + 0.9), up = f >= 0.5, sx = Math.abs(1 - 2 * f);
      const b = eio(seg(t, 2.8 + i * 0.2, 3.5 + i * 0.2)), s = SLOT(i);
      const x = t < 2.8 ? lerp(PILE.x, SHOW[i].x, a) : lerp(SHOW[i].x, s.x, b), y = t < 2.8 ? lerp(PILE.y, SHOW[i].y, a) : lerp(SHOW[i].y, s.y + 20, b);
      const sc = t < 2.8 ? lerp(0.74, 0.9, a) : lerp(0.9, 0.74, b);
      place(this.r[i * 2], x, y, sc, 0, sx); place(this.r[i * 2 + 1], x, y, sc, 0, sx);
      const here = t >= t0 ? 1 : 0;
      this.r[i * 2].opacity = up ? 0 : here; this.r[i * 2 + 1].opacity = (up ? 1 : 0) * here * (t < 4.4 ? 1 : (i === 0 ? 1 - eio(seg(t, 4.4, 4.6)) : 1 - eio(seg(t, 5.2, 5.4))));
    });
    this.h1.textContent = T.hand + ' ' + (t < 3.1 ? 0 : t < 3.5 ? 1 : t < 4.4 ? 2 : t < 5.2 ? 1 : 0);
    // the granted skills (beat 3) until the end of the turn (beat 5)
    this.g1.opacity = eo(seg(t, 3.0, 3.4)) * (1 - eo(seg(t, 6.0, 6.4)));
    this.g2.opacity = eo(seg(t, 3.2, 3.6)) * (1 - eo(seg(t, 6.0, 6.4)));
    // beat 4: the red card plays as a Sha, then the black Sha follows
    [0, 1].forEach((i) => {
      const t0 = 4.4 + i * 0.8, a = eio(seg(t, t0, t0 + 0.7)), s = SLOT(i);
      place(this.sha[i], lerp(s.x, 1480, a), lerp(s.y + 20, 430, a) - Math.sin(Math.PI * a) * 80, lerp(0.74, 0.9, a), 0);
      this.sha[i].opacity = eo(seg(t, t0, t0 + 0.1)) * (1 - eio(seg(t, t0 + 0.7, t0 + 1.0)));
    });
    showCaps(this.cap, t, [[0.0, 0.4, 1.3, 1.6], [1.4, 1.8, 2.7, 3.0], [2.8, 3.2, 4.1, 4.4], [4.3, 4.7, 5.9, 6.2], [6.0, 6.4, 99, 100]]);
  },
});
