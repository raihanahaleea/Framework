// src/app.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { GedungModule } from './gedung/gedung.module';
import { KamarModule } from './kamar/kamar.module';
import { PresensiModule } from './presensi/presensi.module';
import { DemoModule } from './demo/demo.module';
import { FaceModule } from './face/face.module';
import { LantaiModule } from './lantai/lantai.module';
import { BlokModule } from './blok/blok.module';
import { IzinModule } from './izin/izin.module';
import { DashboardModule } from './dashboard/dashboard.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        join(process.cwd(), '.env'),
        join(process.cwd(), 'backend', '.env'),
        join(__dirname, '..', '.env'),
        join(__dirname, '..', '..', '.env'),
      ],
    }),
    ServeStaticModule.forRoot(
      {
        rootPath: join(__dirname, '..', 'uploads'),
        serveRoot: '/uploads',
      },
      {
        rootPath: join(__dirname, '..', '..', 'frontend'),
        serveRoot: '/',
      },
    ),
    PrismaModule,
    AuthModule,
    UsersModule,
    GedungModule,
    KamarModule,
    PresensiModule,
    DemoModule,
    FaceModule,
    LantaiModule,
    BlokModule,
    IzinModule,
    DashboardModule,
  ],
})
export class AppModule {}

