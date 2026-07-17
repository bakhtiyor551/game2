import "./style.css";
import { Scene, Vector3 } from "@babylonjs/core";
import { createGameEngine, startRenderLoop } from "./Engine/GameEngine";
import { applyPerformanceMode } from "./Engine/Performance";
import { createStreamedWorld } from "./World/World";
import { PERF_MAP_LAYERS, FULL_MAP_LAYERS } from "./World/MapLoader";
import { DayNightCycle } from "./World/DayNight";
import { PlayerController } from "./Player/PlayerController";
import { InputManager } from "./Player/Input";
import { FollowCamera } from "./Player/Camera";
import { SaveSystem } from "./Save/SaveSystem";
import { Hud } from "./UI/Hud";
import { LoadingOverlay } from "./UI/LoadingOverlay";
import { NpcSystem } from "./NPC/NpcSystem";
import { VehicleSystem } from "./Vehicles/VehicleSystem";
import { Inventory } from "./Economy/Inventory";
import { ShopSystem } from "./Economy/ShopSystem";
import { AudioSystem } from "./Audio/AudioSystem";
import { MissionSystem } from "./Missions/MissionSystem";
import { NetworkClient } from "./Network/NetworkClient";
import { RemotePlayers } from "./Network/RemotePlayers";
import { PhysicsWorld } from "./Physics/PhysicsWorld";
import { DEFAULT_CONFIG } from "./types";

const SERVER_URL =
  (import.meta.env.VITE_SERVER_URL as string | undefined) ??
  "http://localhost:3000";

async function boot(): Promise<void> {
  const canvas = document.getElementById("game-canvas") as HTMLCanvasElement;
  const hudRoot = document.getElementById("hud") as HTMLElement;
  if (!canvas || !hudRoot) throw new Error("Missing #game-canvas or #hud");

  const loading = new LoadingOverlay();
  loading.set(0.02, "Инициализация движка…");

  const { engine, scene, backend } = await createGameEngine(canvas, {
    preferWebGPU: false,
  });
  console.info("Graphics backend:", backend);

  const player = new PlayerController(scene, DEFAULT_CONFIG);
  const input = new InputManager(canvas);
  const camera = new FollowCamera(scene, canvas, DEFAULT_CONFIG);
  const save = new SaveSystem();
  const hud = new Hud(hudRoot);
  const dayNight = new DayNightCycle(10.5);
  const audio = new AudioSystem();
  const network = new NetworkClient();
  const remotes = new RemotePlayers(scene);
  const physics = new PhysicsWorld();
  const wantOffline = new URLSearchParams(location.search).has("offline");
  const netName =
    new URLSearchParams(location.search).get("name") ?? undefined;

  loading.set(0.04, "Модель персонажа…");
  await player.loadModel("/models/player_walk.glb");

  loading.set(0.05, "Загрузка карт GLB…");

  // Full map by default. Lighter city-only: http://localhost:5173/?perf=1
  const wantPerf = new URLSearchParams(location.search).has("perf");
  const mapLayers = wantPerf ? PERF_MAP_LAYERS : FULL_MAP_LAYERS;

  const world = await createStreamedWorld(scene, {
    useAuthoredMaps: true,
    keepProceduralChunks: false,
    mapLayers,
    onProgress: (label, ratio) => {
      const names: Record<string, string> = {
        city7: "Procedural City 7 (Terrain Remaked)",
        terrain: "Рельеф (Terrain Remaked)",
        city: "Город (procedural_city_6)",
        nyc: "New York (procedural_city_6)",
      };
      loading.set(0.05 + ratio * 0.9, `Карта: ${names[label] ?? label}…`);
    },
  });

  applyPerformanceMode(engine, scene);

  const existing = save.load();
  if (existing && !world.usesAuthoredMap) {
    player.loadState(existing.player);
    dayNight.hours = existing.dayTimeHours;
    hud.showToast("Сохранение загружено");
  } else if (existing && world.usesAuthoredMap) {
    player.money = existing.player.money;
    player.health = existing.player.health;
    dayNight.hours = existing.dayTimeHours;
    player.setPosition({
      x: world.spawn.x,
      y: world.spawn.y,
      z: world.spawn.z,
    });
    hud.showToast("Карта GLB загружена");
  } else {
    player.setPosition({
      x: world.spawn.x,
      y: world.spawn.y,
      z: world.spawn.z,
    });
  }

  // Street/sidewalk Y (raycast). Capsule/NPC root sit ~0.9 above this.
  const groundY =
    world.map?.walkSurfaceY ?? Math.max(0, world.spawn.y - 1.05);
  const spawnOrigin = new Vector3(
    player.mesh.position.x,
    groundY,
    player.mesh.position.z,
  );
  const inventory = Inventory.fromJSON(existing?.inventory);
  loading.set(0.93, "Машины: Ford Mustang…");
  const vehicles = await VehicleSystem.create(
    scene,
    {
      origin: spawnOrigin,
      parkCount: 6,
      trafficCount: wantPerf ? 4 : 6,
    },
    (label) => loading.set(0.93, `Машины: ${label}`),
  );
  hud.showToast(
    vehicles.hasSedanModel
      ? "Ford Mustang 1965 на парковке"
      : "Mustang не загрузилась — коробки",
    2800,
  );
  const shops = new ShopSystem(scene, spawnOrigin);
  if (existing?.ownedProperties?.length) {
    shops.loadOwned(existing.ownedProperties);
  }
  loading.set(0.96, "NPC модели (FBX)…");
  const npc = await NpcSystem.create(
    scene,
    spawnOrigin,
    // FBX templates are heavy (~50–80MB each) — keep counts modest
    wantPerf ? 4 : 6,
    (done, total, file) => {
      loading.set(
        0.96 + (done / Math.max(total, 1)) * 0.03,
        `NPC: ${file} (${done}/${total})…`,
      );
    },
  );
  const missions = new MissionSystem(scene);
  missions.load(existing?.missions);
  for (const ev of missions.bootstrap(spawnOrigin)) {
    if (ev.type === "toast") hud.showToast(ev.message, 3200);
  }

  hud.setChatHandler((text) => network.sendChat(text));
  network.setHandlers({
    onStatus: (ok, detail) => {
      hud.setOnlineStatus(ok, detail, network.peerCount);
      if (!ok && detail !== "connecting…") {
        remotes.clear();
      }
    },
    onSnapshot: (_id, name, players) => {
      remotes.clear();
      for (const p of players) remotes.upsert(p);
      hud.setOnlineStatus(true, "online", players.length);
      hud.showToast(`Онлайн как ${name}`, 2200);
    },
    onJoin: (p) => {
      remotes.upsert(p);
      hud.setOnlineStatus(true, "online", network.peerCount);
      hud.pushChat("система", `${p.name} вошёл`);
    },
    onLeave: (id) => {
      remotes.remove(id);
      hud.setOnlineStatus(true, "online", network.peerCount);
    },
    onMove: (p) => remotes.upsert(p),
    onChat: (line) => hud.pushChat(line.name, line.text),
  });

  if (!wantOffline) {
    void network.connect(SERVER_URL, { name: netName }).then(() => {
      if (!network.isConnected) {
        hud.showToast("Сервер недоступен — оффлайн (?offline=1)", 4000);
      }
    });
  } else {
    hud.setOnlineStatus(false, "offline");
  }

  hud.showToast("E магазин · F авто · I/J · T чат", 3600);

  dayNight.applyToScene(scene, world.lighting);
  if (world.usesAuthoredMap) {
    scene.fogMode = Scene.FOGMODE_NONE;
  }
  world.chunks.setNightLamps(dayNight.sample().isNight);
  hud.setMoney(player.money);

  loading.set(1, "Готово");
  loading.dispose();

  let autoSaveAcc = 0;
  let fpsAcc = 0;
  let fpsFrames = 0;
  let wasNight = dayNight.sample().isNight;
  let wasDriving = false;
  let invOpen = false;
  let missionLogOpen = false;

  const saveExtras = () => ({
    inventory: inventory.toJSON(),
    ownedProperties: shops.getOwnedProperties(),
    missions: missions.toJSON(),
  });

  const handleMissionEvents = (
    events: ReturnType<MissionSystem["update"]>,
  ): void => {
    for (const ev of events) {
      if (ev.type === "toast") hud.showToast(ev.message);
      if (ev.type === "completed") {
        hud.showToast(`+$${ev.rewardMoney}`, 1800);
      }
    }
  };

  startRenderLoop(engine, scene, (delta) => {
    input.setBlocked(hud.isChatOpen());
    const inp = input.consume();

    if (inp.chat && !hud.isChatOpen()) {
      hud.openChat();
    }

    if (inp.inventory) {
      invOpen = hud.toggleInventory(inventory.list());
      if (invOpen) {
        missionLogOpen = false;
        hud.setMissionLogOpen(false, []);
      }
    }
    if (inp.missions) {
      missionLogOpen = hud.toggleMissionLog(missions.getLogLines());
      if (missionLogOpen) {
        invOpen = false;
        hud.setInventoryOpen(false, inventory.list());
      }
    }

    const uiBusy =
      invOpen ||
      missionLogOpen ||
      shops.panelOpen ||
      hud.isChatOpen() ||
      !!npc.dialogue?.open;

    // Shops before NPC so E opens store when near marker
    const shopEvents =
      !vehicles.isDriving && !npc.dialogue?.open
        ? shops.update(
            player,
            inventory,
            invOpen ? { ...inp, talk: false, interact: false } : inp,
          )
        : [];
    for (const ev of shopEvents) {
      if (ev.type === "toast") hud.showToast(ev.message);
      if (ev.type === "bought_vehicle") {
        vehicles.spawnOwnedVehicle(ev.kind, player.mesh.position);
        hud.showToast("Авто доставлено рядом");
      }
      if (ev.type === "bought_property") {
        hud.showToast("Недвижимость куплена");
      }
    }

    const npcInput =
      shops.panelOpen || invOpen || missionLogOpen
        ? { ...inp, talk: false, interact: false }
        : inp;
    const playerSpeedEstimate =
      inp.forward || inp.back || inp.left || inp.right ? (inp.run ? 8 : 4) : 0;
    npc.update(delta, player, npcInput, dayNight.hours, playerSpeedEstimate);

    const vehicleInput =
      shops.panelOpen || npc.dialogue?.open || invOpen || missionLogOpen
        ? { ...inp, interact: false }
        : inp;
    const driving = vehicles.update(delta, player, vehicleInput);

    if (inp.lookX !== 0 || inp.lookY !== 0) {
      if (!driving && !shops.panelOpen) {
        player.applyLookDelta(inp.lookX * DEFAULT_CONFIG.mouseSensitivity);
      }
      camera.applyLook(inp.lookX, inp.lookY);
    }

    if (!driving && !uiBusy) {
      player.update(delta, inp);
    }

    if (driving !== wasDriving) {
      camera.setMode(driving ? "vehicle" : "onFoot");
      wasDriving = driving;
      if (driving) hud.showToast("За рулём");
    }

    const camTarget = vehicles.activeVehicle?.mesh ?? player.mesh;
    const camYaw = vehicles.activeVehicle?.yaw ?? player.rotationY;
    camera.update(camTarget, camYaw);

    dayNight.update(delta);
    dayNight.applyToScene(scene, world.lighting);
    if (world.usesAuthoredMap) {
      scene.fogMode = Scene.FOGMODE_NONE;
    }

    const night = dayNight.sample().isNight;
    if (night !== wasNight) {
      world.chunks.setNightLamps(night);
      wasNight = night;
    }

    world.chunks.update(player.mesh.position.x, player.mesh.position.z);
    physics.update(delta);

    handleMissionEvents(
      missions.update(delta, {
        origin: spawnOrigin,
        player,
        inventory,
        isDriving: driving,
        dialogueOpen: !!npc.dialogue?.open,
        openShopId: shops.activeShopId,
      }),
    );

    remotes.update(delta);
    const syncMesh = vehicles.activeVehicle?.mesh ?? player.mesh;
    const syncYaw = vehicles.activeVehicle?.yaw ?? player.rotationY;
    network.tickMove(delta, {
      x: syncMesh.position.x,
      y: syncMesh.position.y,
      z: syncMesh.position.z,
      yaw: syncYaw,
    });
    void audio;

    if (inp.save) {
      save.save(player.getState(), dayNight.hours, "manual", "Manual Save", saveExtras());
      hud.showToast("Игра сохранена");
    }

    autoSaveAcc += delta * 1000;
    if (autoSaveAcc >= DEFAULT_CONFIG.autoSaveIntervalMs) {
      autoSaveAcc = 0;
      save.autosave(player.getState(), dayNight.hours, saveExtras());
      hud.showToast("Автосохранение", 1400);
    }

    if (invOpen) hud.setInventoryOpen(true, inventory.list());
    if (missionLogOpen) hud.setMissionLogOpen(true, missions.getLogLines());
    hud.setMissionTracker(missions.getHudState());
    hud.setShopPanel(shops.getShopPanel());
    hud.setMoney(player.money);
    hud.setDriving(driving, vehicles.speedKmh);
    hud.setDialogue(driving || shops.panelOpen ? null : npc.dialogue);
    const footPrompt =
      shops.nearbyPrompt ?? npc.nearbyPrompt ?? vehicles.nearbyPrompt;
    hud.setPrompt(
      driving
        ? vehicles.nearbyPrompt
        : shops.panelOpen
          ? shops.nearbyPrompt
          : footPrompt,
    );
    const districtName = world.usesAuthoredMap
      ? "New York City"
      : world.chunks.getDistrictAt(
          player.mesh.position.x,
          player.mesh.position.z,
        ).name;
    hud.setWorldInfo(
      dayNight.formatClock(),
      districtName,
      world.usesAuthoredMap
        ? `glb (${world.map?.meshCount ?? 0} meshes)`
        : world.chunks.getChunkIdAt(
            player.mesh.position.x,
            player.mesh.position.z,
          ),
      world.usesAuthoredMap
        ? (world.map?.meshCount ?? 0)
        : world.chunks.getLoadedCount(),
    );

    fpsAcc += delta;
    fpsFrames += 1;
    if (fpsAcc >= 0.5) {
      hud.setFps(fpsFrames / fpsAcc);
      fpsAcc = 0;
      fpsFrames = 0;
    }
  });
}

boot().catch((err) => {
  console.error(err);
  document.body.innerHTML = `<pre style="color:#f88;padding:24px">Failed to start Street Empire:\n${String(err)}</pre>`;
});
