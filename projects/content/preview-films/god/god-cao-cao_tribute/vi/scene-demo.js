// God Cao Cao, tribute (vi). Seats, HP, ranks and hand sizes are made up.
const T = {"whoSize":52,"capSize":52,"hp":"Sinh lực","hand":"Bài trên tay","sha":"Sát","who":"Thần Tào Tháo","skill":"Quy tâm","s2":"Người chơi 2","s3":"Người chơi 3","down":"Úp Tướng","caps":["Thần Tào Tháo chịu 1 sát thương","Quy tâm: có thể lấy 1 lá của mỗi người","Lấy một lá của mỗi người chơi khác","Sau đó Thần Tào Tháo úp Tướng","Mỗi điểm sát thương dùng lại được"]};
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
    const panel = (top, name) => '<div class="seat" style="left:1200px;top:' + top + 'px;width:560px;height:200px"><p class="who" style="left:36px;top:24px;font-size:56px">' + name + '</p><p class="lbl" style="left:36px;top:110px">' + T.hand + ' 2</p></div>';
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat demo-me" style="left:140px;top:170px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:' + T.whoSize + 'px">' + T.who + '</p>' +
      '<p class="lbl" style="left:36px;top:124px">' + T.hp + '</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + '<span class="pip demo-p3"><i></i></span></div>' +
      '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div>' +
      '<p class="lbl demo-hand" style="left:36px;top:306px"></p><p class="lbl demo-down" style="left:300px;top:306px;color:var(--accent)">' + T.down + '</p>' +
      '<div class="cback" style="left:36px;top:346px"></div></div>' + panel(170, T.s2) + panel(420, T.s3) +
      '<div class="sha demo-sha"><b style="font-size:48px">' + T.sha + '</b><span>\u2660 7</span></div>' +
      '<div class="sha bk demo-k1"></div><div class="sha bk demo-k2"></div>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.me = q('.demo-me').style; this.p3 = q('.demo-p3 i').style; this.lit = q('.demo-lit').style; this.hand = q('.demo-hand'); this.down = q('.demo-down').style;
    this.sha = q('.demo-sha').style; capInit(this, q);
    this.cards = [q('.demo-k1').style, q('.demo-k2').style];
  },
  render(t) {
    const a = eio(seg(t, 0.2, 0.9));
    this.sha.opacity = t < 0.2 ? 0 : 1 - eio(seg(t, 1.0, 1.3));
    place(this.sha, lerp(1480, 700, a), lerp(270, 430, a) - Math.sin(Math.PI * a) * 60, lerp(0.74, 0.9, a), lerp(0, -4, a));
    const hit = 0.9;
    this.me.transform = 'translateX(' + (t > hit ? Math.sin((t - hit) * 55) * 14 * (1 - seg(t, hit, hit + 0.6)) : 0) + 'px)';
    this.p3.opacity = t < hit ? 1 : 0;
    this.lit.opacity = eo(seg(t, 1.5, 1.9));
    [[0, 270, 1], [1, 520, 2]].forEach(([i, y0, n]) => { const b = eio(seg(t, 3.0 + i * 0.2, 3.8 + i * 0.2)); const st = this.cards[i]; st.opacity = t < 3.0 + i * 0.2 ? 0 : 1; place(st, lerp(1480, SLOT(n), b), lerp(y0, 581, b) - Math.sin(Math.PI * b) * 80, 0.74, lerp(0, -4, b)); });
    this.hand.textContent = T.hand + ' ' + (t < 3.8 ? 1 : t < 4.0 ? 2 : 3);
    const d = eo(seg(t, 5.0, 5.5));
    this.down.opacity = d;
    this.me.opacity = 1 - 0.35 * d;
    capRender(this, t);
  },
});
