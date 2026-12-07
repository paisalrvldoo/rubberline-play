// Live grip-map banner headline (#banner-headline): computes text directly from GripMap under hero car.

export class HudBanner {
  constructor() {
    this.el = document.getElementById('banner-headline');
    this.lastText = '';
    this.lastGripPct = 0;
    this.lastHeadlinePct = 0;
  }

  update(heroCar, lineGainPct = null) {
    const rawPct = heroCar.pureGripPct;
    // When on the built racing line, prefer the single canonical GripMap lineGainPct if supplied
    const pct = (rawPct >= 2 && Number.isFinite(lineGainPct) && lineGainPct >= 2) ? lineGainPct : rawPct;
    const rounded = Math.round(pct);
    let text;
    let mode;

    if (rounded >= 2) {
      text = `THE LINE IS BUILT: +${rounded}% GRIP`;
      mode = 'on-line';
    } else if (rounded <= -4) {
      text = `OFF LINE: ${rounded}% GRIP`;
      mode = 'off-line';
    } else {
      const sign = rounded >= 0 ? '+' : '';
      text = `GREEN TRACK: ${sign}${rounded}% GRIP`;
      mode = 'neutral-line';
    }

    this.lastGripPct = pct;
    this.lastHeadlinePct = rounded;
    if (text !== this.lastText) {
      this.el.textContent = text;
      this.lastText = text;
    }

    this.el.classList.toggle('off-line', mode === 'off-line');
    this.el.classList.toggle('neutral-line', mode === 'neutral-line');
  }
}
