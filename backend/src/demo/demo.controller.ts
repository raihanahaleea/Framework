import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { extname, join } from 'path';
import * as fs from 'fs';
import { DemoService } from './demo.service';
import { ActivateDemoDto } from './dto/activate-demo.dto';
import { UpdateDemoConfigDto } from './dto/update-demo-config.dto';
import { DemoCheckInDto } from './dto/demo-check-in.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '@prisma/client';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('demo')
export class DemoController {
  constructor(private readonly demoService: DemoService) {}

  @Get('status')
  @Roles(Role.ADMIN, Role.PENGURUS, Role.PENGHUNI)
  getStatus(@Req() req: any) {
    const userId = req.user?.id || req.user?.sub;
    const userRole = req.user?.role;
    return this.demoService.getStatus(userId, userRole);
  }

  @Post('activate')
  @Roles(Role.ADMIN)
  activate(@Req() req: any, @Body() dto: ActivateDemoDto) {
    const adminId = req.user?.id || req.user?.sub;
    return this.demoService.activate(adminId, dto, req.ip);
  }

  @Patch('config')
  @Roles(Role.ADMIN)
  updateConfig(@Req() req: any, @Body() dto: UpdateDemoConfigDto) {
    const adminId = req.user?.id || req.user?.sub;
    return this.demoService.updateConfig(adminId, dto, req.ip);
  }

  @Post('deactivate')
  @Roles(Role.ADMIN)
  deactivate(@Req() req: any) {
    const adminId = req.user?.id || req.user?.sub;
    return this.demoService.deactivate(adminId, req.ip);
  }

  @Get('monitoring')
  @Roles(Role.ADMIN)
  getMonitoring(@Query() query: any) {
    return this.demoService.getMonitoring(query);
  }

  @Get('my-history')
  @Roles(Role.PENGHUNI, Role.PENGURUS, Role.ADMIN)
  getMyHistory(@Req() req: any, @Query() query: any) {
    const userId = req.user?.id || req.user?.sub;
    return this.demoService.getMyHistory(userId, query);
  }

  @Post('check-in')
  @Roles(Role.PENGHUNI, Role.PENGURUS, Role.ADMIN)
  @UseInterceptors(
    FileInterceptor('foto_wajah', {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          const uploadPath = 'uploads/presensi/demo';
          const fullPath = join(process.cwd(), uploadPath);
          if (!fs.existsSync(fullPath)) {
            fs.mkdirSync(fullPath, { recursive: true });
          }
          cb(null, fullPath);
        },
        filename: (_, file, cb) => {
          const unique = `demo-${Date.now()}-${uuidv4()}${extname(file.originalname || '.jpg')}`;
          cb(null, unique);
        },
      }),
      fileFilter: (_, file, cb) => {
        if (!file.mimetype.match(/image\/(jpeg|png|webp|jpg)/)) {
          return cb(
            new BadRequestException('Hanya file foto gambar (JPEG/PNG/WEBP) yang diperbolehkan'),
            false,
          );
        }
        cb(null, true);
      },
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async demoCheckIn(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: DemoCheckInDto,
    @Req() req: any,
  ) {
    const userId = req.user?.id || req.user?.sub;
    const userRole = req.user?.role;
    const fotoPath = file ? `/uploads/presensi/demo/${file.filename}` : null;

    const result = await this.demoService.demoCheckIn(
      userId,
      userRole,
      dto,
      fotoPath,
      req.ip,
    );

    return {
      message: `[DEMO] Simulasi presensi ${result.jenisPresensi} berhasil diverifikasi!`,
      presensi: result,
      data: result,
    };
  }
}
