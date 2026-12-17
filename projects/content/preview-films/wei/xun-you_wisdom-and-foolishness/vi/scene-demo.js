// Wisdom and Foolishness (Xun You, Wei). Ranks, hand cards, HP and seats are made up and listed as such in the hand-over.
const T = {"owner":"Tuân Du","other":"Người chơi 2","hp":"Sinh lực","skill":"Trí ngu","hand":"Bài trên tay","zone":"Chồng bài bỏ","pile":"Chồng bài rút","whoSize":56,"c1":"Tuân Du chịu sát thương","c2":"Ông rút 1 lá bài","c3":"Ông cho xem bài: cả ba đều đỏ","c4":"Cùng màu: Người chơi 2 bỏ một lá bài"};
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
    const owner = PANEL('demo-s1', 140, 220, 560, 500, T.owner, T.whoSize, 3, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div><p class="lbl demo-h1" style="left:36px;top:306px"></p></div>';
    const other = PANEL('demo-s2', 1200, 300, 560, 260, T.other, T.whoSize, 3, 'o') + '</div>';
    const zone = '<div class="zone" style="left:780px;top:520px;width:360px;height:240px"><p>' + T.zone + '</p></div><p class="lbl" style="position:absolute;margin:0;left:884px;top:440px">' + T.pile + '</p>';
    kit.stage.append(kit.h('<div class="ground">' + owner + other + zone +
      BK('demo-pile') + BK('demo-b1') + BK('demo-b2') + BK('demo-b3') + RED('demo-f1', '\u2665', '3') + RED('demo-f2', '\u2666', '8') + RED('demo-f3', '\u2665', 'Q') + BK('demo-x') +
      '<p class="demo-dmg" style="position:absolute;margin:0;left:580px;top:330px;font-family:var(--display);font-size:84px;font-weight:700;color:var(--accent)">-1</p>' +
      '<svg style="position:absolute;left:0;top:0" width="1920" height="1080">' + PATH('demo-ar', 'M1190 540 L730 540') + PATH('demo-ah', 'M758 514 L712 540 L758 566') + '</svg>' + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.s1 = g('.demo-s1'); this.pile = g('.demo-pile'); this.b = [g('.demo-b1'), g('.demo-b2'), g('.demo-b3')]; this.f = [g('.demo-f1'), g('.demo-f2'), g('.demo-f3')];
    this.x = g('.demo-x'); this.dmg = g('.demo-dmg'); this.ar = g('.demo-ar'); this.ah = g('.demo-ah'); this.pip = g('.demo-p2'); this.h1 = grab(kit, '.demo-h1');
    this.cap = Array.from({ length: 4 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    const PILE = { x: 960, y: 330 };
    place(this.pile, PILE.x, PILE.y, 0.74, 0);
    // beat 1: Seat 2 hits him
    const t1 = 0.5;
    drawLine(this.ar, t, t1 - 0.2, t1 + 0.3, t1 + 1.0); drawLine(this.ah, t, t1 + 0.15, t1 + 0.4, t1 + 1.0);
    this.s1.transform = 'translateX(' + shake(t, t1 + 0.3) + 'px)';
    this.pip.opacity = 1 - eo(seg(t, t1 + 0.4, t1 + 0.6));
    popAt(this.dmg, t, t1 + 0.3);
    this.lit.opacity = fade(t, 1.4, 1.8, 6.8, 7.2);
    // hand: 2 cards, a third is drawn (beat 2), then all are shown (beat 3)
    const d = eio(seg(t, 1.7, 2.4)), s2 = SLOT(2);
    const flip = seg(t, 3.0, 3.5), up = flip >= 0.5, sx = Math.abs(1 - 2 * flip);
    for (let i = 0; i < 3; i++) {
      const s = SLOT(i);
      const x = i === 2 ? lerp(PILE.x, s.x, d) : s.x, y = i === 2 ? lerp(PILE.y, s.y, d) - Math.sin(Math.PI * d) * 70 : s.y;
      place(this.b[i], x, y, 0.74, 0, sx); place(this.f[i], x, y, 0.74, 0, sx);
      const here = i === 2 ? (t >= 1.7 ? 1 : 0) : 1;
      this.b[i].opacity = up ? 0 : here; this.f[i].opacity = up ? here : 0;
    }
    this.h1.textContent = T.hand + ' ' + (t < 2.4 ? 2 : 3);
    // beat 4: Seat 2 discards a hand card
    const e = eio(seg(t, 4.8, 5.6)), from = { x: 1480, y: 430 }, to = { x: 960, y: 640 };
    place(this.x, lerp(from.x, to.x, e), lerp(from.y, to.y, e) - Math.sin(Math.PI * e) * 80, lerp(0.74, 0.8, e), lerp(0, 4, e));
    this.x.opacity = eo(seg(t, 4.7, 4.8)) * (1 - 0);
    showCaps(this.cap, t, [[0.0, 0.4, 1.4, 1.7], [1.6, 2.0, 2.9, 3.2], [3.0, 3.4, 4.6, 4.9], [4.7, 5.1, 99, 100]]);
  },
});
