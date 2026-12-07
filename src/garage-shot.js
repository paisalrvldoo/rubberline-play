// Studio garage turnaround mode (?shot=garage&car=<id>&view=<front34|front|side|rear|rear34>&lights=on&brake=1)
// Renders a single car on a dark reflective studio floor with key + rim + PMREM env reflections.
import * as THREE from 'three';
import { CAR_SPECS } from './config.js';
import { buildCarMesh, setCarEnvMap } from './car-models.js';
import { collectFleetMetrics, getExhaustTelemetry, measureCarSymmetry, stepCarExhaust, updateCarFx } from './car-fx.js';
import { getEnvMapForTod, getSimpleEnvMapForTod } from './env-map.js';

function countCarTriangles(root) {
  let tris = 0;
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || obj.userData?.isShadow || obj.userData?.isFxGlow) return;
    const g = obj.geometry;
    tris += g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0);
  });
  return Math.round(tris);
}

function makeStudioFloorTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(256, 256, 18, 256, 256, 250);
  g.addColorStop(0.0, '#2a3240');
  g.addColorStop(0.38, '#1b202b');
  g.addColorStop(0.72, '#10141c');
  g.addColorStop(1.0, '#090c12');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle studio turntable ring & crosshairs for scale reference
  ctx.strokeStyle = 'rgba(130, 160, 200, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(256, 256, 145, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(256, 256, 200, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function projectCarSpan(root, camera) {
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || obj.userData?.isShadow || obj.userData?.isFxGlow) return;
    const pos = obj.geometry.attributes.position;
    if (!pos) return;
    const mw = obj.matrixWorld;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mw).project(camera);
      if (v.x < minX) minX = v.x;
      if (v.x > maxX) maxX = v.x;
      if (v.y < minY) minY = v.y;
      if (v.y > maxY) maxY = v.y;
    }
  });
  return {
    widthFrac: Number.isFinite(minX) ? (maxX - minX) * 0.5 : 0.7,
    heightFrac: Number.isFinite(minY) ? (maxY - minY) * 0.5 : 0.3,
    centerX: Number.isFinite(minX) ? (minX + maxX) * 0.5 : 0,
    centerY: Number.isFinite(minY) ? (minY + maxY) * 0.5 : 0,
  };
}

export function runGarageShot(renderer, carId = 'ae86', view = 'front34', opts = {}) {
  const spec = CAR_SPECS.find((c) => c.id === carId) || CAR_SPECS[0];
  const validViews = ['front34', 'front', 'side', 'rear', 'rear34'];
  const viewKey = validViews.includes(view) ? view : 'front34';
  const lightsOn = opts.lights !== 'off';
  const brakeOn = Boolean(opts.brake);
  const pose = opts.pose || '';

  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x0b0f17);
  studio.fog = new THREE.Fog(0x0b0f17, 18, 42);
  const studioEnv = getEnvMapForTod(renderer, 'showroom');
  studio.environment = studioEnv;
  setCarEnvMap(studioEnv, getSimpleEnvMapForTod('showroom'));

  // Studio cyclorama backdrop & dark satin studio floor (no blown-out floor glare)
  const floorGeo = new THREE.CircleGeometry(24, 48);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    map: makeStudioFloorTexture(),
    roughness: 0.78,
    metalness: 0.06,
    envMapIntensity: 0.35,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  studio.add(floor);

  // Soft automotive studio lighting: warm key + cool rim + gentle fill
  const key = new THREE.DirectionalLight(0xfff2e0, 2.35);
  key.position.set(7.0, 9.5, 6.5);
  studio.add(key);

  const rim = new THREE.DirectionalLight(0x74c6ff, 1.95);
  rim.position.set(-7.5, 5.5, -7.0);
  studio.add(rim);

  const fill = new THREE.DirectionalLight(0xdbe7ff, 0.75);
  fill.position.set(-5.0, 4.0, 8.0);
  studio.add(fill);

  const hemi = new THREE.HemisphereLight(0xd0e2ff, 0x161a24, 0.95);
  studio.add(hemi);

  // Build car at origin (slight wheel turn on front34 for stance; straight wheels on front/rear/side)
  const vis = buildCarMesh(spec, spec.id === 'ae86');
  vis.root.position.set(0, 0, 0);
  if (vis.fx) {
    const isLaunch = pose === 'launch';
    const ex = stepCarExhaust(vis.fx, {
      speedKmh: isLaunch ? 12 : 0,
      throttle: isLaunch ? 1.0 : 0,
      rpmNorm: isLaunch ? 0.78 : 0.2,
      pose,
    }, 1 / 60);
    updateCarFx(vis.fx, { lightsOn, braking: brakeOn, flameIntensity: ex.intensity });
  }
  if (viewKey === 'front34' && vis.wheels && vis.wheels.length >= 2) {
    vis.wheels[0].rotation.y = 0.24;
    vis.wheels[1].rotation.y = 0.24;
  }
  studio.add(vis.root);

  const heroTris = countCarTriangles(vis.root);

  const w = window.innerWidth || 720;
  const h = window.innerHeight || 1280;
  const camera = new THREE.PerspectiveCamera(32, w / h, 0.2, 120);

  // Compute view unit vector: +Z is front, +X is camera side (nose points right in side & front34)
  let az = 0.62; // front34: ~35 deg from +Z toward +X
  let el = 0.21; // ~12 deg low automotive angle
  if (viewKey === 'front') {
    az = 0;
    el = 0.085;
  } else if (viewKey === 'rear') {
    az = Math.PI;
    el = 0.095;
  } else if (viewKey === 'side') {
    az = Math.PI * 0.5;
    el = 0.085;
  } else if (viewKey === 'rear34') {
    az = Math.PI - 0.62;
    el = 0.22;
  }

  const dir = new THREE.Vector3(
    Math.sin(az) * Math.cos(el),
    Math.sin(el),
    Math.cos(az) * Math.cos(el),
  ).normalize();
  const target = new THREE.Vector3(0, 0.58, 0);

  // Iteratively fit car width to ~70% of viewport width (70% target in portrait 720x1280)
  let dist = 12.0;
  const targetWidthFrac = 0.70;
  for (let iter = 0; iter < 4; iter++) {
    camera.position.copy(target).addScaledVector(dir, dist);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    const span = projectCarSpan(vis.root, camera);
    if (span.widthFrac > 0.05) {
      dist *= span.widthFrac / targetWidthFrac;
    }
  }
  camera.position.copy(target).addScaledVector(dir, dist);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);

  const finalSpan = projectCarSpan(vis.root, camera);

  // Render clean high-quality studio frame
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, w, h);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;
  renderer.render(studio, camera);

  const symmetry = measureCarSymmetry(vis.root);
  const fleet = collectFleetMetrics(null, [vis]);
  const exhaust = getExhaustTelemetry(vis.fx, null, [vis]);
  const payload = {
    ready: true,
    shot: 'garage',
    car: spec.id,
    view: viewKey,
    pose,
    lightsOn,
    brakeOn,
    heroTris,
    symmetry,
    fleet,
    exhaust,
    widthFrac: Number(finalSpan.widthFrac.toFixed(3)),
    heightFrac: Number(finalSpan.heightFrac.toFixed(3)),
  };
  Object.defineProperty(window, '__BOOST', {
    value: Object.freeze(payload),
    writable: false,
    configurable: true,
    enumerable: true,
  });

  return { studio, camera, vis, payload };
}
