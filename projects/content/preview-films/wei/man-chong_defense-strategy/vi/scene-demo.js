// Defense Strategy (Man Chong, Wei): damaged, he shows a hand card; the source can discard a card of another type or let him recover (recover path).
// Seats, cards and HP are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const W4 = [[0.2, 0.6, 1.9, 2.2], [2.2, 2.6, 3.8, 4.1], [4.1, 4.5, 5.2, 5.5], [5.5, 5.9, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat demo-cao" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:64px">Mãn Sủng</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Ngự sách</div><div class="chip lit demo-lit" style="left:36px;top:236px">Ngự sách</div>' +
      '<p class="lbl" style="left:36px;top:306px">Bài 2</p>' +
      '<div class="cback demo-b0" style="left:36px;top:346px"></div><div class="cback" style="left:148px;top:346px"></div></div>' +
      '<div class="seat demo-s2" style="left:1200px;top:200px;width:560px;height:260px"><p class="who" style="left:36px;top:30px;font-size:64px">Người chơi 2</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + PIP + '</div></div>' +
      '<div class="chip demo-o1" style="left:1040px;top:500px;font-size:26px">Bỏ lá khác loại</div><div class="chip demo-o2" style="left:1400px;top:500px;font-size:26px">Hồi 1 Sinh lực</div>' +
      '<div class="sha bk demo-sh"></div><div class="sha bk demo-sb"></div>' + CARD('demo-sf', '♠', '5', false) +
      '<p class="lbl demo-bt" style="position:absolute;margin:0;left:810px;top:700px;width:300px;text-align:center">Cơ bản</p>' +
      '<p class="demo-pop" style="position:absolute;margin:0;left:360px;top:130px;font-size:72px;font-weight:700;color:var(--accent)"></p>' +
      '<p class="cap demo-c0" style="font-size:56px">Người chơi 2 gây sát thương cho Mãn Sủng</p><p class="cap demo-c1" style="font-size:56px">Ngự sách: cho xem một lá bài trên tay</p><p class="cap demo-c2" style="font-size:56px">Người chơi 2: bỏ lá khác loại, hoặc</p><p class="cap demo-c3" style="font-size:56px">Mãn Sủng hồi 1 Sinh lực</p></div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.cao = q('.demo-cao').style; this.lit = q('.demo-lit').style; this.pip = kit.stage.querySelectorAll('.demo-cao .pip i');
    this.o1 = q('.demo-o1').style; this.o2 = q('.demo-o2').style; this.bt = q('.demo-bt').style; this.pop = q('.demo-pop'); this.b0 = q('.demo-b0').style;
    this.sh = q('.demo-sh').style; this.sb = q('.demo-sb').style; this.sf = q('.demo-sf').style;
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    const p0 = eio(seg(t, 0.0, 0.6));
    place(this.sh, lerp(1480, 420, p0), 330, 0.74, lerp(0, -8, p0)); this.sh.display = t > 0.9 ? 'none' : 'block';
    const hit = 0.6;
    this.cao.transform = 'translateX(' + (t > hit ? Math.sin((t - hit) * 55) * 14 * (1 - seg(t, hit, hit + 0.6)) : 0) + 'px)';
    this.pip[2].style.opacity = t < hit ? 1 : t < 6.3 ? 0 : eo(seg(t, 6.3, 6.6));
    this.pop.textContent = t < 5 ? '-1' : '+1';
    const pa = t < 5 ? hit : 6.3;
    this.pop.style.opacity = eo(seg(t, pa, pa + 0.2)) * (1 - eio(seg(t, pa + 0.9, pa + 1.3)));
    this.pop.style.transform = 'translateY(' + lerp(0, -50, eo(seg(t, pa, pa + 1.2))) + 'px)';
    this.lit.opacity = eo(seg(t, 2.2, 2.6));
    // 2.4 he shows a hand card: it flips face up beside him
    const f = seg(t, 2.8, 3.4), up = f >= 0.5, sx = Math.abs(1 - 2 * f), pm = eio(seg(t, 2.6, 3.2));
    this.sb.display = t < 2.6 ? 'none' : 'block'; this.sf.display = t < 2.6 ? 'none' : 'block';
    this.sb.opacity = up ? 0 : 1; this.sf.opacity = up ? 1 : 0;
    place(this.sb, lerp(224, 900, pm), lerp(611, 600, pm), 0.74, 0, sx); place(this.sf, lerp(224, 900, pm), lerp(611, 600, pm), 0.74, 0, sx);
    this.b0.opacity = t < 2.6 ? 1 : 0;
    this.bt.opacity = eo(seg(t, 3.4, 3.8));
    this.o1.opacity = eo(seg(t, 4.2, 4.6)) * (1 - eio(seg(t, 5.8, 6.1))); this.o2.opacity = eo(seg(t, 4.2, 4.6)) * (1 - eio(seg(t, 5.8, 6.1)));
    capWin(this.cap, W4, t);
  },
});
