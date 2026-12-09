// Amber Sky (Zhang Jiao, Qun), en: in its own Play Phase another seat gives Zhang Jiao a Shan.
// Seat 2, the hand sizes and the card face are made up and listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const CARD = (cls, glyph, rank) => '<div class="sha ' + cls + '"><b class="red" style="font-size:96px">' + glyph + '</b><span class="red">' + rank + '</span></div>';
const WIN = [[0.0, 0.4, 1.4, 1.7], [1.5, 1.9, 2.9, 3.2], [3.0, 3.4, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat" style="left:140px;top:220px;width:560px;height:500px"><p class="who" style="left:36px;top:30px;font-size:64px">Zhang Jiao</p>' +
      '<p class="lbl demo-hand" style="left:36px;top:124px">Hand 2</p>' +
      '<div class="chip" style="left:36px;top:210px">Amber Sky</div><div class="chip lit demo-lit" style="left:36px;top:210px">Amber Sky</div></div>' +
      '<div class="seat" style="left:1160px;top:170px;width:640px;height:220px"><p class="who" style="left:36px;top:30px;font-size:56px">Seat 2</p>' +
      '<div class="chip demo-phase" style="left:36px;top:120px">Play Phase</div></div>' +
      '<div class="ring demo-ring" style="left:1154px;top:164px;width:652px;height:232px"></div>' +
      CARD('demo-shan', '\u2665', '9') +
      '<p class="cap demo-c1" style="font-size:66px">It is Seat 2\u2019s Play Phase</p><p class="cap demo-c2" style="font-size:66px">Seat 2 uses Amber Sky</p><p class="cap demo-c3" style="font-size:66px">Seat 2 gives Zhang Jiao a Shan</p></div>'));
    const q = s => kit.stage.querySelector(s);
    this.hand = q('.demo-hand'); this.lit = q('.demo-lit').style; this.phase = q('.demo-phase').style; this.ring = q('.demo-ring').style; this.shan = q('.demo-shan').style;
    this.c = [1, 2, 3].map(i => q('.demo-c' + i).style);
  },
  render(t) {
    this.phase.opacity = eo(seg(t, 0.1, 0.4));
    this.lit.opacity = eo(seg(t, 1.5, 1.8));
    this.ring.opacity = eo(seg(t, 1.5, 1.8)) * (1 - eio(seg(t, 3.0, 3.4)));
    const f = eio(seg(t, 3.1, 4.1));                                      // Seat 2's Shan flies to Zhang Jiao
    place(this.shan, lerp(1560, 540, f), lerp(300, 560, f), lerp(0.74, 0.9, f), 0);
    this.shan.opacity = eo(seg(t, 0.1, 0.4)) * (1 - eio(seg(t, 4.1, 4.5)));
    this.hand.textContent = t < 4.1 ? 'Hand 2' : 'Hand 3';
    WIN.forEach((w, i) => {
      const inn = eo(seg(t, w[0], w[1]));
      this.c[i].opacity = inn * (1 - eio(seg(t, w[2], w[3])));
      this.c[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)';
    });
  },
});
