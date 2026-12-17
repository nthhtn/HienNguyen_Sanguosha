// God Zhuge Liang, fierce-wind (vi). Seats and HP are made up.
const T = {"whoSize":46,"capSize":52,"hand":"Bài trên tay","pile":"Chồng bài rút","discard":"Chồng bài bỏ","starsLbl":"Sao","who":"Thần Gia Cát Lượng","skill":"Cuồng phong","s2":"Người chơi 2","badge":"Lửa +1","pop":"2 sát thương lửa","caps":["Cuối lượt: bỏ một Sao","Chọn một người chơi","Sát thương lửa lên họ tăng thêm 1","Họ nhận 2 sát thương lửa thay vì 1","Cho đến đầu lượt kế tiếp của ông"]};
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
      seatBox(140, 170, 560, 300, T.who, T.whoSize, '<div class="chip" style="left:36px;top:130px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:130px">' + T.skill + '</div><p class="lbl demo-stars" style="left:36px;top:210px"></p>') +
      '<div class="seat demo-p2" style="left:1000px;top:170px;width:560px;height:300px"><p class="who" style="left:36px;top:24px;font-size:56px">' + T.s2 + '</p><div class="pips" style="left:36px;top:130px">' + [0, 1, 2, 3].map(i => '<span class="pip"><i class="zb' + i + '"></i></span>').join('') + '</div><p class="demo-badge" style="left:36px;top:210px;margin:0;font-size:36px;font-weight:700;color:var(--accent)">' + T.badge + '</p></div>' +
      '<div class="zone" style="left:760px;top:520px;width:360px;height:200px"><p>' + T.discard + '</p></div>' +
      '<div class="sha bk demo-star"></div><p class="demo-pop" style="position:absolute;margin:0;left:1130px;top:490px;width:430px;text-align:center;font-family:var(--display);font-size:48px;font-weight:700;color:var(--accent)">' + T.pop + '</p>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.stars = q('.demo-stars'); this.p2 = q('.demo-p2').style; this.badge = q('.demo-badge').style; this.star = q('.demo-star').style; this.pop = q('.demo-pop').style;
    this.hp = [q('.zb3').style, q('.zb2').style]; capInit(this, q);
  },
  render(t) {
    this.lit.opacity = eo(seg(t, 0.3, 0.7));
    this.stars.textContent = T.starsLbl + ' ' + (t < 2.3 ? 3 : 2);
    const p = eio(seg(t, 1.6, 2.4));
    this.star.opacity = t < 1.6 ? 0 : 1 - eio(seg(t, 2.4, 2.7));
    place(this.star, lerp(300, 940, p), lerp(480, 620, p) - Math.sin(Math.PI * p) * 70, 0.74, lerp(0, 8, p));
    this.badge.opacity = eo(seg(t, 3.0, 3.4));
    const h0 = 4.6;
    this.p2.transform = 'translateX(' + (t > h0 ? Math.sin((t - h0) * 55) * 14 * (1 - seg(t, h0, h0 + 0.6)) : 0) + 'px)';
    this.hp[0].opacity = t < h0 ? 1 : 0; this.hp[1].opacity = t < h0 ? 1 : 0;
    this.pop.opacity = eo(seg(t, h0, h0 + 0.2)) * (1 - eio(seg(t, h0 + 1.0, h0 + 1.4)));
    capRender(this, t);
  },
});
