// Quiet Growth (Jiang Wan & Fei Yi, Shu). The card used, the HP and the hand sizes are made up.
const T = {"owner": "Tưởng Uyển & Phí Y", "skill": "Sinh tức", "size": 44, "hp": "Sinh lực", "hand": "Bài trên tay", "play": "Giai đoạn ra bài", "end": "Hết giai đoạn ra bài", "dmg": "Sát thương đã gây", "peach": "Đào", "pile": "Chồng bài rút", "disc": "Chồng bài bỏ", "caps": ["Dùng Đào, không gây sát thương", "Hết giai đoạn mà không gây sát thương", "Tưởng Uyển & Phí Y có thể rút hai lá"]};
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const box = (cls, x, y, w, h, inner) => '<div class="' + cls + '" style="left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px">' + (inner || '') + '</div>';
const lbl = (cls, x, y, text, w) => '<p class="lbl ' + cls + '" style="position:absolute;margin:0;left:' + x + 'px;top:' + y + 'px;' + (w ? 'width:' + w + 'px;text-align:center' : 'white-space:nowrap') + '">' + text + '</p>';
const who = (cls, x, y, size, text) => '<p class="who ' + cls + '" style="position:absolute;margin:0;left:' + x + 'px;top:' + y + 'px;font-size:' + size + 'px;white-space:nowrap">' + text + '</p>';
const chip = (cls, x, y, text, lit) => '<div class="chip' + (lit ? ' lit' : '') + ' ' + cls + '" style="left:' + x + 'px;top:' + y + 'px">' + text + '</div>';
const skill = (x, y, text) => chip('', x, y, text) + chip('demo-lit', x, y, text, true);
const pips = (x, y, n) => { let h = ''; for (let i = 0; i < n; i++) h += '<span class="pip"><i class="demo-pip' + i + '"></i></span>'; return '<div class="pips" style="position:absolute;left:' + x + 'px;top:' + y + 'px">' + h + '</div>'; };
const pile = (x, y) => box('cback', x - 54, y - 71, 96, 130) + box('cback', x - 48, y - 65, 96, 130);
// A card with a back and a face: demo-<id>b and demo-<id>f. `glyph` may be empty for a card known by its name only.
const card = (id, glyph, text, red, size) => '<div class="sha bk demo-' + id + 'b"></div><div class="sha demo-' + id + 'f">' + (glyph ? '<b' + (red ? ' class="red"' : '') + ' style="font-size:' + (size ? 60 : 88) + 'px">' + glyph + '</b>' : '') + '<span style="font-size:' + (size || 34) + 'px;line-height:1.15;text-align:center">' + text + '</span></div>';
const caps = () => T.caps.map((c, i) => '<p class="cap demo-c' + i + '">' + c + '</p>').join('');
const fade = (t, a, b, c, d) => eo(seg(t, a, b)) * (1 - eio(seg(t, c, d)));
// Where a card is: from `at` [x, y, scale] through legs [start, end, x, y, scale, arc].
const along = (t, at, legs) => { let [x, y, s] = at; legs.forEach(([a, b, X, Y, S, arc]) => { const p = eio(seg(t, a, b)); x = lerp(x, X, p); y = lerp(y, Y, p) - Math.sin(Math.PI * p) * (arc || 0); s = lerp(s, S, p); }); return [x, y, s]; };
// Moves both sides of a card; it turns over from `flip` (0.4 s), or shows its face all along when flip is null.
const move = (c, t, at, legs, flip, seen) => {
  const [x, y, s] = along(t, at, legs), f = flip === null ? 1 : seg(t, flip, flip + 0.4), sx = Math.abs(1 - 2 * f), o = seen === undefined ? 1 : seen;
  place(c.b, x, y, s, 0, sx); place(c.f, x, y, s, 0, sx);
  c.b.opacity = f < 0.5 ? o : 0; c.f.opacity = f < 0.5 ? 0 : o;
};
const showCaps = (cs, t, starts) => cs.forEach((st, i) => { const a = eo(seg(t, starts[i], starts[i] + 0.4)), end = starts[i + 1] === undefined ? 98 : starts[i + 1]; st.opacity = a * (1 - eio(seg(t, end - 0.3, end))); st.transform = 'translateY(' + lerp(18, 0, a) + 'px)'; });
const finder = (kit) => { const q = (s) => kit.stage.querySelector('.demo-' + s); return { q, g: (s) => q(s).style, c: (id) => ({ b: q(id + 'b').style, f: q(id + 'f').style }), caps: T.caps.map((_, i) => q('c' + i).style) }; };
const LINE = 'fill:none;stroke:var(--accent);stroke-width:8;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 1;stroke-dashoffset:1;opacity:0';
const svg = (inner) => '<svg viewBox="0 0 1920 1080" style="position:absolute;left:0;top:0;width:1920px;height:1080px">' + inner + '</svg>';
const line = (cls, d) => '<path class="' + cls + '" pathLength="1" d="' + d + '" style="' + LINE + '"/>';
const drawLine = (st, t, a, b) => { st.strokeDashoffset = 1 - eo(seg(t, a, b)); st.opacity = t < a ? 0 : 1; };

kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' + chip('demo-play', 140, 90, T.play, true) + chip('demo-end', 140, 90, T.end, true) +
      box('seat', 140, 200, 560, 520, who('', 36, 34, T.size, T.owner) + lbl('', 36, 124, T.hp) + pips(36, 164, 3) + skill(36, 236, T.skill) + lbl('demo-hand', 36, 316, '') + box('cback', 36, 366, 96, 130) + box('cback', 148, 366, 96, 130)) +
      box('seat', 800, 200, 420, 260, lbl('', 0, 40, T.dmg, 414) + '<p class="who" style="left:0;top:100px;width:414px;text-align:center;font-size:110px;font-family:var(--sans);color:var(--accent)">0</p>') +
      lbl('', 1270, 200, T.disc, 260) + box('tray', 1352, 250, 96, 130) + lbl('', 1560, 200, T.pile, 260) + pile(1690, 315) +
      card('p', '♥', T.peach, true) + card('x', '♠', '') + card('y', '♠', '') + caps() + '</div>'));
    const e = finder(kit); Object.assign(this, { e, lit: e.g('lit'), play: e.g('play'), end: e.g('end'), hp: e.g('pip2'), hand: e.q('hand'), p: e.c('p'), x: e.c('x'), y: e.c('y') });
  },
  render(t) {
    move(this.p, t, [451, 634, 0.72], [[0.9, 1.7, 1400, 315, 0.74, 60]], 0.5);
    this.hp.opacity = eo(seg(t, 1.7, 2.0));
    this.play.opacity = 1 - eio(seg(t, 2.4, 2.6)); this.end.opacity = eo(seg(t, 2.6, 2.9));
    this.lit.opacity = eo(seg(t, 3.0, 3.4));
    move(this.x, t, [1690, 315, 0.74], [[4.4, 5.1, 451, 634, 0.72, -160]], 99, t < 4.4 ? 0 : 1);
    move(this.y, t, [1690, 315, 0.74], [[4.7, 5.4, 563, 634, 0.72, -160]], 99, t < 4.7 ? 0 : 1);
    this.hand.textContent = T.hand + ' ' + (t < 0.95 ? 3 : t < 5.05 ? 2 : t < 5.35 ? 3 : 4);
    showCaps(this.e.caps, t, [0.1, 2.4, 4.2]);
  },
});
