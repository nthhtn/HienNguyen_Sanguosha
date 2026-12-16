// Pity (Bu Lianshi, Wu). Cards, hand sizes and seats are made up and listed as such in the hand-over.
const T = {"owner":"Bộ Luyện Sư","other":"Người chơi 2","other3":"Người chơi 3","skill":"An tuất","hp":"Sinh lực","hand":"Bài trên tay","pile":"Chồng bài rút","whoSize":48,"c1":"An tuất: chọn 2 người có số bài khác nhau","c2":"Người có ít bài lấy một lá của người kia","c3":"Lá đó được cho mọi người xem","c4":"Không phải bích: bà rút 1 lá bài"};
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
const RING = (cls, x, y, w, h) => '<div class="ring ' + cls + '" style="left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px"></div>';
kit.scene('demo', {
  init(kit) {
    const owner = PANEL('demo-s1', 140, 220, 560, 440, T.owner, T.whoSize, 3, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div><p class="lbl demo-h1" style="left:36px;top:306px"></p></div>';
    const s2 = PANEL('demo-s2', 1200, 170, 560, 240, T.other, T.whoSize, 3, 'a') + '<p class="lbl demo-h2" style="left:300px;top:110px"></p></div>';
    const s3 = PANEL('demo-s3', 1200, 450, 560, 240, T.other3, T.whoSize, 3, 'b') + '<p class="lbl demo-h3" style="left:300px;top:110px"></p></div>';
    kit.stage.append(kit.h('<div class="ground">' + owner + s2 + s3 + RING('demo-g2', 1190, 160, 580, 260) + RING('demo-g3', 1190, 440, 580, 260) +
      '<p class="lbl" style="position:absolute;margin:0;left:884px;top:560px">' + T.pile + '</p>' + BK('demo-pile') + BK('demo-cb') + FACE('demo-cf', '\u2665', '7', true) + BK('demo-dr') + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.g2 = g('.demo-g2'); this.g3 = g('.demo-g3'); this.pile = g('.demo-pile'); this.cb = g('.demo-cb'); this.cf = g('.demo-cf'); this.dr = g('.demo-dr');
    this.h1 = grab(kit, '.demo-h1'); this.h2 = grab(kit, '.demo-h2'); this.h3 = grab(kit, '.demo-h3');
    this.cap = Array.from({ length: 4 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    const PILE = { x: 960, y: 640 };
    place(this.pile, PILE.x, PILE.y, 0.74, 0);
    this.lit.opacity = fade(t, 0.2, 0.5, 99, 100);
    this.g2.opacity = eo(seg(t, 0.4, 0.8)); this.g3.opacity = eo(seg(t, 0.6, 1.0));
    // beat 2: the card leaves the seat with more cards for the seat with fewer; beat 3: it is shown
    const a = eio(seg(t, 1.8, 2.8)), f = seg(t, 3.4, 3.9), up = f >= 0.5, sx = Math.abs(1 - 2 * f);
    const A = { x: 1300, y: 330 }, B = { x: 1300, y: 600 };
    const x = lerp(A.x, B.x, a), y = lerp(A.y, B.y, a) - Math.sin(Math.PI * a) * 40;
    place(this.cb, x, y, 0.74, 0, sx); place(this.cf, x, y, 0.74, 0, sx);
    this.cb.opacity = t < 1.8 ? 0 : up ? 0 : 1; this.cf.opacity = (t < 1.8 ? 0 : up ? 1 : 0) * (1 - eio(seg(t, 5.0, 5.4)));
    this.h2.textContent = T.hand + ' ' + (t < 2.8 ? 3 : 2); this.h3.textContent = T.hand + ' ' + (t < 2.8 ? 1 : 2);
    // beat 4: not a spade, she draws 1
    const d = eio(seg(t, 5.0, 5.8)); place(this.dr, lerp(PILE.x, 330, d), lerp(PILE.y, 590, d) - Math.sin(Math.PI * d) * 60, 0.74, 0);
    this.dr.opacity = eo(seg(t, 5.0, 5.05));
    this.h1.textContent = T.hand + ' ' + (t < 5.8 ? 0 : 1);
    showCaps(this.cap, t, [[0.0, 0.4, 1.7, 2.0], [1.8, 2.2, 3.3, 3.6], [3.4, 3.8, 4.9, 5.2], [5.0, 5.4, 99, 100]]);
  },
});
