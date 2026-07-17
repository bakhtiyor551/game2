import { Injectable } from '@nestjs/common';

@Injectable()
export class NpcService {
  listArchetypes() {
    return [
      { code: 'civilian', schedule: ['sleep', 'work', 'walk', 'shop'] },
      { code: 'shopkeeper', schedule: ['open', 'work', 'close', 'sleep'] },
      { code: 'police', schedule: ['patrol', 'checkpoint', 'pursuit'] },
    ];
  }
}
