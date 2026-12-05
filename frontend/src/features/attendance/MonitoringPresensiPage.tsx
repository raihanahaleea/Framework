import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  ClipboardCheck, Search, Sun, Moon, MapPin,
  Download, CheckCircle, Clock, ShieldCheck, X, AlertCircle,
  History, Calendar, FlaskConical
} from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../hooks/useAuth';
import { formatDate, formatTime, getStatusPresensiLabel } from '../../lib/utils';
import type { Presensi, PaginatedResponse, DemoMonitoringResponse } from '../../types';
import './MonitoringPresensiPage.css';

export default function MonitoringPresensiPage() {
  const { user } = useAuth();
  const location = useLocation();
  const isRiwayat = location.pathname.includes('riwayat');
  const isAdmin = user?.role === 'ADMIN';

  const [viewMode, setViewMode] = useState<'OFFICIAL' | 'DEMO'>('OFFICIAL');
  const [demoMonitoring, setDemoMonitoring] = useState<DemoMonitoringResponse | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);

  const [data, setData] = useState<Presensi[]>([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 10, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [jenisFilter, setJenisFilter] = useState('');
  const [tanggalMulai, setTanggalMulai] = useState('');
  const [tanggalSelesai, setTanggalSelesai] = useState('');
  const [gedungFilter, setGedungFilter] = useState('');
  const [gedungList, setGedungList] = useState<{ id: string; nama: string; kode?: string | null }[]>([]);
  const [selectedItem, setSelectedItem] = useState<Presensi | null>(null);

  // Admin dapat memfilter data presensi per asrama (gedung)
  useEffect(() => {
    if (!isAdmin) return;
    api.get<{ id: string; nama: string; kode?: string | null }[]>('/buildings')
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : (res.data as any)?.data || [];
        setGedungList(list);
      })
      .catch(() => setGedungList([]));
  }, [isAdmin]);

  useEffect(() => {
    if (viewMode === 'OFFICIAL') {
      loadAttendance();
    } else if (isAdmin) {
      loadDemoAttendance();
    }
  }, [viewMode, meta.page, search, statusFilter, jenisFilter, tanggalMulai, tanggalSelesai, gedungFilter, isRiwayat, isAdmin]);

  const loadDemoAttendance = async () => {
    setDemoLoading(true);
    try {
      const res = await api.get<DemoMonitoringResponse>('/demo/monitoring');
      setDemoMonitoring(res.data);
    } catch (err) {
      console.error('Failed to load demo monitoring:', err);
    } finally {
      setDemoLoading(false);
    }
  };

  const loadAttendance = async () => {
    setLoading(true);
    try {
      const params: any = {
        page: meta.page,
        limit: meta.limit,
      };
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      if (jenisFilter) params.jenisPresensi = jenisFilter;
      if (isAdmin && gedungFilter) params.gedungId = gedungFilter;

      if (isRiwayat) {
        if (tanggalMulai) params.tanggalMulai = tanggalMulai;
        if (tanggalSelesai) params.tanggalSelesai = tanggalSelesai;
      }

      const res = await api.get<PaginatedResponse<Presensi>>('/attendance', { params });
      setData(res.data.data);
      setMeta(res.data.meta);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const hadirCount = data.filter((d) => d.status === 'HADIR').length;
  const izinCount = data.filter((d) => d.status === 'IZIN').length;
  const alpaCount = data.filter((d) => d.status === 'ALPA').length;

  const handleExportCSV = () => {
    if (data.length === 0) return;
    const headers = ['Nama', 'NIM', 'Gedung', 'Kamar', 'Jenis', 'Tanggal', 'Waktu', 'Status', 'Latitude', 'Longitude'];
    const rows = data.map((d) => [
      d.user?.name || '',
      d.user?.nim || '',
      d.user?.gedung?.nama || '',
      d.user?.kamar?.nama || '',
      d.jenisPresensi,
      d.tanggalPresensi,
      formatTime(d.waktu),
      d.status,
      d.latitude,
      d.longitude,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.map((val) => `"${val}"`).join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    const prefix = isRiwayat ? 'riwayat_presensi_asrama' : 'monitoring_presensi_hari_ini';
    link.setAttribute('download', `${prefix}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const todayStr = formatDate(new Date());

  return (
    <div className="mon-page animate-fade-in">
      {/* ===== Header Banner ===== */}
      <div className="mon-banner">
        <div className="mon-banner-left">
          {isRiwayat ? (
            <>
              <div className="mon-badge">
                <History size={14} />
                Arsip Historis • UPT Asrama Mahasiswa UNAND
              </div>
              <h1 className="mon-title">Riwayat &amp; Arsip Presensi Asrama</h1>
              <p className="mon-subtitle">
                Pencarian, audit, dan peninjauan rekaman kepatuhan presensi masa lalu seluruh warga asrama berdasarkan rentang tanggal kalender dan sesi.
              </p>
            </>
          ) : (
            <>
              <div className="mon-badge">
                <ShieldCheck size={14} />
                Live Tracking • Sesi Presensi Hari Ini
              </div>
              <h1 className="mon-title">Monitoring Presensi Real-Time</h1>
              <p className="mon-subtitle">
                Pemantauan langsung kehadiran sesi aktif hari ini (Subuh &amp; Malam), verifikasi foto selfie mandiri, dan validasi radius koordinat GPS warga asrama.
              </p>
            </>
          )}
        </div>
        <div className="mon-banner-right">
          {!isRiwayat && (
            <div className="mon-live-pill">
              <span className="mon-live-dot" />
              <span>Live: {todayStr}</span>
            </div>
          )}
          <button
            onClick={handleExportCSV}
            className="btn-export-csv"
            title="Unduh seluruh baris yang tampil ke format file CSV"
          >
            <Download size={15} />
            <span>{isRiwayat ? 'Ekspor Laporan Riwayat (CSV)' : 'Ekspor Data Hari Ini (CSV)'}</span>
          </button>
        </div>
      </div>

      {/* ===== Pemisah Tampilan Presensi Resmi vs Presensi Demo (Admin) ===== */}
      {isAdmin && (
        <div className="mon-mode-bar">
          <div className="mon-mode-tabs">
            <button
              type="button"
              onClick={() => setViewMode('OFFICIAL')}
              className={`mon-mode-btn ${viewMode === 'OFFICIAL' ? 'is-active' : ''}`}
            >
              <ShieldCheck size={15} />
              <span>Presensi Resmi (Operasional)</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('DEMO')}
              className={`mon-mode-btn ${viewMode === 'DEMO' ? 'is-demo-active' : ''}`}
            >
              <FlaskConical size={15} />
              <span>Presensi Demo (Data Pengujian Terpisah)</span>
              {demoMonitoring?.stats?.totalDemoPresensi ? (
                <span className="mon-mode-count">
                  {demoMonitoring.stats.totalDemoPresensi}
                </span>
              ) : null}
            </button>
          </div>

          <span className="mon-mode-hint">
            {viewMode === 'OFFICIAL'
              ? 'Menampilkan data operasional resmi (data demo dikecualikan).'
              : 'Menampilkan hasil simulasi Demo Mode (tidak memengaruhi rekap resmi).'}
          </span>
        </div>
      )}

      {viewMode === 'DEMO' && isAdmin ? (
        <div className="mon-table-card">
          <div className="mon-demo-header">
            <div className="mon-demo-title">
              <FlaskConical size={16} />
              <span>Rekaman Presensi Demo (Terisolasi dari Data Resmi)</span>
            </div>
            <span className="mon-demo-pill">LABEL: DEMO MODE</span>
          </div>

          {demoLoading ? (
            <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-11 skeleton rounded-lg" />
              ))}
            </div>
          ) : !demoMonitoring?.demoPresensi?.length ? (
            <div className="mon-demo-empty">
              <FlaskConical size={40} className="opacity-40 text-teal-700" />
              <p className="text-sm font-semibold text-slate-700">Belum ada data presensi demo yang tercatat</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="mon-table">
                <thead>
                  <tr>
                    <th>Label</th>
                    <th>Peserta Uji</th>
                    <th>Bukti Foto Demo</th>
                    <th>Sesi &amp; Lokasi</th>
                    <th>Waktu Simulasi</th>
                    <th>Jarak Simulasi</th>
                    <th>Koordinat Simulasi</th>
                    <th style={{ textAlign: 'right' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {demoMonitoring.demoPresensi.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <span className="mon-demo-badge">DEMO</span>
                      </td>
                      <td>
                        <p className="font-semibold text-slate-900">{p.user?.name || '-'}</p>
                        <p className="text-[11px] text-slate-400 font-mono">{p.user?.nim || '-'}</p>
                      </td>
                      <td>
                        {p.fotoWajah ? (
                          <div
                            onClick={() => setSelectedItem(p)}
                            className="selfie-thumb"
                            title="Klik untuk memperbesar bukti foto demo"
                          >
                            <img src={p.fotoWajah} alt="Demo Selfie" className="selfie-img" />
                          </div>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td>
                        <span className={`sesi-badge ${p.jenisPresensi === 'SUBUH' ? 'subuh' : 'malam'}`}>
                          <span>{p.jenisPresensi}</span>
                        </span>
                        <div className="text-[11px] text-slate-500" style={{ marginTop: 4 }}>{p.lokasi}</div>
                      </td>
                      <td>
                        <p className="font-mono font-semibold text-teal-800">
                          {p.simulatedTime || '-'} WIB
                        </p>
                        <p className="text-[10.5px] text-slate-400">Waktu Simulasi</p>
                      </td>
                      <td className="font-semibold text-emerald-700">{p.jarakMeter ?? '-'} m</td>
                      <td className="font-mono text-[11px] text-slate-600">
                        {p.latitude ? `${p.latitude.toFixed(4)}, ${p.longitude.toFixed(4)}` : '-'}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button onClick={() => setSelectedItem(p)} className="btn-detail">
                          Lihat Detail
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <>

          {/* ===== 3 Summary Stat Cards ===== */}
          <div className="mon-stats-grid">
            <div className="mon-stat-card">
              <div>
                <p className="mon-stat-label">
                  {isRiwayat ? 'Total Hadir Tercatat' : 'Hadir Terverifikasi Hari Ini'}
                </p>
                <p className="mon-stat-val text-emerald-800">{hadirCount}</p>
              </div>
              <div className="mon-stat-icon icon-hadir">
                <CheckCircle size={20} />
              </div>
            </div>

            <div className="mon-stat-card">
              <div>
                <p className="mon-stat-label">
                  {isRiwayat ? 'Total Izin Tercatat' : 'Izin Terkonfirmasi Hari Ini'}
                </p>
                <p className="mon-stat-val text-amber-700">{izinCount}</p>
              </div>
              <div className="mon-stat-icon icon-izin">
                <Clock size={20} />
              </div>
            </div>

            <div className="mon-stat-card">
              <div>
                <p className="mon-stat-label">
                  {isRiwayat ? 'Total Alpa Tercatat' : 'Alpa / Belum Presensi Hari Ini'}
                </p>
                <p className="mon-stat-val text-red-700">{alpaCount}</p>
              </div>
              <div className="mon-stat-icon icon-alpa">
                <AlertCircle size={20} />
              </div>
            </div>
          </div>

          {/* ===== Filters Bar ===== */}
          {isRiwayat ? (
            /* Riwayat Presensi Filter: Includes Date Range */
            <div className="mon-filter-bar-riwayat">
              <div className="mon-search-box">
                <Search size={16} className="mon-search-icon" />
                <input
                  type="text"
                  placeholder="Cari nama warga atau NIM..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setMeta((m) => ({ ...m, page: 1 }));
                  }}
                  className="mon-search-input"
                />
              </div>

              <div className="mon-date-group">
                <label className="mon-date-label flex items-center gap-1">
                  <Calendar size={11} className="text-emerald-700" />
                  Dari Tanggal
                </label>
                <input
                  type="date"
                  value={tanggalMulai}
                  onChange={(e) => {
                    setTanggalMulai(e.target.value);
                    setMeta((m) => ({ ...m, page: 1 }));
                  }}
                  className="mon-date-input"
                />
              </div>

              <div className="mon-date-group">
                <label className="mon-date-label flex items-center gap-1">
                  <Calendar size={11} className="text-emerald-700" />
                  Sampai Tanggal
                </label>
                <input
                  type="date"
                  value={tanggalSelesai}
                  onChange={(e) => {
                    setTanggalSelesai(e.target.value);
                    setMeta((m) => ({ ...m, page: 1 }));
                  }}
                  className="mon-date-input"
                />
              </div>

              <div className="mon-date-group">
                <label className="mon-date-label">Sesi Presensi</label>
                <select
                  value={jenisFilter}
                  onChange={(e) => {
                    setJenisFilter(e.target.value);
                    setMeta((m) => ({ ...m, page: 1 }));
                  }}
                  className="mon-select"
                >
                  <option value="">Semua Sesi</option>
                  <option value="SUBUH">Presensi Subuh</option>
                  <option value="MALAM">Presensi Malam</option>
                </select>
              </div>

              <div className="mon-date-group">
                <label className="mon-date-label">Status Kehadiran</label>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setMeta((m) => ({ ...m, page: 1 }));
                  }}
                  className="mon-select"
                >
                  <option value="">Semua Status</option>
                  <option value="HADIR">Hadir (Terverifikasi)</option>
                  <option value="IZIN">Izin (Disetujui)</option>
                  <option value="ALPA">Alpa (Tidak Hadir)</option>
                </select>
              </div>

              {isAdmin && gedungList.length > 0 && (
                <div className="mon-date-group">
                  <label className="mon-date-label">Asrama / Gedung</label>
                  <select
                    value={gedungFilter}
                    onChange={(e) => {
                      setGedungFilter(e.target.value);
                      setMeta((m) => ({ ...m, page: 1 }));
                    }}
                    className="mon-select"
                  >
                    <option value="">Semua Asrama</option>
                    {gedungList.map((g) => (
                      <option key={g.id} value={g.id}>{g.nama}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          ) : (
            /* Monitoring Presensi Filter: Real-Time Sesi Hari Ini */
            <div className="mon-filter-bar">
              <div className="mon-search-box">
                <Search size={16} className="mon-search-icon" />
                <input
                  type="text"
                  placeholder="Cari berdasarkan nama warga atau NIM..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setMeta((m) => ({ ...m, page: 1 }));
                  }}
                  className="mon-search-input"
                />
              </div>

              <div>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setMeta((m) => ({ ...m, page: 1 }));
                  }}
                  className="mon-select"
                >
                  <option value="">Semua Status Hari Ini</option>
                  <option value="HADIR">Hadir (Terverifikasi)</option>
                  <option value="IZIN">Izin (Disetujui)</option>
                  <option value="ALPA">Alpa (Belum Presensi)</option>
                </select>
              </div>

              <div>
                <select
                  value={jenisFilter}
                  onChange={(e) => {
                    setJenisFilter(e.target.value);
                    setMeta((m) => ({ ...m, page: 1 }));
                  }}
                  className="mon-select"
                >
                  <option value="">Semua Sesi Aktif</option>
                  <option value="SUBUH">Presensi Subuh (04:30 - 07:00)</option>
                  <option value="MALAM">Presensi Malam (21:00 - 23:00)</option>
                </select>
              </div>

              {isAdmin && gedungList.length > 0 && (
                <div>
                  <select
                    value={gedungFilter}
                    onChange={(e) => {
                      setGedungFilter(e.target.value);
                      setMeta((m) => ({ ...m, page: 1 }));
                    }}
                    className="mon-select"
                  >
                    <option value="">Semua Asrama</option>
                    {gedungList.map((g) => (
                      <option key={g.id} value={g.id}>{g.nama}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* ===== Table Container ===== */}
          <div className="mon-table-card">
            {loading ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-11 skeleton rounded-lg" />
                ))}
              </div>
            ) : data.length === 0 ? (
              <div className="text-center py-14 text-slate-400">
                <ClipboardCheck size={44} className="mx-auto mb-2 opacity-30 text-emerald-700" />
                <p className="text-xs font-semibold text-slate-700">
                  {isRiwayat ? 'Tidak ada arsip presensi yang sesuai rentang filter' : 'Belum ada data presensi untuk sesi hari ini'}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {isRiwayat ? 'Silakan sesuaikan tanggal mulai dan tanggal selesai di atas.' : 'Data akan muncul otomatis ketika warga asrama melakukan check-in.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="mon-table">
                  <thead>
                    <tr>
                      <th>Warga Asrama</th>
                      <th>Bukti Selfie</th>
                      <th>Penempatan Kamar</th>
                      <th>Sesi</th>
                      <th>Waktu Check-In</th>
                      <th>Jarak ke Pusat</th>
                      <th>Koordinat GPS</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'right' }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.map((p) => {
                      const photo = p.fotoWajah || p.foto_wajah;
                      const distance = p.jarakMeter ?? p.jarak_meter;

                      return (
                        <tr key={p.id}>
                          <td>
                            <div>
                              <p className="font-semibold text-slate-900">{p.user?.name || '-'}</p>
                              <p className="text-[11px] text-slate-400 font-mono font-medium">{p.user?.nim || '-'}</p>
                            </div>
                          </td>
                          <td>
                            {photo ? (
                              <div
                                onClick={() => setSelectedItem(p)}
                                className="selfie-thumb"
                                title="Klik untuk memperbesar bukti foto selfie"
                              >
                                <img
                                  src={photo}
                                  alt="Selfie"
                                  className="selfie-img"
                                />
                              </div>
                            ) : (
                              <span className="qr-chip">
                                QR Presensi
                              </span>
                            )}
                          </td>
                          <td>
                            <p className="font-medium text-slate-800">{p.user?.gedung?.nama || '-'}</p>
                            <p className="text-[11px] text-slate-400 font-medium">{p.user?.kamar?.nama || '-'}</p>
                          </td>
                          <td>
                            <span className={`sesi-badge ${p.jenisPresensi === 'SUBUH' ? 'subuh' : 'malam'}`}>
                              {p.jenisPresensi === 'SUBUH' ? (
                                <Sun size={12} className="text-amber-500" />
                              ) : (
                                <Moon size={12} className="text-emerald-700" />
                              )}
                              <span>{p.jenisPresensi === 'SUBUH' ? 'Subuh' : 'Malam'}</span>
                            </span>
                          </td>
                          <td>
                            <p className="font-mono text-slate-800 font-semibold">{formatTime(p.waktu)} WIB</p>
                            <p className="text-[11px] text-slate-400">{formatDate(p.tanggalPresensi)}</p>
                          </td>
                          <td>
                            {distance !== undefined && distance !== null ? (
                              <span className={`font-semibold ${distance <= 200 ? 'text-emerald-800' : 'text-rose-600'}`}>
                                {distance} m
                              </span>
                            ) : (
                              <span className="text-slate-400 text-xs">Dalam Radius</span>
                            )}
                          </td>
                          <td>
                            <div className="flex items-center gap-1 font-mono text-[11px] text-slate-600">
                              <MapPin size={12} className="text-emerald-700 flex-shrink-0" />
                              <span>
                                {p.latitude ? `${p.latitude.toFixed(4)}, ${p.longitude.toFixed(4)}` : '-'}
                              </span>
                            </div>
                          </td>
                          <td>
                            <span className={`badge badge-${p.status.toLowerCase()}`}>
                              {getStatusPresensiLabel(p.status)}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              onClick={() => setSelectedItem(p)}
                              className="btn-detail"
                            >
                              Lihat Detail
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Bar */}
            {meta.totalPages > 1 && (
              <div className="mon-pagination">
                <span>
                  Halaman <strong>{meta.page}</strong> dari <strong>{meta.totalPages}</strong> ({meta.total} rekaman data)
                </span>
                <div className="mon-page-btns">
                  <button
                    onClick={() => setMeta((m) => ({ ...m, page: m.page - 1 }))}
                    disabled={meta.page <= 1}
                    className="mon-page-btn"
                  >
                    &larr; Sebelumnya
                  </button>
                  <button
                    onClick={() => setMeta((m) => ({ ...m, page: m.page + 1 }))}
                    disabled={meta.page >= meta.totalPages}
                    className="mon-page-btn"
                  >
                    Selanjutnya &rarr;
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ===== Modal Detail Presensi ===== */}
      {selectedItem && (
        <div className="mon-modal-overlay" onClick={() => setSelectedItem(null)}>
          <div className="mon-modal-card animate-fade-in" onClick={(e) => e.stopPropagation()}>
            <div className="mon-modal-header">
              <h3 className="mon-modal-title">
                <ClipboardCheck size={18} className="text-emerald-700" />
                <span>Rincian Verifikasi Presensi</span>
              </h3>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="mon-modal-close"
                aria-label="Tutup"
              >
                <X size={17} />
              </button>
            </div>

            {/* Photo preview */}
            <div className="mon-modal-photo-wrap">
              {selectedItem.fotoWajah || selectedItem.foto_wajah ? (
                <div className="mon-modal-photo-frame">
                  <img
                    src={selectedItem.fotoWajah || selectedItem.foto_wajah || ''}
                    alt="Foto Selfie Bukti"
                    className="w-full h-full object-cover"
                  />
                  <div className="mon-modal-photo-caption">
                    <span>Foto Selfie Presensi</span>
                    <span className="font-mono">{formatTime(selectedItem.waktu)} WIB</span>
                  </div>
                </div>
              ) : (
                <div className="mon-modal-qr-empty">
                  <p className="text-xs font-semibold text-slate-700">Presensi Berbasis QR Code</p>
                  <p className="text-[11px] text-slate-400" style={{ marginTop: 4 }}>
                    Check-in tercatat melalui pemindaian QR Code resmi asrama.
                  </p>
                </div>
              )}
            </div>

            <div className="mon-modal-details">
              <div className="mon-modal-detail-row">
                <span className="mon-modal-detail-key">Warga Asrama</span>
                <span className="mon-modal-detail-val">{selectedItem.user?.name}</span>
              </div>
              <div className="mon-modal-detail-row">
                <span className="mon-modal-detail-key">NIM</span>
                <span className="mon-modal-detail-val font-mono">{selectedItem.user?.nim || '-'}</span>
              </div>
              <div className="mon-modal-detail-row">
                <span className="mon-modal-detail-key">Gedung &amp; Kamar</span>
                <span className="mon-modal-detail-val">
                  {selectedItem.user?.gedung?.nama} ({selectedItem.user?.kamar?.nama || '-'})
                </span>
              </div>
              <div className="mon-modal-detail-row">
                <span className="mon-modal-detail-key">Waktu &amp; Sesi</span>
                <span className="mon-modal-detail-val font-mono">
                  {formatTime(selectedItem.waktu)} WIB ({selectedItem.jenisPresensi})
                </span>
              </div>
              <div className="mon-modal-detail-row">
                <span className="mon-modal-detail-key">Jarak ke Pusat</span>
                <span className="mon-modal-detail-val text-emerald-800">
                  {selectedItem.jarakMeter ?? selectedItem.jarak_meter
                    ? `${selectedItem.jarakMeter ?? selectedItem.jarak_meter} meter`
                    : 'Dalam Radius Terverifikasi'}
                </span>
              </div>
              <div className="mon-modal-detail-row">
                <span className="mon-modal-detail-key">Koordinat GPS</span>
                <span className="mon-modal-detail-val font-mono text-[11.5px]">
                  {selectedItem.latitude ? `${selectedItem.latitude.toFixed(5)}, ${selectedItem.longitude.toFixed(5)}` : '-'}
                </span>
              </div>
              <div className="mon-modal-detail-row">
                <span className="mon-modal-detail-key">Status Kehadiran</span>
                <span className={`badge badge-${selectedItem.status.toLowerCase()}`}>
                  {getStatusPresensiLabel(selectedItem.status)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedItem(null)}
              className="mon-modal-close-full"
            >
              Tutup Jendela
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
