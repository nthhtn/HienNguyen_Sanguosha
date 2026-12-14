// God Zhao Yun, soul-of-the-dragon (vi). Ranks, suits, HP and hand sizes are made up.
const T = {"whoSize":52,"capSize":52,"hp":"Sinh lực","pile":"Chồng bài rút","discard":"Chồng bài bỏ","handLbl":"Bài trên tay","seat2":"Người chơi 2","shan":"Thiểm","sha":"Sát","who":"Thần Triệu Vân","skill":"Long hồn","dodged":"Tránh được","suits":["Đào","Hỏa Sát","Thiểm","Vô Giải Khả Kích"],"caps":["Người chơi 2 dùng Sát với Thần Triệu Vân","Long hồn: 2 lá cùng chất, vì Sinh lực là 2","2 lá ♣ tính là 1 lá Thiểm","Sát không trúng, không mất Sinh lực","♥ Đào, ♦ Hỏa Sát, ♣ Thiểm, ♠ Vô Giải Khả Kích"]};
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
    const CARD = (cls, g, r, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + g + '</b><span>' + r + '</span></div>';
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat" style="left:140px;top:170px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:' + T.whoSize + 'px">' + T.who + '</p>' +
      '<p class="lbl" style="left:36px;top:124px">' + T.hp + '</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div>' +
      '<p class="lbl demo-hand" style="left:36px;top:306px"></p>' +
      '<div class="cback" style="left:260px;top:346px"></div><div class="cback" style="left:372px;top:346px"></div></div>' +
      '<div class="seat" style="left:1200px;top:300px;width:560px;height:260px"><p class="who" style="left:36px;top:30px;font-size:64px">' + T.seat2 + '</p>' +
      '<p class="lbl" style="left:36px;top:124px">' + T.hp + '</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + PIP + '</div></div>' +
      '<div class="zone" style="left:780px;top:480px;width:360px;height:240px"><p>' + T.shan + '</p></div>' +
      '<div class="ring demo-ring" style="left:164px;top:496px;width:232px;height:170px"></div>' +
      '<div class="sha demo-sha"><b style="font-size:48px">' + T.sha + '</b><span>\u2660 7</span></div>' + CARD('demo-k1', '\u2663', '9', false) + CARD('demo-k2', '\u2663', '4', false) +
      '<p class="demo-dodge" style="position:absolute;margin:0;left:780px;top:420px;width:360px;text-align:center;font-family:var(--display);font-size:44px;font-weight:700;color:var(--accent)">' + T.dodged + '</p>' +
      '<div class="seat demo-tab" style="left:1200px;top:600px;width:560px;height:190px">' +
      '<div class="chip" style="left:30px;top:26px;font-size:26px"><b style="color:#C9483F">\u2665</b> ' + T.suits[0] + '</div><div class="chip" style="left:215px;top:26px;font-size:26px"><b style="color:#C9483F">\u2666</b> ' + T.suits[1] + '</div>' +
      '<div class="chip" style="left:30px;top:106px;font-size:26px">\u2663 ' + T.suits[2] + '</div><div class="chip" style="left:215px;top:106px;font-size:26px">\u2660 ' + T.suits[3] + '</div></div>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.hand = q('.demo-hand'); this.ring = q('.demo-ring').style; this.sha = q('.demo-sha').style;
    this.k = [q('.demo-k1').style, q('.demo-k2').style]; this.dodge = q('.demo-dodge').style; this.tab = q('.demo-tab').style; capInit(this, q);
  },
  render(t) {
    const a = eio(seg(t, 0.3, 1.1));
    this.sha.opacity = t < 0.3 ? 0 : 1 - 0.75 * eo(seg(t, 5.0, 5.4));
    place(this.sha, lerp(1480, 820, a), lerp(430, 300, a) - Math.sin(Math.PI * a) * 70, lerp(0.74, 1, a), lerp(0, -3, a));
    this.lit.opacity = eo(seg(t, 1.5, 1.9));
    this.ring.opacity = eo(seg(t, 1.5, 1.9)) * (1 - eio(seg(t, 3.0, 3.2)));
    const b = eio(seg(t, 3.0, 3.8));
    [[0, 910], [1, 1010]].forEach(([i, x]) => place(this.k[i], lerp(SLOT(i), x, b), lerp(581, 640, b) - Math.sin(Math.PI * b) * 60, lerp(0.74, 0.9, b), lerp(0, i ? 3 : -3, b)));
    this.hand.textContent = T.handLbl + ' ' + (t < 3.8 ? 4 : 2);
    this.dodge.opacity = eo(seg(t, 5.0, 5.3));
    this.tab.opacity = eo(seg(t, 6.5, 7.0));
    capRender(this, t);
  },
});
