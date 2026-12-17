// Horsemanship (Ma Dai, Shu). Distances and seats are made up and listed as such in the hand-over.
const T = {"owner":"Mã Đại","other":"Người chơi 2","skill":"Mã thuật","hp":"Sinh lực","sha":"Sát","d2":"Khoảng cách 2","d1":"Khoảng cách 1","out":"Ngoài tầm","reach":"Trong tầm","whoSize":56,"c1":"Người chơi 2 ở khoảng cách 2, ngoài tầm","c2":"Mã thuật: khoảng cách tới người khác -1","c3":"Người chơi 2 giờ trong tầm đánh"};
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
    const owner = PANEL('demo-s1', 140, 220, 560, 340, T.owner, T.whoSize, 4, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div></div>';
    const other = PANEL('demo-s2', 1200, 260, 560, 280, T.other, T.whoSize, 4, 'o') + '</div>';
    kit.stage.append(kit.h('<div class="ground">' + owner + other +
      CHIP('demo-d2', 1236, 560, T.d2) + CHIP('demo-d1', 1236, 560, T.d1, true) + CHIP('demo-reach', 140, 600, T.reach, true) + CHIP('demo-out', 140, 600, T.out) +
      '<div class="sha demo-sha"><span style="font-size:40px;font-weight:700">' + T.sha + '</span></div>' +
      '<svg style="position:absolute;left:0;top:0" width="1920" height="1080">' + PATH('demo-x1', 'M900 360 L1000 460') + PATH('demo-x2', 'M1000 360 L900 460') + '</svg>' + CAPS(3) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.d2 = g('.demo-d2'); this.d1 = g('.demo-d1'); this.reach = g('.demo-reach'); this.out = g('.demo-out'); this.sha = g('.demo-sha'); this.x1 = g('.demo-x1'); this.x2 = g('.demo-x2');
    this.cap = Array.from({ length: 3 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    this.lit.opacity = fade(t, 1.7, 2.1, 99, 100);
    this.d2.opacity = 1 - eo(seg(t, 2.2, 2.5)); this.d1.opacity = eo(seg(t, 2.2, 2.5));
    this.out.opacity = 1 - eo(seg(t, 3.6, 3.9)); this.reach.opacity = eo(seg(t, 3.6, 3.9));
    drawLine(this.x1, t, 0.6, 0.9, 1.7); drawLine(this.x2, t, 0.7, 1.0, 1.7);
    const a = eio(seg(t, 4.2, 5.2)), FROM = { x: 420, y: 520 }, TO = { x: 1480, y: 420 };
    place(this.sha, lerp(FROM.x, TO.x, a), lerp(FROM.y, TO.y, a) - Math.sin(Math.PI * a) * 70, 0.74, 0);
    this.sha.opacity = eo(seg(t, 4.2, 4.3)) * (1 - eio(seg(t, 5.2, 5.5)));
    showCaps(this.cap, t, [[0.0, 0.4, 1.6, 1.9], [1.8, 2.2, 3.5, 3.8], [3.7, 4.1, 99, 100]]);
  },
});
