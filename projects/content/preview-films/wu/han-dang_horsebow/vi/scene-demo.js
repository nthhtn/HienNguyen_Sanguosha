// Horsebow (Han Dang, Wu, the 2012 version). Cards and seats are made up and listed as such in the hand-over.
const T = {"owner":"Hàn Đương","other":"Người chơi 2","other3":"Người chơi 3","skill":"Cung kỵ","hp":"Sinh lực","sha":"Sát","out":"Ngoài tầm","range":"Tầm: vô hạn","weapon":"Vũ khí","card":"Bài","discard":"Chồng bài bỏ","whoSize":56,"c1":"Người chơi 3 ở ngoài tầm đánh","c2":"Cung kỵ: bỏ 1 lá, tầm đánh vô hạn","c3":"Là trang bị: ông bỏ thêm một lá của người khác","c4":"Sát của ông giờ tới được Người chơi 3"};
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


const LAB = (cls, label, size) => '<div class="sha ' + cls + '"><span style="font-size:' + (size || 30) + 'px;font-weight:700;text-align:center;line-height:1.1">' + label + '</span></div>';
const RING = (cls, x, y, w, h) => '<div class="ring ' + cls + '" style="left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px"></div>';
kit.scene('demo', {
  init(kit) {
    const owner = PANEL('demo-s1', 140, 240, 560, 340, T.owner, T.whoSize, 4, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div></div>';
    const s2 = PANEL('demo-s2', 1200, 150, 560, 200, T.other, T.whoSize, 3, 'a') + '</div>';
    const s3 = PANEL('demo-s3', 1200, 480, 560, 200, T.other3, T.whoSize, 3, 'b') + '</div>';
    kit.stage.append(kit.h('<div class="ground">' + owner + s2 + s3 + CHIP('demo-out', 1236, 700, T.out) + CHIP('demo-in', 140, 610, T.range, true) +
      LAB('demo-w', T.weapon, 22) + LAB('demo-o', T.card, 26) + LAB('demo-sha', T.sha, 36) + '<div class="zone" style="left:780px;top:430px;width:340px;height:200px"><p>' + T.discard + '</p></div>' + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.out = g('.demo-out'); this.in = g('.demo-in'); this.w = g('.demo-w'); this.o = g('.demo-o'); this.sha = g('.demo-sha');
    this.cap = Array.from({ length: 4 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    this.lit.opacity = fade(t, 1.5, 1.9, 99, 100);
    this.out.opacity = 1 - eo(seg(t, 2.4, 2.7)); this.in.opacity = eo(seg(t, 2.4, 2.7));
    // beat 2: he discards a Weapon; beat 3: a card of Seat 2 is discarded too
    const a = eio(seg(t, 1.7, 2.5)), D = { x: 950, y: 560 };
    place(this.w, lerp(430, D.x - 40, a), lerp(430, D.y, a) - Math.sin(Math.PI * a) * 60, 0.74, 0); this.w.opacity = eo(seg(t, 1.7, 1.8)) * (1 - eio(seg(t, 6.6, 7.0)));
    const b = eio(seg(t, 3.5, 4.3));
    place(this.o, lerp(1480, D.x + 40, b), lerp(260, D.y, b) - Math.sin(Math.PI * b) * 60, 0.74, 0, 1); this.o.opacity = eo(seg(t, 3.5, 3.6)) * (1 - eio(seg(t, 6.6, 7.0)));
    // beat 4: the Sha reaches Seat 3
    const c = eio(seg(t, 5.2, 6.0));
    place(this.sha, lerp(430, 1480, c), lerp(450, 560, c) - Math.sin(Math.PI * c) * 70, 0.74, 0); this.sha.opacity = eo(seg(t, 5.2, 5.3)) * (1 - eio(seg(t, 6.0, 6.3)));
    showCaps(this.cap, t, [[0.0, 0.4, 1.5, 1.8], [1.6, 2.0, 3.3, 3.6], [3.4, 3.8, 5.0, 5.3], [5.2, 5.6, 99, 100]]);
  },
});
