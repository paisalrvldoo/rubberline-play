// Colorful painted circuit mini-scenes with landmarks/ToD/glowing track ribbons + real 3D Three.js car studio renders.
import * as THREE from 'three';
import { TrackSpline } from './track-spline.js';
import { buildCarMesh, getCarEnvMap, setCarEnvMap } from './car-models.js';
import { getEnvMapForTod } from './env-map.js';

export const CIRCUIT_META = {
  ironworks: { sky: ['#2a3c6b', '#d97a54', '#ffd07a'], ground: '#4a4e3c', tod: 'GOLDEN', grip: '+16% LINE', accent: '#f2a93b' },
  saltbowl: { sky: ['#2e78c8', '#76b6eb', '#dceeff'], ground: '#b6a88a', tod: 'NOON', grip: '+14% LINE', accent: '#38bdf8' },
  redclay: { sky: ['#384c82', '#d47652', '#ffbf70'], ground: '#8c4b34', tod: 'GOLDEN', grip: '+16% LINE', accent: '#f97316' },
  dockyard: { sky: ['#141c40', '#6e325e', '#f27842'], ground: '#1c3e62', tod: 'DUSK', grip: '+15% LINE', accent: '#fb923c' },
  millstone: { sky: ['#2c6eb8', '#7bb3e0', '#d8ecfa'], ground: '#3e6b3c', tod: 'NOON', grip: '+14% LINE', accent: '#4ade80' },
  foundry: { sky: ['#182042', '#7d3a58', '#f58442'], ground: '#4a413d', tod: 'DUSK', grip: '+15% LINE', accent: '#f59e0b' },
  kestrel: { sky: ['#3b597e', '#8aa5c0', '#d6e2ec'], ground: '#4e6346', tod: 'NOON', grip: '+15% LINE', accent: '#60a5fa' },
  basalt: { sky: ['#080d20', '#16244a', '#2e4172'], ground: '#232833', tod: 'NIGHT', grip: '+16% LINE', accent: '#facc15' },
};

function drawMiniLandmark(ctx, id, W, H, hor) {
  ctx.save();
  if (id === 'ironworks') {
    // Smelter factory + twin striped stacks + steel arch bridge
    ctx.fillStyle = '#252a36';
    ctx.fillRect(16, hor - 28, 34, 28);
    ctx.fillRect(22, hor - 52, 8, 28);
    ctx.fillRect(36, hor - 44, 10, 20);
    ctx.fillStyle = '#d93829';
    ctx.fillRect(22, hor - 46, 8, 5);
    ctx.fillStyle = '#ff9442';
    ctx.fillRect(26, hor - 16, 12, 6);
    // Steel bridge span
    ctx.strokeStyle = '#1d222e';
    ctx.lineWidth = 3;
    ctx.strokeRect(66, hor - 22, 66, 12);
    ctx.fillStyle = '#d93829';
    ctx.fillRect(66, hor - 15, 66, 4);
  } else if (id === 'saltbowl') {
    // Windmills + floodlights on salt flats
    for (const wx of [28, 66, 104]) {
      ctx.strokeStyle = '#f5f8fc';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(wx, hor); ctx.lineTo(wx, hor - 38); ctx.stroke();
      for (let b = 0; b < 3; b++) {
        const a = b * 2.09 + 0.4;
        ctx.beginPath(); ctx.moveTo(wx, hor - 38); ctx.lineTo(wx + Math.cos(a) * 16, hor - 38 + Math.sin(a) * 16); ctx.stroke();
      }
      ctx.fillStyle = '#e23c2c';
      ctx.beginPath(); ctx.arc(wx, hor - 38, 2.5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (id === 'redclay') {
    // Stepped sandstone canyon mesas + dark tunnel portal
    ctx.fillStyle = '#7c3c28';
    ctx.beginPath(); ctx.moveTo(0, hor); ctx.lineTo(14, hor - 38); ctx.lineTo(54, hor - 38); ctx.lineTo(68, hor - 22); ctx.lineTo(110, hor - 28); ctx.lineTo(132, hor); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a8583c';
    ctx.fillRect(20, hor - 46, 28, 12);
    ctx.fillStyle = '#16141a';
    ctx.beginPath(); ctx.arc(88, hor, 14, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#f2a93b'; ctx.lineWidth = 2.5; ctx.stroke();
  } else if (id === 'dockyard') {
    // Reflective water shimmer + iconic red/white harbor cranes + containers
    const wg = ctx.createLinearGradient(0, hor, 0, H);
    wg.addColorStop(0, '#2a5680'); wg.addColorStop(1, '#12263d');
    ctx.fillStyle = wg; ctx.fillRect(0, hor, W, H - hor);
    ctx.fillStyle = 'rgba(255, 160, 82, 0.35)';
    for (let k = 0; k < 5; k++) ctx.fillRect(18 + k * 24, hor + 5 + k * 4, 28, 2.5);
    for (const cx of [28, 78]) {
      ctx.strokeStyle = '#e04836'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx, hor); ctx.lineTo(cx + 4, hor - 40); ctx.lineTo(cx + 16, hor - 40); ctx.lineTo(cx + 20, hor); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 10, hor - 36); ctx.lineTo(cx + 40, hor - 44); ctx.stroke();
      ctx.fillStyle = '#f2eee6'; ctx.fillRect(cx + 3, hor - 44, 14, 7);
    }
    ctx.fillStyle = '#2d6ca8'; ctx.fillRect(14, hor - 8, 16, 8);
    ctx.fillStyle = '#e29724'; ctx.fillRect(32, hor - 8, 16, 8);
  } else if (id === 'millstone') {
    // Ferris wheel + alpine pine hills + lakeside sheen
    ctx.fillStyle = '#265b80'; ctx.fillRect(0, hor + 4, W, H - hor);
    ctx.fillStyle = '#2d5734';
    ctx.beginPath(); ctx.moveTo(0, hor + 4); ctx.lineTo(34, hor - 18); ctx.lineTo(74, hor - 10); ctx.lineTo(130, hor + 4); ctx.closePath(); ctx.fill();
    const fx = 56, fy = hor - 26, fr = 22;
    ctx.strokeStyle = '#f0f5fa'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(fx, fy, fr, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + Math.cos(a) * fr, fy + Math.sin(a) * fr); ctx.stroke();
      ctx.fillStyle = ['#e8483c', '#ffd866', '#38bdf8', '#22c55e'][i % 4];
      ctx.fillRect(fx + Math.cos(a) * fr - 2.5, fy + Math.sin(a) * fr - 1, 5, 5);
    }
  } else if (id === 'foundry') {
    // Steel truss overpass + smelter towers + fiery glow
    ctx.fillStyle = '#383034';
    ctx.fillRect(14, hor - 34, 30, 34);
    ctx.fillRect(22, hor - 50, 9, 20);
    ctx.fillStyle = '#ff7b32'; ctx.fillRect(20, hor - 16, 16, 6);
    ctx.strokeStyle = '#e69828'; ctx.lineWidth = 3;
    ctx.strokeRect(56, hor - 24, 72, 13);
    ctx.beginPath();
    for (let x = 56; x < 128; x += 14) { ctx.moveTo(x, hor - 11); ctx.lineTo(x + 7, hor - 24); ctx.lineTo(x + 14, hor - 11); }
    ctx.stroke();
  } else if (id === 'kestrel') {
    // Rolling heath + iconic arched figure-8 overpass bridge + windmill
    ctx.fillStyle = '#3d583e';
    ctx.beginPath(); ctx.moveTo(0, hor); ctx.quadraticCurveTo(60, hor - 24, 135, hor); ctx.fill();
    ctx.strokeStyle = '#3b6ea5'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(16, hor - 4); ctx.quadraticCurveTo(66, hor - 36, 118, hor - 4); ctx.stroke();
    ctx.strokeStyle = '#e2ebf5'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(18, hor - 12); ctx.lineTo(116, hor - 12); ctx.stroke();
  } else if (id === 'basalt') {
    // Starry floodlit night + basalt cliffs + stadium floodlight beams
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let s = 0; s < 16; s++) ctx.fillRect((s * 37) % W, (s * 19) % (hor - 14), 2, 2);
    ctx.fillStyle = '#1b202b';
    ctx.beginPath(); ctx.moveTo(0, hor); ctx.lineTo(18, hor - 34); ctx.lineTo(44, hor - 34); ctx.lineTo(62, hor - 16); ctx.lineTo(86, hor - 26); ctx.lineTo(114, hor); ctx.closePath(); ctx.fill();
    for (const fx of [36, 94]) {
      ctx.strokeStyle = '#475569'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(fx, hor); ctx.lineTo(fx, hor - 40); ctx.stroke();
      const beam = ctx.createRadialGradient(fx, hor - 40, 2, fx + 12, hor - 10, 42);
      beam.addColorStop(0, 'rgba(255, 240, 185, 0.72)');
      beam.addColorStop(1, 'rgba(255, 240, 185, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath(); ctx.moveTo(fx, hor - 40); ctx.lineTo(fx - 20, hor + 12); ctx.lineTo(fx + 32, hor + 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff9d6'; ctx.fillRect(fx - 5, hor - 43, 10, 5);
    }
  }
  ctx.restore();
}

export function drawCircuitMiniScene(canvas, circuitDef) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const meta = CIRCUIT_META[circuitDef.id] || CIRCUIT_META.ironworks;
  const hor = Math.round(H * 0.62);

  // 1. Vibrant circuit sky & ground gradient
  const skyG = ctx.createLinearGradient(0, 0, 0, hor);
  skyG.addColorStop(0, meta.sky[0]);
  skyG.addColorStop(0.55, meta.sky[1]);
  skyG.addColorStop(1, meta.sky[2]);
  ctx.fillStyle = skyG;
  ctx.fillRect(0, 0, W, hor);

  ctx.fillStyle = meta.ground;
  ctx.fillRect(0, hor, W, H - hor);

  // 2. Signature circuit landmark silhouette
  drawMiniLandmark(ctx, circuitDef.id, W, H, hor);

  // 3. Real circuit spline outline rendered as a GLOWING ribbon on the right side
  const spline = new TrackSpline(circuitDef, 96);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < spline.sampleCount; i++) {
    const p = spline.pos[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const boxX = W * 0.50;
  const boxY = 12;
  const boxW = W * 0.46;
  const boxH = H * 0.68;
  const scale = Math.min(boxW / Math.max(1, maxX - minX), boxH / Math.max(1, maxZ - minZ));
  const ox = boxX + (boxW - (maxX - minX) * scale) * 0.5;
  const oy = boxY + (boxH - (maxZ - minZ) * scale) * 0.5;

  const tracePath = () => {
    ctx.beginPath();
    for (let i = 0; i < spline.sampleCount; i++) {
      const p = spline.pos[i];
      const x = ox + (p.x - minX) * scale;
      const y = oy + (p.z - minZ) * scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.shadowColor = meta.accent;
  ctx.shadowBlur = 12;
  tracePath();
  ctx.strokeStyle = 'rgba(12, 16, 24, 0.92)';
  ctx.lineWidth = 10;
  ctx.stroke();

  tracePath();
  ctx.strokeStyle = meta.accent;
  ctx.lineWidth = 4.6;
  ctx.stroke();

  tracePath();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#FFF9E2';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  const sp = spline.pos[0];
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(ox + (sp.x - minX) * scale, oy + (sp.z - minZ) * scale, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle bottom readability vignette for circuit name & tag
  const vig = ctx.createLinearGradient(0, H * 0.46, 0, H);
  vig.addColorStop(0, 'rgba(10, 13, 20, 0)');
  vig.addColorStop(0.62, 'rgba(10, 13, 20, 0.72)');
  vig.addColorStop(1, 'rgba(10, 13, 20, 0.95)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, H * 0.46, W, H * 0.54);
}

// Render real 3D studio turntable shots of all 6 Three.js car models using the shared WebGLRenderer!
export function renderAllCar3DThumbs(renderer, specs, canvases) {
  if (!renderer || !specs || !canvases || canvases.length === 0) return;

  const studio = new THREE.Scene();
  const prevEnv = getCarEnvMap();
  setCarEnvMap(getEnvMapForTod(renderer, 'showroom'));
  const cam = new THREE.PerspectiveCamera(34, 1.8, 0.2, 60);
  const key = new THREE.DirectionalLight(0xffe6ba, 2.8);
  key.position.set(5.5, 7.5, 6.0);
  const rim = new THREE.DirectionalLight(0x88c4ff, 1.85);
  rim.position.set(-6.5, 4.5, -5.5);
  const hemi = new THREE.HemisphereLight(0xdcebff, 0x3a322c, 1.55);
  studio.add(key, rim, hemi);

  const floorGeo = new THREE.CircleGeometry(3.4, 28);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshPhongMaterial({ color: 0x161b26, shininess: 22, specular: 0x384254 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  studio.add(floor);

  const ringGeo = new THREE.RingGeometry(2.55, 2.75, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xf2a93b, transparent: true, opacity: 0.72 });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.015;
  studio.add(ring);

  const fullW = renderer.domElement.width;
  const fullH = renderer.domElement.height;
  const prevAuto = renderer.autoClear;
  renderer.autoClear = true;

  for (let i = 0; i < specs.length && i < canvases.length; i++) {
    const spec = specs[i];
    const c = canvases[i];
    const isHero = i === 0;
    const pw = Math.min(fullW, c.width);
    const ph = Math.min(fullH, c.height);

    studio.background = new THREE.Color(isHero ? 0x261c12 : 0x131926);
    ringMat.color.setHex(isHero ? 0xffd866 : 0x5c7394);
    ringMat.opacity = isHero ? 0.92 : 0.55;

    const vis = buildCarMesh(spec, isHero);
    // Rotate opposite camera azimuth so every car shows a crisp dramatic 3/4 front-side silhouette (wheels, livery, wing, headlights!)
    vis.root.rotation.y = isHero ? -0.32 : -0.36;
    if (isHero) {
      vis.wheels[0].rotation.y = 0.36;
      vis.wheels[1].rotation.y = 0.36;
      vis.body.rotation.z = 0.04;
    }
    studio.add(vis.root);

    cam.aspect = pw / ph;
    cam.fov = isHero ? 32 : 34;
    cam.position.set(isHero ? 4.45 : 5.85, isHero ? 1.65 : 2.18, isHero ? 4.15 : 5.35);
    cam.lookAt(0, 0.52, -0.02);
    cam.updateProjectionMatrix();

    renderer.setScissorTest(true);
    renderer.setViewport(0, 0, pw, ph);
    renderer.setScissor(0, 0, pw, ph);
    renderer.clear();
    renderer.render(studio, cam);

    const ctx2d = c.getContext('2d');
    ctx2d.clearRect(0, 0, c.width, c.height);
    ctx2d.drawImage(renderer.domElement, 0, fullH - ph, pw, ph, 0, 0, c.width, c.height);

    // Warm spotlight glow vignette on hero AE86 card
    if (isHero) {
      const sg = ctx2d.createRadialGradient(c.width * 0.5, c.height * 0.45, 16, c.width * 0.5, c.height * 0.5, c.width * 0.55);
      sg.addColorStop(0, 'rgba(255, 216, 102, 0.16)');
      sg.addColorStop(1, 'rgba(255, 160, 40, 0.0)');
      ctx2d.fillStyle = sg;
      ctx2d.fillRect(0, 0, c.width, c.height);
    }

    studio.remove(vis.root);
  }

  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, fullW, fullH);
  renderer.autoClear = prevAuto;
  setCarEnvMap(prevEnv);
}
