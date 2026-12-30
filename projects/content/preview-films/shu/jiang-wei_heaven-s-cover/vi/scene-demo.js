// Heaven's Cover (Jiang Wei, Shu). The Tool, suit, rank, seats and hand sizes are made up.
const T = {"owner": "Khương Duy", "skill": "Thiên phúc", "main": "Thục · Chủ tướng", "ally": "Thục", "other": "Người chơi 2", "size": 54, "size2": 50, "hand": "Bài trên tay", "form": "Đội hình", "living": "Người chơi còn sống: 4", "turn": "Lượt của Người chơi 2", "area": "Khu phán xét", "tool": "Lạc Bất Tư Thục", "ts": 26, "wuxie": "Vô Giải Khả Kích", "ws": 34, "pile": "Chồng bài bỏ", "caps": ["Khương Duy và Người chơi 2 cùng đội hình", "Lượt Người chơi 2: Thiên phúc có hiệu lực", "Một lá đen trên tay làm Vô Giải Khả Kích", "Lạc Bất Tư Thục bị vô hiệu"]};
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
    kit.stage.append(kit.h('<div class="ground">' + lbl('demo-form', 140, 128, T.form) + lbl('', 760, 128, T.living) +
      box('seat', 140, 200, 540, 520, who('', 36, 30, T.size, T.owner) + lbl('', 36, 112, T.main) + skill(36, 176, T.skill) + lbl('demo-hand', 36, 312, '') + box('cback', 36, 366, 96, 130) + box('cback', 148, 366, 96, 130)) +
      box('seat', 760, 200, 480, 520, who('', 36, 30, T.size2, T.other) + lbl('', 36, 112, T.ally) + chip('demo-turn', 36, 176, T.turn, true) + lbl('', 36, 312, T.area) + box('tray', 36, 366, 96, 130)) +
      box('ring demo-ring', 120, 180, 1140, 560) +
      lbl('demo-wl', 1500, 180, T.wuxie, 280) +
      lbl('', 1420, 558, T.pile, 280) + box('tray', 1512, 600, 96, 130) +
      card('k', '', T.tool, false, T.ts) + card('w', '♠', '5') +
      svg(line('demo-x1', 'M1350 262L1450 398') + line('demo-x2', 'M1450 262L1350 398')) + caps() + '</div>'));
    const e = finder(kit); Object.assign(this, { e, lit: e.g('lit'), ring: e.g('ring'), form: e.g('form'), turn: e.g('turn'), wl: e.g('wl'), x1: e.g('x1'), x2: e.g('x2'), hand: e.q('hand'), k: e.c('k'), w: e.c('w') });
  },
  render(t) {
    this.ring.opacity = this.form.opacity = eo(seg(t, 0.4, 0.8));
    this.turn.opacity = eo(seg(t, 1.8, 2.1));
    this.lit.opacity = eo(seg(t, 2.1, 2.5));
    // The Tool leaves the judgment area to be judged; the black card answers it; then both are discarded.
    move(this.k, t, [847, 634, 0.72], [[2.6, 3.2, 1400, 330, 1, 40], [6.4, 6.9, 1560, 665, 0.74, 30]], null);
    move(this.w, t, [451, 634, 0.72], [[3.9, 4.7, 1640, 330, 1, 120], [6.6, 7.1, 1560, 665, 0.74, 30]], 3.5);
    this.wl.opacity = fade(t, 4.6, 4.9, 6.4, 6.7);
    drawLine(this.x1, t, 5.3, 5.55); drawLine(this.x2, t, 5.5, 5.75);
    if (t > 6.3) this.x1.opacity = this.x2.opacity = 1 - eio(seg(t, 6.3, 6.5));
    this.hand.textContent = T.hand + ' ' + (t < 3.95 ? 3 : 2);
    showCaps(this.e.caps, t, [0.1, 1.8, 3.5, 5.2]);
  },
});
