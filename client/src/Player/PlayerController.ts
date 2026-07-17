import {
  MeshBuilder,
  StandardMaterial,
  Color3,
  Vector3,
  Quaternion,
  SceneLoader,
  TransformNode,
  AnimationGroup,
} from "@babylonjs/core";
import type { Scene, Mesh } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import type { GameConfig, PlayerState, Vec3 } from "../types";
import { DEFAULT_CONFIG } from "../types";
import type { InputState } from "./Input";

const PLAYER_HEIGHT = 1.8;
/** Meshy biped walk (skinned). Optional run: /models/player_run.glb */
const MODEL_URL = "/models/player_walk.glb";
const RUN_MODEL_URL = "/models/player_run.glb";

export class PlayerController {
  /** Invisible collision capsule — camera / movement root. */
  readonly mesh: Mesh;
  private visualRoot: TransformNode | null = null;
  private visualBaseY = -PLAYER_HEIGHT * 0.5;
  private visualBaseScale = 1;
  private animTime = 0;
  private movingBlend = 0;
  private animGroups: AnimationGroup[] = [];
  private activeAnim: AnimationGroup | null = null;
  private activeSpeed = 1;
  private hasClips = false;
  private walkGroup: AnimationGroup | null = null;
  private runGroup: AnimationGroup | null = null;
  velocity = new Vector3(0, 0, 0);
  grounded = true;
  isCrouching = false;
  /** Hidden while driving — mesh.isVisible alone does not hide GLB children. */
  private inVehicle = false;
  private yaw = 0;
  private config: GameConfig;
  money = 15_000;
  health = 100;

  constructor(scene: Scene, config: GameConfig = DEFAULT_CONFIG) {
    this.config = config;

    this.mesh = MeshBuilder.CreateCapsule(
      "player",
      { height: PLAYER_HEIGHT, radius: 0.35, tessellation: 12 },
      scene,
    );
    this.mesh.position = new Vector3(0, PLAYER_HEIGHT * 0.5, 0);
    this.mesh.checkCollisions = true;
    this.mesh.ellipsoid = new Vector3(0.35, 0.9, 0.35);
    this.mesh.ellipsoidOffset = new Vector3(0, 0.9, 0);
    this.mesh.isVisible = false;
    this.mesh.isPickable = false;

    const placeholder = MeshBuilder.CreateCapsule(
      "playerPlaceholder",
      { height: PLAYER_HEIGHT, radius: 0.35, tessellation: 12 },
      scene,
    );
    placeholder.parent = this.mesh;
    placeholder.position = Vector3.Zero();
    placeholder.isPickable = false;
    placeholder.checkCollisions = false;
    const mat = new StandardMaterial("playerMat", scene);
    mat.diffuseColor = new Color3(0.2, 0.55, 0.85);
    mat.specularColor = new Color3(0.15, 0.15, 0.15);
    placeholder.material = mat;
    this.visualRoot = placeholder;
  }

  /** Load skinned Meshy GLB (+ optional run clip from second file). */
  async loadModel(url = MODEL_URL): Promise<void> {
    const scene = this.mesh.getScene();
    try {
      const { rootUrl, filename } = splitUrl(url);
      const result = await SceneLoader.ImportMeshAsync(
        "",
        rootUrl,
        filename,
        scene,
      );
      if (!result.meshes.length) return;

      for (const g of this.animGroups) g.dispose();
      this.animGroups = [];
      this.activeAnim = null;
      this.activeSpeed = 1;
      this.hasClips = false;
      this.walkGroup = null;
      this.runGroup = null;

      this.visualRoot?.dispose();
      const holder = new TransformNode("playerVisual", scene);
      holder.parent = this.mesh;

      const importRoot =
        result.meshes.find((m) => m.name === "__root__") ?? result.meshes[0]!;
      importRoot.parent = holder;

      for (const m of result.meshes) {
        m.isPickable = false;
        m.checkCollisions = false;
        m.skeleton?.returnToRest();
      }

      // Meshy biped often faces +Z already; slight fix if needed
      holder.rotation.y = 0;
      holder.position.set(0, 0, 0);
      holder.scaling.setAll(1);
      holder.computeWorldMatrix(true);

      const bounds = holder.getHierarchyBoundingVectors(true);
      const size = bounds.max.subtract(bounds.min);
      const height = Math.max(size.y, 0.01);
      const scale = PLAYER_HEIGHT / height;
      holder.scaling.setAll(scale);
      holder.computeWorldMatrix(true);

      const bounds2 = holder.getHierarchyBoundingVectors(true);
      const capsuleBottom =
        this.mesh.getAbsolutePosition().y - PLAYER_HEIGHT * 0.5;
      holder.position.y += capsuleBottom - bounds2.min.y;

      this.visualBaseY = holder.position.y;
      this.visualBaseScale = scale;
      this.visualRoot = holder;

      this.animGroups = [...(result.animationGroups ?? [])];
      this.walkGroup =
        this.animGroups.find((g) => /walk/i.test(g.name)) ??
        this.animGroups[0] ??
        null;

      // Optional second GLB with Running — merge clips onto same bone names
      await this.tryLoadExtraRunClip(scene, holder);

      this.hasClips = this.animGroups.length > 0;
      for (const g of this.animGroups) {
        g.stop();
      }
      // Idle = walk clip paused on first frame
      if (this.walkGroup) {
        this.walkGroup.start(
          true,
          1,
          this.walkGroup.from,
          this.walkGroup.to,
          false,
        );
        this.walkGroup.pause();
        this.walkGroup.goToFrame(this.walkGroup.from);
        this.activeAnim = this.walkGroup;
        this.activeSpeed = 0;
      }

      console.info(
        `Player model loaded: ${filename}, clips=${this.animGroups.length}`,
        this.animGroups.map((g) => g.name),
        `(animationsEnabled=${scene.animationsEnabled})`,
      );
    } catch (err) {
      console.warn("Player model load failed, keeping placeholder:", err);
    }
  }

  private async tryLoadExtraRunClip(
    scene: Scene,
    holder: TransformNode,
  ): Promise<void> {
    try {
      const { rootUrl, filename } = splitUrl(RUN_MODEL_URL);
      const res = await fetch(rootUrl + filename, { method: "HEAD" });
      if (!res.ok) return;

      const runResult = await SceneLoader.ImportMeshAsync(
        "",
        rootUrl,
        filename,
        scene,
      );
      const srcGroup =
        runResult.animationGroups.find((g) => /run/i.test(g.name)) ??
        runResult.animationGroups[0];
      if (!srcGroup) {
        for (const m of runResult.meshes) m.dispose();
        for (const g of runResult.animationGroups) g.dispose();
        return;
      }

      const nameMap = new Map<string, TransformNode | Mesh>();
      for (const n of holder.getChildTransformNodes(true)) {
        nameMap.set(n.name, n);
      }
      for (const m of holder.getChildMeshes(true)) {
        nameMap.set(m.name, m);
      }

      const cloned = srcGroup.clone("player_run", (oldTarget) => {
        if (!oldTarget) return null;
        const name = (oldTarget as { name?: string }).name;
        return name ? (nameMap.get(name) ?? null) : null;
      });

      for (const m of runResult.meshes) m.dispose(false, true);
      for (const g of runResult.animationGroups) g.dispose();

      if (cloned) {
        cloned.name = "run";
        this.runGroup = cloned;
        this.animGroups.push(cloned);
      }
    } catch {
      // player_run.glb optional
    }
  }

  get rotationY(): number {
    return this.yaw;
  }

  get isInVehicle(): boolean {
    return this.inVehicle;
  }

  /** Hide skinned model while driving (parent mesh.isVisible is not recursive). */
  setInVehicle(inVehicle: boolean): void {
    this.inVehicle = inVehicle;
    this.mesh.checkCollisions = !inVehicle;
    if (this.visualRoot) {
      this.visualRoot.setEnabled(!inVehicle);
      for (const m of this.visualRoot.getChildMeshes(true)) {
        m.setEnabled(!inVehicle);
        m.isVisible = !inVehicle;
      }
    }
    if (inVehicle) {
      this.activeAnim?.pause();
    }
  }

  setYaw(yaw: number): void {
    this.yaw = yaw;
    this.mesh.rotationQuaternion = Quaternion.FromEulerAngles(0, yaw, 0);
  }

  applyLookDelta(dx: number): void {
    this.yaw += dx;
    this.mesh.rotationQuaternion = Quaternion.FromEulerAngles(0, this.yaw, 0);
  }

  update(delta: number, input: InputState): void {
    if (this.inVehicle) return;

    this.isCrouching = input.crouch && this.grounded;
    const height = this.isCrouching ? 1.2 : PLAYER_HEIGHT;
    this.mesh.scaling.y = height / PLAYER_HEIGHT;

    let speed = this.config.walkSpeed;
    if (this.isCrouching) speed = this.config.crouchSpeed;
    else if (input.run) speed = this.config.runSpeed;

    const forward = new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const right = new Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const move = new Vector3(0, 0, 0);
    if (input.forward) move.addInPlace(forward);
    if (input.back) move.addInPlace(forward.scale(-1));
    if (input.left) move.addInPlace(right.scale(-1));
    if (input.right) move.addInPlace(right);

    const wantsMove = move.lengthSquared() > 0;
    if (wantsMove) {
      move.normalize().scaleInPlace(speed * delta);
    }

    this.velocity.y += this.config.gravity * delta;
    if (this.grounded && input.jump && !this.isCrouching) {
      this.velocity.y = this.config.jumpForce;
      this.grounded = false;
    }

    const displacement = new Vector3(move.x, this.velocity.y * delta, move.z);
    if (this.mesh.checkCollisions) {
      this.mesh.moveWithCollisions(displacement);
    } else {
      this.mesh.position.addInPlace(displacement);
    }

    const floorY = 0.9 * this.mesh.scaling.y;
    if (this.mesh.position.y <= floorY) {
      this.mesh.position.y = floorY;
      this.velocity.y = 0;
      this.grounded = true;
    } else if (this.velocity.y < -0.5) {
      this.grounded = false;
    }

    if (this.hasClips) {
      this.updateClipAnim(wantsMove, input.run && !this.isCrouching);
    } else {
      this.updateProceduralAnim(
        delta,
        wantsMove,
        input.run && !this.isCrouching,
      );
    }
  }

  private updateClipAnim(moving: boolean, running: boolean): void {
    if (!this.grounded || this.isCrouching) {
      // No jump/crouch clips — freeze pose
      this.playLocomotion(null, 0);
      return;
    }
    if (!moving) {
      this.playLocomotion(this.walkGroup, 0);
      return;
    }
    if (running && this.runGroup) {
      this.playLocomotion(this.runGroup, 1.05);
      return;
    }
    // Walk; faster playback when sprinting without dedicated run clip
    this.playLocomotion(this.walkGroup, running ? 1.45 : 1.0);
  }

  private playLocomotion(
    group: AnimationGroup | null,
    speed: number,
  ): void {
    if (!group) return;

    // Switching groups
    if (this.activeAnim && this.activeAnim !== group) {
      this.activeAnim.stop();
      this.activeAnim = null;
      this.activeSpeed = -1;
    }

    // Already in desired state
    if (this.activeAnim === group) {
      if (speed <= 0 && group.isStarted && !group.isPlaying) return;
      if (speed > 0 && group.isPlaying && this.activeSpeed === speed) return;
    }

    if (speed <= 0) {
      if (!group.isStarted) {
        group.start(true, 1, group.from, group.to, false);
      }
      group.pause();
      group.goToFrame(group.from);
      this.activeSpeed = 0;
    } else {
      group.speedRatio = speed;
      if (!group.isStarted) {
        group.start(true, speed, group.from, group.to, false);
      } else if (!group.isPlaying) {
        // Was paused for idle — resume (start() would no-op if _isStarted)
        group.restart();
      }
      this.activeSpeed = speed;
    }
    this.activeAnim = group;
  }

  /** Fallback bob/sway when GLB has no animation clips. */
  private updateProceduralAnim(
    delta: number,
    moving: boolean,
    running: boolean,
  ): void {
    const visual = this.visualRoot;
    if (!visual) return;

    const targetBlend = moving && this.grounded ? 1 : 0;
    this.movingBlend +=
      (targetBlend - this.movingBlend) * Math.min(1, delta * 8);

    const cadence = running ? 10 : 7;
    this.animTime += delta * (1.2 + this.movingBlend * cadence);

    const breathe =
      Math.sin(this.animTime * 1.6) * 0.012 * (1 - this.movingBlend);
    const bob =
      Math.abs(Math.sin(this.animTime * 2)) * 0.055 * this.movingBlend;
    const sway = Math.sin(this.animTime) * 0.06 * this.movingBlend;
    const lean =
      this.movingBlend * (running ? 0.12 : 0.06) +
      (!this.grounded ? -0.18 : 0) +
      (this.isCrouching ? 0.25 : 0);

    visual.position.y = this.visualBaseY + breathe + bob;
    visual.rotation.x = lean;
    visual.rotation.y = Math.PI;
    visual.rotation.z = sway;

    const breathScale = 1 + breathe * 0.35;
    const s = this.visualBaseScale;
    visual.scaling.set(
      s * breathScale,
      s * (1 + breathe * 0.8),
      s * breathScale,
    );
  }

  getState(): PlayerState {
    return {
      position: {
        x: this.mesh.position.x,
        y: this.mesh.position.y,
        z: this.mesh.position.z,
      },
      rotationY: this.yaw,
      money: this.money,
      health: this.health,
      isCrouching: this.isCrouching,
    };
  }

  loadState(state: PlayerState): void {
    this.mesh.position = new Vector3(
      state.position.x,
      state.position.y,
      state.position.z,
    );
    this.setYaw(state.rotationY);
    this.money = state.money;
    this.health = state.health;
    this.isCrouching = state.isCrouching;
  }

  setPosition(pos: Vec3): void {
    this.mesh.position = new Vector3(pos.x, pos.y, pos.z);
  }
}

function splitUrl(url: string): { rootUrl: string; filename: string } {
  const slash = url.lastIndexOf("/");
  return {
    rootUrl: slash >= 0 ? url.slice(0, slash + 1) : "./",
    filename: slash >= 0 ? url.slice(slash + 1) : url,
  };
}
