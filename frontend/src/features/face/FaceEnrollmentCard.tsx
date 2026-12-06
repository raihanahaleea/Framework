import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
  UserCheck,
} from 'lucide-react';
import api from '../../lib/api';
import { toast } from 'sonner';
import { extractSingleFaceDescriptor, loadFaceModels } from '../../lib/faceRecognition';
import '../attendance/PresensiPage.css';

interface FaceEnrollmentCardProps {
  onEnrolled: () => Promise<void> | void;
  embedded?: boolean;
}

export default function FaceEnrollmentCard({ onEnrolled, embedded = false }: FaceEnrollmentCardProps) {
  const [modelsReady, setModelsReady] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [descriptor, setDescriptor] = useState<number[] | null>(null);
  const [qualityScore, setQualityScore] = useState<number | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    loadFaceModels()
      .then(() => setModelsReady(true))
      .catch(() => {
        setCameraError('Gagal memuat model deteksi wajah. Silakan refresh halaman.');
      });

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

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
        setCameraError('Izin kamera ditolak. Harap izinkan akses kamera pada browser Anda.');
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
    if (modelsReady && !photoPreview && !isCameraActive && !cameraError) {
      startCamera();
    }
  }, [modelsReady, photoPreview, isCameraActive, cameraError]);

  // Attach MediaStream once <video> mounts into the DOM
  useEffect(() => {
    if (isCameraActive && !photoPreview && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      videoRef.current.play().catch(() => {});
    }
  }, [isCameraActive, photoPreview]);

  const handleCapture = async () => {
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

    setExtracting(true);
    try {
      const result = await extractSingleFaceDescriptor(canvas);
      setDescriptor(result.descriptor);
      setQualityScore(result.score);
      setPhotoPreview(canvas.toDataURL('image/jpeg', 0.85));
      stopCamera();
      toast.success('Wajah berhasil dipindai! Klik Simpan Pendaftaran Wajah.');
    } catch (err: any) {
      toast.error(err?.message || 'Wajah tidak terdeteksi, silakan ulangi.');
    } finally {
      setExtracting(false);
    }
  };

  const handleRetake = () => {
    setPhotoPreview(null);
    setDescriptor(null);
    setQualityScore(null);
    startCamera();
  };

  const handleEnroll = async () => {
    if (!descriptor) return;
    setSubmitting(true);
    try {
      const res = await api.post('/face/enroll', {
        descriptor,
        qualityScore,
        livenessPassed: true,
        livenessMethod: 'SINGLE_FACE_DETECTION',
      });
      toast.success(res.data?.message || 'Pendaftaran wajah berhasil!');
      await onEnrolled();
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Gagal menyimpan pendaftaran wajah';
      toast.error(Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={embedded ? 'space-y-4' : 'presensi-page animate-fade-in'}>
      <canvas ref={canvasRef} style={{ display: 'none' }} />

      <div className={embedded ? 'grid grid-cols-1 lg:grid-cols-2 gap-4 items-start' : 'presensi-layout'}>
        <div className="presensi-left">
          {!embedded && (
            <div className="presensi-header-card card">
              <div className="card-header">
                <div className="card-header-title">
                  <UserCheck size={16} style={{ color: '#047857' }} />
                  Pendaftaran Wajah Penghuni (Wajib Sebelum Presensi)
                </div>
              </div>
              <div className="card-body">
                <p className="presensi-intro-text">
                  Untuk mencegah titip absen, setiap penghuni wajib mendaftarkan wajahnya <strong>satu kali</strong> sebelum dapat melakukan presensi. Pastikan wajah terlihat jelas tanpa masker/penutup dan hanya Anda sendiri di depan kamera.
                </p>
              </div>
            </div>
          )}

          <div className="presensi-camera-card">
            <div className="presensi-camera-dark-panel">
              <div className="camera-viewport">
                {photoPreview ? (
                  <>
                    <img src={photoPreview} alt="Preview Pendaftaran Wajah" className="camera-preview-img" />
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
                      {!modelsReady ? <Loader2 size={28} className="spin" /> : <Camera size={28} />}
                    </div>
                    <p className="camera-placeholder-text">
                      {!modelsReady
                        ? 'Memuat modul deteksi wajah...'
                        : 'Kamera belum aktif. Klik tombol di bawah untuk memulai pendaftaran wajah.'}
                    </p>
                    {modelsReady && (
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

              <div className="camera-controls">
                {photoPreview ? (
                  <button type="button" onClick={handleRetake} className="btn-retake-selfie">
                    <RotateCcw size={14} />
                    Ulangi Foto Wajah
                  </button>
                ) : isCameraActive ? (
                  <button
                    type="button"
                    onClick={handleCapture}
                    disabled={extracting}
                    className="btn-capture-selfie"
                  >
                    {extracting ? <Loader2 size={15} className="spin" /> : <Camera size={15} />}
                    <span>{extracting ? 'Memindai Wajah...' : 'Ambil Foto Wajah'}</span>
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        <div className="presensi-right">
          <div className="card">
            <div className="card-header">
              <div className="card-header-title" style={{ fontSize: 13 }}>
                <ShieldCheck size={15} style={{ color: '#047857' }} />
                Status Pendaftaran Biometrik
              </div>
            </div>
            <div className="card-body" style={{ fontSize: 12.5, color: '#475569', lineHeight: 1.6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                {descriptor ? (
                  <CheckCircle2 size={16} style={{ color: '#047857' }} />
                ) : (
                  <AlertTriangle size={16} style={{ color: '#f59e0b' }} />
                )}
                <strong style={{ color: descriptor ? '#047857' : '#b45309' }}>
                  {descriptor
                    ? `Wajah Terdeteksi (Skor: ${Math.round((qualityScore || 0) * 100)}%)`
                    : 'Menunggu Pengambilan Foto Wajah'}
                </strong>
              </div>
              <p style={{ fontSize: 11.5, color: '#64748b' }}>
                Data fitur wajah Anda disimpan terenkripsi dan dikunci pada akun ini agar tidak dapat digunakan oleh orang lain (anti titip absen).
              </p>
            </div>
          </div>

          <div className="presensi-action">
            <button
              type="button"
              onClick={handleEnroll}
              disabled={!descriptor || submitting}
              className="btn-primary presensi-submit-btn"
            >
              {submitting ? (
                <>
                  <Loader2 size={18} className="spin" />
                  <span>Menyimpan Data Wajah...</span>
                </>
              ) : (
                <>
                  <Check size={18} />
                  <span>Simpan Pendaftaran Wajah</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
