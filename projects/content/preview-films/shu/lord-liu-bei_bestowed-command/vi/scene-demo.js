// Bestowed Command (Lord Liu Bei, Shu): the Five Tigers Banner strengthens Zhang Fei's Berserk, so a black Sha ignores Black Shield.
// The seats, Zhang Fei as the example, the Sha (♠ 7), Black Shield (♣ 2), HP and no Shan are made up.
const FILM = {"seats":[{"name":"Quân chủ Lưu Bị","box":[140,170,560,240]},{"name":"Trương Phi","box":[140,440,560,320]},{"name":"Người chơi 2","box":[1200,240,560,440],"hp":4,"hpAt":[[5.3,3]],"shake":5.3}],"trays":[[1284,582]],"labels":[{"x":176,"y":272,"text":"Thục"},{"x":176,"y":542,"text":"Thục"},{"x":1236,"y":466,"text":"Trang bị"}],"chips":[{"text":"Thụ việt","x":176,"y":322,"lit":0},{"text":"Bào hao","x":176,"y":594,"lit":0},{"text":"Ngũ hổ tướng đại kỳ","x":176,"y":672,"lit":0,"from":3.3,"slide":[0,-350]}],"cards":[{"at":[1284,582,0.74],"up":true,"face":["Nhân\nVương\nThuẫn","♣ 2"],"dim":3.9},{"at":[616,560,0.74],"up":true,"face":["Sát","♠ 7"],"moves":[[0.4,1.1,1080,582,1],[4.6,5.3,1560,576,0.9,30]]}],"rings":[[1.8,3.4,1284,582]],"pops":[[1650,350,5.3,"−1"]],"caps":[[0.2,"Trương Phi dùng Sát đen lên Người chơi 2"],[1.7,"Nhân Vương Thuẫn sẽ chặn Sát này"],[3.2,"Ngũ hổ tướng đại kỳ: Bào hao bỏ qua giáp"],[5,"Không có Thiểm: Người chơi 2 chịu 1 sát thương"]],"whoSize":52,"capSize":56,"cardSize":24,"hpLabel":"Sinh lực","pipsAt":186};
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) scale(' + s * sx + ',' + s + ')'; };
const last = (list, t, start) => (list || []).reduce((v, [at, next]) => (t >= at ? next : v), start);
const box = (l, t, extra) => 'style="position:absolute;margin:0;left:' + l + 'px;top:' + t + 'px;' + (extra || '') + '"';
kit.scene('demo', {
  init(kit) {
    let h = '<div class="ground">';
    FILM.seats.forEach((s, i) => {
      h += '<div class="seat demo-s' + i + '" style="left:' + s.box[0] + 'px;top:' + s.box[1] + 'px;width:' + s.box[2] + 'px;height:' + s.box[3] + 'px"><p class="who" style="left:36px;top:28px;font-size:' + FILM.whoSize + 'px">' + s.name + '</p>';
      if (s.hp) h += '<p class="lbl" style="left:36px;top:110px">' + FILM.hpLabel + '</p><div class="pips" style="left:' + FILM.pipsAt + 'px;top:104px">' + '<span class="pip"><i></i></span>'.repeat(4) + '</div>';
      h += '</div>';
    });
    (FILM.trays || []).forEach(([x, y]) => { h += '<div class="tray" style="left:' + (x - 48) + 'px;top:' + (y - 67) + 'px;height:135px"></div>'; });
    FILM.labels.forEach((l, i) => { h += '<p class="lbl demo-l' + i + '" ' + (l.center ? box(l.x - 200, l.y, 'width:400px;text-align:center') : box(l.x, l.y, 'white-space:nowrap')) + '>' + l.text + '</p>'; });
    FILM.chips.forEach((c, i) => { h += '<div class="demo-k' + i + '" ' + box(c.x, c.y) + '><div class="chip ' + (c.cls || '') + '" style="left:0;top:0">' + c.text + '</div><div class="chip lit" style="left:0;top:0">' + c.text + '</div></div>'; });
    // Drawn in list order: a card listed before a pile slides under it.
    FILM.cards.forEach((c, i) => {
      if (c.pile) { h += [6, 3, 0].map((d) => '<div class="sha bk" style="transform:translate(' + (c.pile[0] - 65 + d) + 'px,' + (c.pile[1] - 91 + d) + 'px) scale(0.74)"></div>').join(''); return; }
      h += '<div class="sha bk demo-b' + i + '"></div>';
      if (c.face) h += '<div class="sha demo-f' + i + '"><span style="font-size:' + FILM.cardSize + 'px;line-height:1.08;text-align:center;font-weight:700;white-space:pre-line">' + c.face[0] + '</span><span style="font-size:28px">' + c.face[1] + '</span></div>';
    });
    (FILM.rings || []).forEach((r, i) => { h += '<div class="ring demo-r' + i + '" style="left:' + (r[2] - 62) + 'px;top:' + (r[3] - 81) + 'px;width:124px;height:162px;border-radius:24px"></div>'; });
    (FILM.pops || []).forEach((p, i) => { h += '<p class="demo-p' + i + '" ' + box(p[0], p[1], 'font-family:var(--display);font-size:66px;line-height:1;font-weight:700;color:var(--accent)') + '>' + p[3] + '</p>'; });
    FILM.caps.forEach((c, i) => { h += '<p class="cap demo-c' + i + '" style="font-size:' + FILM.capSize + 'px">' + c[1] + '</p>'; });
    kit.stage.append(kit.h(h + '</div>'));
    const q = (s) => kit.stage.querySelector(s);
    this.seats = FILM.seats.map((s, i) => ({ el: q('.demo-s' + i), pips: kit.stage.querySelectorAll('.demo-s' + i + ' .pip i') }));
    this.labels = FILM.labels.map((l, i) => q('.demo-l' + i));
    this.chips = FILM.chips.map((c, i) => q('.demo-k' + i));
    this.cards = FILM.cards.map((c, i) => (c.pile ? null : { b: q('.demo-b' + i).style, f: c.face ? q('.demo-f' + i).style : null }));
    this.rings = (FILM.rings || []).map((r, i) => q('.demo-r' + i).style);
    this.pops = (FILM.pops || []).map((p, i) => q('.demo-p' + i).style);
    this.cap = FILM.caps.map((c, i) => q('.demo-c' + i).style);
  },
  render(t) {
    FILM.seats.forEach((s, i) => {
      const hp = last(s.hpAt, t, s.hp || 0), k = s.shake;
      this.seats[i].pips.forEach((p, n) => { p.style.opacity = n < hp ? 1 : 0; });
      this.seats[i].el.style.transform = 'translateX(' + (k && t > k ? Math.sin((t - k) * 55) * 14 * (1 - seg(t, k, k + 0.6)) : 0) + 'px)';
    });
    FILM.labels.forEach((l, i) => { this.labels[i].textContent = last(l.at, t, l.text); this.labels[i].style.opacity = l.from ? eo(seg(t, l.from, l.from + 0.3)) : 1; });
    // Chips: from/to = shown window, lit = gold from then (0: from the start), lost = struck through from then, slide = where it comes from.
    FILM.chips.forEach((c, i) => {
      const el = this.chips[i], a = c.from ? eo(seg(t, c.from, c.from + 0.3)) : 1, gone = c.lost ? eo(seg(t, c.lost, c.lost + 0.4)) : 0;
      el.style.opacity = a * (c.to ? 1 - eio(seg(t, c.to, c.to + 0.3)) : 1) * (1 - 0.35 * gone);
      if (c.slide) { const p = 1 - eio(seg(t, c.from, c.from + 0.8)); el.style.transform = 'translate(' + c.slide[0] * p + 'px,' + c.slide[1] * p + 'px)'; }
      el.lastChild.style.opacity = c.lit === undefined ? 0 : (c.lit === 0 ? 1 : eo(seg(t, c.lit, c.lit + 0.4))) * (1 - gone);
      el.firstChild.style.textDecoration = c.lost && t >= c.lost ? 'line-through' : 'none';
    });
    FILM.cards.forEach((c, i) => {
      if (c.pile) return;
      let [x, y, s] = c.at, lift = 0, up = !!c.up, sx = 1;
      (c.moves || []).forEach(([a, b, nx, ny, ns, arc]) => { const p = eio(seg(t, a, b)); if (p > 0) { lift = Math.sin(Math.PI * p) * (arc === undefined ? 60 : arc); x = lerp(x, nx, p); y = lerp(y, ny, p); s = lerp(s, ns, p); } });
      if (c.flip) { const f = seg(t, c.flip, c.flip + 0.4); if (f >= 0.5) up = true; if (f > 0 && f < 1) sx = Math.abs(1 - 2 * f); }
      const o = (t >= (c.show || 0) ? 1 : 0) * (c.hide ? 1 - seg(t, c.hide, c.hide + 0.3) : 1) * (c.dim ? 1 - 0.65 * eio(seg(t, c.dim, c.dim + 0.4)) : 1);
      const st = this.cards[i];
      st.b.opacity = up ? 0 : o; place(st.b, x, y - lift, s, sx);
      if (st.f) { st.f.opacity = up ? o : 0; place(st.f, x, y - lift, s, sx); }
    });
    (FILM.rings || []).forEach((r, i) => { this.rings[i].opacity = eo(seg(t, r[0], r[0] + 0.3)) * (1 - eio(seg(t, r[1], r[1] + 0.3))); });
    (FILM.pops || []).forEach((p, i) => { const at = p[2]; this.pops[i].opacity = eo(seg(t, at, at + 0.2)) * (1 - eio(seg(t, at + 0.9, at + 1.3))); this.pops[i].transform = 'translateY(' + lerp(0, -40, eo(seg(t, at, at + 1.2))) + 'px)'; });
    FILM.caps.forEach((c, i) => {
      const next = i + 1 < FILM.caps.length ? FILM.caps[i + 1][0] : 1000, inn = eo(seg(t, c[0], c[0] + 0.4));
      this.cap[i].opacity = inn * (1 - eio(seg(t, next - 0.3, next)));
      this.cap[i].transform = 'translateY(' + lerp(18, 0, inn) + 'px)';
    });
  },
});
