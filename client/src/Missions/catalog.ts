import type { Vec3 } from "../types";

export type MissionObjective =
  | {
      type: "reach";
      label: string;
      /** Offset from world spawn origin */
      offset: Vec3;
      radius?: number;
    }
  | { type: "talk"; label: string }
  | { type: "drive"; label: string }
  | { type: "shop_open"; shopId: string; label: string }
  | { type: "own_item"; code: string; qty?: number; label: string };

export type MissionDef = {
  id: string;
  title: string;
  type: "main" | "side";
  description: string;
  /** Must complete these mission ids first */
  requires?: string[];
  rewardMoney: number;
  rewardItem?: { code: string; qty: number };
  objectives: MissionObjective[];
};

/** Act 1 starter chain — all relative to spawn origin. */
export const MISSION_CATALOG: MissionDef[] = [
  {
    id: "intro_01",
    title: "Добро пожаловать",
    type: "main",
    description: "Осмотрись в городе: точка, разговор, кофе.",
    rewardMoney: 400,
    objectives: [
      {
        type: "reach",
        label: "Доберись до жёлтой точки",
        offset: { x: -4, y: 0, z: 10 },
        radius: 3.5,
      },
      { type: "talk", label: "Поговори с любым прохожим (E)" },
      {
        type: "own_item",
        code: "coffee",
        qty: 1,
        label: "Купи кофе в Corner Mart",
      },
    ],
  },
  {
    id: "side_wheels",
    title: "На колёсах",
    type: "side",
    description: "Сядь за руль любой машины.",
    requires: ["intro_01"],
    rewardMoney: 250,
    objectives: [{ type: "drive", label: "Сядь в авто (F рядом с машиной)" }],
  },
  {
    id: "side_package",
    title: "Курьерская доставка",
    type: "side",
    description: "Забери свёрток и отнеси на точку сдачи.",
    requires: ["intro_01"],
    rewardMoney: 350,
    rewardItem: { code: "snack", qty: 2 },
    objectives: [
      {
        type: "reach",
        label: "Забери посылку",
        offset: { x: 12, y: 0, z: -6 },
        radius: 3.2,
      },
      {
        type: "reach",
        label: "Доставь посылку",
        offset: { x: -16, y: 0, z: 4 },
        radius: 3.2,
      },
    ],
  },
  {
    id: "side_realty",
    title: "Крыша над головой",
    type: "side",
    description: "Загляни в агентство недвижимости.",
    requires: ["intro_01"],
    rewardMoney: 200,
    objectives: [
      {
        type: "shop_open",
        shopId: "realty",
        label: "Открой Empire Realty (E у маркера)",
      },
    ],
  },
];

export function getMission(id: string): MissionDef | undefined {
  return MISSION_CATALOG.find((m) => m.id === id);
}
