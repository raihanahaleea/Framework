// src/blok/blok.controller.ts
import { Controller, Get, Post, Body, Param, Query, Patch, Delete, UseGuards } from '@nestjs/common';
import { BlokService } from './blok.service';
import { CreateBlokDto } from './dto/create-blok.dto';
import { UpdateBlokDto } from './dto/update-blok.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '@prisma/client';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('blok')
export class BlokController {
  constructor(private readonly blokService: BlokService) {}

  @Post()
  @Roles(Role.ADMIN, Role.PENGURUS)
  create(@Body() dto: CreateBlokDto) {
    return this.blokService.create(dto);
  }

  @Get()
  @Roles(Role.ADMIN, Role.PENGURUS, Role.PENGHUNI)
  findAll(@Query('lantaiId') lantaiId?: string) {
    return this.blokService.findAll(lantaiId);
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.PENGURUS, Role.PENGHUNI)
  findOne(@Param('id') id: string) {
    return this.blokService.findOne(id);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.PENGURUS)
  update(@Param('id') id: string, @Body() dto: UpdateBlokDto) {
    return this.blokService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.PENGURUS)
  remove(@Param('id') id: string) {
    return this.blokService.remove(id);
  }
}
