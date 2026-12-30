// Soaring Birds (Jiang Qin, Wu), a formation skill: while he besieges a player, a Sha of either besieger at that player needs two Shan to dodge.
// The Kingdom of Seat 2, the seats, hands, suits and HP are made up; the fourth player the skill needs is only named.
const FILM = {"hp":"Sinh lực","pipsLeft":180,"handWord":"Bài trên tay","capSize":56,"seats":[{"name":"Tưởng Khâm","size":52,"box":[140,220,480,310],"max":4,"hp":4,"chip":"Điểu tường","notes":[[252,"Cần ít nhất 4 người còn sống",24]]},{"name":"Người chơi 2","size":52,"box":[720,220,480,310],"max":4,"hp":4},{"name":"Người chơi 3","size":52,"box":[1300,220,480,310],"max":4,"hp":4}],"labels":[],"tags":[{"x":140,"y":140,"text":"Người vây (Ngô)","from":0.4,"lit":0.4},{"x":720,"y":140,"text":"Người bị vây (Ngụy)","from":0.4},{"x":1300,"y":140,"text":"Người vây (Ngô)","from":0.4,"lit":0.4},{"x":560,"y":628,"text":"Thiểm 1/2","at":[[5.2,"Thiểm 2/2"]],"from":3.7,"lit":5.2}],"cards":[{"at":[795,456,0.6],"face":["♦","Thiểm"],"moves":[[3.1,3.7,850,658,0.9]],"flips":[[3.2,true]]},{"at":[885,456,0.6],"face":["♥","Thiểm"],"moves":[[4.6,5.2,985,658,0.9]],"flips":[[4.7,true]]},{"at":[975,456,0.6]},{"at":[1465,456,0.6]},{"at":[1375,456,0.6],"face":["♠","Sát"],"moves":[[1.6,2.4,1130,658,0.9]],"flips":[[1.7,true]]}],"rings":[{"box":[708,208,504,334],"from":2,"to":3},{"box":[128,208,504,334],"from":6.1}],"marks":[[1130,658,5.4]],"pops":[],"lit":3.1,"caps":[[0.2,"Hai người chơi Ngô vây Người chơi 2"],[1.6,"Người chơi 3 dùng Sát lên Người chơi 2"],[3.1,"Điểu tường: Một lá Thiểm chưa đủ"],[4.6,"Phải dùng hai lá Thiểm mới né được"],[6.1,"Sát của Tưởng Khâm cũng vậy"]]};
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
