// Inherited Will (Jiang Wei, Shu). The first Main General, the suits, ranks and the number of players are made up.
const T = {"owner": "Khương Duy", "skill": "Di chí", "main": "Chủ tướng", "deputy": "Phó tướng", "m1": "Triệu Vân", "m2": "Gia Cát Lượng", "size": 44, "hp": "Sinh lực được tính:", "h1": "2", "h2": "1½", "living": "Người chơi còn sống: 4", "start": "Giai đoạn bắt đầu", "pile": "Chồng bài rút", "top": "Trên cùng", "bottom": "Dưới đáy", "caps": ["Chỉ Phó tướng: tính giảm nửa điểm Sinh lực", "Quan tinh: xem 4 lá, bằng số người còn sống (tối đa 5)", "Tùy ý đặt lên đầu, còn lại xuống đáy", "Chủ tướng cũng có Quan tinh: luôn xem 5 lá"]};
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

const A = [['♣', '9'], ['♥', '3', true], ['♦', 'K', true], ['♠', '6']], B = [['♥', '7', true], ['♠', 'J'], ['♦', '4', true], ['♣', '2'], ['♠', 'Q']];
const PILE = [1690, 290, 0.74], SPOT = [[1026, 630], [894, 630], [1294, 630], [1426, 630]];   // where each of the four goes: two on top, two at the bottom
const X = (i) => 830 + 142 * i;
kit.scene('demo', {
  init(kit) {
    kit.stage.append(kit.h('<div class="ground">' + chip('demo-start', 760, 90, T.start, true) +
      box('seat', 140, 160, 560, 570, lbl('', 36, 30, T.main) + who('demo-m1', 36, 72, T.size, T.m1) + who('demo-m2', 36, 72, T.size, T.m2) + lbl('', 36, 158, T.deputy) + who('', 36, 200, T.size, T.owner) +
        lbl('demo-hp', 36, 290, '') + pips(36, 330, 2) + skill(36, 402, T.skill) + lbl('', 36, 502, T.living)) +
      lbl('', 1560, 165, T.pile, 260) + pile(1690, 290) +
      '<div class="demo-zones">' + box('zone', 780, 480, 360, 260, '<p>' + T.top + '</p>') + box('zone', 1180, 480, 360, 260, '<p>' + T.bottom + '</p>') + '</div>' +
      A.map((c, i) => card('a' + i, ...c)).join('') + B.map((c, i) => card('b' + i, ...c)).join('') + caps() + '</div>'));
    const e = finder(kit); Object.assign(this, { e, lit: e.g('lit'), start: e.g('start'), m1: e.g('m1'), m2: e.g('m2'), hp: e.q('hp'), half: e.g('pip1'), zones: e.g('zones'), a: A.map((_, i) => e.c('a' + i)), b: B.map((_, i) => e.c('b' + i)) });
  },
  render(t) {
    this.lit.opacity = eo(seg(t, 0.4, 0.8));
    this.half.clipPath = 'inset(0 ' + lerp(0, 50, eo(seg(t, 0.8, 1.2))) + '% 0 0)';
    this.hp.textContent = T.hp + ' ' + (t < 0.95 ? T.h1 : T.h2);
    this.start.opacity = eo(seg(t, 1.8, 2.1));
    this.zones.opacity = fade(t, 3.4, 3.7, 5.0, 5.3);
    // The first look: 4 cards out, two to the top, two to the bottom, then back into the pile.
    this.a.forEach((c, i) => { const d = 1.9 + i * 0.13, m = [4.3, 3.8, 4.5, 4.7][i];
      move(c, t, PILE, [[d, d + 0.5, X(i), 290, 0.9, 40], [m, m + 0.45, SPOT[i][0], SPOT[i][1], 0.9, 0], [5.15, 5.5, PILE[0], PILE[1], 0.74, 0]], d + 0.4, t < d || t > 5.5 ? 0 : 1); });
    // With a Main General who has the skill too: 5 cards, still with 4 living players.
    this.m1.opacity = 1 - eio(seg(t, 5.2, 5.4)); this.m2.opacity = eo(seg(t, 5.4, 5.7));
    this.b.forEach((c, i) => { const d = 5.6 + i * 0.1; move(c, t, PILE, [[d, d + 0.45, X(i), 290, 0.9, 40]], d + 0.35, t < d ? 0 : 1); });
    showCaps(this.e.caps, t, [0.1, 1.8, 3.5, 5.3]);
  },
});
