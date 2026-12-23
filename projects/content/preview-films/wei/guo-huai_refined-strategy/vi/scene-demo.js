// Refined Strategy (Guo Huai, Wei): at the start of his Discard Phase, if he used at least as many cards this turn as his HP, he may draw 2.
// Seats, cards, HP and hand size are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const SLOT = (n) => 224 + 112 * n;
const W2 = [[0.2, 0.6, 1.9, 2.2], [2.2, 2.6, 3.0, 3.3], [3.3, 3.7, 4.5, 4.8], [4.8, 5.2, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:64px">Quách Hoài</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + '<span class="pip"></span></div>' +
      '<div class="chip" style="left:36px;top:236px">Tinh sách</div><div class="chip lit demo-lit" style="left:36px;top:236px">Tinh sách</div>' +
      '<p class="lbl demo-h4" style="left:36px;top:306px">Bài 4</p><p class="lbl demo-h1" style="left:36px;top:306px">Bài 1</p><p class="lbl demo-h3" style="left:36px;top:306px">Bài 3</p>' +
      '<div class="cback" style="left:36px;top:346px"></div><div class="cback demo-b1" style="left:148px;top:346px"></div><div class="cback demo-b2" style="left:260px;top:346px"></div><div class="cback demo-b3" style="left:372px;top:346px"></div></div>' +
      '<p class="lbl demo-cnt" style="position:absolute;margin:0;left:800px;top:430px;width:600px;text-align:center;font-size:40px"></p>' +
      '<div class="chip demo-ph" style="left:960px;top:300px;background:var(--main);border-color:var(--main)">Giai đoạn bỏ bài</div>' +
      CARD('demo-u0', '♠', '7', false) + CARD('demo-u1', '♥', '3', true) + CARD('demo-u2', '♣', '9', false) +
      '<div class="sha bk demo-d0"></div><div class="sha bk demo-d1"></div>' +
      '<p class="cap demo-c0" style="font-size:56px">Quách Hoài dùng 3 lá bài trong lượt</p><p class="cap demo-c1" style="font-size:56px">Giai đoạn bỏ bài bắt đầu, Quách Hoài có 3 Sinh lực</p><p class="cap demo-c2" style="font-size:56px">Tinh sách: đã dùng 3 lá, Sinh lực 3</p><p class="cap demo-c3" style="font-size:56px">Dùng ít nhất bằng Sinh lực: rút 2 lá bài</p></div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.cnt = q('.demo-cnt'); this.ph = q('.demo-ph').style;
    this.h4 = q('.demo-h4').style; this.h1 = q('.demo-h1').style; this.h3 = q('.demo-h3').style;
    this.b = [1, 2, 3].map((i) => q('.demo-b' + i).style); this.u = [0, 1, 2].map((i) => q('.demo-u' + i).style); this.d = [0, 1].map((i) => q('.demo-d' + i).style);
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    for (let i = 0; i < 3; i++) {
      const a = 0.4 + i * 0.5, p = eio(seg(t, a, a + 0.7));
      this.u[i].display = t < a ? 'none' : 'block';
      place(this.u[i], lerp(SLOT(i + 1), 940 + i * 150, p), lerp(611, 600, p) - Math.sin(Math.PI * p) * 70, lerp(0.74, 0.74, p), lerp(0, (i - 1) * 4, p));
      this.b[i].opacity = t < a ? 1 : 0;
    }
    const used = t >= 1.9 ? 3 : t >= 1.4 ? 2 : t >= 0.9 ? 1 : 0;
    this.cnt.textContent = 'Đã dùng ' + used;
    this.cnt.style.opacity = eo(seg(t, 0.3, 0.6));
    this.ph.opacity = eo(seg(t, 2.2, 2.6)); 
    this.lit.opacity = eo(seg(t, 3.3, 3.7));
    for (let i = 0; i < 2; i++) {
      const a = 4.8 + i * 0.3, p = eio(seg(t, a, a + 0.7));
      this.d[i].display = t < a ? 'none' : 'block';
      place(this.d[i], lerp(1650, SLOT(i + 1), p), lerp(330, 611, p) - Math.sin(Math.PI * p) * 80, 0.74, lerp(0, 3, p));
    }
    this.h4.opacity = t < 0.4 ? 1 : 0; this.h1.opacity = t >= 0.4 && t < 5.8 ? 1 : 0; this.h3.opacity = t >= 5.8 ? 1 : 0;
    capWin(this.cap, W2, t);
  },
});
