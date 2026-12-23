// Blunt Words (Yu Fan, Wu): at his End Phase a seat turns up the top card; Equipment is worn and heals 1 HP.
// Seats, cards and HP are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const W13 = [[0.2, 0.6, 1.9, 2.2], [2.2, 2.6, 3.7, 4.0], [4.0, 4.4, 5.9, 6.2], [6.2, 6.6, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:64px">Ngu Phiên</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Trực ngôn</div><div class="chip lit demo-lit" style="left:36px;top:236px">Trực ngôn</div></div>' +
      '<div class="chip lit demo-ph" style="left:800px;top:200px;font-size:30px">Giai đoạn kết thúc</div>' +
      '<div class="seat demo-s2" style="left:1200px;top:300px;width:560px;height:260px"><p class="who" style="left:36px;top:30px;font-size:64px">Người chơi 2</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + PIP + '</div>' +
      '<p class="lbl demo-w0" style="left:36px;top:218px;font-size:28px">Vũ khí: không</p><p class="lbl demo-w1" style="left:36px;top:218px;font-size:28px">Vũ khí: Nỏ</p></div>' +
      '<div class="ring demo-ring" style="left:1186px;top:286px;width:588px;height:288px"></div>' +
      '<p class="lbl" style="position:absolute;margin:0;left:780px;top:420px;width:300px;text-align:center">Chồng bài rút</p>' +
      '<div class="sha bk demo-bk"></div>' + CARD('demo-fc', '♣', 'A', false) +
      '<p class="demo-pop" style="position:absolute;margin:0;left:1650px;top:230px;font-size:72px;font-weight:700;color:var(--accent)">+1</p>' +
      '<p class="cap demo-c0" style="font-size:52px">Giai đoạn kết thúc của Ngu Phiên bắt đầu</p>' + '<p class="cap demo-c1" style="font-size:52px">Trực ngôn: ông chọn Người chơi 2</p>' + '<p class="cap demo-c2" style="font-size:52px">Người chơi 2 lật lá trên cùng: một cây Nỏ</p>' + '<p class="cap demo-c3" style="font-size:52px">Trang bị: dùng ngay, Người chơi 2 hồi 1 Sinh lực</p>' + '</div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.ring = q('.demo-ring').style; this.bk = q('.demo-bk').style; this.fc = q('.demo-fc').style; this.pop = q('.demo-pop').style;
    this.w0 = q('.demo-w0').style; this.w1 = q('.demo-w1').style; this.pip = kit.stage.querySelectorAll('.demo-s2 .pip i')[3].style;
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    this.lit.opacity = eo(seg(t, 2.2, 2.6));
    this.ring.opacity = eo(seg(t, 2.6, 3.0));
    // 4.0: Seat 2 turns up the top card: it flies out of the Draw Pile and shows a Crossbow
    const p = eio(seg(t, 4.0, 4.8)), fl = seg(t, 4.6, 5.1), up = fl >= 0.5, sx = Math.abs(1 - 2 * fl);
    const q2 = eio(seg(t, 6.2, 7.0));
    let x = lerp(930, 1000, p), y = lerp(560, 540, p);
    x = lerp(x, 1500, q2); y = lerp(y, 520, q2);
    this.bk.display = t < 0.3 ? 'none' : 'block'; this.bk.opacity = up ? 0 : 1; this.fc.display = t < 4.0 ? 'none' : 'block'; this.fc.opacity = up ? 1 : 0;
    place(this.bk, x, y, 0.9, 0, sx); place(this.fc, x, y, 0.9, 0, sx);
    this.fc.opacity = t > 7.1 ? 0 : (up ? 1 : 0); this.bk.opacity = t >= 4.0 ? (up ? 0 : 1) : 1;
    this.w0.opacity = t < 7.0 ? 1 : 0; this.w1.opacity = t < 7.0 ? 0 : 1;
    // 6.2: worn at once, and Seat 2 (hurt) recovers 1 HP
    this.pip.opacity = t < 7.0 ? 0 : eo(seg(t, 7.0, 7.3));
    this.pop.opacity = eo(seg(t, 7.0, 7.2)) * (1 - eio(seg(t, 7.8, 8.1)));
    this.pop.transform = 'translateY(' + lerp(0, -50, eo(seg(t, 7.0, 8.0))) + 'px)';
    capWin(this.cap, W13, t);
  },
});
