// src/kamar/kamar.service.ts
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateKamarDto } from './dto/create-kamar.dto';
import { UpdateKamarDto } from './dto/update-kamar.dto';

const KAMAR_INCLUDE = {
  gedung: { select: { id: true, nama: true, kode: true } },
  lantai: { select: { id: true, nomor: true, nama: true } },
  blok: { select: { id: true, kode: true, nama: true } },
  _count: { select: { penghuni: true } },
} as const;

@Injectable()
export class KamarService {
  constructor(private prisma: PrismaService) {}

  /** Petakan record Prisma Kamar ke bentuk response frontend (camelCase). */
  toResponse(k: any) {
    return {
      id: k.no_kamar,
      noKamar: k.no_kamar,
      nama: k.nama || k.no_kamar,
      nomorLantai: k.lantai?.nomor ?? null,
      kapasitas: k.kapasitas,
      isActive: k.isActive,
      gedungId: k.gedung_id,
      lantaiId: k.lantai_id,
      blokId: k.blok_id,
      createdAt: k.createdAt,
      updatedAt: k.updatedAt,
      gedung: k.gedung
        ? { id: k.gedung.id, nama: k.gedung.nama, kode: k.gedung.kode }
        : null,
      lantai: k.lantai ? { id: k.lantai.id, nomor: k.lantai.nomor, nama: k.lantai.nama } : null,
      blok: k.blok ? { id: k.blok.id, kode: k.blok.kode, nama: k.blok.nama } : null,
      _count: { users: k._count?.penghuni ?? 0 },
      sisaKapasitas: Math.max(0, (k.kapasitas ?? 0) - (k._count?.penghuni ?? 0)),
    };
  }

  private resolveFields(dto: CreateKamarDto | UpdateKamarDto) {
    return {
      noKamar: dto.no_kamar ?? dto.nama,
      gedungId: dto.gedung_id ?? dto.gedungId,
      lantaiId: dto.lantai_id ?? dto.lantaiId,
      blokId: dto.blok_id ?? dto.blokId,
      kapasitas: dto.kapasitas,
      isActive: dto.isActive,
      nama: dto.nama,
    };
  }

  /** Validasi konsistensi hierarki: lantai harus milik gedung, blok harus milik lantai. */
  private async validateHierarchy(gedungId: string, lantaiId: string, blokId?: string | null) {
    const lantai = await this.prisma.lantai.findUnique({
      where: { id: lantaiId },
      include: { gedung: { select: { id: true, nama: true } } },
    });
    if (!lantai) throw new BadRequestException('Lantai tidak ditemukan');
    if (lantai.gedung_id !== gedungId) {
      throw new BadRequestException(
        `Lantai ${lantai.nomor} bukan milik gedung ${lantai.gedung.nama}. Pilih lantai yang sesuai.`,
      );
    }
    if (blokId) {
      const blok = await this.prisma.blok.findUnique({ where: { id: blokId } });
      if (!blok) throw new BadRequestException('Blok tidak ditemukan');
      if (blok.lantai_id !== lantaiId) {
        throw new BadRequestException('Blok tidak berada di lantai yang dipilih.');
      }
    }
    return lantai;
  }

  async create(dto: CreateKamarDto) {
    const f = this.resolveFields(dto);
    const noKamar = (f.noKamar || '').trim();
    if (!noKamar) throw new BadRequestException('Nomor/nama kamar wajib diisi');
    if (!f.gedungId) throw new BadRequestException('Gedung wajib dipilih');
    if (!f.lantaiId) throw new BadRequestException('Lantai wajib dipilih');

    const gedung = await this.prisma.gedung.findUnique({ where: { id: f.gedungId } });
    if (!gedung) throw new NotFoundException('Gedung tidak ditemukan');
    await this.validateHierarchy(f.gedungId, f.lantaiId, f.blokId);

    try {
      const created = await this.prisma.kamar.create({
        data: {
          no_kamar: noKamar,
          nama: f.nama || noKamar,
          kapasitas: f.kapasitas ?? 4,
          isActive: f.isActive ?? true,
          gedung_id: f.gedungId,
          lantai_id: f.lantaiId,
          blok_id: f.blokId || null,
        },
        include: KAMAR_INCLUDE,
      });
      return this.toResponse(created);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException(`Kamar "${noKamar}" sudah terdaftar`);
      }
      throw e;
    }
  }

  async findAll(query: {
    gedungId?: string;
    lantaiId?: string;
    blokId?: string;
    includeInactive?: boolean;
    allowedGedungIds?: string[];
  }) {
    const where: Prisma.KamarWhereInput = {};
    if (query.gedungId) where.gedung_id = query.gedungId;
    if (query.allowedGedungIds) {
      where.gedung_id = query.gedungId
        ? query.gedungId
        : { in: query.allowedGedungIds.length ? query.allowedGedungIds : ['__none__'] };
    }
    if (query.lantaiId) where.lantai_id = query.lantaiId;
    if (query.blokId) where.blok_id = query.blokId;
    if (query.includeInactive !== true) where.isActive = true;

    const data = await this.prisma.kamar.findMany({
      where,
      include: KAMAR_INCLUDE,
      orderBy: [{ gedung_id: 'asc' }, { no_kamar: 'asc' }],
    });
    return { data: data.map((k) => this.toResponse(k)) };
  }

  async findOne(noKamar: string) {
    const kamar = await this.prisma.kamar.findUnique({ where: { no_kamar: noKamar }, include: KAMAR_INCLUDE });
    if (!kamar) throw new NotFoundException('Kamar not found');
    return this.toResponse(kamar);
  }

  async update(noKamar: string, dto: UpdateKamarDto) {
    const existing = await this.prisma.kamar.findUnique({ where: { no_kamar: noKamar } });
    if (!existing) throw new NotFoundException('Kamar not found');

    const f = this.resolveFields(dto);
    const gedungId = f.gedungId ?? existing.gedung_id;
    const lantaiId = f.lantaiId ?? existing.lantai_id;
    const blokId = f.blokId !== undefined ? f.blokId : existing.blok_id;
    // `nama` hanya label tampilan; penggantian nomor kamar (PK) hanya lewat field `no_kamar` eksplisit
    const newNoKamar = dto.no_kamar?.trim();

    if (f.gedungId || f.lantaiId || f.blokId !== undefined) {
      await this.validateHierarchy(gedungId, lantaiId, blokId);
    }

    // Jangan biarkan kapasitas turun di bawah jumlah penghuni saat ini
    if (f.kapasitas !== undefined) {
      const penghuniCount = await this.prisma.user.count({ where: { nomor_kamar: noKamar } });
      if (f.kapasitas < penghuniCount) {
        throw new BadRequestException(
          `Kapasitas tidak boleh lebih kecil dari jumlah penghuni saat ini (${penghuniCount} orang).`,
        );
      }
    }

    try {
      const updated = await this.prisma.kamar.update({
        where: { no_kamar: noKamar },
        data: {
          ...(newNoKamar && newNoKamar !== noKamar && { no_kamar: newNoKamar }),
          ...(f.nama !== undefined && { nama: f.nama || null }),
          ...(f.kapasitas !== undefined && { kapasitas: f.kapasitas }),
          ...(f.isActive !== undefined && { isActive: f.isActive }),
          ...(f.gedungId && { gedung_id: f.gedungId }),
          ...(f.lantaiId && { lantai_id: f.lantaiId }),
          ...(f.blokId !== undefined && { blok_id: f.blokId || null }),
        },
        include: KAMAR_INCLUDE,
      });
      return this.toResponse(updated);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('Nomor kamar baru sudah terdaftar');
      }
      throw e;
    }
  }

  async setStatus(noKamar: string, isActive: boolean) {
    await this.findOne(noKamar);
    const updated = await this.prisma.kamar.update({
      where: { no_kamar: noKamar },
      data: { isActive },
      include: KAMAR_INCLUDE,
    });
    return this.toResponse(updated);
  }

  async remove(noKamar: string) {
    await this.findOne(noKamar);
    const penghuniCount = await this.prisma.user.count({ where: { nomor_kamar: noKamar } });
    if (penghuniCount > 0) {
      throw new BadRequestException(
        `Kamar masih ditempati ${penghuniCount} penghuni. Pindahkan penghuni terlebih dahulu.`,
      );
    }
    return this.prisma.kamar.delete({ where: { no_kamar: noKamar } });
  }
}
