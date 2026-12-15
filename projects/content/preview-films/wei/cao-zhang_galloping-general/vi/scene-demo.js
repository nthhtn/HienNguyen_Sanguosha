// Galloping General (Cao Zhang, Wei). Ranks, hand sizes, HP, distance and seats are made up and listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const T = {"owner":"Tào Chương","other":"Người chơi 2","hp":"Sinh lực","skill":"Tương trì","hand":"Bài trên tay","pile":"Chồng bài rút","o1":"Lựa chọn 1: +1 bài","o2":"Lựa chọn 2: -1 bài","sha":"Sát","duel":"Quyết Đấu","dist":"Khoảng cách 3","extra":"Thêm 1 Sát","whoSize":56,"c1":"Tương trì: chọn 1 lựa chọn khi rút bài","c2":"Lựa chọn 1: rút thêm 1 lá bài","c3":"Cả lượt không dùng được Sát, kể cả đáp lại","c4":"Lựa chọn 2: rút ít hơn 1 lá bài","c5":"Thêm 1 Sát, và Sát không giới hạn khoảng cách"};
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIPS = (n, tag) => { let h = ''; for (let i = 0; i < n; i++) h += '<span class="pip"><i class="demo-' + tag + i + '"></i></span>'; return h; };
const SLOT = (n) => ({ x: 224 + 112 * n, y: 631 });
const PILE = { x: 960, y: 330 };
const grab = (kit, sel) => kit.stage.querySelector(sel);
const showCaps = (caps, t, win) => win.forEach((w, i) => { const a = eo(seg(t, w[0], w[1])); caps[i].opacity = a * (1 - eio(seg(t, w[2], w[3]))); caps[i].transform = 'translateY(' + lerp(18, 0, a) + 'px)'; });
const fade = (t, a, b, c, d) => eo(seg(t, a, b)) * (1 - eio(seg(t, c, d)));
const draw = (sh, hd, t, a, fadeAt) => { sh.strokeDashoffset = 1 - eo(seg(t, a, a + 0.4)); hd.strokeDashoffset = 1 - eo(seg(t, a + 0.35, a + 0.55)); const o = t < a ? 0 : 1 - eio(seg(t, fadeAt, fadeAt + 0.4)); sh.opacity = o; hd.opacity = o; };
const LINE = 'fill:none;stroke:var(--accent);stroke-width:8;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 1;stroke-dashoffset:1;opacity:0';
const PATH = (cls, d) => '<path class="' + cls + '" pathLength="1" d="' + d + '" style="' + LINE + '"/>';
const SHA = (cls) => '<div class="sha ' + cls + '"><span style="font-size:40px;font-weight:700">' + T.sha + '</span></div>';
const BK = (cls) => '<div class="sha bk ' + cls + '"></div>';
const CHIP = (cls, x, y, text, lit) => '<div class="chip' + (lit ? ' lit' : '') + ' ' + cls + '" style="left:' + x + 'px;top:' + y + 'px">' + text + '</div>';
const CAPS = (n) => { let h = ''; for (let i = 1; i <= n; i++) h += '<p class="cap demo-c' + i + '">' + T['c' + i] + '</p>'; return h; };

kit.scene('demo', {
  init(kit) {
    const owner = '<div class="seat demo-s1" style="left:140px;top:220px;width:560px;height:500px"><p class="who" style="left:36px;top:30px;font-size:' + T.whoSize + 'px">' + T.owner + '</p>' +
      '<p class="lbl" style="left:36px;top:124px">' + T.hp + '</p><div class="pips" style="left:36px;top:164px">' + PIPS(4, 'p') + '</div>' +
      '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div>' +
      '<p class="lbl demo-h1" style="left:36px;top:306px"></p></div>';
    const other = '<div class="seat demo-s2" style="left:1200px;top:300px;width:560px;height:260px"><p class="who" style="left:36px;top:30px;font-size:' + T.whoSize + 'px">' + T.other + '</p>' +
      '<p class="lbl" style="left:36px;top:124px">' + T.hp + '</p><div class="pips" style="left:36px;top:164px">' + PIPS(4, 'o') + '</div></div>';
    const pile = '<p class="lbl" style="position:absolute;margin:0;left:884px;top:440px">' + T.pile + '</p>';
    kit.stage.append(kit.h('<div class="ground">' + owner + other + pile +
      CHIP('', 140, 150, T.o1) + CHIP('demo-op1', 140, 150, T.o1, true) + CHIP('', 560, 150, T.o2) + CHIP('demo-op2', 560, 150, T.o2, true) +
      BK('demo-pile') + SHA('demo-sa') + SHA('demo-sb') + BK('demo-d1') + BK('demo-d2') + BK('demo-d3') + BK('demo-d4') +
      CHIP('demo-duel', 1236, 400, T.duel, true) + CHIP('demo-dist', 1236, 210, T.dist) + CHIP('demo-extra', 1236, 600, T.extra, true) +
      '<svg style="position:absolute;left:0;top:0" width="1920" height="1080">' + PATH('demo-sh', 'M1190 430 L730 430') + PATH('demo-hd', 'M758 404 L712 430 L758 456') + PATH('demo-x1', 'M180 585 L268 677') + PATH('demo-x2', 'M268 585 L180 677') + '</svg>' + CAPS(5) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.o1 = g('.demo-op1'); this.o2 = g('.demo-op2'); this.pile = g('.demo-pile'); this.sa = g('.demo-sa'); this.sb = g('.demo-sb');
    this.d = [g('.demo-d1'), g('.demo-d2'), g('.demo-d3'), g('.demo-d4')]; this.duel = g('.demo-duel'); this.dist = g('.demo-dist'); this.extra = g('.demo-extra');
    this.sh = g('.demo-sh'); this.hd = g('.demo-hd'); this.x1 = g('.demo-x1'); this.x2 = g('.demo-x2'); this.h1 = grab(kit, '.demo-h1'); this.cap = Array.from({ length: 5 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    this.lit.opacity = fade(t, 0.0, 0.4, 7.6, 8.0);
    this.o1.opacity = fade(t, 1.4, 1.7, 4.0, 4.4);
    this.o2.opacity = fade(t, 4.4, 4.7, 7.6, 8.0);
    place(this.pile, PILE.x, PILE.y, 0.74, 0);
    // Turn A (1.4 to 4.4): option 1 draws 3 cards, then no Sha. Turn B (4.4 on): option 2 draws 1 card, then 2 Sha at Seat 2.
    const A = [1.5, 1.7, 1.9];
    A.forEach((t0, i) => {
      const p = eio(seg(t, t0, t0 + 0.6)), s = SLOT(i + 1);
      place(this.d[i], lerp(PILE.x, s.x, p), lerp(PILE.y, s.y, p) - Math.sin(Math.PI * p) * 70, 0.74, 0);
      this.d[i].opacity = eo(seg(t, t0, t0 + 0.05)) * (1 - eio(seg(t, 4.1, 4.5)));
    });
    const pB = eio(seg(t, 4.6, 5.2)), sB = SLOT(2);
    place(this.d[3], lerp(PILE.x, sB.x, pB), lerp(PILE.y, sB.y, pB) - Math.sin(Math.PI * pB) * 70, 0.74, 0);
    this.d[3].opacity = eo(seg(t, 4.6, 4.65));
    // The Sha in the hand: one in Turn A, two in Turn B; both fly at Seat 2 in beat 5.
    const f1 = eio(seg(t, 5.9, 6.5)), f2 = eio(seg(t, 6.5, 7.1)), s0 = SLOT(0), s1 = SLOT(1);
    place(this.sa, lerp(s0.x, 1500, f1), lerp(s0.y, 430, f1) - Math.sin(Math.PI * f1) * 90, lerp(0.74, 0.9, f1), 0);
    this.sa.opacity = 1 - eio(seg(t, 6.5, 6.8));
    place(this.sb, lerp(s1.x, 1500, f2), lerp(s1.y, 430, f2) - Math.sin(Math.PI * f2) * 90, lerp(0.74, 0.9, f2), 0);
    this.sb.opacity = eo(seg(t, 4.4, 4.7)) * (1 - eio(seg(t, 7.1, 7.4)));
    // Hand label counts what is in the hand now.
    let n = 1;
    if (t >= 2.1) n = 2; if (t >= 2.3) n = 3; if (t >= 2.5) n = 4;
    if (t >= 4.5) n = 2; if (t >= 5.2) n = 3; if (t >= 5.9) n = 2; if (t >= 6.5) n = 1;
    this.h1.textContent = T.hand + ' ' + n;
    // Beat 3: Seat 2 Duels him, and neither his Sha play nor answer works.
    this.duel.opacity = fade(t, 2.9, 3.2, 4.1, 4.4);
    draw(this.sh, this.hd, t, 2.9, 4.0);
    const x = seg(t, 3.4, 3.8);
    this.x1.strokeDashoffset = 1 - eo(x); this.x2.strokeDashoffset = 1 - eo(seg(t, 3.55, 3.95));
    this.x1.opacity = t < 3.4 ? 0 : 1 - eio(seg(t, 4.1, 4.4)); this.x2.opacity = this.x1.opacity;
    this.dist.opacity = fade(t, 5.6, 5.9, 7.6, 8.0);
    this.extra.opacity = fade(t, 6.4, 6.7, 7.6, 8.0);
    showCaps(this.cap, t, [[0.0, 0.4, 1.2, 1.5], [1.4, 1.8, 2.7, 3.0], [2.9, 3.3, 4.1, 4.4], [4.4, 4.8, 5.7, 6.0], [5.9, 6.3, 99, 100]]);
  },
});
