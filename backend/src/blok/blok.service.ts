// src/blok/blok.service.ts
import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBlokDto } from './dto/create-blok.dto';
import { UpdateBlokDto } from './dto/update-blok.dto';

const BLOK_INCLUDE = {
  lantai: {
    select: {
      id: true,
      nomor: true,
      gedung: { select: { id: true, nama: true, kode: true } },
    },
  },
  _count: { select: { kamar: true } },
};

@Injectable()
export class BlokService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateBlokDto) {
    const lantai = await this.prisma.lantai.findUnique({ where: { id: dto.lantai_id } });
    if (!lantai) throw new NotFoundException('Lantai tidak ditemukan');

    const existing = await this.prisma.blok.findUnique({
      where: { lantai_id_kode: { lantai_id: dto.lantai_id, kode: dto.kode } },
    });
    if (existing) {
      throw new ConflictException(`Blok "${dto.kode}" sudah ada di lantai ${lantai.nomor}`);
    }

    return this.prisma.blok.create({
      data: { lantai_id: dto.lantai_id, kode: dto.kode, nama: dto.nama || null },
      include: BLOK_INCLUDE,
    });
  }

  async findAll(lantaiId?: string) {
    return this.prisma.blok.findMany({
      where: lantaiId ? { lantai_id: lantaiId } : {},
      include: BLOK_INCLUDE,
      orderBy: [{ lantai_id: 'asc' }, { kode: 'asc' }],
    });
  }

  async findOne(id: string) {
    const blok = await this.prisma.blok.findUnique({ where: { id }, include: BLOK_INCLUDE });
    if (!blok) throw new NotFoundException('Blok tidak ditemukan');
    return blok;
  }

  async update(id: string, dto: UpdateBlokDto) {
    await this.findOne(id);
    if (dto.lantai_id !== undefined || dto.kode !== undefined) {
      const current = await this.prisma.blok.findUnique({ where: { id } });
      const targetLantai = dto.lantai_id ?? current!.lantai_id;
      const targetKode = dto.kode ?? current!.kode;
      const existing = await this.prisma.blok.findUnique({
        where: { lantai_id_kode: { lantai_id: targetLantai, kode: targetKode } },
      });
      if (existing && existing.id !== id) {
        throw new ConflictException(`Blok "${targetKode}" sudah ada di lantai tersebut`);
      }
    }
    return this.prisma.blok.update({
      where: { id },
      data: {
        ...(dto.lantai_id !== undefined && { lantai_id: dto.lantai_id }),
        ...(dto.kode !== undefined && { kode: dto.kode }),
        ...(dto.nama !== undefined && { nama: dto.nama || null }),
      },
      include: BLOK_INCLUDE,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    const kamarCount = await this.prisma.kamar.count({ where: { blok_id: id } });
    if (kamarCount > 0) {
      throw new BadRequestException(
        `Blok masih memiliki ${kamarCount} kamar. Hapus atau pindahkan kamar terlebih dahulu.`,
      );
    }
    return this.prisma.blok.delete({ where: { id } });
  }
}
