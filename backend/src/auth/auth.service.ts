// src/auth/auth.service.ts
import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import * as bcrypt from 'bcrypt';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';

@Injectable()
export class AuthService {
  constructor(private usersService: UsersService, private jwt: JwtService) {}

  async validateUser(identifier: string, password: string) {
    const user = await this.usersService.findByIdentifier(identifier);
    if (user && (await bcrypt.compare(password, user.password))) {
      const { password, ...result } = user;
      return result;
    }
    return null;
  }

  async login(dto: LoginDto) {
    const identifier = (dto.identifier || dto.email || '').trim();
    if (!identifier) {
      throw new UnauthorizedException('Email atau NIM wajib diisi');
    }
    const foundUser = await this.usersService.findByIdentifier(identifier);
    if (!foundUser) {
      throw new UnauthorizedException('Email atau NIM tidak terdaftar dalam sistem.');
    }
    const isPasswordMatch = await bcrypt.compare(dto.password, foundUser.password);
    if (!isPasswordMatch) {
      throw new UnauthorizedException('Kata sandi yang Anda masukkan salah. Silakan periksa kembali kata sandi Anda.');
    }
    if (foundUser.isActive === false) {
      throw new UnauthorizedException('Akun Anda dinonaktifkan. Silakan hubungi administrator.');
    }
    const { password: _pwd, ...user } = foundUser;

    const payload = { sub: user.id, email: user.email, role: user.role };
    const token = this.jwt.sign(payload);

    const kodeMap: Record<string, { kode: string; nama: string; kategori: 'PUTRA' | 'PUTRI' }> = {
      'gedung-a': { kode: 'A', nama: 'RPX', kategori: 'PUTRI' },
      'gedung-b': { kode: 'B', nama: 'Rusunawa', kategori: 'PUTRI' },
      'gedung-c': { kode: 'C', nama: 'PUPERA C (Putri)', kategori: 'PUTRI' },
      'gedung-d': { kode: 'D', nama: 'Menpera', kategori: 'PUTRI' },
      'gedung-e': { kode: 'E', nama: 'Roesma M. Sjaaf', kategori: 'PUTRI' },
      'gedung-f': { kode: 'F', nama: 'Orange', kategori: 'PUTRA' },
      'gedung-g': { kode: 'G', nama: 'Hijau', kategori: 'PUTRA' },
      'gedung-h': { kode: 'H', nama: 'PUPERA H (Putra)', kategori: 'PUTRA' },
    };

    const gedungInfo =
      user.kamar?.gedung_id && kodeMap[user.kamar.gedung_id]
        ? kodeMap[user.kamar.gedung_id]
        : user.jekel === 'PEREMPUAN'
        ? { kode: 'A', nama: 'RPX', kategori: 'PUTRI' as const }
        : { kode: 'G', nama: 'Hijau', kategori: 'PUTRA' as const };

    return {
      access_token: token,
      accessToken: token,
      refreshToken: token,
      user: {
        id: user.id,
        name: user.nama,
        email: user.email,
        nim: user.nim,
        asal: user.asal,
        role: user.role === 'PENGURUS' ? 'FASIL' : user.role,
        jenisKelamin: user.jekel,
        isActive: user.isActive ?? true,
        mustChangePassword: false,
        username: user.username ?? null,
        noHp: user.no_hp ?? null,
        userCode: user.user_code ?? null,
        jabatan: user.jabatan ?? null,
        foto: user.foto ?? null,
        gedung: {
          id: user.kamar?.gedung_id || (gedungInfo.kode === 'A' ? 'gedung-a' : 'gedung-g'),
          nama: gedungInfo.nama,
          kode: gedungInfo.kode,
          kategori: gedungInfo.kategori,
        },
        kamar: user.kamar
          ? { id: user.kamar.no_kamar, nama: user.kamar.nama || `Kamar ${user.kamar.no_kamar}`, nomorLantai: user.kamar.lantai?.nomor ?? null }
          : { id: `kamar-${gedungInfo.kode.toLowerCase()}-101`, nama: `Kamar ${gedungInfo.kode}-101`, nomorLantai: 1 },
      },
    };
  }

  async getProfile(userId: string) {
    const user = (await this.usersService.findByIdentifier(userId)) || (await this.usersService.findOne(userId));
    const kodeMap: Record<string, { kode: string; nama: string; kategori: 'PUTRA' | 'PUTRI' }> = {
      'gedung-a': { kode: 'A', nama: 'RPX', kategori: 'PUTRI' },
      'gedung-b': { kode: 'B', nama: 'Rusunawa', kategori: 'PUTRI' },
      'gedung-c': { kode: 'C', nama: 'PUPERA C (Putri)', kategori: 'PUTRI' },
      'gedung-d': { kode: 'D', nama: 'Menpera', kategori: 'PUTRI' },
      'gedung-e': { kode: 'E', nama: 'Roesma M. Sjaaf', kategori: 'PUTRI' },
      'gedung-f': { kode: 'F', nama: 'Orange', kategori: 'PUTRA' },
      'gedung-g': { kode: 'G', nama: 'Hijau', kategori: 'PUTRA' },
      'gedung-h': { kode: 'H', nama: 'PUPERA H (Putra)', kategori: 'PUTRA' },
    };

    const gedungInfo =
      user.kamar?.gedung_id && kodeMap[user.kamar.gedung_id]
        ? kodeMap[user.kamar.gedung_id]
        : user.jekel === 'PEREMPUAN'
        ? { kode: 'A', nama: 'RPX', kategori: 'PUTRI' as const }
        : { kode: 'G', nama: 'Hijau', kategori: 'PUTRA' as const };

    return {
      id: user.id,
      name: user.nama,
      email: user.email,
      nim: user.nim,
      asal: user.asal,
      role: user.role === 'PENGURUS' ? 'FASIL' : user.role,
      jenisKelamin: user.jekel,
      isActive: user.isActive ?? true,
      mustChangePassword: false,
      username: user.username ?? null,
      noHp: user.no_hp ?? null,
      userCode: user.user_code ?? null,
      jabatan: user.jabatan ?? null,
      foto: user.foto ?? null,
      gedung: {
        id: user.kamar?.gedung_id || (gedungInfo.kode === 'A' ? 'gedung-a' : 'gedung-g'),
        nama: gedungInfo.nama,
        kode: gedungInfo.kode,
        kategori: gedungInfo.kategori,
      },
      kamar: user.kamar
        ? { id: user.kamar.no_kamar, nama: user.kamar.nama || `Kamar ${user.kamar.no_kamar}`, nomorLantai: user.kamar.lantai?.nomor ?? null }
        : { id: `kamar-${gedungInfo.kode.toLowerCase()}-101`, nama: `Kamar ${gedungInfo.kode}-101`, nomorLantai: 1 },
    };
  }

  async register(dto: RegisterDto) {
    const hash = await bcrypt.hash(dto.password, 10);
    const created = await this.usersService.create({ ...dto, password: hash } as any);
    const { password, ...result } = created;
    return result;
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.usersService.findOne(userId);

    if (dto.confirmPassword !== undefined && dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('Konfirmasi kata sandi baru tidak cocok');
    }

    const isOldPasswordValid = await bcrypt.compare(dto.oldPassword, user.password);
    if (!isOldPasswordValid) {
      throw new BadRequestException('Kata sandi saat ini tidak sesuai');
    }

    if (dto.newPassword === dto.oldPassword) {
      throw new BadRequestException('Kata sandi baru tidak boleh sama dengan kata sandi saat ini');
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, 10);
    await this.usersService.update(user.id, { password: hashedPassword } as any);

    return {
      message: 'Kata sandi berhasil diperbarui. Silakan gunakan kata sandi baru saat login berikutnya.',
    };
  }
}

