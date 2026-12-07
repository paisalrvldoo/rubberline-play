// 3D circuit geometry: road surface sampling live GripMap texture, kerbs, barriers, braking boards, start gantry.
import * as THREE from 'three';
import { buildRoadMaterial } from './road-material.js';
import { getBarrierTexture, getCatchFenceTexture, getGroundTexture, getRunoffTexture } from './trackside-textures.js';
import { mergeColoredParts } from './car-wheels.js';

let _brakingAtlas = null;
function getBrakingBoardAtlas() {
  if (_brakingAtlas) return _brakingAtlas;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 192;
  const ctx = c.getContext('2d');
  for (let slot = 0; slot < 2; slot++) {
    const oy = slot * 96;
    ctx.fillStyle = '#F6F4EC';
    ctx.fillRect(0, oy, 128, 96);
    ctx.strokeStyle = '#14171F';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, oy + 4, 120, 88);
    ctx.fillStyle = '#11141B';
    ctx.font = '800 54px "Barlow Condensed", "Oswald", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(slot === 0 ? '100' : '50', 64, oy + 52);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _brakingAtlas = tex;
  return tex;
}

function makeGantryTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#10141D';
  ctx.fillRect(0, 0, 512, 128);
  // Checkered trim top & bottom
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#F7F3E8' : '#181D29';
    ctx.fillRect(i * 16, 0, 16, 16);
    ctx.fillRect(i * 16, 112, 16, 16);
  }
  ctx.fillStyle = '#FFD866';
  ctx.font = '800 66px "Barlow Condensed", "Oswald", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('RUBBERLINE · FINISH', 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildTrackMesh(spline, gripMap, tod = 'golden', liveMode = false) {
  const group = new THREE.Group();
  const N = spline.sampleCount;
  const hw = spline.halfWidth;
  const across = liveMode ? 2 : 6;
  const theme = spline.def.sceneryTheme || {};
  const kerbColA = new THREE.Color(theme.kerbA ?? 0xc72926);
  const kerbColB = new THREE.Color(theme.kerbB ?? 0xebe6d6);

  // 1. Road ribbon geometry (UV u = s / length, v = lateral [0..1])
  const vertCount = (N + 1) * (across + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = [];

  for (let i = 0; i <= N; i++) {
    const idx = i % N;
    const p = spline.pos[idx];
    const r = spline.right[idx];
    const u = i / N;
    for (let j = 0; j <= across; j++) {
      const v = j / across;
      const d = (v * 2 - 1) * hw;
      const vi = i * (across + 1) + j;
      positions[vi * 3 + 0] = p.x + r.x * d;
      positions[vi * 3 + 1] = p.y + 0.01;
      positions[vi * 3 + 2] = p.z + r.z * d;
      normals[vi * 3 + 0] = 0;
      normals[vi * 3 + 1] = 1;
      normals[vi * 3 + 2] = 0;
      uvs[vi * 2 + 0] = u;
      uvs[vi * 2 + 1] = v;
    }
  }

  for (let i = 0; i < N; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * (across + 1) + j;
      const b = a + 1;
      const c = (i + 1) * (across + 1) + j;
      const d = c + 1;
      // Upward-facing winding (+Y normal)
      indices.push(a, b, c, b, d, c);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  roadGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  roadGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  roadGeo.setIndex(indices);

  const roadMat = buildRoadMaterial(spline, gripMap, tod, liveMode);
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = !liveMode;
  roadMesh.renderOrder = 1;
  group.add(roadMesh);

  // 2. 3D beveled rumble kerbs (thickness + inner ramp + serrated rumble top + outer drop skirt + drainage lip)
  const kerbPos = [];
  const kerbCol = [];
  const kerbIdx = [];
  const kerbW = 1.15;
  const kerbH = 0.12;
  let kv = 0;
  const addQuad = (a, b, c, d, cr, cg, cb) => {
    kerbPos.push(...a, ...b, ...c, ...d);
    for (let k = 0; k < 4; k++) kerbCol.push(cr, cg, cb);
    kerbIdx.push(kv, kv + 1, kv + 2, kv + 1, kv + 3, kv + 2);
    kv += 4;
  };
  const kerbStep = liveMode ? 2 : 1;
  for (const side of [-1, 1]) {
    for (let i = 0; i < N; i += kerbStep) {
      const i2 = (i + kerbStep) % N;
      const p1 = spline.pos[i], r1 = spline.right[i];
      const p2 = spline.pos[i2], r2 = spline.right[i2];
      const d0 = side * hw;
      const d1 = side * (hw + 0.16);
      const d2 = side * (hw + kerbW);
      const d3 = side * (hw + kerbW + 0.18);
      const isA = (Math.floor(i / 2) & 1) === 0;
      const kc = isA ? kerbColA : kerbColB;
      // Subtle rumble shade alternation along blocks so kerb teeth read even at 382 px
      const shade = (i & 1) === 0 ? 1.0 : 0.84;
      const cr = kc.r * shade, cg = kc.g * shade, cb = kc.b * shade;

      const q00 = [p1.x + r1.x * d0, p1.y + 0.015, p1.z + r1.z * d0];
      const q01 = [p1.x + r1.x * d1, p1.y + kerbH, p1.z + r1.z * d1];
      const q02 = [p1.x + r1.x * d2, p1.y + kerbH + 0.02, p1.z + r1.z * d2];
      const q03 = [p1.x + r1.x * d3, p1.y - 0.03, p1.z + r1.z * d3];
      const q10 = [p2.x + r2.x * d0, p2.y + 0.015, p2.z + r2.z * d0];
      const q11 = [p2.x + r2.x * d1, p2.y + kerbH, p2.z + r2.z * d1];
      const q12 = [p2.x + r2.x * d2, p2.y + kerbH + 0.02, p2.z + r2.z * d2];
      const q13 = [p2.x + r2.x * d3, p2.y - 0.03, p2.z + r2.z * d3];

      if (side > 0) {
        addQuad(q00, q01, q10, q11, cr * 0.78, cg * 0.78, cb * 0.78);
        addQuad(q01, q02, q11, q12, cr, cg, cb);
        addQuad(q02, q03, q12, q13, cr * 0.52, cg * 0.52, cb * 0.52);
      } else {
        addQuad(q00, q10, q01, q11, cr * 0.78, cg * 0.78, cb * 0.78);
        addQuad(q01, q11, q02, q12, cr, cg, cb);
        addQuad(q02, q12, q03, q13, cr * 0.52, cg * 0.52, cb * 0.52);
      }
    }
  }
  const kerbGeo = new THREE.BufferGeometry();
  kerbGeo.setAttribute('position', new THREE.Float32BufferAttribute(kerbPos, 3));
  kerbGeo.setAttribute('color', new THREE.Float32BufferAttribute(kerbCol, 3));
  kerbGeo.setIndex(kerbIdx);
  kerbGeo.computeVertexNormals();
  const kerbMesh = new THREE.Mesh(kerbGeo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  kerbMesh.renderOrder = 2;
  group.add(kerbMesh);

  // 3. 3D Armco + Concrete safety barriers (front face + top cap + back face) + instanced steel posts + catch fence
  const barPos = [];
  const barUv = [];
  const barIdx = [];
  const fencePos = [];
  const fenceUv = [];
  const fenceIdx = [];
  const postMatrices = [];
  const fencePostMatrices = [];
  const dummy = new THREE.Object3D();
  let bv = 0;
  let fv = 0;
  const barOff = hw + 3.55;
  const barThick = 0.36;
  const barH = 1.18;
  const fenceH = 2.15;
  const segLen = spline.ds * 2;
  const uStepBar = segLen / 5.5;
  const uStepFence = segLen / 3.0;
  const postStep = Math.max(2, Math.round((liveMode ? 8.2 : 4.6) / spline.ds));
  const liveTrackStatic = liveMode ? [] : null;

  for (const side of [-1, 1]) {
    for (let i = 0; i < N; i += 2) {
      const i2 = (i + 2) % N;
      const p1 = spline.pos[i], r1 = spline.right[i];
      const p2 = spline.pos[i2], r2 = spline.right[i2];
      const dIn = side * barOff;
      const dOut = side * (barOff + barThick);
      const u0 = (i / 2) * uStepBar;
      const u1 = u0 + uStepBar;

      const x1 = p1.x + r1.x * dIn, y1 = p1.y - 0.05, z1 = p1.z + r1.z * dIn;
      const x2 = p2.x + r2.x * dIn, y2 = p2.y - 0.05, z2 = p2.z + r2.z * dIn;
      const xo1 = p1.x + r1.x * dOut, zo1 = p1.z + r1.z * dOut;
      const xo2 = p2.x + r2.x * dOut, zo2 = p2.z + r2.z * dOut;

      // Track-facing concrete+Armco face
      barPos.push(x1, y1, z1, x1, y1 + barH, z1, x2, y2, z2, x2, y2 + barH, z2);
      barUv.push(u0, 0, u0, 1, u1, 0, u1, 1);
      barIdx.push(bv, bv + 1, bv + 2, bv + 1, bv + 3, bv + 2);
      bv += 4;
      // Top cap of barrier (dark steel/concrete crown)
      barPos.push(x1, y1 + barH, z1, xo1, y1 + barH, zo1, x2, y2 + barH, z2, xo2, y2 + barH, zo2);
      barUv.push(u0, 0.92, u0, 0.98, u1, 0.92, u1, 0.98);
      barIdx.push(bv, bv + 1, bv + 2, bv + 1, bv + 3, bv + 2);
      bv += 4;

      // Catch fence above barrier on outer corners & start/finish straight
      const isOuter = (side > 0 && spline.curvature[i] < -0.009) || (side < 0 && spline.curvature[i] > 0.009);
      const isStartZone = i < N * 0.08 || i > N * 0.90;
      if (isOuter || isStartZone) {
        const fu0 = (i / 2) * uStepFence;
        const fu1 = fu0 + uStepFence;
        const df = side * (barOff + 0.14);
        const fx1 = p1.x + r1.x * df, fz1 = p1.z + r1.z * df;
        const fx2 = p2.x + r2.x * df, fz2 = p2.z + r2.z * df;
        fencePos.push(fx1, y1 + barH, fz1, fx1, y1 + barH + fenceH, fz1, fx2, y2 + barH, fz2, fx2, y2 + barH + fenceH, fz2);
        fenceUv.push(fu0, 0, fu0, 1, fu1, 0, fu1, 1);
        fenceIdx.push(fv, fv + 1, fv + 2, fv + 1, fv + 3, fv + 2);
        fv += 4;
      }
    }

    // Instanced Armco I-posts & catch-fence stanchions along both edges
    for (let i = 0; i < N; i += postStep) {
      const p = spline.pos[i], r = spline.right[i], t = spline.tan[i];
      const yaw = Math.atan2(t.x, t.z);
      const dPost = side * (barOff + 0.24);
      const px = p.x + r.x * dPost, py = p.y - 0.05, pz = p.z + r.z * dPost;
      if (liveTrackStatic) {
        liveTrackStatic.push({ box: [0.14, barH + 0.10, 0.14], color: 0x5c6472, px, py: py + (barH + 0.10) * 0.5, pz, ry: yaw });
      } else {
        dummy.position.set(px, py, pz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        postMatrices.push(dummy.matrix.clone());
      }

      const isOuter = (side > 0 && spline.curvature[i] < -0.009) || (side < 0 && spline.curvature[i] > 0.009);
      const isStartZone = i < N * 0.08 || i > N * 0.90;
      if ((isOuter || isStartZone) && (i % (postStep * 2) === 0)) {
        const fx = p.x + r.x * (side * (barOff + 0.18)), fy = p.y + barH - 0.05, fz = p.z + r.z * (side * (barOff + 0.18));
        if (liveTrackStatic) {
          liveTrackStatic.push({ box: [0.12, fenceH + 0.18, 0.12], color: 0x3b424e, px: fx, py: fy + (fenceH + 0.18) * 0.5, pz: fz, ry: yaw });
        } else {
          dummy.position.set(fx, fy, fz);
          dummy.updateMatrix();
          fencePostMatrices.push(dummy.matrix.clone());
        }
      }
    }
  }
  const barGeo = new THREE.BufferGeometry();
  barGeo.setAttribute('position', new THREE.Float32BufferAttribute(barPos, 3));
  barGeo.setAttribute('uv', new THREE.Float32BufferAttribute(barUv, 2));
  barGeo.setIndex(barIdx);
  barGeo.computeVertexNormals();
  const barMat = new THREE.MeshLambertMaterial({
    map: getBarrierTexture(spline.def.id, theme.kerbA ?? 0xc72926),
    side: THREE.DoubleSide,
  });
  group.add(new THREE.Mesh(barGeo, barMat));

  if (postMatrices.length > 0) {
    const postGeo = new THREE.BoxGeometry(0.14, barH + 0.10, 0.14);
    postGeo.translate(0, (barH + 0.10) * 0.5, 0);
    const posts = new THREE.InstancedMesh(postGeo, new THREE.MeshLambertMaterial({ color: 0x5c6472 }), postMatrices.length);
    for (let i = 0; i < postMatrices.length; i++) posts.setMatrixAt(i, postMatrices[i]);
    posts.instanceMatrix.needsUpdate = true;
    group.add(posts);
  }
  if (fenceIdx.length > 0) {
    const fenceGeo = new THREE.BufferGeometry();
    fenceGeo.setAttribute('position', new THREE.Float32BufferAttribute(fencePos, 3));
    fenceGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fenceUv, 2));
    fenceGeo.setIndex(fenceIdx);
    fenceGeo.computeVertexNormals();
    const fenceMat = new THREE.MeshLambertMaterial({
      map: getCatchFenceTexture(),
      alphaTest: 0.22,
      transparent: false,
      side: THREE.DoubleSide,
    });
    group.add(new THREE.Mesh(fenceGeo, fenceMat));
  }
  if (fencePostMatrices.length > 0) {
    const fpGeo = new THREE.BoxGeometry(0.12, fenceH + 0.18, 0.12);
    fpGeo.translate(0, (fenceH + 0.18) * 0.5, 0);
    const fPosts = new THREE.InstancedMesh(fpGeo, new THREE.MeshLambertMaterial({ color: 0x3b424e }), fencePostMatrices.length);
    for (let i = 0; i < fencePostMatrices.length; i++) fPosts.setMatrixAt(i, fencePostMatrices[i]);
    fPosts.instanceMatrix.needsUpdate = true;
    group.add(fPosts);
  }

  // 4. Textured terrain ground plane + raked gravel/grass/sand run-off strips with drainage channels
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < N; i++) {
    const p = spline.pos[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const groundGeo = new THREE.PlaneGeometry(2400, 2400);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshLambertMaterial({
    map: getGroundTexture(spline.def.id, theme.groundColor ?? 0x5c6e44),
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.set((minX + maxX) * 0.5, -0.22, (minZ + maxZ) * 0.5);
  ground.renderOrder = 14;
  group.add(ground);

  // Textured run-off strips on BOTH sides (UV v=0 inner drainage grate at kerb -> v=1 outer barrier)
  const vergePos = [];
  const vergeUv = [];
  const vergeIdx = [];
  let vv = 0;
  const vergeIn = hw + kerbW;
  const vergeOut = hw + 3.95;
  const uStepVerge = segLen / 4.2;
  for (const side of [-1, 1]) {
    for (let i = 0; i < N; i += 2) {
      const i2 = (i + 2) % N;
      const p1 = spline.pos[i], r1 = spline.right[i];
      const p2 = spline.pos[i2], r2 = spline.right[i2];
      const u0 = (i / 2) * uStepVerge;
      const u1 = u0 + uStepVerge;
      const a0 = [p1.x + r1.x * (side * vergeIn), p1.y - 0.04, p1.z + r1.z * (side * vergeIn)];
      const a1 = [p1.x + r1.x * (side * vergeOut), p1.y - 0.05, p1.z + r1.z * (side * vergeOut)];
      const b0 = [p2.x + r2.x * (side * vergeIn), p2.y - 0.04, p2.z + r2.z * (side * vergeIn)];
      const b1 = [p2.x + r2.x * (side * vergeOut), p2.y - 0.05, p2.z + r2.z * (side * vergeOut)];
      vergePos.push(...a0, ...a1, ...b0, ...b1);
      vergeUv.push(u0, 0, u0, 1, u1, 0, u1, 1);
      if (side > 0) vergeIdx.push(vv, vv + 1, vv + 2, vv + 1, vv + 3, vv + 2);
      else vergeIdx.push(vv, vv + 2, vv + 1, vv + 1, vv + 2, vv + 3);
      vv += 4;
    }
  }
  const vergeGeo = new THREE.BufferGeometry();
  vergeGeo.setAttribute('position', new THREE.Float32BufferAttribute(vergePos, 3));
  vergeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(vergeUv, 2));
  vergeGeo.setIndex(vergeIdx);
  vergeGeo.computeVertexNormals();
  const vergeMat = new THREE.MeshLambertMaterial({
    map: getRunoffTexture(spline.def.id, theme.vergeColor ?? 0x8d8575),
    side: THREE.DoubleSide,
  });
  const vergeMesh = new THREE.Mesh(vergeGeo, vergeMat);
  vergeMesh.renderOrder = 5;
  group.add(vergeMesh);

  // 5. Start / Finish checkered overhead gantry + flags at s = 0 (merged static meshes!)
  const startSmp = spline.sampleAtS(0);
  const gantry = new THREE.Group();
  const gantryYaw = Math.atan2(startSmp.tx, startSmp.tz);
  gantry.position.set(startSmp.x, startSmp.y, startSmp.z);
  gantry.rotation.y = gantryYaw;

  const gantrySolid = [
    { box: [0.80, 4.4, 0.80], color: 0x262c38, px: -(hw + 2.0), py: 2.2 },
    { box: [0.80, 4.4, 0.80], color: 0x262c38, px: hw + 2.0, py: 2.2 },
  ];
  const gantryGlow = [];
  for (let gx = -hw * 0.78; gx <= hw * 0.78 + 0.1; gx += hw * 0.39) {
    gantryGlow.push(
      { box: [1.15, 0.24, 0.42], color: 0xfff3cc, px: gx, py: 4.46, pz: 0.38 },
      { box: [1.15, 0.24, 0.42], color: 0xfff3cc, px: gx, py: 2.94, pz: 0 },
    );
  }
  const beamGeo = new THREE.BoxGeometry((hw + 2.2) * 2, 1.35, 0.85);
  const gantryTex = makeGantryTexture();
  const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ map: gantryTex }));
  beam.position.set(0, 3.65, 0);
  gantry.add(beam);

  const checkFlagMats = [];
  const flagDummy = new THREE.Object3D();
  for (const fx of [-(hw + 2.0), -(hw * 0.45), hw * 0.45, hw + 2.0]) {
    gantrySolid.push({ box: [0.09, 1.8, 0.09], color: 0x262c38, px: fx, py: 4.7 });
    if (Math.abs(fx) > hw) {
      gantrySolid.push({ box: [1.15, 0.70, 0.06], color: 0xf2a93b, px: fx + 0.55, py: 5.1, ry: 0.22 });
    } else {
      flagDummy.position.set(fx + 0.55, 5.1, 0);
      flagDummy.rotation.set(0, 0.22, 0);
      flagDummy.updateMatrix();
      checkFlagMats.push(flagDummy.matrix.clone());
    }
  }
  for (const fx of [-(hw + 1.1), -hw * 0.82, hw * 0.82, hw + 1.1]) {
    gantrySolid.push({ box: [0.09, 1.8, 0.09], color: 0x262c38, px: fx, py: 1.6, pz: -0.45 });
    if (Math.abs(fx) > hw) {
      gantrySolid.push({ box: [1.15, 0.70, 0.06], color: 0xf2a93b, px: fx + (fx < 0 ? 0.52 : -0.52), py: 2.25, pz: -0.45, ry: 0.28 });
    } else {
      flagDummy.position.set(fx + (fx < 0 ? 0.52 : -0.52), 2.25, -0.45);
      flagDummy.rotation.set(0, 0.28, 0);
      flagDummy.updateMatrix();
      checkFlagMats.push(flagDummy.matrix.clone());
    }
  }
  gantry.add(new THREE.Mesh(mergeColoredParts(gantrySolid), new THREE.MeshLambertMaterial({ vertexColors: true })));
  gantry.add(new THREE.Mesh(mergeColoredParts(gantryGlow), new THREE.MeshBasicMaterial({ vertexColors: true })));
  if (checkFlagMats.length > 0) {
    const cfMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.15, 0.70, 0.06),
      new THREE.MeshLambertMaterial({ map: gantryTex }),
      checkFlagMats.length,
    );
    for (let i = 0; i < checkFlagMats.length; i++) cfMesh.setMatrixAt(i, checkFlagMats[i]);
    cfMesh.instanceMatrix.needsUpdate = true;
    gantry.add(cfMesh);
  }
  group.add(gantry);

  // 6. 100m and 50m braking boards ahead of key braking zones (2 draw calls total: merged backs + single atlas faces)
  const boardBackParts = [];
  const facePos = [];
  const faceUv = [];
  const faceIdx = [];
  let bfv = 0;
  for (const frac of spline.def.brakingZones || []) {
    const cornerS = frac * spline.length;
    const cornerSmp = spline.sampleAtS(cornerS);
    const outerSide = cornerSmp.curvature >= 0 ? -1 : 1;
    for (const [dist, slot] of [[100, 0], [50, 1]]) {
      const smp = spline.sampleAtS(cornerS - dist);
      const off = outerSide * (hw + 2.3);
      const bx = smp.x + smp.rx * off;
      const by = smp.y + 1.55;
      const bz = smp.z + smp.rz * off;
      const yaw = Math.atan2(-smp.tx, -smp.tz);
      boardBackParts.push({ box: [2.1, 1.5, 0.12], color: 0x262c38, px: bx, py: by, pz: bz, ry: yaw });
      const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
      const nx = sinY * 0.068, nz = cosY * 0.068;
      const rx = cosY * 1.05, rz = -sinY * 1.05;
      const v0 = slot === 0 ? 0.5 : 0.0;
      const v1 = slot === 0 ? 1.0 : 0.5;
      facePos.push(
        bx - rx + nx, by - 0.75, bz - rz + nz,
        bx + rx + nx, by - 0.75, bz + rz + nz,
        bx - rx + nx, by + 0.75, bz - rz + nz,
        bx + rx + nx, by + 0.75, bz + rz + nz,
      );
      faceUv.push(0, v0, 1, v0, 0, v1, 1, v1);
      faceIdx.push(bfv, bfv + 1, bfv + 2, bfv + 1, bfv + 3, bfv + 2);
      bfv += 4;
    }
  }
  if (boardBackParts.length > 0) {
    if (liveTrackStatic) {
      for (let i = 0; i < boardBackParts.length; i++) liveTrackStatic.push(boardBackParts[i]);
    } else {
      group.add(new THREE.Mesh(mergeColoredParts(boardBackParts), new THREE.MeshLambertMaterial({ vertexColors: true })));
    }
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.Float32BufferAttribute(facePos, 3));
    fGeo.setAttribute('uv', new THREE.Float32BufferAttribute(faceUv, 2));
    fGeo.setIndex(faceIdx);
    fGeo.computeVertexNormals();
    group.add(new THREE.Mesh(fGeo, new THREE.MeshLambertMaterial({ map: getBrakingBoardAtlas() })));
  }
  if (liveTrackStatic && liveTrackStatic.length > 0) {
    const stGeo = mergeColoredParts(liveTrackStatic);
    stGeo.computeBoundingSphere();
    group.add(new THREE.Mesh(stGeo, new THREE.MeshLambertMaterial({ vertexColors: true })));
  }

  return group;
}
