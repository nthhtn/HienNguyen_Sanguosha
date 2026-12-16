// Fierce Fire (Cheng Pu, Wu). Cards, seats and HP are made up and listed as such in the hand-over.
const T = {"owner":"Cheng Pu","other":"Seat 2","other3":"Seat 3","skill":"Fierce Fire","hp":"HP","sha":"Sha","fire":"Fire Attack","extra":"Extra Target","whoSize":64,"c1":"Fierce Fire: a Sha becomes a Fire Attack","c2":"A Fire Attack may take 1 extra target","c3":"It deals fire damage to both","c4":"He caused damage, so he loses 1 HP"};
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


const SHA = (cls, label) => '<div class="sha ' + cls + '"><span class="demo-lab" style="font-size:30px;font-weight:700;text-align:center;line-height:1.1">' + label + '</span></div>';
kit.scene('demo', {
  init(kit) {
    const owner = PANEL('demo-s1', 140, 260, 560, 340, T.owner, T.whoSize, 4, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div></div>';
    const s2 = PANEL('demo-s2', 1200, 150, 560, 240, T.other, T.whoSize, 3, 'a') + '</div>';
    const s3 = PANEL('demo-s3', 1200, 450, 560, 240, T.other3, T.whoSize, 3, 'b') + '</div>';
    kit.stage.append(kit.h('<div class="ground">' + owner + s2 + s3 + SHA('demo-sha', T.sha) + SHA('demo-fire', T.fire) +
      CHIP('demo-t3', 1236, 700, T.extra, true) +
      '<svg style="position:absolute;left:0;top:0" width="1920" height="1080">' + PATH('demo-ar1', 'M900 420 L1170 300') + PATH('demo-ar2', 'M900 450 L1170 560') + '</svg>' +
      '<p class="demo-d2" style="position:absolute;margin:0;left:1630px;top:130px;font-family:var(--display);font-size:84px;font-weight:700;color:var(--accent)">-1</p>' +
      '<p class="demo-d3" style="position:absolute;margin:0;left:1630px;top:430px;font-family:var(--display);font-size:84px;font-weight:700;color:var(--accent)">-1</p>' +
      '<p class="demo-d1" style="position:absolute;margin:0;left:560px;top:215px;font-family:var(--display);font-size:84px;font-weight:700;color:var(--accent)">-1</p>' + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.sha = g('.demo-sha'); this.fire = g('.demo-fire'); this.t3 = g('.demo-t3'); this.a1 = g('.demo-ar1'); this.a2 = g('.demo-ar2');
    this.d1 = g('.demo-d1'); this.d2 = g('.demo-d2'); this.d3 = g('.demo-d3'); this.s1 = g('.demo-s1'); this.s2 = g('.demo-s2'); this.s3 = g('.demo-s3');
    this.box = (c) => grab(kit, '.demo-' + c).parentNode.style;
    this.pa = this.box('a2'); this.pb = this.box('b2'); this.pp = this.box('p3');
    this.cap = Array.from({ length: 4 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    const HAND = { x: 800, y: 440 };
    this.lit.opacity = fade(t, 1.0, 1.4, 99, 100);
    // beat 1: the Sha turns into a Fire Attack
    place(this.sha, HAND.x, HAND.y, 1, 0); place(this.fire, HAND.x, HAND.y, 1, 0);
    this.sha.opacity = 1 - eo(seg(t, 1.0, 1.4)); this.fire.opacity = eo(seg(t, 1.0, 1.4));
    this.fire.borderColor = 'var(--accent)'; this.fire.boxShadow = '0 0 28px var(--accent)';
    drawLine(this.a1, t, 1.9, 2.4, 4.6); drawLine(this.a2, t, 2.1, 2.6, 4.6);
    this.t3.opacity = eo(seg(t, 2.1, 2.5)) * (1 - eo(seg(t, 4.4, 4.7)));
    // beat 3: damage to both
    popAt(this.d2, t, 3.8); popAt(this.d3, t, 3.8);
    this.pa.opacity = 1 - eo(seg(t, 4.0, 4.3)); this.pb.opacity = 1 - eo(seg(t, 4.0, 4.3));
    this.s2.transform = 'translateX(' + shake(t, 3.8) + 'px)'; this.s3.transform = 'translateX(' + shake(t, 3.8) + 'px)';
    // beat 4: he loses 1 HP
    popAt(this.d1, t, 5.4); this.pp.opacity = 1 - eo(seg(t, 5.6, 5.9)); this.s1.transform = 'translateX(' + shake(t, 5.4) + 'px)';
    showCaps(this.cap, t, [[0.0, 0.4, 1.7, 2.0], [1.8, 2.2, 3.5, 3.8], [3.6, 4.0, 5.1, 5.4], [5.2, 5.6, 99, 100]]);
  },
});
