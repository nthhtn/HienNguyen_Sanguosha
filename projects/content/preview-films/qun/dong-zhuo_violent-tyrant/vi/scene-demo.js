// Violent Tyrant (Dong Zhuo, Qun), vi: another seat deals damage, may let Dong Zhuo flip a Judgment, and a spade heals him 1 HP.
// Seats, HP values and the card are made up and listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const CARD = (cls, glyph, rank) => '<div class="sha ' + cls + '"><b style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const WIN = [[0.0, 0.4, 1.4, 1.7], [1.5, 1.9, 2.9, 3.2], [3.0, 3.4, 4.4, 4.7], [4.5, 4.9, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat" style="left:140px;top:220px;width:560px;height:500px"><p class="who" style="left:36px;top:30px;font-size:64px">Đổng Trác</p>' +
      '<p class="lbl demo-hp" style="left:36px;top:124px">Sinh lực 6/8</p>' +
      '<div class="chip" style="left:36px;top:200px">Bạo ngược</div><div class="chip lit demo-lit" style="left:36px;top:200px">Bạo ngược</div>' +
      '<p class="who demo-heal" style="left:270px;top:112px;font-size:44px;color:var(--accent)">+1</p></div>' +
      '<div class="seat" style="left:1200px;top:170px;width:560px;height:230px"><p class="who" style="left:36px;top:30px;font-size:56px">Người chơi 2</p></div>' +
      '<div class="seat demo-s3" style="left:1200px;top:450px;width:560px;height:230px"><p class="who" style="left:36px;top:30px;font-size:56px">Người chơi 3</p>' +
      '<p class="lbl demo-hp3" style="left:36px;top:110px">Sinh lực 3</p><div class="pips" style="left:36px;top:150px">' + PIP + PIP + '<span class="pip"><i class="demo-p3i"></i></span></div>' +
      '<p class="who demo-dmg" style="left:440px;top:90px;font-size:64px;color:var(--accent)">-1</p></div>' +
      '<div class="ring demo-ring" style="left:1194px;top:164px;width:572px;height:242px"></div>' +
      '<div class="sha bk demo-jb"></div>' + CARD('demo-jf', '\u2660', '5') +
      '<p class="cap demo-c1" style="font-size:56px">Người chơi 2 gây sát thương cho Người chơi 3</p><p class="cap demo-c2" style="font-size:56px">Người chơi 2 có thể cho Đổng Trác phán xét</p><p class="cap demo-c3" style="font-size:56px">Đổng Trác lật một lá phán xét</p><p class="cap demo-c4" style="font-size:56px">Lá bích: Đổng Trác hồi 1 Sinh lực</p></div>'));
    const q = s => kit.stage.querySelector(s);
    this.hp = q('.demo-hp'); this.hp3 = q('.demo-hp3'); this.lit = q('.demo-lit').style; this.heal = q('.demo-heal').style; this.s3 = q('.demo-s3').style;
    this.p3i = q('.demo-p3i').style; this.dmg = q('.demo-dmg').style; this.ring = q('.demo-ring').style; this.jb = q('.demo-jb').style; this.jf = q('.demo-jf').style;
    this.c = [1, 2, 3, 4].map(i => q('.demo-c' + i).style);
  },
  render(t) {
    const hit = 0.3;                                                       // Seat 3 takes 1 damage
    this.s3.transform = 'translateX(' + (t > hit ? Math.sin((t - hit) * 55) * 14 * (1 - seg(t, hit, hit + 0.6)) : 0) + 'px)';
    this.p3i.opacity = t < hit ? 1 : 0;
    this.hp3.textContent = t < hit ? 'Sinh lực 3' : 'Sinh lực 2';
    this.dmg.opacity = eo(seg(t, hit, hit + 0.2)) * (1 - eio(seg(t, hit + 0.9, hit + 1.3)));
    this.dmg.transform = 'translateY(' + lerp(0, -50, eo(seg(t, hit, hit + 1.2))) + 'px)';
    this.ring.opacity = eo(seg(t, 1.5, 1.9));
    this.lit.opacity = eo(seg(t, 1.5, 1.9));
    const f = seg(t, 3.2, 3.7), sx = Math.abs(1 - 2 * f);                  // Dong Zhuo's Judgment flips over
    this.jb.opacity = t < 3.2 ? 0 : (f < 0.5 ? 1 : 0); this.jf.opacity = f < 0.5 ? 0 : 1;
    place(this.jb, 590, 420, 0.9, 0, sx); place(this.jf, 590, 420, 0.9, 0, sx);
    this.hp.textContent = t < 4.7 ? 'Sinh lực 6/8' : 'Sinh lực 7/8';     // a spade heals 1 HP
    this.heal.opacity = eo(seg(t, 4.7, 4.9)) * (1 - eio(seg(t, 5.8, 6.2)));
    this.heal.transform = 'translateY(' + lerp(0, -6, eo(seg(t, 4.7, 5.9))) + 'px)';
    WIN.forEach((w, i) => {
      const inn = eo(seg(t, w[0], w[1]));
      this.c[i].opacity = inn * (1 - eio(seg(t, w[2], w[3])));
      this.c[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)';
    });
  },
});
