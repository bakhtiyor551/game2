import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { EconomyModule } from './economy/economy.module';
import { InventoryModule } from './inventory/inventory.module';
import { MissionsModule } from './missions/missions.module';
import { VehiclesModule } from './vehicles/vehicles.module';
import { NpcModule } from './npc/npc.module';
import { SaveModule } from './save/save.module';
import { AdminModule } from './admin/admin.module';
import { GatewayModule } from './gateway/gateway.module';

@Module({
  imports: [
    AuthModule,
    EconomyModule,
    InventoryModule,
    MissionsModule,
    VehiclesModule,
    NpcModule,
    SaveModule,
    AdminModule,
    GatewayModule,
  ],
})
export class AppModule {}
