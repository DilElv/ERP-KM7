'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  drawAttendanceWatermark,
  formatGps,
  formatWibDate,
  formatWibTime,
} from '@/lib/attendance-watermark';

export interface AttendanceCapture {
  file: File;
  serverTimestamp: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
}

interface LiveCameraProps {
  type: 'CHECK-IN' | 'CHECK-OUT';
  employeeName: string;
  employeeId: string;
  initialShift?: string | null;
  effectiveShift?: string | null;
  busy?: boolean;
  onCapture: (capture: AttendanceCapture) => void | Promise<void>;
  onClose: () => void;
}

interface PositionState {
  latitude: number;
  longitude: number;
  accuracy: number | null;
}

const getPositionOnce = () =>
  new Promise<PositionState>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Perangkat/browser ini tidak mendukung GPS.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
        }),
      (error) => {
        const message =
          error.code === error.PERMISSION_DENIED
            ? 'Izin lokasi ditolak. Aktifkan izin lokasi untuk absensi.'
            : error.code === error.POSITION_UNAVAILABLE
              ? 'Lokasi GPS tidak tersedia. Coba di area terbuka.'
              : 'Waktu permintaan GPS habis. Coba lagi.';
        reject(new Error(message));
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 0 }
    );
  });

const fetchServerTime = async (): Promise<string> => {
  const response = await fetch('/api/v1/hris/time', { cache: 'no-store' });
  const data = await response.json();
  if (!data.success || !data.serverTime) {
    throw new Error(data.message || 'Waktu server tidak tersedia.');
  }
  return String(data.serverTime);
};

export function LiveCamera({
  type,
  employeeName,
  employeeId,
  initialShift,
  effectiveShift,
  busy = false,
  onCapture,
  onClose,
}: LiveCameraProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const watchRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [cameraState, setCameraState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [cameraError, setCameraError] = useState('');
  const [position, setPosition] = useState<PositionState | null>(null);
  const [locationState, setLocationState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [locationError, setLocationError] = useState('');
  const [serverOffset, setServerOffset] = useState<number | null>(null);
  const [clockError, setClockError] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [capturing, setCapturing] = useState(false);
  const [actionError, setActionError] = useState('');

  // Kunci scroll + tombol Escape.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy && !capturing) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [busy, capturing, onClose]);

  // Jam yang ditampilkan adalah waktu server (offset), bukan jam perangkat.
  useEffect(() => {
    let active = true;
    fetchServerTime()
      .then((iso) => {
        if (!active) return;
        setServerOffset(new Date(iso).getTime() - Date.now());
        setClockError('');
      })
      .catch((error: Error) => {
        if (active) setClockError(error.message);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Kamera live.
  useEffect(() => {
    let cancelled = false;
    const video = videoRef.current;
    setCameraState('loading');
    setCameraError('');

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      setCameraError('Browser ini tidak mendukung kamera langsung. Gunakan unggah foto sebagai cadangan.');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      })
      .then(async (stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (video) {
          video.srcObject = stream;
          try {
            await video.play();
          } catch {
            // Autoplay video muda biasanya tetap berhasil; error ditangani di preview.
          }
        }
        setCameraState('ready');
      })
      .catch((error: Error) => {
        if (cancelled) return;
        setCameraState('error');
        setCameraError(
          /NotAllowed|Permission/i.test(error.name) || /denied|izin/i.test(error.message)
            ? 'Izin kamera ditolak. Aktifkan izin kamera lalu coba lagi.'
            : 'Kamera tidak dapat dibuka. Periksa perangkat atau gunakan unggah foto.'
        );
      });

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (video) video.srcObject = null;
    };
  }, [attempt]);

  // GPS aktual, diperbarui selama kamera terbuka.
  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationState('error');
      setLocationError('Perangkat ini tidak mendukung GPS.');
      return;
    }
    setLocationState('loading');
    setLocationError('');

    const finalize = (next: PositionState) => {
      setPosition(next);
      setLocationState('ready');
    };
    const fail = (error: GeolocationPositionError) => {
      setLocationState('error');
      setLocationError(
        error.code === error.PERMISSION_DENIED
          ? 'Izin lokasi ditolak. Aktifkan izin lokasi untuk absensi.'
          : error.code === error.POSITION_UNAVAILABLE
            ? 'Lokasi GPS tidak tersedia. Coba di area terbuka.'
            : 'Waktu permintaan GPS habis. Coba lagi.'
      );
    };

    navigator.geolocation.getCurrentPosition(
      (value) =>
        finalize({
          latitude: value.coords.latitude,
          longitude: value.coords.longitude,
          accuracy: Number.isFinite(value.coords.accuracy) ? value.coords.accuracy : null,
        }),
      fail,
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 0 }
    );

    watchRef.current = navigator.geolocation.watchPosition(
      (value) =>
        finalize({
          latitude: value.coords.latitude,
          longitude: value.coords.longitude,
          accuracy: Number.isFinite(value.coords.accuracy) ? value.coords.accuracy : null,
        }),
      fail,
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 5_000 }
    );

    return () => {
      if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
      watchRef.current = null;
    };
  }, [attempt]);

  const currentServerIso =
    serverOffset === null ? null : new Date(nowMs + serverOffset).toISOString();

  const stampCanvas = useCallback(
    async (
      source: CanvasImageSource,
      width: number,
      height: number,
      mirror: boolean,
      gps: PositionState
    ) => {
      if (serverOffset === null) throw new Error('Waktu server belum tersedia.');
      const serverTimestamp = await fetchServerTime();
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas tidak tersedia.');

      if (mirror) {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(source, 0, 0, width, height);
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      drawAttendanceWatermark(ctx, width, height, {
        type,
        employeeName,
        employeeId,
        serverTimestamp,
        latitude: gps.latitude,
        longitude: gps.longitude,
        accuracy: gps.accuracy,
        initialShift,
        effectiveShift,
      });

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.92)
      );
      if (!blob) throw new Error('Gagal membuat foto watermark.');
      return {
        file: new File([blob], `absensi-km7-${type.toLowerCase()}-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        }),
        serverTimestamp,
      };
    },
    [employeeId, employeeName, effectiveShift, initialShift, serverOffset, type]
  );

  const capture = async () => {
    setActionError('');
    setCapturing(true);
    try {
      const video = videoRef.current;
      if (cameraState !== 'ready' || !video || video.videoWidth === 0) {
        throw new Error('Kamera belum siap.');
      }
      if (locationState !== 'ready' || !position) {
        throw new Error(locationError || 'Lokasi GPS belum tersedia. Aktifkan izin lokasi.');
      }
      const freshPosition = await getPositionOnce().catch(() => position);
      setPosition(freshPosition);
      const maxWidth = 1440;
      const scale = Math.min(1, maxWidth / video.videoWidth);
      const width = Math.max(1, Math.round(video.videoWidth * scale));
      const height = Math.max(1, Math.round(video.videoHeight * scale));
      const stamped = await stampCanvas(video, width, height, true, freshPosition);

      await onCapture({
        ...stamped,
        latitude: freshPosition.latitude,
        longitude: freshPosition.longitude,
        accuracy: freshPosition.accuracy,
      });
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Gagal mengambil foto.');
    } finally {
      setCapturing(false);
    }
  };

  const pickFallbackFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setActionError('');
    setCapturing(true);
    try {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        throw new Error('Format foto harus JPG, PNG, atau WEBP.');
      }
      if (file.size > 5 * 1024 * 1024) throw new Error('Ukuran foto maksimal 5 MB.');
      if (!position) throw new Error(locationError || 'Lokasi GPS wajib tersedia untuk watermark.');
      const url = URL.createObjectURL(file);
      try {
        const image = await new Promise<HTMLImageElement>((resolve, reject) => {
          const element = new Image();
          element.onload = () => resolve(element);
          element.onerror = () => reject(new Error('Foto tidak dapat diproses.'));
          element.src = url;
        });
        const maxWidth = 1440;
        const scale = Math.min(1, maxWidth / image.naturalWidth);
        const width = Math.max(1, Math.round(image.naturalWidth * scale));
        const height = Math.max(1, Math.round(image.naturalHeight * scale));
        const stamped = await stampCanvas(image, width, height, false, position);
        await onCapture({
          ...stamped,
          latitude: position.latitude,
          longitude: position.longitude,
          accuracy: position.accuracy,
        });
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Gagal memproses foto.');
    } finally {
      setCapturing(false);
    }
  };

  const previewIso = currentServerIso ?? new Date().toISOString();
  const disabled = busy || capturing || cameraState !== 'ready' || locationState !== 'ready';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Kamera ${type === 'CHECK-IN' ? 'check-in' : 'check-out'}`}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#04120C]/85 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy && !capturing) onClose();
      }}
    >
      <div className="flex max-h-[96dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#071B15] text-white shadow-[0_30px_100px_rgba(0,0,0,0.55)]">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#B4E884]">
              Absensi KM7
            </p>
            <h2 className="mt-1 text-lg font-extrabold tracking-tight">
              {type === 'CHECK-IN' ? 'Check-in' : 'Check-out'} dengan watermark permanen
            </h2>
            <p className="mt-1 text-xs text-white/60">
              Waktu server, GPS aktual, nama, dan shift tampil sebelum &amp; sesudah capture.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy || capturing}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-40"
            aria-label="Tutup kamera"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="relative aspect-[4/3] min-h-0 w-full overflow-hidden bg-black">
          <video
            ref={videoRef}
            muted
            playsInline
            autoPlay
            className="h-full w-full -scale-x-100 object-cover"
          />

          {cameraState !== 'ready' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#04120C]/95 p-6 text-center">
              <span className="material-symbols-outlined text-4xl text-[#B4E884]">
                {cameraState === 'loading' ? 'videocam' : 'no_photography'}
              </span>
              <p className="max-w-sm text-sm text-white/75">
                {cameraState === 'loading' ? 'Membuka kamera…' : cameraError}
              </p>
              {cameraState === 'error' && (
                <button
                  type="button"
                  onClick={() => setAttempt((value) => value + 1)}
                  className="min-h-11 rounded-full border border-white/25 px-4 text-xs font-bold text-white hover:bg-white/10"
                >
                  Coba kamera lagi
                </button>
              )}
            </div>
          )}

          {/* Overlay live: sama dengan isi yang dibakar ke piksel. */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-[linear-gradient(0deg,rgba(3,18,9,0.97)_0%,rgba(3,18,9,0.88)_55%,transparent_100%)] px-4 pb-4 pt-14 sm:px-5">
            <div className="mb-2 h-1 w-14 rounded-full bg-[#B4E884]" />
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/70">
              KM7 MINISOCCER · {type}
            </p>
            <p className="mt-1 truncate text-lg font-extrabold leading-tight sm:text-xl">
              {employeeName} <span className="text-white/45">· ID {employeeId.slice(0, 8)}</span>
            </p>
            <p className="mt-1 text-[11px] font-semibold text-white/85 sm:text-xs">
              {formatWibDate(previewIso)} · {formatWibTime(previewIso)} WIB
            </p>
            <p className="mt-0.5 truncate text-[10px] text-white/65 sm:text-[11px]">
              GPS:{' '}
              {position
                ? formatGps(position.latitude, position.longitude, position.accuracy)
                : 'mencari lokasi…'}
            </p>
            {initialShift && (
              <p className="mt-0.5 truncate text-[10px] text-white/65 sm:text-[11px]">
                Shift awal: {initialShift}
              </p>
            )}
            {effectiveShift && (
              <p className="mt-0.5 truncate text-[10px] font-semibold text-[#B4E884] sm:text-[11px]">
                Shift efektif: {effectiveShift}
              </p>
            )}
            <p className="mt-1 text-[9px] uppercase tracking-[0.12em] text-white/40">
              Waktu server · GPS aktual · watermark permanen
            </p>
          </div>
        </div>

        <div className="space-y-3 border-t border-white/10 px-5 py-4">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold ${
                locationState === 'ready'
                  ? 'bg-[#B4E884]/15 text-[#B4E884]'
                  : locationState === 'error'
                    ? 'bg-red-500/15 text-red-200'
                    : 'bg-white/10 text-white/70'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]">location_on</span>
              {locationState === 'ready' ? 'GPS terkunci' : locationState === 'error' ? 'GPS gagal' : 'Mencari GPS…'}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold ${
                serverOffset !== null
                  ? 'bg-[#B4E884]/15 text-[#B4E884]'
                  : 'bg-white/10 text-white/70'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]">schedule</span>
              {serverOffset !== null ? 'Waktu server tersinkron' : clockError || 'Sinkron waktu…'}
            </span>
            <span className="rounded-full bg-white/10 px-2.5 py-1 font-bold text-white/70">
              {type}
            </span>
          </div>

          {(locationError || clockError) && (
            <p className="text-xs text-amber-200">
              {locationError || clockError} Tombol capture aktif setelah GPS dan waktu server tersedia.
            </p>
          )}
          {actionError && <p role="alert" className="text-xs text-red-200">{actionError}</p>}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy || capturing || !position}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 px-4 text-xs font-bold text-white/75 transition hover:bg-white/10 disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-[18px]">upload</span>
              Unggah foto (cadangan)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="user"
              onChange={(event) => void pickFallbackFile(event)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => void capture()}
              disabled={disabled}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#B4E884] px-6 text-sm font-extrabold text-[#10231B] transition hover:bg-[#C9F5A2] disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-white/40"
            >
              <span className="material-symbols-outlined text-[19px]">
                {capturing ? 'hourglass_top' : 'photo_camera'}
              </span>
              {capturing ? 'Memproses…' : `Ambil foto ${type === 'CHECK-IN' ? 'check-in' : 'check-out'}`}
            </button>
          </div>
          <p className="text-[10px] leading-relaxed text-white/40">
            Foto diambil dari kamera live, lalu watermark dibakar ke piksel. Check-in dan check-out
            memakai capture serta waktu server yang terpisah.
          </p>
        </div>
      </div>
    </div>
  );
}
