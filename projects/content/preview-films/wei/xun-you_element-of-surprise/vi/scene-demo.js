// Element of Surprise (Xun You, Wei). Ranks, hand cards, HP and seats are made up and listed as such in the hand-over.
const T = {"owner":"Tuân Du","other":"Người chơi 2","other3":"Người chơi 3","hp":"Sinh lực","skill":"Kỳ sách","hand":"Bài trên tay","tool":"Nam Man Xâm Nhập","whoSize":56,"c1":"Kỳ sách: cả bài trên tay là một cẩm nang","c2":"3 lá đỏ thành Nam Man Xâm Nhập","c3":"Nhắm vào mọi người chơi khác","c4":"Một lần mỗi giai đoạn ra bài"};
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

kit.scene('demo', {
  init(kit) {
    const owner = PANEL('demo-s1', 140, 220, 560, 500, T.owner, T.whoSize, 3, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div><p class="lbl demo-h1" style="left:36px;top:306px"></p></div>';
    const s2 = PANEL('demo-s2', 1200, 190, 560, 220, T.other, T.whoSize, 3, 'sa') + '</div>';
    const s3 = PANEL('demo-s3', 1200, 450, 560, 220, T.other3, T.whoSize, 3, 'sb') + '</div>';
    kit.stage.append(kit.h('<div class="ground">' + owner + s2 + s3 +
      RED('demo-k1', '\u2665', '4') + RED('demo-k2', '\u2666', '9') + RED('demo-k3', '\u2665', 'K') +
      '<div class="sha demo-tool"><span style="font-size:19px;line-height:1.15;text-align:center;font-weight:700;padding:0 6px">' + T.tool + '</span></div>' +
      '<p class="demo-d2" style="position:absolute;margin:0;left:1600px;top:200px;font-family:var(--display);font-size:84px;font-weight:700;color:var(--accent)">-1</p>' +
      '<p class="demo-d3" style="position:absolute;margin:0;left:1600px;top:460px;font-family:var(--display);font-size:84px;font-weight:700;color:var(--accent)">-1</p>' +
      '<svg style="position:absolute;left:0;top:0" width="1920" height="1080">' + PATH('demo-ar2', 'M1060 400 L1180 320') + PATH('demo-ar3', 'M1060 440 L1180 540') + '</svg>' + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.k = [g('.demo-k1'), g('.demo-k2'), g('.demo-k3')]; this.tool = g('.demo-tool'); this.h1 = grab(kit, '.demo-h1');
    this.s2 = g('.demo-s2'); this.s3 = g('.demo-s3'); this.p2 = g('.demo-sa2'); this.p3 = g('.demo-sb2'); this.a2 = g('.demo-ar2'); this.a3 = g('.demo-ar3');
    this.d2 = g('.demo-d2'); this.d3 = g('.demo-d3'); this.cap = Array.from({ length: 4 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    this.lit.opacity = t < 5.2 ? fade(t, 0.0, 0.4, 99, 100) : 0.25;
    // beat 2: the 3 hand cards fly together and become one Tool card
    const f = eio(seg(t, 1.6, 2.6)), CTR = { x: 960, y: 420 };
    this.k.forEach((st, i) => { const s = SLOT(i); place(st, lerp(s.x, CTR.x + (i - 1) * 14, f), lerp(s.y, CTR.y, f) - Math.sin(Math.PI * f) * 60, lerp(0.74, 1, f), lerp(0, (i - 1) * 6, f)); st.opacity = 1 - eio(seg(t, 2.6, 2.9)); });
    place(this.tool, CTR.x, CTR.y, 1.15, 0);
    this.tool.opacity = eo(seg(t, 2.6, 2.9)) * (1 - eio(seg(t, 5.0, 5.4)));
    let n = 3; if (t >= 2.6) n = 0; this.h1.textContent = T.hand + ' ' + n;
    // beat 3: it hits both other seats
    const t3 = 3.4;
    drawLine(this.a2, t, t3 - 0.2, t3 + 0.3, t3 + 1.4); drawLine(this.a3, t, t3 - 0.2, t3 + 0.3, t3 + 1.4);
    this.s2.transform = 'translateX(' + shake(t, t3 + 0.2) + 'px)'; this.s3.transform = 'translateX(' + shake(t, t3 + 0.2) + 'px)';
    popAt(this.d2, t, t3 + 0.2); popAt(this.d3, t, t3 + 0.2);
    this.p2.opacity = 1 - eo(seg(t, t3 + 0.4, t3 + 0.6)); this.p3.opacity = this.p2.opacity;
    showCaps(this.cap, t, [[0.0, 0.4, 1.3, 1.6], [1.6, 2.0, 3.1, 3.4], [3.3, 3.7, 5.0, 5.3], [5.2, 5.6, 99, 100]]);
  },
});
