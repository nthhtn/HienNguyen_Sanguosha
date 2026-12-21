// Seize Weapon (Pan Zhang and Ma Zhong, Wu): damaged by a Sha, they discard 1 card and take the attacker's Weapon.
// Seats, cards, HP and ranges are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const W9 = [[0.2, 0.6, 2.0, 2.3], [2.3, 2.7, 3.9, 4.2], [4.2, 4.6, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat demo-pz" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:44px">Pan Zhang and Ma Zhong</p>' +
      '<p class="lbl" style="left:36px;top:124px">HP</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Seize Weapon</div><div class="chip lit demo-lit" style="left:36px;top:236px">Seize Weapon</div>' +
'<p class="lbl demo-h2" style="left:36px;top:306px">Hand 2</p><p class="lbl demo-h3" style="left:36px;top:306px">Hand 3</p>' +
      '<div class="cback demo-b0" style="left:36px;top:346px"></div><div class="cback demo-b1" style="left:148px;top:346px"></div></div>' +
      '<div class="seat demo-s2" style="left:1200px;top:150px;width:560px;height:260px"><p class="who" style="left:36px;top:30px;font-size:64px">Seat 2</p><p class="lbl demo-wl" style="left:36px;top:150px;font-size:30px">Weapon: Crossbow</p></div>' +
      '<div class="sha bk demo-sha"></div><div class="sha bk demo-dc"></div>' + CARD('demo-wp', '♣', 'A', false) +
      '<p class="demo-pop" style="position:absolute;margin:0;left:360px;top:130px;font-size:72px;font-weight:700;color:var(--accent)">-1</p>' +
      '<p class="cap demo-c0" style="font-size:62px">Seat 2 damages them with a Sha</p>' + '<p class="cap demo-c1" style="font-size:62px">Seize Weapon: discard 1 card</p>' + '<p class="cap demo-c2" style="font-size:62px">and take the attacker’s Weapon</p>' + '</div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.pz = q('.demo-pz').style; this.lit = q('.demo-lit').style; this.pop = q('.demo-pop').style; this.pip = kit.stage.querySelectorAll('.demo-pz .pip i')[3].style;
    this.sha = q('.demo-sha').style; this.dc = q('.demo-dc').style; this.wp = q('.demo-wp').style; this.wl = q('.demo-wl').style; this.b1 = q('.demo-b1').style;
    this.h2 = q('.demo-h2').style; this.h3 = q('.demo-h3').style;
    this.cap = [...kit.stage.querySelectorAll('.cap')].map((e) => e.style);
  },
  render(t) {
    const p0 = eio(seg(t, 0.2, 0.8));
    place(this.sha, lerp(1480, 420, p0), lerp(280, 330, p0), 0.74, lerp(0, -8, p0)); this.sha.display = t > 1.1 ? 'none' : 'block';
    const hit = 0.8;
    this.pz.transform = 'translateX(' + (t > hit ? Math.sin((t - hit) * 55) * 14 * (1 - seg(t, hit, hit + 0.6)) : 0) + 'px)';
    this.pip.opacity = t < hit ? 1 : 0;
    this.pop.opacity = eo(seg(t, hit, hit + 0.2)) * (1 - eio(seg(t, hit + 0.9, hit + 1.3)));
    this.pop.transform = 'translateY(' + lerp(0, -50, eo(seg(t, hit, hit + 1.2))) + 'px)';
    this.lit.opacity = eo(seg(t, 2.3, 2.7));
    // 2.6: they discard 1 card
    const d = eio(seg(t, 2.8, 3.5));
    this.dc.display = t < 2.8 ? 'none' : 'block'; this.b1.opacity = t < 2.8 ? 1 : 0;
    place(this.dc, lerp(336, 900, d), lerp(611, 640, d) - Math.sin(Math.PI * d) * 60, 0.74, lerp(0, 5, d));
    this.dc.opacity = 1 - seg(t, 3.7, 4.0);
    // 4.4: the Weapon leaves Seat 2's equipment for their hand
    const w = eio(seg(t, 4.6, 5.5));
    this.wp.display = t < 4.6 ? 'none' : 'block'; this.wl.opacity = t < 4.6 ? 1 : 0;
    place(this.wp, lerp(1480, 336, w), lerp(330, 611, w) - Math.sin(Math.PI * w) * 70, 0.74, lerp(0, -4, w));
    this.h2.opacity = t < 5.5 ? 1 : 0; this.h3.opacity = t < 5.5 ? 0 : 1;
    capWin(this.cap, W9, t);
  },
});
