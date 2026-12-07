// Takeover (Sun Ce, Wu), vi: a Wu seat Competes with Sun Ce in its Play Phase and he wins, so he keeps both cards.
// Seat 2, its Force tag, the hand sizes and the two Compete cards are made up and listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const CARD = (cls, glyph, rank) => '<div class="sha ' + cls + '"><b style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const WIN = [[0.0, 0.4, 1.4, 1.7], [1.5, 1.9, 2.9, 3.2], [3.0, 3.4, 4.4, 4.7], [4.5, 4.9, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat" style="left:140px;top:220px;width:560px;height:500px"><p class="who" style="left:36px;top:30px;font-size:64px">Tôn Sách</p>' +
      '<p class="lbl demo-hand" style="left:36px;top:124px">Bài trên tay 3</p>' +
      '<div class="chip" style="left:36px;top:210px">Chế bá</div><div class="chip lit demo-lit" style="left:36px;top:210px">Chế bá</div>' +
      '<p class="who demo-won" style="left:36px;top:320px;font-size:48px;color:var(--accent)">Thắng</p></div>' +
      '<div class="seat" style="left:1160px;top:170px;width:640px;height:220px"><p class="who" style="left:36px;top:30px;font-size:56px">Người chơi 2</p><p class="lbl" style="left:440px;top:48px">Ngô</p>' +
      '<div class="chip demo-phase" style="left:36px;top:130px">Giai đoạn ra bài</div></div>' +
      '<div class="ring demo-ring" style="left:1154px;top:164px;width:652px;height:232px"></div>' +
      '<div class="sha bk demo-b1"></div>' + CARD('demo-f1', '\u2660', 'K') + '<div class="sha bk demo-b2"></div>' + CARD('demo-f2', '\u2663', '6') +
      '<p class="cap demo-c1" style="font-size:40px">Đến giai đoạn ra bài của Người chơi 2</p><p class="cap demo-c2" style="font-size:40px">Người chơi 2, người thuộc Ngô, dùng Chế bá để đấu điểm với Tôn Sách</p><p class="cap demo-c3" style="font-size:40px">K của Tôn Sách thắng 6 của Người chơi 2</p><p class="cap demo-c4" style="font-size:40px">Tôn Sách giữ cả hai lá bài</p></div>'));
    const q = s => kit.stage.querySelector(s);
    this.hand = q('.demo-hand'); this.lit = q('.demo-lit').style; this.won = q('.demo-won').style; this.phase = q('.demo-phase').style; this.ring = q('.demo-ring').style;
    this.b1 = q('.demo-b1').style; this.f1 = q('.demo-f1').style; this.b2 = q('.demo-b2').style; this.f2 = q('.demo-f2').style;
    this.c = [1, 2, 3, 4].map(i => q('.demo-c' + i).style);
  },
  render(t) {
    this.phase.opacity = eo(seg(t, 0.1, 0.4));
    this.lit.opacity = eo(seg(t, 1.5, 1.8));
    this.ring.opacity = eo(seg(t, 1.5, 1.8)) * (1 - eio(seg(t, 3.0, 3.4)));
    const d1 = eio(seg(t, 1.7, 2.5));                                     // both Compete cards come to the middle face down
    const f = seg(t, 3.0, 3.5), sx = Math.abs(1 - 2 * f);                 // and flip over
    const g = eio(seg(t, 4.6, 5.5));                                      // Sun Ce keeps both
    const x1 = lerp(lerp(540, 800, d1), 440, g), y1 = lerp(lerp(560, 450, d1), 610, g);
    const x2 = lerp(lerp(1560, 960, d1), 600, g), y2 = lerp(lerp(280, 450, d1), 610, g);
    const show = eo(seg(t, 1.7, 1.9)) * (1 - eio(seg(t, 5.5, 5.9)));
    this.b1.opacity = f < 0.5 ? show : 0; this.f1.opacity = f < 0.5 ? 0 : show;
    this.b2.opacity = f < 0.5 ? show : 0; this.f2.opacity = f < 0.5 ? 0 : show;
    place(this.b1, x1, y1, 0.8, 0, sx); place(this.f1, x1, y1, 0.8, 0, sx);
    place(this.b2, x2, y2, 0.8, 0, sx); place(this.f2, x2, y2, 0.8, 0, sx);
    this.won.opacity = eo(seg(t, 3.5, 3.8)) * (1 - eio(seg(t, 5.5, 5.9)));
    this.hand.textContent = t < 5.5 ? 'Bài trên tay 3' : 'Bài trên tay 5';
    WIN.forEach((w, i) => {
      const inn = eo(seg(t, w[0], w[1]));
      this.c[i].opacity = inn * (1 - eio(seg(t, w[2], w[3])));
      this.c[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)';
    });
  },
});
