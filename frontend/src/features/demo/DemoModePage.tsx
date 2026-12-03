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
        <Loader2 size={28} className="animate-spin text-indigo-600" />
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
        <div>
          <div className="demo-badge-pill">
            <FlaskConical size={13} />
            <span>Panel Kendali Pengujian Terpusat • Administrator</span>
          </div>
          <h1 className="demo-banner-title">Demo Mode — Simulasi Presensi Asrama UNAND</h1>
          <p className="demo-banner-sub">
            Kendalikan sesi pengujian terpusat untuk simulasi GPS (Haversine) dan jadwal WIB tanpa mengganggu data presensi operasional resmi.
          </p>
        </div>

        <div className="demo-status-box">
          <div className={`demo-live-pill ${isActive ? 'on' : 'off'}`}>
            <span
              className={`w-2.5 h-2.5 rounded-full ${isActive ? 'bg-emerald-400 animate-ping' : 'bg-slate-400'}`}
            />
            <span>{isActive ? 'DEMO MODE AKTIF' : 'DEMO MODE NONAKTIF'}</span>
          </div>

          {isActive && (
            <div className="text-xs font-mono text-indigo-100 bg-white/10 px-3 py-1 rounded-lg">
              Sisa Waktu: <strong>{formatCountdown(remainingSec)}</strong>
            </div>
          )}

          <div className="flex items-center gap-2 mt-1">
            {!isActive ? (
              <button
                type="button"
                onClick={() => setConfirmAction('ACTIVATE')}
                disabled={!statusData?.allowedInEnvironment}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow cursor-pointer disabled:opacity-50"
              >
                <Play size={14} />
                Aktifkan Demo Mode
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmAction('DEACTIVATE')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow cursor-pointer"
              >
                <Square size={14} />
                Akhiri Sesi Demo
              </button>
            )}
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer"
              title="Segarkan Data"
            >
              <RefreshCw size={13} />
              Segarkan
            </button>
          </div>
        </div>
      </div>

      {!statusData?.allowedInEnvironment && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center gap-3 text-rose-800 text-xs">
          <ShieldAlert size={18} className="flex-shrink-0" />
          <span>
            <strong>Lingkungan Production Terdeteksi:</strong> Demo Mode otomatis dikunci dan tidak dapat diaktifkan pada lingkungan production.
          </span>
        </div>
      )}

      {/* ===== Summary Stats ===== */}
      <div className="demo-stats-row">
        <div className="demo-stat-box">
          <div className="demo-stat-lbl">Peserta Pengujian</div>
          <div className="demo-stat-num text-indigo-700">{monitoring?.stats.totalParticipants || 0}</div>
        </div>
        <div className="demo-stat-box">
          <div className="demo-stat-lbl">Total Percobaan Simulasi</div>
          <div className="demo-stat-num">{monitoring?.stats.totalAttempts || 0}</div>
        </div>
        <div className="demo-stat-box">
          <div className="demo-stat-lbl">Lolos Validasi (Berhasil)</div>
          <div className="demo-stat-num text-emerald-700">{monitoring?.stats.acceptedCount || 0}</div>
        </div>
        <div className="demo-stat-box">
          <div className="demo-stat-lbl">Ditolak Sistem (Uji Negatif)</div>
          <div className="demo-stat-num text-rose-600">{monitoring?.stats.rejectedCount || 0}</div>
        </div>
      </div>

      {/* ===== Config & Live Evaluation Row ===== */}
      <div className="demo-grid-2">
        {/* Left: Session Configuration */}
        <form onSubmit={handleUpdateConfig} className="demo-card">
          <div className="demo-card-header">
            <h2 className="demo-card-title">
              <Clock size={16} className="text-indigo-600" />
              Konfigurasi Sesi Demo
            </h2>
            <span className="text-[11px] font-semibold text-slate-500">
              {isActive ? 'Dapat diubah langsung saat aktif' : 'Konfigurasi awal sebelum aktivasi'}
            </span>
          </div>

          {/* Jenis Presensi */}
          <div className="demo-form-group">
            <label className="demo-label">Jenis Presensi yang Diuji</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleJenisChange('SUBUH')}
                className={`p-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                  jenisPresensi === 'SUBUH'
                    ? 'border-amber-500 bg-amber-50 text-amber-950 font-bold'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Sun size={14} className="text-amber-500" />
                  <span>Presensi Subuh</span>
                </div>
                <div className="text-[10.5px] font-normal opacity-80 mt-0.5">
                  Masjid Nurul Ilmi • Radius 100 m • 04:30–07:00 WIB
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleJenisChange('MALAM')}
                className={`p-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                  jenisPresensi === 'MALAM'
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-950 font-bold'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Moon size={14} className="text-indigo-600" />
                  <span>Presensi Malam</span>
                </div>
                <div className="text-[10.5px] font-normal opacity-80 mt-0.5">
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
              className="demo-input font-mono"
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
                08:15 WIB (Terlambat/Luar Jadwal)
              </button>
            </div>
          </div>

          {/* Coordinate Scenario */}
          <div className="demo-form-group">
            <label className="demo-label">Skenario Koordinat Simulasi GPS</label>
            <div className="demo-preset-pills">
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

            <div className="grid grid-cols-2 gap-2.5 mt-2.5">
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Latitude Simulasi</label>
                <input
                  type="number"
                  step="any"
                  value={simulatedLat}
                  onChange={(e) => {
                    setCoordinateScenario('CUSTOM');
                    setSimulatedLat(e.target.value);
                  }}
                  className="demo-input font-mono text-xs mt-1"
                  required
                />
              </div>
              <div>
                <label className="text-[10.5px] font-semibold text-slate-500">Longitude Simulasi</label>
                <input
                  type="number"
                  step="any"
                  value={simulatedLong}
                  onChange={(e) => {
                    setCoordinateScenario('CUSTOM');
                    setSimulatedLong(e.target.value);
                  }}
                  className="demo-input font-mono text-xs mt-1"
                  required
                />
              </div>
            </div>
          </div>

          {/* Duration & Allowed Roles */}
          <div className="grid grid-cols-2 gap-3 demo-form-group">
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
              <div className="flex flex-col gap-1.5 pt-1 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowPenghuni}
                    onChange={(e) => setAllowPenghuni(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span>Penghuni Asrama</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowFasil}
                    onChange={(e) => setAllowFasil(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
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
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>Simpan &amp; Terapkan Konfigurasi Sesi</span>
            </button>
          )}
        </form>

        {/* Right: Active Session Metadata & Backend Evaluation */}
        <div className="demo-card">
          <div className="demo-card-header">
            <h2 className="demo-card-title">
              <MapPin size={16} className="text-indigo-600" />
              Ringkasan &amp; Validasi Backend Aktif
            </h2>
          </div>

          {activeSession ? (
            <div className="space-y-3 text-xs">
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">ID Sesi Demo</span>
                  <span className="font-mono text-[11px] font-semibold text-slate-700">
                    {activeSession.id.slice(0, 8)}...
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Diaktifkan Oleh</span>
                  <span className="font-bold text-slate-900">
                    {activeSession.activatedBy?.name || 'Admin'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Waktu Aktivasi</span>
                  <span className="font-mono text-slate-700">
                    {formatDateTime(activeSession.activatedAt)} WIB
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Berakhir Otomatis</span>
                  <span className="font-mono text-slate-700">
                    {formatDateTime(activeSession.expiresAt)} WIB
                  </span>
                </div>
              </div>

              {/* Evaluations for both SUBUH & MALAM */}
              {(['SUBUH', 'MALAM'] as JenisPresensi[]).map((key) => {
                const ev = activeSession.evaluations[key];
                const isSelected = activeSession.jenisPresensi === key;
                return (
                  <div
                    key={key}
                    className={`demo-eval-box ${
                      isSelected ? 'border-indigo-300 bg-indigo-50/40' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-bold text-slate-900 flex items-center gap-1.5">
                        {key === 'SUBUH' ? (
                          <Sun size={13} className="text-amber-500" />
                        ) : (
                          <Moon size={13} className="text-indigo-600" />
                        )}
                        {ev.nama} ({ev.lokasiNama})
                      </span>
                      {isSelected && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                          Target Utama
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-700">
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
            <div className="text-center py-8 text-slate-400 text-xs">
              <FlaskConical size={36} className="mx-auto mb-2 opacity-40" />
              <p className="font-semibold text-slate-600">Demo Mode Belum Diaktifkan</p>
              <p className="mt-1">
                Atur konfigurasi awal di sebelah kiri, lalu klik tombol <strong>Aktifkan Demo Mode</strong> di atas.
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
            <Users size={13} className="inline mr-1.5" />
            Monitoring Percobaan &amp; Simulasi ({monitoring?.attempts.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('PRESENSI')}
            className={`demo-tab ${activeTab === 'PRESENSI' ? 'active' : ''}`}
          >
            <CheckCircle2 size={13} className="inline mr-1.5" />
            Data Presensi Demo Tersimpan ({monitoring?.demoPresensi.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('SESSIONS')}
            className={`demo-tab ${activeTab === 'SESSIONS' ? 'active' : ''}`}
          >
            <History size={13} className="inline mr-1.5" />
            Riwayat Sesi Demo ({monitoring?.sessionHistory.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('AUDIT')}
            className={`demo-tab ${activeTab === 'AUDIT' ? 'active' : ''}`}
          >
            <ScrollText size={13} className="inline mr-1.5" />
            Audit Log Demo ({monitoring?.auditLogs.length || 0})
          </button>
        </div>

        {/* Tab 1: Attempts */}
        {activeTab === 'ATTEMPTS' && (
          <div className="overflow-x-auto">
            {monitoring?.attempts && monitoring.attempts.length > 0 ? (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 px-3">Pengguna</th>
                    <th className="py-2.5 px-3">Sesi</th>
                    <th className="py-2.5 px-3">Koordinat &amp; Jarak Simulasi</th>
                    <th className="py-2.5 px-3">Validasi GPS</th>
                    <th className="py-2.5 px-3">Validasi Waktu</th>
                    <th className="py-2.5 px-3">Bukti Foto</th>
                    <th className="py-2.5 px-3">Status Akhir</th>
                    <th className="py-2.5 px-3">Waktu Uji</th>
                  </tr>
                </thead>
                <tbody>
                  {monitoring.attempts.map((a) => (
                    <tr key={a.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{a.user.name}</div>
                        <div className="text-[10.5px] text-slate-500">
                          {a.user.role} • {a.user.nim || '-'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-semibold">{a.jenisPresensi}</span>
                        <div className="text-[10.5px] text-slate-500">{a.targetLokasi}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">
                        <div>
                          {a.simulatedLat.toFixed(5)}, {a.simulatedLong.toFixed(5)}
                        </div>
                        <div className="text-slate-500">
                          Jarak: <strong>{a.distanceMeters} m</strong> / {a.maxRadiusMeters} m
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        {a.gpsValid ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 size={13} /> Lolos
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-600 font-semibold">
                            <XCircle size={13} /> Di Luar Radius
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-mono text-[11px]">{a.simulatedTime} WIB</div>
                        {a.timeValid ? (
                          <span className="text-emerald-700 font-semibold">Lolos Jadwal</span>
                        ) : (
                          <span className="text-rose-600 font-semibold">Di Luar Jadwal</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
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
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-indigo-50 text-indigo-700 font-semibold cursor-pointer hover:bg-indigo-100"
                          >
                            <Camera size={12} /> Lihat Foto
                          </button>
                        ) : (
                          <span className="text-rose-600 font-semibold">Tidak Ada</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                            a.finalStatus === 'BERHASIL'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          DEMO: {a.finalStatus}
                        </span>
                        {a.rejectionReason && (
                          <div className="text-[10.5px] text-rose-600 mt-0.5 max-w-[220px]">
                            {a.rejectionReason}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                        {formatDateTime(a.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="text-center py-8 text-slate-400 text-xs">
                Belum ada percobaan simulasi presensi demo.
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Stored Demo Presensi */}
        {activeTab === 'PRESENSI' && (
          <div className="overflow-x-auto">
            {monitoring?.demoPresensi && monitoring.demoPresensi.length > 0 ? (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 px-3">Label</th>
                    <th className="py-2.5 px-3">Pengguna</th>
                    <th className="py-2.5 px-3">Sesi &amp; Lokasi</th>
                    <th className="py-2.5 px-3">Waktu Simulasi</th>
                    <th className="py-2.5 px-3">Jarak</th>
                    <th className="py-2.5 px-3">Foto</th>
                  </tr>
                </thead>
                <tbody>
                  {monitoring.demoPresensi.map((p) => (
                    <tr key={p.id} className="border-b border-slate-100">
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold text-[10px]">
                          DATA DEMO
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold">{p.user?.name}</div>
                        <div className="text-[10.5px] text-slate-500">{p.user?.nim}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <strong>{p.jenisPresensi}</strong> — {p.lokasi}
                      </td>
                      <td className="py-2.5 px-3 font-mono">{p.simulatedTime || '-'} WIB</td>
                      <td className="py-2.5 px-3 font-semibold text-emerald-700">{p.jarakMeter} m</td>
                      <td className="py-2.5 px-3">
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
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 text-slate-700 font-semibold cursor-pointer"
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
              <div className="text-center py-8 text-slate-400 text-xs">
                Belum ada data presensi demo yang lolos dan tersimpan.
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Session History */}
        {activeTab === 'SESSIONS' && (
          <div className="overflow-x-auto">
            {monitoring?.sessionHistory && monitoring.sessionHistory.length > 0 ? (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Diaktifkan Oleh</th>
                    <th className="py-2.5 px-3">Waktu Aktivasi</th>
                    <th className="py-2.5 px-3">Waktu Berakhir</th>
                    <th className="py-2.5 px-3">Alasan Berakhir</th>
                    <th className="py-2.5 px-3">Percobaan / Berhasil</th>
                  </tr>
                </thead>
                <tbody>
                  {monitoring.sessionHistory.map((s) => (
                    <tr key={s.id} className="border-b border-slate-100">
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            s.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {s.isActive ? 'AKTIF' : 'SELESAI'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold">{s.activatedBy?.name || '-'}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">{formatDateTime(s.activatedAt)}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">
                        {s.deactivatedAt ? formatDateTime(s.deactivatedAt) : formatDateTime(s.expiresAt)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{s.endReason || 'Sedang Berjalan'}</td>
                      <td className="py-2.5 px-3 font-semibold">
                        {s.attemptCount || 0} uji / {s.presensiCount || 0} lolos
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="text-center py-8 text-slate-400 text-xs">Belum ada riwayat sesi demo.</div>
            )}
          </div>
        )}

        {/* Tab 4: Audit Logs */}
        {activeTab === 'AUDIT' && (
          <div className="overflow-x-auto">
            {monitoring?.auditLogs && monitoring.auditLogs.length > 0 ? (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 px-3">Waktu</th>
                    <th className="py-2.5 px-3">Aktor</th>
                    <th className="py-2.5 px-3">Aksi</th>
                    <th className="py-2.5 px-3">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {monitoring.auditLogs.map((log) => (
                    <tr key={log.id} className="border-b border-slate-100">
                      <td className="py-2.5 px-3 font-mono text-[11px]">{formatDateTime(log.createdAt)}</td>
                      <td className="py-2.5 px-3 font-semibold">{log.actor?.name || 'Sistem'}</td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-[10.5px]">
                          {log.action}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[10.5px] text-slate-600 max-w-md truncate">
                        {log.details ? JSON.stringify(log.details) : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="text-center py-8 text-slate-400 text-xs">Belum ada audit log Demo Mode.</div>
            )}
          </div>
        )}
      </div>

      {/* ===== Confirmation Modal ===== */}
      {confirmAction && (
        <div className="demo-modal-backdrop" onClick={() => setConfirmAction(null)}>
          <div className="demo-modal animate-fade-in" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start gap-3 mb-3">
              <div className="p-2.5 rounded-xl bg-amber-100 text-amber-700">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {confirmAction === 'ACTIVATE'
                    ? 'Konfirmasi Aktivasi Demo Mode'
                    : 'Konfirmasi Penghentian Demo Mode'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {confirmAction === 'ACTIVATE'
                    ? 'Harap tinjau dampak sebelum memulai lingkungan pengujian:'
                    : 'Sesi pengujian akan segera ditutup bagi seluruh pengguna:'}
                </p>
              </div>
            </div>

            {confirmAction === 'ACTIVATE' ? (
              <ul className="text-xs text-slate-700 space-y-2 bg-slate-50 p-3.5 rounded-xl border border-slate-200 mb-4 list-disc pl-5">
                <li>Sistem akan memasuki <strong>lingkungan pengujian (Demo Mode)</strong> selama {durationMinutes} menit.</li>
                <li>Pengguna dan Fasilitator yang diizinkan dapat melakukan simulasi presensi.</li>
                <li>Semua data hasil pengujian diberi label khusus <strong>DEMO</strong>.</li>
                <li>Data demo <strong>tidak akan memengaruhi kehadiran resmi</strong> maupun rekapitulasi operasional.</li>
              </ul>
            ) : (
              <ul className="text-xs text-slate-700 space-y-2 bg-rose-50 p-3.5 rounded-xl border border-rose-200 mb-4 list-disc pl-5">
                <li>Pengguna dan Fasilitator tidak dapat melakukan presensi demo lagi.</li>
                <li>Seluruh endpoint presensi demo akan menolak permintaan baru.</li>
                <li>Sistem kembali sepenuhnya menggunakan aturan operasional (GPS &amp; waktu WIB nyata).</li>
                <li>Data demo dan riwayat sesi yang sudah tersimpan tetap aman untuk evaluasi.</li>
              </ul>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={confirmAction === 'ACTIVATE' ? handleActivate : handleDeactivate}
                className={`px-4 py-2 rounded-lg text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 ${
                  confirmAction === 'ACTIVATE'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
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
          <div className="demo-modal max-w-sm" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-slate-100">
              <h4 className="text-xs font-bold text-slate-900">{previewPhoto.title}</h4>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="rounded-xl overflow-hidden aspect-square bg-slate-950 border border-slate-200">
              <img src={previewPhoto.url} alt="Foto Bukti Demo" className="w-full h-full object-cover" />
            </div>
            <p className="text-[11px] text-slate-500 mt-2 text-center font-mono">{previewPhoto.time}</p>
          </div>
        </div>
      )}
    </div>
  );
}
