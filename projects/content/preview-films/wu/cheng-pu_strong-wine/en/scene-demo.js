// Strong Wine (Cheng Pu, Wu). Cards, seats and HP are made up and listed as such in the hand-over.
const T = {"owner":"Cheng Pu","other":"Seat 2","skill":"Strong Wine","hp":"HP","hand":"Hand","sha":"Sha","zone":"Alcohol Tokens","discard":"Discard Pile","dying":"Brink of Death","whoSize":64,"c1":"End of turn: Sha become Alcohol Tokens","c2":"Any number of Sha","c3":"Later, a seat is on the brink of death","c4":"He discards 1 Alcohol Token: it heals 1 HP"};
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
    const owner = PANEL('demo-s1', 140, 220, 560, 440, T.owner, T.whoSize, 4, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div><p class="lbl demo-h1" style="left:36px;top:306px"></p></div>';
    const s2 = PANEL('demo-s2', 1200, 300, 560, 260, T.other, T.whoSize, 3, 'a') + '</div>';
    const zone = '<div class="zone" style="left:760px;top:240px;width:340px;height:200px"><p>' + T.zone + '</p></div><div class="zone" style="left:760px;top:520px;width:340px;height:200px"><p>' + T.discard + '</p></div>';
    kit.stage.append(kit.h('<div class="ground">' + owner + s2 + zone + CHIP('demo-dy', 1236, 600, T.dying, false) + SHA('demo-k1', T.sha) + SHA('demo-k2', T.sha) + SHA('demo-k3', T.sha) + '<p class="demo-plus" style="position:absolute;margin:0;left:1620px;top:260px;font-family:var(--display);font-size:84px;font-weight:700;color:var(--accent)">+1</p>' + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.k = [g('.demo-k1'), g('.demo-k2'), g('.demo-k3')]; this.dy = g('.demo-dy'); this.plus = g('.demo-plus'); this.h1 = grab(kit, '.demo-h1');
    this.pa = [0, 1, 2].map((i) => grab(kit, '.demo-a' + i).style);
    this.cap = Array.from({ length: 4 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    this.lit.opacity = fade(t, 0.2, 0.5, 99, 100);
    // hand of 3 Sha; beat 2: two fly into the Alcohol Token zone; beat 4: one of them is discarded
    const ZONE = [{ x: 860, y: 350 }, { x: 990, y: 350 }];
    this.k.forEach((st, i) => {
      const s = SLOT(i), a = i < 2 ? eio(seg(t, 1.6 + i * 0.4, 2.3 + i * 0.4)) : 0;
      let x = i < 2 ? lerp(s.x, ZONE[i].x, a) : s.x, y = i < 2 ? lerp(s.y, ZONE[i].y, a) - Math.sin(Math.PI * a) * 50 : s.y;
      if (i === 0 && t >= 5.0) { const d = eio(seg(t, 5.0, 5.8)); x = lerp(ZONE[0].x, 930, d); y = lerp(ZONE[0].y, 650, d) - Math.sin(Math.PI * d) * 40; }
      place(st, x, y, 0.74, 0);
      st.opacity = i === 0 && t > 6.4 ? 1 - eio(seg(t, 6.4, 6.9)) : 1;
    });
    this.h1.textContent = T.hand + ' ' + (t < 1.9 ? 3 : t < 2.7 ? 2 : 1);
    // beat 3: Seat 2 is on the brink of death; beat 4: it heals 1
    this.dy.opacity = eo(seg(t, 3.4, 3.8)) * (1 - eo(seg(t, 5.6, 5.9)));
    this.pa[0].opacity = eo(seg(t, 5.6, 5.9)); this.pa[1].opacity = 0; this.pa[2].opacity = 0;
    popAt(this.plus, t, 5.6);
    showCaps(this.cap, t, [[0.0, 0.4, 1.5, 1.8], [1.6, 2.0, 3.3, 3.6], [3.4, 3.8, 4.9, 5.2], [5.0, 5.4, 99, 100]]);
  },
});
