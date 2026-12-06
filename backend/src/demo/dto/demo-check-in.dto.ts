import { IsIn, IsOptional, IsString } from 'class-validator';

export class DemoCheckInDto {
  @IsOptional()
  @IsIn(['SUBUH', 'MALAM'], { message: 'Jenis presensi harus SUBUH atau MALAM' })
  jenisPresensi?: 'SUBUH' | 'MALAM';

  @IsOptional()
  @IsString()
  keterangan?: string;

  @IsOptional()
  faceDescriptor?: string | number[];
}
