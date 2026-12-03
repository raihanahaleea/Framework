import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { Transform } from 'class-transformer';

export const COORDINATE_SCENARIOS = [
  'INSIDE_RADIUS',
  'ON_BOUNDARY',
  'OUTSIDE_RADIUS',
  'FAR_AWAY',
  'CUSTOM',
] as const;

export type CoordinateScenario = (typeof COORDINATE_SCENARIOS)[number];

export class ActivateDemoDto {
  @IsOptional()
  @IsIn(['SUBUH', 'MALAM'], { message: 'Jenis presensi harus SUBUH atau MALAM' })
  jenisPresensi?: 'SUBUH' | 'MALAM';

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: 'Format waktu simulasi harus HH:mm WIB (contoh: 05:15 atau 21:30)',
  })
  simulatedTime?: string;

  @IsOptional()
  @IsIn(COORDINATE_SCENARIOS, { message: 'Skenario koordinat tidak valid' })
  coordinateScenario?: CoordinateScenario;

  @IsOptional()
  @Transform(({ value }) => (value !== undefined && value !== null && value !== '' ? Number(value) : undefined))
  @IsNumber()
  @Min(-90)
  @Max(90)
  simulatedLat?: number;

  @IsOptional()
  @Transform(({ value }) => (value !== undefined && value !== null && value !== '' ? Number(value) : undefined))
  @IsNumber()
  @Min(-180)
  @Max(180)
  simulatedLong?: number;

  @IsOptional()
  @Transform(({ value }) => (value !== undefined && value !== null && value !== '' ? Number(value) : undefined))
  @IsInt()
  @Min(1, { message: 'Durasi minimal 1 menit' })
  @Max(480, { message: 'Durasi maksimal 480 menit (8 jam)' })
  durationMinutes?: number;

  @IsOptional()
  @IsBoolean()
  allowPenghuni?: boolean;

  @IsOptional()
  @IsBoolean()
  allowFasil?: boolean;

  @IsOptional()
  @IsString()
  notes?: string;
}
