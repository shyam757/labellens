import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Camera, Smartphone, Upload } from 'lucide-react';
import { ApiClientError, readProductPhoto } from '../api/client';
import {
  attachStreamToVideo,
  captureNativeStill,
  isSupportedPhotoFile,
  makeLabelPhoto,
  openRearCameraStream,
  prepareUploadPhoto,
  safePlayVideo,
} from '../utils/labelPhoto';

const MAX_BYTES = 5 * 1024 * 1024;
type CameraPhase = 'closed' | 'opening' | 'preview' | 'capturing';

export function ProductPhotoInput({ onRead, onScanIngredients }: {
  onRead: (text: string) => void;
  onScanIngredients: () => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const nativeCameraInput = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraSession = useRef<AbortController | null>(null);
  const activeRead = useRef<AbortController | null>(null);
  const [cameraPhase, setCameraPhase] = useState<CameraPhase>('closed');
  const [frameReady, setFrameReady] = useState(false);
  const [reading, setReading] = useState(false);
  const [slowRead, setSlowRead] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => () => {
    cameraSession.current?.abort();
    activeRead.current?.abort();
  }, []);

  useEffect(() => {
    if (!reading) {
      setSlowRead(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowRead(true), 4000);
    return () => window.clearTimeout(timer);
  }, [reading]);

  const closeCamera = () => {
    cameraSession.current?.abort();
    cameraSession.current = null;
    streamRef.current = null;
    setCameraPhase('closed');
    setFrameReady(false);
  };

  useEffect(() => {
    if (cameraPhase === 'preview' && videoRef.current) {
      attachStreamToVideo(videoRef.current, streamRef.current);
      if (videoRef.current.videoWidth > 0 && videoRef.current.videoHeight > 0) {
        setFrameReady(true);
      }
    }
  }, [cameraPhase]);

  useEffect(() => {
    if (cameraPhase !== 'preview') return;
    const poll = window.setInterval(() => {
      const video = videoRef.current;
      if (video && video.videoWidth > 0 && video.videoHeight > 0) {
        setFrameReady(true);
      }
    }, 250);
    const onVisibility = () => {
      if (document.hidden) closeCamera();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [cameraPhase]);

  const openCamera = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      nativeCameraInput.current?.click();
      return;
    }

    const session = new AbortController();
    cameraSession.current = session;
    setCameraPhase('opening');
    try {
      const stream = await openRearCameraStream();
      const stopTracks = () => stream.getTracks().forEach((track) => track.stop());
      if (session.signal.aborted) {
        stopTracks();
        return;
      }
      session.signal.addEventListener('abort', stopTracks, { once: true });
      streamRef.current = stream;
      setCameraPhase('preview');
    } catch (err) {
      if (session.signal.aborted) return;
      closeCamera();
      setError(err instanceof DOMException && err.name === 'NotAllowedError'
        ? 'Camera permission was denied. Allow camera access in your browser, use Phone camera app, or upload a photo.'
        : 'The live camera could not open on this browser. Use Phone camera app or upload a photo.');
    }
  };

  const readPhoto = async (file: File) => {
    setError('');
    if (!isSupportedPhotoFile(file)) {
      setError('Choose a photo (JPEG, PNG, WebP, or phone camera image) of the front of the product.');
      return;
    }

    activeRead.current?.abort();
    const controller = new AbortController();
    activeRead.current = controller;
    setReading(true);
    try {
      const prepared = await prepareUploadPhoto(file);
      if (controller.signal.aborted) return;
      if (prepared.size > MAX_BYTES) {
        setError('Crop the photo around the front label or save a copy under 5 MB, then upload it again.');
        return;
      }
      const text = await readProductPhoto(prepared, controller.signal);
      if (!controller.signal.aborted) onRead(text);
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(
          err instanceof ApiClientError || err instanceof Error
            ? err.message
            : 'The photo could not be read. Try again.',
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setReading(false);
        activeRead.current = null;
      }
    }
  };

  const readSelectedPhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) void readPhoto(file);
  };

  const capturePhoto = async () => {
    const video = videoRef.current;
    const session = cameraSession.current;
    if (!video || !session || !frameReady || cameraPhase !== 'preview') return;
    setCameraPhase('capturing');
    setError('');
    try {
      const still = await captureNativeStill(streamRef.current?.getVideoTracks()[0]);
      if (session.signal.aborted) return;
      const photo = still ?? await makeLabelPhoto(video, 0, 0, video.videoWidth, video.videoHeight);
      if (session.signal.aborted) return;
      closeCamera();
      void readPhoto(photo);
    } catch {
      if (session.signal.aborted) return;
      setCameraPhase('preview');
      setError('Could not capture the photo. Try Phone camera app or upload a photo.');
    }
  };

  const markFrameReady = (event: React.SyntheticEvent<HTMLVideoElement>) => {
    const el = event.currentTarget;
    safePlayVideo(el);
    setFrameReady(el.videoWidth > 0 && el.videoHeight > 0);
  };

  return (
    <section id="product-photo" aria-labelledby="product-photo-heading"
      className="rounded-xl border border-brand-200 bg-brand-50 p-4">
      <h4 id="product-photo-heading" className="text-sm font-semibold text-slate-900">
        Share a photo of the front label
      </h4>
      <p className="mt-1 text-sm text-slate-700">
        Include the brand, product name and SPF if shown. LabelLens discards the photo after reading it.
      </p>
      <input ref={fileInput} type="file" hidden aria-label="Product front photo"
        accept="image/*" disabled={reading} onChange={readSelectedPhoto} />
      <input ref={nativeCameraInput} type="file" hidden aria-label="Capture product front photo with device camera"
        accept="image/*" capture="environment" disabled={reading} onChange={readSelectedPhoto} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className="editorial-primary disabled:opacity-70"
          disabled={reading} onClick={() => {
            closeCamera();
            fileInput.current?.click();
          }}>
          <Upload size={16} aria-hidden="true" /> Upload product photo
        </button>
        {cameraPhase === 'closed' ? (
          <button type="button" className="editorial-secondary disabled:opacity-70"
            disabled={reading} onClick={() => void openCamera()}>
            <Camera size={16} aria-hidden="true" /> Take product photo
          </button>
        ) : (
          <button type="button" className="editorial-secondary" onClick={closeCamera}>Close camera</button>
        )}
        <button type="button" className="editorial-secondary disabled:opacity-70"
          disabled={reading} onClick={() => {
            closeCamera();
            nativeCameraInput.current?.click();
          }}>
          <Smartphone size={16} aria-hidden="true" /> Phone camera app
        </button>
      </div>
      {cameraPhase === 'opening' && <p role="status" className="mt-2 text-sm">Opening camera…</p>}
      {(cameraPhase === 'preview' || cameraPhase === 'capturing') && (
        <div className="mt-3 space-y-2">
          <video ref={videoRef} autoPlay muted playsInline aria-label="Product camera preview"
            onLoadedMetadata={markFrameReady} onLoadedData={markFrameReady}
            onCanPlay={markFrameReady} onPlaying={markFrameReady}
            className="aspect-video w-full rounded-lg bg-slate-900 object-contain" />
          <button type="button" className="editorial-primary disabled:opacity-70"
            disabled={!frameReady || cameraPhase === 'capturing'} onClick={() => void capturePhoto()}>
            <Camera size={16} aria-hidden="true" />
            {cameraPhase === 'capturing' ? 'Capturing…' : 'Capture product photo'}
          </button>
        </div>
      )}
      {reading && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-700">
          <p role="status">
            {slowRead
              ? 'Waking up the free label scanner (first scan after idle can take ~30–45s) — reading the front label…'
              : 'Reading the front label…'}
          </p>
          <button type="button" className="font-semibold text-brand-700 underline" onClick={() => {
            activeRead.current?.abort();
            activeRead.current = null;
            setReading(false);
          }}>Cancel</button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-amber-900">{error}</p>}
      <button type="button" className="mt-2 text-sm font-semibold text-brand-700 underline"
        onClick={onScanIngredients}>
        Scan the ingredient panel
      </button>
    </section>
  );
}
