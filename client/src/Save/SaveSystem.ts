import type {
  PlayerState,
  SaveSlot,
  InventorySaveStack,
  MissionSaveData,
} from "../types";

const STORAGE_KEY = "street_empire_saves";
const AUTO_SLOT = "autosave";
const MANUAL_SLOT = "manual";

function nowIso(): string {
  return new Date().toISOString();
}

function readAll(): Record<string, SaveSlot> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, SaveSlot>;
  } catch {
    return {};
  }
}

function writeAll(slots: Record<string, SaveSlot>): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(slots));
}

export type SaveExtras = {
  inventory?: InventorySaveStack[];
  ownedProperties?: string[];
  missions?: MissionSaveData;
};

export class SaveSystem {
  save(
    player: PlayerState,
    dayTimeHours: number,
    slotId: string = MANUAL_SLOT,
    name = "Manual Save",
    extras: SaveExtras = {},
  ): SaveSlot {
    const slots = readAll();
    const slot: SaveSlot = {
      id: slotId,
      name,
      updatedAt: nowIso(),
      player,
      dayTimeHours,
      inventory: extras.inventory,
      ownedProperties: extras.ownedProperties,
      missions: extras.missions,
    };
    slots[slotId] = slot;
    writeAll(slots);
    return slot;
  }

  autosave(
    player: PlayerState,
    dayTimeHours: number,
    extras: SaveExtras = {},
  ): SaveSlot {
    return this.save(player, dayTimeHours, AUTO_SLOT, "Autosave", extras);
  }

  load(slotId: string = MANUAL_SLOT): SaveSlot | null {
    const slots = readAll();
    return slots[slotId] ?? slots[AUTO_SLOT] ?? null;
  }

  list(): SaveSlot[] {
    return Object.values(readAll()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    );
  }
}
