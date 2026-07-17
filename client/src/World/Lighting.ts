import {
  Color3,
  DirectionalLight,
  HemisphericLight,
  Vector3,
} from "@babylonjs/core";
import type { Scene } from "@babylonjs/core";

export type WorldLighting = {
  sun: DirectionalLight;
  moon: DirectionalLight;
  hemi: HemisphericLight;
  dispose: () => void;
};

/**
 * Lightweight lighting — no shadow maps (too costly on city GLBs).
 * Soft IBL so PBR car paint / chrome is not flat pink.
 */
export function createWorldLighting(scene: Scene): WorldLighting {
  let hemi = scene.getLightByName("hemi") as HemisphericLight | null;
  if (!hemi) {
    hemi = new HemisphericLight("hemi", new Vector3(0.15, 1, 0.1), scene);
  }
  hemi.intensity = 0.95;
  hemi.groundColor = new Color3(0.18, 0.16, 0.14);
  hemi.diffuse = new Color3(0.95, 0.96, 1);

  const sun = new DirectionalLight("sun", new Vector3(-0.45, -1, -0.25), scene);
  sun.position = new Vector3(60, 120, 40);
  sun.intensity = 1.35;
  sun.diffuse = new Color3(1, 0.96, 0.88);
  sun.specular = new Color3(0.55, 0.55, 0.5);
  sun.shadowEnabled = false;

  const moon = new DirectionalLight("moon", new Vector3(0.3, -1, 0.4), scene);
  moon.intensity = 0;
  moon.diffuse = new Color3(0.55, 0.65, 0.95);
  moon.specular = new Color3(0.2, 0.22, 0.3);
  moon.shadowEnabled = false;

  // Default env probe (no skybox) — PBR metals/paint need this
  if (!scene.environmentTexture) {
    try {
      scene.createDefaultEnvironment({
        createGround: false,
        createSkybox: false,
        enableGroundShadow: false,
      });
      scene.environmentIntensity = 0.75;
    } catch {
      // older / restricted scenes
    }
  }

  return {
    sun,
    moon,
    hemi,
    dispose: () => {
      sun.dispose();
      moon.dispose();
    },
  };
}
