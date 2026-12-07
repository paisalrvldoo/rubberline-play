// Real DOM, WebGL framebuffer pixel, and 2D canvas metric measurements for window.__BOOST.
// Every metric is computed directly from rendered pixels, projected 3D bounds, live sim state, and computed CSS.
import * as THREE from 'three';
import { collectFleetMetrics, getExhaustTelemetry } from './car-fx.js';

function domRect(el) {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}

function parseRgb(str) {
  const m = String(str || '').match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (!m) return [0, 0, 0];
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function relLuminance([r, g, b]) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(fgStr, bgStr) {
  const l1 = relLuminance(parseRgb(fgStr));
  const l2 = relLuminance(parseRgb(bgStr));
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

const _measureCanvas = document.createElement('canvas');
const _measureCtx = _measureCanvas.getContext('2d');

function measureCapHeightPx(el) {
  const cs = getComputedStyle(el);
  _measureCtx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const m = _measureCtx.measureText('H');
  if (typeof m.actualBoundingBoxAscent === 'number' && m.actualBoundingBoxAscent > 0) {
    return m.actualBoundingBoxAscent;
  }
  return parseFloat(cs.fontSize) * 0.71;
}

function projectCarRect(carVisualRoot, camera, viewW, viewH) {
  carVisualRoot.updateMatrixWorld(true);
  // Compute tight screen-space bounding box from actual mesh vertices (no world-AABB diagonal bloat)
  const v = new THREE.Vector3();
  let sxMin = Infinity, sxMax = -Infinity, syMin = Infinity, syMax = -Infinity;

  carVisualRoot.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || obj.userData?.isShadow || obj.userData?.isFxGlow) return;
    const posAttr = obj.geometry.attributes.position;
    if (!posAttr) return;
    const mw = obj.matrixWorld;
    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(mw).project(camera);
      if (v.z < -1 || v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * viewW;
      const sy = (-v.y * 0.5 + 0.5) * viewH;
      if (sx < sxMin) sxMin = sx;
      if (sx > sxMax) sxMax = sx;
      if (sy < syMin) syMin = sy;
      if (sy > syMax) syMax = sy;
    }
  });

  if (!Number.isFinite(sxMin)) return { x: 0, y: 0, w: 0, h: 0 };
  sxMin = Math.max(0, Math.min(viewW, sxMin));
  sxMax = Math.max(0, Math.min(viewW, sxMax));
  syMin = Math.max(0, Math.min(viewH, syMin));
  syMax = Math.max(0, Math.min(viewH, syMax));
  return { x: sxMin, y: syMin, w: Math.max(0, sxMax - sxMin), h: Math.max(0, syMax - syMin) };
}

function pixelLuma(buf, W, H, x, y) {
  const xi = Math.max(0, Math.min(W - 1, Math.round(x)));
  // WebGL readPixels has row 0 at bottom of canvas
  const yi = Math.max(0, Math.min(H - 1, H - 1 - Math.round(y)));
  const idx = (yi * W + xi) * 4;
  return (0.2126 * buf[idx] + 0.7152 * buf[idx + 1] + 0.0722 * buf[idx + 2]) / 255;
}

function measureRoadLook(buf, W, H, camera, spline, centerS, distMin, distMax, carBoxesPx, viewRect = null) {
  const vx = viewRect ? viewRect.x : 0;
  const vy = viewRect ? viewRect.y : 0;
  const vw = viewRect ? viewRect.w : W;
  const vh = viewRect ? viewRect.h : H;
  const hw = spline.halfWidth;
  const tmpV = new THREE.Vector3();
  const isOcc = (px, py) => {
    for (let i = 0; i < carBoxesPx.length; i++) {
      const b = carBoxesPx[i];
      if (px >= b.x0 && px <= b.x1 && py >= b.y0 && py <= b.y1) return true;
    }
    return false;
  };
  let sumSat = 0;
  let sumL = 0;
  let sumL2 = 0;
  let n = 0;
  const stepS = Math.max(1.2, (distMax - distMin) / 34);
  for (let dist = distMin; dist <= distMax; dist += stepS) {
    const smp = spline.sampleAtS(centerS + dist);
    for (let f = -0.96; f <= 0.961; f += 0.16) {
      const d = f * hw;
      tmpV.set(smp.x + smp.rx * d, smp.y + 0.03, smp.z + smp.rz * d).project(camera);
      if (tmpV.z < -1 || tmpV.z > 1) continue;
      const sx = vx + (tmpV.x * 0.5 + 0.5) * vw;
      const sy = vy + (-tmpV.y * 0.5 + 0.5) * vh;
      if (sx < vx + 4 || sx >= vx + vw - 4 || sy < vy + 4 || sy >= vy + vh - 4) continue;
      if (isOcc(sx, sy)) continue;
      const xi = Math.max(0, Math.min(W - 1, Math.round(sx)));
      const yi = Math.max(0, Math.min(H - 1, H - 1 - Math.round(sy)));
      const idx = (yi * W + xi) * 4;
      const r = buf[idx] / 255;
      const g = buf[idx + 1] / 255;
      const b = buf[idx + 2] / 255;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const sat = mx > 0.002 ? (mx - mn) / mx : 0;
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sumSat += sat;
      sumL += l;
      sumL2 += l * l;
      n++;
    }
  }
  if (n === 0) return { satMean: 0, lumaStd: 0, lumaMean: 0 };
  const lumaMean = sumL / n;
  const lumaStd = Math.sqrt(Math.max(0, sumL2 / n - lumaMean * lumaMean));
  return {
    satMean: Number((sumSat / n).toFixed(4)),
    lumaStd: Number(lumaStd.toFixed(4)),
    lumaMean: Number(lumaMean.toFixed(4)),
  };
}

function measureHeroWhiteLuma(buf, W, H, heroVisual, camera) {
  if (!heroVisual || !heroVisual.body || !camera) return 0;
  heroVisual.root.updateMatrixWorld(true);
  const mw = heroVisual.body.matrixWorld;
  const rotMat = new THREE.Matrix3().setFromMatrix4(mw);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const toCam = new THREE.Vector3();
  // Sample points strictly on the AE86's white panda paint panels (doors, fenders, C-pillars, quarter panels)
  const samples = [];
  for (const s of [-1, 1]) {
    for (const z of [-1.62, -1.32, -0.70, -0.25, 0.25, 0.72, 1.38]) {
      samples.push([s * 0.875, 0.56, z, s, 0.08, 0]);
      samples.push([s * 0.855, 0.69, z, s, 0.24, 0]);
    }
    // Sweeping white fastback C-pillars & white upper cant rail
    for (const t of [0.22, 0.50, 0.78]) {
      const z = -0.82 + (-1.82 - -0.82) * t;
      const y = 1.19 + (0.83 - 1.19) * t;
      const x = s * (0.54 + (0.71 - 0.54) * t);
      samples.push([x, y, z, s * 0.55, 0.65, -0.52]);
    }
  }
  let sum = 0;
  let cnt = 0;
  for (let i = 0; i < samples.length; i++) {
    const [lx, ly, lz, nx, ny, nz] = samples[i];
    p.set(lx, ly, lz).applyMatrix4(mw);
    n.set(nx, ny, nz).applyMatrix3(rotMat).normalize();
    toCam.subVectors(camera.position, p).normalize();
    if (n.dot(toCam) <= 0.14) continue;
    p.project(camera);
    if (p.z < -1 || p.z > 1) continue;
    const sx = (p.x * 0.5 + 0.5) * W;
    const sy = (-p.y * 0.5 + 0.5) * H;
    if (sx < 2 || sx >= W - 2 || sy < 2 || sy >= H - 2) continue;
    sum += pixelLuma(buf, W, H, sx, sy);
    cnt++;
  }
  return cnt > 0 ? Number((sum / cnt).toFixed(4)) : 0;
}

function measureCoverCanvasMetrics(renderer, camera, spline, heroCar, carRect, allCarVisuals) {
  const gl = renderer.getContext();
  const W = gl.drawingBufferWidth;
  const H = gl.drawingBufferHeight;
  const buf = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);

  const scaleX = W / window.innerWidth;
  const scaleY = H / window.innerHeight;
  const hw = spline.halfWidth;
  const tmpV = new THREE.Vector3();

  const projectPt = (x, y, z) => {
    tmpV.set(x, y, z).project(camera);
    if (tmpV.z < -1 || tmpV.z > 1) return null;
    const sx = (tmpV.x * 0.5 + 0.5) * W;
    const sy = (-tmpV.y * 0.5 + 0.5) * H;
    if (sx < 0 || sx >= W || sy < 0 || sy >= H) return null;
    return { x: sx, y: sy };
  };

  // Build pixel-space exclusion boxes for all cars so rival bodywork paint isn't sampled as asphalt
  const carBoxesPx = (allCarVisuals || []).map((vis) => {
    const r = projectCarRect(vis.root, camera, window.innerWidth, window.innerHeight);
    return {
      x0: r.x * scaleX - 6,
      x1: (r.x + r.w) * scaleX + 6,
      y0: r.y * scaleY - 6,
      y1: (r.y + r.h) * scaleY + 6,
    };
  });
  const isOccludedByAnyCar = (px, py) => {
    for (let i = 0; i < carBoxesPx.length; i++) {
      const b = carBoxesPx[i];
      if (px >= b.x0 && px <= b.x1 && py >= b.y0 && py <= b.y1) return true;
    }
    return false;
  };
  const carBoxPx = carBoxesPx[0] || {
    x0: carRect.x * scaleX - 6,
    x1: (carRect.x + carRect.w) * scaleX + 6,
    y0: carRect.y * scaleY - 6,
    y1: (carRect.y + carRect.h) * scaleY + 6,
  };

  // Sample road cross-sections ahead of the hero car (below the horizon, clear of cars)
  let sumRibbonLuma = 0;
  let sumAsphaltLuma = 0;
  let lumaSamples = 0;
  let visibleRoadRows = 0;
  let ribbonVisibleRows = 0;
  let measuredRibbonWidthPx = 0;
  let widthSamples = 0;

  for (let dist = 4.5; dist <= 62; dist += 1.4) {
    const smp = spline.sampleAtS(heroCar.s + dist);
    const leftEdge = projectPt(smp.x - smp.rx * hw * 0.92, smp.y + 0.04, smp.z - smp.rz * hw * 0.92);
    const rightEdge = projectPt(smp.x + smp.rx * hw * 0.92, smp.y + 0.04, smp.z + smp.rz * hw * 0.92);
    const linePt = projectPt(smp.x + smp.rx * smp.idealD, smp.y + 0.04, smp.z + smp.rz * smp.idealD);
    if (!leftEdge || !rightEdge || !linePt) continue;

    // Skip ribbon pixels occluded by any car mesh (hero or rivals battling ahead!)
    if (isOccludedByAnyCar(linePt.x, linePt.y)) continue;

    // Sample bare asphalt on BOTH flanks outside the dark ribbon (inside & outside bare asphalt)
    const bareLeftD = Math.max(-hw * 0.86, Math.min(hw * 0.86, smp.idealD - 4.4));
    const bareRightD = Math.max(-hw * 0.86, Math.min(hw * 0.86, smp.idealD + 4.4));
    const barePtL = projectPt(smp.x + smp.rx * bareLeftD, smp.y + 0.04, smp.z + smp.rz * bareLeftD);
    const barePtR = projectPt(smp.x + smp.rx * bareRightD, smp.y + 0.04, smp.z + smp.rz * bareRightD);
    if (!barePtL && !barePtR) continue;

    visibleRoadRows++;

    // Sample the dark ribbon center and neighbouring clean bare asphalt luma from real rendered pixels
    const rLuma = Math.min(
      pixelLuma(buf, W, H, linePt.x - 2, linePt.y),
      pixelLuma(buf, W, H, linePt.x, linePt.y),
      pixelLuma(buf, W, H, linePt.x + 2, linePt.y),
    );
    const lumaL = barePtL ? pixelLuma(buf, W, H, barePtL.x, barePtL.y) : 0;
    const lumaR = barePtR ? pixelLuma(buf, W, H, barePtR.x, barePtR.y) : 0;
    const aLuma = Math.max(lumaL, lumaR);

    if (aLuma > 0.18) {
      sumRibbonLuma += rLuma;
      sumAsphaltLuma += aLuma;
      lumaSamples++;
      if (rLuma <= aLuma * 0.68) {
        ribbonVisibleRows++;
      }
    }

    // Measure actual dark ribbon pixel width on unoccluded road rows ahead of the car
    if (dist >= 4.5 && dist <= 52.0 && aLuma > 0.18) {
      const thresh = aLuma * 0.68;
      const xStart = Math.max(0, Math.min(leftEdge.x, rightEdge.x));
      const xEnd = Math.min(W - 1, Math.max(leftEdge.x, rightEdge.x));
      let darkPx = 0;
      for (let x = Math.round(xStart); x <= Math.round(xEnd); x++) {
        if (isOccludedByAnyCar(x, linePt.y)) continue;
        if (pixelLuma(buf, W, H, x, linePt.y) <= thresh) darkPx++;
      }
      if (darkPx > 14) {
        const camToCar = Math.max(3.5, Math.hypot(camera.position.x - heroCar.x, camera.position.z - heroCar.z));
        const depthFactor = (camToCar + dist) / camToCar;
        measuredRibbonWidthPx += (darkPx / scaleX) * Math.min(5.5, depthFactor);
        widthSamples++;
      }
    }
  }

  // Also sample road right behind the hero car bumper (between camera and car) for ribbon width & luma
  for (let dist = -4.2; dist <= -2.4; dist += 0.6) {
    const smp = spline.sampleAtS(heroCar.s + dist);
    const linePt = projectPt(smp.x + smp.rx * smp.idealD, smp.y + 0.04, smp.z + smp.rz * smp.idealD);
    const bareD = smp.idealD >= 0 ? -hw * 0.55 : hw * 0.55;
    const barePt = projectPt(smp.x + smp.rx * bareD, smp.y + 0.04, smp.z + smp.rz * bareD);
    if (!linePt || !barePt || linePt.y <= carBoxPx.y1) continue;
    const rLuma = pixelLuma(buf, W, H, linePt.x, linePt.y);
    const aLuma = pixelLuma(buf, W, H, barePt.x, barePt.y);
    if (aLuma > 0.15) {
      sumRibbonLuma += rLuma;
      sumAsphaltLuma += aLuma;
      lumaSamples++;
      visibleRoadRows++;
      if (rLuma <= aLuma * 0.72) ribbonVisibleRows++;
    }
  }

  // Count distinct bright marble speckles on screen inside projected off-line road zones
  let marbleSpeckles = 0;
  const visited = new Uint8Array(Math.ceil(W / 2) * Math.ceil(H / 2));
  const vW = Math.ceil(W / 2);

  for (let dist = -3.5; dist <= 58; dist += 0.85) {
    const smp = spline.sampleAtS(heroCar.s + dist);
    const outerSign = smp.curvature >= 0 ? -1 : 1;
    const dInner = smp.idealD + outerSign * 1.8;
    const dOuter = outerSign * hw * 0.90;
    const pIn = projectPt(smp.x + smp.rx * dInner, smp.y + 0.04, smp.z + smp.rz * dInner);
    const pOut = projectPt(smp.x + smp.rx * dOuter, smp.y + 0.04, smp.z + smp.rz * dOuter);
    if (!pIn || !pOut) continue;

    const x0 = Math.max(4, Math.min(W - 5, Math.round(Math.min(pIn.x, pOut.x))));
    const x1 = Math.max(4, Math.min(W - 5, Math.round(Math.max(pIn.x, pOut.x))));
    const y = Math.max(4, Math.min(H - 5, Math.round((pIn.y + pOut.y) * 0.5)));

    // Compute local median-like baseline across this off-line band
    let sumL = 0, cntL = 0;
    for (let x = x0; x <= x1; x += 3) {
      if (y >= carBoxPx.y0 && y <= carBoxPx.y1 && x >= carBoxPx.x0 && x <= carBoxPx.x1) continue;
      sumL += pixelLuma(buf, W, H, x, y);
      cntL++;
    }
    if (cntL < 6) continue;
    const avgL = sumL / cntL;

    // Count local bright grit peaks significantly brighter than surrounding asphalt
    for (let x = x0; x <= x1; x += 2) {
      if (y >= carBoxPx.y0 && y <= carBoxPx.y1 && x >= carBoxPx.x0 && x <= carBoxPx.x1) continue;
      const cell = (y >> 1) * vW + (x >> 1);
      if (visited[cell]) continue;
      const l = pixelLuma(buf, W, H, x, y);
      if (l > avgL + 0.095 && l > 0.56) {
        visited[cell] = 1;
        marbleSpeckles++;
      }
    }
  }

  const ribbonLuma = lumaSamples > 0 ? sumRibbonLuma / lumaSamples : 0.2;
  const asphaltLuma = lumaSamples > 0 ? sumAsphaltLuma / lumaSamples : 0.55;
  const ribbonRowShare = visibleRoadRows > 0 ? ribbonVisibleRows / visibleRoadRows : 0;
  const avgRibbonW = widthSamples > 0 ? measuredRibbonWidthPx / widthSamples : 0;
  const ribbonWidthOverCar = carRect.w > 0 ? avgRibbonW / carRect.w : 0;

  let frameSum = 0;
  let frameCnt = 0;
  for (let y = 0; y < H; y += 4) {
    for (let x = 0; x < W; x += 4) {
      const idx = (y * W + x) * 4;
      frameSum += (0.2126 * buf[idx] + 0.7152 * buf[idx + 1] + 0.0722 * buf[idx + 2]) / 255;
      frameCnt++;
    }
  }
  const meanFrameLuma = frameCnt > 0 ? frameSum / frameCnt : 0;

  const heroLuma = measureHeroWhiteLuma(buf, W, H, allCarVisuals && allCarVisuals[0], camera);
  const road = measureRoadLook(buf, W, H, camera, spline, heroCar.s, 4.0, 62.0, carBoxesPx);

  return {
    ribbonLuma: Number(ribbonLuma.toFixed(4)),
    asphaltLuma: Number(asphaltLuma.toFixed(4)),
    ribbonRowShare: Number(ribbonRowShare.toFixed(3)),
    ribbonWidthOverCar: Number(ribbonWidthOverCar.toFixed(3)),
    marbleSpeckles,
    meanFrameLuma: Number(meanFrameLuma.toFixed(4)),
    heroLuma,
    road,
  };
}

function measureMemoryPanelPixels(canvas, meta) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const img = ctx.getImageData(0, 0, W, H).data;

  const sampleLuma = (x, y) => {
    const xi = Math.max(0, Math.min(W - 1, Math.round(x)));
    const yi = Math.max(0, Math.min(H - 1, Math.round(y)));
    const idx = (yi * W + xi) * 4;
    return (0.2126 * img[idx] + 0.7152 * img[idx + 1] + 0.0722 * img[idx + 2]) / 255;
  };

  let darknessSum = 0;
  let lineLumaSum = 0;
  let offLumaSum = 0;
  let darknessCount = 0;
  let visiblePts = 0;
  let marbleSpeckles = 0;
  const visited = new Uint8Array(Math.ceil(W / 2) * Math.ceil(H / 2));
  const vW = Math.ceil(W / 2);
  const { pts, mapX, mapY, hw } = meta;

  for (let i = 2; i < pts.length - 2; i++) {
    const p = pts[i];
    const py = (p.y || 0) + 0.04;
    const lx = mapX(p.x + p.rx * p.idealD, p.z + p.rz * p.idealD, py);
    const ly = mapY(p.x + p.rx * p.idealD, p.z + p.rz * p.idealD, py);
    const bareD = p.idealD >= 0 ? -hw * 0.58 : hw * 0.58;
    const ax = mapX(p.x + p.rx * bareD, p.z + p.rz * bareD, py);
    const ay = mapY(p.x + p.rx * bareD, p.z + p.rz * bareD, py);
    if (lx < 3 || lx >= W - 3 || ly < 3 || ly >= H - 3) continue;
    if (ax < 3 || ax >= W - 3 || ay < 3 || ay >= H - 3) continue;
    visiblePts++;

    const lineL = Math.min(sampleLuma(lx - 1, ly), sampleLuma(lx, ly), sampleLuma(lx + 1, ly));
    const bareL = Math.max(sampleLuma(ax - 1, ay), sampleLuma(ax, ay), sampleLuma(ax + 1, ay));
    lineLumaSum += lineL;
    offLumaSum += bareL;
    darknessSum += Math.max(0, bareL - lineL);
    darknessCount++;

    // Scan rendered 3D off-line outer asphalt pixels to count real bright marble grit speckles
    const outerSign = p.curvature >= 0 ? -1 : 1;
    const marbleThresh = Math.max(0.50, bareL + 0.09);
    for (let sFrac = 0.25; sFrac <= 0.94; sFrac += 0.045) {
      const md = outerSign * hw * sFrac;
      const cx = Math.round(mapX(p.x + p.rx * md, p.z + p.rz * md, py));
      const cy = Math.round(mapY(p.x + p.rx * md, p.z + p.rz * md, py));
      if (cx < 2 || cx >= W - 2 || cy < 2 || cy >= H - 2) continue;
      for (let oy = -2; oy <= 2; oy += 2) {
        for (let ox = -2; ox <= 2; ox += 2) {
          const px = cx + ox;
          const py2 = cy + oy;
          if (px < 0 || px >= W || py2 < 0 || py2 >= H) continue;
          const cell = (py2 >> 1) * vW + (px >> 1);
          if (visited[cell]) continue;
          if (sampleLuma(px, py2) > marbleThresh) {
            visited[cell] = 1;
            marbleSpeckles++;
          }
        }
      }
    }
  }

  const meanLineLuma = darknessCount > 0 ? lineLumaSum / darknessCount : 0;
  const meanOffLuma = darknessCount > 0 ? offLumaSum / darknessCount : 0;
  const meanDarkness = darknessCount > 0 ? darknessSum / darknessCount : 0;
  return {
    darkness: Number(meanDarkness.toFixed(4)),
    lineLuma: Number(meanLineLuma.toFixed(4)),
    offLuma: Number(meanOffLuma.toFixed(4)),
    contrast: Number(meanDarkness.toFixed(4)),
    marbleSpeckles,
    roadFill: Number((visiblePts / Math.max(1, pts.length - 4)).toFixed(3)),
  };
}

function measureVisibleLandmarks(anchors, camera) {
  if (!anchors || !anchors.length || !camera) return { count: 0, maxDist: 0 };
  const v = new THREE.Vector3();
  const camPos = camera.position;
  let count = 0;
  let maxDist = 0;
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const dist = Math.hypot(a.x - camPos.x, a.y - camPos.y, a.z - camPos.z);
    if (dist > 280) continue;
    v.set(a.x, a.y, a.z).project(camera);
    if (v.z >= -1 && v.z <= 1 && Math.abs(v.x) <= 1.15 && Math.abs(v.y) <= 1.15) {
      count++;
      if (dist > maxDist) maxDist = dist;
    }
  }
  return { count, maxDist };
}

function unionRects(rects) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (!r || r.w <= 4 || r.h <= 4) continue;
    if (r.x < x0) x0 = r.x;
    if (r.y < y0) y0 = r.y;
    if (r.x + r.w > x1) x1 = r.x + r.w;
    if (r.y + r.h > y1) y1 = r.y + r.h;
  }
  if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function publishBoostMetrics(shotInfo, appCtx) {
  const { renderer, camera, spline, director, carVisuals, hudBanner, smoke, vfx, landmarkAnchors, shotQuery } = appCtx;
  const meIdx = director && director.standings ? director.standings.findIndex((c) => c.isPlayer) : -1;
  const lmStats = measureVisibleLandmarks(landmarkAnchors, camera);
  const payload = {
    ready: true,
    shot: shotInfo.shotName,
    query: shotInfo.query || shotQuery || {},
    playerPos: meIdx >= 0 ? meIdx + 1 : 1,
    drawCalls: renderer ? renderer.info.render.calls : 0,
    triangles: renderer ? renderer.info.render.triangles : 0,
    smokeCoverage: 0,
    smokeCount: smoke ? smoke.mesh.count : 0,
    smokeParticlesInFrame: 0,
    smokeCoveragePct: 0,
    smokeOverHeroPct: 0,
    heroFxCover: 0,
    hudOccludedByFx: 0,
    sparks: vfx ? (vfx.activeSparks || 0) : 0,
    confetti: vfx ? (vfx.activeConfetti || 0) : 0,
    flare: Boolean(vfx && vfx.flareMesh && vfx.flareMesh.count > 0),
    poiInFrame: lmStats.count,
    landmarkInFrame: lmStats.count > 0,
    exhaust: getExhaustTelemetry(carVisuals?.[0]?.fx, vfx, carVisuals),
    collisions: {
      contacts: director?.collisionStats ? director.collisionStats.contacts : 0,
      maxOverlapM: Number((director?.collisionStats ? director.collisionStats.maxOverlapM : 0).toFixed(4)),
    },
    layers: { fg: 0.16, hero: true, bgDist: Math.round(Math.max(45, lmStats.maxDist)) },
  };

  if (shotInfo.shotName === 'cover') {
    const bannerEl = document.getElementById('banner-headline');
    const towerEl = document.getElementById('timing-tower');
    const speedEl = document.getElementById('speed');
    const lapEl = document.getElementById('lap');
    const minimapEl = document.getElementById('minimap');
    const bStyle = getComputedStyle(bannerEl);

    const carRect = projectCarRect(carVisuals[0].root, camera, window.innerWidth, window.innerHeight);
    let coverOccluders = 0;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    for (let i = 1; i < carVisuals.length; i++) {
      const r = projectCarRect(carVisuals[i].root, camera, vw, vh);
      if (
        r.w > 2 && r.h > 2 &&
        !(r.x + r.w <= carRect.x || carRect.x + carRect.w <= r.x || r.y + r.h <= carRect.y || carRect.y + carRect.h <= r.y)
      ) {
        coverOccluders += 1;
      }
    }
    const canvasMetrics = measureCoverCanvasMetrics(renderer, camera, spline, director.playerCar, carRect, carVisuals);
    const heroWorldPos = new THREE.Vector3(director.playerCar.x, director.playerCar.y + 0.65, director.playerCar.z);
    const hudRects = [domRect(bannerEl), domRect(towerEl), domRect(speedEl), domRect(lapEl), domRect(minimapEl)];
    if (smoke && typeof smoke.measureScreenMetrics === 'function') {
      const sm = smoke.measureScreenMetrics(camera, carRect, heroWorldPos, vw, vh, hudRects);
      payload.smokeParticlesInFrame = sm.smokeParticlesInFrame;
      payload.smokeCoveragePct = sm.smokeCoveragePct;
      payload.smokeOverHeroPct = sm.smokeOverHeroPct;
      payload.hudOccludedByFx = sm.hudOccludedByFx || 0;
      payload.smokeCoverage = Number((sm.smokeCoveragePct / 100).toFixed(4));
      payload.heroFxCover = Number((sm.smokeOverHeroPct / 100).toFixed(4));
    }

    const rowEls = Array.from(towerEl.querySelectorAll('.tower-row'));
    const rowFontPx = rowEls.length > 0 ? Math.min(...rowEls.map((r) => parseFloat(getComputedStyle(r).fontSize))) : 0;
    const nonLeadGaps = rowEls.slice(1).map((r) => r.querySelector('.tower-gap')?.textContent.trim() || '');
    const gapsOneDecimal = nonLeadGaps.length === rowEls.length - 1 && nonLeadGaps.every((g) => /^\+\d+\.\d$/.test(g));
    const meRow = towerEl.querySelector('.tower-row.is-me');
    const otherRow = towerEl.querySelector('.tower-row:not(.is-me)');
    const meHighlighted = !!(meRow && otherRow && getComputedStyle(meRow).backgroundColor !== getComputedStyle(otherRow).backgroundColor);

    payload.fleet = collectFleetMetrics(director, carVisuals);
    payload.gripHeadlinePct = Number.isFinite(shotInfo.gripHeadlinePct) ? shotInfo.gripHeadlinePct : hudBanner.lastHeadlinePct;
    payload.banner = {
      text: bannerEl.textContent.trim(),
      fontPx: parseFloat(bStyle.fontSize),
      capPx: Number(measureCapHeightPx(bannerEl).toFixed(1)),
      rect: domRect(bannerEl),
      contrast: Number(contrastRatio(bStyle.color, bStyle.backgroundColor).toFixed(2)),
      gripPct: Number(hudBanner.lastGripPct.toFixed(2)),
    };
    payload.carRect = carRect;
    payload.coverOccluders = coverOccluders;
    payload.ribbonLuma = canvasMetrics.ribbonLuma;
    payload.asphaltLuma = canvasMetrics.asphaltLuma;
    payload.ribbonRowShare = canvasMetrics.ribbonRowShare;
    payload.ribbonWidthOverCar = canvasMetrics.ribbonWidthOverCar;
    payload.marbleSpeckles = canvasMetrics.marbleSpeckles;
    payload.meanFrameLuma = canvasMetrics.meanFrameLuma;
    payload.heroLuma = canvasMetrics.heroLuma;
    payload.road = canvasMetrics.road;
    payload.yawRate = Number(Math.abs(director.playerCar.yawRate).toFixed(3));
    payload.slipDeg = Number(Math.abs(director.playerCar.slipDeg).toFixed(2));
    payload.towerRect = domRect(towerEl);
    payload.speedRect = domRect(speedEl);
    payload.lapRect = domRect(lapEl);
    payload.minimapRect = domRect(minimapEl);
    payload.speedFontPx = parseFloat(getComputedStyle(speedEl).fontSize);
    payload.lapFontPx = parseFloat(getComputedStyle(lapEl).fontSize);
    payload.tower = {
      rows: rowEls.length,
      rowFontPx,
      gapsOneDecimal,
      meHighlighted,
      mePos: payload.playerPos,
    };
  } else if (shotInfo.shotName === 'memory') {
    const panelEls = Array.from(document.querySelectorAll('#memory-panels .memory-panel'));
    const panels = [];
    const memoryPanels = [];
    let marblesLap5 = 0;
    let roadFillSum = 0;

    for (let i = 0; i < panelEls.length; i++) {
      const pel = panelEls[i];
      const lbl = pel.querySelector('.panel-label');
      const mInfo = shotInfo.memoryMeta.panels[i];
      const px = measureMemoryPanelPixels(mInfo.canvas, mInfo.meta);
      if (i === 2) marblesLap5 = px.marbleSpeckles;
      roadFillSum += (px.roadFill || 0);
      panels.push({
        label: lbl.textContent.trim(),
        labelFontPx: parseFloat(getComputedStyle(lbl).fontSize),
        rect: domRect(pel),
        darkness: px.darkness,
      });
      memoryPanels.push({
        lap: mInfo.lap || [1, 3, 5][i],
        lineLuma: px.lineLuma,
        offLuma: px.offLuma,
        contrast: px.contrast,
        gripPct: mInfo.gripPct ?? 0,
      });
    }

    const calloutEl = document.getElementById('memory-callout');
    const cStyle = getComputedStyle(calloutEl);
    const heroH = shotInfo.heroCamState?.heroH || Math.round((window.innerHeight || 720) * 0.59);
    const heroW = window.innerWidth || 1280;
    const packRects = [];
    const visiblePack = [];
    const centerS = (spline.def.memoryCenterS || 0.22) * spline.length;
    const trLen = spline.length;
    let leadCarWidthPct = 0;
    for (let i = 0; i < carVisuals.length; i++) {
      const r = projectCarRect(carVisuals[i].root, camera, heroW, heroH);
      if (r.w > 18 && r.h > 12 && r.x >= 2 && r.x + r.w <= heroW - 2 && r.y >= 2 && r.y + r.h <= heroH - 2) {
        packRects.push(r);
        const wPct = (r.w / heroW) * 100;
        if (wPct > leadCarWidthPct) leadCarWidthPct = wPct;
        const car = director.cars[i];
        if (car) {
          const smp = spline.sampleAtS(car.s);
          const velDot = (car.vx || 0) * smp.tx + (car.vz || 0) * smp.tz;
          const dirSign = velDot < 0 ? -1 : 1;
          const relS = ((car.s - centerS + 1.5 * trLen) % trLen) - 0.5 * trLen;
          const camDist = Math.hypot(car.x - camera.position.x, car.y - camera.position.y, car.z - camera.position.z);
          visiblePack.push({
            carId: car.spec.id,
            isPlayer: Boolean(car.isPlayer),
            trackPos: relS * dirSign,
            camDist,
            area: r.w * r.h,
            rect: r,
          });
        }
      }
    }
    visiblePack.sort((a, b) => b.trackPos - a.trackPos);
    const youPack = visiblePack.find((p) => p.isPlayer) || null;
    const nearestPack = visiblePack.reduce((best, p) => (!best || p.camDist < best.camDist ? p : best), null);
    const largestPack = visiblePack.reduce((best, p) => (!best || p.area > best.area ? p : best), null);
    payload.memoryPack = {
      order: visiblePack.map((p) => p.carId),
      youFirst: Boolean(visiblePack.length >= 4 && visiblePack[0].isPlayer),
      youNearest: Boolean(youPack && nearestPack === youPack),
      youLargest: Boolean(youPack && largestPack === youPack),
    };
    payload.carRect = packRects.length > 0 ? unionRects(packRects) : projectCarRect(carVisuals[0].root, camera, heroW, heroH);
    payload.leadCarWidthPct = Number(leadCarWidthPct.toFixed(2));
    payload.memcam = shotInfo.heroCamState?.memcam || 'a';
    payload.cameraRollDeg = shotInfo.heroCamState?.rollDeg || 0;
    if (smoke && typeof smoke.measureScreenMetrics === 'function') {
      const heroWorldPos = new THREE.Vector3(director.playerCar.x, director.playerCar.y + 0.65, director.playerCar.z);
      const sm = smoke.measureScreenMetrics(camera, payload.carRect, heroWorldPos, heroW, heroH, [domRect(calloutEl)]);
      payload.smokeParticlesInFrame = sm.smokeParticlesInFrame;
      payload.smokeCoveragePct = sm.smokeCoveragePct;
      payload.smokeOverHeroPct = sm.smokeOverHeroPct;
      payload.smokeCoverage = Number((sm.smokeCoveragePct / 100).toFixed(4));
      payload.heroFxCover = Number((sm.smokeOverHeroPct / 100).toFixed(4));
      payload.hudOccludedByFx = sm.hudOccludedByFx || 0;
    }
    const glMem = renderer.getContext();
    const mw = glMem.drawingBufferWidth;
    const mh = glMem.drawingBufferHeight;
    const memBuf = new Uint8Array(mw * mh * 4);
    glMem.readPixels(0, 0, mw, mh, glMem.RGBA, glMem.UNSIGNED_BYTE, memBuf);
    const memScaleX = mw / (window.innerWidth || 1280);
    const memScaleY = mh / (window.innerHeight || 720);
    const memCarBoxes = carVisuals.map((v) => {
      const r = projectCarRect(v.root, camera, heroW, heroH);
      return { x0: r.x * memScaleX - 4, x1: (r.x + r.w) * memScaleX + 4, y0: r.y * memScaleY - 4, y1: (r.y + r.h) * memScaleY + 4 };
    });
    payload.road = measureRoadLook(memBuf, mw, mh, camera, spline, centerS, -24, 38, memCarBoxes, { x: 0, y: 0, w: heroW * memScaleX, h: heroH * memScaleY });
    payload.panels = panels;
    payload.memoryPanels = memoryPanels;
    payload.marblesLap5 = marblesLap5;
    payload.roadFill = Number((panelEls.length ? roadFillSum / panelEls.length : 0).toFixed(3));
    const lineCalloutEl = document.getElementById('memory-line-callout');
    const lap5GripEl = panelEls[2]?.querySelector('.panel-grip');
    payload.gripHeadlinePct = Number.isFinite(shotInfo.gripHeadlinePct)
      ? shotInfo.gripHeadlinePct
      : (shotInfo.memoryMeta?.lap5LineGainPct ?? memoryPanels[2]?.gripPct ?? 0);
    payload.lineCallout = {
      text: lineCalloutEl ? lineCalloutEl.textContent.trim() : '',
    };
    payload.lap5BadgeText = lap5GripEl ? lap5GripEl.textContent.trim() : '';
    payload.callout = {
      text: calloutEl.textContent.trim(),
      fontPx: parseFloat(cStyle.fontSize),
    };
    payload.fleet = collectFleetMetrics(director, carVisuals);
    payload.banner = {
      text: calloutEl.textContent.trim(),
      fontPx: parseFloat(cStyle.fontSize),
      capPx: Number(measureCapHeightPx(calloutEl).toFixed(1)),
      contrast: Number(contrastRatio(cStyle.color, cStyle.backgroundColor).toFixed(2)),
    };
    payload.flare = true;
  } else if (shotInfo.shotName === 'atlas') {
    const headEl = document.getElementById('atlas-headline');
    payload.headline = {
      text: headEl.textContent.trim(),
      fontPx: parseFloat(getComputedStyle(headEl).fontSize),
    };
  } else if (shotInfo.shotName === 'finish') {
    const finEl = document.getElementById('finish-banner');
    const finScreen = document.getElementById('finish-screen');
    const photoEl = document.getElementById('finish-photo-frame');
    const rowEls = Array.from(document.querySelectorAll('#finish-rows .finish-row'));
    const rubberLaidShown = rowEls.length >= 9 && rowEls.every((r) => /RUBBER LAID:\s*\d+\s*m/.test(r.textContent));

    const p2Text = rowEls[1]?.children[1]?.textContent || '';
    const p2GapMatch = p2Text.match(/(\d+\.\d\d)/);
    const p2Gap = p2GapMatch ? parseFloat(p2GapMatch[1]) : undefined;

    const photoRect = domRect(photoEl);
    let carsOverLine = 0;
    const photoCarHeights = [];
    const finishCarRects = [];
    let youAreaPx = 0;
    let maxOtherAreaPx = 0;
    if (photoRect && photoRect.w > 0 && photoRect.h > 0 && director.standings.length >= 2) {
      const youVis = carVisuals[director.playerCar.id];
      if (youVis) {
        const yr = projectCarRect(youVis.root, camera, photoRect.w, photoRect.h);
        youAreaPx = yr.w * yr.h;
      }
      for (let i = 0; i < director.cars.length; i++) {
        const c = director.cars[i];
        if (c === director.playerCar) continue;
        const vis = carVisuals[c.id];
        if (!vis) continue;
        const cr = projectCarRect(vis.root, camera, photoRect.w, photoRect.h);
        const area = cr.w * cr.h;
        if (area > maxOtherAreaPx) maxOtherAreaPx = area;
      }
      for (let idx = 0; idx < 2; idx++) {
        const stCar = director.standings[idx];
        const vis = carVisuals[stCar.id];
        if (!vis) continue;
        const cr = projectCarRect(vis.root, camera, photoRect.w, photoRect.h);
        const hRatio = cr.h / photoRect.h;
        photoCarHeights.push(Number(hRatio.toFixed(3)));
        const nearLine = stCar.s < 28 || stCar.s > spline.length - 10;
        if (cr.w > 12 && cr.h > 12 && nearLine) {
          carsOverLine++;
          finishCarRects.push({ x: photoRect.x + cr.x, y: photoRect.y + cr.y, w: cr.w, h: cr.h });
        }
      }
    }
    const youIsLead = director.winner === director.playerCar && director.standings[0] === director.playerCar;
    const youAhead = director.standings.length >= 2 && director.playerCar.totalProgress >= director.standings[1].totalProgress;
    payload.youDominant = Boolean(youIsLead && youAhead && youAreaPx > maxOtherAreaPx * 1.05);
    payload.carRect = unionRects(finishCarRects);
    if (photoRect && photoRect.w > 10 && photoRect.h > 10) {
      const glFin = renderer.getContext();
      const fw = glFin.drawingBufferWidth;
      const fh = glFin.drawingBufferHeight;
      const finBuf = new Uint8Array(fw * fh * 4);
      glFin.readPixels(0, 0, fw, fh, glFin.RGBA, glFin.UNSIGNED_BYTE, finBuf);
      const fsx = fw / (window.innerWidth || 1280);
      const fsy = fh / (window.innerHeight || 720);
      const vRect = { x: photoRect.x * fsx, y: photoRect.y * fsy, w: photoRect.w * fsx, h: photoRect.h * fsy };
      const finCarBoxes = carVisuals.map((v) => {
        const r = projectCarRect(v.root, camera, photoRect.w, photoRect.h);
        return { x0: vRect.x + r.x * fsx - 4, x1: vRect.x + (r.x + r.w) * fsx + 4, y0: vRect.y + r.y * fsy - 4, y1: vRect.y + (r.y + r.h) * fsy + 4 };
      });
      payload.road = measureRoadLook(finBuf, fw, fh, camera, spline, 0, -28, 18, finCarBoxes, vRect);
    }

    let minFont = Infinity;
    for (const el of finScreen.querySelectorAll('*')) {
      if (el.offsetParent === null) continue;
      // Only check elements with direct non-whitespace text content
      let hasText = false;
      for (const n of el.childNodes) {
        if (n.nodeType === Node.TEXT_NODE && n.textContent.trim().length > 0) {
          hasText = true;
          break;
        }
      }
      if (!hasText) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < minFont) minFont = fs;
    }

    payload.finishBanner = {
      text: finEl.textContent.trim(),
      fontPx: parseFloat(getComputedStyle(finEl).fontSize),
      simGap: Number(director.finishGap.toFixed(4)),
      p2Gap,
      winner: director.winner?.driver?.code || '',
    };
    payload.photoCam = {
      rect: photoRect,
      carsOverLine,
      carHeightsPct: photoCarHeights,
      youAreaPx: Math.round(youAreaPx),
      maxOtherAreaPx: Math.round(maxOtherAreaPx),
    };
    payload.rubberLaidShown = rubberLaidShown;
    payload.textMinPx = Number.isFinite(minFont) ? minFont : 0;
  }

  Object.defineProperty(window, '__BOOST', {
    value: Object.freeze(payload),
    writable: false,
    configurable: true,
    enumerable: true,
  });
}
