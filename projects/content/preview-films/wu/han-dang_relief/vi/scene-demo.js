// Relief (Han Dang, Wu, the 2012 version). Cards, seats and ranges are made up and listed as such in the hand-over.
const T = {"owner":"Hàn Đương","other":"Người chơi 2","other3":"Người chơi 3","other4":"Người chơi 4","skill":"Giải phiền","hp":"Sinh lực","used":"Đã dùng","inr":"Trong tầm","weapon":"Vũ khí","discard":"Chồng bài bỏ","pile":"Chồng bài rút","whoSize":56,"c1":"Giải phiền: chọn một người chơi","c2":"Ai có người đó trong tầm đều phải chọn","c3":"Một người bỏ một lá vũ khí","c4":"Người khác cho người đó rút 1 lá","c5":"Chỉ dùng một lần mỗi ván"};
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
    const owner = PANEL('demo-s1', 140, 220, 560, 340, T.owner, T.whoSize, 4, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div><div class="chip demo-used" style="left:330px;top:236px">' + T.used + '</div></div>';
    const s2 = PANEL('demo-s2', 1200, 120, 560, 190, T.other, T.whoSize, 3, 'a') + '</div>';
    const s3 = PANEL('demo-s3', 1200, 330, 560, 190, T.other3, T.whoSize, 3, 'b') + '</div>';
    const s4 = PANEL('demo-s4', 1200, 540, 560, 190, T.other4, T.whoSize, 3, 'sd') + '</div>';
    kit.stage.append(kit.h('<div class="ground">' + owner + s2 + s3 + s4 + RING('demo-g', 1190, 110, 580, 210) +
      CHIP('demo-i1', 140, 590, T.inr, true) + CHIP('demo-i3', 1560, 345, T.inr, true) +
      LAB('demo-w', T.weapon, 22) + BK('demo-pile') + BK('demo-dr') + '<div class="zone" style="left:780px;top:400px;width:340px;height:200px"><p>' + T.discard + '</p></div><p class="lbl" style="position:absolute;margin:0;left:884px;top:80px">' + T.pile + '</p>' + CAPS(5) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.used = g('.demo-used'); this.g = g('.demo-g'); this.i1 = g('.demo-i1'); this.i3 = g('.demo-i3'); this.w = g('.demo-w'); this.pile = g('.demo-pile'); this.dr = g('.demo-dr');
    this.cap = Array.from({ length: 5 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    const PILE = { x: 960, y: 220 };
    place(this.pile, PILE.x, PILE.y, 0.74, 0);
    this.lit.opacity = t < 6.6 ? fade(t, 0.2, 0.5, 99, 100) : 0.2; this.used.opacity = eo(seg(t, 6.6, 7.0));
    this.g.opacity = eo(seg(t, 0.5, 0.9));
    this.i1.opacity = eo(seg(t, 1.8, 2.1)) * (1 - eo(seg(t, 4.8, 5.1))); this.i3.opacity = eo(seg(t, 2.0, 2.3)) * (1 - eo(seg(t, 4.8, 5.1)));
    // beat 3: Seat 3 discards a Weapon; beat 4: a card goes to Seat 2
    const a = eio(seg(t, 3.5, 4.3));
    place(this.w, lerp(1480, 950, a), lerp(430, 520, a) - Math.sin(Math.PI * a) * 50, 0.74, 0); this.w.opacity = eo(seg(t, 3.5, 3.6)) * (1 - eio(seg(t, 6.4, 6.8)));
    const b = eio(seg(t, 5.1, 5.9));
    place(this.dr, lerp(PILE.x, 1480, b), lerp(PILE.y, 215, b) - Math.sin(Math.PI * b) * 50, 0.74, 0); this.dr.opacity = eo(seg(t, 5.1, 5.15)) * (1 - eio(seg(t, 5.9, 6.2)));
    showCaps(this.cap, t, [[0.0, 0.4, 1.7, 2.0], [1.7, 2.1, 3.3, 3.6], [3.4, 3.8, 4.9, 5.2], [5.0, 5.4, 6.5, 6.8], [6.6, 7.0, 99, 100]]);
  },
});
