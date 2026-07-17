import type { AbstractEngine, AbstractMesh, Scene } from "@babylonjs/core";
import { PBRMaterial, StandardMaterial } from "@babylonjs/core";

/**
 * Aggressive runtime tuning for huge authored GLB cities.
 */
export function applyPerformanceMode(
  engine: AbstractEngine,
  scene: Scene,
): void {
  // Lower internal render resolution (biggest FPS win on high-DPI)
  const dpr = typeof devicePixelRatio === "number" ? devicePixelRatio : 1;
  engine.setHardwareScalingLevel(Math.min(2, Math.max(1.35, dpr * 0.75)));

  scene.skipPointerMovePicking = true;
  scene.constantlyUpdateMeshUnderPointer = false;
  scene.pointerMovePredicate = () => false;
  scene.autoClearDepthAndStencil = true;
  scene.blockMaterialDirtyMechanism = true;
  // Keep animations on — player skeletal clips need this
  scene.animationsEnabled = true;
  scene.particlesEnabled = false;
  scene.fogEnabled = false;
  scene.shadowsEnabled = false;
  scene.lensFlaresEnabled = false;
  scene.proceduralTexturesEnabled = false;
  scene.postProcessesEnabled = false;
  scene.spritesEnabled = false;

  if (scene.imageProcessingConfiguration) {
    scene.imageProcessingConfiguration.isEnabled = false;
  }
}

/**
 * Freeze static map meshes: no collisions, no picking, frozen matrices.
 */
export function optimizeStaticMeshes(meshes: AbstractMesh[]): void {
  for (const mesh of meshes) {
    if (mesh.getTotalVertices() === 0) continue;

    mesh.checkCollisions = false;
    mesh.isPickable = false;
    mesh.receiveShadows = false;
    mesh.doNotSyncBoundingInfo = true;
    mesh.alwaysSelectAsActiveMesh = false;

    const mat = mesh.material;
    if (mat instanceof PBRMaterial) {
      mat.realTimeFiltering = false;
      mat.environmentIntensity = 0;
      mat.bumpTexture = null;
      mat.ambientTexture = null;
      try {
        mat.clearCoat.isEnabled = false;
        mat.sheen.isEnabled = false;
        mat.anisotropy.isEnabled = false;
      } catch {
        // older material plugins
      }
      mat.freeze();
    } else if (mat instanceof StandardMaterial) {
      mat.bumpTexture = null;
      mat.freeze();
    }

    try {
      mesh.freezeWorldMatrix();
    } catch {
      // ignore
    }
  }
}
