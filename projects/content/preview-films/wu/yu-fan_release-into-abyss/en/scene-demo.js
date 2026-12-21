// Release Into Abyss (Yu Fan, Wu): a card of his about to be discarded goes on top of the Draw Pile instead.
// Seats, cards and HP are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const W12 = [[0.2, 0.6, 2.0, 2.3], [2.3, 2.7, 4.0, 4.3], [4.3, 4.7, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:64px">Yu Fan</p>' +
      '<p class="lbl" style="left:36px;top:124px">HP</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Release Into Abyss</div><div class="chip lit demo-lit" style="left:36px;top:236px">Release Into Abyss</div>' +
      '<div class="cback demo-b0" style="left:36px;top:346px"></div><div class="cback demo-b1" style="left:148px;top:346px"></div></div>' +
      '<p class="lbl" style="position:absolute;margin:0;left:740px;top:440px;width:300px;text-align:center">Discard Pile</p><div class="zone" style="left:790px;top:490px;width:200px;height:260px"></div>' +
      '<p class="lbl" style="position:absolute;margin:0;left:1350px;top:260px;width:300px;text-align:center">Draw Pile</p><div class="zone" style="left:1400px;top:310px;width:200px;height:260px"></div>' +
      CARD('demo-c', '♦', '9', true) + '<div class="sha bk demo-d0"></div><div class="sha bk demo-d1"></div>' +
      '<p class="cap demo-c0" style="font-size:62px">A card of Yu Fan is about to be discarded</p>' + '<p class="cap demo-c1" style="font-size:62px">Release Into Abyss: put it on the Draw Pile instead</p>' + '<p class="cap demo-c2" style="font-size:62px">The card goes on top of the Draw Pile</p>' + '</div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.c = q('.demo-c').style; this.b1 = q('.demo-b1').style; this.d0 = q('.demo-d0').style; this.d1 = q('.demo-d1').style;
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    // 0.3-2.0: the card leaves his hand towards the Discard Pile, and stops short
    const p = eio(seg(t, 0.4, 1.4));
    const toDraw = eio(seg(t, 4.5, 5.5));
    let x = lerp(336, 890, p), y = lerp(611, 620, p) - Math.sin(Math.PI * p) * 40;
    x = lerp(x, 1500, toDraw); y = lerp(y, 440, toDraw) - Math.sin(Math.PI * toDraw) * 60;
    this.c.display = t < 0.4 ? 'none' : 'block'; this.b1.opacity = t < 0.4 ? 1 : 0;
    place(this.c, x, y, 0.9, 0);
    this.lit.opacity = eo(seg(t, 2.3, 2.7));
    // 4.5: it goes on top of the Draw Pile (a stack of backs under it)
    this.d0.display = this.d1.display = 'block';
    place(this.d0, 1500, 446, 0.9, 0); place(this.d1, 1504, 442, 0.9, 0);
    this.d0.opacity = 1; this.d1.opacity = 1;
    capWin(this.cap, W12, t);
  },
});
