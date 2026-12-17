// God Cao Cao, flying-shadow (vi). Seats, HP, ranks and hand sizes are made up.
const T = {"whoSize":52,"capSize":52,"hp":"Sinh lực","hand":"Bài trên tay","sha":"Sát","who":"Thần Tào Tháo","skill":"Phi ảnh","s2":"Người chơi 2","range":"Tầm tấn công 1","d1":"Khoảng cách 1","d2":"Khoảng cách 2","caps":["Người chơi 2 ngồi cạnh Thần Tào Tháo","Bình thường khoảng cách là 1","Phi ảnh: khoảng cách tới ông thêm 1","Người chơi 2 dùng Sát, tầm 1 quá ngắn","Sát không tới được Thần Tào Tháo"]};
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
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat" style="left:140px;top:170px;width:560px;height:260px"><p class="who" style="left:36px;top:30px;font-size:' + T.whoSize + 'px">' + T.who + '</p>' +
      '<div class="chip" style="left:36px;top:140px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:140px">' + T.skill + '</div></div>' +
      '<div class="seat" style="left:1200px;top:170px;width:560px;height:260px"><p class="who" style="left:36px;top:30px;font-size:64px">' + T.s2 + '</p>' +
      '<div class="chip" style="left:36px;top:140px">' + T.range + '</div></div>' +
      '<div class="demo-line" style="position:absolute;left:710px;top:298px;width:480px;height:0;border-top:4px dashed var(--second)"></div>' +
      '<p class="demo-d1" style="position:absolute;margin:0;left:710px;top:230px;width:480px;text-align:center;font-family:var(--display);font-size:44px;font-weight:700">' + T.d1 + '</p>' +
      '<p class="demo-d2" style="position:absolute;margin:0;left:710px;top:230px;width:480px;text-align:center;font-family:var(--display);font-size:44px;font-weight:700;color:var(--accent)">' + T.d2 + '</p>' +
      '<div class="sha demo-sha"><b style="font-size:48px">' + T.sha + '</b><span>\u2660 7</span></div>' +
      '<p class="demo-x" style="position:absolute;margin:0;left:910px;top:230px;width:100px;text-align:center;font-size:96px;font-weight:700;color:var(--accent)">\u2715</p>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.d1 = q('.demo-d1').style; this.d2 = q('.demo-d2').style; this.sha = q('.demo-sha').style; this.x = q('.demo-x').style; capInit(this, q);
  },
  render(t) {
    this.d1.opacity = eo(seg(t, 1.5, 1.9)) * (1 - eio(seg(t, 3.0, 3.3)));
    this.lit.opacity = eo(seg(t, 3.0, 3.4));
    this.d2.opacity = eo(seg(t, 3.3, 3.7));
    const out = eio(seg(t, 4.5, 5.1)), back = eio(seg(t, 5.3, 5.9));
    this.sha.opacity = t < 4.5 ? 0 : 1 - eio(seg(t, 6.0, 6.4));
    place(this.sha, lerp(1200, 1000, out) + lerp(0, 160, back), 300, 0.8, 0);
    this.x.opacity = eo(seg(t, 5.1, 5.3)) * (1 - eio(seg(t, 6.0, 6.4)));
    this.x.transform = 'translateY(30px)';
    capRender(this, t);
  },
});
