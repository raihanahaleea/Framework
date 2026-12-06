// src/lantai/dto/create-lantai.dto.ts
import { IsString, IsNotEmpty, IsOptional, IsInt, Min } from 'class-validator';

export class CreateLantaiDto {
  @IsString()
  @IsNotEmpty()
  gedung_id: string;

  @IsInt()
  @Min(1)
  nomor: number;

  @IsOptional()
  @IsString()
  nama?: string;
}
