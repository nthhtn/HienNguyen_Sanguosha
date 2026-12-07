// Rescued (Sun Quan, Wu), vi: another Wu seat's Peach saves Sun Quan from the brink of death and heals him 2 HP instead of 1.
// Seats, HP values, the Force tag and the card are made up and listed as such in the hand-over.
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const WIN = [[0.0, 0.4, 1.4, 1.7], [1.5, 1.9, 2.9, 3.2], [3.0, 3.4, 99, 100]];
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat" style="left:140px;top:220px;width:560px;height:500px"><p class="who" style="left:36px;top:30px;font-size:64px">Tôn Quyền</p>' +
      '<p class="lbl demo-hp" style="left:36px;top:124px">Sinh lực 0/4</p>' +
      '<div class="pips" style="left:36px;top:164px"><span class="pip"><i class="demo-i1" style="opacity:0"></i></span><span class="pip"><i class="demo-i2" style="opacity:0"></i></span><span class="pip"><i style="opacity:0"></i></span><span class="pip"><i style="opacity:0"></i></span></div>' +
      '<div class="chip demo-brink" style="left:36px;top:250px;border-color:var(--red);color:var(--red)">Hấp hối</div>' +
      '<div class="chip" style="left:36px;top:340px">Cứu viện</div><div class="chip lit demo-lit" style="left:36px;top:340px">Cứu viện</div>' +
      '<p class="who demo-heal" style="left:330px;top:112px;font-size:44px;color:var(--accent)">+2</p></div>' +
      '<div class="seat" style="left:1160px;top:170px;width:640px;height:220px"><p class="who" style="left:36px;top:30px;font-size:56px">Người chơi 2</p><p class="lbl" style="left:36px;top:110px">Ngô</p></div>' +
      '<div class="ring demo-ring" style="left:1154px;top:164px;width:652px;height:232px"></div>' +
      '<div class="sha demo-peach"><b class="red" style="font-size:96px">\u2665</b><span class="red">3</span></div>' +
      '<p class="cap demo-c1" style="font-size:56px">Tôn Quyền đang hấp hối</p><p class="cap demo-c2" style="font-size:56px">Người chơi 2, người thuộc Ngô, dùng Đào</p><p class="cap demo-c3" style="font-size:56px">Cứu viện: Đào hồi 2 Sinh lực, không phải 1</p></div>'));
    const q = s => kit.stage.querySelector(s);
    this.hp = q('.demo-hp'); this.brink = q('.demo-brink').style; this.lit = q('.demo-lit').style; this.heal = q('.demo-heal').style; this.ring = q('.demo-ring').style; this.pc = q('.demo-peach').style;
    this.i1 = q('.demo-i1').style; this.i2 = q('.demo-i2').style;
    this.c = [1, 2, 3].map(i => q('.demo-c' + i).style);
  },
  render(t) {
    this.ring.opacity = eo(seg(t, 1.5, 1.8)) * (1 - eio(seg(t, 2.6, 3.0)));
    const f = eio(seg(t, 1.6, 2.6));                                      // Seat 2's Peach flies to Sun Quan
    place(this.pc, lerp(1260, 460, f), lerp(300, 560, f), lerp(0.74, 0.9, f), 0);
    this.pc.opacity = eo(seg(t, 1.5, 1.7)) * (1 - eio(seg(t, 2.6, 3.0)));
    this.lit.opacity = eo(seg(t, 3.0, 3.3));
    const healed = t >= 3.3;                                              // 0 HP to 2 HP
    this.i1.opacity = eo(seg(t, 3.3, 3.5)); this.i2.opacity = eo(seg(t, 3.4, 3.6));
    this.hp.textContent = healed ? 'Sinh lực 2/4' : 'Sinh lực 0/4';
    this.brink.opacity = 1 - eio(seg(t, 3.3, 3.6));
    this.heal.opacity = eo(seg(t, 3.5, 3.7)) * (1 - eio(seg(t, 4.8, 5.2)));
    this.heal.transform = 'translateY(' + lerp(0, -6, eo(seg(t, 3.5, 4.9))) + 'px)';
    WIN.forEach((w, i) => {
      const inn = eo(seg(t, w[0], w[1]));
      this.c[i].opacity = inn * (1 - eio(seg(t, w[2], w[3])));
      this.c[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)';
    });
  },
});
