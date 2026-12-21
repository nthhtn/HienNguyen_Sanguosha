// Anxious Fear (Empress Fu, Qun): hurt, she competes at another seat's turn start; a win makes it skip its Play Phase.
// Seats, cards and ranks are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const W14 = [[0.2, 0.6, 2.1, 2.4], [2.4, 2.8, 4.6, 4.9], [4.9, 5.3, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat demo-ef" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:52px">Phục Hoàng hậu</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + '<span class="pip"></span>' + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Chuế khủng</div><div class="chip lit demo-lit" style="left:36px;top:236px">Chuế khủng</div>' +
      '<div class="cback demo-b0" style="left:36px;top:346px"></div></div>' +
      '<div class="seat" style="left:1200px;top:300px;width:560px;height:260px"><p class="who" style="left:36px;top:30px;font-size:64px">Người chơi 2</p></div>' +
      '<div class="chip lit demo-t2" style="left:780px;top:170px;font-size:30px">Lượt của Người chơi 2</div>' +
      '<div class="chip demo-st" style="left:820px;top:240px;font-size:26px">Giai đoạn bắt đầu</div><div class="chip demo-pp" style="left:820px;top:300px;font-size:26px">Giai đoạn ra bài</div>' +
      '<svg style="position:absolute;left:0;top:0;width:1920px;height:1080px;pointer-events:none"><path class="demo-x" pathLength="1" style="stroke-dasharray:1 1" d="M 810 331 L 1100 331" stroke="#C9483F" stroke-width="6" fill="none"/></svg>' +
      '<div class="sha bk demo-ka"></div><div class="sha bk demo-kb"></div>' + CARD('demo-ua', '♠', 'K', false) + CARD('demo-ub', '♥', '5', true) +
      '<p class="lbl demo-win" style="position:absolute;margin:0;left:760px;top:700px;width:500px;text-align:center;font-size:40px;color:var(--accent)">Thắng</p>' +
      '<p class="cap demo-c0" style="font-size:52px">Lượt của Người chơi 2 bắt đầu; Phục Hoàng hậu đã mất Sinh lực</p>' + '<p class="cap demo-c1" style="font-size:52px">Bà đấu điểm với Người chơi 2: K hơn 5</p>' + '<p class="cap demo-c2" style="font-size:52px">Bà thắng: Người chơi 2 bỏ giai đoạn ra bài</p>' + '</div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.t2 = q('.demo-t2').style; this.st = q('.demo-st').style; this.pp = q('.demo-pp').style; this.x = q('.demo-x').style; this.win = q('.demo-win').style; this.b0 = q('.demo-b0').style;
    this.ka = q('.demo-ka').style; this.kb = q('.demo-kb').style; this.ua = q('.demo-ua').style; this.ub = q('.demo-ub').style;
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    this.t2.opacity = eo(seg(t, 0.2, 0.6)); this.st.opacity = eo(seg(t, 0.4, 0.8)); this.pp.opacity = eo(seg(t, 0.4, 0.8));
    this.lit.opacity = eo(seg(t, 2.4, 2.8));
    const p = eio(seg(t, 2.6, 3.3)), fl = seg(t, 3.4, 3.9), up = fl >= 0.5, sx = Math.abs(1 - 2 * fl);
    for (const [back, face, x0, y0, x1] of [[this.ka, this.ua, 336, 611, 900], [this.kb, this.ub, 1480, 430, 1060]]) {
      back.display = face.display = t < 2.6 ? 'none' : 'block';
      back.opacity = up ? 0 : 1; face.opacity = up ? 1 : 0;
      place(back, lerp(x0, x1, p), lerp(y0, 600, p), 0.9, 0, sx); place(face, lerp(x0, x1, p), lerp(y0, 600, p), 0.9, 0, sx);
    }
    this.b0.opacity = t < 2.6 ? 1 : 1;
    this.win.opacity = eo(seg(t, 4.2, 4.6));
    this.x.strokeDashoffset = 1 - eo(seg(t, 5.2, 5.8));
    this.pp.opacity = eo(seg(t, 0.4, 0.8)) * (1 - 0.5 * seg(t, 5.2, 5.8));
    capWin(this.cap, W14, t);
  },
});
