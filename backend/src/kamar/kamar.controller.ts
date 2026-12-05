// src/kamar/kamar.controller.ts
import { Controller, Get, Post, Body, Param, Query, Patch, Delete, Req, UseGuards } from '@nestjs/common';
import { KamarService } from './kamar.service';
import { UsersService } from '../users/users.service';
import { CreateKamarDto } from './dto/create-kamar.dto';
import { UpdateKamarDto } from './dto/update-kamar.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '@prisma/client';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller(['kamar', 'rooms'])
export class KamarController {
  constructor(
    private readonly kamarService: KamarService,
    private readonly usersService: UsersService,
  ) {}

  @Post()
  @Roles(Role.ADMIN, Role.PENGURUS)
  create(@Body() dto: CreateKamarDto) {
    return this.kamarService.create(dto);
  }

  @Get()
  @Roles(Role.ADMIN, Role.PENGURUS, Role.PENGHUNI)
  async findAll(
    @Req() req: any,
    @Query('gedungId') gedungId?: string,
    @Query('lantaiId') lantaiId?: string,
    @Query('blokId') blokId?: string,
    @Query('includeInactive') includeInactive?: string,
    // kompatibilitas field lama
    @Query('gedung_id') gedung_id?: string,
    @Query('lantai_id') lantai_id?: string,
  ) {
    // Fasil (PENGURUS) hanya boleh melihat kamar di gedung penugasannya
    let allowedGedungIds: string[] | undefined;
    if (req.user?.role === 'PENGURUS') {
      await this.usersService.assertGedungAccess(req.user, gedungId || gedung_id || null);
      allowedGedungIds = (await this.usersService.accessibleGedungIds(req.user.id, req.user.role)) || [];
    }
    return this.kamarService.findAll({
      gedungId: gedungId || gedung_id,
      lantaiId: lantaiId || lantai_id,
      blokId,
      includeInactive: includeInactive === 'true',
      allowedGedungIds,
    });
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.PENGURUS, Role.PENGHUNI)
  findOne(@Param('id') id: string) {
    return this.kamarService.findOne(id);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.PENGURUS)
  update(@Param('id') id: string, @Body() dto: UpdateKamarDto) {
    return this.kamarService.update(id, dto);
  }

  @Patch(':id/status')
  @Roles(Role.ADMIN, Role.PENGURUS)
  setStatus(@Param('id') id: string, @Body() body: { isActive: boolean }) {
    return this.kamarService.setStatus(id, Boolean(body?.isActive));
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.PENGURUS)
  remove(@Param('id') id: string) {
    return this.kamarService.remove(id);
  }

  // ---- Kompatibilitas endpoint lama (/kamar) ----
  @Post(':id/update')
  @Roles(Role.ADMIN, Role.PENGURUS)
  updateLegacy(@Param('id') id: string, @Body() dto: UpdateKamarDto) {
    return this.kamarService.update(id, dto);
  }

  @Post(':id/delete')
  @Roles(Role.ADMIN, Role.PENGURUS)
  removeLegacy(@Param('id') id: string) {
    return this.kamarService.remove(id);
  }
}
