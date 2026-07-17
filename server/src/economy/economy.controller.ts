import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { EconomyService } from './economy.service';

@Controller('economy')
export class EconomyController {
  constructor(private readonly economy: EconomyService) {}

  @Get('balance/:characterId')
  balance(@Param('characterId', ParseIntPipe) characterId: number) {
    return { characterId, balance: this.economy.getBalance(characterId) };
  }
}
