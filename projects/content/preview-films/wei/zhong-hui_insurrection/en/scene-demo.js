// Insurrection (Zhong Hui, Wei). HP, cards and seats are made up and listed as such in the hand-over.
const T = {"owner":"Zhong Hui","skill":"Insurrection","gain":"Rejection","hp":"HP","rites":"Rites","start":"Turn Start","max":"Max HP -1","whoSize":56,"c1":"Turn starts with 3 Rites: Insurrection","c2":"He recovers 1 HP","c3":"Then loses 1 max HP","c4":"And gains Rejection"};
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


const ZONE = (cls, x, y, label) => '<div class="zone ' + cls + '" style="left:' + x + 'px;top:' + y + 'px;width:340px;height:200px"><p>' + label + '</p></div>';
kit.scene('demo', {
  init(kit) {
    const owner = PANEL('demo-s1', 140, 220, 560, 340, T.owner, T.whoSize, 4, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-gain" style="left:300px;top:236px">' + T.gain + '</div></div>';
    kit.stage.append(kit.h('<div class="ground">' + owner + ZONE('demo-z', 780, 260, T.rites) + CHIP('demo-st', 140, 600, T.start, true) + BK('demo-r0') + BK('demo-r1') + BK('demo-r2') +
      '<p class="demo-pl" style="position:absolute;margin:0;left:570px;top:190px;font-family:var(--display);font-size:60px;font-weight:700;color:var(--accent)">+1</p><p class="demo-mx" style="position:absolute;margin:0;left:420px;top:150px;font-family:var(--display);font-size:50px;font-weight:700;color:var(--accent)">' + T.max + '</p>' + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.gain = g('.demo-gain'); this.st = g('.demo-st'); this.pl = g('.demo-pl'); this.mx = g('.demo-mx'); this.r = [0, 1, 2].map((i) => g('.demo-r' + i));
    this.pa = g('.demo-p2'); this.box = grab(kit, '.demo-p3').parentNode.style;
    this.cap = Array.from({ length: 4 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    this.r.forEach((st, i) => place(st, 850 + i * 90, 370, 0.74, 0));
    this.lit.opacity = fade(t, 0.4, 0.8, 99, 100);
    this.st.opacity = 1 - eo(seg(t, 1.4, 1.7));
    // HP starts at 2 of 4 (pips 2 and 3 empty): beat 2 refills pip 2; beat 3 removes pip 3 (the max)
    this.pa.opacity = eo(seg(t, 1.8, 2.1)) * 0 + eo(seg(t, 1.8, 2.1));
    popAt(this.pl, t, 1.8);
    this.box.opacity = 1 - eo(seg(t, 3.4, 3.7)); popAt(this.mx, t, 3.4);
    this.gain.opacity = eo(seg(t, 5.0, 5.4));
    showCaps(this.cap, t, [[0.0, 0.4, 1.5, 1.8], [1.6, 2.0, 3.1, 3.4], [3.2, 3.6, 4.7, 5.0], [4.8, 5.2, 99, 100]]);
  },
});
