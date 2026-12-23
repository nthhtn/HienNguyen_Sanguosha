// Persuade (Jian Yong, Shu): competes at his Play Phase start; a win lets his next Sha take 1 more target.
// Seats, cards and ranks are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const W7 = [[0.2, 0.6, 1.9, 2.2], [2.2, 2.6, 3.5, 3.8], [3.8, 4.2, 5.4, 5.7], [5.7, 6.1, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat demo-jy" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:64px">Giản Ung</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Xảo thuyết</div><div class="chip lit demo-lit" style="left:36px;top:236px">Xảo thuyết</div>' +
      '<p class="lbl" style="left:36px;top:306px">Bài 3</p>' +
      '<div class="cback demo-b0" style="left:36px;top:346px"></div><div class="cback demo-b1" style="left:148px;top:346px"></div></div>' +
      '<div class="seat demo-s2" style="left:1200px;top:150px;width:560px;height:200px"><p class="who" style="left:36px;top:30px;font-size:64px">Người chơi 2</p></div>' +
      '<div class="seat demo-s3" style="left:1200px;top:420px;width:560px;height:200px"><p class="who" style="left:36px;top:30px;font-size:64px">Người chơi 3</p></div>' +
      CARD('demo-ua', '♠', 'Q', false) + CARD('demo-ub', '♥', '3', true) + '<div class="sha bk demo-ka"></div><div class="sha bk demo-kb"></div>' + CARD('demo-sha', '♣', '7', false) + CARD('demo-sha2', '♣', '7', false) +
      '<div class="chip lit demo-add" style="left:900px;top:700px;font-size:30px">Thêm 1 mục tiêu</div><div class="ring demo-ring" style="left:1186px;top:406px;width:588px;height:228px"></div>' + '<p class="cap demo-c0" style="font-size:56px">Giản Ung đấu điểm khi giai đoạn ra bài bắt đầu</p>' + '<p class="cap demo-c1" style="font-size:56px">Ông thắng: 12 hơn 3</p>' + '<p class="cap demo-c2" style="font-size:56px">Lá Sát kế tiếp nhắm vào Người chơi 2</p>' + '<p class="cap demo-c3" style="font-size:56px">Thêm 1 mục tiêu: Người chơi 3 cũng bị Sát</p>' + '</div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.ua = q('.demo-ua').style; this.ub = q('.demo-ub').style; this.ka = q('.demo-ka').style; this.kb = q('.demo-kb').style;
    this.sha = q('.demo-sha').style; this.sha2 = q('.demo-sha2').style; this.add = q('.demo-add').style; this.ring = q('.demo-ring').style; this.b1 = q('.demo-b1').style;
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    this.lit.opacity = eo(seg(t, 0.2, 0.6));
    // 0.4-1.8: both cards go face down to the middle, then turn over (Q for Jian Yong, 3 for Seat 2)
    const p = eio(seg(t, 0.4, 1.1)), fl = seg(t, 1.2, 1.7), up = fl >= 0.5, sx = Math.abs(1 - 2 * fl);
    const show = (cap, back, face, x0, y0, x1) => {
      back.display = t < 0.4 || t > 2.0 ? 'none' : 'block'; face.display = t < 0.4 || t > 2.0 ? 'none' : 'block';
      back.opacity = up ? 0 : 1; face.opacity = up ? 1 : 0;
      place(back, lerp(x0, x1, p), lerp(y0, 560, p), 0.9, 0, sx); place(face, lerp(x0, x1, p), lerp(y0, 560, p), 0.9, 0, sx);
    };
    show(0, this.ka, this.ua, 224 + 112, 611, 880); show(0, this.kb, this.ub, 1480, 250, 1040);
    this.b1.opacity = t < 0.4 ? 1 : 0;
    // 3.8: his next Sha is played at Seat 2
    const p3 = eio(seg(t, 3.9, 4.6));
    this.sha.display = t < 3.9 || t > 5.2 ? 'none' : 'block';
    place(this.sha, lerp(448, 1480, p3), lerp(611, 250, p3) - Math.sin(Math.PI * p3) * 60, 0.74, lerp(0, 5, p3));
    // 5.7: Add 1 Target: Seat 3 is aimed at too
    this.add.opacity = eo(seg(t, 5.8, 6.2)) * (1 - eio(seg(t, 7.8, 8.1)));
    this.ring.opacity = eo(seg(t, 6.2, 6.5));
    const p4 = eio(seg(t, 6.4, 7.1));
    this.sha2.display = t < 6.4 || t > 7.5 ? 'none' : 'block';
    place(this.sha2, lerp(448, 1480, p4), lerp(611, 520, p4) - Math.sin(Math.PI * p4) * 60, 0.74, lerp(0, 5, p4));
    capWin(this.cap, W7, t);
  },
});
