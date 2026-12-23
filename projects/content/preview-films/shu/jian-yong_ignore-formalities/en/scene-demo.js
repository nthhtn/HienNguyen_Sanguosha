// Ignore Formalities (Jian Yong, Shu): after a compete he keeps the loser's card; the winner's is discarded.
// Seats, cards and ranks are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const W8 = [[0.2, 0.6, 1.9, 2.2], [2.2, 2.6, 3.9, 4.2], [4.2, 4.6, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat demo-jy" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:64px">Jian Yong</p>' +
      '<p class="lbl" style="left:36px;top:124px">HP</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Ignore Formalities</div><div class="chip lit demo-lit" style="left:36px;top:236px">Ignore Formalities</div>' +
      '<p class="lbl demo-h2" style="left:36px;top:306px">Hand 2</p><p class="lbl demo-h1" style="left:36px;top:306px">Hand 1</p><p class="lbl demo-h3" style="left:36px;top:306px">Hand 2</p>' +
      '<div class="cback demo-b0" style="left:36px;top:346px"></div><div class="cback demo-b1" style="left:148px;top:346px"></div></div>' +
      '<div class="seat demo-s2" style="left:1200px;top:150px;width:560px;height:200px"><p class="who" style="left:36px;top:30px;font-size:64px">Seat 2</p></div>' +
      '<div class="seat demo-s3" style="left:1200px;top:420px;width:560px;height:200px"><p class="who" style="left:36px;top:30px;font-size:64px">Seat 3</p></div>' +
      CARD('demo-ua', '♠', 'Q', false) + CARD('demo-ub', '♥', '3', true) + '<div class="sha bk demo-ka"></div><div class="sha bk demo-kb"></div>' +
      '<p class="lbl" style="position:absolute;margin:0;left:620px;top:490px;width:300px;text-align:center">Discard Pile</p>' + '<p class="cap demo-c0" style="font-size:66px">Jian Yong competes: 12 beats 3</p>' + '<p class="cap demo-c1" style="font-size:66px">The winner’s card is discarded</p>' + '<p class="cap demo-c2" style="font-size:66px">Jian Yong keeps the loser’s card</p>' + '</div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.ua = q('.demo-ua').style; this.ub = q('.demo-ub').style; this.ka = q('.demo-ka').style; this.kb = q('.demo-kb').style;
    this.b0 = q('.demo-b0').style; this.b1 = q('.demo-b1').style; this.h2 = q('.demo-h2').style; this.h1 = q('.demo-h1').style; this.h3 = q('.demo-h3').style;
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    this.lit.opacity = eo(seg(t, 0.2, 0.6));
    const p = eio(seg(t, 0.4, 1.1)), fl = seg(t, 1.2, 1.7), up = fl >= 0.5, sx = Math.abs(1 - 2 * fl);
    const d = eio(seg(t, 2.6, 3.4)), k = eio(seg(t, 4.4, 5.2));
    // his card (Q) goes to the Discard Pile; Seat 2's card (3) comes to his hand
    let ax = lerp(224, 880, p), ay = lerp(611, 560, p); ax = lerp(ax, 770, d); ay = lerp(ay, 660, d);
    let bx = lerp(1480, 1040, p), by = lerp(250, 560, p); bx = lerp(bx, 336, k); by = lerp(by, 611, k);
    const s = lerp(0.9, 0.74, k);
    this.ka.display = this.ua.display = t < 0.4 ? 'none' : 'block'; this.kb.display = this.ub.display = t < 0.4 ? 'none' : 'block';
    this.ka.opacity = up ? 0 : 1; this.ua.opacity = up ? 1 : 0; this.kb.opacity = up ? 0 : 1; this.ub.opacity = up ? 1 : 0;
    place(this.ka, ax, ay, 0.9, 0, sx); place(this.ua, ax, ay, 0.9, 0, sx); place(this.kb, bx, by, s, 0, sx); place(this.ub, bx, by, s, 0, sx);
    this.b0.opacity = t < 0.4 ? 1 : 0;
    this.h2.opacity = t < 0.4 ? 1 : 0; this.h1.opacity = t >= 0.4 && t < 5.2 ? 1 : 0; this.h3.opacity = t >= 5.2 ? 1 : 0;
    capWin(this.cap, W8, t);
  },
});
