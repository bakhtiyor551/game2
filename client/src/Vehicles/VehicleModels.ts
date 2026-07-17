import {
  SceneLoader,
  TransformNode,
  Vector3,
  Color3,
  PBRMaterial,
  StandardMaterial,
  MultiMaterial,
  Mesh,
  Quaternion,
  Material,
} from "@babylonjs/core";
import type { Scene, AbstractMesh } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";

/** Target car length in meters (1965 Mustang ≈ 4.6 m). */
const TARGET_LENGTH = 4.6;
const MODEL_FILE = "ford_mustang_1965.glb";
const MODEL_LABEL = "Ford Mustang 1965";

export type VehicleVisualHandle = {
  dispose: () => void;
};

type MeshPose = {
  source: Mesh;
  position: Vector3;
  rotation: Vector3;
  rotationQuaternion: Quaternion | null;
  scaling: Vector3;
};

/**
 * Sedan GLB (Mustang) → flat mesh list → Mesh.clone per vehicle.
 */
export class VehicleModelLibrary {
  private poses: MeshPose[] = [];
  private templateRoot: TransformNode | null = null;

  get hasSedanModel(): boolean {
    return this.poses.length > 0;
  }

  /** @deprecated alias — use hasSedanModel */
  get hasPorsche(): boolean {
    return this.hasSedanModel;
  }

  async load(
    scene: Scene,
    onProgress?: (label: string) => void,
  ): Promise<void> {
    this.dispose();
    onProgress?.(`${MODEL_LABEL}…`);

    const blocked = scene.blockMaterialDirtyMechanism;
    scene.blockMaterialDirtyMechanism = false;

    try {
      // AssetContainer is more reliable than ImportMeshAsync for large Sketchfab GLBs
      const container = await SceneLoader.LoadAssetContainerAsync(
        "/models/vehicles/",
        MODEL_FILE,
        scene,
      );

      console.info(
        `${MODEL_LABEL} raw: meshes=${container.meshes.length}, nodes=${container.transformNodes.length}`,
        container.meshes
          .slice(0, 8)
          .map((m) => `${m.name}:${m.getTotalVertices?.() ?? "?"}`),
      );

      for (const l of container.lights) {
        l.dispose();
      }
      for (const c of container.cameras) {
        c.dispose();
      }

      container.addAllToScene();

      const holder = new TransformNode("sedan_template", scene);
      holder.position.setAll(0);
      holder.rotation.setAll(0);
      holder.scaling.setAll(1);

      // IMPORTANT: reparent EVERY mesh first. Disposing __root__ with default
      // dispose() recursively destroys the whole car (it is first in the list).
      for (const m of container.meshes) {
        if (m.isDisposed()) continue;
        m.computeWorldMatrix(true);
        m.setParent(holder);
        m.isPickable = false;
        m.checkCollisions = false;
        m.isVisible = true;
        m.setEnabled(true);
        if (m.getTotalVertices() >= 3) {
          m.useVertexColors = true;
          brightenMaterial(m.material);
        }
      }

      // Drop empty wrappers only (doNotRecurse) after they sit under holder
      for (const m of container.meshes) {
        if (m.isDisposed()) continue;
        if (m.getTotalVertices() < 3 || isCameraOrEmptyRoot(m.name)) {
          if (m.getTotalVertices() < 3) m.dispose(true);
        }
      }

      for (const t of container.transformNodes) {
        if (t === holder || t.isDisposed()) continue;
        if (t.parent === holder) continue;
        t.dispose(true);
      }

      let bounds = measureSolidBounds(holder);
      console.info(
        `${MODEL_LABEL} template: meshes=${holder.getChildMeshes(true).length}, size=`,
        bounds
          ? `${bounds.x.toFixed(2)}x${bounds.y.toFixed(2)}x${bounds.z.toFixed(2)}`
          : "null",
      );

      if (!bounds || holder.getChildMeshes(true).length < 2) {
        throw new Error(`${MODEL_LABEL} template empty`);
      }

      const length = Math.max(bounds.x, bounds.z, 0.05);
      holder.scaling.setAll(TARGET_LENGTH / length);
      holder.computeWorldMatrix(true);
      bounds = measureSolidBounds(holder)!;
      holder.position.x += -(bounds.min.x + bounds.max.x) * 0.5;
      holder.position.z += -(bounds.min.z + bounds.max.z) * 0.5;
      holder.position.y += -bounds.min.y;

      const meshes = holder
        .getChildMeshes(true)
        .filter((m) => m instanceof Mesh) as Mesh[];
      for (const m of meshes) {
        m.setParent(null);
      }
      holder.position.setAll(0);
      holder.rotation.setAll(0);
      holder.scaling.setAll(1);
      holder.computeWorldMatrix(true);
      for (const m of meshes) {
        m.setParent(holder);
        m.computeWorldMatrix(true);
      }

      this.poses = meshes.map((m) => ({
        source: m,
        position: m.position.clone(),
        rotation: m.rotation.clone(),
        rotationQuaternion: m.rotationQuaternion?.clone() ?? null,
        scaling: m.scaling.clone(),
      }));

      holder.position.set(0, -5000, 0);
      this.templateRoot = holder;

      console.info(`${MODEL_LABEL} ready: ${this.poses.length} source meshes`);
    } catch (err) {
      console.error(`${MODEL_LABEL} load failed:`, err);
      this.dispose();
    } finally {
      scene.blockMaterialDirtyMechanism = blocked;
    }
  }

  attachSedan(parent: Mesh, id: string): VehicleVisualHandle | null {
    if (!this.poses.length) return null;

    const scene = parent.getScene();
    const root = new TransformNode(`sedan_${id}`, scene);
    root.parent = parent;
    root.position.set(0, -0.55, 0);
    root.rotation.setAll(0);
    root.scaling.setAll(1);
    root.setEnabled(true);

    const clones: AbstractMesh[] = [];

    for (let i = 0; i < this.poses.length; i++) {
      const pose = this.poses[i]!;
      const c = pose.source.clone(`sedan_${id}_${i}`, root, true, false);
      if (!c) continue;

      c.parent = root;
      c.position.copyFrom(pose.position);
      c.rotation.copyFrom(pose.rotation);
      c.scaling.copyFrom(pose.scaling);
      if (pose.rotationQuaternion) {
        c.rotationQuaternion = pose.rotationQuaternion.clone();
      } else {
        c.rotationQuaternion = null;
      }

      c.setEnabled(true);
      c.isVisible = true;
      c.visibility = 1;
      c.isPickable = false;
      c.checkCollisions = false;
      c.alwaysSelectAsActiveMesh = true;
      c.useVertexColors = true;
      brightenMaterial(c.material);
      c.computeWorldMatrix(true);
      try {
        c.refreshBoundingInfo(true, true);
      } catch {
        /* ignore */
      }
      clones.push(c);
    }

    if (clones.length < 2) {
      console.warn(`Sedan attach produced ${clones.length} meshes — abort`);
      root.dispose();
      return null;
    }

    root.computeWorldMatrix(true);
    const grounded = measureSolidBounds(root);
    if (grounded) {
      const groundY = parent.getAbsolutePosition().y - 0.55;
      root.position.y += groundY - grounded.min.y;
    }

    console.info(
      `Mustang on ${id}: meshes=${clones.length}`,
      `abs=`,
      root.getAbsolutePosition().toString(),
      grounded
        ? `size=${grounded.x.toFixed(1)}x${grounded.y.toFixed(1)}x${grounded.z.toFixed(1)}`
        : "",
    );

    return {
      dispose: () => {
        for (const c of clones) c.dispose();
        root.dispose();
      },
    };
  }

  /** @deprecated alias — use attachSedan */
  attachPorsche(parent: Mesh, id: string): VehicleVisualHandle | null {
    return this.attachSedan(parent, id);
  }

  dispose(): void {
    this.templateRoot?.dispose();
    this.templateRoot = null;
    this.poses = [];
  }
}

/** Do NOT match headlight mesh names like "Front light10_6". */
function isCameraOrEmptyRoot(name: string): boolean {
  const n = name.toLowerCase();
  return (
    n === "__root__" ||
    n === "root" ||
    n.includes("camera") ||
    n.includes("hemispheric") ||
    n.startsWith("hemi")
  );
}

/**
 * Sketchfab Mustang: kill glass transmission, keep vertex colors / textures.
 * Without IBL + vertex color the shell looks flat pink.
 */
function brightenMaterial(mat: unknown): void {
  if (!mat) return;
  if (mat instanceof MultiMaterial) {
    for (const sub of mat.subMaterials) brightenMaterial(sub);
    return;
  }
  if (!(mat instanceof Material)) return;

  if (mat instanceof PBRMaterial) {
    mat.subSurface.isRefractionEnabled = false;
    mat.subSurface.isTranslucencyEnabled = false;
    mat.subSurface.refractionIntensity = 0;
    mat.subSurface.translucencyIntensity = 0;

    mat.transparencyMode = PBRMaterial.PBRMATERIAL_OPAQUE;
    mat.alpha = 1;
    mat.forceDepthWrite = true;
    mat.backFaceCulling = true;
    mat.unlit = false;

    // Paint colors live in COLOR_0 on many Sketchfab parts (enable on mesh)
    mat.environmentIntensity = 1;
    mat.directIntensity = 1.15;
    mat.specularIntensity = 1;

    const n = mat.name.toLowerCase();
    if (n.includes("miror") || n.includes("mirror") || n.includes("chrome")) {
      mat.metallic = 1;
      mat.roughness = 0.12;
      mat.albedoColor = new Color3(0.92, 0.92, 0.92);
    } else if (n.includes("glass") || n.includes("window")) {
      mat.albedoColor = new Color3(0.08, 0.1, 0.12);
      mat.metallic = 0.2;
      mat.roughness = 0.15;
    } else if (!mat.albedoTexture) {
      // Keep GLB baseColorFactor (already on mat.albedoColor). Only force tires.
      if (n.includes("black") || n.includes("tire") || n.includes("rubber")) {
        mat.albedoColor = new Color3(0.04, 0.04, 0.04);
        mat.roughness = 0.85;
        mat.metallic = 0;
      }
    }

    mat.emissiveColor = new Color3(0.02, 0.02, 0.02);
    return;
  }

  if (mat instanceof StandardMaterial) {
    mat.alpha = 1;
    mat.transparencyMode = Material.MATERIAL_OPAQUE;
    mat.emissiveColor = new Color3(0.04, 0.04, 0.04);
  }
}

function measureSolidBounds(root: TransformNode): {
  x: number;
  y: number;
  z: number;
  min: Vector3;
  max: Vector3;
} | null {
  root.computeWorldMatrix(true);
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  let any = false;

  for (const m of root.getChildMeshes(true)) {
    if (!m.getTotalVertices || m.getTotalVertices() < 3) continue;
    m.computeWorldMatrix(true);
    try {
      m.refreshBoundingInfo(true, true);
    } catch {
      /* ignore */
    }
    const bb = m.getBoundingInfo().boundingBox;
    minX = Math.min(minX, bb.minimumWorld.x);
    minY = Math.min(minY, bb.minimumWorld.y);
    minZ = Math.min(minZ, bb.minimumWorld.z);
    maxX = Math.max(maxX, bb.maximumWorld.x);
    maxY = Math.max(maxY, bb.maximumWorld.y);
    maxZ = Math.max(maxZ, bb.maximumWorld.z);
    any = true;
  }

  if (!any || !Number.isFinite(minX)) return null;
  return {
    x: maxX - minX,
    y: maxY - minY,
    z: maxZ - minZ,
    min: new Vector3(minX, minY, minZ),
    max: new Vector3(maxX, maxY, maxZ),
  };
}
