// Exaltation (Cao Pi, Wei), vi: a Wei seat's Judgment ends up black and it lets Cao Pi draw; a Shu seat's black Judgment does not.
// Seats, Force tags, ranks and hand sizes are made up and listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const CARD = (cls, glyph, rank) => '<div class="sha ' + cls + '"><b style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const WIN = [[0.0, 0.4, 1.4, 1.7], [1.5, 1.9, 2.9, 3.2], [3.0, 3.4, 4.4, 4.7], [4.5, 4.9, 99, 100]];
kit.scene('demo', {
  init(kit) {
    let backs = '';
    for (let i = 0; i < 3; i++) backs += '<div class="cback" style="left:' + (36 + i * 112) + 'px;top:346px"></div>';
    backs += '<div class="cback demo-new" style="left:372px;top:346px"></div>';
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat" style="left:140px;top:220px;width:560px;height:500px"><p class="who" style="left:36px;top:30px;font-size:64px">Tào Phi</p>' +
      '<div class="chip" style="left:36px;top:150px">Tụng uy</div><div class="chip lit demo-lit" style="left:36px;top:150px">Tụng uy</div>' +
      '<p class="lbl demo-hand" style="left:36px;top:306px">Bài trên tay 3</p>' + backs + '</div>' +
      '<div class="seat" style="left:1200px;top:170px;width:560px;height:230px"><p class="who" style="left:36px;top:30px;font-size:56px">Người chơi 2</p><p class="lbl" style="left:36px;top:110px">Ngụy</p></div>' +
      '<div class="seat" style="left:1200px;top:450px;width:560px;height:230px"><p class="who" style="left:36px;top:30px;font-size:56px">Người chơi 3</p><p class="lbl" style="left:36px;top:110px">Thục</p></div>' +
      '<div class="ring demo-ring" style="left:1194px;top:164px;width:572px;height:242px"></div>' +
      '<div class="zone" style="left:780px;top:470px;width:360px;height:240px"><p>Chồng bài rút</p></div>' +
      '<div class="sha bk demo-b1"></div>' + CARD('demo-f1', '\u2663', '7') + '<div class="sha bk demo-b2"></div>' + CARD('demo-f2', '\u2660', 'K') + '<div class="sha bk demo-dr"></div>' +
      '<p class="cap demo-c1" style="font-size:56px">Người chơi 2 lật được lá phán xét đen</p><p class="cap demo-c2" style="font-size:56px">Người chơi 2 có thể cho Tào Phi rút bài</p><p class="cap demo-c3" style="font-size:56px">Tào Phi rút một lá bài</p><p class="cap demo-c4" style="font-size:56px">Người thuộc Thục không kích hoạt được</p></div>'));
    const q = s => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.ring = q('.demo-ring').style; this.hand = q('.demo-hand'); this.nw = q('.demo-new').style;
    this.b1 = q('.demo-b1').style; this.f1 = q('.demo-f1').style; this.b2 = q('.demo-b2').style; this.f2 = q('.demo-f2').style; this.dr = q('.demo-dr').style;
    this.c = [1, 2, 3, 4].map(i => q('.demo-c' + i).style);
  },
  render(t) {
    const a = seg(t, 0.2, 0.7), sa = Math.abs(1 - 2 * a);                 // Seat 2's Judgment flips over
    this.b1.opacity = a < 0.5 ? 1 : 0; this.f1.opacity = a < 0.5 ? 0 : 1;
    place(this.b1, 1690, 285, 0.9, 0, sa); place(this.f1, 1690, 285, 0.9, 0, sa);
    const b = seg(t, 4.6, 5.1), sb = Math.abs(1 - 2 * b);                 // Seat 3's Judgment flips over
    this.b2.opacity = t < 4.6 ? 0 : (b < 0.5 ? 1 : 0); this.f2.opacity = b < 0.5 ? 0 : 1;
    place(this.b2, 1690, 565, 0.9, 0, sb); place(this.f2, 1690, 565, 0.9, 0, sb);
    this.lit.opacity = eo(seg(t, 1.5, 1.9));
    this.ring.opacity = eo(seg(t, 1.5, 1.9));
    const p = eio(seg(t, 3.2, 4.0));                                       // Cao Pi draws one card
    this.dr.opacity = t < 3.2 || t >= 4.0 ? 0 : 1;
    place(this.dr, lerp(960, 560, p), lerp(590, 631, p) - Math.sin(Math.PI * p) * 70, lerp(0.74, 0.74, p), lerp(0, -4, p));
    this.nw.opacity = t >= 4.0 ? 1 : 0;
    this.hand.textContent = t < 4.0 ? 'Bài trên tay 3' : 'Bài trên tay 4';
    WIN.forEach((w, i) => {
      const inn = eo(seg(t, w[0], w[1]));
      this.c[i].opacity = inn * (1 - eio(seg(t, w[2], w[3])));
      this.c[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)';
    });
  },
});
