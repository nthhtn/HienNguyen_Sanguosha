// God Sima Yi, promotion (en). Seats and HP are made up.
const T = {"whoSize":64,"capSize":66,"sha":"Sha","hand":"Hand","discard":"Discard Pile","tok":"Endurance","who":"Sima Yi","skill":"Promotion","maxhp":"Max HP -1","chips":["Devil","Exile","Complete Kill","Reconsider","Gathering Wisdom"],"caps":["Start of his turn: 4 Endurance Tokens","More than 3: Max HP goes down by 1","He awakens, for good","Five skills, each paid with a token","Every use discards an Endurance Token"]};
const { seg, eo, eio, lerp } = kit;
const place = (st, x, y, s, r, sx) => { st.transform = 'translate(' + (x - 65) + 'px,' + (y - 91) + 'px) rotate(' + r + 'deg) scale(' + s * (sx === undefined ? 1 : sx) + ',' + s + ')'; };
const PIP = '<span class="pip"><i></i></span>';
const PIP0 = '<span class="pip"><i style="opacity:0"></i></span>';
const SLOT = n => 224 + 112 * n;
const CAPW = [[0.1, 0.5, 1.4, 1.7], [1.5, 1.9, 2.9, 3.2], [3.0, 3.4, 4.9, 5.2], [5.0, 5.4, 6.4, 6.7], [6.5, 6.9, 99, 99]];
const caps = () => T.caps.map((c, i) => '<p class="cap demo-c' + i + '" style="opacity:0;font-size:' + T.capSize + 'px">' + c + '</p>').join('');
const capRender = (self, t) => CAPW.forEach((w, i) => { const a = eo(seg(t, w[0], w[1])); self.c[i].opacity = a * (1 - eio(seg(t, w[2], w[3]))); self.c[i].transform = 'translateY(' + lerp(18, 0, a) + 'px)'; });
const capInit = (self, q) => { self.c = [0, 1, 2, 3, 4].map(i => q('.demo-c' + i).style); };

const PIPS = (n, cls) => '<div class="pips" style="left:36px;top:150px">' + [0, 1, 2, 3].map(i => '<span class="pip"><i class="' + cls + i + '" style="opacity:' + (i < n ? 1 : 0) + '"></i></span>').join('') + '</div>';
const seatBox = (left, top, w, h, name, size, extra) => '<div class="seat" style="left:' + left + 'px;top:' + top + 'px;width:' + w + 'px;height:' + h + 'px"><p class="who" style="left:36px;top:24px;font-size:' + size + 'px">' + name + '</p>' + extra + '</div>';
kit.scene('demo', {
  init(kit) {
    const chip = (i, txt) => '<div class="chip demo-s' + i + '" style="left:' + (36 + (i % 2) * 250) + 'px;top:' + (230 + Math.floor(i / 2) * 70) + 'px;font-size:26px">' + txt + '</div>';
    kit.stage.append(kit.h('<div class="ground">' +
      seatBox(140, 170, 620, 440, T.who, T.whoSize, '<div class="chip lit" style="left:36px;top:120px">' + T.skill + '</div><p class="demo-tok" style="left:36px;top:180px;margin:0;font-size:34px;font-weight:700;color:var(--accent)"></p>' + T.chips.map((c, i) => chip(i, c)).join('') + PIPS(4, 'za').replace('left:36px;top:150px', 'left:300px;top:126px')) +
      '<div class="ring demo-ring" style="left:130px;top:160px;width:640px;height:460px"></div><p class="demo-maxhp" style="position:absolute;margin:0;left:820px;top:200px;font-size:40px;font-weight:700;color:var(--accent)">' + T.maxhp + '</p>' + caps() + '</div>'));
    const q = s => kit.stage.querySelector(s);
    this.tok = q('.demo-tok'); this.ring = q('.demo-ring').style; this.maxhp = q('.demo-maxhp').style; this.s = [0, 1, 2, 3, 4].map(i => q('.demo-s' + i).style); this.p3 = q('.za3').style; capInit(this, q);
  },
  render(t) {
    this.tok.textContent = T.tok + ' ' + (t < 5.6 ? 4 : 3);
    this.ring.opacity = eo(seg(t, 1.4, 1.8)) * (1 - eio(seg(t, 2.6, 2.9)));
    this.maxhp.opacity = eo(seg(t, 2.0, 2.4)); this.p3.opacity = t < 2.0 ? 1 : 0;
    this.s.forEach((s, i) => { s.opacity = 0.35 + 0.65 * eo(seg(t, 3.0 + i * 0.2, 3.4 + i * 0.2)); });
    capRender(this, t);
  },
});
