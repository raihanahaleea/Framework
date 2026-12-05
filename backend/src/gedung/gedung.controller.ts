// src/gedung/gedung.controller.ts
import { Controller, Get, Post, Body, Param, Query, Patch, Delete, Req, UseGuards, ForbiddenException } from '@nestjs/common';
import { GedungService } from './gedung.service';
import { UsersService } from '../users/users.service';
import { CreateGedungDto } from './dto/create-gedung.dto';
import { UpdateGedungDto } from './dto/update-gedung.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '@prisma/client';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller(['gedung', 'buildings'])
export class GedungController {
  constructor(
    private readonly gedungService: GedungService,
    private readonly usersService: UsersService,
  ) {}

  @Post()
  @Roles(Role.ADMIN, Role.PENGURUS)
  create(@Body() dto: CreateGedungDto) {
    return this.gedungService.create(dto);
  }

  @Get()
  @Roles(Role.ADMIN, Role.PENGURUS, Role.PENGHUNI)
  async findAll(
    @Req() req: any,
    @Query('skip') skip?: string,
    @Query('take') take?: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    const options = {
      skip: skip ? Number(skip) : undefined,
      take: take ? Number(take) : undefined,
      includeInactive: includeInactive !== 'false',
    };
    // Fasil (PENGURUS) hanya boleh melihat gedung dalam penugasannya
    if (req.user?.role === 'PENGURUS') {
      const ids = await this.usersService.accessibleGedungIds(req.user.id, req.user.role);
      const all = await this.gedungService.findAll(options);
      return all.filter((g: any) => ids!.includes(g.id));
    }
    return this.gedungService.findAll(options);
  }

  @Get(':id/struktur')
  @Roles(Role.ADMIN, Role.PENGURUS)
  async findStructure(@Req() req: any, @Param('id') id: string) {
    await this.usersService.assertGedungAccess(req.user, id);
    return this.gedungService.findStructure(id);
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.PENGURUS, Role.PENGHUNI)
  async findOne(@Req() req: any, @Param('id') id: string) {
    if (req.user?.role === 'PENGURUS') {
      await this.usersService.assertGedungAccess(req.user, id);
    }
    return this.gedungService.findOne(id);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.PENGURUS)
  update(@Param('id') id: string, @Body() dto: UpdateGedungDto) {
    return this.gedungService.update(id, dto);
  }

  @Patch(':id/status')
  @Roles(Role.ADMIN, Role.PENGURUS)
  setStatus(@Param('id') id: string, @Body() body: { isActive: boolean }) {
    return this.gedungService.setStatus(id, Boolean(body?.isActive));
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  remove(@Param('id') id: string) {
    return this.gedungService.remove(id);
  }
}
