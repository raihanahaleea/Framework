// ===== ENUMS =====
export type Role = 'PENGHUNI' | 'FASIL' | 'ADMIN';
export type JenisPresensi = 'SUBUH' | 'MALAM';
export type StatusPresensi = 'HADIR' | 'IZIN' | 'ALPA';
export type StatusPengajuanIzin = 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK';
export type JenisKelamin = 'LAKI_LAKI' | 'PEREMPUAN';

// ===== USER =====
export interface User {
  id: string;
  name: string;
  nim?: string | null;
  asal?: string | null;
  jenisKelamin?: JenisKelamin | null;
  email: string;
  role: Role;
  isActive: boolean;
  mustChangePassword: boolean;
  username?: string | null;
  noHp?: string | null;
  userCode?: string | null;
  jabatan?: string | null;
  foto?: string | null;
  gedungId?: string | null;
  kamarId?: string | null;
  gedung?: { id: string; nama: string; kode?: string; kategori?: 'PUTRA' | 'PUTRI' } | null;
  kamar?: { id: string; nama: string; nomorLantai?: number } | null;
  cakupanGedung?: { id: string; gedung: { id: string; nama: string } }[];
  createdAt: string;
  updatedAt?: string;
}

// ===== AUTH =====
export interface LoginRequest {
  identifier: string;
  email?: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface AuthState {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
}

// ===== GEDUNG =====
export interface Gedung {
  id: string;
  kode?: string;
  nama: string;
  kategori?: 'PUTRA' | 'PUTRI';
  gender?: 'LAKI_LAKI' | 'PEREMPUAN';
  latitude: number;
  longitude: number;
  radiusPresensi: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { kamar: number; users: number; lantai?: number };
  kamar?: Kamar[];
}

// ===== LANTAI & BLOK =====
export interface Lantai {
  id: string;
  gedung_id: string;
  nomor: number;
  nama?: string | null;
  gedung?: { id: string; nama: string; kode?: string };
  blok?: Blok[];
  _count?: { kamar: number; blok: number };
}

export interface Blok {
  id: string;
  lantai_id: string;
  kode: string;
  nama?: string | null;
  lantai?: {
    id: string;
    nomor: number;
    gedung?: { id: string; nama: string; kode?: string };
  };
  _count?: { kamar: number };
}

// ===== KAMAR =====
export interface Kamar {
  id: string;
  noKamar?: string;
  nama: string;
  nomorLantai: number | null;
  kapasitas: number;
  gedungId: string;
  lantaiId?: string;
  blokId?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  gedung?: { id: string; nama: string; kode?: string };
  lantai?: { id: string; nomor: number; nama?: string | null } | null;
  blok?: { id: string; kode: string; nama?: string | null } | null;
  sisaKapasitas?: number;
  _count?: { users: number };
  users?: User[];
}

// ===== PRESENSI =====
export interface Presensi {
  id: string;
  userId: string;
  tanggalPresensi: string;
  jenisPresensi: JenisPresensi;
  lokasi?: string;
  waktu: string;
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  jarakMeter?: number | null;
  jarak_meter?: number | null;
  fotoWajah?: string | null;
  foto_wajah?: string | null;
  status: StatusPresensi;
  keterangan?: string | null;
  createdAt: string;
  user?: {
    id: string;
    name: string;
    nim?: string;
    gedung?: { nama: string };
    kamar?: { nama: string };
  };
}

export interface TodayAttendance {
  subuh: Presensi | null;
  malam: Presensi | null;
  tanggal: string;
  settings: AttendanceSetting[];
}

export interface CheckInRequest {
  jenisPresensi: JenisPresensi;
  latitude: number;
  longitude: number;
  accuracy?: number;
  foto_wajah?: File | Blob;
  jarakMeter?: number;
}

// ===== PENGAJUAN IZIN =====
export interface PengajuanIzin {
  id: string;
  userId: string;
  jenisIzin: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  alasan: string;
  keterangan?: string | null;
  status: StatusPengajuanIzin;
  catatanFasil?: string | null;
  diprosesOleh?: string | null;
  waktuKeputusan?: string | null;
  createdAt: string;
  updatedAt: string;
  user?: { id: string; name: string; nim?: string };
  fasil?: { id: string; name: string };
  lampiran?: LampiranIzin[];
}

export interface LampiranIzin {
  id: string;
  pengajuanIzinId: string;
  namaAsli: string;
  namaFile: string;
  mimeType: string;
  ukuranFile: number;
  url?: string;
  createdAt: string;
}

// ===== SETTINGS =====
export interface AttendanceSetting {
  id: string;
  jenisPresensi: JenisPresensi;
  jamMulai: string;
  jamSelesai: string;
  timezone: string;
  isActive: boolean;
}

// ===== AUDIT LOG =====
export interface AuditLog {
  id: string;
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, any> | null;
  ipAddress?: string | null;
  createdAt: string;
  actor?: { id: string; name: string; email: string };
}

// ===== DASHBOARD =====
export interface DashboardPenghuni {
  user: User;
  todayAttendance: TodayAttendance;
  monthSummary: { hadir: number; izin: number; alpa: number; total: number };
  recentAttendance: Presensi[];
  recentLeaveRequests: PengajuanIzin[];
}

export interface DashboardFasil {
  totalPenghuni: number;
  todayAttendance: { hadir: number; izin: number; alpa: number };
  pendingLeaveRequests: number;
  recentAttendance: Presensi[];
  attendanceTrend: { date: string; hadir: number; izin: number; alpa: number }[];
}

export interface DashboardAdmin {
  totalPenghuni: number;
  totalFasil: number;
  totalGedung: number;
  totalKamar: number;
  todayAttendance: { hadir: number; izin: number; alpa: number };
  pendingLeaveRequests: number;
  attendanceTrend: { date: string; hadir: number; izin: number; alpa: number }[];
  recentActivity: AuditLog[];
}

// ===== API =====
export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface ApiError {
  message: string;
  statusCode: number;
  error?: string;
}

// ===== DEMO MODE =====
export type CoordinateScenario =
  | 'INSIDE_RADIUS'
  | 'ON_BOUNDARY'
  | 'OUTSIDE_RADIUS'
  | 'FAR_AWAY'
  | 'CUSTOM';

export interface DemoSessionEvaluation {
  jenisPresensi: JenisPresensi;
  nama: string;
  lokasiNama: string;
  centerLat: number;
  centerLong: number;
  maxRadiusMeters: number;
  jadwalStr: string;
  distanceMeters: number;
  exactDistanceMeters: number;
  gpsValid: boolean;
  timeValid: boolean;
}

export interface DemoSessionInfo {
  id: string;
  isActive: boolean;
  activatedAt: string;
  deactivatedAt?: string | null;
  expiresAt: string;
  remainingSeconds: number;
  durationMinutes: number;
  endReason?: string | null;
  jenisPresensi: JenisPresensi;
  simulatedTime: string;
  simulatedLat: number;
  simulatedLong: number;
  coordinateScenario: CoordinateScenario;
  allowPenghuni: boolean;
  allowFasil: boolean;
  notes?: string | null;
  activatedBy?: { id: string; name: string; email: string } | null;
  deactivatedBy?: { id: string; name: string; email: string } | null;
  evaluations: {
    SUBUH: DemoSessionEvaluation;
    MALAM: DemoSessionEvaluation;
  };
  attemptCount?: number;
  presensiCount?: number;
}

export interface DemoCoordinatePreset {
  key: CoordinateScenario;
  label: string;
  description: string;
  lat: number;
  long: number;
  expectedValid: boolean;
}

export interface DemoStatusResponse {
  allowedInEnvironment: boolean;
  isActive: boolean;
  hasPermission: boolean;
  session: DemoSessionInfo | null;
  myDemoRecords: {
    SUBUH: Presensi | null;
    MALAM: Presensi | null;
  };
  presets?: {
    SUBUH: DemoCoordinatePreset[];
    MALAM: DemoCoordinatePreset[];
  };
  message?: string;
}

export interface DemoAttemptItem {
  id: string;
  demoSessionId: string;
  presensiId?: string | null;
  jenisPresensi: JenisPresensi;
  targetLokasi: string;
  simulatedLat: number;
  simulatedLong: number;
  simulatedTime: string;
  distanceMeters: number;
  maxRadiusMeters: number;
  gpsValid: boolean;
  timeValid: boolean;
  photoValid: boolean;
  fotoWajah?: string | null;
  finalStatus: 'BERHASIL' | 'DITOLAK';
  rejectionReason?: string | null;
  createdAt: string;
  user: {
    id: string;
    name: string;
    nim?: string;
    role: Role;
    gedung?: { nama: string } | null;
    kamar?: { nama: string } | null;
  };
}

export interface DemoMonitoringResponse {
  isProduction: boolean;
  activeSession: DemoSessionInfo | null;
  stats: {
    totalParticipants: number;
    totalAttempts: number;
    acceptedCount: number;
    rejectedCount: number;
    totalDemoPresensi: number;
  };
  attempts: DemoAttemptItem[];
  demoPresensi: (Presensi & { isDemo: true; simulatedTime?: string; lokasi?: string })[];
  sessionHistory: DemoSessionInfo[];
  auditLogs: AuditLog[];
}
