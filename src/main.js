// RUBBERLINE entry orchestrator: wires Three.js golden-hour scene, living-grip race sim, HUD, audio, and shot modes.
import * as THREE from 'three';
import { FIXED_DT } from './config.js';
import { CIRCUITS } from './circuits/index.js';
import { TrackSpline } from './track-spline.js';
import { GripMap } from './grip-map.js';
import { MarbleVisuals } from './marbles.js';
import { buildTrackMesh } from './track-mesh.js';
import { applySkyTint, buildGoldenHourSky, CIRCUIT_TOD, setSunAzimuth } from './sky.js';
import { getEnvMapForTod, getSimpleEnvMapForTod } from './env-map.js';
import { buildScenery } from './scenery.js';
import { buildLandmarks } from './landmarks.js';
import { buildCarMesh, setCarEnvMap, syncCarMesh, TyreSmokeSystem, updateCarLiveLod } from './car-models.js';
import { RaceVfxSystem } from './vfx.js';
import { ChaseCamera } from './camera-chase.js';
import { PHASE_FINISHED, RaceDirector } from './race-director.js';
import { StartLightsHud } from './start-lights.js';
import { HudBanner } from './hud-banner.js';
import { TimingTower } from './timing-tower.js';
import { HudSpeedo } from './hud-speedo.js';
import { Minimap } from './minimap.js';
import { AudioEngine } from './audio-engine.js';
import { AtlasScreen } from './atlas-screen.js';
import { ResultsBoard } from './results-board.js';
import { ACTION_CONFIRM, ACTION_MENU, ACTION_RESTART, createInput, isTouchDevice } from './input.js';
import { runShotMode } from './shots.js';
import { runGarageShot } from './garage-shot.js';
import { publishBoostMetrics } from './boost-metrics.js';
import { PostFxStack } from './post-fx.js';

function resolveTrackParam(raw) {
  if (!raw) return 0;
  const byId = CIRCUITS.findIndex((c) => c.id === raw);
  if (byId >= 0) return byId;
  const n = Number(raw);
  if (Number.isFinite(n)) return Math.max(0, Math.min(CIRCUITS.length - 1, Math.floor(n)));
  return 0;
}

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
const seedParam = Number(params.get('seed') || 1) || 1;
const trackParam = resolveTrackParam(params.get('track'));
const todParam = params.get('tod') || '';
const camParam = params.get('cam') || '';
const carParam = params.get('car') || 'ae86';
const viewParam = params.get('view') || 'front34';
const lightsParam = params.get('lights') || 'on';
const brakeParam = params.get('brake') === '1' || params.get('brake') === 'true';
const poseParam = params.get('pose') || '';
const targetParam = params.get('target') || 'grandstand';
const memcamParam = (params.get('memcam') || '').toLowerCase();
const tParamRaw = params.get('t');
const tParam = tParamRaw !== null && tParamRaw !== '' && Number.isFinite(Number(tParamRaw)) ? Number(tParamRaw) : null;
const autoRaceParam = params.get('autorace') === '1';

const canvas = document.getElementById('game');
const hudEl = document.getElementById('hud');
const memoryEl = document.getElementById('memory-screen');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: Boolean(shotParam),
  powerPreference: 'high-performance',
  preserveDrawingBuffer: Boolean(shotParam),
});
renderer.shadowMap.enabled = false;
const isCoarsePointer = (() => { try { return window.matchMedia('(pointer: coarse)').matches; } catch (_) { return false; } })();
renderer.setPixelRatio(shotParam ? 1 : Math.min(window.devicePixelRatio || 1, isCoarsePointer ? 1.25 : 1.5));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.16;

const liveMode = !shotParam;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.3, 1400);
const skyCtx = buildGoldenHourSky(scene, liveMode);

const chaseCam = new ChaseCamera(camera);
const hudBanner = new HudBanner();
const timingTower = new TimingTower();
const hudSpeedo = new HudSpeedo();
const minimap = new Minimap();
const startLights = new StartLightsHud();
const audio = new AudioEngine();
const input = createInput();
const touchDevice = isTouchDevice();

let circuitGroup = null;
let carGroup = null;
let spline = null;
let gripMap = null;
let marbleVisuals = null;
let director = null;
let carVisuals = [];
let landmarkAnchors = [];
let cullSectors = [];
const smoke = new TyreSmokeSystem();
scene.add(smoke.group);
const vfx = new RaceVfxSystem();
scene.add(vfx.group);

let mode = 'atlas'; // 'atlas' | 'race' | 'finish' | 'shot'
let finishPostFx = null;
let activeTrackIdx = 0;
let activeCarIdx = 0;
let textureSyncTimer = 0;
let frameCounter = 0;
let activeShotInfo = null;

function loadCircuit(trackIdx, carIdx) {
  activeTrackIdx = trackIdx % CIRCUITS.length;
  activeCarIdx = carIdx;

  if (circuitGroup) scene.remove(circuitGroup);
  if (carGroup) scene.remove(carGroup);

  const def = CIRCUITS[activeTrackIdx];
  const activeTod = todParam || CIRCUIT_TOD[def.id] || 'golden';
  applySkyTint(skyCtx, scene, def.skyTint, activeTod);
  setCarEnvMap(shotParam ? getEnvMapForTod(renderer, activeTod) : null, getSimpleEnvMapForTod(activeTod));
  smoke.setSunTint(skyCtx.sun ? skyCtx.sun.color.getHex() : 0xffe6b8);
  spline = new TrackSpline(def, 512);
  gripMap = new GripMap(spline, seedParam + activeTrackIdx * 31, liveMode);
  marbleVisuals = new MarbleVisuals(spline, seedParam + activeTrackIdx * 31, liveMode);

  circuitGroup = new THREE.Group();
  circuitGroup.add(buildTrackMesh(spline, gripMap, activeTod, liveMode));
  const lm = buildLandmarks(spline, liveMode);
  landmarkAnchors = lm.anchors;
  const sceneryGroup = buildScenery(spline, landmarkAnchors, liveMode);
  circuitGroup.add(sceneryGroup);
  circuitGroup.add(lm.group);
  circuitGroup.add(marbleVisuals.mesh);
  scene.add(circuitGroup);
  chaseCam.setCollisionContext(spline, [...(lm.wallBoxes || []), ...(sceneryGroup.userData?.wallBoxes || [])]);
  cullSectors = [];
  if (liveMode) {
    circuitGroup.traverse((obj) => {
      if (obj.isMesh && obj.userData && obj.userData.cullSector && obj.geometry?.boundingSphere) {
        cullSectors.push(obj);
      }
    });
  }

  director = new RaceDirector(spline, gripMap, activeCarIdx);
  carGroup = new THREE.Group();
  carVisuals = director.cars.map((car) => {
    const v = buildCarMesh(car.spec, car.isPlayer);
    syncCarMesh(v, car);
    carGroup.add(v.root);
    return v;
  });
  scene.add(carGroup);

  smoke.reset();
  vfx.reset();
  chaseCam.reset();
  minimap.setSpline(spline);
}

function syncCarVisual(i, dt = FIXED_DT) {
  syncCarMesh(carVisuals[i], director.cars[i], dt);
}

function startRace(trackIdx = activeTrackIdx, carIdx = activeCarIdx) {
  audio.unlock();
  loadCircuit(trackIdx, carIdx);
  if (director) director.useStrictCollisions = true;
  mode = 'race';
  atlasScreen.show(false);
  resultsBoard.show(false);
  memoryEl.classList.add('hidden');
  const cc = document.getElementById('cover-callouts');
  if (cc) cc.classList.add('hidden');
  hudEl.classList.remove('hidden');
  chaseCam.updateChase(director.playerCar, FIXED_DT, true);
}

function openAtlas() {
  mode = 'atlas';
  hudEl.classList.add('hidden');
  resultsBoard.show(false);
  memoryEl.classList.add('hidden');
  atlasScreen.renderCarPreviews(renderer);
  atlasScreen.show(true);
  chaseCam.setAtlasBackdropView(spline);
  audio.update(null, false);
}

const atlasScreen = new AtlasScreen(
  (tIdx, cIdx) => startRace(tIdx, cIdx),
  (tIdx, cIdx) => {
    if (tIdx !== activeTrackIdx) {
      loadCircuit(tIdx, cIdx);
      chaseCam.setAtlasBackdropView(spline);
    } else {
      activeCarIdx = cIdx;
    }
  },
);

const resultsBoard = new ResultsBoard(
  () => startRace(activeTrackIdx, activeCarIdx),
  () => openAtlas(),
);

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
});

function renderFrame() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (shotParam === 'memory' && activeShotInfo && activeShotInfo.heroCamState) {
    const hs = activeShotInfo.heroCamState;
    const hh = hs.heroH || Math.round(h * 0.59);
    const prevExp = renderer.toneMappingExposure;
    if (hs.exposure) renderer.toneMappingExposure = hs.exposure;
    renderer.setScissorTest(true);
    renderer.setViewport(0, h - hh, w, hh);
    renderer.setScissor(0, h - hh, w, hh);
    camera.clearViewOffset();
    camera.aspect = w / hh;
    camera.fov = hs.fov;
    camera.up.set(0, 1, 0);
    camera.position.copy(hs.pos);
    camera.lookAt(hs.look);
    if (hs.rollDeg) {
      camera.rotateZ((hs.rollDeg * Math.PI) / 180);
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    smoke.orientToCamera(camera.quaternion);
    vfx.syncMeshes(camera.quaternion);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.toneMappingExposure = prevExp;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, w, h);
    if (hs.drawPointers) hs.drawPointers(camera);
    return;
  }
  const showPhotoCam = (mode === 'finish' || shotParam === 'finish') && resultsBoard.photoFrameEl && !resultsBoard.el.classList.contains('hidden');
  if (showPhotoCam) {
    const r = resultsBoard.photoFrameEl.getBoundingClientRect();
    if (r.width > 10 && r.height > 10) {
      const vy = h - r.top - r.height;
      const prevExp = renderer.toneMappingExposure;
      if (activeShotInfo?.exposure) renderer.toneMappingExposure = activeShotInfo.exposure;
      chaseCam.setPhotoFinishView(spline, director.standings[0], director.standings[1], r.width / r.height, camParam || 'chase');
      smoke.orientToCamera(camera.quaternion);
      vfx.update(0, camera.quaternion);

      if (shotParam === 'finish' && activeShotInfo?.finishPanCars?.length) {
        const vw = Math.max(16, Math.round(r.width));
        const vh = Math.max(16, Math.round(r.height));
        if (!finishPostFx) finishPostFx = new PostFxStack(renderer, vw, vh);
        else finishPostFx.resize(vw, vh);

        // Single crisp post-FX pass keeps the cheering grandstand crowd, checkered line, and confetti sharp (no pan smear)
        finishPostFx.render(
          scene,
          camera,
          {
            dof: false,
            bloomStrength: 0.18,
            bloomThreshold: 0.92,
            exposure: 1.08,
            vignette: 0.22,
            chroma: 0.0005,
            grain: 0.012,
            flash: 0.05,
            viewport: { x: Math.round(r.left), y: Math.round(vy), w: vw, h: vh },
          },
        );
      } else {
        renderer.setScissorTest(true);
        renderer.setViewport(r.left, vy, r.width, r.height);
        renderer.setScissor(r.left, vy, r.width, r.height);
        renderer.clear();
        renderer.render(scene, camera);
      }

      renderer.toneMappingExposure = prevExp;
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, w, h);
    }
    return;
  }

  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  smoke.orientToCamera(camera.quaternion);
  vfx.update(0, camera.quaternion);
  renderer.render(scene, camera);
  if (shotParam === 'cover' && activeShotInfo?.coverCallouts?.draw) {
    activeShotInfo.coverCallouts.draw(camera);
  }
}

// Boot
if (shotParam === 'garage') {
  mode = 'shot';
  hudEl.classList.add('hidden');
  memoryEl.classList.add('hidden');
  atlasScreen.show(false);
  resultsBoard.show(false);
  runGarageShot(renderer, carParam, viewParam, { lights: lightsParam, brake: brakeParam, pose: poseParam });
} else {
  loadCircuit(trackParam, 0);
}

if (shotParam && shotParam !== 'garage') {
  mode = 'shot';
  const shotQuery = {
    shot: shotParam,
    seed: seedParam,
    track: CIRCUITS[activeTrackIdx].id,
    t: tParam,
    cam: camParam || 'chase',
    tod: todParam || CIRCUIT_TOD[CIRCUITS[activeTrackIdx].id] || 'golden',
    target: targetParam,
    memcam: memcamParam,
  };
  const shotInfo = runShotMode(shotParam, seedParam, {
    renderer, scene, camera, skyCtx, setSunAzimuth, applySkyTint,
    spline, gripMap, marbleVisuals, director, carGroup, carVisuals, smoke, vfx,
    chaseCam, hudBanner, timingTower, hudSpeedo, minimap, startLights,
    atlasScreen, resultsBoard, hudEl, memoryEl, syncCarVisual, landmarkAnchors,
  }, shotQuery);
  activeShotInfo = shotInfo;
  renderFrame();
  // Wait one animation frame for DOM layout & fonts to settle, then render & publish measured __BOOST
  requestAnimationFrame(() => {
    renderFrame();
    publishBoostMetrics(shotInfo, {
      renderer, camera, spline, director, carVisuals, hudBanner, smoke, vfx, landmarkAnchors, shotQuery,
    });
  });
} else if (shotParam !== 'garage') {
  if (autoRaceParam) {
    startRace(trackParam, 0);
  } else {
    openAtlas();
  }

  // Expose lightweight read-only runtime telemetry hook for automated headless race verification
  window.__RUBBERLINE_STATE = () => ({
    mode,
    trackId: CIRCUITS[activeTrackIdx].id,
    phase: director ? director.phase : null,
    raceTime: director ? Number(director.raceTime.toFixed(2)) : 0,
    carCount: director ? director.cars.length : 0,
    positions: director ? director.standings.map((c) => c.driver.code) : [],
    playerLap: director ? director.playerCar.lap : 1,
    playerGripPct: director ? Number(director.playerCar.pureGripPct.toFixed(2)) : 0,
    meanLineRubber: gripMap ? Number(gripMap.meanLineRubber().toFixed(4)) : 0,
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    collisions: director ? {
      contacts: director.collisionStats.contacts,
      maxOverlapM: Number(director.collisionStats.maxOverlapM.toFixed(4)),
    } : { contacts: 0, maxOverlapM: 0 },
  });

  // Expose read-only __BOOST.collisions in live/autorace mode with zero per-frame allocations
  Object.defineProperty(window, '__BOOST', {
    configurable: true,
    enumerable: true,
    get: () => Object.freeze({
      ready: true,
      mode,
      collisions: Object.freeze({
        contacts: director ? director.collisionStats.contacts : 0,
        maxOverlapM: director ? Number(director.collisionStats.maxOverlapM.toFixed(4)) : 0,
      }),
    }),
  });

  let lastTime = performance.now();
  let accum = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.10, (now - lastTime) / 1000);
    lastTime = now;

    input.setTouchVisible(touchDevice && mode === 'race');
    const actions = input.takeActions();
    if (mode === 'atlas' && (actions & ACTION_CONFIRM)) {
      startRace(atlasScreen.selectedTrack, atlasScreen.selectedCar);
    } else if (mode === 'race') {
      if (actions & ACTION_RESTART) startRace(activeTrackIdx, activeCarIdx);
      else if (actions & ACTION_MENU) openAtlas();
    } else if (mode === 'finish') {
      if (actions & (ACTION_RESTART | ACTION_CONFIRM)) startRace(activeTrackIdx, activeCarIdx);
      else if (actions & ACTION_MENU) openAtlas();
    }

    if (mode === 'race') {
      accum += dt;
      const ctrl = input.controls();
      while (accum >= FIXED_DT) {
        director.step(FIXED_DT, ctrl, autoRaceParam);
        const contacts = director._contactEvents;
        if (contacts && contacts.length > 0) {
          for (let ci = 0; ci < contacts.length; ci++) {
            const ev = contacts[ci];
            vfx.emitContactSparks(ev.x, ev.y, ev.z, ev.vx, ev.vz, 6);
          }
        }
        const px = director.playerCar.x;
        const pz = director.playerCar.z;
        for (let c = 0; c < director.cars.length; c++) {
          const car = director.cars[c];
          const dx = car.x - px;
          const dz = car.z - pz;
          if (car === director.playerCar || (dx * dx + dz * dz) < 36 * 36) {
            smoke.emitForCar(car, FIXED_DT, false, false);
            vfx.emitSparks(car, FIXED_DT, false);
          }
        }
        smoke.stepPhysics(FIXED_DT);
        vfx.stepPhysics(FIXED_DT);
        accum -= FIXED_DT;
      }

      textureSyncTimer += dt;
      if (textureSyncTimer >= 0.65) {
        textureSyncTimer = 0;
        gripMap.syncTextures(false);
        marbleVisuals.sync(gripMap, false);
      }

      chaseCam.updateChase(director.playerCar, dt, false);
      const camX = camera.position.x;
      const camZ = camera.position.z;
      for (let i = 0; i < director.cars.length; i++) {
        syncCarVisual(i, dt);
        const car = director.cars[i];
        const dx = car.x - camX;
        const dz = car.z - camZ;
        updateCarLiveLod(carVisuals[i], dx * dx + dz * dz);
      }
      for (let i = 0; i < cullSectors.length; i++) {
        const sMesh = cullSectors[i];
        const bs = sMesh.geometry.boundingSphere;
        const dx = bs.center.x - camX;
        const dz = bs.center.z - camZ;
        const lim = bs.radius + 250;
        sMesh.visible = (dx * dx + dz * dz) <= lim * lim;
      }

      frameCounter++;
      startLights.update(director);
      hudBanner.update(director.playerCar);
      timingTower.update(director.standings);
      hudSpeedo.update(director.playerCar);
      if ((frameCounter % 3) === 0) minimap.update(director.cars);
      audio.update(director.playerCar, true);

      if (director.phase === PHASE_FINISHED) {
        mode = 'finish';
        gripMap.syncTextures(true);
        marbleVisuals.sync(gripMap, true);
        vfx.burstFinishCelebration(spline, seedParam);
        vfx.update(FIXED_DT, camera.quaternion);
        hudEl.classList.add('hidden');
        resultsBoard.show(true, director, false);
        audio.update(null, false);
      }
    }

    renderFrame();
  }
  requestAnimationFrame(frame);
}
