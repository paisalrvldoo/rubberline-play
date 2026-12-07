// 5-red-light motorsport starting gantry HUD and jump-start warning display.
import { PHASE_PRESTART } from './race-director.js';

export class StartLightsHud {
  constructor() {
    this.container = document.getElementById('start-lights');
    this.lamps = Array.from(this.container.querySelectorAll('.light-lamp'));
    this.jumpBanner = document.getElementById('jump-banner');
  }

  update(director) {
    const showLights = director.phase === PHASE_PRESTART || director.lightsGoFlash > 0;
    this.container.classList.toggle('hidden', !showLights);

    if (showLights) {
      const isGo = director.phase !== PHASE_PRESTART && director.lightsGoFlash > 0;
      for (let i = 0; i < this.lamps.length; i++) {
        const lamp = this.lamps[i];
        lamp.classList.toggle('lit', !isGo && i < director.lightsLit);
        lamp.classList.toggle('go', isGo);
      }
    }

    const showJump = director.playerCar && director.playerCar.jumpPenaltyTimer > 0.05;
    this.jumpBanner.classList.toggle('hidden', !showJump);
  }
}
