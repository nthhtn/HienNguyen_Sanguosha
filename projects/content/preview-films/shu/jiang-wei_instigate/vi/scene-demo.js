// Instigate (Jiang Wei, Shu). The same film serves both decks. The suit, rank, seats, HP and hand sizes are made up.
const T = {"owner": "Khương Duy", "skill": "Khiêu hấn", "other": "Người chơi 2", "size": 56, "hp": "Sinh lực", "hand": "Bài trên tay", "play": "Giai đoạn ra bài", "range": "Tầm tấn công", "yes": "Dùng Sát", "no": "Không dùng Sát", "pile": "Chồng bài bỏ", "caps": ["Một lần: chọn người có Khương Duy trong tầm", "Người chơi 2 có thể dùng Sát với Khương Duy", "Người chơi 2 không dùng Sát", "Khương Duy bỏ một lá bài của Người chơi 2"]};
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
    kit.stage.append(kit.h('<div class="ground">' + chip('', 140, 90, T.play, true) +
      box('seat', 140, 200, 560, 340, who('', 36, 30, T.size, T.owner) + lbl('', 36, 124, T.hp) + pips(36, 164, 4) + skill(36, 236, T.skill)) +
      box('seat', 1200, 200, 560, 510, who('', 36, 30, T.size, T.other) + lbl('', 36, 124, T.hp) + pips(36, 164, 4) + lbl('demo-hand', 36, 302, '') + box('cback', 148, 346, 96, 130) + box('cback', 260, 346, 96, 130)) +
      box('ring demo-ring', 1184, 184, 592, 542) +
      lbl('demo-range', 720, 236, T.range, 460) + svg(line('demo-l1', 'M1160 300H740') + line('demo-l2', 'M770 274L740 300L770 326')) +
      box('demo-ask', 720, 376, 460, 160, '<div class="chip" style="left:50%;top:0;transform:translateX(-50%)">' + T.yes + '</div><div class="chip" style="left:50%;top:80px;transform:translateX(-50%)">' + T.no + '</div><div class="chip lit demo-no" style="left:50%;top:80px;transform:translateX(-50%)">' + T.no + '</div>') +
      lbl('', 720, 560, T.pile, 460) + box('tray', 902, 602, 96, 130) + card('d', '♣', '8') + caps() + '</div>'));
    const e = finder(kit); Object.assign(this, { e, lit: e.g('lit'), ring: e.g('ring'), range: e.g('range'), l1: e.g('l1'), l2: e.g('l2'), ask: e.g('ask'), no: e.g('no'), hand: e.q('hand'), d: e.c('d') });
    this.ask.position = 'absolute';
  },
  render(t) {
    this.lit.opacity = eo(seg(t, 0.4, 0.8));
    this.ring.opacity = eo(seg(t, 0.7, 1.1));
    this.range.opacity = eo(seg(t, 0.9, 1.2));
    drawLine(this.l1, t, 0.9, 1.3); drawLine(this.l2, t, 1.25, 1.45);
    this.ask.opacity = eo(seg(t, 2.1, 2.5));
    this.no.opacity = eo(seg(t, 3.8, 4.1));
    move(this.d, t, [1287, 614, 0.72], [[5.3, 6.0, 950, 667, 0.74, 70]], 5.95);
    this.hand.textContent = T.hand + ' ' + (t < 5.35 ? 3 : 2);
    showCaps(this.e.caps, t, [0.1, 2.0, 3.7, 5.2]);
  },
});
