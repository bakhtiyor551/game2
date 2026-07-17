import { SceneLoader, TransformNode, Bone } from "@babylonjs/core";
import type {
  Scene,
  Mesh,
  AssetContainer,
  AnimationGroup,
  Skeleton,
  Node,
} from "@babylonjs/core";
import "@babylonjs/loaders/FBX";

export const NPC_MODEL_FILES = ["1.fbx", "2.fbx", "3.fbx", "12.fbx"] as const;

const NPC_HEIGHT = 1.8;

export type NpcVisualHandle = {
  dispose: () => void;
  animationGroups: AnimationGroup[];
  walk: AnimationGroup | null;
  idle: AnimationGroup | null;
};

/**
 * Loads Mixamo FBX NPC templates once, clones per agent, rebinds anim targets.
 */
export class NpcModelLibrary {
  private containers: AssetContainer[] = [];
  private ready = false;

  get count(): number {
    return this.containers.length;
  }

  get isReady(): boolean {
    return this.ready;
  }

  async load(
    scene: Scene,
    onProgress?: (done: number, total: number, file: string) => void,
  ): Promise<void> {
    this.dispose();
    const total = NPC_MODEL_FILES.length;
    for (let i = 0; i < total; i++) {
      const file = NPC_MODEL_FILES[i]!;
      onProgress?.(i, total, file);
      try {
        const container = await SceneLoader.LoadAssetContainerAsync(
          "/models/npc/",
          file,
          scene,
        );
        this.containers.push(container);
        console.info(
          `NPC template ${file}: meshes=${container.meshes.length}, skins=${container.skeletons.length}, clips=${container.animationGroups.length}`,
          container.animationGroups.map((g) => g.name),
        );
      } catch (err) {
        console.warn(`NPC model failed: ${file}`, err);
      }
    }
    this.ready = this.containers.length > 0;
    onProgress?.(total, total, "done");
  }

  attach(parent: Mesh, agentId: string, variantIndex: number): NpcVisualHandle | null {
    if (!this.containers.length) return null;
    const container = this.containers[variantIndex % this.containers.length]!;
    const suffix = `__${agentId}`;

    const entries = container.instantiateModelsToScene(
      (name) => `${name}${suffix}`,
      true,
      { doNotInstantiate: true },
    );

    const holder = new TransformNode(`npcVis_${agentId}`, parent.getScene());
    holder.parent = parent;
    holder.position.set(0, -0.9, 0);
    holder.rotation.y = Math.PI;

    for (const node of entries.rootNodes) {
      node.parent = holder;
    }
    for (const m of holder.getChildMeshes(true)) {
      m.isPickable = false;
      m.checkCollisions = false;
      m.receiveShadows = false;
      if (m.skeleton) {
        m.computeBonesUsingShaders = true;
        m.skeleton.prepare();
      }
    }

    fitHeight(holder, parent, NPC_HEIGHT);

    // Prefer freshly retargeted clones from template clips (FBX often misses retarget)
    const groups = retargetClips(
      container.animationGroups,
      entries.skeletons,
      holder,
      suffix,
      agentId,
    );

    // Fallback to instantiate's groups if retarget produced nothing
    const finalGroups =
      groups.length > 0 ? groups : [...entries.animationGroups];

    for (const g of entries.animationGroups) {
      if (!finalGroups.includes(g)) g.dispose();
    }
    for (const g of finalGroups) g.stop();

    const walk =
      pickClip(finalGroups, [/walk/i, /run/i, /jog/i, /loco/i, /mixamo/i]) ??
      finalGroups[0] ??
      null;
    const idle =
      pickClip(finalGroups, [/idle/i, /stand/i]) ?? walk;

    console.info(
      `NPC ${agentId}: clips=${finalGroups.length}`,
      finalGroups.map((g) => `${g.name}[${g.targetedAnimations.length}]`),
      walk ? `walk=${walk.name}` : "NO WALK CLIP",
    );

    return {
      animationGroups: finalGroups,
      walk,
      idle,
      dispose: () => {
        for (const g of finalGroups) g.dispose();
        entries.dispose();
        holder.dispose();
      },
    };
  }

  dispose(): void {
    for (const c of this.containers) c.dispose();
    this.containers = [];
    this.ready = false;
  }
}

function fitHeight(holder: TransformNode, parent: Mesh, targetH: number): void {
  holder.scaling.setAll(1);
  holder.computeWorldMatrix(true);
  const bounds = holder.getHierarchyBoundingVectors(true);
  const height = Math.max(bounds.max.y - bounds.min.y, 0.01);
  holder.scaling.setAll(targetH / height);
  holder.computeWorldMatrix(true);
  const bounds2 = holder.getHierarchyBoundingVectors(true);
  const groundY = parent.getAbsolutePosition().y - 0.9;
  holder.position.y += groundY - bounds2.min.y;
}

function pickClip(
  groups: AnimationGroup[],
  patterns: RegExp[],
): AnimationGroup | null {
  for (const re of patterns) {
    const g = groups.find((x) => re.test(x.name));
    if (g) return g;
  }
  return null;
}

/**
 * Clone template AnimationGroups onto cloned skeleton / nodes by name.
 * Fixes FBX instantiate falling back to invisible template bone targets.
 */
function retargetClips(
  sources: AnimationGroup[],
  skeletons: Skeleton[],
  holder: TransformNode,
  suffix: string,
  agentId: string,
): AnimationGroup[] {
  if (!sources.length) return [];

  const nodesByName = new Map<string, Node>();
  for (const n of holder.getChildTransformNodes(true)) {
    nodesByName.set(n.name, n);
    if (n.name.endsWith(suffix)) {
      nodesByName.set(n.name.slice(0, -suffix.length), n);
    }
  }
  for (const m of holder.getChildMeshes(true)) {
    nodesByName.set(m.name, m);
    if (m.name.endsWith(suffix)) {
      nodesByName.set(m.name.slice(0, -suffix.length), m);
    }
  }

  const bonesByName = new Map<string, Bone>();
  for (const sk of skeletons) {
    for (const b of sk.bones) {
      bonesByName.set(b.name, b);
      if (b.name.endsWith(suffix)) {
        bonesByName.set(b.name.slice(0, -suffix.length), b);
      }
    }
  }

  const out: AnimationGroup[] = [];
  for (const src of sources) {
    const cloned = src.clone(`npcAnim_${agentId}_${src.name}`, (oldTarget) => {
      if (!oldTarget) return null;
      const name = (oldTarget as { name?: string }).name;
      if (!name) return null;

      if (oldTarget instanceof Bone || looksLikeBone(oldTarget)) {
        return (
          bonesByName.get(name) ??
          bonesByName.get(name + suffix) ??
          null
        );
      }

      return (
        nodesByName.get(name) ??
        nodesByName.get(name + suffix) ??
        null
      );
    }, true);

    if (!cloned) continue;
    // Drop clips that failed to bind anything useful
    const bound = cloned.targetedAnimations.filter((t) => t.target != null);
    if (bound.length === 0) {
      cloned.dispose();
      continue;
    }
    // Keep only bound channels
    if (bound.length < cloned.targetedAnimations.length) {
      cloned.targetedAnimations.length = 0;
      for (const t of bound) cloned.targetedAnimations.push(t);
    }
    out.push(cloned);
  }
  return out;
}

function looksLikeBone(obj: object): boolean {
  return (
    typeof (obj as { getClassName?: () => string }).getClassName === "function" &&
    (obj as { getClassName: () => string }).getClassName() === "Bone"
  );
}
