import {
  SceneLoader,
  Vector3,
  TransformNode,
  Color3,
  MeshBuilder,
  PBRMaterial,
  StandardMaterial,
  Ray,
} from "@babylonjs/core";
import type { AbstractMesh, Mesh, Scene, Node } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { optimizeStaticMeshes } from "../Engine/Performance";

export type MapLayerConfig = {
  url: string;
  name: string;
  yOffset?: number;
  scale?: number;
  targetSize?: number;
  enableCollisions?: boolean;
};

export type LoadedMap = {
  root: TransformNode;
  meshes: AbstractMesh[];
  spawn: Vector3;
  /** Walkable asphalt / sidewalk Y near spawn (raycast). */
  walkSurfaceY: number;
  bounds: { min: Vector3; max: Vector3; size: Vector3 };
  meshCount: number;
  dispose: () => void;
};

/**
 * Procedural City 7 — single GLB (`Terrain Remaked.glb` from
 * Desktop/procedural-city-7). Includes streets + CityGen buildings.
 */
export const FULL_MAP_LAYERS: MapLayerConfig[] = [
  {
    name: "city7",
    url: "/maps/terrain_remaked.glb",
    targetSize: 520,
    yOffset: 0,
    enableCollisions: false,
  },
];

/** Same map, slightly smaller footprint (`?perf=1`). */
export const PERF_MAP_LAYERS: MapLayerConfig[] = [
  {
    name: "city7",
    url: "/maps/terrain_remaked.glb",
    targetSize: 400,
    yOffset: 0,
    enableCollisions: false,
  },
];

/** Optional: stack New York city_6 on top of City 7 (dev / experiment). */
export const CITY7_PLUS_NYC_LAYERS: MapLayerConfig[] = [
  {
    name: "city7",
    url: "/maps/terrain_remaked.glb",
    targetSize: 520,
    yOffset: 0,
    enableCollisions: false,
  },
  {
    name: "nyc",
    url: "/maps/procedural_city_6.glb",
    targetSize: 450,
    yOffset: 0.5,
    enableCollisions: false,
  },
];

const DEFAULT_LAYERS = FULL_MAP_LAYERS;

/**
 * Loads authored GLB city + terrain into the scene as the playable map.
 */
export async function loadAuthoredMaps(
  scene: Scene,
  layers: MapLayerConfig[] = DEFAULT_LAYERS,
  onProgress?: (label: string, ratio: number) => void,
): Promise<LoadedMap> {
  const worldRoot = new TransformNode("authored_map_root", scene);
  const allMeshes: AbstractMesh[] = [];
  const layerRoots: TransformNode[] = [];

  for (const [i, layer] of layers.entries()) {
    onProgress?.(layer.name, i / layers.length);

    const layerRoot = new TransformNode(`map_${layer.name}`, scene);
    layerRoot.parent = worldRoot;

    console.info(`[MapLoader] loading ${layer.url}`);
    const result = await SceneLoader.ImportMeshAsync(
      "",
      dirname(layer.url),
      basename(layer.url),
      scene,
      (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress?.(layer.name, (i + event.loaded / event.total) / layers.length);
        }
      },
    );

    console.info(
      `[MapLoader] ${layer.name}: meshes=${result.meshes.length} nodes=${result.transformNodes.length}`,
    );

    if (!result.meshes.length) {
      throw new Error(`Map layer empty: ${layer.url}`);
    }

    // glTF root is usually "__root__"
    const gltfRoot =
      result.transformNodes.find((n) => n.name === "__root__") ??
      result.meshes.find((m) => m.name === "__root__") ??
      findImportedRoot(result.meshes, result.transformNodes);

    if (gltfRoot) {
      gltfRoot.parent = layerRoot;
    }

    for (const mesh of result.meshes) {
      allMeshes.push(mesh);
      mesh.isVisible = true;
      mesh.setEnabled(true);
    }

    layerRoot.computeWorldMatrix(true);
    let bounds = hierarchyBounds(layerRoot);
    let size = bounds.max.subtract(bounds.min);
    const maxXZ = Math.max(size.x, size.z, 0.001);

    if (Number.isFinite(maxXZ) && maxXZ > 0.01) {
      const target = layer.targetSize ?? 500;
      const scale = layer.scale ?? target / maxXZ;
      layerRoot.scaling.setAll(scale);

      layerRoot.computeWorldMatrix(true);
      bounds = hierarchyBounds(layerRoot);
      const center = bounds.min.add(bounds.max).scale(0.5);
      layerRoot.position.x -= center.x;
      layerRoot.position.z -= center.z;
      layerRoot.position.y -= bounds.min.y;
      layerRoot.position.y += layer.yOffset ?? 0;
    }

    for (const mesh of result.meshes) {
      brightenIfTooDark(mesh);
    }

    layerRoots.push(layerRoot);
    onProgress?.(layer.name, (i + 1) / layers.length);
  }

  worldRoot.computeWorldMatrix(true);
  const bounds = hierarchyBounds(worldRoot);
  const size = bounds.max.subtract(bounds.min);

  // Freeze after final transforms — biggest CPU win vs map collisions
  optimizeStaticMeshes(allMeshes);

  const spawnX = bounds.min.x + size.x * 0.45;
  const spawnZ = bounds.min.z + size.z * 0.35;
  // City road sits above world bbox min (foundations/terrain). Raycast the street.
  const walkSurfaceY = probeWalkSurfaceY(
    scene,
    allMeshes,
    spawnX,
    spawnZ,
    bounds.min.y,
  );
  const spawn = new Vector3(spawnX, walkSurfaceY + 1.05, spawnZ);

  const meshCount = allMeshes.filter((m) => m.getTotalVertices() > 0).length;
  console.info("[MapLoader] ready", {
    meshCount,
    size: { x: size.x, y: size.y, z: size.z },
    walkSurfaceY,
    spawn: spawn.asArray(),
  });

  // Invisible pad matches walkable street so characters don't fall under asphalt
  const pad = createFallbackGround(scene, Math.max(size.x, size.z, 200) * 1.2);
  pad.parent = worldRoot;
  pad.position.y = walkSurfaceY;

  return {
    root: worldRoot,
    meshes: allMeshes,
    spawn,
    walkSurfaceY,
    bounds: { min: bounds.min.clone(), max: bounds.max.clone(), size },
    meshCount,
    dispose: () => {
      for (const m of allMeshes) m.dispose(false, false);
      for (const r of layerRoots) r.dispose();
      worldRoot.dispose();
    },
  };
}

/** Raycast down onto authored meshes to find the street/sidewalk Y. */
export function probeWalkSurfaceY(
  scene: Scene,
  meshes: AbstractMesh[],
  x: number,
  z: number,
  fallback: number,
): number {
  const restored: { mesh: AbstractMesh; pickable: boolean }[] = [];
  for (const m of meshes) {
    if (!m.getTotalVertices || m.getTotalVertices() < 8) continue;
    restored.push({ mesh: m, pickable: m.isPickable });
    m.isPickable = true;
  }

  const fromY = Math.max(fallback + 80, 80);
  const ray = new Ray(new Vector3(x, fromY, z), Vector3.Down(), fromY + 200);
  const hit = scene.pickWithRay(ray, (mesh) => {
    if (!mesh || mesh.name === "fallback_ground") return false;
    if (!mesh.isEnabled()) return false;
    return (mesh.getTotalVertices?.() ?? 0) > 8;
  });

  for (const { mesh, pickable } of restored) {
    mesh.isPickable = pickable;
  }

  if (hit?.hit && hit.pickedPoint && Number.isFinite(hit.pickedPoint.y)) {
    return hit.pickedPoint.y;
  }
  // Street often sits ~1–2m above world min when foundations are included
  return fallback + 1.5;
}

function findImportedRoot(
  meshes: AbstractMesh[],
  nodes: TransformNode[],
): TransformNode | null {
  const candidates: TransformNode[] = [...nodes, ...meshes];
  for (const n of candidates) {
    if (!n.parent || isSceneNode(n.parent)) return n;
  }
  return meshes[0] ?? null;
}

function isSceneNode(n: Node): boolean {
  return n.getClassName() === "Scene";
}

function brightenIfTooDark(mesh: AbstractMesh): void {
  const mat = mesh.material;
  if (!mat) return;
  if (mat instanceof StandardMaterial) {
    const c = mat.diffuseColor;
    if (c.r + c.g + c.b < 0.12) mat.diffuseColor = new Color3(0.35, 0.38, 0.4);
  } else if (mat instanceof PBRMaterial) {
    const c = mat.albedoColor;
    if (c.r + c.g + c.b < 0.12) mat.albedoColor = new Color3(0.35, 0.38, 0.4);
  }
}

function hierarchyBounds(node: TransformNode): { min: Vector3; max: Vector3 } {
  const meshes = node.getChildMeshes(false);
  if (!meshes.length) {
    return { min: Vector3.Zero(), max: Vector3.Zero() };
  }

  let min = new Vector3(
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
  );
  let max = new Vector3(
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  );

  for (const mesh of meshes) {
    if (mesh.getTotalVertices() === 0) continue;
    mesh.computeWorldMatrix(true);
    mesh.refreshBoundingInfo(true, true);
    const bi = mesh.getBoundingInfo();
    min = Vector3.Minimize(min, bi.boundingBox.minimumWorld);
    max = Vector3.Maximize(max, bi.boundingBox.maximumWorld);
  }

  if (!Number.isFinite(min.x)) {
    return { min: Vector3.Zero(), max: Vector3.Zero() };
  }
  return { min, max };
}

function dirname(url: string): string {
  const i = url.lastIndexOf("/");
  return i >= 0 ? url.slice(0, i + 1) : "/";
}

function basename(url: string): string {
  const i = url.lastIndexOf("/");
  return i >= 0 ? url.slice(i + 1) : url;
}

export function createFallbackGround(scene: Scene, size = 400): Mesh {
  const ground = MeshBuilder.CreateGround(
    "fallback_ground",
    { width: size, height: size, subdivisions: 2 },
    scene,
  );
  ground.position.y = 0;
  ground.checkCollisions = true;
  ground.visibility = 0;
  ground.isPickable = false;
  return ground;
}
