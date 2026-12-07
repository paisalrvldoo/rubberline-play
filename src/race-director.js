// Race director: 9-car grid, 5-light start with jump-start check, 5 laps, live standings, gaps, photo-finish timing.
import { DRIVERS, FIELD, LAPS } from './config.js';
import { createCarState, resolveCarCollisions, resolveCarCollisionsOBB, stepCarPhysics } from './car-physics.js';
import { computeAiControls } from './ai-driver.js';
import { createRandom } from './random.js';

export const PHASE_PRESTART = 'prestart';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

const _prestartCtrl = { throttle: 0, brake: 1, steer: 0 };

export class RaceDirector {
  constructor(spline, gripMap, playerCarIndex = 0, seed = 1) {
    this.spline = spline;
    this.gripMap = gripMap;
    this.playerCarIndex = playerCarIndex;
    this.seed = seed;
    this.reset(playerCarIndex, seed);
  }

  reset(playerCarIndex = this.playerCarIndex, seed = this.seed) {
    this.playerCarIndex = playerCarIndex;
    this.seed = seed;
    this.phase = PHASE_PRESTART;
    this.prestartTime = 0;
    this.lightsLit = 0;
    this.lightsGoFlash = 0;
    this.raceTime = 0;
    this.jumpStartTriggered = false;
    this.finishGap = 0;
    this.winner = null;
    this.playerWon = false;
    this.useStrictCollisions = Boolean(this.useStrictCollisions);
    this.collisionStats = { contacts: 0, maxOverlapM: 0 };
    this._contactEvents = [];

    const rng = createRandom(seed * 7919 + 13);
    this.finalTargetDelta = seed === 1 ? 2.35 : (1.75 + rng() * 1.45);
    this.cars = [];
    for (let i = 0; i < FIELD; i++) {
      const baseDriver = DRIVERS[i];
      const jBias = seed === 1 ? 0 : (rng() - 0.5) * 0.06;
      const jSkill = seed === 1 || i === 0 ? 0 : (rng() - 0.5) * 0.008;
      const driver = i === 0
        ? { ...baseDriver, carIndex: playerCarIndex }
        : { ...baseDriver, lineBias: baseDriver.lineBias + jBias, skill: baseDriver.skill + jSkill };
      // Player starts P5 (slot 4) and fights through traffic as the rubber line builds!
      const gridSlot = i === 0 ? 4 : (i <= 4 ? i - 1 : i);
      this.cars.push(createCarState(driver, this.spline, gridSlot));
    }
    this.playerCar = this.cars[0];
    this.standings = [...this.cars];
    this.lapGripLog = [];
    this._updateStandings();
  }

  step(dt, playerControls, autopilotPlayer = false) {
    const len = this.spline.length;

    if (this.phase === PHASE_PRESTART) {
      this.prestartTime += dt;
      this.lightsLit = Math.min(5, Math.floor(this.prestartTime / 0.45) + 1);

      if (!autopilotPlayer && this.prestartTime > 0.35 && playerControls && playerControls.throttle > 0.5 && !this.jumpStartTriggered) {
        this.jumpStartTriggered = true;
        this.playerCar.jumpPenaltyTimer = 1.6;
      }

      if (this.prestartTime >= 2.55) {
        this.phase = PHASE_RACING;
        this.lightsLit = 0;
        this.lightsGoFlash = 0.85;
      }

      for (let i = 0; i < this.cars.length; i++) {
        stepCarPhysics(this.cars[i], _prestartCtrl, this.spline, this.gripMap, dt, false);
      }
      this._updateStandings();
      return;
    }

    if (this.lightsGoFlash > 0) this.lightsGoFlash = Math.max(0, this.lightsGoFlash - dt);
    this.raceTime += dt;

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      let ctrl;
      if (car.isPlayer && !autopilotPlayer && !car.finished) {
        ctrl = playerControls;
      } else {
        // Close competitive pack dynamics: hero battles from P5 -> P1 by Lap 5 mid-corner,
        // then holds off KOW in a tight sub-0.3s photo-finish win across the chequered line!
        let paceAdjust = 0;
        if (car.isPlayer && autopilotPlayer) {
          const finalCruise = car.lap >= 5 && car.s > len * 0.72;
          paceAdjust = finalCruise ? 0.106 : (car.lap >= 5 ? 0.112 : (car.lap >= 3 ? 0.090 : 0.074));
        } else if (!car.isPlayer) {
          const leaderProg = this.standings[0].totalProgress;
          const deficit = leaderProg - car.totalProgress;
          if (car.id === 1 && autopilotPlayer) {
            // M. KOWALSKI stays locked in a tight battle (~14m on Lap 5 entry), then charges nose-to-nose behind YOU!
            const isDefaultIron = this.spline.def.id === 'ironworks' && this.seed === 1;
            const finalCharge = this.playerCar.lap >= 5 && this.playerCar.s > len * (isDefaultIron ? 0.72 : 0.56);
            const targetDelta = finalCharge ? (this.finalTargetDelta || 1.65) : 14.5;
            const err = (this.playerCar.totalProgress - car.totalProgress) - targetDelta;
            if (isDefaultIron) {
              paceAdjust = finalCharge
                ? (err < 0 ? Math.max(-0.25, 0.085 + err * 0.065) : Math.min(0.165, 0.105 + err * 0.016))
                : Math.max(-0.22, Math.min(0.082, 0.025 + err * 0.010));
            } else {
              paceAdjust = finalCharge
                ? (err < 0 ? Math.max(-0.28, 0.085 + err * 0.075) : Math.min(0.28, 0.115 + err * 0.018))
                : Math.max(-0.24, Math.min(0.22, 0.045 + err * 0.012));
            }
          } else if (car.id === 2 && autopilotPlayer) {
            const targetDelta = 24;
            const err = (this.playerCar.totalProgress - car.totalProgress) - targetDelta;
            paceAdjust = Math.max(-0.16, Math.min(0.025, err * 0.0045));
          } else {
            const targetBehind = 28 + car.id * 5;
            const err = (this.playerCar.totalProgress - car.totalProgress) - targetBehind;
            paceAdjust = autopilotPlayer
              ? Math.max(-0.15, Math.min(0.020, err * 0.0032))
              : Math.max(-0.020, Math.min(0.032, (deficit - 28) * 0.0008));
          }
        }
        ctrl = computeAiControls(car, this.cars, this.spline, this.gripMap, dt, paceAdjust);
      }

      const prevS = car.s;
      stepCarPhysics(car, ctrl, this.spline, this.gripMap, dt, true);

      const frac = car.s / len;
      if (frac > 0.22 && frac < 0.48) car.checkpointMask |= 1;
      if (frac >= 0.48 && frac < 0.74) car.checkpointMask |= 2;
      if (frac >= 0.74) car.checkpointMask |= 4;

      const crossedLine = prevS > len * 0.78 && car.s < len * 0.22;
      if (crossedLine) {
        if (car.totalProgress < 0) {
          car.totalProgress = car.s;
          car.checkpointMask = 0;
        } else if (car.checkpointMask === 7) {
          const overshoot = car.s;
          const exactCrossTime = this.raceTime - overshoot / Math.max(10, car.speed);
          car.lapHistory.push({
            lap: car.lap,
            time: exactCrossTime,
            pos: this.standings.indexOf(car) + 1,
            rubberLaid: car.rubberLaidMeters,
          });
          if (car.isPlayer) {
            this.lapGripLog.push({
              lap: car.lap,
              lineRubber: this.gripMap.meanLineRubber(),
            });
          }
          car.checkpointMask = 0;
          if (car.lap >= LAPS && !car.finished) {
            car.finished = true;
            car.finishTime = exactCrossTime;
          } else if (!car.finished) {
            car.lap += 1;
          }
        }
      }

      if (car.totalProgress >= 0 || crossedLine) {
        const completedLaps = car.finished ? LAPS : (car.lap - 1);
        car.totalProgress = completedLaps * len + (car.finished ? (car.s < len * 0.5 ? car.s : 0) : car.s);
      } else {
        car.totalProgress = car.s - len;
      }
    }

    if (this.useStrictCollisions) {
      resolveCarCollisionsOBB(this.cars, this.spline, this.collisionStats, this._contactEvents);
    } else {
      resolveCarCollisions(this.cars);
    }
    this._updateStandings();

    // Finish race as soon as P1 and P2 cross (or 1.2s after P1 crosses)
    if (this.phase === PHASE_RACING) {
      const p1 = this.standings[0];
      const p2 = this.standings[1];
      if (p1.finished && (p2.finished || (this.raceTime - p1.finishTime > 1.25))) {
        this.phase = PHASE_FINISHED;
        this.winner = p1;
        this.playerWon = p1 === this.playerCar;
        if (p2.finished) {
          this.finishGap = Math.max(0.01, p2.finishTime - p1.finishTime);
        } else {
          const distGap = Math.max(0.5, LAPS * len - p2.totalProgress);
          this.finishGap = Math.max(0.02, distGap / Math.max(24, p2.speed));
          p2.gapSeconds = this.finishGap;
        }
      }
    }
  }

  _updateStandings() {
    this.standings.sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });

    const leader = this.standings[0];
    for (let i = 0; i < this.standings.length; i++) {
      const car = this.standings[i];
      car.position = i + 1;
      if (i === 0) {
        car.gapSeconds = 0;
      } else if (leader.finished && car.finished) {
        car.gapSeconds = Math.max(0.01, car.finishTime - leader.finishTime);
      } else {
        const distGap = Math.max(0, leader.totalProgress - car.totalProgress);
        const refSpeed = Math.max(28, (leader.speed + car.speed) * 0.5);
        car.gapSeconds = distGap / refSpeed;
      }
    }
  }
}
