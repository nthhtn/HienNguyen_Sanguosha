// God Lu Bu, violence (vi). Seats and HP are made up.
const T = {"whoSize":46,"capSize":52,"sha":"Sát","rage":"Bạo nộ","hand":"Bài trên tay","who":"Thần Lữ Bố","skill":"Cuồng bạo","s2":"Người chơi 2","caps":["Đầu ván: 2 dấu Bạo nộ","Người chơi 2 gây sát thương cho ông: +1 dấu","Ông gây sát thương cho Người chơi 2: +1 dấu","Mỗi điểm sát thương thêm một dấu","Gây ra hay phải chịu đều tính như nhau"]};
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
      seatBox(140, 170, 560, 300, T.who, T.whoSize, '<div class="chip" style="left:36px;top:120px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:120px">' + T.skill + '</div><div class="chip lit demo-rage" style="left:36px;top:200px;font-size:30px"></div>') +
      seatBox(1000, 170, 420, 220, T.s2, 48, '') + '<div class="sha demo-hit"><b style="font-size:48px">' + T.sha + '</b><span>\u2660 7</span></div><div class="sha demo-out"><b style="font-size:48px">' + T.sha + '</b><span>\u2663 4</span></div>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.rage = q('.demo-rage'); this.hit = q('.demo-hit').style; this.out = q('.demo-out').style; capInit(this, q);
  },
  render(t) {
    this.lit.opacity = eo(seg(t, 0.2, 0.6));
    const n = t < 0.8 ? 0 : t < 3.2 ? 2 : t < 4.8 ? 3 : 4;
    this.rage.textContent = T.rage + ' ' + n;
    const a = eio(seg(t, 2.4, 3.1)); this.hit.opacity = t < 2.4 ? 0 : 1 - eio(seg(t, 3.2, 3.5));
    place(this.hit, lerp(1200, 600, a), 330, 0.74, 0);
    const b = eio(seg(t, 4.0, 4.7)); this.out.opacity = t < 4.0 ? 0 : 1 - eio(seg(t, 4.8, 5.1));
    place(this.out, lerp(600, 1150, b), 330, 0.74, 0);
    capRender(this, t);
  },
});
