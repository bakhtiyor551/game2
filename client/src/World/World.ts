import type { Scene } from "@babylonjs/core";
import { Vector3 } from "@babylonjs/core";
import { WorldMaterials } from "./WorldMaterials";
import { createWorldLighting } from "./Lighting";
import type { WorldLighting } from "./Lighting";
import { ChunkStreamer } from "./ChunkStreamer";
import { loadAuthoredMaps } from "./MapLoader";
import type { LoadedMap, MapLayerConfig } from "./MapLoader";

export type WorldHandle = {
  lighting: WorldLighting;
  chunks: ChunkStreamer;
  materials: WorldMaterials;
  map: LoadedMap | null;
  spawn: Vector3;
  /** When true, procedural chunks are not used as primary map. */
  usesAuthoredMap: boolean;
  dispose: () => void;
};

export type CreateWorldOptions = {
  playerX?: number;
  playerZ?: number;
  /** Load terrain + city GLBs from /maps/ (default true). */
  useAuthoredMaps?: boolean;
  /** Override which GLB layers to load. */
  mapLayers?: MapLayerConfig[];
  /** Also keep procedural chunk streaming around player. */
  keepProceduralChunks?: boolean;
  onProgress?: (label: string, ratio: number) => void;
};

/**
 * World bootstrap: authored GLB maps (+ optional procedural chunks).
 */
export async function createStreamedWorld(
  scene: Scene,
  playerXOrOpts: number | CreateWorldOptions = 0,
  playerZ = 0,
): Promise<WorldHandle> {
  const opts: CreateWorldOptions =
    typeof playerXOrOpts === "number"
      ? { playerX: playerXOrOpts, playerZ }
      : playerXOrOpts;

  const materials = new WorldMaterials(scene);
  const lighting = createWorldLighting(scene);

  const useAuthored = opts.useAuthoredMaps !== false;
  let map: LoadedMap | null = null;
  let spawn = new Vector3(opts.playerX ?? 0, 2, opts.playerZ ?? -8);

  if (useAuthored) {
    map = await loadAuthoredMaps(scene, opts.mapLayers, opts.onProgress);
    spawn = map.spawn.clone();
  }

  const keepChunks = opts.keepProceduralChunks === true || !useAuthored;
  const chunks = new ChunkStreamer(scene, materials, {
    tryGlb: false,
    loadRadius: keepChunks ? 2 : 0,
  });

  if (keepChunks) {
    await chunks.warmAround(spawn.x, spawn.z);
  }

  return {
    lighting,
    chunks,
    materials,
    map,
    spawn,
    usesAuthoredMap: !!map,
    dispose: () => {
      map?.dispose();
      chunks.dispose();
      materials.dispose();
      lighting.dispose();
    },
  };
}

export { ChunkStreamer } from "./ChunkStreamer";
export { CHUNK_SIZE, chunkKey, worldToChunk } from "./chunkMath";
export { loadAuthoredMaps } from "./MapLoader";

/** @deprecated Stage 1 helper — use createStreamedWorld */
export async function createBasicWorld(scene: Scene): Promise<WorldHandle> {
  return createStreamedWorld(scene, { playerX: 0, playerZ: 0 });
}
