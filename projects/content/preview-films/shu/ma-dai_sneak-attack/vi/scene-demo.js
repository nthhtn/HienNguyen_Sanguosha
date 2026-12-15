// Sneak Attack (Ma Dai, Shu). Cards, HP and seats are made up and listed as such in the hand-over.
const T = {"owner":"Mã Đại","other":"Người chơi 2","skill":"Tiềm tập","hp":"Sinh lực","sha":"Sát","judgment":"Phán xét","maxhp":"Tối đa -1","whoSize":56,"c1":"Sát của ông sắp gây sát thương","c2":"Tiềm tập: ông phán xét","c3":"Không phải cơ: giảm 1 Sinh lực tối đa","c4":"Cơ: sát thương diễn ra"};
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
const FACE = (cls, glyph, rank, red) => '<div class="sha ' + cls + '"><b' + (red ? ' class="red"' : '') + ' style="font-size:96px">' + glyph + '</b><span>' + rank + '</span></div>';
kit.scene('demo', {
  init(kit) {
    const owner = PANEL('demo-s1', 140, 220, 560, 340, T.owner, T.whoSize, 4, 'p') + '<div class="chip" style="left:36px;top:236px">' + T.skill + '</div><div class="chip lit demo-lit" style="left:36px;top:236px">' + T.skill + '</div></div>';
    const other = PANEL('demo-s2', 1200, 260, 560, 280, T.other, T.whoSize, 4, 'o') + '<p class="lbl demo-hp" style="left:300px;top:124px;font-size:30px"></p></div>';
    kit.stage.append(kit.h('<div class="ground">' + owner + other +
      '<p class="lbl" style="position:absolute;margin:0;left:884px;top:110px">' + T.judgment + '</p>' +
      SHA('demo-sha1') + SHA('demo-sha2') +
      BK('demo-jb') + FACE('demo-j1', '\u2660', '8', false) + BK('demo-kb') + FACE('demo-j2', '\u2665', 'J', true) +
      '<p class="demo-dmg" style="position:absolute;margin:0;left:1620px;top:240px;font-family:var(--display);font-size:84px;font-weight:700;color:var(--accent)">-1</p>' +
      '<p class="demo-mx" style="position:absolute;margin:0;left:1560px;top:240px;font-family:var(--display);font-size:56px;font-weight:700;color:var(--accent)">' + T.maxhp + '</p>' +
      '<svg style="position:absolute;left:0;top:0" width="1920" height="1080">' + '</svg>' + CAPS(4) + '</div>'));
    const g = (s) => grab(kit, s).style;
    this.lit = g('.demo-lit'); this.sha1 = g('.demo-sha1'); this.sha2 = g('.demo-sha2'); this.jb = g('.demo-jb'); this.j1 = g('.demo-j1'); this.kb = g('.demo-kb'); this.j2 = g('.demo-j2');
    this.dmg = g('.demo-dmg'); this.mx = g('.demo-mx'); this.hp = grab(kit, '.demo-hp'); this.s2 = g('.demo-s2'); this.box3 = grab(kit, '.demo-o3').parentNode.style; this.box2 = grab(kit, '.demo-o2').parentNode.style;
    this.o = [g('.demo-o0'), g('.demo-o1'), g('.demo-o2'), g('.demo-o3')];
    this.cap = Array.from({ length: 4 }, (_, i) => g('.demo-c' + (i + 1)));
  },
  render(t) {
    const FROM = { x: 420, y: 600 }, TO = { x: 1480, y: 420 }, J = { x: 960, y: 250 };
    this.lit.opacity = fade(t, 1.6, 2.0, 99, 100);
    // beat 1: the first Sha flies at Seat 2, stops short of the damage
    const a = eio(seg(t, 0.2, 1.1));
    place(this.sha1, lerp(FROM.x, TO.x, a), lerp(FROM.y, TO.y, a) - Math.sin(Math.PI * a) * 70, 0.74, 0);
    this.sha1.opacity = eo(seg(t, 0.2, 0.3)) * (1 - eio(seg(t, 1.1, 1.4)));
    // beat 2: the judgment, a spade
    const jf = seg(t, 2.2, 2.7), jup = jf >= 0.5, jsx = Math.abs(1 - 2 * jf), ja = eio(seg(t, 1.8, 2.4));
    const jx = lerp(960, J.x, ja), jy = lerp(330, J.y, ja);
    place(this.jb, jx, jy, 0.9, 0, jsx); place(this.j1, jx, jy, 0.9, 0, jsx);
    this.jb.opacity = t < 1.8 ? 0 : jup ? 0 : 1; this.j1.opacity = (t < 1.8 ? 0 : jup ? 1 : 0) * (1 - eio(seg(t, 4.6, 4.9)));
    // beat 3: not a heart, the damage is struck out and the max HP drops: HP 4/4 to 3/3 (a pip leaves)
    this.box3.opacity = 1 - eo(seg(t, 3.6, 3.9));
    this.hp.textContent = t < 3.6 ? T.hp + ' 4/4' : T.hp + (t < 6.4 ? ' 3/3' : ' 2/3');
    popAt(this.mx, t, 3.6);
    // beat 4: a second Sha, a heart judgment: the damage goes ahead
    const b = eio(seg(t, 5.0, 5.8));
    place(this.sha2, lerp(FROM.x, TO.x, b), lerp(FROM.y, TO.y, b) - Math.sin(Math.PI * b) * 70, 0.74, 0);
    this.sha2.opacity = eo(seg(t, 5.0, 5.1)) * (1 - eio(seg(t, 5.8, 6.1)));
    const kf = seg(t, 6.0, 6.5), kup = kf >= 0.5, ksx = Math.abs(1 - 2 * kf);
    place(this.kb, J.x, J.y, 0.9, 0, ksx); place(this.j2, J.x, J.y, 0.9, 0, ksx);
    this.kb.opacity = t < 5.8 ? 0 : kup ? 0 : 1; this.j2.opacity = t < 5.8 ? 0 : kup ? 1 : 0;
    this.box2.opacity = 1 - eo(seg(t, 6.4, 6.7));
    popAt(this.dmg, t, 6.4);
    this.s2.transform = 'translateX(' + shake(t, 6.4) + 'px)';
    showCaps(this.cap, t, [[0.0, 0.4, 1.5, 1.8], [1.7, 2.1, 3.1, 3.4], [3.3, 3.7, 4.9, 5.2], [5.2, 5.6, 99, 100]]);
  },
});
