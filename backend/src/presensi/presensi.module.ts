// src/presensi/presensi.module.ts
import { Module } from '@nestjs/common';
import { PresensiService } from './presensi.service';
import { PresensiController } from './presensi.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { ConfigModule } from '@nestjs/config';
import { FaceModule } from '../face/face.module';

@Module({
  imports: [PrismaModule, ConfigModule, FaceModule],
  providers: [PresensiService],
  controllers: [PresensiController],
  exports: [PresensiService],
})
export class PresensiModule {}

