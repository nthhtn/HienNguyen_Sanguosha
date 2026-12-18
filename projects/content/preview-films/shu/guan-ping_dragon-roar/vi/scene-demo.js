// Dragon Roar (Guan Ping, Shu): another seat plays a red Sha; he discards 1 card, the user may use 1 more Sha, and he draws 1.
// Seats, cards and hand sizes are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const SLOT = (n) => 224 + 112 * n;
const W5 = [[0.2, 0.6, 1.9, 2.2], [2.2, 2.6, 3.8, 4.1], [4.1, 4.5, 5.6, 5.9], [5.9, 6.3, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:64px">Quan Bình</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Long ngâm</div><div class="chip lit demo-lit" style="left:36px;top:236px">Long ngâm</div>' +
      '<p class="lbl demo-h3" style="left:36px;top:306px">Bài 3</p><p class="lbl demo-h2" style="left:36px;top:306px">Bài 2</p><p class="lbl demo-h3b" style="left:36px;top:306px">Bài 3</p>' +
      '<div class="cback" style="left:36px;top:346px"></div><div class="cback" style="left:148px;top:346px"></div><div class="cback demo-b2" style="left:260px;top:346px"></div></div>' +
      '<div class="seat demo-s2" style="left:1200px;top:200px;width:560px;height:260px"><p class="who" style="left:36px;top:30px;font-size:64px">Người chơi 2</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + PIP + '</div></div>' +
      '<p class="lbl demo-lim" style="position:absolute;margin:0;left:1200px;top:480px;width:560px;text-align:center;font-size:36px"></p>' +
      '<p class="lbl" style="position:absolute;margin:0;left:780px;top:520px;width:300px;text-align:center">Chồng bài bỏ</p>' +
      CARD('demo-sha', '♥', '5', true) + '<div class="sha bk demo-dc"></div><div class="sha bk demo-dr"></div>' +
      '<p class="cap demo-c0" style="font-size:56px">Người chơi 2 dùng một lá Sát đỏ</p><p class="cap demo-c1" style="font-size:56px">Long ngâm: Quan Bình bỏ 1 lá bài</p><p class="cap demo-c2" style="font-size:56px">Người chơi 2 được dùng thêm 1 Sát trong lượt</p><p class="cap demo-c3" style="font-size:56px">Sát đỏ: Quan Bình rút 1 lá bài</p></div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.lim = q('.demo-lim'); this.b2 = q('.demo-b2').style; this.sha = q('.demo-sha').style; this.dc = q('.demo-dc').style; this.dr = q('.demo-dr').style;
    this.h3 = q('.demo-h3').style; this.h2 = q('.demo-h2').style; this.h3b = q('.demo-h3b').style;
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    const p0 = eio(seg(t, 0.2, 0.9));
    place(this.sha, lerp(1480, 960, p0), lerp(330, 420, p0) - Math.sin(Math.PI * p0) * 40, 0.9, lerp(0, -6, p0));
    this.sha.opacity = 1 - eio(seg(t, 1.7, 2.0));
    this.lit.opacity = eo(seg(t, 2.3, 2.7));
    const p1 = eio(seg(t, 2.6, 3.3));
    this.dc.display = t < 2.6 ? 'none' : 'block'; this.b2.opacity = t < 2.6 ? 1 : 0;
    place(this.dc, lerp(SLOT(2), 930, p1), lerp(611, 640, p1) - Math.sin(Math.PI * p1) * 60, 0.74, lerp(0, 4, p1));
    this.h3.opacity = t < 3.3 ? 1 : 0; this.h2.opacity = t >= 3.3 && t < 6.9 ? 1 : 0; this.h3b.opacity = t >= 6.9 ? 1 : 0;
    this.lim.textContent = t < 4.2 ? 'Sát trong lượt 1 / 1' : 'Sát trong lượt 1 / 2';
    this.lim.style.opacity = eo(seg(t, 4.2, 4.6));
    const p2 = eio(seg(t, 6.2, 6.9));
    this.dr.display = t < 6.2 ? 'none' : 'block';
    place(this.dr, lerp(1650, SLOT(2), p2), lerp(560, 611, p2) - Math.sin(Math.PI * p2) * 60, 0.74, lerp(0, 3, p2));
    capWin(this.cap, W5, t);
  },
});
