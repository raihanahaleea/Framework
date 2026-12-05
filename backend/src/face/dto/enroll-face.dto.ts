import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  ArrayMinSize,
  ArrayMaxSize,
} from 'class-validator';

export class EnrollFaceDto {
  @IsArray({ message: 'Data fitur wajah (descriptor) harus berupa array angka' })
  @ArrayMinSize(128, { message: 'Descriptor wajah harus memiliki tepat 128 dimensi' })
  @ArrayMaxSize(128, { message: 'Descriptor wajah harus memiliki tepat 128 dimensi' })
  @IsNumber({}, { each: true, message: 'Setiap elemen descriptor wajah harus berupa angka' })
  descriptor!: number[];

  @IsOptional()
  @IsNumber()
  qualityScore?: number;

  @IsOptional()
  @IsBoolean()
  livenessPassed?: boolean;

  @IsOptional()
  @IsString()
  livenessMethod?: string;
}
