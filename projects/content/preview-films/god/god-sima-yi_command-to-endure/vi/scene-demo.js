// God Sima Yi, command-to-endure (vi). Seats and HP are made up.
const T = {"whoSize":46,"capSize":52,"sha":"Sát","hand":"Bài trên tay","discard":"Chồng bài bỏ","tok":"Dấu Nhẫn","who":"Thần Tư Mã Ý","skill":"Nhẫn giới","s2":"Người chơi 2","caps":["Người chơi 2 gây sát thương cho ông","Ông nhận 1 dấu Nhẫn","Giai đoạn bỏ bài: ông bỏ 2 lá","Ông nhận 1 dấu cho mỗi lá bài","Sát thương và bỏ bài đều được tính"]};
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
      seatBox(140, 170, 560, 330, T.who, T.whoSize, '<div class="chip lit" style="left:36px;top:120px">' + T.skill + '</div><p class="demo-tok" style="left:36px;top:200px;margin:0;font-size:36px;font-weight:700;color:var(--accent)"></p><p class="lbl demo-hand" style="left:36px;top:260px"></p>') +
      seatBox(1000, 170, 420, 220, T.s2, 48, '') + '<div class="sha demo-hit"><b style="font-size:48px">' + T.sha + '</b><span>\u2660 7</span></div>' +
      '<div class="zone" style="left:760px;top:430px;width:360px;height:240px"><p>' + T.discard + '</p></div><div class="sha bk demo-d1"></div><div class="sha bk demo-d2"></div>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.tok = q('.demo-tok'); this.hand = q('.demo-hand'); this.hit = q('.demo-hit').style; this.d = [q('.demo-d1').style, q('.demo-d2').style]; capInit(this, q);
  },
  render(t) {
    this.tok.textContent = T.tok + ' ' + (t < 1.6 ? 0 : t < 5.0 ? 1 : 3);
    this.hand.textContent = T.hand + ' ' + (t < 3.2 ? 6 : 4);
    const a = eio(seg(t, 0.4, 1.2)); this.hit.opacity = t < 0.4 ? 0 : 1 - eio(seg(t, 1.3, 1.6));
    place(this.hit, lerp(1150, 650, a), 330, 0.74, 0);
    [0, 1].forEach(i => { const p = eio(seg(t, 3.2 + i * 0.2, 3.9 + i * 0.2)); this.d[i].opacity = t < 3.2 + i * 0.2 ? 0 : 1; place(this.d[i], lerp(300 + 112 * i, 880 + i * 110, p), lerp(560, 600, p) - Math.sin(Math.PI * p) * 40, 0.74, 0); });
    capRender(this, t);
  },
});
