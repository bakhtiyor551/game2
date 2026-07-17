import {
  Mesh,
  MeshBuilder,
  StandardMaterial,
  Color3,
  Vector3,
  DynamicTexture,
} from "@babylonjs/core";
import type { Scene } from "@babylonjs/core";
import type { NetPlayerState } from "./NetworkClient";

type RemoteAvatar = {
  root: Mesh;
  label: Mesh;
  name: string;
  target: Vector3;
  yaw: number;
};

/**
 * Simple capsules for other online players.
 */
export class RemotePlayers {
  private scene: Scene;
  private mat: StandardMaterial;
  private avatars = new Map<string, RemoteAvatar>();

  constructor(scene: Scene) {
    this.scene = scene;
    this.mat = new StandardMaterial("remotePlayerMat", scene);
    this.mat.diffuseColor = new Color3(0.35, 0.55, 0.95);
    this.mat.emissiveColor = new Color3(0.08, 0.12, 0.22);
    this.mat.freeze();
  }

  upsert(state: NetPlayerState): void {
    let a = this.avatars.get(state.id);
    if (!a) {
      a = this.create(state.id, state.name);
      this.avatars.set(state.id, a);
    } else if (a.name !== state.name) {
      a.name = state.name;
      this.paintLabel(a.label, state.name);
    }
    a.target.set(state.x, state.y, state.z);
    a.yaw = state.yaw;
  }

  remove(id: string): void {
    const a = this.avatars.get(id);
    if (!a) return;
    a.root.dispose();
    this.avatars.delete(id);
  }

  clear(): void {
    for (const id of [...this.avatars.keys()]) this.remove(id);
  }

  update(delta: number): void {
    const t = Math.min(1, delta * 8);
    for (const a of this.avatars.values()) {
      Vector3.LerpToRef(a.root.position, a.target, t, a.root.position);
      a.root.rotation.y = a.yaw;
      a.label.position.x = a.root.position.x;
      a.label.position.y = a.root.position.y + 2.15;
      a.label.position.z = a.root.position.z;
    }
  }

  private create(id: string, name: string): RemoteAvatar {
    const body = MeshBuilder.CreateCapsule(
      `remote_${id}`,
      { height: 1.8, radius: 0.35, tessellation: 8, subdivisions: 1 },
      this.scene,
    );
    body.material = this.mat;
    body.isPickable = false;
    body.checkCollisions = false;
    body.position = new Vector3(0, 0.9, 0);

    const label = MeshBuilder.CreatePlane(
      `remoteLabel_${id}`,
      { width: 1.6, height: 0.4 },
      this.scene,
    );
    label.billboardMode = Mesh.BILLBOARDMODE_ALL;
    label.isPickable = false;
    this.paintLabel(label, name);

    return {
      root: body,
      label,
      name,
      target: new Vector3(0, 0.9, 0),
      yaw: 0,
    };
  }

  private paintLabel(plane: Mesh, name: string): void {
    const tex = new DynamicTexture(
      `remoteName_${plane.name}_${name}`,
      { width: 256, height: 64 },
      this.scene,
      false,
    );
    tex.hasAlpha = true;
    tex.drawText(
      name.slice(0, 20),
      null,
      42,
      "bold 28px sans-serif",
      "#e8eef8",
      "transparent",
      true,
    );
    const mat = new StandardMaterial(`remoteLabelMat_${plane.name}`, this.scene);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.opacityTexture = tex;
    mat.backFaceCulling = false;
    mat.disableLighting = true;
    plane.material = mat;
  }
}
