// Burn the City (Li Ru, Qun): once per game every other seat discards X cards or takes 1 fire damage.
// Seats, cards and HP are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const W18 = [[0.2, 0.6, 2.2, 2.5], [2.5, 2.9, 4.7, 5.0], [5.0, 5.4, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat demo-lr" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:64px">Lý Nho</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Phần thành</div><div class="chip lit demo-lit" style="left:36px;top:236px">Phần thành</div></div>' +
      '<div class="chip demo-once" style="left:800px;top:170px;font-size:28px">Một lần mỗi ván</div>' +
      '<div class="seat demo-s2" style="left:1200px;top:150px;width:560px;height:200px"><p class="who" style="left:36px;top:30px;font-size:56px">Người chơi 2</p><div class="pips" style="left:36px;top:124px">' + PIP + PIP + PIP + PIP + '</div><p class="lbl" style="left:300px;top:128px;font-size:26px">Vũ khí: 1</p></div>' +
      '<div class="seat demo-s3" style="left:1200px;top:420px;width:560px;height:200px"><p class="who" style="left:36px;top:30px;font-size:56px">Người chơi 3</p><div class="pips" style="left:36px;top:124px">' + PIP + PIP + PIP + PIP + '</div></div>' +
      '<p class="lbl" style="position:absolute;margin:0;left:760px;top:520px;width:300px;text-align:center">Chồng bài bỏ</p>' +
      '<div class="sha bk demo-d"></div>' +
      '<p class="demo-pop" style="position:absolute;margin:0;left:1650px;top:360px;font-size:72px;font-weight:700;color:var(--accent)">-1</p>' +
      '<p class="cap demo-c0" style="font-size:50px">Phần thành, một lần mỗi ván</p>' + '<p class="cap demo-c1" style="font-size:50px">Người chơi 2 có 1 lá trang bị: họ bỏ 1 lá bài</p>' + '<p class="cap demo-c2" style="font-size:50px">Người chơi 3 hết bài: họ chịu 1 sát thương lửa</p>' + '</div>'));
    const q = (s) => kit.stage.querySelectorAll(s);
    const one = (s) => kit.stage.querySelector(s);
    this.lit = one('.demo-lit').style; this.once = one('.demo-once').style; this.d = one('.demo-d').style; this.pop = one('.demo-pop').style; this.s3 = one('.demo-s3').style;
    this.pip = q('.demo-s3 .pip i')[3].style;
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    this.lit.opacity = eo(seg(t, 0.2, 0.6));
    this.once.opacity = 0.4 + 0.6 * (1 - seg(t, 1.2, 1.8));
    // 2.8: Seat 2 discards 1 of its cards to the Discard Pile
    const p = eio(seg(t, 2.9, 3.8));
    this.d.display = t < 2.9 ? 'none' : 'block';
    place(this.d, lerp(1480, 910, p), lerp(250, 640, p) - Math.sin(Math.PI * p) * 60, 0.74, lerp(0, 4, p));
    // 5.0: Seat 3 has no cards: it takes the fire damage
    const hit = 5.6;
    this.s3.transform = 'translateX(' + (t > hit ? Math.sin((t - hit) * 55) * 14 * (1 - seg(t, hit, hit + 0.6)) : 0) + 'px)';
    this.pip.opacity = t < hit ? 1 : 0;
    this.pop.opacity = eo(seg(t, hit, hit + 0.2)) * (1 - eio(seg(t, hit + 0.9, hit + 1.3)));
    this.pop.transform = 'translateY(' + lerp(0, -50, eo(seg(t, hit, hit + 1.2))) + 'px)';
    capWin(this.cap, W18, t);
  },
});
