// SHADOW PLAY: the game's default look.
// The world and everyone in it are black shapes against a burning sky. Only light carries colour: the sun, fire,
// steel, eyes and blood. Everything here is drawn in screen pixels (1920x1080) through the game's camera, so the
// duel zoom and screen shake apply to it exactly as to the rest of the game.
// Uses the game's globals (ctx, camX, tick, ACTS, setUnits, ik, mixHex, hexRgb, drawLightning, ...).
(() => {
'use strict';
const SW = 1920, SH = 1080, OY = 66;           // OY: the backdrop is composed for a floor at 834px; the game's is at 900
const V = (x, y) => ({ x, y });
const add = (a, b) => V(a.x + b.x, a.y + b.y), sub = (a, b) => V(a.x - b.x, a.y - b.y), mul = (a, k) => V(a.x * k, a.y * k), mix = (a, b, t) => V(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
const len = a => Math.hypot(a.x, a.y), norm = a => { const l = len(a) || 1; return V(a.x / l, a.y / l); }, perp = a => V(-a.y, a.x);
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function noise1(seed) { const r = mulberry32(seed), p = []; for (let i = 0; i < 1024; i++) p.push(r()); return x => { const i = Math.floor(x), f = x - i, a = p[i & 1023], b = p[(i + 1) & 1023], u = f * f * (3 - 2 * f); return a + (b - a) * u; }; }
function fbm(n, x, oct = 5) { let s = 0, a = 0.5, f = 1, nm = 0; for (let i = 0; i < oct; i++) { s += a * n(x * f + i * 31.7); nm += a; a *= 0.5; f *= 2.03; } return s / nm; }
function circ(c, p, r) { c.beginPath(); c.arc(p.x, p.y, r, 0, Math.PI * 2); c.fill(); }
function fillPoly(c, pts) { c.beginPath(); c.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y); c.closePath(); c.fill(); }
function seg(c, a, b) { c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
const mixH = (a, b, t) => mixHex(a, b, cl(t, 0, 1));
const rgbOf = h => hexRgb(h).join(',');

// =====================================================================
//  PALETTES: one per act. R is the sky from zenith down to the horizon.
// =====================================================================
const PAL = [
  { R: ['#120822', '#22092e', '#4a0f36', '#881c36', '#c23832', '#e8642e', '#ff943e', '#ffbc66', '#ffd690'], tint: '#5a1c34', glow: '#f0a066',
    hi: '#ffe8b0', mid: '#ffb466', lo: '#ec6a40', disc: ['#fffef4', '#fff1c8', '#ffd994', '#ffbc6c'], lx: 1250, ly: 600, lr: 168, rays: 1, deck: '#2a121e', fg: '#050206' },
  { R: ['#03050a', '#070b14', '#0d1422', '#172236', '#24344c', '#344a66', '#4c6684', '#7088a6', '#a2b6cc'], tint: '#1a2436', glow: '#8aa0bc',
    hi: '#eef4ff', mid: '#b8c8e0', lo: '#6a7a98', disc: null, lx: 1120, ly: 690, lr: 0, rays: 0.45, deck: '#121822', fg: '#03050a' },
  { R: ['#0a0304', '#170506', '#2c0a08', '#4c1209', '#7a1e0b', '#a8320e', '#d65014', '#f47a24', '#ffb048'], tint: '#40120a', glow: '#ff8a30',
    hi: '#ffe2a0', mid: '#ffa050', lo: '#d0501c', disc: null, lx: 980, ly: 800, lr: 0, rays: 0.6, deck: '#26100a', fg: '#060202' },
  { R: ['#02040f', '#050c22', '#0a1838', '#122852', '#1c3c6e', '#2a548c', '#4072aa', '#6a96c8', '#a8c6e4'], tint: '#14223e', glow: '#9cbee0',
    hi: '#f2f8ff', mid: '#c0d8f4', lo: '#7090c0', disc: ['#ffffff', '#f2f6ff', '#d8e4f6', '#aac2e2'], lx: 1250, ly: 440, lr: 112, rays: 0.7, deck: '#0c1428', fg: '#02040a' },
  { R: ['#020a08', '#04140f', '#082418', '#0f3622', '#1a4e2c', '#2e6a34', '#548a3c', '#8cae4e', '#d2d47a'], tint: '#1a3a24', glow: '#b8e070',
    hi: '#f4ffd0', mid: '#d0f08a', lo: '#78b04a', disc: ['#fffff0', '#f6ffd0', '#e0f4a0', '#b4d870'], lx: 1250, ly: 560, lr: 140, rays: 0.9, deck: '#10261c', fg: '#020604' },
  { R: ['#04020c', '#0a0520', '#140a38', '#221252', '#361c72', '#50309a', '#7450be', '#a480dc', '#dcc4f6'], tint: '#22143e', glow: '#b490ee',
    hi: '#f6ecff', mid: '#d0b4ff', lo: '#7a58c0', disc: ['#ffffff', '#f6f0ff', '#e0d2fa', '#b8a0e6'], lx: 1250, ly: 440, lr: 112, rays: 0.7, deck: '#160e2a', fg: '#04020a', astral: true },
  { R: ['#060a0a', '#0c1614', '#18261e', '#2e3824', '#57502a', '#8a7434', '#b89848', '#dcc070', '#f6e6b0'], tint: '#2c2a1a', glow: '#e8c476',
    hi: '#fff6d8', mid: '#f0cc7a', lo: '#b08a3c', disc: ['#fffdf0', '#fbefc8', '#ecd596', '#c9a85c'], lx: 700, ly: 440, lr: 200, rays: 0.8, deck: '#1c1a10', fg: '#060503', clock: true },
  { R: ['#050105', '#0e0208', '#1c040c', '#320712', '#4e0a16', '#6e101a', '#94181e', '#bc2a24', '#e8503a'], tint: '#34060e', glow: '#e05038',
    hi: '#ffc8a8', mid: '#ff7a5a', lo: '#b02a2a', disc: ['#ffd8c0', '#ff9a78', '#e44a34', '#a81c1c'], lx: 1250, ly: 450, lr: 122, rays: 0.75, deck: '#200810', fg: '#050103' },
  { R: ['#1a2654', '#283670', '#424888', '#6a5a9a', '#9a6a9e', '#d0809a', '#f4a08c', '#ffc89a', '#ffeac0'], tint: '#4a3462', glow: '#ffc090',
    hi: '#fff6dc', mid: '#ffd0a0', lo: '#e8907a', disc: ['#ffffff', '#fffaf0', '#fff0c8', '#ffd8a0'], lx: 1250, ly: 640, lr: 150, rays: 1, deck: '#2a1c30', fg: '#0a0610' },
];
// the darker acts were too murky to play in: lift each sky stop part way toward the next, brighter one
[0.12, 0.38, 0.22, 0.3, 0.3, 0.26, 0.2, 0.36, 0].forEach((k, i) => { const R = PAL[i].R; PAL[i].R = R.map((c, j) => mixH(c, R[Math.min(8, j + 1)], k)); });
const SKY_O = [0, 0.16, 0.32, 0.45, 0.55, 0.62, 0.67, 0.71, 0.74];
const TX = 1255;   // the bell tower stands in front of the light

// ---------- per-act painted layers, built once per act on first use ----------
const fogBase = [];   // two shared white fog textures, tinted per act
function fogTex(seed, w, h, n) {
  const C = mk(w, h), c = C.getContext('2d'), R = mulberry32(seed), nz = noise1(seed);
  for (let i = 0; i < n; i++) {
    const x = R() * w, dens = fbm(nz, x / w * 9, 3), y = h * 0.5 + (R() - 0.5) * h * 0.45, rx = 35 + R() * 100, ry = 4 + R() * 11, a = 0.04 + 0.16 * dens;
    for (const ox of [-w, 0, w]) { c.save(); c.translate(x + ox, y); c.scale(1, ry / rx); const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(-rx, -rx, rx * 2, rx * 2); c.restore(); }
  }
  return C;
}
function tint(src, col) { const C = mk(src.width, src.height), c = C.getContext('2d'); c.drawImage(src, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = col; c.fillRect(0, 0, C.width, C.height); return C; }
// rim from a silhouette: keep the sliver of edge that a shifted copy does not cover
function rimOnto(out, src, fill, dx, dy, alpha) {
  const T = mk(src.width, src.height), t = T.getContext('2d');
  t.drawImage(src, 0, 0); t.globalCompositeOperation = 'source-in'; t.fillStyle = fill; t.fillRect(0, 0, T.width, T.height);
  t.globalCompositeOperation = 'destination-out'; t.drawImage(src, dx, dy);
  const o = out.getContext('2d'); o.save(); o.globalAlpha = alpha; o.drawImage(T, 0, 0); o.restore();
}
const CBW = 1600, CBH = 540;
function cloudBand(seed, o) {
  const C = mk(CBW, CBH), c0 = mk(CBW, CBH), c = c0.getContext('2d'), R = mulberry32(seed), nz = noise1(seed + 7), puffs = [];
  const mc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], rgb = a => `rgb(${a[0] | 0},${a[1] | 0},${a[2] | 0})`;
  for (let i = 0; i < o.n; i++) {
    const x = R() * CBW, env = fbm(nz, x / CBW * 7, 3); if (R() > env * 1.7) continue;
    puffs.push({ x, y: o.yc + (R() - 0.5) * o.th * env, r: o.r0 + (o.r1 - o.r0) * R() * Math.min(1, env * 1.5) });
  }
  puffs.sort((a, b) => a.y - b.y);
  for (const p of puffs) {
    const k = cl((p.y - (o.yc - o.th / 2)) / o.th, 0, 1), base = mc(o.top, o.bot, k), lit = mc(base, o.lit, 0.35 + 0.5 * k), dark = mc(base, [8, 2, 14], 0.35);
    for (const ox of [-CBW, 0, CBW]) {
      const X = p.x + ox; if (X + p.r * o.st < 0 || X - p.r * o.st > CBW) continue;
      c.save(); c.translate(X, p.y); c.scale(o.st, 1);
      const g = c.createLinearGradient(0, -p.r, 0, p.r); g.addColorStop(0, rgb(dark)); g.addColorStop(0.55, rgb(base)); g.addColorStop(1, rgb(lit));
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, p.r, 0, Math.PI * 2); c.fill(); c.restore();
    }
  }
  const cc = C.getContext('2d'); cc.filter = 'blur(1.5px)'; cc.drawImage(c0, 0, 0); cc.filter = 'none';
  return C;
}
function pointedArch(c, xl, xr, spring, bottom, rf) {
  const s = xr - xl, r = s * rf, h = Math.sqrt(r * r - (r - s / 2) * (r - s / 2));
  const ta = Math.atan2(-h, s / 2 - r) + Math.PI * 2, tb = Math.atan2(-h, r - s / 2);
  c.moveTo(xl, bottom); c.lineTo(xl, spring); c.arc(xl + r, spring, r, Math.PI, ta); c.arc(xr - r, spring, r, tb, 0); c.lineTo(xr, bottom); c.closePath();
}
function lancet(c, x0, w, bot, top) { c.beginPath(); c.moveTo(x0, bot); c.lineTo(x0, top + w * 0.6); c.quadraticCurveTo(x0, top, x0 + w / 2, top - 2); c.quadraticCurveTo(x0 + w, top, x0 + w, top + w * 0.6); c.lineTo(x0 + w, bot); c.closePath(); }
const ARC_W = 990, PW = 64, SPRING = 470, VIA_W = 1960;

// a cogwheel: teeth round the rim, windows between the spokes (fill with 'evenodd' so the windows are holes)
function cogPath(c, x, y, r, teeth, rot, spokes) {
  const ri = r * 0.88, step = Math.PI * 2 / teeth;
  c.beginPath();
  for (let k = 0; k < teeth; k++) {
    const a = rot + k * step;
    for (const [da, rr] of [[0.12, ri], [0.2, r], [0.5, r], [0.58, ri]]) { const an = a + da * step, X = x + Math.cos(an) * rr, Y = y + Math.sin(an) * rr; if (!k && da === 0.12) c.moveTo(X, Y); else c.lineTo(X, Y); }
  }
  c.closePath();
  const r0 = r * 0.26, r1 = r * 0.7, ss = Math.PI * 2 / spokes, gap = Math.min(0.5, 0.1 * 6 / spokes + 0.06);
  for (let k = 0; k < spokes; k++) {
    const a0 = rot + k * ss + gap, a1 = rot + (k + 1) * ss - gap;
    c.moveTo(x + Math.cos(a0) * r1, y + Math.sin(a0) * r1); c.arc(x, y, r1, a0, a1); c.arc(x, y, r0, a1, a0, true); c.closePath();
  }
  c.moveTo(x + r * 0.09, y); c.arc(x, y, r * 0.09, 0, Math.PI * 2);
}
function build(i) {
  const P = PAL[i], R = P.R, h3 = h => hexRgb(h), A = {};
  const dark = t => mixH(P.tint, '#000000', t), toward = t => mixH(P.tint, P.glow, t);
  A.ridge1 = [toward(0.55), toward(0.85)]; A.ridge2 = [toward(0.22), toward(0.55)];
  // ---- sky (half resolution: it is all soft gradient) ----
  A.sky = mk(960, 540); {
    const c = A.sky.getContext('2d'); c.scale(0.5, 0.5);
    const g = c.createLinearGradient(0, 0, 0, SH);
    SKY_O.forEach((o, k) => g.addColorStop(o, R[k]));
    g.addColorStop(0.77, mixH(R[6], P.tint, 0.22)); g.addColorStop(0.83, P.tint); g.addColorStop(0.92, dark(0.65)); g.addColorStop(1, dark(0.92));
    c.fillStyle = g; c.fillRect(0, 0, SW, SH);
    c.globalCompositeOperation = 'screen';
    const k = P.disc ? 1 : 0.75, rg = c.createRadialGradient(P.lx, P.ly, 0, P.lx, P.ly, 1050);
    rg.addColorStop(0, rgba(P.hi, 0.95 * k)); rg.addColorStop(0.14, rgba(P.mid, 0.55 * k)); rg.addColorStop(0.4, rgba(P.lo, 0.22 * k)); rg.addColorStop(1, rgba(P.tint, 0));
    c.fillStyle = rg; c.fillRect(0, 0, SW, SH);
    c.save(); c.translate(P.lx, Math.max(P.ly + 40, 700)); c.scale(4.5, 0.35);
    const hz = c.createRadialGradient(0, 0, 0, 0, 0, 260); hz.addColorStop(0, rgba(P.mid, 0.6)); hz.addColorStop(1, rgba(P.lo, 0)); c.fillStyle = hz; c.fillRect(-300, -300, 600, 600); c.restore();
    c.globalCompositeOperation = 'source-over';
    if (P.disc) {
      c.save(); c.shadowColor = rgba(P.mid, 1); c.shadowBlur = 90;
      const dg = c.createRadialGradient(P.lx - 20, P.ly - 30, 0, P.lx, P.ly, P.lr);
      dg.addColorStop(0, P.disc[0]); dg.addColorStop(0.6, P.disc[1]); dg.addColorStop(0.9, P.disc[2]); dg.addColorStop(1, P.disc[3]);
      c.fillStyle = dg; c.beginPath(); c.arc(P.lx, P.ly, P.lr, 0, Math.PI * 2); c.fill(); c.restore();
    }
  }
  if (P.clock) {      // the light is the great clock's face: rings, hour marks and a ring of minute pips
    {
      const ink = mixH(P.tint, '#000000', 0.35), r = P.lr; A.dial = mk(r * 2 + 20, r * 2 + 20); const c = A.dial.getContext('2d');
      c.save(); c.translate(r + 10, r + 10); c.strokeStyle = ink; c.fillStyle = ink; c.globalAlpha = 0.82;
      c.lineWidth = 5; c.beginPath(); c.arc(0, 0, r * 0.965, 0, 7); c.stroke(); c.lineWidth = 2; c.beginPath(); c.arc(0, 0, r * 0.74, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, r * 0.3, 0, 7); c.stroke();
      for (let k = 0; k < 60; k++) { c.save(); c.rotate(k * Math.PI / 30); if (k % 5 === 0) { const big = k % 15 === 0; c.beginPath(); c.moveTo(-(big ? 7 : 4.5), -r * 0.93); c.lineTo(big ? 7 : 4.5, -r * 0.93); c.lineTo(big ? 3 : 2, -r * 0.76); c.lineTo(-(big ? 3 : 2), -r * 0.76); c.closePath(); c.fill(); } else c.fillRect(-1, -r * 0.93, 2, 8); c.restore(); }
      c.globalAlpha = 0.5; for (let k = 0; k < 12; k++) { c.save(); c.rotate(k * Math.PI / 6 + Math.PI / 12); c.fillRect(-0.8, -r * 0.72, 1.6, r * 0.4); c.restore(); }
      c.restore();
    }
  }
  if (P.clock) {      // a wheel of the works, turned live behind the viaduct
    const r = 230, C = mk(r * 2 + 24, r * 2 + 24), c = C.getContext('2d'); c.translate(r + 12, r + 12);
    const g = c.createLinearGradient(0, -r, 0, r); g.addColorStop(0, dark(0.12)); g.addColorStop(1, toward(0.28)); c.fillStyle = g;
    cogPath(c, 0, 0, r, 20, 0, 6); c.fill('evenodd');
    const src = mk(C.width, C.height); src.getContext('2d').drawImage(C, 0, 0);
    rimOnto(C, src, rgba(P.mid, 0.75), -2, 2, 1);
    A.wheel = C;
  }
  // ---- the observatory's sky: a field of stars and a slow aurora ----
  if (P.astral) {
    A.aurora = mk(1024, 320); A.starsTex = mk(1024, 320); const c = A.aurora.getContext('2d'), c2 = A.starsTex.getContext('2d'), n1 = noise1(91), n2 = noise1(57), rs = mulberry32(404);
    for (let k = 0; k < 420; k++) { const c = c2; c.fillStyle = `rgba(255,${(232 + rs() * 22) | 0},255,${(0.3 + rs() * 0.65).toFixed(2)})`; c.beginPath(); c.arc(rs() * 1024, rs() * 300, 0.5 + rs() * 1.1, 0, 7); c.fill(); }
    c.globalCompositeOperation = 'lighter';
    for (let x = 0; x < 1024; x += 3) {
      const u = x / 1024 * Math.PI * 2, d = 0.5 + 0.5 * Math.sin(u * 3 + 4 * fbm(n1, x / 120, 3)), top = 30 + 60 * (0.5 + 0.5 * Math.sin(u * 2 + 1.3)) + 30 * fbm(n2, x / 60, 2), L = 90 + 130 * d;
      const g = c.createLinearGradient(0, top, 0, top + L); g.addColorStop(0, 'rgba(110,255,200,0)'); g.addColorStop(0.2, `rgba(110,255,200,${(0.3 * d).toFixed(3)})`); g.addColorStop(0.6, `rgba(150,130,255,${(0.18 * d).toFixed(3)})`); g.addColorStop(1, 'rgba(170,110,255,0)');
      c.fillStyle = g; c.fillRect(x, top, 3, L);
    }
  }
  // ---- three cloud decks, lit from below ----
  A.bands = [
    cloudBand(11 + i, { n: 260, yc: 62, th: 120, r0: 14, r1: 58, st: 1.25, top: h3(R[0]), bot: h3(R[2]), lit: h3(R[3]) }),
    cloudBand(23 + i, { n: 200, yc: 172, th: 64, r0: 9, r1: 32, st: 2.4, top: h3(R[1]), bot: h3(R[3]), lit: h3(R[6]) }),
    cloudBand(37 + i, { n: 120, yc: 268, th: 38, r0: 5, r1: 15, st: 5.5, top: h3(R[2]), bot: h3(R[4]), lit: h3(R[7]) }),
  ];
  A.cloudC = mk(960, 540);
  // ---- crag and bell tower ----
  A.tower = mk(560, 720); {
    const c = A.tower.getContext('2d'); c.translate(-1000, -230);
    const rr = mulberry32(77);
    const cp = [[1030, 950], [1062, 800], [1090, 768], [1104, 742], [1126, 726], [1140, 700], [1162, 690], [1176, 664], [1198, 650], [1214, 634], [1230, 630], [1284, 630], [1300, 640], [1316, 652], [1332, 676], [1350, 686], [1366, 708], [1388, 720], [1406, 744], [1430, 760], [1462, 800], [1500, 950]];
    const pts = []; for (let k = 0; k < cp.length - 1; k++) { const a = cp[k], b = cp[k + 1]; for (let m = 0; m < 3; m++) { const t = m / 3; pts.push(V(a[0] + (b[0] - a[0]) * t + (m ? (rr() - 0.5) * 6 : 0), a[1] + (b[1] - a[1]) * t + (m ? (rr() - 0.5) * 7 : 0))); } } pts.push(V(1500, 950));
    const cg = c.createLinearGradient(0, 630, 0, 820); cg.addColorStop(0, dark(0.35)); cg.addColorStop(1, P.tint);
    c.save(); c.shadowColor = rgba(P.mid, 0.85); c.shadowBlur = 16; c.fillStyle = dark(0.35); fillPoly(c, pts); c.restore();
    c.fillStyle = cg; fillPoly(c, pts);
    const tower = c => {
      c.beginPath(); c.rect(TX - 32, 450, 64, 215);
      c.moveTo(TX - 42, 632); c.lineTo(TX - 42, 512); c.lineTo(TX - 32, 498); c.lineTo(TX - 32, 632);
      c.moveTo(TX + 42, 632); c.lineTo(TX + 42, 512); c.lineTo(TX + 32, 498); c.lineTo(TX + 32, 632);
      c.rect(TX - 38, 442, 76, 10); c.rect(TX - 28, 372, 56, 72); c.rect(TX - 36, 364, 72, 9);
      c.moveTo(TX - 36, 365); c.lineTo(TX - 31, 336); c.lineTo(TX - 26, 365);
      c.moveTo(TX + 26, 365); c.lineTo(TX + 31, 336); c.lineTo(TX + 36, 365);
      c.moveTo(TX - 26, 365); c.lineTo(TX, 262); c.lineTo(TX + 26, 365);
      c.moveTo(TX - 8, 320); c.lineTo(TX - 8, 306); c.lineTo(TX - 2, 300); c.lineTo(TX - 2, 320);
      c.fill();
      c.fillRect(TX - 1, 244, 2, 22); c.beginPath(); c.arc(TX, 262, 3, 0, 7); c.fill(); c.beginPath(); c.arc(TX, 244, 2.5, 0, 7); c.fill();
    };
    c.save(); c.shadowColor = rgba(P.hi, 1); c.shadowBlur = 30; c.fillStyle = dark(0.38); tower(c); c.shadowBlur = 12; tower(c); c.restore();
    c.fillStyle = dark(0.4); tower(c);
    c.save(); c.shadowColor = rgba(P.mid, 0.6); c.shadowBlur = 10; c.fillStyle = cg; fillPoly(c, pts); c.restore();
  }
  // ---- a far viaduct (a tile that repeats), with a broken span ----
  A.via = mk(VIA_W, 240); {
    const c = A.via.getContext('2d'), y0 = 670;
    c.translate(0, -y0);
    const g = c.createLinearGradient(0, 680, 0, 860); g.addColorStop(0, dark(0.18)); g.addColorStop(1, toward(0.3));
    c.fillStyle = g; c.beginPath(); c.moveTo(0, 690);
    for (let x = 0; x < 1680; x += 18) { c.lineTo(x, 690); c.lineTo(x, 682); c.lineTo(x + 10, 682); c.lineTo(x + 10, 690); }
    c.lineTo(1688, 694); c.lineTo(1698, 706); c.lineTo(1684, 722); c.lineTo(1706, 744); c.lineTo(1692, 770); c.lineTo(1724, 800); c.lineTo(1718, 910);
    c.lineTo(1880, 910); c.lineTo(1874, 812); c.lineTo(1896, 790); c.lineTo(1888, 760); c.lineTo(1910, 736); c.lineTo(1904, 712); c.lineTo(1924, 698); c.lineTo(1940, 690); c.lineTo(VIA_W, 690);
    c.lineTo(VIA_W, 910); c.lineTo(0, 910); c.closePath(); c.fill();
    c.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 12; k++) { const cx = 70 + k * 140; c.beginPath(); c.moveTo(cx - 50, 910); c.lineTo(cx - 50, 770); c.arc(cx, 770, 50, Math.PI, 0); c.lineTo(cx + 50, 910); c.closePath(); c.fill(); }
    c.globalCompositeOperation = 'source-over';
    rimOnto(A.via, A.via, rgba(P.mid, 0.6), -1.5, 1.5, 1);
  }
  // ---- the near gothic arcade (a tile of three bays: whole, broken high, fallen) ----
  A.arc = mk(ARC_W, 900); {
    const c = A.arc.getContext('2d'), rr = mulberry32(5 + i);
    const g = c.createLinearGradient(0, 0, 0, 840); g.addColorStop(0, dark(0.8)); g.addColorStop(0.6, dark(0.7)); g.addColorStop(1, dark(0.52));
    c.fillStyle = g;
    const top = x => { // the ruined top edge: high over the first bay, lower over the second, gone over the third
      const b = Math.floor(x / 330), u = (x % 330) / 330;
      const base = b === 0 ? 40 : b === 1 ? 170 : 470, sag = b === 2 ? 0 : Math.sin(u * Math.PI) * (b === 0 ? 70 : 60);
      return base + sag + (rr() - 0.5) * 26;
    };
    c.beginPath(); c.moveTo(0, 900);
    for (let x = 0; x <= ARC_W; x += 22) c.lineTo(x, x === 0 || x >= ARC_W - 1 ? 40 + (x ? 0 : 0) : top(x));
    c.lineTo(ARC_W, 40); c.lineTo(ARC_W, 900); c.closePath(); c.fill();
    c.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 3; k++) { const xl = k * 330 + PW / 2, xr = (k + 1) * 330 - PW / 2; c.beginPath(); pointedArch(c, xl, xr, SPRING, 900, 1.25); c.fill(); }
    c.fillRect(660 + PW / 2, 0, 330 - PW, SPRING);      // the fallen bay is open to the sky
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = g;
    // stubs of the fallen arch, and a fragment hanging from the next bay
    c.beginPath(); c.moveTo(660 + PW / 2, SPRING); c.quadraticCurveTo(660 + PW / 2 + 6, SPRING - 70, 660 + PW / 2 + 40, SPRING - 112); c.lineTo(660 + PW / 2 + 52, SPRING - 92); c.lineTo(660 + PW / 2 + 30, SPRING - 60); c.lineTo(660 + PW / 2 + 22, SPRING); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(ARC_W - PW / 2, SPRING); c.quadraticCurveTo(ARC_W - PW / 2 - 4, SPRING - 50, ARC_W - PW / 2 - 26, SPRING - 80); c.lineTo(ARC_W - PW / 2 - 36, SPRING - 58); c.lineTo(ARC_W - PW / 2 - 14, SPRING); c.closePath(); c.fill();
    // pillars
    for (const x of [0, 330, 660, 990]) {
      const w = PW;
      c.fillRect(x - w * 0.74, 866, w * 1.48, 34); c.fillRect(x - w * 0.62, 854, w * 1.24, 14);
      c.fillRect(x - w / 2, SPRING + 24, w, 836 - SPRING);
      fillPoly(c, [V(x - w * 0.5, SPRING + 26), V(x - w * 0.82, SPRING + 6), V(x + w * 0.82, SPRING + 6), V(x + w * 0.5, SPRING + 26)]);
      c.fillRect(x - w * 0.9, SPRING - 4, w * 1.8, 11);
    }
    c.globalCompositeOperation = 'source-atop';
    for (let y = 40; y < 900; y += 30) { c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(0, y, ARC_W, 1); }
    c.globalCompositeOperation = 'source-over';
    const rim = c.createLinearGradient(0, 0, 0, 900); rim.addColorStop(0, P.lo); rim.addColorStop(0.55, P.mid); rim.addColorStop(0.8, P.hi); rim.addColorStop(1, P.mid);
    const src = mk(ARC_W, 900); src.getContext('2d').drawImage(A.arc, 0, 0);
    rimOnto(A.arc, src, rim, -2.4, 2, 0.8);
    rimOnto(A.arc, src, rim, 2.4, 2, 0.55);
  }
  // ---- fog ----
  A.fogFar = tint(fogBase[0], P.glow); A.fogMid = tint(fogBase[1], mixH(P.tint, P.R[5], 0.6)); A.fogNear = tint(fogBase[0], mixH(P.tint, '#ffffff', 0.08)); A.fogLow = tint(fogBase[1], toward(0.25));
  return A;
}
const cache = new Map();
function assets(i) {
  if (!fogBase.length) fogBase.push(fogTex(3, 1024, 100, 140), fogTex(17, 1024, 100, 140));
  let A = cache.get(i);
  if (!A) { A = build(i); cache.set(i, A); if (cache.size > 3) cache.delete(cache.keys().next().value); }
  else { cache.delete(i); cache.set(i, A); }
  return A;
}

// the act weights behind the current sky: [[actIndex, weight]] in draw order
function weights(A) { return A.layers.map(([L, w]) => [ACTS.indexOf(L), w]); }
// one palette mixed from those weights (for rims, ridges, rays)
const palM = { k: '', o: null };
function palOf(A) {
  const ws = weights(A), a = PAL[ws[0][0]];
  if (ws.length < 2) return a;
  const b = PAL[ws[1][0]], t = ws[1][1], mk_ = ws[0][0] + ',' + ws[1][0] + ',' + t;
  if (palM.k === mk_) return palM.o;
  const o = {}; palM.k = mk_; palM.o = o;
  for (const k of ['tint', 'glow', 'hi', 'mid', 'lo', 'deck', 'fg']) o[k] = mixH(a[k], b[k], t);
  for (const k of ['lx', 'ly', 'rays']) o[k] = a[k] + (b[k] - a[k]) * t;
  return o;
}
function pxSpace() { setUnits(); ctx.scale(1 / K, 1 / K); }
// a layer's view: f = how much of the duel zoom it takes (0: none, like the far sky; 1: all, like the floor)
function view(f) {
  const V = camView(), z = 1 + (V.z - 1) * f;
  return { z, ex: -V.x * K * f * z + shX * K * f, ey: -V.y * K * f * z + shY * K * f };
}
function layer(f) { const v = view(f); rawSetTransform(v.z, 0, 0, v.z, v.ex, v.ey); return v; }
function occLayer(v) { oX.setTransform(v.z / RQ, 0, 0, v.z / RQ, v.ex / RQ, v.ey / RQ); }
const F_SKY = 0.1, F_RIDGE = 0.18, F_VIA = 0.4, F_ARC = 0.7;

// ---------- god rays (quarter resolution) ----------
const RQ = 4, QW = SW / RQ, QH = SH / RQ;
const occC = mk(QW, QH), oX = occC.getContext('2d'), maskC = mk(QW, QH), mX = maskC.getContext('2d'), raysC = mk(QW, QH), rX = raysC.getContext('2d');

// ---------- embers drifting up through the air ----------
const PR = mulberry32(2024), embers = [];
const emberS = mk(64, 64); { const c = emberS.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,244,210,1)'); g.addColorStop(0.12, 'rgba(255,196,96,0.95)'); g.addColorStop(0.38, 'rgba(255,100,40,0.35)'); g.addColorStop(1, 'rgba(255,60,20,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }
function newEmber(init) { return { x: PR() * SW, y: init ? PR() * SH : SH + PR() * 60, vx: 8 + PR() * 30, vy: -(18 + PR() * 50), s: 0.5 + PR() * 1.6, ph: PR() * 6.28 }; }
for (let k = 0; k < 60; k++) embers.push(newEmber(true));
let lastTick = -1;

function drawFog(tex, y, speed, par, alpha, t) {
  if (!dbg.fog) return;
  const w = tex.width * 2, off = ((t * speed + camX * K * par) % w + w) % w;
  ctx.globalAlpha = alpha; ctx.drawImage(tex, -off, y, w, tex.height * 2); ctx.drawImage(tex, w - off, y, w, tex.height * 2); ctx.globalAlpha = 1;
}
function tileX(par, w) { return -(((camX * K * par) % w) + w) % w; }

// =====================================================================
//  THE BACKDROP: sky, clouds, ridges, tower, viaduct, arcade, fog, god rays
// =====================================================================
function backdrop(A) {
  const t = tick / 60, ws = weights(A), P = palOf(A);
  const vSky = layer(F_SKY);
  // sky and clouds, act by act (a blend draws the second act over the first)
  ws.forEach(([ai, w], n) => {
    const S = assets(ai);
    ctx.globalAlpha = n ? w : 1;
    ctx.fillStyle = PAL[ai].R[0]; ctx.fillRect(0, 0, SW, OY);
    if (dbg.sky) ctx.drawImage(S.sky, 0, OY, SW, SH);
    const ka = cl((w - 0.46) / 0.1, 0, 1);      // the clock belongs to its own act: it does not ghost into the skies either side
    if (PAL[ai].clock && dbg.sky && ka > 0) {
      const Q = PAL[ai], r = Q.lr, ink = mixH(Q.tint, '#000000', 0.45), tw = (tick % 60) < 7 ? Math.sin((tick % 60) / 7 * Math.PI) * 0.035 : 0;
      ctx.globalAlpha = ka; ctx.drawImage(S.dial, Q.lx - r - 10, Q.ly + OY - r - 10);
      ctx.save(); ctx.translate(Q.lx, Q.ly + OY); ctx.fillStyle = ink;
      const hand = (ang, len, wd, tail) => { ctx.save(); ctx.rotate(ang); ctx.beginPath(); ctx.moveTo(-wd, tail); ctx.lineTo(-wd * 0.9, -len * 0.62); ctx.lineTo(-wd * 2.1, -len * 0.7); ctx.lineTo(0, -len); ctx.lineTo(wd * 2.1, -len * 0.7); ctx.lineTo(wd * 0.9, -len * 0.62); ctx.lineTo(wd, tail); ctx.closePath(); ctx.fill(); ctx.restore(); };
      hand(-0.035, r * 0.52, 7, 26); hand(-0.105 + tw, r * 0.84, 4.5, 40);
      ctx.beginPath(); ctx.arc(0, 0, 13, 0, 7); ctx.fill(); ctx.restore(); ctx.globalAlpha = n ? w : 1;
    }
    if (S.aurora && dbg.sky) {
      const al = n ? w : 1; ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = al * (0.8 + 0.2 * Math.sin(t * 0.9)); ctx.drawImage(S.starsTex, 0, OY, SW, 640);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = al;
    }
    const ck = (tick / 3 | 0) + ':' + Math.round(camX * K);
    if (S.cloudK !== ck) { S.cloudK = ck;   // clouds crawl under a pixel per update, so 20 refreshes a second look identical
    const cx = S.cloudX || (S.cloudX = S.cloudC.getContext('2d'));
    cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = 1; cx.clearRect(0, 0, 960, 540);
    for (const [b, v, a, par] of [[S.bands[0], 2.2, 1, 0.01], [S.bands[1], 4.5, 0.95, 0.02], [S.bands[2], 7.5, 0.88, 0.035]]) {
      const off = ((t * v + camX * K * par * 0.5) % CBW + CBW) % CBW; cx.globalAlpha = a; cx.drawImage(b, -off, 0); cx.drawImage(b, CBW - off, 0);
    }
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-atop';
    const cg = cx.createRadialGradient(PAL[ai].lx / 2, PAL[ai].ly / 2, 0, PAL[ai].lx / 2, PAL[ai].ly / 2, 420);
    cg.addColorStop(0, rgba(PAL[ai].mid, 0.75)); cg.addColorStop(0.35, rgba(PAL[ai].lo, 0.3)); cg.addColorStop(1, rgba(PAL[ai].lo, 0));
    cx.fillStyle = cg; cx.fillRect(0, 0, 960, 540); cx.globalCompositeOperation = 'source-over'; }
    ctx.globalAlpha = n ? w : 1;
    if (dbg.clouds) ctx.drawImage(S.cloudC, 0, OY, SW, SH);
    if (S.aurora && dbg.sky) {      // the aurora hangs in front of the cloud decks
      const al = n ? w : 1; ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = al * (0.8 + 0.15 * Math.sin(t * 0.5)); ctx.drawImage(S.aurora, 0, OY - 20, SW, 640);
      ctx.globalAlpha = al * 0.45; ctx.drawImage(S.aurora, Math.sin(t * 0.23) * 40 - 40, OY - 10, SW + 80, 660);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = al;
    }
  });
  ctx.globalAlpha = 1;
  // the light shimmers
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.07 + 0.03 * Math.sin(t * 0.9);
  const sg = ctx.createRadialGradient(P.lx, P.ly + OY, 0, P.lx, P.ly + OY, 420); sg.addColorStop(0, P.hi); sg.addColorStop(1, rgba(P.lo, 0));
  ctx.fillStyle = sg; ctx.fillRect(P.lx - 420, P.ly + OY - 420, 840, 840);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  setUnits(); drawLightning(); layer(F_SKY);
  // two mountain ridges, low where the light is so it shows through
  const ridge = (seed, base, amp, freq, valley, par, top, bot, y0, y1, alpha) => {
    const off = camX * K * par, n = ridgeN[seed] || (ridgeN[seed] = noise1(seed)), key = off.toFixed(1) + ':' + P.lx.toFixed(1);
    let rp = ridgeP[seed];
    if (!rp || rp.key !== key) {
      const path = new Path2D(); path.moveTo(-10, SH);
      for (let x = -10; x <= SW + 10; x += 6) {
        const f = fbm(n, (x + off) * freq, 5), r = 1 - Math.abs(f * 2 - 1), v = 0.55 * f + 0.45 * r, a = amp * (1 - valley * Math.exp(-Math.pow((x - P.lx) / 280, 2)));
        path.lineTo(x, base - a * v);
      }
      path.lineTo(SW + 10, SH); path.closePath();
      rp = ridgeP[seed] = { key, path };
    }
    const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, top); g.addColorStop(1, bot);
    ctx.globalAlpha = alpha; ctx.fillStyle = g; ctx.fill(rp.path); ctx.globalAlpha = 1;
  };
  const toward = k => mixH(P.tint, P.glow, k);
  if (dbg.ridges) ridge(5, 742 + OY, 210, 0.0032, 0.55, 0.04, toward(0.55), toward(0.85), 560 + OY, 780 + OY, 0.8);
  layer(F_RIDGE);
  if (dbg.ridges) ridge(9, 772 + OY, 140, 0.0058, 0.35, 0.09, toward(0.22), toward(0.55), 640 + OY, 800 + OY, 1);
  // crag, tower and the lit belfry
  layer(F_SKY);
  ws.forEach(([ai, w], n) => { ctx.globalAlpha = n ? w : 1; if (dbg.tower) ctx.drawImage(assets(ai).tower, 1000, 230 + OY); });
  ctx.globalAlpha = 1;
  { const f = 0.75 + 0.15 * Math.sin(t * 5.1) + 0.1 * Math.sin(t * 12.7);
    ctx.save(); ctx.translate(0, OY);
    ctx.fillStyle = `rgba(255,${(150 + 40 * f) | 0},80,${0.9 * f})`; for (const x0 of [TX - 21, TX + 5]) { lancet(ctx, x0, 16, 436, 384); ctx.fill(); }
    ctx.fillStyle = mixH(P.tint, '#000000', 0.5);
    for (const x0 of [TX - 21, TX + 5]) { const bx = x0 + 8; ctx.beginPath(); ctx.moveTo(bx - 6, 416); ctx.quadraticCurveTo(bx - 5, 400, bx, 399); ctx.quadraticCurveTo(bx + 5, 400, bx + 6, 416); ctx.lineTo(bx + 7, 419); ctx.lineTo(bx - 7, 419); ctx.closePath(); ctx.fill(); }
    ctx.globalCompositeOperation = 'lighter'; const bg = ctx.createRadialGradient(TX, 410, 0, TX, 410, 80); bg.addColorStop(0, `rgba(255,160,80,${0.3 * f})`); bg.addColorStop(1, 'rgba(255,100,50,0)'); ctx.fillStyle = bg; ctx.fillRect(TX - 80, 330, 160, 160);
    ctx.restore(); }
  const S0 = assets(ws[ws.length > 1 && ws[1][1] > 0.5 ? 1 : 0][0]);
  layer(F_RIDGE); drawFog(S0.fogFar, 600 + OY, 9, 0.06, 0.5, t);
  // the far viaduct
  const vVia = layer(F_VIA);
  const vx = tileX(0.22, VIA_W);
  ws.forEach(([ai, w], n) => {      // the great wheels of the works turn behind the viaduct
    const wh = assets(ai).wheel, ka = cl((w - 0.46) / 0.1, 0, 1); if (!wh || !dbg.via || ka <= 0) return;
    ctx.globalAlpha = ka;
    for (let x = vx; x < SW + 400; x += VIA_W) for (const [ox, oy, sc, sp] of [[330, 726, 1, 0.1], [742, 792, 0.62, -0.161], [1420, 700, 1.18, 0.085]]) {
      ctx.save(); ctx.translate(x + ox, oy + OY); ctx.rotate(t * sp); ctx.scale(sc, sc); ctx.drawImage(wh, -wh.width / 2, -wh.height / 2); ctx.restore();
    }
  });
  ws.forEach(([ai, w], n) => { ctx.globalAlpha = n ? w : 1; const v = assets(ai).via; if (dbg.via) for (let x = vx; x < SW; x += VIA_W) ctx.drawImage(v, x, 670 + OY); });
  ctx.globalAlpha = 1;
  layer(F_VIA); drawFog(S0.fogMid, 690 + OY, 14, 0.15, 0.5, t);
  // the near arcade
  const vArc = layer(F_ARC);
  const ax = tileX(0.45, ARC_W);
  ws.forEach(([ai, w], n) => { ctx.globalAlpha = n ? w : 1; const a = assets(ai).arc; if (dbg.arc) for (let x = ax - ARC_W; x < SW; x += ARC_W) ctx.drawImage(a, x, 0); });
  ctx.globalAlpha = 1;
  layer(F_ARC); drawFog(S0.fogNear, 720 + OY, 20, 0.3, 0.45, t);
  // god rays: light around the source, minus clouds and everything standing in front of it, smeared outward
  if (P.rays > 0.02 && dbg.rays) {
    const sx = (P.lx * vSky.z + vSky.ex) / RQ, sy = ((P.ly + OY) * vSky.z + vSky.ey) / RQ, v1 = view(1);
    const rk = [sx, sy, vSky.z, vVia.ex, vVia.ey, vArc.z, vArc.ex, vArc.ey, v1.ey, vx, ax, S0.cloudK, ws.map(w => w[0] + ':' + w[1]).join('/'), P.hi, P.mid].join(',');
    if (rk !== raysK) { raysK = rk;
    oX.setTransform(1, 0, 0, 1, 0, 0); oX.clearRect(0, 0, QW, QH);
    occLayer(vSky); oX.drawImage(S0.tower, 1000, 230 + OY);
    occLayer(vVia); for (let x = vx; x < SW; x += VIA_W) oX.drawImage(S0.via, x, 670 + OY);
    occLayer(vArc); for (let x = ax - ARC_W; x < SW; x += ARC_W) oX.drawImage(S0.arc, x, 0);
    occLayer(v1); oX.fillStyle = '#000'; oX.fillRect(-SW, GROUND * K, SW * 3, SH);
    mX.globalCompositeOperation = 'source-over'; mX.globalAlpha = 1; mX.clearRect(0, 0, QW, QH);
    const lg = mX.createRadialGradient(sx, sy, 0, sx, sy, 130);
    lg.addColorStop(0, rgba(P.hi, 1)); lg.addColorStop(0.25, rgba(P.mid, 0.75)); lg.addColorStop(0.6, rgba(P.lo, 0.25)); lg.addColorStop(1, rgba(P.lo, 0));
    mX.fillStyle = lg; mX.fillRect(0, 0, QW, QH);
    mX.globalCompositeOperation = 'destination-out'; mX.globalAlpha = 0.85; mX.drawImage(S0.cloudC, 0, OY / RQ, QW, QH); mX.globalAlpha = 1; mX.drawImage(occC, 0, 0);
    rX.globalCompositeOperation = 'source-over'; rX.globalAlpha = 1; rX.clearRect(0, 0, QW, QH); rX.globalCompositeOperation = 'lighter';
    const NN = 24; for (let k = 0; k < NN; k++) { const s = 1 + k * 0.07; rX.globalAlpha = 0.12 * (1 - k / NN); rX.drawImage(maskC, sx - sx * s, sy - sy * s, QW * s, QH * s); }
    }
    rawSetTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (0.42 + 0.06 * Math.sin(t * 0.7)) * P.rays; ctx.drawImage(raysC, 0, 0, SW, SH);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  setUnits();
}
// the light pooled on the floor: a soft sheen on the stone under the light, so the bottom of the frame isn't a black slab
function floor(A) {
  const P = palOf(A), vs = view(F_SKY), v1 = view(1), lx = P.lx * vs.z + vs.ex, fy = GROUND * K * v1.z + v1.ey;
  if (fy >= SH) return;
  rawSetTransform(1, 0, 0, 1, 0, 0);
  ctx.save(); ctx.translate(lx, fy); ctx.scale(1, 0.2);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1100);
  g.addColorStop(0, rgba(P.mid, 0.34)); g.addColorStop(0.35, rgba(P.lo, 0.16)); g.addColorStop(1, rgba(P.lo, 0));
  ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = g; ctx.fillRect(-lx - 10, 0, SW + 20, (SH - fy) * 5 + 10);
  ctx.restore(); ctx.globalCompositeOperation = 'source-over';
  setUnits();
}
const ridgeN = {}, ridgeP = {};
let raysK = '';
const dbg = { sky: 1, clouds: 1, ridges: 1, tower: 1, via: 1, arc: 1, fog: 1, rays: 1, embers: 1 };
// low mist over the floor and embers in the air, in front of everyone
function front(A) {
  const t = tick / 60, ws = weights(A), S0 = assets(ws[ws.length > 1 && ws[1][1] > 0.5 ? 1 : 0][0]);
  pxSpace();
  drawFog(S0.fogLow, 840 + OY, 26, 0.6, 0.28, t);
  const dt = lastTick < 0 ? 0 : cl((tick - lastTick) / 60, 0, 0.1); lastTick = tick;
  ctx.globalCompositeOperation = 'lighter';
  if (dbg.embers) for (const e of embers) {
    e.x += (e.vx + Math.sin(t * 1.3 + e.ph) * 14) * dt; e.y += e.vy * dt;
    if (e.y < -20 || e.x > SW + 20) Object.assign(e, newEmber(false));
    const fl = 0.55 + 0.45 * Math.sin(t * 6 + e.ph * 3), r = 6 * e.s;
    ctx.globalAlpha = 0.75 * fl; ctx.drawImage(emberS, e.x - r, e.y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  setUnits();
}

// =====================================================================
//  FIGURES: drawn from the game's own skeleton, in the mockup's shapes.
//  Pose coordinates are mockup pixels (a standing duelist is ~205px from head to heel).
// =====================================================================
function limbTaper(c, a, b, ra, rb, bulge = 1.1) {
  const d = sub(b, a), L = len(d); if (L < 0.5) { circ(c, a, Math.max(ra, rb)); return; }
  const u = mul(d, 1 / L), n = perp(u), m = mix(a, b, 0.42), rm = Math.max(ra, rb) * bulge;
  c.beginPath(); c.moveTo(a.x + n.x * ra, a.y + n.y * ra); c.quadraticCurveTo(m.x + n.x * rm, m.y + n.y * rm, b.x + n.x * rb, b.y + n.y * rb);
  c.lineTo(b.x - n.x * rb, b.y - n.y * rb); c.quadraticCurveTo(m.x - n.x * rm, m.y - n.y * rm, a.x - n.x * ra, a.y - n.y * ra); c.closePath(); c.fill();
  circ(c, a, ra); circ(c, b, rb);
}
function foot(c, A, T, d) {
  const f = norm(sub(T, A)), g = mul(perp(f), d), P = (fa, ga) => add(add(A, mul(f, fa)), mul(g, ga)), tl = len(sub(T, A));
  fillPoly(c, [P(-6, -6), P(-8, 3), P(-8, 10), P(-2, 10), P(2, 7), P(9, 9), add(T, mul(g, 3.5)), add(add(T, mul(f, 2)), mul(g, 1)), add(T, mul(g, -2.5)), P(tl * 0.4, -3.5), P(3, -6)]);
}
function legS(c, hip, kn, ft, toe, L, d) {
  const bk = L.bulk || 1; limbTaper(c, hip, kn, 11.5 * bk, 7.5 * bk, 1.12); limbTaper(c, kn, ft, 7.8 * bk, 5 * bk, 1.05);
  const u = norm(sub(ft, kn)), n = perp(u), cw = L.cuff || 12, a = add(kn, mul(u, -5)), b = add(kn, mul(u, 16));
  fillPoly(c, [add(a, mul(n, cw)), add(b, mul(n, 8)), add(b, mul(n, -8)), add(add(a, mul(n, -cw)), mul(u, -3))]);
  foot(c, ft, toe || add(ft, V(22 * d, 6)), d);
}
function arm(c, sh, el, ha, bk = 1) {
  circ(c, sh, 9 * bk); limbTaper(c, sh, el, 8 * bk, 6 * bk); limbTaper(c, el, ha, 6 * bk, 4.2 * bk);
  const u = norm(sub(ha, el)), n = perp(u), a = add(ha, mul(u, -19)), b = add(ha, mul(u, -3));
  fillPoly(c, [add(a, mul(n, 6.5)), add(b, mul(n, 10.5)), add(b, mul(n, -10.5)), add(a, mul(n, -6.5))]);
  circ(c, ha, 5.2);
}
function bodyFrame(P) { const pel = mix(P.hipF, P.hipB, 0.5), N = P.neck, u = norm(sub(N, pel)), n = mul(perp(u), P.dir), Ls = len(sub(N, pel)); return { pel, N, u, n, Ls, at: (s, o) => add(add(pel, mul(u, Ls * s)), mul(n, o)) }; }
function torso(c, P, L) {
  const F = bodyFrame(P), at = F.at, br = L.breath || 0, w = L.broad || 1;
  const pts = [at(1.0, 5 * w), at(0.93, 14 * w), at(0.72, (20 + br) * w), at(0.45, 15 * w), at(0.25, 13 * w), at(0.02, 16 * w), at(-0.06, 0), at(0.02, -17 * w), at(0.3, -13 * w), at(0.6, -15 * w), at(0.86, -16 * w), at(1.0, -6 * w)];
  c.beginPath(); const n = pts.length; c.moveTo((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
  for (let i = 1; i <= n; i++) { const p = pts[i % n], q = pts[(i + 1) % n]; c.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2); }
  c.closePath(); c.fill();
}
function groundClamp(pts, L) { if (L.ground !== undefined) for (const p of pts) p.y = Math.min(p.y, L.ground); return pts; }
function coat(c, P, L) {
  const d = P.dir, t = L.t, ph = L.ph || 0, k = L.coatLen || 1, g = L.gust || 0, F = bodyFrame(P), pel = F.pel, n = F.n, waist = F.at(0.3, 0);
  const s1 = Math.sin(t * 2.3 + ph), s2 = Math.sin(t * 3.1 + ph + 1.1), s3 = Math.sin(t * 4.2 + ph + 2.3);
  const W1 = add(waist, mul(n, 13)), W2 = add(waist, mul(n, -12));
  const F1 = add(mix(P.hipF, P.knF, 0.92 * k), mul(n, 9)), F2 = add(mix(P.hipF, P.knF, 0.96 * k), V(-3 * d, 10)), notch = add(pel, V(-d * 4, 34 * k));
  const B1 = add(pel, V(-d * (22 + 3 * s2), (66 + 3 * s1) * k)), B2 = add(pel, V(-d * (62 + 6 * s1 + 8 * g), (60 + 5 * s2) * k - 14 * g));
  const B3 = add(pel, V(-d * (92 + 8 * s2 + 12 * g), (34 + 6 * s3) * k - 10 * g)), B4 = add(pel, V(-d * (46 + 4 * s1), 4));
  groundClamp([W1, F1, F2, notch, B1, B2, B3, B4, W2], L);
  const cf = add(mix(W1, F1, 0.5), mul(n, 6)), cb = add(mix(B1, B2, 0.5), V(0, 7)), ct = add(mix(B3, B4, 0.5), V(0, -8 + 3 * s1));
  if (L.ground !== undefined) cb.y = Math.min(cb.y, L.ground);
  c.beginPath(); c.moveTo(W1.x, W1.y); c.quadraticCurveTo(cf.x, cf.y, F1.x, F1.y); c.lineTo(F2.x, F2.y); c.lineTo(notch.x, notch.y); c.lineTo(B1.x, B1.y);
  if (L.tatter) {   // a ragged hem: strips torn up into the skirt of the coat
    for (let i = 1; i <= 7; i++) {
      const q = i / 7, m = 1 - q, x = m * m * B1.x + 2 * m * q * cb.x + q * q * B2.x, y = m * m * B1.y + 2 * m * q * cb.y + q * q * B2.y;
      if (i % 2 && i < 7) { c.lineTo(x + d * 2, y + 3); c.lineTo(x + d * 4, y - 9 - 5 * Math.abs(Math.sin(ph * 3 + i * 2.1))); } else c.lineTo(x, y);
    }
  } else c.quadraticCurveTo(cb.x, cb.y, B2.x, B2.y); c.lineTo(B3.x, B3.y); c.quadraticCurveTo(ct.x, ct.y, B4.x, B4.y); c.lineTo(W2.x, W2.y); c.closePath(); c.fill();
}
function robe(c, P, L) {   // a long robe to the ankles for hooded acolytes
  const d = P.dir, t = L.t, F = bodyFrame(P), sw = Math.sin(t * 2.1 + (L.ph || 0)) * 6 + (L.gust || 0) * 10;
  const a = F.at(0.45, 18), b = F.at(0.45, -18), fl = Math.max(P.ftF.y, P.ftB.y) - 4;
  c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(Math.max(P.ftF.x, P.ftB.x) * (d > 0 ? 1 : 0) + Math.min(P.ftF.x, P.ftB.x) * (d > 0 ? 0 : 1) + d * 14, fl);
  c.quadraticCurveTo((P.ftF.x + P.ftB.x) / 2 - d * 10 + sw, fl + 6, Math.min(P.ftF.x, P.ftB.x) * (d > 0 ? 1 : 0) + Math.max(P.ftF.x, P.ftB.x) * (d > 0 ? 0 : 1) - d * (26 + sw), fl - 2);
  c.lineTo(b.x, b.y); c.closePath(); c.fill();
}
function ribbon(c, s, dv, Lr, w, t, ph) {
  const N = 18, P = [], dn = norm(dv), nn = perp(dn);
  for (let i = 0; i <= N; i++) { const q = i / N, wv = Math.sin(t * 5.2 + ph - q * 5) * 7 * q + Math.sin(t * 8.3 + ph * 2 - q * 9) * 2 * q; P.push(add(add(s, mul(dn, Lr * q)), mul(nn, wv))); }
  const A = [], B = [];
  for (let i = 0; i <= N; i++) { const q = i / N, tg = norm(sub(P[Math.min(N, i + 1)], P[Math.max(0, i - 1)])), nr = perp(tg), ww = w * (1 - 0.5 * q) * 0.5; A.push(add(P[i], mul(nr, ww))); B.push(add(P[i], mul(nr, -ww))); }
  const tip = add(P[N], mul(norm(sub(P[N], P[N - 1])), -6));
  c.beginPath(); c.moveTo(A[0].x, A[0].y); for (const p of A) c.lineTo(p.x, p.y); c.lineTo(tip.x, tip.y); for (let i = N; i >= 0; i--) c.lineTo(B[i].x, B[i].y); c.closePath(); c.fill();
}
function sash(c, P, L) { const d = P.dir, F = bodyFrame(P), k = add(F.at(0.33, 0), mul(F.n, -11)); circ(c, k, 6); ribbon(c, k, V(-d, 0.3 - (L.gust || 0) * 0.2), 84, 7, L.t, 0); ribbon(c, k, V(-d, 0.58 - (L.gust || 0) * 0.2), 62, 6, L.t, 1.9); }
function cape(c, P, L) {
  const d = P.dir, t = L.t, ph = L.ph || 0, N = P.neck, b = -d, g = L.gust || 0;
  const s1 = Math.sin(t * 2.6 + ph), s2 = Math.sin(t * 3.4 + ph + 0.7), s3 = Math.sin(t * 4.4 + ph + 1.9), Q = (x, y) => V(N.x + x, N.y + y);
  const pts = groundClamp([Q(d * 8, 4), Q(b * 10, -2), Q(b * (40 + 4 * s1 + 6 * g), 12 + 3 * s2 - 6 * g), Q(b * (74 + 8 * s1 + 10 * g), 38 + 5 * s2 - 12 * g), Q(b * (62 + 6 * s2 + 8 * g), 54 + 4 * s3 - 8 * g), Q(b * (52 + 5 * s3), 50), Q(b * (48 + 5 * s1), 70 + 3 * s2), Q(b * (34 + 3 * s2), 60), Q(b * (26 + 2 * s3), 80), Q(b * 12, 66), Q(d * 4, 60)], L);
  c.beginPath(); c.moveTo(pts[0].x, pts[0].y); c.quadraticCurveTo(N.x, N.y - 6, pts[1].x, pts[1].y); c.quadraticCurveTo(pts[2].x, pts[2].y - 6, pts[3].x, pts[3].y);
  for (let i = 4; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y); c.closePath(); c.fill();
}
// a rapier's scabbard slung from the hip: its tip pokes out behind the coat
function scabbard(c, P, L) {
  const d = P.dir, F = bodyFrame(P), a = F.at(0.2, -6), sw = Math.sin(L.t * 2.2 + 0.4) * 0.05 + (L.gust || 0) * 0.12;
  const u = norm(V(-d * Math.cos(0.2 - sw), Math.sin(0.2 - sw))), n = perp(u), b = add(a, mul(u, 124)), tip = add(b, mul(u, 7));
  const pts = groundClamp([add(a, mul(n, 3.6)), add(b, mul(n, 2.8)), tip, add(b, mul(n, -2.8)), add(a, mul(n, -3.6))], L);
  fillPoly(c, pts); circ(c, add(a, mul(u, 6)), 5); circ(c, add(b, mul(u, -3)), 3.6);
}
// a plated shoulder for the heavy foes
function pauldron(c, P) {
  const F = bodyFrame(P), ang = Math.atan2(F.n.y, F.n.x);
  for (const [o, rx, ry] of [[9, 23, 13], [-1, 20, 10], [-10, 16, 7]]) { const p = add(P.shF, mul(F.u, o)); c.beginPath(); c.ellipse(p.x, p.y, rx, ry, ang, 0, Math.PI * 2); c.fill(); }
}
// manacles with a length of broken chain swinging from each wrist
function chains(c, P, L) {
  c.save(); c.lineWidth = 3;
  const g = (L.gust || 0) * P.dir;
  [[P.haB, 13, 0], [P.haF, 9, 1.7]].forEach(([h, n, ph]) => {
    circ(c, h, 7);
    let p = h, ang = Math.PI / 2 + Math.sin(L.t * 2.4 + (L.ph || 0) + ph) * 0.32 - g * 0.5;
    for (let i = 0; i < n; i++) {
      const q = add(p, V(Math.cos(ang) * 6.5, Math.sin(ang) * 6.5));
      if (L.ground !== undefined && q.y > L.ground - 2) break;
      c.beginPath(); c.ellipse((p.x + q.x) / 2, (p.y + q.y) / 2, 4.4, i % 2 ? 1.2 : 2.8, ang, 0, Math.PI * 2); c.stroke();
      p = q; ang += Math.sin(L.t * 3.1 + i + ph) * 0.06 - g * 0.04;
    }
  });
  c.restore();
}
// a pale mask over the face, with a dark slit where the eye looks out
function mask(c, P, L) {
  c.save(); headLocal(c, P);
  c.fillStyle = mixH(L.mask, '#16121a', 0.42);
  c.beginPath(); c.moveTo(2, -11); c.quadraticCurveTo(12, -13, 13, -4); c.lineTo(16, 2); c.lineTo(12.5, 4); c.quadraticCurveTo(12, 10, 5, 12.5); c.quadraticCurveTo(0, 7, 1, -2); c.closePath(); c.fill();
  c.fillStyle = mixH(L.mask, '#ffffff', 0.2); c.globalAlpha *= 0.55; c.fillRect(3, -10.5, 8, 1.4); c.globalAlpha /= 0.55;
  c.fillStyle = '#040205'; c.beginPath(); c.ellipse(9, -2, 3.4, 1.5, -0.12, 0, Math.PI * 2); c.fill();
  c.restore();
}
// a gold buckle catching the light at the belt
function buckle(c, P, L) {
  const F = bodyFrame(P), b = F.at(0.26, 12.5 * (L.broad || 1)), u = F.u, n = F.n, Q = (x, y) => add(add(b, mul(u, y)), mul(n, x));
  c.fillStyle = '#b8862c'; fillPoly(c, [Q(-3, -4.6), Q(2.2, -4.6), Q(2.2, 4.6), Q(-3, 4.6)]);
  c.fillStyle = '#ffe08a'; fillPoly(c, [Q(-0.4, -3.6), Q(1.8, -3.6), Q(1.8, 0.6), Q(-0.4, 0.6)]);
}
function headLocal(c, P, extraTilt) { c.translate(P.head.x, P.head.y); c.scale(P.dir, 1); c.rotate((P.tilt || 0) + (extraTilt || 0)); }
function head(c, P, L) {
  const r = 13; c.save(); headLocal(c, P);
  c.beginPath(); c.arc(-1, -1, r, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.moveTo(2, -r * 0.95); c.lineTo(r * 0.92, -r * 0.4); c.lineTo(r * 1.0, -r * 0.05); c.lineTo(r * 1.4, r * 0.32); c.lineTo(r * 1.0, r * 0.46); c.lineTo(r * 1.06, r * 0.64); c.lineTo(r * 0.92, r * 0.84);
  if (L.beard === 'goatee') { c.lineTo(r * 1.1, r * 1.6); c.lineTo(r * 0.55, r * 1.05); } else { c.lineTo(r * 0.85, r * 1.15); c.lineTo(r * 0.3, r * 1.12); }
  c.lineTo(-r * 0.4, r * 0.85); c.closePath(); c.fill();
  if (L.beard) {
    c.lineWidth = 2.4; c.beginPath();
    if (L.beard === 'goatee') { c.moveTo(r * 0.98, r * 0.56); c.quadraticCurveTo(r * 1.45, r * 0.72, r * 1.62, r * 0.3); }
    else { c.moveTo(r * 0.98, r * 0.56); c.quadraticCurveTo(r * 1.35, r * 0.7, r * 1.28, r * 1.2); }
    c.stroke();
  }
  c.restore();
}
function hair(c, P, L) {
  c.save(); headLocal(c, P); const sw = Math.sin(L.t * 2.4 + (L.ph || 0)) * 2.5 - (L.gust || 0) * 4;
  c.beginPath(); c.moveTo(-3, -9); c.bezierCurveTo(-22, -5, -19 + sw, 14, -27 + sw * 1.4, 32); c.bezierCurveTo(-17 + sw, 25, -11, 18, -1, 10); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(-8, -4); c.bezierCurveTo(-16, 6, -12 + sw, 20, -17 + sw, 34); c.bezierCurveTo(-8, 24, -6, 14, -2, 6); c.closePath(); c.fill();
  c.restore();
}
function plumePts(L) {
  const t = L.t, ph = L.ph || 0, g = L.gust || 0, sw = Math.sin(t * 2.2 + ph) * 5 + Math.sin(t * 3.7) * 2 + g * 6, sw2 = Math.sin(t * 1.7 + 1) * 4 + g * 3;
  const p0 = V(-10, -30), p1 = V(-4 + sw * 0.3, -76), p2 = V(-48 + sw, -92 + sw2 * 0.5), p3 = V(-90 + sw * 1.6, -54 + sw2), out = [], N = 40;
  for (let i = 0; i <= N; i++) { const s = i / N, m = 1 - s; out.push(V(m * m * m * p0.x + 3 * m * m * s * p1.x + 3 * m * s * s * p2.x + s * s * s * p3.x, m * m * m * p0.y + 3 * m * m * s * p1.y + 3 * m * s * s * p2.y + s * s * s * p3.y)); }
  return out;
}
function plume(c, L, accent) {
  const pts = plumePts(L), N = pts.length - 1;
  if (accent) {   // a single thread of gold along the plume
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(pts[2].x, pts[2].y); for (let i = 3; i < N - 3; i++) c.lineTo(pts[i].x, pts[i].y);
    const a0 = c.globalAlpha; c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(255,205,60,0.9)';
    for (const [w, a] of [[9, 0.07], [6, 0.12], [4, 0.2]]) { c.globalAlpha = a0 * a; c.lineWidth = w; c.stroke(); }
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = a0; c.strokeStyle = '#ffd43e'; c.lineWidth = 2; c.stroke(); c.restore(); return;
  }
  const up = [], dn = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N, p = pts[i], tg = norm(sub(pts[Math.min(N, i + 1)], pts[Math.max(0, i - 1)])), nn = perp(tg), base = 2 + 12 * Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.02)), 0.75), saw = (s * 24) % 1, saw2 = (s * 24 + 0.5) % 1;
    up.push(add(p, mul(nn, base * (0.72 + 0.5 * saw) + (s > 0.55 ? (s - 0.55) * 14 : 0)))); dn.push(add(p, mul(nn, -base * (0.7 + 0.55 * saw2) * 1.1)));
  }
  c.beginPath(); c.moveTo(up[0].x, up[0].y); for (const p of up) c.lineTo(p.x, p.y); for (let i = N; i >= 0; i--) c.lineTo(dn[i].x, dn[i].y); c.closePath(); c.fill();
  c.lineWidth = 1.3;
  for (let k = 0; k < 6; k++) { const p = pts[N - k * 3], sw = Math.sin(L.t * 3 + k) * 3; c.beginPath(); c.moveTo(p.x, p.y); c.quadraticCurveTo(p.x - 6, p.y + 8 + k, p.x - 10 + sw, p.y + 16 + k * 1.5); c.stroke(); }
}
function hatLayer(c, P, L, accent) {
  c.save(); headLocal(c, P, L.hatTilt || 0);
  if (L.hat === 'cavalier') {
    if (!accent) {
      c.beginPath(); c.moveTo(-14, -10); c.bezierCurveTo(-17, -24, -13, -37, -2, -38); c.bezierCurveTo(9, -38, 14, -29, 13, -11); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(42, -4); c.bezierCurveTo(27, -15, 4, -15, -14, -13); c.bezierCurveTo(-24, -15, -28, -27, -26, -42); c.bezierCurveTo(-34, -35, -37, -17, -26, -7); c.bezierCurveTo(-8, -3, 22, 1, 42, -4); c.closePath(); c.fill();
    } else { c.fillStyle = '#30060c'; c.beginPath(); c.moveTo(-15, -17); c.lineTo(13.5, -17); c.lineTo(13.2, -13); c.lineTo(-14.6, -13); c.closePath(); c.fill(); }
    plume(c, L, accent);
  } else if (!accent) {
    if (L.hat === 'slouch') {
      c.beginPath(); c.moveTo(-13, -9); c.bezierCurveTo(-14, -23, -8, -31, 1, -31); c.bezierCurveTo(10, -31, 14, -23, 13, -9); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(47, 3); c.quadraticCurveTo(22, -17, 0, -14); c.quadraticCurveTo(-24, -17, -45, 1); c.quadraticCurveTo(-24, -7, 0, -7); c.quadraticCurveTo(22, -7, 47, 3); c.closePath(); c.fill();
      if (L.feather) { c.lineWidth = 3; c.beginPath(); c.moveTo(-8, -24); c.quadraticCurveTo(-30, -44, -52, -30 + Math.sin(L.t * 3) * 3); c.stroke(); }
    } else if (L.hat === 'helm') {   // a round helmet with a brim and a nasal, crested
      c.beginPath(); c.arc(-1, -4, 16, Math.PI, 0); c.lineTo(15, 4); c.lineTo(-17, 4); c.closePath(); c.fill();
      c.fillRect(-21, -6, 42, 6); c.fillRect(9, -4, 4, 16);
      c.beginPath(); c.moveTo(-6, -19); c.quadraticCurveTo(-22, -34, -40, -24 + Math.sin(L.t * 2.5) * 2); c.quadraticCurveTo(-24, -26, -2, -16); c.closePath(); c.fill();
    } else if (L.hat === 'hood') {   // a deep hood with a point that hangs behind
      const sw = Math.sin(L.t * 2 + (L.ph || 0)) * 3 - (L.gust || 0) * 6;
      c.beginPath(); c.moveTo(18, -2); c.bezierCurveTo(18, -26, -4, -34, -18, -22); c.quadraticCurveTo(-30 + sw, -6, -40 + sw * 1.5, 14);
      c.quadraticCurveTo(-24, 12, -16, 22); c.lineTo(8, 22); c.quadraticCurveTo(20, 12, 18, -2); c.closePath(); c.fill();
    } else if (L.hat === 'crown') {
      c.beginPath(); c.moveTo(-14, -8); c.lineTo(-15, -26); c.lineTo(-8, -17); c.lineTo(-2, -31); c.lineTo(4, -17); c.lineTo(11, -26); c.lineTo(13, -8); c.closePath(); c.fill();
    }
  }
  c.restore();
}
function figure(c, P, L) {
  const d = P.dir;
  c.fillStyle = L.fill; c.strokeStyle = L.fill; c.lineCap = 'round'; c.lineJoin = 'round';
  const G = L.gear;
  if (L.accent) { if (L.hat === 'cavalier') hatLayer(c, P, L, true); if (L.buckle) buckle(c, P, L); if (L.mask) mask(c, P, L); if (G && G.accent) { c.save(); G.accent(c, P, L); c.restore(); } return; }
  if (G && G.back) G.back(c, P, L);
  if (L.scabbard) scabbard(c, P, L);
  arm(c, P.shB, P.elB, P.haB, L.bulk);
  legS(c, P.hipB, P.knB, P.ftB, P.toeB, L, d);
  if (L.robe) robe(c, P, L); else coat(c, P, L);
  if (L.cape) cape(c, P, L);
  torso(c, P, L);
  if (G && G.mid) G.mid(c, P, L);
  if (!L.robe) legS(c, P.hipF, P.knF, P.ftF, P.toeF, L, d);
  if (L.sash) sash(c, P, L);
  limbTaper(c, P.neck, P.head, 6.5, 6.5, 1);
  if (L.hair) hair(c, P, L);
  head(c, P, L);
  if (L.hat) hatLayer(c, P, L, false);
  if (G && G.head) { c.save(); headLocal(c, P); G.head(c, P, L); c.restore(); }
  arm(c, P.shF, P.elF, P.haF, L.bulk);
  if (L.pauldron) pauldron(c, P);
  if (L.chains) chains(c, P, L);
  if (G && G.front) G.front(c, P, L);
}

// =====================================================================
//  REGALIA: what each boss (and a few of the foes) wears and carries.
//  back / mid / head / front are cut from the same black as the body, so they take its rim light; accent is the
//  one pass that may use colour (lantern light, gold thread, a glowing eye-slit). head() is drawn in the head's own
//  space: x forward, y down, the skull a circle of radius 13 at the origin.
// =====================================================================
function glowC(c, p, r, rgb, a) { const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r), o = c.globalCompositeOperation; g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(p.x - r, p.y - r, r * 2, r * 2); c.globalCompositeOperation = o; }
function quill(c, a, b, w) { const u = norm(sub(b, a)), n = perp(u), m = mix(a, b, 0.42); c.beginPath(); c.moveTo(a.x, a.y); c.quadraticCurveTo(m.x + n.x * w, m.y + n.y * w, b.x, b.y); c.quadraticCurveTo(m.x - n.x * w, m.y - n.y * w, a.x, a.y); c.fill(); }
function path(c, pts) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); c.fill(); }
function wire(c, pts, w) { c.lineWidth = w; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.stroke(); }
function gaolLantern(P, L) { const d = P.dir, F = bodyFrame(P), a = F.at(0.82, -13), tip = add(P.head, V(d * 52, -64)), sw = Math.sin(L.t * 1.7 + 0.4) * 6 - (L.gust || 0) * 9 * d; return { a, tip, ctl: add(a, V(-d * 36, -150)), pos: add(tip, V(sw, 34)) }; }
const ANTLER = [[[-6, -12], [-12, -34], [-22, -58]], [[-12, -34], [-31, -45]], [[-17, -46], [-5, -65]], [[-22, -58], [-37, -70]], [[6, -13], [12, -36], [24, -56]], [[12, -36], [31, -41]], [[18, -46], [9, -67]], [[24, -56], [39, -66]]];
const ANT_TIPS = [[-22, -58], [-31, -45], [-5, -65], [-37, -70], [24, -56], [31, -41], [9, -67], [39, -66]];
function astroRings(P, L, fn) {
  const F = bodyFrame(P), C = add(F.at(0.95, 0), V(0, -8));
  [[70, 20, 0.5, 0], [58, 15, -0.38, 1.4], [46, 11, 0.9, 2.6]].forEach(([rx, ry, sp, ph], i) => { const rot = L.t * sp + ph, b = L.t * 1.3 * (i % 2 ? -1 : 1) + ph * 2, ex = Math.cos(b) * rx, ey = Math.sin(b) * ry; fn(C, rx, ry, rot, V(C.x + ex * Math.cos(rot) - ey * Math.sin(rot), C.y + ex * Math.sin(rot) + ey * Math.cos(rot)), i); });
}
function censerOf(P, L) { const sw = Math.sin(L.t * 2.2 + (L.ph || 0)) * 0.5 - (L.gust || 0) * 0.3 * P.dir; return add(P.haB, V(Math.sin(sw) * 36, Math.cos(sw) * 36)); }
function wardenBlades(P, L, fn) { const F = bodyFrame(P), C = F.at(0.7, 0); for (let i = 0; i < 3; i++) { const an = L.t * 2.2 + i * 2.0944; fn(V(C.x + Math.cos(an) * 84, C.y + Math.sin(an) * 24 - 8), Math.sin(an)); } }
const GEAR = {
  // ---- THE GAOLER: a caged iron helm, a lantern hung over his head on a pole, a ring of keys, a ball and chain ----
  gaoler: { set: { hat: null, bulk: 1.34 },
    back(c, P, L) {
      const d = P.dir, q = gaolLantern(P, L);
      c.lineWidth = 5.5; c.beginPath(); c.moveTo(q.a.x, q.a.y); c.quadraticCurveTo(q.ctl.x, q.ctl.y, q.tip.x, q.tip.y); c.stroke(); circ(c, q.tip, 4.6);
      c.lineWidth = 2; seg(c, q.tip, add(q.pos, V(0, -20)));
      const p = q.pos; fillPoly(c, [V(p.x - 10, p.y - 12), V(p.x, p.y - 22), V(p.x + 10, p.y - 12)]); c.fillRect(p.x - 10, p.y + 10, 20, 4);
      c.lineWidth = 2.6; c.strokeRect(p.x - 8.5, p.y - 12, 17, 22); seg(c, V(p.x, p.y - 12), V(p.x, p.y + 10));
      if (L.ground !== undefined) {      // the shackle he never took off
        const a = add(P.ftB, V(0, -7)), b = V(P.ftB.x - d * 56, L.ground - 13); c.lineWidth = 2.6;
        for (let i = 0; i < 7; i++) { const m = mix(a, b, (i + 0.5) / 7); m.y = Math.min(L.ground - 3, m.y + Math.sin((i + 0.5) / 7 * Math.PI) * 6); c.beginPath(); c.ellipse(m.x, m.y, 4.6, i % 2 ? 1.6 : 3, 0, 0, 7); c.stroke(); }
        circ(c, b, 13); c.beginPath(); c.arc(b.x, b.y - 13, 4, 0, 7); c.stroke();
      }
    },
    mid(c, P, L) {
      const F = bodyFrame(P), k = add(F.at(0.22, 14), V(0, 9)), sw = Math.sin(L.t * 2.6) * 0.22 - (L.gust || 0) * 0.3 * P.dir;
      c.lineWidth = 2.6; c.beginPath(); c.arc(k.x, k.y, 9, 0, 7); c.stroke();
      for (let i = 0; i < 4; i++) { const an = Math.PI / 2 + (i - 1.5) * 0.34 + sw, a = V(k.x + Math.cos(an) * 9, k.y + Math.sin(an) * 9), b = V(a.x + Math.cos(an) * (18 + i * 2), a.y + Math.sin(an) * (18 + i * 2)), n = perp(norm(sub(b, a))); c.lineWidth = 2.4; seg(c, a, b); circ(c, a, 3.4); seg(c, b, add(b, mul(n, 6))); seg(c, mix(a, b, 0.78), add(mix(a, b, 0.78), mul(n, 5))); }
    },
    head(c) {
      path(c, [[-16, -17], [-9, -21], [12, -20], [16, -10], [15, 12], [-2, 16], [-15, 10]]); c.fillRect(-4, -28, 7, 9); c.fillRect(-18, -8, 36, 4);
      wire(c, [[12, -12], [28, -8]], 2.6); wire(c, [[13, -3], [29, -1]], 2.6); wire(c, [[13, 6], [28, 6]], 2.6); wire(c, [[28, -9], [30, -1], [28, 7], [15, 13]], 2.6);
    },
    accent(c, P, L) {
      const p = gaolLantern(P, L).pos, fl = 0.8 + 0.14 * Math.sin(L.t * 9) + 0.06 * Math.sin(L.t * 23);
      glowC(c, V(p.x, p.y), 70, '255,160,70', 0.5 * fl); c.fillStyle = '#ffe6a8'; c.beginPath(); c.ellipse(p.x, p.y + 1, 3.6, 6.5 * fl, 0, 0, 7); c.fill(); glowC(c, V(p.x, p.y), 16, '255,220,150', 0.9);
      c.save(); headLocal(c, P); c.fillStyle = 'rgba(255,150,70,0.8)'; for (const x of [-12, -2, 8]) c.fillRect(x, -7.2, 2.2, 2.2); c.restore();
    } },
  // ---- THE HAMMER: a welded soot mask with one glowing slit, a leather apron to the shins, spare hammers on his back ----
  hammer: { set: { hat: null, beard: null, cape: false, chains: false, bulk: 1.42 },
    back(c, P) {
      const d = P.dir, F = bodyFrame(P), a = F.at(0.9, -12);
      for (const [dx, dy, hw] of [[-22, -54, 10], [-40, -36, 8]]) { const b = add(a, V(d * dx, dy)), u = norm(sub(b, a)), n = perp(u); c.lineWidth = 4.5; seg(c, a, b); fillPoly(c, [add(add(b, mul(n, hw)), mul(u, -5)), add(add(b, mul(n, hw)), mul(u, 6)), add(add(b, mul(n, -hw)), mul(u, 6)), add(add(b, mul(n, -hw)), mul(u, -5))]); }
    },
    mid(c, P, L) {
      const d = P.dir, F = bodyFrame(P), pts = groundClamp([F.at(0.8, 15), F.at(0.28, 21), V(F.pel.x + d * 22, F.pel.y + 76), V(F.pel.x - d * 9, F.pel.y + 80), F.at(0.25, -13), F.at(0.8, -9)], L);
      fillPoly(c, pts); const b = F.at(0.27, -15); c.lineWidth = 3; seg(c, b, add(b, V(-d * 5, 32))); seg(c, add(b, V(-d * 7, 0)), add(b, V(-d * 15, 26)));
    },
    head(c) {
      path(c, [[-13, -15], [-2, -22], [12, -17], [19, -4], [15, 13], [3, 17], [-6, 8]]); path(c, [[-12, -13], [-4, -31], [6, -18]]);
      circ(c, V(-11, -1), 4.4); path(c, [[13, 2], [27, 6], [25, 15], [11, 13]]);
    },
    front(c, P) { limbTaper(c, P.elF, P.haF, 9.5, 8.5, 1.05); const u = norm(sub(P.haF, P.elF)), n = perp(u), a = add(P.elF, mul(u, 4)); fillPoly(c, [add(a, mul(n, 12)), add(a, mul(u, 9)), add(a, mul(n, -12))]); },
    accent(c, P, L) {
      const F = bodyFrame(P), heat = 0.75 + 0.25 * Math.sin(L.t * 5);
      c.save(); headLocal(c, P); c.fillStyle = `rgba(255,${(150 + 60 * heat) | 0},70,1)`; c.fillRect(5, -5.5, 12.5, 2.8); glowC(c, V(11, -4), 16, '255,140,60', 0.6 * heat); c.fillStyle = 'rgba(255,170,90,0.7)'; for (const y of [8, 12]) c.fillRect(15, y, 8, 1.3); c.restore();
      c.fillStyle = '#d89a4a'; for (const s of [0.74, 0.6, 0.46]) circ(c, F.at(s, 15), 1.8);
    } },
  // ---- THE TONGS: a leather cap and one bright goggle, long gauntlets, a brazier of live coals strapped to his back ----
  tongs: { set: { hat: null },
    back(c, P) {
      const d = P.dir, F = bodyFrame(P), a = F.at(0.98, -13), b = F.at(0.5, -13);
      fillPoly(c, [a, add(a, V(-d * 24, -6)), add(b, V(-d * 22, 2)), b]); fillPoly(c, [add(a, V(-d * 26, -6)), add(a, V(-d * 30, -20)), add(a, V(-d * 3, -14)), add(a, V(-d * 1, -2))]);
      c.lineWidth = 2.4; for (const k of [0.3, 0.62]) seg(c, mix(a, b, k), add(mix(a, b, k), V(-d * 23, -2)));
    },
    head(c, P, L) {
      const sw = Math.sin(L.t * 2.3) * 2 - (L.gust || 0) * 4;
      c.beginPath(); c.moveTo(-15, -4); c.bezierCurveTo(-17, -22, -6, -30, 4, -28); c.bezierCurveTo(12, -27, 15, -18, 14, -8); c.closePath(); c.fill();
      path(c, [[-15, -6], [-23 + sw, 15], [-10 + sw * 0.5, 12], [-8, -2]]); c.lineWidth = 3; c.beginPath(); c.arc(11, -3, 6.6, 0, 7); c.stroke(); wire(c, [[-14, -5], [5, -4]], 2.6);
    },
    front(c, P) { limbTaper(c, P.elF, P.haF, 8.6, 7.4, 1.05); limbTaper(c, P.elB, P.haB, 8.6, 7.4, 1.05); },
    accent(c, P, L) {
      const d = P.dir, F = bodyFrame(P), top = add(F.at(0.98, -13), V(-d * 15, -14));
      c.save(); headLocal(c, P); c.fillStyle = '#ffd08a'; c.beginPath(); c.arc(11, -3, 4.2, 0, 7); c.fill(); glowC(c, V(11, -3), 13, '255,200,120', 0.7); c.restore();
      glowC(c, top, 26, '255,130,50', 0.55 + 0.15 * Math.sin(L.t * 7)); c.fillStyle = '#ffd9a0'; for (let i = 0; i < 3; i++) circ(c, add(top, V((i - 1) * 7, 3)), 2.4);
      for (let i = 0; i < 4; i++) { const q = ((L.t * 0.9 + i * 0.27) % 1); c.fillStyle = `rgba(255,190,100,${(1 - q).toFixed(2)})`; circ(c, add(top, V(Math.sin(L.t * 3 + i * 2) * 6 - d * q * 10, -q * 46)), 1.7 * (1 - q * 0.5)); }
    } },
  // ---- THE FALCONER: a mantle of long feathers, a hooked beak under the hood, a crest of quills, her falcon on the fist ----
  falconer: { set: { cape: false },
    back(c, P, L) {
      const d = P.dir, N = P.neck, t = L.t, g = L.gust || 0;
      for (let k = 2; k >= 0; k--) for (let i = 0; i < 5 + k; i++) {
        const sw = Math.sin(t * 2.4 + i * 0.7 + k) * 0.06 + g * 0.16, an = 0.04 + i * (0.25 - k * 0.02) + k * 0.12 - sw, ln = 90 - k * 18 + i * 5;
        const o = V(N.x - d * (4 + k * 3), N.y + 4 + k * 8), tip = V(o.x - d * Math.cos(an) * ln, o.y + Math.sin(an) * ln);
        if (L.ground !== undefined) tip.y = Math.min(tip.y, L.ground);
        quill(c, o, tip, 9 - k * 1.5);
      }
    },
    head(c, P, L) {
      const sw = Math.sin(L.t * 2.6) * 3 - (L.gust || 0) * 6;
      path(c, [[11, -8], [21, -7], [32, 0], [28, 3], [30, 10], [22, 6], [13, 9]]);
      for (const [x, y, w] of [[-46, -48, 4.5], [-56, -30, 4], [-52, -11, 3.4]]) quill(c, V(-8, -17), V(x + sw, y + sw * 0.5), w);
    },
    front(c, P, L) {
      circ(c, P.haB, 8.5); const f = L.f; if (!f || f.birdOut || f.dead) return;
      const d = P.dir, h = add(P.haB, V(d * 1, -9 + Math.sin(L.t * 3.1) * 1.2));
      c.beginPath(); c.ellipse(h.x, h.y - 10, 8.5, 14, d * 0.28, 0, 7); c.fill(); circ(c, V(h.x + d * 5, h.y - 26), 6.4);
      fillPoly(c, [V(h.x + d * 9, h.y - 28), V(h.x + d * 18, h.y - 24), V(h.x + d * 10, h.y - 21)]);
      fillPoly(c, [V(h.x - d * 2, h.y - 6), V(h.x - d * 13, h.y + 20), V(h.x - d * 5, h.y + 17), V(h.x + d * 3, h.y + 2)]);
      fillPoly(c, [V(h.x - d * 5, h.y - 20), V(h.x - d * 12, h.y - 2), V(h.x - d * 7, h.y + 6), V(h.x + d * 2, h.y - 8)]);
    },
    accent(c, P, L) {
      const f = L.f, d = P.dir;
      c.save(); headLocal(c, P); c.strokeStyle = 'rgba(232,242,248,0.7)'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(14, -7); c.lineTo(21, -6.4); c.lineTo(31, 0); c.stroke(); c.restore();
      if (f && !f.birdOut && !f.dead) { const h = add(P.haB, V(d * 1, -9 + Math.sin(L.t * 3.1) * 1.2)), e = V(h.x + d * 7, h.y - 27); glowC(c, e, 9, '190,235,255', 0.9); c.fillStyle = '#ffffff'; circ(c, e, 1.5); }
    } },
  // ---- THE GARDENER: antlers of living branch through her hood, a curtain of vines, blossoms and fireflies ----
  gardener: {
    back(c, P, L) { const d = P.dir, g = L.gust || 0; for (let i = 0; i < 5; i++) ribbon(c, add(P.neck, V(-d * (4 + i * 4), 2 + i * 4)), V(-d * (0.55 + i * 0.14 + g * 0.5), 1), 76 + i * 13, 5.5, L.t * 0.7, i * 1.3); },
    head(c) {
      for (const br of ANTLER) wire(c, br, br.length > 2 ? 5 : 3.2);
      ANT_TIPS.forEach(([x, y], i) => { c.beginPath(); c.ellipse(x + (i % 2 ? 3 : -3), y - 2, 6, 2.8, i * 0.9, 0, 7); c.fill(); });
    },
    accent(c, P, L) {
      const F = bodyFrame(P), C = F.at(0.7, 0);
      c.save(); headLocal(c, P); ANT_TIPS.forEach(([x, y], i) => { const pu = 0.6 + 0.4 * Math.sin(L.t * 2.2 + i * 1.7); c.fillStyle = i % 3 ? '#f4ffc0' : '#ffd0e0'; c.beginPath(); c.arc(x, y, 2.3, 0, 7); c.fill(); glowC(c, V(x, y), 10, i % 3 ? '220,255,150' : '255,190,210', 0.5 * pu); }); c.restore();
      for (let i = 0; i < 5; i++) { const p = V(C.x + Math.cos(L.t * (1.1 + i * 0.17) + i * 1.6) * (48 + i * 9), C.y - 14 + Math.sin(L.t * (1.5 + i * 0.13) + i * 2.1) * (36 + i * 5)), pu = 0.5 + 0.5 * Math.sin(L.t * 4 + i * 2.4); glowC(c, p, 9, '210,255,140', 0.55 * pu); c.fillStyle = `rgba(240,255,200,${(0.5 + 0.5 * pu).toFixed(2)})`; circ(c, p, 1.6); }
    } },
  // ---- THE ASTRONOMER: a tall bent hat with a star hung from its tip, a long beard, brass rings wheeling round him ----
  astronomer: { set: { hat: null, beard: null },
    back(c, P, L) { c.lineWidth = 3; astroRings(P, L, (C, rx, ry, rot, bead) => { c.beginPath(); c.ellipse(C.x, C.y, rx, ry, rot, 0, 7); c.stroke(); circ(c, bead, 5.2); }); },
    head(c, P, L) {
      const sw = Math.sin(L.t * 2.1) * 3 - (L.gust || 0) * 7, sw2 = Math.sin(L.t * 2.7 + 1) * 3 - (L.gust || 0) * 8;
      c.beginPath(); c.ellipse(0, -10, 38, 6.2, -0.05, 0, 7); c.fill();
      c.beginPath(); c.moveTo(-16, -11); c.bezierCurveTo(-13, -44, -8, -68, -32 + sw, -88); c.bezierCurveTo(-3, -72, 12, -40, 16, -11); c.closePath(); c.fill();
      wire(c, [[-32 + sw, -88], [-32 + sw * 1.3, -72]], 1.6); const s = [-32 + sw * 1.3, -66]; path(c, [[s[0], s[1] - 6.5], [s[0] + 2, s[1] - 2], [s[0] + 6.5, s[1]], [s[0] + 2, s[1] + 2], [s[0], s[1] + 6.5], [s[0] - 2, s[1] + 2], [s[0] - 6.5, s[1]], [s[0] - 2, s[1] - 2]]);
      path(c, [[4, 8], [15, 10], [14, 30], [9 + sw2, 60], [3, 32], [-2, 12]]);
    },
    accent(c, P, L) {
      const d = P.dir, F = bodyFrame(P), sw = Math.sin(L.t * 2.1) * 3 - (L.gust || 0) * 7;
      for (let i = 0; i < 10; i++) { const tw = 0.5 + 0.5 * Math.sin(L.t * 2.3 + i * 1.9), p = V(F.pel.x - d * (6 + (i * 37) % 64), F.pel.y - 30 + (i * 53) % 96); c.fillStyle = `rgba(239,230,255,${(0.25 + 0.7 * tw).toFixed(2)})`; circ(c, p, 1.2 + tw * 0.9); if (tw > 0.8) glowC(c, p, 6, '210,180,255', 0.5); }
      astroRings(P, L, (C, rx, ry, rot, bead) => { glowC(c, bead, 12, '210,180,255', 0.7); c.fillStyle = '#f6ecff'; circ(c, bead, 2.2); });
      c.save(); headLocal(c, P); const s = V(-32 + sw * 1.3, -66); glowC(c, s, 14, '225,200,255', 0.8); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(s.x, s.y, 2.2, 0, 7); c.fill(); c.restore();
      const o = add(P.haB, V(d * 2, -15 + Math.sin(L.t * 2) * 2)); glowC(c, o, 20, '200,170,255', 0.6); c.fillStyle = '#f0e4ff'; circ(c, o, 3.4);
    } },
  // ---- THE KEEPER OF HOURS: a stovepipe hat with a clock in its band, a monocle, a great cog turning at his back ----
  keeper: { set: { hat: null, tatter: true },
    back(c, P, L) {
      const d = P.dir, F = bodyFrame(P), C = F.at(0.8, -18), rot = L.t * 0.7;
      cogPath(c, C.x, C.y, 60, 12, rot, 4); c.fill('evenodd'); const C2 = add(C, V(-d * 66, 38)); cogPath(c, C2.x, C2.y, 28, 8, -rot * 1.5 + 0.2, 3); c.fill('evenodd');
      const k = F.at(0.5, -15), e = add(k, V(-d * 30, 0)), sq = Math.max(0.2, Math.abs(Math.cos(L.t * 2.4))); c.lineWidth = 4; seg(c, k, e); c.lineWidth = 3.6;
      for (const s of [-1, 1]) { c.beginPath(); c.ellipse(e.x - d * 2, e.y + s * 10, 7 * sq, 9, 0, 0, 7); c.stroke(); }
    },
    head(c) {
      c.fillRect(-25, -14, 50, 5.5); path(c, [[-14, -12], [-16.5, -60], [16, -60], [14, -12]]); path(c, [[12, -3], [21, 3], [12, 5]]);
      c.lineWidth = 2.8; c.beginPath(); c.moveTo(11, 7); c.quadraticCurveTo(23, 13, 29, 1); c.stroke();
    },
    accent(c, P, L) {
      const d = P.dir, F = bodyFrame(P), C = F.at(0.8, -18);
      c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(255,217,138,0.4)'; c.lineWidth = 1.6; c.beginPath(); c.arc(C.x, C.y, 60 * 0.7, 0, 7); c.stroke(); c.beginPath(); c.arc(C.x, C.y, 60 * 0.26, 0, 7); c.stroke(); c.restore();
      c.save(); headLocal(c, P); c.fillStyle = '#d8b060'; c.fillRect(-15, -23, 30, 4.4);
      c.fillStyle = '#fff2c8'; c.beginPath(); c.arc(6, -41, 8.5, 0, 7); c.fill(); glowC(c, V(6, -41), 20, '255,225,150', 0.6);
      c.strokeStyle = '#1a140a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(6, -41); c.lineTo(6 + Math.sin(-0.1) * 6.5, -41 - Math.cos(-0.1) * 6.5); c.moveTo(6, -41); c.lineTo(6 + Math.sin(L.t * 3) * 4.2, -41 - Math.cos(L.t * 3) * 4.2); c.stroke();
      c.strokeStyle = '#ffe9b0'; c.lineWidth = 1.5; c.beginPath(); c.arc(11.5, -2, 5.4, 0, 7); c.stroke(); glowC(c, V(11.5, -2), 9, '255,233,176', 0.55); c.restore();
      c.strokeStyle = '#e8c070'; c.lineWidth = 1.7;
      for (const [s0, o0, s1, o1, sag] of [[0.68, 14, 0.36, 9, 9], [0.6, 14, 0.3, 4, 13]]) { const a = F.at(s0, o0), b = F.at(s1, o1), m = add(mix(a, b, 0.5), V(d * 3, sag)); c.beginPath(); c.moveTo(a.x, a.y); c.quadraticCurveTo(m.x, m.y, b.x, b.y); c.stroke(); }
      const w = add(F.at(0.3, 6), V(Math.sin(L.t * 2.6) * 3, 12)); c.fillStyle = '#f0cc7a'; circ(c, w, 4.6); c.fillStyle = '#3a2c12'; circ(c, w, 2.8);
    } },
  // ---- THE WARDEN: a crowned helm with one spike broken, a king's cape gone to rags, his order's standard on his back ----
  warden: { set: { hat: null, beard: null, cape: false, tatter: true, sash: true },
    back(c, P, L) {
      const d = P.dir, F = bodyFrame(P), N = P.neck, b = -d, t = L.t, ph = L.ph || 0, g = L.gust || 0;
      const a = F.at(0.72, -12), top = add(a, V(-d * 28, -156)); c.lineWidth = 4.6; seg(c, a, top); fillPoly(c, [add(top, V(-7, 2)), add(top, V(0, -22)), add(top, V(7, 2))]); c.fillRect(top.x - 9, top.y + 2, 18, 4);
      ribbon(c, add(top, V(0, 12)), V(-d, 0.22 - g * 0.2), 128, 30, t, 0.6); ribbon(c, add(top, V(0, 32)), V(-d, 0.44 - g * 0.2), 88, 18, t, 2.1);
      const s1 = Math.sin(t * 2.3 + ph), s2 = Math.sin(t * 3.1 + ph + 0.7), s3 = Math.sin(t * 4.1 + ph + 1.9), Q = (x, y) => V(N.x + x, N.y + y);
      const pts = groundClamp([Q(d * 10, 4), Q(b * 12, -4), Q(b * (52 + 5 * s1 + 8 * g), 14 + 3 * s2 - 8 * g), Q(b * (100 + 10 * s1 + 14 * g), 62 + 6 * s2 - 16 * g), Q(b * (90 + 8 * s2 + 10 * g), 98 + 5 * s3 - 10 * g), Q(b * (78 + 6 * s3), 84), Q(b * (72 + 6 * s1), 122 + 4 * s2), Q(b * (58 + 4 * s2), 100), Q(b * (50 + 4 * s3), 140), Q(b * (36 + 3 * s1), 112), Q(b * (26 + 2 * s2), 146), Q(b * 12, 118), Q(d * 6, 72)], L);
      c.beginPath(); c.moveTo(pts[0].x, pts[0].y); c.quadraticCurveTo(N.x, N.y - 8, pts[1].x, pts[1].y); c.quadraticCurveTo(pts[2].x, pts[2].y - 8, pts[3].x, pts[3].y);
      for (let i = 4; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y); c.closePath(); c.fill();
    },
    head(c, P, L) {
      path(c, [[-15, -12], [-10, -20], [8, -20], [15, -11], [23, -2], [16, 4], [17, 12], [4, 16], [-12, 10]]); c.fillRect(-16.5, -24, 33, 6.5);
      for (const [x, h] of [[-13, 20], [-6, 30], [1, 41], [14, 17]]) path(c, [[x - 4.2, -23], [x, -23 - h], [x + 4.2, -23]]);
      path(c, [[3.8, -23], [5, -42], [7.6, -35], [9.4, -45], [12.2, -23]]);
      ribbon(c, V(-14, -12), V(-1, 0.3 - (L.gust || 0) * 0.25), 74, 10, L.t, 1.1); ribbon(c, V(-14, -6), V(-1, 0.55), 52, 7, L.t, 2.7);
    },
    mid(c, P) {
      const F = bodyFrame(P), an = Math.atan2(F.n.y, F.n.x);
      for (const [o, rx, ry] of [[10, 25, 14], [0, 21, 10], [-10, 17, 7]]) { const p = add(P.shF, mul(F.u, o)); c.beginPath(); c.ellipse(p.x, p.y, rx, ry, an, 0, 7); c.fill(); }
      const s = add(P.shF, mul(F.u, 16)); fillPoly(c, [add(s, mul(F.n, -9)), add(add(s, mul(F.u, 26)), mul(F.n, 5)), add(s, mul(F.n, 9))]);
    },
    front(c, P) { limbTaper(c, P.elF, P.haF, 8.4, 7.4, 1.05); },
    accent(c, P, L) {
      const f = L.f;
      c.save(); headLocal(c, P); c.fillStyle = '#ffd54a'; c.fillRect(-16.5, -24, 33, 2.4); for (const [x, h] of [[-13, 20], [-6, 30], [1, 41], [14, 17]]) { c.beginPath(); c.moveTo(x - 1.5, -23 - h + 7); c.lineTo(x, -23 - h); c.lineTo(x + 1.5, -23 - h + 7); c.closePath(); c.fill(); }
      c.fillRect(6, -6.5, 13, 2.5); glowC(c, V(12, -5), 14, '255,213,74', 0.6); c.restore();
      if (f && f.rage && !f.dead) wardenBlades(P, L, (p, z) => {      // the broken oath: three ghost blades wheel about him
        const a = 0.35 + 0.3 * (z + 1); c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = `rgba(255,222,120,${a.toFixed(2)})`; c.lineCap = 'round'; c.lineWidth = 3; c.beginPath(); c.moveTo(p.x, p.y + 30); c.lineTo(p.x, p.y - 34); c.stroke();
        c.lineWidth = 2; c.beginPath(); c.moveTo(p.x - 8, p.y + 20); c.lineTo(p.x + 8, p.y + 20); c.stroke(); c.restore(); glowC(c, p, 22, '255,210,90', 0.3 * a);
      });
    } },
  // ---- the new foes ----
  grenadier: { set: { hat: null },
    head(c) { path(c, [[-14, -8], [-10, -40], [0, -52], [9, -37], [14, -9]]); c.beginPath(); c.arc(0, -55, 4.4, 0, 7); c.fill(); c.fillRect(-16, -11, 32, 4.5); },
    mid(c, P) { const F = bodyFrame(P), a = F.at(0.9, -9), b = F.at(0.3, 14); c.lineWidth = 3.4; seg(c, a, b); for (let i = 0; i < 3; i++) { const p = mix(a, b, 0.18 + i * 0.32); circ(c, p, 7.6); c.fillRect(p.x - 2, p.y - 11, 4, 5); } const s = F.at(0.14, -15); c.beginPath(); c.ellipse(s.x, s.y + 6, 12, 14, 0, 0, 7); c.fill(); },
    accent(c, P, L) { const F = bodyFrame(P), a = F.at(0.9, -9), b = F.at(0.3, 14); for (let i = 0; i < 3; i++) { const p = add(mix(a, b, 0.18 + i * 0.32), V(0, -12)), fl = 0.5 + 0.5 * Math.sin(L.t * 11 + i * 2.2); glowC(c, p, 7, '255,180,80', 0.7 * fl); c.fillStyle = '#ffe2a0'; circ(c, p, 1.3); } } },
  sentinel: { set: { hat: null, beard: null },
    back(c, P, L) { const d = P.dir, F = bodyFrame(P), k = F.at(0.6, -15), e = add(k, V(-d * 28, 0)), f = L.f, sq = f && f.over > 0 ? 1 : Math.max(0.2, Math.abs(Math.cos(L.t * 3))); c.lineWidth = 4; seg(c, k, e); c.lineWidth = 3.6; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(e.x - d * 2, e.y + s * 10, 7 * sq, 9, 0, 0, 7); c.stroke(); } },
    head(c) { path(c, [[-15, -20], [15, -20], [17, -6], [15, 14], [-13, 14], [-16, -4]]); c.fillRect(-3.5, -27, 7, 8); c.fillRect(-18, -11, 36, 3.5); },
    mid(c, P) { circ(c, bodyFrame(P).at(0.62, 9), 11.5); },
    accent(c, P, L) {
      const f = L.f, run = !(f && f.over > 0), p = bodyFrame(P).at(0.62, 9), a = run ? 1 : 0.3;
      c.save(); headLocal(c, P); c.fillStyle = `rgba(255,210,122,${a})`; c.fillRect(2, -5.5, 14, 2.6); if (run) glowC(c, V(9, -4), 13, '255,200,110', 0.6); c.restore();
      c.strokeStyle = `rgba(255,210,122,${a})`; c.lineWidth = 1.6; c.beginPath(); c.arc(p.x, p.y, 7.5, 0, 7); c.stroke(); const an = run ? L.t * 6.283 / 1.07 : 2.2; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + Math.sin(an) * 6, p.y - Math.cos(an) * 6); c.stroke(); if (run) glowC(c, p, 12, '255,200,110', 0.35);
    } },
  cantor: {
    front(c, P, L) { const e = censerOf(P, L); c.lineWidth = 1.8; seg(c, P.haB, add(e, V(0, -12))); circ(c, e, 8); fillPoly(c, [V(e.x - 6.5, e.y - 6), V(e.x, e.y - 17), V(e.x + 6.5, e.y - 6)]); c.fillRect(e.x - 5, e.y + 6, 10, 3.2); },
    head(c) { path(c, [[-6, -22], [2, -40], [8, -22]]); },
    accent(c, P, L) { const e = censerOf(P, L), f = L.f, on = f && f.chantTo; glowC(c, e, on ? 30 : 18, '255,225,150', on ? 0.6 : 0.3); c.fillStyle = '#fff2c8'; circ(c, e, 2.6); for (let i = 0; i < 3; i++) { const q = (L.t * 0.6 + i / 3) % 1; c.fillStyle = `rgba(255,236,170,${(0.9 * (1 - q)).toFixed(2)})`; circ(c, V(e.x + Math.sin(L.t * 2 + i * 2.1) * 7, e.y - 14 - q * 44), 2 * (1 - q * 0.5)); } } },
};

// a costume for each kind of fighter
function costume(f, look) {
  const L = { t: tick / 60, ph: (hash(f.uid || (f.uid = Math.random() * 1000)) * 6.28), cuff: 12, beard: 'droop', coatLen: 0.95 };
  if (f.team === 'player' || look.cavalier) Object.assign(L, { hat: 'cavalier', hair: true, beard: 'goatee', sash: true, coatLen: 1.1, cuff: 13, ph: 0, scabbard: f.team === 'player', buckle: true });
  else {
    L.hat = look.crown ? 'crown' : look.helm ? 'helm' : look.hood ? 'hood' : look.hat ? 'slouch' : null;
    L.feather = !!look.feather; L.cape = !!look.cape; L.robe = !!look.robe;
    if (look.hood || look.helm) L.beard = null;
    L.coatLen = look.coat || look.longcoat ? 0.95 : 0.62;
    L.broad = look.broad || 1;
    L.sash = !!look.sash; L.mask = look.mask || null; L.chains = !!look.chains;
    L.pauldron = L.broad > 1.1; L.tatter = !!look.coat && !look.crown; L.bulk = 1 + (L.broad - 1) * 0.85;      // the heavy foes are thick in the limb, not just the chest
  }
  L.gust = cl(Math.abs(f.cx || 0) / 3, 0, 1.4) + (f.onGround ? 0 : 0.4);
  const G = GEAR[f.type]; if (G) { L.gear = G; L.f = f; if (G.set) Object.assign(L, G.set); }
  return L;
}
// the game's skeleton (world units) -> a pose in mockup pixels around the fighter's feet
function poseOf(f, R, Hd) {
  const d = R.d, s = R.s, U = 0.0756 * s, P = (x, y) => V((x - f.x) / U, (y - f.y) / U);
  const eb = ik(R.sh[0], R.sh[1], Hd.hand[0], Hd.hand[1], R.L.upper, R.L.fore, d);
  const ea = ik(R.sh[0], R.sh[1], Hd.off[0], Hd.off[1], R.L.upper, R.L.fore, d);
  const lean = Math.atan2((R.neck[0] - R.hip[0]) * d, R.hip[1] - R.neck[1]);
  return { U, eb, pose: { dir: d, tilt: lean * 0.4,
    head: P(R.head[0], R.head[1] + 0.25 * s), neck: P(R.neck[0], R.neck[1]),
    shF: P(R.sh[0] + d * 0.45 * s, R.sh[1]), shB: P(R.sh[0] - d * 0.55 * s, R.sh[1] - 0.2 * s),
    elF: P(eb[0], eb[1]), haF: P(eb[2], eb[3]), elB: P(ea[0], ea[1]), haB: P(ea[2], ea[3]),
    hipF: P(R.hip[0] + d * 0.35 * s, R.hip[1]), hipB: P(R.hip[0] - d * 0.4 * s, R.hip[1] - 0.2 * s),
    knF: P(R.ka[0], R.ka[1]), ftF: P(R.ka[2], R.ka[3]), knB: P(R.kb[0], R.kb[1]), ftB: P(R.kb[2], R.kb[3]), toeF: null, toeB: null } };
}
// where the light falls on a fighter: the act's light behind the scene, plus a torch or a flash of steel nearby
function rimFor(f, A) {
  const P = palOf(A), x = (f.x - camX) * K, dx = P.lx - x, k = cl(Math.abs(dx) / 1400, 0, 1);
  return { col: k < 0.5 ? mixH(P.hi, P.mid, k * 2) : mixH(P.mid, P.lo, (k - 0.5) * 2), dir: Math.sign(dx) || 1 };
}
function drawPose(f, U, pose, L) { ctx.save(); ctx.translate(f.x, f.y); ctx.scale(U, U); figure(ctx, pose, L); ctx.restore(); }
// a standing / moving fighter. Returns the sword hand's ik [elbowX, elbowY, handX, handY] in world units
function fighter(f, R, Hd, look, lt, alpha) {
  const A = curAct(), { U, eb, pose } = poseOf(f, R, Hd), L = costume(f, look), rim = rimFor(f, A);
  L.ground = f.onGround ? 1 : undefined;
  const o = 5;                                            // rim width, in mockup pixels
  ctx.globalAlpha = alpha * 0.95;
  drawPose(f, U, { ...pose, ...shift(pose, rim.dir * o, -o * 0.9) }, { ...L, fill: rim.col });
  if (lt && (lt.flash || lt.k > 0.15) && lt.col) {       // a torch or a flash of steel nearby lights the other edge
    ctx.globalAlpha = alpha * Math.min(1, (lt.flash ? 0.9 : 0.7) * lt.k + 0.1);
    drawPose(f, U, { ...pose, ...shift(pose, Math.sign(lt.x) * o, Math.max(-o, lt.y * o)) }, { ...L, fill: lt.col });
  }
  ctx.globalAlpha = alpha;
  drawPose(f, U, pose, { ...L, fill: SHADE_BODY });
  drawPose(f, U, pose, { ...L, fill: SHADE_BODY, accent: true });
  return eb;
}
// a flat single-colour silhouette (afterimages)
function flat(f, R, Hd, look, col) { const { U, pose } = poseOf(f, R, Hd), L = costume(f, look); L.ground = f.onGround ? 1 : undefined; drawPose(f, U, pose, { ...L, fill: col }); }
function shift(pose, dx, dy) { const o = {}; for (const k in pose) { const p = pose[k]; if (p && typeof p === 'object') o[k] = V(p.x + dx, p.y + dy); } return o; }
// the fallen: the mockup's sprawled body, tipping over as they fall
const DEAD = { head: V(-99, -14), neck: V(-79, -9), shF: V(-67, -14), shB: V(-73, -5), elF: V(-115, -21), haF: V(-143, -1), elB: V(-41, -23), haB: V(-13, -15),
  hipF: V(3, -9), hipB: V(-3, -3), knF: V(53, -43), ftF: V(87, -5), toeF: V(108, -7), knB: V(65, -5), ftB: V(127, -9), toeB: V(130, -31) };
function lying(f, look, standT, alpha) {
  const d = f.facing, s = f.h / 18, U = 0.0756 * s, L = costume(f, look), A = curAct(), rim = rimFor(f, A);
  L.ground = 0; L.gust = 0; L.t = (f.deadT || 0) < 40 ? tick / 60 : 0;
  const pose = { dir: d, tilt: -Math.PI / 2 };
  for (const k in DEAD) pose[k] = V(DEAD[k].x * d, DEAD[k].y);
  const t = smooth(0, 1, standT);
  ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(d * Math.PI / 2 * (1 - t)); ctx.translate(-f.x, -f.y);
  ctx.globalAlpha = alpha * 0.9; drawPose(f, U, { ...pose, ...shift(pose, rim.dir * 4, -4) }, { ...L, fill: rim.col });
  ctx.globalAlpha = alpha; drawPose(f, U, pose, { ...L, fill: SHADE_BODY });
  ctx.restore();
}

window.SP = { backdrop, front, floor, fighter, flat, lying, palOf, assets, dbg };
})();
