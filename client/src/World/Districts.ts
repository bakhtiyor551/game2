import { hash01 } from "./chunkMath";

export type DistrictType =
  | "downtown"
  | "residential"
  | "industrial"
  | "park"
  | "harbor";

export type DistrictInfo = {
  type: DistrictType;
  name: string;
  /** Building floor range */
  floorsMin: number;
  floorsMax: number;
  density: number;
  parkChance: number;
  treeDensity: number;
};

const DISTRICT_NAMES: Record<DistrictType, string[]> = {
  downtown: ["Центр", "Деловой квартал", "Сити"],
  residential: ["Спальники", "Жилой район", "Окраина"],
  industrial: ["Промзона", "Склады", "Порт-Индустриал"],
  park: ["Парк", "Сквер", "Аллея"],
  harbor: ["Набережная", "Пирс", "Док"],
};

/**
 * Soft district map from chunk coords — coherent neighborhoods, not random per tile.
 */
export function getDistrict(cx: number, cz: number): DistrictInfo {
  // Radial distance from origin city center
  const dist = Math.hypot(cx, cz);
  const angle = Math.atan2(cz, cx);
  const noise = hash01(cx, cz, 17);

  let type: DistrictType;
  if (dist < 1.4) {
    type = "downtown";
  } else if (dist < 3.2 && noise > 0.72) {
    type = "park";
  } else if (cz <= -2 && Math.abs(cx) < 3) {
    type = "harbor";
  } else if (cx >= 2 && cz >= 0 && noise > 0.45) {
    type = "industrial";
  } else if (dist > 4.5 && noise > 0.55) {
    type = noise > 0.8 ? "park" : "residential";
  } else if (Math.sin(angle * 3 + dist) > 0.55 && noise > 0.6) {
    type = "industrial";
  } else {
    type = "residential";
  }

  // Rare park islands inside residential belts
  if (type === "residential" && hash01(cx, cz, 99) > 0.93) {
    type = "park";
  }

  const names = DISTRICT_NAMES[type];
  const name = names[Math.floor(hash01(cx, cz, 3) * names.length)]!;

  switch (type) {
    case "downtown":
      return {
        type,
        name,
        floorsMin: 6,
        floorsMax: 18,
        density: 0.95,
        parkChance: 0.05,
        treeDensity: 0.15,
      };
    case "industrial":
      return {
        type,
        name,
        floorsMin: 1,
        floorsMax: 4,
        density: 0.7,
        parkChance: 0.02,
        treeDensity: 0.05,
      };
    case "park":
      return {
        type,
        name,
        floorsMin: 1,
        floorsMax: 2,
        density: 0.15,
        parkChance: 1,
        treeDensity: 0.9,
      };
    case "harbor":
      return {
        type,
        name,
        floorsMin: 2,
        floorsMax: 6,
        density: 0.55,
        parkChance: 0.2,
        treeDensity: 0.2,
      };
    default:
      return {
        type: "residential",
        name,
        floorsMin: 2,
        floorsMax: 8,
        density: 0.75,
        parkChance: 0.12,
        treeDensity: 0.35,
      };
  }
}
