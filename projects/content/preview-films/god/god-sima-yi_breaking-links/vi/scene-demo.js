// God Sima Yi, breaking-links (vi). Seats and HP are made up.
const T = {"whoSize":46,"capSize":52,"sha":"Sát","hand":"Bài trên tay","discard":"Chồng bài bỏ","tok":"Dấu Nhẫn","who":"Thần Tư Mã Ý","skill":"Liên phá","s2":"Người chơi 2","dead":"Chết","cur":"Lượt: Tư Mã Ý","extra":"Thêm một lượt sau lượt này","caps":["Thần Tư Mã Ý giết Người chơi 2","Người chơi 2 rời khỏi ván","Liên phá: ông có thể chơi thêm một lượt","Lượt đó đến ngay sau lượt hiện tại","Mỗi lần giết đều có thể được một lượt"]};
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
      seatBox(140, 170, 560, 300, T.who, T.whoSize, '<div class="chip lit" style="left:36px;top:120px">' + T.skill + '</div><p class="demo-turn" style="left:36px;top:200px;margin:0;font-size:34px;font-weight:700;color:var(--accent)"></p>') +
      '<div class="seat demo-v" style="left:1000px;top:170px;width:560px;height:300px"><p class="who" style="left:36px;top:24px;font-size:56px">' + T.s2 + '</p><div class="pips" style="left:36px;top:130px"><span class="pip"><i class="vp"></i></span></div><p class="demo-dead" style="left:36px;top:200px;margin:0;font-size:40px;font-weight:700;color:var(--accent)">' + T.dead + '</p></div>' +
      '<div class="sha demo-hit"><b style="font-size:48px">' + T.sha + '</b><span>\u2660 7</span></div>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.turn = q('.demo-turn'); this.v = q('.demo-v').style; this.dead = q('.demo-dead').style; this.hit = q('.demo-hit').style; this.vp = q('.vp').style; capInit(this, q);
  },
  render(t) {
    this.turn.textContent = t < 4.6 ? T.cur : T.extra;
    const a = eio(seg(t, 0.4, 1.3)); this.hit.opacity = t < 0.4 ? 0 : 1 - eio(seg(t, 1.4, 1.7));
    place(this.hit, lerp(640, 1150, a), 330, 0.74, 0);
    const h0 = 1.4; this.v.transform = 'translateX(' + (t > h0 ? Math.sin((t - h0) * 55) * 14 * (1 - seg(t, h0, h0 + 0.6)) : 0) + 'px)';
    this.vp.opacity = t < h0 ? 1 : 0;
    const d = eo(seg(t, 2.4, 2.8)); this.dead.opacity = d; this.v.opacity = 1 - 0.45 * d;
    capRender(this, t);
  },
});
