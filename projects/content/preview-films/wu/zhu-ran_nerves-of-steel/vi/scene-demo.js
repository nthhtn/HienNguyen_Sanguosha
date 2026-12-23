// Nerves of Steel (Zhu Ran, Wu): after he deals damage he draws 1 card and the current turn ends at once.
// Seats, cards and HP are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const W11 = [[0.2, 0.6, 1.9, 2.2], [2.2, 2.6, 3.6, 3.9], [3.9, 4.3, 5.7, 6.0], [6.0, 6.4, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat demo-zr" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:64px">Chu Nhiên</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Đảm thủ</div><div class="chip lit demo-lit" style="left:36px;top:236px">Đảm thủ</div>' +
      '<p class="lbl demo-h1" style="left:36px;top:306px">Bài 1</p><p class="lbl demo-h2" style="left:36px;top:306px">Bài 2</p>' +
      '<div class="cback" style="left:36px;top:346px"></div></div>' +
      '<div class="seat demo-s2" style="left:1200px;top:300px;width:560px;height:260px"><p class="who" style="left:36px;top:30px;font-size:64px">Người chơi 2</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + PIP + '</div></div>' +
      '<div class="chip lit demo-ph" style="left:820px;top:200px;font-size:30px">Giai đoạn ra bài</div>' +
      '<div class="chip demo-x1" style="left:820px;top:270px;font-size:26px">Giai đoạn bỏ bài</div><div class="chip demo-x2" style="left:820px;top:330px;font-size:26px">Giai đoạn kết thúc</div>' +
      '<div class="chip lit demo-t2" style="left:780px;top:200px;font-size:30px">Lượt của Người chơi 2</div>' +
      '<svg style="position:absolute;left:0;top:0;width:1920px;height:1080px;pointer-events:none"><path class="demo-c1x" pathLength="1" style="stroke-dasharray:1 1" d="M 810 297 L 1100 297" stroke="#C9483F" stroke-width="6" fill="none"/><path class="demo-c2x" pathLength="1" style="stroke-dasharray:1 1" d="M 810 357 L 1140 357" stroke="#C9483F" stroke-width="6" fill="none"/></svg>' +
      '<div class="sha bk demo-sha"></div><div class="sha bk demo-dr"></div>' +
      '<p class="demo-pop" style="position:absolute;margin:0;left:1650px;top:260px;font-size:72px;font-weight:700;color:var(--accent)">-1</p>' +
      '<p class="cap demo-c0" style="font-size:52px">Chu Nhiên gây sát thương cho Người chơi 2</p>' + '<p class="cap demo-c1" style="font-size:52px">Đảm thủ: rút 1 lá bài</p>' + '<p class="cap demo-c2" style="font-size:52px">Lượt kết thúc: không bỏ bài, không kết thúc</p>' + '<p class="cap demo-c3" style="font-size:52px">Lượt của Người chơi 2 bắt đầu</p>' + '</div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.s2 = q('.demo-s2').style; this.pop = q('.demo-pop').style; this.pip = kit.stage.querySelectorAll('.demo-s2 .pip i')[3].style;
    this.sha = q('.demo-sha').style; this.dr = q('.demo-dr').style; this.h1 = q('.demo-h1').style; this.h2 = q('.demo-h2').style;
    this.ph = q('.demo-ph').style; this.x1 = q('.demo-x1').style; this.x2 = q('.demo-x2').style; this.t2 = q('.demo-t2').style; this.c1x = q('.demo-c1x').style; this.c2x = q('.demo-c2x').style;
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    // 0.2: his Sha hits Seat 2
    const p0 = eio(seg(t, 0.2, 0.9));
    place(this.sha, lerp(448, 1480, p0), lerp(611, 400, p0) - Math.sin(Math.PI * p0) * 60, 0.74, lerp(0, 5, p0)); this.sha.display = t > 1.2 ? 'none' : 'block';
    const hit = 0.9;
    this.s2.transform = 'translateX(' + (t > hit ? Math.sin((t - hit) * 55) * 14 * (1 - seg(t, hit, hit + 0.6)) : 0) + 'px)';
    this.pip.opacity = t < hit ? 1 : 0;
    this.pop.opacity = eo(seg(t, hit, hit + 0.2)) * (1 - eio(seg(t, hit + 0.9, hit + 1.3)));
    this.pop.transform = 'translateY(' + lerp(0, -50, eo(seg(t, hit, hit + 1.2))) + 'px)';
    // 2.2: Nerves of Steel: draw 1
    this.lit.opacity = eo(seg(t, 2.2, 2.6));
    const p1 = eio(seg(t, 2.7, 3.4));
    this.dr.display = t < 2.7 ? 'none' : 'block';
    place(this.dr, lerp(960, 336, p1), lerp(300, 611, p1) - Math.sin(Math.PI * p1) * 60, 0.74, lerp(0, -3, p1));
    this.h1.opacity = t < 3.4 ? 1 : 0; this.h2.opacity = t < 3.4 ? 0 : 1;
    // 3.9: the turn ends: the phases that were still to come are struck out, then the turn passes
    this.ph.opacity = t < 6.0 ? 1 : 0;
    this.x1.opacity = t < 6.0 ? eo(seg(t, 3.9, 4.2)) : 0; this.x2.opacity = t < 6.0 ? eo(seg(t, 3.9, 4.2)) : 0;
    this.c1x.strokeDashoffset = 1 - eo(seg(t, 4.3, 4.8)); this.c2x.strokeDashoffset = 1 - eo(seg(t, 4.6, 5.1));
    this.c1x.opacity = t < 6.0 ? 1 : 0; this.c2x.opacity = t < 6.0 ? 1 : 0;
    this.t2.opacity = eo(seg(t, 6.0, 6.4));
    capWin(this.cap, W11, t);
  },
});
