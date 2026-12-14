// God Lu Bu, unprecedented (vi). Seats and HP are made up.
const T = {"whoSize":46,"capSize":52,"sha":"Sát","rage":"Bạo nộ","hand":"Bài trên tay","who":"Thần Lữ Bố","skill":"Vô tiền","s2":"Người chơi 2","armor":"Đằng Giáp","off":"Giáp vô hiệu","match":"Vô song","caps":["Lượt của ông: dùng 2 dấu Bạo nộ","Chọn Người chơi 2","Giáp của họ bị vô hiệu trong lượt","Thần Lữ Bố có Vô song trong lượt","Cả hai hết khi lượt kết thúc"]};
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
      seatBox(140, 170, 560, 300, T.who, T.whoSize, '<div class="chip" style="left:36px;top:120px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:120px">' + T.skill + '</div><p class="lbl demo-rage" style="left:36px;top:200px"></p><div class="chip lit demo-match" style="left:300px;top:200px;font-size:26px">' + T.match + '</div>') +
      seatBox(1000, 170, 560, 300, T.s2, 48, '<div class="chip" style="left:36px;top:130px;font-size:28px">' + T.armor + '</div><div class="demo-off" style="position:absolute;left:30px;top:158px;width:230px;height:0;border-top:5px solid var(--accent)"></div><p class="demo-offl" style="left:36px;top:200px;margin:0;font-size:34px;font-weight:700;color:var(--accent)">' + T.off + '</p>') +
      '<div class="ring demo-ring" style="left:990px;top:160px;width:580px;height:320px"></div>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.rage = q('.demo-rage'); this.match = q('.demo-match').style; this.off = q('.demo-off').style; this.offl = q('.demo-offl').style; this.ring = q('.demo-ring').style; capInit(this, q);
  },
  render(t) {
    this.lit.opacity = eo(seg(t, 0.2, 0.6));
    this.rage.textContent = T.rage + ' ' + (t < 3.0 ? 4 : 2);
    this.ring.opacity = eo(seg(t, 2.4, 2.8)) * (1 - eio(seg(t, 3.4, 3.8)));
    this.off.opacity = eo(seg(t, 3.4, 3.8)); this.offl.opacity = eo(seg(t, 3.6, 4.0));
    this.match.opacity = eo(seg(t, 5.0, 5.4));
    capRender(this, t);
  },
});
