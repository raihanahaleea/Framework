// src/gedung/gedung.service.ts
import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateGedungDto } from './dto/create-gedung.dto';
import { UpdateGedungDto } from './dto/update-gedung.dto';

const GEDUNG_INCLUDE = {
  _count: {
    select: {
      kamar: true,
      lantai: true,
    },
  },
  kamar: {
    select: { penghuni: { select: { id: true } } },
  },
} as const;

@Injectable()
export class GedungService {
  constructor(private prisma: PrismaService) {}

  /** Map record Prisma ke bentuk response yang dipakai frontend (camelCase). */
  private toResponse(g: any) {
    const totalPenghuni = Array.isArray(g.kamar)
      ? g.kamar.reduce((sum: number, k: any) => sum + (k.penghuni?.length ?? 0), 0)
      : 0;
    const { kamar, ...rest } = g;
    return {
      ...rest,
      radiusPresensi: g.radiusPresensi ?? 150,
      isActive: g.isActive ?? true,
      _count: {
        kamar: g._count?.kamar ?? 0,
        lantai: g._count?.lantai ?? 0,
        users: totalPenghuni,
      },
    };
  }

  async create(dto: CreateGedungDto) {
    if (dto.kode) {
      const existing = await this.prisma.gedung.findUnique({ where: { kode: dto.kode } });
      if (existing) throw new ConflictException(`Kode gedung "${dto.kode}" sudah digunakan`);
    }
    const created = await this.prisma.gedung.create({
      data: {
        nama: dto.nama,
        kode: dto.kode || null,
        kategori: dto.kategori || null,
        latitude: dto.latitude ?? null,
        longitude: dto.longitude ?? null,
        radiusPresensi: dto.radiusPresensi ?? 150,
        isActive: dto.isActive ?? true,
        id_user: dto.id_user || null,
      },
      include: GEDUNG_INCLUDE,
    });
    return this.toResponse(created);
  }

  async findAll(params?: { skip?: number; take?: number; includeInactive?: boolean }) {
    const where = params?.includeInactive === false ? { isActive: true } : {};
    const data = await this.prisma.gedung.findMany({
      where,
      include: GEDUNG_INCLUDE,
      orderBy: { kode: 'asc' },
      skip: params?.skip,
      take: params?.take,
    });
    return data.map((g) => this.toResponse(g));
  }

  async findOne(id: string) {
    const gedung = await this.prisma.gedung.findUnique({
      where: { id },
      include: {
        ...GEDUNG_INCLUDE,
        lantai: {
          orderBy: { nomor: 'asc' },
          include: {
            blok: { orderBy: { kode: 'asc' } },
          },
        },
      },
    });
    if (!gedung) throw new NotFoundException('Gedung not found');
    return this.toResponse(gedung);
  }

  /** Detail struktur lengkap Gedung -> Lantai -> Blok -> Kamar untuk halaman master data. */
  async findStructure(id: string) {
    const gedung = await this.prisma.gedung.findUnique({
      where: { id },
      include: {
        lantai: {
          orderBy: { nomor: 'asc' },
          include: {
            blok: { orderBy: { kode: 'asc' } },
            kamar: {
              orderBy: { no_kamar: 'asc' },
              include: {
                blok: true,
                _count: { select: { penghuni: true } },
              },
            },
          },
        },
      },
    });
    if (!gedung) throw new NotFoundException('Gedung not found');
    return gedung;
  }

  async update(id: string, dto: UpdateGedungDto) {
    await this.findOneRaw(id);
    if (dto.kode) {
      const existing = await this.prisma.gedung.findUnique({ where: { kode: dto.kode } });
      if (existing && existing.id !== id) {
        throw new ConflictException(`Kode gedung "${dto.kode}" sudah digunakan`);
      }
    }
    const updated = await this.prisma.gedung.update({
      where: { id },
      data: {
        ...(dto.nama !== undefined && { nama: dto.nama }),
        ...(dto.kode !== undefined && { kode: dto.kode || null }),
        ...(dto.kategori !== undefined && { kategori: dto.kategori || null }),
        ...(dto.latitude !== undefined && { latitude: dto.latitude }),
        ...(dto.longitude !== undefined && { longitude: dto.longitude }),
        ...(dto.radiusPresensi !== undefined && { radiusPresensi: dto.radiusPresensi }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        ...(dto.id_user !== undefined && { id_user: dto.id_user || null }),
      },
      include: GEDUNG_INCLUDE,
    });
    return this.toResponse(updated);
  }

  async setStatus(id: string, isActive: boolean) {
    await this.findOneRaw(id);
    const updated = await this.prisma.gedung.update({
      where: { id },
      data: { isActive },
      include: GEDUNG_INCLUDE,
    });
    return this.toResponse(updated);
  }

  async remove(id: string) {
    await this.findOneRaw(id);
    const kamarCount = await this.prisma.kamar.count({ where: { gedung_id: id } });
    if (kamarCount > 0) {
      throw new BadRequestException(
        `Gedung masih memiliki ${kamarCount} kamar. Hapus atau pindahkan kamar terlebih dahulu.`,
      );
    }
    return this.prisma.gedung.delete({ where: { id } });
  }

  private async findOneRaw(id: string) {
    const gedung = await this.prisma.gedung.findUnique({ where: { id } });
    if (!gedung) throw new NotFoundException('Gedung not found');
    return gedung;
  }
}
