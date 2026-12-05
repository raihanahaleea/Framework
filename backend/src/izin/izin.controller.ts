// src/izin/izin.controller.ts
import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFiles,
  BadRequestException,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { extname, join } from 'path';
import * as fs from 'fs';
import { IzinService } from './izin.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '@prisma/client';

const IZIN_UPLOAD_DIR = join(process.cwd(), 'uploads', 'izin');
const IZIN_FILE_FILTER = (_: any, file: Express.Multer.File, cb: any) => {
  if (!file.mimetype.match(/image\/(jpeg|png|webp|jpg)|application\/pdf/)) {
    return cb(new BadRequestException('Lampiran hanya boleh berupa gambar (JPG/PNG/WEBP) atau PDF'), false);
  }
  cb(null, true);
};

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller(['leave-requests', 'izin'])
export class IzinController {
  constructor(private readonly izinService: IzinService) {}

  /** Penghuni mengajukan izin (multipart, opsional lampiran). */
  @Post()
  @Roles(Role.PENGHUNI)
  @UseInterceptors(
    FilesInterceptor('files', 3, {
      storage: diskStorage({
        destination: (_, __, cb) => {
          if (!fs.existsSync(IZIN_UPLOAD_DIR)) fs.mkdirSync(IZIN_UPLOAD_DIR, { recursive: true });
          cb(null, IZIN_UPLOAD_DIR);
        },
        filename: (_, file, cb) => {
          cb(null, `${Date.now()}-${uuidv4()}${extname(file.originalname || '.jpg')}`);
        },
      }),
      fileFilter: IZIN_FILE_FILTER,
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async create(
    @UploadedFiles() files: Express.Multer.File[],
    @Body() body: any,
    @Req() req: any,
  ) {
    const userId = req.user?.id;
    const result = await this.izinService.create(userId, body, files || []);
    return { message: 'Pengajuan izin berhasil dikirim', data: result };
  }

  /** Riwayat izin milik sendiri (penghuni). */
  @Get('me')
  @Roles(Role.PENGHUNI)
  findMine(@Req() req: any, @Query() query: any) {
    return this.izinService.findMine(req.user.id, query);
  }

  /** Daftar semua pengajuan — ADMIN semua, FASIL hanya gedung penugasannya. */
  @Get()
  @Roles(Role.ADMIN, Role.PENGURUS)
  findAll(@Query() query: any, @Req() req: any) {
    return this.izinService.findAll(query, req.user);
  }

  @Get(':id')
  @Roles(Role.ADMIN, Role.PENGURUS, Role.PENGHUNI)
  findOne(@Param('id') id: string, @Req() req: any) {
    return this.izinService.findOne(id, req.user);
  }

  /** Keputusan fasil: setujui atau tolak. Admin hanya dapat melihat (view-only). */
  @Patch(':id/status')
  @Roles(Role.PENGURUS)
  updateStatus(
    @Param('id') id: string,
    @Body() body: { status?: string; catatanFasil?: string; catatan_fasil?: string },
    @Req() req: any,
  ) {
    return this.izinService.updateStatus(
      id,
      body?.status || '',
      body?.catatanFasil ?? body?.catatan_fasil,
      req.user,
    );
  }
}
