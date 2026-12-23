// Silent Arrow (Pan Zhang and Ma Zhong, Wu): damage to a seat that cannot reach them is 1 more.
// Seats, cards, HP and ranges are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const W10 = [[0.2, 0.6, 2.2, 2.5], [2.5, 2.9, 4.4, 4.7], [4.7, 5.1, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat demo-pz" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:44px">Phan Chương và Mã Trung</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Ám tiễn</div><div class="chip lit demo-lit" style="left:36px;top:236px">Ám tiễn</div>' +
      '<div class="cback demo-b0" style="left:36px;top:346px"></div><div class="cback demo-b1" style="left:148px;top:346px"></div></div>' +
      '<div class="seat demo-s3" style="left:1200px;top:420px;width:560px;height:260px"><p class="who" style="left:36px;top:30px;font-size:64px">Người chơi 3</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + '</div>' +
      '<p class="lbl demo-rg" style="left:300px;top:124px;font-size:28px">Tầm công kích 1</p></div>' +
      '<svg class="demo-ar" style="position:absolute;left:0;top:0;width:1920px;height:1080px;pointer-events:none"><path class="demo-arp" pathLength="1" style="stroke-dasharray:1 1" d="M 1180 560 L 720 560" stroke="#E0A93B" stroke-width="6" fill="none"/><path class="demo-arx" pathLength="1" style="stroke-dasharray:1 1" d="M 1010 520 L 940 600 M 940 520 L 1010 600" stroke="#C9483F" stroke-width="8" fill="none"/></svg>' +
      '<div class="sha bk demo-sha"></div>' +
      '<p class="demo-pop" style="position:absolute;margin:0;left:1700px;top:380px;font-size:80px;font-weight:700;color:var(--accent)">-2</p>' +
      '<p class="cap demo-c0" style="font-size:52px">Người chơi 3 không tới được họ bằng tầm công kích</p>' + '<p class="cap demo-c1" style="font-size:52px">Họ gây 1 sát thương cho Người chơi 3</p>' + '<p class="cap demo-c2" style="font-size:52px">Ám tiễn: sát thương tăng thêm 1</p>' + '</div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.s3 = q('.demo-s3').style; this.pop = q('.demo-pop').style; this.pips = [...kit.stage.querySelectorAll('.demo-s3 .pip i')].map((e) => e.style);
    this.arp = q('.demo-arp').style; this.arx = q('.demo-arx').style; this.sha = q('.demo-sha').style;
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    // 0.4-2.4: Seat 3's attack range (1) does not reach them: an arrow that stops short, crossed out
    this.arp.strokeDashoffset = 1 - eo(seg(t, 0.4, 1.2)); this.arp.opacity = t < 0.4 ? 0 : 1 - eio(seg(t, 2.2, 2.5));
    this.arx.strokeDashoffset = 1 - eo(seg(t, 1.2, 1.7)); this.arx.opacity = t < 1.2 ? 0 : 1 - eio(seg(t, 2.2, 2.5));
    // 2.6: they deal 1 damage to Seat 3, and Silent Arrow makes it 2
    this.lit.opacity = eo(seg(t, 4.7, 5.1));
    const p = eio(seg(t, 2.7, 3.4));
    place(this.sha, lerp(420, 1480, p), lerp(330, 520, p) - Math.sin(Math.PI * p) * 70, 0.74, lerp(0, 6, p)); this.sha.display = t < 2.7 || t > 3.6 ? 'none' : 'block';
    const hit = 3.4;
    this.s3.transform = 'translateX(' + (t > hit ? Math.sin((t - hit) * 55) * 14 * (1 - seg(t, hit, hit + 0.6)) : 0) + 'px)';
    this.pips[2].opacity = t < hit ? 1 : 0; this.pips[1].opacity = t < 5.9 ? 1 : 0;
    this.pop.textContent = t < 5.9 ? '-1' : '-2';
    this.pop.opacity = t < 5.9 ? eo(seg(t, hit, hit + 0.2)) * (1 - eio(seg(t, hit + 0.8, hit + 1.1))) : eo(seg(t, 5.9, 6.1)) * (1 - eio(seg(t, 6.9, 7.2)));
    capWin(this.cap, W10, t);
  },
});
