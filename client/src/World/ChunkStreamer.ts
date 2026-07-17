import type { Scene } from "@babylonjs/core";
import {
  CHUNK_LOAD_RADIUS,
  CHUNK_SIZE,
  chunkKey,
  worldToChunk,
} from "./chunkMath";
import { buildProceduralChunk, disposeChunk } from "./ChunkBuilder";
import type { BuiltChunk } from "./ChunkBuilder";
import type { WorldMaterials } from "./WorldMaterials";
import { getDistrict } from "./Districts";
import type { DistrictInfo } from "./Districts";

export type ChunkStreamerOptions = {
  /** Try `/chunks/{id}.glb` first; fall back to procedural. Default false. */
  tryGlb?: boolean;
  loadRadius?: number;
};

/**
 * Streams nearby chunks in/out as the player moves.
 * IDs: chunk_XXX_ZZZ — optional matching .glb under public/chunks/.
 */
export class ChunkStreamer {
  private scene: Scene;
  private mats: WorldMaterials;
  private loaded = new Map<string, BuiltChunk>();
  private loading = new Set<string>();
  private desired = new Set<string>();
  private glbMiss = new Set<string>();
  private loadRadius: number;
  private tryGlb: boolean;
  private lastCx = Number.NaN;
  private lastCz = Number.NaN;
  private nightLamps = false;
  private glbReady: Promise<void> | null = null;

  constructor(scene: Scene, mats: WorldMaterials, opts: ChunkStreamerOptions = {}) {
    this.scene = scene;
    this.mats = mats;
    this.loadRadius = opts.loadRadius ?? CHUNK_LOAD_RADIUS;
    this.tryGlb = opts.tryGlb ?? false;
  }

  getLoadedCount(): number {
    return this.loaded.size;
  }

  getChunkIdAt(x: number, z: number): string {
    const { cx, cz } = worldToChunk(x, z);
    return chunkKey(cx, cz);
  }

  getDistrictAt(x: number, z: number): DistrictInfo {
    const { cx, cz } = worldToChunk(x, z);
    return getDistrict(cx, cz);
  }

  update(playerX: number, playerZ: number): void {
    if (this.loadRadius <= 0) return;
    const { cx, cz } = worldToChunk(playerX, playerZ);
    if (cx === this.lastCx && cz === this.lastCz) return;
    this.lastCx = cx;
    this.lastCz = cz;
    this.syncRing(cx, cz);
  }

  async warmAround(playerX: number, playerZ: number): Promise<void> {
    if (this.loadRadius <= 0) return;
    const { cx, cz } = worldToChunk(playerX, playerZ);
    this.lastCx = cx;
    this.lastCz = cz;
    await this.syncRing(cx, cz, true);
  }

  setNightLamps(night: boolean): void {
    this.nightLamps = night;
    for (const chunk of this.loaded.values()) {
      for (const lamp of chunk.lamps) {
        lamp.setEnabled(night);
      }
      for (const win of chunk.windows) {
        win.material = night ? this.mats.glassNight : this.mats.glass;
      }
    }
  }

  dispose(): void {
    for (const chunk of this.loaded.values()) disposeChunk(chunk);
    this.loaded.clear();
    this.loading.clear();
    this.desired.clear();
  }

  private collectKeys(cx: number, cz: number): Array<{ key: string; x: number; z: number }> {
    const list: Array<{ key: string; x: number; z: number }> = [];
    for (let dx = -this.loadRadius; dx <= this.loadRadius; dx++) {
      for (let dz = -this.loadRadius; dz <= this.loadRadius; dz++) {
        if (dx * dx + dz * dz > this.loadRadius * this.loadRadius + 1) continue;
        const x = cx + dx;
        const z = cz + dz;
        list.push({ key: chunkKey(x, z), x, z });
      }
    }
    return list;
  }

  private async syncRing(cx: number, cz: number, awaitAll = false): Promise<void> {
    const ring = this.collectKeys(cx, cz);
    this.desired = new Set(ring.map((r) => r.key));

    const jobs: Promise<void>[] = [];
    for (const { key, x, z } of ring) {
      if (this.loaded.has(key) || this.loading.has(key)) continue;
      const job = this.loadChunk(x, z, key);
      if (awaitAll) jobs.push(job);
      else void job;
    }

    for (const [key, chunk] of this.loaded) {
      if (!this.desired.has(key)) {
        disposeChunk(chunk);
        this.loaded.delete(key);
      }
    }

    if (awaitAll) await Promise.all(jobs);
  }

  private async ensureGlbLoader(): Promise<void> {
    if (!this.glbReady) {
      this.glbReady = import("@babylonjs/loaders/glTF").then(() => undefined);
    }
    await this.glbReady;
  }

  private async loadChunk(cx: number, cz: number, key: string): Promise<void> {
    this.loading.add(key);
    try {
      let built: BuiltChunk | null = null;
      if (this.tryGlb && !this.glbMiss.has(key)) {
        built = await this.tryLoadGlb(cx, cz, key);
        if (!built) this.glbMiss.add(key);
      }
      if (!built) {
        built = buildProceduralChunk(this.scene, this.mats, cx, cz);
      }
      if (!this.desired.has(key)) {
        disposeChunk(built);
        return;
      }
      for (const lamp of built.lamps) {
        lamp.setEnabled(this.nightLamps);
      }
      for (const win of built.windows) {
        win.material = this.nightLamps ? this.mats.glassNight : this.mats.glass;
      }
      this.loaded.set(key, built);
    } finally {
      this.loading.delete(key);
    }
  }

  private async tryLoadGlb(
    cx: number,
    cz: number,
    key: string,
  ): Promise<BuiltChunk | null> {
    try {
      await this.ensureGlbLoader();
      const { SceneLoader } = await import("@babylonjs/core/Loading/sceneLoader");
      const result = await SceneLoader.ImportMeshAsync(
        "",
        "/chunks/",
        `${key}.glb`,
        this.scene,
      );
      if (!result.meshes.length) return null;
      const root = result.meshes[0]!;
      root.position.set(cx * CHUNK_SIZE + CHUNK_SIZE / 2, 0, cz * CHUNK_SIZE + CHUNK_SIZE / 2);
      const meshes = result.meshes.filter((m) => m.getTotalVertices() > 0);
      for (const m of meshes) {
        m.checkCollisions = true;
        m.receiveShadows = true;
      }
      return {
        id: key,
        cx,
        cz,
        district: getDistrict(cx, cz),
        root: root as BuiltChunk["root"],
        meshes,
        lamps: [],
        windows: [],
      };
    } catch {
      return null;
    }
  }
}
