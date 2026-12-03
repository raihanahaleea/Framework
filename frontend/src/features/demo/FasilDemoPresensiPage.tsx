import { useEffect, useState, useCallback } from 'react';
import { FlaskConical, Loader2, ShieldAlert } from 'lucide-react';
import api from '../../lib/api';
import DemoPresensiPanel from './DemoPresensiPanel';
import type { DemoStatusResponse } from '../../types';

export default function FasilDemoPresensiPage() {
  const [demoStatus, setDemoStatus] = useState<DemoStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadStatus = useCallback(async () => {
    try {
      const res = await api.get<DemoStatusResponse>('/demo/status');
      setDemoStatus(res.data);
    } catch (err) {
      console.error('Failed to fetch demo status:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[45vh] gap-3 text-slate-500 text-xs">
        <Loader2 size={28} className="animate-spin text-indigo-600" />
        <span>Memeriksa status Demo Mode...</span>
      </div>
    );
  }

  if (!demoStatus?.isActive || !demoStatus?.hasPermission || !demoStatus?.session) {
    return (
      <div className="max-w-lg mx-auto mt-10 bg-white border border-slate-200 rounded-2xl p-6 text-center shadow-sm">
        <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
          {demoStatus?.isActive ? <ShieldAlert size={24} /> : <FlaskConical size={24} />}
        </div>
        <h2 className="text-base font-bold text-slate-900">
          {demoStatus?.isActive
            ? 'Akses Simulasi Fasilitator Tidak Diizinkan'
            : 'Demo Mode Sedang Nonaktif'}
        </h2>
        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
          {demoStatus?.isActive
            ? 'Administrator belum memberikan izin simulasi kepada role Fasilitator pada sesi Demo Mode saat ini.'
            : 'Fitur simulasi presensi hanya tersedia ketika Administrator mengaktifkan Demo Mode dari panel Admin.'}
        </p>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <DemoPresensiPanel demoStatus={demoStatus} onRefreshStatus={loadStatus} />
    </div>
  );
}
