import { Module } from '@nestjs/common';
import { DemoController } from './demo.controller';
import { DemoService } from './demo.service';
import { PrismaModule } from '../prisma/prisma.module';
import { PresensiModule } from '../presensi/presensi.module';
import { FaceModule } from '../face/face.module';

@Module({
  imports: [PrismaModule, PresensiModule, FaceModule],
  controllers: [DemoController],
  providers: [DemoService],
  exports: [DemoService],
})
export class DemoModule {}
