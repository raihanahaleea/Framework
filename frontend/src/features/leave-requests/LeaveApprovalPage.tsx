import { useEffect, useState } from 'react';
import {
  FileText, CheckCircle, XCircle, Eye, Loader2,
  ShieldCheck, X, Paperclip
} from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../hooks/useAuth';
import { formatDate, getStatusIzinLabel } from '../../lib/utils';
import { toast } from 'sonner';
import type { PengajuanIzin, PaginatedResponse } from '../../types';
import './LeaveApprovalPage.css';

export default function LeaveApprovalPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [data, setData] = useState<PengajuanIzin[]>([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 10, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [statusTab, setStatusTab] = useState<'ALL' | 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK'>('MENUNGGU');
  const [gedungFilter, setGedungFilter] = useState('');
  const [gedungList, setGedungList] = useState<{ id: string; nama: string; kode?: string | null }[]>([]);
  const [selected, setSelected] = useState<PengajuanIzin | null>(null);
  const [actionModal, setActionModal] = useState<{ item: PengajuanIzin; action: 'DISETUJUI' | 'DITOLAK' } | null>(null);
  const [catatan, setCatatan] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Admin dapat memfilter pengajuan per asrama (gedung)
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
    loadLeaves();
  }, [meta.page, statusTab, gedungFilter]);

  const loadLeaves = async () => {
    setLoading(true);
    try {
      const params: any = { page: meta.page, limit: meta.limit };
      if (statusTab !== 'ALL') params.status = statusTab;
      if (isAdmin && gedungFilter) params.gedungId = gedungFilter;

      const res = await api.get<PaginatedResponse<PengajuanIzin>>('/leave-requests', { params });
      setData(res.data.data);
      setMeta(res.data.meta);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleDecision = async () => {
    if (!actionModal) return;
    setSubmitting(true);
    try {
      await api.patch(`/leave-requests/${actionModal.item.id}/status`, {
        status: actionModal.action,
        catatanFasil: catatan.trim() || undefined,
      });
      toast.success(
        `Pengajuan izin berhasil ${actionModal.action === 'DISETUJUI' ? 'disetujui' : 'ditolak'}`
      );
      setActionModal(null);
      setCatatan('');
      loadLeaves();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Gagal memproses keputusan izin');
    } finally {
      setSubmitting(false);
    }
  };

  const statusBadge = (status: string) => {
    const cls = status === 'DISETUJUI' ? 'badge-disetujui' : status === 'DITOLAK' ? 'badge-ditolak' : 'badge-menunggu';
    return <span className={`badge ${cls}`}>{getStatusIzinLabel(status as any)}</span>;
  };

  const tabs = [
    { key: 'MENUNGGU', label: 'Perlu Ditinjau' },
    { key: 'DISETUJUI', label: 'Telah Disetujui' },
    { key: 'DITOLAK', label: 'Ditolak' },
    { key: 'ALL', label: 'Semua Permohonan' },
  ];

  return (
    <div className="lapp-page animate-fade-in">
      {/* ===== Header Banner ===== */}
      <div className="lapp-banner">
        <div className="lapp-banner-left">
          <div className="lapp-badge">
            <ShieldCheck size={14} />
            Portal Fasilitator • Verifikasi Perizinan
          </div>
          <h1 className="lapp-title">Verifikasi &amp; Persetujuan Izin Asrama</h1>
          <p className="lapp-subtitle">
            Tinjau, beri catatan arahan tata tertib, dan proses permohonan izin meninggalkan asrama yang diajukan oleh warga asrama.
          </p>
        </div>
      </div>

      {/* ===== Tabs Bar ===== */}
      <div className="lapp-tabs-bar" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => {
              setStatusTab(tab.key as any);
              setMeta((m) => ({ ...m, page: 1 }));
            }}
            className={`lapp-tab-btn ${statusTab === tab.key ? 'active' : ''}`}
          >
            <span>{tab.label}</span>
            {statusTab === tab.key && meta.total > 0 && (
              <span className="lapp-tab-count">{meta.total}</span>
            )}
          </button>
        ))}

        {isAdmin && gedungList.length > 0 && (
          <select
            value={gedungFilter}
            onChange={(e) => {
              setGedungFilter(e.target.value);
              setMeta((m) => ({ ...m, page: 1 }));
            }}
            className="mon-select"
            style={{ marginLeft: 'auto' }}
            title="Filter berdasarkan asrama"
          >
            <option value="">Semua Asrama</option>
            {gedungList.map((g) => (
              <option key={g.id} value={g.id}>{g.nama}</option>
            ))}
          </select>
        )}
      </div>

      {/* ===== List Cards ===== */}
      <div className="lapp-list-container">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-28 skeleton rounded-xl" />
            ))}
          </div>
        ) : data.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-12 text-center text-slate-400">
            <CheckCircle size={44} className="mx-auto mb-2 opacity-30 text-emerald-700" />
            <p className="text-xs font-semibold text-slate-700">Tidak ada permohonan izin dalam kategori ini</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Semua permohonan telah selesai diproses.</p>
          </div>
        ) : (
          data.map((item) => {
            const userInitial = item.user?.name ? item.user.name.charAt(0).toUpperCase() : 'W';

            return (
              <div key={item.id} className="lapp-item-card">
                <div className="lapp-item-top">
                  <div className="lapp-user-info">
                    <div className="lapp-user-avatar">{userInitial}</div>
                    <div>
                      <h3 className="lapp-user-name">{item.user?.name || 'Warga Asrama'}</h3>
                      <p className="lapp-user-nim">NIM: {item.user?.nim || '-'}</p>
                    </div>
                  </div>
                  <div>{statusBadge(item.status)}</div>
                </div>

                <div className="lapp-meta-grid">
                  <div className="lapp-meta-item">
                    <span className="lapp-meta-label">Jenis Izin:</span>
                    <span className="lapp-meta-val">{item.jenisIzin}</span>
                  </div>
                  <div className="lapp-meta-item">
                    <span className="lapp-meta-label">Periode:</span>
                    <span className="lapp-meta-val">
                      {formatDate(item.tanggalMulai)} &ndash; {formatDate(item.tanggalSelesai)}
                    </span>
                  </div>
                </div>

                <div className="lapp-reason-box">
                  <div className="lapp-reason-label">Alasan Permohonan:</div>
                  <p className="lapp-reason-text">{item.alasan}</p>
                </div>

                {item.catatanFasil && (
                  <div className={`lapp-catatan-box ${item.status === 'DITOLAK' ? 'ditolak' : ''}`}>
                    <strong>Catatan Petugas:</strong> {item.catatanFasil}
                  </div>
                )}

                <div className="lapp-item-actions">
                  <button
                    onClick={() => setSelected(item)}
                    className="btn-lapp-detail"
                  >
                    <Eye size={13} />
                    <span>Lihat Rincian</span>
                  </button>

                  {item.status === 'MENUNGGU' && !isAdmin && (
                    <>
                      <button
                        onClick={() => {
                          setActionModal({ item, action: 'DITOLAK' });
                          setCatatan('');
                        }}
                        className="btn-lapp-tolak"
                      >
                        <XCircle size={13} />
                        <span>Tolak</span>
                      </button>
                      <button
                        onClick={() => {
                          setActionModal({ item, action: 'DISETUJUI' });
                          setCatatan('Disetujui. Harap mematuhi tata tertib asrama.');
                        }}
                        className="btn-lapp-setujui"
                      >
                        <CheckCircle size={13} />
                        <span>Setujui</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}

        {meta.totalPages > 1 && (
          <div className="bg-white rounded-xl border border-slate-200/90 p-3.5 flex items-center justify-between text-xs text-slate-500">
            <span>
              Halaman <strong>{meta.page}</strong> dari <strong>{meta.totalPages}</strong> ({meta.total} data)
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setMeta((m) => ({ ...m, page: m.page - 1 }))}
                disabled={meta.page <= 1}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs disabled:opacity-40 font-semibold hover:bg-slate-50"
              >
                &larr; Sebelumnya
              </button>
              <button
                onClick={() => setMeta((m) => ({ ...m, page: m.page + 1 }))}
                disabled={meta.page >= meta.totalPages}
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs disabled:opacity-40 font-semibold hover:bg-slate-50"
              >
                Selanjutnya &rarr;
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ===== Action Decision Modal ===== */}
      {actionModal && (
        <div className="lapp-modal-overlay" onClick={() => setActionModal(null)}>
          <div className="lapp-modal-card animate-fade-in" onClick={(e) => e.stopPropagation()}>
            <div className="lapp-modal-header">
              <div className="lapp-modal-title-wrap">
                <div className={`lapp-modal-icon ${actionModal.action === 'DITOLAK' ? 'is-reject' : ''}`}>
                  {actionModal.action === 'DISETUJUI' ? <CheckCircle size={19} /> : <XCircle size={19} />}
                </div>
                <div>
                  <h3 className="lapp-modal-title">
                    {actionModal.action === 'DISETUJUI' ? 'Setujui Permohonan Izin' : 'Tolak Permohonan Izin'}
                  </h3>
                  <p className="lapp-modal-subtitle">
                    {actionModal.action === 'DISETUJUI'
                      ? 'Berikan catatan arahan sebelum menyetujui izin.'
                      : 'Berikan alasan penolakan agar penghuni mengetahui tindak lanjutnya.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="lapp-modal-close"
                aria-label="Tutup modal"
              >
                <X size={17} />
              </button>
            </div>

            <div className="lapp-modal-applicant">
              Konfirmasi status perizinan untuk <strong>{actionModal.item.user?.name}</strong> (NIM:{' '}
              <span className="font-mono">{actionModal.item.user?.nim || '-'}</span>)
            </div>

            <div className="lapp-modal-field">
              <label className="lapp-modal-label">
                Catatan Arahan / Alasan Keputusan (Opsional):
              </label>
              <textarea
                rows={3}
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                placeholder="Tuliskan catatan atau instruksi bagi penghuni..."
                className="lapp-modal-textarea"
              />
            </div>

            <div className="lapp-modal-footer">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="lapp-modal-btn-cancel"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleDecision}
                className={`lapp-modal-btn-confirm ${
                  actionModal.action === 'DISETUJUI' ? 'is-approve' : 'is-reject'
                }`}
              >
                {submitting ? <Loader2 size={14} className="animate-spin" /> : 'Konfirmasi Keputusan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== Detail Modal ===== */}
      {selected && (
        <div className="lapp-modal-overlay" onClick={() => setSelected(null)}>
          <div className="lapp-modal-card animate-fade-in" onClick={(e) => e.stopPropagation()}>
            <div className="lapp-modal-header">
              <div className="lapp-modal-title-wrap">
                <div className="lapp-modal-icon">
                  <FileText size={19} />
                </div>
                <div>
                  <h3 className="lapp-modal-title">Rincian Permohonan Izin</h3>
                  <p className="lapp-modal-subtitle">Informasi lengkap pengajuan izin warga asrama.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="lapp-modal-close"
                aria-label="Tutup modal"
              >
                <X size={17} />
              </button>
            </div>

            <div className="lapp-detail-panel">
              <div className="lapp-detail-row">
                <span className="lapp-detail-key">Pemohon</span>
                <span className="lapp-detail-val">
                  {selected.user?.name} ({selected.user?.nim || '-'})
                </span>
              </div>
              <div className="lapp-detail-row">
                <span className="lapp-detail-key">Jenis Izin</span>
                <span className="lapp-detail-val">{selected.jenisIzin}</span>
              </div>
              <div className="lapp-detail-row">
                <span className="lapp-detail-key">Periode Izin</span>
                <span className="lapp-detail-val">
                  {formatDate(selected.tanggalMulai)} &ndash; {formatDate(selected.tanggalSelesai)}
                </span>
              </div>
              <div className="lapp-detail-row">
                <span className="lapp-detail-key">Status</span>
                <div>{statusBadge(selected.status)}</div>
              </div>

              <div className="lapp-detail-section">
                <span className="lapp-detail-section-label">Alasan Permohonan</span>
                <p className="lapp-detail-note">{selected.alasan}</p>
              </div>

              {selected.catatanFasil && (
                <div className="lapp-detail-section">
                  <span className="lapp-detail-section-label">Catatan Petugas</span>
                  <p
                    className={`lapp-detail-note ${
                      selected.status === 'DITOLAK' ? 'is-rejected' : 'is-approved'
                    }`}
                  >
                    {selected.catatanFasil}
                  </p>
                </div>
              )}

              {selected.lampiran && selected.lampiran.length > 0 && (
                <div className="lapp-detail-section">
                  <span className="lapp-detail-section-label">
                    <Paperclip size={12} style={{ marginRight: 4, verticalAlign: -1 }} />
                    Lampiran Berkas ({selected.lampiran.length})
                  </span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {selected.lampiran.map((l) => (
                      <a
                        key={l.id}
                        href={l.url || `/uploads/izin/${l.namaFile}`}
                        target="_blank"
                        rel="noreferrer"
                        className="lapp-lampiran-link"
                      >
                        <Paperclip size={13} />
                        <span>{l.namaAsli}</span>
                        {l.ukuranFile ? (
                          <small style={{ color: '#9ca3af' }}>
                            ({(l.ukuranFile / 1024).toFixed(0)} KB)
                          </small>
                        ) : null}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSelected(null)}
              className="lapp-modal-close-full"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
