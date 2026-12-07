// 9-row broadcast timing tower (#timing-tower) with one-decimal gaps and highlighted hero row.
import { FIELD } from './config.js';

export class TimingTower {
  constructor() {
    this.el = document.getElementById('timing-tower');
    this.rows = [];
    this.el.innerHTML = '';

    for (let i = 0; i < FIELD; i++) {
      const row = document.createElement('div');
      row.className = 'tower-row';

      const pos = document.createElement('span');
      pos.className = 'tower-pos';
      pos.textContent = String(i + 1);

      const swatch = document.createElement('span');
      swatch.className = 'tower-swatch';

      const name = document.createElement('span');
      name.className = 'tower-name';

      const gap = document.createElement('span');
      gap.className = 'tower-gap';

      row.append(pos, swatch, name, gap);
      this.el.appendChild(row);
      this.rows.push({ row, pos, swatch, name, gap, lastCode: '', lastGap: '', lastMe: null });
    }
  }

  update(standings) {
    for (let i = 0; i < this.rows.length && i < standings.length; i++) {
      const car = standings[i];
      const r = this.rows[i];
      const code = car.driver.code;
      const gapStr = i === 0 ? 'LEAD' : `+${car.gapSeconds.toFixed(1)}`;
      if (code !== r.lastCode) {
        r.lastCode = code;
        r.name.textContent = code;
        r.swatch.style.backgroundColor = car.spec.color;
      }
      if (gapStr !== r.lastGap) {
        r.lastGap = gapStr;
        r.gap.textContent = gapStr;
      }
      if (car.isPlayer !== r.lastMe) {
        r.lastMe = car.isPlayer;
        r.row.classList.toggle('is-me', car.isPlayer);
      }
    }
  }
}
