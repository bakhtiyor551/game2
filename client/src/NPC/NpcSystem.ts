import { Vector3 } from "@babylonjs/core";
import type { Scene } from "@babylonjs/core";
import {
  NpcAgent,
  NPC_CATALOG,
  createSharedNpcMaterials,
} from "./Npc";
import type { NpcDef } from "./Npc";
import { NpcModelLibrary } from "./NpcModels";
import type { PlayerController } from "../Player/PlayerController";
import type { InputState } from "../Player/Input";

export type DialogueState = {
  speaker: string;
  line: string;
  open: boolean;
} | null;

/**
 * Stage 4 — pedestrians, schedules, reactions, simple dialogue (E).
 * Models: client/public/models/npc/*.fbx
 */
export class NpcSystem {
  private agents: NpcAgent[] = [];
  private talking: NpcAgent | null = null;
  private lineIndex = 0;
  private talkLock = false;
  private models: NpcModelLibrary | null = null;
  nearbyPrompt: string | null = null;
  dialogue: DialogueState = null;

  private constructor() {}

  static async create(
    scene: Scene,
    origin: Vector3,
    count = 8,
    onProgress?: (done: number, total: number, file: string) => void,
  ): Promise<NpcSystem> {
    const sys = new NpcSystem();
    const mats = createSharedNpcMaterials(scene);
    const models = new NpcModelLibrary();
    await models.load(scene, onProgress);
    sys.models = models;

    const n = Math.max(1, count);
    for (let i = 0; i < n; i++) {
      const catalog = NPC_CATALOG[i % NPC_CATALOG.length]!;
      const def: NpcDef = {
        ...catalog,
        id: `${catalog.id}_${i}`,
      };
      const home = origin.add(
        new Vector3(
          Math.cos((i / n) * Math.PI * 2) * (10 + (i % 5) * 3),
          0,
          Math.sin((i / n) * Math.PI * 2) * (10 + (i % 5) * 3),
        ),
      );
      const agent = new NpcAgent(scene, def, home, mats);
      if (models.isReady) {
        agent.attachModel(models, i);
      }
      sys.agents.push(agent);
    }
    return sys;
  }

  get count(): number {
    return this.agents.length;
  }

  update(
    delta: number,
    player: PlayerController,
    input: InputState,
    hours: number,
    playerSpeed: number,
  ): void {
    this.nearbyPrompt = null;

    for (const a of this.agents) {
      a.applySchedule(hours);
      a.reactToPlayer(player.mesh.position, playerSpeed);
      a.update(delta);
    }

    if (this.talking) {
      this.dialogue = {
        open: true,
        speaker: this.talking.def.name,
        line: this.talking.def.lines[this.lineIndex] ?? "…",
      };
      this.talking.facePoint(player.mesh.position);
      this.nearbyPrompt = "E — далее · F — уйти";

      if (input.interact && !this.talkLock) {
        this.talkLock = true;
        this.closeDialogue();
      } else if (input.talk && !this.talkLock) {
        this.talkLock = true;
        this.lineIndex += 1;
        if (this.lineIndex >= this.talking.def.lines.length) {
          this.closeDialogue();
        }
      }
      if (!input.talk && !input.interact) this.talkLock = false;
      return;
    }

    this.dialogue = null;

    let nearest: NpcAgent | null = null;
    let best = 3.2;
    for (const a of this.agents) {
      if (a.mood === "sleep" || a.mood === "flee") continue;
      const d = a.distanceTo(player.mesh.position);
      if (d < best) {
        best = d;
        nearest = a;
      }
    }

    if (nearest) {
      this.nearbyPrompt = `E — поговорить с ${nearest.def.name}`;
      if (input.talk && !this.talkLock) {
        this.talkLock = true;
        this.talking = nearest;
        this.lineIndex = 0;
        nearest.startTalk();
        nearest.facePoint(player.mesh.position);
      }
    }
    if (!input.talk) this.talkLock = false;
  }

  private closeDialogue(): void {
    this.talking?.endTalk();
    this.talking = null;
    this.lineIndex = 0;
    this.dialogue = null;
  }

  dispose(): void {
    for (const a of this.agents) a.dispose();
    this.agents.length = 0;
    this.models?.dispose();
    this.models = null;
  }
}
