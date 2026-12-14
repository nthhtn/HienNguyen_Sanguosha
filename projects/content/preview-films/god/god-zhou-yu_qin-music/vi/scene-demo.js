// God Zhou Yu, qin-music (vi). Seats and HP are made up.
const T = {"whoSize":52,"capSize":52,"hand":"Bài trên tay","discard":"Chồng bài bỏ","who":"Thần Chu Du","skill":"Cầm âm","s2":"Người chơi 2","s3":"Người chơi 3","o1":"Ai cũng hồi 1 Sinh lực","o2":"Ai cũng mất 1 Sinh lực","caps":["Giai đoạn bỏ bài: Thần Chu Du bỏ 2 lá","Cầm âm: có thể tác động mọi người chơi","Chọn: hồi hoặc mất 1 Sinh lực","Mọi người chơi hồi 1 Sinh lực","Hoặc thay vào đó ai cũng mất 1 Sinh lực"]};
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const PIP0 = '<span class="pip"><i style="opacity:0"></i></span>';
const SLOT = n => 224 + 112 * n;
const CAPW = [[0.1, 0.5, 1.4, 1.7], [1.5, 1.9, 2.9, 3.2], [3.0, 3.4, 4.9, 5.2], [5.0, 5.4, 6.4, 6.7], [6.5, 6.9, 99, 99]];
const caps = () => T.caps.map((c, i) => '<p class="cap demo-c' + i + '" style="opacity:0;font-size:' + T.capSize + 'px">' + c + '</p>').join('');
const capRender = (self, t) => CAPW.forEach((w, i) => { const a = eo(seg(t, w[0], w[1])); self.c[i].opacity = a * (1 - eio(seg(t, w[2], w[3]))); self.c[i].transform = 'translateY(' + lerp(18, 0, a) + 'px)'; });
const capInit = (self, q) => { self.c = [0, 1, 2, 3, 4].map(i => q('.demo-c' + i).style); };

const PIPS = (n, cls) => '<div class="pips" style="left:36px;top:150px">' + [0, 1, 2, 3].map(i => '<span class="pip"><i class="' + cls + i + '" style="opacity:' + (i < n ? 1 : 0) + '"></i></span>').join('') + '</div>';
const seatBox = (left, top, w, h, name, size, extra) => '<div class="seat" style="left:' + left + 'px;top:' + top + 'px;width:' + w + 'px;height:' + h + 'px"><p class="who" style="left:36px;top:24px;font-size:' + size + 'px">' + name + '</p>' + extra + '</div>';
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      seatBox(140, 170, 560, 300, T.who, T.whoSize, PIPS(3, 'za') + '<div class="chip" style="left:36px;top:230px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:230px">' + T.skill + '</div>') +
      seatBox(1000, 170, 380, 220, T.s2, 48, PIPS(2, 'zb')) + seatBox(1400, 170, 380, 220, T.s3, 48, PIPS(1, 'zc')) +
      '<div class="zone" style="left:760px;top:430px;width:360px;height:240px"><p>' + T.discard + '</p></div>' +
      '<div class="sha bk demo-d1"></div><div class="sha bk demo-d2"></div>' +
      '<div class="chip demo-o1" style="left:1160px;top:480px;font-size:30px">' + T.o1 + '</div><div class="chip demo-o2" style="left:1160px;top:560px;font-size:30px">' + T.o2 + '</div>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.o1 = q('.demo-o1').style; this.o2 = q('.demo-o2').style; this.d = [q('.demo-d1').style, q('.demo-d2').style];
    this.up = [q('.za3').style, q('.zb2').style, q('.zc1').style]; capInit(this, q);
  },
  render(t) {
    [0, 1].forEach(i => { const p = eio(seg(t, 0.4 + i * 0.2, 1.1 + i * 0.2)); this.d[i].opacity = t < 0.4 + i * 0.2 ? 0 : 1; place(this.d[i], lerp(224 + 112 * i, 880 + i * 110, p), lerp(480, 600, p) - Math.sin(Math.PI * p) * 50, 0.74, lerp(0, i ? 4 : -4, p)); });
    this.lit.opacity = eo(seg(t, 2.0, 2.4));
    this.o1.opacity = eo(seg(t, 3.5, 3.9)); this.o2.opacity = eo(seg(t, 3.65, 4.05));
    const r = eo(seg(t, 5.0, 5.5));
    this.up.forEach(s => { s.opacity = r; });
    capRender(this, t);
  },
});
