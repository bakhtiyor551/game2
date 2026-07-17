import { Controller, Get, Param, ParseIntPipe, Post, Body } from '@nestjs/common';
import { InventoryService } from './inventory.service';

@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get(':characterId')
  list(@Param('characterId', ParseIntPipe) characterId: number) {
    return this.inventory.list(characterId);
  }

  @Post(':characterId/add')
  add(
    @Param('characterId', ParseIntPipe) characterId: number,
    @Body() body: { code: string; quantity?: number },
  ) {
    return this.inventory.add(characterId, body.code, body.quantity ?? 1);
  }
}
