/** Shared world constants & deterministic RNG for chunk content. */

export const CHUNK_SIZE = 64;
export const CHUNK_LOAD_RADIUS = 2; // load (2r+1)^2 = 25 chunks max
export const ROAD_WIDTH = 10;
export const SIDEWALK_WIDTH = 2.2;
export const BLOCK_MARGIN = 3; // gap from road to building footprints

/** Stable unique id, e.g. chunk_000_000 / chunk_m001_002 */
export function chunkKey(cx: number, cz: number): string {
  return `chunk_${fmtAxis(cx)}_${fmtAxis(cz)}`;
}

function fmtAxis(n: number): string {
  if (n < 0) return `m${String(Math.abs(n)).padStart(3, "0")}`;
  return String(n).padStart(3, "0");
}

export function worldToChunk(x: number, z: number): { cx: number; cz: number } {
  return {
    cx: Math.floor(x / CHUNK_SIZE),
    cz: Math.floor(z / CHUNK_SIZE),
  };
}

export function chunkOrigin(cx: number, cz: number): { x: number; z: number } {
  return { x: cx * CHUNK_SIZE, z: cz * CHUNK_SIZE };
}

/** Deterministic float in [0, 1) from integer coords + salt. */
export function hash01(a: number, b: number, salt = 0): number {
  let h = (a * 374761393) ^ (b * 668265263) ^ (salt * 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h >>> 0) % 1000000) / 1000000;
}

export class SeededRng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0 || 1;
  }

  next(): number {
    // xorshift32
    let x = this.state;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.state = x >>> 0;
    return this.state / 4294967296;
  }

  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  int(min: number, maxInclusive: number): number {
    return Math.floor(this.range(min, maxInclusive + 1));
  }

  chance(p: number): boolean {
    return this.next() < p;
  }
}

export function rngForChunk(cx: number, cz: number): SeededRng {
  const seed = ((cx * 73856093) ^ (cz * 19349663) ^ 0x9e3779b9) >>> 0;
  return new SeededRng(seed);
}
