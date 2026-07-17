/** Shared types for Street Empire client */

export type Vec3 = { x: number; y: number; z: number };

export type PlayerState = {
  position: Vec3;
  rotationY: number;
  money: number;
  health: number;
  isCrouching: boolean;
};

export type InventorySaveStack = { code: string; qty: number };

export type MissionSaveData = {
  completed: string[];
  activeId: string | null;
  objectiveIndex: number;
};

export type SaveSlot = {
  id: string;
  name: string;
  updatedAt: string;
  player: PlayerState;
  dayTimeHours: number;
  inventory?: InventorySaveStack[];
  ownedProperties?: string[];
  missions?: MissionSaveData;
};

export type GameConfig = {
  walkSpeed: number;
  runSpeed: number;
  crouchSpeed: number;
  jumpForce: number;
  gravity: number;
  mouseSensitivity: number;
  autoSaveIntervalMs: number;
};

export const DEFAULT_CONFIG: GameConfig = {
  walkSpeed: 4.5,
  runSpeed: 8.5,
  crouchSpeed: 2.2,
  jumpForce: 7.5,
  gravity: -22,
  mouseSensitivity: 0.0022,
  autoSaveIntervalMs: 30_000,
};
