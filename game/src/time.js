// The day clock: one full turn from dawn to dawn, split into the dawn, day, dusk and night phases
// the rest of the game reads. It also gives the colour grade (warmth, darkness) and the little sun
// and moon arc the HUD draws, so a shot at any hour is lit consistently.
import { PHASES, SECONDS_PER_DAY } from './config.js';
import { clamp, lerp } from './random.js';

const DAWN_START_HOUR = 6; // in game time a day begins at 06:00

export class DayClock {
  constructor(secondsPerDay = SECONDS_PER_DAY) {
    this.secondsPerDay = secondsPerDay;
    this.reset(0.02);
  }

  reset(t = 0.02) {
    this.t = t;
    this.day = 1;
    this.phase = this.phaseAt(t);
    this.previousPhase = this.phase;
  }

  phaseAt(t) {
    for (const phase of PHASES) {
      if (t >= phase.from && t < phase.to) return phase;
    }
    return PHASES[PHASES.length - 1];
  }

  /** Advance the clock, rolling the day number over at dawn. Returns true on a day rollover. */
  update(dt) {
    this.previousPhase = this.phase;
    this.t += dt / this.secondsPerDay;
    let rolled = false;
    while (this.t >= 1) {
      this.t -= 1;
      this.day += 1;
      rolled = true;
    }
    this.phase = this.phaseAt(this.t);
    return rolled;
  }

  /** Jump straight to a phase, keeping the day number: for staged screenshots. */
  setPhase(id, within = 0.5) {
    const phase = PHASES.find((p) => p.id === id) ?? PHASES[0];
    this.t = lerp(phase.from, phase.to, within);
    this.phase = phase;
  }

  get isNight() {
    return this.phase.id === 'night';
  }

  get isDusk() {
    return this.phase.id === 'dusk';
  }

  get isDay() {
    return this.phase.id === 'day' || this.phase.id === 'dawn';
  }

  /** 0 in full daylight, about 0.86 at midnight. */
  get darkness() {
    const t = this.t;
    if (t < 0.05) return lerp(0.36, 0.08, t / 0.05);
    if (t < 0.12) return 0.08;
    if (t < 0.46) return 0.04;
    if (t < 0.62) return lerp(0.04, 0.55, (t - 0.46) / 0.16);
    if (t < 0.7) return lerp(0.55, 0.7, (t - 0.62) / 0.08);
    if (t < 0.9) return 0.7;
    return lerp(0.7, 0.38, (t - 0.9) / 0.1);
  }

  /** 0..1 sunset warmth, peaking through dusk and fading before full dark. */
  get warmth() {
    const t = this.t;
    if (t < 0.34) return 0;
    if (t < 0.52) return (t - 0.34) / 0.18;
    if (t < 0.64) return 1;
    if (t < 0.74) return 1 - (t - 0.64) / 0.1;
    return 0;
  }

  /** The night number shown on the HUD: 1 during the first night, 0 before dusk. */
  get nightNumber() {
    if (this.phase.id === 'night') return this.day;
    if (this.phase.id === 'dusk') return this.day;
    if (this.phase.id === 'dawn') return Math.max(0, this.day - 1);
    return Math.max(0, this.day - 1);
  }

  /** 0..1 through the whole day, for the HUD's arc marker. */
  get sunAngle() {
    return (this.t + 0.0) * Math.PI * 2 - Math.PI / 2;
  }

  /** 24-hour clock, e.g. "19:12", so the HUD reads like a wristwatch. */
  get timeLabel() {
    const hours = (DAWN_START_HOUR + this.t * 24) % 24;
    const h = Math.floor(hours);
    const m = Math.floor((hours - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  /** How far through the night we are, 0..1 (0 outside the night). */
  get nightProgress() {
    if (!this.isNight) return 0;
    return clamp((this.t - 0.62) / 0.38, 0, 1);
  }

  /** A second, human name for the hour, used in toasts and the HUD subtitle. */
  get moodLabel() {
    switch (this.phase.id) {
      case 'dawn':
        return 'Dawn';
      case 'day':
        return 'Daylight';
      case 'dusk':
        return 'Dusk';
      default:
        return 'Night';
    }
  }
}
