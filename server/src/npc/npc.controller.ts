import { Controller, Get } from '@nestjs/common';
import { NpcService } from './npc.service';

@Controller('npc')
export class NpcController {
  constructor(private readonly npc: NpcService) {}

  @Get('archetypes')
  archetypes() {
    return this.npc.listArchetypes();
  }
}
