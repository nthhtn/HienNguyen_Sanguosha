// God Zhuge Liang, seven-stars (en). Seats and HP are made up.
const T = {"whoSize":64,"capSize":66,"hand":"Hand","pile":"Draw Pile","discard":"Discard Pile","starsLbl":"Stars","who":"Zhuge Liang","skill":"Seven Stars","caps":["Start of the game: draws 7 more cards","He files 7 cards face down","These are his Stars, only he sees them","After the Draw Phase: swap cards for Stars","Any number of hand cards for as many Stars"]};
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
    const BK = i => '<div class="sha bk demo-k' + i + '"></div>';
    kit.stage.append(kit.h('<div class="ground">' +
      seatBox(140, 170, 560, 330, T.who, T.whoSize, '<div class="chip" style="left:36px;top:130px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:130px">' + T.skill + '</div><p class="lbl demo-hand" style="left:36px;top:210px"></p>') +
      '<p class="lbl" style="position:absolute;margin:0;left:1450px;top:170px;width:400px;text-align:center">' + T.pile + '</p><div class="sha bk demo-pile"></div>' +
      '<div class="zone" style="left:780px;top:170px;width:620px;height:210px"><p class="demo-stars"></p></div>' +
      [0, 1, 2, 3, 4, 5, 6].map(BK).join('') + '<div class="sha demo-sw"><b style="font-size:96px">\u2660</b><span>9</span></div>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.hand = q('.demo-hand'); this.stars = q('.demo-stars'); this.pile = q('.demo-pile').style;
    this.k = [0, 1, 2, 3, 4, 5, 6].map(i => q('.demo-k' + i).style); this.sw = q('.demo-sw').style; capInit(this, q);
  },
  render(t) {
    place(this.pile, 1650, 300, 0.74, 0);
    this.lit.opacity = eo(seg(t, 0.2, 0.6));
    for (let i = 0; i < 7; i++) {
      const a = 0.4 + i * 0.12, p = eio(seg(t, a, a + 0.6));
      const hx = 215 + (i % 4) * 100, hy = 600 + Math.floor(i / 4) * 0;
      const f = eio(seg(t, 3.2 + i * 0.1, 3.9 + i * 0.1));
      const sx = 870 + i * 80, sy = 310;
      let x = lerp(1650, hx, p), y = lerp(300, 560, p) - Math.sin(Math.PI * p) * 60;
      x = lerp(x, sx, f); y = lerp(y, sy, f);
      this.k[i].opacity = t < a ? 0 : 1; place(this.k[i], x, y, 0.74, 0);
    }
    this.hand.textContent = T.hand + ' ' + (t < 0.4 ? 0 : t < 3.2 ? 7 : 0);
    const n = t < 3.5 ? 0 : t < 4.2 ? 3 : 7;
    this.stars.textContent = T.starsLbl + ' ' + (t < 3.3 ? 0 : t < 4.2 ? 3 : 7);
    const e = eio(seg(t, 5.4, 6.2));
    this.sw.opacity = eo(seg(t, 5.2, 5.5)) * (1 - 0.0);
    place(this.sw, lerp(870, 300, e), lerp(480, 640, e) - Math.sin(Math.PI * e) * 50, 0.74, 0);
    capRender(this, t);
  },
});
