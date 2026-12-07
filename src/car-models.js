// Assembles cached low-draw-call 3D cars from per-car lofted builders and re-exports TyreSmokeSystem.
import * as THREE from 'three';
import { mergeColoredParts, WHEEL_GEOS, WHEEL_MAT } from './car-wheels.js';
import { buildAe86Parts } from './car-ae86.js';
import { buildValkyrieParts } from './car-valkyrie.js';
import { buildDartParts } from './car-dart.js';
import { buildMantaParts } from './car-manta.js';
import { buildKodiakParts } from './car-kodiak.js';
import { buildBisonParts } from './car-bison.js';
import { buildCarFx, stepCarExhaust, updateCarFx } from './car-fx.js';
export { TyreSmokeSystem } from './smoke-system.js';

function makeShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  // Soft elliptical contact AO shadow + 4 darker tyre contact patches fading cleanly to 0 before quad edges
  ctx.save();
  ctx.translate(64, 128);
  ctx.scale(1, 2);
  const g = ctx.createRadialGradient(0, 0, 8, 0, 0, 56);
  g.addColorStop(0.0, 'rgba(0, 0, 0, 0.86)');
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0.54)');
  g.addColorStop(0.84, 'rgba(0, 0, 0, 0.14)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(-64, -64, 128, 128);
  ctx.restore();
  for (const [wx, wy] of [[24, 66], [104, 66], [24, 190], [104, 190]]) {
    const wg = ctx.createRadialGradient(wx, wy, 3, wx, wy, 22);
    wg.addColorStop(0.0, 'rgba(0, 0, 0, 0.90)');
    wg.addColorStop(0.55, 'rgba(0, 0, 0, 0.42)');
    wg.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = wg;
    ctx.fillRect(wx - 24, wy - 24, 48, 48);
  }
  return new THREE.CanvasTexture(c);
}

const shadowGeo = new THREE.PlaneGeometry(2.34, 4.70);
shadowGeo.rotateX(-Math.PI / 2);
const shadowMat = new THREE.MeshBasicMaterial({
  map: makeShadowTexture(),
  transparent: true,
  depthWrite: false,
});

const isPhotoMode = typeof window !== 'undefined' && Boolean(new URLSearchParams(window.location.search).get('shot'));

const bodySharedMat = isPhotoMode
  ? new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.28,
      metalness: 0.05,
      clearcoat: 0.82,
      clearcoatRoughness: 0.11,
      envMapIntensity: 0.98,
    })
  : new THREE.MeshPhongMaterial({
      vertexColors: true,
      shininess: 118,
      specular: new THREE.Color(0xdce8f8),
    });

const trimSharedMat = isPhotoMode
  ? new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.74,
      metalness: 0.02,
      envMapIntensity: 0.30,
    })
  : new THREE.MeshLambertMaterial({
      vertexColors: true,
    });

// Glossy blue-grey tinted automotive glass: clearcoat PMREM in photo mode, fast vertex-gradient Phong in live race
const glassSharedMat = isPhotoMode
  ? new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      color: 0xffffff,
      roughness: 0.05,
      metalness: 0.42,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.72,
    })
  : new THREE.MeshPhongMaterial({
      vertexColors: true,
      color: 0xffffff,
      shininess: 185,
      specular: new THREE.Color(0xd8f0ff),
    });

const glowSharedMat = new THREE.MeshBasicMaterial({ vertexColors: true });

let _currentPmremEnv = null;
let _currentSimpleEnv = null;

export function getCarEnvMap() {
  return _currentPmremEnv;
}

export function setCarEnvMap(envTex, simpleTex = null) {
  _currentPmremEnv = envTex || null;
  if (simpleTex) _currentSimpleEnv = simpleTex;
  if (isPhotoMode) {
    bodySharedMat.envMap = _currentPmremEnv;
    trimSharedMat.envMap = _currentPmremEnv;
    glassSharedMat.envMap = _currentPmremEnv;
    bodySharedMat.needsUpdate = true;
    trimSharedMat.needsUpdate = true;
    glassSharedMat.needsUpdate = true;
  }
}

// Bake a smooth sky-reflection vertical gradient + slight blue-grey tint into every car's glass geometry
// so glass never reads flat black even in shadow or fast live-race Phong shading.
function bakeGlassGradient(geo) {
  if (!geo || !geo.attributes?.position || !geo.attributes?.color) return geo;
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const col = geo.attributes.color;
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const span = Math.max(0.08, maxY - minY);
  const cLow = new THREE.Color(0x162434);  // dark tinted lower glass with cool horizon hint
  const cMid = new THREE.Color(0x111d2b);  // sleek smoked blue-grey glass core (glossy, never flat black)
  const cTop = new THREE.Color(0x314e6e);  // upper sky-reflection gradient
  const cTmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, (pos.getY(i) - minY) / span));
    const ny = norm ? Math.max(0, norm.getY(i)) : 0.35;
    if (t < 0.40) {
      cTmp.copy(cLow).lerp(cMid, t / 0.40);
    } else {
      cTmp.copy(cMid).lerp(cTop, Math.pow((t - 0.40) / 0.60, 0.92));
    }
    // Subtle upward-facing sky glint boost on raked windscreens & rear hatches
    const skyLift = Math.max(0, ny - 0.30) * 0.14;
    col.setXYZ(
      i,
      Math.min(1, cTmp.r + skyLift * 0.65),
      Math.min(1, cTmp.g + skyLift * 0.82),
      Math.min(1, cTmp.b + skyLift * 1.05),
    );
  }
  col.needsUpdate = true;
  return geo;
}

const _geoCache = new Map();

function getCachedCarGeos(spec, coverLights) {
  const key = `${spec.id}:${coverLights ? 1 : 0}`;
  if (_geoCache.has(key)) return _geoCache.get(key);

  let built;
  if (spec.shape === 'ae86') built = buildAe86Parts(spec, coverLights);
  else if (spec.shape === 'formula') built = buildDartParts(spec);
  else if (spec.shape === 'proto') built = buildMantaParts(spec);
  else if (spec.shape === 'muscle') built = buildKodiakParts(spec);
  else if (spec.shape === 'rally') built = buildBisonParts(spec);
  else built = buildValkyrieParts(spec);

  const cached = {
    bodyGeo: mergeColoredParts(built.parts),
    trimGeo: built.trimParts && built.trimParts.length ? mergeColoredParts(built.trimParts) : null,
    brakeGeo: built.brakeParts && built.brakeParts.length ? mergeColoredParts(built.brakeParts) : null,
    glowGeo: built.glowParts && built.glowParts.length ? mergeColoredParts(built.glowParts) : null,
    glassGeo: built.glassParts && built.glassParts.length ? bakeGlassGradient(mergeColoredParts(built.glassParts)) : null,
    meta: built,
  };
  _geoCache.set(key, cached);
  return cached;
}

export function buildCarMesh(spec, isPlayer = false) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.set(0, 0.016, 0);
  shadow.userData.isShadow = true;
  root.add(shadow);

  const coverLights = spec.shape === 'ae86' && isPlayer;
  const cached = getCachedCarGeos(spec, coverLights);

  body.add(new THREE.Mesh(cached.bodyGeo, bodySharedMat));
  if (cached.trimGeo) {
    body.add(new THREE.Mesh(cached.trimGeo, trimSharedMat));
  }
  if (cached.glassGeo) {
    body.add(new THREE.Mesh(cached.glassGeo, glassSharedMat));
  }
  if (cached.glowGeo) {
    body.add(new THREE.Mesh(cached.glowGeo, glowSharedMat));
  }

  let brakeMat = null;
  if (cached.brakeGeo) {
    brakeMat = new THREE.MeshBasicMaterial({ color: 0xff2b22 });
    body.add(new THREE.Mesh(cached.brakeGeo, brakeMat));
  }

  // Fleet-wide shared mirrored lamps, beams, brake lights, mirrors, centered plates & exhaust flames
  const fx = buildCarFx(spec);
  body.add(fx.group);
  root.userData.carFx = fx;

  const m = cached.meta;
  const frontPair = m.wheelStyle === 'ae86' || m.wheelStyle === 'steel'
    ? WHEEL_GEOS.ae86Front
    : (m.wheelStyle === 'formula' ? WHEEL_GEOS.formulaFront : (m.wheelStyle === 'rally' ? WHEEL_GEOS.rallyFront : WHEEL_GEOS.sportFront));
  const rearPair = m.wheelStyle === 'ae86' || m.wheelStyle === 'steel'
    ? WHEEL_GEOS.ae86Rear
    : (m.wheelStyle === 'formula' ? WHEEL_GEOS.formulaRear : (m.wheelStyle === 'rally' ? WHEEL_GEOS.rallyRear : WHEEL_GEOS.sportRear));

  const wheelCoords = [
    [-m.wheelXFront, m.wheelYFront, m.wheelZFront, frontPair.right],
    [m.wheelXFront, m.wheelYFront, m.wheelZFront, frontPair.left],
    [-m.wheelXRear, m.wheelYRear, m.wheelZRear, rearPair.right],
    [m.wheelXRear, m.wheelYRear, m.wheelZRear, rearPair.left],
  ];
  const wheels = [];
  for (let i = 0; i < 4; i++) {
    const [wx, wy, wz, wGeo] = wheelCoords[i];
    const w = new THREE.Mesh(wGeo, WHEEL_MAT);
    w.position.set(wx, wy, wz);
    root.add(w);
    wheels.push(w);
  }

  return { root, body, wheels, brakeMat, shadow, fx };
}

const _syncExIn = { speedKmh: 0, throttle: 0, rpmNorm: 0 };
const _syncFxState = { lightsOn: true, braking: false, flameIntensity: 0 };

export function syncCarMesh(visual, car, dt = 1 / 60) {
  visual.root.position.set(car.x, car.y, car.z);
  visual.root.rotation.y = car.heading;
  visual.body.position.y = car.bodySquat || 0;
  visual.body.rotation.z = car.bodyRoll;
  visual.body.rotation.x = car.bodyPitch;
  const braking = car.brake > 0.12;
  if (visual.brakeMat) {
    visual.brakeMat.color.setHex(braking ? 0xff523e : 0xd61c16);
  }
  if (visual.fx) {
    const speedKmh = (car.speed || 0) * 3.6;
    const throttle = car.throttle || 0;
    const speedRatio = Math.max(0, Math.min(1.15, (car.speed || 0) / Math.max(25, car.spec?.topSpeed || 55)));
    const gearPhase = (speedRatio * 5.2) % 1;
    const rpmNorm = speedRatio < 0.05 ? 0.2 : Math.min(1.0, 0.45 + gearPhase * 0.55 + speedRatio * 0.25);
    _syncExIn.speedKmh = speedKmh;
    _syncExIn.throttle = throttle;
    _syncExIn.rpmNorm = rpmNorm;
    const ex = stepCarExhaust(visual.fx, _syncExIn, dt);
    _syncFxState.lightsOn = true;
    _syncFxState.braking = braking;
    _syncFxState.flameIntensity = ex.intensity;
    updateCarFx(visual.fx, _syncFxState);
  }
  for (let i = 0; i < 4; i++) {
    const w = visual.wheels[i];
    w.rotation.x = car.wheelSpin;
    if (i < 2) w.rotation.y = -car.steerAngle * 0.58;
  }
}

export function updateCarLiveLod(visual, distSq) {
  if (!visual) return;
  const near = distSq < 46 * 46;
  const mid = distSq < 95 * 95;
  if (visual.shadow) visual.shadow.visible = mid;
  const fx = visual.fx;
  if (fx) {
    if (fx.plateMesh) fx.plateMesh.visible = near;
    if (fx.beamMesh) fx.beamMesh.visible = near && fx.lightsOn;
    if (fx.brakeGlowMesh) fx.brakeGlowMesh.visible = near && fx.brakeGlowMat.opacity > 0.02;
  }
}
