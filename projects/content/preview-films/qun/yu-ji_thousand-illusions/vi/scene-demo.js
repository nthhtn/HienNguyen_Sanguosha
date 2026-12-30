// Thousand Illusions (Yu Ji, Qun), Kingdom Wars: after a player of his Kingdom takes damage and survives, he may store the top card of the draw pile as an Illusion, or discard it if its suit repeats; he may discard an Illusion to cancel a Basic or Tool card whose only target is of his Kingdom.
// The first Illusion, the drawn cards, the Duel, seats and HP are made up.
const FILM = {"hp":"Sinh lực","pipsLeft":180,"handWord":"Bài trên tay","capSize":56,"seats":[{"name":"Vu Cát","size":60,"box":[140,170,560,560],"max":3,"hp":3,"chip":"Thiên huyễn","notes":[[300,"Huyễn"]]},{"name":"Người chơi 2","size":52,"box":[1200,170,560,280],"max":4,"hp":4,"hpAt":[[0.7,3],[3.8,2]],"shake":[0.7,3.8]},{"name":"Người chơi 3","size":46,"box":[1200,630,560,110]}],"labels":[[950,166,"Chồng bài rút"],[950,476,"Chồng bài bỏ"]],"tags":[{"x":540,"y":198,"text":"Quần"},{"x":1610,"y":198,"text":"Quần"},{"x":1236,"y":370,"text":"Mục tiêu duy nhất","from":6.3,"lit":6.3,"to":8.3}],"cards":[{"at":[950,280,0.74]},{"at":[950,280,0.74],"face":["♥","Thiểm"],"moves":[[4.4,5.1,950,590,0.74]],"flips":[[4.4,true]]},{"at":[950,280,0.74],"face":["♥","Đào"],"moves":[[2.4,3.1,336,590,0.74]],"flips":[[2,true]]},{"at":[224,590,0.74],"face":["♠","Sát"],"up":true,"moves":[[7.7,8.4,950,590,0.74]]},{"at":[1640,685,0.5],"face":["♣","Quyết Đấu"],"up":true,"from":5.6,"moves":[[5.8,6.4,1480,540,0.74]]}],"rings":[{"box":[276,508,120,164],"from":4.7,"to":5.5},{"box":[1188,158,584,304],"from":6.2,"to":7.2},{"box":[164,508,120,164],"from":7.3,"to":7.7}],"marks":[[1480,540,8.4]],"pops":[[1640,350,0.7,"−1"],[1640,350,3.8,"−1"]],"lit":1.7,"caps":[[0.2,"Người chơi 2, cùng Quần, chịu sát thương, còn sống"],[1.9,"Vu Cát có thể đặt lá trên cùng làm Huyễn"],[3.7,"Lại chịu sát thương: Lá trùng chất bị bỏ"],[5.6,"Người chơi 3 dùng Quyết Đấu, chỉ nhắm Người chơi 2"],[7.3,"Vu Cát có thể bỏ một lá Huyễn để hủy lá đó"]]};
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) scale(' + s * sx + ',' + s + ')'; };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const last = (list, t, start) => (list || []).reduce((v, [at, next]) => (t >= at ? next : v), start);
const box = (b) => 'left:' + b[0] + 'px;top:' + b[1] + 'px;width:' + b[2] + 'px;height:' + b[3] + 'px';
const fade = (t, from, to) => (from ? eo(seg(t, from, from + 0.3)) : 1) * (to ? 1 - eio(seg(t, to, to + 0.3)) : 1);
kit.scene('demo', {
  init(kit) {
    let html = '<div class="ground">';
    FILM.seats.forEach((s, i) => {
      html += '<div class="seat demo-s' + i + '" style="' + box(s.box) + '"><p class="who" style="left:36px;top:' + (s.max ? 28 : 30) + 'px;font-size:' + s.size + 'px;white-space:nowrap">' + esc(s.name) + '</p>';
      if (s.max) html += '<p class="lbl" style="left:36px;top:112px;white-space:nowrap">' + FILM.hp + '</p><div class="pips" style="left:' + FILM.pipsLeft + 'px;top:104px">' + '<span class="pip"><i></i></span>'.repeat(s.max) + '</div>';
      if (s.chip) html += '<div class="chip" style="left:36px;top:176px">' + esc(s.chip) + '</div><div class="chip lit demo-lit" style="left:36px;top:176px">' + esc(s.chip) + '</div>';
      (s.notes || []).forEach((n) => { html += '<p class="lbl" style="left:36px;top:' + n[0] + 'px;white-space:nowrap;letter-spacing:.04em;font-size:' + (n[2] || 26) + 'px">' + esc(n[1]) + '</p>'; });
      if (s.hand) html += '<p class="lbl demo-h' + i + '" style="left:36px;top:' + s.hand.top + 'px;white-space:nowrap"></p>';
      html += '</div>';
    });
    FILM.labels.forEach((l) => { html += '<p class="lbl" style="position:absolute;margin:0;left:' + (l[0] - 250) + 'px;top:' + l[1] + 'px;width:500px;text-align:center">' + esc(l[2]) + '</p>'; });
    FILM.tags.forEach((g, i) => { html += '<div class="chip demo-t' + i + '" style="left:' + g.x + 'px;top:' + g.y + 'px"></div>'; });
    FILM.cards.forEach((c, i) => {
      html += '<div class="sha bk demo-b' + i + '"></div>';
      if (c.face) html += '<div class="sha demo-f' + i + '"><b' + ('♥♦'.includes(c.face[0]) ? ' class="red"' : '') + ' style="font-size:72px">' + c.face[0] + '</b><span class="name">' + esc(c.face[1]) + '</span></div>';
    });
    FILM.rings.forEach((r, i) => { html += '<div class="ring demo-r' + i + '" style="' + box(r.box) + '"></div>'; });
    FILM.marks.forEach((m, i) => { html += '<p class="demo-m' + i + '" style="position:absolute;margin:0;left:' + (m[0] - 80) + 'px;top:' + (m[1] - 80) + 'px;width:160px;text-align:center;font-size:150px;font-weight:700;line-height:160px;color:var(--accent)">✕</p>'; });
    FILM.pops.forEach((p, i) => { html += '<p class="demo-p' + i + '" style="position:absolute;margin:0;left:' + p[0] + 'px;top:' + p[1] + 'px;font-size:72px;line-height:1;font-weight:700;color:var(--accent);white-space:nowrap">' + p[3] + '</p>'; });
    FILM.caps.forEach((c, i) => { html += '<p class="cap demo-c' + i + '" style="white-space:nowrap;font-size:' + FILM.capSize + 'px">' + esc(c[1]) + '</p>'; });
    kit.stage.append(kit.h(html + '</div>'));
    const q = (s) => kit.stage.querySelector(s);
    const all = (list, k) => list.map((_, i) => q('.demo-' + k + i));
    this.seats = all(FILM.seats, 's');
    this.pips = this.seats.map((s) => [...s.querySelectorAll('.pip i')]);
    this.hands = all(FILM.seats, 'h');
    this.lit = q('.demo-lit');
    this.tags = all(FILM.tags, 't');
    this.backs = all(FILM.cards, 'b');
    this.faces = all(FILM.cards, 'f');
    this.rings = all(FILM.rings, 'r');
    this.marks = all(FILM.marks, 'm');
    this.pops = all(FILM.pops, 'p');
    this.caps = all(FILM.caps, 'c');
  },
  render(t) {
    FILM.seats.forEach((s, i) => {
      const hp = last(s.hpAt, t, s.hp);
      this.pips[i].forEach((p, n) => { p.style.opacity = n < hp ? 1 : 0; });
      if (s.hand) this.hands[i].textContent = FILM.handWord + ' ' + last(s.hand.at, t, s.hand.n);
      let dx = 0;
      (s.shake || []).forEach((h) => { if (t > h) dx += Math.sin((t - h) * 55) * 14 * (1 - seg(t, h, h + 0.6)); });
      this.seats[i].style.transform = 'translateX(' + dx + 'px)';
      this.seats[i].style.opacity = s.dim ? 1 - 0.5 * eio(seg(t, s.dim, s.dim + 0.4)) : 1;
    });
    this.lit.style.opacity = FILM.lit === 0 ? 1 : eo(seg(t, FILM.lit, FILM.lit + 0.4));
    FILM.tags.forEach((g, i) => {
      const el = this.tags[i];
      const text = last(g.at, t, g.text);
      if (el.textContent !== text) el.textContent = text;
      el.style.opacity = fade(t, g.from, g.to);
      el.classList.toggle('lit', g.lit !== undefined && t >= g.lit);
      el.classList.toggle('dying', !!g.red);
    });
    FILM.cards.forEach((c, i) => {
      let [x, y, s] = c.at;
      let arc = 0;
      (c.moves || []).forEach(([a, b, nx, ny, ns]) => {
        const p = eio(seg(t, a, b));
        if (p > 0) { arc = Math.sin(Math.PI * p) * 60; x = lerp(x, nx, p); y = lerp(y, ny, p); s = lerp(s, ns, p); }
      });
      let up = !!c.up;
      let sx = 1;
      (c.flips || []).forEach(([a, to]) => { const f = seg(t, a, a + 0.4); if (f >= 0.5) up = to; if (f > 0 && f < 1) sx = Math.abs(1 - 2 * f); });
      const o = fade(t, c.from, c.to);
      this.backs[i].style.opacity = up ? 0 : o;
      place(this.backs[i].style, x, y - arc, s, sx);
      if (this.faces[i]) { this.faces[i].style.opacity = up ? o : 0; place(this.faces[i].style, x, y - arc, s, sx); }
    });
    FILM.rings.forEach((r, i) => { this.rings[i].style.opacity = fade(t, r.from, r.to); });
    FILM.marks.forEach((m, i) => { const p = eo(seg(t, m[2], m[2] + 0.3)); this.marks[i].style.opacity = p; this.marks[i].style.transform = 'scale(' + lerp(1.4, 1, p) + ')'; });
    FILM.pops.forEach(([, , at], i) => { this.pops[i].style.opacity = eo(seg(t, at, at + 0.2)) * (1 - eio(seg(t, at + 0.9, at + 1.3))); this.pops[i].style.transform = 'translateY(' + lerp(0, -40, eo(seg(t, at, at + 1.2))) + 'px)'; });
    FILM.caps.forEach((c, i) => {
      const next = i + 1 < FILM.caps.length ? FILM.caps[i + 1][0] : 1000;
      const inn = eo(seg(t, c[0], c[0] + 0.4));
      this.caps[i].style.opacity = inn * (1 - eio(seg(t, next - 0.3, next)));
      this.caps[i].style.transform = 'translateY(' + lerp(18, 0, inn) + 'px)';
    });
  },
});
