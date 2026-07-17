import { MeshBuilder, Vector3, TransformNode } from "@babylonjs/core";
import type { AbstractMesh, Scene, StandardMaterial } from "@babylonjs/core";
import {
  BLOCK_MARGIN,
  CHUNK_SIZE,
  ROAD_WIDTH,
  SIDEWALK_WIDTH,
  chunkKey,
  chunkOrigin,
  rngForChunk,
} from "./chunkMath";
import type { SeededRng } from "./chunkMath";
import { getDistrict } from "./Districts";
import type { DistrictInfo } from "./Districts";
import type { WorldMaterials } from "./WorldMaterials";

export type BuiltChunk = {
  id: string;
  cx: number;
  cz: number;
  district: DistrictInfo;
  root: TransformNode;
  meshes: AbstractMesh[];
  lamps: AbstractMesh[];
  /** Window strips that switch to emissive glass at night */
  windows: AbstractMesh[];
};

type Ctx = {
  scene: Scene;
  mats: WorldMaterials;
  id: string;
  root: TransformNode;
  rng: SeededRng;
  meshes: AbstractMesh[];
  lamps: AbstractMesh[];
  windows: AbstractMesh[];
  district: DistrictInfo;
  half: number;
  roadHalf: number;
};

/**
 * Procedural city block with district variety + street props.
 */
export function buildProceduralChunk(
  scene: Scene,
  mats: WorldMaterials,
  cx: number,
  cz: number,
): BuiltChunk {
  const id = chunkKey(cx, cz);
  const origin = chunkOrigin(cx, cz);
  const rng = rngForChunk(cx, cz);
  const district = getDistrict(cx, cz);
  const root = new TransformNode(`root_${id}`, scene);
  root.position = new Vector3(origin.x + CHUNK_SIZE / 2, 0, origin.z + CHUNK_SIZE / 2);

  const meshes: AbstractMesh[] = [];
  const lamps: AbstractMesh[] = [];
  const windows: AbstractMesh[] = [];
  const ctx: Ctx = {
    scene,
    mats,
    id,
    root,
    rng,
    meshes,
    lamps,
    windows,
    district,
    half: CHUNK_SIZE / 2,
    roadHalf: ROAD_WIDTH / 2,
  };

  buildGround(ctx);
  buildRoads(ctx);
  buildCrosswalks(ctx);
  buildSidewalks(ctx);
  buildLots(ctx);
  buildStreetLamps(ctx);
  buildTrafficLights(ctx);
  buildStreetProps(ctx);
  if (district.type === "harbor") buildHarborEdge(ctx);
  if (district.parkChance > 0.5 || district.type === "park") buildParkFeatures(ctx);

  return { id, cx, cz, district, root, meshes, lamps, windows };
}

export function disposeChunk(chunk: BuiltChunk): void {
  for (const m of chunk.meshes) {
    m.dispose(false, false);
  }
  chunk.root.dispose();
  chunk.meshes.length = 0;
  chunk.lamps.length = 0;
  chunk.windows.length = 0;
}

function add(
  ctx: Ctx,
  mesh: AbstractMesh,
  material: StandardMaterial,
  opts: { collide?: boolean; shadow?: boolean; freeze?: boolean } = {},
): AbstractMesh {
  mesh.parent = ctx.root;
  mesh.material = material;
  if (opts.collide) mesh.checkCollisions = true;
  if (opts.shadow !== false) mesh.receiveShadows = true;
  if (opts.freeze !== false) mesh.freezeWorldMatrix();
  ctx.meshes.push(mesh);
  return mesh;
}

function buildGround(ctx: Ctx): void {
  const ground = MeshBuilder.CreateGround(
    `${ctx.id}_ground`,
    { width: CHUNK_SIZE, height: CHUNK_SIZE, subdivisions: 2 },
    ctx.scene,
  );
  add(ctx, ground, ctx.mats.groundFor(ctx.district.type), { collide: true, freeze: false });
}

function buildRoads(ctx: Ctx): void {
  const roadZ = MeshBuilder.CreateGround(
    `${ctx.id}_road_z`,
    { width: ROAD_WIDTH, height: CHUNK_SIZE },
    ctx.scene,
  );
  roadZ.position.y = 0.03;
  add(ctx, roadZ, ctx.mats.road, { freeze: false });

  const roadX = MeshBuilder.CreateGround(
    `${ctx.id}_road_x`,
    { width: CHUNK_SIZE, height: ROAD_WIDTH },
    ctx.scene,
  );
  roadX.position.y = 0.035;
  add(ctx, roadX, ctx.mats.road, { freeze: false });

  // Lane dashes on both axes
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const dashZ = MeshBuilder.CreateGround(
      `${ctx.id}_dashz_${i}`,
      { width: 0.35, height: 3.2 },
      ctx.scene,
    );
    dashZ.position.set(0, 0.05, i * 8);
    add(ctx, dashZ, ctx.mats.marking);

    const dashX = MeshBuilder.CreateGround(
      `${ctx.id}_dashx_${i}`,
      { width: 3.2, height: 0.35 },
      ctx.scene,
    );
    dashX.position.set(i * 8, 0.05, 0);
    add(ctx, dashX, ctx.mats.marking);
  }

  // Stop lines before intersection
  for (const side of [-1, 1] as const) {
    const stopZ = MeshBuilder.CreateGround(
      `${ctx.id}_stopz_${side}`,
      { width: ROAD_WIDTH * 0.85, height: 0.45 },
      ctx.scene,
    );
    stopZ.position.set(0, 0.055, side * (ctx.roadHalf + 1.2));
    add(ctx, stopZ, ctx.mats.zebra);

    const stopX = MeshBuilder.CreateGround(
      `${ctx.id}_stopx_${side}`,
      { width: 0.45, height: ROAD_WIDTH * 0.85 },
      ctx.scene,
    );
    stopX.position.set(side * (ctx.roadHalf + 1.2), 0.055, 0);
    add(ctx, stopX, ctx.mats.zebra);
  }
}

function buildCrosswalks(ctx: Ctx): void {
  const stripes = 5;
  const stripeW = 0.55;
  const gap = 0.42;
  for (const side of [-1, 1] as const) {
    for (let s = 0; s < stripes; s++) {
      const offset = (s - (stripes - 1) / 2) * (stripeW + gap);
      const stripeZ = MeshBuilder.CreateGround(
        `${ctx.id}_cw_z_${side}_${s}`,
        { width: stripeW, height: 3.4 },
        ctx.scene,
      );
      stripeZ.position.set(offset, 0.06, side * (ctx.roadHalf + 2.1));
      add(ctx, stripeZ, ctx.mats.zebra);

      const stripeX = MeshBuilder.CreateGround(
        `${ctx.id}_cw_x_${side}_${s}`,
        { width: 3.4, height: stripeW },
        ctx.scene,
      );
      stripeX.position.set(side * (ctx.roadHalf + 2.1), 0.06, offset);
      add(ctx, stripeX, ctx.mats.zebra);
    }
  }
}

function buildSidewalks(ctx: Ctx): void {
  for (const side of [-1, 1] as const) {
    const walk = MeshBuilder.CreateBox(
      `${ctx.id}_walk_z_${side}`,
      {
        width: SIDEWALK_WIDTH,
        height: 0.2,
        depth: CHUNK_SIZE - ROAD_WIDTH,
      },
      ctx.scene,
    );
    walk.position.set(side * (ctx.roadHalf + SIDEWALK_WIDTH / 2), 0.1, 0);
    add(ctx, walk, ctx.mats.sidewalk, { collide: true, freeze: false });
  }

  for (const side of [-1, 1] as const) {
    const walk = MeshBuilder.CreateBox(
      `${ctx.id}_walk_x_${side}`,
      {
        width: CHUNK_SIZE - ROAD_WIDTH - SIDEWALK_WIDTH * 2,
        height: 0.2,
        depth: SIDEWALK_WIDTH,
      },
      ctx.scene,
    );
    walk.position.set(0, 0.1, side * (ctx.roadHalf + SIDEWALK_WIDTH / 2));
    add(ctx, walk, ctx.mats.sidewalk, { collide: true, freeze: false });
  }
}

function buildLots(ctx: Ctx): void {
  const lotInset = ctx.roadHalf + SIDEWALK_WIDTH + BLOCK_MARGIN;
  const lotSize = ctx.half - lotInset - 1.5;
  const corners: Array<{ ox: number; oz: number }> = [
    { ox: -1, oz: -1 },
    { ox: 1, oz: -1 },
    { ox: -1, oz: 1 },
    { ox: 1, oz: 1 },
  ];

  let bIdx = 0;
  for (const corner of corners) {
    // Park / low density: skip most lots, leave green
    if (ctx.rng.next() > ctx.district.density) {
      if (ctx.district.type === "park" || ctx.rng.chance(0.5)) {
        placeTreesInLot(ctx, corner.ox, corner.oz, lotInset, lotSize, 3 + ctx.rng.int(0, 4));
      }
      continue;
    }

    const lotCx = corner.ox * (lotInset + lotSize / 2);
    const lotCz = corner.oz * (lotInset + lotSize / 2);

    if (ctx.district.type === "industrial" && ctx.rng.chance(0.35)) {
      buildWarehouse(ctx, lotCx, lotCz, lotSize, bIdx++);
      continue;
    }

    const count =
      ctx.district.type === "downtown"
        ? ctx.rng.int(1, 2)
        : ctx.rng.int(1, 3);

    for (let i = 0; i < count; i++) {
      const maxFoot = Math.min(14, lotSize - 1);
      const w = ctx.rng.range(
        ctx.district.type === "downtown" ? 8 : 5.5,
        maxFoot,
      );
      const d = ctx.rng.range(
        ctx.district.type === "downtown" ? 8 : 5.5,
        maxFoot,
      );
      const floors = ctx.rng.int(ctx.district.floorsMin, ctx.district.floorsMax);
      const h = floors * 3.1 + ctx.rng.range(0, 1.2);

      let bx = lotCx + (i - (count - 1) / 2) * (w * 0.4) + ctx.rng.range(-1.2, 1.2);
      let bz = lotCz + ctx.rng.range(-1.2, 1.2);
      bx = clamp(bx, -ctx.half + w / 2 + 1, ctx.half - w / 2 - 1);
      bz = clamp(bz, -ctx.half + d / 2 + 1, ctx.half - d / 2 - 1);

      if (Math.abs(bx) < ctx.roadHalf + SIDEWALK_WIDTH + 1) continue;
      if (Math.abs(bz) < ctx.roadHalf + SIDEWALK_WIDTH + 1) continue;

      buildBuilding(ctx, bx, bz, w, d, h, bIdx++);
    }

    if (ctx.rng.chance(ctx.district.treeDensity * 0.5)) {
      placeTreesInLot(ctx, corner.ox, corner.oz, lotInset, lotSize, ctx.rng.int(1, 3));
    }
  }
}

function buildBuilding(
  ctx: Ctx,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  idx: number,
): void {
  const mat = ctx.mats.buildingFor(ctx.district.type, ctx.rng.next());
  const body = MeshBuilder.CreateBox(
    `${ctx.id}_bldg_${idx}`,
    { width: w, height: h, depth: d },
    ctx.scene,
  );
  body.position = new Vector3(x, h / 2, z);
  add(ctx, body, mat, { collide: true });

  // Roof cap
  const roof = MeshBuilder.CreateBox(
    `${ctx.id}_roof_${idx}`,
    { width: w * 1.04, height: 0.35, depth: d * 1.04 },
    ctx.scene,
  );
  roof.position = new Vector3(x, h + 0.15, z);
  add(ctx, roof, ctx.mats.roof);

  // Ground-floor shop strip (downtown / residential)
  if (
    h > 8 &&
    (ctx.district.type === "downtown" || ctx.district.type === "residential") &&
    ctx.rng.chance(0.55)
  ) {
    const shop = MeshBuilder.CreateBox(
      `${ctx.id}_shop_${idx}`,
      { width: w * 0.96, height: 2.6, depth: d * 0.96 },
      ctx.scene,
    );
    shop.position = new Vector3(x, 1.4, z);
    add(ctx, shop, ctx.mats.shop);
  }

  // Glass band / lit strip at night
  if (h > 10 && ctx.rng.chance(0.65)) {
    const stripH = Math.min(5, h * 0.22);
    const glass = MeshBuilder.CreateBox(
      `${ctx.id}_glass_${idx}`,
      { width: w * 0.9, height: stripH, depth: d * 0.9 },
      ctx.scene,
    );
    glass.position = new Vector3(x, h * (0.45 + ctx.rng.range(0, 0.25)), z);
    add(ctx, glass, ctx.mats.glass);
    ctx.windows.push(glass);
  }

  // L-shape twin massing for larger footprints
  if (w > 10 && d > 10 && ctx.rng.chance(0.35)) {
    const wingW = w * 0.45;
    const wingD = d * 0.45;
    const wingH = h * ctx.rng.range(0.55, 0.85);
    const wing = MeshBuilder.CreateBox(
      `${ctx.id}_wing_${idx}`,
      { width: wingW, height: wingH, depth: wingD },
      ctx.scene,
    );
    wing.position = new Vector3(
      x + (w - wingW) * 0.5 * (ctx.rng.chance(0.5) ? 1 : -1),
      wingH / 2,
      z + (d - wingD) * 0.5 * (ctx.rng.chance(0.5) ? 1 : -1),
    );
    add(ctx, wing, mat, { collide: true });
  }
}

function buildWarehouse(
  ctx: Ctx,
  x: number,
  z: number,
  lotSize: number,
  idx: number,
): void {
  const w = ctx.rng.range(12, Math.min(20, lotSize + 2));
  const d = ctx.rng.range(10, Math.min(18, lotSize + 2));
  const h = ctx.rng.range(5, 9);
  const body = MeshBuilder.CreateBox(
    `${ctx.id}_wh_${idx}`,
    { width: w, height: h, depth: d },
    ctx.scene,
  );
  body.position = new Vector3(x, h / 2, z);
  add(ctx, body, ctx.mats.buildingMetal, { collide: true });

  // Flat yard "parking" pad
  const pad = MeshBuilder.CreateGround(
    `${ctx.id}_pad_${idx}`,
    { width: w * 0.8, height: 4 },
    ctx.scene,
  );
  pad.position.set(x, 0.04, z + d / 2 + 2.5);
  add(ctx, pad, ctx.mats.road);
}

function buildStreetLamps(ctx: Ctx): void {
  const lampOffsets = [-22, -8, 8, 22];
  for (const off of lampOffsets) {
    for (const side of [-1, 1] as const) {
      // Along NS road
      spawnLamp(ctx, side * (ctx.roadHalf + 1.1), off, `z_${off}_${side}`);
      // Along EW road
      spawnLamp(ctx, off, side * (ctx.roadHalf + 1.1), `x_${off}_${side}`);
    }
  }
}

function spawnLamp(ctx: Ctx, x: number, z: number, tag: string): void {
  const pole = MeshBuilder.CreateCylinder(
    `${ctx.id}_pole_${tag}`,
    { height: 5.5, diameter: 0.16, tessellation: 6 },
    ctx.scene,
  );
  pole.position.set(x, 2.75, z);
  add(ctx, pole, ctx.mats.lampPole);

  const glow = MeshBuilder.CreateSphere(
    `${ctx.id}_glow_${tag}`,
    { diameter: 0.5, segments: 6 },
    ctx.scene,
  );
  glow.position.set(x, 5.35, z);
  add(ctx, glow, ctx.mats.lampGlow);
  ctx.lamps.push(glow);
}

function buildTrafficLights(ctx: Ctx): void {
  const posts: Array<{ x: number; z: number; tag: string }> = [
    { x: ctx.roadHalf + 1.6, z: ctx.roadHalf + 1.6, tag: "ne" },
    { x: -(ctx.roadHalf + 1.6), z: ctx.roadHalf + 1.6, tag: "nw" },
    { x: ctx.roadHalf + 1.6, z: -(ctx.roadHalf + 1.6), tag: "se" },
    { x: -(ctx.roadHalf + 1.6), z: -(ctx.roadHalf + 1.6), tag: "sw" },
  ];

  for (const p of posts) {
    const mast = MeshBuilder.CreateCylinder(
      `${ctx.id}_tl_${p.tag}`,
      { height: 4.2, diameter: 0.14, tessellation: 6 },
      ctx.scene,
    );
    mast.position.set(p.x, 2.1, p.z);
    add(ctx, mast, ctx.mats.lampPole);

    const head = MeshBuilder.CreateBox(
      `${ctx.id}_tlh_${p.tag}`,
      { width: 0.35, height: 1.1, depth: 0.28 },
      ctx.scene,
    );
    head.position.set(p.x, 4.4, p.z);
    add(ctx, head, ctx.mats.lampPole);

    const colors = [
      { y: 4.75, mat: ctx.mats.signalRed },
      { y: 4.4, mat: ctx.mats.signalAmber },
      { y: 4.05, mat: ctx.mats.signalGreen },
    ];
    for (const [i, c] of colors.entries()) {
      const lens = MeshBuilder.CreateSphere(
        `${ctx.id}_tls_${p.tag}_${i}`,
        { diameter: 0.22, segments: 5 },
        ctx.scene,
      );
      lens.position.set(p.x + 0.18, c.y, p.z);
      add(ctx, lens, c.mat, { shadow: false });
    }
  }
}

function buildStreetProps(ctx: Ctx): void {
  // Benches on sidewalks
  const benchSpots = [-18, 18];
  for (const z of benchSpots) {
    if (!ctx.rng.chance(0.7)) continue;
    for (const side of [-1, 1] as const) {
      const bench = MeshBuilder.CreateBox(
        `${ctx.id}_bench_${z}_${side}`,
        { width: 1.6, height: 0.45, depth: 0.5 },
        ctx.scene,
      );
      bench.position.set(side * (ctx.roadHalf + SIDEWALK_WIDTH * 0.55), 0.35, z);
      add(ctx, bench, ctx.mats.bench, { collide: true });
    }
  }

  // Trash cans
  for (let i = 0; i < 3; i++) {
    if (!ctx.rng.chance(0.6)) continue;
    const along = ctx.rng.range(-26, 26);
    const side = ctx.rng.chance(0.5) ? 1 : -1;
    const can = MeshBuilder.CreateCylinder(
      `${ctx.id}_can_${i}`,
      { height: 0.9, diameter: 0.45, tessellation: 8 },
      ctx.scene,
    );
    can.position.set(side * (ctx.roadHalf + 1.5), 0.55, along);
    add(ctx, can, ctx.mats.buildingConcrete, { collide: true });
  }
}

function buildParkFeatures(ctx: Ctx): void {
  // Central lawn patches in lots already handled; add path + fountain-ish ring near center corners
  if (ctx.district.type !== "park") return;

  const plaza = MeshBuilder.CreateCylinder(
    `${ctx.id}_plaza`,
    { height: 0.12, diameter: 10, tessellation: 16 },
    ctx.scene,
  );
  // Offset plaza into one quadrant away from road cross
  plaza.position.set(16, 0.08, 16);
  add(ctx, plaza, ctx.mats.sidewalk, { collide: true });

  const ring = MeshBuilder.CreateTorus(
    `${ctx.id}_fountain`,
    { diameter: 3.2, thickness: 0.35, tessellation: 16 },
    ctx.scene,
  );
  ring.position.set(16, 0.4, 16);
  ring.rotation.x = Math.PI / 2;
  add(ctx, ring, ctx.mats.buildingConcrete);

  placeTree(ctx, 12, 12, 1);
  placeTree(ctx, 20, 14, 2);
  placeTree(ctx, 14, 20, 3);
  placeTree(ctx, -16, 18, 4);
  placeTree(ctx, 18, -16, 5);
  placeTree(ctx, -18, -14, 6);
}

function buildHarborEdge(ctx: Ctx): void {
  // Water strip on the -Z edge of harbor chunks
  const water = MeshBuilder.CreateGround(
    `${ctx.id}_water`,
    { width: CHUNK_SIZE * 0.9, height: 10 },
    ctx.scene,
  );
  water.position.set(0, -0.15, -(ctx.half - 4));
  add(ctx, water, ctx.mats.water, { freeze: false });

  const pier = MeshBuilder.CreateBox(
    `${ctx.id}_pier`,
    { width: 8, height: 0.5, depth: 14 },
    ctx.scene,
  );
  pier.position.set(ctx.rng.range(-10, 10), 0.35, -(ctx.half - 8));
  add(ctx, pier, ctx.mats.buildingConcrete, { collide: true });
}

function placeTreesInLot(
  ctx: Ctx,
  ox: number,
  oz: number,
  lotInset: number,
  lotSize: number,
  count: number,
): void {
  const lotCx = ox * (lotInset + lotSize / 2);
  const lotCz = oz * (lotInset + lotSize / 2);
  for (let i = 0; i < count; i++) {
    const tx = lotCx + ctx.rng.range(-lotSize * 0.35, lotSize * 0.35);
    const tz = lotCz + ctx.rng.range(-lotSize * 0.35, lotSize * 0.35);
    if (Math.abs(tx) < ctx.roadHalf + 3 || Math.abs(tz) < ctx.roadHalf + 3) continue;
    placeTree(ctx, tx, tz, i + ox * 10 + oz * 20);
  }
}

function placeTree(ctx: Ctx, x: number, z: number, tag: number): void {
  const trunkH = ctx.rng.range(1.8, 3.2);
  const trunk = MeshBuilder.CreateCylinder(
    `${ctx.id}_trunk_${tag}`,
    { height: trunkH, diameter: 0.35, tessellation: 6 },
    ctx.scene,
  );
  trunk.position.set(x, trunkH / 2, z);
  add(ctx, trunk, ctx.mats.trunk, { collide: true });

  const canopy = MeshBuilder.CreateSphere(
    `${ctx.id}_leaf_${tag}`,
    { diameter: ctx.rng.range(2.4, 3.8), segments: 6 },
    ctx.scene,
  );
  canopy.position.set(x, trunkH + 1.1, z);
  add(ctx, canopy, ctx.rng.chance(0.5) ? ctx.mats.foliage : ctx.mats.foliageDark);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
