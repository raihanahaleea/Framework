// src/izin/izin.service.ts
import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StatusIzin } from '@prisma/client';

const IZIN_INCLUDE = {
  user: { select: { id: true, nama: true, nim: true, nomor_kamar: true } },
  diprosesOleh: { select: { id: true, nama: true } },
  lampiran: { orderBy: { createdAt: 'asc' as const } },
} as const;

@Injectable()
export class IzinService {
  constructor(private prisma: PrismaService) {}

  /** ID gedung yang boleh diakses FASIL. ADMIN -> null (semua). */
  private async scopedGedungIds(requester: { id: string; role: string }): Promise<string[] | null> {
    if (requester.role === 'ADMIN') return null;
    if (requester.role !== 'PENGURUS') return [];
    const rows = await this.prisma.cakupanGedung.findMany({
      where: { user_id: requester.id },
      select: { gedung_id: true },
    });
    return rows.map((r) => r.gedung_id);
  }

  private toDateOnly(d: Date | string): string {
    return new Date(d).toISOString().split('T')[0];
  }

  toResponse(i: any) {
    return {
      id: i.id,
      userId: i.user_id,
      jenisIzin: i.jenis_izin,
      tanggalMulai: this.toDateOnly(i.tanggal_mulai),
      tanggalSelesai: this.toDateOnly(i.tanggal_selesai),
      alasan: i.alasan,
      keterangan: i.keterangan,
      status: i.status,
      catatanFasil: i.catatan_fasil,
      diprosesOleh: i.diproses_oleh,
      waktuKeputusan: i.waktu_keputusan,
      createdAt: i.createdAt,
      updatedAt: i.updatedAt,
      user: i.user
        ? { id: i.user.id, name: i.user.nama, nim: i.user.nim, kamarId: i.user.nomor_kamar }
        : null,
      fasil: i.diprosesOleh ? { id: i.diprosesOleh.id, name: i.diprosesOleh.nama } : null,
      lampiran: (i.lampiran || []).map((l: any) => ({
        id: l.id,
        pengajuanIzinId: l.pengajuan_izin_id,
        namaAsli: l.nama_asli,
        namaFile: l.nama_file,
        mimeType: l.mime_type,
        ukuranFile: l.ukuran_file,
        url: `/uploads/izin/${l.nama_file}`,
      })),
    };
  }

  async create(userId: string, body: any, files: Express.Multer.File[] = []) {
    const jenisIzin = (body?.jenisIzin ?? body?.jenis_izin ?? '').toString().trim();
    const alasan = (body?.alasan ?? '').toString().trim();
    const keterangan = (body?.keterangan ?? '').toString().trim() || null;
    const tglMulai = body?.tanggalMulai ?? body?.tanggal_mulai;
    const tglSelesai = body?.tanggalSelesai ?? body?.tanggal_selesai;

    if (!jenisIzin) throw new BadRequestException('Jenis izin wajib diisi');
    if (!tglMulai || !tglSelesai) throw new BadRequestException('Tanggal mulai dan selesai wajib diisi');
    if (!alasan) throw new BadRequestException('Alasan izin wajib diisi');

    const mulai = new Date(tglMulai);
    const selesai = new Date(tglSelesai);
    if (isNaN(mulai.getTime()) || isNaN(selesai.getTime())) {
      throw new BadRequestException('Format tanggal tidak valid');
    }
    if (selesai < mulai) {
      throw new BadRequestException('Tanggal selesai tidak boleh mendahului tanggal mulai');
    }

    const izin = await this.prisma.pengajuanIzin.create({
      data: {
        user_id: userId,
        jenis_izin: jenisIzin,
        tanggal_mulai: mulai,
        tanggal_selesai: selesai,
        alasan,
        keterangan,
        status: 'MENUNGGU',
        lampiran: {
          create: (files || []).map((f) => ({
            nama_asli: f.originalname,
            nama_file: f.filename,
            mime_type: f.mimetype,
            ukuran_file: f.size,
          })),
        },
      },
      include: IZIN_INCLUDE,
    });

    return this.toResponse(izin);
  }

  async findMine(userId: string, query?: any) {
    const page = Number(query?.page || 1);
    const limit = Math.min(100, Math.max(1, Number(query?.limit || 10)));
    const skip = (page - 1) * limit;

    const where: any = { user_id: userId };
    if (query?.status) where.status = query.status;

    const [total, rows] = await Promise.all([
      this.prisma.pengajuanIzin.count({ where }),
      this.prisma.pengajuanIzin.findMany({
        where,
        include: IZIN_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    return {
      data: rows.map((i) => this.toResponse(i)),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  /**
   * Daftar pengajuan untuk ADMIN & FASIL.
   * FASIL hanya melihat pengajuan penghuni di gedung penugasannya.
   */
  async findAll(query: any, requester: { id: string; role: string }) {
    const page = Number(query?.page || 1);
    const limit = Math.min(100, Math.max(1, Number(query?.limit || 10)));
    const skip = (page - 1) * limit;

    const where: any = {};
    if (query?.status) where.status = query.status;

    // ADMIN boleh filter per gedung; FASIL selalu dibatasi cakupan penugasannya
    const userConditions: any[] = [];
    const scopedIds = await this.scopedGedungIds(requester);
    if (scopedIds !== null) {
      userConditions.push({ kamar: { gedung_id: { in: scopedIds } } });
    }
    if (query?.gedungId || query?.gedung_id) {
      userConditions.push({ kamar: { gedung_id: query.gedungId || query.gedung_id } });
    }
    if (userConditions.length === 1) {
      where.user = userConditions[0];
    } else if (userConditions.length > 1) {
      where.user = { AND: userConditions };
    }

    const [total, rows] = await Promise.all([
      this.prisma.pengajuanIzin.count({ where }),
      this.prisma.pengajuanIzin.findMany({
        where,
        include: IZIN_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    return {
      data: rows.map((i) => this.toResponse(i)),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  async findOne(id: string, requester: { id: string; role: string }) {
    const izin = await this.prisma.pengajuanIzin.findUnique({
      where: { id },
      include: {
        ...IZIN_INCLUDE,
        user: { select: { id: true, nama: true, nim: true, nomor_kamar: true, kamar: { select: { gedung_id: true } } } },
      },
    });
    if (!izin) throw new NotFoundException('Pengajuan izin tidak ditemukan');

    if (requester.role === 'PENGHUNI' && izin.user_id !== requester.id) {
      throw new ForbiddenException('Anda hanya dapat melihat pengajuan izin Anda sendiri');
    }
    if (requester.role === 'PENGURUS') {
      const ids = await this.scopedGedungIds(requester);
      const gedungId = izin.user?.kamar?.gedung_id ?? null;
      if (!gedungId || !ids?.includes(gedungId)) {
        throw new ForbiddenException('Anda tidak memiliki penugasan di gedung pemohon ini');
      }
    }
    return this.toResponse(izin);
  }

  async updateStatus(
    id: string,
    status: string,
    catatanFasil: string | undefined,
    requester: { id: string; role: string },
  ) {
    const izin = await this.prisma.pengajuanIzin.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, nama: true, nim: true, nomor_kamar: true, kamar: { select: { gedung_id: true } } } },
      },
    });
    if (!izin) throw new NotFoundException('Pengajuan izin tidak ditemukan');
    if (izin.status !== 'MENUNGGU') {
      throw new BadRequestException('Pengajuan ini sudah diproses sebelumnya');
    }

    const newStatus = status?.toUpperCase();
    if (!['DISETUJUI', 'DITOLAK'].includes(newStatus)) {
      throw new BadRequestException('Status harus DISETUJUI atau DITOLAK');
    }

    // FASIL hanya boleh memproses pengajuan di gedung penugasannya
    if (requester.role === 'PENGURUS') {
      const ids = await this.scopedGedungIds(requester);
      const gedungId = izin.user?.kamar?.gedung_id ?? null;
      if (!gedungId || !ids?.includes(gedungId)) {
        throw new ForbiddenException('Anda tidak memiliki penugasan di gedung pemohon ini');
      }
    }

    const updated = await this.prisma.pengajuanIzin.update({
      where: { id },
      data: {
        status: newStatus as StatusIzin,
        catatan_fasil: catatanFasil?.trim() || null,
        diproses_oleh: requester.id,
        waktu_keputusan: new Date(),
      },
      include: IZIN_INCLUDE,
    });

    return this.toResponse(updated);
  }
}
