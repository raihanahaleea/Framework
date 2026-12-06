import { useEffect, useState, useRef } from 'react';
import {
  FlaskConical, Sun, Moon, MapPin, Clock, Camera, RotateCcw,
  CheckCircle2, XCircle, AlertTriangle, RefreshCw, Check, Loader2, Navigation
} from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../hooks/useAuth';
import { toast } from 'sonner';
import { extractSingleFaceDescriptor } from '../../lib/faceRecognition';
import type { DemoStatusResponse, JenisPresensi } from '../../types';
import '../attendance/PresensiPage.css';

interface DemoPresensiPanelProps {
  demoStatus: DemoStatusResponse;
  onRefreshStatus: () => Promise<void>;
}

export default function DemoPresensiPanel({ demoStatus, onRefreshStatus }: DemoPresensiPanelProps) {
  const { user } = useAuth();
  const session = demoStatus.session!;

  const [selectedJenis, setSelectedJenis] = useState<JenisPresensi>(session.jenisPresensi || 'SUBUH');
  const [submitting, setSubmitting] = useState(false);

  // Camera state (mandatory live selfie)
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [faceDescriptor, setFaceDescriptor] = useState<number[] | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Sync default selectedJenis if admin changes active session type
  useEffect(() => {
    setSelectedJenis(session.jenisPresensi || 'SUBUH');
  }, [session.jenisPresensi]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const evaluation = session.evaluations[selectedJenis];
  const alreadyDone = Boolean(demoStatus.myDemoRecords?.[selectedJenis]);

  const startCamera = async () => {
    setCameraError('');
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      });
      streamRef.current = stream;
      setIsCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
    } catch (err: any) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setCameraError('Izin kamera ditolak. Harap berikan izin kamera di browser Anda.');
      } else {
        setCameraError('Gagal mengakses kamera: ' + (err.message || 'Periksa kamera perangkat.'));
      }
      setIsCameraActive(false);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  };

  useEffect(() => {
    if (!photoPreview && !alreadyDone && !isCameraActive && !cameraError) {
      startCamera();
    }
  }, [photoPreview, alreadyDone, isCameraActive, cameraError]);

  // Attach MediaStream once <video> mounts into the DOM
  useEffect(() => {
    if (isCameraActive && !photoPreview && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      videoRef.current.play().catch(() => {});
    }
  }, [isCameraActive, photoPreview]);

  const handleCapturePhoto = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const width = video.videoWidth || 640;
    const height = video.videoHeight || 640;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, width, height);
    ctx.restore();

    try {
      const faceResult = await extractSingleFaceDescriptor(canvas);
      setFaceDescriptor(faceResult.descriptor);
      canvas.toBlob(
        (blob) => {
          if (blob) {
            setPhotoBlob(blob);
            setPhotoPreview(canvas.toDataURL('image/jpeg', 0.85));
            stopCamera();
            toast.success('Foto selfie demo & fitur wajah berhasil dipindai!');
          }
        },
        'image/jpeg',
        0.85,
      );
    } catch (err: any) {
      toast.error(err?.message || 'Wajah tidak terdeteksi di kamera. Silakan ulangi.');
    }
  };

  const handleRetake = () => {
    setPhotoBlob(null);
    setPhotoPreview(null);
    setFaceDescriptor(null);
    startCamera();
  };

  const handleSubmitDemo = async () => {
    if (!photoBlob) {
      toast.error('Foto selfie wajib diambil terlebih dahulu sebelum mengirim presensi demo.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('foto_wajah', photoBlob, `demo_${selectedJenis.toLowerCase()}_${user?.nim || 'user'}_${Date.now()}.jpg`);
      formData.append('jenisPresensi', selectedJenis);
      if (faceDescriptor) {
        formData.append('faceDescriptor', JSON.stringify(faceDescriptor));
      }

      const res = await api.post('/demo/check-in', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      toast.success(res.data?.message || `[DEMO] Presensi ${selectedJenis} berhasil tercatat!`);
      setPhotoBlob(null);
      setPhotoPreview(null);
      await onRefreshStatus();
    } catch (err: any) {
      const resMsg = err?.response?.data?.message;
      const msg = Array.isArray(resMsg) ? resMsg.join(', ') : resMsg || 'Simulasi presensi demo ditolak';
      toast.error(msg);
      await onRefreshStatus();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="demo-panel-wrap">
      <canvas ref={canvasRef} style={{ display: 'none' }} />

      {/* Clean Institutional Demo Mode Banner */}
      <div className="demo-notice-banner">
        <div className="demo-notice-content">
          <div className="demo-notice-icon">
            <FlaskConical size={18} />
          </div>
          <div>
            <div className="demo-notice-badge">
              <span className="demo-notice-dot" />
              <span>Demo Mode Aktif — Presensi Pengujian</span>
            </div>
            <p className="demo-notice-text">
              Anda sedang menggunakan <strong>lingkungan simulasi</strong> yang diatur Admin. Koordinat GPS dan waktu di bawah adalah data simulasi, diberi label <strong>DEMO</strong>, serta terpisah dari rekap kehadiran resmi.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRefreshStatus}
          className="demo-sync-btn"
        >
          <RefreshCw size={13} />
          <span>Sinkronkan Sesi</span>
        </button>
      </div>

      <div className="presensi-layout">
        {/* Left: Camera + Simulated GPS & Time Validation */}
        <div className="presensi-left">
          <div className="presensi-camera-card">
            <div className="presensi-camera-dark-panel">
              {/* Session Switcher */}
              <div className="presensi-session-switcher">
                <button
                  type="button"
                  onClick={() => setSelectedJenis('SUBUH')}
                  className={`session-tab-btn ${selectedJenis === 'SUBUH' ? 'active' : ''}`}
                >
                  <Sun size={15} style={{ color: selectedJenis === 'SUBUH' ? '#fff' : '#f59e0b' }} />
                  <span>Presensi Subuh (MNI)</span>
                  {demoStatus.myDemoRecords?.SUBUH && (
                    <span className="session-tab-badge">✓ Demo Tercatat</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedJenis('MALAM')}
                  className={`session-tab-btn ${selectedJenis === 'MALAM' ? 'active night' : ''}`}
                >
                  <Moon size={15} style={{ color: selectedJenis === 'MALAM' ? '#fff' : '#818cf8' }} />
                  <span>Presensi Malam (Asrama)</span>
                  {demoStatus.myDemoRecords?.MALAM && (
                    <span className="session-tab-badge">✓ Demo Tercatat</span>
                  )}
                </button>
              </div>

              {/* Target & Schedule Banner */}
              <div className={`session-info-banner ${selectedJenis === 'SUBUH' ? 'subuh' : 'malam'}`}>
                <MapPin size={16} style={{ flexShrink: 0 }} />
                <div style={{ flex: 1 }}>
                  <div>
                    <strong>Lokasi Tujuan:</strong> {evaluation.lokasiNama} (Radius Maks: {evaluation.maxRadiusMeters} m)
                  </div>
                  <div style={{ opacity: 0.9, marginTop: 2 }}>
                    <strong>Jadwal Resmi:</strong> {evaluation.jadwalStr} | <strong>Waktu Simulasi:</strong>{' '}
                    <span className="font-mono underline">{session.simulatedTime} WIB</span>
                  </div>
                </div>
              </div>

              {/* Camera Viewport */}
              <div className="camera-viewport">
                {photoPreview ? (
                  <>
                    <img src={photoPreview} alt="Preview Foto Demo" className="camera-preview-img" />
                    <div className="camera-overlay">
                      <div className="camera-face-frame has-photo">
                        <div className="cam-corner tl" />
                        <div className="cam-corner tr" />
                        <div className="cam-corner bl" />
                        <div className="cam-corner br" />
                      </div>
                    </div>
                  </>
                ) : isCameraActive ? (
                  <>
                    <video ref={videoRef} playsInline muted autoPlay className="camera-video" />
                    <div className="camera-overlay">
                      <div className="camera-face-frame">
                        <div className="cam-corner tl" />
                        <div className="cam-corner tr" />
                        <div className="cam-corner bl" />
                        <div className="cam-corner br" />
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="camera-placeholder">
                    <div className="camera-placeholder-icon">
                      <Camera size={28} />
                    </div>
                    <p className="camera-placeholder-text">
                      {alreadyDone
                        ? `Simulasi presensi ${selectedJenis} pada sesi demo ini sudah tercatat.`
                        : 'Kamera belum aktif. Klik tombol di bawah untuk mengambil foto selfie.'}
                    </p>
                    {!alreadyDone && (
                      <button type="button" onClick={startCamera} className="btn-capture-selfie">
                        <Camera size={14} />
                        Nyalakan Kamera
                      </button>
                    )}
                  </div>
                )}
              </div>

              {cameraError && (
                <div className="camera-error-banner">
                  <AlertTriangle size={15} />
                  <span>{cameraError}</span>
                </div>
              )}

              {!alreadyDone && (
                <div className="camera-controls">
                  {photoPreview ? (
                    <button type="button" onClick={handleRetake} className="btn-retake-selfie">
                      <RotateCcw size={14} />
                      Ulangi Foto
                    </button>
                  ) : isCameraActive ? (
                    <button type="button" onClick={handleCapturePhoto} className="btn-capture-selfie">
                      <Camera size={15} />
                      Ambil Foto Selfie
                    </button>
                  ) : null}
                </div>
              )}

              {/* Simulation Metrics Grid */}
              <div className="gps-panel-container">
                <div
                  className={`gps-status-card ${
                    evaluation.gpsValid && evaluation.timeValid ? 'valid' : 'invalid'
                  }`}
                >
                  <div className="gps-status-header">
                    <div className="gps-status-row">
                      <Navigation size={14} />
                      <span>
                        {evaluation.gpsValid && evaluation.timeValid
                          ? 'Simulasi Memenuhi Syarat GPS & Jadwal'
                          : 'Simulasi Akan Ditolak oleh Validasi Backend'}
                      </span>
                    </div>
                    <span
                      className={`gps-pill ${
                        evaluation.gpsValid && evaluation.timeValid ? 'valid' : 'invalid'
                      }`}
                    >
                      SIMULASI
                    </span>
                  </div>
                </div>

                <div className="gps-metrics-grid">
                  {/* Simulated GPS Card */}
                  <div className={`metric-card ${evaluation.gpsValid ? 'metric-valid' : 'metric-invalid'}`}>
                    <div className="metric-header">
                      <span className="metric-title">Jarak GPS Simulasi</span>
                      <span className={`metric-badge ${evaluation.gpsValid ? 'badge-ok' : 'badge-bad'}`}>
                        {evaluation.gpsValid ? 'Dalam Radius' : 'Di Luar Radius'}
                      </span>
                    </div>
                    <div className="metric-value">{evaluation.distanceMeters} m</div>
                    <div className="metric-sub">
                      Batas radius: <strong>{evaluation.maxRadiusMeters} m</strong> ({session.coordinateScenario})
                    </div>
                    <div className="metric-coords">
                      Simulasi: {session.simulatedLat.toFixed(5)}, {session.simulatedLong.toFixed(5)}
                    </div>
                  </div>

                  {/* Simulated Time Card */}
                  <div className={`metric-card ${evaluation.timeValid ? 'metric-valid' : 'metric-invalid'}`}>
                    <div className="metric-header">
                      <span className="metric-title">Waktu Simulasi (WIB)</span>
                      <span className={`metric-badge ${evaluation.timeValid ? 'badge-ok' : 'badge-bad'}`}>
                        {evaluation.timeValid ? 'Sesuai Jadwal' : 'Di Luar Jadwal'}
                      </span>
                    </div>
                    <div className="metric-value">{session.simulatedTime} WIB</div>
                    <div className="metric-sub">
                      Jadwal resmi: <strong>{evaluation.jadwalStr}</strong>
                    </div>
                    <div className="metric-coords">Zona waktu: Asia/Jakarta (Simulasi)</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Participant Info + Validation Summary + Submit */}
        <div className="presensi-right">
          <div className="card">
            <div className="card-header">
              <div className="card-header-title" style={{ fontSize: 13 }}>
                <FlaskConical size={15} className="text-emerald-700" />
                <span>Ringkasan Simulasi Uji</span>
              </div>
            </div>
            <div className="demo-summary-body">
              <div className="demo-summary-row">
                <span className="demo-summary-label">Peserta Uji</span>
                <span className="demo-summary-val">
                  {user?.name} ({user?.role})
                </span>
              </div>
              <div className="demo-summary-row">
                <span className="demo-summary-label">Lokasi Tujuan</span>
                <span className="demo-summary-val">{evaluation.lokasiNama}</span>
              </div>
              <div className="demo-summary-row">
                <span className="demo-summary-label">Validasi GPS (Haversine)</span>
                {evaluation.gpsValid ? (
                  <span className="demo-summary-val text-emerald-700">
                    <CheckCircle2 size={14} /> Lolos ({evaluation.distanceMeters} m)
                  </span>
                ) : (
                  <span className="demo-summary-val text-rose-600">
                    <XCircle size={14} /> Ditolak ({evaluation.distanceMeters} m)
                  </span>
                )}
              </div>
              <div className="demo-summary-row">
                <span className="demo-summary-label">Validasi Jadwal WIB</span>
                {evaluation.timeValid ? (
                  <span className="demo-summary-val text-emerald-700">
                    <CheckCircle2 size={14} /> Lolos ({session.simulatedTime})
                  </span>
                ) : (
                  <span className="demo-summary-val text-rose-600">
                    <XCircle size={14} /> Di Luar Jadwal
                  </span>
                )}
              </div>
              <div className="demo-summary-row">
                <span className="demo-summary-label">Bukti Foto Selfie</span>
                {photoBlob ? (
                  <span className="demo-summary-val text-emerald-700">
                    <CheckCircle2 size={14} /> Siap Diunggah
                  </span>
                ) : (
                  <span className="demo-summary-val text-amber-600">
                    <Clock size={14} /> Belum Diambil
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="presensi-action">
            {alreadyDone ? (
              <div className="presensi-done-card">
                <CheckCircle2 size={22} style={{ color: '#047857', flexShrink: 0 }} />
                <div>
                  <p className="presensi-done-title">Presensi DEMO {selectedJenis} Tercatat</p>
                  <p className="presensi-done-sub">
                    Data pengujian telah disimpan dengan label DEMO (terpisah dari data resmi).
                  </p>
                </div>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleSubmitDemo}
                  disabled={!photoBlob || submitting}
                  className="btn-primary presensi-submit-btn"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={18} className="spin" />
                      <span>Mengirim Simulasi Demo...</span>
                    </>
                  ) : (
                    <>
                      <Check size={18} />
                      <span>Kirim Presensi Demo ({selectedJenis})</span>
                    </>
                  )}
                </button>
                {!photoBlob && (
                  <p style={{ fontSize: 11.5, color: '#b45309', textAlign: 'center', marginTop: 8 }}>
                    Ambil foto selfie terlebih dahulu (wajib pada Demo Mode).
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
