// Keep the Realm (Jiang Wan & Fei Yi, Shu). The seats, cards and hand sizes are made up.
const T = {"owner": "Tưởng Uyển & Phí Y", "skill": "Thủ thành", "size": 42, "size2": 48, "force": "Thục", "s2": "Người chơi 2", "s3": "Người chơi 3", "turn": "Lượt của Người chơi 3", "hand": "Bài trên tay", "sha": "Sát", "shan": "Thiểm", "pile": "Chồng bài rút", "caps": ["Lượt của Người chơi 3: Sát vào Người chơi 2", "Người chơi 2 né bằng lá cuối trên tay", "Cùng thế lực, ngoài lượt của người đó", "Có thể cho Người chơi 2 rút một lá"]};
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
    kit.stage.append(kit.h('<div class="ground">' +
      box('seat', 140, 160, 540, 280, who('', 36, 34, T.size, T.owner) + lbl('demo-f1', 36, 112, T.force) + skill(36, 176, T.skill)) +
      box('seat', 740, 160, 460, 520, who('', 36, 30, T.size2, T.s2) + lbl('demo-f2', 36, 112, T.force) + lbl('demo-hand', 36, 306, '') + box('tray', 36, 356, 96, 130)) +
      box('ring demo-ring', 724, 144, 492, 552) +
      box('seat', 1260, 160, 500, 280, who('', 36, 30, T.size2, T.s3) + chip('', 36, 176, T.turn, true)) +
      lbl('', 140, 500, T.pile, 540) + pile(410, 620) +
      card('s', '', T.sha, false, 40) + card('n', '', T.shan, false, 32) + card('d', '♠', '') + caps() + '</div>'));
    const e = finder(kit); Object.assign(this, { e, lit: e.g('lit'), ring: e.g('ring'), f1: e.g('f1'), f2: e.g('f2'), hand: e.q('hand'), s: e.c('s'), n: e.c('n'), d: e.c('d') });
  },
  render(t) {
    move(this.s, t, [1590, 520, 0.74], [[0.6, 1.1, 1590, 580, 1, 0]], null, eo(seg(t, 0.5, 0.7)));
    this.ring.opacity = fade(t, 0.9, 1.3, 2.9, 3.2);
    move(this.n, t, [827, 584, 0.72], [[2.4, 3.1, 1400, 580, 1, 80]], 2.0);
    this.hand.textContent = T.hand + ' ' + (t < 2.45 ? 1 : t < 6.0 ? 0 : 1);
    this.lit.opacity = eo(seg(t, 3.9, 4.3));
    const k = eo(seg(t, 3.7, 4.1)); this.f1.color = this.f2.color = k > 0.5 ? 'var(--accent)' : ''; this.f1.fontWeight = this.f2.fontWeight = k > 0.5 ? 700 : 400;
    move(this.d, t, [410, 620, 0.74], [[5.4, 6.1, 827, 584, 0.72, 60]], 99, t < 5.4 ? 0 : 1);
    showCaps(this.e.caps, t, [0.1, 1.9, 3.6, 5.3]);
  },
});
