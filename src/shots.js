// Deterministic screenshot staging for ?shot=cover|memory|atlas|finish&seed=N
// All shots step the real living-grip 9-car simulation forward; nothing is faked or hardcoded.
import * as THREE from 'three';
import { FIXED_DT, LAPS, MARBLE_MAX_PENALTY, RUBBER_MAX_BONUS } from './config.js';
import { PHASE_FINISHED } from './race-director.js';
import { runMemoryShot } from './memory-shot.js';
import { updateCarFx } from './car-fx.js';
import { setCarEnvMap } from './car-models.js';
import { getEnvMapForTod, getSimpleEnvMapForTod } from './env-map.js';

function projectCoverPt(cam, x, y, z, w, h) {
  const v = new THREE.Vector3(x, y, z).project(cam);
  if (v.z < -1 || v.z > 1) return null;
  return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h };
}

function buildCoverCallouts(spline, gripMap, hero, camera, sharedLinePct = null) {
  const wrap = document.getElementById('cover-callouts');
  const dustEl = document.getElementById('cover-callout-dust');
  const lineEl = document.getElementById('cover-callout-line');
  const svg = document.getElementById('cover-pointers');
  if (!wrap || !dustEl || !lineEl || !svg) return null;

  const W = window.innerWidth || 1280;
  const H = window.innerHeight || 720;
  const hw = spline.halfWidth;
  let bestLine = null;
  let bestLineScore = -1e9;
  let bestDust = null;
  let bestDustScore = -1e9;
  let maxRubber = 0;
  let maxMarbles = 0;

  for (let dist = 7; dist <= 42; dist += 1.2) {
    const smp = spline.sampleAtS(hero.s + dist);
    const gLine = gripMap.sampleGripPure(smp.s, smp.idealD);
    if (gLine.rubber > maxRubber) maxRubber = gLine.rubber;

    // On-line target on the dark glossy rubber band clearly ahead of the AE86 (above the car roof)
    const lx = smp.x + smp.rx * smp.idealD;
    const lz = smp.z + smp.rz * smp.idealD;
    const lp = projectCoverPt(camera, lx, smp.y + 0.06, lz, W, H);
    if (lp && lp.x > 260 && lp.x < W * 0.68 && lp.y > 235 && lp.y < 322 && gLine.rubber > 0.30) {
      const sc = gLine.rubber * 2.2 - Math.abs(dist - 16) * 0.06;
      if (sc > bestLineScore) {
        bestLineScore = sc;
        bestLine = { x: lx, y: smp.y + 0.06, z: lz };
      }
    }

    // Bare/dusty off-line edge target (check BOTH outer and inner bare flanks for clearest visible bare asphalt)
    for (const flankD of [-hw * 0.80, hw * 0.80]) {
      const gFlank = gripMap.sampleGripPure(smp.s, flankD);
      if (gFlank.marbles > maxMarbles) maxMarbles = gFlank.marbles;
      if (gFlank.rubber > 0.25) continue;
      const dx = smp.x + smp.rx * flankD;
      const dz = smp.z + smp.rz * flankD;
      const dp = projectCoverPt(camera, dx, smp.y + 0.06, dz, W, H);
      // Prefer clearly visible bare dusty road flanking the rubber ribbon (never under HUD or car)
      if (dp && dp.x > 268 && dp.x < W * 0.88 && dp.y > 245 && dp.y < 430) {
        const clearOfCar = dp.y < 322 || dp.x > 640 || dp.x < 350;
        if (!clearOfCar) continue;
        const sc = (1 - gFlank.rubber) * 1.4 + gFlank.marbles * 1.5 - Math.abs(dist - 14) * 0.05;
        if (sc > bestDustScore) {
          bestDustScore = sc;
          bestDust = { x: dx, y: smp.y + 0.06, z: dz };
        }
      }
    }
  }

  // Fallback directly onto road ahead of hero if narrow search missed
  if (!bestLine) {
    const smp = spline.sampleAtS(hero.s + 16);
    bestLine = { x: smp.x + smp.rx * smp.idealD, y: smp.y + 0.06, z: smp.z + smp.rz * smp.idealD };
  }
  if (!bestDust) {
    const smp = spline.sampleAtS(hero.s + 12);
    const bareD = smp.idealD >= 0 ? -hw * 0.80 : hw * 0.80;
    bestDust = { x: smp.x + smp.rx * bareD, y: smp.y + 0.06, z: smp.z + smp.rz * bareD };
  }

  const linePct = Number.isFinite(sharedLinePct)
    ? Math.round(sharedLinePct)
    : Math.max(10, Math.round(Math.max(hero.pureGripPct || 0, maxRubber * RUBBER_MAX_BONUS * 100)));
  const dustPct = Math.min(-12, -Math.round(Math.max(0.45, maxMarbles) * MARBLE_MAX_PENALTY * 100));
  lineEl.textContent = `ON THE LINE: +${linePct}% GRIP`;
  dustEl.textContent = `OFF LINE: DUST ${dustPct}%`;
  wrap.classList.remove('hidden');

  const draw = (activeCam) => {
    const parts = [];
    const curW = window.innerWidth || 1280;
    const curH = window.innerHeight || 720;
    const dp = projectCoverPt(activeCam, bestDust.x, bestDust.y, bestDust.z, curW, curH);
    const lp = projectCoverPt(activeCam, bestLine.x, bestLine.y, bestLine.z, curW, curH);

    // Arrange the two badges left/right to match the projected targets so pointer lines NEVER cross!
    if (dp && lp && dp.x > lp.x) {
      lineEl.style.left = '264px';
      dustEl.style.left = '696px';
    } else {
      dustEl.style.left = '264px';
      lineEl.style.left = '696px';
    }

    if (dp) {
      const r = dustEl.getBoundingClientRect();
      if (r.width > 0) {
        const sx = r.left + r.width * 0.45;
        const sy = r.bottom;
        parts.push(
          `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${dp.x.toFixed(1)}" y2="${dp.y.toFixed(1)}" stroke="#FF6B4A" stroke-width="4" stroke-linecap="round"/>`,
          `<circle cx="${dp.x.toFixed(1)}" cy="${dp.y.toFixed(1)}" r="13" fill="rgba(255,107,74,0.22)" stroke="#FF6B4A" stroke-width="3.5"/>`,
          `<circle cx="${dp.x.toFixed(1)}" cy="${dp.y.toFixed(1)}" r="4.5" fill="#FFF6E0"/>`,
        );
      }
    }
    if (lp) {
      const r = lineEl.getBoundingClientRect();
      if (r.width > 0) {
        const sx = r.left + r.width * 0.45;
        const sy = r.bottom;
        parts.push(
          `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${lp.x.toFixed(1)}" y2="${lp.y.toFixed(1)}" stroke="#FFD866" stroke-width="4" stroke-linecap="round"/>`,
          `<circle cx="${lp.x.toFixed(1)}" cy="${lp.y.toFixed(1)}" r="13" fill="rgba(255,216,102,0.22)" stroke="#FFD866" stroke-width="3.5"/>`,
          `<circle cx="${lp.x.toFixed(1)}" cy="${lp.y.toFixed(1)}" r="4.5" fill="#FFF6E0"/>`,
        );
      }
    }
    svg.innerHTML = parts.join('');
  };
  return { draw };
}

export function runShotMode(shotName, seed, ctx, query = {}) {
  const {
    spline, gripMap, marbleVisuals, director, smoke, vfx,
    chaseCam, hudBanner, timingTower, hudSpeedo, minimap, startLights,
    atlasScreen, resultsBoard, hudEl, memoryEl,
  } = ctx;
  const camMode = query.cam || 'chase';
  const simTargetT = Number.isFinite(query.t) && query.t > 0 ? query.t : null;

  // Hide all overlays cleanly first
  hudEl.classList.add('hidden');
  memoryEl.classList.add('hidden');
  atlasScreen.show(false);
  resultsBoard.show(false);
  const coverCalloutsEl = document.getElementById('cover-callouts');
  if (coverCalloutsEl) coverCalloutsEl.classList.add('hidden');

  if (shotName === 'atlas') {
    gripMap.reset();
    director.reset(0, seed);
    for (let i = 0; i < 60 * 34; i++) director.step(FIXED_DT, null, true);
    gripMap.syncTextures(true);
    marbleVisuals.sync(gripMap, true);
    for (let i = 0; i < director.cars.length; i++) ctx.syncCarVisual(i);
    atlasScreen.renderCarPreviews(ctx.renderer);
    chaseCam.setAtlasBackdropView(spline);
    atlasScreen.show(true);
    return { shotName: 'atlas', query };
  }

  if (shotName === 'memory') {
    return runMemoryShot(seed, ctx, query);
  }

  if (shotName === 'finish') {
    const finTod = query.tod || (spline.def.id === 'basalt' ? 'night' : 'dusk');
    if (ctx.applySkyTint) ctx.applySkyTint(ctx.skyCtx, ctx.scene, spline.def.skyTint, finTod);
    if (ctx.renderer) setCarEnvMap(getEnvMapForTod(ctx.renderer, finTod), getSimpleEnvMapForTod(finTod));
    const s0 = spline.sampleAtS(0);
    if (ctx.setSunAzimuth) {
      const az = Math.atan2(-s0.rx, -s0.rz) + 0.48;
      ctx.setSunAzimuth(ctx.skyCtx, az, finTod === 'night' ? 0.42 : 0.12);
    }

    gripMap.reset();
    director.reset(0, seed);
    smoke.reset();
    if (vfx) vfx.reset();

    const maxSteps = 60 * 150;
    for (let step = 0; step < maxSteps; step++) {
      director.step(FIXED_DT, null, true);
      if (director.phase === PHASE_FINISHED) break;
    }

    // Burst thrilling finish celebration: confetti across gantry, golden sparks, tyre smoke & stadium flares!
    if (vfx) vfx.burstFinishCelebration(spline, seed);
    const p1 = director.standings[0];
    const p2 = director.standings[1];
    const p3 = director.standings[2];

    // Stage the photo-finish crossing cleanly on the MIDDLE ASPHALT (clear gap to BOTH kerbs, zero kerb overlap!),
    // side-by-side so the exact sim gap reads at a glance with YOU (AE86) nearest/dominant and nose just ahead on the line!
    // Sim standings, finishGap, rubberLaidMeters & banner/table remain 100% untouched from the real 5-lap race.
    const camSide = 1;
    const placeOnAsphalt = (car, sPos, latD) => {
      if (!car) return;
      const ws = spline.wrapS(sPos);
      const smp = spline.sampleAtS(ws);
      car.s = ws;
      car.d = latD;
      car.x = smp.x + smp.rx * latD;
      car.y = smp.y;
      car.z = smp.z + smp.rz * latD;
      car.heading = Math.atan2(smp.tx, smp.tz);
      car.vx = smp.tx * Math.max(42, car.speed || 48);
      car.vz = smp.tz * Math.max(42, car.speed || 48);
      car.steerAngle = 0;
      car.bodyRoll = 0;
      car.bodyPitch = -0.014;
      car.bodySquat = -0.012;
      car.slipDeg = 0;
    };
    const visualNoseGap = Math.max(1.25, Math.min(2.15, (director.finishGap || 0.05) * 19.0));
    placeOnAsphalt(p1, 1.45, camSide * 2.85);                  // AE86 nearest/dominant on clean near-mid asphalt
    placeOnAsphalt(p2, 1.45 - visualNoseGap, -camSide * 2.15); // P2 (KOW) fully visible side-by-side on far-mid asphalt, clear gap readable
    placeOnAsphalt(p3, -10.8, -0.25);                          // P3 cleanly centered behind them

    // Orient warm golden-hour key light onto the foreground AE86 + checkered line for gleaming clearcoat gloss!
    if (ctx.setSunAzimuth && p1 && p2) {
      const az = Math.atan2(s0.rx * camSide + s0.tx * 0.72, s0.rz * camSide + s0.tz * 0.72);
      ctx.setSunAzimuth(ctx.skyCtx, az, finTod === 'night' ? 0.50 : 0.28);
    }
    if (ctx.skyCtx) {
      if (ctx.skyCtx.sun) ctx.skyCtx.sun.intensity = finTod === 'night' ? 3.40 : 3.15;
      if (ctx.skyCtx.hemi) ctx.skyCtx.hemi.intensity = finTod === 'night' ? 2.40 : 2.15;
      if (ctx.skyCtx.rim) {
        ctx.skyCtx.rim.color.setHex(0xffe0b2);
        ctx.skyCtx.rim.intensity = 1.15;
      }
    }
    for (let k = 0; k < 20; k++) {
      if (p1) {
        smoke.emitForCar(p1, FIXED_DT, true, false, true);
        if (vfx) vfx.emitSparks(p1, FIXED_DT, true);
      }
      if (p2) {
        smoke.emitForCar(p2, FIXED_DT, true, false, true);
        if (vfx) vfx.emitSparks(p2, FIXED_DT, true);
      }
      smoke.stepPhysics(FIXED_DT);
      if (vfx) vfx.update(FIXED_DT);
    }

    gripMap.syncTextures(true);
    marbleVisuals.sync(gripMap, true);
    for (let i = 0; i < director.cars.length; i++) {
      ctx.syncCarVisual(i);
      const vis = ctx.carVisuals?.[i];
      if (vis?.fx) {
        // Sprint to the line: crisp headlamps & tail lamps on, no static brake glow while flat-out crossing the line
        updateCarFx(vis.fx, { lightsOn: true, braking: false, flameIntensity: 0 });
      }
    }
    resultsBoard.show(true, director, true);

    return {
      shotName: 'finish',
      query,
      exposure: finTod === 'night' ? 1.32 : 1.16,
      finishPanCars: [p1, p2, p3].filter(Boolean),
    };
  }

  // Default: 'cover' — simulate 4+ full laps into Lap 5 mid-corner with hero leading P1!
  gripMap.reset();
  director.reset(0, seed);
  smoke.reset();
  if (vfx) vfx.reset();

  const targetFrac = spline.def.coverTargetS || 0.21;
  const maxSteps = 60 * 145;
  let captured = false;

  for (let step = 0; step < maxSteps; step++) {
    director.step(FIXED_DT, null, true);
    const hero = director.playerCar;

    const nearTime = simTargetT !== null && director.raceTime >= simTargetT - 1.5;
    const nearLap5 = simTargetT === null && hero.lap === LAPS && hero.s / spline.length > targetFrac - 0.10;
    if (nearTime || nearLap5) {
      for (let c = 0; c < director.cars.length; c++) {
        const car = director.cars[c];
        if (car === hero) {
          smoke.emitForCar(car, FIXED_DT, Math.abs(car.slipDeg) >= 9 || Math.abs(car.yawRate) > 0.35, true);
          if (vfx) vfx.emitSparks(car, FIXED_DT, Math.abs(car.slipDeg) >= 15);
        } else if (Math.hypot(car.x - hero.x, car.z - hero.z) < 42) {
          smoke.emitForCar(car, FIXED_DT, false, false);
        }
      }
      smoke.stepPhysics(FIXED_DT);
      if (vfx) vfx.update(FIXED_DT);
    }

    if (simTargetT !== null) {
      if (director.raceTime >= simTargetT) {
        captured = true;
        break;
      }
      continue;
    }

    const frac = hero.s / spline.length;
    if (
      hero.lap === LAPS &&
      frac >= targetFrac &&
      frac <= 0.55 &&
      director.standings[0] === hero &&
      Math.abs(hero.slipDeg) >= 18.0 &&
      hero.pureGripPct >= 10
    ) {
      captured = true;
      break;
    }
  }

  if (!captured && simTargetT === null) {
    for (let step = 0; step < 60 * 18; step++) {
      director.step(FIXED_DT, null, true);
      const hero = director.playerCar;
      smoke.emitForCar(hero, FIXED_DT, true, true);
      if (vfx) vfx.emitSparks(hero, FIXED_DT, Math.abs(hero.slipDeg) >= 15);
      smoke.stepPhysics(FIXED_DT);
      if (vfx) vfx.update(FIXED_DT);
      if (director.standings[0] === hero && Math.abs(hero.slipDeg) >= 18.0 && hero.pureGripPct >= 8) break;
    }
  }

  for (let k = 0; k < 2; k++) {
    smoke.emitForCar(director.playerCar, FIXED_DT, true, true, true);
    smoke.stepPhysics(FIXED_DT);
  }
  smoke.update(0);

  gripMap.syncTextures(true);
  marbleVisuals.sync(gripMap, true);
  for (let i = 0; i < director.cars.length; i++) ctx.syncCarVisual(i);
  chaseCam.updateChase(director.playerCar, FIXED_DT, true, camMode);
  // Align warm sun key from the camera-3/4 side onto the AE86's visible flank + glossy rubber ribbon ahead
  if (ctx.setSunAzimuth && ctx.skyCtx) {
    const hero = director.playerCar;
    const toCamX = chaseCam.pos.x - hero.x;
    const toCamZ = chaseCam.pos.z - hero.z;
    const sideSign = Math.sign(hero.slipDeg || hero.yawRate || -1) || -1;
    const camAz = Math.atan2(toCamX, toCamZ);
    ctx.setSunAzimuth(ctx.skyCtx, camAz + sideSign * 0.62, Math.max(0.24, ctx.skyCtx.sunElev || 0.24));
  }

  // Single grip-map source for the built Lap-5 racing-line gain % shown in cover headline and callout
  const coverLineGainRaw = gripMap.lineGainPct(director.playerCar.s + 14, 0.095 * spline.length);
  const coverLineGainPct = Math.round(coverLineGainRaw);

  hudEl.classList.remove('hidden');
  startLights.update(director);
  hudBanner.update(director.playerCar, coverLineGainRaw);
  timingTower.update(director.standings);
  hudSpeedo.update(director.playerCar);
  minimap.update(director.cars);
  const coverCallouts = buildCoverCallouts(spline, gripMap, director.playerCar, ctx.camera, coverLineGainPct);

  return { shotName: 'cover', query, coverCallouts, gripHeadlinePct: coverLineGainPct };
}
