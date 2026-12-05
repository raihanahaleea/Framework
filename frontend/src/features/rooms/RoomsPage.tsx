import { useEffect, useState } from 'react';
import {
  DoorOpen, Plus, Edit2, Power, Search, Loader2, ShieldCheck,
  Layers, Trash2, X,
} from 'lucide-react';
import api from '../../lib/api';
import { toast } from 'sonner';
import type { Kamar, Gedung, Lantai, Blok } from '../../types';
import './RoomsPage.css';

export default function RoomsPage() {
  const [rooms, setRooms] = useState<Kamar[]>([]);
  const [buildings, setBuildings] = useState<Gedung[]>([]);
  const [lantais, setLantais] = useState<Lantai[]>([]);
  const [bloks, setBloks] = useState<Blok[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBuilding, setSelectedBuilding] = useState<string>('');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Kamar | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showStructure, setShowStructure] = useState(false);

  const [form, setForm] = useState({
    no_kamar: '',
    kapasitas: 4,
    gedungId: '',
    lantaiId: '',
    blokId: '',
  });

  useEffect(() => {
    loadBuildings();
  }, []);

  useEffect(() => {
    loadRooms();
    loadLantais(selectedBuilding);
    setBloks([]);
    setForm((f) => ({ ...f, lantaiId: '', blokId: '' }));
  }, [selectedBuilding]);

  const loadBuildings = async () => {
    try {
      const res = await api.get('/buildings');
      setBuildings(res.data);
      if (res.data.length > 0 && !selectedBuilding) {
        setSelectedBuilding(res.data[0].id);
      }
    } catch (err: any) {
      console.error(err);
    }
  };

  const loadRooms = async () => {
    setLoading(true);
    try {
      const params: any = { includeInactive: 'true' };
      if (selectedBuilding) params.gedungId = selectedBuilding;
      const res = await api.get('/rooms', { params });
      setRooms(res.data.data || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Gagal memuat data kamar');
    } finally {
      setLoading(false);
    }
  };

  const loadLantais = async (gedungId: string) => {
    if (!gedungId) {
      setLantais([]);
      return;
    }
    try {
      const res = await api.get('/lantai', { params: { gedungId } });
      setLantais(res.data || []);
    } catch {
      setLantais([]);
    }
  };

  const loadBloks = async (lantaiId: string) => {
    if (!lantaiId) {
      setBloks([]);
      return;
    }
    try {
      const res = await api.get('/blok', { params: { lantaiId } });
      setBloks(res.data || []);
    } catch {
      setBloks([]);
    }
  };

  const openCreate = () => {
    setEditingRoom(null);
    setForm({
      no_kamar: '',
      kapasitas: 4,
      gedungId: selectedBuilding || (buildings[0]?.id ?? ''),
      lantaiId: '',
      blokId: '',
    });
    setShowModal(true);
  };

  const openEdit = (r: Kamar) => {
    setEditingRoom(r);
    setForm({
      no_kamar: r.noKamar || r.id,
      kapasitas: r.kapasitas,
      gedungId: r.gedungId,
      lantaiId: r.lantaiId || '',
      blokId: r.blokId || '',
    });
    if (r.gedungId && r.gedungId !== selectedBuilding) {
      setSelectedBuilding(r.gedungId);
    }
    if (r.lantaiId) loadBloks(r.lantaiId);
    setShowModal(true);
  };

  const handleToggleStatus = async (r: Kamar) => {
    try {
      await api.patch(`/rooms/${r.id}/status`, { isActive: !r.isActive });
      toast.success(`Kamar ${r.nama} berhasil di-${!r.isActive ? 'aktifkan' : 'nonaktifkan'}`);
      loadRooms();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Gagal mengubah status kamar');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.no_kamar.trim()) {
      toast.error('Nomor kamar wajib diisi');
      return;
    }
    if (!form.gedungId) {
      toast.error('Pilih gedung asrama');
      return;
    }
    if (!form.lantaiId) {
      toast.error('Pilih lantai');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        no_kamar: form.no_kamar.trim(),
        kapasitas: form.kapasitas,
        gedungId: form.gedungId,
        lantaiId: form.lantaiId,
        blokId: form.blokId || null,
      };
      if (editingRoom) {
        await api.patch(`/rooms/${editingRoom.id}`, payload);
        toast.success('Data kamar berhasil diperbarui');
      } else {
        await api.post('/rooms', payload);
        toast.success('Kamar baru berhasil ditambahkan');
      }
      setShowModal(false);
      loadRooms();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Gagal menyimpan data kamar');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = rooms.filter((r) =>
    (r.nama || r.id).toLowerCase().includes(search.toLowerCase()) ||
    (r.blok?.kode || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="rooms-page animate-fade-in">
      {/* ===== Header Banner ===== */}
      <div className="rooms-banner">
        <div className="rooms-banner-left">
          <div className="rooms-badge">
            <ShieldCheck size={14} />
            Panel Administrator • Manajemen Hunian
          </div>
          <h1 className="rooms-title">Data Kamar Asrama</h1>
          <p className="rooms-subtitle">
            Kelola unit kamar hunian, kapasitas penghuni, dan struktur gedung → lantai → blok.
          </p>
        </div>
        <div className="rooms-banner-right flex items-center gap-2">
          <button onClick={() => setShowStructure(true)} className="btn-tambah-kamar" style={{ background: '#475569' }}>
            <Layers size={16} />
            <span>Lantai & Blok</span>
          </button>
          <button onClick={openCreate} className="btn-tambah-kamar">
            <Plus size={16} />
            <span>Tambah Kamar</span>
          </button>
        </div>
      </div>

      {/* ===== Filters & Search Toolbar ===== */}
      <div className="rooms-filter-toolbar">
        <div className="rooms-search-box">
          <Search size={16} className="rooms-search-icon" />
          <input
            type="text"
            placeholder="Cari unit kamar / blok..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="rooms-search-input"
          />
        </div>

        <div>
          <select
            value={selectedBuilding}
            onChange={(e) => setSelectedBuilding(e.target.value)}
            className="rooms-select"
          >
            <option value="">Semua Gedung Asrama</option>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nama}
              </option>
            ))}
          </select>
        </div>

        <div className="rooms-count-card">
          <span>Total Unit Kamar:</span>
          <span className="rooms-count-val">{filtered.length} Unit</span>
        </div>
      </div>

      {/* ===== Structured Table ===== */}
      <div className="rooms-table-card">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-11 skeleton rounded-lg" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rooms-empty-state">
            <DoorOpen size={44} className="mx-auto mb-2 opacity-30 text-emerald-800" />
            <p className="rooms-empty-title">Tidak ada data unit kamar ditemukan</p>
            <p className="rooms-empty-desc">Silakan sesuaikan pilihan gedung atau tambahkan unit kamar baru.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="rooms-table">
              <thead>
                <tr>
                  <th>Nama Kamar</th>
                  <th>Gedung</th>
                  <th>Lantai</th>
                  <th>Blok</th>
                  <th>Kapasitas Penghuni</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => {
                  const occupied = r._count?.users ?? 0;
                  const kapasitas = r.kapasitas || 0;
                  return (
                    <tr key={r.id}>
                      <td>
                        <div className="room-name-wrapper">
                          <div className="room-icon-badge">
                            <DoorOpen size={16} />
                          </div>
                          <span className="room-name-text">{r.nama}</span>
                        </div>
                      </td>
                      <td>{r.gedung?.nama || '-'}</td>
                      <td>{r.lantai ? `Lantai ${r.lantai.nomor}` : (r.nomorLantai ? `Lantai ${r.nomorLantai}` : '-')}</td>
                      <td>{r.blok ? `Blok ${r.blok.kode}` : '-'}</td>
                      <td>
                        <div className="room-capacity-bar-wrapper">
                          <span className="font-semibold text-slate-800 font-mono text-[12.5px]">
                            {occupied} / {kapasitas} org
                            {occupied >= kapasitas && kapasitas > 0 && (
                              <span className="ml-1 text-[10px] text-red-600 font-bold">(PENUH)</span>
                            )}
                          </span>
                          <div className="room-capacity-track">
                            <div
                              className="room-capacity-fill"
                              style={{
                                width: `${kapasitas > 0 ? Math.min(100, (occupied / kapasitas) * 100) : 0}%`,
                                backgroundColor: occupied >= kapasitas && kapasitas > 0 ? '#ef4444' : '#047857'
                              }}
                            />
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${r.isActive ? 'badge-hadir' : 'badge-alpa'}`}>
                          {r.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => handleToggleStatus(r)}
                            className={`rooms-action-btn ${r.isActive ? 'btn-power-active' : 'btn-power-inactive'}`}
                            title={r.isActive ? 'Nonaktifkan Kamar' : 'Aktifkan Kamar'}
                          >
                            <Power size={14} />
                          </button>
                          <button
                            onClick={() => openEdit(r)}
                            className="rooms-action-btn btn-edit-fasil"
                            title="Edit Kamar"
                          >
                            <Edit2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah / Edit Kamar */}
      {showModal && (
        <div className="rooms-modal-overlay" onClick={() => setShowModal(false)}>
          <div className="rooms-modal-card animate-fade-in" onClick={(e) => e.stopPropagation()}>
            <h3 className="rooms-modal-title">
              {editingRoom ? 'Edit Data Kamar' : 'Tambah Kamar Baru'}
            </h3>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="rooms-form-label">Gedung Asrama</label>
                <select
                  required
                  value={form.gedungId}
                  onChange={(e) => {
                    const gedungId = e.target.value;
                    setForm({ ...form, gedungId, lantaiId: '', blokId: '' });
                    setBloks([]);
                    loadLantais(gedungId);
                  }}
                  className="rooms-form-select"
                >
                  <option value="">Pilih Gedung...</option>
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.nama}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="rooms-form-label">Lantai</label>
                <select
                  required
                  value={form.lantaiId}
                  onChange={(e) => {
                    const lantaiId = e.target.value;
                    setForm({ ...form, lantaiId, blokId: '' });
                    loadBloks(lantaiId);
                  }}
                  className="rooms-form-select"
                  disabled={!form.gedungId}
                >
                  <option value="">Pilih Lantai...</option>
                  {lantais.map((l) => (
                    <option key={l.id} value={l.id}>
                      Lantai {l.nomor}
                      {l.nama ? ` — ${l.nama}` : ''}
                    </option>
                  ))}
                </select>
                {form.gedungId && lantais.length === 0 && (
                  <p className="text-[11px] text-amber-600 mt-1">
                    Gedung ini belum memiliki lantai. Tambahkan lewat tombol "Lantai & Blok".
                  </p>
                )}
              </div>

              <div>
                <label className="rooms-form-label">Blok (opsional)</label>
                <select
                  value={form.blokId}
                  onChange={(e) => setForm({ ...form, blokId: e.target.value })}
                  className="rooms-form-select"
                  disabled={!form.lantaiId}
                >
                  <option value="">Tanpa blok</option>
                  {bloks.map((b) => (
                    <option key={b.id} value={b.id}>
                      Blok {b.kode}
                      {b.nama ? ` — ${b.nama}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="rooms-form-label">Nomor Kamar</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: A-L1-A01"
                    value={form.no_kamar}
                    onChange={(e) => setForm({ ...form, no_kamar: e.target.value })}
                    className="rooms-form-input"
                  />
                </div>
                <div>
                  <label className="rooms-form-label">Kapasitas (Orang)</label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    required
                    value={form.kapasitas}
                    onChange={(e) => setForm({ ...form, kapasitas: parseInt(e.target.value) || 1 })}
                    className="rooms-form-input"
                  />
                </div>
              </div>

              <div className="rooms-modal-actions">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="btn-modal-cancel"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-modal-submit flex items-center justify-center gap-1.5"
                >
                  {submitting ? <Loader2 size={14} className="animate-spin" /> : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Struktur Lantai & Blok */}
      {showStructure && (
        <StructureManager
          buildings={buildings}
          onClose={() => setShowStructure(false)}
          onChanged={() => {
            loadLantais(selectedBuilding);
            loadRooms();
          }}
        />
      )}
    </div>
  );
}

// ===================== Struktur Lantai & Blok Manager =====================

function StructureManager({
  buildings,
  onClose,
  onChanged,
}: {
  buildings: Gedung[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [gedungId, setGedungId] = useState(buildings[0]?.id || '');
  const [lantais, setLantais] = useState<Lantai[]>([]);
  const [bloks, setBloks] = useState<Record<string, Blok[]>>({});
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newLantai, setNewLantai] = useState('');
  const [newBlok, setNewBlok] = useState<Record<string, string>>({});

  const load = async (gid: string) => {
    if (!gid) {
      setLantais([]);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get('/lantai', { params: { gedungId: gid } });
      const list: Lantai[] = res.data || [];
      setLantais(list);
      const blokMap: Record<string, Blok[]> = {};
      await Promise.all(
        list.map(async (l) => {
          try {
            const b = await api.get('/blok', { params: { lantaiId: l.id } });
            blokMap[l.id] = b.data || [];
          } catch {
            blokMap[l.id] = [];
          }
        })
      );
      setBloks(blokMap);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Gagal memuat struktur');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(gedungId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gedungId]);

  const addLantai = async () => {
    const nomor = parseInt(newLantai);
    if (!nomor || nomor < 1) {
      toast.error('Nomor lantai tidak valid');
      return;
    }
    setBusy(true);
    try {
      await api.post('/lantai', { gedung_id: gedungId, nomor });
      toast.success(`Lantai ${nomor} ditambahkan`);
      setNewLantai('');
      await load(gedungId);
      onChanged();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Gagal menambah lantai');
    } finally {
      setBusy(false);
    }
  };

  const removeLantai = async (l: Lantai) => {
    if (!window.confirm(`Hapus Lantai ${l.nomor}? (hanya bisa jika belum ada kamar)`)) return;
    setBusy(true);
    try {
      await api.delete(`/lantai/${l.id}`);
      toast.success(`Lantai ${l.nomor} dihapus`);
      await load(gedungId);
      onChanged();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Gagal menghapus lantai');
    } finally {
      setBusy(false);
    }
  };

  const addBlok = async (lantaiId: string) => {
    const kode = (newBlok[lantaiId] || '').trim().toUpperCase();
    if (!kode) {
      toast.error('Kode blok wajib diisi');
      return;
    }
    setBusy(true);
    try {
      await api.post('/blok', { lantai_id: lantaiId, kode });
      toast.success(`Blok ${kode} ditambahkan`);
      setNewBlok((m) => ({ ...m, [lantaiId]: '' }));
      await load(gedungId);
      onChanged();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Gagal menambah blok');
    } finally {
      setBusy(false);
    }
  };

  const removeBlok = async (b: Blok) => {
    if (!window.confirm(`Hapus Blok ${b.kode}? (hanya bisa jika belum ada kamar)`)) return;
    setBusy(true);
    try {
      await api.delete(`/blok/${b.id}`);
      toast.success(`Blok ${b.kode} dihapus`);
      await load(gedungId);
      onChanged();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Gagal menghapus blok');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rooms-modal-overlay" onClick={onClose}>
      <div className="rooms-modal-card animate-fade-in max-w-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="rooms-modal-title mb-0">Struktur Lantai & Blok</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X size={18} />
          </button>
        </div>

        <div className="mb-3">
          <select
            value={gedungId}
            onChange={(e) => setGedungId(e.target.value)}
            className="rooms-form-select"
          >
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nama}
              </option>
            ))}
          </select>
        </div>

        {/* Tambah lantai */}
        <div className="flex items-center gap-2 mb-4">
          <input
            type="number"
            min="1"
            placeholder="No. lantai baru"
            value={newLantai}
            onChange={(e) => setNewLantai(e.target.value)}
            className="rooms-form-input"
            style={{ maxWidth: 160 }}
          />
          <button
            onClick={addLantai}
            disabled={busy}
            className="btn-modal-submit flex items-center gap-1.5"
          >
            <Plus size={14} /> Tambah Lantai
          </button>
        </div>

        {loading ? (
          <div className="p-4 space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 skeleton rounded-lg" />
            ))}
          </div>
        ) : lantais.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6">Belum ada lantai untuk gedung ini.</p>
        ) : (
          <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-1">
            {lantais.map((l) => (
              <div key={l.id} className="border border-slate-200 rounded-lg p-3">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Layers size={15} className="text-emerald-700" />
                    <span className="font-bold text-slate-800 text-sm">
                      Lantai {l.nomor}
                      {l.nama ? <span className="text-slate-400 font-normal"> — {l.nama}</span> : null}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      ({l._count?.kamar ?? 0} kamar, {l._count?.blok ?? 0} blok)
                    </span>
                  </div>
                  <button
                    onClick={() => removeLantai(l)}
                    className="text-red-500 hover:text-red-700 text-xs flex items-center gap-1"
                    title="Hapus lantai"
                  >
                    <Trash2 size={13} /> Hapus
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 mb-2">
                  {(bloks[l.id] || []).map((b) => (
                    <span
                      key={b.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700"
                    >
                      Blok {b.kode}
                      <button
                        onClick={() => removeBlok(b)}
                        className="text-red-400 hover:text-red-600"
                        title="Hapus blok"
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                  {(bloks[l.id] || []).length === 0 && (
                    <span className="text-[11px] text-slate-400 italic">Tanpa blok</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Kode blok (mis. A)"
                    value={newBlok[l.id] || ''}
                    onChange={(e) => setNewBlok((m) => ({ ...m, [l.id]: e.target.value }))}
                    className="rooms-form-input"
                    style={{ maxWidth: 180 }}
                  />
                  <button
                    onClick={() => addBlok(l.id)}
                    disabled={busy}
                    className="text-xs px-2.5 py-1.5 rounded-md bg-emerald-50 text-emerald-800 font-semibold hover:bg-emerald-100 border border-emerald-200"
                  >
                    + Blok
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
