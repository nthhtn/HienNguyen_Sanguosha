// God Lu Bu, no-planning (vi). Seats and HP are made up.
const T = {"whoSize":46,"capSize":52,"sha":"Sát","rage":"Bạo nộ","hand":"Bài trên tay","who":"Thần Lữ Bố","skill":"Vô mưu","tool":"Thuận Thủ","o1":"Bỏ một dấu Bạo nộ","o2":"Mất 1 Sinh lực","ok":"Dấu Bạo nộ: 2","caps":["Thần Lữ Bố dùng một Cẩm nang: Thuận Thủ","Vô mưu: ông phải trả giá","Bỏ một dấu Bạo nộ, hoặc mất 1 Sinh lực","Ông bỏ một dấu Bạo nộ","Cẩm nang trì hoãn không tốn gì"]};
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
      seatBox(140, 170, 560, 300, T.who, T.whoSize, '<div class="chip" style="left:36px;top:120px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:120px">' + T.skill + '</div><p class="lbl demo-rage" style="left:36px;top:200px"></p>') +
      '<div class="sha demo-tool"><b style="font-size:30px">' + T.tool + '</b><span>\u2663 3</span></div>' +
      '<div class="chip demo-o1" style="left:760px;top:240px;font-size:30px">' + T.o1 + '</div><div class="chip demo-o2" style="left:760px;top:320px;font-size:30px">' + T.o2 + '</div><p class="demo-ok" style="position:absolute;margin:0;left:760px;top:420px;font-size:44px;font-weight:700;color:var(--accent)">' + T.ok + '</p>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.rage = q('.demo-rage'); this.tool = q('.demo-tool').style; this.o1 = q('.demo-o1').style; this.o2 = q('.demo-o2').style; this.ok = q('.demo-ok').style; capInit(this, q);
  },
  render(t) {
    this.lit.opacity = eo(seg(t, 0.2, 0.6));
    this.rage.textContent = T.rage + ' ' + (t < 4.6 ? 3 : 2);
    const p = eio(seg(t, 0.8, 1.6)); this.tool.opacity = t < 0.8 ? 0 : 1 - eio(seg(t, 3.0, 3.3));
    place(this.tool, lerp(300, 560, p), lerp(560, 420, p), lerp(0.74, 0.9, p), 0);
    this.o1.opacity = eo(seg(t, 2.8, 3.2)); this.o2.opacity = eo(seg(t, 2.95, 3.35));
    this.ok.opacity = eo(seg(t, 4.6, 5.0));
    capRender(this, t);
  },
});
