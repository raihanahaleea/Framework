import {
  Injectable,
  BadRequestException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { EnrollFaceDto } from './dto/enroll-face.dto';

export const FACE_MATCH_THRESHOLD = 0.52;

@Injectable()
export class FaceService {
  private readonly logger = new Logger(FaceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private getEncryptionKey(): Buffer {
    const secret =
      this.config.get<string>('FACE_ENCRYPTION_KEY') ||
      this.config.get<string>('JWT_SECRET') ||
      process.env.JWT_SECRET ||
      'sipresma_unand_face_biometric_key_2026';
    return crypto.createHash('sha256').update(secret).digest();
  }

  private encryptEmbedding(descriptor: number[]): string {
    const iv = crypto.randomBytes(12);
    const key = this.getEncryptionKey();
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const plaintext = JSON.stringify(descriptor);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  private decryptEmbedding(payload: string): number[] {
    const parts = payload.split(':');
    if (parts.length !== 3) {
      throw new Error('Format template wajah terenkripsi tidak valid');
    }
    const iv = Buffer.from(parts[0], 'hex');
    const authTag = Buffer.from(parts[1], 'hex');
    const encrypted = Buffer.from(parts[2], 'hex');
    const key = this.getEncryptionKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
    return JSON.parse(decrypted);
  }

  parseDescriptor(raw: unknown): number[] | null {
    if (!raw) return null;
    let arr: unknown = raw;
    if (typeof raw === 'string') {
      try {
        arr = JSON.parse(raw);
      } catch {
        return null;
      }
    }
    if (!Array.isArray(arr) || arr.length !== 128) {
      return null;
    }
    const nums = arr.map((v) => Number(v));
    if (nums.some((n) => !Number.isFinite(n))) {
      return null;
    }
    const norm = Math.sqrt(nums.reduce((sum, n) => sum + n * n, 0));
    if (norm < 0.01) {
      return null;
    }
    return nums;
  }

  euclideanDistance(a: number[], b: number[]): number {
    if (a.length !== b.length) {
      throw new Error('Dimensi vektor wajah tidak cocok');
    }
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      const diff = a[i] - b[i];
      sum += diff * diff;
    }
    return Math.sqrt(sum);
  }

  async getMyStatus(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        nama: true,
        face_registered: true,
        face_registered_at: true,
      },
    });
    if (!user) throw new NotFoundException('Pengguna tidak ditemukan');

    const activeTemplate = await this.prisma.faceTemplate.findFirst({
      where: { user_id: userId, is_active: true },
      orderBy: { registered_at: 'desc' },
      select: {
        id: true,
        model_version: true,
        quality_score: true,
        registered_at: true,
      },
    });

    return {
      faceRegistered: Boolean(user.face_registered && activeTemplate),
      faceRegisteredAt: user.face_registered_at || activeTemplate?.registered_at || null,
      templateId: activeTemplate?.id || null,
      modelVersion: activeTemplate?.model_version || 'face-api-128d-v1',
      threshold: FACE_MATCH_THRESHOLD,
    };
  }

  async enrollFace(userId: string, dto: EnrollFaceDto, ipAddress?: string) {
    const descriptor = this.parseDescriptor(dto.descriptor);
    if (!descriptor) {
      throw new BadRequestException(
        'Data fitur wajah tidak valid. Pastikan wajah Anda terlihat jelas di kamera.',
      );
    }

    const existingActive = await this.prisma.faceTemplate.findFirst({
      where: { user_id: userId, is_active: true },
    });

    if (existingActive) {
      throw new BadRequestException(
        'Wajah Anda sudah terdaftar di sistem. Demi mencegah titip absen, pendaftaran ulang hanya dapat dibuka oleh Administrator.',
      );
    }

    const encrypted = this.encryptEmbedding(descriptor);
    const now = new Date();

    const template = await this.prisma.$transaction(async (tx) => {
      const created = await tx.faceTemplate.create({
        data: {
          user_id: userId,
          embedding_encrypted: encrypted,
          embedding_dim: 128,
          model_version: 'face-api-128d-v1',
          quality_score: dto.qualityScore ?? null,
          is_active: true,
          registration_type: 'INITIAL',
          liveness_passed: dto.livenessPassed ?? true,
          liveness_method: dto.livenessMethod || 'SINGLE_FACE_DETECTION',
          registered_at: now,
        },
      });

      await tx.user.update({
        where: { id: userId },
        data: {
          face_registered: true,
          face_registered_at: now,
        },
      });

      await tx.faceVerificationLog.create({
        data: {
          user_id: userId,
          face_template_id: created.id,
          action_type: 'ENROLL',
          matched: true,
          distance: 0,
          similarity: 100,
          threshold: FACE_MATCH_THRESHOLD,
          liveness_passed: dto.livenessPassed ?? true,
          status: 'SUCCESS',
          reason: 'Pendaftaran wajah awal berhasil',
          ip_address: ipAddress || null,
        },
      });

      return created;
    });

    this.logger.log(`[Face Enrollment] User ${userId} berhasil mendaftarkan wajah (Template ID: ${template.id})`);

    return {
      message: 'Pendaftaran wajah berhasil disimpan! Anda sekarang dapat melakukan presensi.',
      faceRegistered: true,
      faceRegisteredAt: now,
      templateId: template.id,
    };
  }

  async verifyUserFace(
    userId: string,
    rawDescriptor: unknown,
    actionType: 'CHECK_IN_OFFICIAL' | 'CHECK_IN_DEMO',
    ipAddress?: string,
  ): Promise<{ matched: boolean; distance: number; similarity: number; templateId: string; logId: string }> {
    const activeTemplate = await this.prisma.faceTemplate.findFirst({
      where: { user_id: userId, is_active: true },
      orderBy: { registered_at: 'desc' },
    });

    if (!activeTemplate) {
      await this.prisma.faceVerificationLog.create({
        data: {
          user_id: userId,
          action_type: actionType,
          matched: false,
          threshold: FACE_MATCH_THRESHOLD,
          liveness_passed: false,
          status: 'REJECTED_NOT_ENROLLED',
          reason: 'Penghuni belum melakukan pendaftaran wajah',
          ip_address: ipAddress || null,
        },
      });
      throw new BadRequestException(
        'Anda belum melakukan pendaftaran wajah! Silakan daftarkan wajah Anda terlebih dahulu sebelum melakukan presensi.',
      );
    }

    const incoming = this.parseDescriptor(rawDescriptor);
    if (!incoming) {
      await this.prisma.faceVerificationLog.create({
        data: {
          user_id: userId,
          face_template_id: activeTemplate.id,
          action_type: actionType,
          matched: false,
          threshold: FACE_MATCH_THRESHOLD,
          liveness_passed: false,
          status: 'REJECTED_NO_FACE',
          reason: 'Wajah tidak terdeteksi atau descriptor wajah tidak valid pada foto presensi',
          ip_address: ipAddress || null,
        },
      });
      throw new BadRequestException(
        'Wajah tidak terdeteksi pada foto selfie presensi. Pastikan hanya wajah Anda yang terlihat jelas di depan kamera.',
      );
    }

    const enrolled = this.decryptEmbedding(activeTemplate.embedding_encrypted);
    const distance = this.euclideanDistance(enrolled, incoming);
    const similarity = Math.max(0, Math.min(100, Math.round((1 - distance) * 100)));
    const matched = distance <= FACE_MATCH_THRESHOLD;

    const log = await this.prisma.faceVerificationLog.create({
      data: {
        user_id: userId,
        face_template_id: activeTemplate.id,
        action_type: actionType,
        matched,
        distance: Number(distance.toFixed(4)),
        similarity,
        threshold: FACE_MATCH_THRESHOLD,
        liveness_passed: true,
        status: matched ? 'MATCHED' : 'MISMATCH_REJECTED',
        reason: matched
          ? `Wajah cocok (distance=${distance.toFixed(4)} <= ${FACE_MATCH_THRESHOLD})`
          : `Wajah tidak cocok dengan data terdaftar (distance=${distance.toFixed(4)} > ${FACE_MATCH_THRESHOLD})`,
        ip_address: ipAddress || null,
      },
    });

    this.logger.log(
      `[Face Verification] User ${userId} | Action=${actionType} | Distance=${distance.toFixed(4)} | Threshold=${FACE_MATCH_THRESHOLD} | Result=${matched ? 'COCOK' : 'DITOLAK (TITIP ABSEN)'}`,
    );

    if (!matched) {
      throw new BadRequestException(
        `Verifikasi wajah gagal! Wajah pada foto tidak cocok dengan wajah yang terdaftar (skor jarak: ${distance.toFixed(3)}, batas maksimal: ${FACE_MATCH_THRESHOLD}). Presensi ditolak untuk mencegah titip absen.`,
      );
    }

    return {
      matched: true,
      distance: Number(distance.toFixed(4)),
      similarity,
      templateId: activeTemplate.id,
      logId: log.id,
    };
  }

  async attachPresensiToLog(logId: string, presensiId: string) {
    try {
      await this.prisma.faceVerificationLog.update({
        where: { id: logId },
        data: { presensi_id: presensiId },
      });
    } catch {
      // ignore non-critical link failure
    }
  }

  async resetUserFace(adminId: string, targetUserId: string, ipAddress?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!user) throw new NotFoundException('Pengguna tidak ditemukan');

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.faceTemplate.updateMany({
        where: { user_id: targetUserId, is_active: true },
        data: { is_active: false, deactivated_at: now },
      });
      await tx.user.update({
        where: { id: targetUserId },
        data: { face_registered: false, face_registered_at: null },
      });
      await tx.auditLog.create({
        data: {
          actor_id: adminId,
          action: 'FACE_TEMPLATE_RESET',
          entity_type: 'USER',
          entity_id: targetUserId,
          details: { targetUserName: user.nama },
          ip_address: ipAddress || null,
        },
      });
    });

    return { message: `Data wajah ${user.nama} berhasil direset. Penghuni dapat mendaftar ulang.` };
  }
}
