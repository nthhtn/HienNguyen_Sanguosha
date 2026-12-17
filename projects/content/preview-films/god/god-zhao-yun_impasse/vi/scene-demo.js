// God Zhao Yun, impasse (vi). Ranks, suits, HP and hand sizes are made up.
const T = {"whoSize":52,"capSize":52,"hp":"Sinh lực","pile":"Chồng bài rút","discard":"Chồng bài bỏ","handLbl":"Bài trên tay","seat2":"Người chơi 2","shan":"Thiểm","sha":"Sát","who":"Thần Triệu Vân","skill":"Tuyệt cảnh","ringW":210,"limit":"Giới hạn bài 3","caps":["Thần Triệu Vân đã mất 1 Sinh lực","Giai đoạn rút bài: rút 2 lá","Tuyệt cảnh: rút thêm 1 lá, bằng Sinh lực đã mất","Giai đoạn bỏ bài: giới hạn bài là Sinh lực + 2","Bỏ 1 lá, thay vì bỏ 3 lá"]};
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
      '<div class="seat" style="left:140px;top:170px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:' + T.whoSize + 'px">' + T.who + '</p>' +
      '<p class="lbl" style="left:36px;top:124px">' + T.hp + '</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP0 + '</div>' +
      '<div class="chip lit" style="left:36px;top:236px">' + T.skill + '</div><div class="ring demo-ring" style="left:24px;top:224px;width:' + T.ringW + 'px;height:68px"></div>' +
      '<p class="lbl demo-hand" style="left:36px;top:306px"></p><p class="lbl demo-lim" style="left:300px;top:306px">' + T.limit + '</p>' +
      '<div class="cback" style="left:36px;top:346px"></div></div>' +
      '<p class="lbl" style="position:absolute;margin:0;left:1550px;top:180px;width:200px;text-align:center">' + T.pile + '</p>' +
      '<div class="sha bk demo-pile"></div><div class="zone" style="left:1100px;top:420px;width:360px;height:240px"><p>' + T.discard + '</p></div>' +
      '<div class="sha bk demo-d1"></div><div class="sha bk demo-d2"></div><div class="sha bk demo-d3"></div>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.pile = q('.demo-pile').style; this.d = [q('.demo-d1').style, q('.demo-d2').style, q('.demo-d3').style];
    this.hand = q('.demo-hand'); this.lim = q('.demo-lim').style; this.ring = q('.demo-ring').style; capInit(this, q);
  },
  render(t) {
    place(this.pile, 1650, 300, 0.74, 0);
    const fl = (st, a, b, n) => { const p = eio(seg(t, a, b)); st.opacity = t < a ? 0 : 1; place(st, lerp(1650, SLOT(n), p), lerp(300, 581, p) - Math.sin(Math.PI * p) * 90, 0.74, lerp(0, -4, p)); };
    fl(this.d[0], 1.5, 2.1, 1); fl(this.d[1], 1.65, 2.25, 2); fl(this.d[2], 3.0, 3.6, 3);
    const q = eio(seg(t, 6.5, 7.1)), s3 = this.d[2];
    place(s3, lerp(SLOT(3), 1280, q), lerp(581, 560, q) - Math.sin(Math.PI * q) * 60, 0.74, lerp(-4, 3, q));
    if (t < 3.0) s3.opacity = 0;
    const n = t < 2.25 ? 1 : t < 3.6 ? 3 : t < 6.8 ? 4 : 3;
    this.hand.textContent = T.handLbl + ' ' + n;
    this.lim.opacity = eo(seg(t, 5.0, 5.4));
    this.ring.opacity = eo(seg(t, 3.0, 3.3)) * (1 - eio(seg(t, 4.6, 4.9)));
    capRender(this, t);
  },
});
