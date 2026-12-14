// God Lu Meng, study (vi). Seats, ranks and suits are made up.
const T = {"whoSize":52,"capSize":52,"hand":"Bài trên tay","pile":"Chồng bài rút","discard":"Chồng bài bỏ","who":"Thần Lã Mông","skill":"Thiệp liệp","caps":["Giai đoạn rút bài: có thể lật 5 lá thay vào","Lật 5 lá trên cùng của chồng bài rút","Lấy vào tay mỗi chất một lá","Các lá còn lại bị bỏ","Không rút thêm lá nào khác"]};
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const PIP0 = '<span class="pip"><i style="opacity:0"></i></span>';
const SLOT = n => 224 + 112 * n;
const CAPW = [[0.1, 0.5, 1.4, 1.7], [1.5, 1.9, 2.9, 3.2], [3.0, 3.4, 4.9, 5.2], [5.0, 5.4, 6.4, 6.7], [6.5, 6.9, 99, 99]];
const caps = () => T.caps.map((c, i) => '<p class="cap demo-c' + i + '" style="opacity:0;font-size:' + T.capSize + 'px">' + c + '</p>').join('');
const capRender = (self, t) => CAPW.forEach((w, i) => { const a = eo(seg(t, w[0], w[1])); self.c[i].opacity = a * (1 - eio(seg(t, w[2], w[3]))); self.c[i].transform = 'translateY(' + lerp(18, 0, a) + 'px)'; });
const capInit = (self, q) => { self.c = [0, 1, 2, 3, 4].map(i => q('.demo-c' + i).style); };
kit.scene('demo', {
  init(kit) {
    const CARD = (cls, g, r, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + g + '</b><span>' + r + '</span></div>';
    const SU = [['\u2665', '3', 1], ['\u2665', '4', 1], ['\u2663', '5', 0], ['\u2660', '6', 0], ['\u2666', '7', 1]];
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat" style="left:140px;top:170px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:' + T.whoSize + 'px">' + T.who + '</p>' +
      '<div class="chip" style="left:36px;top:140px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:140px">' + T.skill + '</div>' +
      '<p class="lbl demo-hand" style="left:36px;top:306px"></p></div>' +
      '<p class="lbl" style="position:absolute;margin:0;left:1450px;top:170px;width:400px;text-align:center">' + T.pile + '</p><div class="sha bk demo-pile"></div>' +
      '<div class="zone" style="left:1000px;top:480px;width:360px;height:240px"><p>' + T.discard + '</p></div>' +
      SU.map((c, i) => CARD('demo-k' + i, c[0], c[1], c[2])).join('') + '<div class="sha bk demo-bk0"></div><div class="sha bk demo-bk1"></div><div class="sha bk demo-bk2"></div><div class="sha bk demo-bk3"></div><div class="sha bk demo-bk4"></div>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.hand = q('.demo-hand'); this.pile = q('.demo-pile').style;
    this.k = [0, 1, 2, 3, 4].map(i => q('.demo-k' + i).style); this.bk = [0, 1, 2, 3, 4].map(i => q('.demo-bk' + i).style); capInit(this, q);
  },
  render(t) {
    place(this.pile, 1650, 300, 0.74, 0);
    this.lit.opacity = eo(seg(t, 0.4, 0.8));
    // five cards fly from the pile to a row, face down then face up
    const X = [800, 910, 1020, 1130, 1240], Y = 320;
    for (let i = 0; i < 5; i++) {
      const a = 1.5 + i * 0.15, p = eio(seg(t, a, a + 0.6)), f = seg(t, a + 0.7, a + 1.1), up = f >= 0.5, sx = Math.abs(1 - 2 * f);
      this.bk[i].opacity = t < a ? 0 : up ? 0 : 1; this.k[i].opacity = t < a ? 0 : up ? 1 : 0;
      let x = lerp(1650, X[i], p), y = lerp(300, Y, p) - Math.sin(Math.PI * p) * 60;
      // picks: cards 1..4 go to the hand, card 0 to the discard zone
      const slots = { 1: 0, 2: 1, 3: 2, 4: 3 };
      const g = eio(seg(t, 3.4 + (slots[i] ?? 0) * 0.12, 4.1 + (slots[i] ?? 0) * 0.12));
      if (i > 0) { x = lerp(x, 224 + 112 * slots[i], g); y = lerp(y, 581, g) - Math.sin(Math.PI * g) * 50; }
      const d = eio(seg(t, 5.2, 5.9));
      if (i === 0) { x = lerp(x, 1180, d); y = lerp(y, 620, d); }
      place(this.bk[i], x, y, 0.74, 0, sx); place(this.k[i], x, y, i > 0 && g > 0 ? lerp(0.74, 0.74, g) : 0.74, 0, sx);
    }
    this.hand.textContent = T.hand + ' ' + (t < 3.5 ? 0 : t < 3.62 ? 1 : t < 3.74 ? 2 : t < 3.86 ? 3 : 4);
    capRender(this, t);
  },
});
