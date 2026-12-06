// src/dashboard/dashboard.service.ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PresensiService } from '../presensi/presensi.service';
import { Role, StatusIzin, StatusPresensi } from '@prisma/client';

const BULAN_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

@Injectable()
export class DashboardService {
  constructor(
    private prisma: PrismaService,
    private presensiService: PresensiService,
  ) {}

  /** ID gedung yang boleh diakses FASIL (PENGURUS). ADMIN -> null (semua). */
  private async scopedGedungIds(requester: { id: string; role: string }): Promise<string[] | null> {
    if (requester.role === 'ADMIN') return null;
    if (requester.role !== 'PENGURUS') return [];
    const rows = await this.prisma.cakupanGedung.findMany({
      where: { user_id: requester.id },
      select: { gedung_id: true },
    });
    return rows.map((r) => r.gedung_id);
  }

  /** Filter `user` untuk query Presensi/PengajuanIzin berdasarkan cakupan gedung. */
  private userGedungCondition(scopedIds: string[] | null) {
    if (scopedIds === null) return null;
    return { kamar: { gedung_id: { in: scopedIds } } };
  }

  /** Batas awal & akhir hari ini dalam WIB, dikonversi ke UTC midnight (sama seperti PresensiService). */
  private todayWIBRange() {
    const wib = this.presensiService.getWIBDate(new Date());
    const start = new Date(Date.UTC(wib.getFullYear(), wib.getMonth(), wib.getDate()));
    const end = new Date(Date.UTC(wib.getFullYear(), wib.getMonth(), wib.getDate(), 23, 59, 59, 999));
    return { start, end, wib };
  }

  private async countPenghuni(scopedIds: string[] | null): Promise<number> {
    const cond = this.userGedungCondition(scopedIds);
    return this.prisma.user.count({
      where: {
        role: Role.PENGHUNI,
        isActive: true,
        ...(cond ? { kamar: cond.kamar } : {}),
      },
    });
  }

  /** Rekap presensi hari ini: {hadir, izin, alpa}. */
  private async todayAttendance(scopedIds: string[] | null) {
    const { start } = this.todayWIBRange();
    const userCond = this.userGedungCondition(scopedIds);

    const where: any = {
      is_demo: false,
      // Filter berdasarkan `tanggal` (tanggal WIB), bukan rentang `waktu` UTC,
      // agar presensi Subuh (sebelum 07:00 WIB) tetap terhitung.
      tanggal: start,
      ...(userCond ? { user: userCond } : {}),
    };

    const grouped = await this.prisma.presensi.groupBy({
      by: ['status'],
      where,
      _count: { _all: true },
    });

    let hadir = 0;
    let izin = 0;
    for (const g of grouped) {
      const c = g._count._all;
      if (g.status === StatusPresensi.HADIR || g.status === StatusPresensi.TERLAMBAT) hadir += c;
      else if (g.status === StatusPresensi.IZIN || g.status === StatusPresensi.SAKIT) izin += c;
    }

    const totalPenghuni = await this.countPenghuni(scopedIds);
    const alpa = Math.max(0, totalPenghuni - hadir - izin);
    return { hadir, izin, alpa };
  }

  private async pendingIzinCount(scopedIds: string[] | null): Promise<number> {
    const userCond = this.userGedungCondition(scopedIds);
    return this.prisma.pengajuanIzin.count({
      where: {
        status: StatusIzin.MENUNGGU,
        ...(userCond ? { user: userCond } : {}),
      },
    });
  }

  /** Tren kehadiran 7 hari terakhir: [{date, hadir, izin, alpa}] */
  private async attendanceTrend(scopedIds: string[] | null) {
    const wib = this.presensiService.getWIBDate(new Date());
    const todayUTC = new Date(Date.UTC(wib.getFullYear(), wib.getMonth(), wib.getDate()));
    const startUTC = new Date(Date.UTC(wib.getFullYear(), wib.getMonth(), wib.getDate() - 6));

    const userCond = this.userGedungCondition(scopedIds);
    const rows = await this.prisma.presensi.findMany({
      where: {
        is_demo: false,
        tanggal: { gte: startUTC, lte: todayUTC },
        ...(userCond ? { user: userCond } : {}),
      },
      select: { tanggal: true, status: true },
    });

    const perDay = new Map<string, { hadir: number; izin: number }>();
    for (let i = 0; i < 7; i++) {
      const d = new Date(startUTC.getTime() + i * 86400000);
      perDay.set(d.toISOString().split('T')[0], { hadir: 0, izin: 0 });
    }
    for (const r of rows) {
      const key = r.tanggal.toISOString().split('T')[0];
      const bucket = perDay.get(key);
      if (!bucket) continue;
      if (r.status === StatusPresensi.HADIR || r.status === StatusPresensi.TERLAMBAT) bucket.hadir++;
      else if (r.status === StatusPresensi.IZIN || r.status === StatusPresensi.SAKIT) bucket.izin++;
    }

    const totalPenghuni = await this.countPenghuni(scopedIds);
    const trend: { date: string; hadir: number; izin: number; alpa: number }[] = [];
    for (const [key, v] of perDay) {
      const d = new Date(key + 'T00:00:00Z');
      trend.push({
        date: `${d.getUTCDate()} ${BULAN_ID[d.getUTCMonth()]}`,
        hadir: v.hadir,
        izin: v.izin,
        alpa: Math.max(0, totalPenghuni - v.hadir - v.izin),
      });
    }
    return trend;
  }

  private formatPresensi(d: any) {
    const isMalam = d.jenis_presensi === 'MALAM' || d.keterangan?.includes('[MALAM]');
    const isSubuh = d.jenis_presensi === 'SUBUH' || d.keterangan?.includes('[SUBUH]');
    const jenisPresensi = isMalam ? 'MALAM' : isSubuh ? 'SUBUH' : 'MALAM';
    return {
      ...d,
      userId: d.user_id,
      tanggalPresensi: d.tanggal ? d.tanggal.toISOString().split('T')[0] : null,
      jenisPresensi,
      latitude: d.lat,
      longitude: d.long,
      jarakMeter: d.jarak_meter,
      fotoWajah: d.foto_wajah,
      isDemo: Boolean(d.is_demo),
      user: d.user
        ? {
            id: d.user.id,
            name: d.user.nama,
            nim: d.user.nim,
            gedung: d.user.kamar?.gedung ? { nama: d.user.kamar.gedung.nama } : null,
            kamar: d.user.kamar ? { nama: d.user.kamar.no_kamar } : null,
          }
        : undefined,
    };
  }

  private async recentAttendance(scopedIds: string[] | null, take: number) {
    const userCond = this.userGedungCondition(scopedIds);
    const rows = await this.prisma.presensi.findMany({
      where: { is_demo: false, ...(userCond ? { user: userCond } : {}) },
      include: {
        user: {
          select: {
            id: true,
            nama: true,
            nim: true,
            nomor_kamar: true,
            kamar: { select: { no_kamar: true, gedung: { select: { nama: true } } } },
          },
        },
      },
      orderBy: { waktu: 'desc' },
      take,
    });
    return rows.map((d) => this.formatPresensi(d));
  }

  // ===================== DASHBOARD ADMIN =====================

  async adminDashboard() {
    const scopedIds = null; // ADMIN melihat keseluruhan data
    const [totalPenghuni, totalFasil, totalGedung, totalKamar, todayAttendance, pendingLeaveRequests, attendanceTrend] =
      await Promise.all([
        this.prisma.user.count({ where: { role: Role.PENGHUNI, isActive: true } }),
        this.prisma.user.count({ where: { role: Role.PENGURUS, isActive: true } }),
        this.prisma.gedung.count({ where: { isActive: true } }),
        this.prisma.kamar.count({ where: { isActive: true } }),
        this.todayAttendance(scopedIds),
        this.pendingIzinCount(scopedIds),
        this.attendanceTrend(scopedIds),
      ]);

    return {
      totalPenghuni,
      totalFasil,
      totalGedung,
      totalKamar,
      todayAttendance,
      pendingLeaveRequests,
      attendanceTrend,
      recentActivity: [],
    };
  }

  // ===================== DASHBOARD FASILITATOR =====================

  async facilitatorDashboard(requester: { id: string; role: string }) {
    const scopedIds = await this.scopedGedungIds(requester);
    const [totalPenghuni, todayAttendance, pendingLeaveRequests, attendanceTrend, recentAttendance] =
      await Promise.all([
        this.countPenghuni(scopedIds),
        this.todayAttendance(scopedIds),
        this.pendingIzinCount(scopedIds),
        this.attendanceTrend(scopedIds),
        this.recentAttendance(scopedIds, 10),
      ]);

    return {
      totalPenghuni,
      todayAttendance,
      pendingLeaveRequests,
      recentAttendance,
      attendanceTrend,
    };
  }

  // ===================== DASHBOARD PENGHUNI =====================

  async residentDashboard(userId: string) {
    const wib = this.presensiService.getWIBDate(new Date());

    // Presensi hari ini (subuh/malam) — reuse logika PresensiService
    const today = await this.presensiService.getToday(userId);

    // Rekap bulan berjalan (WIB)
    const monthStart = new Date(Date.UTC(wib.getFullYear(), wib.getMonth(), 1));
    const monthEnd = new Date(Date.UTC(wib.getFullYear(), wib.getMonth() + 1, 0, 23, 59, 59, 999));
    const monthGrouped = await this.prisma.presensi.groupBy({
      by: ['status'],
      where: {
        user_id: userId,
        is_demo: false,
        tanggal: { gte: monthStart, lte: monthEnd },
      },
      _count: { _all: true },
    });

    let hadir = 0;
    let izin = 0;
    let alpa = 0;
    for (const g of monthGrouped) {
      const c = g._count._all;
      if (g.status === StatusPresensi.HADIR || g.status === StatusPresensi.TERLAMBAT) hadir += c;
      else if (g.status === StatusPresensi.IZIN || g.status === StatusPresensi.SAKIT) izin += c;
      else if (g.status === StatusPresensi.ALPA) alpa += c;
    }

    // Riwayat presensi & izin terbaru milik sendiri
    const [recentAttendanceRes, recentIzin] = await Promise.all([
      this.presensiService.findMyPresensi(userId, { limit: 5 }),
      this.prisma.pengajuanIzin.findMany({
        where: { user_id: userId },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
    ]);

    return {
      user: { id: userId },
      todayAttendance: {
        subuh: today.subuh,
        malam: today.malam,
        tanggal: today.tanggal,
        settings: [],
      },
      monthSummary: {
        hadir,
        izin,
        alpa,
        total: hadir + izin + alpa,
      },
      recentAttendance: recentAttendanceRes.data,
      recentLeaveRequests: recentIzin.map((i) => ({
        id: i.id,
        userId: i.user_id,
        jenisIzin: i.jenis_izin,
        tanggalMulai: i.tanggal_mulai.toISOString().split('T')[0],
        tanggalSelesai: i.tanggal_selesai.toISOString().split('T')[0],
        alasan: i.alasan,
        status: i.status,
        createdAt: i.createdAt,
      })),
    };
  }
}
