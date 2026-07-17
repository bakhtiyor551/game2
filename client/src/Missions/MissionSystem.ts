import {
  MeshBuilder,
  StandardMaterial,
  Color3,
  Vector3,
  Animation,
} from "@babylonjs/core";
import type { Scene, Mesh } from "@babylonjs/core";
import { MISSION_CATALOG, getMission } from "./catalog";
import type { MissionDef, MissionObjective } from "./catalog";
import type { Inventory } from "../Economy/Inventory";
import type { PlayerController } from "../Player/PlayerController";
import type { MissionSaveData } from "../types";

export type { MissionSaveData };

export type MissionWorldContext = {
  origin: Vector3;
  player: PlayerController;
  inventory: Inventory;
  isDriving: boolean;
  dialogueOpen: boolean;
  /** shop id currently open, or null */
  openShopId: string | null;
};

export type MissionHudState = {
  title: string;
  type: "main" | "side";
  objective: string;
  progress: string;
  rewardHint: string;
} | null;

export type MissionEvent =
  | { type: "started"; mission: MissionDef }
  | { type: "objective"; mission: MissionDef; label: string }
  | { type: "completed"; mission: MissionDef; rewardMoney: number }
  | { type: "toast"; message: string };

/**
 * Stage 6 — mission engine: objectives, markers, rewards, save.
 */
export class MissionSystem {
  private scene: Scene;
  private completed = new Set<string>();
  private active: MissionDef | null = null;
  private objectiveIndex = 0;
  private marker: Mesh | null = null;
  private wasDialogueOpen = false;
  private talkedThisObjective = false;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  load(data?: MissionSaveData | null): void {
    this.completed = new Set(data?.completed ?? []);
    this.clearMarker();
    this.active = null;
    this.objectiveIndex = 0;
    if (data?.activeId) {
      const m = getMission(data.activeId);
      if (m && !this.completed.has(m.id)) {
        this.active = m;
        this.objectiveIndex = Math.min(
          data.objectiveIndex ?? 0,
          m.objectives.length - 1,
        );
      }
    }
  }

  /** Call after world origin known — restore marker / auto-start. */
  bootstrap(origin: Vector3): MissionEvent[] {
    const events: MissionEvent[] = [];
    if (this.active) {
      this.refreshMarker(origin);
      events.push({ type: "started", mission: this.active });
      const obj = this.currentObjective();
      if (obj) events.push({ type: "objective", mission: this.active, label: obj.label });
      return events;
    }
    return this.tryAutoStart(origin);
  }

  toJSON(): MissionSaveData {
    return {
      completed: [...this.completed],
      activeId: this.active?.id ?? null,
      objectiveIndex: this.objectiveIndex,
    };
  }

  getCompleted(): string[] {
    return [...this.completed];
  }

  getActive(): MissionDef | null {
    return this.active;
  }

  getHudState(): MissionHudState {
    if (!this.active) return null;
    const obj = this.currentObjective();
    if (!obj) return null;
    return {
      title: this.active.title,
      type: this.active.type,
      objective: obj.label,
      progress: `${this.objectiveIndex + 1}/${this.active.objectives.length}`,
      rewardHint: `+$${this.active.rewardMoney}`,
    };
  }

  getLogLines(): string[] {
    const lines: string[] = [];
    for (const m of MISSION_CATALOG) {
      const done = this.completed.has(m.id);
      const active = this.active?.id === m.id;
      const locked = !done && !this.prereqsMet(m);
      let mark = "○";
      if (done) mark = "✓";
      else if (active) mark = "›";
      else if (locked) mark = "×";
      lines.push(`${mark} ${m.title}${done ? "" : ` (+$${m.rewardMoney})`}`);
    }
    return lines;
  }

  update(delta: number, ctx: MissionWorldContext): MissionEvent[] {
    void delta;
    const events: MissionEvent[] = [];
    if (!this.active) {
      events.push(...this.tryAutoStart(ctx.origin));
      return events;
    }

    if (ctx.dialogueOpen) {
      this.wasDialogueOpen = true;
    } else if (this.wasDialogueOpen) {
      this.talkedThisObjective = true;
      this.wasDialogueOpen = false;
    }

    const obj = this.currentObjective();
    if (!obj) return events;

    if (this.isObjectiveDone(obj, ctx)) {
      events.push(...this.advance(ctx));
    }

    if (this.marker) {
      this.marker.rotation.y += delta * 1.2;
    }

    return events;
  }

  private tryAutoStart(origin: Vector3): MissionEvent[] {
    const next = MISSION_CATALOG.find(
      (m) => !this.completed.has(m.id) && this.prereqsMet(m),
    );
    if (!next) return [];
    return this.start(next, origin);
  }

  private start(mission: MissionDef, origin: Vector3): MissionEvent[] {
    this.active = mission;
    this.objectiveIndex = 0;
    this.talkedThisObjective = false;
    this.wasDialogueOpen = false;
    this.refreshMarker(origin);
    const obj = this.currentObjective();
    const events: MissionEvent[] = [
      { type: "started", mission },
      { type: "toast", message: `Миссия: ${mission.title}` },
    ];
    if (obj) {
      events.push({ type: "objective", mission, label: obj.label });
    }
    return events;
  }

  private advance(ctx: MissionWorldContext): MissionEvent[] {
    if (!this.active) return [];
    const events: MissionEvent[] = [];
    this.objectiveIndex += 1;
    this.talkedThisObjective = false;
    this.wasDialogueOpen = false;

    if (this.objectiveIndex >= this.active.objectives.length) {
      return this.completeActive(ctx);
    }

    const obj = this.currentObjective();
    this.refreshMarker(ctx.origin);
    if (obj) {
      events.push({
        type: "objective",
        mission: this.active,
        label: obj.label,
      });
      events.push({ type: "toast", message: obj.label });
    }
    return events;
  }

  private completeActive(ctx: MissionWorldContext): MissionEvent[] {
    if (!this.active) return [];
    const mission = this.active;
    this.completed.add(mission.id);
    ctx.player.money += mission.rewardMoney;
    if (mission.rewardItem) {
      ctx.inventory.add(mission.rewardItem.code, mission.rewardItem.qty);
    }
    this.active = null;
    this.objectiveIndex = 0;
    this.clearMarker();

    const events: MissionEvent[] = [
      {
        type: "completed",
        mission,
        rewardMoney: mission.rewardMoney,
      },
      {
        type: "toast",
        message: `Выполнено: ${mission.title} (+$${mission.rewardMoney})`,
      },
    ];
    events.push(...this.tryAutoStart(ctx.origin));
    return events;
  }

  private isObjectiveDone(
    obj: MissionObjective,
    ctx: MissionWorldContext,
  ): boolean {
    switch (obj.type) {
      case "reach": {
        const target = ctx.origin.add(
          new Vector3(obj.offset.x, obj.offset.y, obj.offset.z),
        );
        const r = obj.radius ?? 3.5;
        return (
          Vector3.Distance(
            new Vector3(
              ctx.player.mesh.position.x,
              0,
              ctx.player.mesh.position.z,
            ),
            new Vector3(target.x, 0, target.z),
          ) <= r
        );
      }
      case "talk":
        return this.talkedThisObjective;
      case "drive":
        return ctx.isDriving;
      case "shop_open":
        return ctx.openShopId === obj.shopId;
      case "own_item":
        return ctx.inventory.has(obj.code, obj.qty ?? 1);
      default:
        return false;
    }
  }

  private currentObjective(): MissionObjective | null {
    if (!this.active) return null;
    return this.active.objectives[this.objectiveIndex] ?? null;
  }

  private prereqsMet(m: MissionDef): boolean {
    return (m.requires ?? []).every((id) => this.completed.has(id));
  }

  private refreshMarker(origin: Vector3): void {
    this.clearMarker();
    const obj = this.currentObjective();
    if (!obj || obj.type !== "reach") return;

    const pos = origin.add(
      new Vector3(obj.offset.x, 0.05, obj.offset.z),
    );
    const mat = new StandardMaterial("missionMarkerMat", this.scene);
    mat.diffuseColor = new Color3(0.95, 0.82, 0.2);
    mat.emissiveColor = new Color3(0.55, 0.45, 0.05);
    mat.freeze();

    const ring = MeshBuilder.CreateCylinder(
      "missionMarker",
      { height: 0.12, diameter: 2.6, tessellation: 16 },
      this.scene,
    );
    ring.position = pos;
    ring.material = mat;
    ring.isPickable = false;
    ring.checkCollisions = false;

    const pole = MeshBuilder.CreateBox(
      "missionPole",
      { width: 0.1, height: 2.4, depth: 0.1 },
      this.scene,
    );
    pole.position = pos.add(new Vector3(0, 1.2, 0));
    pole.material = mat;
    pole.parent = ring;
    pole.isPickable = false;

    const bob = new Animation(
      "missionBob",
      "position.y",
      30,
      Animation.ANIMATIONTYPE_FLOAT,
      Animation.ANIMATIONLOOPMODE_CYCLE,
    );
    bob.setKeys([
      { frame: 0, value: pos.y },
      { frame: 15, value: pos.y + 0.15 },
      { frame: 30, value: pos.y },
    ]);
    ring.animations = [bob];
    this.scene.beginAnimation(ring, 0, 30, true);

    this.marker = ring;
  }

  private clearMarker(): void {
    if (this.marker) {
      this.marker.dispose();
      this.marker = null;
    }
  }

  dispose(): void {
    this.clearMarker();
  }
}
