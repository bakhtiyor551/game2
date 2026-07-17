import { UniversalCamera, Vector3 } from "@babylonjs/core";
import type { Scene, AbstractMesh } from "@babylonjs/core";
import type { GameConfig } from "../types";
import { DEFAULT_CONFIG } from "../types";

/**
 * Third-person follow camera (no scene raycasts — too costly on city GLBs).
 */
export class FollowCamera {
  readonly camera: UniversalCamera;
  private pitch = 0.35;
  private distance = 6.5;
  private readonly minPitch = -0.35;
  private readonly maxPitch = 1.15;
  private config: GameConfig;
  private mode: "onFoot" | "vehicle" = "onFoot";

  constructor(scene: Scene, canvas: HTMLCanvasElement, config: GameConfig = DEFAULT_CONFIG) {
    this.config = config;
    this.camera = new UniversalCamera("followCam", new Vector3(0, 4, -8), scene);
    this.camera.minZ = 0.3;
    this.camera.maxZ = 800;
    this.camera.fov = 0.95;
    this.camera.attachControl(canvas, false);
    this.camera.inputs.clear();
    scene.activeCamera = this.camera;
  }

  setMode(mode: "onFoot" | "vehicle"): void {
    this.mode = mode;
    this.distance = mode === "vehicle" ? 11 : 6.5;
  }

  applyLook(lookX: number, lookY: number): void {
    this.pitch = Math.min(
      this.maxPitch,
      Math.max(this.minPitch, this.pitch + lookY * this.config.mouseSensitivity),
    );
    void lookX;
  }

  update(target: AbstractMesh, yaw: number): void {
    const height = this.mode === "vehicle" ? 2.2 : 1.4;
    const desired = target.position.add(
      new Vector3(
        Math.sin(yaw) * Math.cos(this.pitch) * -this.distance,
        Math.sin(this.pitch) * this.distance + height,
        Math.cos(yaw) * Math.cos(this.pitch) * -this.distance,
      ),
    );
    const origin = target.position.add(new Vector3(0, height, 0));
    const lerp = this.mode === "vehicle" ? 0.2 : 0.28;
    this.camera.position = Vector3.Lerp(this.camera.position, desired, lerp);
    this.camera.setTarget(origin);
  }
}
