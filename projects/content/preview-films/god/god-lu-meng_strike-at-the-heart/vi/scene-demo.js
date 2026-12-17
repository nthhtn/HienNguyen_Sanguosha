// God Lu Meng, strike-at-the-heart (vi). Seats, ranks and suits are made up.
const T = {"whoSize":52,"capSize":52,"hand":"Bài trên tay","pile":"Chồng bài rút","discard":"Chồng bài bỏ","who":"Thần Lã Mông","skill":"Công tâm","s2":"Người chơi 2","see":"Chỉ Thần Lã Mông thấy","o1":"Bỏ lá đó","o2":"Đặt lên chồng bài rút","caps":["Mỗi lượt một lần: xem bài tay người khác","Thần Lã Mông thấy cả bài tay","Chọn một lá ♥ và lật ra","Sau đó bỏ lá đó","Hoặc đặt nó lên chồng bài rút"]};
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
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat" style="left:140px;top:170px;width:560px;height:300px"><p class="who" style="left:36px;top:30px;font-size:' + T.whoSize + 'px">' + T.who + '</p>' +
      '<div class="chip" style="left:36px;top:140px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:140px">' + T.skill + '</div></div>' +
      '<div class="seat" style="left:1200px;top:170px;width:560px;height:400px"><p class="who" style="left:36px;top:30px;font-size:64px">' + T.s2 + '</p>' +
      '<p class="lbl demo-see" style="left:36px;top:110px;color:var(--accent)">' + T.see + '</p></div>' +
      '<div class="zone" style="left:760px;top:480px;width:360px;height:240px"><p>' + T.discard + '</p></div>' +
      [0, 1, 2].map(i => '<div class="sha bk demo-bk' + i + '"></div>').join('') +
      CARD('demo-f0', '\u2665', '9', true) + CARD('demo-f1', '\u2660', '4', false) + CARD('demo-f2', '\u2663', 'J', false) +
      '<div class="ring demo-ring"></div>' +
      '<div class="chip demo-o1" style="left:960px;top:200px">' + T.o1 + '</div><div class="chip demo-o2" style="left:960px;top:280px">' + T.o2 + '</div>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.see = q('.demo-see').style; this.ring = q('.demo-ring').style; this.o1 = q('.demo-o1').style; this.o2 = q('.demo-o2').style;
    this.bk = [0, 1, 2].map(i => q('.demo-bk' + i).style); this.f = [0, 1, 2].map(i => q('.demo-f' + i).style); capInit(this, q);
  },
  render(t) {
    this.lit.opacity = eo(seg(t, 0.3, 0.7));
    const X = [1330, 1470, 1610], Y = 420;
    for (let i = 0; i < 3; i++) {
      const f = seg(t, 1.5 + i * 0.12, 1.9 + i * 0.12), up = f >= 0.5, sx = Math.abs(1 - 2 * f);
      this.bk[i].opacity = up ? 0 : 1; this.f[i].opacity = up ? 1 : 0;
      let x = X[i], y = Y, s = 0.74;
      if (i === 0) { const p = eio(seg(t, 3.0, 3.7)), d = eio(seg(t, 5.3, 5.9)); x = lerp(X[0], 940, p); y = lerp(Y, 330, p); s = lerp(0.74, 1, p); x = lerp(x, 940, d); y = lerp(y, 620, d); s = lerp(s, 0.74, d); }
      place(this.bk[i], x, y, s, 0, sx); place(this.f[i], x, y, s, 0, sx);
    }
    this.see.opacity = eo(seg(t, 1.5, 1.9));
    this.ring.style = undefined;
    const r = this.ring; r.opacity = eo(seg(t, 2.4, 2.8)) * (1 - eio(seg(t, 3.0, 3.3))); r.left = '1250px'; r.top = '320px'; r.width = '160px'; r.height = '200px';
    this.o1.opacity = eo(seg(t, 4.2, 4.6)); this.o2.opacity = eo(seg(t, 4.35, 4.75));
    capRender(this, t);
  },
});
