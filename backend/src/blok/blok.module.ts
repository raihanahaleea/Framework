// src/blok/blok.module.ts
import { Module } from '@nestjs/common';
import { BlokService } from './blok.service';
import { BlokController } from './blok.controller';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  providers: [BlokService],
  controllers: [BlokController],
  exports: [BlokService],
})
export class BlokModule {}
