// God Lu Bu, divine-anger (vi). Seats and HP are made up.
const T = {"whoSize":46,"capSize":52,"sha":"Sát","rage":"Bạo nộ","hand":"Bài trên tay","who":"Thần Lữ Bố","skill":"Thần phẫn","s2":"Người chơi 2","s3":"Người chơi 3","equip":"Trang bị","down":"Úp Tướng","caps":["Mỗi lượt một lần: bỏ 6 dấu Bạo nộ","Mỗi người chơi khác nhận 1 sát thương","Trang bị của họ bị bỏ","Mỗi người bỏ 4 lá bài trên tay","Sau đó Thần Lữ Bố úp Tướng"]};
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
    const seat = (left, name, c) => '<div class="seat ' + c + '" style="left:' + left + 'px;top:170px;width:420px;height:330px"><p class="who" style="left:30px;top:24px;font-size:48px">' + name + '</p><div class="pips" style="left:30px;top:100px">' + [0, 1, 2].map(i => '<span class="pip"><i class="' + c + 'p' + i + '"></i></span>').join('') + '</div><div class="chip ' + c + 'e" style="left:30px;top:170px;font-size:26px">' + T.equip + '</div><p class="lbl ' + c + 'h" style="left:30px;top:240px"></p></div>';
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat demo-me" style="left:140px;top:170px;width:480px;height:330px"><p class="who" style="left:36px;top:24px;font-size:' + T.whoSize + 'px">' + T.who + '</p><div class="chip" style="left:36px;top:120px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:120px">' + T.skill + '</div><p class="lbl demo-rage" style="left:36px;top:200px"></p><p class="demo-down" style="left:240px;top:200px;margin:0;font-size:34px;font-weight:700;color:var(--accent)">' + T.down + '</p></div>' +
      seat(700, T.s2, 'qa') + seat(1150, T.s3, 'qb') + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.rage = q('.demo-rage'); this.down = q('.demo-down').style; this.me = q('.demo-me').style;
    this.a = { p: q('.qap2').style, e: q('.qae').style, h: q('.qah'), s: q('.qa').style }; this.b = { p: q('.qbp2').style, e: q('.qbe').style, h: q('.qbh'), s: q('.qb').style }; capInit(this, q);
  },
  render(t) {
    this.lit.opacity = eo(seg(t, 0.2, 0.6));
    this.rage.textContent = T.rage + ' ' + (t < 1.6 ? 6 : 0);
    [[this.a, 0], [this.b, 0.15]].forEach(([o, d]) => {
      const h0 = 2.6 + d; o.s.transform = 'translateX(' + (t > h0 ? Math.sin((t - h0) * 55) * 12 * (1 - seg(t, h0, h0 + 0.6)) : 0) + 'px)';
      o.p.opacity = t < h0 ? 1 : 0; o.e.opacity = t < 3.8 + d ? 1 : 0; o.h.textContent = T.hand + ' ' + (t < 4.8 + d ? 5 : 1);
    });
    this.down.opacity = eo(seg(t, 6.0, 6.4)); this.me.opacity = 1 - 0.4 * eo(seg(t, 6.0, 6.4));
    capRender(this, t);
  },
});
