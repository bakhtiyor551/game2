import { Controller, Get } from '@nestjs/common';

@Controller('admin')
export class AdminController {
  @Get('health')
  health() {
    return {
      status: 'ok',
      service: 'street-empire-server',
      stage: 7,
      modules: [
        'auth',
        'economy',
        'inventory',
        'missions',
        'vehicles',
        'npc',
        'save',
        'gateway',
        'admin',
      ],
    };
  }
}
