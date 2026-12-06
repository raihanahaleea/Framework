// src/blok/dto/create-blok.dto.ts
import { IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class CreateBlokDto {
  @IsString()
  @IsNotEmpty()
  lantai_id: string;

  @IsString()
  @IsNotEmpty()
  kode: string;

  @IsOptional()
  @IsString()
  nama?: string;
}
