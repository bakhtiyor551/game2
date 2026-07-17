import {
  Engine,
  Scene,
  Color3,
  Color4,
  HemisphericLight,
  Vector3,
  WebGPUEngine,
} from "@babylonjs/core";
import type { AbstractEngine } from "@babylonjs/core";

export type EngineHandle = {
  engine: AbstractEngine;
  scene: Scene;
  canvas: HTMLCanvasElement;
  backend: "webgl2" | "webgpu";
  dispose: () => void;
};

export type CreateEngineOptions = {
  preferWebGPU?: boolean;
};

/**
 * Creates Babylon engine. Defaults to WebGL2 — authored maps use huge textures.
 */
export async function createGameEngine(
  canvas: HTMLCanvasElement,
  options: CreateEngineOptions = {},
): Promise<EngineHandle> {
  let engine: AbstractEngine;
  let backend: "webgl2" | "webgpu" = "webgl2";

  const preferWebGPU = options.preferWebGPU === true;
  const webgpuSupported = preferWebGPU && (await WebGPUEngine.IsSupportedAsync);

  if (webgpuSupported) {
    try {
      const gpu = new WebGPUEngine(canvas, {
        antialias: false,
        adaptToDeviceRatio: false,
        deviceDescriptor: {
          requiredLimits: {
            maxTextureDimension2D: 16384,
          },
        },
      });
      await gpu.initAsync();
      engine = gpu;
      backend = "webgpu";
    } catch (err) {
      console.warn("WebGPU init failed, falling back to WebGL2", err);
      engine = createWebGlEngine(canvas);
      backend = "webgl2";
    }
  } else {
    engine = createWebGlEngine(canvas);
    backend = "webgl2";
  }

  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.42, 0.62, 0.88, 1);
  scene.collisionsEnabled = true;
  scene.gravity = new Vector3(0, -9.81, 0);
  scene.fogMode = Scene.FOGMODE_NONE;
  scene.fogColor = new Color3(0.42, 0.62, 0.88);

  const hemi = new HemisphericLight("hemi", new Vector3(0.2, 1, 0.15), scene);
  hemi.intensity = 1.05;

  const resize = () => engine.resize();
  window.addEventListener("resize", resize);

  console.info(`[Street Empire] engine backend: ${backend}`, {
    maxTextureSize: engine.getCaps().maxTextureSize,
  });

  return {
    engine,
    scene,
    canvas,
    backend,
    dispose: () => {
      window.removeEventListener("resize", resize);
      scene.dispose();
      engine.dispose();
    },
  };
}

function createWebGlEngine(canvas: HTMLCanvasElement): Engine {
  // antialias off + fixed DPR — major fill-rate savings
  return new Engine(canvas, false, {
    preserveDrawingBuffer: false,
    stencil: false,
    adaptToDeviceRatio: false,
    powerPreference: "high-performance",
    audioEngine: false,
  });
}

export function startRenderLoop(
  engine: AbstractEngine,
  scene: Scene,
  onBeforeRender?: (deltaSec: number) => void,
): void {
  let last = performance.now();
  engine.runRenderLoop(() => {
    const now = performance.now();
    const deltaSec = Math.min((now - last) / 1000, 0.05);
    last = now;
    onBeforeRender?.(deltaSec);
    scene.render();
  });
}
