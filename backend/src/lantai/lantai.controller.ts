// src/lantai/lantai.controller.ts
import { Controller, Get, Post, Body, Param, Query, Patch, Delete, UseGuards } from '@nestjs/common';
import { LantaiService } from './lantai.service';
import { CreateLantaiDto } from './dto/create-lantai.dto';
import { UpdateLantaiDto } from './dto/update-lantai.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '@prisma/client';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('lantai')
export class LantaiController {
  constructor(private readonly lantaiService: LantaiService) {}

  @Post()
  @Roles(Role.ADMIN, Role.PENGURUS)
  create(@Body() dto: CreateLantaiDto) {
    return this.lantaiService.create(dto);
  }

  @Get()
  @Roles(Role.ADMIN, Role.PENGURUS, Role.PENGHUNI)
  findAll(@Query('gedungId') gedungId?: string) {
    return this.lantaiService.findAll(gedungId);
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.PENGURUS, Role.PENGHUNI)
  findOne(@Param('id') id: string) {
    return this.lantaiService.findOne(id);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.PENGURUS)
  update(@Param('id') id: string, @Body() dto: UpdateLantaiDto) {
    return this.lantaiService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.PENGURUS)
  remove(@Param('id') id: string) {
    return this.lantaiService.remove(id);
  }
}
