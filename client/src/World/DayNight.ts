import { Color3, Color4, Vector3 } from "@babylonjs/core";
import type { Scene } from "@babylonjs/core";
import type { WorldLighting } from "./Lighting";

export type SkySample = {
  r: number;
  g: number;
  b: number;
  sunIntensity: number;
  moonIntensity: number;
  hemiIntensity: number;
  fogDensity: number;
  isNight: boolean;
};

/**
 * Day/night cycle driving sun, moon, sky tint and fog.
 * Full IBL/skybox can replace clearColor later.
 */
export class DayNightCycle {
  /** Hours in [0, 24) */
  hours: number;

  constructor(startHours = 10) {
    this.hours = startHours;
  }

  update(deltaSec: number, dayLengthSec = 900): void {
    this.hours = (this.hours + (deltaSec / dayLengthSec) * 24) % 24;
  }

  sample(): SkySample {
    const t = this.hours;
    const sunFactor = this.getSunFactor();
    const isNight = t < 5.5 || t > 20.5;

    // Dawn / dusk warm blends
    let r: number;
    let g: number;
    let b: number;
    if (t >= 5 && t < 7) {
      const k = (t - 5) / 2;
      r = lerp(0.08, 0.85, k);
      g = lerp(0.09, 0.45, k);
      b = lerp(0.16, 0.35, k);
    } else if (t >= 7 && t < 17.5) {
      r = 0.38 + 0.12 * sunFactor;
      g = 0.55 + 0.15 * sunFactor;
      b = 0.85 + 0.1 * sunFactor;
    } else if (t >= 17.5 && t < 20) {
      const k = (t - 17.5) / 2.5;
      r = lerp(0.55, 0.12, k);
      g = lerp(0.28, 0.1, k);
      b = lerp(0.22, 0.2, k);
    } else {
      r = 0.04;
      g = 0.05;
      b = 0.1;
    }

    return {
      r,
      g,
      b,
      sunIntensity: isNight ? 0.05 : 0.35 + sunFactor * 1.05,
      moonIntensity: isNight ? 0.35 : t > 19 || t < 6 ? 0.15 : 0,
      hemiIntensity: isNight ? 0.22 : 0.55 + sunFactor * 0.4,
      fogDensity: isNight ? 0.014 : 0.006 + (1 - sunFactor) * 0.004,
      isNight,
    };
  }

  /** 0 = dark, 1 = bright noon */
  getSunFactor(): number {
    const t = this.hours;
    if (t >= 6 && t <= 18) {
      const noonDist = Math.abs(t - 12) / 6;
      return 1 - noonDist * 0.35;
    }
    if (t > 18 && t < 20) return Math.max(0.08, 1 - (t - 18) / 2);
    if (t >= 4 && t < 6) return Math.max(0.08, (t - 4) / 2);
    return 0.05;
  }

  getSkyColor(): { r: number; g: number; b: number } {
    const s = this.sample();
    return { r: s.r, g: s.g, b: s.b };
  }

  applyToScene(scene: Scene, lights: WorldLighting): void {
    const s = this.sample();
    scene.clearColor = new Color4(s.r, s.g, s.b, 1);
    scene.fogColor = new Color3(s.r, s.g, s.b);
    scene.fogDensity = s.fogDensity;

    lights.sun.intensity = s.sunIntensity;
    lights.moon.intensity = s.moonIntensity;
    lights.hemi.intensity = s.hemiIntensity;

    // Sun arcs east→west across the day
    const dayT = ((this.hours - 6) / 12) * Math.PI;
    const elev = Math.sin(Math.max(0.02, Math.min(Math.PI - 0.02, dayT)));
    const az = Math.cos(dayT);
    lights.sun.direction = new Vector3(-az * 0.75, -Math.max(0.08, elev), -0.3);
    lights.sun.diffuse = s.isNight
      ? new Color3(0.4, 0.45, 0.6)
      : this.hours < 8 || this.hours > 17
        ? new Color3(1, 0.72, 0.45)
        : new Color3(1, 0.96, 0.88);

    lights.moon.direction = new Vector3(0.35, -0.85, 0.4);

    lights.hemi.diffuse = s.isNight
      ? new Color3(0.35, 0.4, 0.65)
      : new Color3(0.95, 0.96, 1);
    lights.hemi.groundColor = s.isNight
      ? new Color3(0.05, 0.06, 0.1)
      : new Color3(0.2, 0.18, 0.15);
  }

  /** HH:MM clock string */
  formatClock(): string {
    const h = Math.floor(this.hours) % 24;
    const m = Math.floor((this.hours % 1) * 60);
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.min(1, Math.max(0, t));
}
