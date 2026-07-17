import { Color3, StandardMaterial } from "@babylonjs/core";
import type { Scene } from "@babylonjs/core";
import type { DistrictType } from "./Districts";

/**
 * Shared materials — one set for all streamed chunks (GPU-friendly).
 */
export class WorldMaterials {
  readonly ground: StandardMaterial;
  readonly groundPark: StandardMaterial;
  readonly groundHarbor: StandardMaterial;
  readonly road: StandardMaterial;
  readonly sidewalk: StandardMaterial;
  readonly buildingA: StandardMaterial;
  readonly buildingB: StandardMaterial;
  readonly buildingC: StandardMaterial;
  readonly buildingBrick: StandardMaterial;
  readonly buildingMetal: StandardMaterial;
  readonly buildingConcrete: StandardMaterial;
  readonly glass: StandardMaterial;
  readonly glassNight: StandardMaterial;
  readonly roof: StandardMaterial;
  readonly shop: StandardMaterial;
  readonly lampPole: StandardMaterial;
  readonly lampGlow: StandardMaterial;
  readonly marking: StandardMaterial;
  readonly zebra: StandardMaterial;
  readonly trunk: StandardMaterial;
  readonly foliage: StandardMaterial;
  readonly foliageDark: StandardMaterial;
  readonly bench: StandardMaterial;
  readonly signalRed: StandardMaterial;
  readonly signalAmber: StandardMaterial;
  readonly signalGreen: StandardMaterial;
  readonly water: StandardMaterial;

  constructor(scene: Scene) {
    this.ground = mat(scene, "wm_ground", new Color3(0.26, 0.3, 0.27), 0.04);
    this.groundPark = mat(scene, "wm_ground_park", new Color3(0.22, 0.38, 0.2), 0.03);
    this.groundHarbor = mat(scene, "wm_ground_harbor", new Color3(0.32, 0.32, 0.3), 0.05);
    this.road = mat(scene, "wm_road", new Color3(0.14, 0.14, 0.16), 0.02);
    this.sidewalk = mat(scene, "wm_sidewalk", new Color3(0.48, 0.48, 0.46), 0.06);
    this.buildingA = mat(scene, "wm_bldg_a", new Color3(0.52, 0.48, 0.44), 0.08);
    this.buildingB = mat(scene, "wm_bldg_b", new Color3(0.38, 0.44, 0.5), 0.1);
    this.buildingC = mat(scene, "wm_bldg_c", new Color3(0.44, 0.4, 0.46), 0.07);
    this.buildingBrick = mat(scene, "wm_brick", new Color3(0.55, 0.32, 0.26), 0.05);
    this.buildingMetal = mat(scene, "wm_metal", new Color3(0.45, 0.48, 0.5), 0.35);
    this.buildingConcrete = mat(scene, "wm_concrete", new Color3(0.55, 0.55, 0.52), 0.06);
    this.glass = mat(scene, "wm_glass", new Color3(0.35, 0.5, 0.6), 0.45);
    this.glassNight = mat(scene, "wm_glass_night", new Color3(0.55, 0.5, 0.3), 0.2);
    this.glassNight.emissiveColor = new Color3(0.35, 0.28, 0.1);
    this.roof = mat(scene, "wm_roof", new Color3(0.22, 0.24, 0.26), 0.04);
    this.shop = mat(scene, "wm_shop", new Color3(0.7, 0.35, 0.28), 0.12);
    this.lampPole = mat(scene, "wm_pole", new Color3(0.2, 0.2, 0.22), 0.2);
    this.lampGlow = mat(scene, "wm_glow", new Color3(1, 0.9, 0.55), 0.01);
    this.lampGlow.emissiveColor = new Color3(0.55, 0.45, 0.15);
    this.marking = mat(scene, "wm_mark", new Color3(0.85, 0.82, 0.55), 0.01);
    this.zebra = mat(scene, "wm_zebra", new Color3(0.92, 0.92, 0.9), 0.01);
    this.trunk = mat(scene, "wm_trunk", new Color3(0.35, 0.22, 0.12), 0.03);
    this.foliage = mat(scene, "wm_foliage", new Color3(0.2, 0.45, 0.18), 0.04);
    this.foliageDark = mat(scene, "wm_foliage_d", new Color3(0.14, 0.32, 0.14), 0.03);
    this.bench = mat(scene, "wm_bench", new Color3(0.28, 0.2, 0.12), 0.05);
    this.signalRed = emissive(scene, "wm_sig_r", new Color3(0.9, 0.15, 0.1), new Color3(0.7, 0.05, 0.02));
    this.signalAmber = emissive(scene, "wm_sig_a", new Color3(0.95, 0.65, 0.1), new Color3(0.55, 0.3, 0.02));
    this.signalGreen = emissive(scene, "wm_sig_g", new Color3(0.15, 0.85, 0.25), new Color3(0.05, 0.45, 0.08));
    this.water = mat(scene, "wm_water", new Color3(0.15, 0.28, 0.42), 0.55);

    for (const m of [
      this.ground,
      this.groundPark,
      this.groundHarbor,
      this.road,
      this.sidewalk,
      this.buildingA,
      this.buildingB,
      this.buildingC,
      this.buildingBrick,
      this.buildingMetal,
      this.buildingConcrete,
      this.roof,
      this.shop,
      this.trunk,
      this.foliage,
      this.foliageDark,
      this.bench,
      this.water,
    ]) {
      m.freeze();
    }
  }

  groundFor(type: DistrictType): StandardMaterial {
    if (type === "park") return this.groundPark;
    if (type === "harbor") return this.groundHarbor;
    return this.ground;
  }

  buildingFor(type: DistrictType, roll: number): StandardMaterial {
    if (type === "downtown") {
      if (roll < 0.35) return this.glass;
      if (roll < 0.6) return this.buildingB;
      return this.buildingConcrete;
    }
    if (type === "industrial") {
      return roll < 0.5 ? this.buildingMetal : this.buildingConcrete;
    }
    if (type === "harbor") {
      return roll < 0.4 ? this.buildingBrick : this.buildingA;
    }
    if (roll < 0.3) return this.buildingBrick;
    if (roll < 0.6) return this.buildingA;
    if (roll < 0.85) return this.buildingC;
    return this.buildingB;
  }

  dispose(): void {
    const all = [
      this.ground,
      this.groundPark,
      this.groundHarbor,
      this.road,
      this.sidewalk,
      this.buildingA,
      this.buildingB,
      this.buildingC,
      this.buildingBrick,
      this.buildingMetal,
      this.buildingConcrete,
      this.glass,
      this.glassNight,
      this.roof,
      this.shop,
      this.lampPole,
      this.lampGlow,
      this.marking,
      this.zebra,
      this.trunk,
      this.foliage,
      this.foliageDark,
      this.bench,
      this.signalRed,
      this.signalAmber,
      this.signalGreen,
      this.water,
    ];
    for (const m of all) m.dispose();
  }
}

function mat(
  scene: Scene,
  name: string,
  diffuse: Color3,
  specular: number,
): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = diffuse;
  m.specularColor = new Color3(specular, specular, specular);
  m.fogEnabled = true;
  return m;
}

function emissive(
  scene: Scene,
  name: string,
  diffuse: Color3,
  emit: Color3,
): StandardMaterial {
  const m = mat(scene, name, diffuse, 0.1);
  m.emissiveColor = emit;
  return m;
}
