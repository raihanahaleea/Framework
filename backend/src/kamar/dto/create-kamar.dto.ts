// src/kamar/dto/create-kamar.dto.ts
import { IsString, IsNotEmpty, IsOptional, IsInt, Min, IsBoolean } from 'class-validator';

export class CreateKamarDto {
  /** Nomor kamar unik, misal "A-L1-A01". Frontend mengirim sebagai `nama`/`no_kamar`. */
  @IsOptional()
  @IsString()
  no_kamar?: string;

  @IsOptional()
  @IsString()
  nama?: string;

  @IsOptional()
  @IsString()
  gedung_id?: string;

  @IsOptional()
  @IsString()
  gedungId?: string;

  @IsOptional()
  @IsString()
  lantai_id?: string;

  @IsOptional()
  @IsString()
  lantaiId?: string;

  @IsOptional()
  @IsString()
  blok_id?: string;

  @IsOptional()
  @IsString()
  blokId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  kapasitas?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
