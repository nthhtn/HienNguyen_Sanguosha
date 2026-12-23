// Extermination (Li Ru, Qun): a black Tool with 1 target may take 1 more target.
// Seats, cards and HP are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const W17 = [[0.2, 0.6, 2.2, 2.5], [2.5, 2.9, 4.4, 4.7], [4.7, 5.1, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat demo-lr" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:64px">Lý Nho</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Diệt kế</div><div class="chip lit demo-lit" style="left:36px;top:236px">Diệt kế</div><div class="cback demo-b0" style="left:36px;top:346px"></div></div>' +
      '<div class="seat demo-s2" style="left:1200px;top:150px;width:560px;height:200px"><p class="who" style="left:36px;top:30px;font-size:56px">Người chơi 2</p><div class="pips" style="left:36px;top:124px">' + PIP + PIP + PIP + PIP + '</div></div>' +
      '<div class="seat demo-s3" style="left:1200px;top:420px;width:560px;height:200px"><p class="who" style="left:36px;top:30px;font-size:56px">Người chơi 3</p><div class="pips" style="left:36px;top:124px">' + PIP + PIP + PIP + PIP + '</div></div>' +
      '<div class="ring demo-ring" style="left:1186px;top:406px;width:588px;height:228px"></div>' +
      CARD('demo-c', '♠', '5', false) + CARD('demo-c2', '♠', '5', false) +
      '<p class="lbl demo-nm" style="position:absolute;margin:0;left:760px;top:700px;width:400px;text-align:center;font-size:36px">Tháo Gỡ</p>' +
      '<p class="cap demo-c0" style="font-size:50px">Lý Nho dùng Tháo Gỡ đen vào Người chơi 2</p>' + '<p class="cap demo-c1" style="font-size:50px">Diệt kế: ông thêm Người chơi 3 làm mục tiêu</p>' + '<p class="cap demo-c2" style="font-size:50px">Cùng lá bài đó có hiệu lực với cả hai người</p>' + '</div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.c = q('.demo-c').style; this.c2 = q('.demo-c2').style; this.ring = q('.demo-ring').style; this.nm = q('.demo-nm').style; this.b0 = q('.demo-b0').style;
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    const p = eio(seg(t, 0.4, 1.4));
    this.b0.opacity = t < 0.4 ? 1 : 0;
    this.c.display = t < 0.4 ? 'none' : 'block';
    place(this.c, lerp(224, 1480, p), lerp(611, 250, p) - Math.sin(Math.PI * p) * 70, 0.74, lerp(0, 5, p));
    this.nm.opacity = eo(seg(t, 0.6, 1.0)) * (1 - eio(seg(t, 2.2, 2.5)));
    this.lit.opacity = eo(seg(t, 2.5, 2.9));
    this.ring.opacity = eo(seg(t, 3.1, 3.5));
    const r = eio(seg(t, 4.8, 5.6));
    this.c2.display = t < 4.8 ? 'none' : 'block';
    place(this.c2, lerp(224, 1480, r), lerp(611, 520, r) - Math.sin(Math.PI * r) * 70, 0.74, lerp(0, 5, r));
    capWin(this.cap, W17, t);
  },
});
