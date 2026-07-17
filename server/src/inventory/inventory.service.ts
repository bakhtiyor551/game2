import { Injectable } from '@nestjs/common';

export type InventoryItem = { code: string; quantity: number };

@Injectable()
export class InventoryService {
  private bags = new Map<number, InventoryItem[]>();

  list(characterId: number): InventoryItem[] {
    return this.bags.get(characterId) ?? [];
  }

  add(characterId: number, code: string, quantity = 1): InventoryItem[] {
    const bag = [...this.list(characterId)];
    const existing = bag.find((i) => i.code === code);
    if (existing) existing.quantity += quantity;
    else bag.push({ code, quantity });
    this.bags.set(characterId, bag);
    return bag;
  }
}
