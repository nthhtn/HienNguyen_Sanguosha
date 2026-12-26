// Harbor Suspicion (Gongsun Yuan, Qun): show the hand, discard one colour, take that many cards from others; lose 1 HP if 2 or more.
// Ranks, suits, seats, HP and hand sizes are made up.
const FILM = {"seats":[{"name":"Công Tôn Uyên","max":4,"hp":4,"top":200,"hpAt":[[5.6,3]],"shake":[5.6]},{"name":"Người chơi 2","max":4,"hp":4,"top":200,"hpAt":[],"shake":[]},{"name":"Người chơi 3","max":4,"hp":4,"top":520,"hpAt":[],"shake":[]}],"cards":[{"at":[224,611,0.74],"face":["♥","Sát",true],"up":false,"moves":[[2.0,2.8,950,300,0.74]],"flips":[[0.5,true]]},{"at":[336,611,0.74],"face":["♥","Đào",true],"up":false,"moves":[[2.3,3.1,950,300,0.74]],"flips":[[0.5,true]]},{"at":[448,611,0.74],"face":["♠","Sát",false],"up":false,"moves":[],"flips":[[0.5,true]]},{"at":[1284,418,0.74],"face":null,"up":false,"moves":[[3.7,4.5,224,611,0.74]],"flips":[]},{"at":[1284,738,0.74],"face":null,"up":false,"moves":[[4.2,5.0,336,611,0.74]],"flips":[]}],"labels":[{"x":950,"y":180,"text":"Chồng bỏ"}],"zones":[],"rings":[],"pops":[[570,230,5.6,"−1"]],"caps":[[0.2,"Công Tôn Uyên lật toàn bộ bài trên tay"],[1.6,"Có hai màu: bỏ hết một màu"],[3.4,"Lấy 1 lá của mỗi người trong 2 người khác"],[5.3,"Lấy 2 lá: Công Tôn Uyên mất 1 Sinh lực"]],"lit":1.0,"chips":["Hoài dị"],"capSize":56};
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * sx + ',' + s + ')'; };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const last = (list, t, start) => list.reduce((v, [at, next]) => (t >= at ? next : v), start);
kit.scene('demo', {
  init(kit) {
    let html = '<div class="ground">';
    FILM.seats.forEach((s, i) => {
      const own = i === 0;
      const top = own ? 200 : s.top;
      html += '<div class="seat demo-s' + i + '" style="left:' + (own ? 140 : 1200) + 'px;top:' + top + 'px;width:560px;height:' + (own ? 520 : 290) + 'px">' +
        '<p class="who" style="left:36px;top:26px;font-size:' + (s.name.length > 13 ? 46 : 60) + 'px">' + esc(s.name) + '</p>' +
        '<p class="lbl" style="left:36px;top:' + (own ? 112 : 108) + 'px">HP</p><div class="pips" style="left:96px;top:' + (own ? 104 : 100) + 'px">';
      for (let p = 0; p < s.max; p++) html += '<span class="pip"><i></i></span>';
      html += '</div>';
      if (own) FILM.chips.forEach((c) => { html += '<div class="chip" style="left:36px;top:190px">' + esc(c) + '</div><div class="chip lit demo-lit" style="left:36px;top:190px">' + esc(c) + '</div>'; });
      html += '</div>';
    });
    (FILM.zones || []).forEach(([x, y, w, h, label]) => { html += '<div class="zone" style="left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px"><p>' + esc(label) + '</p></div>'; });
    (FILM.labels || []).forEach((l, i) => { html += '<p class="lbl demo-l' + i + '" style="position:absolute;margin:0;left:' + (l.x - 250) + 'px;top:' + l.y + 'px;width:500px;text-align:center;font-size:' + (l.size || 28) + 'px">' + esc(l.text) + '</p>'; });
    FILM.cards.forEach((c, i) => {
      html += '<div class="sha bk demo-b' + i + '"></div>';
      if (c.face) html += '<div class="sha demo-f' + i + '"><b' + (c.face[2] ? ' class="red"' : '') + ' style="font-size:72px">' + c.face[0] + '</b><span class="name">' + esc(c.face[1]) + '</span></div>';
    });
    (FILM.rings || []).forEach((r, i) => { html += '<div class="ring demo-r' + i + '" style="left:' + (r[2] - 76) + 'px;top:' + (r[3] - 102) + 'px;width:152px;height:204px"></div>'; });
    (FILM.pops || []).forEach((p, i) => { html += '<p class="demo-p' + i + '" style="position:absolute;margin:0;left:' + p[0] + 'px;top:' + p[1] + 'px;font-size:72px;font-weight:700;color:var(--accent);white-space:nowrap">' + esc(p[3]) + '</p>'; });
    FILM.caps.forEach((c, i) => { html += '<p class="cap demo-c' + i + '" style="font-size:' + FILM.capSize + 'px">' + esc(c[1]) + '</p>'; });
    kit.stage.append(kit.h(html + '</div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.seats = FILM.seats.map((s, i) => ({ el: q('.demo-s' + i), pips: kit.stage.querySelectorAll('.demo-s' + i + ' .pip i') }));
    this.lit = [...kit.stage.querySelectorAll('.demo-lit')];
    this.labels = (FILM.labels || []).map((l, i) => q('.demo-l' + i));
    this.cards = FILM.cards.map((c, i) => ({ b: q('.demo-b' + i).style, f: c.face ? q('.demo-f' + i).style : null }));
    this.rings = (FILM.rings || []).map((r, i) => q('.demo-r' + i).style);
    this.pops = (FILM.pops || []).map((p, i) => q('.demo-p' + i).style);
    this.cap = FILM.caps.map((c, i) => q('.demo-c' + i).style);
  },
  render(t) {
    FILM.seats.forEach((s, i) => {
      const hp = last(s.hpAt || [], t, s.hp);
      this.seats[i].pips.forEach((p, n) => { p.style.opacity = n < hp ? 1 : 0; });
      let dx = 0;
      (s.shake || []).forEach((h) => { if (t > h) dx += Math.sin((t - h) * 55) * 14 * (1 - seg(t, h, h + 0.6)); });
      this.seats[i].el.style.transform = 'translateX(' + dx + 'px)';
    });
    this.lit.forEach((l) => { l.style.opacity = FILM.lit < 0 ? 1 : eo(seg(t, FILM.lit, FILM.lit + 0.4)); });
    (FILM.labels || []).forEach((l, i) => { this.labels[i].textContent = last(l.at || [], t, l.text); this.labels[i].style.opacity = eo(seg(t, l.from || 0, (l.from || 0) + 0.3)); });
    FILM.cards.forEach((c, i) => {
      let [x, y, s] = c.at, arc = 0, rot = 0;
      (c.moves || []).forEach(([a, b, nx, ny, ns]) => {
        const p = eio(seg(t, a, b));
        if (p > 0) { arc = Math.sin(Math.PI * p) * 70; x = lerp(x, nx, p); y = lerp(y, ny, p); s = lerp(s, ns === undefined ? s : ns, p); }
      });
      let up = !!c.up, sx = 1;
      (c.flips || []).forEach(([a, to]) => { const f = seg(t, a, a + 0.4); if (f >= 0.5) up = to; if (f > 0 && f < 1) sx = Math.abs(1 - 2 * f); });
      const shown = t >= (c.show || 0) && (c.hide === undefined || t < c.hide + 0.3);
      const o = shown ? (c.hide === undefined ? 1 : 1 - seg(t, c.hide, c.hide + 0.3)) : 0;
      const dim = c.dim === undefined ? 1 : 1 - 0.6 * eio(seg(t, c.dim, c.dim + 0.3));
      const st = this.cards[i];
      st.b.opacity = up && st.f ? 0 : o * dim;
      place(st.b, x, y - arc, s, rot, sx);
      if (st.f) { st.f.opacity = up ? o * dim : 0; place(st.f, x, y - arc, s, rot, sx); }
    });
    (FILM.rings || []).forEach((r, i) => { this.rings[i].opacity = t >= r[0] && t < r[1] ? 1 : 0; });
    (FILM.pops || []).forEach((p, i) => { const at = p[2]; this.pops[i].opacity = eo(seg(t, at, at + 0.2)) * (1 - eio(seg(t, at + 1.0, at + 1.4))); this.pops[i].transform = 'translateY(' + lerp(0, -40, eo(seg(t, at, at + 1.2))) + 'px)'; });
    FILM.caps.forEach((c, i) => {
      const next = i + 1 < FILM.caps.length ? FILM.caps[i + 1][0] : 1000;
      const inn = eo(seg(t, c[0], c[0] + 0.4));
      this.cap[i].opacity = inn * (1 - eio(seg(t, next - 0.3, next)));
      this.cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)';
    });
  },
});
