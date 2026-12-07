// Single menu / Atlas screen (?shot=atlas): "8 TRACKS x 6 CARS", colorful circuit mini-scenes + real 3D car renders + AE86 hero spotlight.
import { CAR_SPECS, CARS, TRACKS } from './config.js';
import { CIRCUITS } from './circuits/index.js';
import { CIRCUIT_META, drawCircuitMiniScene, renderAllCar3DThumbs } from './atlas-renders.js';

export class AtlasScreen {
  constructor(onStartRace, onSelectChange) {
    this.el = document.getElementById('atlas-screen');
    this.headlineEl = document.getElementById('atlas-headline');
    this.tracksEl = document.getElementById('atlas-tracks');
    this.carsEl = document.getElementById('atlas-cars');
    this.startBtn = document.getElementById('btn-start-race');

    this.selectedTrack = 0;
    this.selectedCar = 0;
    this.onStartRace = onStartRace;
    this.onSelectChange = onSelectChange;
    this.carCanvases = [];
    this.carThumbsRendered = false;

    this.headlineEl.textContent = `${TRACKS} TRACKS x ${CARS} CARS`;
    this._buildCards();

    this.startBtn.addEventListener('click', () => {
      if (this.onStartRace) this.onStartRace(this.selectedTrack, this.selectedCar);
    });
  }

  _buildCards() {
    this.tracksEl.innerHTML = '';
    this.trackCards = CIRCUITS.map((c, idx) => {
      const meta = CIRCUIT_META[c.id] || CIRCUIT_META.ironworks;
      const card = document.createElement('div');
      card.className = 'track-card' + (idx === this.selectedTrack ? ' selected' : '');

      const canvas = document.createElement('canvas');
      canvas.className = 'track-scene';
      canvas.width = 296;
      canvas.height = 114;
      drawCircuitMiniScene(canvas, c);

      const badge = document.createElement('div');
      badge.className = 'track-grip-badge';
      badge.textContent = meta.grip;

      const todPill = document.createElement('div');
      todPill.className = 'track-tod-pill';
      todPill.textContent = meta.tod;

      const info = document.createElement('div');
      info.className = 'track-overlay-info';
      const name = document.createElement('div');
      name.className = 'track-name';
      name.textContent = `${idx + 1}. ${c.name}`;
      const sub = document.createElement('div');
      sub.className = 'track-meta';
      sub.textContent = c.tag;
      info.append(name, sub);

      card.append(canvas, todPill, badge, info);
      card.addEventListener('click', () => this.selectTrack(idx));
      this.tracksEl.appendChild(card);
      return card;
    });

    this.carsEl.innerHTML = '';
    this.carCanvases = [];
    this.carCards = CAR_SPECS.map((spec, idx) => {
      const isHero = idx === 0;
      const card = document.createElement('div');
      card.className = 'car-card' + (isHero ? ' hero-car' : '') + (idx === this.selectedCar ? ' selected' : '');

      if (isHero) {
        const crown = document.createElement('div');
        crown.className = 'hero-spotlight-badge';
        crown.textContent = '★ HERO · DRIFT LEGEND';
        card.appendChild(crown);
      }

      const canvas = document.createElement('canvas');
      canvas.className = 'car-thumb';
      canvas.width = isHero ? 300 : 190;
      canvas.height = isHero ? 148 : 118;
      this.carCanvases.push(canvas);

      const titleRow = document.createElement('div');
      titleRow.className = 'car-head';
      const name = document.createElement('div');
      name.className = 'car-name';
      name.textContent = spec.name;
      const tag = document.createElement('div');
      tag.className = 'car-tag';
      tag.textContent = spec.tag;
      titleRow.append(name, tag);

      const stats = document.createElement('div');
      stats.className = 'car-stats';
      for (const [label, val] of [['RUBBER', spec.stats.rubber], ['GRIP', spec.stats.grip], ['SLIDE', spec.stats.slide]]) {
        const row = document.createElement('div');
        row.className = 'stat-row';
        row.innerHTML = `<span class="stat-lbl">${label}</span><div class="stat-bar"><div class="stat-fill" style="width:${val}%"></div></div>`;
        stats.appendChild(row);
      }

      card.append(canvas, titleRow, stats);
      card.addEventListener('click', () => this.selectCar(idx));
      this.carsEl.appendChild(card);
      return card;
    });
  }

  renderCarPreviews(renderer) {
    if (this.carThumbsRendered || !renderer) return;
    this.carThumbsRendered = true;
    renderAllCar3DThumbs(renderer, CAR_SPECS, this.carCanvases);
  }

  selectTrack(idx) {
    this.selectedTrack = idx;
    this.trackCards.forEach((c, i) => c.classList.toggle('selected', i === idx));
    if (this.onSelectChange) this.onSelectChange(this.selectedTrack, this.selectedCar);
  }

  selectCar(idx) {
    this.selectedCar = idx;
    this.carCards.forEach((c, i) => c.classList.toggle('selected', i === idx));
    if (this.onSelectChange) this.onSelectChange(this.selectedTrack, this.selectedCar);
  }

  show(visible) {
    this.el.classList.toggle('hidden', !visible);
  }
}
