// God Zhou Yu, searing-flame (vi). Seats and HP are made up.
const T = {"whoSize":52,"capSize":52,"hand":"Bài trên tay","discard":"Chồng bài bỏ","who":"Thần Chu Du","skill":"Nghiệp viêm","s2":"Người chơi 2","s3":"Người chơi 3","s4":"Người chơi 4","fire":"1 lửa","cost":"-3 Sinh lực","caps":["Giai đoạn ra bài: một lần mỗi ván","Chia tối đa 3 điểm sát thương lửa","Mỗi điểm là 1 sát thương lửa","Dồn 2 điểm vào một người phải trả giá","Bỏ mỗi chất một lá, mất 3 Sinh lực"]};
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const PIP0 = '<span class="pip"><i style="opacity:0"></i></span>';
const SLOT = n => 224 + 112 * n;
const CAPW = [[0.1, 0.5, 1.4, 1.7], [1.5, 1.9, 2.9, 3.2], [3.0, 3.4, 4.9, 5.2], [5.0, 5.4, 6.4, 6.7], [6.5, 6.9, 99, 99]];
const caps = () => T.caps.map((c, i) => '<p class="cap demo-c' + i + '" style="opacity:0;font-size:' + T.capSize + 'px">' + c + '</p>').join('');
const capRender = (self, t) => CAPW.forEach((w, i) => { const a = eo(seg(t, w[0], w[1])); self.c[i].opacity = a * (1 - eio(seg(t, w[2], w[3]))); self.c[i].transform = 'translateY(' + lerp(18, 0, a) + 'px)'; });
const capInit = (self, q) => { self.c = [0, 1, 2, 3, 4].map(i => q('.demo-c' + i).style); };

const PIPS = (n, cls) => '<div class="pips" style="left:36px;top:150px">' + [0, 1, 2, 3].map(i => '<span class="pip"><i class="' + cls + i + '" style="opacity:' + (i < n ? 1 : 0) + '"></i></span>').join('') + '</div>';
const seatBox = (left, top, w, h, name, size, extra) => '<div class="seat" style="left:' + left + 'px;top:' + top + 'px;width:' + w + 'px;height:' + h + 'px"><p class="who" style="left:36px;top:24px;font-size:' + size + 'px">' + name + '</p>' + extra + '</div>';
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' +
      seatBox(140, 170, 560, 300, T.who, T.whoSize, PIPS(4, 'za') + '<div class="chip" style="left:36px;top:230px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:230px">' + T.skill + '</div>') +
      '<div class="seat demo-p2" style="left:820px;top:170px;width:290px;height:220px"><p class="who" style="left:30px;top:24px;font-size:40px">' + T.s2 + '</p>' + PIPS(3, 'zb').replace('left:36px', 'left:30px') + '<p class="demo-f2" style="left:30px;top:100px;color:var(--accent);font-size:30px;margin:0;font-weight:700">' + T.fire + '</p></div>' +
      '<div class="seat demo-p3" style="left:1130px;top:170px;width:290px;height:220px"><p class="who" style="left:30px;top:24px;font-size:40px">' + T.s3 + '</p>' + PIPS(3, 'zc').replace('left:36px', 'left:30px') + '<p class="demo-f3" style="left:30px;top:100px;color:var(--accent);font-size:30px;margin:0;font-weight:700">' + T.fire + '</p></div>' +
      '<div class="seat demo-p4" style="left:1440px;top:170px;width:290px;height:220px"><p class="who" style="left:30px;top:24px;font-size:40px">' + T.s4 + '</p>' + PIPS(3, 'zd').replace('left:36px', 'left:30px') + '<p class="demo-f4" style="left:30px;top:100px;color:var(--accent);font-size:30px;margin:0;font-weight:700">' + T.fire + '</p></div>' +
      '<div class="chip demo-s0" style="left:160px;top:500px">\u2660</div><div class="chip demo-s1" style="left:260px;top:500px"><b style="color:#C9483F">\u2665</b></div><div class="chip demo-s2" style="left:360px;top:500px">\u2663</div><div class="chip demo-s3" style="left:460px;top:500px"><b style="color:#C9483F">\u2666</b></div>' +
      '<p class="demo-cost" style="position:absolute;margin:0;left:560px;top:500px;font-size:36px;font-weight:700;color:var(--accent)">' + T.cost + '</p>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.f = [q('.demo-f2').style, q('.demo-f3').style, q('.demo-f4').style];
    this.p = [q('.demo-p2').style, q('.demo-p3').style, q('.demo-p4').style]; this.hp = [q('.zb2').style, q('.zc2').style, q('.zd2').style];
    this.s = [0, 1, 2, 3].map(i => q('.demo-s' + i).style); this.cost = q('.demo-cost').style; this.za = [q('.za3').style, q('.za2').style, q('.za1').style]; capInit(this, q);
  },
  render(t) {
    this.lit.opacity = eo(seg(t, 0.4, 0.8));
    this.f.forEach((s, i) => { s.opacity = eo(seg(t, 1.5 + i * 0.25, 1.9 + i * 0.25)) * (1 - eio(seg(t, 3.6, 3.9))); });
    this.p.forEach((s, i) => { const h0 = 3.6 + i * 0.15; s.transform = 'translateX(' + (t > h0 ? Math.sin((t - h0) * 55) * 12 * (1 - seg(t, h0, h0 + 0.6)) : 0) + 'px)'; });
    this.hp.forEach((s, i) => { s.opacity = t < 3.6 + i * 0.15 ? 1 : 0; });
    this.s.forEach((s, i) => { s.opacity = eo(seg(t, 5.3 + i * 0.15, 5.6 + i * 0.15)); });
    this.cost.opacity = eo(seg(t, 6.0, 6.4));
    const c = seg(t, 6.2, 6.6);
    this.za[0].opacity = c > 0 ? 0 : 1; this.za[1].opacity = c > 0.4 ? 0 : 1; this.za[2].opacity = c > 0.7 ? 0 : 1;
    capRender(this, t);
  },
});
