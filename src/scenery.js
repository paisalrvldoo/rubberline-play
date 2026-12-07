// Detailed instanced trackside scenery: multi-tier sculpted trees, windowed paddock/hospitality buildings
// with roof detail, plus trackside edge furniture (stacked tyre walls, lamp posts, marshal posts, flags, tufts, sponsors).
import * as THREE from 'three';
import { createRandom } from './random.js';
import { mergeColoredParts } from './car-wheels.js';
import { getBuildingFacadeTexture } from './trackside-textures.js';
import { buildTracksideProps } from './trackside-props.js';

function isClearOfRoad(spline, x, z, minDistSq) {
  const N = spline.sampleCount;
  for (let j = 0; j < N; j += 8) {
    const op = spline.pos[j];
    const dx = x - op.x;
    const dz = z - op.z;
    if (dx * dx + dz * dz < minDistSq) return false;
  }
  return true;
}

function isClearOfLandmarks(anchors, x, z, pad = 4) {
  if (!anchors) return true;
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const r = (a.radius || 14) + pad;
    const dx = x - a.x;
    const dz = z - a.z;
    if (dx * dx + dz * dz < r * r) return false;
  }
  return true;
}

function makeSculptedTreeGeo(theme, liveMode = false) {
  const sx = theme.treeScaleXZ ?? 1.0;
  const sy = theme.treeScaleY ?? 1.0;
  const baseCol = new THREE.Color(theme.treeColor ?? 0x466d3e);
  const darkCol = baseCol.clone().multiplyScalar(0.68).getHex();
  const midCol = baseCol.getHex();
  const topCol = baseCol.clone().offsetHSL(0.02, 0.06, 0.12).getHex();
  const bark = 0x563e2c;

  if (liveMode) {
    return mergeColoredParts([
      { geo: new THREE.CylinderGeometry(0.28 * sx, 0.42 * sx, 2.4 * sy, 4), color: bark, py: 1.2 * sy },
      { geo: new THREE.ConeGeometry(2.30 * sx, 5.6 * sy, 4), color: midCol, py: 4.9 * sy },
    ]);
  }
  // Multi-tier sculpted evergreen/cypress silhouette (trunk + 3 stepped irregular crowns, <= 42 tris per tree)
  const parts = [
    { geo: new THREE.CylinderGeometry(0.26 * sx, 0.42 * sx, 2.4 * sy, 5), color: bark, py: 1.2 * sy },
    { geo: new THREE.ConeGeometry(2.35 * sx, 3.4 * sy, 5), color: darkCol, py: 3.3 * sy, ry: 0.15 },
    { geo: new THREE.ConeGeometry(1.78 * sx, 3.3 * sy, 5), color: midCol, py: 5.5 * sy, px: 0.12 * sx, ry: 0.85 },
    { geo: new THREE.ConeGeometry(1.12 * sx, 2.8 * sy, 5), color: topCol, py: 7.5 * sy, pz: -0.08 * sx, ry: 1.6 },
  ];
  return mergeColoredParts(parts);
}

function makeRoofDetailGeo(w, h, d) {
  const parts = [
    { box: [w + 0.7, 0.42, d + 0.7], color: 0x262d38, py: h + 0.21 },
    { box: [w + 0.85, 0.18, d + 0.85], color: 0xd9dee8, py: h + 0.46 },
    { box: [w * 0.24, 0.85, d * 0.34], color: 0x5c6674, px: -w * 0.22, py: h + 0.85, pz: -0.3 },
    { box: [w * 0.18, 0.65, d * 0.28], color: 0x48515e, px: w * 0.24, py: h + 0.75, pz: 0.2 },
    { box: [0.10, 2.4, 0.10], color: 0xcbd2dc, px: w * 0.36, py: h + 1.65, pz: -0.6 },
  ];
  return mergeColoredParts(parts);
}

export function buildScenery(spline, landmarkAnchors = [], liveMode = false) {
  const group = new THREE.Group();
  const rng = createRandom((spline.def.scenerySeed || 101) + 17);
  const N = spline.sampleCount;
  const hw = spline.halfWidth;
  const theme = spline.def.sceneryTheme || {};
  const dummy = new THREE.Object3D();
  const liveSectors = liveMode ? [[], [], []] : null;
  const liveGlow = liveMode ? [] : null;
  const sectorOf = (frac) => Math.min(2, Math.max(0, Math.floor((((frac % 1) + 1) % 1) * 3)));

  // 1. Trackside edge furniture (stacked torus tyres, curved lamp posts, marshal posts+flags, tufts, hedges, sponsors)
  group.add(buildTracksideProps(spline, landmarkAnchors, liveMode, liveSectors, liveGlow));

  // 2. Instanced multi-tier sculpted trees (merged into 3 frustum-culled static sector meshes in live race)
  const treeGeo = makeSculptedTreeGeo(theme, liveMode);
  const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const treeMatrices = [];
  const treeCols = [];
  const treeDensity = (theme.treeDensity ?? 0.56) * (liveMode ? 0.65 : 1.0);
  const treeClearSq = (hw + 7.5) * (hw + 7.5);
  const treeStep = liveMode ? 10 : 8;
  for (let i = 0; i < N; i += treeStep) {
    const p = spline.pos[i];
    if (p.y > 2.2) continue;
    const r = spline.right[i];
    for (const side of [-1, 1]) {
      if (rng() > treeDensity) continue;
      const dist = hw + 11.5 + rng() * 26;
      const tx = p.x + r.x * side * dist;
      const tz = p.z + r.z * side * dist;
      if (!isClearOfRoad(spline, tx, tz, treeClearSq)) continue;
      if (!isClearOfLandmarks(landmarkAnchors, tx, tz, 7)) continue;
      const sc = 0.76 + rng() * 0.78;
      const ry = rng() * Math.PI * 2;
      const sy = sc * (0.88 + rng() * 0.36);
      const tint = 0.88 + rng() * 0.24;
      const cObj = new THREE.Color(tint, tint * (0.96 + rng() * 0.08), tint * 0.94);
      if (liveMode) {
        liveSectors[sectorOf(i / N)].push({
          geo: treeGeo, useVertexColors: true, color: cObj.getHex(), dispose: false,
          px: tx, py: Math.max(-0.15, p.y - 0.12), pz: tz,
          ry, sx: sc, sy, sz: sc,
        });
      } else {
        dummy.position.set(tx, Math.max(-0.15, p.y - 0.12), tz);
        dummy.rotation.set(0, ry, 0);
        dummy.scale.set(sc, sy, sc);
        dummy.updateMatrix();
        treeMatrices.push(dummy.matrix.clone());
        treeCols.push(cObj);
      }
    }
  }
  if (!liveMode && treeMatrices.length > 0) {
    const trees = new THREE.InstancedMesh(treeGeo, treeMat, treeMatrices.length);
    for (let i = 0; i < treeMatrices.length; i++) {
      trees.setMatrixAt(i, treeMatrices[i]);
      trees.setColorAt(i, treeCols[i]);
    }
    trees.instanceMatrix.needsUpdate = true;
    if (trees.instanceColor) trees.instanceColor.needsUpdate = true;
    group.add(trees);
  }

  // 3. Detailed architectural paddock / hospitality buildings (windowed facades + stepped roof + HVAC units)
  const bw = 11.5 * (theme.standScaleX ?? 1.0);
  const bh = 5.4 * (theme.standScaleY ?? 1.0);
  const bd = 6.4;
  const bldGeo = new THREE.BoxGeometry(bw, bh, bd);
  bldGeo.translate(0, bh * 0.5, 0);
  const roofGeo = makeRoofDetailGeo(bw, bh, bd);
  const facadeTex = getBuildingFacadeTexture(theme.standColor ?? 0x566070, theme.kerbA ?? 0xd93829);
  const bldMat = new THREE.MeshLambertMaterial({ map: facadeTex });
  const roofMat = new THREE.MeshLambertMaterial({ vertexColors: true });

  const standSlots = theme.standSlots || [0.14, 0.36, 0.54, 0.72, 0.88];
  const bldMatrices = [];
  const wallBoxes = [];
  const standClearSq = (hw + 10.5) * (hw + 10.5);
  for (let k = 0; k < standSlots.length; k++) {
    const f = standSlots[k];
    if (f < 0.06 || f > 0.94) continue;
    const smp = spline.sampleAtS(f * spline.length);
    if (smp.y > 2.2) continue;
    const side = smp.curvature >= 0 ? -1 : 1;
    const dist = hw + 17.5;
    const sx = smp.x + smp.rx * side * dist;
    const sz = smp.z + smp.rz * side * dist;
    const yaw = Math.atan2(-smp.rx * side, -smp.rz * side);
    const scX = 1.0 + (k % 2) * 0.3;
    const scY = 1.0 + (k % 3) * 0.16;
    const hx = bw * scX * 0.5;
    const hz = bd * 0.5;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    let clearAll = isClearOfRoad(spline, sx, sz, standClearSq) && isClearOfLandmarks(landmarkAnchors, sx, sz, 18);
    if (clearAll) {
      // Ensure building corners never overhang onto adjacent tight-corner asphalt (e.g. Dockyard 90-deg grid!)
      const cornerMinSq = (hw + 4.8) * (hw + 4.8);
      for (const lx of [-hx, hx]) {
        for (const lz of [-hz, hz]) {
          const cx = sx + lx * cosY + lz * sinY;
          const cz = sz - lx * sinY + lz * cosY;
          if (!isClearOfRoad(spline, cx, cz, cornerMinSq)) { clearAll = false; break; }
        }
        if (!clearAll) break;
      }
    }
    if (!clearAll) continue;
    dummy.position.set(sx, smp.y - 0.1, sz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(scX, scY, 1);
    dummy.updateMatrix();
    bldMatrices.push(dummy.matrix.clone());
    wallBoxes.push({
      cx: sx,
      cy: smp.y + (bh * scY) * 0.5,
      cz: sz,
      hx: hx + 0.4,
      hy: bh * scY * 0.5 + 0.4,
      hz: hz + 0.4,
      cos: cosY,
      sin: sinY,
    });
    if (liveMode) {
      liveSectors[sectorOf(f)].push({
        geo: roofGeo, useVertexColors: true, color: 0xffffff, dispose: false,
        px: sx, py: smp.y - 0.1, pz: sz, ry: yaw, sx: scX, sy: scY, sz: 1,
      });
    }
  }
  if (bldMatrices.length > 0) {
    const blds = new THREE.InstancedMesh(bldGeo, bldMat, bldMatrices.length);
    for (let i = 0; i < bldMatrices.length; i++) blds.setMatrixAt(i, bldMatrices[i]);
    blds.instanceMatrix.needsUpdate = true;
    if (liveMode) blds.computeBoundingSphere();
    group.add(blds);
    if (!liveMode) {
      const roofs = new THREE.InstancedMesh(roofGeo, roofMat, bldMatrices.length);
      for (let i = 0; i < bldMatrices.length; i++) roofs.setMatrixAt(i, bldMatrices[i]);
      roofs.instanceMatrix.needsUpdate = true;
      group.add(roofs);
    }
  }

  // In live race, bake all static vertex-color trackside props into 3 frustum-culled sector meshes + 1 glow mesh!
  if (liveMode) {
    const sharedLambert = new THREE.MeshLambertMaterial({ vertexColors: true });
    for (let s = 0; s < liveSectors.length; s++) {
      if (liveSectors[s].length === 0) continue;
      const mergedGeo = mergeColoredParts(liveSectors[s]);
      mergedGeo.computeBoundingSphere();
      const mesh = new THREE.Mesh(mergedGeo, sharedLambert);
      mesh.frustumCulled = true;
      mesh.userData.cullSector = true;
      group.add(mesh);
    }
    if (liveGlow.length > 0) {
      const gGeo = mergeColoredParts(liveGlow);
      gGeo.computeBoundingSphere();
      const gMesh = new THREE.Mesh(gGeo, new THREE.MeshBasicMaterial({ vertexColors: true }));
      gMesh.frustumCulled = true;
      group.add(gMesh);
    }
    treeGeo.dispose();
    roofGeo.dispose();
  }

  group.userData.wallBoxes = wallBoxes;
  return group;
}
