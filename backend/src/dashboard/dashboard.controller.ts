// src/dashboard/dashboard.controller.ts
import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '@prisma/client';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  /** Statistik keseluruhan — khusus ADMIN. */
  @Get('admin')
  @Roles(Role.ADMIN)
  admin(@Req() _req: any) {
    return this.dashboardService.adminDashboard();
  }

  /** Statistik wilayah binaan — PENGURUS dibatasi cakupan gedungnya, ADMIN melihat semua. */
  @Get('facilitator')
  @Roles(Role.ADMIN, Role.PENGURUS)
  facilitator(@Req() req: any) {
    return this.dashboardService.facilitatorDashboard(req.user);
  }

  /** Statistik pribadi — khusus PENGHUNI, hanya data miliknya sendiri. */
  @Get('resident')
  @Roles(Role.PENGHUNI)
  resident(@Req() req: any) {
    return this.dashboardService.residentDashboard(req.user.id || req.user.sub);
  }
}
