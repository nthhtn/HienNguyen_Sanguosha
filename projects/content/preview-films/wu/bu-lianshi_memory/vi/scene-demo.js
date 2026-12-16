// Memory (Bu Lianshi, Wu). HP, seats and cards are made up and listed as such in the hand-over.
const T = {"owner":"Bộ Luyện Sư","other":"Người chơi 2","other3":"Người chơi 3","skill":"Truy ức","hp":"Sinh lực","hand":"Bài trên tay","pile":"Chồng bài rút","dead":"Trận vong","killer":"Người giết","whoSize":48,"c1":"Khi Bộ Luyện Sư chết","c2":"Bà chọn một người không phải người giết bà","c3":"Người đó hồi 1 Sinh lực","c4":"và rút 3 lá bài"};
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
    const owner = PANEL('demo-s1', 140, 220, 560, 340, T.owner, T.whoSize, 3, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div></div>';
    const s2 = PANEL('demo-s2', 1200, 170, 560, 240, T.other, T.whoSize, 4, 'a') + '<p class="lbl demo-h2" style="left:300px;top:110px"></p></div>';
    const s3 = PANEL('demo-s3', 1200, 450, 560, 240, T.other3, T.whoSize, 4, 'b') + '</div>';
    kit.stage.append(kit.h('<div class="ground">' + owner + s2 + s3 + RING('demo-g2', 1190, 160, 580, 260) + CHIP('demo-dead', 140, 600, T.dead, true) + CHIP('demo-kill', 1236, 650, T.killer, true) +
      '<p class="lbl" style="position:absolute;margin:0;left:884px;top:440px">' + T.pile + '</p>' + BK('demo-pile') + BK('demo-d1') + BK('demo-d2') + BK('demo-d3') +
      '<p class="demo-plus" style="position:absolute;margin:0;left:1620px;top:130px;font-family:var(--display);font-size:84px;font-weight:700;color:var(--accent)">+1</p>' + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.s1 = g('.demo-s1'); this.g2 = g('.demo-g2'); this.dead = g('.demo-dead'); this.kill = g('.demo-kill'); this.pile = g('.demo-pile'); this.plus = g('.demo-plus');
    this.d = [g('.demo-d1'), g('.demo-d2'), g('.demo-d3')]; this.h2 = grab(kit, '.demo-h2'); this.pa = [g('.demo-a2'), g('.demo-a3')];
    this.cap = Array.from({ length: 4 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    const PILE = { x: 960, y: 330 };
    place(this.pile, PILE.x, PILE.y, 0.74, 0);
    this.s1.opacity = 1 - 0.5 * eo(seg(t, 0.3, 0.7)); this.dead.opacity = eo(seg(t, 0.3, 0.7)); this.kill.opacity = eo(seg(t, 0.5, 0.9));
    // Seat 2 is hurt: 2 of its 4 pips are empty until beat 3 refills one
    this.pa[0].opacity = 0; this.pa[1].opacity = 1 - 1 * eo(seg(t, 0.0, 0.01)) + eo(seg(t, 3.3, 3.6)) * 1;
    this.lit.opacity = fade(t, 1.4, 1.8, 99, 100);
    this.g2.opacity = eo(seg(t, 1.9, 2.3));
    popAt(this.plus, t, 3.3);
    // beat 4: it draws 3 cards
    [0, 1, 2].forEach((i) => {
      const t0 = 4.8 + i * 0.25, p = eio(seg(t, t0, t0 + 0.6));
      place(this.d[i], lerp(PILE.x, 1330 + i * 70, p), lerp(PILE.y, 330, p) - Math.sin(Math.PI * p) * 50, 0.74, 0);
      this.d[i].opacity = eo(seg(t, t0, t0 + 0.05)) * (1 - eio(seg(t, 6.8, 7.2)));
    });
    this.h2.textContent = T.hand + ' ' + (t < 5.4 ? 0 : t < 5.65 ? 1 : t < 5.9 ? 2 : 3);
    showCaps(this.cap, t, [[0.0, 0.4, 1.4, 1.7], [1.5, 1.9, 3.1, 3.4], [3.2, 3.6, 4.7, 5.0], [4.8, 5.2, 99, 100]]);
  },
});
