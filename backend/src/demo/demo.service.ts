import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PresensiService } from '../presensi/presensi.service';
import { GeolocationHelper } from '../presensi/helpers/geolocation.helper';
import { Role, StatusPresensi } from '@prisma/client';
import { ActivateDemoDto, CoordinateScenario } from './dto/activate-demo.dto';
import { UpdateDemoConfigDto } from './dto/update-demo-config.dto';
import { DemoCheckInDto } from './dto/demo-check-in.dto';
import { FaceService } from '../face/face.service';
import * as fs from 'fs';
import { join } from 'path';

export interface DemoSessionTarget {
  jenisPresensi: 'SUBUH' | 'MALAM';
  nama: string;
  lokasiNama: string;
  centerLat: number;
  centerLong: number;
  maxRadiusMeters: number;
  jamMulai: string;
  jamSelesai: string;
  startMinutes: number;
  endMinutes: number;
}

@Injectable()
export class DemoService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DemoService.name);
  private expiryTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly presensiService: PresensiService,
    private readonly faceService: FaceService,
  ) {}

  onModuleInit() {
    // Periodically auto-expire demo sessions every 30 seconds
    this.expiryTimer = setInterval(() => {
      this.expireSessionsIfNeeded().catch((err) => {
        this.logger.error('Failed running demo session auto-expiry check:', err);
      });
    }, 30000);
  }

  onModuleDestroy() {
    if (this.expiryTimer) {
      clearInterval(this.expiryTimer);
      this.expiryTimer = null;
    }
  }

  // ===================== ENVIRONMENT GUARD =====================

  isProductionEnv(): boolean {
    return (process.env.NODE_ENV || '').toLowerCase() === 'production';
  }

  private ensureNonProduction() {
    if (this.isProductionEnv()) {
      throw new ForbiddenException(
        'Demo Mode tidak diizinkan aktif pada lingkungan production.',
      );
    }
  }

  // ===================== OFFICIAL TARGETS & PRESETS =====================

  resolveOfficialTarget(jenis: 'SUBUH' | 'MALAM'): DemoSessionTarget {
    if (jenis === 'SUBUH') {
      return {
        jenisPresensi: 'SUBUH',
        nama: 'Presensi Subuh',
        lokasiNama: 'Masjid Nurul Ilmi Universitas Andalas',
        centerLat: this.presensiService.getMniLat(),
        centerLong: this.presensiService.getMniLong(),
        maxRadiusMeters: this.presensiService.getMniRadius(), // 100 m
        jamMulai: '04:30',
        jamSelesai: '07:00',
        startMinutes: 4 * 60 + 30, // 270
        endMinutes: 7 * 60, // 420
      };
    }

    return {
      jenisPresensi: 'MALAM',
      nama: 'Presensi Malam',
      lokasiNama: 'Asrama Universitas Andalas',
      centerLat: this.presensiService.getAsramaLat(),
      centerLong: this.presensiService.getAsramaLong(),
      maxRadiusMeters: this.presensiService.getAsramaRadius(), // 200 m
      jamMulai: '21:00',
      jamSelesai: '23:00',
      startMinutes: 21 * 60, // 1260
      endMinutes: 23 * 60, // 1380
    };
  }

  private offsetLatByMeters(lat: number, meters: number): number {
    const R = 6371000;
    const deltaLatRad = meters / R;
    return Number((lat + (deltaLatRad * 180) / Math.PI).toFixed(8));
  }

  getPresetScenarios(jenis: 'SUBUH' | 'MALAM') {
    const target = this.resolveOfficialTarget(jenis);
    const insideMeters = jenis === 'SUBUH' ? 15 : 25;
    const boundaryMeters = target.maxRadiusMeters - 0.4; // e.g., 99.6m (rounds to 100m, <= 100m) / 199.6m (rounds to 200m, <= 200m)
    const outsideMeters = target.maxRadiusMeters + 60; // e.g., 160m / 260m
    const farMeters = 1250; // > 1 km away

    return [
      {
        key: 'INSIDE_RADIUS' as CoordinateScenario,
        label: `Dalam Radius (${insideMeters} m dari ${jenis === 'SUBUH' ? 'MNI' : 'Asrama'})`,
        description: `Koordinat simulasi berada aman di dalam batas radius ${target.maxRadiusMeters} m.`,
        lat: this.offsetLatByMeters(target.centerLat, insideMeters),
        long: target.centerLong,
        expectedValid: true,
      },
      {
        key: 'ON_BOUNDARY' as CoordinateScenario,
        label: `Tepat di Batas Radius (~${target.maxRadiusMeters} m)`,
        description: `Menguji batas maksimum toleransi tepat di tepi radius ${target.maxRadiusMeters} m.`,
        lat: this.offsetLatByMeters(target.centerLat, boundaryMeters),
        long: target.centerLong,
        expectedValid: true,
      },
      {
        key: 'OUTSIDE_RADIUS' as CoordinateScenario,
        label: `Di Luar Radius (~${outsideMeters} m)`,
        description: `Melebihi radius ${target.maxRadiusMeters} m, sistem harus menolak presensi.`,
        lat: this.offsetLatByMeters(target.centerLat, outsideMeters),
        long: target.centerLong,
        expectedValid: false,
      },
      {
        key: 'FAR_AWAY' as CoordinateScenario,
        label: `Lokasi Sangat Jauh (~${farMeters} m / Luar Kampus)`,
        description: `Berjarak jauh (>1 km) dari titik pusat, sistem wajib menolak presensi.`,
        lat: this.offsetLatByMeters(target.centerLat, farMeters),
        long: target.centerLong,
        expectedValid: false,
      },
    ];
  }

  private resolveSimulatedCoordinates(
    jenis: 'SUBUH' | 'MALAM',
    scenario?: CoordinateScenario,
    customLat?: number,
    customLong?: number,
  ): { scenario: CoordinateScenario; lat: number; long: number } {
    const chosenScenario: CoordinateScenario = scenario || 'INSIDE_RADIUS';

    if (chosenScenario === 'CUSTOM') {
      if (
        customLat === undefined ||
        customLong === undefined ||
        isNaN(customLat) ||
        isNaN(customLong)
      ) {
        throw new BadRequestException(
          'Koordinat custom (simulatedLat dan simulatedLong) wajib diisi untuk skenario CUSTOM',
        );
      }
      return { scenario: 'CUSTOM', lat: customLat, long: customLong };
    }

    const presets = this.getPresetScenarios(jenis);
    const matched = presets.find((p) => p.key === chosenScenario) || presets[0];
    return {
      scenario: matched.key,
      lat: matched.lat,
      long: matched.long,
    };
  }

  private evaluateScheduleTime(jenis: 'SUBUH' | 'MALAM', simulatedTime: string) {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(simulatedTime);
    if (!match) {
      return { valid: false, totalMinutes: -1 };
    }
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    const totalMinutes = hours * 60 + minutes;
    const target = this.resolveOfficialTarget(jenis);
    const valid = totalMinutes >= target.startMinutes && totalMinutes <= target.endMinutes;
    return { valid, totalMinutes };
  }

  private async logAudit(
    actorId: string | null,
    action: string,
    entityType: string,
    entityId: string | null,
    details?: any,
    ipAddress?: string,
  ) {
    try {
      await this.prisma.auditLog.create({
        data: {
          actor_id: actorId,
          action,
          entity_type: entityType,
          entity_id: entityId,
          details: details ?? undefined,
          ip_address: ipAddress || null,
        },
      });
    } catch (err) {
      this.logger.warn(`Gagal menulis AuditLog (${action}): ${err}`);
    }
  }

  // ===================== SESSION LIFECYCLE =====================

  async expireSessionsIfNeeded() {
    const now = new Date();
    const expiredSessions = await this.prisma.demoSession.findMany({
      where: {
        is_active: true,
        expires_at: { lte: now },
      },
    });

    for (const s of expiredSessions) {
      await this.prisma.demoSession.update({
        where: { id: s.id },
        data: {
          is_active: false,
          deactivated_at: s.expires_at,
          end_reason: 'EXPIRED_AUTO',
        },
      });

      await this.logAudit(
        s.activated_by_id,
        'DEMO_AUTO_EXPIRE',
        'DEMO_SESSION',
        s.id,
        {
          reason: 'Batas durasi sesi Demo Mode telah tercapai',
          expiredAt: s.expires_at.toISOString(),
        },
      );
      this.logger.log(`[Demo Mode] Sesi ${s.id} otomatis berakhir karena melewati batas waktu.`);
    }
  }

  private async getActiveSessionInternal() {
    await this.expireSessionsIfNeeded();
    return this.prisma.demoSession.findFirst({
      where: { is_active: true },
      orderBy: { activated_at: 'desc' },
      include: {
        activated_by: { select: { id: true, nama: true, email: true, role: true } },
      },
    });
  }

  async activate(adminId: string, dto: ActivateDemoDto, ipAddress?: string) {
    this.ensureNonProduction();
    await this.expireSessionsIfNeeded();

    const now = new Date();
    // Deactivate any previously active session cleanly
    const activeExisting = await this.prisma.demoSession.findMany({
      where: { is_active: true },
    });
    for (const prev of activeExisting) {
      await this.prisma.demoSession.update({
        where: { id: prev.id },
        data: {
          is_active: false,
          deactivated_by_id: adminId,
          deactivated_at: now,
          end_reason: 'REPLACED_BY_NEW_SESSION',
        },
      });
    }

    const jenis: 'SUBUH' | 'MALAM' = dto.jenisPresensi || 'SUBUH';
    const defaultTime = jenis === 'SUBUH' ? '05:15' : '21:30';
    const simulatedTime = dto.simulatedTime || defaultTime;
    const durationMinutes = dto.durationMinutes ?? 60;
    const expiresAt = new Date(now.getTime() + durationMinutes * 60000);

    const coords = this.resolveSimulatedCoordinates(
      jenis,
      dto.coordinateScenario,
      dto.simulatedLat,
      dto.simulatedLong,
    );

    const created = await this.prisma.demoSession.create({
      data: {
        is_active: true,
        activated_by_id: adminId,
        activated_at: now,
        expires_at: expiresAt,
        duration_minutes: durationMinutes,
        jenis_presensi: jenis,
        simulated_time: simulatedTime,
        simulated_lat: coords.lat,
        simulated_long: coords.long,
        coordinate_scenario: coords.scenario,
        allow_penghuni: dto.allowPenghuni ?? true,
        allow_fasil: dto.allowFasil ?? true,
        notes: dto.notes || null,
      },
      include: {
        activated_by: { select: { id: true, nama: true, email: true } },
      },
    });

    await this.logAudit(
      adminId,
      'DEMO_ACTIVATE',
      'DEMO_SESSION',
      created.id,
      {
        jenisPresensi: jenis,
        simulatedTime,
        simulatedLat: coords.lat,
        simulatedLong: coords.long,
        coordinateScenario: coords.scenario,
        durationMinutes,
        allowPenghuni: created.allow_penghuni,
        allowFasil: created.allow_fasil,
      },
      ipAddress,
    );

    this.logger.log(`[Demo Mode] Diaktifkan oleh Admin ${adminId} (Sesi ID: ${created.id}, Durasi: ${durationMinutes} m)`);
    return this.formatSessionSummary(created);
  }

  async updateConfig(adminId: string, dto: UpdateDemoConfigDto, ipAddress?: string) {
    this.ensureNonProduction();
    const active = await this.getActiveSessionInternal();
    if (!active) {
      throw new BadRequestException(
        'Tidak ada sesi Demo Mode yang aktif. Silakan aktifkan Demo Mode terlebih dahulu.',
      );
    }

    const jenis: 'SUBUH' | 'MALAM' =
      dto.jenisPresensi || (active.jenis_presensi as 'SUBUH' | 'MALAM') || 'SUBUH';
    const simulatedTime = dto.simulatedTime ?? active.simulated_time;

    const scenarioChanged = dto.coordinateScenario !== undefined;
    const jenisChanged = dto.jenisPresensi !== undefined && dto.jenisPresensi !== active.jenis_presensi;
    const customCoordsProvided = dto.simulatedLat !== undefined && dto.simulatedLong !== undefined;

    let coords = {
      scenario: active.coordinate_scenario as CoordinateScenario,
      lat: active.simulated_lat,
      long: active.simulated_long,
    };

    if (scenarioChanged || jenisChanged || customCoordsProvided) {
      const targetScenario: CoordinateScenario = customCoordsProvided && !dto.coordinateScenario
        ? 'CUSTOM'
        : (dto.coordinateScenario || (active.coordinate_scenario as CoordinateScenario));

      coords = this.resolveSimulatedCoordinates(
        jenis,
        targetScenario,
        dto.simulatedLat ?? active.simulated_lat,
        dto.simulatedLong ?? active.simulated_long,
      );
    }

    const durationMinutes = dto.durationMinutes ?? active.duration_minutes;
    const expiresAt =
      dto.durationMinutes !== undefined
        ? new Date(Date.now() + durationMinutes * 60000)
        : active.expires_at;

    const updated = await this.prisma.demoSession.update({
      where: { id: active.id },
      data: {
        jenis_presensi: jenis,
        simulated_time: simulatedTime,
        simulated_lat: coords.lat,
        simulated_long: coords.long,
        coordinate_scenario: coords.scenario,
        duration_minutes: durationMinutes,
        expires_at: expiresAt,
        allow_penghuni: dto.allowPenghuni ?? active.allow_penghuni,
        allow_fasil: dto.allowFasil ?? active.allow_fasil,
        notes: dto.notes !== undefined ? dto.notes : active.notes,
      },
      include: {
        activated_by: { select: { id: true, nama: true, email: true } },
      },
    });

    await this.logAudit(
      adminId,
      'DEMO_CONFIG_UPDATE',
      'DEMO_SESSION',
      updated.id,
      {
        jenisPresensi: jenis,
        simulatedTime,
        simulatedLat: coords.lat,
        simulatedLong: coords.long,
        coordinateScenario: coords.scenario,
        durationMinutes,
        allowPenghuni: updated.allow_penghuni,
        allowFasil: updated.allow_fasil,
      },
      ipAddress,
    );

    return this.formatSessionSummary(updated);
  }

  async deactivate(adminId: string, ipAddress?: string) {
    this.ensureNonProduction();
    const active = await this.getActiveSessionInternal();
    if (!active) {
      throw new BadRequestException('Tidak ada sesi Demo Mode yang sedang aktif.');
    }

    const now = new Date();
    const updated = await this.prisma.demoSession.update({
      where: { id: active.id },
      data: {
        is_active: false,
        deactivated_by_id: adminId,
        deactivated_at: now,
        end_reason: 'MANUAL_ADMIN',
      },
      include: {
        activated_by: { select: { id: true, nama: true, email: true } },
        deactivated_by: { select: { id: true, nama: true, email: true } },
      },
    });

    await this.logAudit(
      adminId,
      'DEMO_DEACTIVATE',
      'DEMO_SESSION',
      updated.id,
      {
        deactivatedAt: now.toISOString(),
        endReason: 'MANUAL_ADMIN',
      },
      ipAddress,
    );

    this.logger.log(`[Demo Mode] Dinonaktifkan secara manual oleh Admin ${adminId} (Sesi ID: ${updated.id})`);
    return this.formatSessionSummary(updated);
  }

  // ===================== STATUS & EVALUATION PREVIEW =====================

  private formatSessionSummary(session: any) {
    const subuhTarget = this.resolveOfficialTarget('SUBUH');
    const malamTarget = this.resolveOfficialTarget('MALAM');

    const evalFor = (target: DemoSessionTarget) => {
      const dist = GeolocationHelper.distanceMeters(
        session.simulated_lat,
        session.simulated_long,
        target.centerLat,
        target.centerLong,
      );
      const timeEval = this.evaluateScheduleTime(target.jenisPresensi, session.simulated_time);
      return {
        jenisPresensi: target.jenisPresensi,
        nama: target.nama,
        lokasiNama: target.lokasiNama,
        centerLat: target.centerLat,
        centerLong: target.centerLong,
        maxRadiusMeters: target.maxRadiusMeters,
        jadwalStr: `${target.jamMulai}–${target.jamSelesai} WIB`,
        distanceMeters: Math.round(dist),
        exactDistanceMeters: Number(dist.toFixed(2)),
        gpsValid: dist <= target.maxRadiusMeters,
        timeValid: timeEval.valid,
      };
    };

    const remainingSeconds = session.is_active
      ? Math.max(0, Math.floor((new Date(session.expires_at).getTime() - Date.now()) / 1000))
      : 0;

    return {
      id: session.id,
      isActive: session.is_active,
      activatedAt: session.activated_at,
      deactivatedAt: session.deactivated_at,
      expiresAt: session.expires_at,
      remainingSeconds,
      durationMinutes: session.duration_minutes,
      endReason: session.end_reason,
      jenisPresensi: session.jenis_presensi,
      simulatedTime: session.simulated_time,
      simulatedLat: session.simulated_lat,
      simulatedLong: session.simulated_long,
      coordinateScenario: session.coordinate_scenario,
      allowPenghuni: session.allow_penghuni,
      allowFasil: session.allow_fasil,
      notes: session.notes,
      activatedBy: session.activated_by
        ? { id: session.activated_by.id, name: session.activated_by.nama, email: session.activated_by.email }
        : null,
      deactivatedBy: session.deactivated_by
        ? { id: session.deactivated_by.id, name: session.deactivated_by.nama, email: session.deactivated_by.email }
        : null,
      evaluations: {
        SUBUH: evalFor(subuhTarget),
        MALAM: evalFor(malamTarget),
      },
    };
  }

  async getStatus(userId: string, userRole: string) {
    if (this.isProductionEnv()) {
      return {
        allowedInEnvironment: false,
        isActive: false,
        hasPermission: false,
        session: null,
        message: 'Demo Mode dinonaktifkan di lingkungan production.',
      };
    }

    const active = await this.getActiveSessionInternal();
    const presets = {
      SUBUH: this.getPresetScenarios('SUBUH'),
      MALAM: this.getPresetScenarios('MALAM'),
    };

    if (!active) {
      return {
        allowedInEnvironment: true,
        isActive: false,
        hasPermission: false,
        session: null,
        myDemoRecords: { SUBUH: null, MALAM: null },
        presets: userRole === Role.ADMIN ? presets : undefined,
      };
    }

    const hasPermission =
      userRole === Role.ADMIN ||
      (userRole === Role.PENGHUNI && active.allow_penghuni) ||
      (userRole === Role.PENGURUS && active.allow_fasil);

    // Fetch current user's successful demo check-ins in this active session
    const myRecords = await this.prisma.presensi.findMany({
      where: {
        user_id: userId,
        is_demo: true,
        demo_session_id: active.id,
      },
      orderBy: { waktu: 'desc' },
    });

    const subuhDone = myRecords.find((r) => r.jenis_presensi === 'SUBUH') || null;
    const malamDone = myRecords.find((r) => r.jenis_presensi === 'MALAM') || null;

    return {
      allowedInEnvironment: true,
      isActive: true,
      hasPermission,
      session: hasPermission ? this.formatSessionSummary(active) : null,
      myDemoRecords: hasPermission
        ? {
            SUBUH: subuhDone,
            MALAM: malamDone,
          }
        : { SUBUH: null, MALAM: null },
      presets: userRole === Role.ADMIN ? presets : undefined,
    };
  }

  // ===================== DEMO CHECK-IN EXECUTION =====================

  private safeRemoveUploadedFile(fotoPath: string | null) {
    if (!fotoPath) return;
    try {
      const relativePath = fotoPath.replace(/^\/+/, '');
      const fullPath = join(process.cwd(), relativePath);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    } catch {
      // ignore cleanup failure
    }
  }

  async demoCheckIn(
    userId: string,
    userRole: string,
    dto: DemoCheckInDto,
    fotoPath: string | null,
    ipAddress?: string,
  ) {
    if (this.isProductionEnv()) {
      this.safeRemoveUploadedFile(fotoPath);
      throw new ForbiddenException('Demo Mode dilarang pada lingkungan production.');
    }

    const active = await this.getActiveSessionInternal();
    if (!active) {
      this.safeRemoveUploadedFile(fotoPath);
      await this.logAudit(
        userId,
        'DEMO_CHECK_IN_REJECTED_INACTIVE',
        'DEMO_PRESENSI',
        null,
        { reason: 'Sesi Demo Mode tidak aktif atau sudah berakhir' },
        ipAddress,
      );
      throw new ForbiddenException(
        'Demo Mode sedang tidak aktif atau sesi pengujian telah berakhir. Hubungi Admin untuk mengaktifkan sesi demo.',
      );
    }

    const hasPermission =
      userRole === Role.ADMIN ||
      (userRole === Role.PENGHUNI && active.allow_penghuni) ||
      (userRole === Role.PENGURUS && active.allow_fasil);

    if (!hasPermission) {
      this.safeRemoveUploadedFile(fotoPath);
      await this.logAudit(
        userId,
        'DEMO_ACCESS_DENIED',
        'DEMO_PRESENSI',
        active.id,
        { userRole, reason: 'Role tidak diizinkan dalam sesi Demo Mode saat ini' },
        ipAddress,
      );
      throw new ForbiddenException(
        'Akun Anda tidak memiliki izin melakukan simulasi presensi pada sesi Demo Mode saat ini.',
      );
    }

    // Simulated coordinates & simulated time MUST come strictly from Admin's DemoSession (no user override)
    const jenis: 'SUBUH' | 'MALAM' =
      dto.jenisPresensi || (active.jenis_presensi as 'SUBUH' | 'MALAM') || 'SUBUH';
    const target = this.resolveOfficialTarget(jenis);

    const simLat = active.simulated_lat;
    const simLong = active.simulated_long;
    const simTime = active.simulated_time;

    // 1. Evaluate Haversine GPS distance against official target coordinates & radius
    const distance = GeolocationHelper.distanceMeters(
      simLat,
      simLong,
      target.centerLat,
      target.centerLong,
    );
    const gpsValid = distance <= target.maxRadiusMeters;

    // 2. Evaluate simulated time against official schedule (WIB)
    const timeEval = this.evaluateScheduleTime(jenis, simTime);
    const timeValid = timeEval.valid;

    // 3. Evaluate uploaded selfie photo
    const photoValid = Boolean(fotoPath);

    // Check duplicate successful demo check-in in this demo session
    const duplicate = await this.prisma.presensi.findFirst({
      where: {
        user_id: userId,
        is_demo: true,
        demo_session_id: active.id,
        jenis_presensi: jenis,
        status: StatusPresensi.HADIR,
      },
    });

    if (duplicate) {
      this.safeRemoveUploadedFile(fotoPath);
      throw new BadRequestException(
        `Presensi DEMO sesi ${jenis} pada sesi pengujian ini sudah pernah Anda kirimkan.`,
      );
    }

    // Build clear rejection reason if any rule fails
    const reasons: string[] = [];
    if (!photoValid) {
      reasons.push('Foto selfie bukti presensi tidak tersedia.');
    }
    if (!timeValid) {
      reasons.push(
        `Waktu simulasi (${simTime} WIB) berada di luar jadwal resmi ${target.nama} (${target.jamMulai}–${target.jamSelesai} WIB).`,
      );
    }
    if (!gpsValid) {
      reasons.push(
        `Koordinat simulasi berada di luar radius ${target.lokasiNama} (jarak: ${Math.round(distance)} m, maksimal: ${target.maxRadiusMeters} m).`,
      );
    }

    // 4. Evaluasi Verifikasi Wajah (Anti-Titip-Absen) untuk Penghuni atau jika faceDescriptor dikirim
    let faceValid = true;
    let faceDistance: number | null = null;
    let faceLogId: string | null = null;
    if (photoValid && (userRole === Role.PENGHUNI || dto.faceDescriptor !== undefined)) {
      try {
        const verified = await this.faceService.verifyUserFace(
          userId,
          dto.faceDescriptor,
          'CHECK_IN_DEMO',
          ipAddress,
        );
        faceDistance = verified.distance;
        faceLogId = verified.logId;
      } catch (faceErr: any) {
        faceValid = false;
        reasons.push(faceErr?.message || 'Verifikasi wajah gagal.');
      }
    }

    const isSuccess = photoValid && timeValid && gpsValid && faceValid;

    this.logger.log(`==================== [DEMO MODE PRESENSI ${jenis}] ====================`);
    this.logger.log(`Session ID         : ${active.id} | User: ${userId} (${userRole})`);
    this.logger.log(`Koordinat Simulasi : ${simLat.toFixed(6)}, ${simLong.toFixed(6)} (${active.coordinate_scenario})`);
    this.logger.log(`Target Resmi       : ${target.lokasiNama} (${target.centerLat.toFixed(6)}, ${target.centerLong.toFixed(6)})`);
    this.logger.log(`Jarak Haversine    : ${distance.toFixed(2)} m / Maks: ${target.maxRadiusMeters} m -> ${gpsValid ? 'LOLOS' : 'GAGAL'}`);
    this.logger.log(`Waktu Simulasi WIB : ${simTime} WIB (${target.jamMulai}-${target.jamSelesai}) -> ${timeValid ? 'LOLOS' : 'GAGAL'}`);
    this.logger.log(`Bukti Foto Selfie  : ${photoValid ? fotoPath : 'TIDAK ADA'} -> ${photoValid ? 'LOLOS' : 'GAGAL'}`);
    this.logger.log(`Hasil Akhir Demo   : ${isSuccess ? 'BERHASIL' : 'DITOLAK'}`);
    this.logger.log(`========================================================================`);

    // Always record attempt in DemoAttempt for Admin monitoring
    const attempt = await this.prisma.demoAttempt.create({
      data: {
        demo_session_id: active.id,
        user_id: userId,
        jenis_presensi: jenis,
        target_lokasi: target.lokasiNama,
        simulated_lat: simLat,
        simulated_long: simLong,
        simulated_time: simTime,
        distance_meters: Math.round(distance),
        max_radius_meters: target.maxRadiusMeters,
        gps_valid: gpsValid,
        time_valid: timeValid,
        photo_valid: photoValid,
        foto_wajah: fotoPath,
        final_status: isSuccess ? 'BERHASIL' : 'DITOLAK',
        rejection_reason: reasons.length > 0 ? reasons.join(' ') : null,
      },
    });

    if (!isSuccess) {
      await this.logAudit(
        userId,
        'DEMO_CHECK_IN_REJECTED',
        'DEMO_ATTEMPT',
        attempt.id,
        {
          demoSessionId: active.id,
          jenisPresensi: jenis,
          gpsValid,
          timeValid,
          photoValid,
          distanceMeters: Math.round(distance),
          reasons,
        },
        ipAddress,
      );
      throw new BadRequestException(`[DEMO DITOLAK] ${reasons.join(' ')}`);
    }

    // Save valid Demo Presensi record (explicitly marked is_demo: true)
    const now = new Date();
    const wibDate = this.presensiService.getWIBDate(now);
    const todayStart = new Date(Date.UTC(wibDate.getFullYear(), wibDate.getMonth(), wibDate.getDate(), 0, 0, 0));

    const keterangan = `[DEMO] [${jenis}] [Simulasi Lokasi: ${target.lokasiNama} | Waktu Simulasi: ${simTime} WIB]${dto.keterangan ? ' ' + dto.keterangan : ''}`;

    const createdPresensi = await this.prisma.presensi.create({
      data: {
        user_id: userId,
        tanggal: todayStart,
        waktu: now,
        lat: simLat,
        long: simLong,
        jarak_meter: Math.round(distance),
        status: StatusPresensi.HADIR,
        foto_wajah: fotoPath!,
        keterangan,
        jenis_presensi: jenis,
        lokasi: target.lokasiNama,
        is_demo: true,
        demo_session_id: active.id,
        is_simulated_gps: true,
        is_simulated_time: true,
        simulated_time: simTime,
        face_verified: Boolean(faceLogId),
        face_distance: faceDistance,
        liveness_passed: Boolean(faceLogId),
      },
    });

    if (faceLogId) {
      await this.faceService.attachPresensiToLog(faceLogId, createdPresensi.id);
    }

    await this.prisma.demoAttempt.update({
      where: { id: attempt.id },
      data: { presensi_id: createdPresensi.id },
    });

    await this.logAudit(
      userId,
      'DEMO_CHECK_IN_SUCCESS',
      'DEMO_PRESENSI',
      createdPresensi.id,
      {
        demoSessionId: active.id,
        jenisPresensi: jenis,
        distanceMeters: Math.round(distance),
        simulatedTime: simTime,
      },
      ipAddress,
    );

    return {
      ...createdPresensi,
      isDemo: true,
      demoSessionId: active.id,
      isSimulatedGps: true,
      isSimulatedTime: true,
      simulatedTime: simTime,
      jenisPresensi: jenis,
      lokasi: target.lokasiNama,
      jarakMeter: Math.round(distance),
      fotoWajah: fotoPath,
    };
  }

  // ===================== ADMIN DEMO MONITORING =====================

  async getMonitoring(query?: any) {
    await this.expireSessionsIfNeeded();

    const active = await this.prisma.demoSession.findFirst({
      where: { is_active: true },
      orderBy: { activated_at: 'desc' },
      include: {
        activated_by: { select: { id: true, nama: true, email: true } },
      },
    });

    const sessionIdFilter = query?.sessionId || undefined;
    const attemptWhere: any = sessionIdFilter ? { demo_session_id: sessionIdFilter } : {};
    const presensiWhere: any = {
      is_demo: true,
      ...(sessionIdFilter ? { demo_session_id: sessionIdFilter } : {}),
      ...(query?.jenisPresensi ? { jenis_presensi: query.jenisPresensi.toUpperCase() } : {}),
    };

    const [attempts, demoPresensiList, sessionHistory, auditLogs] = await Promise.all([
      this.prisma.demoAttempt.findMany({
        where: attemptWhere,
        take: 50,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              nama: true,
              nim: true,
              role: true,
              kamar: { include: { gedung: true } },
            },
          },
          demo_session: {
            select: { id: true, coordinate_scenario: true, activated_at: true },
          },
        },
      }),
      this.prisma.presensi.findMany({
        where: presensiWhere,
        take: 50,
        orderBy: { waktu: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              nama: true,
              nim: true,
              role: true,
              kamar: { include: { gedung: true } },
            },
          },
        },
      }),
      this.prisma.demoSession.findMany({
        take: 15,
        orderBy: { activated_at: 'desc' },
        include: {
          activated_by: { select: { id: true, nama: true, email: true } },
          deactivated_by: { select: { id: true, nama: true, email: true } },
          _count: { select: { attempts: true, presensi: true } },
        },
      }),
      this.prisma.auditLog.findMany({
        where: {
          OR: [
            { entity_type: { startsWith: 'DEMO' } },
            { action: { startsWith: 'DEMO' } },
          ],
        },
        take: 30,
        orderBy: { createdAt: 'desc' },
        include: {
          actor: { select: { id: true, nama: true, email: true, role: true } },
        },
      }),
    ]);

    const currentScopeAttempts = active
      ? attempts.filter((a) => a.demo_session_id === active.id)
      : attempts;

    const uniqueParticipants = new Set(currentScopeAttempts.map((a) => a.user_id)).size;
    const successCount = currentScopeAttempts.filter((a) => a.final_status === 'BERHASIL').length;
    const rejectedCount = currentScopeAttempts.filter((a) => a.final_status === 'DITOLAK').length;

    return {
      isProduction: this.isProductionEnv(),
      activeSession: active ? this.formatSessionSummary(active) : null,
      stats: {
        totalParticipants: uniqueParticipants,
        totalAttempts: currentScopeAttempts.length,
        acceptedCount: successCount,
        rejectedCount,
        totalDemoPresensi: demoPresensiList.length,
      },
      attempts: attempts.map((a) => ({
        id: a.id,
        demoSessionId: a.demo_session_id,
        presensiId: a.presensi_id,
        jenisPresensi: a.jenis_presensi,
        targetLokasi: a.target_lokasi,
        simulatedLat: a.simulated_lat,
        simulatedLong: a.simulated_long,
        simulatedTime: a.simulated_time,
        distanceMeters: a.distance_meters,
        maxRadiusMeters: a.max_radius_meters,
        gpsValid: a.gps_valid,
        timeValid: a.time_valid,
        photoValid: a.photo_valid,
        fotoWajah: a.foto_wajah,
        finalStatus: a.final_status,
        rejectionReason: a.rejection_reason,
        createdAt: a.createdAt,
        user: {
          id: a.user.id,
          name: a.user.nama,
          nim: a.user.nim,
          role: a.user.role === 'PENGURUS' ? 'FASIL' : a.user.role,
          gedung: a.user.kamar?.gedung ? { nama: a.user.kamar.gedung.nama } : null,
          kamar: a.user.kamar ? { nama: a.user.kamar.no_kamar } : null,
        },
      })),
      demoPresensi: demoPresensiList.map((d) => ({
        ...d,
        latitude: d.lat,
        longitude: d.long,
        jarakMeter: d.jarak_meter,
        fotoWajah: d.foto_wajah,
        jenisPresensi: d.jenis_presensi || 'SUBUH',
        lokasi: d.lokasi || '-',
        isDemo: true,
        isSimulatedGps: d.is_simulated_gps,
        isSimulatedTime: d.is_simulated_time,
        simulatedTime: d.simulated_time,
        tanggalPresensi: d.tanggal.toISOString().split('T')[0],
        user: {
          id: d.user.id,
          name: d.user.nama,
          nim: d.user.nim,
          role: d.user.role === 'PENGURUS' ? 'FASIL' : d.user.role,
          gedung: d.user.kamar?.gedung ? { nama: d.user.kamar.gedung.nama } : null,
          kamar: d.user.kamar ? { nama: d.user.kamar.no_kamar } : null,
        },
      })),
      sessionHistory: sessionHistory.map((s) => ({
        ...this.formatSessionSummary(s),
        attemptCount: s._count.attempts,
        presensiCount: s._count.presensi,
      })),
      auditLogs: auditLogs.map((l) => ({
        id: l.id,
        action: l.action,
        entityType: l.entity_type,
        entityId: l.entity_id,
        details: l.details,
        ipAddress: l.ip_address,
        createdAt: l.createdAt,
        actor: l.actor
          ? {
              id: l.actor.id,
              name: l.actor.nama,
              email: l.actor.email,
              role: l.actor.role === 'PENGURUS' ? 'FASIL' : l.actor.role,
            }
          : null,
      })),
    };
  }

  async getMyHistory(userId: string, query?: any) {
    const page = Number(query?.page || 1);
    const limit = Number(query?.limit || 10);
    const skip = (page - 1) * limit;

    const where: any = {
      user_id: userId,
      is_demo: true,
    };
    if (query?.jenisPresensi) {
      where.jenis_presensi = query.jenisPresensi.toUpperCase();
    }

    const [total, records] = await Promise.all([
      this.prisma.presensi.count({ where }),
      this.prisma.presensi.findMany({
        where,
        skip,
        take: limit,
        orderBy: { waktu: 'desc' },
      }),
    ]);

    const formatted = records.map((d) => ({
      ...d,
      latitude: d.lat,
      longitude: d.long,
      jarakMeter: d.jarak_meter,
      fotoWajah: d.foto_wajah,
      jenisPresensi: d.jenis_presensi || 'SUBUH',
      lokasi: d.lokasi || '-',
      isDemo: true,
      isSimulatedGps: d.is_simulated_gps,
      isSimulatedTime: d.is_simulated_time,
      simulatedTime: d.simulated_time,
      tanggalPresensi: d.tanggal.toISOString().split('T')[0],
    }));

    return {
      data: formatted,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }
}
