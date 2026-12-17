// Plotting for Power (Zhong Hui, Wei). HP, cards and seats are made up and listed as such in the hand-over.
const T = {"owner":"Zhong Hui","other":"Seat 2","skill":"Plotting for Power","hp":"HP","hand":"Hand","pile":"Draw Pile","rites":"Rites","limit":"Hand Limit","whoSize":56,"c1":"Takes 1 damage: Plotting for Power","c2":"He draws 1 card","c3":"Then sets 1 card aside as a Rite","c4":"Each Rite: hand limit +1"};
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


const ZONE = (cls, x, y, label) => '<div class="zone ' + cls + '" style="left:' + x + 'px;top:' + y + 'px;width:340px;height:200px"><p>' + label + '</p></div>';
kit.scene('demo', {
  init(kit) {
    const owner = PANEL('demo-s1', 140, 220, 560, 420, T.owner, T.whoSize, 4, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div><p class="lbl demo-h1" style="left:36px;top:306px"></p><p class="demo-lim" style="position:absolute;margin:0;left:300px;top:150px;white-space:nowrap;font-family:var(--display);font-size:36px;font-weight:700;color:var(--accent)"></p></div>';
    const other = PANEL('demo-s2', 1200, 300, 560, 220, T.other, T.whoSize, 4, 'o') + '</div>';
    kit.stage.append(kit.h('<div class="ground">' + owner + other + ZONE('demo-z', 780, 420, T.rites) + '<p class="lbl" style="position:absolute;margin:0;left:884px;top:170px">' + T.pile + '</p>' + BK('demo-pile') + BK('demo-k0') + BK('demo-k1') + BK('demo-k2') +
      '<svg style="position:absolute;left:0;top:0" width="1920" height="1080">' + PATH('demo-ar', 'M1190 420 L730 420') + PATH('demo-ah', 'M758 394 L712 420 L758 446') + '</svg>' +
      '<p class="demo-dm" style="position:absolute;margin:0;left:600px;top:200px;font-family:var(--display);font-size:84px;font-weight:700;color:var(--accent)">-1</p>' + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.pile = g('.demo-pile'); this.k = [0, 1, 2].map((i) => g('.demo-k' + i)); this.dm = g('.demo-dm'); this.ar = g('.demo-ar'); this.ah = g('.demo-ah'); this.s1 = g('.demo-s1'); this.h1 = grab(kit, '.demo-h1'); this.lim = grab(kit, '.demo-lim');
    this.pip = g('.demo-p3');
    this.cap = Array.from({ length: 4 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    const PILE = { x: 960, y: 270 };
    place(this.pile, PILE.x, PILE.y, 0.74, 0);
    drawLine(this.ar, t, 0.1, 0.5, 1.2); drawLine(this.ah, t, 0.35, 0.6, 1.2);
    this.s1.transform = 'translateX(' + shake(t, 0.5) + 'px)'; popAt(this.dm, t, 0.5); this.pip.opacity = 1 - eo(seg(t, 0.6, 0.8));
    this.lit.opacity = fade(t, 1.4, 1.8, 99, 100);
    // hand: 2 cards; beat 2 draws a third; beat 3 sets one aside
    [0, 1].forEach((i) => { const s = SLOT(i); place(this.k[i], i === 1 && t >= 3.2 ? lerp(s.x, 950, eio(seg(t, 3.2, 4.0))) : s.x, i === 1 && t >= 3.2 ? lerp(s.y + 20, 520, eio(seg(t, 3.2, 4.0))) - Math.sin(Math.PI * eio(seg(t, 3.2, 4.0))) * 50 : s.y + 20, 0.74, 0); });
    const d = eio(seg(t, 1.7, 2.4)), s2 = SLOT(1);
    place(this.k[2], lerp(PILE.x, s2.x + 112, d), lerp(PILE.y, s2.y + 20, d) - Math.sin(Math.PI * d) * 50, 0.74, 0);
    this.k[2].opacity = eo(seg(t, 1.7, 1.75));
    this.h1.textContent = T.hand + ' ' + (t < 2.4 ? 2 : t < 3.2 ? 3 : t < 4.0 ? 3 : 2);
    this.lim.textContent = t < 4.8 ? T.limit + ': 3' : T.limit + ': 4';
    this.lim.style.opacity = t < 0.8 ? 0 : 1;
    showCaps(this.cap, t, [[0.0, 0.4, 1.5, 1.8], [1.6, 2.0, 3.1, 3.4], [3.2, 3.6, 4.7, 5.0], [4.8, 5.2, 99, 100]]);
  },
});
