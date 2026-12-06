// src/users/users.controller.ts
import { Controller, Get, Post, Body, Param, Query, Patch, Req, UseGuards, UseInterceptors, UploadedFile, BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { extname, join } from 'path';
import * as fs from 'fs';
import { UsersService, AdminUserPayload } from './users.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '@prisma/client';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles(Role.ADMIN, Role.PENGURUS)
  list(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Req() req?: any,
  ) {
    return this.usersService.list({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      search,
      role,
    }, req?.user);
  }

  // ADMIN boleh membuat semua role. PENGURUS (fasil) hanya boleh menambah
  // akun PENGHUNI yang ditempatkan di gedung penugasannya (dicek di service).
  @Post()
  @Roles(Role.ADMIN, Role.PENGURUS)
  adminCreate(@Req() req: any, @Body() payload: AdminUserPayload) {
    return this.usersService.adminCreate(payload, req.user);
  }

  /** Daftar fasilitator per gedung — untuk halaman penghuni & admin. */
  @Get('fasil')
  @Roles(Role.ADMIN, Role.PENGURUS, Role.PENGHUNI)
  listFasil(@Query('gedungId') gedungId: string | undefined, @Req() req: any) {
    return this.usersService.listFasilByGedung(gedungId, req.user);
  }

  /** Update profil sendiri (semua role) — saat ini nomor HP. */
  @Patch('me')
  @Roles(Role.ADMIN, Role.PENGURUS, Role.PENGHUNI)
  updateMe(@Req() req: any, @Body() body: { noHp?: string; no_hp?: string }) {
    return this.usersService.updateOwnProfile(req.user.id, body || {});
  }

  /** Upload foto profil sendiri (semua role). */
  @Post('me/foto')
  @Roles(Role.ADMIN, Role.PENGURUS, Role.PENGHUNI)
  @UseInterceptors(
    FileInterceptor('foto', {
      storage: diskStorage({
        destination: (_, __, cb) => {
          const dir = join(process.cwd(), 'uploads', 'profiles');
          if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
          cb(null, dir);
        },
        filename: (_, file, cb) => {
          cb(null, `${Date.now()}-${uuidv4()}${extname(file.originalname || '.jpg')}`);
        },
      }),
      fileFilter: (_, file, cb) => {
        if (!file.mimetype.match(/image\/(jpeg|png|webp|jpg)/)) {
          return cb(new BadRequestException('Foto profil hanya boleh berupa gambar (JPEG/PNG/WEBP)'), false);
        }
        cb(null, true);
      },
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async uploadMyFoto(@UploadedFile() file: Express.Multer.File, @Req() req: any) {
    if (!file) throw new BadRequestException('File foto wajib diunggah');
    return this.usersService.updateOwnFoto(req.user.id, file.filename);
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.PENGURUS)
  async getOne(@Param('id') id: string, @Req() req: any) {
    return this.usersService.findOneScoped(id, req.user);
  }

  // Hanya ADMIN yang boleh mengubah data akun (termasuk role & penempatan).
  @Patch(':id')
  @Roles(Role.ADMIN)
  adminUpdate(@Param('id') id: string, @Body() payload: AdminUserPayload) {
    return this.usersService.adminUpdate(id, payload);
  }

  // Hanya ADMIN yang boleh mengaktifkan/menonaktifkan akun.
  @Patch(':id/status')
  @Roles(Role.ADMIN)
  setStatus(@Param('id') id: string, @Body() body: { isActive: boolean }) {
    return this.usersService.setStatus(id, Boolean(body?.isActive));
  }
}
