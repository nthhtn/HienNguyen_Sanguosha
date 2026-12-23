// Vanishing Act (Li Ru, Qun): on his turn another seat loses its last hand card and he deals it 1 damage.
// Seats, cards and HP are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const W16 = [[0.2, 0.6, 1.9, 2.2], [2.2, 2.6, 3.7, 4.0], [4.0, 4.4, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat demo-lr" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:64px">Lý Nho</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Tuyệt sách</div><div class="chip lit demo-lit" style="left:36px;top:236px">Tuyệt sách</div></div>' +
      '<div class="chip lit" style="left:800px;top:170px;font-size:30px">Lượt của Lý Nho</div>' +
      '<div class="seat demo-s2" style="left:1200px;top:150px;width:560px;height:200px"><p class="who" style="left:36px;top:30px;font-size:56px">Người chơi 2</p><div class="pips" style="left:36px;top:124px">' + PIP + PIP + PIP + PIP + '</div><p class="lbl demo-h1" style="left:320px;top:124px">Bài 1</p><p class="lbl demo-h0" style="left:320px;top:124px">Bài 0</p></div>' +
      '<div class="sha bk demo-k"></div>' +
      '<div class="ring demo-ring" style="left:1186px;top:136px;width:588px;height:228px"></div>' +
      '<p class="demo-pop" style="position:absolute;margin:0;left:1650px;top:100px;font-size:72px;font-weight:700;color:var(--accent)">-1</p>' +
      '<p class="cap demo-c0" style="font-size:50px">Trong lượt Lý Nho, Người chơi 2 đánh lá bài cuối cùng</p>' + '<p class="cap demo-c1" style="font-size:50px">Bài trên tay của họ đã hết</p>' + '<p class="cap demo-c2" style="font-size:50px">Tuyệt sách: Lý Nho gây 1 sát thương cho họ</p>' + '</div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.k = q('.demo-k').style; this.h1 = q('.demo-h1').style; this.h0 = q('.demo-h0').style; this.ring = q('.demo-ring').style; this.pop = q('.demo-pop').style; this.s2 = q('.demo-s2').style;
    this.pip = kit.stage.querySelectorAll('.demo-s2 .pip i')[3].style;
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    // 0.4: Seat 2 plays its last hand card (it flies to the middle and is gone)
    const p = eio(seg(t, 0.4, 1.3));
    this.k.display = t < 0.4 || t > 1.9 ? 'none' : 'block'; this.k.opacity = 1 - seg(t, 1.5, 1.9);
    place(this.k, lerp(1480, 960, p), lerp(250, 520, p) - Math.sin(Math.PI * p) * 50, 0.74, lerp(0, 6, p));
    this.h1.opacity = t < 1.3 ? 1 : 0; this.h0.opacity = t < 1.3 ? 0 : 1;
    this.lit.opacity = eo(seg(t, 4.0, 4.4));
    this.ring.opacity = eo(seg(t, 4.1, 4.5)) * (1 - eio(seg(t, 6.3, 6.6)));
    const hit = 4.8;
    this.s2.transform = 'translateX(' + (t > hit ? Math.sin((t - hit) * 55) * 14 * (1 - seg(t, hit, hit + 0.6)) : 0) + 'px)';
    this.pip.opacity = t < hit ? 1 : 0;
    this.pop.opacity = eo(seg(t, hit, hit + 0.2)) * (1 - eio(seg(t, hit + 0.9, hit + 1.3)));
    this.pop.transform = 'translateY(' + lerp(0, -50, eo(seg(t, hit, hit + 1.2))) + 'px)';
    capWin(this.cap, W16, t);
  },
});
