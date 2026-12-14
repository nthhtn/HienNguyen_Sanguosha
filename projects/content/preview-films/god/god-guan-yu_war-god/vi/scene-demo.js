// God Guan Yu, war-god (vi). Seats and HP are made up.
const T = {"whoSize":46,"capSize":52,"sha":"Sát","who":"Thần Quan Vũ","skill":"Võ thần","s2":"Người chơi 2","s4":"Người chơi 4","near":"Khoảng cách 1","far":"Khoảng cách 3","lift":"Tầm 1: ngoài tầm?","caps":["Mọi lá ♥ trên tay ông là Sát","Các lá ♥ được đánh dấu là Sát","Sát làm từ chúng không giới hạn tầm","Tới được Người chơi 4 ở khoảng cách 3","Lá ♥ không thể dùng như chính nó"]};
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
    const CARD = (cls, g, r, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + g + '</b><span>' + r + '</span></div>';
    kit.stage.append(kit.h('<div class="ground">' +
      seatBox(140, 170, 560, 400, T.who, T.whoSize, '<div class="chip" style="left:36px;top:110px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:110px">' + T.skill + '</div>') +
      seatBox(1200, 170, 420, 200, T.s2, 48, '<p class="lbl" style="left:36px;top:110px">' + T.near + '</p>') +
      seatBox(1200, 400, 420, 200, T.s4, 48, '<p class="lbl" style="left:36px;top:110px">' + T.far + '</p>') +
      '<div class="ring demo-ring" style="left:1190px;top:390px;width:440px;height:220px"></div><p class="demo-lift" style="position:absolute;margin:0;left:720px;top:470px;width:460px;text-align:center;font-size:40px;font-weight:700;color:var(--accent)">' + T.lift + '</p>' +
      CARD('demo-w0', '\u2665', '5', true) + CARD('demo-w1', '\u2660', '3', false) + CARD('demo-w2', '\u2665', '9', true) +
      '<div class="chip lit demo-t0" style="left:176px;top:596px;font-size:24px">' + T.sha + '</div><div class="chip lit demo-t2" style="left:400px;top:596px;font-size:24px">' + T.sha + '</div>' +
      '<div class="sha demo-fly"><b style="font-size:48px">' + T.sha + '</b><span>\u2665 5</span></div>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.ring = q('.demo-ring').style; this.lift = q('.demo-lift').style;
    this.cc = [0, 1, 2].map(i => q('.demo-w' + i).style); this.t0 = q('.demo-t0').style; this.t2 = q('.demo-t2').style; this.fly = q('.demo-fly').style; capInit(this, q); this.hearts = this.cc;
  },
  render(t) {
    [0, 1, 2].forEach(i => place(this.hearts[i], 224 + 112 * i, 470, 0.74, 0));
    this.t0.opacity = eo(seg(t, 1.0, 1.4)); this.t2.opacity = eo(seg(t, 1.0, 1.4));
    this.lit.opacity = eo(seg(t, 1.0, 1.4));
    this.ring.opacity = eo(seg(t, 2.4, 2.8)) * (1 - eio(seg(t, 5.0, 5.3)));
    this.lift.opacity = eo(seg(t, 3.0, 3.4));
    const p = eio(seg(t, 4.0, 5.0));
    this.fly.opacity = t < 4.0 ? 0 : 1 - eio(seg(t, 5.3, 5.8));
    place(this.fly, lerp(224, 1410, p), lerp(470, 500, p) - Math.sin(Math.PI * p) * 100, lerp(0.74, 1, p), lerp(0, 6, p));
    capRender(this, t);
  },
});
