// Escort (Cao Cao, Wei), vi: Cao Cao needs a Shan and has none, so another Wei seat uses one for him.
// Seats, Force tags, the empty hand and the card faces are made up and listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span' + (red ? ' class="red"' : '') + '>' + rank + '</span></div>';
const WIN = [[0.0, 0.4, 1.4, 1.7], [1.5, 1.9, 2.9, 3.2], [3.0, 3.4, 4.4, 4.7], [4.5, 4.9, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat" style="left:140px;top:220px;width:560px;height:500px"><p class="who" style="left:36px;top:30px;font-size:64px">Tào Tháo</p>' +
      '<p class="lbl" style="left:36px;top:124px">Bài trên tay 0</p>' +
      '<div class="chip demo-need" style="left:36px;top:200px">Cần Thiểm</div>' +
      '<div class="chip" style="left:36px;top:300px">Hộ giá</div><div class="chip lit demo-lit" style="left:36px;top:300px">Hộ giá</div></div>' +
      '<div class="seat" style="left:1160px;top:120px;width:640px;height:220px"><p class="who" style="left:36px;top:30px;font-size:56px">Người chơi 3</p><p class="lbl" style="left:36px;top:110px">Thục</p></div>' +
      '<div class="seat" style="left:1160px;top:470px;width:640px;height:220px"><p class="who" style="left:36px;top:30px;font-size:56px">Người chơi 2</p><p class="lbl" style="left:36px;top:110px">Ngụy</p></div>' +
      '<div class="ring demo-ring" style="left:1154px;top:464px;width:652px;height:232px"></div>' +
      CARD('demo-sha', '\u2660', 'K') + CARD('demo-shan', '\u2666', '2', true) +
      '<p class="cap demo-c1" style="font-size:46px">Người chơi 3 dùng Sát vào Tào Tháo</p><p class="cap demo-c2" style="font-size:46px">Tào Tháo cần Thiểm nhưng không có</p><p class="cap demo-c3" style="font-size:46px">Hộ giá: Người chơi 2, người thuộc Ngụy, có thể dùng Thiểm thay ông</p><p class="cap demo-c4" style="font-size:46px">Người chơi 2 dùng Thiểm: Sát bị né</p></div>'));
    const q = s => kit.stage.querySelector(s);
    this.need = q('.demo-need').style; this.lit = q('.demo-lit').style; this.ring = q('.demo-ring').style; this.sha = q('.demo-sha').style; this.shan = q('.demo-shan').style;
    this.c = [1, 2, 3, 4].map(i => q('.demo-c' + i).style);
  },
  render(t) {
    const a = eio(seg(t, 0.1, 1.2));                                      // Seat 3's Sha flies to Cao Cao
    place(this.sha, lerp(1260, 440, a), lerp(250, 610, a), lerp(0.74, 0.9, a), 0);
    this.sha.opacity = eo(seg(t, 0, 0.2)) * (1 - eio(seg(t, 5.5, 6.0)));  // dodged
    this.need.opacity = eo(seg(t, 1.5, 1.9)) * (1 - eio(seg(t, 5.3, 5.6)));
    this.lit.opacity = eo(seg(t, 3.0, 3.3));
    this.ring.opacity = eo(seg(t, 3.0, 3.3)) * (1 - eio(seg(t, 4.5, 4.9)));
    const b = eio(seg(t, 4.5, 5.4));                                      // Seat 2's Shan flies to Cao Cao
    place(this.shan, lerp(1260, 600, b), lerp(580, 610, b), lerp(0.74, 0.9, b), 0);
    this.shan.opacity = eo(seg(t, 4.5, 4.7)) * (1 - eio(seg(t, 5.5, 6.0)));
    WIN.forEach((w, i) => {
      const inn = eo(seg(t, w[0], w[1]));
      this.c[i].opacity = inn * (1 - eio(seg(t, w[2], w[3])));
      this.c[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)';
    });
  },
});
