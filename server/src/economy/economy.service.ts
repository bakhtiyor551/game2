import { Injectable } from '@nestjs/common';

@Injectable()
export class EconomyService {
  private balances = new Map<number, number>();

  getBalance(characterId: number): number {
    return this.balances.get(characterId) ?? 500;
  }

  transfer(fromId: number, toId: number, amount: number): boolean {
    if (amount <= 0) return false;
    const from = this.getBalance(fromId);
    if (from < amount) return false;
    this.balances.set(fromId, from - amount);
    this.balances.set(toId, this.getBalance(toId) + amount);
    return true;
  }

  setBalance(characterId: number, amount: number): void {
    this.balances.set(characterId, amount);
  }
}
