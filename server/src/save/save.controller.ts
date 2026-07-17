import { Body, Controller, Get, Param, ParseIntPipe, Put } from '@nestjs/common';
import { SaveService } from './save.service';

@Controller('save')
export class SaveController {
  constructor(private readonly saves: SaveService) {}

  @Put(':characterId')
  put(
    @Param('characterId', ParseIntPipe) characterId: number,
    @Body() body: { slotName?: string; payload: unknown },
  ) {
    return this.saves.put(characterId, body.slotName ?? 'cloud', body.payload);
  }

  @Get(':characterId')
  get(
    @Param('characterId', ParseIntPipe) characterId: number,
  ) {
    return this.saves.get(characterId) ?? { empty: true };
  }
}
