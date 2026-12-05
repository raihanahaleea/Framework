// src/gedung/dto/create-gedung.dto.ts
import { IsString, IsNotEmpty, IsOptional, IsInt, IsNumber, Min, Max, IsBoolean, IsIn } from 'class-validator';
import { Role } from '@prisma/client';

export class CreateGedungDto {
  @IsString()
  @IsNotEmpty()
  nama: string;

  @IsOptional()
  @IsString()
  kode?: string;

  @IsOptional()
  @IsIn(['PUTRA', 'PUTRI'])
  kategori?: string;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(2000)
  radiusPresensi?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  // optional pengurus (user id) – must be a valid User id (UUID)
  @IsOptional()
  @IsString()
  id_user?: string;
}
