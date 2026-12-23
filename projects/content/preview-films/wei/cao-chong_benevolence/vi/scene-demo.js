// Benevolence (Cao Chong, Wei): another seat is dying, Cao Chong gives his entire hand, turns over, the dying seat recovers 1 HP.
// Seats, HP and the hand size are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const SLOT = (n) => 224 + 112 * n;
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat demo-cao" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:64px">Tào Xung</p>' +
      '<p class="lbl" style="left:36px;top:124px">Sinh lực</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Nhân tâm</div><div class="chip lit demo-lit" style="left:36px;top:236px">Nhân tâm</div>' +
      '<p class="lbl demo-h3" style="left:36px;top:306px">Bài 3</p><p class="lbl demo-h0" style="left:36px;top:306px">Bài 0</p>' +
      '<div class="cback demo-b0" style="left:36px;top:346px"></div><div class="cback demo-b1" style="left:148px;top:346px"></div><div class="cback demo-b2" style="left:260px;top:346px"></div>' +
      '<div class="demo-cover" style="position:absolute;inset:0;border-radius:28px;background:color-mix(in srgb, var(--main) 50%, var(--ground));display:flex;align-items:center;justify-content:center;font-size:48px;font-weight:700;letter-spacing:.06em">Úp mặt</div></div>' +
      '<div class="seat" style="left:1200px;top:300px;width:560px;height:260px"><p class="who" style="left:36px;top:30px;font-size:64px">Người chơi 3</p>' +
      '<p class="lbl demo-hp0" style="left:36px;top:124px">Sinh lực 0</p><p class="lbl demo-hp1" style="left:36px;top:124px">Sinh lực 1</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + PIP + '</div>' +
      '<div class="chip dying demo-dy" style="left:300px;top:160px">Hấp hối</div>' +
      '<p class="lbl demo-g0" style="left:320px;top:124px">Bài 0</p><p class="lbl demo-g3" style="left:320px;top:124px">Bài 3</p></div>' +
      '<div class="sha bk demo-m0"></div><div class="sha bk demo-m1"></div><div class="sha bk demo-m2"></div>' +
      '<p class="demo-pop" style="position:absolute;margin:0;left:1650px;top:200px;font-size:72px;font-weight:700;color:var(--accent)">+1</p>' +
      '<p class="cap demo-c0" style="font-size:56px">Người chơi 3 đang hấp hối</p><p class="cap demo-c1" style="font-size:56px">Nhân tâm: đưa toàn bộ bài trên tay</p><p class="cap demo-c2" style="font-size:56px">Tào Xung đưa toàn bộ bài trên tay</p><p class="cap demo-c3" style="font-size:56px">Tào Xung lật mặt</p><p class="cap demo-c4" style="font-size:56px">Người chơi 3 hồi 1 sinh lực</p></div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.cao = q('.demo-cao').style; this.lit = q('.demo-lit').style; this.h3 = q('.demo-h3').style; this.h0 = q('.demo-h0').style;
    this.cover = q('.demo-cover').style; this.hp0 = q('.demo-hp0').style; this.hp1 = q('.demo-hp1').style; this.dy = q('.demo-dy').style;
    this.g0 = q('.demo-g0').style; this.g3 = q('.demo-g3').style; this.pop = q('.demo-pop').style;
    this.pips = [...kit.stage.querySelectorAll('.pips')[1].querySelectorAll('i')].map((e) => e.style);
    this.b = [0, 1, 2].map((i) => q('.demo-b' + i).style); this.m = [0, 1, 2].map((i) => q('.demo-m' + i).style);
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    // 0.0 Seat 3 falls to 0 HP and is dying
    this.pips.forEach((s, i) => { s.opacity = i === 0 ? eo(seg(t, 6.2, 6.6)) : 0; });
    this.hp0.opacity = t < 6.2 ? 1 : 0; this.hp1.opacity = t < 6.2 ? 0 : 1;
    this.dy.opacity = eo(seg(t, 0.0, 0.3)) * (1 - eio(seg(t, 6.2, 6.6)));
    this.lit.opacity = eo(seg(t, 1.6, 2.0));
    // 3.1 the hand flies to Seat 3
    for (let i = 0; i < 3; i++) {
      const a = 3.2 + i * 0.25, p = eio(seg(t, a, a + 0.7));
      this.m[i].display = t < a || t > a + 0.75 ? 'none' : 'block';
      place(this.m[i], lerp(SLOT(i), 1480 + (i - 1) * 40, p), lerp(611, 430, p) - Math.sin(Math.PI * p) * 80, 0.74, lerp(0, i * 4 - 4, p));
      this.b[i].opacity = t < a ? 1 : 0;
    }
    this.h3.opacity = t < 4.4 ? 1 : 0; this.h0.opacity = t < 4.4 ? 0 : 1;
    this.g0.opacity = t < 4.4 ? 1 : 0; this.g3.opacity = t < 4.4 ? 0 : 1;
    // 4.6 Cao Chong turns over
    const f = seg(t, 4.7, 5.3), up = f >= 0.5, sx = Math.abs(1 - 2 * f);
    this.cao.transform = 'scaleX(' + sx + ')';
    this.cover.opacity = up ? 1 : 0;
    // 6.1 Seat 3 recovers 1 HP
    this.pop.opacity = eo(seg(t, 6.2, 6.4)) * (1 - eio(seg(t, 7.0, 7.3)));
    this.pop.transform = 'translateY(' + lerp(0, -50, eo(seg(t, 6.2, 7.2))) + 'px)';
    capWin(this.cap, WINS, t);
  },
});
