// Rejection (Zhong Hui, Wei). HP, cards and seats are made up and listed as such in the hand-over.
const T = {"owner":"Chung Hội","other":"Người chơi 2","skill":"Bài dị","hp":"Sinh lực","hand":"Bài trên tay","pile":"Chồng bài rút","discard":"Chồng bài bỏ","cmp":"3 > 2","whoSize":48,"c1":"Bỏ 1 Quyền","c2":"Người chơi 2 rút 2 lá bài","c3":"Bài trên tay nhiều hơn của ông","c4":"Ông gây 1 sát thương"};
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
    const owner = PANEL('demo-s1', 140, 220, 560, 340, T.owner, T.whoSize, 3, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div><p class="lbl demo-h1" style="left:330px;top:124px"></p></div>';
    const other = PANEL('demo-s2', 1200, 260, 560, 240, T.other, T.whoSize, 4, 'o') + '<p class="lbl demo-h2" style="left:300px;top:110px"></p></div>';
    kit.stage.append(kit.h('<div class="ground">' + owner + other + ZONE('demo-z', 780, 480, T.discard) + '<p class="lbl" style="position:absolute;margin:0;left:884px;top:170px">' + T.pile + '</p>' + BK('demo-pile') + BK('demo-rt') + BK('demo-d1') + BK('demo-d2') + CHIP('demo-cmp', 1330, 560, T.cmp, true) +
      '<p class="demo-dm" style="position:absolute;margin:0;left:1630px;top:230px;font-family:var(--display);font-size:84px;font-weight:700;color:var(--accent)">-1</p>' + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.pile = g('.demo-pile'); this.rt = g('.demo-rt'); this.d1 = g('.demo-d1'); this.d2 = g('.demo-d2'); this.cmp = g('.demo-cmp'); this.dm = g('.demo-dm'); this.s2 = g('.demo-s2'); this.h1 = grab(kit, '.demo-h1'); this.h2 = grab(kit, '.demo-h2');
    this.pip = g('.demo-o3');
    this.cap = Array.from({ length: 4 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    const PILE = { x: 960, y: 270 };
    place(this.pile, PILE.x, PILE.y, 0.74, 0);
    this.lit.opacity = fade(t, 0.2, 0.5, 99, 100);
    // beat 1: a Rite goes to the discard pile
    const a = eio(seg(t, 0.4, 1.3)); place(this.rt, lerp(560, 950, a), lerp(420, 590, a) - Math.sin(Math.PI * a) * 50, 0.74, 0); this.rt.opacity = eo(seg(t, 0.4, 0.5));
    // beat 2: Seat 2 draws 2
    [this.d1, this.d2].forEach((st, i) => { const p = eio(seg(t, 1.7 + i * 0.3, 2.4 + i * 0.3)); place(st, lerp(PILE.x, 1480 + i * 40, p), lerp(PILE.y, 420, p) - Math.sin(Math.PI * p) * 50, 0.74, 0); st.opacity = eo(seg(t, 1.7 + i * 0.3, 1.75 + i * 0.3)); });
    this.h1.textContent = T.hand + ' 2'; this.h2.textContent = T.hand + ' ' + (t < 2.1 ? 1 : t < 2.4 ? 2 : 3);
    this.cmp.opacity = eo(seg(t, 3.4, 3.8));
    // beat 4: 1 damage
    popAt(this.dm, t, 5.0); this.s2.transform = 'translateX(' + shake(t, 5.0) + 'px)'; this.pip.opacity = 1 - eo(seg(t, 5.1, 5.3));
    showCaps(this.cap, t, [[0.0, 0.4, 1.5, 1.8], [1.6, 2.0, 3.2, 3.5], [3.4, 3.8, 4.9, 5.2], [5.0, 5.4, 99, 100]]);
  },
});
