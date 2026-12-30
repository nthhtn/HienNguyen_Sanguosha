// Crane Wing (Cao Hong, Wei), Kingdom Wars formation skill: other players' distance to the others in his formation is 1 more; not to him.
// In force while he is face up, 4 or more players are alive and he has a formation (not shown). Seats, HP and the Sha are made up.
const FILM = {"hp":"Sinh lực","zones":[{"x":515,"y":245,"w":860,"h":360,"text":"Đội hình Ngụy"}],"seats":[{"x":110,"y":300,"w":380,"h":280,"name":"Người chơi 4","size":46,"max":4,"hp":[[0,4]]},{"x":540,"y":300,"w":380,"h":280,"name":"Tào Hồng","size":46,"max":4,"hp":[[0,4]]},{"x":970,"y":300,"w":380,"h":280,"name":"Người chơi 2","size":46,"max":4,"hp":[[0,4]]},{"x":1400,"y":300,"w":380,"h":280,"name":"Người chơi 3","size":46,"max":4,"hp":[[0,4]]}],"labels":[{"gold":1,"x":1375,"y":730,"text":[[0,"Khoảng cách 1"],[3.7,"Khoảng cách 2"]],"from":1.8},{"gold":1,"x":510,"y":730,"text":[[0,"Khoảng cách 1"]],"from":6.6}],"chips":[{"x":576,"y":505,"text":"Hạc dực"},{"only":1,"x":1006,"y":505,"text":"Phi ảnh","from":3.4}],"lines":[{"d":["M1590 596 Q1375 770 1172 634","M1178 672 L1164 626 L1212 634"],"from":1.8},{"d":["M300 596 Q510 770 718 634","M678 634 L726 626 L712 672"],"from":6.6},{"d":["M1330 95 L1420 185","M1420 95 L1330 185"],"from":5.4,"to":6.4}],"cards":[{"at":[1590,140,0.74],"face":["♠","7",false],"name":["Sát",40],"up":true,"show":5,"moves":[[5.1,5.6,1375,140,0.74],[6.4,6.9,1590,140,0.74]]}],"pops":[[1640,690,3.7,"+1"]],"caps":[[0.1,"Tào Hồng và Người chơi 2 cùng một đội hình"],[1.8,"Bình thường, khoảng cách đến Người chơi 2 là 1"],[3.4,"Hạc dực: khoảng cách đến Người chơi 2 tăng 1"],[5,"Sát tầm 1 không tới được Người chơi 2"],[6.6,"Khoảng cách đến Tào Hồng vẫn là 1"]]};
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
