import { useEffect, useState } from 'react';
import { History, Sun, Moon, Filter, Search, Download, ChevronLeft, ChevronRight, Camera, X, ShieldCheck, FlaskConical, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import api from '../../lib/api';
import { useAuth } from '../../hooks/useAuth';
import { formatDate, formatTime, getStatusPresensiLabel } from '../../lib/utils';
import type { Presensi, PaginatedResponse } from '../../types';
import './RiwayatPresensiPage.css';

export default function RiwayatPresensiPage() {
  const { user } = useAuth();
  const [viewMode, setViewMode] = useState<'OFFICIAL' | 'DEMO'>('OFFICIAL');
  const [data, setData] = useState<Presensi[]>([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 10, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [filters, setFilters] = useState({ tanggalMulai: '', tanggalSelesai: '', jenisPresensi: '' });
  const [selectedItem, setSelectedItem] = useState<(Presensi & { isDemo?: boolean; simulatedTime?: string; lokasi?: string }) | null>(null);

  useEffect(() => {
    loadData();
  }, [meta.page, filters, viewMode]);

  const loadData = async () => {
    setLoading(true);
    try {
      const params: any = { page: meta.page, limit: meta.limit };
      if (filters.tanggalMulai) params.tanggalMulai = filters.tanggalMulai;
      if (filters.tanggalSelesai) params.tanggalSelesai = filters.tanggalSelesai;
      if (filters.jenisPresensi) params.jenisPresensi = filters.jenisPresensi;

      const endpoint = viewMode === 'DEMO' ? '/demo/my-history' : '/attendance/me';
      const res = await api.get<PaginatedResponse<Presensi>>(endpoint, { params });
      setData(res.data.data || []);
      setMeta(res.data.meta || { total: 0, page: 1, limit: 10, totalPages: 0 });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleExportPDF = async () => {
    setExporting(true);
    try {
      const params: any = { page: 1, limit: 1000 };
      if (filters.tanggalMulai) params.tanggalMulai = filters.tanggalMulai;
      if (filters.tanggalSelesai) params.tanggalSelesai = filters.tanggalSelesai;
      if (filters.jenisPresensi) params.jenisPresensi = filters.jenisPresensi;

      const endpoint = viewMode === 'DEMO' ? '/demo/my-history' : '/attendance/me';
      const res = await api.get<PaginatedResponse<Presensi>>(endpoint, { params });
      const rowsData = res.data?.data?.length ? res.data.data : data;

      if (!rowsData || rowsData.length === 0) {
        toast.info('Tidak ada data riwayat presensi untuk diekspor.');
        return;
      }

      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();

      // Header Banner Strip
      doc.setFillColor(4, 120, 87);
      doc.rect(0, 0, pageWidth, 24, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text('SISTEM INFORMASI PRESENSI ASRAMA (SIPRESMA)', 14, 10);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.text('UPT Asrama Mahasiswa Universitas Andalas', 14, 16.5);

      const modeTitle =
        viewMode === 'DEMO'
          ? 'LAPORAN RIWAYAT SIMULASI DEMO PRESENSI'
          : 'LAPORAN RIWAYAT PRESENSI RESMI PENGHUNI';
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(modeTitle, pageWidth - 14, 13, { align: 'right' });

      // Resident & Filter Metadata
      doc.setTextColor(30, 41, 59);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'bold');
      doc.text('Nama Penghuni', 14, 33);
      doc.text('NIM', 14, 39);
      doc.text('Gedung / Kamar', 14, 45);

      doc.setFont('helvetica', 'normal');
      doc.text(`: ${user?.name || '-'}`, 46, 33);
      doc.text(`: ${user?.nim || '-'}`, 46, 39);
      const roomLabel = user?.gedung?.nama
        ? `${user.gedung.nama}${user.kamar?.nama ? ` (${user.kamar.nama})` : ''}`
        : user?.kamar?.nama || '-';
      doc.text(`: ${roomLabel}`, 46, 45);

      const periodeText =
        filters.tanggalMulai || filters.tanggalSelesai
          ? `${filters.tanggalMulai || 'Awal'} s/d ${filters.tanggalSelesai || 'Sekarang'}`
          : 'Semua Periode';
      const sesiText = filters.jenisPresensi ? `Sesi ${filters.jenisPresensi}` : 'Semua Sesi';

      doc.setFont('helvetica', 'bold');
      doc.text('Periode Filter', 155, 33);
      doc.text('Sesi Presensi', 155, 39);
      doc.text('Tanggal Cetak', 155, 45);

      doc.setFont('helvetica', 'normal');
      doc.text(`: ${periodeText}`, 185, 33);
      doc.text(`: ${sesiText}`, 185, 39);
      doc.text(`: ${formatDate(new Date())} (${formatTime(new Date())} WIB)`, 185, 45);

      const tableRows = rowsData.map((item, idx) => {
        const distance = item.jarakMeter ?? item.jarak_meter;
        const waktuStr =
          viewMode === 'DEMO' && (item as any).simulatedTime
            ? `${(item as any).simulatedTime} WIB (Simulasi)`
            : `${formatTime(item.waktu)} WIB`;
        const coordsStr = item.latitude ? `${item.latitude.toFixed(5)}, ${item.longitude.toFixed(5)}` : '-';
        const lokasiStr =
          (item as any).lokasi || (item.jenisPresensi === 'SUBUH' ? 'Masjid Nurul Ilmi UNAND' : 'Asrama UNAND');

        return [
          idx + 1,
          formatDate(item.tanggalPresensi),
          `${item.jenisPresensi === 'SUBUH' ? 'Subuh' : 'Malam'}${viewMode === 'DEMO' ? ' (DEMO)' : ''}`,
          waktuStr,
          lokasiStr,
          distance !== undefined && distance !== null ? `${distance} m` : 'Dalam Radius',
          coordsStr,
          getStatusPresensiLabel(item.status),
        ];
      });

      autoTable(doc, {
        startY: 51,
        head: [['No', 'Tanggal Presensi', 'Sesi', 'Waktu Check-In', 'Lokasi', 'Jarak', 'Koordinat GPS', 'Status']],
        body: tableRows,
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 8.5,
          cellPadding: 3,
          textColor: [30, 41, 59],
          lineColor: [226, 232, 240],
          lineWidth: 0.25,
        },
        headStyles: {
          fillColor: viewMode === 'DEMO' ? [15, 118, 110] : [4, 120, 87],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'left',
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 11 },
          2: { cellWidth: 26 },
          5: { halign: 'right', cellWidth: 22 },
          7: { halign: 'center', cellWidth: 24, fontStyle: 'bold' },
        },
        didDrawPage: (hookData) => {
          const pageCount = doc.getNumberOfPages();
          const pageHeight = doc.internal.pageSize.getHeight();
          doc.setFontSize(8);
          doc.setTextColor(100, 116, 139);
          const footerNote =
            viewMode === 'DEMO'
              ? 'Catatan: Dokumen ini berisi data simulasi Demo Mode dan tidak memengaruhi kehadiran resmi.'
              : 'Dokumen dicetak otomatis melalui Sistem Informasi Presensi Asrama (SIPRESMA) UNAND.';
          doc.text(footerNote, 14, pageHeight - 8);
          doc.text(`Halaman ${hookData.pageNumber} dari ${pageCount}`, pageWidth - 14, pageHeight - 8, {
            align: 'right',
          });
        },
      });

      const prefix = viewMode === 'DEMO' ? 'riwayat_simulasi_demo' : 'riwayat_presensi_resmi';
      doc.save(`${prefix}_${new Date().toISOString().split('T')[0]}.pdf`);
      toast.success(`Berhasil mengekspor ${rowsData.length} data riwayat presensi ke PDF.`);
    } catch (err) {
      console.error('Export PDF failed:', err);
      toast.error('Gagal mengekspor data riwayat presensi ke PDF.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="riwayat-page animate-fade-in">
      {/* Page Header */}
      <div className="page-header">
        <div className="riwayat-header-row">
          <div>
            <h1 className="page-title">
              <History size={20} className="page-title-icon" />
              Riwayat Presensi
            </h1>
            <p className="page-subtitle">Daftar rekaman kehadiran presensi foto selfie dan validasi geofence Anda di asrama</p>
          </div>
          <div className="riwayat-header-actions">
            <button
              type="button"
              onClick={handleExportPDF}
              disabled={exporting || loading}
              className="btn-outline"
              style={{ fontSize: 11.5 }}
              title="Unduh riwayat presensi dalam format PDF"
            >
              {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              <span>{exporting ? 'Menyiapkan PDF...' : 'Ekspor Data (PDF)'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mode Switcher Tabs: Resmi vs Demo */}
      <div className="riwayat-mode-bar">
        <div className="riwayat-mode-tabs">
          <button
            type="button"
            onClick={() => {
              setViewMode('OFFICIAL');
              setMeta((m) => ({ ...m, page: 1 }));
            }}
            className={`riwayat-mode-btn ${viewMode === 'OFFICIAL' ? 'is-active' : ''}`}
          >
            <ShieldCheck size={15} />
            <span>Riwayat Presensi Resmi</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setViewMode('DEMO');
              setMeta((m) => ({ ...m, page: 1 }));
            }}
            className={`riwayat-mode-btn ${viewMode === 'DEMO' ? 'is-demo-active' : ''}`}
          >
            <FlaskConical size={15} />
            <span>Riwayat Simulasi Demo</span>
          </button>
        </div>

        <span className="riwayat-mode-hint">
          {viewMode === 'OFFICIAL'
            ? 'Menampilkan riwayat kehadiran operasional resmi.'
            : 'Menampilkan hasil simulasi Demo Mode pribadi (terpisah dari data resmi).'}
        </span>
      </div>

      {/* Filter Bar */}
      <div className="card riwayat-filter-card">
        <div className="card-body">
          <div className="riwayat-filter-label">
            <Filter size={13} style={{ color: '#047857' }} />
            <span>Filter Periode &amp; Sesi</span>
          </div>
          <div className="filter-bar">
            <div>
              <label className="filter-label">Dari Tanggal</label>
              <input
                type="date"
                value={filters.tanggalMulai}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, tanggalMulai: e.target.value }));
                  setMeta((m) => ({ ...m, page: 1 }));
                }}
                className="filter-input"
                style={{ fontFamily: 'monospace' }}
              />
            </div>
            <div>
              <label className="filter-label">Sampai Tanggal</label>
              <input
                type="date"
                value={filters.tanggalSelesai}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, tanggalSelesai: e.target.value }));
                  setMeta((m) => ({ ...m, page: 1 }));
                }}
                className="filter-input"
                style={{ fontFamily: 'monospace' }}
              />
            </div>
            <div>
              <label className="filter-label">Sesi Presensi</label>
              <select
                value={filters.jenisPresensi}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, jenisPresensi: e.target.value }));
                  setMeta((m) => ({ ...m, page: 1 }));
                }}
                className="filter-select"
              >
                <option value="">Semua Sesi</option>
                <option value="SUBUH">Sesi Subuh</option>
                <option value="MALAM">Sesi Malam</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Results Count */}
      <div className="riwayat-results-info">
        <Search size={13} />
        <span>Menampilkan <strong>{data.length}</strong> dari <strong>{meta.total}</strong> rekaman presensi</span>
      </div>

      {/* Table */}
      <div className="card">
        {loading ? (
          <div style={{ padding: 24 }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="skel" style={{ height: 40, marginBottom: 8, borderRadius: 8 }} />
            ))}
          </div>
        ) : data.length === 0 ? (
          <div className="empty-state">
            <History size={40} className="empty-state-icon" />
            <p className="empty-state-text">Tidak ada data riwayat presensi</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>No</th>
                  <th>Bukti Foto</th>
                  <th>Tanggal Presensi</th>
                  <th>Sesi Presensi</th>
                  <th>Waktu Check-In</th>
                  <th>Jarak Asrama</th>
                  <th>Titik GPS</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {data.map((item, idx) => {
                  const photo = item.fotoWajah || item.foto_wajah;
                  const distance = item.jarakMeter ?? item.jarak_meter;

                  return (
                    <tr key={item.id}>
                      <td style={{ color: '#9ca3af', fontWeight: 500 }}>
                        {(meta.page - 1) * meta.limit + idx + 1}
                      </td>
                      <td>
                        {photo ? (
                          <div
                            onClick={() => setSelectedItem(item)}
                            className="riwayat-thumb-box"
                            title="Klik untuk memperbesar bukti foto"
                          >
                            <img
                              src={photo}
                              alt="Bukti Absensi"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ) : (
                          <span
                            className="riwayat-qr-tag"
                            title="Data absensi lama menggunakan QR Code"
                          >
                            QR Code
                          </span>
                        )}
                      </td>
                      <td style={{ fontWeight: 600, color: '#111827' }}>
                        {formatDate(item.tanggalPresensi)}
                      </td>
                      <td>
                        <span className="riwayat-session-cell">
                          {item.jenisPresensi === 'SUBUH' ? (
                            <Sun size={13} style={{ color: '#f59e0b' }} />
                          ) : (
                            <Moon size={13} style={{ color: '#047857' }} />
                          )}
                          {item.jenisPresensi === 'SUBUH' ? 'Subuh' : 'Malam'}
                          {viewMode === 'DEMO' && (
                            <span className="riwayat-demo-badge">DEMO</span>
                          )}
                        </span>
                      </td>
                      <td style={{ fontFamily: 'monospace', fontSize: 11.5 }}>
                        {viewMode === 'DEMO' && (item as any).simulatedTime
                          ? `${(item as any).simulatedTime} WIB (Simulasi)`
                          : `${formatTime(item.waktu)} WIB`}
                      </td>
                      <td style={{ fontSize: 11, fontWeight: 500 }}>
                        {distance !== undefined && distance !== null ? (
                          <span style={{ color: distance <= 200 ? '#047857' : '#b91c1c' }}>
                            {distance} m
                          </span>
                        ) : (
                          <span style={{ color: '#9ca3af' }}>Dalam Radius</span>
                        )}
                      </td>
                      <td style={{ fontFamily: 'monospace', fontSize: 11, color: '#6b7280' }}>
                        {item.latitude ? `${item.latitude.toFixed(4)}, ${item.longitude.toFixed(4)}` : '-'}
                      </td>
                      <td>
                        <span className={`status-badge ${item.status.toLowerCase()}`}>
                          {getStatusPresensiLabel(item.status)}
                        </span>
                      </td>
                      <td>
                        <button
                          onClick={() => setSelectedItem(item)}
                          className="btn-outline"
                          style={{ fontSize: 11, padding: '4px 8px' }}
                        >
                          Detail
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {meta.totalPages > 1 && (
          <div className="pagination">
            <span>
              Halaman {meta.page} dari {meta.totalPages} ({meta.total} total)
            </span>
            <div className="pagination-buttons">
              <button
                onClick={() => setMeta((m) => ({ ...m, page: m.page - 1 }))}
                disabled={meta.page <= 1}
                className="pagination-btn"
              >
                <ChevronLeft size={14} />
                Sebelumnya
              </button>
              <button
                onClick={() => setMeta((m) => ({ ...m, page: m.page + 1 }))}
                disabled={meta.page >= meta.totalPages}
                className="pagination-btn"
              >
                Selanjutnya
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Detail Modal with Selfie Photo */}
      {selectedItem && (
        <div
          className="riwayat-modal-backdrop animate-fade-in"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="riwayat-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="riwayat-modal-head">
              <h3 className="riwayat-modal-title">
                <Camera size={16} className="text-emerald-700" />
                <span>Bukti Presensi Kehadiran</span>
              </h3>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={17} />
              </button>
            </div>

            {/* Photo preview container */}
            <div className="riwayat-modal-photo-wrap">
              {selectedItem.fotoWajah || selectedItem.foto_wajah ? (
                <div className="riwayat-modal-photo-frame">
                  <img
                    src={selectedItem.fotoWajah || selectedItem.foto_wajah || ''}
                    alt="Bukti Selfie"
                    className="w-full h-full object-cover"
                  />
                  <div className="riwayat-modal-photo-overlay">
                    <span>Foto Selfie Langsung</span>
                    <span className="font-mono">{formatTime(selectedItem.waktu)} WIB</span>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border-2 border-dashed border-slate-200 text-center bg-slate-50" style={{ padding: 20 }}>
                  <p className="text-xs font-medium text-slate-600">Presensi QR Code (Data Lama)</p>
                  <p className="text-[11px] text-slate-400" style={{ marginTop: 4 }}>
                    Rekaman presensi ini diverifikasi menggunakan mekanisme QR Code sebelum fitur kamera selfie diaktifkan.
                  </p>
                </div>
              )}
            </div>

            {/* Info details */}
            <div className="riwayat-modal-details">
              <div className="riwayat-modal-detail-row">
                <span className="text-slate-500">Tanggal &amp; Sesi</span>
                <span className="font-semibold text-slate-900">
                  {formatDate(selectedItem.tanggalPresensi)} ({selectedItem.jenisPresensi})
                </span>
              </div>
              <div className="riwayat-modal-detail-row">
                <span className="text-slate-500">Waktu Validasi</span>
                <span className="font-mono text-slate-900">{formatTime(selectedItem.waktu)} WIB</span>
              </div>
              <div className="riwayat-modal-detail-row">
                <span className="text-slate-500">Jarak ke Asrama</span>
                <span className="font-semibold text-emerald-800">
                  {selectedItem.jarakMeter ?? selectedItem.jarak_meter
                    ? `${selectedItem.jarakMeter ?? selectedItem.jarak_meter} meter`
                    : 'Dalam Radius Terverifikasi'}
                </span>
              </div>
              <div className="riwayat-modal-detail-row">
                <span className="text-slate-500">Koordinat GPS</span>
                <span className="font-mono text-[11px] text-slate-600">
                  {selectedItem.latitude ? `${selectedItem.latitude.toFixed(5)}, ${selectedItem.longitude.toFixed(5)}` : '-'}
                </span>
              </div>
              <div className="riwayat-modal-detail-row">
                <span className="text-slate-500">Status</span>
                <span className={`status-badge ${selectedItem.status.toLowerCase()}`}>
                  {getStatusPresensiLabel(selectedItem.status)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedItem(null)}
              className="riwayat-modal-close-btn"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
