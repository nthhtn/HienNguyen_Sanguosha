// Corporal Punishment (Man Chong, Wei): he discards 2 cards; the target can only turn over and draw 2 (the fail path).
// Seats, cards and hand sizes are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const SLOT = (n) => 224 + 112 * n;
const W3 = [[0.2, 0.6, 1.9, 2.2], [2.2, 2.6, 3.6, 3.9], [3.9, 4.3, 5.2, 5.5], [5.5, 5.9, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:64px">Man Chong</p>' +
      '<p class="lbl" style="left:36px;top:124px">HP</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Corporal Punishment</div><div class="chip lit demo-lit" style="left:36px;top:236px">Corporal Punishment</div>' +
      '<p class="lbl demo-h3" style="left:36px;top:306px">Hand 3</p><p class="lbl demo-h1" style="left:36px;top:306px">Hand 1</p>' +
      '<div class="cback" style="left:36px;top:346px"></div><div class="cback demo-b1" style="left:148px;top:346px"></div><div class="cback demo-b2" style="left:260px;top:346px"></div></div>' +
      '<div class="seat demo-s2" style="left:1200px;top:200px;width:560px;height:260px"><p class="who" style="left:36px;top:30px;font-size:64px">Seat 2</p>' +
      '<p class="lbl" style="left:36px;top:124px">HP</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + PIP + '</div>' +
      '<div class="demo-cov" style="position:absolute;inset:0;border-radius:28px;background:color-mix(in srgb, var(--main) 50%, var(--ground));display:flex;align-items:center;justify-content:center;font-size:48px;font-weight:700">Face Down</div></div>' +
      '<p class="lbl demo-g1" style="position:absolute;margin:0;left:1240px;top:475px">Hand 1</p><p class="lbl demo-g3" style="position:absolute;margin:0;left:1240px;top:475px">Hand 3</p>' +
      '<div class="chip demo-o1" style="left:1180px;top:540px;font-size:26px">Discard Another Type</div><div class="chip demo-o2" style="left:1500px;top:540px;font-size:26px">Turn Over and Draw 2</div>' +
      '<p class="lbl demo-x" style="position:absolute;margin:0;left:780px;top:430px;width:400px;text-align:center;font-size:40px">X = 2</p>' +
      CARD('demo-u0', '♠', '5', false) + CARD('demo-u1', '♣', '6', false) +
      '<p class="lbl demo-bt" style="position:absolute;margin:0;left:870px;top:760px;width:300px;text-align:center">Basic</p>' +
      '<div class="sha bk demo-d0"></div><div class="sha bk demo-d1"></div>' +
      '<p class="cap demo-c0" style="font-size:66px">Man Chong discards 2 cards</p><p class="cap demo-c1" style="font-size:66px">Seat 2: discard another type, or turn over</p><p class="cap demo-c2" style="font-size:66px">Seat 2 turns over</p><p class="cap demo-c3" style="font-size:66px">and draws as many cards: 2</p></div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.h3 = q('.demo-h3').style; this.h1 = q('.demo-h1').style; this.g1 = q('.demo-g1').style; this.g3 = q('.demo-g3').style;
    this.o1 = q('.demo-o1').style; this.o2 = q('.demo-o2').style; this.x = q('.demo-x').style; this.bt = q('.demo-bt').style; this.s2 = q('.demo-s2').style; this.cov = q('.demo-cov').style;
    this.b = [1, 2].map((i) => q('.demo-b' + i).style); this.u = [0, 1].map((i) => q('.demo-u' + i).style); this.d = [0, 1].map((i) => q('.demo-d' + i).style);
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    this.lit.opacity = eo(seg(t, 0.2, 0.6));
    for (let i = 0; i < 2; i++) {
      const a = 0.5 + i * 0.4, p = eio(seg(t, a, a + 0.7));
      this.u[i].display = t < a ? 'none' : 'block';
      place(this.u[i], lerp(SLOT(i + 1), 900 + i * 150, p), lerp(611, 600, p) - Math.sin(Math.PI * p) * 70, 0.74, lerp(0, (i - 0.5) * 6, p));
      this.b[i].opacity = t < a ? 1 : 0;
    }
    this.h3.opacity = t < 1.2 ? 1 : 0; this.h1.opacity = t < 1.2 ? 0 : 1;
    this.x.opacity = eo(seg(t, 1.2, 1.6)); this.bt.opacity = eo(seg(t, 1.2, 1.6));
    this.o1.opacity = eo(seg(t, 2.6, 3.0)); this.o2.opacity = eo(seg(t, 2.6, 3.0));
    const f = seg(t, 4.0, 4.6), up = f >= 0.5, sx = Math.abs(1 - 2 * f);
    this.s2.transform = 'scaleX(' + sx + ')'; this.cov.opacity = up ? 1 : 0;
    for (let i = 0; i < 2; i++) {
      const a = 5.6 + i * 0.3, p = eio(seg(t, a, a + 0.7));
      this.d[i].display = t < a ? 'none' : 'block';
      place(this.d[i], lerp(960, 1400 + i * 110, p), lerp(590, 400, p) - Math.sin(Math.PI * p) * 60, 0.74, 0);
      this.d[i].opacity = 1 - seg(t, a + 0.7, a + 0.9);
    }
    this.g1.opacity = t < 6.6 ? 1 : 0; this.g3.opacity = t < 6.6 ? 0 : 1;
    this.o1.opacity = this.o1.opacity * (1 - seg(t, 3.9, 4.2)); this.o2.opacity = this.o2.opacity * (1 - seg(t, 3.9, 4.2));
    capWin(this.cap, W3, t);
  },
});
