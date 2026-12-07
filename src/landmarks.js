// Per-circuit iconic landmarks (merged geometry + instanced crowd + glowing big screen + reflective water).
import * as THREE from 'three';
import { mergeColoredParts } from './car-wheels.js';
import {
  addFerrisWheel,
  addFloodlightTower,
  addGrandstand,
  addHarborCrane,
  addPitComplex,
  addQuarryCliff,
  addSmelterTower,
  addSteelBridge,
  addTunnelMouth,
  addWindmill,
} from './landmark-parts.js';
import { buildDockyardRightTrackside } from './dockyard-detail.js';
import { buildDockyardBackdropAndInfield } from './dockyard-backdrop.js';

function isClear(spline, x, z, minDist) {
  const minSq = minDist * minDist;
  for (let i = 0; i < spline.sampleCount; i += 6) {
    const p = spline.pos[i];
    const dx = x - p.x;
    const dz = z - p.z;
    if (dx * dx + dz * dz < minSq) return false;
  }
  return true;
}

function isSpanClear(spline, cx, cz, yaw, halfLen, halfDepth, minDist) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  for (const lx of [-halfLen, 0, halfLen]) {
    for (const lz of [-halfDepth, 0, halfDepth]) {
      const wx = cx + lx * cos + lz * sin;
      const wz = cz - lx * sin + lz * cos;
      if (!isClear(spline, wx, wz, minDist)) return false;
    }
  }
  return true;
}

function makeBigScreenTexture(circuitName) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#101b32');
  g.addColorStop(1, '#090d16');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#F2A93B';
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, 500, 244);
  ctx.fillStyle = '#D93829';
  ctx.fillRect(22, 22, 118, 42);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 28px "Barlow Condensed", "Oswald", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LIVE CAM', 81, 44);
  ctx.fillStyle = '#FFD866';
  ctx.textAlign = 'right';
  ctx.fillText(circuitName.toUpperCase(), 488, 44);
  ctx.fillStyle = '#FFF6E0';
  ctx.textAlign = 'center';
  ctx.font = '800 58px "Barlow Condensed", "Oswald", sans-serif';
  ctx.fillText('RUBBERLINE LIVE', 256, 128);
  ctx.fillStyle = '#38BDF8';
  ctx.font = '800 34px "Barlow Condensed", "Oswald", sans-serif';
  ctx.fillText('LINE GRIP +16% · FINAL LAP', 256, 198);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSponsorTexture(text, bg, fg, accent) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 12);
  ctx.fillRect(0, 84, 512, 12);
  ctx.fillStyle = fg;
  ctx.font = '800 54px "Barlow Condensed", "Oswald", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addScreenMesh(group, parts, x, y, z, yaw, tex) {
  parts.push(
    { box: [1.1, 13, 1.1], color: 0x2b3342, px: x, py: y + 6.5, pz: z, ry: yaw },
    { box: [14.8, 7.8, 0.8], color: 0x121620, px: x, py: y + 13.8, pz: z, ry: yaw },
  );
  const scr = new THREE.Mesh(
    new THREE.PlaneGeometry(13.8, 6.8),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }),
  );
  scr.position.set(x + Math.sin(yaw) * 0.48, y + 13.8, z + Math.cos(yaw) * 0.48);
  scr.rotation.y = yaw;
  group.add(scr);
}

function placeOffset(spline, frac, side, dist) {
  const smp = spline.sampleAtS(frac * spline.length);
  const yaw = Math.atan2(smp.rx * -side, smp.rz * -side);
  return {
    x: smp.x + smp.rx * side * dist,
    y: Math.max(0, smp.y),
    z: smp.z + smp.rz * side * dist,
    yaw,
    smp,
  };
}

export function buildLandmarks(spline, liveMode = false) {
  const group = new THREE.Group();
  const parts = [];
  const glowParts = [];
  const crowdSlots = [];
  const anchors = [];
  const wallBoxes = [];
  const hw = spline.halfWidth;
  const id = spline.def.id;
  const screenTex = makeBigScreenTexture(spline.def.name);

  const pushAnchor = (name, x, y, z, radius = 14) => anchors.push({ name, x, y, z, radius });
  const pushWallBox = (cx, cy, cz, hx, hy, hz, yaw = 0) => {
    wallBoxes.push({ cx, cy, cz, hx, hy, hz, cos: Math.cos(yaw), sin: Math.sin(yaw) });
  };

  // 1. Main Start/Finish Grandstand + Crowd + Glowing Big Screen + Floodlights on EVERY circuit!
  // Placed on the -right side of s=0 so wide photo finish line-cam sees packed crowd & big screen behind cars.
  const sfSide = -1;
  const sfStand = placeOffset(spline, 0.992, sfSide, hw + 13.8);
  const sfAlt = placeOffset(spline, 0.992, 1, hw + 13.8);
  const sfUse = isSpanClear(spline, sfStand.x, sfStand.z, sfStand.yaw, 14.5, 4.5, hw + 4.8)
    ? sfStand
    : (isSpanClear(spline, sfAlt.x, sfAlt.z, sfAlt.yaw, 14.5, 4.5, hw + 4.8) ? sfAlt : sfStand);
  const accentMap = {
    ironworks: 0xd93829, saltbowl: 0x265c91, redclay: 0xd4562a, dockyard: 0xdfa022,
    millstone: 0x2f8c66, foundry: 0xdd8822, kestrel: 0x3b6ea5, basalt: 0xe23c2c,
  };
  const accent = accentMap[id] || 0xd93829;
  addGrandstand(parts, glowParts, crowdSlots, sfUse.x, sfUse.y, sfUse.z, sfUse.yaw, 32, accent);
  pushAnchor('sf-grandstand', sfUse.x, sfUse.y + 6, sfUse.z, 18);
  pushWallBox(sfUse.x, sfUse.y + 5.0, sfUse.z, 16.5, 5.2, 5.5, sfUse.yaw);

  // Pit lane + pit garages opposite the main start/finish grandstand on every circuit (must clear tight corners at BOTH ends!)
  const pitSide = sfUse === sfStand ? 1 : -1;
  const pitPos = placeOffset(spline, 0.985, pitSide, hw + 13.4);
  if (isSpanClear(spline, pitPos.x, pitPos.z, pitPos.yaw, 15.0, 5.2, hw + 4.8)) {
    addPitComplex(parts, glowParts, pitPos.x, pitPos.y, pitPos.z, pitPos.yaw, 32, accent);
    pushAnchor('pit-garages', pitPos.x, pitPos.y + 5, pitPos.z, 18);
    pushWallBox(pitPos.x, pitPos.y + 4.2, pitPos.z, 16.5, 4.4, 5.8, pitPos.yaw);
  }

  const scrPos = placeOffset(spline, 0.032, sfUse === sfStand ? -1 : 1, hw + 16.0);
  if (isSpanClear(spline, scrPos.x, scrPos.z, scrPos.yaw, 7.2, 1.2, hw + 5.0)) {
    addScreenMesh(group, parts, scrPos.x, scrPos.y, scrPos.z, scrPos.yaw, screenTex);
    pushAnchor('big-screen', scrPos.x, scrPos.y + 13, scrPos.z, 12);
    pushWallBox(scrPos.x, scrPos.y + 9.0, scrPos.z, 7.8, 9.0, 1.4, scrPos.yaw);
  }
  for (const ff of [0.96, 0.04]) {
    const fl = placeOffset(spline, ff, sfUse === sfStand ? -1 : 1, hw + 19.5);
    if (isClear(spline, fl.x, fl.z, hw + 6.5)) {
      addFloodlightTower(parts, glowParts, fl.x, fl.y, fl.z, fl.yaw, 21);
      pushAnchor('floodlight', fl.x, fl.y + 18, fl.z, 10);
    }
  }

  // 2. Hero corner & circuit-specific iconic landmarks (1-2 distinct landmarks per circuit)
  const memF = spline.def.memoryCenterS || 0.22;
  const memSmp = spline.sampleAtS(memF * spline.length);
  const outSide = memSmp.curvature >= 0 ? -1 : 1;

  if (id === 'ironworks') {
    // Frame the sweeping Ironworks corner with a dramatic twin smelter skyline + steel truss bridge + infield grandstand!
    const sm1 = placeOffset(spline, 0.31, outSide, hw + 30);
    if (isClear(spline, sm1.x, sm1.z, hw + 11)) {
      addSmelterTower(parts, glowParts, sm1.x, sm1.y, sm1.z, sm1.yaw, 1.15);
      pushAnchor('smelter', sm1.x, sm1.y + 14, sm1.z, 20);
    }
    const gs = placeOffset(spline, 0.25, -outSide, hw + 17.5);
    if (isClear(spline, gs.x, gs.z, hw + 8.5)) {
      addGrandstand(parts, glowParts, crowdSlots, gs.x, gs.y, gs.z, gs.yaw, 24, 0xf2a93b);
      pushAnchor('corner-grandstand', gs.x, gs.y + 6, gs.z, 17);
    }
    const brSmp = spline.sampleAtS(0.35 * spline.length);
    addSteelBridge(parts, glowParts, brSmp.x, brSmp.y, brSmp.z, Math.atan2(brSmp.tx, brSmp.tz), (hw + 4.4) * 2, 6.4, 0xd93829);
    pushAnchor('steel-bridge', brSmp.x, brSmp.y + 6, brSmp.z, 16);
  } else if (id === 'saltbowl') {
    for (const [f, s, d] of [[0.18, -1, 30], [0.24, -1, 36], [0.55, 1, 32], [0.78, -1, 30]]) {
      const wm = placeOffset(spline, f, s, hw + d);
      if (isClear(spline, wm.x, wm.z, hw + 10)) {
        addWindmill(parts, glowParts, wm.x, wm.y, wm.z, wm.yaw, 28);
        pushAnchor('windmill', wm.x, wm.y + 22, wm.z, 16);
      }
    }
    for (const f of [0.21, 0.72]) {
      const fl = placeOffset(spline, f, 1, hw + 16);
      if (isClear(spline, fl.x, fl.z, hw + 7)) addFloodlightTower(parts, glowParts, fl.x, fl.y, fl.z, fl.yaw, 24);
    }
  } else if (id === 'redclay') {
    const tunSmp = spline.sampleAtS(0.68 * spline.length);
    addTunnelMouth(parts, glowParts, tunSmp.x, tunSmp.y, tunSmp.z, Math.atan2(tunSmp.tx, tunSmp.tz), (hw + 5.2) * 2, 6.8, 0x99533a);
    pushAnchor('tunnel-mouth', tunSmp.x, tunSmp.y + 7, tunSmp.z, 18);
    for (const [f, s, d, sc] of [[memF, outSide, 34, 1.2], [0.46, 1, 34, 1.3], [0.82, -1, 34, 1.1]]) {
      const cl = placeOffset(spline, f, s, hw + d);
      if (isClear(spline, cl.x, cl.z, hw + 12)) {
        addQuarryCliff(parts, cl.x, cl.y, cl.z, cl.yaw, 0xa8593c, 0x7a3e2c, sc);
        pushAnchor('quarry-cliff', cl.x, cl.y + 14, cl.z, 22);
      }
    }
  } else if (id === 'dockyard') {
    for (const [f, s, d] of [[memF + 0.02, outSide, 28], [0.38, -1, 28], [0.68, 1, 28]]) {
      const cr = placeOffset(spline, f, s, hw + d);
      if (isClear(spline, cr.x, cr.z, hw + 10)) {
        addHarborCrane(parts, glowParts, cr.x, cr.y, cr.z, cr.yaw, 1.0);
        pushAnchor('harbor-crane', cr.x, cr.y + 18, cr.z, 20);
      }
    }
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(520, 420),
      new THREE.MeshPhongMaterial({ color: 0x1d4368, specular: 0xffb36c, shininess: 140 }),
    );
    water.rotation.x = -Math.PI * 0.5;
    water.position.set(25, -0.14, -270);
    group.add(water);
    pushAnchor('harbor-water', 25, 0, -140, 40);
    buildDockyardRightTrackside(spline, group, parts, glowParts, crowdSlots, anchors, liveMode);
    buildDockyardBackdropAndInfield(spline, group, parts, glowParts, crowdSlots, anchors, liveMode);
  } else if (id === 'millstone') {
    const fw = placeOffset(spline, memF + 0.02, outSide, hw + 30);
    if (isClear(spline, fw.x, fw.z, hw + 12)) {
      addFerrisWheel(parts, glowParts, fw.x, fw.y, fw.z, fw.yaw + 0.4, 18);
      pushAnchor('ferris-wheel', fw.x, fw.y + 20, fw.z, 22);
    }
    const wm = placeOffset(spline, 0.72, -1, hw + 28);
    if (isClear(spline, wm.x, wm.z, hw + 10)) {
      addWindmill(parts, glowParts, wm.x, wm.y, wm.z, wm.yaw, 27);
      pushAnchor('windmill', wm.x, wm.y + 20, wm.z, 16);
    }
    const lake = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 320),
      new THREE.MeshPhongMaterial({ color: 0x29688a, specular: 0xffe4b8, shininess: 110 }),
    );
    lake.rotation.x = -Math.PI * 0.5;
    lake.position.set(220, -0.15, -180);
    group.add(lake);
  } else if (id === 'foundry') {
    const brSmp = spline.sampleAtS(memF * spline.length);
    addSteelBridge(parts, glowParts, brSmp.x, brSmp.y, brSmp.z, Math.atan2(brSmp.tx, brSmp.tz), (hw + 4.4) * 2, 6.2, 0xdd8822);
    pushAnchor('steel-bridge', brSmp.x, brSmp.y + 6, brSmp.z, 16);
    for (const [f, s] of [[memF + 0.05, outSide], [0.58, -1]]) {
      const sm = placeOffset(spline, f, s, hw + 28);
      if (isClear(spline, sm.x, sm.z, hw + 11)) {
        addSmelterTower(parts, glowParts, sm.x, sm.y, sm.z, sm.yaw, 1.15);
        pushAnchor('smelter', sm.x, sm.y + 16, sm.z, 20);
      }
    }
  } else if (id === 'kestrel') {
    const ovSmp = spline.sampleAtS(0.61 * spline.length);
    addSteelBridge(parts, glowParts, ovSmp.x, ovSmp.y, ovSmp.z, Math.atan2(ovSmp.tx, ovSmp.tz), (hw + 4.4) * 2, 5.8, 0x3b6ea5);
    pushAnchor('overpass-arch', ovSmp.x, ovSmp.y + 8, ovSmp.z, 18);
    const wm1 = placeOffset(spline, memF + 0.02, outSide, hw + 28);
    if (isClear(spline, wm1.x, wm1.z, hw + 10)) {
      addWindmill(parts, glowParts, wm1.x, wm1.y, wm1.z, wm1.yaw, 28);
      pushAnchor('windmill', wm1.x, wm1.y + 22, wm1.z, 16);
    }
    const gs = placeOffset(spline, memF - 0.02, -outSide, hw + 15.5);
    if (isClear(spline, gs.x, gs.z, hw + 8.5)) {
      addGrandstand(parts, glowParts, crowdSlots, gs.x, gs.y, gs.z, gs.yaw, 24, 0x3b6ea5);
      pushAnchor('corner-grandstand', gs.x, gs.y + 6, gs.z, 15);
    }
  } else if (id === 'basalt') {
    const tunSmp = spline.sampleAtS(0.56 * spline.length);
    addTunnelMouth(parts, glowParts, tunSmp.x, tunSmp.y, tunSmp.z, Math.atan2(tunSmp.tx, tunSmp.tz), (hw + 5.2) * 2, 6.8, 0x323742);
    pushAnchor('basalt-tunnel', tunSmp.x, tunSmp.y + 7, tunSmp.z, 18);
    for (const [f, s, d] of [[memF, outSide, 32], [0.42, 1, 34], [0.76, -1, 32]]) {
      const cl = placeOffset(spline, f, s, hw + d);
      if (isClear(spline, cl.x, cl.z, hw + 12)) {
        addQuarryCliff(parts, cl.x, cl.y, cl.z, cl.yaw, 0x3c414d, 0x262a34, 1.2);
        pushAnchor('basalt-cliff', cl.x, cl.y + 14, cl.z, 22);
      }
    }
    for (const f of [0.18, 0.28, 0.48, 0.78]) {
      const fl = placeOffset(spline, f, -1, hw + 14);
      if (isClear(spline, fl.x, fl.z, hw + 7)) addFloodlightTower(parts, glowParts, fl.x, fl.y, fl.z, fl.yaw, 22);
    }
  }

  // 3. Fake-brand trackside sponsor boards near featured corners (skip duplicates in liveMode; trackside-props has 1-call atlas)
  if (!liveMode) {
    const brands = [
      makeSponsorTexture('KUMO TIRES', '#141926', '#FFF6E0', '#F2A93B'),
      makeSponsorTexture('TORQ OIL', '#1C1314', '#FFD866', '#D93829'),
      makeSponsorTexture('BREMEX BRAKES', '#101B29', '#FFFFFF', '#38BDF8'),
    ];
    const boardGeo = new THREE.BoxGeometry(9.2, 1.65, 0.22);
    const bZones = spline.def.brakingZones || [0.22, 0.60];
    for (let b = 0; b < Math.min(3, bZones.length); b++) {
      const bp = placeOffset(spline, bZones[b] + 0.02, outSide, hw + 4.4);
      if (!isClear(spline, bp.x, bp.z, hw + 3.2)) continue;
      const mat = new THREE.MeshLambertMaterial({ map: brands[b % brands.length] });
      const mesh = new THREE.Mesh(boardGeo, mat);
      mesh.position.set(bp.x, bp.y + 1.45, bp.z);
      mesh.rotation.y = bp.yaw;
      group.add(mesh);
    }
  }

  // Merge all static landmark geometry & emissive lights into just 2 draw calls!
  if (parts.length > 0) {
    group.add(new THREE.Mesh(mergeColoredParts(parts), new THREE.MeshLambertMaterial({ vertexColors: true })));
  }
  if (glowParts.length > 0) {
    group.add(new THREE.Mesh(mergeColoredParts(glowParts), new THREE.MeshBasicMaterial({ vertexColors: true })));
  }

  // Single InstancedMesh for cheering grandstand spectators (in live race: 12-tri frustum-culled merged crowd)
  if (crowdSlots.length > 0) {
    if (liveMode) {
      const cParts = [];
      for (let i = 0; i < crowdSlots.length; i += 2) {
        const s = crowdSlots[i];
        cParts.push({ box: [0.38, 0.72 * s.scaleY, 0.24], color: s.color, px: s.x, py: s.y + 0.36 * s.scaleY, pz: s.z, ry: s.yaw });
      }
      if (cParts.length > 0) {
        const cGeo = mergeColoredParts(cParts);
        cGeo.computeBoundingSphere();
        const cMesh = new THREE.Mesh(cGeo, new THREE.MeshLambertMaterial({ vertexColors: true }));
        cMesh.frustumCulled = true;
        cMesh.userData.cullSector = true;
        group.add(cMesh);
      }
    } else {
      const personGeo = mergeColoredParts([
        { box: [0.34, 0.52, 0.24], color: 0xffffff, py: 0.26 },
        { box: [0.22, 0.22, 0.20], color: 0xe6c4a4, py: 0.64 },
      ]);
      const personMat = new THREE.MeshLambertMaterial({ vertexColors: true });
      const crowdMesh = new THREE.InstancedMesh(personGeo, personMat, crowdSlots.length);
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      for (let i = 0; i < crowdSlots.length; i++) {
        const s = crowdSlots[i];
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(0, s.yaw, 0);
        dummy.scale.set(1, s.scaleY, 1);
        dummy.updateMatrix();
        crowdMesh.setMatrixAt(i, dummy.matrix);
        col.setHex(s.color);
        crowdMesh.setColorAt(i, col);
      }
      crowdMesh.instanceMatrix.needsUpdate = true;
      if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
      group.add(crowdMesh);
    }
  }

  return { group, anchors, wallBoxes };
}
