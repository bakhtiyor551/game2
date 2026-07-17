import {
  MeshBuilder,
  StandardMaterial,
  Color3,
  Vector3,
  Quaternion,
} from "@babylonjs/core";
import type { Scene, Mesh, AbstractMesh } from "@babylonjs/core";
import type { VehicleModelLibrary } from "./VehicleModels";

export type VehicleKind = "sedan" | "bike" | "truck";

export type VehicleDef = {
  kind: VehicleKind;
  maxSpeed: number;
  accel: number;
  brake: number;
  steer: number;
  drag: number;
  massHeight: number;
};

export const VEHICLE_DEFS: Record<VehicleKind, VehicleDef> = {
  sedan: {
    kind: "sedan",
    maxSpeed: 34,
    accel: 16,
    brake: 24,
    steer: 2.1,
    drag: 1.6,
    massHeight: 0.55,
  },
  bike: {
    kind: "bike",
    maxSpeed: 32,
    accel: 18,
    brake: 26,
    steer: 2.6,
    drag: 1.4,
    massHeight: 0.45,
  },
  truck: {
    kind: "truck",
    maxSpeed: 18,
    accel: 8,
    brake: 16,
    steer: 1.2,
    drag: 2.4,
    massHeight: 0.9,
  },
};

const PALETTE = [
  new Color3(0.75, 0.18, 0.16),
  new Color3(0.15, 0.35, 0.75),
  new Color3(0.92, 0.9, 0.85),
  new Color3(0.12, 0.12, 0.14),
  new Color3(0.2, 0.55, 0.35),
  new Color3(0.85, 0.65, 0.12),
];

export class Vehicle {
  readonly root: Mesh;
  readonly kind: VehicleKind;
  readonly def: VehicleDef;
  readonly isTraffic: boolean;
  speed = 0;
  yaw = 0;
  occupied = false;
  /** Parked until player steals / traffic never parked permanently after spawn start */
  isParked: boolean;
  /** World Y of the chassis (map ground + massHeight). Never snap to absolute 0.55. */
  private rideY: number;
  private parts: AbstractMesh[] = [];
  private visualDispose: (() => void) | null = null;
  private readonly id: string;

  constructor(
    scene: Scene,
    kind: VehicleKind,
    position: Vector3,
    yaw: number,
    opts: { traffic?: boolean; parked?: boolean; colorIndex?: number } = {},
  ) {
    this.kind = kind;
    this.def = VEHICLE_DEFS[kind];
    this.isTraffic = opts.traffic === true;
    this.isParked = opts.parked === true;
    this.yaw = yaw;
    this.rideY = position.y;
    this.id = `${kind}_${Math.random().toString(36).slice(2, 7)}`;

    this.root = MeshBuilder.CreateBox(
      `veh_${this.id}`,
      { width: 0.1, height: 0.1, depth: 0.1 },
      scene,
    );
    // Keep visible/zero-alpha so child GLBs still render under this mesh
    this.root.isVisible = true;
    this.root.visibility = 0;
    this.root.checkCollisions = false;
    this.root.isPickable = false;
    this.root.ellipsoid =
      kind === "truck"
        ? new Vector3(1.2, 1.1, 2.4)
        : kind === "bike"
          ? new Vector3(0.4, 0.7, 1.0)
          : new Vector3(0.95, 0.7, 2.0);
    this.root.ellipsoidOffset = new Vector3(0, this.def.massHeight, 0);
    this.root.position = position.clone();
    this.root.rotationQuaternion = Quaternion.FromEulerAngles(0, yaw, 0);

    const color = PALETTE[(opts.colorIndex ?? 0) % PALETTE.length]!;
    this.parts = buildVehicleMesh(scene, this.root, kind, color);
  }

  /** Swap box sedan for Ford Mustang GLB when library is ready. */
  attachModel(library: VehicleModelLibrary): boolean {
    if (this.kind !== "sedan" || !library.hasSedanModel) return false;
    const handle = library.attachSedan(this.root, this.id);
    if (!handle) {
      console.warn(`Keeping box mesh for ${this.id} (Mustang attach failed)`);
      return false;
    }
    for (const p of this.parts) p.dispose();
    this.parts = [];
    this.visualDispose?.();
    this.visualDispose = handle.dispose;
    return true;
  }

  get position(): Vector3 {
    return this.root.position;
  }

  get mesh(): Mesh {
    return this.root;
  }

  distanceTo(point: Vector3): number {
    return Vector3.Distance(this.root.position, point);
  }

  enter(): void {
    this.occupied = true;
    this.isParked = false;
  }

  exit(): void {
    this.occupied = false;
    this.speed *= 0.2;
  }

  /** Player-driven arcade physics */
  drive(delta: number, input: {
    forward: boolean;
    back: boolean;
    left: boolean;
    right: boolean;
    handbrake: boolean;
    boost: boolean;
  }): void {
    const d = this.def;
    let accel = 0;
    if (input.forward) accel += d.accel * (input.boost ? 1.35 : 1);
    if (input.back) accel -= input.forward ? 0 : d.brake * 0.55;
    if (input.handbrake) {
      this.speed *= Math.max(0, 1 - 3.5 * delta);
    } else {
      this.speed += accel * delta;
      // natural drag
      const drag = d.drag + Math.abs(this.speed) * 0.04;
      this.speed -= Math.sign(this.speed) * drag * delta;
      if (Math.abs(this.speed) < 0.05) this.speed = 0;
    }

    const max = d.maxSpeed * (input.boost ? 1.25 : 1);
    this.speed = Math.max(-max * 0.4, Math.min(max, this.speed));

    const steerFactor = Math.min(1, Math.abs(this.speed) / 8);
    if (input.left) this.yaw -= d.steer * steerFactor * delta * Math.sign(this.speed || 1);
    if (input.right) this.yaw += d.steer * steerFactor * delta * Math.sign(this.speed || 1);

    this.applyMotion(delta);
  }

  /** AI / parked idle */
  tickAi(delta: number, targetSpeed: number, steer: number): void {
    if (this.isParked || this.occupied) return;
    const d = this.def;
    if (this.speed < targetSpeed) this.speed += d.accel * 0.45 * delta;
    if (this.speed > targetSpeed) this.speed -= d.brake * 0.35 * delta;
    this.yaw += steer * delta;
    this.applyMotion(delta);
  }

  private applyMotion(delta: number): void {
    this.root.rotationQuaternion = Quaternion.FromEulerAngles(0, this.yaw, 0);
    const forward = new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    // Direct translate — avoid moveWithCollisions vs huge city (FPS killer)
    this.root.position.x += forward.x * this.speed * delta;
    this.root.position.z += forward.z * this.speed * delta;
    this.root.position.y = this.rideY;
  }

  dispose(): void {
    this.visualDispose?.();
    this.visualDispose = null;
    for (const p of this.parts) p.dispose();
    this.root.dispose();
  }
}

function buildVehicleMesh(
  scene: Scene,
  parent: Mesh,
  kind: VehicleKind,
  color: Color3,
): AbstractMesh[] {
  const parts: AbstractMesh[] = [];
  const bodyMat = new StandardMaterial(`vehMat_${parent.name}`, scene);
  bodyMat.diffuseColor = color;
  bodyMat.specularColor = new Color3(0.25, 0.25, 0.25);

  const dark = new StandardMaterial(`vehDark_${parent.name}`, scene);
  dark.diffuseColor = new Color3(0.08, 0.08, 0.1);

  const glass = new StandardMaterial(`vehGlass_${parent.name}`, scene);
  glass.diffuseColor = new Color3(0.35, 0.5, 0.65);
  glass.alpha = 0.55;

  if (kind === "bike") {
    const body = MeshBuilder.CreateBox(
      `${parent.name}_body`,
      { width: 0.45, height: 0.55, depth: 1.7 },
      scene,
    );
    body.parent = parent;
    body.position.y = 0.55;
    body.material = bodyMat;
    parts.push(body);

    for (const z of [-0.65, 0.65]) {
      const wheel = MeshBuilder.CreateCylinder(
        `${parent.name}_w_${z}`,
        { height: 0.12, diameter: 0.55, tessellation: 10 },
        scene,
      );
      wheel.parent = parent;
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(0, 0.28, z);
      wheel.material = dark;
      parts.push(wheel);
    }
    return parts;
  }

  const dims =
    kind === "truck"
      ? { w: 2.2, h: 1.6, d: 5.2, cabin: 1.1 }
      : { w: 1.85, h: 0.7, d: 4.2, cabin: 0.65 };

  const body = MeshBuilder.CreateBox(
    `${parent.name}_body`,
    { width: dims.w, height: dims.h, depth: dims.d },
    scene,
  );
  body.parent = parent;
  body.position.y = 0.45 + dims.h / 2;
  body.material = bodyMat;
  parts.push(body);

  const cabin = MeshBuilder.CreateBox(
    `${parent.name}_cabin`,
    {
      width: dims.w * 0.9,
      height: dims.cabin,
      depth: kind === "truck" ? dims.d * 0.35 : dims.d * 0.45,
    },
    scene,
  );
  cabin.parent = parent;
  cabin.position.y = 0.45 + dims.h + dims.cabin / 2;
  cabin.position.z = kind === "truck" ? dims.d * 0.22 : 0.15;
  cabin.material = glass;
  parts.push(cabin);

  const wheelZ = kind === "truck" ? [-1.8, -0.4, 1.6] : [-1.25, 1.25];
  const wheelX = [-dims.w * 0.45, dims.w * 0.45];
  for (const x of wheelX) {
    for (const z of wheelZ) {
      const wheel = MeshBuilder.CreateCylinder(
        `${parent.name}_w_${x}_${z}`,
        { height: 0.28, diameter: 0.7, tessellation: 10 },
        scene,
      );
      wheel.parent = parent;
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.35, z);
      wheel.material = dark;
      parts.push(wheel);
    }
  }

  return parts;
}
