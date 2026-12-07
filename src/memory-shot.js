// Cinematic Shot 2 (?shot=memory): Hero 3D corner scene (AE86 + rivals, smoke, sparks, landmark, dusk)
// + three real 3D WebGL cut-in renders of the same corner at Lap 1, Lap 3, and Lap 5.
import * as THREE from 'three';
import { FIXED_DT, LAPS, MARBLE_MAX_PENALTY, RUBBER_MAX_BONUS } from './config.js';
import { PHASE_FINISHED } from './race-director.js';
import { setCarEnvMap } from './car-models.js';
import { getEnvMapForTod, getSimpleEnvMapForTod } from './env-map.js';

function snapshotCarPoses(cars) {
  return cars.map((c) => ({
    x: c.x, y: c.y, z: c.z, vx: c.vx, vz: c.vz, s: c.s, d: c.d,
    speed: c.speed, heading: c.heading, slipDeg: c.slipDeg, rearSlipDeg: c.rearSlipDeg,
    steerAngle: c.steerAngle, bodyRoll: c.bodyRoll, bodyPitch: c.bodyPitch,
    wheelSpin: c.wheelSpin, throttle: c.throttle, brake: c.brake, scrub: c.scrub,
  }));
}

function restoreCarPoses(cars, poses) {
  for (let i = 0; i < cars.length && i < poses.length; i++) {
    Object.assign(cars[i], poses[i]);
  }
}

const DEFAULT_MEMCAM = 'c';

function resolveMemcam(raw) {
  const k = String(raw || '').toLowerCase();
  if (k === 'a' || k === 'b' || k === 'c') return k;
  return DEFAULT_MEMCAM;
}

function computeCornerCameras(spline, centerFrac, memcam = DEFAULT_MEMCAM) {
  const len = spline.length;
  const hw = spline.halfWidth;
  const cSmp = spline.sampleAtS(centerFrac * len);
  const entrySmp = spline.sampleAtS(centerFrac * len - 18.0);
  const exitSmp = spline.sampleAtS(centerFrac * len + 26.0);
  const outSign = cSmp.curvature >= 0 ? -1 : 1;
  const inSign = -outSign;
  const camKey = resolveMemcam(memcam);

  // Three candidate wide, level cameras on the same corner (?memcam=a|b|c):
  // All point straight into the bend so the whole curve, dark rubber line, kerbs & 4-5 car drift train read cleanly.
  // Positioned forward & slightly inside so YOU (AE86) leading + chasing rivals sit on a rule-of-thirds point!
  const presets = {
    a: { back: 7.4, inOff: 5.4, y: 6.8, fov: 56, rollDeg: 0.0, exitW: 0.36, lookIn: 1.5, lookY: 0.95 },
    b: { back: 9.8, inOff: 9.6, y: 10.2, fov: 54, rollDeg: 0.0, exitW: 0.38, lookIn: 0.9, lookY: 0.75 },
    c: { back: 6.2, inOff: 3.6, y: 5.8, fov: 60, rollDeg: 0.8, exitW: 0.40, lookIn: 1.9, lookY: 1.05 },
  };
  const pr = presets[camKey] || presets.c;

  const heroPos = new THREE.Vector3(
    entrySmp.x + entrySmp.rx * inSign * pr.inOff - entrySmp.tx * pr.back,
    entrySmp.y + pr.y,
    entrySmp.z + entrySmp.rz * inSign * pr.inOff - entrySmp.tz * pr.back,
  );
  const heroLook = new THREE.Vector3(
    cSmp.x * (1 - pr.exitW) + exitSmp.x * pr.exitW + cSmp.rx * inSign * pr.lookIn,
    cSmp.y + pr.lookY,
    cSmp.z * (1 - pr.exitW) + exitSmp.z * pr.exitW + cSmp.rz * inSign * pr.lookIn,
  );

  // Cut-in 3D comparison camera derived from the same corner azimuth so Lap 1 / Lap 3 / Lap 5 panels
  // frame the exact same corner asphalt tightly so the bare -> forming -> black glossy groove jumps out at 300px!
  const azDir = new THREE.Vector3(heroPos.x - heroLook.x, 0, heroPos.z - heroLook.z).normalize();
  const cutLook = new THREE.Vector3(
    cSmp.x * 0.72 + exitSmp.x * 0.28 + cSmp.rx * outSign * 0.6,
    cSmp.y + 0.08,
    cSmp.z * 0.72 + exitSmp.z * 0.28 + cSmp.rz * outSign * 0.6,
  );
  const cutPos = new THREE.Vector3(
    cutLook.x + azDir.x * 18.8 + cSmp.rx * inSign * (hw * 0.30),
    cSmp.y + 12.6,
    cutLook.z + azDir.z * 18.8 + cSmp.rz * inSign * (hw * 0.30),
  );

  return {
    camKey,
    heroPos,
    heroLook,
    heroFov: pr.fov,
    rollDeg: pr.rollDeg,
    cutPos,
    cutLook,
    cutFov: 38,
    cSmp,
    entrySmp,
    exitSmp,
    outSign,
    inSign,
  };
}

// Stage a clean 4-car tandem drift pack coming around the corner toward the camera with YOU (AE86) leading:
// AE86 is nearest/largest on the lower-left rule-of-thirds point with real drift slip, countersteer, smoke & rear skid marks,
// and 3 distinct rivals follow cleanly behind it around the bend with zero overlap.
function stageDriftPack(director, spline, gripMap, centerFrac) {
  const len = spline.length;
  const hw = spline.halfWidth;
  const centerS = centerFrac * len;
  const cSmp = spline.sampleAtS(centerS);
  const turnSign = cSmp.curvature >= 0 ? 1 : -1;
  const outSign = -turnSign;
  const inSign = turnSign;

  // 4 distinct high-contrast silhouettes from the 9-car field drifting out of the bend toward camera (-s travel):
  // YOU (AE86 white panda) leads at the front (nearest/largest on rule-of-thirds), followed in a tidy train by
  // Valkyrie (red), Kodiak (yellow), and Bison (orange).
  const packSpecs = [
    { carIdx: 0, ds: -11.6, latBias: outSign * 0.55, slipDeg: 32, speed: 41, brake: 0.0, throttle: 0.94 },
    { carIdx: 5, ds: -4.2, latBias: inSign * 0.55, slipDeg: 30, speed: 40, brake: 0.0, throttle: 0.88 },
    { carIdx: 3, ds: 2.8, latBias: outSign * 0.95, slipDeg: 28, speed: 39, brake: 0.0, throttle: 0.82 },
    { carIdx: 4, ds: 10.0, latBias: inSign * 0.35, slipDeg: 25, speed: 38, brake: 0.0, throttle: 0.76 },
  ];
  const usedIds = new Set(packSpecs.map((p) => p.carIdx));

  for (let p = 0; p < packSpecs.length; p++) {
    const cfg = packSpecs[p];
    const car = director.cars[cfg.carIdx];
    if (!car) continue;
    const s = spline.wrapS(centerS + cfg.ds);
    const smp = spline.sampleAtS(s);
    const d = Math.max(-hw * 0.68, Math.min(hw * 0.68, smp.idealD + cfg.latBias));
    const localTurn = Math.abs(smp.curvature) > 0.002 ? Math.sign(smp.curvature) : turnSign;
    const slipRad = (cfg.slipDeg * Math.PI) / 180;
    // Driving out of the corner toward the camera (-smp.tx, -smp.tz): curve turns opposite to +s, nose aims into apex kerb
    const travelHeading = Math.atan2(-smp.tx, -smp.tz);

    car.s = s;
    car.d = d;
    car.x = smp.x + smp.rx * d;
    car.y = smp.y;
    car.z = smp.z + smp.rz * d;
    car.heading = travelHeading + localTurn * slipRad;
    car.speed = cfg.speed;
    car.vx = -smp.tx * cfg.speed;
    car.vz = -smp.tz * cfg.speed;
    car.yawRate = localTurn * 0.95;
    car.slipDeg = -localTurn * cfg.slipDeg;
    car.rearSlipDeg = -localTurn * (cfg.slipDeg + 3.5);
    car.scrub = 0.90;
    // Countersteer front wheels back toward corner exit (car-models.js applies wheel.rotY = -steerAngle * 0.58)
    car.steerAngle = localTurn * Math.min(1.0, (slipRad / 0.58) * 0.96);
    car.bodyRoll = localTurn * 0.058;
    car.bodyPitch = -0.018;
    car.bodySquat = -0.014;
    car.throttle = cfg.throttle;
    car.brake = cfg.brake;
    car.lap = LAPS;

    // Stamp twin curved dark rear-tyre drift rubber marks trailing behind each car into the corner (+s behind travel)
    for (let back = 0.8; back <= 14.0; back += 0.65) {
      const ms = spline.wrapS(s + back);
      const fade = Math.max(0.24, 1.0 - back / 15.5);
      const trailD = d + outSign * (0.55 + back * 0.025);
      gripMap.addSkid(ms, trailD - 0.82, 0.96 * fade);
      gripMap.addSkid(ms, trailD + 0.82, 0.96 * fade);
    }
  }

  // Park non-pack cars cleanly out of the corner frame so zero stray overlaps occur
  let farIdx = 0;
  for (let i = 0; i < director.cars.length; i++) {
    if (usedIds.has(i)) continue;
    const car = director.cars[i];
    const s = spline.wrapS(centerS - 110 - farIdx * 16);
    const smp = spline.sampleAtS(s);
    car.s = s;
    car.d = smp.idealD;
    car.x = smp.x + smp.rx * car.d;
    car.y = smp.y;
    car.z = smp.z + smp.rz * car.d;
    car.heading = Math.atan2(smp.tx, smp.tz);
    car.brake = 0;
    farIdx++;
  }

  return packSpecs.map((p) => director.cars[p.carIdx]).filter(Boolean);
}

function projectPoint(cam, x, y, z, w, h) {
  const v = new THREE.Vector3(x, y, z).project(cam);
  if (v.z < -1 || v.z > 1) return null;
  return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h };
}

function drawHeroPointers(svg, marPt, linePt, marBox, lineBox) {
  if (!svg) return;
  const parts = [];
  if (marPt) {
    const sx = marBox.left + marBox.width * 0.62;
    const sy = marBox.top + marBox.height;
    parts.push(
      `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${marPt.x.toFixed(1)}" y2="${marPt.y.toFixed(1)}" stroke="#FF6B4A" stroke-width="4.5" stroke-linecap="round"/>`,
      `<circle cx="${marPt.x.toFixed(1)}" cy="${marPt.y.toFixed(1)}" r="17" fill="rgba(255,107,74,0.24)" stroke="#FF6B4A" stroke-width="4"/>`,
      `<circle cx="${marPt.x.toFixed(1)}" cy="${marPt.y.toFixed(1)}" r="5" fill="#FFF6E0"/>`,
    );
  }
  if (linePt) {
    const sx = lineBox.left + lineBox.width * 0.38;
    const sy = lineBox.top + lineBox.height;
    parts.push(
      `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${linePt.x.toFixed(1)}" y2="${linePt.y.toFixed(1)}" stroke="#FFD866" stroke-width="4.5" stroke-linecap="round"/>`,
      `<circle cx="${linePt.x.toFixed(1)}" cy="${linePt.y.toFixed(1)}" r="17" fill="rgba(255,216,102,0.24)" stroke="#FFD866" stroke-width="4"/>`,
      `<circle cx="${linePt.x.toFixed(1)}" cy="${linePt.y.toFixed(1)}" r="5" fill="#FFF6E0"/>`,
    );
  }
  svg.innerHTML = parts.join('');
}

export function runMemoryShot(seed, ctx, query = {}) {
  const {
    renderer, scene, camera, skyCtx, applySkyTint, setSunAzimuth,
    spline, gripMap, marbleVisuals, director, carGroup, smoke, vfx, memoryEl,
  } = ctx;

  const tod = query.tod || 'dusk';
  applySkyTint(skyCtx, scene, spline.def.skyTint, tod);
  if (renderer) setCarEnvMap(getEnvMapForTod(renderer, tod), getSimpleEnvMapForTod(tod));

  const corners = spline.def.brakingZones && spline.def.brakingZones.length
    ? [spline.def.memoryCenterS || 0.22, ...spline.def.brakingZones]
    : [spline.def.memoryCenterS || 0.22];
  const simTargetT = Number.isFinite(query.t) && query.t > 0 ? query.t : null;
  const centerFrac = simTargetT !== null
    ? ((simTargetT * 0.017) % 1)
    : (seed === 1 ? (spline.def.memoryCenterS || 0.22) : corners[(seed - 1) % corners.length]);

  gripMap.reset();
  director.reset(0, seed);
  smoke.reset();
  if (vfx) vfx.reset();

  let snapLap1 = null;
  let snapLap3 = null;
  let snapLap5 = null;
  let bestBattlePoses = null;
  let bestBattleScore = -1;

  const len = spline.length;
  const hw = spline.halfWidth;
  // Capture Lap 1 right at race launch (bare green asphalt with NO dark line yet!) for dramatic Lap 1 vs 3 vs 5 contrast!
  const lap1Trig = Math.max(0.02, Math.min(0.08, centerFrac * 0.32));

  for (let step = 0; step < 60 * 145; step++) {
    director.step(FIXED_DT, null, true);
    const leader = director.standings[0];
    const hero = director.playerCar;

    if (!snapLap1 && leader.lap === 1 && leader.totalProgress > len * lap1Trig) {
      snapLap1 = gripMap.cloneState();
    }
    // Capture mid-evolution state right when real corner-line peak rubber reaches ~0.56 (+9% grip, clearly forming groove halfway to Lap 5!)
    if (!snapLap3 && leader.totalProgress > len * (centerFrac - 0.02)) {
      let peakR = 0;
      let sumR = 0;
      let cntR = 0;
      for (let k = 8; k <= 38; k += 5) {
        const sp = spline.sampleAtS((centerFrac - 0.042 + (k / 46) * 0.095) * len);
        const r = gripMap.sampleGripPure(sp.s, sp.idealD).rubber;
        sumR += r;
        cntR++;
        if (r > peakR) peakR = r;
      }
      if ((peakR >= 0.54 && sumR / cntR >= 0.28) || leader.lap >= 3) {
        snapLap3 = gripMap.cloneState();
      }
    }

    // Restore P9.3/P10.2 crowded corner-battle moment: AE86 + 2-3 close rivals braking into corner entry with lit brake lights!
    const hFrac = hero.s / len;
    if (hero.lap >= 1 && hFrac >= centerFrac - 0.032 && hFrac <= centerFrac + 0.022) {
      let inFrameRivals = 0;
      let brakingRivals = 0;
      const heroBraking = hero.brake > 0.12 ? 1 : 0;
      for (let i = 1; i < director.cars.length; i++) {
        const rc = director.cars[i];
        const rf = rc.s / len;
        if (rf >= hFrac - 0.014 && rf <= hFrac + 0.038) {
          inFrameRivals++;
          if (rc.brake > 0.12) brakingRivals++;
        }
      }
      const sc = inFrameRivals * 16 + heroBraking * 85 + brakingRivals * 45 + Math.abs(hero.slipDeg) * 0.5;
      if (sc > bestBattleScore) {
        bestBattleScore = sc;
        bestBattlePoses = snapshotCarPoses(director.cars);
      }
    }

    if (director.phase === PHASE_FINISHED) {
      snapLap5 = gripMap.cloneState();
      break;
    }
  }
  if (!snapLap1) snapLap1 = gripMap.cloneState();
  if (!snapLap3) snapLap3 = gripMap.cloneState();
  if (!snapLap5) snapLap5 = gripMap.cloneState();

  const cams = computeCornerCameras(spline, centerFrac, query.memcam || DEFAULT_MEMCAM);
  // Crisp elevated lighting for the 3 cut-in panels so LAP 1 is clean light-grey asphalt,
  // LAP 3 shows the dark groove forming, and LAP 5 shows a firm glossy black rubber ribbon with zero glare streak!
  const cutSunAz = Math.atan2(cams.cutPos.x - cams.cutLook.x, cams.cutPos.z - cams.cutLook.z) + 0.35;
  setSunAzimuth(skyCtx, cutSunAz, tod === 'night' ? 0.56 : 0.62);
  if (skyCtx.sun) skyCtx.sun.intensity = 3.5;
  if (skyCtx.hemi) skyCtx.hemi.intensity = 2.4;

  memoryEl.classList.remove('hidden');
  const panelEls = Array.from(memoryEl.querySelectorAll('.memory-panel'));
  const canvases = Array.from(memoryEl.querySelectorAll('.panel-canvas'));
  const panelArrows = Array.from(memoryEl.querySelectorAll('.panel-arrow'));
  const panelGrips = Array.from(memoryEl.querySelectorAll('.panel-grip'));

  // 1. Render 3 real 3D WebGL cut-in panels (Lap 1, Lap 3, Lap 5) of the EXACT SAME corner!
  const prevCarVis = carGroup ? carGroup.visible : true;
  if (carGroup) carGroup.visible = false;
  smoke.group.visible = false;
  if (vfx) vfx.group.visible = false;

  const snaps = [snapLap1, snapLap3, snapLap5];
  const lapNums = [1, 3, 5];
  const panelMeta = [];
  const fullW = renderer.domElement.width;
  const fullH = renderer.domElement.height;

  const sectorPts = [];
  const steps = 46;
  const centerS = centerFrac * len;
  const spanS = 0.095 * len;
  for (let i = 0; i <= steps; i++) {
    sectorPts.push(spline.sampleAtS((centerFrac - 0.042) * len + (i / steps) * spanS));
  }

  let lap5LineGainPct = 0;
  for (let idx = 0; idx < 3; idx++) {
    const c = canvases[idx];
    const pw = c.width;
    const ph = c.height;
    gripMap.loadState(snaps[idx]);
    marbleVisuals.sync(gripMap, true);

    // Compute REAL grip % along the corner racing line from ONE canonical GripMap source
    const rawGainPct = gripMap.lineGainPct(centerS, spanS);
    const gripPct = idx === 0 ? Math.round(rawGainPct) : Math.max(1, Math.round(rawGainPct));
    if (idx === 2) lap5LineGainPct = gripPct;
    if (panelGrips[idx]) {
      panelGrips[idx].textContent = `+${gripPct}% GRIP`;
    }

    camera.aspect = pw / ph;
    camera.fov = cams.cutFov;
    camera.up.set(0, 1, 0);
    camera.position.copy(cams.cutPos);
    camera.lookAt(cams.cutLook);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    renderer.setScissorTest(true);
    renderer.setViewport(0, 0, pw, ph);
    renderer.setScissor(0, 0, pw, ph);
    renderer.clear();
    renderer.render(scene, camera);

    const pCtx = c.getContext('2d');
    pCtx.clearRect(0, 0, pw, ph);
    pCtx.drawImage(renderer.domElement, 0, fullH - ph, pw, ph, 0, 0, pw, ph);

    const camClone = camera.clone();
    camClone.updateMatrixWorld();

    // Draw crisp small SVG arrow pointing directly at the corner racing-line groove
    const arrowSvg = panelArrows[idx];
    if (arrowSvg) {
      const targetPt = projectPoint(
        camClone,
        cams.cSmp.x + cams.cSmp.rx * cams.cSmp.idealD,
        cams.cSmp.y + 0.06,
        cams.cSmp.z + cams.cSmp.rz * cams.cSmp.idealD,
        pw,
        ph,
      );
      if (targetPt) {
        const tx = Math.max(54, Math.min(pw - 54, targetPt.x));
        const ty = Math.max(54, Math.min(ph - 34, targetPt.y));
        const sx = tx - 44;
        const sy = Math.max(20, ty - 44);
        const col = idx === 0 ? '#DCE5F2' : (idx === 1 ? '#FFD866' : '#FFE07A');
        const dx = tx - sx;
        const dy = ty - sy;
        const dlen = Math.hypot(dx, dy) || 1;
        const ux = dx / dlen;
        const uy = dy / dlen;
        const tipX = tx - ux * 10;
        const tipY = ty - uy * 10;
        const head1X = tipX - ux * 14 - uy * 9;
        const head1Y = tipY - uy * 14 + ux * 9;
        const head2X = tipX - ux * 14 + uy * 9;
        const head2Y = tipY - uy * 14 - ux * 9;
        arrowSvg.innerHTML = [
          `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${tipX.toFixed(1)}" y2="${tipY.toFixed(1)}" stroke="#0A0D13" stroke-width="7.5" stroke-linecap="round"/>`,
          `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${tipX.toFixed(1)}" y2="${tipY.toFixed(1)}" stroke="${col}" stroke-width="4" stroke-linecap="round"/>`,
          `<polygon points="${tipX.toFixed(1)},${tipY.toFixed(1)} ${head1X.toFixed(1)},${head1Y.toFixed(1)} ${head2X.toFixed(1)},${head2Y.toFixed(1)}" fill="${col}" stroke="#0A0D13" stroke-width="2" stroke-linejoin="round"/>`,
          `<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="10" fill="none" stroke="#0A0D13" stroke-width="5"/>`,
          `<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="10" fill="none" stroke="${col}" stroke-width="2.8"/>`,
        ].join('');
      }
    }

    panelMeta.push({
      lap: lapNums[idx],
      gripPct,
      canvas: c,
      state: snaps[idx],
      meta: {
        pts: sectorPts,
        hw,
        mapX: (x, z, y = 0.04) => {
          const p = projectPoint(camClone, x, y, z, pw, ph);
          return p ? p.x : -999;
        },
        mapY: (x, z, y = 0.04) => {
          const p = projectPoint(camClone, x, y, z, pw, ph);
          return p ? p.y : -999;
        },
      },
    });
  }

  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, fullW, fullH);

  // 2. Restore Lap 5 rubber/marbles & stage the 5-car tandem DRIFT PACK (YOU AE86 leading, real slip angles, countersteer, smoke & rubber marks!)
  gripMap.loadState(snapLap5);
  const packCars = stageDriftPack(director, spline, gripMap, centerFrac);
  gripMap.syncTextures(true);
  marbleVisuals.sync(gripMap, true);
  if (carGroup) carGroup.visible = prevCarVis;
  smoke.group.visible = true;
  if (vfx) vfx.group.visible = false;

  for (let i = 0; i < director.cars.length; i++) ctx.syncCarVisual(i);

  // Emit lush white-grey rear-tyre drift smoke trailing cleanly from EVERY car in the 5-car drift train
  smoke.emitDriftPack(packCars);

  // Balanced lifted dusk-golden key light from camera-3/4 side: lights the white/black AE86 & pack clearly
  // while keeping normal charcoal-slate asphalt grey (NOT bleached) and rich dark rubber contrast.
  const heroSunAz = Math.atan2(cams.heroPos.x - cams.heroLook.x, cams.heroPos.z - cams.heroLook.z) + cams.outSign * 0.55;
  setSunAzimuth(skyCtx, heroSunAz, tod === 'night' ? 0.42 : 0.28);
  if (skyCtx.sun) skyCtx.sun.intensity = 3.25;
  if (skyCtx.hemi) skyCtx.hemi.intensity = 2.05;
  if (skyCtx.rim) {
    skyCtx.rim.color.setHex(0xb8d0e8);
    skyCtx.rim.intensity = 1.10;
  }

  // Pick clearly separated mid-frame callout targets directly from real Lap-5 gripMap values
  const heroW = window.innerWidth || 1280;
  const heroH = Math.round((window.innerHeight || 720) * 0.57);
  const heroCam = camera.clone();
  heroCam.aspect = heroW / heroH;
  heroCam.fov = cams.heroFov;
  heroCam.up.set(0, 1, 0);
  heroCam.position.copy(cams.heroPos);
  heroCam.lookAt(cams.heroLook);
  if (cams.rollDeg) heroCam.rotateZ((cams.rollDeg * Math.PI) / 180);
  heroCam.updateProjectionMatrix();
  heroCam.updateMatrixWorld();

  let maxRubber = 0;
  let maxMarbles = 0;
  let bestLineScore = -1e9;
  let bestMarScore = -1e9;
  let bestLinePos = null;
  let bestMarPos = null;

  for (let i = 2; i < sectorPts.length - 4; i++) {
    const p = sectorPts[i];
    const gLine = gripMap.sampleGripPure(p.s, p.idealD);
    if (gLine.rubber > maxRubber) maxRubber = gLine.rubber;
    const md = cams.outSign * hw * 0.72;
    const gMar = gripMap.sampleGripPure(p.s, md);
    if (gMar.marbles > maxMarbles) maxMarbles = gMar.marbles;

    // Rubber line target: smack on the dark glossy band curving past the lead AE86 (never crosses left pointer)
    const ld = p.idealD + cams.outSign * 0.45;
    const lx = p.x + p.rx * ld;
    const lz = p.z + p.rz * ld;
    const lp = projectPoint(heroCam, lx, p.y + 0.08, lz, heroW, heroH);
    if (lp && lp.x > heroW * 0.48 && lp.x < heroW * 0.80 && lp.y > 140 && lp.y < heroH - 65 && gLine.rubber > 0.35) {
      const sc = gLine.rubber * 2.2 - Math.abs(lp.x - heroW * 0.62) * 0.005 - Math.abs(lp.y - 210) * 0.004;
      if (sc > bestLineScore) {
        bestLineScore = sc;
        bestLinePos = { x: lx, y: p.y + 0.08, z: lz };
      }
    }

    // Off-line marbles target: visible bright grey grit band on the outer-left side of the track (never crosses right pointer)
    const mx = p.x + p.rx * md;
    const mz = p.z + p.rz * md;
    const mp = projectPoint(heroCam, mx, p.y + 0.08, mz, heroW, heroH);
    if (mp && mp.x > heroW * 0.10 && mp.x < heroW * 0.42 && mp.y > 145 && mp.y < heroH - 95 && gMar.marbles > 0.15) {
      const sc = gMar.marbles * 2.4 - Math.abs(mp.x - heroW * 0.24) * 0.005 - Math.abs(mp.y - 215) * 0.004;
      if (sc > bestMarScore) {
        bestMarScore = sc;
        bestMarPos = { x: mx, y: p.y + 0.08, z: mz };
      }
    }
  }
  if (!bestLinePos) bestLinePos = { x: cams.cSmp.x + cams.cSmp.rx * cams.cSmp.idealD, y: cams.cSmp.y + 0.1, z: cams.cSmp.z + cams.cSmp.rz * cams.cSmp.idealD };
  if (!bestMarPos) {
    const mpSmp = spline.sampleAtS((centerFrac - 0.015) * len);
    bestMarPos = { x: mpSmp.x + mpSmp.rx * cams.outSign * hw * 0.72, y: mpSmp.y + 0.1, z: mpSmp.z + mpSmp.rz * cams.outSign * hw * 0.72 };
  }

  // Reuse the EXACT same Lap-5 GripMap line gain % as the Lap 5 panel badge and cover headline
  const lineGainPct = lap5LineGainPct;
  const marDropPct = Math.min(-18, -Math.round(maxMarbles * MARBLE_MAX_PENALTY * 100));
  const calloutEl = document.getElementById('memory-callout');
  const lineCalloutEl = document.getElementById('memory-line-callout');
  if (calloutEl) calloutEl.textContent = `OVERTAKE HERE: ${marDropPct}% GRIP`;
  if (lineCalloutEl) lineCalloutEl.textContent = `+${lineGainPct}% GRIP LINE`;

  const heroCamState = {
    memcam: cams.camKey,
    pos: cams.heroPos,
    look: cams.heroLook,
    fov: cams.heroFov,
    rollDeg: cams.rollDeg,
    heroH,
    exposure: 1.28,
    drawPointers: (activeCam) => {
      const svg = document.getElementById('memory-pointers');
      const marPt = projectPoint(activeCam, bestMarPos.x, bestMarPos.y, bestMarPos.z, heroW, heroH);
      const linePt = projectPoint(activeCam, bestLinePos.x, bestLinePos.y, bestLinePos.z, heroW, heroH);
      const mBox = calloutEl ? calloutEl.getBoundingClientRect() : { left: 18, top: 16, width: 380, height: 64 };
      const lBox = lineCalloutEl ? lineCalloutEl.getBoundingClientRect() : { left: 900, top: 16, width: 320, height: 64 };
      drawHeroPointers(svg, marPt, linePt, mBox, lBox);
    },
  };

  return {
    shotName: 'memory',
    query,
    heroCamState,
    gripHeadlinePct: lap5LineGainPct,
    memoryMeta: { panels: panelMeta, lap5LineGainPct },
  };
}
