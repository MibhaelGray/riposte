// Injected into the running game page. Freezes the RAF loop and drives step() directly.
buildsOn = false;   // the older checks below test the bare game: no relics, no scaling. The builds block at the end turns them back on.
(async () => {
  window.requestAnimationFrame = () => 0;
  await new Promise(r => setTimeout(r, 50));
  const R = [];
  const ok = (name, cond, info = '') => R.push((cond ? 'PASS ' : 'FAIL ') + name + (info ? '  [' + info + ']' : ''));
  const run = n => { for (let i = 0; i < n; i++) { step(); } };
  const tap = code => { dispatchEvent(new KeyboardEvent('keydown', { code })); const snap = Object.assign({}, pressed); dispatchEvent(new KeyboardEvent('keyup', { code })); return snap; };
  const clearP = () => { for (const k in pressed) pressed[k] = false; };
  localStorage.removeItem('riposte.wardrobe'); wardrobe = {};

  // ---------- 1. key remaps ----------
  ok('J -> attack', tap('KeyJ').attack === true); clearP();
  ok('K -> throw', tap('KeyK').throw === true && !tap('KeyK').jump); clearP();
  ok('L -> heavy', tap('KeyL').heavy === true && !tap('KeyL').throw); clearP();
  ok('Space -> jump', tap('Space').jump === true); clearP();

  // real key press through the loop: K throws the sword
  newGame(0); enemies = []; queue = []; run(5);
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK' })); step(); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyK' })); clearP();
  ok('K in play throws blade', !player.armed && projs.length === 1);
  newGame(0); enemies = []; queue = []; run(5); player.cool = 0;
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyL' })); step(); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyL' })); clearP();
  ok('L in play starts heavy windup', player.windup > 0, 'windup=' + player.windup);

  // ---------- 2. heavy lunge ----------
  function duel(type, ps, es, gap) {
    newGame(0); queue = []; clearP();
    const e = makeFighter(player.x + gap, GROUND, 'enemy', type); e.onGround = true; enemies = [e];
    player.onGround = true; player.facing = 1; e.facing = -1;
    player.stance = player.prevStance = ps; e.stance = e.prevStance = es; e.react = 9999; e.cool = 9999;
    return e;
  }
  // crossed (same stance) -> disarm, not kill
  let e = duel('squire', 1, 1, 24);
  const origAI = aiInput; window.aiInput = () => ({}); // freeze AI so the test is deterministic
  player.cool = 0; pressed.heavy = true; step(); clearP();
  let killedSame = false, disarmedSame = false;
  for (let i = 0; i < 60; i++) { step(); if (e.dead) killedSame = true; if (!e.armed) disarmedSame = true; }
  ok('heavy lunge, same stance: disarms', disarmedSame);
  ok('heavy lunge, same stance: does not kill', !killedSame);
  // different stance -> passes harmlessly
  e = duel('squire', 0, 2, 24); window.aiInput = () => ({});
  player.cool = 0; pressed.heavy = true; step(); clearP();
  let killedDiff = false, disarmedDiff = false, lungeSeen = false;
  for (let i = 0; i < 60; i++) { step(); if (player.heavyL) lungeSeen = true; if (!e.armed && !e.dead) disarmedDiff = true; if (e.dead) killedDiff = true; }
  ok('heavy lunge, diff stance: lunge happened', lungeSeen);
  ok('heavy lunge, diff stance: kills', killedDiff);
  ok('heavy lunge, diff stance: no disarm', !disarmedDiff);
  for (const [a, b] of [[1, 0], [1, 2], [2, 1], [0, 1], [2, 0]]) {
    e = duel('squire', a, b, 24); window.aiInput = () => ({});
    player.cool = 0; pressed.heavy = true; step(); clearP();
    let k = false; for (let i = 0; i < 60; i++) { step(); if (e.dead) k = true; }
    ok('heavy lunge kills past a blade at another height (' + a + ' vs ' + b + ')', k);
  }
  // a foe who reads the wind-up parries the lunge instead of dying to it
  window.aiInput = origAI;
  e = duel('duelist', 0, 2, 24); e.cool = 0; e.react = 0; e.readW = true; e.dodgeW = true; e.rollCd = 999;
  player.cool = 0; pressed.heavy = true; step(); clearP();
  let readDied = false, pStunned = false;
  for (let i = 0; i < 40; i++) { e.readW = true; e.dodgeW = true; e.cool = player.windup > 4 ? 9999 : Math.min(e.cool, 30) > 26 ? 0 : e.cool > 1000 ? 0 : e.cool; step(); if (e.dead) readDied = true; if (player.stun > 0) pStunned = true; }
  ok('foe who reads the heavy lunge parries it', !readDied && pStunned);
  window.aiInput = () => ({});
  // normal thrust still kills
  e = duel('squire', 0, 2, 22); window.aiInput = () => ({});
  player.cool = 0; pressed.attack = true; step(); clearP(); run(20);
  ok('normal thrust, diff stance: still kills', e.dead);
  window.aiInput = origAI;

  // ---------- 3. dual wield ----------
  newGame(0); enemies = []; queue = [];
  swords.push({ x: player.x, y: player.y - 1, vx: 0, vy: 0, onGround: true, age: 30 }); run(3);
  ok('armed player picks up 2nd sword', player.offhand && swords.length === 0);
  const hit = player.offhand; kill(player, 1);
  ok('2nd blade absorbs a killing blow', hit && !player.dead && !player.offhand && player.armed, 'dead=' + player.dead);
  ok('absorbed blade is dropped as loose sword', swords.length === 1);
  run(60); player.invuln = 0; kill(player, 1);
  ok('next blow kills normally', player.dead);
  // enemy pickup must not dual-wield
  newGame(0); queue = []; e = makeFighter(player.x + 100, GROUND, 'enemy', 'squire'); enemies = [e];
  swords.push({ x: e.x, y: e.y - 1, vx: 0, vy: 0, onGround: true, age: 30 }); window.aiInput = () => ({}); run(3); window.aiInput = origAI;
  ok('enemies cannot dual-wield', !e.offhand && swords.length === 1);
  // throw with two blades keeps main
  newGame(0); enemies = []; queue = []; run(5); player.offhand = true; player.cool = 0; pressed.throw = true; step(); clearP();
  ok('throw with two blades keeps one', player.armed && !player.offhand && projs.length === 1);
  // disarm with two blades only strips the off-hand
  newGame(0); enemies = []; queue = []; player.offhand = true; disarm(player, { x: player.x + 10 });
  ok('disarm strips off-hand first', player.armed && !player.offhand);
  // thrust cooldown
  newGame(0); enemies = []; queue = []; run(5); player.offhand = true; player.cool = 0; pressed.attack = true; step(); clearP(); for (let i = 0; i < 8 && !player.lunge; i++) step();
  ok('dual thrust cooldown 12', player.cool === 11 || player.cool === 12, 'cool=' + player.cool);
  // real fight: off-hand player stands still vs real AI duelist; count off-hand saves
  let saves = 0, deathsAt = null; window.__dbg = [];
  newGame(0); run(200);
  for (let trial = 0; trial < 5; trial++) {
    if (player.dead || !enemies.length) { newGame(0); run(200); }
    player.offhand = true; player.invuln = 0; let had = true;
    for (let i = 0; i < 900 && !player.dead; i++) { step(); if (had && !player.offhand && !player.dead) { saves++; had = false; } }
    window.__dbg.push({ dead: player.dead, px: player.x|0, en: enemies.map(x => [x.type, x.x|0, x.dead]), zi });
  }
  ok('real AI hit is absorbed by 2nd blade', saves > 0, 'saves=' + saves);

  // ---------- 4. loot ----------
  newGame(0); queue = []; Math._r = Math.random;
  let drops = 0;
  for (let i = 0; i < 40; i++) { e = makeFighter(player.x + 60, GROUND, 'enemy', 'acolyte'); enemies = [e]; loot = []; kill(e, 1); drops += loot.length; }
  ok('regular enemy drop rate ~55%', drops > 10 && drops < 35, drops + '/40');
  e = makeFighter(player.x + 60, GROUND, 'enemy', 'warden'); e.hp = 1; enemies = [e]; loot = []; kill(e, 1);
  ok('boss always drops', loot.length === 1 && e.T.boss === true, 'boss=' + e.T.boss);
  const missing = Object.keys(COSMETICS).filter(t => !ZONES.some(z => z.enemies.includes(t)));
  ok('every cosmetic source enemy appears in a zone', missing.length === 0, missing.join(','));
  // pick up crown via physics
  newGame(0); enemies = []; queue = [];
  loot.push({ x: player.x + 4, y: player.y - 30, vx: 0, vy: 0, onGround: false, age: 0, c: COSMETIC_BY_ID.warden_cape }); run(60);
  ok('loot falls and is picked up', loot.length === 0 && wardrobe.cape === 'warden_cape');
  ok('worn item shows in player look', lookOf(player).cape === '#5c1218');
  loot.push({ x: player.x, y: player.y - 2, vx: 0, vy: 0, onGround: true, age: 30, c: COSMETIC_BY_ID.gaoler_cape }); run(3);
  const L = lookOf(player);
  ok('a slot swaps (new cape replaces old)', L.cape === '#3c1d10');
  ok('wardrobe persisted', JSON.parse(localStorage.getItem('riposte.wardrobe')).cape === 'gaoler_cape');
  respawn();
  ok('outfit survives respawn', lookOf(player).cape === '#3c1d10');
  wardrobe.head = 'duelist_hat'; ok('old saved headwear never hides the plumed hat', lookOf(player).cavalier === '#c2222d' && lookOf(player).feather === '#f3b91f'); delete wardrobe.head;
  let headDrops = 0; for (let i = 0; i < 60; i++) { const q = makeFighter(player.x + 60, GROUND, 'enemy', ['squire', 'duelist', 'shade', 'warden'][i % 4]); q.hp = 1; enemies = [q]; loot = []; kill(q, 1); slowmo = 0; fin = null; if (loot.some(l => l.c.slot === 'head')) headDrops++; }
  ok('headwear no longer drops', headDrops === 0);
  // render every cosmetic without throwing
  let renderErr = '';
  for (const id in COSMETIC_BY_ID) { try { equip(COSMETIC_BY_ID[id]); render(); } catch (x) { renderErr += id + ':' + x.message + ' '; } }
  ok('every cosmetic renders', !renderErr, renderErr);
  localStorage.removeItem('riposte.wardrobe'); wardrobe = {};

  // ---------- 5. full playthrough (god-mode bot cuts down each zone, then walks on) ----------
  newGame(0); let stuck = '', errs = '';
  try {
    for (let z = 0; z < ZONES.length && state === 'play'; z++) {
      let t = 0;
      while (zi === z && state === 'play' && t < 4000) {
        t++; player.invuln = 5; if (player.onGround && ((t % 25 === 0 && groundBelow(player.x + 50, player.y) && groundBelow(player.x + 66, player.y)) || !groundBelow(player.x + 5, player.y) || player.hitWall)) pressed.jump = true;   // hops as it goes (never blind into a pit), and always jumps at a brink or a step
        for (const en of enemies) if (!en.dead && t % 40 === 0) { en.invuln = 0; kill(en, 1); }
        keys.right = true; step();
      }
      if (t >= 4000) { stuck = 'zone ' + z + ' (' + ZONES[z].name + ') q=' + queue.length + ' e=' + enemies.filter(x=>!x.dead).length + ' x=' + player.x.toFixed(0); break; }
    }
    keys.right = false;
  } catch (x) { errs = x.message + ' @ zone ' + zi; }
  ok('playthrough reaches win state', state === 'win' && !stuck && !errs, 'state=' + state + ' ' + stuck + errs + ' kills=' + kills);
  // render each zone
  let zr = '';
  for (let z = 0; z < ZONES.length; z++) { try { newGame(z); run(30); render(); } catch (x) { zr += z + ':' + x.message + ' '; } }
  ok('every zone renders', !zr, zr);

  window.__results = R.join('\n');
})();
// ===== camera / finisher / gore checks (appended) =====
window.__results2 = null;
(async () => {
  for (let i = 0; i < 400 && !window.__results; i++) await new Promise(r => setTimeout(r, 100));
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const run = n => { for (let i = 0; i < n; i++) step(); };
  const origAI = aiInput; window.aiInput = () => ({});
  const spawn = (dx, type = 'squire') => { const e = makeFighter(player.x + dx, GROUND, 'enemy', type); e.onGround = true; return e; };
  // zoom in when close, out when alone
  newGame(0); queue = []; enemies = [spawn(34)]; run(240);
  ok('camera zooms in on a close duel', cam.z > 1.4 && cam.z <= (shade ? 1.9 : 1.6), 'z=' + cam.z.toFixed(2));
  let v = camView();
  ok('zoomed view stays inside the screen', v.x >= 0 && v.y >= 0 && v.x + W / v.z <= W + 1e-6 && v.y + H / v.z <= H + 1e-6);
  const sx = (player.x - camX - v.x) * v.z, ex = (enemies[0].x - camX - v.x) * v.z;
  ok('both fighters are in frame', sx > 10 && sx < W - 10 && ex > 10 && ex < W - 10, sx.toFixed(0) + ',' + ex.toFixed(0));
  enemies[0].x = player.x + 240; run(300);
  ok('camera pulls back for a distant foe', cam.z < 1.05, 'z=' + cam.z.toFixed(2));
  // two foes: far one keeps the camera wide
  enemies = [spawn(30), spawn(250)]; run(300);
  ok('a far second foe keeps the camera wide', cam.z < 1.05, 'z=' + cam.z.toFixed(2));
  // non-final kill: no slow motion
  kill(enemies[0], 1);
  ok('non-final kill: no slow motion', slowmo === 0 && !fin);
  ok('kill leaves blood on the killer blade', player.bloody > 0);
  // final kill: slow motion + close-up
  const before = parts.length; kill(enemies[1], 1);
  ok('final kill starts the finisher', slowmo > 100 && !!fin && parts.length > before + 30, 'slowmo=' + slowmo);
  let maxZ = 0, ticks0 = tick, frames = 0, renderErr = '';
  while (slowmo > 0 && frames < 1000) { step(); frames++; maxZ = Math.max(maxZ, cam.z); if (frames % 10 === 0) { try { render(); } catch (x) { renderErr = x.message; } } }
  ok('finisher zooms to a close-up', maxZ > 1.8, 'maxZ=' + maxZ.toFixed(2));
  ok('finisher renders without errors', !renderErr, renderErr);
  ok('slow motion ends and clears', slowmo === 0 && fin === null, 'frames=' + frames);
  ok('time really slowed', (tick - ticks0) < frames * 0.5, (tick - ticks0) + ' ticks in ' + frames + ' frames');
  ok('zone is marked cleared after finisher', cleared === true);
  run(400);
  ok('camera returns to normal after the finisher', cam.z === 1, 'z=' + cam.z);
  ok('canvas transform hook is removed', !Object.prototype.hasOwnProperty.call(ctx, 'setTransform'));
  // input during slow motion is not lost
  newGame(0); queue = []; enemies = [spawn(60)]; run(20); kill(enemies[0], 1);
  run(30); const y0 = player.y; dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
  let jumped = false; for (let i = 0; i < 40; i++) { step(); if (player.y < y0 - 1) jumped = true; }
  ok('key pressed during slow motion still registers', jumped);
  // boss finisher
  newGame(ZONES.findIndex(z => z.enemies.includes('warden'))); queue = []; const b = spawn(40, 'warden'); b.hp = 1; enemies = [b]; run(10); kill(b, 1);
  ok('boss kill gets the long finisher', slowmo > 150 && fin && fin.boss);
  frames = 0; while (slowmo > 0 && frames < 1500) { step(); frames++; if (frames % 15 === 0) render(); }
  ok('boss finisher ends', slowmo === 0 && !fin);
  // player death: no slow motion, respawn works
  newGame(0); queue = ['squire']; enemies = [spawn(30)]; run(10); kill(player, -1);
  ok('player death: no slow motion', slowmo === 0 && player.dead);
  run(200); ok('player respawns', !player.dead);
  // particle cap holds under heavy gore
  newGame(0); queue = []; for (let i = 0; i < 60; i++) { const e = spawn(30); enemies = [e]; kill(e, 1); slowmo = 0; fin = null; }
  run(20); ok('particle count stays capped', parts.length <= 1200, 'parts=' + parts.length);
  window.aiInput = origAI;
  window.__results2 = R.join('\n');
})();
// ===== visual-effects checks (appended) =====
window.__results3 = null;
(async () => {
  for (let i = 0; i < 600 && !window.__results2; i++) await new Promise(r => setTimeout(r, 100));
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const run = n => { for (let i = 0; i < n; i++) step(); };
  const origAI = aiInput;
  const spawn = (dx, type = 'squire') => { const e = makeFighter(player.x + dx, GROUND, 'enemy', type); e.onGround = true; return e; };
  // sky position: follows the zones and never goes backwards
  let mono = true; for (let i = 1; i < SKY_POS.length; i++) if (SKY_POS[i] < SKY_POS[i - 1]) mono = false;
  ok('sky only moves forward through the climb', mono && SKY_POS.length === ZONES.length);
  newGame(0); ok('zone 1 starts at sunset', skyPos === 0 && curAct().suns.length === 1 && curAct().suns[0].a === 1);
  newGame(ZONES.findIndex(q => q.act === 1)); const a4 = curAct(); ok('storm act keeps rain-slick floor', a4.wet === true && !a4.grass, 'sky=' + skyPos);
  newGame(ZONES.length - 1); const s0 = skyPos, y0 = curAct().suns.find(q => q.a > 0).y;
  player.x = BELL_X - 20; run(200); const s1 = skyPos, y1 = curAct().suns[curAct().suns.length - 1].y;
  ok('dawn breaks as you walk to the bell', s0 < ACTS.length - 1.3 && s1 > ACTS.length - 1.1 && y1 < y0, s0.toFixed(2) + '->' + s1.toFixed(2) + ' sunY ' + y0.toFixed(0) + '->' + y1.toFixed(0));
  player.x = BELL_X; run(5); ok('reaching the bell wins', state === 'win');
  run(430); ok('sun keeps rising after the bell', dawnExtra === 1 && curAct().suns[curAct().suns.length - 1].y < y1);
  let err = ''; try { render(); } catch (x) { err = x.message; } ok('win screen renders', !err, err);
  // palettes are valid colours at every point of the journey
  let bad = '';
  for (let p = 0; p <= ACTS.length - 0.999; p += 0.05) { const A = blendAct(p, ACTS[0]); for (const k of ['far', 'mid', 'near', 'ground', 'rim', 'banner', 'fg', ...A.sky.map((_, i) => 'sky' + i)]) { const v = k.startsWith('sky') ? A.sky[+k.slice(3)] : A[k]; if (!/^#[0-9a-f]{6}$/.test(v)) bad += p.toFixed(2) + ':' + k + '=' + v + ' '; } if (!/^rgba\(\d+,\d+,\d+,[\d.]+\)$/.test(A.grade) || !/^\d+,\d+,\d+$/.test(A.haze)) bad += p.toFixed(2) + ':grade/haze '; }
  ok('blended palettes are valid colours', !bad, bad.slice(0, 120));
  // clash throws a light that lights the fighters
  window.aiInput = () => ({});
  newGame(0); queue = []; enemies = [spawn(20)]; run(10); lights.length = 0; clash(player, enemies[0]);
  ok('a clash throws a flash of light', lights.length === 1 && lightFor(player).flash === true);
  run(30); ok('the flash fades', lights.length === 0 && !lightFor(player).flash);
  // banners: a slash cuts one, the scrap falls
  newGame(0); queue = []; enemies = []; run(5);
  const b = banners.find(q => q.x > 0 && q.x < ZW); player.x = b.x - 6; player.cool = 0; pressed.slash = true; step(); for (const k in pressed) pressed[k] = false; run(14);
  ok('a slash cuts a banner', b.cut && b.len < BANNER_LEN && scraps.length === 1, 'len=' + b.len.toFixed(1));
  run(500); ok('the cut scrap lands and fades', scraps.length === 0);
  newGame(0); ok('banners are whole again in a new game', banners.every(q => !q.cut && q.len === BANNER_LEN));
  // crows
  let withCrows = 0; for (let i = 0; i < 12; i++) { newGame(1); if (crows.length) withCrows++; }
  ok('crows perch in zones', withCrows >= 9, withCrows + '/12');
  for (let i = 0; i < 20 && !crows.length; i++) newGame(1);
  queue = []; enemies = [spawn(200)]; const n0 = crows.filter(c => !c.fly).length; kill(enemies[0], 1); slowmo = 0; fin = null;
  ok('a kill scatters the crows', n0 > 0 && crows.every(c => c.fly), 'perched before=' + n0);
  run(400); ok('scattered crows leave the screen', crows.length === 0, 'left=' + crows.length);
  // torch flame leans when a fighter rushes past
  newGame(0); queue = []; enemies = []; run(5); const t0 = torches.find(t => t > 0 && t < ZW); player.x = t0 - 8; let maxLean = 0;
  for (let i = 0; i < 20; i++) { player.vx = 3; keys.right = true; step(); maxLean = Math.max(maxLean, Math.abs((torchLean[t0] || { x: 0 }).x)); }
  keys.right = false; ok('torch flame leans as you rush past', maxLean > 0.4, 'lean=' + maxLean.toFixed(2));
  run(120); ok('flame settles again', Math.abs(torchLean[t0].x) < 0.05);
  // rain: ripples and lightning silhouettes
  newGame(ZONES.findIndex(z => z.weather === 'rain')); queue = []; enemies = [spawn(40)]; run(30);
  ok('rain makes ripples', ripples.length > 20 && ripples.length <= 90, 'n=' + ripples.length);
  err = ''; try { for (const L of [10, 9, 8, 7, 5, 4, 2, 0]) { lightning = L; render(); if (L === 9 && !silh) err = 'no silhouette at strike'; if (L === 7 && silh) err = 'silhouette too long'; } } catch (x) { err = x.message; }
  ok('lightning silhouette frames render', !err, err);
  newGame(0); lightning = 9; render(); ok('no silhouettes outside the storm', silh === false); lightning = 0;
  // blade trail
  newGame(0); queue = []; enemies = []; run(5); player.cool = 0; pressed.slash = true; step(); for (const k in pressed) pressed[k] = false;
  for (let i = 0; i < 10; i++) { step(); render(); }
  ok('a slash leaves a blade trail', player.trail && player.trail.length >= 5, 'n=' + (player.trail && player.trail.length));
  // soak: real AI fights in every zone, rendering every frame, with forced effects
  window.aiInput = origAI; err = '';
  for (let z = 0; z < ZONES.length && !err; z++) {
    try {
      newGame(z);
      for (let i = 0; i < 420; i++) {
        player.invuln = 5; keys.right = (i % 120) < 50; keys.left = (i % 120) > 85;
        if (i % 37 === 0) pressed.attack = true; if (i % 91 === 0) pressed.slash = true; if (i % 133 === 0) pressed.heavy = true; if (i % 77 === 0) pressed.jump = true;
        if (i === 200 && ZONES[z].weather === 'rain') lightning = 10;
        if (i === 260) for (const e of enemies) if (!e.dead) { e.invuln = 0; e.hp = 1; kill(e, 1); break; }
        step(); render();
      }
      keys.right = keys.left = false;
    } catch (x) { err = 'zone ' + z + ': ' + x.message + ' ' + (x.stack || '').split('\n')[1]; }
  }
  ok('every zone survives a rendered fight', !err, err);
  ok('canvas hook removed after soak', !Object.prototype.hasOwnProperty.call(ctx, 'setTransform'));
  // frame cost
  newGame(3); queue = ['squire', 'thrower']; run(200); const tA = performance.now(); for (let i = 0; i < 60; i++) { step(); render(); } const ms = (performance.now() - tA) / 60;
  ok('a frame in the storm act stays cheap', ms < 8, ms.toFixed(2) + ' ms');
  state = 'title'; err = ''; try { for (let i = 0; i < 30; i++) { step(); render(); } } catch (x) { err = x.message; } ok('title screen renders', !err, err);
  localStorage.removeItem('riposte.wardrobe');
  window.__results3 = R.join('\n');
})();

// ===== combat-flow checks (appended) =====
window.__results4 = null;
(async () => {
  for (let i = 0; i < 900 && !window.__results3; i++) await new Promise(r => setTimeout(r, 100));
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const run = n => { for (let i = 0; i < n; i++) step(); };
  const clearP = () => { for (const k in pressed) pressed[k] = false; };
  const press = k => { pressed[k] = true; step(); clearP(); };
  const origAI = aiInput; window.aiInput = () => ({});
  const solo = () => { newGame(0); queue = []; enemies = []; run(5); clearP(); };
  const pair = (gap, ps, es) => { newGame(0); queue = []; clearP(); const e = makeFighter(player.x + gap, GROUND, 'enemy', 'squire'); e.onGround = true; e.facing = -1; enemies = [e]; player.onGround = true; player.facing = 1; player.stance = player.prevStance = ps; e.stance = e.prevStance = es; return e; };
  // --- input buffer ---
  solo(); player.cool = 3; press('attack');
  ok('early press is not dropped', player.lunge === 0);
  run(9); ok('...it comes out when recovery ends', player.lunge > 0, 'lunge=' + player.lunge);
  solo(); player.cool = 30; press('attack'); run(20);
  ok('a press far too early is forgotten', player.lunge === 0 && bufAct === null);
  solo(); freeze = 9; press('attack'); ok('nothing moves during hit-stop', player.lunge === 0);
  run(14); ok('a press during hit-stop comes out after it', player.lunge > 0, 'lunge=' + player.lunge);
  solo(); player.cool = 4; press('attack'); press('slash'); run(5);
  ok('the latest press wins', player.slash > 0 && player.lunge === 0);
  solo(); press('attack'); run(40); ok('one press gives one thrust', player.lunge === 0 && bufAct === null);
  solo(); player.vy = 1; player.y = GROUND - 4; player.onGround = false; press('jump'); let jumped = false; for (let i = 0; i < 8; i++) { step(); if (player.vy < -3) jumped = true; }
  ok('jump pressed just before landing still jumps', jumped);
  solo(); press('attack'); newGame(0); ok('buffer is cleared by a new game', bufAct === null && bufJump === 0);
  // --- recovery ---
  solo(); press('attack'); for (let i = 0; i < 8 && !player.lunge; i++) step(); const c1 = player.cool; ok('player thrust recovery 16', c1 === 15 || c1 === 16, 'cool=' + c1);
  solo(); press('slash'); ok('player slash recovery 22', player.cool === 21 || player.cool === 22, 'cool=' + player.cool);
  solo(); press('parry'); ok('player parry recovery 20', player.cool === 19 || player.cool === 20, 'cool=' + player.cool);
  let e = pair(200, 1, 1); control(e, { attackP: true }); ok('an enemy thrust starts with a wind-up, not a hit', e.prep === 26 && e.lunge === 0, 'prep=' + e.prep); let wf = 0; while (!e.lunge && wf < 60) { control(e, {}); wf++; } ok('...that lasts its full tell before the blade flies', wf === 26, 'frames=' + wf); ok('enemy thrust recovery unchanged (24)', e.cool === 24);
  e = pair(200, 1, 1); control(e, { slashP: true }); ok('enemy slash recovery unchanged (30)', e.cool === 30);
  e = pair(200, 1, 1); control(e, { parryP: true }); ok('enemy parry recovery unchanged (26)', e.cool === 26);
  // --- roll on its own timer ---
  const pressRoll = () => { keys.right = true; press('roll'); keys.right = false; };
  solo(); press('attack'); run(8); const cBefore = player.cool; pressRoll();
  ok('you can roll out of a thrust recovery', player.roll > 0 && cBefore > 0, 'cool was ' + cBefore);
  run(18); pressRoll(); ok('...but not roll again at once', player.roll === 0, 'rollCd=' + player.rollCd);
  run(14); pressRoll(); ok('roll is back after its own timer', player.roll > 0);
  solo(); pressRoll(); run(17); press('attack'); run(5); ok('you can thrust straight out of a roll', player.lunge > 0);
  e = pair(200, 1, 1); e.cool = 10; control(e, { rollP: true }); ok('enemies still cannot roll mid-recovery', e.roll === 0);
  // --- simultaneous hits clash ---
  e = pair(12, 0, 2); const l0 = lights.length; run(2);
  ok('point-blank at different heights: steel rings, nobody dies', !player.dead && !e.dead && lights.length > l0);
  run(30); ok('...and the clash pushes them apart', Math.abs(e.x - player.x) > 20 && !player.dead && !e.dead, 'gap=' + Math.abs(e.x - player.x).toFixed(1));
  ok('both are free again right after a clash', player.cool === 0 && e.cool === 0);
  let stuck = 0; e = pair(12, 0, 2); for (let i = 0; i < 300; i++) { keys.right = true; step(); if (freeze > 0) stuck++; } keys.right = false;
  ok('walking into a blade does not lock the game in hit-stop', stuck < 150 && !player.dead, 'frozen frames=' + stuck + '/300');
  e = pair(23, 0, 2); press('attack'); run(14); ok('a thrust from range still kills', e.dead && !player.dead);
  e = pair(23, 0, 2); e.cool = 0; control(e, { attackP: true }); run(45); ok('an enemy thrust from range still kills you', player.dead);
  e = pair(32, 0, 2); pressed.attack = true; control(e, { attackP: true }); step(); clearP(); let both = false; for (let i = 0; i < 20; i++) { step(); if (player.dead && e.dead) both = true; }
  ok('thrusting into each other is no longer a double death', !both && !(player.dead && e.dead), 'p=' + player.dead + ' e=' + e.dead);
  // --- parry -> riposte through the hit-stop ---
  const lateParry = () => { control(e, { attackP: true }); for (let i = 0; i < 60 && e.prep > 2; i++) step(); press('parry'); };
  e = pair(34, 1, 0); lateParry(); let parried = false, pressedDuring = false;
  for (let i = 0; i < 30; i++) { if (freeze > 4 && !pressedDuring && e.stun > 0) { pressed.attack = true; pressedDuring = true; parried = true; } keys.right = parried; step(); clearP(); if (e.dead) break; }
  keys.right = false;
  ok('parry, then step in and stab (pressed during the freeze) kills', parried && e.dead && !player.dead, 'parried=' + parried + ' dead=' + e.dead);
  // --- parries flow both ways ---
  e = pair(34, 1, 0); lateParry(); parried = false; pressedDuring = false;
  for (let i = 0; i < 30; i++) { if (freeze > 4 && !pressedDuring && e.stun > 0) { pressed.attack = true; pressedDuring = true; parried = true; } step(); clearP(); if (e.dead) break; }
  ok('parry then stab kills without stepping in', parried && e.dead && !player.dead, 'parried=' + parried + ' dead=' + e.dead);
  e = pair(24, 1, 0); e.parry = 10; press('attack'); let wasStunned = 0; for (let i = 0; i < 14 && !(player.stun > 0); i++) step(); wasStunned = player.stun;
  ok('being parried is a short stagger, not a cutscene', wasStunned > 0 && wasStunned <= 12 && player.cool <= 14, 'stun=' + wasStunned + ' cool=' + player.cool);
  ok('...and the foe who parried you means to riposte', e.riposteE > 0);
  const tf0 = timeF; for (let i = 0; i < 60 && (player.stun > 0 || player.cool > 0); i++) step(); const backIn = timeF - tf0; press('parry'); ok('...and you recover in time to parry that riposte', player.parry > 0 && backIn <= 15, 'stun=' + player.stun + ' cool=' + player.cool);
  const xx = player.x; keys.left = true; run(10); keys.left = false;
  ok('...and you can move again', player.x < xx - 3, 'moved ' + (xx - player.x).toFixed(1));
  e = pair(30, 1, 0); control(e, { attackP: true }); for (let i = 0; i < 60 && e.prep > 2; i++) step(); player.parry = 10; for (let i = 0; i < 14 && !(e.stun > 0); i++) step();
  ok('a parried enemy reels briefly and you get a riposte', e.stun >= 20 && e.stun <= 30 && player.riposteT > 0, 'stun=' + e.stun + ' rip=' + player.riposteT);
  // --- less waiting ---
  window.aiInput = origAI;
  newGame(1); let f0 = 0; while (!enemies.length && f0 < 400) { step(); f0++; } let e1 = enemies[0];
  ok('first foe appears on the ground at the far end', e1 && Math.abs(e1.x - player.x) > 200 && e1.y === GROUND, 'gap=' + (e1 ? Math.abs(e1.x - player.x).toFixed(0) : '-'));
  let pitOk = true, zoneOk = true;
  for (const z of ['The Broken Span', 'The Cistern', 'Shadow Stair', 'The Casting Floor'].map(n => ZONES.findIndex(q => q.name === n))) for (const px of [50, 100, 130, 180, 200, 260]) { newGame(z); player.x = z * ZW + px; queue = ['squire']; spawnT = 1; step(); const q = enemies[0]; if (!q || !solidAt(q.x, GROUND + 1)) pitOk = false; if (q && (q.x < z * ZW + 20 || q.x > (z + 1) * ZW - 20)) zoneOk = false; }
  ok('foes never drop into a pit', pitOk); ok('foes drop inside the zone', zoneOk);
  const hk = ZONES.findIndex(q => q.name === 'Hall of Knives'); newGame(hk); player.x = hk * ZW + 60; queue = ['thrower']; spawnT = 1; step(); ok('knifers still appear at the far wall', Math.abs(enemies[0].x - player.x) > 200, 'gap=' + Math.abs(enemies[0].x - player.x).toFixed(0));
  window.aiInput = () => ({});
  newGame(1); queue = ['squire', 'squire']; spawnT = 1; step(); kill(enemies[0], 1); slowmo = 0; fin = null; let g = 0; while (enemies.filter(q => !q.dead).length === 0 && g < 300) { step(); g++; }
  ok('next foe arrives within a second of a kill', g <= 45, g + ' frames');
  newGame(1); kill(player, -1); g = 0; while (player.dead && g < 300) { step(); g++; } let g2 = 0; while (!enemies.length && g2 < 300) { step(); g2++; }
  ok('you are back up in about a second', g <= 70, g + ' frames'); ok('and a foe is on its way straight after', g2 <= 25, g2 + ' frames');
  ok('you are briefly protected after respawning', player.invuln > 30, 'invuln=' + player.invuln);
  // --- real AI soak: fights still resolve ---
  window.aiInput = origAI; let kills0 = 0, deaths0 = 0, errs = '';
  try {
    for (let z = 0; z < 9; z++) {
      newGame(z); const k0 = kills, d0 = deaths;
      for (let i = 0; i < 1500; i++) {
        const en = enemies.find(q => !q.dead);
        if (en && !player.dead) { keys.right = en.x > player.x + 24; keys.left = en.x < player.x - 24; const md = keys.right ? 1 : keys.left ? -1 : 0; if (md && player.onGround && (player.hitWall || !groundBelow(player.x + md * 7, player.y))) pressed.jump = true; if (Math.abs(en.x - player.x) < 30 && i % 9 === 0) { if (player.stance === en.stance) pressed[Math.random() < 0.5 ? 'up' : 'down'] = true; else pressed.attack = true; } }
        step(); clearP();
      }
      keys.right = keys.left = false; kills0 += kills - k0; deaths0 += deaths - d0;
    }
  } catch (x) { errs = x.message; }
  ok('scripted fights against the real AI resolve', !errs && kills0 > 5, 'kills=' + kills0 + ' deaths=' + deaths0 + ' ' + errs);
  localStorage.removeItem('riposte.wardrobe');
  window.__results4 = R.join('\n');
})();
// ===== practice arena checks (appended) =====
window.__results5 = null;
(async () => {
  for (let i = 0; i < 1200 && !window.__results4; i++) await new Promise(r => setTimeout(r, 100));
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const run = n => { for (let i = 0; i < n; i++) step(); };
  const clearP = () => { for (const k in pressed) pressed[k] = false; };
  state = 'title'; pressed.practice = true; step(); clearP();
  ok('T on the title screen opens the practice arena', state === 'play' && practice === true);
  run(120); const d = enemies[0];
  ok('a training dummy appears', enemies.length === 1 && d && d.type === 'dummy' && d.armed);
  const x0 = d.x; let attacked = false, stances = new Set(); for (let i = 0; i < 1300; i++) { step(); if (d.lunge > 0 || d.slash > 0 || d.windup > 0) attacked = true; stances.add(d.stance); }
  ok('the dummy never moves or attacks', Math.abs(d.x - x0) < 0.01 && !attacked);
  ok('the dummy cycles its guard height', stances.size === 3, [...stances].join(','));
  ok('practice never clears the zone', cleared === false);
  let err = ''; try { render(); } catch (x) { err = x.message; } ok('practice arena renders', !err, err);
  kill(d, 1); ok('no slow motion in practice', slowmo === 0 && !fin);
  let g = 0; while (enemies.filter(q => !q.dead).length === 0 && g < 300) { step(); g++; }
  ok('the dummy comes back after being cut down', g < 90 && enemies.some(q => !q.dead && q.type === 'dummy'), g + ' frames');
  for (let k = 0; k < 5; k++) { const q = enemies.find(z => !z.dead); kill(q, 1); run(120); }
  ok('it keeps coming back', enemies.filter(q => !q.dead).length === 1 && kills === 6, 'kills=' + kills);
  kill(player, -1); run(200); ok('you respawn in practice and the dummy returns', !player.dead && practice && enemies.some(q => !q.dead && q.type === 'dummy'));
  pressed.pause = true; step(); clearP(); ok('pause works in practice', state === 'paused');
  err = ''; try { render(); } catch (x) { err = x.message; } ok('pause menu renders', !err, err);
  pressed.practice = true; step(); clearP(); ok('T in the menu leaves practice', state === 'title' && practice === false);
  newGame(0); run(150); ok('a normal game is unaffected', practice === false && enemies[0] && enemies[0].type === 'squire');
  pressed.pause = true; step(); clearP(); pressed.practice = true; step(); clearP(); ok('T in the pause menu of a normal game opens practice', state === 'play' && practice === true);
  practice = false; state = 'title'; localStorage.removeItem('riposte.wardrobe');
  window.__results5 = R.join('\n');
})();

// ===== duel checks (appended): wind-ups, feints, back-step, riposte exchanges, sparring partner =====
window.__results6 = null;
(async () => {
  for (let i = 0; i < 1500 && !window.__results5; i++) await new Promise(r => setTimeout(r, 100));
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const run = n => { for (let i = 0; i < n; i++) step(); };
  const clearP = () => { for (const k in pressed) pressed[k] = false; };
  const press = k => { pressed[k] = true; step(); clearP(); };
  const origAI = aiInput; const noAI = () => ({}); window.aiInput = noAI;
  const solo = () => { newGame(0); queue = []; enemies = []; run(5); clearP(); keys.attack = false; player.x += 80; };
  const pair = (gap, ps, es, type = 'squire') => { newGame(0); queue = []; clearP(); keys.attack = false; player.x += 80; const e = makeFighter(player.x + gap, GROUND, 'enemy', type); e.onGround = true; e.facing = -1; enemies = [e]; player.onGround = true; player.facing = 1; player.stance = player.prevStance = ps; e.stance = e.prevStance = es; return e; };
  let e;
  // --- your own wind-up and the feint ---
  solo(); press('attack'); ok('your thrust is drawn back first', player.prep > 0 && player.lunge === 0);
  run(5); ok('...and flies within a tenth of a second', player.lunge > 0, 'lunge=' + player.lunge);
  solo(); keys.attack = true; press('attack'); run(25); ok('holding J keeps the blade drawn', player.prep > 0 && player.lunge === 0);
  press('down'); ok('you can switch line while it is drawn', player.stance === 2 && player.prep > 0);
  keys.attack = false; run(2); ok('letting go sends the thrust on the new line', player.lunge > 0 && player.stance === 2);
  solo(); keys.attack = true; press('attack'); run(60); keys.attack = false; ok('a feint cannot be held forever', player.prep === 0);
  solo(); let xa = player.x; press('attack'); run(16); const tapStep = player.x - xa; solo(); xa = player.x; keys.attack = true; press('attack'); run(12); keys.attack = false; run(16); const heldStep = player.x - xa;
  ok('a held thrust lunges deeper than a quick one', heldStep > tapStep + 4, 'quick ' + tapStep.toFixed(1) + ' px, held ' + heldStep.toFixed(1) + ' px');
  solo(); keys.attack = true; press('attack'); run(10); press('parry'); keys.attack = false; ok('a feint can be dropped into a parry', player.prep === 0 && player.parry > 0 && player.lunge === 0);
  e = pair(34, 1, 1); keys.attack = true; press('attack'); run(3); control(e, { attackP: true, aim: 1 }); run(40); keys.attack = false;
  ok('a drawn-back blade guards nothing', player.dead);
  e = pair(22, 1, 1); control(e, { attackP: true, aim: 0 }); run(3); player.stance = player.prevStance = 0; press('attack'); run(10);
  ok('a thrust into a foe\'s wind-up stops them cold', e.dead && !player.dead);
  // --- back-step ---
  solo(); let hx = player.x; press('roll'); ok('SHIFT alone is a back-step, not a roll', player.hop > 0 && player.roll === 0);
  run(14); ok('...that carries you back out of reach', hx - player.x >= 13 && hx - player.x <= 26 && player.facing === 1, 'moved ' + (hx - player.x).toFixed(1));
  solo(); hx = player.x; keys.left = true; press('roll'); keys.left = false; ok('SHIFT with a direction still rolls', player.roll > 0 && player.hop === 0);
  solo(); player.onGround = false; player.y = GROUND - 20; press('roll'); ok('SHIFT in the air is still a dash', player.dash > 0 && player.hop === 0);
  // --- answering a telegraphed thrust ---
  e = pair(34, 1, 0); control(e, { attackP: true, aim: 0 }); ok('the wind-up shows the height it will strike at', e.prep > 0 && e.stance === 0);
  run(8); press('up'); run(34); ok('matching that height blocks it', !player.dead && !e.dead && e.over === 0);
  e = pair(34, 1, 0); control(e, { attackP: true, aim: 0 }); run(50); ok('doing nothing gets you killed', player.dead);
  e = pair(34, 1, 0); control(e, { attackP: true, aim: 0 }); run(22); press('roll'); let sawOver = 0; for (let i = 0; i < 30; i++) { step(); sawOver = Math.max(sawOver, e.over); }
  ok('hopping back makes it miss, and the foe overextends', !player.dead && sawOver >= 18, 'over=' + sawOver);
  e = pair(34, 1, 0); control(e, { attackP: true, aim: 0 }); run(22); press('roll'); for (let i = 0; i < 30 && !(e.over > 0); i++) step();
  press('up'); keys.right = true; let punished = false; for (let i = 0; i < 22; i++) { if (Math.abs(e.x - player.x) < 26 && !player.prep && !player.lunge) pressed.attack = true; step(); clearP(); if (e.dead) { punished = true; break; } } keys.right = false;
  ok('an overextended foe is open even at their own blade height', punished && player.stance === e.stance);
  // --- parry -> riposte ---
  const lateParry = () => { control(e, { attackP: true, aim: 0 }); for (let i = 0; i < 60 && e.prep > 2; i++) step(); press('parry'); for (let i = 0; i < 12 && !(e.stun > 0); i++) step(); };
  e = pair(34, 1, 0); lateParry(); ok('a timed parry beats the thrust aside', e.stun > 0 && !player.dead && player.riposteT > 0, 'stun=' + e.stun);
  freeze = 0; press('attack'); ok('the riposte has no wind-up', player.lunge > 0 && player.prep === 0, 'lunge=' + player.lunge + ' prep=' + player.prep);
  run(8); ok('...and kills the reeling foe', e.dead);
  e = pair(34, 1, 0, 'duelist'); lateParry(); const reelD = e.stun; e = pair(34, 1, 0, 'squire'); lateParry();
  ok('better fencers recover from a parry faster', reelD < e.stun, 'duelist ' + reelD + ' vs squire ' + e.stun);
  // --- foes answer back (real AI) ---
  window.aiInput = origAI;
  let cp = 0; for (let k = 0; k < 60; k++) { e = pair(30, 1, 0, 'duelist'); e.parried = true; e.cool = 0; if (origAI(e).parryP) cp++; }
  ok('a duelist often tries to parry a late riposte', cp > 15 && cp < 50, cp + '/60');
  cp = 0; for (let k = 0; k < 40; k++) { e = pair(30, 1, 0, 'squire'); e.parried = true; e.cool = 0; if (origAI(e).parryP) cp++; }
  ok('a squire never does', cp === 0);
  let baited = 0, killedAfter = 0, tries = 0;
  for (let k = 0; k < 60; k++) {
    e = pair(27, 2, 0, 'duelist'); e.react = 9999; e.plan = 'guard'; e.want = 0; e.seenS = 0; e.cool = 0; e.rollCd = 999; keys.attack = true; press('attack');
    let p0 = false; for (let i = 0; i < 9; i++) { step(); if (e.parry > 0) p0 = true; }
    if (p0) { baited++; keys.right = true; run(8); keys.attack = false; for (let i = 0; i < 12; i++) { step(); if (e.dead) { killedAfter++; break; } } }
    keys.attack = false; keys.right = false;
  }
  ok('a held wind-up draws out a duelist\'s parry about half the time', baited > 15 && baited < 48, baited + '/60');
  ok('...and striking after the parry has passed lands', killedAfter >= baited * 0.8, killedAfter + '/' + baited);
  let tapParried = 0; for (let k = 0; k < 60; k++) { e = pair(25, 2, 0, 'duelist'); e.react = 9999; e.plan = 'guard'; e.want = 0; e.seenS = 0; e.cool = 0; e.rollCd = 999; keys.right = true; press('attack'); for (let i = 0; i < 16; i++) { step(); if (player.stun > 0) { tapParried++; break; } } keys.right = false; }
  ok('a plain thrust at a duelist is parried about half the time', tapParried > 15 && tapParried < 48, tapParried + '/60');
  e = pair(21, 2, 0, 'duelist'); e.react = 9999; e.cool = 0; e.rollCd = 999; keys.right = true; press('attack'); e.parry = 10; for (let i = 0; i < 12 && !(player.stun > 0); i++) { e.parry = Math.max(e.parry, 3); step(); } keys.right = false;
  let rp = 0, rpPrep = 0; const tfr = timeF; for (let i = 0; i < 24; i++) { step(); if (e.prep > 0 && !rp) { rp = timeF - tfr; rpPrep = e.prep; } }
  ok('a foe who parries you ripostes at once, with a tell you can read', rp > 0 && rp <= 4 && rpPrep >= 15, 'started after ' + rp + ' frames, prep=' + rpPrep);
  for (let i = 0; i < 40 && e.prep > 2; i++) step(); press('parry'); for (let i = 0; i < 10 && !(e.stun > 0); i++) step();
  ok('...and you can parry that riposte back', e.stun > 0 && !player.dead, 'stun=' + e.stun + ' pdead=' + player.dead);
  let fe = 0; for (let k = 0; k < 60; k++) { e = pair(34, 1, 0, 'duelist'); e.cool = 0; control(e, { attackP: true, aim: 0 }); e.feinted = false; run(5); press('up'); const s0 = e.stance; for (let i = 0; i < 12; i++) step(); if (e.stance !== s0 && e.prep > 0) fe++; }
  ok('a duelist sometimes slips around an early block', fe > 12 && fe < 45, fe + '/60');
  fe = 0; for (let k = 0; k < 30; k++) { e = pair(34, 1, 0, 'squire'); e.cool = 0; control(e, { attackP: true, aim: 0 }); run(5); press('up'); const s0 = e.stance; for (let i = 0; i < 12; i++) step(); if (e.stance !== s0) fe++; }
  ok('a squire never feints', fe === 0);
  // --- foes attack from fencing distance with a tell ---
  let started = 0, farEnough = 0, offLine = 0;
  for (let k = 0; k < 20; k++) {
    e = pair(60, 1, 1, 'squire'); e.plan = 'attack'; e.react = 9999; e.cool = 0;
    for (let i = 0; i < 500; i++) { e.plan = 'attack'; e.react = 9999; step(); if (e.prep > 0) { started++; if (Math.abs(e.x - player.x) >= 28) farEnough++; if (e.stance !== player.stance) offLine++; break; } if (player.dead || e.dead) break; }
  }
  ok('an attacking foe winds up', started === 20, started + '/20');
  ok('...from beyond your reach', farEnough === started, farEnough + '/' + started);
  ok('...at a height your blade is not on', offLine === started, offLine + '/' + started);
  // --- sparring partner ---
  window.aiInput = origAI;
  state = 'title'; pressed.practice = true; step(); clearP(); run(60);
  press('foe2'); run(60); let sp = enemies.find(q => !q.dead);
  ok('2 in practice brings the sparring partner', practice && sp && sp.type === 'sparrer');
  let spAtk = 0, spX = 0; for (let i = 0; i < 900; i++) { step(); const q = enemies.find(z => !z.dead); if (q && q.prep === 1) spAtk++; }
  ok('he attacks on a steady beat', spAtk >= 3 && spAtk <= 12, spAtk + ' attacks in 15 s');
  ok('his touches do not kill you', !player.dead && deaths === 0 && touched > 0, 'touched=' + touched);
  let err = ''; try { render(); } catch (x) { err = x.message; } ok('sparring renders', !err, err);
  sp = enemies.find(q => !q.dead); kill(sp, 1); run(120); ok('he comes back when beaten', enemies.some(q => !q.dead && q.type === 'sparrer'));
  press('foe1'); run(60); ok('1 brings the dummy back', enemies.some(q => !q.dead && q.type === 'dummy') && !enemies.some(q => !q.dead && q.type === 'sparrer'));
  practice = false; practiceFoe = 'dummy'; state = 'title';
  // --- everything draws ---
  window.aiInput = noAI; err = '';
  try {
    e = pair(34, 1, 0); control(e, { attackP: true, aim: 0 }); run(3); render(); run(40); render(); e.over = 10; render();
    solo(); press('roll'); render(); keys.attack = true; press('attack'); run(8); render(); keys.attack = false; player.riposteT = 20; run(3); render();
  } catch (x) { err = x.message; }
  ok('wind-up, overextension, hop and riposte all render', !err, err);
  // --- real fights still resolve, both ways, with no errors ---
  window.aiInput = origAI; let pk = 0, ek = 0; err = '';
  try {
    for (let k = 0; k < 24; k++) {
      e = pair(70, 1, 1, ['squire', 'duelist', 'acolyte', 'shade'][k % 4]);
      for (let i = 0; i < 1500; i++) {
        if (i % 29 === 0) pressed.attack = true; if (i % 53 === 0) pressed.up = true; if (i % 71 === 0) pressed.down = true; if (i % 97 === 0) pressed.parry = true; if (i % 131 === 0) pressed.roll = true;
        keys.right = (i % 200) < 120 && Math.abs(e.x - player.x) > 30;
        step(); clearP(); if (i % 40 === 0) render();
        if (e.dead) { pk++; break; } if (player.dead) { ek++; break; }
      }
      keys.right = false;
    }
  } catch (x) { err = x.message + ' ' + (x.stack || '').split('\n')[1]; }
  ok('24 real fights run without an error', !err, err);
  ok('...and they end (someone wins)', pk + ek >= 20, 'you ' + pk + ', them ' + ek);
  ok('...with both sides able to win', pk > 0 && ek > 0, 'you ' + pk + ', them ' + ek);
  window.aiInput = origAI; newGame(0); state = 'title'; localStorage.removeItem('riposte.wardrobe');
  window.__results6 = R.join('\n');
})();

// ===== visual checks (appended): cloth, sparks, embers, scars, stains, stuck swords, title scene =====
window.__results7 = null;
(async () => {
  for (let i = 0; i < 1800 && !window.__results6; i++) await new Promise(r => setTimeout(r, 100));
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const run = n => { for (let i = 0; i < n; i++) step(); };
  const clearP = () => { for (const k in pressed) pressed[k] = false; };
  const origAI = aiInput; window.aiInput = () => ({});
  let err = '';
  // title: storm scene draws, with and without a lightning strike
  state = 'title'; clearP();
  try { run(30); lightning = 0; render(); lightning = 9; render(); lightning = 4; render(); lightning = 0; } catch (x) { err = x.message; }
  ok('title scene renders (calm and in lightning)', !err, err);
  ok('title camera pushes in on the swordsman', cam.z > 1.5, 'z=' + cam.z.toFixed(2));
  ok('title weather is rain', curAct().wet === true);
  // cloth
  newGame(0); queue = []; enemies = []; run(40); const rest = player.cx || 0;
  keys.right = true; run(25); keys.right = false; const trailing = player.cx;
  ok('the coat trails behind a run', trailing < rest - 1, 'rest ' + rest.toFixed(2) + ', running ' + trailing.toFixed(2));
  let swung = false; for (let i = 0; i < 40; i++) { step(); if (player.cx > windNow() + 0.1) swung = true; }   // past where the wind alone would hold it
  ok('...and swings through when you stop', swung);
  player.vy = -4; player.onGround = false; let lifted = 0; for (let i = 0; i < 45; i++) { step(); lifted = Math.min(lifted, player.cy); }
  ok('...and lifts as you fall', lifted < -0.8, 'cy=' + lifted.toFixed(2));
  ok('cloth values stay sane', [player.cx, player.cy, player.cvx, player.cvy].every(v => Number.isFinite(v) && Math.abs(v) < 8));
  // sparks bounce and die
  newGame(0); queue = []; enemies = []; run(10); parts = []; sparks(player.x + 20, GROUND - 10);
  const sp0 = parts.filter(p => p.spark).length; let bounced = 0; for (let i = 0; i < 60; i++) { step(); bounced = Math.max(bounced, ...parts.filter(p => p.spark).map(p => p.b)); }
  ok('a clash throws heavy sparks', sp0 >= 6, sp0 + ' sparks');
  ok('...that bounce on the stone', bounced >= 1, 'bounces=' + bounced);
  run(120); ok('...and burn out', parts.filter(p => p.spark).length === 0);
  // embers
  newGame(0); queue = []; enemies = []; run(200); const em = parts.filter(p => p.ember).length;
  ok('torches shed embers', em > 3 && em < 200, em + ' embers');
  // scars
  newGame(0); queue = []; const e = makeFighter(player.x + 26, GROUND, 'enemy', 'squire'); e.onGround = true; e.facing = -1; enemies = [e]; player.onGround = true;
  for (let i = 0; i < 12; i++) clash(player, e);
  ok('clashes score the stone', scars.length >= 3 && scars.length <= 12, scars.length + ' scars');
  for (let i = 0; i < 300; i++) scar(player.x + (i % 40), player.y); ok('scars are capped', scars.length <= 90);
  err = ''; try { render(); } catch (x) { err = x.message; } ok('scarred stone renders', !err, err);
  respawn(); ok('scars survive a respawn', scars.length > 0); newGame(0); ok('...and are wiped by a new run', scars.length === 0);
  // blood stays
  newGame(0); queue = []; enemies = []; run(10); parts = []; spray(player.x + 10, GROUND - 8, 1, 20, '#a0141c'); run(600);
  ok('blood is still on the stone ten seconds later', parts.filter(p => p.landed).length >= 10, parts.filter(p => p.landed).length + ' stains');
  const rz = ZONES.findIndex(z => z.weather === 'rain');
  newGame(rz); queue = []; enemies = []; run(10); parts = []; spray(player.x + 10, GROUND - 8, 1, 20, '#a0141c'); run(900);
  ok('...but rain washes it away', rz >= 0 && parts.filter(p => p.stick && p.landed).length === 0, 'rain zone ' + rz + ', ' + parts.filter(p => p.stick && p.landed).length + ' left');
  // swords stick
  newGame(0); queue = []; enemies = []; run(10); swords = [{ x: player.x + 40, y: GROUND - 30, vx: 0.8, vy: 0, onGround: false, age: 0 }]; run(80);
  ok('a falling sword sticks point-first in the ground', swords.length === 1 && swords[0].onGround && typeof swords[0].stuck === 'number', JSON.stringify(swords[0] && swords[0].stuck));
  err = ''; try { render(); } catch (x) { err = x.message; } ok('stuck sword renders', !err, err);
  player.armed = false; player.x = swords[0].x - 10; keys.right = true; run(30); keys.right = false; ok('...and can still be picked up', player.armed);
  // finisher beat + blur
  newGame(0); queue = []; const q = makeFighter(player.x + 22, GROUND, 'enemy', 'squire'); q.onGround = true; enemies = [q]; cleared = false; run(20); kill(q, 1);
  err = ''; let sawBeat = false; try { for (let i = 0; i < 30; i++) { step(); render(); if (silh) sawBeat = true; } } catch (x) { err = x.message; }
  ok('the finisher flashes to a silhouette', sawBeat && !err, err);
  ok('...and only for a moment', !silh);
  // every zone still draws, and fast enough
  err = ''; let worst = 0;
  try { for (let z = 0; z < ZONES.length; z++) { newGame(z); run(30); render(); const t0 = performance.now(); for (let i = 0; i < 5; i++) render(); /* the first frame of an act builds its backdrop once: not counted */ worst = Math.max(worst, (performance.now() - t0) / 5); } } catch (x) { err = x.message; }
  ok('all zones render', !err, err);
  ok('a frame still draws in well under 16 ms', worst < 12, 'slowest zone ' + worst.toFixed(1) + ' ms');
  window.aiInput = origAI; newGame(0); state = 'title'; localStorage.removeItem('riposte.wardrobe');
  window.__results7 = R.join('\n');
})();

// ===== props & map checks (appended) =====
window.__results8 = null;
(async () => {
  for (let i = 0; i < 2000 && !window.__results7; i++) await new Promise(r => setTimeout(r, 100));
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const run = n => { for (let i = 0; i < n; i++) step(); };
  const clearP = () => { for (const k in pressed) pressed[k] = false; };
  const press = k => { pressed[k] = true; step(); clearP(); };
  const origAI = aiInput; window.aiInput = () => ({});
  // a duel beside the first pot of zone 0: player stands by the pot, foe `gap` to the right at the same blade height
  const byPot = (gap, type = 'squire') => { newGame(0); queue = []; clearP(); run(3); const p = props[0]; player.x = p.x - 6; player.onGround = true; player.facing = 1; const e = makeFighter(player.x + gap, GROUND, 'enemy', type); e.onGround = true; e.facing = -1; e.stance = e.prevStance = 1; enemies = [e]; cleared = false; return e; };
  let e = byPot(90);
  ok('zone 0 has things to throw', props.length >= 2, props.map(p => p.kind).join(','));
  ok('standing by a pot offers it', nearProp(player) === props[0]);
  const n0 = props.length; press('grab');
  ok('E sends it flying at once', props.some(p => p.fly) && player.fling > 0);
  let hitAt = 0; for (let i = 1; i <= 40 && !hitAt; i++) { step(); if (e.stun > 0) hitAt = i; }
  ok('it reaches a foe 90 px away in a blink', hitAt > 0 && hitAt <= 22, hitAt + ' frames');
  ok('the foe is stunned for most of a second', e.stun >= 38 && e.stun <= 46, 'stun=' + e.stun);
  ok('the pot is gone', props.length === n0 - 1);
  ok('it leaves debris on the stone', parts.some(p => p.debris));
  freeze = 0; run(8); player.x = e.x - 21; press('attack'); run(12);
  ok('a stunned foe is open even at your own blade height', e.dead);
  e = byPot(90, 'warden'); press('grab'); let bs = 0; for (let i = 0; i < 40; i++) { step(); bs = Math.max(bs, e.stun); }
  ok('a boss shakes it off faster', bs > 0 && bs <= 22, 'stun=' + bs);
  e = byPot(60); press('grab'); let ps = 0; for (let i = 0; i < 40; i++) { e.parry = 5; step(); ps = Math.max(ps, e.stun); }
  ok('a foe who is parrying bats it away', ps === 0 && !props.some(p => p.fly));
  e = byPot(60); e.prep = 20; e.atkId = 1; press('grab'); for (let i = 0; i < 30 && !(e.stun > 0); i++) step();
  ok('a hit knocks a foe out of their wind-up', e.stun > 0 && e.prep === 0 && e.lunge === 0);
  newGame(0); queue = []; enemies = []; clearP(); run(3); player.x = props[0].x - 6; const n1 = props.length; press('grab'); run(90);
  ok('with no foe about it is simply thrown and breaks', props.length === n1 - 1);
  newGame(0); queue = []; enemies = []; clearP(); run(3); player.x = props[0].x - 40; const n2 = props.length; press('grab'); run(5);
  ok('E does nothing when nothing is in reach', props.length === n2 && !props.some(p => p.fly));
  e = byPot(90); press('grab'); run(40); kill(player, -1); run(200);
  ok('props are back after you fall', !player.dead && props.length === (ZONES[0].props || []).length, props.length + ' props');
  state = 'title'; pressed.practice = true; step(); clearP(); run(30); player.x = props[0].x - 6; press('grab'); run(100);
  const gone = props[0].back > 0; run(260);
  ok('in practice a thrown prop comes back', gone && props[0].back === 0 && !props[0].fly && nearProp(Object.assign({}, player, { x: props[0].x })) === props[0]);
  practice = false; state = 'title';
  let err = ''; try { e = byPot(90); render(); press('grab'); run(3); render(); run(30); render(); } catch (x) { err = x.message; }
  ok('props render at rest, in flight and broken', !err, err);
  // --- maps ---
  let bad = [];
  for (let z = 0; z < ZONES.length; z++) {
    const z0 = z * ZW; newGame(z); queue = [];
    for (const p of props) if (groundYAt(p.x, 100) !== p.y || solidAt(p.x, p.y - 1)) bad.push('prop ' + z + '@' + (p.x - z0));
    for (const t of torches) if (t >= z0 && t < z0 + ZW && (groundYAt(t, 100) !== GROUND || solidAt(t, GROUND - 1))) bad.push('torch ' + z + '@' + (t - z0));
    for (const dx of [4, 26, 30, 294, 316]) if (groundYAt(z0 + dx, GROUND - 4) !== GROUND || solidAt(z0 + dx, GROUND - 2)) bad.push('edge ' + z + '@' + dx);
  }
  ok('every prop and torch stands on the floor, and zone edges are level', bad.length === 0, bad.join(' '));
  ok('most zones now have their own shape', ZONES.filter((zn, z) => solids.filter(s => s.x >= z * ZW && s.x < (z + 1) * ZW).length + platforms.filter(p => p.x >= z * ZW && p.x < (z + 1) * ZW).length > 1).length >= 8);
  // you can cross every zone (a simple bot: run right, jump at walls and edges)
  bad = [];
  for (let z = 0; z < ZONES.length - 1; z++) {
    newGame(z); queue = []; enemies = []; cleared = true; clearP(); let done = false;
    for (let i = 0; i < 900 && !done; i++) { keys.right = true; if (player.onGround && (player.hitWall || !groundBelow(player.x + 7, player.y))) pressed.jump = true; step(); clearP(); if (player.dead) break; if (player.x > z * ZW + 300) done = true; }
    keys.right = false; if (!done) bad.push(z + (player.dead ? ' died' : ' stuck@' + Math.round(player.x - z * ZW)));
  }
  ok('every zone can be crossed on foot', bad.length === 0, bad.join(', '));
  // and foes can cross it to reach you
  window.aiInput = origAI; bad = []; const fellIn = [];
  for (let z = 0; z < ZONES.length - 1; z++) {
    let best = 999;
    for (let k = 0; k < 2 && best > 60; k++) {
      newGame(z); clearP(); queue = [ZONES[z].enemies[0]]; spawnT = 1; player.invuln = 9999; player.x = z * ZW + (z === 2 ? 80 : 50);
      for (let i = 0; i < 900; i++) { player.invuln = 9999; step(); const q = enemies[0]; if (q && q.fell) { fellIn.push(z); break; } if (q && !q.dead) best = Math.min(best, Math.abs(q.x - player.x)); if (best < 45) break; }
    }
    if (best > 60) bad.push(z + ' (closest ' + Math.round(best) + ')');
  }
  ok('foes can reach you across every layout', bad.length === 0, bad.join(', '));
  ok('...without falling into a pit on the way', fellIn.length === 0, 'fell in zones ' + fellIn.join(','));
  let falls = 0; for (let k = 0; k < 12; k++) { const z = ['The Broken Span', 'The Cistern', 'Shadow Stair'].map(n => ZONES.findIndex(q => q.name === n))[k % 3]; newGame(z); clearP(); queue = [ZONES[z].enemies[0]]; spawnT = 1; player.x = z * ZW + (z === 2 ? 80 : 50); for (let i = 0; i < 500; i++) { player.invuln = 9999; step(); if (enemies[0] && enemies[0].fell) { falls++; break; } } }
  ok('foes do not overshoot the gaps when they run in', falls === 0, falls + '/12 fell');
  err = ''; try { for (let z = 0; z < ZONES.length; z++) { newGame(z); run(20); render(); } } catch (x) { err = x.message; } ok('every reshaped zone renders', !err, err);
  window.aiInput = origAI; newGame(0); state = 'title'; localStorage.removeItem('riposte.wardrobe');
  window.__results8 = R.join('\n');
})();

// ===== longer climb: new levels, the frozen act, reavers and the Falconer (appended) =====
window.__results9 = null;
(async () => {
  for (let i = 0; i < 2400 && !window.__results8; i++) await new Promise(r => setTimeout(r, 100));
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const run = n => { for (let i = 0; i < n; i++) step(); };
  const clearP = () => { for (const k in pressed) pressed[k] = false; };
  const zoneOf = name => ZONES.findIndex(z => z.name === name);
  ok('the climb ends at the bell', ZONES.length >= 17 && ZONES[ZONES.length - 1].name === 'The Bell' && BELL_X === (ZONES.length - 1) * ZW + 240);
  const NEW = ['The Gatehouse', 'The Cistern', 'The White Parapet', 'The Rookery', 'The Frozen Stair', "The Falconer's Roost", 'The Ossuary'];
  ok('all seven new landings exist', NEW.every(n => zoneOf(n) >= 0), NEW.filter(n => zoneOf(n) < 0).join(','));
  ok('acts only ever move forward', ZONES.every((z, i) => i === 0 || z.act === ZONES[i - 1].act || z.act === ZONES[i - 1].act + 1));
  ok('every act opens with a title card', ZONES.every((z, i) => !!z.title === (i === 0 || z.act !== ZONES[i - 1].act)));
  ok('every foe on the list is a real type with a look', ZONES.every(z => z.enemies.every(t => TYPES[t] && LOOKS[t])));
  ok('bosses stand alone: Gaoler, Falconer, Warden', ['gaoler', 'falconer', 'warden'].every(b => { const z = ZONES.find(q => q.enemies.includes(b)); return z && z.enemies.length === 1 && TYPES[b].boss; }));
  // the frozen act
  const fz = zoneOf('The White Parapet'); newGame(fz); run(20); const A = curAct();
  ok('the frozen act has snow, ice and a pale moon', A.snow === true && A.wet === true && !A.grass && A.moons.length === 1 && A.moons[0].pale === true && A.starA === 1, 'sky=' + skyPos);
  const y0 = weatherP.map(w => w.y).slice(); run(10); ok('snow falls', ZONES[zi].weather === 'snow' && weatherP.filter((w, i) => w.y > y0[i]).length > weatherP.length * 0.8);
  ok('a steady wind blows the snow', windNow() < 0.2);
  newGame(zoneOf("The Falconer's Roost")); run(700); const B = curAct();
  ok('at the roost the pale moon sets as the green sun of the gardens rises', B.moons.length === 1 && B.moons[0].pale && B.suns.length === 1 && B.suns[0].a > 0.2 && B.suns[0].a < 0.6, B.moons.map(m => m.a.toFixed(2)).join('/') + ' sun ' + B.suns.map(m => m.a.toFixed(2)).join('/'));
  newGame(zoneOf("The Gardener's Rest")); run(700); const Gd = curAct();
  ok("...and over the Gardener's Rest the sun sets as the Observatory's pale moon rises", Gd.suns.length === 1 && Gd.moons.length === 1 && Gd.moons[0].pale && Gd.moons[0].a > 0.2 && Gd.moons[0].a < 0.6, 'moon ' + Gd.moons.map(m => m.a.toFixed(2)).join('/'));
  newGame(zoneOf('The Dais')); run(20); ok('the spire keeps its blood moon and ash', curAct().moons.length === 1 && !curAct().moons[0].pale && !curAct().snow && ZONES[zi].weather === 'ash');
  state = 'title'; skyKey = ''; const TA = curAct(); ok('the title storm is unchanged', TA.wet === true && !TA.snow && TA.moons.length === 1 && !TA.moons[0].pale); newGame(0);
  // reavers
  const origAI = aiInput;
  newGame(fz); let f0 = 0; while (!enemies.length && f0 < 400) { step(); f0++; }
  ok('a reaver meets you on the parapet', enemies[0] && enemies[0].type === 'reaver' && enemies[0].T.dash && enemies[0].T.slash > 0);
  let slashes = 0, closest = 999; for (let i = 0; i < 1500; i++) { player.invuln = 9999; player.armed = true; for (const e of enemies) e.invuln = 3; step(); const q = enemies.find(e => !e.dead); if (!q) break; if (q.slash > 0) slashes++; closest = Math.min(closest, Math.abs(q.x - player.x)); }
  ok('reavers crowd in and slash', closest < 26 && slashes > 0, 'closest ' + closest.toFixed(0) + ', slash frames ' + slashes);
  window.aiInput = () => ({}); newGame(fz); queue = []; const rv = makeFighter(player.x + 22, GROUND, 'enemy', 'reaver'); rv.onGround = true; rv.facing = -1; enemies = [rv]; run(3); rv.cool = 0; player.invuln = 0;
  window.aiInput = e => e === rv && !rv.slash && !rv.did2 ? (rv.did2 = true, { slashP: true }) : {}; step(); const s0 = rv.slash; let warn = 0; while (rv.slash > 13 && !player.dead && warn < 60) { step(); warn++; }
  ok('a reaver holds the cut high for a beat before it falls', s0 >= 29 && warn >= 15 && !player.dead && !rv.dead, 'slash ' + s0 + ', warning ' + warn + ' frames');
  run(5); ok('...and then it cuts through a guard', player.dead || touched > 0 || player.invuln > 0, 'dead ' + player.dead);
  newGame(fz); queue = []; const rv2 = makeFighter(player.x + 22, GROUND, 'enemy', 'reaver'); rv2.onGround = true; rv2.facing = -1; enemies = [rv2]; window.aiInput = e => e === rv2 && !rv2.did2 ? (rv2.did2 = true, { slashP: true }) : {}; run(3); rv2.cool = 0; rv2.did2 = false; step(); run(4);
  pressed.attack = true; step(); clearP(); run(14); ok('a quick thrust while the blade is up kills the reaver', rv2.dead && !player.dead, 'reaver dead ' + rv2.dead + ', player dead ' + player.dead); slowmo = 0; fin = null; freeze = 0;
  window.aiInput = origAI;
  // the Falconer
  newGame(zoneOf("The Falconer's Roost")); f0 = 0; while (!enemies.length && f0 < 400) { step(); f0++; } const F = enemies[0];
  ok('the Falconer waits at the far wall and speaks', F && F.type === 'falconer' && Math.abs(F.x - player.x) > 200 && speech && speech.who === 'THE FALCONER');
  let flew = 0, home = false; for (let i = 0; i < 3600 && !(flew && home); i++) { player.invuln = 9999; F.invuln = 3; if (!F.entering && Math.abs(F.x - player.x) < 70) player.x = F.x - 90; step(); if (hazards.some(h => h.k === 'bird')) flew++; else if (flew) home = true; if (F.dead) break; }
  ok('she looses her falcon, keeps her blade, and the bird comes home', flew > 0 && home && F.armed && !F.birdOut, 'flew ' + flew + ' home ' + home);
  window.aiInput = () => ({}); newGame(zoneOf("The Falconer's Roost")); queue = []; const b = makeFighter(player.x + 40, GROUND, 'enemy', 'falconer'); b.onGround = true; enemies = [b]; run(5);
  const hp0 = b.hp; kill(b, 1); ok('she takes three wounds', hp0 === 3 && b.hp === 2 && !b.dead);
  b.hp = 1; b.invuln = 0; kill(b, 1); ok('her fall is a coup de grâce', b.dead && fin && fin.boss === true); slowmo = 0; fin = null; freeze = 0;
  ok('new foes drop new cosmetics', COSMETIC_BY_ID.reaver_mantle && COSMETIC_BY_ID.falconer_cloak && COSMETIC_BY_ID.falconer_mask);
  // layouts
  window.aiInput = origAI;
  let bad = []; for (const n of NEW) { const z = zoneOf(n), z0 = z * ZW; if (!solidAt(z0 + 26, GROUND + 1) || !solidAt(z0 + 294, GROUND + 1) || solidAt(z0 + 26, GROUND - 1) || solidAt(z0 + 294, GROUND - 1)) bad.push(n); }
  ok('both ends of each new landing are level ground for foes to walk in on', bad.length === 0, bad.join(','));
  bad = []; for (const n of NEW) { const z = zoneOf(n); for (const t of torches.filter(t => t > z * ZW && t < (z + 1) * ZW)) if (platforms.some(p => t > p.x - 4 && t < p.x + p.w + 4 && p.y > 100) || !solidAt(t, GROUND + 1) || solidAt(t, GROUND - 1)) bad.push(n + '@' + (t - z * ZW)); }
  ok('no torch stands under a platform, on a step or over a pit', bad.length === 0, bad.join(','));
  bad = []; for (const n of NEW) { const z = zoneOf(n); newGame(z); for (const p of props) if (!solidAt(p.x, p.y + 1) && !platforms.some(q => p.x >= q.x && p.x <= q.x + q.w && Math.abs(q.y - p.y) < 1)) bad.push(n + '@' + (p.x - z * ZW)); }
  ok('every prop on the new landings rests on something', bad.length === 0, bad.join(','));
  // whole fights on the new landings: an untouchable player who only walks right must see every foe arrive
  bad = []; const fell = [];
  for (const n of NEW) {
    const z = zoneOf(n); newGame(z); clearP(); let seen = 0, t = 0;
    for (; t < 2600 && seen < ZONES[z].enemies.length; t++) { player.invuln = 9999; step(); for (const e of enemies) { if (!e.counted) { e.counted = true; seen++; } if (e.fell && !e.fellNoted) { e.fellNoted = true; fell.push(n + ':' + e.type); } if (!e.dead && t % 90 === 0 && Math.abs(e.x - player.x) < 60) kill(e, 1); } slowmo = 0; fin = null; }
    if (seen < ZONES[z].enemies.length) bad.push(n + ' ' + seen + '/' + ZONES[z].enemies.length);
  }
  ok('every foe on the new landings arrives', bad.length === 0, bad.join(', '));
  ok('...and none walks into a pit', fell.length === 0, fell.join(', '));
  let err = ''; try { for (const n of NEW) { newGame(zoneOf(n)); for (let i = 0; i < 240; i++) { step(); if (i % 8 === 0) render(); } } } catch (x) { err = x.message + ' @' + ZONES[zi].name; }
  ok('the new landings play and draw without errors', !err, err);
  let worst = 0; for (const n of NEW) { newGame(zoneOf(n)); run(60); const t0 = performance.now(); for (let i = 0; i < 5; i++) render(); worst = Math.max(worst, (performance.now() - t0) / 5); }
  ok('the new landings draw fast enough', worst < 14, worst.toFixed(1) + ' ms');
  newGame(0); ok('progress pips fit the longer climb', 18 + ZONES.length * pipStep() < W * S / 2);
  window.aiInput = origAI; newGame(0); state = 'title'; localStorage.removeItem('riposte.wardrobe');
  window.__results9 = R.join('\n');
})();

// ===== builds: relics, the choice after each landing, and foes that scale (appended) =====
window.__results10 = null;
(async () => {
  for (let i = 0; i < 3000 && !window.__results9; i++) await new Promise(r => setTimeout(r, 100));
  buildsOn = true;
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const run = n => { for (let i = 0; i < n; i++) step(); };
  const clearP = () => { for (const k in pressed) pressed[k] = false; };
  const press = k => { pressed[k] = true; step(); clearP(); };
  const origAI = aiInput; const idle = () => { window.aiInput = () => ({}); };
  const calm = () => { slowmo = 0; fin = null; freeze = 0; };
  const give = o => { relics = Object.assign({}, o); relicOrder = Object.keys(o); };
  // an empty first landing with no choice pending, the player standing clear of the props, holding the given relics
  const solo = (o = {}) => { newGame(0); queue = []; enemies = []; lastPickZone = 99; run(5); clearP(); keys.right = keys.left = keys.attack = false; give(o); player.x += 80; player.cool = 0; player.invuln = 0; };
  const foe = (dx, type = 'squire', stance = 1) => { const e = makeFighter(player.x + dx, GROUND, 'enemy', type); e.onGround = true; e.facing = dx > 0 ? -1 : 1; e.stance = e.prevStance = stance; enemies.push(e); return e; };
  const until = (f, max = 400) => { let n = 0; while (!f() && n < max) { step(); n++; } return n; };

  // ---------- the relics themselves ----------
  ok('forty-eight relics, each with a name, a tier and words that read', RELICS.length === 48 && new Set(RELICS.map(r => r.id)).size === 48 &&
    RELICS.every(r => r.name && r.tier >= 0 && r.tier <= 3 && [1, 2, 3, 4].every(n => typeof r.desc(n) === 'string' && r.desc(n).length > 12 && !/undefined|NaN/.test(r.desc(n)))));
  ok('seventeen common, nineteen rare, nine legendary, three pacts', [0, 1, 2, 3].map(t => RELICS.filter(r => r.tier === t).length).join() === '17,19,9,3');

  // ---------- the choice ----------
  newGame(0); until(() => enemies.length);
  ok('no choice while a foe still stands', !offer && pickAt === 0);
  kill(enemies[0], 1); const waited = until(() => offer, 900);
  ok('clearing a landing offers three different relics', !!offer && offer.length === 3 && new Set(offer).size === 3 && offer.every(id => RELIC[id]), 'after ' + waited + ' frames');
  ok('...once the killing blow has played out', waited > 60);
  ok('the first landing offers no legendaries', !!offer && offer.every(id => RELIC[id].tier < 2));
  const tf = timeF, px0 = player.x; keys.right = true; run(30); keys.right = false;
  ok('the world holds still while you choose', timeF === tf && player.x === px0 && !!offer);
  let err = ''; try { render(); } catch (x) { err = x.message; } ok('the choice draws', !err, err);
  press('right'); const s1 = pickSel; press('left'); press('left'); press('left');
  ok('A and D move the choice and stop at the ends', s1 === 2 && pickSel === 0);
  const want = offer[1]; press('foe2');
  ok('pressing 2 takes the middle relic', !offer && relics[want] === 1 && relicOrder[0] === want && lastPickZone === 0, JSON.stringify(relics));
  run(80); ok('no second choice for the same landing', !offer && pickAt === 0 && cleared);
  player.invuln = 0; wardLeft = 0; kill(player, -1); until(() => !player.dead, 300); until(() => enemies.length); kill(enemies[0], 1); calm(); run(120);
  ok('falling and clearing it again gives nothing more', !offer && Object.values(relics).reduce((a, b) => a + b, 0) === 1, JSON.stringify(relics));
  ok('a fall does not cost you your build', relics[want] === 1);
  // enter and click
  newGame(0); queue = []; enemies = []; until(() => offer, 200); run(30); const mid = offer[1]; press('start');
  ok('ENTER takes the highlighted relic', !offer && relics[mid] === 1);
  newGame(0); queue = []; enemies = []; until(() => offer, 200); const third = offer[2]; run(5); press('attack');
  ok('a mashed J in the first moment takes nothing', !!offer); run(30); pickSel = 2; press('attack'); ok('...but a deliberate one does', !offer && relics[third] === 1);
  // walking out early
  newGame(0); queue = []; enemies = []; step(); const pend = pickAt; player.x = ZW + 45; step();
  ok('walking out before the choice appears opens it at the gate', pend > 0 && !!offer && zi === 0);
  run(14); press('foe1'); step();
  ok('...and then the next landing begins', !offer && zi === 1 && Object.keys(relics).length === 1);
  // tiers
  const gz = ZONES.findIndex(z => z.enemies.includes('gaoler')); newGame(gz); let allLeg = true; for (let i = 0; i < 40; i++) if (!rollOffer().every(id => RELIC[id].tier === 2)) allLeg = false;
  ok('a boss gives a choice of legendaries', allLeg);
  give({ storm: 2, mark: 3 }); let capped = false; for (let i = 0; i < 80; i++) if (rollOffer().some(id => id === 'storm' || id === 'mark')) capped = true;
  ok('a relic at its limit is not offered again', !capped);
  const rares = z => { zi = z; let c = 0; for (let i = 0; i < 300; i++) c += rollOffer().filter(id => RELIC[id].tier === 1).length; return c; }; newGame(0); const r0 = rares(0), r12 = rares(12); zi = 0;
  ok('rare relics come more often the higher you climb', r12 > r0 * 1.5, r0 + ' -> ' + r12);
  newGame(ZONES.length - 1); run(60); ok('the bell asks nothing of you', !offer && pickAt === 0);
  startPractice(); relics = { boots: 3 }; ok('the practice arena has no relics and no scaling', rel('boots') === 0 && threat() === 0); practice = false;
  buildsOn = false; newGame(0); queue = []; enemies = []; run(90); ok('with builds switched off the old game is untouched', !offer && pickAt === 0 && rel('boots') === 0); buildsOn = true;

  // ---------- commons ----------
  idle();
  solo(); press('attack'); until(() => player.lunge > 0, 20); const cool0 = player.cool, reach0 = reach(player) - lungeExt(player);
  solo({ whetstone: 2, wrist: 2 }); const idleReach = reach(player); press('attack'); until(() => player.lunge > 0, 20);
  ok('Whetstone: the lunge reaches further, the guard does not', idleReach === 15 && reach0 === 15 && reach(player) - lungeExt(player) === 18);
  ok('Quick Wrist: a thrust recovers sooner', cool0 - player.cool === 4, cool0 + ' -> ' + player.cool);
  const dist = o => { solo(o); const x0 = player.x; keys.right = true; run(60); keys.right = false; return player.x - x0; }; const d0 = dist(), d3 = dist({ boots: 3 });
  ok("Fencer's Boots: you cover more ground", d3 / d0 > 1.17 && d3 / d0 < 1.25, (d3 / d0).toFixed(3));
  solo(); press('roll'); const cd0 = player.rollCd, hop0 = player.hop; solo({ spring: 2 }); press('roll');
  ok('Coiled Spring: the back-step is ready sooner', hop0 > 0 && cd0 - player.rollCd === 7, cd0 + ' -> ' + player.rollCd);
  solo(); let e = foe(20); player.parry = 5; e.lunge = 6; tryParry(player, e); const rp0 = player.riposteT; solo({ steady: 2 }); e = foe(20); player.parry = 5; e.lunge = 6; tryParry(player, e);
  ok('Steady Hand: a longer riposte window', player.riposteT - rp0 === 18, rp0 + ' -> ' + player.riposteT); freeze = 0;
  solo(); press('heavy'); const w0 = player.windup; solo({ pommel: 2 }); press('heavy');
  ok('Heavy Pommel: the heavy lunge winds up faster', w0 - player.windup === 4, w0 + ' -> ' + player.windup);
  const potStun = o => { solo(o); const p = props[0]; player.x = p.x - 6; const q = foe(70); press('grab'); until(() => q.stun > 0, 60); return q.stun; }; const ps0 = potStun(), ps1 = potStun({ arm: 1 });
  ok("Pitcher's Arm: a thrown pot stuns longer", ps0 >= 44 && ps0 <= 46 && ps1 - ps0 === 23, ps0 + ' -> ' + ps1); freeze = 0;
  const tellOf = o => { solo(o); const q = foe(30); q.cool = 0; window.aiInput = x => x === q && !q.did2 ? (q.did2 = true, { attackP: true, aim: 0 }) : {}; step(); idle(); return q.prep; }; const t0 = tellOf(), t2 = tellOf({ eye: 2 });
  ok("Duelist's Eye: foes take longer to wind up", t0 === TYPES.squire.tell && t2 === Math.round(TYPES.squire.tell * 1.2), t0 + ' -> ' + t2);
  solo({ rush: 2 }); e = foe(30); kill(e, 1); calm(); ok('Bloodrush: a kill starts the rush', rushT === 135); const xr = player.x; keys.right = true; run(40); keys.right = false; const dr = player.x - xr; solo(); const xn = player.x; keys.right = true; run(40); keys.right = false;
  ok('...and you are faster while it lasts', dr / (player.x - xn) > 1.18, (dr / (player.x - xn)).toFixed(3));
  solo(); press('jump'); const vy0 = player.vy; solo({ feather: 2 }); press('jump');
  ok('Hawk Feather: a higher jump', player.vy < vy0 * 1.1, vy0.toFixed(2) + ' -> ' + player.vy.toFixed(2));

  // ---------- rares ----------
  solo({ spare: 1 }); respawn(); ok('Spare Blade: every landing begins with a second blade', player.offhand === true && player.armed);
  player.offhand = false; lastPickZone = 99; queue = []; let at5 = null; for (let i = 0; i < 6; i++) { e = foe(40); kill(e, 1); calm(); if (i === 4) at5 = player.offhand; }
  ok('...and a fresh one after six kills', at5 === false && player.offhand === true);
  solo(); press('throw'); run(220); const noMag = player.armed; solo({ lodestone: 1 }); press('throw'); const gone = !player.armed; const back = until(() => player.armed, 260);
  ok('Lodestone: a thrown blade flies back to your hand', gone && !noMag && player.armed && back < 200, 'back after ' + back + ' frames');
  ok('...and leaves nothing lying about', swords.length === 0, swords.length + ' loose');
  solo({ ghost: 1 }); press('throw'); run(140); const early = player.armed; run(20);
  ok('Ghost Blade: a new blade forms when you are left unarmed', !early && player.armed);
  solo({ shadow: 2 }); press('roll'); ok('Shadow Step: the back-step cannot be touched', player.hop > 0 && player.invuln >= 11, 'invuln ' + player.invuln);
  e = foe(14, 'squire', 0); kill(player, -1); ok('...so a blade passes through you', !player.dead);
  solo(); press('jump'); run(8); press('jump'); const noWing = player.vy; solo({ wing: 1 }); press('jump'); run(8); press('jump'); const second = player.vy, aj = player.airJumps; run(8); press('jump');
  ok("Crow's Wing: one more jump in mid-air, and only one", noWing > -3 && second < -3.5 && aj === 1 && player.vy > -3, noWing.toFixed(2) + ' / ' + second.toFixed(2) + ' / ' + player.vy.toFixed(2));
  until(() => player.onGround, 200); step(); ok('...and it comes back when you land', player.airJumps === 0);
  solo({ thunder: 1 }); let a = foe(22, 'squire', 0), b = foe(58); player.riposteT = 30; press('attack'); run(5);
  ok('Thunder Riposte: a riposte kill staggers the next foe', a.dead && b.stun >= 40 && !b.dead, 'a dead ' + a.dead + ', b stun ' + b.stun); calm();
  solo(); a = foe(22, 'squire', 0); b = foe(58); press('attack'); until(() => a.dead, 30); ok('...but an ordinary kill does not', a.dead && b.stun === 0); calm();
  solo(); e = foe(36); plungeLand(player); const plain = e.stun; solo({ meteor: 1 }); e = foe(36); plungeLand(player);
  ok('Meteor Plunge: a wider shockwave', plain === 0 && e.stun >= 40, plain + ' -> ' + e.stun);
  solo({ ward: 1 }); wardLeft = 1; e = foe(30); kill(player, -1); const saved = !player.dead && wardLeft === 0 && player.invuln > 0; player.invuln = 0; kill(player, -1);
  ok('Ward of Asher: turns one killing blow aside, then no more', saved && player.dead);
  until(() => !player.dead, 300); ok('...and is whole again on the next attempt', wardLeft === 1);
  const flask = o => { solo(o); const p = props[0]; player.x = p.x - 6; const q = foe(60), w = foe(84); press('grab'); until(() => q.stun > 0, 60); return [q.stun, w.stun]; }; const f0 = flask(), f1 = flask({ flask: 1 });
  ok('Powder Flask: the burst catches the foe beside the one you hit', f0[0] > 0 && f0[1] === 0 && f1[0] > 0 && f1[1] >= 30, f0 + ' -> ' + f1); freeze = 0;
  solo({ dread: 1 }); a = foe(30); b = foe(90); kill(a, 1); ok('Dread: a death freezes the nearest other foe', b.stun === 30, 'stun ' + b.stun); calm();
  solo(); e = foe(24); e.lunge = 9; step(); const g0 = e.stun; solo({ guard: 1 }); e = foe(24); e.lunge = 9; step();
  ok('Iron Guard: a thrust that lands on your guard staggers them', g0 === 0 && e.stun >= 14 && !player.dead, g0 + ' -> ' + e.stun); freeze = 0;

  // ---------- legendaries ----------
  solo({ echo: 1 }); e = foe(52, 'squire', 0); press('attack'); until(() => e.dead, 40);
  ok('Echo Blade: a thrust kills at a distance', e.dead && player.armed && Math.abs(e.x - player.x) > 35, 'gap ' + Math.abs(e.x - player.x).toFixed(0)); calm();
  ok('...and the ghost blade leaves nothing behind', swords.length <= 1 && !swords.some(s => s.home));
  solo({ echo: 1 }); e = foe(52, 'squire', 1); press('attack'); run(30); ok('...unless their guard is at its height', !e.dead);
  solo(); e = foe(52, 'squire', 0); press('attack'); run(30); ok('...and without the relic a thrust is just a thrust', !e.dead && projs.length === 0);
  solo({ storm: 1 }); const d = foe(110); for (let i = 0; i < 3; i++) { e = foe(30); kill(e, 1); calm(); } const queued = bolts.length; for (let i = 0; i < 20; i++) { step(); calm(); }
  ok('Stormcaller: the third kill calls lightning on the nearest foe', queued === 1 && d.dead, 'queued ' + queued + ', dead ' + d.dead);
  err = ''; try { boltFx.push({ x: player.x + 40, y: 120, t: 2, seed: 3 }); render(); } catch (x) { err = x.message; } ok('...and the bolt draws', !err, err); calm();
  solo(); press('parry'); const pr0 = player.parry; solo({ bell: 1 }); press('parry'); const pr1 = player.parry; a = foe(22); b = foe(60); a.lunge = 6; const did = tryParry(player, a);
  ok('Bell Shard: a longer parry that staggers everyone near', pr1 - pr0 === 6 && did && b.stun === 40 && a.stun > 0, pr0 + ' -> ' + pr1 + ', b stun ' + b.stun); freeze = 0;
  solo({ mark: 1 }); let g = foe(30, 'gaoler'); const hp0 = g.hp; kill(g, 1); const hp1 = g.hp; g.invuln = 0; kill(g, 1);
  ok("Executioner's Mark: two wounds a hit", hp0 === 4 && hp1 === 2 && g.dead); calm();
  solo({ cloak: 2 }); e = foe(30); kill(e, 1); ok('Wraith Cloak: untouchable after a kill', player.invuln === 65); calm();

  // ---------- foes that grow with the climb ----------
  window.aiInput = origAI;
  newGame(0); until(() => enemies.length);
  ok('the first landing is as it always was', threat() === 0 && enemies[0].T === TYPES.squire && queue.length + enemies.length === ZONES[0].enemies.length);
  const snap = JSON.stringify(TYPES); newGame(10); const q10 = queue.length; until(() => enemies.length); const E = enemies[0], B = TYPES[E.type];
  ok('high on the climb foes react sooner, wind up quicker and move faster', E.T !== B && E.T.reaction < B.reaction && E.T.tell < B.tell && E.T.speed > B.speed && E.T.aggr > B.aggr, E.type + ' tell ' + B.tell + '->' + E.T.tell + ' react ' + B.reaction + '->' + E.T.reaction);
  ok('...but the wind-up never becomes unreadable', Object.keys(TYPES).every(t => { zi = ZONES.length - 1; const x = makeFighter(0, GROUND, 'enemy', t); scaleFoe(x); return !TYPES[t].tell || x.T.tell >= 12; })); zi = 10;
  ok('...and the book of foes itself is unchanged', JSON.stringify(TYPES) === snap);
  ok('one more comes at you, but never more at once', q10 === ZONES[10].enemies.length + 1 && zoneMax() === ZONES[10].max, 'queue ' + q10);
  newGame(3); ok('...but not yet on the lower landings', queue.length === ZONES[3].enemies.length && zoneMax() === ZONES[3].max);
  const wz = ZONES.findIndex(z => z.enemies.includes('warden')); newGame(wz); const qw = queue.length; until(() => enemies.length);
  ok('bosses stand alone and grow tougher', qw === 1 && enemies[0].T.boss && enemies[0].hp === TYPES.warden.hp + Math.min(2, Math.floor(wz / 10)), 'hp ' + enemies[0].hp);
  newGame(12); let el = 0, lowEl = 0; for (let i = 0; i < 300; i++) { zi = 12; const x = makeFighter(0, GROUND, 'enemy', 'squire'); scaleFoe(x); if (x.T.elite) { el++; if (x.hp !== 2) el = -999; } zi = 2; const y = makeFighter(0, GROUND, 'enemy', 'squire'); scaleFoe(y); if (y.T.elite) lowEl++; }
  ok('elites appear high on the climb and never at the bottom', el > 75 && el < 195 && lowEl === 0, el + '/300 at landing 13');
  newGame(12); queue = []; enemies = []; lastPickZone = 99; run(3); let x = null; while (!x || !x.T.elite) { x = makeFighter(player.x + 40, GROUND, 'enemy', 'squire'); scaleFoe(x); } x.onGround = true; enemies = [x];
  kill(x, 1); const alive = !x.dead && x.hp === 1; x.invuln = 0; kill(x, 1); ok('an elite takes two hits', alive && x.dead); calm();
  err = ''; try { x = makeFighter(player.x + 40, GROUND, 'enemy', 'duelist'); do scaleFoe(x); while (!x.T.elite); x.onGround = true; enemies = [x]; render(); } catch (q) { err = q.message; } ok('...and draws with its gold mark', !err, err);

  // ---------- the build on screen ----------
  err = ''; try {
    newGame(0); queue = []; enemies = []; lastPickZone = 99; run(5);
    for (let i = 0; i < RELICS.length; i += 3) { give(Object.fromEntries(RELICS.slice(0, i + 1).map((r, k) => [r.id, 1 + k % 3]))); offer = [0, 1, 2].map(k => RELICS[(i + k) % RELICS.length].id); pickT = 40; pickSel = i % 3; render(); }
    offer = null; give(Object.fromEntries(RELICS.slice(0, 16).map((r, k) => [r.id, 1 + k % 3]))); render(); keys.build = true; render(); keys.build = false; give({}); keys.build = true; render(); keys.build = false;
    give(Object.fromEntries(RELICS.slice(5, 21).map(r => [r.id, 1]))); state = 'win'; winT = 100; render(); state = 'play';
  } catch (q) { err = q.message; }
  ok('every icon, the choice, the build sheet and the win screen draw', !err, err);
  newGame(0); queue = []; enemies = []; lastPickZone = 99; run(5); give(Object.fromEntries(RELICS.slice(0, 16).map(r => [r.id, 2]))); const t0p = performance.now(); for (let i = 0; i < 10; i++) render(); const hudMs = (performance.now() - t0p) / 10;
  offer = RELICS.slice(0, 3).map(r => r.id); pickT = 40; const t1p = performance.now(); for (let i = 0; i < 10; i++) render(); const pickMs = (performance.now() - t1p) / 10; offer = null;
  ok('a full build costs nothing to draw', hudMs < 14 && pickMs < 16, hudMs.toFixed(1) + ' / ' + pickMs.toFixed(1) + ' ms');
  give({ boots: 2 }); newGame(0); ok('a new run starts with nothing', Object.keys(relics).length === 0 && relicOrder.length === 0 && !offer && lastPickZone === -1);

  // ---------- a whole run ----------
  newGame(0); let picks = 0, guard = 0, hopGap = false; const tiers = [], zonesSeen = new Set();
  while (state === 'play' && guard++ < 140000) {
    if (offer) { if (pickT > 26) { tiers.push((zoneBoss() ? 'B' : '') + offer.map(id => RELIC[id].tier).join('')); pressed.start = true; picks++; } step(); clearP(); continue; }
    zonesSeen.add(zi); player.invuln = 9999; calm();
    for (const q of enemies) if (!q.dead && q.anim > 20) { q.hp = 1; q.invuln = 0; kill(q, 1); }
    // walk right once the landing is clear: hop walls and gaps, and when a fast build sails off a step toward a pit, brake in the air and land first
    if (player.onGround) hopGap = false;
    const edge = cleared && player.onGround && !groundBelow(player.x + 7, player.y);
    if (cleared && player.onGround && (player.hitWall || edge)) { pressed.jump = true; hopGap = edge; }
    const brake = cleared && !player.onGround && !hopGap && groundBelow(player.x, player.y) && !groundBelow(player.x + 12, player.y);
    keys.right = cleared && !brake; keys.left = brake;
    step(); clearP();
  }
  keys.right = keys.left = false; const total = Object.values(relics).reduce((s, v) => s + v, 0);
  ok('a whole run: every landing cleared, a relic chosen after each, the bell rung', state === 'win' && zonesSeen.size === ZONES.length && picks === ZONES.length - 1 && total === ZONES.length - 1, 'state ' + state + ', landing ' + (zi + 1) + ', picks ' + picks + ', relics ' + total + ', frames ' + guard);
  ok('...with legendaries from every boss landing', tiers.filter(t => t[0] === 'B').length === 7 && tiers.filter(t => t[0] === 'B').slice(0, 4).every(t => t === 'B222'), tiers.join(' '));      // (a blood-price run can use up every legendary before the last bosses)
  err = ''; try { render(); } catch (q) { err = q.message; } ok('...and the build shown at the bell', !err && relicOrder.length > 0, err);

  window.aiInput = origAI; keys.build = false; newGame(0); state = 'title'; localStorage.removeItem('riposte.wardrobe');
  window.__results10 = R.join('\n');
})();

// ===== second batch of landings: the Foundry, forgehands, the two founders (appended) =====
window.__results11 = null;
(async () => {
  for (let i = 0; i < 3400 && !window.__results10; i++) await new Promise(r => setTimeout(r, 100));
  buildsOn = true;
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const run = n => { for (let i = 0; i < n; i++) step(); };
  const clearP = () => { for (const k in pressed) pressed[k] = false; };
  const press = k => { pressed[k] = true; step(); clearP(); };
  const origAI = aiInput; const idle = () => { window.aiInput = () => ({}); };
  const calm = () => { slowmo = 0; fin = null; freeze = 0; };
  const give = o => { relics = Object.assign({}, o); relicOrder = Object.keys(o); };
  const solo = (o = {}) => { newGame(0); queue = []; enemies = []; lastPickZone = 99; run(5); clearP(); keys.right = keys.left = keys.attack = false; give(o); player.x += 80; player.cool = 0; player.invuln = 0; };
  const foe = (dx, type = 'squire', stance = 1) => { const e = makeFighter(player.x + dx, GROUND, 'enemy', type); e.onGround = true; e.facing = dx > 0 ? -1 : 1; e.stance = e.prevStance = stance; enemies.push(e); return e; };
  const until = (f, max = 400) => { let n = 0; while (!f() && n < max) { step(); n++; } return n; };
  const zoneOf = name => ZONES.findIndex(z => z.name === name);
  const NEW = ['The Tilt Yard', 'The Drowned Choir', 'The Bellows Room', 'The Casting Floor', 'The Chain Gallery', "The Founders' Anvil", 'The Throne Gallery'];

  ok('the climb is now forty-five landings', ZONES.length === 45 && ZONES[44].name === 'The Bell' && BELL_X === 44 * ZW + 240 && SKY_POS.length === 45);
  ok('all seven new landings exist', NEW.every(n => zoneOf(n) >= 0), NEW.filter(n => zoneOf(n) < 0).join(','));
  ok('nine acts: gate, hall, foundry, frozen night, gardens, observatory, clockworks, spire, bell', ZONES.map(z => z.act).join('') === '000001111122222333334444455555556666666777778' && ACTS.length === 9);
  ok('every act opens with a title card', ZONES.every((z, i) => !!z.title === (i === 0 || z.act !== ZONES[i - 1].act)));
  ok('every foe on the list is a real type with a look', ZONES.every(z => z.enemies.every(t => TYPES[t] && LOOKS[t])));

  // ---------- the foundry ----------
  const bz = zoneOf('The Bellows Room'); newGame(bz); run(20); let A = curAct();
  ok('the foundry is its own place: molten light, embers, no rain, no snow', A.forge === true && !A.wet && !A.snow && !A.grass && ZONES[zi].weather === 'embers' && A.moons.length === 0, 'sky=' + skyPos);
  newGame(zoneOf('The White Parapet')); run(20); A = curAct(); ok('above it the frozen night is as it was', A.snow === true && !A.forge && A.moons.length === 1 && A.moons[0].pale === true && A.starA === 1);
  newGame(zoneOf('The Dais')); run(20); A = curAct(); ok('...and the spire keeps its blood moon', !A.snow && !A.forge && A.moons.length === 1 && !A.moons[0].pale);
  state = 'title'; skyKey = ''; A = curAct(); ok('the title storm is unchanged', A.wet === true && !A.snow && !A.forge && A.moons.length === 1 && !A.moons[0].pale); newGame(0);
  let err = ''; try { newGame(zoneOf('The Casting Floor')); for (let i = 0; i < 60; i++) { step(); if (i % 6 === 0) render(); } } catch (x) { err = x.message; } ok('the molten channels draw', !err, err);

  // ---------- forgehands ----------
  idle();
  const wind = (o, type = 'forgehand') => { solo(o); const q = foe(30, type); q.cool = 0; window.aiInput = x => x === q && !q.d2 ? (q.d2 = true, { heavyP: true }) : {}; step(); idle(); return q; };
  let fh = wind(); const w0 = fh.windup;
  ok('a forgehand draws his heavy lunge back for a long beat', w0 === 28, 'windup ' + w0);
  err = ''; try { render(); } catch (x) { err = x.message; } ok('...with an amber star on the point', !err, err);
  until(() => !player.armed || player.dead || (fh.windup === 0 && fh.lunge === 0), 90);
  ok('it tears the blade from a matched guard', !player.armed && !player.dead); freeze = 0;
  fh = wind(); until(() => fh.windup <= 2, 60); press('parry'); until(() => fh.stun > 0 || player.dead || !player.armed, 40);
  ok('a parry stops it', player.armed && !player.dead && fh.stun > 0, 'armed ' + player.armed + ', stun ' + fh.stun); freeze = 0;
  fh = wind(); keys.right = true; run(6); keys.right = false; press('attack'); until(() => fh.dead || player.dead, 30);
  ok('a thrust while he draws back kills him', fh.dead && !player.dead && player.armed); calm();
  solo(); fh = foe(24, 'forgehand'); disarm(fh, player); ok('his grip cannot be broken', fh.armed && fh.stun > 0); freeze = 0;
  ok("Duelist's Eye lengthens that beat too", wind({ eye: 2 }).windup === 31);
  ok('the Gaoler and the Warden lunge as they always did', wind({}, 'gaoler').windup === 14 && wind({}, 'warden').windup === 14);
  solo(); press('heavy'); ok('...and so do you', player.windup === 14);

  // ---------- the two founders ----------
  window.aiInput = origAI;
  const az = zoneOf("The Founders' Anvil"); newGame(az); const qa = queue.length; player.invuln = 9999; let n = 0; while (enemies.length < 2 && n < 600) { player.invuln = 9999; step(); n++; }
  ok('the two founders come at you together', qa === 2 && enemies.length === 2 && enemies.map(e => e.type).join() === 'hammer,tongs' && enemies.every(e => e.T.boss), enemies.map(e => e.type).join());
  ok('...and no one else joins them', queue.length === 0 && zoneMax() === 2);
  err = ''; try { render(); } catch (x) { err = x.message; } ok('both of their bars draw', !err, err);
  idle(); const hm = enemies[0], tg = enemies[1]; calm(); hm.hp = 1; hm.invuln = 0; kill(hm, 1);
  ok('the first to fall is not the finisher', hm.dead && !fin && slowmo === 0 && !cleared);
  freeze = 0; run(5); tg.hp = 1; tg.invuln = 0; kill(tg, 1);
  ok('the second is', tg.dead && !!fin && fin.boss === true && slowmo > 100);
  calm(); player.invuln = 9999; until(() => offer, 400);
  ok('together they are worth a legendary', !!offer && offer.every(id => RELIC[id].tier === 2)); if (offer) { run(14); press('foe1'); }
  window.aiInput = origAI;
  ok('new foes drop new cosmetics', COSMETIC_BY_ID.forge_sash && COSMETIC_BY_ID.hammer_cape && COSMETIC_BY_ID.tongs_mask);

  // ---------- layouts ----------
  buildsOn = false;
  let bad = []; for (const nm of NEW) { const z = zoneOf(nm), z0 = z * ZW; if (!solidAt(z0 + 26, GROUND + 1) || !solidAt(z0 + 294, GROUND + 1) || solidAt(z0 + 26, GROUND - 1) || solidAt(z0 + 294, GROUND - 1)) bad.push(nm); }
  ok('both ends of each new landing are level ground for foes to walk in on', bad.length === 0, bad.join(','));
  bad = []; for (const nm of NEW) { const z = zoneOf(nm); for (const t of torches.filter(t => t > z * ZW && t < (z + 1) * ZW)) if (platforms.some(p => t > p.x - 4 && t < p.x + p.w + 4 && p.y > 100) || !solidAt(t, GROUND + 1) || solidAt(t, GROUND - 1)) bad.push(nm + '@' + (t - z * ZW)); }
  ok('no torch stands under a platform, on a step or over a pit', bad.length === 0, bad.join(','));
  bad = []; for (const nm of NEW) { const z = zoneOf(nm); newGame(z); for (const p of props) if (!solidAt(p.x, p.y + 1) && !platforms.some(q => p.x >= q.x && p.x <= q.x + q.w && Math.abs(q.y - p.y) < 1)) bad.push(nm + '@' + (p.x - z * ZW)); }
  ok('every prop on the new landings rests on something', bad.length === 0, bad.join(','));
  bad = []; window.aiInput = () => ({});
  for (const nm of NEW) {
    const z = zoneOf(nm); newGame(z); queue = []; enemies = []; cleared = true; clearP(); let done = false;
    for (let i = 0; i < 900 && !done; i++) { keys.right = true; if (player.onGround && (player.hitWall || !groundBelow(player.x + 7, player.y))) pressed.jump = true; step(); clearP(); if (player.dead) break; if (player.x > z * ZW + 300) done = true; }
    keys.right = false; if (!done) bad.push(nm + (player.dead ? ' died' : ' stuck@' + Math.round(player.x - z * ZW)));
  }
  ok('each new landing can be crossed on foot', bad.length === 0, bad.join(', '));
  window.aiInput = origAI; bad = []; const fell = [];
  for (const nm of NEW) {
    const z = zoneOf(nm); newGame(z); clearP(); let seen = 0, t = 0;
    for (; t < 3000 && seen < ZONES[z].enemies.length; t++) { player.invuln = 9999; step(); for (const e of enemies) { if (!e.counted) { e.counted = true; seen++; } if (e.fell && !e.fellNoted) { e.fellNoted = true; fell.push(nm + ':' + e.type); } if (!e.dead && t % 90 === 0 && Math.abs(e.x - player.x) < 60) { e.hp = 1; e.invuln = 0; kill(e, 1); } } slowmo = 0; fin = null; }
    if (seen < ZONES[z].enemies.length) bad.push(nm + ' ' + seen + '/' + ZONES[z].enemies.length);
  }
  ok('every foe on the new landings arrives', bad.length === 0, bad.join(', '));
  ok('...and none walks into a pit', fell.length === 0, fell.join(', '));
  // the player stands clear of the edges: met at the lip by your blade, a leaping foe is thrown back in, and that is fair play
  let falls = 0; const cz = zoneOf('The Casting Floor'); for (let k = 0; k < 16; k++) { newGame(cz); clearP(); queue = ['forgehand']; spawnT = 1; player.x = cz * ZW + (k % 2 ? 60 : 284); for (let i = 0; i < 900; i++) { player.invuln = 9999; step(); if (enemies[0] && enemies[0].fell) { falls++; break; } } }
  ok('forgehands cross the channels without falling in', falls === 0, falls + '/16 fell');
  err = ''; try { for (const nm of NEW) { newGame(zoneOf(nm)); for (let i = 0; i < 240; i++) { step(); if (i % 8 === 0) render(); } } } catch (x) { err = x.message + ' @' + ZONES[zi].name; }
  ok('the new landings play and draw without errors', !err, err);
  let worst = 0; for (const nm of NEW) { newGame(zoneOf(nm)); run(60); const t0 = performance.now(); for (let i = 0; i < 5; i++) render(); worst = Math.max(worst, (performance.now() - t0) / 5); }
  ok('the new landings draw fast enough', worst < 14, worst.toFixed(1) + ' ms');
  buildsOn = true;

  // ---------- a longer climb, a bigger build ----------
  err = ''; try { newGame(0); queue = []; enemies = []; lastPickZone = 99; run(5); give(Object.fromEntries(RELICS.slice(0, 30).map((r, k) => [r.id, 1 + k % 2]))); render(); keys.build = true; render(); keys.build = false; state = 'win'; winT = 100; render(); state = 'play'; } catch (x) { err = x.message; }
  const hs30 = Math.min(22, Math.floor(500 / 30)), ws30 = Math.min(32, Math.floor((W * S - 80) / 30));
  ok('a thirty relic build fits the HUD, the sheet and the win screen', !err && 22 + 30 * hs30 + 80 < W * S * 0.75 && 30 * ws30 < W * S - 60, err);
  newGame(ZONES.length - 2); ok('extra foes stop at two a landing', extraFoes() === 2 && queue.length === 1);
  newGame(zoneOf('The Ossuary')); ok('...even at the top', queue.length === ZONES[zi].enemies.length + 2, 'queue ' + queue.length);
  ok('progress pips still fit', 18 + ZONES.length * pipStep() < W * S / 2);

  window.aiInput = origAI; keys.build = false; keys.right = false; newGame(0); state = 'title'; localStorage.removeItem('riposte.wardrobe');
  window.__results11 = R.join('\n');
})();

// ===== a duel, not a brawl: foes take turns, throwers share the air, a breath between arrivals (appended) =====
window.__results12 = null;
(async () => {
  for (let i = 0; i < 3400 && !window.__results11; i++) await new Promise(r => setTimeout(r, 100));
  buildsOn = true;
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const clearP = () => { for (const k in pressed) pressed[k] = false; };
  const zoneOf = name => ZONES.findIndex(z => z.name === name);
  const busy = e => !e.dead && (e.prep > 0 || e.windup > 0 || e.lunge > 0 || e.slash > 0);
  // stand still (invulnerable, guard at mid) and let a landing play out around you; foes cannot die either
  const watch = (name, frames, each, px = 150) => {   // px: a spot on open floor, with no ledge overhead for a foe to perch on
    newGame(zoneOf(name)); clearP(); keys.right = keys.left = keys.attack = false; player.x = zi * ZW + px;
    for (let i = 0; i < frames; i++) { player.invuln = 9999; player.armed = true; for (const e of enemies) e.invuln = 9999; step(); slowmo = 0; each(i); }
  };

  let most = 0; watch('The Throne Gallery', 2400, () => { most = Math.max(most, enemies.filter(e => !e.dead).length); });
  ok('high on the climb, never more than two foes on the landing at once', most <= 2 && threat() >= 19, 'most ' + most + ' threat ' + threat());
  ok('...and at most two extra foes a landing', extraFoes() <= 2 && queue.length + enemies.length <= ZONES[zi].enemies.length + 2);

  for (const [nm, px] of [['The Throne Gallery', 150], ['The Ossuary', 150], ["The Founders' Anvil", 40], ['The Drowned Choir', 150]]) {
    let atk = 0, both = 0, far = 0, farN = 0;
    watch(nm, 2400, () => {
      const up = enemies.filter(e => !e.dead);
      const b = up.filter(busy).length; if (b) atk++; if (b >= 2) both++;
      if (up.length === 2 && up.every(e => e.armed && !e.entering && e.onGround)) for (const e of up) if (e !== leadFoe) { far += Math.abs(e.x - player.x); farN++; }
    }, px);
    ok(nm + ': only one foe attacks at a time', atk > 40 && both <= atk * 0.04, 'attack frames ' + atk + ', two at once ' + both);
    ok(nm + ': the other waits his turn out of reach', !farN || far / farN > 50, 'waits at ' + (farN ? (far / farN).toFixed(0) : '-'));
  }

  let inAir = 0, gaps = [], last = -1, nThrows = 0;
  watch('The Rookery', 3000, i => {
    const fp = projs.filter(q => q.team !== 'player');
    inAir = Math.max(inAir, fp.length);
    for (const q of fp) if (!q.seen) { q.seen = true; nThrows++; if (last >= 0) gaps.push(i - last); last = i; }
  });
  ok('throwers take turns: never two foe blades in the air', inAir <= 1 && nThrows >= 1, 'most ' + inAir + ', throws ' + nThrows);
  ok('...with a pause between one throw and the next', gaps.every(g => g >= 145), 'gaps ' + gaps.join(','));
  let clash = 0, thrown = 0; watch('The Rookery', 3000, () => { for (const q of projs) if (q.team !== 'player' && !q.seen2) { q.seen2 = true; thrown++; if (leadFoe && busy(leadFoe)) clash++; } });
  ok('...and no blade is thrown at you while the foe in front is mid-attack', thrown >= 1 && clash === 0, thrown + ' thrown, ' + clash + ' during an attack');

  newGame(zoneOf('The Throne Gallery')); clearP(); player.x = zi * ZW + 60;
  let n = 0; while (enemies.filter(e => !e.dead).length < 2 && n < 900) { player.invuln = 9999; step(); n++; }
  const first = leadFoe, heir = enemies.find(e => !e.dead && e !== first); first.hp = 1; kill(first, 1); let back = 0;   // an elite would only be wounded
  while (enemies.filter(e => !e.dead).length < 2 && back < 400) { player.invuln = 9999; step(); slowmo = 0; back++; }
  ok('a breath before the next foe arrives', back >= 45 && back < 60, back + ' frames');
  let stepIn = -1; for (let i = 0; i < 600 && heir; i++) { player.invuln = 9999; player.armed = true; for (const e of enemies) e.invuln = 9999; step(); slowmo = 0; if (stepIn < 0 && leadFoe === heir && busy(heir)) stepIn = i; }
  ok('when the foe in front falls, the one waiting steps in and attacks', stepIn >= 0, 'stepped in after ' + stepIn);

  keys.right = false; newGame(0); state = 'title'; localStorage.removeItem('riposte.wardrobe');
  window.__results12 = R.join('\n');
})();

// ===== rolls are untouchable; double-tap DOWN drops through a ledge (appended) =====
window.__results13 = null;
(async () => {
  for (let i = 0; i < 3400 && !window.__results12; i++) await new Promise(r => setTimeout(r, 100));
  buildsOn = true;
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const run = n => { for (let i = 0; i < n; i++) step(); };
  const clearP = () => { for (const k in pressed) pressed[k] = false; };
  const press = k => { pressed[k] = true; step(); clearP(); };
  const zoneOf = name => ZONES.findIndex(z => z.name === name);
  const calm = () => { slowmo = 0; fin = null; freeze = 0; };
  const solo = (o = {}) => { newGame(0); queue = []; enemies = []; lastPickZone = 99; run(5); clearP(); keys.right = keys.left = keys.attack = keys.down = false; relics = Object.assign({}, o); relicOrder = Object.keys(o); player.x += 80; player.invuln = 0; player.rollCd = 0; };
  const origAI = aiInput;

  solo(); keys.right = true; press('roll'); keys.right = false;
  const rolling = player.roll > 0; kill(player, 1); calm();
  ok('a roll cannot be touched', rolling && !player.dead, 'roll ' + player.roll);
  run(20); kill(player, 1); calm(); ok('...but once it ends you can be', player.dead);

  solo(); window.aiInput = () => ({});
  const e = makeFighter(player.x + 60, GROUND, 'enemy', 'thrower'); e.onGround = true; e.facing = -1; enemies.push(e);
  keys.right = true; press('roll'); keys.right = false;
  projs.push({ x: player.x + 10, y: stanceY(player) - 2, vx: -5.5, team: 'enemy', life: 80 }); const q = projs[projs.length - 1];
  run(6); ok('a thrown blade flies on over a rolling player', !player.dead && !q.done && q.x < player.x, 'blade at ' + (q.x - player.x).toFixed(0) + ', dead ' + player.dead);
  window.aiInput = origAI;

  solo({ shadow: 1 }); keys.right = true; press('roll'); keys.right = false; const during = player.invuln;
  run(20); ok('Shadow Step now guards you just after the roll ends', during <= 0 && player.roll <= 0 && player.invuln > 0, 'during ' + during + ', after ' + player.invuln);

  // the gallery in the Drowned Choir is a thin ledge over open floor
  const onGallery = () => { newGame(zoneOf('The Drowned Choir')); queue = []; enemies = []; clearP(); keys.down = false; player.x = zi * ZW + 150; player.y = 120; player.vy = 0; player.onGround = true; run(3); };
  onGallery(); const st = player.stance;
  press('down'); run(3); press('down'); run(30);
  ok('tap DOWN twice on a ledge to drop through it', player.onGround && player.y === GROUND, 'y ' + player.y);
  ok('...and you keep the guard you held', player.stance === st, 'stance ' + st + ' -> ' + player.stance);
  onGallery(); press('down'); run(40);
  ok('a single tap only lowers your guard', player.y === 120 && player.stance === Math.min(2, st + 1), 'y ' + player.y);
  onGallery(); press('down'); run(25); press('down'); run(30);
  ok('taps too far apart do not drop you', player.y === 120, 'y ' + player.y);
  newGame(0); queue = []; enemies = []; run(3); clearP(); press('down'); run(2); press('down'); run(20);
  ok('stone floor does not let you through', player.y === GROUND && !player.dead, 'y ' + player.y);

  keys.right = keys.down = false; newGame(0); state = 'title'; localStorage.removeItem('riposte.wardrobe');
  window.__results13 = R.join('\n');
})();

// ===== bare hands: random punches and kicks, three blows to a knockout (appended) =====
window.__results14 = null;
(async () => {
  for (let i = 0; i < 3400 && !window.__results13; i++) await new Promise(r => setTimeout(r, 100));
  buildsOn = false;
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const clearP = () => { for (const k in pressed) pressed[k] = false; };
  const origAI = aiInput;
  const bout = (type = 'squire', armedFoe = false) => {
    newGame(0); queue = []; enemies = []; for (let i = 0; i < 40; i++) step(); clearP(); slowmo = 0; freeze = 0;
    player.armed = false; player.facing = 1; player.x += 60; player.invuln = 0;
    const e = makeFighter(player.x + 9, GROUND, 'enemy', type); e.onGround = true; e.facing = -1; e.armed = armedFoe; enemies.push(e); return e;
  };
  window.aiInput = () => ({});
  let exact = 0, kinds = {}, repeats = 0, bigKO = 0, frames = 0, err = '', N = 24;
  for (let t = 0; t < N; t++) {
    const e = bout(t % 2 ? 'duelist' : 'squire'); let seq = [], f = 0;
    try { while (!e.dead && f < 300) { if (player.cool <= 0) pressed.attack = true; step(); clearP(); f++; if (player.strikeK && player.punch === STRIKES[player.strikeK].dur - 1) seq.push(player.strikeK); if (f % 4 === 0) render(); } } catch (x) { err = x.message; }
    frames += f; if (e.dead && seq.length === 3) exact++; for (const k of seq) kinds[k] = (kinds[k] || 0) + 1;
    for (let i = 1; i < seq.length; i++) if (seq[i] === seq[i - 1]) repeats++;
    if (e.dead && BIG_STRIKES.includes(seq[seq.length - 1])) bigKO++;
  }
  ok('three blows knock a foe out', exact === N, exact + '/' + N);
  ok('...in well under a second of mashing J', frames / N < 40, (frames / N).toFixed(0) + ' frames');
  ok('the blows vary: punches, slaps, uppercuts and kicks', Object.keys(kinds).length === 5, JSON.stringify(kinds));
  ok('...never the same blow twice running', repeats === 0, repeats + ' repeats');
  ok('the knockout blow is always a big one (uppercut or kick)', bigKO === N, bigKO + '/' + N);
  ok('every blow draws without errors', !err, err);
  ok('a blow recovers twice as fast as the old punch', Object.values(STRIKES).reduce((a, s) => a + s.dur, 0) / 5 <= 8, 'avg ' + (Object.values(STRIKES).reduce((a, s) => a + s.dur, 0) / 5));

  let e = bout(); pressed.attack = true; step(); clearP(); for (let i = 0; i < 12; i++) step();
  ok('one blow bruises and staggers, it does not kill', e.bruise === 1 && !e.dead, 'bruise ' + e.bruise);
  for (let i = 0; i < 400; i++) step();
  ok('bruises fade if you stop landing blows', !e.bruise, 'bruise ' + e.bruise);

  e = bout(); player.y = GROUND - 14; player.onGround = false; player.vy = 0; player.x = e.x - 14; pressed.attack = true; step(); clearP();
  let n = 0; while (!player.onGround && n < 60) { step(); n++; }
  ok('a dive-kick counts as one of the three', e.bruise === 1 && !e.dead && e.down > 0, 'bruise ' + e.bruise + ' down ' + e.down);

  // foes' fists follow the same rule
  e = bout(); player.armed = false; e.facing = -1; e.x = player.x + 9;
  for (let i = 0; i < 2; i++) { e.x = player.x + 9; e.lastStrike = null; startStrike(e); for (let f = 0; f < 14; f++) step(); }   // (a real foe walks back into range)
  ok('two blows from a foe leave you standing', !player.dead && player.bruise === 2, 'bruise ' + player.bruise);
  e.x = player.x + 9; startStrike(e); for (let f = 0; f < 14; f++) step(); slowmo = 0; fin = null;
  ok('...the third knocks you out', player.dead);

  e = bout(); player.invuln = 0; keys.right = true; pressed.roll = true; bufAct = 'roll'; step(); clearP(); keys.right = false; e.facing = -1; e.x = player.x + 8;
  startStrike(e); for (let f = 0; f < 10; f++) step();
  ok('a roll slips under a blow too', !player.bruise && !player.dead, 'bruise ' + player.bruise);

  window.aiInput = origAI; newGame(0); state = 'title'; localStorage.removeItem('riposte.wardrobe');
  window.__results14 = R.join('\n');
})();

// ===== the second shelf of relics: thrown blades, fists, the cut, plunges, chains of kills, and pacts (appended) =====
window.__results15 = null;
(async () => {
  for (let i = 0; i < 3600 && !window.__results14; i++) await new Promise(r => setTimeout(r, 100));
  buildsOn = true;
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const run = n => { for (let i = 0; i < n; i++) step(); };
  const clearP = () => { for (const k in pressed) pressed[k] = false; };
  const press = k => { pressed[k] = true; step(); clearP(); };
  const origAI = aiInput; const idle = () => { window.aiInput = () => ({}); };
  const calm = () => { slowmo = 0; fin = null; freeze = 0; };
  const give = o => { relics = Object.assign({}, o); relicOrder = Object.keys(o); };
  const solo = (o = {}) => { newGame(0); queue = []; enemies = []; lastPickZone = 99; run(5); clearP(); keys.right = keys.left = keys.attack = keys.down = false; give(o); player.x += 80; player.cool = 0; player.invuln = 0; player.rollCd = 0; };
  const foe = (dx, type = 'squire', stance = 1) => { const e = makeFighter(player.x + dx, GROUND, 'enemy', type); e.onGround = true; e.facing = dx > 0 ? -1 : 1; e.stance = e.prevStance = stance; enemies.push(e); return e; };
  const until = (f, max = 400) => { let n = 0; while (!f() && n < max) { step(); calm(); n++; } return n; };
  let e, a, b, err;
  idle();

  // ---------- commons ----------
  const cutReach = o => { solo(o); player.slash = 10; player.facing = 1; let far = 0; for (let d = 6; d < 60; d++) { const q = makeFighter(player.x + d, GROUND, 'enemy', 'squire'); if (slashHits(player, q)) far = d; } return far; };
  const cr0 = cutReach(), cr2 = cutReach({ edge: 2 }); solo(); press('slash'); const sc0 = player.cool; solo({ edge: 2 }); press('slash');
  ok('Keen Edge: the cut reaches further and recovers sooner', cr2 >= cr0 + 5 && player.cool < sc0, cr0 + ' -> ' + cr2 + ', cool ' + sc0 + ' -> ' + player.cool);
  solo({ knuckles: 1 }); player.armed = false; e = foe(9); bruise(e, player, STRIKES.jab, 'jab'); const one = e.dead; bruise(e, player, STRIKES.jab, 'jab'); calm();
  ok('Brass Knuckles: two blows knock a foe out', !one && e.dead && koAt(player) === 2);
  solo({ knuckles: 2 }); player.armed = false; e = foe(9); bruise(e, player, STRIKES.jab, 'jab'); calm(); ok('...and with two, every blow does', e.dead && koAt(e) === 3);
  solo(); press('throw'); const tq0 = projs[0].vx, tc0 = player.cool; solo({ balance: 2 }); press('throw');
  ok('Balanced Hilt: the blade flies faster and you are ready sooner', projs[0].vx / tq0 > 1.49 && player.cool < tc0, tq0.toFixed(2) + ' -> ' + projs[0].vx.toFixed(2) + ', cool ' + tc0 + ' -> ' + player.cool);
  const run60 = () => { const x0 = player.x; keys.right = true; run(60); keys.right = false; return player.x - x0; };
  solo(); const mv0 = run60(); solo({ momentum: 2 }); for (let i = 0; i < 8; i++) { e = foe(40); kill(e, 1); calm(); } const mk = momK; enemies = []; const mv6 = run60();
  ok('Momentum: kills build up to six, and you move faster for it', mk === 6 && mv6 / mv0 > 1.3, 'kills ' + mk + ', ' + (mv6 / mv0).toFixed(2) + 'x');
  respawn(); ok('...and it starts again on every landing', momK === 0);
  const stunFor = o => { solo(o); player.stun = 30; return until(() => player.stun <= 0, 60); }; const st0 = stunFor(), st3 = stunFor({ salts: 3 });
  ok('Smelling Salts: a stagger wears off sooner', st0 >= 29 && st3 <= 21, st0 + ' -> ' + st3 + ' frames');
  const grab = o => { solo(o); player.armed = false; swords.push({ x: player.x + 12, y: player.y, vx: 0, vy: 0, onGround: true, stuck: 0, age: 6 }); run(2); return player.armed; };
  ok('Quick Hands: a blade a step away is snatched up at once', !grab() && grab({ hands: 1 }));
  solo({ fang: 2 }); player.lunge = 6; player.ripK = false; const rf0 = reach(player); player.ripK = true;
  ok("Viper's Fang: the riposte reaches further, the plain thrust does not", reach(player) - rf0 === 8, rf0 + ' -> ' + reach(player));

  // ---------- rares ----------
  const rico = o => { solo(o); a = foe(40, 'squire', 0); b = foe(100, 'squire', 0); press('throw'); until(() => b.dead, 80); return [a.dead, b.dead]; };
  const rc0 = rico(), rc1 = rico({ ricochet: 1 });
  ok('Ricochet: a blade that kills flies on to the next foe', rc0.join() === 'true,false' && rc1.join() === 'true,true', rc0 + ' -> ' + rc1);
  const mirror = (o, h = 1) => { solo(o); player.stance = player.prevStance = 1; e = foe(90, 'thrower', 2); projs.push({ x: player.x + 16, y: stanceY(player, h), vx: -5.5, team: 'enemy', life: 80 }); until(() => e.dead || player.dead, 60); return [player.dead, e.dead]; };
  ok('Mirror Guard: a blade blocked on your guard goes back to its thrower', mirror().join() === 'false,false' && mirror({ mirror: 1 }).join() === 'false,true');
  ok('...and with two, at any height', mirror({ mirror: 1 }, 0).join() === 'true,false' && mirror({ mirror: 2 }, 0).join() === 'false,true');
  const vault = o => { solo(o); e = foe(0); e.facing = -1; e.armed = false; player.y = GROUND - 9; player.onGround = false; player.vy = 2; player.plunge = true; player.airJumps = 1; step(); calm(); return e.dead && player.vy < -3 && player.airJumps === 0; };
  ok('Falcon Vault: a plunge that kills throws you back up', !vault() && vault({ vault: 1 }));
  const behind = o => { solo(o); player.slash = 10; player.facing = 1; return slashHits(player, makeFighter(player.x - 12, GROUND, 'enemy', 'squire')); };
  ok('Whirlwind Cut: the cut also strikes behind you', !behind() && behind({ whirl: 1 }));
  solo({ dagger: 1 }); player.offhand = true; e = foe(20); kill(player, -1); calm();
  ok('Parrying Dagger: a blow on your second blade costs them theirs', !player.dead && player.armed && !player.offhand && !e.armed && e.stun >= 38, 'armed ' + e.armed + ', stun ' + e.stun);
  const shards = o => { solo(o); a = foe(30); b = foe(70); b.armed = false; kill(a, 1); until(() => b.dead, 30); return b.dead; };
  ok('Bone Shards: a fallen foe bursts into shards that kill', !shards() && shards({ shards: 1 }));
  solo({ flow: 1 }); a = foe(22, 'squire', 0); player.riposteT = 30; press('attack'); until(() => a.dead, 10);
  ok('Flowing Water: a riposte kill leaves another riposte ready', a.dead && player.riposteT >= 30 && player.cool === 0, 'riposteT ' + player.riposteT);
  const ram = o => { solo(o); player.stance = player.prevStance = 1; e = foe(26); player.lunge = 12; player.heavyL = true; step(); calm(); return [e.armed, e.down]; };
  const rm0 = ram(), rm1 = ram({ ram: 1 });
  ok('Battering Ram: a heavy lunge that disarms knocks them flat', !rm0[0] && !rm1[0] && rm0[1] === 0 && rm1[1] >= 45, rm0 + ' -> ' + rm1);

  // ---------- legendaries ----------
  const perfect = (o, late) => { solo(o); e = foe(20); press('parry'); run(late); e.lunge = 6; tryParry(player, e); calm(); return e.dead; };
  ok('Perfect Parry: a parry at the last instant kills the attacker', perfect({ perfect: 1 }, 0) && !perfect({ perfect: 1 }, 6) && !perfect({}, 0));
  ok('...and more of them widen the instant', perfect({ perfect: 2 }, 6));
  solo({ hydra: 1 }); press('throw'); const hy = projs.map(q => q.y).sort().join();
  ok('Hydra Blade: one throw, three blades at three heights', projs.length === 3 && new Set(projs.map(q => q.y)).size === 3, hy);
  run(120); ok('...and the ghosts leave nothing lying about', swords.length <= 1);
  solo({ phoenix: 1 }); a = foe(30); b = foe(200); kill(player, -1); calm();
  ok('Phoenix Plume: you rise, and the foe beside you burns', !player.dead && a.dead && !b.dead && phoenixUsed === 1);
  player.invuln = 0; kill(player, -1); calm(); ok('...once a run', player.dead);
  respawn(); ok('...and a fall does not give it back', phoenixUsed === 1 && rel('phoenix') === 1);
  solo({ reaper: 1 }); a = foe(30); b = foe(130, 'squire', 1); kill(a, 1); calm(); const rt = reapT; press('attack'); const gap = Math.abs(b.x - player.x); until(() => b.dead, 25);
  ok("Reaper's Stride: after a kill, J blinks you to the next foe and strikes", rt > 0 && gap < 28 && b.dead && player.stance !== 1, 'gap ' + gap.toFixed(0) + ', dead ' + b.dead);
  solo({ reaper: 1 }); b = foe(130); press('attack'); ok('...but only just after a kill', Math.abs(b.x - player.x) > 100);

  // ---------- pacts ----------
  solo(); press('attack'); until(() => player.lunge > 0, 20); const gc0 = player.cool, gr0 = reach(player);
  solo({ glass: 1 }); press('attack'); until(() => player.lunge > 0, 20);
  ok('Glass Blade: a longer, quicker thrust', reach(player) - gr0 === 5 && player.cool < gc0, 'reach +' + (reach(player) - gr0) + ', cool ' + gc0 + ' -> ' + player.cool);
  solo({ glass: 1 }); player.offhand = true; e = foe(24); e.lunge = 9; step(); calm(); const keptOne = player.armed && !player.offhand;
  player.cool = 0; e.cool = 0; e.lunge = 9; e.x = player.x + 24; step(); calm();
  ok('...that shatters on a guarded blow, the second blade first', keptOne && !player.armed && !player.dead && swords.length === 0, 'armed ' + player.armed);
  solo({ berserk: 1 }); press('parry'); const bp = player.parry; solo({ berserk: 1 }); press('attack'); until(() => player.lunge > 0, 20); const bc = player.cool; enemies = []; solo({ berserk: 1 }); const mvB = run60();
  ok("Berserker's Oath: no parry, but twice the thrusts and quicker feet", bp === 0 && bc <= gc0 / 2 + 1 && mvB / mv0 > 1.17, 'parry ' + bp + ', cool ' + bc + ', ' + (mvB / mv0).toFixed(2) + 'x');
  solo({ price: 1, spare: 1 }); respawn(); const bare = !player.armed && !player.offhand;
  zi = 4; let low = 0; for (let i = 0; i < 200; i++) low += rollOffer().filter(id => RELIC[id].tier === 0).length; zi = 0;
  ok('Blood Price: every landing begins bare-handed, and no commons are offered', bare && low === 0, 'commons ' + low);
  give({}); zi = 1; let p1 = 0; for (let i = 0; i < 300; i++) p1 += rollOffer().filter(id => RELIC[id].tier === 3).length;
  zi = 8; let p8 = 0, twice = 0; for (let i = 0; i < 300; i++) { const o = rollOffer(), n = o.filter(id => RELIC[id].tier === 3).length; p8 += n; if (n > 1) twice++; }
  const bz = ZONES.findIndex((z, i) => zoneBoss(i)); zi = bz; let pb = 0; for (let i = 0; i < 200; i++) pb += rollOffer().filter(id => RELIC[id].tier === 3).length; zi = 0;
  ok('pacts turn up now and then higher up, one at a time, never from a boss', p1 === 0 && p8 > 20 && p8 < 140 && twice === 0 && pb === 0, 'low ' + p1 + ', high ' + p8 + ', boss ' + pb);
  give({ price: 1 }); zi = 8; let again = 0; for (let i = 0; i < 300; i++) again += rollOffer().filter(id => id === 'price').length; zi = 0;
  ok('...and a pact taken is never offered again', again === 0);

  // ---------- on screen ----------
  err = ''; try {
    solo({ phoenix: 2, momentum: 1, ward: 1, reaper: 1 }); wardLeft = 1; momK = 3; reapT = 30; render();
    give(Object.fromEntries(RELICS.slice(26).map(r => [r.id, 1]))); render(); keys.build = true; render(); keys.build = false;
    for (let i = 26; i < RELICS.length; i += 3) { offer = [0, 1, 2].map(k => RELICS[Math.min(RELICS.length - 1, i + k)].id).filter((v, k, A) => A.indexOf(v) === k); while (offer.length < 3) offer.push(RELICS[offer.length].id); pickT = 40; render(); }
    offer = null; state = 'win'; winT = 100; render(); state = 'play';
  } catch (x) { err = x.message; }
  ok('every new relic, its card, the build sheet and the HUD marks draw', !err, err);
  const long = RELICS.map(r => [r.name, wrap(r.desc((r.max || 4) > 1 ? 2 : 1), PICK.w - 36, 15, SERIF).length]).filter(x => x[1] > 4);
  ok('every description fits on its card', long.length === 0, JSON.stringify(long));

  window.aiInput = origAI; keys.build = false; newGame(0); state = 'title'; localStorage.removeItem('riposte.wardrobe');
  window.__results15 = R.join('\n');
})();

// ===== the hanging gardens: seven more landings, twinblades and the Gardener (appended) =====
window.__results16 = null;
(async () => {
  for (let i = 0; i < 3800 && !window.__results15; i++) await new Promise(r => setTimeout(r, 100));
  buildsOn = false;
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const run = n => { for (let i = 0; i < n; i++) step(); };
  const clearP = () => { for (const k in pressed) pressed[k] = false; };
  const calm = () => { slowmo = 0; fin = null; freeze = 0; };
  const origAI = aiInput;
  const zoneOf = name => ZONES.findIndex(z => z.name === name);
  const solo = () => { newGame(0); queue = []; enemies = []; lastPickZone = 99; run(5); clearP(); keys.right = keys.left = keys.attack = keys.down = false; player.x += 80; player.invuln = 0; };
  const foe = (dx, type) => { const e = makeFighter(player.x + dx, GROUND, 'enemy', type); e.onGround = true; e.facing = dx > 0 ? -1 : 1; enemies.push(e); return e; };
  const NEW = ['The Slag Pits', 'The Windlass', 'The Overgrown Arch', 'The Trellis Walk', 'The Sunken Pond', 'The Yew Walk', "The Gardener's Rest"];
  let err;

  ok('all seven new landings exist, in climbing order', NEW.every(n => zoneOf(n) >= 0) && zoneOf('The Slag Pits') < zoneOf("The Founders' Anvil") && zoneOf('The Windlass') < zoneOf("The Falconer's Roost") && zoneOf("The Gardener's Rest") < zoneOf('The Dais'), NEW.filter(n => zoneOf(n) < 0).join(','));
  ok('every act has a painted and a shadow-play palette', ACTS.length === 9 && SHADOW_ACTS.length === 9 && ACTS.every(A => A.sh && A.clouds && A.fog));
  const gz = zoneOf('The Overgrown Arch'); newGame(gz); run(3); const GA = curAct();
  ok('the gardens: a new act with a title card, fireflies and a pale green sun', ZONES[gz].act === 4 && /GARDENS/.test(ZONES[gz].title) && ZONES[gz].weather === 'fireflies' && GA.garden === true && GA.suns.length >= 1, 'sky ' + skyPos.toFixed(2));
  ok('the spire is still the blood moon act', ZONES[zoneOf('The Dais')].act === 7 && !!ACTS[7].moon && ACTS[7].sky[4] === '#5e1822');
  ok('seven bosses on the climb', ZONES.filter((z, i) => zoneBoss(i)).length === 7 && zoneBoss(zoneOf("The Gardener's Rest")));

  window.aiInput = () => ({});
  solo(); let t = foe(30, 'twinblade'); kill(t, 1); calm(); const first = !t.dead && t.armed && !t.offhand; t.invuln = 0; kill(t, 1); calm();
  ok('a twinblade starts with a spare sword: the first touch knocks it away, the second kills', first && t.dead);
  ok('...and a dropped spare lies on the floor for the taking', swords.length >= 1);
  solo(); const g = foe(40, 'gardener'); const hp0 = g.hp; kill(g, 1); calm(); const spare = !g.dead && g.hp === hp0 && !g.offhand; g.invuln = 0; kill(g, 1); calm();
  ok('the Gardener: a boss with two blades and wounds to spare who steps through shadow', TYPES.gardener.boss && TYPES.gardener.blink && spare && g.hp === hp0 - 1 && hp0 >= 2, 'hp ' + hp0 + ' -> ' + g.hp);
  ok('...and new foes have a look and a cosmetic', LOOKS.twinblade && LOOKS.gardener && COSMETICS.twinblade && COSMETICS.gardener);

  // a ledge must never end where stepping off drops you into a pit
  const floorUnder = x => { for (let y = 60; y < H + 10; y++) if (solidAt(x, y)) return true; return false; };
  const bad = [];
  for (const nm of NEW) { const z = zoneOf(nm) * ZW; for (const q of platforms) if (q.x >= z && q.x < z + ZW) for (const x of [q.x - 2, q.x + q.w + 2]) if (!floorUnder(x)) bad.push(nm + '@' + (x - z)); }
  ok('no new ledge ends over a pit', bad.length === 0, bad.join(' '));

  window.aiInput = origAI;
  let falls = 0; const sz = zoneOf('The Slag Pits'); for (let k = 0; k < 12; k++) { newGame(sz); clearP(); queue = ['forgehand']; spawnT = 1; player.x = sz * ZW + (k % 2 ? 50 : 290); for (let i = 0; i < 900; i++) { player.invuln = 9999; step(); if (enemies[0] && enemies[0].fell) { falls++; break; } } }
  ok('forgehands cross the slag pits without falling in', falls <= 1, falls + '/12 fell');
  err = ''; const sh0 = shade;
  try { for (const look of [true, false]) { shade = look; skyKey = ''; for (const nm of NEW) { newGame(zoneOf(nm)); for (let i = 0; i < 240; i++) { step(); if (i % 8 === 0) render(); } } } } catch (x) { err = x.message + ' @' + ZONES[zi].name + (shade ? ' (shadow play)' : ' (painted)'); }
  shade = sh0; skyKey = '';
  ok('the new landings play and draw in both looks without errors', !err, err);
  let worst = 0; for (const nm of NEW) { newGame(zoneOf(nm)); run(60); const t0 = performance.now(); for (let i = 0; i < 5; i++) render(); worst = Math.max(worst, (performance.now() - t0) / 5); }
  ok('the new landings draw fast enough', worst < 14, worst.toFixed(1) + ' ms');
  let wins = 0; const az = zoneOf('The Overgrown Arch');
  for (let k = 0; k < 4; k++) { newGame(az); clearP(); let n = 0; while (!cleared && n++ < 4000) { player.invuln = 9999; calm(); for (const q of enemies) if (!q.dead && q.anim > 30) { q.offhand = false; q.hp = 1; q.invuln = 0; kill(q, 1); } step(); } if (cleared) wins++; }
  ok('twinblades walk in, fight and fall', wins === 4, wins + '/4');

  window.aiInput = origAI; buildsOn = true; newGame(0); state = 'title'; localStorage.removeItem('riposte.wardrobe');
  window.__results16 = R.join('\n');
})();

// ===== more detail: fighters' trappings, footprints, breath, critters, swinging chains and vines (appended) =====
window.__results17 = null;
(async () => {
  for (let i = 0; i < 4200 && !window.__results16; i++) await new Promise(r => setTimeout(r, 100));
  buildsOn = false;
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const run = n => { for (let i = 0; i < n; i++) step(); };
  const clearP = () => { for (const k in pressed) pressed[k] = false; };
  const zoneOf = name => ZONES.findIndex(z => z.name === name);
  const origAI = aiInput;
  const quiet = z => { newGame(z); state = 'play'; queue = []; enemies = []; cleared = true; lastPickZone = 99; storyT = 0; run(3); clearP(); keys.right = keys.left = keys.attack = keys.down = false; player.invuln = 9999; };
  const walk = (dir, n) => { for (let i = 0; i < n; i++) { keys.right = dir > 0; keys.left = dir < 0; step(); } keys.right = keys.left = false; };
  let err = '';

  // every kind of fighter draws in shadow play with its new trappings
  const sh0 = shade; shade = true;
  let cur = ''; try { quiet(zoneOf("The Founders' Anvil")); for (const t of Object.keys(LOOKS)) { cur = t; if (t === 'player' || !TYPES[t]) continue; const e = makeFighter(player.x + 30, GROUND, 'enemy', t); e.onGround = true; enemies = [e]; run(2); render(); } } catch (x) { err = cur + ': ' + x.message; }
  ok('every foe draws in shadow play with masks, chains, plates and torn coats', !err, err);
  shade = sh0;

  // critters by act
  const kinds = z => { const seen = new Set(); for (let k = 0; k < 12; k++) { newGame(z); for (const c of crows) seen.add(c.kind || 'crow'); } return [...seen].sort().join(','); };
  ok('crows at the gate, rats in the drowned hall, moths in the gardens, bats in the Spire',
    kinds(1) === 'crow' && kinds(zoneOf('The Cistern')) === 'rat' && kinds(zoneOf('The Trellis Walk')) === 'moth' && kinds(zoneOf('The Throne Gallery')) === 'bat',
    [1, zoneOf('The Cistern'), zoneOf('The Trellis Walk'), zoneOf('The Throne Gallery')].map(kinds).join(' | '));
  let maxBats = 0; for (let k = 0; k < 10; k++) { newGame(zoneOf('The Throne Gallery')); maxBats = Math.max(maxBats, crows.length); }
  ok('...never a swarm of bats', maxBats <= 6, maxBats + '');
  let rz = zoneOf('The Cistern'), tries = 0; do { quiet(rz); } while (!crows.length && tries++ < 20);
  const rat = crows[0]; scatterCrows(rat.x, 50); const ry = rat.y; let onFloor = true; for (let i = 0; i < 20; i++) { step(); if (crows.includes(rat) && Math.abs(rat.y - ry) > 2.5) onFloor = false; }
  ok('a startled rat runs along the floor', rat.fly && onFloor && Math.abs(rat.vx) > 1);
  run(320); ok('...and is gone soon after', !crows.includes(rat));

  // footprints
  quiet(zoneOf('The White Parapet')); player.x = zi * ZW + 40; walk(1, 70);
  ok('boots print the snow', prints.length >= 6 && prints.every(p => !p.blood), prints.length + ' prints');
  quiet(zoneOf('The Bellows Room')); player.x = zi * ZW + 40; walk(1, 70);
  ok('...but not dry stone', prints.length === 0, prints.length + '');
  quiet(zoneOf('The Bellows Room')); player.x = zi * ZW + 40;
  for (let i = 0; i < 6; i++) parts.push({ x: player.x + 8 + i * 0.5, y: GROUND, vx: 0, vy: 0, life: 4000, life0: 4000, grav: 0, color: '#8a0c14', stick: true, landed: true, r: 0.3 });
  walk(1, 110);
  const reds = prints.filter(p => p.blood);
  ok('walking through blood leaves a few red prints that fade out', reds.length >= 3 && reds.length <= 7 && reds[0].blood > reds[reds.length - 1].blood, reds.length + ' red prints');
  newGame(0); ok('...and a new game wipes the prints', prints.length === 0);

  // breath and kicked-up floor
  const puffsOver = n => { let most = 0; for (let i = 0; i < n; i++) { step(); most = Math.max(most, parts.filter(p => p.puff).length); } return most; };
  quiet(zoneOf('The White Parapet')); const breath = puffsOver(200);
  quiet(zoneOf('The Bellows Room')); const forge = puffsOver(200);
  ok('breath smokes in the cold, not in the forge', breath >= 2 && forge === 0, breath + ' / ' + forge + ' puffs');
  quiet(zoneOf('The Trellis Walk')); parts = []; dust(player.x, player.y, 6);
  ok('a footfall in the gardens throws up leaves and blossom', parts.some(p => p.leaf));
  run(240); ok('...that drift down and settle', parts.filter(p => p.leaf).every(p => p.landed || p.y > H));

  // hanging chains and vines
  const inZone = z => hangers.filter(h => h.x >= z * ZW && h.x < (z + 1) * ZW);
  newGame(0);
  const fz = zoneOf('The Casting Floor'), gz = zoneOf('The Yew Walk');
  ok('chains hang in the Foundry and vines in the gardens, nowhere else', inZone(fz).every(h => h.kind === 'chain') && inZone(fz).length >= 2 && inZone(gz).every(h => h.kind === 'vine') && inZone(gz).length >= 3 && inZone(1).length === 0 && inZone(zoneOf('The Dais')).length === 0);
  ok('...some of the chains carry lanterns', hangers.some(h => h.lamp));
  ok('...none hang into a torch or through a ledge', hangers.every(h => !torches.some(t => Math.abs(t - h.x) < 12) && !platforms.some(p => h.x > p.x - 4 && h.x < p.x + p.w + 4 && h.top + h.len > p.y - 5)));
  const v = hangers.find(h => h.kind === 'vine' && h.top + h.len > 134);
  quiet(Math.floor(v.x / ZW)); const hv = hangers.find(h => h.x === v.x); player.x = hv.x - 30; let peak = 0;
  for (let i = 0; i < 60; i++) { keys.right = true; step(); peak = Math.max(peak, Math.abs(hv.a)); } keys.right = false;
  ok('a vine sways when you push through it', peak > 0.01 && peak < 0.35, peak.toFixed(3));
  run(1200); ok('...and settles again', Math.abs(hv.a) < 0.05, hv.a.toFixed(3));
  const len0 = hv.len; strikeHanger(hv, 1, hv.top + hv.len - 8);
  ok('a blade cuts a vine shorter', hv.cut && hv.len < len0, len0.toFixed(0) + ' -> ' + hv.len.toFixed(0));
  quiet(fz); const ch = inZone(fz)[0], n0 = parts.length, cl0 = ch.len; strikeHanger(ch, -1, ch.top + ch.len - 4);
  ok('a blade on a chain only rings it and throws sparks', !ch.cut && ch.len === cl0 && parts.length > n0 && ch.v < 0);
  newGame(0); ok('...and a new game hangs everything whole again', hangers.every(h => !h.cut));

  // all of it, in both looks, quickly
  err = ''; let worst = 0;
  try {
    for (const look of [true, false]) { shade = look; skyKey = ''; for (const nm of ['The Cistern', 'The Casting Floor', 'The White Parapet', 'The Trellis Walk', 'The Throne Gallery']) { newGame(zoneOf(nm)); for (let i = 0; i < 200; i++) { step(); if (i % 10 === 0) render(); } run(40); const t0 = performance.now(); for (let i = 0; i < 5; i++) render(); worst = Math.max(worst, (performance.now() - t0) / 5); } }
  } catch (x) { err = x.message + ' ' + (x.stack || '').split('\n')[1]; }
  shade = sh0; skyKey = '';
  ok('the new detail plays and draws in both looks without errors', !err, err);
  ok('...and still draws fast', worst < 14, worst.toFixed(1) + ' ms');

  window.aiInput = origAI; buildsOn = true; newGame(0); state = 'title'; localStorage.removeItem('riposte.wardrobe');
  window.__results17 = R.join('\n');
})();

// ---------- 18. synergy (schools and fusions), the Observatory, the Bulwark and the Astronomer ----------
window.__results18 = null;
(async () => {
  for (let i = 0; i < 9000 && !window.__results17; i++) await new Promise(r => setTimeout(r, 100));
  buildsOn = true;
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const run = n => { for (let i = 0; i < n; i++) step(); };
  const clearP = () => { for (const k in pressed) pressed[k] = false; };
  const press = k => { pressed[k] = true; step(); clearP(); };
  const origAI = aiInput; window.aiInput = () => ({});
  const calm = () => { slowmo = 0; fin = null; freeze = 0; };
  const give = o => { relics = Object.assign({}, o); relicOrder = Object.keys(o); };
  const bag = ids => { const o = {}; for (const id of ids) o[id] = 1; return o; };
  const solo = (o = {}) => { newGame(0); queue = []; enemies = []; lastPickZone = 99; run(5); clearP(); for (const k in keys) keys[k] = false; give(o); player.x += 80; player.cool = 0; player.invuln = 0; };
  const foe = (dx, type = 'squire', stance = 1) => { const e = makeFighter(player.x + dx, GROUND, 'enemy', type); e.onGround = true; e.facing = dx > 0 ? -1 : 1; e.stance = e.prevStance = stance; enemies.push(e); return e; };
  const until = (f, max = 400) => { let n = 0; while (!f() && n < max) { step(); calm(); n++; } return n; };
  const zoneOf = nm => ZONES.findIndex(z => z.name === nm);
  const POINT5 = ['whetstone', 'wrist', 'edge', 'whirl', 'glass'], ANSWER5 = ['steady', 'eye', 'fang', 'flow', 'mirror'], FLIGHT5 = ['balance', 'hands', 'spare', 'lodestone', 'hydra'];
  const FALCON5 = ['boots', 'spring', 'feather', 'shadow', 'wing'], BRAWL5 = ['pommel', 'arm', 'knuckles', 'salts', 'flask'], REAPER5 = ['rush', 'momentum', 'dread', 'shards', 'mark'], OATH5 = ['bell', 'storm', 'ghost', 'cloak', 'thunder'];

  // ----- the tables -----
  ok('every relic belongs to exactly one school', RELICS.every(r => SCHOOLS.filter(s => s.ids.includes(r.id)).length === 1) && SCHOOLS.every(s => s.ids.every(id => RELIC[id])));
  ok('seven schools, each big enough to master, each with two perks', SCHOOLS.length === 7 && SCHOOLS.every(s => s.ids.length >= 6 && s.perks.length === 2 && s.perks.every(p => p[0] && p[1].length > 20)));
  ok('twelve fusions between real relics, no pair twice', FUSIONS.length === 12 && FUSIONS.every(f => RELIC[f.a] && RELIC[f.b] && f.a !== f.b) && new Set(FUSIONS.map(f => [f.a, f.b].sort().join('+'))).size === 12);
  ok('no fusion needs a pact', FUSIONS.every(f => RELIC[f.a].tier < 3 && RELIC[f.b].tier < 3));
  solo(bag(['whetstone', 'wrist'])); ok('two relics of a school: still asleep', school('point') === 0);
  give({ whetstone: 5, wrist: 3 }); ok('...and stacking the same relic does not wake it', school('point') === 0);
  give(bag(['whetstone', 'wrist', 'edge'])); ok('three different relics awaken a school', school('point') === 1);
  give(bag(POINT5)); ok('five master it', school('point') === 2);
  practice = true; ok('schools and fusions sleep in the practice arena', school('point') === 0 && !fuse('fleche')); practice = false;
  solo(bag(['whetstone', 'wrist'])); takeRelic('edge'); ok('taking the third relic announces the perk', herald.length === 1 && herald[0].name === 'REMISE' && /AWAKENED/.test(herald[0].title));
  run(320); ok('...and the announcement passes', herald.length === 0);
  solo(bag(['lodestone'])); takeRelic('ricochet'); ok('taking the second half of a pair ignites the fusion', fuse('boomerang') && herald.some(h => h.name === 'BOOMERANG'));
  takeRelic('ricochet'); ok('...once only', herald.filter(h => h.name === 'BOOMERANG').length === 1);
  newGame(0); ok('a new run forgets the announcements', herald.length === 0);
  // the table leans toward the build
  const freq = (o, id) => { solo(o); zi = 4; let n = 0; for (let i = 0; i < 1500; i++) if (rollOffer().includes(id)) n++; return n; };
  const f0 = freq({}, 'ricochet'), f1 = freq(bag(['lodestone']), 'ricochet');
  ok('the missing half of a fusion is offered far more often', f1 > f0 * 1.8, f0 + ' -> ' + f1);
  const g0 = freq({}, 'wrist'), g1 = freq(bag(['whirl', 'echo']), 'wrist');
  ok('relics of a school you have begun turn up more often', g1 > g0 * 1.15, g0 + ' -> ' + g1);
  solo(bag(['lodestone'])); zi = 4; let dup = false; for (let i = 0; i < 300; i++) { const o = rollOffer(); if (new Set(o).size !== 3) dup = true; } ok('...and an offer still never repeats a relic', !dup);

  // ----- the Point -----
  const bind = o => { solo(o); const e = foe(24, 'squire', 1); player.stance = player.prevStance = 1; player.facing = 1; e.react = 9999; press('attack'); return e; };
  let e = bind(bag(['whetstone', 'wrist', 'edge'])); until(() => player.remise || e.dead, 40);
  ok('remise: a thrust that meets steel readies another at once', !e.dead && player.remise && player.riposteT > 0 && player.cool === 0);
  e = bind(bag(['whetstone', 'wrist'])); until(() => player.cool > 6 && player.lunge <= 0, 40);
  ok('...not without the school', !player.remise && player.riposteT === 0);
  e = bind(bag(POINT5)); until(() => player.remise, 40); run(3); press('attack'); until(() => !e.armed || e.dead, 40);
  ok('breaking point: the renewed thrust tears their blade away', !e.armed && !e.dead);
  // ----- the Answer -----
  const parries = o => { solo(o); const d = foe(30, 'duelist', 1); let n = 0; for (let i = 0; i < 300; i++) { d.parried = true; d.stun = 0; d.cool = 0; d.parry = 0; if (origAI(d).parryP) n++; } return n; };
  const p0 = parries({}), p1 = parries(bag(['steady', 'eye', 'fang']));
  ok('counter-time: a parried foe can no longer parry your riposte', p0 > 60 && p1 === 0, p0 + ' -> ' + p1);
  const onGuard = o => { solo(o); const q = foe(24, 'squire', 1); player.stance = player.prevStance = 1; player.facing = 1; q.lunge = 12; q.atkId++; step(); return q; };
  onGuard(bag(ANSWER5)); ok('steel answers steel: a thrust on your guard opens a riposte', player.riposteT > 0 && player.cool === 0, 'riposteT=' + player.riposteT);
  onGuard(bag(['steady', 'eye', 'fang'])); ok('...only once mastered', player.riposteT === 0);
  // ----- the Flight -----
  const toss = o => { solo(o); player.offhand = false; const q = foe(80, 'squire', 1); player.stance = player.prevStance = 1; player.facing = 1; press('throw'); return q; };
  e = toss(bag(['balance', 'hands', 'lodestone'])); const ty = projs[0] && projs[0].y;
  ok('true flight: the blade leaves the hand on the line they are not guarding', ty !== undefined && ty !== stanceY(e, 1) && [0, 2].some(s => ty === stanceY(e, s)), 'y=' + ty);
  until(() => e.dead, 60); ok('...and finds its mark', e.dead);
  e = toss(bag(['balance', 'hands'])); run(50); ok('...without the school it is thrown where you hold it, and blocked', !e.dead);
  solo(bag(FLIGHT5)); player.offhand = false; const a1 = foe(60, 'squire', 1), a2 = foe(120, 'squire', 1); player.facing = 1; press('throw'); const main = projs.find(p => !p.echo);
  until(() => a1.dead, 40); ok('pierce: a thrown blade that kills flies on', a1.dead && main.pierced && !main.done);
  until(() => a2.dead, 60); ok('...into whoever stands behind', a2.dead);
  // ----- the Falcon -----
  const rollOut = o => { solo(o); player.onGround = true; keys.right = true; press('roll'); until(() => player.roll <= 0, 40); keys.right = false; return player.riposteT; };
  ok('passata: out of a roll, your next thrust is a riposte', rollOut(bag(['boots', 'spring', 'feather'])) > 0 && rollOut(bag(['boots', 'spring'])) === 0);
  solo(bag(['boots', 'spring', 'feather'])); press('roll'); until(() => player.hop <= 0, 40); ok('...and out of a back-step', player.riposteT > 0);
  solo(bag(FALCON5)); e = foe(30); player.rollCd = 20; player.airDashed = true; strike(e, 1, 'thrust'); calm();
  ok('updraft: a kill readies your roll and air dash', e.dead && player.rollCd === 0 && !player.airDashed);
  // ----- the Brawl -----
  const shook = o => { solo(o); const q = foe(30); shock(player.x, player.y, 60, 40, null); return q.stun; };
  ok('concussion: your stuns last 40% longer', shook(bag(['pommel', 'arm', 'knuckles'])) === 56 && shook(bag(['pommel', 'arm'])) === 40);
  const crush = (o, stun) => { solo(o); const q = foe(30); q.T = Object.assign({}, q.T, { hp: 3, elite: true }); q.hp = 3; q.stun = stun; strike(q, 1, 'thrust'); calm(); return q.hp; };
  ok('crushing: a stunned elite takes an extra wound', crush(bag(BRAWL5), 20) === 1 && crush(bag(BRAWL5), 0) === 2 && crush(bag(['pommel', 'arm', 'knuckles']), 20) === 2);
  // ----- the Reaper -----
  const wound = o => { solo(o); const q = foe(30); q.T = Object.assign({}, q.T, { hp: 2, elite: true }); q.hp = 2; strike(q, 1, 'thrust'); calm(); return q; };
  e = wound(bag(['rush', 'momentum', 'dread'])); ok('first blood: wounding an elite counts as a kill for your relics', !e.dead && e.hp === 1 && rushT > 0 && momK === 1);
  e = wound(bag(['rush', 'momentum'])); ok('...not without the school', !e.dead && rushT === 0 && momK === 0);
  solo(bag(REAPER5)); e = foe(30); strike(e, 1, 'thrust'); calm(); ok('grim harvest: every kill counts twice', e.dead && momK === 2 && projs.filter(p => p.shard).length === 4);
  // ----- the Oath -----
  solo(bag(['bell', 'storm'])); ok('no ward before the oath wakes', wardLeft === 0); takeRelic('ghost'); ok('blessing: the oath wards you the moment it wakes', wardLeft === 1);
  herald = []; e = foe(30); kill(player, -1); calm(); ok('...it turns a killing blow aside', !player.dead && wardLeft === 0);
  startZone(0); queue = []; ok('...and returns on every landing', wardLeft === 1);
  give(bag(['bell', 'storm', 'ghost', 'ward'])); startZone(0); queue = []; ok('...on top of a Ward of Asher', wardLeft === 2);
  solo(bag(OATH5)); startZone(0); queue = []; enemies = []; e = foe(30); kill(player, -1); calm(); ok('retribution: the ward calls lightning', !player.dead && bolts.length === 1); until(() => e.dead, 40); ok('...on whoever struck it', e.dead);

  // ----- fusions -----
  const peak = o => { solo(o); player.onGround = true; keys.right = true; run(25); press('attack'); let m = 0; for (let i = 0; i < 14; i++) { step(); m = Math.max(m, player.vx); } keys.right = false; return m; };
  const pk1 = peak(bag(['boots', 'whetstone'])), pk0 = peak(bag(['boots']));
  ok('flèche: a thrust on the run is a deep lunge', pk1 > pk0 + 1, pk0.toFixed(2) + ' -> ' + pk1.toFixed(2));
  solo(bag(['rush', 'momentum'])); let b1 = foe(30), b2 = foe(140); strike(b1, 1, 'thrust'); calm(); const r0 = rushT; run(200); calm();
  ok('blood tide: the rush holds while a foe still stands', r0 > 0 && rushT === r0); strike(b2, 1, 'thrust'); calm(); enemies = []; run(200); ok('...and fades once the landing is clear', rushT === 0);
  solo(bag(['rush'])); b1 = foe(30); b2 = foe(140); strike(b1, 1, 'thrust'); calm(); run(200); ok('...without the fusion it fades as before', rushT === 0);
  const back = o => { solo(o); player.armed = false; const q = foe(60); q.facing = -1; swords.push({ x: player.x + 130, y: GROUND - 10, vx: 0, vy: 0, onGround: false, age: 9, home: true }); until(() => q.dead || player.armed, 80); return q; };
  ok('boomerang: the returning blade cuts down what stands in its way', back(bag(['lodestone', 'ricochet'])).dead && !back(bag(['lodestone'])).dead);
  const twin = o => { const q = bind(o); return q; };
  solo(bag(['spare', 'dagger'])); e = foe(24, 'squire', 1); player.offhand = true; player.stance = player.prevStance = 1; player.facing = 1; press('attack'); until(() => e.dead || (player.cool > 6 && player.lunge <= 0), 40);
  ok('twin fangs: with two blades a thrust slips past a matched guard', e.dead);
  solo(bag(['spare'])); e = foe(24, 'squire', 1); player.offhand = true; player.stance = player.prevStance = 1; player.facing = 1; press('attack'); until(() => e.dead || (player.cool > 6 && player.lunge <= 0), 40);
  ok('...without the dagger the guard holds', !e.dead);
  solo(bag(['ghost', 'spare'])); player.offhand = false; run(250); ok('arsenal: a ghost blade fills the empty off hand', player.offhand === true);
  solo(bag(['ghost'])); player.offhand = false; run(250); ok('...only with the fusion', player.offhand === false);
  const pot = o => { newGame(0); queue = []; enemies = []; lastPickZone = 99; clearP(); run(3); give(o); const p = props[0]; player.x = p.x - 6; player.onGround = true; player.facing = 1; const q = foe(50); press('grab'); until(() => q.dead || !props.includes(p), 90); run(12); calm(); return q; };
  ok('shrapnel: a thrown pot bursts into shards that kill', pot(bag(['shards', 'flask'])).dead && !pot(bag(['flask'])).dead);
  solo(bag(['meteor', 'ram'])); e = foe(14); plungeLand(player); ok('crater: a plunge floors them and tears the blade away', e.down > 0 && !e.armed && e.stun === 0);
  solo(bag(['meteor'])); e = foe(14); plungeLand(player); ok('...without the fusion it only staggers', e.down === 0 && e.armed && e.stun > 0);
  solo(bag(['cloak', 'shadow'])); player.onGround = true; player.invuln = 30; press('attack'); ok('umbra: while untouchable, a thrust is a riposte', player.lunge > 0 && player.ripK === true);
  solo(bag(['cloak'])); player.onGround = true; player.invuln = 30; press('attack'); ok('...only with the fusion', player.lunge === 0 && player.prep > 0);
  solo(bag(['thunder', 'storm'])); b1 = foe(20); b2 = foe(100); strike(b1, 1, 'riposte'); calm(); ok('tempest: a riposte kill calls lightning', bolts.length === 1); until(() => b2.dead, 40); ok('...down on the next foe', b2.dead);
  solo(bag(['thunder', 'storm'])); b1 = foe(20); b2 = foe(100); strike(b1, 1, 'thrust'); calm(); ok('...a plain thrust does not', bolts.length === 0);
  solo(bag(['edge', 'echo'])); e = foe(44, 'squire', 1); player.stance = player.prevStance = 1; player.facing = 1; press('slash'); until(() => projs.some(p => p.tall), 30);
  ok('razor wind: the cut looses a crescent', projs.some(p => p.tall)); until(() => e.dead, 30); ok('...that no guard can stop', e.dead);
  solo(bag(['edge'])); e = foe(44, 'squire', 1); press('slash'); run(30); ok('...only with the fusion', !e.dead && !projs.some(p => p.tall));
  const knell = o => { solo(o); const q1 = foe(20), q2 = foe(60); player.facing = 1; player.parry = player.parryMax = 16; tryParry(player, q1); calm(); return [q1.dead, q2.dead]; };
  ok('knell: a perfect parry cuts down everyone the bell reaches', knell(bag(['perfect', 'bell'])).join() === 'true,true' && knell(bag(['perfect'])).join() === 'true,false');
  solo(bag(['echo', 'hydra'])); player.onGround = true; press('attack'); until(() => player.lunge > 0, 20);
  ok('phantom volley: ghost blades at every height', projs.filter(p => p.echo).length === 3 && new Set(projs.map(p => p.y)).size === 3);

  // ----- the Bulwark -----
  const wall = (dx = 26, st = 0) => { solo(); const q = foe(dx, 'bulwark', st); player.stance = player.prevStance = 2; player.facing = 1; player.onGround = true; return q; };
  e = wall(); press('attack'); until(() => e.dead || (player.cool > 6 && player.lunge <= 0), 40);
  ok('a thrust at any height rings off the shield', !e.dead && e.shieldT > 0 && player.vx <= 0);
  e = wall(40); e.armed = false; e.unarmedT = -9999; keys.right = true; let rang = 0;      // (his own blade put aside, so walking in is not what kills you) for (let i = 0; i < 60; i++) { step(); if (e.shieldT > 0 || freeze > 0) rang++; calm(); } keys.right = false;
  ok('a resting point just rests against the shield: no clang, no stagger', !e.dead && rang === 0 && player.cool === 0 && e.x - player.x > 14, 'gap ' + (e.x - player.x).toFixed(1));
  e = wall(); e.facing = 1; e.turnT = 0; ok('the shield does not cover his back', !shieldUp(e, player.x)); press('attack'); until(() => e.dead, 12); ok('...a thrust from behind kills', e.dead);
  e = wall(20, 2); press('slash'); until(() => e.dead, 30); ok('a cut goes through the shield', e.dead);      // (from just outside his point, as against anyone)
  e = wall(); press('heavy'); until(() => e.shieldOff || e.dead, 70); ok('a heavy lunge breaks the shield for good', e.shieldOff && !e.dead && e.stun > 0);
  e.stun = 0; e.vx = 0; e.x = player.x + 26; e.facing = -1; e.stance = e.prevStance = 2; player.vx = 0; ok('...with it gone he has only his blade to guard with', !shieldUp(e, player.x)); player.cool = 0; player.stance = player.prevStance = 1; e.stun = 20; press('attack'); until(() => e.dead, 40); ok('...and then a thrust finds him', e.dead);
  e = wall(90); press('throw'); run(40); ok('a thrown blade is turned too', !e.dead && !player.armed);
  e = wall(); e.prep = 10; ok('the shield is out of the way while he draws back to strike', !shieldUp(e, player.x)); e.prep = 0; e.stun = 20; ok('...and while he reels', !shieldUp(e, player.x)); e.stun = 0; ok('...and up again when he stands ready', shieldUp(e, player.x));
  e = wall(26, 2); player.y = e.y - 12; player.onGround = false; player.x = e.x - 2; player.plunge = true; player.vy = 5; until(() => e.dead || player.onGround, 30); ok('a plunge goes over the rim', e.dead);
  solo(bag(['spare', 'dagger'])); e = foe(24, 'bulwark', 1); player.offhand = true; player.stance = player.prevStance = 1; player.facing = 1; press('attack'); until(() => e.dead || (player.cool > 6 && player.lunge <= 0), 40); ok('twin fangs do not slip past a shield', !e.dead);

  // ----- the Astronomer -----
  const lens = zoneOf('The Great Lens'), astro = hp => { newGame(lens); until(() => enemies.length, 200); const q = enemies[0]; q.entering = false; q.x = player.x + 120; if (hp) q.hp = hp; if (hp === 1) q.rage = true; q.starT = 999; step(); return q; };
  e = astro(); ok('the Astronomer calls one star down on where you stand', e.type === 'astronomer' && starfalls.length === 1 && Math.abs(starfalls[0].x - player.x) < 20, starfalls.length + '');
  const sx = starfalls[0].x; player.x = sx; player.invuln = 0; e.starT = -999; until(() => player.dead || !starfalls.length, 90); ok('...stand in the ring and it kills', player.dead);
  e = astro(); const sx2 = starfalls[0].x; player.x = sx2 + 20; e.starT = -999; until(() => !starfalls.length, 90); ok('...step out of it and it only scars the floor', !player.dead && boltFx.some(b => b.star));
  e = astro(1); ok('in his second wind he calls three', starfalls.length === 3 && new Set(starfalls.map(s => s.x)).size === 3);
  kill(player, -1); until(() => !player.dead, 200); ok('the stars are cleared when you rise again', starfalls.length === 0);
  e = astro(); e.stun = 30; e.starT = 999; starfalls = []; step(); ok('he cannot call while he reels', starfalls.length === 0);

  // ----- the Observatory -----
  const obs = ZONES.map((z, i) => i).filter(i => ZONES[i].act === 5);
  ok('seven landings of the climb are the Observatory', ZONES.length === 45 && obs.length === 7 && ZONES[obs[0]].title === 'ACT VI — THE OBSERVATORY' && obs.every((z, k) => z === obs[0] + k));
  ok('...it stands between the gardens and the clockworks', ZONES[obs[0] - 1].name === "The Gardener's Rest" && ZONES[obs[6] + 1].name === 'The Escapement' && ZONES[obs[6] + 1].title === 'ACT VII — THE CLOCKWORKS');
  ok('...and ends with the Astronomer', ZONES[obs[6]].enemies.join() === 'astronomer' && zoneBoss(obs[6]));
  ok('...a violet night with a pale moon and falling stars', ACTS[5].astral && ACTS[5].moon.pale && obs.every(z => ZONES[z].weather === 'stars') && !ACTS[7].moon.pale && ACTS.length === 9 && SHADOW_ACTS.length === 9);
  ok('the bats and cold torches moved up with the Spire', (() => { newGame(zoneOf('Shadow Stair')); return ZONES[zi].act === 7; })());
  ok('every hint still fits the screen', ZONES.every(z => z.hint.length <= 112), ZONES.filter(z => z.hint.length > 112).map(z => z.name).join());
  let bad = ''; for (const z of obs) for (const p of platforms) if (p.x >= z * ZW && p.x < (z + 1) * ZW) for (const x of [p.x - 4, p.x + p.w + 4]) if (groundYAt(x, p.y + 1) === null) bad += ZONES[z].name + '@' + (x - z * ZW) + ' ';
  ok('no ledge in the Observatory ends over a pit', !bad, bad);
  let noFloor = ''; for (const z of obs) for (const x of [z * ZW + 26, (z + 1) * ZW - 26]) if (groundYAt(x, 100) !== GROUND) noFloor += ZONES[z].name + ' '; ok('...and both ends of every landing are level floor for foes to walk in on', !noFloor, noFloor);
  newGame(ZONES.length - 2); until(() => enemies.length, 200); ok('late bosses gain at most two wounds from the climb', enemies[0].T.boss && enemies[0].hp === TYPES[enemies[0].type].hp + 2, 'hp=' + enemies[0].hp);
  ok('progress pips still fit', 18 + ZONES.length * pipStep() < W * S / 2);
  // it all plays and draws, in both looks
  window.aiInput = origAI; let err = '', worst = 0; const sh0 = shade;
  try {
    for (const look of [true, false]) { shade = look; skyKey = ''; for (const z of obs) { newGame(z); for (let i = 0; i < 240; i++) { step(); if (player.dead) player.invuln = 5; if (i % 8 === 0) { const t0 = performance.now(); render(); if (i > 40) worst = Math.max(worst, performance.now() - t0); } } } }
    shade = sh0; skyKey = ''; newGame(3); give(bag(RELICS.map(r => r.id))); offer = ['ricochet', 'dagger', 'glass']; for (pickSel = 0; pickSel < 3; pickSel++) render(); offer = null; herald.push({ title: 'T', name: 'N', sub: 'S', col: '#fff', t: 100, T: 300 }); render(); keys.build = true; render(); give(bag(['boots'])); render(); give({}); render(); keys.build = false;
  } catch (x) { err = x.message + ' ' + (x.stack || '').split('\n')[1]; }
  shade = sh0; skyKey = '';
  ok('the Observatory, the cards and the build sheet draw in both looks without errors', !err, err);
  ok('...and still draw fast', worst < 16, worst.toFixed(1) + ' ms');

  window.aiInput = origAI; buildsOn = true; newGame(0); state = 'title'; localStorage.removeItem('riposte.wardrobe');
  window.__results18 = R.join('\n');
})();

// ---------- 19. the climb fights back: caps and wary foes, four new foes, seven signature bosses, the Clockworks ----------
window.__results19 = null;
(async () => {
  for (let i = 0; i < 12000 && !window.__results18; i++) await new Promise(r => setTimeout(r, 100));
  buildsOn = true;
  const R = []; const ok = (n, c, info = '') => R.push((c ? 'PASS ' : 'FAIL ') + n + (info ? '  [' + info + ']' : ''));
  const run = n => { for (let i = 0; i < n; i++) step(); };
  const clearP = () => { for (const k in pressed) pressed[k] = false; };
  const press = k => { pressed[k] = true; step(); clearP(); };
  const origAI = aiInput; window.aiInput = () => ({});
  const calm = () => { slowmo = 0; fin = null; freeze = 0; };
  const give = o => { relics = Object.assign({}, o); relicOrder = Object.keys(o); };
  const bag = ids => { const o = {}; for (const id of ids) o[id] = 1; return o; };
  const solo = (o = {}) => { newGame(0); queue = []; enemies = []; lastPickZone = 99; run(5); clearP(); for (const k in keys) keys[k] = false; give(o); player.x += 80; player.cool = 0; player.invuln = 0; };
  const foe = (dx, type = 'squire', stance = 1) => { const e = makeFighter(player.x + dx, GROUND, 'enemy', type); e.onGround = true; e.facing = dx > 0 ? -1 : 1; e.stance = e.prevStance = stance; e.react = 9999; enemies.push(e); return e; };
  const until = (f, max = 400) => { let n = 0; while (!f() && n < max) { step(); calm(); n++; } return n; };
  const zoneOf = nm => ZONES.findIndex(z => z.name === nm);
  const haz = k => hazards.filter(h => h.k === k);
  let e, b;

  // ----- builds no longer run away -----
  ok('relics stack to a cap: commons 5, rares 3, legendaries 2', relMax(RELIC.whetstone) === 5 && relMax(RELIC.dread) === 3 && relMax(RELIC.echo) === 2 && relMax(RELIC.ward) === 2 && relMax(RELIC.mark) === 2 && relMax(RELIC.balance) === 3 && relMax(RELIC.hydra) === 1);
  solo({ whetstone: 5, boots: 5, dread: 3 }); zi = 4; let over = false; for (let i = 0; i < 400; i++) { const o = rollOffer(); if (o.includes('whetstone') || o.includes('boots') || o.includes('dread')) over = true; } ok('a relic at its cap is never offered again', !over);
  solo({ mark: 2 }); b = foe(60, 'warden'); b.hp = 6; strike(b, 1, 'thrust'); calm(); ok('no boss loses more than two wounds to one blow', b.hp === 4, 'hp ' + b.hp);
  solo({ mark: 2 }); e = foe(60); e.T = Object.assign({}, TYPES.squire, { elite: true }); e.hp = 5; strike(e, 1, 'thrust'); calm(); ok("...the Executioner's Mark still takes three from an elite", e.hp === 2, 'hp ' + e.hp);
  const sc = (z, t = 'squire') => { zi = z; let x; do { x = makeFighter(0, GROUND, 'enemy', t); scaleFoe(x); } while (x.T.elite); return x.T; }, scAny = (z, t = 'squire') => { zi = z; const x = makeFighter(0, GROUND, 'enemy', t); scaleFoe(x); return x.T; };
  ok('low on the climb nobody has learned your tricks', sc(5).wary === 0 && sc(5).grit === 0 && sc(8).wary === 0);
  let w30 = sc(30), w44 = sc(44); ok('high up, foes are wary of blades in flight and shake off stuns', Math.abs(w30.wary - 0.616) < 0.001 && Math.abs(w30.grit - 0.352) < 0.001 && w44.wary === 0.7 && w44.grit === 0.4, w30.wary + ' ' + w44.wary);
  ok('bosses are warier than their landing', sc(7, 'gaoler').wary === 0.25 && sc(43, 'warden').wary === 0.8);
  ok('foes are never faster than 1.4 times their pace', Math.abs(sc(44).speed - TYPES.squire.speed * 1.4) < 1e-9 && sc(44).tell >= 12);
  let ch = 0, el = 0, ch12 = 0; for (let i = 0; i < 600; i++) { const T = scAny(34); if (T.champ) ch++; if (T.elite) el++; if (scAny(12).champ) ch12++; }
  ok('near the top most foes are elites, and some are champions with three wounds', el > 360 && ch > 60 && ch12 === 0, el + ' elites, ' + ch + ' champions of 600');
  zi = 34; let champ = null; for (let i = 0; i < 400 && !champ; i++) { const x = makeFighter(0, GROUND, 'enemy', 'duelist'); scaleFoe(x); if (x.T.champ) champ = x; } ok('...named for what they are', champ && champ.hp === 3 && champ.T.name === 'Champion Duelist');
  zi = 0;
  const thrown = (wary, setup) => { solo(); const q = foe(90, 'squire', 2); q.T = Object.assign({}, TYPES.squire, { wary }); player.stance = player.prevStance = 0; player.facing = 1; player.onGround = true; if (setup) setup(q); press('throw'); until(() => !projs.length || q.dead, 60); return q; };
  e = thrown(0); ok('a blade thrown at an open line kills an unwary foe', e.dead);
  e = thrown(1); ok('a wary foe beats it aside', !e.dead && e.cool > 0 && !player.armed);
  e = thrown(1, q => { q.prep = 40; q.prepT = 0; }); ok('...unless he is busy with a strike of his own', e.dead);
  e = thrown(1, q => { q.facing = 1; q.turnT = -9999; }); ok('...or has his back to it', e.dead);
  e = thrown(1, q => { q.stun = 40; }); ok('...or is reeling', e.dead);
  solo(); e = foe(20); const e2 = foe(-20); e.T = Object.assign({}, TYPES.squire, { grit: 0.4 }); shock(player.x, player.y, 60, 50); ok('grit: a hardened foe shakes off a relic stun sooner', e.stun === 30 && e2.stun === 50, e.stun + ' vs ' + e2.stun);

  // ----- the Halberdier -----
  solo(); e = foe(22, 'halberdier', 1); player.stance = player.prevStance = 0; player.facing = 1; player.onGround = true;
  ok('a halberd reaches nine further than a blade', reach(e) === 24 && reach(player) === 15 && bladeHits(e, player) && !bladeHits(player, e));
  step(); ok('...so his point finds you where yours cannot find him', player.dead && !e.dead);
  solo(); e = foe(36, 'halberdier', 1); player.stance = player.prevStance = 1; player.facing = 1; player.onGround = true; run(3); ok('meet it at its height and the blades bind', !player.dead && crossedS(player, e, 1, 1));
  // ----- the Sentinel -----
  window.aiInput = origAI; solo(); e = foe(30, 'sentinel'); e.react = 5; let lunges = 0, wasL = 0, firstAt = 0, n = 0;
  for (; n < 900 && !(e.over > 40); n++) { player.invuln = 99; player.x = e.x - 30; step(); calm(); if (e.lunge > 0 && !wasL) { lunges++; if (!firstAt) firstAt = n; } wasL = e.lunge > 0; }
  ok('a sentinel strikes three times on the beat, then runs down', lunges === 3 && e.over > 40 && !bladeHits(e, player), lunges + ' thrusts in ' + n + ' frames');
  ok('...and stands open until his spring is wound again', (() => { const o0 = e.over; run(30); return e.over === o0 - 30 && !crossedS(player, e, player.stance, e.stance); })());
  window.aiInput = () => ({});
  // ----- the Grenadier -----
  solo(); e = foe(100, 'grenadier'); lobBomb(e); ok('a grenadier lobs a firepot at where you stand', haz('bomb').length === 1 && Math.abs(haz('bomb')[0].tx - player.x) < 6 && e.armed);
  until(() => haz('bomb')[0].land, 90); ok('...it lands at your feet', Math.abs(haz('bomb')[0].x - player.x) < 10, (haz('bomb')[0].x - player.x).toFixed(1));
  until(() => player.dead || !hazards.length, 90); ok('...and bursts: stand there and you die', player.dead && !hazards.length);
  solo(); e = foe(100, 'grenadier'); lobBomb(e); until(() => haz('bomb')[0].land, 90); player.x -= 40; until(() => !hazards.length, 90); ok('step clear of the ring and it only scars the floor', !player.dead);
  solo(); e = foe(80); hazards.push({ k: 'bomb', x: e.x + 4, y: GROUND, vx: 0, vy: 0, t: 3, spin: 0, land: true, tx: e.x + 4, gy: GROUND }); run(5); calm(); ok('a firepot kills whoever stands near it, friend or foe', e.dead && !player.dead);
  solo(); player.facing = 1; player.onGround = true; hazards.push({ k: 'bomb', x: player.x + 19, y: GROUND, vx: 0, vy: 0, t: 60, spin: 0, land: true, tx: player.x + 19, gy: GROUND }); press('attack'); until(() => !haz('bomb')[0] || !haz('bomb')[0].land, 30);
  ok('a thrust sends a firepot back the way it came', haz('bomb').length === 1 && !haz('bomb')[0].land && haz('bomb')[0].vx > 0);
  // ----- the Cantor -----
  solo(); e = foe(100); let ca = foe(150, 'cantor'); step(); ok('a cantor wards whoever fights for him', e.blessed === ca && !ca.blessed);
  strike(e, 1, 'thrust'); ok('the ward turns the first blow', !e.dead && !e.blessed && e.blessCd === 200 && e.hp === 1); e.invuln = 0; strike(e, 1, 'thrust'); calm(); ok('...the second lands', e.dead);
  solo(); e = foe(100); ca = foe(150, 'cantor'); step(); strike(e, 1, 'thrust'); run(215); ok('while he sings the ward comes back', e.blessed === ca);
  strike(ca, 1, 'thrust'); calm(); step(); ok('cut the cantor down and it is gone', ca.dead && !e.blessed);
  solo(); ca = foe(100, 'cantor'); b = foe(60, 'warden'); step(); ok('he cannot ward a boss', !b.blessed);
  window.aiInput = origAI; solo(); e = foe(60); ca = foe(90, 'cantor'); for (let i = 0; i < 200; i++) { player.invuln = 99; step(); calm(); } ok('he keeps behind the one who fights', leadFoe === e && Math.abs(ca.x - player.x) > Math.abs(e.x - player.x) + 20, (ca.x - player.x).toFixed(0) + ' vs ' + (e.x - player.x).toFixed(0)); window.aiInput = () => ({});

  // ----- every boss his own man -----
  const BOSS = Object.keys(TYPES).filter(t => TYPES[t].boss);
  ok('eight bosses, each with his own weapon and a second wind', BOSS.length === 8 && BOSS.every(t => TYPES[t].weapon && TYPES[t].rage && TYPES[t].rage[0] && TYPES[t].rage[1].length > 20) && new Set(BOSS.map(t => TYPES[t].weapon)).size === 8);
  ok('every boss landing announces its boss', ZONES.every((z, i) => !zoneBoss(i) || (TYPES[z.enemies[0]].card && TYPES[z.enemies[0]].line)));
  newGame(zoneOf("The Gaoler's Pit")); until(() => enemies.length, 200); ok('a boss walks in under his name', bossCard && bossCard.name === 'THE GAOLER' && bossCard.sub === 'KEEPER OF THE PIT'); run(210); ok('...and the card passes', !bossCard);
  solo(); b = foe(60, 'warden'); strike(b, 1, 'thrust'); calm(); ok('a first wound does not rouse him', b.hp === 3 && !b.rage && !herald.length);
  b.invuln = 0; strike(b, 1, 'thrust'); calm(); ok('at half his wounds a boss finds his second wind', b.hp === 2 && b.rage && b.invuln >= 80 && herald.length === 1 && herald[0].name === 'THE BROKEN OATH' && player.vx < 0);
  b.invuln = 0; strike(b, 1, 'thrust'); calm(); ok('...once only', b.hp === 1 && herald.length === 1);
  solo(); const hm = foe(60, 'hammer'), tg = foe(100, 'tongs'); tg.hp = 1; strike(tg, 1, 'thrust'); calm(); ok('when one brother falls the other burns hotter', tg.dead && hm.rage && herald.some(h => h.name === 'WHITE HEAT'));
  solo(); const hm2 = foe(60, 'hammer'), tg2 = foe(100, 'tongs'); hm2.hp = 1; strike(hm2, 1, 'thrust'); calm(); ok('...either brother', tg2.rage && tg2.T.speed > TYPES.tongs.speed * 1.19 && tg2.T.feint === 0.85 && TYPES.tongs.feint === 0.4);
  // the Gaoler's hook
  const hookAt = () => { solo(); const g = foe(110, 'gaoler'); player.stance = player.prevStance = 1; player.facing = 1; player.onGround = true; startCast(g, 'hook', 24); return g; };
  let g = hookAt(); ok('the Gaoler stands open while he swings his hook', g.cast === 24 && bladeBusy(g) && !crossedS(player, g, 1, 1)); run(24);
  ok('...then throws it along a line you are not guarding', haz('hook').length === 1 && Math.abs(haz('hook')[0].y - stanceY(player)) > 3 && g.armed && g.hookT > 100);
  until(() => haz('drag').length || !hazards.length, 40); ok('it does not kill: it hooks you', haz('drag').length === 1 && !player.dead && player.stun > 0);
  until(() => !hazards.length, 40); ok('...and hauls you in to just outside his reach', !player.dead && Math.abs(g.x - player.x) < 44 && Math.abs(g.x - player.x) > 18 && g.riposteE > 0, 'gap ' + Math.abs(g.x - player.x).toFixed(1));
  g = hookAt(); run(24); player.stance = player.prevStance = STANCE_OFF.indexOf(player.y - haz('hook')[0].y); until(() => !hazards.length, 40); ok('a guard at its height turns the hook and staggers him', !player.dead && player.stun === 0 && g.stun > 0);
  g = hookAt(); run(24); for (let i = 0; i < 40 && hazards.length; i++) { player.roll = 4; player.rollDir = 1; step(); } ok('a roll goes under it', !hazards.length && player.stun === 0 && !player.dead);
  // the Falconer's falcon
  const birdAt = rage => { solo(); const f = foe(150, 'falconer'); f.rage = !!rage; player.stance = player.prevStance = 1; player.facing = 1; player.onGround = true; startCast(f, 'bird', 22); run(22); return f; };
  let fa = birdAt(); ok('the Falconer looses her falcon along an open line', haz('bird').length === 1 && fa.birdOut && fa.armed && haz('bird')[0].passes === 2 && Math.abs(haz('bird')[0].y - stanceY(player)) > 3);
  until(() => player.dead || !hazards.length, 80); ok('...and it kills what it strikes', player.dead);
  fa = birdAt(); let passes = 0; for (let i = 0; i < 500 && hazards.length; i++) { player.invuln = 99; passes = Math.max(passes, haz('bird')[0].pass); step(); calm(); } ok('it flies out, wheels at the wall and comes home to her fist', !hazards.length && passes === 2 && !fa.birdOut && fa.birdT > 0);
  fa = birdAt(true); ok('in her second wind it stoops four times', haz('bird')[0].passes === 4);
  fa = birdAt(); player.stance = player.prevStance = STANCE_OFF.indexOf(player.y - haz('bird')[0].y); until(() => !hazards.length, 80); ok('a guard at its height strikes it from the air, and she has no bird for a while', !player.dead && !fa.birdOut && fa.birdT > 280 && fa.stun > 0);
  fa = birdAt(); for (let i = 0; i < 60 && haz('bird')[0] && haz('bird')[0].pass === 1; i++) { player.roll = 4; player.rollDir = 1; step(); } ok('a roll goes under it', !player.dead);
  // the Hammer's maul
  const slamAt = rage => { solo(); const h = foe(80, 'hammer'); h.rage = !!rage; player.onGround = true; startCast(h, 'slam', 36, 6); run(30); return h; };
  let hh = slamAt(); ok('the maul comes down and a wave runs along the floor both ways', haz('wave').length === 2 && haz('wave')[0].vx * haz('wave')[1].vx < 0 && hh.cast === 6);
  until(() => player.dead || !hazards.length, 70); ok('...stand on the floor in its path and it kills', player.dead);
  hh = slamAt(); for (let i = 0; i < 70 && hazards.length; i++) { if (haz('wave').some(w => Math.abs(w.x - player.x) < 16)) { player.y = GROUND - 10; player.vy = 0; player.onGround = false; } step(); calm(); } ok('...be in the air as it passes and it does not', !player.dead && !hazards.length);
  hh = slamAt(true); ok('white heat: two waves each way', haz('wave').length === 4 && haz('wave').filter(w => w.wait > 0).length === 2);
  newGame(zoneOf("The Founders' Anvil")); queue = []; enemies = []; run(3); const az = zi * ZW; hazards.push({ k: 'wave', x: az + 100, y: GROUND, vx: 3.4, life: 46 }); player.x = az + 160; player.y = GROUND - 9; player.onGround = true; player.invuln = 0; run(40); ok('the anvil stops the wave: stand on it and you are safe', !player.dead && !hazards.length);
  // the Gardener's briars
  const thornAt = rage => { solo(); const q = foe(70, 'gardener'); q.rage = !!rage; player.onGround = true; startCast(q, 'thorn', 26); run(26); return q; };
  let ga = thornAt(), th = haz('thorn'); ok('the Gardener sends a row of briars across the floor toward you', th.length >= 4 && th.every(t => t.x < ga.x) && th.every((t, i) => !i || (t.x < th[i - 1].x && t.t > th[i - 1].t)), th.length + '');
  player.x = th[2].x; until(() => player.dead || !hazards.length, 120); ok('...stand on one as it comes up and it kills', player.dead);
  ga = thornAt(); th = haz('thorn'); player.x = th[2].x; for (let i = 0; i < 120 && hazards.length; i++) { if (th[2].t < 3 && !th[2].done) { player.y = GROUND - 14; player.vy = 0; player.onGround = false; } step(); calm(); } ok('...jump as it comes up and it does not', !player.dead);
  ga = thornAt(true); ok('full bloom: the row runs further', haz('thorn').length > th.length || haz('thorn').length >= 6, haz('thorn').length + '');
  // the Keeper's pendulum
  const clockZ = zoneOf('The Clock Face'), keeper = px => { newGame(clockZ); until(() => enemies.length, 200); const k = enemies[0]; k.entering = false; k.x = zi * ZW + 300; k.vx = 0; player.x = zi * ZW + px; player.invuln = 0; return k; };
  let kp = keeper(160); ok('the Keeper of Hours walks in with his pendulum', kp.type === 'keeper' && kp.T.pendulum && bossCard.name === 'THE KEEPER OF HOURS');
  let swing = 0; for (let i = 0; i < 320 && !player.dead; i++) { player.x = zi * ZW + 160; step(); calm(); swing = Math.max(swing, Math.abs(pendBob(kp).x - pendBob(kp).cx)); } ok('it sweeps the middle of the floor: stand there and it cuts you down', player.dead);
  kp = keeper(24); swing = 0; let low = 0; for (let i = 0; i < 330; i++) { player.x = zi * ZW + 24; step(); calm(); const pb = pendBob(kp); swing = Math.max(swing, Math.abs(pb.x - pb.cx)); low = Math.max(low, pb.y); } ok('...stand wide and it passes you by', !player.dead && swing > 120 && low > GROUND - 12 && low < GROUND - 6, 'swing ' + swing.toFixed(0) + ' low ' + low.toFixed(1));
  kp = keeper(160); for (let i = 0; i < 330; i++) { player.x = zi * ZW + 160; player.roll = 4; player.rollDir = 1; step(); calm(); } ok('...a roll carries you through it', !player.dead);
  kp = keeper(24); run(150); const x0 = kp.x; kp.x -= 70; kp.invuln = 0; strike(kp, 1, 'thrust'); calm(); ok('wounded, he winds himself back to where he stood', Math.abs(kp.x - x0) < 1 && kp.hp === kp.T.hp - 1, (kp.x - x0).toFixed(1));
  kp = keeper(24); const per = () => { let n = 0, c0 = Math.cos(kp.pendPh); for (let i = 0; i < 600; i++) { step(); calm(); player.invuln = 99; const c1 = Math.cos(kp.pendPh); if (c0 * c1 < 0) n++; c0 = c1; } return n; }; const s1 = per(); kp.rage = true; const s2 = per(); ok('in his second wind the pendulum quickens', s1 === 4 && s2 > s1, s1 + ' -> ' + s2);
  // the Warden's broken oath
  solo(); b = foe(60, 'warden'); b.onGround = true; thrust(b, false); ok('the Warden fences with his blade alone', !projs.length); b.lunge = 0; b.rage = true; thrust(b, false);
  ok('with his oath broken every thrust throws its ghost', projs.length === 1 && projs[0].team === 'enemy' && projs[0].echo && projs[0].y === stanceY(b));
  solo(); b = foe(120, 'warden'); player.stance = player.prevStance = 1; player.facing = 1; projs.push({ x: b.x - 12, y: stanceY(player), vx: -5.5, team: 'enemy', life: 30, echo: true, gold: true }); until(() => !projs.length || player.dead, 40); ok('...a guard at its height stops the ghost', !player.dead);
  solo(); b = foe(120, 'warden'); player.stance = player.prevStance = 1; player.facing = 1; projs.push({ x: b.x - 12, y: stanceY(player, 0), vx: -5.5, team: 'enemy', life: 30, echo: true, gold: true }); until(() => !projs.length || player.dead, 40); ok('...and one at the wrong height does not', player.dead);

  // ----- the Clockworks -----
  const cw = ZONES.map((z, i) => i).filter(i => ZONES[i].act === 6);
  ok('the climb is 45 landings, seven of them the Clockworks', ZONES.length === 45 && cw.length === 7 && ZONES[cw[0]].title === 'ACT VII — THE CLOCKWORKS' && cw.every((z, k) => z === cw[0] + k));
  ok('...it stands between the Observatory and the Spire', ZONES[cw[0] - 1].name === 'The Great Lens' && ZONES[cw[6] + 1].name === 'The Dais' && ZONES[cw[6] + 1].title === 'ACT VIII — THE SPIRE');
  ok('...and ends with the Keeper of Hours', ZONES[cw[6]].enemies.join() === 'keeper' && zoneBoss(cw[6]));
  ok('...brass light and drifting dust', ACTS[6].clock && !!ACTS[6].sun && cw.every(z => ZONES[z].weather === 'motes') && SHADOW_ACTS[6].rim === '#f0cc7a');
  ok('every new foe has a landing that teaches him', ['sentinel', 'halberdier', 'grenadier'].every(t => { const z = ZONES.find(q => q.enemies.includes(t)); return z.enemies.every(x => x === t || x === 'duelist'); }) && ZONES[zoneOf('The Drowned Choir')].enemies.includes('cantor') && /CANTOR/.test(ZONES[zoneOf('The Drowned Choir')].hint));
  ok('every foe on the climb has a look, and loot or a reason not to', ZONES.every(z => z.enemies.every(t => TYPES[t] && LOOKS[t])) && ['halberdier', 'grenadier', 'sentinel', 'cantor', 'keeper'].every(t => COSMETICS[t]));
  ok('every hint still fits the screen', ZONES.every(z => z.hint.length <= 112), ZONES.filter(z => z.hint.length > 112).map(z => z.name).join());
  let bad = ''; for (const z of cw) for (const p of platforms) if (p.x >= z * ZW && p.x < (z + 1) * ZW) for (const x of [p.x - 4, p.x + p.w + 4]) if (groundYAt(x, p.y + 1) === null) bad += ZONES[z].name + '@' + (x - z * ZW) + ' ';
  ok('no ledge in the Clockworks ends over a pit', !bad, bad);
  let noFloor = ''; for (const z of cw) for (const x of [z * ZW + 26, (z + 1) * ZW - 26]) if (groundYAt(x, GROUND) !== GROUND) noFloor += ZONES[z].name + ' '; ok('...and both ends of every landing are level floor for foes to walk in on', !noFloor, noFloor);
  ok('progress pips still fit', 18 + ZONES.length * pipStep() < W * S / 2 + 30);
  // it all plays and draws, in both looks: every Clockworks landing and every boss, his card up, his signature move in the air, in his second wind
  window.aiInput = origAI; let err = '', worst = 0; const sh0 = shade, times = [];
  try {
    for (const look of [true, false]) {
      shade = look; skyKey = '';
      for (const z of [...cw, ...ZONES.map((q, i) => i).filter(i => zoneBoss(i) && !cw.includes(i)), zoneOf('The Drowned Choir')]) {
        newGame(z);
        for (let i = 0; i < 260; i++) {
          player.invuln = 99; step(); calm();
          if (i === 120) for (const q of enemies) { if (q.T.boss && !q.rage) secondWind(q); const k = q.T.hook ? 'hook' : q.T.bird ? 'bird' : q.T.slam ? 'slam' : q.T.thorns ? 'thorn' : null; if (k && !q.dead) startCast(q, k, 24, k === 'slam' ? 6 : 0); }
          if (i % 8 === 0) { const t0 = performance.now(); render(); if (i > 60) times.push(performance.now() - t0); }
        }
      }
    }
  } catch (x) { err = x.message + ' ' + (x.stack || '').split('\n')[1]; }
  shade = sh0; skyKey = '';
  ok('the Clockworks and every boss draw in both looks without errors', !err, err);
  times.sort((a, b) => a - b); worst = times[Math.floor(times.length * 0.95)] || 99;      // (the odd first-time frame builds its caches; nineteen in twenty must be well inside a frame)
  ok('...and still draw fast', worst < 8, worst.toFixed(1) + ' ms at the 95th percentile, ' + (times[times.length - 1] || 0).toFixed(1) + ' worst');

  window.aiInput = origAI; buildsOn = true; newGame(0); state = 'title'; localStorage.removeItem('riposte.wardrobe');
  window.__results19 = R.join('\n');
})();

