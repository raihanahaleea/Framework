import { useEffect, useState, useCallback } from 'react';
import {
  FlaskConical, Play, Square, Save, RefreshCw, ShieldAlert,
  Clock, MapPin, Users, CheckCircle2, XCircle, Camera,
  History, ScrollText, Sun, Moon, AlertTriangle, X, Loader2
} from 'lucide-react';
import api from '../../lib/api';
import { toast } from 'sonner';
import { formatDateTime } from '../../lib/utils';
import type {
  CoordinateScenario,
  DemoCoordinatePreset,
  DemoMonitoringResponse,
  DemoStatusResponse,
  JenisPresensi,
} from '../../types';
import './DemoModePage.css';

export default function DemoModePage() {
  const [statusData, setStatusData] = useState<DemoStatusResponse | null>(null);
  const [monitoring, setMonitoring] = useState<DemoMonitoringResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Configuration form state
  const [jenisPresensi, setJenisPresensi] = useState<JenisPresensi>('SUBUH');
  const [simulatedTime, setSimulatedTime] = useState('05:15');
  const [coordinateScenario, setCoordinateScenario] = useState<CoordinateScenario>('INSIDE_RADIUS');
  const [simulatedLat, setSimulatedLat] = useState<string>('-0.91702956');
  const [simulatedLong, setSimulatedLong] = useState<string>('100.45761395');
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [allowPenghuni, setAllowPenghuni] = useState(true);
  const [allowFasil, setAllowFasil] = useState(true);
  const [notes, setNotes] = useState('');

  // UI state
  const [confirmAction, setConfirmAction] = useState<'ACTIVATE' | 'DEACTIVATE' | null>(null);
  const [activeTab, setActiveTab] = useState<'ATTEMPTS' | 'PRESENSI' | 'SESSIONS' | 'AUDIT'>('ATTEMPTS');
  const [previewPhoto, setPreviewPhoto] = useState<{ url: string; title: string; time: string } | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(0);

  const loadAll = useCallback(async () => {
    try {
      const [statusRes, monRes] = await Promise.all([
        api.get<DemoStatusResponse>('/demo/status'),
        api.get<DemoMonitoringResponse>('/demo/monitoring'),
      ]);
      const st = statusRes.data;
      const mon = monRes.data;
      setStatusData(st);
      setMonitoring(mon);

      if (st?.session) {
        setJenisPresensi(st.session.jenisPresensi);
        setSimulatedTime(st.session.simulatedTime);
        setCoordinateScenario(st.session.coordinateScenario);
        setSimulatedLat(st.session.simulatedLat.toString());
        setSimulatedLong(st.session.simulatedLong.toString());
        setDurationMinutes(st.session.durationMinutes);
        setAllowPenghuni(st.session.allowPenghuni);
        setAllowFasil(st.session.allowFasil);
        setNotes(st.session.notes || '');
        setRemainingSec(st.session.remainingSeconds || 0);
      } else {
        setRemainingSec(0);
      }
    } catch (err: any) {
      console.error('Failed to load demo data:', err);
      toast.error(err?.response?.data?.message || 'Gagal memuat data Demo Mode');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Live countdown ticker when active
  useEffect(() => {
    if (!statusData?.isActive || remainingSec <= 0) return;
    const timer = setInterval(() => {
      setRemainingSec((s) => {
        if (s <= 1) {
          loadAll();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [statusData?.isActive, remainingSec, loadAll]);

  const currentPresets: DemoCoordinatePreset[] =
    statusData?.presets?.[jenisPresensi] || [];

  const handleJenisChange = (newJenis: JenisPresensi) => {
    setJenisPresensi(newJenis);
    // Automatically align default simulated time & scenario coords if switching preset
    setSimulatedTime(newJenis === 'SUBUH' ? '05:15' : '21:30');
    const presetsForJenis = statusData?.presets?.[newJenis];
    if (presetsForJenis && coordinateScenario !== 'CUSTOM') {
      const match = presetsForJenis.find((p) => p.key === coordinateScenario) || presetsForJenis[0];
      if (match) {
        setSimulatedLat(match.lat.toString());
        setSimulatedLong(match.long.toString());
      }
    }
  };

  const handleScenarioSelect = (scenarioKey: CoordinateScenario) => {
    setCoordinateScenario(scenarioKey);
    if (scenarioKey !== 'CUSTOM') {
      const match = currentPresets.find((p) => p.key === scenarioKey);
      if (match) {
        setSimulatedLat(match.lat.toString());
        setSimulatedLong(match.long.toString());
      }
    }
  };

  const buildPayload = () => ({
    jenisPresensi,
    simulatedTime,
    coordinateScenario,
    ...(coordinateScenario === 'CUSTOM'
      ? {
          simulatedLat: Number(simulatedLat),
          simulatedLong: Number(simulatedLong),
        }
      : {}),
    durationMinutes: Number(durationMinutes),
    allowPenghuni,
    allowFasil,
    notes: notes.trim() || undefined,
  });

  const handleActivate = async () => {
    setSaving(true);
    try {
      await api.post('/demo/activate', buildPayload());
      toast.success('Demo Mode berhasil diaktifkan! Lingkungan pengujian siap digunakan.');
      setConfirmAction(null);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Gagal mengaktifkan Demo Mode');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch('/demo/config', buildPayload());
      toast.success('Konfigurasi sesi Demo Mode berhasil diperbarui!');
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Gagal memperbarui konfigurasi');
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    setSaving(true);
    try {
      await api.post('/demo/deactivate');
      toast.success('Sesi Demo Mode telah diakhiri. Sistem kembali ke mode operasional.');
      setConfirmAction(null);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Gagal menonaktifkan Demo Mode');
    } finally {
      setSaving(false);
    }
  };

  const formatCountdown = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${pad(h)}:${pad(m)}:${pad(s)}`;
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] gap-3 text-slate-500 text-xs">
        <Loader2 size={28} className="animate-spin text-emerald-700" />
        <span>Memuat kontrol &amp; monitoring Demo Mode...</span>
      </div>
    );
  }

  const isActive = Boolean(statusData?.isActive && statusData?.session);
  const activeSession = monitoring?.activeSession || statusData?.session;

  return (
    <div className="demo-admin-page animate-fade-in">
      {/* ===== Header Banner ===== */}
      <div className={`demo-banner ${isActive ? 'is-active' : ''}`}>
        <div className="demo-banner-main">
          <div className="demo-badge-pill">
            <FlaskConical size={13} />
            <span>Panel Kendali Pengujian • UPT Asrama UNAND</span>
          </div>
          <h1 className="demo-banner-title">Simulasi &amp; Uji Coba Presensi</h1>
          <p className="demo-banner-sub">
            Atur sesi simulasi lokasi GPS dan waktu WIB untuk pengujian presensi penghuni dan fasilitator tanpa memengaruhi data kehadiran resmi.
          </p>
        </div>

        <div className="demo-status-box">
          <div className="demo-status-meta">
            <div className={`demo-live-pill ${isActive ? 'on' : 'off'}`}>
              <span className={`demo-live-dot ${isActive ? 'on' : 'off'}`} />
              <span>{isActive ? 'SESI DEMO AKTIF' : 'SESI DEMO NONAKTIF'}</span>
            </div>

            {isActive && (
              <div className="demo-countdown-pill">
                <Clock size={12} className="text-emerald-700" />
                <span>Sisa: <strong>{formatCountdown(remainingSec)}</strong></span>
              </div>
            )}
          </div>

          <div className="demo-banner-actions">
            {!isActive ? (
              <button
                type="button"
                onClick={() => setConfirmAction('ACTIVATE')}
                disabled={!statusData?.allowedInEnvironment}
                className="demo-btn-activate"
              >
                <Play size={14} />
                <span>Aktifkan Demo Mode</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmAction('DEACTIVATE')}
                className="demo-btn-deactivate"
              >
                <Square size={14} />
                <span>Akhiri Sesi Demo</span>
              </button>
            )}
            <button
              type="button"
              onClick={loadAll}
              className="demo-btn-refresh"
              title="Segarkan Data"
            >
              <RefreshCw size={13} />
              <span>Segarkan</span>
            </button>
          </div>
        </div>
      </div>

      {!statusData?.allowedInEnvironment && (
        <div className="demo-prod-alert">
          <ShieldAlert size={18} className="flex-shrink-0" />
          <span>
            <strong>Lingkungan Production Terdeteksi:</strong> Demo Mode otomatis dikunci dan tidak dapat diaktifkan pada lingkungan production.
          </span>
        </div>
      )}

      {/* ===== Summary Stats ===== */}
      <div className="demo-stats-row">
        <div className="demo-stat-box">
          <div>
            <div className="demo-stat-lbl">Peserta Pengujian</div>
            <div className="demo-stat-num">{monitoring?.stats?.totalParticipants || 0}</div>
          </div>
          <div className="demo-stat-icon slate">
            <Users size={18} />
          </div>
        </div>
        <div className="demo-stat-box">
          <div>
            <div className="demo-stat-lbl">Total Percobaan</div>
            <div className="demo-stat-num">{monitoring?.stats?.totalAttempts || 0}</div>
          </div>
          <div className="demo-stat-icon teal">
            <FlaskConical size={18} />
          </div>
        </div>
        <div className="demo-stat-box">
          <div>
            <div className="demo-stat-lbl">Lolos Validasi</div>
            <div className="demo-stat-num is-emerald">{monitoring?.stats?.acceptedCount || 0}</div>
          </div>
          <div className="demo-stat-icon emerald">
            <CheckCircle2 size={18} />
          </div>
        </div>
        <div className="demo-stat-box">
          <div>
            <div className="demo-stat-lbl">Ditolak Sistem</div>
            <div className="demo-stat-num is-rose">{monitoring?.stats?.rejectedCount || 0}</div>
          </div>
          <div className="demo-stat-icon rose">
            <XCircle size={18} />
          </div>
        </div>
      </div>

      {/* ===== Config & Live Evaluation Row ===== */}
      <div className="demo-grid-2">
        {/* Left: Session Configuration */}
        <form onSubmit={handleUpdateConfig} className="demo-card">
          <div className="demo-card-header">
            <h2 className="demo-card-title">
              <span className="demo-card-title-icon">
                <Clock size={15} />
              </span>
              <span>Konfigurasi Sesi Demo</span>
            </h2>
            <span className="demo-card-hint">
              {isActive ? 'Dapat diubah saat sesi aktif' : 'Atur sebelum mengaktifkan'}
            </span>
          </div>

          {/* Jenis Presensi */}
          <div className="demo-form-group">
            <label className="demo-label">Jenis Presensi yang Diuji</label>
            <div className="demo-jenis-grid">
              <button
                type="button"
                onClick={() => handleJenisChange('SUBUH')}
                className={`demo-jenis-card ${jenisPresensi === 'SUBUH' ? 'active-subuh' : ''}`}
              >
                <div className="demo-jenis-head">
                  <Sun size={15} className="text-amber-500" />
                  <span>Presensi Subuh</span>
                </div>
                <div className="demo-jenis-meta">
                  Masjid Nurul Ilmi • Radius 100 m • 04:30–07:00 WIB
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleJenisChange('MALAM')}
                className={`demo-jenis-card ${jenisPresensi === 'MALAM' ? 'active-malam' : ''}`}
              >
                <div className="demo-jenis-head">
                  <Moon size={15} className="text-emerald-700" />
                  <span>Presensi Malam</span>
                </div>
                <div className="demo-jenis-meta">
                  Asrama UNAND • Radius 200 m • 21:00–23:00 WIB
                </div>
              </button>
            </div>
          </div>

          {/* Simulated Time */}
          <div className="demo-form-group">
            <label className="demo-label">Waktu Simulasi (WIB / Asia/Jakarta)</label>
            <input
              type="time"
              value={simulatedTime}
              onChange={(e) => setSimulatedTime(e.target.value)}
              className="demo-input is-mono"
              required
            />
            <div className="demo-preset-pills">
              <button
                type="button"
                onClick={() => setSimulatedTime('05:15')}
                className={`demo-preset-btn ${simulatedTime === '05:15' ? 'active' : ''}`}
              >
                05:15 WIB (Subuh Sah)
              </button>
              <button
                type="button"
                onClick={() => setSimulatedTime('21:30')}
                className={`demo-preset-btn ${simulatedTime === '21:30' ? 'active' : ''}`}
              >
                21:30 WIB (Malam Sah)
              </button>
              <button
                type="button"
                onClick={() => setSimulatedTime('13:00')}
                className={`demo-preset-btn ${simulatedTime === '13:00' ? 'active' : ''}`}
              >
                13:00 WIB (Di Luar Jadwal)
              </button>
              <button
                type="button"
                onClick={() => setSimulatedTime('08:15')}
                className={`demo-preset-btn ${simulatedTime === '08:15' ? 'active' : ''}`}
              >
                08:15 WIB (Terlambat)
              </button>
            </div>
          </div>

          {/* Coordinate Scenario */}
          <div className="demo-form-group">
            <label className="demo-label">Skenario Koordinat Simulasi GPS</label>
            <div className="demo-preset-pills" style={{ marginTop: 0 }}>
              {currentPresets.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => handleScenarioSelect(preset.key)}
                  className={`demo-preset-btn ${coordinateScenario === preset.key ? 'active' : ''}`}
                >
                  {preset.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleScenarioSelect('CUSTOM')}
                className={`demo-preset-btn ${coordinateScenario === 'CUSTOM' ? 'active' : ''}`}
              >
                Koordinat Custom
              </button>
            </div>

            <div className="demo-two-col">
              <div>
                <label className="demo-sublabel">Latitude Simulasi</label>
                <input
                  type="number"
                  step="any"
                  value={simulatedLat}
                  onChange={(e) => {
                    setCoordinateScenario('CUSTOM');
                    setSimulatedLat(e.target.value);
                  }}
                  className="demo-input is-mono"
                  required
                />
              </div>
              <div>
                <label className="demo-sublabel">Longitude Simulasi</label>
                <input
                  type="number"
                  step="any"
                  value={simulatedLong}
                  onChange={(e) => {
                    setCoordinateScenario('CUSTOM');
                    setSimulatedLong(e.target.value);
                  }}
                  className="demo-input is-mono"
                  required
                />
              </div>
            </div>
          </div>

          {/* Duration & Allowed Roles */}
          <div className="demo-two-col demo-form-group" style={{ marginTop: 0 }}>
            <div>
              <label className="demo-label">Durasi Sesi (Menit)</label>
              <select
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="demo-select"
              >
                <option value={15}>15 Menit</option>
                <option value={30}>30 Menit</option>
                <option value={60}>60 Menit (1 Jam)</option>
                <option value={120}>120 Menit (2 Jam)</option>
                <option value={240}>240 Menit (4 Jam)</option>
              </select>
            </div>

            <div>
              <label className="demo-label">Izin Role Pengujian</label>
              <div className="demo-checkbox-stack">
                <label className="demo-checkbox-item">
                  <input
                    type="checkbox"
                    checked={allowPenghuni}
                    onChange={(e) => setAllowPenghuni(e.target.checked)}
                  />
                  <span>Penghuni Asrama</span>
                </label>
                <label className="demo-checkbox-item">
                  <input
                    type="checkbox"
                    checked={allowFasil}
                    onChange={(e) => setAllowFasil(e.target.checked)}
                  />
                  <span>Fasilitator (Fasil)</span>
                </label>
              </div>
            </div>
          </div>

          {isActive && (
            <button
              type="submit"
              disabled={saving}
              className="demo-btn-save"
            >
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              <span>Simpan &amp; Terapkan Konfigurasi Sesi</span>
            </button>
          )}
        </form>

        {/* Right: Active Session Metadata & Backend Evaluation */}
        <div className="demo-card">
          <div className="demo-card-header">
            <h2 className="demo-card-title">
              <span className="demo-card-title-icon">
                <MapPin size={15} />
              </span>
              <span>Ringkasan &amp; Validasi Backend Aktif</span>
            </h2>
          </div>

          {activeSession ? (
            <div className="demo-summary-stack">
              <div className="demo-meta-panel">
                <div className="demo-meta-row">
                  <span className="demo-meta-key">ID Sesi Demo</span>
                  <span className="demo-meta-val is-mono">
                    {activeSession.id.slice(0, 8)}...
                  </span>
                </div>
                <div className="demo-meta-row">
                  <span className="demo-meta-key">Diaktifkan Oleh</span>
                  <span className="demo-meta-val">
                    {activeSession.activatedBy?.name || 'Admin'}
                  </span>
                </div>
                <div className="demo-meta-row">
                  <span className="demo-meta-key">Waktu Aktivasi</span>
                  <span className="demo-meta-val is-mono">
                    {formatDateTime(activeSession.activatedAt)} WIB
                  </span>
                </div>
                <div className="demo-meta-row">
                  <span className="demo-meta-key">Berakhir Otomatis</span>
                  <span className="demo-meta-val is-mono">
                    {formatDateTime(activeSession.expiresAt)} WIB
                  </span>
                </div>
              </div>

              {/* Evaluations for both SUBUH & MALAM */}
              {(['SUBUH', 'MALAM'] as JenisPresensi[]).map((key) => {
                const ev = activeSession?.evaluations?.[key];
                if (!ev) return null;
                const isSelected = activeSession.jenisPresensi === key;
                return (
                  <div
                    key={key}
                    className={`demo-eval-box ${isSelected ? 'is-target' : ''}`}
                  >
                    <div className="demo-eval-head">
                      <span className="demo-eval-title">
                        {key === 'SUBUH' ? (
                          <Sun size={14} className="text-amber-500" />
                        ) : (
                          <Moon size={14} className="text-emerald-700" />
                        )}
                        <span>{ev.nama} ({ev.lokasiNama})</span>
                      </span>
                      {isSelected && (
                        <span className="demo-target-badge">Target Utama</span>
                      )}
                    </div>

                    <div className="demo-eval-grid">
                      <div>
                        <span className="text-slate-500">Jarak Haversine:</span>{' '}
                        <strong className={ev.gpsValid ? 'text-emerald-700' : 'text-rose-600'}>
                          {ev.distanceMeters} m
                        </strong>{' '}
                        (Maks {ev.maxRadiusMeters} m)
                      </div>
                      <div>
                        <span className="text-slate-500">Validasi GPS:</span>{' '}
                        <strong className={ev.gpsValid ? 'text-emerald-700' : 'text-rose-600'}>
                          {ev.gpsValid ? 'LOLOS' : 'DITOLAK'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Jadwal Resmi:</span> {ev.jadwalStr}
                      </div>
                      <div>
                        <span className="text-slate-500">Validasi Waktu:</span>{' '}
                        <strong className={ev.timeValid ? 'text-emerald-700' : 'text-rose-600'}>
                          {ev.timeValid ? 'LOLOS' : 'DITOLAK'}
                        </strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="demo-empty-summary">
              <div className="demo-empty-icon">
                <FlaskConical size={22} />
              </div>
              <p className="demo-empty-title">Demo Mode Belum Diaktifkan</p>
              <p>
                Atur skenario lokasi dan waktu di panel sebelah kiri, lalu klik <strong>Aktifkan Demo Mode</strong> pada bagian atas halaman.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ===== Monitoring Demo & Audit Section ===== */}
      <div className="demo-card">
        <div className="demo-tabs">
          <button
            type="button"
            onClick={() => setActiveTab('ATTEMPTS')}
            className={`demo-tab ${activeTab === 'ATTEMPTS' ? 'active' : ''}`}
          >
            <Users size={14} />
            <span>Monitoring Percobaan ({monitoring?.attempts?.length || 0})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('PRESENSI')}
            className={`demo-tab ${activeTab === 'PRESENSI' ? 'active' : ''}`}
          >
            <CheckCircle2 size={14} />
            <span>Data Presensi Demo ({monitoring?.demoPresensi?.length || 0})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('SESSIONS')}
            className={`demo-tab ${activeTab === 'SESSIONS' ? 'active' : ''}`}
          >
            <History size={14} />
            <span>Riwayat Sesi ({monitoring?.sessionHistory?.length || 0})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('AUDIT')}
            className={`demo-tab ${activeTab === 'AUDIT' ? 'active' : ''}`}
          >
            <ScrollText size={14} />
            <span>Audit Log ({monitoring?.auditLogs?.length || 0})</span>
          </button>
        </div>

        {/* Tab 1: Attempts */}
        {activeTab === 'ATTEMPTS' && (
          <div className="demo-table-wrap">
            {monitoring?.attempts && monitoring.attempts.length > 0 ? (
              <table className="demo-table">
                <thead>
                  <tr>
                    <th>Pengguna</th>
                    <th>Sesi</th>
                    <th>Koordinat &amp; Jarak Simulasi</th>
                    <th>Validasi GPS</th>
                    <th>Validasi Waktu</th>
                    <th>Bukti Foto</th>
                    <th>Status Akhir</th>
                    <th>Waktu Uji</th>
                  </tr>
                </thead>
                <tbody>
                  {monitoring.attempts.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <div className="font-semibold text-slate-900">{a.user.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {a.user.role} • {a.user.nim || '-'}
                        </div>
                      </td>
                      <td>
                        <span className="font-semibold text-slate-900">{a.jenisPresensi}</span>
                        <div className="text-[11px] text-slate-500">{a.targetLokasi}</div>
                      </td>
                      <td className="font-mono text-[11px]">
                        <div>
                          {a.simulatedLat.toFixed(5)}, {a.simulatedLong.toFixed(5)}
                        </div>
                        <div className="text-slate-500">
                          Jarak: <strong>{a.distanceMeters} m</strong> / {a.maxRadiusMeters} m
                        </div>
                      </td>
                      <td>
                        {a.gpsValid ? (
                          <span className="demo-status-chip ok">
                            <CheckCircle2 size={12} /> Lolos
                          </span>
                        ) : (
                          <span className="demo-status-chip fail">
                            <XCircle size={12} /> Di Luar Radius
                          </span>
                        )}
                      </td>
                      <td>
                        <div className="font-mono text-[11px] text-slate-700">{a.simulatedTime} WIB</div>
                        <span className={`font-semibold text-[11px] ${a.timeValid ? 'text-emerald-700' : 'text-rose-600'}`}>
                          {a.timeValid ? 'Lolos Jadwal' : 'Di Luar Jadwal'}
                        </span>
                      </td>
                      <td>
                        {a.photoValid && a.fotoWajah ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPhoto({
                                url: a.fotoWajah!,
                                title: `Foto Demo — ${a.user.name} (${a.jenisPresensi})`,
                                time: `${a.simulatedTime} WIB (Simulasi)`,
                              })
                            }
                            className="demo-photo-btn"
                          >
                            <Camera size={12} /> Lihat Foto
                          </button>
                        ) : (
                          <span className="text-rose-600 font-semibold text-[11.5px]">Tidak Ada</span>
                        )}
                      </td>
                      <td>
                        <span className={`demo-status-chip ${a.finalStatus === 'BERHASIL' ? 'ok' : 'fail'}`}>
                          DEMO: {a.finalStatus}
                        </span>
                        {a.rejectionReason && (
                          <div className="text-[11px] text-rose-600 max-w-[220px]" style={{ marginTop: 4 }}>
                            {a.rejectionReason}
                          </div>
                        )}
                      </td>
                      <td className="font-mono text-[11px] text-slate-600">
                        {formatDateTime(a.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="demo-empty-table">
                Belum ada percobaan simulasi presensi demo.
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Stored Demo Presensi */}
        {activeTab === 'PRESENSI' && (
          <div className="demo-table-wrap">
            {monitoring?.demoPresensi && monitoring.demoPresensi.length > 0 ? (
              <table className="demo-table">
                <thead>
                  <tr>
                    <th>Label</th>
                    <th>Pengguna</th>
                    <th>Sesi &amp; Lokasi</th>
                    <th>Waktu Simulasi</th>
                    <th>Jarak</th>
                    <th>Foto</th>
                  </tr>
                </thead>
                <tbody>
                  {monitoring.demoPresensi.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <span className="demo-status-chip ok">DATA DEMO</span>
                      </td>
                      <td>
                        <div className="font-semibold text-slate-900">{p.user?.name}</div>
                        <div className="text-[11px] text-slate-500">{p.user?.nim}</div>
                      </td>
                      <td>
                        <strong>{p.jenisPresensi}</strong> — {p.lokasi}
                      </td>
                      <td className="font-mono">{p.simulatedTime || '-'} WIB</td>
                      <td className="font-semibold text-emerald-700">{p.jarakMeter} m</td>
                      <td>
                        {p.fotoWajah ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPhoto({
                                url: p.fotoWajah!,
                                title: `Bukti Foto Demo — ${p.user?.name}`,
                                time: formatDateTime(p.waktu),
                              })
                            }
                            className="demo-photo-btn"
                          >
                            <Camera size={12} /> Foto
                          </button>
                        ) : (
                          '-'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="demo-empty-table">
                Belum ada data presensi demo yang lolos dan tersimpan.
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Session History */}
        {activeTab === 'SESSIONS' && (
          <div className="demo-table-wrap">
            {monitoring?.sessionHistory && monitoring.sessionHistory.length > 0 ? (
              <table className="demo-table">
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Diaktifkan Oleh</th>
                    <th>Waktu Aktivasi</th>
                    <th>Waktu Berakhir</th>
                    <th>Alasan Berakhir</th>
                    <th>Percobaan / Berhasil</th>
                  </tr>
                </thead>
                <tbody>
                  {monitoring.sessionHistory.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <span className={`demo-status-chip ${s.isActive ? 'ok' : 'neutral'}`}>
                          {s.isActive ? 'AKTIF' : 'SELESAI'}
                        </span>
                      </td>
                      <td className="font-semibold text-slate-900">{s.activatedBy?.name || '-'}</td>
                      <td className="font-mono text-[11px]">{formatDateTime(s.activatedAt)}</td>
                      <td className="font-mono text-[11px]">
                        {s.deactivatedAt ? formatDateTime(s.deactivatedAt) : formatDateTime(s.expiresAt)}
                      </td>
                      <td className="text-slate-600">{s.endReason || 'Sedang Berjalan'}</td>
                      <td className="font-semibold">
                        {s.attemptCount || 0} uji / {s.presensiCount || 0} lolos
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="demo-empty-table">Belum ada riwayat sesi demo.</div>
            )}
          </div>
        )}

        {/* Tab 4: Audit Logs */}
        {activeTab === 'AUDIT' && (
          <div className="demo-table-wrap">
            {monitoring?.auditLogs && monitoring.auditLogs.length > 0 ? (
              <table className="demo-table">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Aktor</th>
                    <th>Aksi</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {monitoring.auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="font-mono text-[11px]">{formatDateTime(log.createdAt)}</td>
                      <td className="font-semibold text-slate-900">{log.actor?.name || 'Sistem'}</td>
                      <td>
                        <span className="demo-status-chip neutral font-mono">{log.action}</span>
                      </td>
                      <td className="font-mono text-[11px] text-slate-600 max-w-md truncate">
                        {log.details ? JSON.stringify(log.details) : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="demo-empty-table">Belum ada audit log Demo Mode.</div>
            )}
          </div>
        )}
      </div>

      {/* ===== Confirmation Modal ===== */}
      {confirmAction && (
        <div className="demo-modal-backdrop" onClick={() => setConfirmAction(null)}>
          <div className="demo-modal animate-fade-in" onClick={(e) => e.stopPropagation()}>
            <div className="demo-modal-head">
              <div className="demo-modal-icon">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="demo-modal-title">
                  {confirmAction === 'ACTIVATE'
                    ? 'Konfirmasi Aktivasi Demo Mode'
                    : 'Konfirmasi Penghentian Demo Mode'}
                </h3>
                <p className="demo-modal-sub">
                  {confirmAction === 'ACTIVATE'
                    ? 'Harap tinjau dampak sebelum memulai lingkungan pengujian:'
                    : 'Sesi pengujian akan segera ditutup bagi seluruh pengguna:'}
                </p>
              </div>
            </div>

            {confirmAction === 'ACTIVATE' ? (
              <ul className="demo-modal-list">
                <li>Sistem akan memasuki <strong>lingkungan pengujian (Demo Mode)</strong> selama {durationMinutes} menit.</li>
                <li>Pengguna dan Fasilitator yang diizinkan dapat melakukan simulasi presensi.</li>
                <li>Semua data hasil pengujian diberi label khusus <strong>DEMO</strong>.</li>
                <li>Data demo <strong>tidak akan memengaruhi kehadiran resmi</strong> maupun rekapitulasi operasional.</li>
              </ul>
            ) : (
              <ul className="demo-modal-list is-danger">
                <li>Pengguna dan Fasilitator tidak dapat melakukan presensi demo lagi.</li>
                <li>Seluruh endpoint presensi demo akan menolak permintaan baru.</li>
                <li>Sistem kembali sepenuhnya menggunakan aturan operasional (GPS &amp; waktu WIB nyata).</li>
                <li>Data demo dan riwayat sesi yang sudah tersimpan tetap aman untuk evaluasi.</li>
              </ul>
            )}

            <div className="demo-modal-actions">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="demo-modal-cancel"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={confirmAction === 'ACTIVATE' ? handleActivate : handleDeactivate}
                className={`demo-modal-confirm ${
                  confirmAction === 'ACTIVATE' ? 'is-activate' : 'is-deactivate'
                }`}
              >
                {saving && <Loader2 size={13} className="animate-spin" />}
                <span>
                  {confirmAction === 'ACTIVATE' ? 'Ya, Aktifkan Demo Mode' : 'Ya, Akhiri Sesi Demo'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== Photo Preview Modal ===== */}
      {previewPhoto && (
        <div className="demo-modal-backdrop" onClick={() => setPreviewPhoto(null)}>
          <div className="demo-modal is-photo" onClick={(e) => e.stopPropagation()}>
            <div className="demo-photo-header">
              <h4 className="demo-modal-title">{previewPhoto.title}</h4>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="demo-photo-frame">
              <img src={previewPhoto.url} alt="Foto Bukti Demo" className="w-full h-full object-cover" />
            </div>
            <p className="demo-photo-time">{previewPhoto.time}</p>
          </div>
        </div>
      )}
    </div>
  );
}
