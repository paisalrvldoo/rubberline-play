// Rubber deposition physics: every car lays rubber along its contact patches proportional to speed, slip and tyre load.

const _depSmp = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, curvature: 0, idealD: 0, s: 0 };

export function depositRubber(gripMap, s, d, speed, slipMag, loadFactor, rubberRate, dt, tyres = null) {
  if (speed < 4) return 0;

  const spline = gripMap.spline;
  const hw = spline.halfWidth;
  const u = spline.wrapS(s) / spline.length;
  const sBins = gripMap.sBins;
  const dBins = gripMap.dBins;

  const sCenter = Math.floor(u * sBins) % sBins;
  // Crisp dark glossy racing-line ribbon (~3.6m wide = ~1.9x car width) flanked by dusty bare asphalt
  const vCenter = (d + hw) / (2 * hw);
  const dBinCenter = vCenter * (dBins - 1);
  const halfSpanBins = 2.3;

  const speedFactor = Math.min(1.4, speed / 35);
  const slipBonus = 1.0 + Math.min(2.2, slipMag * 2.6);
  const smp = spline.sampleAtS(s, _depSmp);
  const baseDeposit = 0.58 * dt * speedFactor * slipBonus * loadFactor * rubberRate;

  const dMin = Math.max(1, Math.floor(dBinCenter - halfSpanBins));
  const dMax = Math.min(dBins - 2, Math.ceil(dBinCenter + halfSpanBins));

  for (let ds = -1; ds <= 1; ds++) {
    const sWeight = ds === 0 ? 1.0 : 0.48;
    const si = (sCenter + ds + sBins) % sBins;
    for (let di = dMin; di <= dMax; di++) {
      const dist = (di - dBinCenter) / 1.15;
      const gWeight = Math.exp(-0.5 * dist * dist);
      // Keep full dark ribbon concentrated along racing line so bare asphalt flanks stay mid-grey
      const binD = ((di / (dBins - 1)) * 2 - 1) * hw;
      const lineDist = Math.abs(binD - smp.idealD);
      const lineFocus = lineDist > 2.4 ? Math.max(0.22, Math.exp(-0.5 * ((lineDist - 2.4) / 0.95) ** 2)) : 1.0;
      if (gWeight > 0.12) {
        gripMap.addRubber(si, di, baseDeposit * sWeight * gWeight * lineFocus);
      }
    }
  }

  // Stamp twin jet-black rear-tyre skid marks from actual rear contact patches INTO the ribbon
  if (slipMag > 0.11 || loadFactor > 1.65) {
    const skAmt = Math.min(0.95, dt * (3.2 + slipMag * 10.5) * rubberRate);
    const rlS = tyres ? tyres.rlS : (s - 1.3);
    const rlD = tyres ? tyres.rlD : (d - 0.90);
    const rrS = tyres ? tyres.rrS : (s - 1.3);
    const rrD = tyres ? tyres.rrD : (d + 0.90);
    gripMap.addSkid(rlS, rlD, skAmt);
    gripMap.addSkid(rrS, rrD, skAmt);
  }

  return speed * dt * Math.min(1.0, 0.048 * slipBonus * rubberRate);
}
