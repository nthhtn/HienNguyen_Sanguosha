// Imperial Clan (Liu Biao, Qun). HP, cards and Forces are made up and listed as such in the hand-over.
const T = {"owner":"Liu Biao","skill":"Imperial Clan","hp":"HP","hand":"Hand","forces":"Forces in the game","f0":"Wei","f1":"Shu","f2":"Qun","limit":"Hand Limit","disc":"Discard Phase","whoSize":64,"c1":"His hand limit is normally his HP: 2","c2":"Imperial Clan: plus 1 per Force in the game","c3":"He keeps all 5 cards in the Discard Phase"};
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


kit.scene('demo', {
  init(kit) {
    const owner = PANEL('demo-s1', 140, 220, 560, 460, T.owner, T.whoSize, 4, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div><p class="lbl demo-h1" style="left:36px;top:306px"></p><p class="demo-lim" style="position:absolute;margin:0;left:290px;top:150px;white-space:nowrap;font-family:var(--display);font-size:40px;font-weight:700;color:var(--accent)"></p></div>';
    const forces = '<p class="lbl" style="position:absolute;margin:0;left:860px;top:250px">' + T.forces + '</p>' + [T.f0, T.f1, T.f2].map((n, i) => CHIP('', 860, 300 + i * 80, n, false) + CHIP('demo-lf' + i, 860, 300 + i * 80, n, true)).join('');
    kit.stage.append(kit.h('<div class="ground">' + owner + forces + CHIP('demo-disc', 1300, 300, T.disc, true) + [0, 1, 2, 3, 4].map((i) => BK('demo-c' + (i + 10))).join('') + CAPS(3) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.lim = grab(kit, '.demo-lim'); this.h1 = grab(kit, '.demo-h1'); this.disc = g('.demo-disc');
    this.lf = [0, 1, 2].map((i) => g('.demo-lf' + i)); this.cards = [0, 1, 2, 3, 4].map((i) => g('.demo-c' + (i + 10)));
    this.cap = Array.from({ length: 3 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    this.lit.opacity = fade(t, 1.6, 2.0, 99, 100);
    this.h1.textContent = T.hand + ' 5';
    this.cards.forEach((st, i) => { const s = SLOT(i < 4 ? i : 3); place(st, i < 4 ? s.x : s.x + 20, s.y + (i < 4 ? 0 : 20) + 20, 0.74, 0); st.opacity = 1; });
    this.lf.forEach((st, i) => { st.opacity = eo(seg(t, 1.8 + i * 0.25, 2.1 + i * 0.25)); });
    this.lim.textContent = t < 2.8 ? T.limit + ': 2' : T.limit + ': 5';
    this.disc.opacity = eo(seg(t, 4.0, 4.4));
    showCaps(this.cap, t, [[0.0, 0.4, 1.7, 2.0], [1.8, 2.2, 3.9, 4.2], [4.0, 4.4, 99, 100]]);
  },
});
