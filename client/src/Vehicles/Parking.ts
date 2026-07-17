import { Vector3, MeshBuilder, StandardMaterial, Color3 } from "@babylonjs/core";
import type { Scene, Mesh } from "@babylonjs/core";
import { Vehicle } from "./Vehicle";
import type { VehicleKind } from "./Vehicle";

export type ParkingSpot = {
  position: Vector3;
  yaw: number;
  marker: Mesh;
};

/**
 * Spawns parking bays + parked cars around an origin.
 */
export function createParkingLot(
  scene: Scene,
  origin: Vector3,
  count = 6,
): { spots: ParkingSpot[]; vehicles: Vehicle[] } {
  const spots: ParkingSpot[] = [];
  const vehicles: Vehicle[] = [];

  const markMat = new StandardMaterial("parkMark", scene);
  markMat.diffuseColor = new Color3(0.85, 0.85, 0.2);
  markMat.alpha = 0.55;

  // All sedans → Mustang GLB when loaded (bike/truck stay box in traffic)
  const kinds: VehicleKind[] = ["sedan", "sedan", "sedan", "sedan", "sedan", "sedan"];

  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / 3);
    const col = i % 3;
    const pos = origin.add(
      new Vector3((col - 1) * 4.5, 0, 12 + row * 7 + (col % 2) * 0.5),
    );
    const yaw = Math.PI; // face south/out

    const marker = MeshBuilder.CreateGround(
      `park_${i}`,
      { width: 2.6, height: 5.2 },
      scene,
    );
    marker.position = pos.add(new Vector3(0, 0.04, 0));
    marker.rotation.y = yaw;
    marker.material = markMat;
    spots.push({ position: pos.clone(), yaw, marker });

    const kind = kinds[i % kinds.length]!;
    // Chassis sits massHeight above the lot (origin.y = terrain height)
    const car = new Vehicle(scene, kind, pos.add(new Vector3(0, 0.55, 0)), yaw, {
      parked: true,
      colorIndex: i + 2,
    });
    vehicles.push(car);
  }

  return { spots, vehicles };
}

/**
 * Waypoints for a rectangular traffic loop around origin.
 */
export function trafficLoopWaypoints(origin: Vector3, radius = 40): Vector3[] {
  const r = radius;
  return [
    origin.add(new Vector3(-r, 0, -r)),
    origin.add(new Vector3(r, 0, -r)),
    origin.add(new Vector3(r, 0, r)),
    origin.add(new Vector3(-r, 0, r)),
  ];
}

export class TrafficController {
  private vehicles: Vehicle[];
  private waypoints: Vector3[];
  private targets: number[];

  constructor(vehicles: Vehicle[], waypoints: Vector3[]) {
    this.vehicles = vehicles;
    this.waypoints = waypoints;
    this.targets = vehicles.map((_, i) => i % waypoints.length);
  }

  update(delta: number): void {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i]!;
      if (v.occupied || v.isParked) continue;

      const ti = this.targets[i]!;
      const wp = this.waypoints[ti]!;
      const pos = v.position;
      const dx = wp.x - pos.x;
      const dz = wp.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 6) {
        this.targets[i] = (ti + 1) % this.waypoints.length;
        continue;
      }

      const desiredYaw = Math.atan2(dx, dz);
      let dyaw = desiredYaw - v.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;

      // Simple separation
      let targetSpeed = 12;
      for (let j = 0; j < this.vehicles.length; j++) {
        if (i === j) continue;
        const other = this.vehicles[j]!;
        if (other.distanceTo(pos) < 10) {
          targetSpeed = Math.min(targetSpeed, 4);
        }
      }

      const steer = Math.max(-1.8, Math.min(1.8, dyaw * 2.2));
      v.tickAi(delta, targetSpeed, steer);
    }
  }
}
