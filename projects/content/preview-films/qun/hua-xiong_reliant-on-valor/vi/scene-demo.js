// Reliant on Valor (Hua Xiong, Qun). Cards, seats and HP are made up and listed as such in the hand-over.
const T = {"owner":"Hoa Hùng","other":"Người chơi 2","skill":"Thị dũng","hp":"Sinh lực","wine":"Tửu","max":"Tối đa -1","whoSize":56,"c1":"Sát đỏ trúng Hoa Hùng","c2":"Thị dũng: bị Sát đỏ gây sát thương","c3":"Sinh lực tối đa giảm 1","c4":"Sát có Tửu cũng vậy: giảm 1, chỉ một lần"};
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
    const owner = PANEL('demo-s1', 140, 220, 560, 340, T.owner, T.whoSize, 6, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div><p class="lbl demo-hp" style="left:330px;top:124px;font-size:30px"></p></div>';
    const other = PANEL('demo-s2', 1200, 300, 560, 220, T.other, T.whoSize, 3, 'o') + '</div>';
    kit.stage.append(kit.h('<div class="ground">' + owner + other + FACE('demo-r', '\u2665', '8', true) + FACE('demo-b', '\u2660', '8', false) + CHIP('demo-wine', 1236, 540, T.wine, true) +
      '<p class="demo-d1" style="position:absolute;margin:0;left:600px;top:200px;font-family:var(--display);font-size:84px;font-weight:700;color:var(--accent)">-1</p>' +
      '<p class="demo-d2" style="position:absolute;margin:0;left:600px;top:200px;font-family:var(--display);font-size:84px;font-weight:700;color:var(--accent)">-2</p>' +
      '<p class="demo-mx" style="position:absolute;margin:0;left:420px;top:150px;font-family:var(--display);font-size:50px;font-weight:700;color:var(--accent)">' + T.max + '</p>' + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.r = g('.demo-r'); this.b = g('.demo-b'); this.wine = g('.demo-wine'); this.d1 = g('.demo-d1'); this.d2 = g('.demo-d2'); this.mx = g('.demo-mx'); this.s1 = g('.demo-s1'); this.hp = grab(kit, '.demo-hp');
    this.p = [0, 1, 2, 3, 4, 5].map((i) => g('.demo-p' + i)); this.box = [0, 1, 2, 3, 4, 5].map((i) => grab(kit, '.demo-p' + i).parentNode.style);
    this.cap = Array.from({ length: 4 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    const FROM = { x: 1480, y: 420 }, TO = { x: 420, y: 420 };
    // beat 1: the red Sha flies at him
    const a = eio(seg(t, 0.2, 1.0));
    place(this.r, lerp(FROM.x, TO.x, a), lerp(FROM.y, TO.y, a) - Math.sin(Math.PI * a) * 70, 0.74, 0); this.r.opacity = eo(seg(t, 0.2, 0.3)) * (1 - eio(seg(t, 1.0, 1.3)));
    // beat 2: 1 damage (pip 5 empties); beat 3: the max drops by 1 (pip box 5 leaves)
    this.p[5].opacity = 1 - eo(seg(t, 1.6, 1.8)); popAt(this.d1, t, 1.6); this.s1.transform = 'translateX(' + shake(t, 1.6) + 'px)';
    this.lit.opacity = (fade(t, 1.6, 2.0, 99, 100)) ;
    this.box[5].opacity = 1 - eo(seg(t, 3.3, 3.6)); popAt(this.mx, t, 3.3);
    // beat 4: a black Sha with Wine deals 2 (pips 3 and 4 empty), the max drops by 1 only (pip box 4 leaves)
    const b = eio(seg(t, 4.8, 5.5));
    place(this.b, lerp(FROM.x, TO.x, b), lerp(FROM.y, TO.y, b) - Math.sin(Math.PI * b) * 70, 0.74, 0); this.b.opacity = eo(seg(t, 4.8, 4.9)) * (1 - eio(seg(t, 5.5, 5.8)));
    this.wine.opacity = eo(seg(t, 4.6, 4.9)) * (1 - eo(seg(t, 6.8, 7.1)));
    this.p[3].opacity = 1 - eo(seg(t, 5.7, 5.9)); this.p[4].opacity = 1 - eo(seg(t, 5.7, 5.9)); popAt(this.d2, t, 5.7); this.s1.transform = 'translateX(' + (shake(t, 1.6) + shake(t, 5.7)) + 'px)';
    this.box[4].opacity = 1 - eo(seg(t, 6.2, 6.5));
    this.hp.textContent = T.hp + ' ' + (t < 1.6 ? '6/6' : t < 3.3 ? '5/6' : t < 5.7 ? '5/5' : t < 6.2 ? '3/5' : '3/4');
    showCaps(this.cap, t, [[0.0, 0.4, 1.5, 1.8], [1.6, 2.0, 3.1, 3.4], [3.3, 3.7, 4.6, 4.9], [4.7, 5.1, 99, 100]]);
  },
});
