// Vanguard (Liao Hua, Shu). Cards and seats are made up and listed as such in the hand-over.
const T = {"owner":"Liêu Hóa","other":"Người chơi 2","skill":"Đương tiên","hp":"Sinh lực","sha":"Sát","start":"Bắt đầu lượt","extra":"Ra bài thêm","judgment":"Phán xét","draw":"Rút bài","play":"Ra bài","whoSize":56,"c1":"Lượt của Liêu Hóa bắt đầu","c2":"Đương tiên: có thêm giai đoạn ra bài trước","c3":"Ông đánh một Sát trong đó","c4":"Rồi phán xét, rút bài và Sát thứ hai"};
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIPS = (n, tag) => { let h = ''; for (let i = 0; i < n; i++) h += '<span class="pip"><i class="demo-' + tag + i + '"></i></span>'; return h; };
const SLOT = (n) => ({ x: 224 + 112 * n, y: 631 });
const grab = (kit, sel) => kit.stage.querySelector(sel);
const showCaps = (caps, t, win) => win.forEach((w, i) => { const a = eo(seg(t, w[0], w[1])); caps[i].opacity = a * (1 - eio(seg(t, w[2], w[3]))); caps[i].transform = 'translateY(' + lerp(18, 0, a) + 'px)'; });
const fade = (t, a, b, c, d) => eo(seg(t, a, b)) * (1 - eio(seg(t, c, d)));
const shake = (t, t0) => (t > t0 ? Math.sin((t - t0) * 55) * 14 * (1 - seg(t, t0, t0 + 0.6)) : 0);
const popAt = (st, t, t0) => { st.opacity = eo(seg(t, t0, t0 + 0.2)) * (1 - eio(seg(t, t0 + 0.9, t0 + 1.3))); st.transform = 'translateY(' + lerp(0, -50, eo(seg(t, t0, t0 + 1.2))) + 'px)'; };
const LINE = 'fill:none;stroke:var(--accent);stroke-width:8;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 1;stroke-dashoffset:1;opacity:0';
const PATH = (cls, d) => '<path class="' + cls + '" pathLength="1" d="' + d + '" style="' + LINE + '"/>';
const drawLine = (st, t, a, b, fadeAt) => { st.strokeDashoffset = 1 - eo(seg(t, a, b)); st.opacity = t < a ? 0 : 1 - eio(seg(t, fadeAt, fadeAt + 0.4)); };
const RED = (cls, glyph, rank) => '<div class="sha ' + cls + '"><b class="red" style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
const BK = (cls) => '<div class="sha bk ' + cls + '"></div>';
const CHIP = (cls, x, y, text, lit) => '<div class="chip' + (lit ? ' lit' : '') + ' ' + cls + '" style="left:' + x + 'px;top:' + y + 'px">' + text + '</div>';
const CAPS = (n) => { let h = ''; for (let i = 1; i <= n; i++) h += '<p class="cap demo-c' + i + '">' + T['c' + i] + '</p>'; return h; };
const PANEL = (cls, x, y, w, h, name, size, pips, tag) => '<div class="seat ' + cls + '" style="left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px"><p class="who" style="left:36px;top:30px;font-size:' + size + 'px">' + name + '</p>' +
  '<p class="lbl" style="left:36px;top:' + (h > 300 ? 124 : 110) + 'px">' + T.hp + '</p><div class="pips" style="left:36px;top:' + (h > 300 ? 164 : 148) + 'px">' + PIPS(pips, tag) + '</div>';


const SHA = (cls) => '<div class="sha ' + cls + '"><span style="font-size:40px;font-weight:700">' + T.sha + '</span></div>';
const XS = [140, 480, 860, 1220, 1560];
kit.scene('demo', {
  init(kit) {
    const owner = PANEL('demo-s1', 140, 300, 560, 340, T.owner, T.whoSize, 4, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div></div>';
    const other = PANEL('demo-s2', 1200, 340, 560, 260, T.other, T.whoSize, 4, 'o') + '</div>';
    const names = [T.start, T.extra, T.judgment, T.draw, T.play];
    let chips = '';
    names.forEach((n, i) => { chips += CHIP('demo-ph' + i, XS[i], 120, n) + CHIP('demo-pl' + i, XS[i], 120, n, true); });
    kit.stage.append(kit.h('<div class="ground">' + owner + other + chips + SHA('demo-sha1') + SHA('demo-sha2') + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.ph = [0, 1, 2, 3, 4].map((i) => g('.demo-ph' + i)); this.pl = [0, 1, 2, 3, 4].map((i) => g('.demo-pl' + i)); this.sha1 = g('.demo-sha1'); this.sha2 = g('.demo-sha2');
    this.cap = Array.from({ length: 4 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    this.lit.opacity = fade(t, 1.4, 1.8, 99, 100);
    // the extra phase chip appears at 1.5; the lit chip walks Start, Extra, Judgment, Draw, Play
    const win = [[0.0, 1.5], [1.5, 4.4], [4.4, 5.2], [5.2, 5.9], [5.9, 99]];
    this.ph.forEach((st, i) => { st.opacity = i === 1 ? eo(seg(t, 1.2, 1.5)) : 1; });
    this.pl.forEach((st, i) => { const w = win[i]; st.opacity = (i === 1 && t < 1.5) ? 0 : eo(seg(t, w[0], w[0] + 0.25)) * (1 - eo(seg(t, w[1] - 0.25, w[1]))); });
    const FROM = { x: 420, y: 560 }, TO = { x: 1480, y: 470 };
    const a = eio(seg(t, 3.3, 4.1));
    place(this.sha1, lerp(FROM.x, TO.x, a), lerp(FROM.y, TO.y, a) - Math.sin(Math.PI * a) * 70, 0.74, 0);
    this.sha1.opacity = eo(seg(t, 3.3, 3.4)) * (1 - eio(seg(t, 4.1, 4.4)));
    const b = eio(seg(t, 6.1, 6.9));
    place(this.sha2, lerp(FROM.x, TO.x, b), lerp(FROM.y, TO.y, b) - Math.sin(Math.PI * b) * 70, 0.74, 0);
    this.sha2.opacity = eo(seg(t, 6.1, 6.2)) * (1 - eio(seg(t, 6.9, 7.2)));
    showCaps(this.cap, t, [[0.0, 0.4, 1.3, 1.6], [1.5, 1.9, 3.1, 3.4], [3.3, 3.7, 4.6, 4.9], [4.8, 5.2, 99, 100]]);
  },
});
