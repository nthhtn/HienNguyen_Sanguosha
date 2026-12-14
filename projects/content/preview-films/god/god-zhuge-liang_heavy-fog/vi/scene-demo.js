// God Zhuge Liang, heavy-fog (vi). Seats and HP are made up.
const T = {"whoSize":46,"capSize":52,"hand":"Bài trên tay","pile":"Chồng bài rút","discard":"Chồng bài bỏ","starsLbl":"Sao","who":"Thần Gia Cát Lượng","skill":"Đại vụ","s2":"Người chơi 2","s3":"Người chơi 3","fogLbl":"Sương mù","fire":"1 lửa","bolt":"1 sét","caps":["Cuối lượt: một Sao cho mỗi người chơi","Chọn Người chơi 2 và Người chơi 3","Họ được sương mù bao phủ","Sát thương lửa không có hiệu lực","Chỉ sát thương sét vẫn làm đau"]};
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
    const seat = (left, name, cls) => '<div class="seat ' + cls + '" style="left:' + left + 'px;top:170px;width:360px;height:260px"><p class="who" style="left:30px;top:24px;font-size:44px">' + name + '</p><div class="pips" style="left:30px;top:110px">' + [0, 1, 2].map(i => '<span class="pip"><i class="' + cls + 'h' + i + '"></i></span>').join('') + '</div><p class="' + cls + 'f" style="left:30px;top:180px;margin:0;font-size:32px;font-weight:700;color:var(--accent)">' + T.fogLbl + '</p></div>';
    kit.stage.append(kit.h('<div class="ground">' +
      seatBox(140, 170, 560, 300, T.who, T.whoSize, '<div class="chip" style="left:36px;top:130px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:130px">' + T.skill + '</div><p class="lbl demo-stars" style="left:36px;top:210px"></p>') +
      seat(900, T.s2, 'fa') + seat(1290, T.s3, 'fb') +
      '<div class="sha bk demo-st0"></div><div class="sha bk demo-st1"></div>' +
      '<p class="demo-fire" style="position:absolute;margin:0;left:900px;top:480px;width:360px;text-align:center;font-size:44px;font-weight:700;color:var(--accent)">' + T.fire + '</p>' +
      '<p class="demo-xx" style="position:absolute;margin:0;left:900px;top:430px;width:360px;text-align:center;font-size:96px;font-weight:700;color:var(--accent)">\u2715</p>' +
      '<p class="demo-bolt" style="position:absolute;margin:0;left:1290px;top:480px;width:360px;text-align:center;font-size:44px;font-weight:700;color:var(--accent)">' + T.bolt + '</p>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.lit = q('.demo-lit').style; this.stars = q('.demo-stars'); this.st = [q('.demo-st0').style, q('.demo-st1').style];
    this.fa = q('.faf').style; this.fb = q('.fbf').style; this.fire = q('.demo-fire').style; this.xx = q('.demo-xx').style; this.bolt = q('.demo-bolt').style;
    this.hb = q('.fbh2').style; this.pb = q('.fb'); capInit(this, q);
  },
  render(t) {
    this.lit.opacity = eo(seg(t, 0.3, 0.7));
    this.stars.textContent = T.starsLbl + ' ' + (t < 2.4 ? 3 : t < 2.6 ? 2 : 1);
    [0, 1].forEach(i => { const a = 1.5 + i * 0.3, p = eio(seg(t, a, a + 0.8)); this.st[i].opacity = t < a ? 0 : 1 - eio(seg(t, a + 0.8, a + 1.0)); place(this.st[i], lerp(300, 1080 + i * 390, p), lerp(480, 560, p) - Math.sin(Math.PI * p) * 70, 0.74, 0); });
    this.fa.opacity = eo(seg(t, 3.0, 3.4)); this.fb.opacity = eo(seg(t, 3.2, 3.6));
    this.fire.opacity = eo(seg(t, 4.2, 4.5)) * (1 - eio(seg(t, 5.2, 5.5)));
    this.xx.opacity = eo(seg(t, 4.6, 4.9)) * (1 - eio(seg(t, 5.2, 5.5)));
    const b0 = 5.8;
    this.bolt.opacity = eo(seg(t, b0, b0 + 0.3));
    this.hb.opacity = t < b0 + 0.3 ? 1 : 0;
    this.pb.style.transform = 'translateX(' + (t > b0 ? Math.sin((t - b0) * 55) * 14 * (1 - seg(t, b0, b0 + 0.6)) : 0) + 'px)';
    capRender(this, t);
  },
});
