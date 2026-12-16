// Aspiration (Liao Hua, Shu). HP, Forces and seats are made up and listed as such in the hand-over.
const T = {"owner":"Liao Hua","skill":"Aspiration","hp":"HP","used":"Used","dying":"Brink of Death","left":"Forces in the game","f0":"Wei","f1":"Shu","f2":"Wu","whoSize":64,"c1":"On the brink of death, he may use Aspiration","c2":"X is the number of Forces still in the game","c3":"He flips face down and returns with 3 HP","c4":"Only once per game"};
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
    const owner = PANEL('demo-s1', 140, 300, 560, 340, T.owner, T.whoSize, 4, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div>' +
      '<div class="chip demo-used" style="left:330px;top:236px">' + T.used + '</div></div>';
    const dying = CHIP('demo-dy', 140, 670, T.dying) ;
    const forces = CHIP('demo-f0', 860, 330, T.f0) + CHIP('demo-f1', 860, 420, T.f1) + CHIP('demo-f2', 860, 510, T.f2) + CHIP('demo-lf0', 860, 330, T.f0, true) + CHIP('demo-lf1', 860, 420, T.f1, true) + CHIP('demo-lf2', 860, 510, T.f2, true) +
      '<p class="lbl" style="position:absolute;margin:0;left:860px;top:270px">' + T.left + '</p><p class="demo-x" style="position:absolute;margin:0;left:1130px;top:400px;font-family:var(--display);font-size:84px;font-weight:700;color:var(--accent)">X = 3</p>';
    kit.stage.append(kit.h('<div class="ground">' + owner + dying + forces + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.used = g('.demo-used'); this.s1 = g('.demo-s1'); this.dy = g('.demo-dy'); this.x = g('.demo-x');
    this.lf = [0, 1, 2].map((i) => g('.demo-lf' + i)); this.pip = [0, 1, 2, 3].map((i) => g('.demo-p' + i)); this.cap = Array.from({ length: 4 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    this.pip.forEach((st, i) => { st.opacity = i < 3 ? eo(seg(t, 3.6 + i * 0.15, 3.9 + i * 0.15)) : 0; });
    this.dy.opacity = 1 - eo(seg(t, 3.4, 3.7));
    this.lit.opacity = t < 5.4 ? fade(t, 1.5, 1.9, 99, 100) : 0.2;
    this.used.opacity = eo(seg(t, 5.4, 5.8));
    this.lf.forEach((st, i) => { st.opacity = eo(seg(t, 1.8 + i * 0.2, 2.1 + i * 0.2)); });
    this.x.opacity = eo(seg(t, 2.6, 3.0));
    // beat 3: he flips face down
    const f = seg(t, 3.4, 4.0), sx = Math.abs(1 - 2 * f);
    this.s1.transform = 'scaleX(' + sx + ')'; this.s1.opacity = f >= 0.5 ? 0.55 : 1;
    showCaps(this.cap, t, [[0.0, 0.4, 1.4, 1.7], [1.6, 2.0, 3.2, 3.5], [3.4, 3.8, 5.1, 5.4], [5.4, 5.8, 99, 100]]);
  },
});
