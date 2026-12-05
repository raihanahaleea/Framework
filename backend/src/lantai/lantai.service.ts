// src/lantai/lantai.service.ts
import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLantaiDto } from './dto/create-lantai.dto';
import { UpdateLantaiDto } from './dto/update-lantai.dto';

const LANTAI_INCLUDE = {
  gedung: { select: { id: true, nama: true, kode: true } },
  blok: { orderBy: { kode: 'asc' as const } },
  _count: { select: { kamar: true, blok: true } },
};

@Injectable()
export class LantaiService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateLantaiDto) {
    const gedung = await this.prisma.gedung.findUnique({ where: { id: dto.gedung_id } });
    if (!gedung) throw new NotFoundException('Gedung tidak ditemukan');

    const existing = await this.prisma.lantai.findUnique({
      where: { gedung_id_nomor: { gedung_id: dto.gedung_id, nomor: dto.nomor } },
    });
    if (existing) {
      throw new ConflictException(`Lantai ${dto.nomor} sudah ada di gedung ${gedung.nama}`);
    }

    return this.prisma.lantai.create({
      data: { gedung_id: dto.gedung_id, nomor: dto.nomor, nama: dto.nama || null },
      include: LANTAI_INCLUDE,
    });
  }

  async findAll(gedungId?: string) {
    return this.prisma.lantai.findMany({
      where: gedungId ? { gedung_id: gedungId } : {},
      include: LANTAI_INCLUDE,
      orderBy: [{ gedung_id: 'asc' }, { nomor: 'asc' }],
    });
  }

  async findOne(id: string) {
    const lantai = await this.prisma.lantai.findUnique({ where: { id }, include: LANTAI_INCLUDE });
    if (!lantai) throw new NotFoundException('Lantai tidak ditemukan');
    return lantai;
  }

  async update(id: string, dto: UpdateLantaiDto) {
    await this.findOne(id);
    if (dto.nomor !== undefined || dto.gedung_id !== undefined) {
      const targetGedung = dto.gedung_id ?? (await this.prisma.lantai.findUnique({ where: { id } }))!.gedung_id;
      const targetNomor = dto.nomor ?? (await this.prisma.lantai.findUnique({ where: { id } }))!.nomor;
      const existing = await this.prisma.lantai.findUnique({
        where: { gedung_id_nomor: { gedung_id: targetGedung, nomor: targetNomor } },
      });
      if (existing && existing.id !== id) {
        throw new ConflictException(`Lantai ${targetNomor} sudah ada di gedung tersebut`);
      }
    }
    return this.prisma.lantai.update({
      where: { id },
      data: {
        ...(dto.gedung_id !== undefined && { gedung_id: dto.gedung_id }),
        ...(dto.nomor !== undefined && { nomor: dto.nomor }),
        ...(dto.nama !== undefined && { nama: dto.nama || null }),
      },
      include: LANTAI_INCLUDE,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    const kamarCount = await this.prisma.kamar.count({ where: { lantai_id: id } });
    if (kamarCount > 0) {
      throw new BadRequestException(
        `Lantai masih memiliki ${kamarCount} kamar. Hapus atau pindahkan kamar terlebih dahulu.`,
      );
    }
    return this.prisma.lantai.delete({ where: { id } });
  }
}
