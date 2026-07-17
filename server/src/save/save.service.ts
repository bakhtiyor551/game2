import { Injectable } from '@nestjs/common';

export type CloudSavePayload = {
  characterId: number;
  slotName: string;
  payload: unknown;
  updatedAt: string;
};

@Injectable()
export class SaveService {
  private slots = new Map<string, CloudSavePayload>();

  private key(characterId: number, slotName: string): string {
    return `${characterId}:${slotName}`;
  }

  put(characterId: number, slotName: string, payload: unknown): CloudSavePayload {
    const entry: CloudSavePayload = {
      characterId,
      slotName,
      payload,
      updatedAt: new Date().toISOString(),
    };
    this.slots.set(this.key(characterId, slotName), entry);
    return entry;
  }

  get(characterId: number, slotName = 'cloud'): CloudSavePayload | null {
    return this.slots.get(this.key(characterId, slotName)) ?? null;
  }
}
