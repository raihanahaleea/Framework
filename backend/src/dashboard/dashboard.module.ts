// src/dashboard/dashboard.module.ts
import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { PrismaModule } from '../prisma/prisma.module';
import { PresensiModule } from '../presensi/presensi.module';

@Module({
  imports: [PrismaModule, PresensiModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
