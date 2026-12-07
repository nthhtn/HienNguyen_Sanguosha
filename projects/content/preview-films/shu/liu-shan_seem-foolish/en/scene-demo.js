// Seem Foolish (Liu Shan, Shu), en: once per game, at the start of his turn with the least HP, max HP and HP go up by one and Fierce General is kept.
// Seats and HP values are made up and listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const PIP = '<span class="pip"><i></i></span>';
const WIN = [[0.0, 0.4, 1.4, 1.7], [1.5, 1.9, 2.9, 3.2], [3.0, 3.4, 4.4, 4.7], [4.5, 4.9, 5.9, 6.2], [6.0, 6.4, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat" style="left:140px;top:170px;width:560px;height:540px"><p class="who" style="left:36px;top:30px;font-size:64px">Liu Shan</p>' +
      '<p class="lbl demo-hp" style="left:36px;top:124px">HP 2/3</p><div class="pips" style="left:36px;top:164px">' + PIP + PIP + '<span class="pip demo-p3"><i class="demo-p3i"></i></span><span class="pip demo-p4"><i style="opacity:0"></i></span></div>' +
      '<div class="chip" style="left:36px;top:250px">Seem Foolish</div><div class="chip lit demo-lit" style="left:36px;top:250px">Seem Foolish</div>' +
      '<div class="chip demo-fg" style="left:36px;top:330px">Fierce General</div><div class="chip lit demo-fgl" style="left:36px;top:330px">Fierce General</div></div>' +
      '<div class="seat" style="left:1200px;top:170px;width:560px;height:230px"><p class="who" style="left:36px;top:30px;font-size:56px">Seat 2</p>' +
      '<p class="lbl" style="left:36px;top:110px">HP 3</p><div class="pips" style="left:36px;top:150px">' + PIP + PIP + PIP + '</div></div>' +
      '<div class="seat" style="left:1200px;top:450px;width:560px;height:230px"><p class="who" style="left:36px;top:30px;font-size:56px">Seat 3</p>' +
      '<p class="lbl" style="left:36px;top:110px">HP 4</p><div class="pips" style="left:36px;top:150px">' + PIP + PIP + PIP + PIP + '</div></div>' +
      '<p class="phase demo-ph" style="left:760px;top:100px">Start Phase</p>' +
      '<p class="cap demo-c1" style="font-size:66px">Liu Shan starts the turn with the least HP</p><p class="cap demo-c2" style="font-size:66px">Seem Foolish: least HP at the Start Phase</p><p class="cap demo-c3" style="font-size:66px">Max HP +1 and HP +1</p><p class="cap demo-c4" style="font-size:66px">Liu Shan gains Fierce General for good</p><p class="cap demo-c5" style="font-size:66px">Seem Foolish works once per game</p></div>'));
    const q = s => kit.stage.querySelector(s);
    this.hp = q('.demo-hp'); this.p3 = q('.demo-p3').style; this.p3i = q('.demo-p3i').style; this.p4 = q('.demo-p4').style;
    this.lit = q('.demo-lit').style; this.fg = q('.demo-fg').style; this.fgl = q('.demo-fgl').style; this.ph = q('.demo-ph').style;
    this.c = [1, 2, 3, 4, 5].map(i => q('.demo-c' + i).style);
  },
  render(t) {
    this.ph.opacity = eo(seg(t, 0.0, 0.3));
    this.lit.opacity = eo(seg(t, 1.5, 1.9)) * (1 - eio(seg(t, 6.0, 6.4)));
    const g = eo(seg(t, 3.0, 3.5));                                   // max HP and HP go up together
    this.p4.opacity = g; this.p4.transform = 'scale(' + lerp(0.4, 1, g) + ')';
    this.p3i.opacity = g;
    this.hp.textContent = t < 3.2 ? 'HP 2/3' : 'HP 3/4';
    const k = eo(seg(t, 4.5, 4.9));                                   // Fierce General is gained and stays
    this.fg.opacity = 0; this.fgl.opacity = k;
    WIN.forEach((w, i) => {
      const inn = eo(seg(t, w[0], w[1]));
      this.c[i].opacity = inn * (1 - eio(seg(t, w[2], w[3])));
      this.c[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)';
    });
  },
});
