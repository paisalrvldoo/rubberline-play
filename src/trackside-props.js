// Instanced trackside edge props (<= 9 draw calls total): stacked torus tyre walls, curved lamp posts,
// marshal booths + flags, grass tufts & sculpted hedges, and fake-brand concrete-wall sponsor boards.
import * as THREE from 'three';
import { createRandom } from './random.js';
import { mergeColoredParts } from './car-wheels.js';

function isClear(spline, x, z, minSq) {
  for (let j = 0; j < spline.sampleCount; j += 8) {
    const p = spline.pos[j];
    const dx = x - p.x;
    const dz = z - p.z;
    if (dx * dx + dz * dz < minSq) return false;
  }
  return true;
}

function makeTyreStackGeo() {
  const parts = [];
  const r0 = new THREE.CylinderGeometry(0.45, 0.48, 0.27, 7, 1, false);
  parts.push(
    { geo: r0.clone(), color: 0xdadada, py: 0.14 },
    { geo: r0.clone(), color: 0xf4f4f4, py: 0.43 },
    { geo: r0, color: 0xd4d4d4, py: 0.72 },
  );
  return mergeColoredParts(parts);
}

function makeLampPostGeo() {
  const steel = 0x5c6674;
  const dark = 0x2a303a;
  const parts = [
    { geo: new THREE.CylinderGeometry(0.11, 0.18, 0.65, 6), color: dark, py: 0.32 },
    { geo: new THREE.CylinderGeometry(0.06, 0.10, 8.2, 6), color: steel, py: 4.4 },
    { box: [0.10, 0.10, 2.2], color: steel, py: 8.55, pz: 1.0, rx: -0.14 },
    { box: [0.36, 0.14, 0.72], color: dark, py: 8.70, pz: 2.05 },
  ];
  return mergeColoredParts(parts);
}

function makeMarshalBoothGeo() {
  const parts = [
    { box: [1.9, 1.05, 1.4], color: 0x4b5360, py: 0.52 },
    { box: [1.96, 0.24, 1.46], color: 0xf2a93b, py: 0.94 },
    { box: [0.10, 1.3, 0.10], color: 0x262c36, px: -0.85, py: 1.7, pz: -0.58 },
    { box: [0.10, 1.3, 0.10], color: 0x262c36, px: 0.85, py: 1.7, pz: -0.58 },
    { box: [0.10, 1.2, 0.10], color: 0x262c36, px: -0.85, py: 1.65, pz: 0.58 },
    { box: [0.10, 1.2, 0.10], color: 0x262c36, px: 0.85, py: 1.65, pz: 0.58 },
    { box: [2.25, 0.14, 1.78], color: 0xe6e8ee, py: 2.34, rx: -0.10 },
    { box: [0.06, 2.8, 0.06], color: 0xd0d6de, px: 0.96, py: 1.9, pz: 0.45 },
  ];
  return mergeColoredParts(parts);
}

function makeTuftGeo() {
  const p1 = new THREE.PlaneGeometry(0.52, 0.38);
  const p2 = new THREE.PlaneGeometry(0.50, 0.42);
  const parts = [
    { geo: p1, color: 0xc2d49a, py: 0.18, ry: 0.3 },
    { geo: p2, color: 0xd6e4a8, py: 0.20, ry: 1.87 },
  ];
  return mergeColoredParts(parts);
}

function makeHedgeGeo() {
  const bush = new THREE.IcosahedronGeometry(0.72, 0);
  const parts = [
    { geo: bush.clone(), color: 0x3b6036, px: -0.95, py: 0.55, sx: 1.1, sy: 0.85, sz: 0.9 },
    { geo: bush.clone(), color: 0x4b7840, px: 0.0, py: 0.68, sx: 1.25, sy: 0.95, sz: 0.95 },
    { geo: bush, color: 0x568448, px: 0.95, py: 0.56, sx: 1.1, sy: 0.85, sz: 0.9 },
  ];
  return mergeColoredParts(parts);
}

function makeSponsorAtlasMat() {
  const brands = [
    ['KUMO TIRES', '#131824', '#FFF6E0', '#F2A93B'],
    ['TORQ OIL', '#1E1214', '#FFD866', '#D93829'],
    ['BREMEX BRAKES', '#101B29', '#FFFFFF', '#38BDF8'],
    ['VOLTA SPARK', '#151B18', '#F4FFE0', '#22C55E'],
    ['KAZE AERO', '#171526', '#FFF4E8', '#F97316'],
    ['ROTOR LABS', '#1B1D24', '#E8F2FF', '#E11D48'],
  ];
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64 * brands.length;
  const ctx = c.getContext('2d');
  brands.forEach(([txt, bg, fg, acc], idx) => {
    const oy = idx * 64;
    ctx.fillStyle = bg;
    ctx.fillRect(0, oy, 256, 64);
    ctx.fillStyle = acc;
    ctx.fillRect(0, oy, 256, 9);
    ctx.fillRect(0, oy + 55, 256, 9);
    ctx.fillStyle = fg;
    ctx.font = '800 34px "Barlow Condensed", "Oswald", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, 128, oy + 33);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { mat: new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }), count: brands.length };
}

let _sharedGeos = null;
function getPropGeos() {
  if (_sharedGeos) return _sharedGeos;
  const sponsorAtlas = makeSponsorAtlasMat();
  _sharedGeos = {
    tyre: makeTyreStackGeo(),
    tyreLive: new THREE.CylinderGeometry(0.46, 0.48, 0.82, 5, 1, false).translate(0, 0.41, 0),
    lamp: makeLampPostGeo(),
    bulb: new THREE.BoxGeometry(0.32, 0.14, 0.52),
    marshal: makeMarshalBoothGeo(),
    flag: new THREE.BoxGeometry(0.82, 0.46, 0.05),
    tuft: makeTuftGeo(),
    hedge: makeHedgeGeo(),
    hedgeLive: new THREE.BoxGeometry(2.6, 1.05, 1.05).translate(0, 0.52, 0),
    sponsorMat: sponsorAtlas.mat,
    sponsorCount: sponsorAtlas.count,
  };
  return _sharedGeos;
}

export function buildTracksideProps(spline, landmarkAnchors = [], liveMode = false, liveSectors = null, liveGlow = null) {
  const group = new THREE.Group();
  const geos = getPropGeos();
  const N = spline.sampleCount;
  const hw = spline.halfWidth;
  const theme = spline.def.sceneryTheme || {};
  const rng = createRandom((spline.def.scenerySeed || 101) + 409);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const mergeLive = Boolean(liveMode && liveSectors);
  const sectorOf = (frac) => Math.min(2, Math.max(0, Math.floor((((frac % 1) + 1) % 1) * 3)));

  // 1. Stacked torus tyre walls hugging outer corners & heavy braking zones
  const tyreMats = [];
  const tyreCols = [];
  const tyreBandA = new THREE.Color(theme.kerbA ?? 0xd22f2b);
  const tyreBandB = new THREE.Color(0xf0ece0);
  const tyreDark = new THREE.Color(0x282c34);
  const tyreStep = Math.max(2, Math.round((mergeLive ? 3.6 : 2.4) / spline.ds));
  for (let i = 0; i < N; i += tyreStep) {
    const k = spline.curvature[i];
    if (Math.abs(k) < 0.0105) continue;
    const outerSide = k > 0 ? -1 : 1;
    const p = spline.pos[i], r = spline.right[i], t = spline.tan[i];
    const d = outerSide * (hw + 3.05);
    const tx = p.x + r.x * d, tz = p.z + r.z * d;
    const band = Math.floor(i / 4) % 3;
    const tCol = band === 0 ? tyreBandA : (band === 1 ? tyreBandB : tyreDark);
    if (mergeLive) {
      liveSectors[sectorOf(i / N)].push({
        geo: geos.tyreLive,
        color: tCol.getHex(),
        dispose: false,
        px: tx, py: p.y - 0.03, pz: tz,
        ry: Math.atan2(t.x, t.z),
        sy: 0.96 + (i % 3) * 0.04,
      });
    } else {
      dummy.position.set(tx, p.y - 0.03, tz);
      dummy.rotation.set(0, Math.atan2(t.x, t.z), 0);
      dummy.scale.set(1, 0.96 + (i % 3) * 0.04, 1);
      dummy.updateMatrix();
      tyreMats.push(dummy.matrix.clone());
      tyreCols.push(tCol);
    }
  }
  if (!mergeLive && tyreMats.length > 0) {
    const tm = new THREE.InstancedMesh(geos.tyre, new THREE.MeshLambertMaterial({ vertexColors: true }), tyreMats.length);
    for (let i = 0; i < tyreMats.length; i++) {
      tm.setMatrixAt(i, tyreMats[i]);
      tm.setColorAt(i, tyreCols[i]);
    }
    tm.instanceMatrix.needsUpdate = true;
    if (tm.instanceColor) tm.instanceColor.needsUpdate = true;
    group.add(tm);
  }

  // 2. Curved gooseneck trackside lamp posts + glowing luminaire heads
  const lampMats = [];
  const bulbMats = [];
  const lampStep = Math.max(8, Math.round((mergeLive ? 34 : 24) / spline.ds));
  const clearSq = (hw + 4.3) * (hw + 4.3);
  for (let i = 0; i < N; i += lampStep) {
    const p = spline.pos[i], r = spline.right[i];
    const side = (Math.floor(i / lampStep) & 1) === 0 ? 1 : -1;
    const off = side * (hw + 4.6);
    const lx = p.x + r.x * off, lz = p.z + r.z * off;
    if (!isClear(spline, lx, lz, clearSq)) continue;
    const yaw = Math.atan2(-r.x * side, -r.z * side);
    const sy = theme.pylonScaleY ? Math.min(1.25, theme.pylonScaleY) : 1;
    if (mergeLive) {
      liveSectors[sectorOf(i / N)].push({
        geo: geos.lamp,
        useVertexColors: true,
        color: 0xffffff,
        dispose: false,
        px: lx, py: p.y - 0.05, pz: lz,
        ry: yaw, sy,
      });
      if (liveGlow) {
        liveGlow.push({
          geo: geos.bulb,
          color: 0xfff0c4,
          dispose: false,
          px: lx - r.x * side * 2.05, py: p.y + 8.58 * sy, pz: lz - r.z * side * 2.05,
          ry: yaw,
        });
      }
    } else {
      dummy.position.set(lx, p.y - 0.05, lz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, sy, 1);
      dummy.updateMatrix();
      lampMats.push(dummy.matrix.clone());
      dummy.position.set(lx - r.x * side * 2.05, p.y + 8.58 * dummy.scale.y, lz - r.z * side * 2.05);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bulbMats.push(dummy.matrix.clone());
    }
  }
  if (!mergeLive && lampMats.length > 0) {
    const lm = new THREE.InstancedMesh(geos.lamp, new THREE.MeshLambertMaterial({ vertexColors: true }), lampMats.length);
    const bm = new THREE.InstancedMesh(geos.bulb, new THREE.MeshBasicMaterial({ color: 0xfff0c4 }), bulbMats.length);
    for (let i = 0; i < lampMats.length; i++) {
      lm.setMatrixAt(i, lampMats[i]);
      bm.setMatrixAt(i, bulbMats[i]);
    }
    lm.instanceMatrix.needsUpdate = true;
    bm.instanceMatrix.needsUpdate = true;
    group.add(lm, bm);
  }

  // 3. Marshal posts + colored trackside flags around braking zones & corners
  const marMats = [];
  const flagMats = [];
  const flagCols = [0xffd236, 0x28c76f, 0xf2f4f8, 0xe8483c];
  const marFracs = [0.08, 0.20, 0.34, 0.50, 0.66, 0.80, 0.92];
  for (let m = 0; m < marFracs.length; m++) {
    const smp = spline.sampleAtS(marFracs[m] * spline.length);
    const side = smp.curvature >= 0 ? -1 : 1;
    const mx = smp.x + smp.rx * side * (hw + 5.2);
    const mz = smp.z + smp.rz * side * (hw + 5.2);
    if (!isClear(spline, mx, mz, (hw + 4.4) * (hw + 4.4))) continue;
    const yaw = Math.atan2(-smp.rx * side, -smp.rz * side);
    if (mergeLive) {
      const sec = sectorOf(marFracs[m]);
      liveSectors[sec].push({
        geo: geos.marshal, useVertexColors: true, color: 0xffffff, dispose: false,
        px: mx, py: smp.y - 0.04, pz: mz, ry: yaw,
      });
      liveSectors[sec].push({
        geo: geos.flag, color: flagCols[m % flagCols.length], dispose: false,
        px: mx + Math.cos(yaw) * 1.32, py: smp.y + 3.05, pz: mz - Math.sin(yaw) * 1.32,
        ry: yaw + 0.35, rz: 0.08,
      });
    } else {
      dummy.position.set(mx, smp.y - 0.04, mz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      marMats.push(dummy.matrix.clone());
      dummy.position.set(mx + Math.cos(yaw) * 1.32, smp.y + 3.05, mz - Math.sin(yaw) * 1.32);
      dummy.rotation.set(0, yaw + 0.35, 0.08);
      dummy.updateMatrix();
      flagMats.push(dummy.matrix.clone());
    }
  }
  if (!mergeLive && marMats.length > 0) {
    const mm = new THREE.InstancedMesh(geos.marshal, new THREE.MeshLambertMaterial({ vertexColors: true }), marMats.length);
    const fm = new THREE.InstancedMesh(geos.flag, new THREE.MeshLambertMaterial({ color: 0xffffff }), flagMats.length);
    for (let i = 0; i < marMats.length; i++) {
      mm.setMatrixAt(i, marMats[i]);
      fm.setMatrixAt(i, flagMats[i]);
      col.setHex(flagCols[i % flagCols.length]);
      fm.setColorAt(i, col);
    }
    mm.instanceMatrix.needsUpdate = true;
    fm.instanceMatrix.needsUpdate = true;
    if (fm.instanceColor) fm.instanceColor.needsUpdate = true;
    group.add(mm, fm);
  }

  // 4. Grass tufts / desert scrub along verge edges + sculpted hedges
  const tuftMats = [];
  const tuftCols = [];
  const hedgeMats = [];
  const baseTuft = new THREE.Color(theme.treeColor ?? 0x588248);
  const isUrban = spline.def.id === 'dockyard' || spline.def.id === 'foundry';
  for (let i = 0; i < N; i += 2) {
    const p = spline.pos[i], r = spline.right[i], t = spline.tan[i];
    if (p.y > 2.2) continue;
    if (!mergeLive) {
      for (const side of [-1, 1]) {
        if (rng() > (isUrban ? 0.18 : 0.65)) continue;
        const dist = hw + 3.9 + rng() * 3.8;
        const gx = p.x + r.x * side * dist, gz = p.z + r.z * side * dist;
        if (!isClear(spline, gx, gz, (hw + 3.4) * (hw + 3.4))) continue;
        dummy.position.set(gx, p.y - 0.05, gz);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        const sc = 0.75 + rng() * 0.9;
        dummy.scale.set(sc, sc * (0.8 + rng() * 0.5), sc);
        dummy.updateMatrix();
        tuftMats.push(dummy.matrix.clone());
        tuftCols.push(baseTuft.clone().offsetHSL((rng() - 0.5) * 0.04, 0, (rng() - 0.5) * 0.14));
      }
    }
    if (!isUrban && i % (mergeLive ? 16 : 10) === 0 && rng() < 0.55) {
      const side = (i % 20 === 0) ? 1 : -1;
      const dist = hw + 5.6 + rng() * 2.2;
      const hx = p.x + r.x * side * dist, hz = p.z + r.z * side * dist;
      if (isClear(spline, hx, hz, (hw + 4.8) * (hw + 4.8))) {
        if (mergeLive) {
          liveSectors[sectorOf(i / N)].push({
            geo: geos.hedgeLive, color: 0x4b7840, dispose: false,
            px: hx, py: p.y - 0.06, pz: hz,
            ry: Math.atan2(t.x, t.z) + Math.PI * 0.5,
            sx: 0.9 + rng() * 0.5, sy: 0.85 + rng() * 0.4,
          });
        } else {
          dummy.position.set(hx, p.y - 0.06, hz);
          dummy.rotation.set(0, Math.atan2(t.x, t.z) + Math.PI * 0.5, 0);
          dummy.scale.set(0.9 + rng() * 0.5, 0.85 + rng() * 0.4, 1);
          dummy.updateMatrix();
          hedgeMats.push(dummy.matrix.clone());
        }
      }
    }
  }
  if (!mergeLive && tuftMats.length > 0) {
    const tm = new THREE.InstancedMesh(geos.tuft, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), tuftMats.length);
    for (let i = 0; i < tuftMats.length; i++) {
      tm.setMatrixAt(i, tuftMats[i]);
      tm.setColorAt(i, tuftCols[i]);
    }
    tm.instanceMatrix.needsUpdate = true;
    if (tm.instanceColor) tm.instanceColor.needsUpdate = true;
    group.add(tm);
  }
  if (!mergeLive && hedgeMats.length > 0) {
    const hm = new THREE.InstancedMesh(geos.hedge, new THREE.MeshLambertMaterial({ vertexColors: true }), hedgeMats.length);
    for (let i = 0; i < hedgeMats.length; i++) hm.setMatrixAt(i, hedgeMats[i]);
    hm.instanceMatrix.needsUpdate = true;
    group.add(hm);
  }

  // 5. Fake-brand trackside sponsor boards merged into ONE single atlas mesh (1 draw call!)
  const spPos = [];
  const spUv = [];
  const spIdx = [];
  let spv = 0;
  const spStep = Math.max(12, Math.round(30 / spline.ds));
  const nBrands = geos.sponsorCount;
  for (let i = 6; i < N; i += spStep) {
    const p = spline.pos[i], r = spline.right[i];
    const side = spline.curvature[i] >= 0 ? -1 : 1;
    const d = side * (hw + 3.68);
    const bx = p.x + r.x * d;
    const by = p.y + 1.52;
    const bz = p.z + r.z * d;
    const yaw = Math.atan2(-r.x * side, -r.z * side);
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const rx = cosY * 2.8, rz = -sinY * 2.8;
    const band = Math.floor(i / spStep) % nBrands;
    const v1 = 1 - band / nBrands;
    const v0 = 1 - (band + 1) / nBrands;
    spPos.push(
      bx - rx, by - 0.525, bz - rz,
      bx + rx, by - 0.525, bz + rz,
      bx - rx, by + 0.525, bz - rz,
      bx + rx, by + 0.525, bz + rz,
    );
    spUv.push(0, v0, 1, v0, 0, v1, 1, v1);
    spIdx.push(spv, spv + 1, spv + 2, spv + 1, spv + 3, spv + 2);
    spv += 4;
  }
  if (spIdx.length > 0) {
    const spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute('position', new THREE.Float32BufferAttribute(spPos, 3));
    spGeo.setAttribute('uv', new THREE.Float32BufferAttribute(spUv, 2));
    spGeo.setIndex(spIdx);
    spGeo.computeVertexNormals();
    group.add(new THREE.Mesh(spGeo, geos.sponsorMat));
  }

  return group;
}
