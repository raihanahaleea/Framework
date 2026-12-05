// src/auth/dto/change-password.dto.ts
import { IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Kata sandi saat ini wajib diisi' })
  oldPassword: string;

  @IsString()
  @MinLength(8, { message: 'Kata sandi baru minimal 8 karakter' })
  newPassword: string;

  @IsOptional()
  @IsString()
  confirmPassword?: string;
}
