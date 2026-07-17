import {
  MeshBuilder,
  StandardMaterial,
  Color3,
  Vector3,
  Quaternion,
  AnimationGroup,
} from "@babylonjs/core";
import type { Scene, Mesh, AbstractMesh } from "@babylonjs/core";
import type { NpcModelLibrary, NpcVisualHandle } from "./NpcModels";

export type NpcRole = "civilian" | "shopkeeper" | "worker" | "tourist";

export type NpcMood = "idle" | "walk" | "flee" | "talk" | "sleep";

const SKIN = [
  new Color3(0.95, 0.78, 0.65),
  new Color3(0.72, 0.5, 0.35),
  new Color3(0.45, 0.3, 0.22),
];
const CLOTHES = [
  new Color3(0.2, 0.35, 0.7),
  new Color3(0.7, 0.2, 0.2),
  new Color3(0.2, 0.55, 0.3),
  new Color3(0.85, 0.85, 0.2),
  new Color3(0.15, 0.15, 0.18),
  new Color3(0.55, 0.35, 0.65),
];

export type NpcDef = {
  id: string;
  name: string;
  role: NpcRole;
  lines: string[];
};

export class NpcAgent {
  readonly root: Mesh;
  readonly def: NpcDef;
  yaw = 0;
  mood: NpcMood = "walk";
  speed = 1.8;
  private home: Vector3;
  private target: Vector3;
  private wait = 0;
  private parts: AbstractMesh[] = [];
  private wanderR: number;
  /** World Y of root (feet ~floorY-0 / body center convention ≈ walkSurface + 0.9). */
  private floorY: number;
  private visual: NpcVisualHandle | null = null;
  private walkClip: AnimationGroup | null = null;
  private idleClip: AnimationGroup | null = null;

  constructor(scene: Scene, def: NpcDef, origin: Vector3, sharedMats: {
    skin: StandardMaterial[];
    clothes: StandardMaterial[];
  }) {
    this.def = def;
    this.home = origin.clone();
    // origin.y = walk surface; NPC root sits ~0.9 above asphalt
    this.floorY = origin.y + 0.9;
    this.home.y = this.floorY;
    this.wanderR = 18 + Math.random() * 22;
    this.target = this.randomPoint();

    this.root = MeshBuilder.CreateBox(
      `npc_${def.id}`,
      { width: 0.05, height: 0.05, depth: 0.05 },
      scene,
    );
    this.root.isVisible = false;
    this.root.checkCollisions = false;
    this.root.isPickable = false;
    this.root.position = new Vector3(
      origin.x + (Math.random() - 0.5) * 20,
      this.floorY,
      origin.z + (Math.random() - 0.5) * 20,
    );

    const skin = sharedMats.skin[Math.floor(Math.random() * sharedMats.skin.length)]!;
    const cloth = sharedMats.clothes[Math.floor(Math.random() * sharedMats.clothes.length)]!;
    this.parts = buildPedestrian(scene, this.root, skin, cloth);
  }

  /** Replace capsule with Mixamo FBX clone from library. */
  attachModel(library: NpcModelLibrary, variantIndex: number): void {
    const handle = library.attach(this.root, this.def.id, variantIndex);
    if (!handle) return;
    for (const p of this.parts) p.dispose();
    this.parts = [];
    this.visual?.dispose();
    this.visual = handle;
    this.walkClip = handle.walk;
    this.idleClip = handle.idle;
    // Start in idle/paused; syncLocomotionAnim resumes walk when moving
    const startClip = this.idleClip ?? this.walkClip;
    if (startClip) {
      startClip.start(true, 1, startClip.from, startClip.to, false);
      startClip.pause();
      startClip.goToFrame(startClip.from);
    }
  }

  get position(): Vector3 {
    return this.root.position;
  }

  distanceTo(p: Vector3): number {
    return Vector3.Distance(this.root.position, p);
  }

  private randomPoint(): Vector3 {
    const a = Math.random() * Math.PI * 2;
    const r = 4 + Math.random() * this.wanderR;
    return new Vector3(
      this.home.x + Math.cos(a) * r,
      this.floorY,
      this.home.z + Math.sin(a) * r,
    );
  }

  /**
   * Day schedule: night sleep/slow, day walk, shopkeeper stays nearer home.
   */
  applySchedule(hours: number): void {
    if (hours < 6 || hours > 23) {
      this.mood = "sleep";
      this.speed = 0;
      return;
    }
    if (this.mood === "talk" || this.mood === "flee") return;
    // Keep shopkeepers walking nearby so Mixamo walk clips are visible
    if (this.def.role === "shopkeeper" && hours >= 9 && hours <= 20) {
      this.mood = "walk";
      this.speed = 1.1;
      this.wanderR = 8;
      return;
    }
    this.mood = "walk";
    this.speed =
      this.def.role === "worker" ? 2.4 : this.def.role === "tourist" ? 1.4 : 1.9;
  }

  reactToPlayer(playerPos: Vector3, playerSpeed: number): void {
    if (this.mood === "sleep" || this.mood === "talk") return;
    const d = this.distanceTo(playerPos);
    // Flee if player/car rushing nearby
    if (d < 5 && playerSpeed > 10) {
      this.mood = "flee";
      const away = this.root.position.subtract(playerPos);
      away.y = 0;
      if (away.lengthSquared() < 0.01) away.set(1, 0, 0);
      away.normalize();
      this.target = this.root.position.add(away.scale(14));
      this.target.y = this.floorY;
      this.speed = 4.2;
      this.wait = 0;
    } else if (this.mood === "flee" && d > 16) {
      this.mood = "walk";
      this.speed = 1.9;
    }
  }

  startTalk(): void {
    this.mood = "talk";
    this.speed = 0;
    this.wait = 0.4;
  }

  endTalk(): void {
    if (this.mood === "talk") {
      this.mood = "walk";
      this.speed = 1.8;
      this.target = this.randomPoint();
    }
  }

  update(delta: number): void {
    let moving = false;

    if (this.mood === "sleep") {
      // Stay near home at night
      const dx = this.home.x - this.root.position.x;
      const dz = this.home.z - this.root.position.z;
      if (dx * dx + dz * dz > 4) {
        this.yaw = Math.atan2(dx, dz);
        this.root.position.x += Math.sin(this.yaw) * 1.2 * delta;
        this.root.position.z += Math.cos(this.yaw) * 1.2 * delta;
        moving = true;
      }
      this.root.rotationQuaternion = Quaternion.FromEulerAngles(0, this.yaw, 0);
      this.syncLocomotionAnim(moving);
      return;
    }

    if (this.mood === "talk" || this.mood === "idle") {
      this.root.rotationQuaternion = Quaternion.FromEulerAngles(0, this.yaw, 0);
      this.syncLocomotionAnim(false);
      return;
    }

    if (this.wait > 0) {
      this.wait -= delta;
      this.syncLocomotionAnim(false);
      return;
    }

    const dx = this.target.x - this.root.position.x;
    const dz = this.target.z - this.root.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1.2) {
      this.wait = 1 + Math.random() * 3;
      this.target = this.randomPoint();
      this.syncLocomotionAnim(false);
      return;
    }

    this.yaw = Math.atan2(dx, dz);
    this.root.rotationQuaternion = Quaternion.FromEulerAngles(0, this.yaw, 0);
    const step = this.speed * delta;
    this.root.position.x += Math.sin(this.yaw) * step;
    this.root.position.z += Math.cos(this.yaw) * step;
    this.root.position.y = this.floorY;
    moving = step > 0;
    this.syncLocomotionAnim(moving || this.mood === "flee");
  }

  private syncLocomotionAnim(moving: boolean): void {
    const walk = this.walkClip;
    const idle = this.idleClip;
    if (!walk && !idle) return;

    const frozen = this.mood === "talk" || this.mood === "sleep";
    const clip = frozen ? (idle ?? walk)! : (walk ?? idle)!;
    const other = clip === walk ? idle : walk;

    if (other && other !== clip && other.isPlaying) {
      other.pause();
    }

    if (frozen) {
      if (!clip.isStarted) {
        clip.start(true, 1, clip.from, clip.to, false);
      }
      clip.pause();
      clip.goToFrame(clip.from);
      return;
    }

    // Mixamo walk loop while wandering / fleeing (even between waypoints)
    const speed =
      this.mood === "flee" ? 1.45 : moving ? 1.05 : 0.9;
    clip.speedRatio = speed;
    if (!clip.isStarted) {
      clip.start(true, speed, clip.from, clip.to, false);
    } else if (!clip.isPlaying) {
      clip.restart();
    }
  }

  facePoint(p: Vector3): void {
    const dx = p.x - this.root.position.x;
    const dz = p.z - this.root.position.z;
    this.yaw = Math.atan2(dx, dz);
    this.root.rotationQuaternion = Quaternion.FromEulerAngles(0, this.yaw, 0);
  }

  dispose(): void {
    this.visual?.dispose();
    this.visual = null;
    for (const p of this.parts) p.dispose();
    this.root.dispose();
  }
}

function buildPedestrian(
  scene: Scene,
  parent: Mesh,
  skin: StandardMaterial,
  cloth: StandardMaterial,
): AbstractMesh[] {
  const parts: AbstractMesh[] = [];
  const body = MeshBuilder.CreateCapsule(
    `${parent.name}_body`,
    { height: 1.55, radius: 0.28, tessellation: 6 },
    scene,
  );
  body.parent = parent;
  body.position.y = 0;
  body.material = cloth;
  body.isPickable = false;
  parts.push(body);

  const head = MeshBuilder.CreateSphere(
    `${parent.name}_head`,
    { diameter: 0.38, segments: 6 },
    scene,
  );
  head.parent = parent;
  head.position.y = 0.95;
  head.material = skin;
  head.isPickable = false;
  parts.push(head);
  return parts;
}

export function createSharedNpcMaterials(scene: Scene): {
  skin: StandardMaterial[];
  clothes: StandardMaterial[];
} {
  const skin = SKIN.map((c, i) => {
    const m = new StandardMaterial(`npcSkin_${i}`, scene);
    m.diffuseColor = c;
    m.specularColor = new Color3(0.05, 0.05, 0.05);
    m.freeze();
    return m;
  });
  const clothes = CLOTHES.map((c, i) => {
    const m = new StandardMaterial(`npcCloth_${i}`, scene);
    m.diffuseColor = c;
    m.specularColor = new Color3(0.08, 0.08, 0.08);
    m.freeze();
    return m;
  });
  return { skin, clothes };
}

export const NPC_CATALOG: NpcDef[] = [
  {
    id: "civ_anna",
    name: "Анна",
    role: "civilian",
    lines: [
      "Привет. В центре сегодня людно.",
      "Слышала, на набережной открыли новое кафе.",
      "Осторожнее на дороге — таксисты совсем озверели.",
    ],
  },
  {
    id: "shop_leo",
    name: "Лео",
    role: "shopkeeper",
    lines: [
      "Заходи, если что нужно. Пока только разговариваем.",
      "Товар будет в следующем обновлении — обещаю.",
      "Наличные всегда в цене в этом городе.",
    ],
  },
  {
    id: "work_max",
    name: "Макс",
    role: "worker",
    lines: [
      "Смена адская. Ещё час — и домой.",
      "Город растёт быстрее, чем успевают чинить дороги.",
      "Не стой на проезжей — тут и пешком опасно.",
    ],
  },
  {
    id: "tour_mia",
    name: "Мия",
    role: "tourist",
    lines: [
      "Вау, небоскрёбы! Подскажи, где метро?",
      "Я тут впервые. Есть что посмотреть вечером?",
      "Фото на память… Хотя камеры пока нет.",
    ],
  },
  {
    id: "civ_boris",
    name: "Борис",
    role: "civilian",
    lines: [
      "Эй. Ты не из полиции, верно?",
      "Держись подальше от промзоны ночью.",
      "Если ищешь работу — миссии скоро появятся.",
    ],
  },
  {
    id: "shop_rina",
    name: "Рина",
    role: "shopkeeper",
    lines: [
      "Добрый день. Примерки завтра, сегодня — болтовня.",
      "У нас лучший кофе в квартале. Ну, когда будет кофе.",
      "Не гоняй рядом с витриной, ладно?",
    ],
  },
];
