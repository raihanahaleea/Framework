// src/users/users.service.ts
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

/** Field DTO dari frontend (camelCase) */
export interface AdminUserPayload {
  name?: string;
  nim?: string | null;
  email?: string;
  password?: string;
  asal?: string | null;
  jenisKelamin?: string | null;
  role?: string;
  isActive?: boolean;
  gedungId?: string | null;
  kamarId?: string | null;
  gedungIds?: string[];
  nomor_kamar?: string | null;
  // field gaya lama (backend)
  nama?: string;
  jekel?: string | null;
  nomorKamar?: string | null;
  // field profil tambahan (fasil/pengurus)
  username?: string | null;
  noHp?: string | null;
  no_hp?: string | null;
  userCode?: string | null;
  user_code?: string | null;
  jabatan?: string | null;
  foto?: string | null;
}

const USER_INCLUDE = {
  kamar: {
    include: {
      gedung: { select: { id: true, nama: true, kode: true, kategori: true } },
      lantai: { select: { id: true, nomor: true } },
    },
  },
  cakupanGedung: {
    include: { gedung: { select: { id: true, nama: true, kode: true } } },
    orderBy: { createdAt: 'asc' as const },
  },
} as const;

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  /** Map record Prisma User ke bentuk response frontend. */
  toResponse(u: any) {
    const isFasil = u.role === 'PENGURUS';
    return {
      id: u.id,
      name: u.nama,
      nim: u.nim,
      asal: u.asal,
      jenisKelamin: u.jekel,
      email: u.email,
      role: isFasil ? 'FASIL' : u.role,
      dbRole: u.role,
      isActive: u.isActive ?? true,
      mustChangePassword: false,
      username: u.username ?? null,
      noHp: u.no_hp ?? null,
      no_hp: u.no_hp ?? null,
      userCode: u.user_code ?? null,
      user_code: u.user_code ?? null,
      jabatan: u.jabatan ?? null,
      foto: u.foto ?? null,
      gedungId: u.kamar?.gedung_id ?? u.cakupanGedung?.[0]?.gedung_id ?? null,
      kamarId: u.nomor_kamar ?? null,
      gedung: u.kamar?.gedung
        ? {
            id: u.kamar.gedung.id,
            nama: u.kamar.gedung.nama,
            kode: u.kamar.gedung.kode,
            kategori: u.kamar.gedung.kategori,
          }
        : null,
      kamar: u.kamar
        ? {
            id: u.kamar.no_kamar,
            nama: u.kamar.nama || u.kamar.no_kamar,
            nomorLantai: u.kamar.lantai?.nomor ?? null,
          }
        : null,
      cakupanGedung: (u.cakupanGedung || []).map((cg: any) => ({
        id: cg.id,
        gedung: { id: cg.gedung.id, nama: cg.gedung.nama, kode: cg.gedung.kode },
      })),
      faceRegistered: u.face_registered,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
    };
  }

  private mapRole(role?: string): 'PENGHUNI' | 'PENGURUS' | 'ADMIN' | undefined {
    if (!role) return undefined;
    const r = role.toUpperCase();
    if (r === 'FASIL' || r === 'PENGURUS') return 'PENGURUS';
    if (r === 'ADMIN') return 'ADMIN';
    return 'PENGHUNI';
  }

  /**
   * Sinkronisasi penempatan kamar: kapasitas, satu kamar aktif per user,
   * dan pencatatan riwayat ke PenempatanKamar.
   */
  async syncPenempatan(userId: string, noKamar: string | null, keterangan?: string) {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user) throw new NotFoundException('User not found');

      const active = await tx.penempatanKamar.findFirst({
        where: { user_id: userId, is_active: true },
      });

      // Tidak ada perubahan
      if ((active?.kamar_no_kamar ?? null) === (noKamar ?? null)) {
        return { changed: false };
      }

      if (!noKamar) {
        // Lepas penempatan
        if (active) {
          await tx.penempatanKamar.update({
            where: { id: active.id },
            data: { is_active: false, selesai_at: new Date() },
          });
        }
        await tx.user.update({ where: { id: userId }, data: { nomor_kamar: null } });
        return { changed: true };
      }

      const kamar = await tx.kamar.findUnique({ where: { no_kamar: noKamar } });
      if (!kamar) throw new BadRequestException(`Kamar "${noKamar}" tidak ditemukan`);
      if (!kamar.isActive) throw new BadRequestException(`Kamar "${noKamar}" sedang nonaktif`);

      const penghuniCount = await tx.user.count({ where: { nomor_kamar: noKamar } });
      const alreadyInside = user.nomor_kamar === noKamar ? 1 : 0;
      if (penghuniCount - alreadyInside >= kamar.kapasitas) {
        throw new BadRequestException(
          `Kamar "${noKamar}" sudah penuh (${penghuniCount}/${kamar.kapasitas} penghuni).`,
        );
      }

      if (active) {
        await tx.penempatanKamar.update({
          where: { id: active.id },
          data: { is_active: false, selesai_at: new Date() },
        });
      }

      await tx.penempatanKamar.create({
        data: {
          user_id: userId,
          kamar_no_kamar: noKamar,
          is_active: true,
          mulai_at: new Date(),
          keterangan: keterangan || null,
        },
      });

      await tx.user.update({ where: { id: userId }, data: { nomor_kamar: noKamar } });
      return { changed: true };
    });
  }

  async create(dto: CreateUserDto) {
    return this.prisma.user.create({ data: dto as any });
  }

  async findOne(id: string): Promise<any> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: USER_INCLUDE,
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  /** Detail user dengan pembatasan akses untuk FASIL (PENGURUS). */
  async findOneScoped(id: string, requester?: { id: string; role: string }) {
    const user = await this.findOne(id);
    if (requester?.role === 'PENGURUS' && user.id !== requester.id) {
      const gedungId = user.kamar?.gedung_id ?? null;
      if (!gedungId) {
        throw new ForbiddenException('Anda tidak memiliki akses ke data pengguna ini');
      }
      await this.assertGedungAccess(requester, gedungId);
    }
    return this.toResponse(user);
  }

  async findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async findByIdentifier(identifier: string): Promise<any> {
    return this.prisma.user.findFirst({
      where: {
        OR: [
          { email: identifier },
          { nim: identifier },
        ],
      },
      include: USER_INCLUDE,
    });
  }

  async update(id: string, dto: UpdateUserDto): Promise<any> {
    return this.prisma.user.update({ where: { id }, data: dto as any });
  }

  async remove(id: string): Promise<any> {
    return this.prisma.user.delete({ where: { id } });
  }

  // ===================== Admin management (frontend contract) =====================

  async list(
    params: { page?: number; limit?: number; search?: string; role?: string },
    requester?: { id: string; role: string },
  ) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 10));
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {};
    const role = this.mapRole(params.role);
    if (role) where.role = role;
    if (params.search?.trim()) {
      const s = params.search.trim();
      where.OR = [
        { nama: { contains: s, mode: 'insensitive' } },
        { nim: { contains: s, mode: 'insensitive' } },
        { email: { contains: s, mode: 'insensitive' } },
      ];
    }

    // FASIL (PENGURUS) hanya boleh melihat penghuni di gedung penugasannya.
    if (requester?.role === 'PENGURUS') {
      const ids = await this.accessibleGedungIds(requester.id, requester.role);
      if (!ids || ids.length === 0) {
        return { data: [], meta: { total: 0, page, limit, totalPages: 0 } };
      }
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []),
        { kamar: { gedung_id: { in: ids } } },
      ];
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        include: USER_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    return {
      data: rows.map((u) => this.toResponse(u)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async adminCreate(payload: AdminUserPayload, requester?: { id: string; role: string }) {
    const role = this.mapRole(payload.role) ?? 'PENGHUNI';
    const nama = (payload.name ?? payload.nama ?? '').trim();
    if (!nama) throw new BadRequestException('Nama wajib diisi');
    if (!payload.email?.trim()) throw new BadRequestException('Email wajib diisi');
    if (role !== 'ADMIN' && !payload.password) {
      throw new BadRequestException('Password wajib diisi untuk akun baru');
    }

    // FASIL (PENGURUS): hanya boleh menambah akun PENGHUNI,
    // dan penempatan kamarnya harus berada di gedung penugasannya.
    if (requester?.role === 'PENGURUS') {
      if (role !== 'PENGHUNI') {
        throw new ForbiddenException('Fasilitator hanya dapat menambahkan akun penghuni');
      }
      const kamarId = payload.kamarId ?? payload.nomor_kamar ?? payload.nomorKamar ?? null;
      if (kamarId) {
        const kamar = await this.prisma.kamar.findUnique({
          where: { no_kamar: String(kamarId) },
          select: { gedung_id: true },
        });
        if (!kamar) throw new BadRequestException('Kamar tidak ditemukan');
        const cakupan = await this.prisma.cakupanGedung.findMany({
          where: { user_id: requester.id },
          select: { gedung_id: true },
        });
        const ids = cakupan.map((c) => c.gedung_id);
        if (!ids.includes(kamar.gedung_id)) {
          throw new ForbiddenException('Kamar berada di luar gedung penugasan Anda');
        }
      }
    }

    const jekelInput = payload.jenisKelamin ?? payload.jekel;
    const jekel =
      jekelInput === 'LAKI_LAKI' || jekelInput === 'PEREMPUAN' ? jekelInput : null;

    const data: Prisma.UserCreateInput = {
      nama,
      nim: payload.nim?.trim() || null,
      asal: payload.asal?.trim() || null,
      jekel,
      email: payload.email.trim().toLowerCase(),
      password: payload.password ? await bcrypt.hash(payload.password, 10) : await bcrypt.hash('changeme123', 10),
      role,
      isActive: payload.isActive ?? true,
      ...this.profileFields(payload),
    };

    let user;
    try {
      user = await this.prisma.user.create({ data, include: USER_INCLUDE });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('Email atau NIM sudah terdaftar');
      }
      throw e;
    }

    const kamarId = payload.kamarId ?? payload.nomor_kamar ?? payload.nomorKamar ?? null;
    if (kamarId) {
      await this.syncPenempatan(user.id, kamarId, 'Penempatan awal');
      user = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, include: USER_INCLUDE });
    }

    // Cakupan gedung untuk fasil (PENGURUS)
    if (role === 'PENGURUS' && Array.isArray(payload.gedungIds)) {
      await this.syncCakupanGedung(user.id, payload.gedungIds);
      user = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, include: USER_INCLUDE });
    }

    return this.toResponse(user);
  }

  async adminUpdate(id: string, payload: AdminUserPayload) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('User not found');

    const data: Prisma.UserUpdateInput = {};
    if (payload.name !== undefined || payload.nama !== undefined) {
      const nama = (payload.name ?? payload.nama ?? '').trim();
      if (!nama) throw new BadRequestException('Nama tidak boleh kosong');
      data.nama = nama;
    }
    if (payload.nim !== undefined) data.nim = payload.nim?.trim() || null;
    if (payload.asal !== undefined) data.asal = payload.asal?.trim() || null;
    const jekelRaw = payload.jenisKelamin ?? payload.jekel;
    if (jekelRaw !== undefined) {
      if (jekelRaw === null || jekelRaw === '') {
        data.jekel = null;
      } else if (jekelRaw === 'LAKI_LAKI' || jekelRaw === 'PEREMPUAN') {
        data.jekel = jekelRaw;
      } else {
        throw new BadRequestException('Jenis kelamin tidak valid (LAKI_LAKI/PEREMPUAN)');
      }
    }
    if (payload.email !== undefined) {
      data.email = payload.email.trim().toLowerCase();
    }
    if (payload.password) {
      data.password = await bcrypt.hash(payload.password, 10);
    }
    if (payload.role !== undefined) {
      data.role = this.mapRole(payload.role)!;
    }
    if (payload.isActive !== undefined) {
      data.isActive = Boolean(payload.isActive);
    }
    Object.assign(data, this.profileFields(payload));

    let user;
    try {
      user = await this.prisma.user.update({ where: { id }, data, include: USER_INCLUDE });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('Email atau NIM sudah digunakan pengguna lain');
      }
      throw e;
    }

    // Penempatan kamar: hanya diproses jika field kamar dikirim
    const kamarFieldSent =
      payload.kamarId !== undefined || payload.nomor_kamar !== undefined || payload.nomorKamar !== undefined;
    if (kamarFieldSent) {
      const kamarId = payload.kamarId ?? payload.nomor_kamar ?? payload.nomorKamar ?? null;
      await this.syncPenempatan(id, kamarId || null, 'Perubahan penempatan oleh admin');
      user = await this.prisma.user.findUniqueOrThrow({ where: { id }, include: USER_INCLUDE });
    }

    // Cakupan gedung fasil
    if (payload.gedungIds !== undefined) {
      await this.syncCakupanGedung(id, payload.gedungIds || []);
      user = await this.prisma.user.findUniqueOrThrow({ where: { id }, include: USER_INCLUDE });
    }

    return this.toResponse(user);
  }

  async setStatus(id: string, isActive: boolean) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('User not found');
    const updated = await this.prisma.user.update({
      where: { id },
      data: { isActive },
      include: USER_INCLUDE,
    });
    return this.toResponse(updated);
  }

  /** Petakan field profil opsional (username, no_hp, user_code, jabatan, foto). */
  private profileFields(payload: AdminUserPayload): Record<string, string | null> {
    const out: Record<string, string | null> = {};
    const setIf = (key: string, value: string | null | undefined) => {
      if (value === undefined) return;
      out[key] = typeof value === 'string' ? value.trim() || null : value;
    };
    setIf('username', payload.username);
    setIf('no_hp', payload.noHp ?? payload.no_hp);
    setIf('user_code', payload.userCode ?? payload.user_code);
    setIf('jabatan', payload.jabatan);
    setIf('foto', payload.foto);
    return out;
  }

  /**
   * Daftar gedung yang boleh diakses user.
   * ADMIN -> null (semua). PENGURUS (fasil) -> cakupan penugasannya.
   * PENGHUNI -> hanya gedung kamarnya (diselesaikan terpisah).
   */
  async accessibleGedungIds(userId: string, role: string): Promise<string[] | null> {
    if (role === 'ADMIN') return null;
    if (role === 'PENGURUS') {
      const rows = await this.prisma.cakupanGedung.findMany({
        where: { user_id: userId },
        select: { gedung_id: true },
      });
      return rows.map((r) => r.gedung_id);
    }
    return [];
  }

  /** Lempar ForbiddenException jika PENGURUS mengakses gedung di luar penugasannya. */
  async assertGedungAccess(user: { id: string; role: string }, gedungId?: string | null) {
    if (user.role === 'ADMIN') return;
    if (user.role !== 'PENGURUS') return;
    const ids = await this.accessibleGedungIds(user.id, user.role);
    if (gedungId) {
      if (!ids!.includes(gedungId)) {
        throw new ForbiddenException('Anda tidak memiliki penugasan di gedung ini');
      }
      return;
    }
    if (ids!.length === 0) {
      throw new ForbiddenException('Anda belum memiliki penugasan gedung manapun');
    }
  }

  /**
   * Daftar fasilitator (PENGURUS) yang bertugas di sebuah gedung.
   * Penghuni hanya boleh melihat fasil di gedung tempat tinggalnya.
   */
  async listFasilByGedung(gedungId: string | undefined, requester: { id: string; role: string }) {
    if (!gedungId) throw new BadRequestException('Parameter gedungId wajib diisi');

    if (requester.role === 'PENGHUNI') {
      const me = await this.prisma.user.findUnique({
        where: { id: requester.id },
        include: { kamar: { select: { gedung_id: true } } },
      });
      if (!me?.kamar || me.kamar.gedung_id !== gedungId) {
        throw new ForbiddenException('Anda hanya dapat melihat fasilitator di gedung tempat tinggal Anda');
      }
    } else if (requester.role === 'PENGURUS') {
      await this.assertGedungAccess(requester, gedungId);
    }

    const gedung = await this.prisma.gedung.findUnique({ where: { id: gedungId } });
    if (!gedung) throw new NotFoundException('Gedung tidak ditemukan');

    const rows = await this.prisma.user.findMany({
      where: {
        role: 'PENGURUS',
        isActive: true,
        cakupanGedung: { some: { gedung_id: gedungId } },
      },
      select: {
        id: true,
        nama: true,
        jabatan: true,
        no_hp: true,
        foto: true,
        email: true,
      },
      orderBy: { nama: 'asc' },
    });

    return {
      gedung: { id: gedung.id, nama: gedung.nama, kode: gedung.kode },
      data: rows.map((f) => ({
        id: f.id,
        name: f.nama,
        nama: f.nama,
        jabatan: f.jabatan || 'Fasilitator Asrama',
        noHp: f.no_hp,
        foto: f.foto,
        email: f.email,
      })),
    };
  }

  /** Update profil sendiri — saat ini hanya nomor HP yang boleh diubah mandiri. */
  async updateOwnProfile(userId: string, body: { noHp?: string; no_hp?: string }) {
    const data: Prisma.UserUpdateInput = {};
    if (body?.noHp !== undefined || body?.no_hp !== undefined) {
      const v = (body.noHp ?? body.no_hp ?? '').toString().trim();
      if (v && !/^[0-9+\-\s()]{8,20}$/.test(v)) {
        throw new BadRequestException('Format nomor HP tidak valid');
      }
      data.no_hp = v || null;
    }
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Tidak ada field yang dapat diperbarui');
    }
    const user = await this.prisma.user.update({
      where: { id: userId },
      data,
      include: USER_INCLUDE,
    });
    return this.toResponse(user);
  }

  /** Simpan path foto profil hasil upload. */
  async updateOwnFoto(userId: string, filename: string) {
    const foto = `/uploads/profiles/${filename}`;
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { foto },
      include: USER_INCLUDE,
    });
    return this.toResponse(user);
  }

  /** Sinkronisasi cakupan gedung untuk akun fasil (PENGURUS). Jumlah tidak dibatasi. */
  async syncCakupanGedung(userId: string, gedungIds: string[]) {
    const uniqueIds = [...new Set((gedungIds || []).filter(Boolean))];
    for (const gid of uniqueIds) {
      const gedung = await this.prisma.gedung.findUnique({ where: { id: gid } });
      if (!gedung) throw new BadRequestException(`Gedung ${gid} tidak ditemukan`);
    }
    await this.prisma.cakupanGedung.deleteMany({ where: { user_id: userId } });
    if (uniqueIds.length > 0) {
      await this.prisma.cakupanGedung.createMany({
        data: uniqueIds.map((gedung_id) => ({ user_id: userId, gedung_id })),
      });
    }
  }
}
