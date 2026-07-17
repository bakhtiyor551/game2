import {
  MeshBuilder,
  StandardMaterial,
  Color3,
  Vector3,
} from "@babylonjs/core";
import type { Scene, Mesh } from "@babylonjs/core";
import { ITEM_CATALOG } from "./Inventory";
import type { Inventory } from "./Inventory";
import type { PlayerController } from "../Player/PlayerController";
import type { InputState } from "../Player/Input";
import type { VehicleKind } from "../Vehicles/Vehicle";

export type ShopOffer =
  | { type: "item"; code: string; price: number }
  | { type: "vehicle"; kind: VehicleKind; price: number; label: string }
  | { type: "property"; id: string; price: number; label: string; grantsKey?: string };

export type ShopSpot = {
  id: string;
  name: string;
  kind: "store" | "dealership" | "realty";
  position: Vector3;
  offers: ShopOffer[];
  marker: Mesh;
};

export type EconomyEvent =
  | { type: "toast"; message: string }
  | { type: "bought_vehicle"; kind: VehicleKind }
  | { type: "bought_property"; id: string };

/**
 * Stage 5 — shops, dealership, realty markers + purchases.
 */
export class ShopSystem {
  private spots: ShopSpot[] = [];
  private ownedProperty = new Set<string>();
  private openShop: ShopSpot | null = null;
  private offerIndex = 0;
  private interactLock = false;
  nearbyPrompt: string | null = null;
  panelOpen = false;

  constructor(scene: Scene, origin: Vector3) {
    const storeMat = markerMat(scene, "shopStore", new Color3(0.2, 0.75, 0.45));
    const carMat = markerMat(scene, "shopCar", new Color3(0.25, 0.45, 0.95));
    const homeMat = markerMat(scene, "shopHome", new Color3(0.9, 0.55, 0.2));

    this.spots.push(
      makeSpot(scene, {
        id: "corner_mart",
        name: "Corner Mart",
        kind: "store",
        position: origin.add(new Vector3(-8, 0.05, 6)),
        offers: [
          { type: "item", code: "coffee", price: ITEM_CATALOG.coffee!.price },
          { type: "item", code: "snack", price: ITEM_CATALOG.snack!.price },
          { type: "item", code: "cap", price: ITEM_CATALOG.cap!.price },
          { type: "item", code: "phone", price: ITEM_CATALOG.phone!.price },
        ],
        mat: storeMat,
      }),
      makeSpot(scene, {
        id: "outfitters",
        name: "Street Outfitters",
        kind: "store",
        position: origin.add(new Vector3(10, 0.05, 8)),
        offers: [
          { type: "item", code: "jacket", price: ITEM_CATALOG.jacket!.price },
          { type: "item", code: "cap", price: ITEM_CATALOG.cap!.price },
        ],
        mat: storeMat,
      }),
      makeSpot(scene, {
        id: "city_motors",
        name: "City Motors",
        kind: "dealership",
        position: origin.add(new Vector3(16, 0.05, -10)),
        offers: [
          { type: "vehicle", kind: "sedan", price: 4500, label: "Ford Mustang 1965" },
          { type: "vehicle", kind: "bike", price: 2200, label: "Мотоцикл" },
          { type: "vehicle", kind: "truck", price: 9000, label: "Грузовик" },
        ],
        mat: carMat,
      }),
      makeSpot(scene, {
        id: "realty",
        name: "Empire Realty",
        kind: "realty",
        position: origin.add(new Vector3(-14, 0.05, -8)),
        offers: [
          {
            type: "property",
            id: "apt_01",
            price: 12000,
            label: "Квартира A-12",
            grantsKey: "apartment_key",
          },
          {
            type: "property",
            id: "garage_01",
            price: 6000,
            label: "Гараж G-3",
            grantsKey: "garage_key",
          },
        ],
        mat: homeMat,
      }),
    );
  }

  getOwnedProperties(): string[] {
    return [...this.ownedProperty];
  }

  get activeShopId(): string | null {
    return this.panelOpen && this.openShop ? this.openShop.id : null;
  }

  loadOwned(ids: string[]): void {
    this.ownedProperty = new Set(ids);
  }

  update(
    player: PlayerController,
    inventory: Inventory,
    input: InputState,
  ): EconomyEvent[] {
    const events: EconomyEvent[] = [];
    this.nearbyPrompt = null;

    if (this.panelOpen && this.openShop) {
      this.nearbyPrompt = "E купить · ↑/↓ выбор · F закрыть";
      const offers = this.visibleOffers();
      if (offers.length === 0) {
        this.close();
        return events;
      }
      this.offerIndex = Math.max(0, Math.min(this.offerIndex, offers.length - 1));

      if (input.forward && !this.interactLock) {
        this.interactLock = true;
        this.offerIndex = (this.offerIndex - 1 + offers.length) % offers.length;
      } else if (input.back && !this.interactLock) {
        this.interactLock = true;
        this.offerIndex = (this.offerIndex + 1) % offers.length;
      } else if (input.talk && !this.interactLock) {
        this.interactLock = true;
        const ev = this.tryBuy(player, inventory, offers[this.offerIndex]!);
        if (ev) events.push(ev);
      } else if (input.interact && !this.interactLock) {
        this.interactLock = true;
        this.close();
      }
      if (!input.forward && !input.back && !input.talk && !input.interact) {
        this.interactLock = false;
      }
      return events;
    }

    let nearest: ShopSpot | null = null;
    let best = 4.5;
    for (const s of this.spots) {
      const d = Vector3.Distance(s.position, player.mesh.position);
      if (d < best) {
        best = d;
        nearest = s;
      }
    }

    if (nearest) {
      this.nearbyPrompt = `E — ${nearest.name}`;
      if (input.talk && !this.interactLock) {
        this.interactLock = true;
        this.openShop = nearest;
        this.panelOpen = true;
        this.offerIndex = 0;
        events.push({ type: "toast", message: nearest.name });
      }
    }
    if (!input.talk) this.interactLock = false;
    return events;
  }

  getShopPanel(): {
    title: string;
    lines: string[];
    selected: number;
  } | null {
    if (!this.panelOpen || !this.openShop) return null;
    const offers = this.visibleOffers();
    return {
      title: this.openShop.name,
      selected: this.offerIndex,
      lines: offers.map((o, i) => {
        const mark = i === this.offerIndex ? "› " : "  ";
        if (o.type === "item") {
          const def = ITEM_CATALOG[o.code]!;
          return `${mark}${def.name} — $${o.price}`;
        }
        if (o.type === "vehicle") return `${mark}${o.label} — $${o.price}`;
        const owned = this.ownedProperty.has(o.id) ? " (куплено)" : "";
        return `${mark}${o.label} — $${o.price}${owned}`;
      }),
    };
  }

  private visibleOffers(): ShopOffer[] {
    if (!this.openShop) return [];
    return this.openShop.offers.filter((o) => {
      if (o.type === "property" && this.ownedProperty.has(o.id)) return false;
      return true;
    });
  }

  private tryBuy(
    player: PlayerController,
    inventory: Inventory,
    offer: ShopOffer,
  ): EconomyEvent | null {
    if (player.money < offer.price) {
      return { type: "toast", message: "Не хватает денег" };
    }

    if (offer.type === "item") {
      player.money -= offer.price;
      inventory.add(offer.code, 1);
      const name = ITEM_CATALOG[offer.code]?.name ?? offer.code;
      return { type: "toast", message: `Куплено: ${name}` };
    }

    if (offer.type === "vehicle") {
      player.money -= offer.price;
      return { type: "bought_vehicle", kind: offer.kind };
    }

    player.money -= offer.price;
    this.ownedProperty.add(offer.id);
    if (offer.grantsKey) inventory.add(offer.grantsKey, 1);
    return { type: "bought_property", id: offer.id };
  }

  private close(): void {
    this.panelOpen = false;
    this.openShop = null;
  }

  dispose(): void {
    for (const s of this.spots) s.marker.dispose();
    this.spots.length = 0;
  }
}

function markerMat(scene: Scene, name: string, color: Color3): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = color;
  m.emissiveColor = color.scale(0.35);
  m.freeze();
  return m;
}

function makeSpot(
  scene: Scene,
  cfg: {
    id: string;
    name: string;
    kind: ShopSpot["kind"];
    position: Vector3;
    offers: ShopOffer[];
    mat: StandardMaterial;
  },
): ShopSpot {
  const marker = MeshBuilder.CreateCylinder(
    `shop_${cfg.id}`,
    { height: 0.15, diameter: 2.2, tessellation: 12 },
    scene,
  );
  marker.position = cfg.position.clone();
  marker.position.y = 0.08;
  marker.material = cfg.mat;
  marker.isPickable = false;
  marker.checkCollisions = false;

  const pole = MeshBuilder.CreateBox(
    `shopPole_${cfg.id}`,
    { width: 0.12, height: 2.2, depth: 0.12 },
    scene,
  );
  pole.position = cfg.position.add(new Vector3(0, 1.1, 0));
  pole.material = cfg.mat;
  pole.isPickable = false;
  pole.parent = marker;

  return {
    id: cfg.id,
    name: cfg.name,
    kind: cfg.kind,
    position: cfg.position.clone(),
    offers: cfg.offers,
    marker,
  };
}
