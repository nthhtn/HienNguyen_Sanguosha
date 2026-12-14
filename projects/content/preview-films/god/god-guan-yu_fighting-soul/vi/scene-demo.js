// God Guan Yu, fighting-soul (vi). Seats and HP are made up.
const T = {"whoSize":46,"capSize":52,"sha":"Sát","who":"Thần Quan Vũ","skill":"Võ hồn","s2":"Người chơi 2","token":"Dấu Ác mộng 1","dead":"Chết","gone":"Chết","judgment":"Phán xét","caps":["Người chơi 2 gây sát thương cho Thần Quan Vũ","Người chơi 2 nhận một dấu Ác mộng","Về sau, Thần Quan Vũ chết","Người nhiều dấu Ác mộng nhất phán xét","Không phải Đào hay Đào Viên: người đó chết"]};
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
    const pips = (n, cls) => '<div class="pips" style="left:36px;top:110px">' + [0, 1, 2, 3].map(i => '<span class="pip"><i class="' + cls + i + '" style="opacity:' + (i < n ? 1 : 0) + '"></i></span>').join('') + '</div>';
    kit.stage.append(kit.h('<div class="ground">' +
      '<div class="seat demo-me" style="left:140px;top:170px;width:560px;height:300px"><p class="who" style="left:36px;top:24px;font-size:' + T.whoSize + 'px">' + T.who + '</p>' + pips(3, 'ga') + '<div class="chip lit" style="left:36px;top:200px">' + T.skill + '</div><p class="demo-dead" style="left:360px;top:200px;margin:0;font-size:40px;font-weight:700;color:var(--accent)">' + T.dead + '</p></div>' +
      '<div class="seat demo-s2" style="left:1000px;top:170px;width:560px;height:300px"><p class="who" style="left:36px;top:24px;font-size:56px">' + T.s2 + '</p>' + pips(3, 'gb') + '<p class="demo-tok" style="left:36px;top:200px;margin:0;font-size:36px;font-weight:700;color:var(--accent)">' + T.token + '</p><p class="demo-gone" style="left:330px;top:200px;margin:0;font-size:40px;font-weight:700;color:var(--accent)">' + T.gone + '</p></div>' +
      '<div class="sha demo-hit"><b style="font-size:48px">' + T.sha + '</b><span>\u2660 7</span></div>' +
      '<div class="sha bk demo-j"></div><div class="sha demo-jf"><b style="font-size:96px">\u2660</b><span>7</span></div><p class="lbl demo-jl" style="position:absolute;margin:0;left:1130px;top:520px;width:300px;text-align:center">' + T.judgment + '</p>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.me = q('.demo-me').style; this.s2 = q('.demo-s2').style; this.hit = q('.demo-hit').style; this.tok = q('.demo-tok').style; this.dead = q('.demo-dead').style; this.gone = q('.demo-gone').style;
    this.j = q('.demo-j').style; this.jf = q('.demo-jf').style; this.jl = q('.demo-jl').style; this.ga = q('.ga2').style; this.gb = q('.gb2').style; capInit(this, q);
  },
  render(t) {
    const a = eio(seg(t, 0.3, 1.0));
    this.hit.opacity = t < 0.3 ? 0 : 1 - eio(seg(t, 1.1, 1.4));
    place(this.hit, lerp(1250, 640, a), lerp(330, 330, a) - Math.sin(Math.PI * a) * 60, lerp(0.74, 0.9, a), 0);
    const h0 = 1.1;
    this.me.transform = 'translateX(' + (t > h0 ? Math.sin((t - h0) * 55) * 14 * (1 - seg(t, h0, h0 + 0.6)) : 0) + 'px)';
    this.ga.opacity = t < h0 ? 1 : 0;
    this.tok.opacity = eo(seg(t, 1.8, 2.2));
    const d = eo(seg(t, 3.4, 3.8));
    this.dead.opacity = d; this.me.opacity = 1 - 0.45 * d;
    const f = seg(t, 4.4, 4.9), up = f >= 0.5, sx = Math.abs(1 - 2 * f);
    this.jl.opacity = eo(seg(t, 4.2, 4.5));
    this.j.opacity = t < 4.2 ? 0 : up ? 0 : 1; this.jf.opacity = up ? 1 : 0;
    place(this.j, 1280, 700, 0.9, 0, sx); place(this.jf, 1280, 700, 0.9, 0, sx);
    const g = eo(seg(t, 5.8, 6.2));
    this.gone.opacity = g; this.s2.opacity = 1 - 0.45 * g;
    capRender(this, t);
  },
});
