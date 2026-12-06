// src/lantai/lantai.module.ts
import { Module } from '@nestjs/common';
import { LantaiService } from './lantai.service';
import { LantaiController } from './lantai.controller';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  providers: [LantaiService],
  controllers: [LantaiController],
  exports: [LantaiService],
})
export class LantaiModule {}
