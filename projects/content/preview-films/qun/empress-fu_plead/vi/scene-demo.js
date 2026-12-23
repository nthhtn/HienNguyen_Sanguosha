// Plead (Empress Fu, Qun): a third seat gives her a card and, unless it is a Shan, is a target of the Sha too.
// Seats, cards and ranks are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const W15 = [[0.2, 0.6, 1.9, 2.2], [2.2, 2.6, 3.6, 3.9], [3.9, 4.3, 5.7, 6.0], [6.0, 6.4, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat demo-ef" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:52px">Phục Hoàng hậu</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Cầu viện</div><div class="chip lit demo-lit" style="left:36px;top:236px">Cầu viện</div>' +
      '<p class="lbl demo-h1" style="left:36px;top:306px">Bài 0</p><p class="lbl demo-h2" style="left:36px;top:306px">Bài 1</p></div>' +
      '<div class="seat demo-s2" style="left:1200px;top:150px;width:560px;height:200px"><p class="who" style="left:36px;top:30px;font-size:64px">Người chơi 2</p></div>' +
      '<div class="seat demo-s3" style="left:1200px;top:420px;width:560px;height:200px"><p class="who" style="left:36px;top:30px;font-size:64px">Người chơi 3</p></div>' +
      '<div class="ring demo-ring" style="left:1186px;top:406px;width:588px;height:228px"></div>' +
      '<div class="sha bk demo-sha"></div><div class="sha bk demo-sha2"></div>' + CARD('demo-gc', '♣', '6', false) +
      '<p class="demo-pop" style="position:absolute;margin:0;left:360px;top:130px;font-size:72px;font-weight:700;color:var(--accent)"></p>' +
      '<p class="cap demo-c0" style="font-size:52px">Một lá Sát nhắm vào Phục Hoàng hậu</p>' + '<p class="cap demo-c1" style="font-size:52px">Cầu viện: bà chọn Người chơi 3</p>' + '<p class="cap demo-c2" style="font-size:52px">Người chơi 3 cho xem một lá bài và đưa cho bà</p>' + '<p class="cap demo-c3" style="font-size:52px">Không phải Thiểm: Người chơi 3 cũng là mục tiêu</p>' + '</div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.ring = q('.demo-ring').style; this.sha = q('.demo-sha').style; this.sha2 = q('.demo-sha2').style; this.gc = q('.demo-gc').style;
    this.h1 = q('.demo-h1').style; this.h2 = q('.demo-h2').style; this.s3 = q('.demo-s3').style; this.pop = q('.demo-pop').style; this.pip = kit.stage.querySelectorAll('.demo-ef .pip i')[2].style;
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    // 0.2: a Sha from Seat 2 is aimed at her
    const a = eio(seg(t, 0.2, 0.9));
    place(this.sha, lerp(1480, 560, a), lerp(250, 330, a) - Math.sin(Math.PI * a) * 30, 0.74, lerp(0, -6, a)); this.sha.display = t > 1.6 ? 'none' : 'block';
    this.sha.opacity = t < 1.2 ? 1 : 0.4;
    this.lit.opacity = eo(seg(t, 2.2, 2.6));
    this.ring.opacity = eo(seg(t, 2.6, 3.0));
    // 3.9: Seat 3 gives a card (not a Shan) to her hand
    const g = eio(seg(t, 4.0, 4.9));
    this.gc.display = t < 4.0 || t > 5.2 ? 'none' : 'block';
    place(this.gc, lerp(1480, 224, g), lerp(520, 611, g) - Math.sin(Math.PI * g) * 70, 0.74, lerp(0, -4, g));
    this.h1.opacity = t < 4.9 ? 1 : 0; this.h2.opacity = t < 4.9 ? 0 : 1;
    // 6.0: a second aimed Sha, at Seat 3
    const b = eio(seg(t, 6.0, 6.7));
    place(this.sha2, lerp(1480, 1480, b), lerp(250, 520, b), 0.74, 0); this.sha2.display = t < 6.0 ? 'none' : 'block';
    this.s3.transform = 'translateX(' + (t > 6.7 ? Math.sin((t - 6.7) * 55) * 14 * (1 - seg(t, 6.7, 7.3)) : 0) + 'px)';
    capWin(this.cap, W15, t);
  },
});
