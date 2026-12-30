// Guardian Aid (Cao Hong, Wei), Kingdom Wars: in his End Phase he may put an Equipment card into a player's free slot, then may discard a card of a player at distance 1 from them.
// The Equipment, seats, HP and hand sizes are made up. The card may also be one he wears, the receiver or the loser may be himself, and a worn card may be discarded (not shown).
const FILM = {"hp":"Sinh lực","seats":[{"x":140,"y":220,"w":560,"h":500,"name":"Tào Hồng","size":56,"max":4,"hp":[[0,4]]},{"x":1200,"y":120,"w":560,"h":250,"name":"Người chơi 2","size":48,"max":4,"hp":[[0,4]]},{"x":1200,"y":470,"w":560,"h":250,"name":"Người chơi 3","size":48,"max":4,"hp":[[0,4]]}],"trays":[[1680,270]],"labels":[{"left":1,"x":176,"y":522,"text":[[0,"Bài trên tay 2"],[1.9,"Bài trên tay 1"]]},{"x":1660,"y":160,"text":[[0,"Trang bị"]]},{"left":1,"x":1236,"y":670,"text":[[0,"Bài trên tay 2"],[5.4,"Bài trên tay 1"]]},{"x":950,"y":470,"text":[[0,"Chồng bài bỏ"]]},{"gold":1,"left":1,"x":1350,"y":400,"text":[[0,"Khoảng cách 1"]],"from":3.5}],"chips":[{"x":176,"y":432,"text":"Hộ viện","from":0.4},{"only":1,"x":140,"y":146,"text":"Giai đoạn kết thúc"}],"lines":[{"d":["M1310 384 L1310 452","M1290 436 L1310 458 L1330 436"],"from":3.5}],"cards":[{"at":[224,631,0.74]},{"at":[336,631,0.74],"face":["♠","2",false],"name":["Bát Quái Trận",25],"flips":[[1.8,true]],"moves":[[1.9,2.8,1680,270,0.74]]},{"at":[1592,610,0.74]},{"at":[1698,610,0.74],"face":["♥","4",true],"moves":[[5.4,6.2,950,590,0.74]],"flips":[[6.1,true]]}],"caps":[[0.1,"Giai đoạn kết thúc: Tào Hồng có thể dùng Hộ viện"],[1.8,"Đặt một lá trang bị vào ô trống của Người chơi 2"],[3.5,"Người chơi 3 có khoảng cách 1 từ Người chơi 2"],[5.2,"Tào Hồng có thể bỏ một lá của Người chơi 3"]]};
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) scale(' + s * sx + ',' + s + ')'; };
const last = (list, t) => list.reduce((v, [at, next]) => (t >= at ? next : v), list[0][1]);
const shown = (o, t) => eo(seg(t, o.from || 0, (o.from || 0) + 0.3)) * (o.to === undefined ? 1 : 1 - eio(seg(t, o.to, o.to + 0.3)));
const at = (x, y) => 'left:' + x + 'px;top:' + y + 'px;';
const LINE = 'fill:none;stroke:var(--accent);stroke-width:8;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 1;stroke-dashoffset:1;opacity:0';
kit.scene('demo', {
  init(kit) {
    let html = '<div class="ground">';
    (FILM.zones || []).forEach((z) => { html += '<div class="zone" style="' + at(z.x, z.y) + 'width:' + z.w + 'px;height:' + z.h + 'px"><p>' + z.text + '</p></div>'; });
    FILM.seats.forEach((s, i) => {
      html += '<div class="seat demo-s' + i + '" style="' + at(s.x, s.y) + 'width:' + s.w + 'px;height:' + s.h + 'px"><p class="who" style="left:36px;top:26px;white-space:nowrap;font-size:' + s.size + 'px">' + s.name + '</p>' +
        '<p class="lbl" style="left:36px;top:100px">' + FILM.hp + '</p><div class="pips" style="left:36px;top:138px">' + '<span class="pip"><i></i></span>'.repeat(s.max) + '</div></div>';
    });
    // A tray is an outlined place for a card; a label is centered on its x unless `left`; a chip is a dim one with a gold copy over it.
    (FILM.trays || []).forEach(([x, y]) => { html += '<div class="tray" style="' + at(x - 48, y - 67) + 'height:135px"></div>'; });
    (FILM.labels || []).forEach((l, i) => { html += '<p class="lbl demo-l' + i + '" style="position:absolute;margin:0;white-space:nowrap;' + (l.left ? at(l.x, l.y) : at(l.x - 250, l.y) + 'width:500px;text-align:center;') + (l.gold ? 'color:var(--accent);font-weight:700;font-size:32px' : '') + '"></p>'; });
    (FILM.chips || []).forEach((c, i) => {
      const box = at(c.x, c.y) + (c.mid ? 'transform:translateX(-50%)' : '');
      if (!c.only) html += '<div class="chip" style="' + box + '">' + c.text + '</div>';
      if (!c.dim) html += '<div class="chip lit demo-k' + i + '" style="' + box + '">' + c.text + '</div>';
    });
    FILM.cards.forEach((c, i) => {
      html += '<div class="sha bk demo-b' + i + '"></div>';
      if (c.face) html += '<div class="sha demo-f' + i + '"><b' + (c.face[2] ? ' class="red"' : '') + ' style="font-size:' + (c.name ? 52 : 72) + 'px">' + c.face[0] + (c.name ? ' ' + c.face[1] : '') + '</b><span style="text-align:center;line-height:1.1;font-size:' + (c.name ? c.name[1] : 40) + 'px">' + (c.name ? c.name[0] : c.face[1]) + '</span></div>';
    });
    html += '<svg style="position:absolute;left:0;top:0" width="1920" height="1080">';
    (FILM.lines || []).forEach((l, i) => { l.d.forEach((d, j) => { html += '<path class="demo-a' + i + '-' + j + '" pathLength="1" d="' + d + '" style="' + LINE + '"/>'; }); });
    html += '</svg>';
    (FILM.pops || []).forEach((p, i) => { html += '<p class="demo-p' + i + '" style="position:absolute;margin:0;' + at(p[0], p[1]) + 'font-family:var(--display);font-size:84px;line-height:1;font-weight:700;color:var(--accent);white-space:nowrap">' + p[3] + '</p>'; });
    FILM.caps.forEach((c, i) => { html += '<p class="cap demo-c' + i + '">' + c[1] + '</p>'; });
    kit.stage.append(kit.h(html + '</div>'));
    const q = (s) => kit.stage.querySelector(s), each = (list, name) => (list || []).map((_, i) => q('.demo-' + name + i));
    this.seats = each(FILM.seats, 's'); this.labels = each(FILM.labels, 'l'); this.chips = each(FILM.chips, 'k'); this.pops = each(FILM.pops, 'p'); this.caps = each(FILM.caps, 'c');
    this.lines = (FILM.lines || []).map((l, i) => l.d.map((_, j) => q('.demo-a' + i + '-' + j)));
    this.backs = each(FILM.cards, 'b'); this.faces = each(FILM.cards, 'f');
  },
  render(t) {
    FILM.seats.forEach((s, i) => {
      const hp = last(s.hp, t), h = s.hit;
      this.seats[i].querySelectorAll('.pip i').forEach((p, n) => { p.style.opacity = n < hp ? 1 : 0; });
      this.seats[i].style.transform = 'translateX(' + (h !== undefined && t > h ? Math.sin((t - h) * 55) * 14 * (1 - seg(t, h, h + 0.6)) : 0) + 'px)';
    });
    (FILM.labels || []).forEach((l, i) => { this.labels[i].textContent = last(l.text, t); this.labels[i].style.opacity = l.from === undefined ? 1 : shown(l, t); });
    (FILM.chips || []).forEach((c, i) => { if (!c.dim) this.chips[i].style.opacity = c.from === undefined ? 1 : shown(c, t); });
    (FILM.lines || []).forEach((l, i) => this.lines[i].forEach((p, j) => {
      const a = l.from + j * 0.35;
      p.style.strokeDashoffset = 1 - eo(seg(t, a, a + 0.4)); p.style.opacity = t < a ? 0 : l.to === undefined ? 1 : 1 - eio(seg(t, l.to, l.to + 0.3));
    }));
    FILM.cards.forEach((c, i) => {
      let [x, y, s] = c.at, arc = 0, up = !!c.up, sx = 1;
      (c.moves || []).forEach(([a, b, nx, ny, ns]) => { const p = eio(seg(t, a, b)); if (p > 0) { arc = Math.sin(Math.PI * p) * 70; x = lerp(x, nx, p); y = lerp(y, ny, p); s = lerp(s, ns, p); } });
      (c.flips || []).forEach(([a, to]) => { const f = seg(t, a, a + 0.4); if (f >= 0.5) up = to; if (f > 0 && f < 1) sx = Math.abs(1 - 2 * f); });
      const o = t >= (c.show || 0) ? 1 : 0, b = this.backs[i].style, face = this.faces[i];
      b.opacity = up && face ? 0 : o; place(b, x, y - arc, s, sx);
      if (face) { face.style.opacity = up ? o : 0; place(face.style, x, y - arc, s, sx); }
    });
    (FILM.pops || []).forEach((p, i) => { this.pops[i].style.opacity = eo(seg(t, p[2], p[2] + 0.2)) * (1 - eio(seg(t, p[2] + 0.9, p[2] + 1.3))); this.pops[i].style.transform = 'translateY(' + lerp(0, -50, eo(seg(t, p[2], p[2] + 1.2))) + 'px)'; });
    FILM.caps.forEach((c, i) => {
      const next = i + 1 < FILM.caps.length ? FILM.caps[i + 1][0] : 1000, inn = eo(seg(t, c[0], c[0] + 0.4));
      this.caps[i].style.opacity = inn * (1 - eio(seg(t, next - 0.3, next))); this.caps[i].style.transform = 'translateY(' + lerp(18, 0, inn) + 'px)';
    });
  },
});
