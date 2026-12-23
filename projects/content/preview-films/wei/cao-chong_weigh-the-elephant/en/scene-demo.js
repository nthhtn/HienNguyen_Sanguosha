// Weigh the Elephant (Cao Chong, Wei): damaged, he reveals 4, picks cards one at a time with ranks summing under 13, discards the rest.
// Ranks, seats and HP are made up (see the hand-over).
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const capWin = (cap, wins, t) => wins.forEach((w, i) => { const inn = eo(seg(t, w[0], w[1])); cap[i].opacity = inn * (1 - eio(seg(t, w[2], w[3]))); cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)'; });
const WINS = [[0.2, 0.6, 1.3, 1.6], [1.6, 2.0, 2.8, 3.1], [3.1, 3.5, 4.3, 4.6], [4.6, 5.0, 5.8, 6.1], [6.1, 6.5, 99, 100]];

const ROW = [870, 1050, 1230, 1410];
const SLOT = (n) => 224 + 112 * n;
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat demo-cao" style="left:140px;top:200px;width:560px;height:520px"><p class="who" style="left:36px;top:30px;font-size:64px">Cao Chong</p>' +
      '<p class="lbl" style="left:36px;top:124px">HP</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + '</div>' +
      '<div class="chip" style="left:36px;top:236px">Weigh the Elephant</div><div class="chip lit demo-lit" style="left:36px;top:236px">Weigh the Elephant</div>' +
      '<p class="lbl demo-h1" style="left:36px;top:306px">Hand 1</p><p class="lbl demo-h4" style="left:36px;top:306px">Hand 4</p><div class="cback" style="left:36px;top:346px"></div></div>' +
      '<div class="seat demo-s2" style="left:1200px;top:200px;width:560px;height:260px"><p class="who" style="left:36px;top:30px;font-size:64px">Seat 2</p>' +
      '<p class="lbl" style="left:36px;top:124px">HP</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + PIP + PIP + '</div></div>' +
      '<p class="lbl demo-sum" style="position:absolute;margin:0;left:760px;top:420px;width:400px;text-align:center;font-size:40px">Sum 0 / Below 13</p>' +
      '<p class="lbl" style="position:absolute;margin:0;left:1500px;top:520px;width:300px;text-align:center">Discard Pile</p>' +
      '<div class="sha bk demo-sh"></div><div class="sha bk demo-d0"></div><div class="sha bk demo-d1"></div><div class="sha bk demo-d2"></div><div class="sha bk demo-d3"></div>' +
      CARD('demo-f0', '♠', '4', false) + CARD('demo-f1', '♥', '6', true) + CARD('demo-f2', '♣', '2', false) + CARD('demo-f3', '♦', 'J', true) +
      '<div class="ring demo-r0" style="left:850px;top:620px;width:170px;height:222px"></div>' +
      '<p class="demo-pop" style="position:absolute;margin:0;left:360px;top:130px;font-size:72px;font-weight:700;color:var(--accent)">-1</p>' +
      '<p class="cap demo-c0" style="font-size:66px">Cao Chong is damaged</p><p class="cap demo-c1" style="font-size:66px">Weigh the Elephant: reveal the top 4 cards</p><p class="cap demo-c2" style="font-size:66px">Choose cards whose ranks sum to less than 13</p><p class="cap demo-c3" style="font-size:66px">Picked one at a time: 4 + 6 + 2 = 12</p><p class="cap demo-c4" style="font-size:66px">Keeps the chosen cards, discards the rest</p></div>'));
    const q = (s) => kit.stage.querySelector(s);
    const all = (s) => [...kit.stage.querySelectorAll(s)];
    this.cao = q('.demo-cao').style; this.lit = q('.demo-lit').style; this.h1 = q('.demo-h1').style; this.h4 = q('.demo-h4').style;
    this.pip = kit.stage.querySelectorAll('.demo-cao .pip i')[2].style; this.sum = q('.demo-sum'); this.pop = q('.demo-pop').style;
    this.sh = q('.demo-sh').style; this.d = [0, 1, 2, 3].map((i) => q('.demo-d' + i).style); this.f = [0, 1, 2, 3].map((i) => q('.demo-f' + i).style);
    this.rings = [0, 1, 2].map((i) => { const e = q('.demo-r0').cloneNode(); e.classList.add('demo-rr'); q('.ground').append(e); return e.style; });
    q('.demo-r0').style.display = 'none';
    this.cap = all('.cap').map((e) => e.style);
  },
  render(t) {
    // 0.0-1.5 a Sha flies from Seat 2 and hits Cao Chong
    const p0 = eio(seg(t, 0.0, 0.6));
    place(this.sh, lerp(1480, 420, p0), lerp(330, 330, p0), 0.74, lerp(0, -8, p0));
    this.sh.opacity = t < 0.6 ? 1 : 1 - seg(t, 0.6, 0.8);
    this.sh.display = t > 0.9 ? 'none' : 'block';
    const hit = 0.6;
    this.cao.transform = 'translateX(' + (t > hit ? Math.sin((t - hit) * 55) * 14 * (1 - seg(t, hit, hit + 0.6)) : 0) + 'px)';
    this.pip.opacity = t < hit ? 1 : 0;
    this.pop.opacity = eo(seg(t, hit, hit + 0.2)) * (1 - eio(seg(t, hit + 0.9, hit + 1.3)));
    this.pop.transform = 'translateY(' + lerp(0, -50, eo(seg(t, hit, hit + 1.2))) + 'px)';
    this.lit.opacity = eo(seg(t, 1.6, 2.0));
    // 3.1-: four cards leave the draw pile face down, flip face up in the row
    const ranks = [4, 6, 2, 11];
    for (let i = 0; i < 4; i++) {
      const a = 2.0 + i * 0.25, b = a + 0.7;
      const p = eio(seg(t, a, b)), fl = seg(t, b - 0.1, b + 0.4), up = fl >= 0.5, sx = Math.abs(1 - 2 * fl);
      let x = lerp(960, ROW[i], p), y = lerp(590, 640, p) - Math.sin(Math.PI * p) * 60, s = lerp(0.74, 1, p);
      // pick: 4, 6, 2 fly to the hand at 6.1; the Jack goes to the discard pile
      const pk = eio(seg(t, 6.1 + i * 0.15, 6.8 + i * 0.15));
      if (i < 3) { x = lerp(x, SLOT(i + 1), pk); y = lerp(y, 611, pk) - Math.sin(Math.PI * pk) * 60 * (pk > 0 ? 1 : 0); s = lerp(s, 0.74, pk); }
      else { x = lerp(x, 1650, pk); y = lerp(y, 640, pk); }
      const dim = i === 3 ? 1 - 0.6 * eio(seg(t, 5.2, 5.5)) : 1;
      this.d[i].display = t < a ? 'none' : 'block'; this.f[i].display = t < a ? 'none' : 'block';
      this.d[i].opacity = up ? 0 : 1; this.f[i].opacity = (up ? 1 : 0) * dim;
      place(this.d[i], x, y, s, 0, sx); place(this.f[i], x, y, s, 0, sx);
    }
    // 4.6-: picks one at a time, ring on each, sum counts
    const picks = [4.8, 5.2, 5.6];
    this.rings.forEach((r, i) => { r.left = (ROW[i] - 85) + 'px'; r.top = '549px'; r.width = '170px'; r.height = '222px'; r.opacity = (t >= picks[i] && t < 6.1 + i * 0.15 ? 1 : 0); r.display = t >= 4.6 ? 'block' : 'none'; });
    const total = t >= picks[2] ? 12 : t >= picks[1] ? 10 : t >= picks[0] ? 4 : 0;
    this.sum.textContent = 'Sum ' + total + ' / Below 13';
    this.h1.opacity = t < 6.9 ? 1 : 0; this.h4.opacity = t < 6.9 ? 0 : 1;
    capWin(this.cap, WINS, t);
  },
});
