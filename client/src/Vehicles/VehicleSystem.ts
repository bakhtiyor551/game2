import { Vector3 } from "@babylonjs/core";
import type { Scene } from "@babylonjs/core";
import { Vehicle } from "./Vehicle";
import type { VehicleKind } from "./Vehicle";
import { createParkingLot, trafficLoopWaypoints, TrafficController } from "./Parking";
import type { ParkingSpot } from "./Parking";
import { VehicleModelLibrary } from "./VehicleModels";
import type { PlayerController } from "../Player/PlayerController";
import type { InputState } from "../Player/Input";

export type VehicleSystemOptions = {
  origin: Vector3;
  parkCount?: number;
  trafficCount?: number;
};

/**
 * Stage 3 — vehicles, parking, arcade drive, simple traffic loop.
 * Sedans use Ford Mustang 1965 GLB when available.
 */
export class VehicleSystem {
  private scene: Scene;
  private playerVehicles: Vehicle[] = [];
  private trafficVehicles: Vehicle[] = [];
  private traffic: TrafficController | null = null;
  private spots: ParkingSpot[] = [];
  private driven: Vehicle | null = null;
  private interactLock = false;
  private models: VehicleModelLibrary | null = null;
  nearbyPrompt: string | null = null;

  private constructor(scene: Scene) {
    this.scene = scene;
  }

  static async create(
    scene: Scene,
    opts: VehicleSystemOptions,
    onProgress?: (label: string) => void,
  ): Promise<VehicleSystem> {
    const sys = new VehicleSystem(scene);
    const models = new VehicleModelLibrary();
    await models.load(scene, onProgress);
    sys.models = models;
    sys.bootstrap(opts);
    let attached = 0;
    for (const v of sys.playerVehicles) {
      if (v.attachModel(models)) attached += 1;
    }
    for (const v of sys.trafficVehicles) {
      if (v.attachModel(models)) attached += 1;
    }
    console.info(
      `Vehicles: mustangReady=${models.hasSedanModel}, sedansWithGlb=${attached}`,
    );
    return sys;
  }

  get hasSedanModel(): boolean {
    return this.models?.hasSedanModel ?? false;
  }

  /** @deprecated alias */
  get hasPorscheModel(): boolean {
    return this.hasSedanModel;
  }

  get activeVehicle(): Vehicle | null {
    return this.driven;
  }

  get isDriving(): boolean {
    return this.driven !== null;
  }

  get speedKmh(): number {
    if (!this.driven) return 0;
    return Math.abs(this.driven.speed) * 3.6;
  }

  /** Spawn a newly purchased car next to the player. */
  spawnOwnedVehicle(kind: VehicleKind, near: Vector3): Vehicle {
    const pos = near.add(new Vector3(3.5, 0.55, 1.5));
    const v = new Vehicle(this.scene, kind, pos, 0, {
      parked: true,
      colorIndex: 3 + this.playerVehicles.length,
    });
    if (this.models) v.attachModel(this.models);
    this.playerVehicles.push(v);
    return v;
  }

  private bootstrap(opts: VehicleSystemOptions): void {
    const origin = opts.origin;
    const park = createParkingLot(this.scene, origin, opts.parkCount ?? 6);
    this.spots = park.spots;
    this.playerVehicles = park.vehicles;

    const loop = trafficLoopWaypoints(origin, 48);
    const kinds: VehicleKind[] = ["sedan", "sedan", "truck", "bike", "sedan"];
    const count = opts.trafficCount ?? 5;
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const a = t * Math.PI * 2;
      const pos = origin.add(new Vector3(Math.cos(a) * 48, 0.55, Math.sin(a) * 48));
      const yaw = a + Math.PI / 2;
      const v = new Vehicle(this.scene, kinds[i % kinds.length]!, pos, yaw, {
        traffic: true,
        parked: false,
        colorIndex: i + 1,
      });
      this.trafficVehicles.push(v);
    }
    this.traffic = new TrafficController(this.trafficVehicles, loop);
  }

  /**
   * Call every frame. Returns whether player movement should be skipped.
   */
  update(delta: number, player: PlayerController, input: InputState): boolean {
    this.nearbyPrompt = null;

    if (this.driven) {
      this.driven.drive(delta, {
        forward: input.forward,
        back: input.back,
        left: input.left,
        right: input.right,
        handbrake: input.jump || input.crouch,
        boost: input.run,
      });

      // Sync player pose to vehicle (hidden)
      player.setPosition({
        x: this.driven.position.x,
        y: this.driven.position.y + 0.2,
        z: this.driven.position.z,
      });
      player.setYaw(this.driven.yaw);

      if (input.interact && !this.interactLock) {
        this.exitVehicle(player);
        this.interactLock = true;
      }
      if (!input.interact) this.interactLock = false;

      this.traffic?.update(delta);
      return true;
    }

    // Find nearest enterable car
    const all = [...this.playerVehicles, ...this.trafficVehicles];
    let nearest: Vehicle | null = null;
    let best = 4.2;
    for (const v of all) {
      if (v.occupied) continue;
      const d = v.distanceTo(player.mesh.position);
      if (d < best) {
        best = d;
        nearest = v;
      }
    }

    if (nearest) {
      this.nearbyPrompt = `F — сесть в ${labelKind(nearest.kind)}`;
      if (input.interact && !this.interactLock) {
        this.enterVehicle(nearest, player);
        this.interactLock = true;
      }
    }
    if (!input.interact) this.interactLock = false;

    this.traffic?.update(delta);
    return false;
  }

  private enterVehicle(v: Vehicle, player: PlayerController): void {
    v.enter();
    this.driven = v;
    player.setInVehicle(true);
  }

  private exitVehicle(player: PlayerController): void {
    if (!this.driven) return;
    const v = this.driven;
    const side = new Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw));
    player.setPosition({
      x: v.position.x + side.x * 2.2,
      y: Math.max(v.position.y - 0.1, 0.5),
      z: v.position.z + side.z * 2.2,
    });
    player.setYaw(v.yaw);
    v.exit();
    this.driven = null;
    player.setInVehicle(false);
  }

  dispose(): void {
    for (const v of this.playerVehicles) v.dispose();
    for (const v of this.trafficVehicles) v.dispose();
    for (const s of this.spots) s.marker.dispose();
    this.models?.dispose();
    this.models = null;
  }
}

function labelKind(kind: VehicleKind): string {
  if (kind === "bike") return "мотоцикл";
  if (kind === "truck") return "грузовик";
  return "Mustang";
}
