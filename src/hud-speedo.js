// Live speed (#speed), lap counter (#lap), and drift angle (#drift-readout) HUD readouts.
import { LAPS } from './config.js';

export class HudSpeedo {
  constructor() {
    this.speedEl = document.getElementById('speed');
    this.speedValEl = document.getElementById('speed-val');
    this.lapEl = document.getElementById('lap');
    this.driftEl = document.getElementById('drift-readout');
    this._lastKmh = -1;
    this._lastLap = -1;
    this._lastDrift = '';
  }

  update(heroCar) {
    // Convert physics m/s to motorsport display km/h
    const kmh = Math.round(heroCar.speed * 3.6);
    if (kmh !== this._lastKmh) {
      this._lastKmh = kmh;
      this.speedValEl.textContent = String(kmh);
    }
    const lapShown = Math.min(LAPS, Math.max(1, heroCar.lap));
    if (lapShown !== this._lastLap) {
      this._lastLap = lapShown;
      this.lapEl.textContent = `LAP ${lapShown}/${LAPS}`;
    }
    if (this.driftEl) {
      const deg = Math.round(Math.abs(heroCar.slipDeg || 0));
      this.driftEl.classList.toggle('hidden', deg < 6);
      if (deg >= 6) {
        const txt = `SLIDE ${deg} deg`;
        if (txt !== this._lastDrift) {
          this._lastDrift = txt;
          this.driftEl.textContent = txt;
        }
      }
    }
  }
}
