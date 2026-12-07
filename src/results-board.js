// Wide cinematic photo-finish results overlay (?shot=finish & post-race):
// Huge replay-style banner ("WON BY 0.04 s"), full-width line-cam frame, and slim 3x3 results strip (>= 24px).
export class ResultsBoard {
  constructor(onRaceAgain, onBackAtlas) {
    this.el = document.getElementById('finish-screen');
    this.bannerEl = document.getElementById('finish-banner');
    this.rowsEl = document.getElementById('finish-rows');
    this.featsEl = document.getElementById('finish-feats');
    this.photoFrameEl = document.getElementById('finish-photo-frame');
    this.photoGapEl = document.getElementById('photo-gap-strip');
    this.actionsEl = document.getElementById('finish-actions');

    document.getElementById('btn-race-again').addEventListener('click', () => {
      if (onRaceAgain) onRaceAgain();
    });
    document.getElementById('btn-back-atlas').addEventListener('click', () => {
      if (onBackAtlas) onBackAtlas();
    });
  }

  show(visible, director = null, isShot = false) {
    this.el.classList.toggle('hidden', !visible);
    if (!visible || !director) return;

    this.actionsEl.classList.toggle('hidden', isShot);

    // Single authoritative simGap used consistently by banner, P2 strip cell, and line-cam badge
    const simGap = Math.max(0.01, director.finishGap || 0.01);
    const gapStr = simGap.toFixed(2);
    this.bannerEl.textContent = director.playerWon || isShot
      ? `WON BY ${gapStr} s`
      : `P${director.playerCar.position} · GAP ${gapStr} s`;

    const p1 = director.standings[0];
    const p2 = director.standings[1];
    if (this.photoGapEl && p1 && p2) {
      this.photoGapEl.textContent = `${p1.driver.code} VS ${p2.driver.code} · +${gapStr} s`;
    }

    this.rowsEl.innerHTML = '';
    for (let i = 0; i < director.standings.length; i++) {
      const car = director.standings[i];
      const row = document.createElement('div');
      row.className = 'finish-row' + (car.isPlayer ? ' is-me' : '');

      const left = document.createElement('span');
      left.textContent = `P${i + 1} ${car.driver.code}`;

      const mid = document.createElement('span');
      mid.className = 'fin-gap';
      if (i === 0) mid.textContent = 'WIN';
      else if (i === 1) mid.textContent = `+${gapStr} s`;
      else mid.textContent = `+${car.gapSeconds.toFixed(2)} s`;

      const right = document.createElement('span');
      right.className = 'fin-rubber';
      const laidM = Math.max(1, Math.round(car.rubberLaidMeters));
      right.textContent = `RUBBER LAID: ${laidM} m`;

      row.append(left, mid, right);
      this.rowsEl.appendChild(row);
    }

    if (this.featsEl && director.playerCar) {
      const me = director.playerCar;
      const laidM = Math.max(1, Math.round(me.rubberLaidMeters || 0));
      const cleanDrifts = (me.cleanDrifts || 0) + (me._inDrift && me._driftDur >= 0.22 && !me._driftWallHit ? 1 : 0);
      let bestLap = Infinity;
      const hist = me.lapHistory || [];
      for (let k = 0; k < hist.length; k++) {
        const dtLap = k === 0 ? hist[0].time : (hist[k].time - hist[k - 1].time);
        if (dtLap > 1 && dtLap < bestLap) bestLap = dtLap;
      }
      if (!Number.isFinite(bestLap)) {
        bestLap = Math.max(1, (director.raceTime || 60) / Math.max(1, me.lap || 1));
      }
      const mins = Math.floor(bestLap / 60);
      const secs = (bestLap - mins * 60).toFixed(1).padStart(4, '0');
      const topKmh = Math.round(Math.max(me.topSpeedKmh || 0, (me.speed || 0) * 3.6));
      this.featsEl.textContent = `LINE LAID ${laidM} m  |  CLEAN DRIFTS ${cleanDrifts}  |  BEST LAP ${mins}:${secs}  |  TOP ${topKmh} km/h`;
    }
  }
}
