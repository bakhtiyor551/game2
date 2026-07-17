export type ItemCategory =
  | "consumable"
  | "clothing"
  | "key"
  | "document"
  | "misc";

export type ItemDef = {
  code: string;
  name: string;
  category: ItemCategory;
  price: number;
  stackable: boolean;
  description: string;
};

export const ITEM_CATALOG: Record<string, ItemDef> = {
  coffee: {
    code: "coffee",
    name: "Кофе",
    category: "consumable",
    price: 25,
    stackable: true,
    description: "Горячий стакан. +немного бодрости (пока косметика).",
  },
  snack: {
    code: "snack",
    name: "Снэк",
    category: "consumable",
    price: 15,
    stackable: true,
    description: "Перекус на бегу.",
  },
  cap: {
    code: "cap",
    name: "Кепка",
    category: "clothing",
    price: 80,
    stackable: false,
    description: "Городской стиль.",
  },
  jacket: {
    code: "jacket",
    name: "Куртка",
    category: "clothing",
    price: 220,
    stackable: false,
    description: "Плотная куртка.",
  },
  apartment_key: {
    code: "apartment_key",
    name: "Ключ от квартиры",
    category: "key",
    price: 0,
    stackable: false,
    description: "Ключ от купленной квартиры.",
  },
  garage_key: {
    code: "garage_key",
    name: "Ключ от гаража",
    category: "key",
    price: 0,
    stackable: false,
    description: "Доступ к личному гаражу.",
  },
  id_card: {
    code: "id_card",
    name: "Документы",
    category: "document",
    price: 0,
    stackable: false,
    description: "Личные документы.",
  },
  phone: {
    code: "phone",
    name: "Телефон",
    category: "misc",
    price: 350,
    stackable: false,
    description: "Смартфон. Карта и миссии — позже.",
  },
};

export type InventoryStack = {
  code: string;
  qty: number;
};

export class Inventory {
  private stacks: InventoryStack[] = [];

  constructor(initial?: InventoryStack[]) {
    this.stacks = initial ? initial.map((s) => ({ ...s })) : [];
    if (!this.has("id_card")) this.add("id_card", 1);
  }

  list(): InventoryStack[] {
    return this.stacks.map((s) => ({ ...s }));
  }

  has(code: string, qty = 1): boolean {
    const s = this.stacks.find((x) => x.code === code);
    return !!s && s.qty >= qty;
  }

  count(code: string): number {
    return this.stacks.find((x) => x.code === code)?.qty ?? 0;
  }

  add(code: string, qty = 1): boolean {
    const def = ITEM_CATALOG[code];
    if (!def || qty <= 0) return false;
    if (def.stackable) {
      const existing = this.stacks.find((s) => s.code === code);
      if (existing) existing.qty += qty;
      else this.stacks.push({ code, qty });
    } else {
      for (let i = 0; i < qty; i++) {
        if (!this.stacks.some((s) => s.code === code)) {
          this.stacks.push({ code, qty: 1 });
        }
      }
    }
    return true;
  }

  remove(code: string, qty = 1): boolean {
    const idx = this.stacks.findIndex((s) => s.code === code);
    if (idx < 0) return false;
    const s = this.stacks[idx]!;
    if (s.qty < qty) return false;
    s.qty -= qty;
    if (s.qty <= 0) this.stacks.splice(idx, 1);
    return true;
  }

  toJSON(): InventoryStack[] {
    return this.list();
  }

  static fromJSON(data: InventoryStack[] | undefined): Inventory {
    return new Inventory(data);
  }
}
