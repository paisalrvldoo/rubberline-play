// Procedural tiling textures for trackside edges & arena: terrain ground, raked gravel/grass/sand run-off
// with drainage grates, corrugated Armco + worn concrete barriers, catch fence mesh, building facades, crowd backdrop.
import * as THREE from 'three';
import { createRandom } from './random.js';

const _cache = new Map();

function rgbFromHex(hex) {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

export function getGroundTexture(circuitId, groundHex = 0x5c6e44) {
  const key = `gnd:${circuitId}:${groundHex}`;
  if (_cache.has(key)) return _cache.get(key);
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  const d = img.data;
  const [br, bg, bb] = rgbFromHex(groundHex);
  const rng = createRandom(circuitId.charCodeAt(0) * 197 + 41);
  const isGrass = circuitId === 'ironworks' || circuitId === 'millstone' || circuitId === 'kestrel';
  const isSalt = circuitId === 'saltbowl';
  const isClay = circuitId === 'redclay';
  const isDock = circuitId === 'dockyard' || circuitId === 'foundry';

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const n1 = (rng() - 0.5) * 30;
      const w1 = Math.sin(x * 0.075 + y * 0.05) * Math.cos(y * 0.085 - x * 0.04) * 18;
      const stripe = isGrass ? (Math.sin(y * 0.196) > 0 ? 7 : -7) : 0;
      const crack = isSalt && Math.abs(Math.sin(x * 0.09 + Math.sin(y * 0.06) * 2.2)) < 0.07 ? -26 : 0;
      const strata = isClay ? Math.sin(y * 0.14 + Math.sin(x * 0.05) * 2.5) * 16 : 0;
      const seam = isDock && ((x & 63) < 2 || (y & 63) < 2) ? -22 : 0;
      const delta = n1 + w1 + stripe + crack + strata + seam;
      d[i + 0] = Math.max(12, Math.min(245, br + delta + (isGrass && rng() > 0.85 ? 8 : 0)));
      d[i + 1] = Math.max(12, Math.min(245, bg + delta + (isGrass ? 6 : 0)));
      d[i + 2] = Math.max(12, Math.min(245, bb + delta * 0.88));
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(85, 85);
  tex.minFilter = THREE.LinearMipmapNearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  _cache.set(key, tex);
  return tex;
}

export function getRunoffTexture(circuitId, vergeHex = 0x8a8272) {
  const key = `run:${circuitId}:${vergeHex}`;
  if (_cache.has(key)) return _cache.get(key);
  const W = 256;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const [vr, vg, vb] = rgbFromHex(vergeHex);
  const rng = createRandom(circuitId.charCodeAt(0) * 313 + 7);
  const sandy = circuitId === 'saltbowl' || circuitId === 'redclay';
  const urban = circuitId === 'dockyard' || circuitId === 'foundry' || circuitId === 'basalt';

  for (let y = 0; y < H; y++) {
    const v = y / (H - 1); // 0 = inner edge next to kerb, 1 = outer barrier edge
    const isDrain = v < 0.085;
    const isGrassBand = !urban && !sandy && v > 0.58;
    const rake = Math.sin(v * 72.0) * 10;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const grit = (rng() - 0.5) * 42;
      if (isDrain) {
        // Metallic slotted drainage grate channel right outside the kerb
        const slot = ((x % 12) < 5) && v > 0.015 && v < 0.072;
        const base = slot ? 24 : 94 + grit * 0.25;
        d[i] = base * 0.96;
        d[i + 1] = base * 0.98;
        d[i + 2] = base * 1.04;
      } else if (isGrassBand) {
        const blend = Math.min(1, (v - 0.58) / 0.14);
        const grR = 64 + grit * 0.7;
        const grG = 94 + grit * 0.8;
        const grB = 48 + grit * 0.5;
        d[i] = Math.max(10, Math.min(240, (vr + grit) * (1 - blend) + grR * blend));
        d[i + 1] = Math.max(10, Math.min(240, (vg + grit) * (1 - blend) + grG * blend));
        d[i + 2] = Math.max(10, Math.min(240, (vb + grit) * (1 - blend) + grB * blend));
      } else {
        const pebble = rng() > 0.92 ? 26 : (rng() < 0.08 ? -24 : 0);
        const shade = grit + rake + pebble;
        d[i] = Math.max(14, Math.min(240, vr + shade));
        d[i + 1] = Math.max(14, Math.min(240, vg + shade));
        d[i + 2] = Math.max(14, Math.min(240, vb + shade * 0.9));
      }
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // Subtle dark run-off tyre skid/gravel drag groove
  ctx.strokeStyle = 'rgba(26, 24, 22, 0.28)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 74);
  ctx.bezierCurveTo(90, 86, 170, 68, 256, 78);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapNearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  _cache.set(key, tex);
  return tex;
}

export function getBarrierTexture(circuitId, accentHex = 0xc72926) {
  const key = `bar:${circuitId}:${accentHex}`;
  if (_cache.has(key)) return _cache.get(key);
  const W = 512;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const rng = createRandom(circuitId.charCodeAt(0) * 521 + 19);

  // Lower half (y 66..128): weathered concrete Jersey wall with joints, grime & rubber scuffs
  const concG = ctx.createLinearGradient(0, 64, 0, H);
  concG.addColorStop(0, '#8d929a');
  concG.addColorStop(0.65, '#72777f');
  concG.addColorStop(1, '#484c54');
  ctx.fillStyle = concG;
  ctx.fillRect(0, 64, W, 64);

  // Upper half (y 0..64): corrugated steel Armco double W-beam guardrail with metallic shading
  const armG = ctx.createLinearGradient(0, 0, 0, 64);
  armG.addColorStop(0.0, '#c2cad4');
  armG.addColorStop(0.18, '#eef2f6');
  armG.addColorStop(0.32, '#7d8692');
  armG.addColorStop(0.48, '#d4dce6');
  armG.addColorStop(0.66, '#646c78');
  armG.addColorStop(0.84, '#b8c0ca');
  armG.addColorStop(1.0, '#464d58');
  ctx.fillStyle = armG;
  ctx.fillRect(0, 0, W, 64);

  // Circuit racing accent stripe + crisp weathered vertical concrete seams & bolt rivets
  const [ar, ag, ab] = rgbFromHex(accentHex);
  ctx.fillStyle = `rgb(${ar},${ag},${ab})`;
  ctx.fillRect(0, 64, W, 11);
  ctx.fillStyle = '#f2eee4';
  ctx.fillRect(0, 75, W, 5);

  for (let x = 0; x < W; x += 64) {
    ctx.fillStyle = 'rgba(20, 24, 30, 0.55)';
    ctx.fillRect(x, 64, 3, 64);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(x + 3, 64, 2, 64);
    // Armco splice bolts
    ctx.fillStyle = '#383e48';
    ctx.fillRect(x + 6, 14, 4, 4);
    ctx.fillRect(x + 6, 44, 4, 4);
  }
  // Tyre rub marks & weathered grime speckles
  for (let k = 0; k < 48; k++) {
    const sx = rng() * W;
    const sy = 56 + rng() * 68;
    ctx.fillStyle = `rgba(18, 18, 20, ${(0.08 + rng() * 0.22).toFixed(2)})`;
    ctx.fillRect(sx, sy, 14 + rng() * 38, 3 + rng() * 6);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapNearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  _cache.set(key, tex);
  return tex;
}

export function getCatchFenceTexture() {
  if (_cache.has('fence')) return _cache.get('fence');
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  ctx.strokeStyle = 'rgba(186, 198, 214, 0.72)';
  ctx.lineWidth = 1.6;
  const step = 16;
  for (let i = -S; i <= S * 2; i += step) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + S, S); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i + S, 0); ctx.lineTo(i, S); ctx.stroke();
  }
  // Horizontal steel tension cables
  ctx.fillStyle = 'rgba(52, 60, 72, 0.92)';
  for (const cy of [4, 42, 84, 122]) ctx.fillRect(0, cy, S, 4);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapNearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  _cache.set('fence', tex);
  return tex;
}

export function getBuildingFacadeTexture(baseHex = 0x505a68, accentHex = 0xd93829) {
  const key = `bld:${baseHex}:${accentHex}`;
  if (_cache.has(key)) return _cache.get(key);
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const [br, bg, bb] = rgbFromHex(baseHex);
  const [ar, ag, ab] = rgbFromHex(accentHex);

  ctx.fillStyle = `rgb(${br},${bg},${bb})`;
  ctx.fillRect(0, 0, S, S);
  // Horizontal cladding bands & top accent fascia
  for (let y = 0; y < S; y += 32) {
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, y, S, 2);
  }
  ctx.fillStyle = `rgb(${ar},${ag},${ab})`;
  ctx.fillRect(0, 0, S, 18);
  ctx.fillStyle = '#e8ecf2';
  ctx.fillRect(0, 18, S, 5);

  // Two upper rows of realistic framed windows (mix of sky-reflective blue & warm interior glow)
  for (let row = 0; row < 2; row++) {
    const wy = 40 + row * 68;
    for (let col = 0; col < 5; col++) {
      const wx = 14 + col * 48;
      ctx.fillStyle = '#181e28';
      ctx.fillRect(wx - 2, wy - 2, 36, 44);
      const lit = ((row * 3 + col * 7) % 3) === 0;
      const wg = ctx.createLinearGradient(wx, wy, wx, wy + 40);
      if (lit) {
        wg.addColorStop(0, '#ffe6a8');
        wg.addColorStop(1, '#d69a4a');
      } else {
        wg.addColorStop(0, '#3e6288');
        wg.addColorStop(0.55, '#253952');
        wg.addColorStop(1, '#1a2434');
      }
      ctx.fillStyle = wg;
      ctx.fillRect(wx, wy, 32, 40);
      ctx.fillStyle = '#222834';
      ctx.fillRect(wx + 15, wy, 2, 40);
      ctx.fillRect(wx, wy + 22, 32, 2);
    }
  }
  // Ground-floor dark roller garage bays & dark foundation plinth
  ctx.fillStyle = '#2a303a';
  ctx.fillRect(0, 178, S, 78);
  for (let b = 0; b < 3; b++) {
    const bx = 14 + b * 80;
    ctx.fillStyle = '#141820';
    ctx.fillRect(bx, 188, 64, 68);
    ctx.fillStyle = '#3a4250';
    for (let sl = 194; sl < 252; sl += 8) ctx.fillRect(bx + 3, sl, 58, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _cache.set(key, tex);
  return tex;
}
