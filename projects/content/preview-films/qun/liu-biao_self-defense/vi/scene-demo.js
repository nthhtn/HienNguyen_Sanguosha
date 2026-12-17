// Self Defense (Liu Biao, Qun). HP and cards are made up and listed as such in the hand-over.
const T = {"owner":"Lưu Biểu","skill":"Tự thủ","hp":"Sinh lực","hand":"Bài trên tay","pile":"Chồng bài rút","draw":"Rút bài","play":"Ra bài","disc":"Bỏ bài","whoSize":56,"c1":"Bị thương, giai đoạn rút bài: Tự thủ","c2":"Ông rút thêm 2 lá, mỗi Sinh lực mất 1 lá","c3":"Rồi bỏ qua giai đoạn ra bài"};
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
    const owner = PANEL('demo-s1', 140, 260, 560, 460, T.owner, T.whoSize, 4, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div><p class="lbl demo-h1" style="left:36px;top:306px"></p></div>';
    const phases = CHIP('', 760, 160, T.draw, false) + CHIP('demo-pd', 760, 160, T.draw, true) + CHIP('', 1060, 160, T.play, false) + CHIP('demo-pp', 1060, 160, T.play, true) + CHIP('', 1360, 160, T.disc, false);
    kit.stage.append(kit.h('<div class="ground">' + owner + phases + '<p class="lbl" style="position:absolute;margin:0;left:884px;top:440px">' + T.pile + '</p>' + BK('demo-pile') + BK('demo-k1') + BK('demo-k2') + BK('demo-k3') + BK('demo-k4') +
      '<svg style="position:absolute;left:0;top:0" width="1920" height="1080">' + PATH('demo-x', 'M1040 150 L1320 200') + PATH('demo-y', 'M1320 150 L1040 200') + '</svg>' + CAPS(3) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.pile = g('.demo-pile'); this.k = [1, 2, 3, 4].map((i) => g('.demo-k' + i)); this.pd = g('.demo-pd'); this.pp = g('.demo-pp'); this.x = g('.demo-x'); this.y = g('.demo-y'); this.h1 = grab(kit, '.demo-h1');
    this.pips = [2, 3].map((i) => grab(kit, '.demo-p' + i).style);
    this.cap = Array.from({ length: 3 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    const PILE = { x: 960, y: 330 };
    place(this.pile, PILE.x, PILE.y, 0.74, 0);
    this.pips.forEach((st) => { st.opacity = 0; });
    this.lit.opacity = fade(t, 1.2, 1.6, 99, 100);
    this.pd.opacity = 1 - eo(seg(t, 3.8, 4.1)); this.pp.opacity = eo(seg(t, 3.8, 4.1)) * 0 + 0;
    [0, 1, 2, 3].forEach((i) => {
      const t0 = 1.7 + i * 0.3, p = eio(seg(t, t0, t0 + 0.6)), s = SLOT(i);
      place(this.k[i], lerp(PILE.x, s.x, p), lerp(PILE.y, s.y + 40, p) - Math.sin(Math.PI * p) * 60, 0.74, 0);
      this.k[i].opacity = eo(seg(t, t0, t0 + 0.05));
    });
    this.h1.textContent = T.hand + ' ' + (t < 2.3 ? 0 : t < 2.6 ? 1 : t < 2.9 ? 2 : t < 3.2 ? 3 : 4);
    // beat 3: the Play Phase chip is struck out
    drawLine(this.x, t, 4.0, 4.4, 99); drawLine(this.y, t, 4.2, 4.6, 99);
    showCaps(this.cap, t, [[0.0, 0.4, 1.6, 1.9], [1.7, 2.1, 3.8, 4.1], [4.0, 4.4, 99, 100]]);
  },
});
