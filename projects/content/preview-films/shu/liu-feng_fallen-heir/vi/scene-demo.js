// Fallen Heir (Liu Feng, Shu): he takes 1 card from 2 seats as Betrayals; a seat later discards 2 of them to use a Sha on him.
// Seats, cards and HP are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const W6 = [[0.2, 0.6, 2.0, 2.3], [2.3, 2.7, 3.9, 4.2], [4.2, 4.6, 5.6, 5.9], [5.9, 6.3, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat demo-lf" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:64px">Lưu Phong</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Hãm tự</div><div class="chip lit demo-lit" style="left:36px;top:236px">Hãm tự</div>' +
      '<p class="lbl demo-n0" style="left:36px;top:306px">Nghịch 0</p><p class="lbl demo-n2" style="left:36px;top:306px">Nghịch 2</p><p class="lbl demo-n0b" style="left:36px;top:306px">Nghịch 0</p>' +
      '<div class="tray" style="left:36px;top:346px"></div><div class="tray" style="left:148px;top:346px"></div></div>' +
      '<div class="seat demo-s2" style="left:1200px;top:150px;width:560px;height:200px"><p class="who" style="left:36px;top:30px;font-size:64px">Người chơi 2</p></div>' +
      '<div class="seat" style="left:1200px;top:420px;width:560px;height:200px"><p class="who" style="left:36px;top:30px;font-size:64px">Người chơi 3</p></div>' +
      '<div class="sha bk demo-k0"></div><div class="sha bk demo-k1"></div><div class="sha bk demo-sha"></div>' +
      '<p class="demo-pop" style="position:absolute;margin:0;left:360px;top:130px;font-size:72px;font-weight:700;color:var(--accent)">-1</p>' +
      '<p class="cap demo-c0" style="font-size:56px">Lưu Phong lấy 1 lá của tối đa 2 người chơi</p>' + '<p class="cap demo-c1" style="font-size:56px">Các lá nằm trên Tướng thành “Nghịch”</p>' + '<p class="cap demo-c2" style="font-size:56px">Người chơi 2 bỏ 2 lá “Nghịch”</p>' + '<p class="cap demo-c3" style="font-size:56px">và dùng Sát vào Lưu Phong</p>' + '</div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.lf = q('.demo-lf').style; this.lit = q('.demo-lit').style; this.pop = q('.demo-pop').style; this.pip = kit.stage.querySelectorAll('.demo-lf .pip i')[3].style;
    this.n0 = q('.demo-n0').style; this.n2 = q('.demo-n2').style; this.n0b = q('.demo-n0b').style;
    this.k = [0, 1].map((i) => q('.demo-k' + i).style); this.sha = q('.demo-sha').style;
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    this.lit.opacity = eo(seg(t, 0.2, 0.6));
    const from = [[1480, 250], [1480, 520]];
    for (let i = 0; i < 2; i++) {
      const a = 0.8 + i * 0.6, p = eio(seg(t, a, a + 0.8));
      const d = eio(seg(t, 4.4 + i * 0.3, 5.1 + i * 0.3));
      let x = lerp(from[i][0], 224 + 112 * i, p), y = lerp(from[i][1], 611, p) - Math.sin(Math.PI * p) * 80;
      x = lerp(x, 1000 + i * 120, d); y = lerp(y, 640, d);
      this.k[i].display = t < a ? 'none' : 'block';
      place(this.k[i], x, y, 0.74, lerp(0, 4, p));
    }
    this.n0.opacity = t < 1.6 ? 1 : 0; this.n2.opacity = t >= 1.6 && t < 5.4 ? 1 : 0; this.n0b.opacity = t >= 5.4 ? 1 : 0;
    const p3 = eio(seg(t, 5.9, 6.5));
    place(this.sha, lerp(1480, 420, p3), lerp(250, 330, p3), 0.74, lerp(0, -8, p3)); this.sha.display = t < 5.9 || t > 6.8 ? 'none' : 'block';
    const hit = 6.5;
    this.lf.transform = 'translateX(' + (t > hit ? Math.sin((t - hit) * 55) * 14 * (1 - seg(t, hit, hit + 0.6)) : 0) + 'px)';
    this.pip.opacity = t < hit ? 1 : 0;
    this.pop.opacity = eo(seg(t, hit, hit + 0.2)) * (1 - eio(seg(t, hit + 0.9, hit + 1.3)));
    this.pop.transform = 'translateY(' + lerp(0, -50, eo(seg(t, hit, hit + 1.2))) + 'px)';
    capWin(this.cap, W6, t);
  },
});
