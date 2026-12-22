import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flashlight,
  Focus,
  Loader2,
  Plus,
  RotateCcw,
  Smartphone,
  Upload,
  Video,
  VideoOff,
} from 'lucide-react';
import { ApiClientError, extractIngredientsFromImage } from '../api/client';
import type { OcrExtractResponse } from '../types/api';
import {
  attachStreamToVideo,
  captureNativeStill,
  frameDetail,
  isSupportedPhotoFile,
  labelFrame,
  makeLabelPhoto,
  openRearCameraStream,
  prepareUploadPhoto,
  safePlayVideo,
} from '../utils/labelPhoto';
import { LabelPhotoCrop } from './LabelPhotoCrop';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const LIVE_FRAME_LIMIT = 5;
const LIVE_FRAME_INTERVAL_MS = 1600;
const LIVE_GUIDE = { horizontal: 0.07, vertical: 0.10 };
const CLOSE_UP_GUIDE = { horizontal: 0.07, vertical: 0.24 };

type CameraMode = 'photo' | 'live' | 'close-up';
type LabelReading = { file: File; result: OcrExtractResponse };
type PhotoPreview = { file: File; url: string };
type SavedDraft = { text: string; result: OcrExtractResponse; file?: File };
type CameraCapabilities = MediaTrackCapabilities & { focusMode?: string[]; torch?: boolean | boolean[] };
type CameraSettings = MediaTrackSettings & { torch?: boolean };

async function captureSharpFrame(video: HTMLVideoElement, signal: AbortSignal): Promise<File> {
  const frame = labelFrame(video.videoWidth, video.videoHeight, LIVE_GUIDE);
  let best: File | null = null;
  let bestScore = -1;
  for (let sample = 0; sample < 3; sample += 1) {
    if (sample > 0) await new Promise((resolve) => window.setTimeout(resolve, 125));
    signal.throwIfAborted();
    const score = frameDetail(video, ...frame);
    if (!best || score > bestScore) {
      best = await makeLabelPhoto(video, ...frame);
      bestScore = score;
    }
  }
  if (!best) throw new Error('Camera frame unavailable');
  return best;
}

function readingScore(result: OcrExtractResponse): number {
  const names = new Map<string, number>();
  for (const token of result.tokens) {
    const key = token.original_text.toLowerCase().trim();
    const value = token.known_name ? 4 : token.suggestion ? 2 : token.low_confidence ? 0 : 1;
    names.set(key, Math.max(value, names.get(key) ?? 0));
  }
  return [...names.values()].reduce((total, value) => total + value, 0) + result.mean_confidence;
}

interface PhotoLabelScannerProps {
  onConfirmExtractedText: (confirmedText: string) => void;
  isAnalyzing: boolean;
}

export function PhotoLabelScanner({
  onConfirmExtractedText,
  isAnalyzing,
}: PhotoLabelScannerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraFallbackInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraRequestRef = useRef(0);
  const uploadRef = useRef<AbortController | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraMode>('photo');
  const [cameraStarting, setCameraStarting] = useState(false);
  const [frameReady, setFrameReady] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [torchPending, setTorchPending] = useState(false);
  const [torchError, setTorchError] = useState(false);
  const [preview, setPreview] = useState<PhotoPreview | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [slowExtract, setSlowExtract] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrResult, setOcrResult] = useState<OcrExtractResponse | null>(null);
  const [editableText, setEditableText] = useState('');
  const [showRawText, setShowRawText] = useState(false);
  const [savedDraft, setSavedDraft] = useState<SavedDraft | null>(null);
  const [priorReadings, setPriorReadings] = useState<OcrExtractResponse[]>([]);
  const [liveReading, setLiveReading] = useState<LabelReading | null>(null);
  const [liveAttempts, setLiveAttempts] = useState(0);
  const [liveDone, setLiveDone] = useState(false);
  const [liveRound, setLiveRound] = useState(0);

  const stopCameraStream = useCallback(() => {
    cameraRequestRef.current += 1;
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraOpen(false);
    setCameraStarting(false);
    setFrameReady(false);
    setIsCapturing(false);
    setTorchPending(false);
    setTorchError(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCameraStream();
      uploadRef.current?.abort();
    };
  }, [stopCameraStream]);

  useEffect(() => {
    if (!isExtracting) {
      setSlowExtract(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowExtract(true), 4000);
    return () => window.clearTimeout(timer);
  }, [isExtracting]);

  useEffect(() => {
    if (cameraOpen && videoRef.current) {
      attachStreamToVideo(videoRef.current, streamRef.current);
      if (videoRef.current.videoWidth > 0 && videoRef.current.videoHeight > 0) {
        setFrameReady(true);
      }
    }
  }, [cameraOpen]);

  useEffect(() => {
    if (!cameraOpen) return;
    const poll = window.setInterval(() => {
      const video = videoRef.current;
      if (video && video.videoWidth > 0 && video.videoHeight > 0) {
        setFrameReady(true);
      }
    }, 250);
    const onVisibility = () => {
      if (document.hidden) stopCameraStream();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [cameraOpen, stopCameraStream]);

  const previewUrl = preview?.url;
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const showPreview = (file?: File) => setPreview(file ? { file, url: URL.createObjectURL(file) } : null);

  const showReading = (reading: LabelReading) => {
    showPreview(reading.file);
    setOcrResult(reading.result);
    setEditableText(reading.result.extracted_ingredients_text);
    setShowRawText(false);
  };

  useEffect(() => {
    if (!cameraOpen || cameraMode !== 'live' || !frameReady) return;
    const controller = new AbortController();
    const request = cameraRequestRef.current;
    let timer: number;
    let attempts = 0;
    let consecutiveNetworkErrors = 0;
    let best: LabelReading | null = null;

    function finishSampling() {
      setLiveDone(true);
    }

    async function scanFrame() {
      const video = videoRef.current;
      if (!video || controller.signal.aborted) return;
      attempts += 1;
      setLiveAttempts(attempts);
      try {
        const file = await captureSharpFrame(video, controller.signal);
        if (controller.signal.aborted || request !== cameraRequestRef.current) return;
        const result = await extractIngredientsFromImage(file, controller.signal);
        if (controller.signal.aborted || request !== cameraRequestRef.current) return;
        consecutiveNetworkErrors = 0;
        if (!best || readingScore(result) > readingScore(best.result)) {
          best = { file, result };
          setLiveReading(best);
        }
        if (result.tokens.length >= 4 && result.mean_confidence >= 0.88) {
          finishSampling();
          return;
        }
      } catch (error) {
        if (controller.signal.aborted || request !== cameraRequestRef.current) return;
        if (!(error instanceof ApiClientError && error.status === 422)) {
          consecutiveNetworkErrors += 1;
          if (consecutiveNetworkErrors >= 2 || attempts >= LIVE_FRAME_LIMIT) {
            setOcrError(error instanceof ApiClientError ? error.message
              : 'Live scanning paused. Try Scan Again, Phone Camera App, or upload a close-up photo.');
            finishSampling();
            return;
          }
        }
      }
      if (attempts < LIVE_FRAME_LIMIT) {
        timer = window.setTimeout(() => void scanFrame(), LIVE_FRAME_INTERVAL_MS);
      } else {
        finishSampling();
      }
    }

    timer = window.setTimeout(() => void scanFrame(), LIVE_FRAME_INTERVAL_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [cameraOpen, cameraMode, frameReady, liveRound]);

  const processSelectedFile = async (file: File, keepDraft = false) => {
    if (cameraStarting) stopCameraStream();
    setOcrError(null);

    if (!isSupportedPhotoFile(file)) {
      setOcrError('Please choose a JPEG, PNG, WebP, or phone camera photo of the ingredient label.');
      return;
    }

    uploadRef.current?.abort();
    const controller = new AbortController();
    uploadRef.current = controller;
    setIsExtracting(true);
    let prepared: File;
    try {
      prepared = await prepareUploadPhoto(file);
    } catch (err) {
      if (!controller.signal.aborted) {
        setIsExtracting(false);
        setOcrError(err instanceof Error ? err.message : 'Could not decode this photo.');
      }
      return;
    }
    if (controller.signal.aborted) return;
    if (prepared.size > MAX_FILE_BYTES) {
      setIsExtracting(false);
      showPreview(prepared);
      setOcrError('This photo is over 5 MB. Crop it around the ingredient list to scan it.');
      return;
    }
    if (!keepDraft) {
      showPreview(prepared);
      setOcrResult(null);
    }
    try {
      const extracted = await extractIngredientsFromImage(prepared, controller.signal);
      if (controller.signal.aborted) return;
      if (keepDraft) showPreview(prepared);
      setOcrResult(extracted);
      setEditableText(extracted.extracted_ingredients_text);
      setShowRawText(false);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof ApiClientError) {
        setOcrError(err.message);
      } else {
        setOcrError('Could not reach the label scanner. Try again in a moment.');
      }
    } finally {
      if (!controller.signal.aborted) setIsExtracting(false);
    }
  };

  const handleOpenCamera = async (mode: CameraMode) => {
    setOcrError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      if (mode !== 'live') cameraFallbackInputRef.current?.click();
      else setOcrError('Live camera access needs HTTPS or localhost. You can still upload a photo.');
      return;
    }

    const cameraRequest = ++cameraRequestRef.current;
    setCameraMode(mode);
    setLiveReading(null);
    setLiveAttempts(0);
    setLiveDone(false);
    setCameraStarting(true);
    try {
      const stream = await openRearCameraStream();
      if (cameraRequest !== cameraRequestRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      const capabilities = track?.getCapabilities?.() as CameraCapabilities | undefined;
      if (track && capabilities?.focusMode?.includes('continuous')) {
        const focus = { focusMode: 'continuous' } as MediaTrackConstraintSet;
        const constraints = track.getConstraints();
        await track.applyConstraints({
          ...constraints,
          advanced: [...(constraints.advanced ?? []), focus],
        }).catch(() => {});
      }
      if (cameraRequest !== cameraRequestRef.current) return;
      const torch = capabilities?.torch;
      setTorchAvailable(torch === true || (Array.isArray(torch) && torch.includes(true) && torch.includes(false)));
      setTorchOn((track?.getSettings?.() as CameraSettings | undefined)?.torch === true);
      setCameraOpen(true);
    } catch {
      if (cameraRequest !== cameraRequestRef.current) return;
      stopCameraStream();
      setOcrError(
        'Live browser camera was denied or unavailable on this device. Use Phone Camera App or Upload Label Photo below.',
      );
    } finally {
      if (cameraRequest === cameraRequestRef.current) setCameraStarting(false);
    }
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || torchPending) return;
    const request = cameraRequestRef.current;
    const next = !torchOn;
    setTorchPending(true);
    setTorchError(false);
    try {
      const constraints = track.getConstraints();
      const advanced = (constraints.advanced ?? []).filter((item) => !('torch' in item));
      await track.applyConstraints({
        ...constraints, advanced: [...advanced, { torch: next } as MediaTrackConstraintSet],
      });
      if (request !== cameraRequestRef.current || track.readyState === 'ended') return;
      const reported = (track.getSettings() as CameraSettings).torch;
      if (reported !== undefined && reported !== next) setTorchError(true);
      else setTorchOn(next);
    } catch {
      if (request === cameraRequestRef.current) setTorchError(true);
    } finally {
      if (request === cameraRequestRef.current) setTorchPending(false);
    }
  };

  const handleCaptureCameraFrame = async () => {
    const video = videoRef.current;
    if (!video || !frameReady || video.videoWidth === 0 || video.videoHeight === 0) {
      setOcrError('Camera frame is not ready yet — wait a moment and try again.');
      return;
    }

    const request = cameraRequestRef.current;
    const frame: ReturnType<typeof labelFrame> = cameraMode === 'close-up'
      ? labelFrame(video.videoWidth, video.videoHeight, CLOSE_UP_GUIDE)
      : [0, 0, video.videoWidth, video.videoHeight];
    const guide = cameraMode === 'close-up'
      ? { insets: CLOSE_UP_GUIDE, aspectRatio: video.videoWidth / video.videoHeight }
      : undefined;
    setIsCapturing(true);
    try {
      const track = streamRef.current?.getVideoTracks()[0];
      const original = await captureNativeStill(track, guide);
      if (request !== cameraRequestRef.current) return;
      const file = original ?? await makeLabelPhoto(video, ...frame);
      if (request !== cameraRequestRef.current) return;
      stopCameraStream();
      void processSelectedFile(file);
    } catch {
      if (request === cameraRequestRef.current) {
        setOcrError('Could not capture the frame. Try again or upload a photo.');
      }
    } finally {
      if (request === cameraRequestRef.current) setIsCapturing(false);
    }
  };

  const handleResetPhoto = () => {
    stopCameraStream();
    uploadRef.current?.abort();
    setIsExtracting(false);
    setOcrResult(null);
    setEditableText('');
    setOcrError(null);
    setShowRawText(false);
    showPreview();
    if (!savedDraft) setPriorReadings([]);
  };

  const beginSection = () => {
    if (!ocrResult) return;
    setSavedDraft({ text: editableText, result: ocrResult, file: preview?.file });
    setOcrResult(null);
    setEditableText('');
    setOcrError(null);
    setShowRawText(false);
    showPreview();
  };

  const restoreDraft = () => {
    if (!savedDraft) return;
    handleResetPhoto();
    setOcrResult(savedDraft.result);
    setEditableText(savedDraft.text);
    showPreview(savedDraft.file);
    setSavedDraft(null);
  };

  const addSection = () => {
    if (!savedDraft || !ocrResult) return;
    setPriorReadings((previous) => [...previous, savedDraft.result]);
    setEditableText([savedDraft.text.trim(), editableText.trim()].filter(Boolean).join('\n'));
    setOcrError(null);
    setShowRawText(false);
    setSavedDraft(null);
  };

  const combinedReview = !savedDraft && priorReadings.length > 0;
  const readings = ocrResult ? [...(combinedReview ? priorReadings : []), ocrResult] : [];
  const tokensToCheck = readings.flatMap(({ tokens }) => tokens.filter((token) => token.low_confidence || token.known_name === false));
  const weakReading = readings.some((reading) => reading.mean_confidence < 0.85
    && reading.low_confidence_count > reading.tokens.length / 2);
  const guide = cameraMode === 'close-up' ? CLOSE_UP_GUIDE : LIVE_GUIDE;

  return (
    <div className="space-y-4">
      {savedDraft && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-200 bg-brand-50 p-3 text-xs text-brand-900">
          <p>Scan the next lines in order. Your current draft is saved.</p>
          <button type="button" onClick={restoreDraft} className="min-h-10 font-semibold underline">
            Keep current draft
          </button>
        </div>
      )}
      {!cameraOpen && !ocrResult && !isExtracting && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) void processSelectedFile(dropped);
          }}
          className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-6 text-center transition hover:border-brand-500"
        >
          <p className="text-sm font-semibold text-slate-900">
            Scan an ingredient label photo (JPEG, PNG, or WebP · max 5 MB)
          </p>
          <p className="mx-auto mt-1 max-w-lg text-xs leading-relaxed text-slate-600">
            The LabelLens server processes the upload and discards it after reading the label.
            Review and confirm the extracted text before analyzing it.
          </p>
          <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-slate-700">
            For tiny print, use Close-up Camera or upload a focused photo of a few lines at a time.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void handleOpenCamera('live')}
              disabled={cameraStarting}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-50"
            >
              <Video className="h-4 w-4" aria-hidden="true" />
              {cameraStarting && cameraMode === 'live' ? 'Opening camera…' : 'Scan Live'}
            </button>

            <button
              type="button"
              onClick={() => void handleOpenCamera('photo')}
              disabled={cameraStarting}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              {cameraStarting && cameraMode === 'photo' ? 'Opening camera…' : 'Take Photo with Camera'}
            </button>

            <button
              type="button"
              onClick={() => void handleOpenCamera('close-up')}
              disabled={cameraStarting}
              className="inline-flex items-center gap-2 rounded-lg border border-brand-300 bg-brand-50 px-4 py-2.5 text-xs font-semibold text-brand-800 transition hover:bg-brand-100 disabled:opacity-50"
            >
              <Focus className="h-4 w-4" aria-hidden="true" />
              {cameraStarting && cameraMode === 'close-up' ? 'Opening camera…' : 'Close-up Camera'}
            </button>

            <button
              type="button"
              onClick={() => cameraFallbackInputRef.current?.click()}
              disabled={cameraStarting}
              className="inline-flex items-center gap-2 rounded-lg border border-brand-300 bg-white px-4 py-2.5 text-xs font-semibold text-brand-800 shadow-sm transition hover:bg-brand-50"
            >
              <Smartphone className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Phone Camera App
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={cameraStarting}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50"
            >
              <Upload className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Upload Label Photo
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            aria-label="Upload ingredient label image"
            tabIndex={-1}
            className="sr-only"
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              if (chosen) void processSelectedFile(chosen);
              e.target.value = '';
            }}
          />

          <input
            ref={cameraFallbackInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            aria-label="Capture a label photo with the device camera"
            tabIndex={-1}
            className="sr-only"
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              if (chosen) void processSelectedFile(chosen);
              e.target.value = '';
            }}
          />
        </div>
      )}

      {cameraOpen && (
        <div className="space-y-3 rounded-xl border border-slate-300 bg-slate-900 p-4 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-200">
              {cameraMode === 'close-up'
                ? 'Fill the guide with a few complete lines. If the letters blur, move back slowly until they sharpen. Tilt glossy labels to move glare off the text.'
                : cameraMode === 'live'
                ? 'Move closer until the ingredients fill the guide. Hold steady and tilt slightly to move glare off the text.'
                : 'Fill the frame with the ingredient list. Use even light and hold still for focus.'}
            </span>
            <div className="flex flex-wrap gap-2">
              {torchAvailable && !liveDone && (
                <button
                  type="button"
                  aria-pressed={torchOn}
                  disabled={torchPending || isCapturing}
                  onClick={() => void toggleTorch()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-slate-800 px-2.5 text-xs text-slate-100 hover:bg-slate-700 aria-pressed:bg-amber-100 aria-pressed:text-amber-950 disabled:opacity-60"
                >
                  <Flashlight className="h-3.5 w-3.5" aria-hidden="true" />
                  Camera light
                </button>
              )}
              <button
                type="button"
                onClick={stopCameraStream}
                className="inline-flex min-h-10 items-center gap-1 rounded-md bg-slate-800 px-2.5 text-xs text-slate-200 hover:bg-slate-700"
              >
                <VideoOff className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel Camera
              </button>
            </div>
          </div>
          {torchError && <p role="status" className="text-xs text-amber-100">Camera light could not be changed. Try lighting the label from the side.</p>}

          <div className="flex justify-center">
            <div className="relative min-w-0 max-w-full">
              <video ref={videoRef} autoPlay playsInline muted
                onLoadedMetadata={(e) => {
                  safePlayVideo(e.currentTarget);
                  if (e.currentTarget.videoWidth > 0 && e.currentTarget.videoHeight > 0) setFrameReady(true);
                }}
                onLoadedData={(e) => {
                  if (e.currentTarget.videoWidth > 0 && e.currentTarget.videoHeight > 0) setFrameReady(true);
                }}
                onCanPlay={(e) => {
                  if (e.currentTarget.videoWidth > 0 && e.currentTarget.videoHeight > 0) setFrameReady(true);
                }}
                onPlaying={() => setFrameReady(true)}
                onEmptied={() => setFrameReady(false)}
                className="block max-h-72 max-w-full rounded-lg bg-black" />
              {cameraMode !== 'photo' && (
                <div aria-hidden="true"
                  style={{ inset: `${guide.vertical * 100}% ${guide.horizontal * 100}%` }}
                  className="pointer-events-none absolute rounded-md border-2 border-white shadow-[0_0_0_1px_#1e293b]" />
              )}
            </div>
          </div>

          {cameraMode === 'live' ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p role="status" className="text-xs text-slate-200">
                {liveDone ? (liveReading
                  ? 'Scan complete. Review the best reading.'
                  : 'No clear list yet — move closer or tap Scan Again / Switch to Close-up.')
                  : liveAttempts
                    ? `Reading camera frames (${liveAttempts}/${LIVE_FRAME_LIMIT})…`
                    : 'Hold the label still to start reading.'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {liveDone && (
                  <>
                    <button
                      type="button"
                      className="rounded-md bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700"
                      onClick={() => {
                        setOcrError(null);
                        setLiveAttempts(0);
                        setLiveDone(false);
                        setLiveRound((prev) => prev + 1);
                      }}
                    >
                      Scan Again
                    </button>
                    <button
                      type="button"
                      className="rounded-md bg-slate-800 px-3 py-2 text-xs font-semibold text-brand-200 hover:bg-slate-700"
                      onClick={() => {
                        setOcrError(null);
                        setCameraMode('close-up');
                        setLiveDone(false);
                      }}
                    >
                      Switch to Close-up
                    </button>
                  </>
                )}
                <button type="button" disabled={!liveReading}
                  className="editorial-primary disabled:opacity-50"
                  onClick={() => {
                    if (!liveReading) return;
                    stopCameraStream();
                    setOcrError(null);
                    showReading(liveReading);
                  }}>
                  Review Best Reading
                </button>
              </div>
            </div>
          ) : <div className="flex justify-center">
            <button
              type="button"
              disabled={!frameReady || isCapturing || torchPending}
              onClick={() => void handleCaptureCameraFrame()}
              className="inline-flex items-center gap-2 rounded-full bg-brand-700 px-5 py-2 text-xs font-semibold text-white shadow hover:bg-brand-800 disabled:opacity-50"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              {isCapturing ? 'Capturing…' : cameraMode === 'close-up' ? 'Capture Close-up' : 'Capture Label Photo'}
            </button>
          </div>}
        </div>
      )}

      {isExtracting && (
        <div role="status" className="flex items-center justify-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-6 text-xs font-medium text-slate-700">
          <Loader2 className="h-4 w-4 animate-spin text-brand-600" aria-hidden="true" />
          <span>
            {slowExtract
              ? 'Waking up the free label scanner (first scan after idle can take ~30–45s) — reading the ingredient list…'
              : 'Reading the ingredient list…'}
          </span>
        </div>
      )}

      {ocrError && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
            <span>{ocrError}</span>
          </div>
          {previewUrl && (
            <button
              type="button"
              onClick={handleResetPhoto}
              className="shrink-0 font-semibold text-amber-900 underline"
            >
              Try another photo
            </button>
          )}
        </div>
      )}

      {previewUrl && !combinedReview && !cameraOpen && !isExtracting && (
        <LabelPhotoCrop key={previewUrl} source={previewUrl}
          onCrop={(file) => void processSelectedFile(file, true)} />
      )}

      {ocrResult && (
        <div className="space-y-4 rounded-xl border border-brand-200 bg-brand-50/40 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt={combinedReview ? 'Latest label photo used for the text review' : 'Label photo used for the text review'}
                  className="h-20 w-20 shrink-0 rounded-lg border border-slate-200 bg-white object-contain"
                />
              )}
              <div>
                <p className="text-xs font-semibold text-brand-900">
                  {savedDraft ? 'Review this label section' : combinedReview ? 'Review all label sections' : 'Review & Confirm Extracted Label Text (Required Before Analysis)'}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  {combinedReview ? 'Latest photo confidence' : 'Text confidence'}: <strong>{Math.round(ocrResult.mean_confidence * 100)}%</strong>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetPhoto}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Scan different photo
            </button>
          </div>

          {tokensToCheck.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              {weakReading && (
                <p className="mb-2 font-semibold">
                  {combinedReview
                    ? 'Some words in the scanned sections are uncertain. Check them against the package.'
                    : 'Too many words are uncertain. Crop closer or retake the label in even light for a better reading.'}
                </p>
              )}
              <p className="font-semibold">
                Check these readings against the package before accepting a spelling suggestion.
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {tokensToCheck.map((tok, index) => (
                  <span
                    key={`${tok.original_text}-${index}`}
                    translate="no"
                    className="notranslate max-w-full break-words rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-amber-900 ring-1 ring-inset ring-amber-300"
                  >
                    {tok.original_text} ({Math.round(tok.confidence * 100)}%)
                    {tok.known_name === false && !tok.suggestion && ' · Check spelling'}
                    {tok.suggestion && editableText.includes(tok.original_text) && (
                      <button type="button" className="ml-2 font-semibold underline"
                        onClick={() => {
                          const suggestion = tok.suggestion;
                          if (suggestion) {
                            setEditableText((text) => text.replace(tok.original_text, suggestion));
                          }
                        }}>
                        Use {tok.suggestion}
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="ocr-confirmation-textarea"
              className="block text-xs font-semibold text-slate-800"
            >
              Editable extracted ingredient list
            </label>
            {combinedReview && <p className="mt-1 text-xs text-slate-600">Check for repeated lines or partial words where sections meet.</p>}
            <textarea
              id="ocr-confirmation-textarea"
              rows={4}
              translate="no"
              value={editableText}
              onChange={(e) => setEditableText(e.target.value)}
              className="notranslate mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-brand-600"
            />
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowRawText((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <span>{showRawText ? 'Hide' : 'Show'} original raw OCR transcription</span>
              {showRawText ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
            {showRawText && (
              <pre className="mt-1.5 max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3 font-mono text-[11px] text-slate-600">
                {readings.map((reading) => reading.raw_transcription).join('\n\n')}
              </pre>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            {!savedDraft && (
              <button type="button" onClick={beginSection} disabled={isExtracting || isAnalyzing}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-brand-300 bg-white px-4 text-xs font-semibold text-brand-800 hover:bg-brand-50 disabled:opacity-60">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add another section
              </button>
            )}
            <button
              type="button"
              disabled={isAnalyzing || isExtracting || editableText.trim().length === 0}
              onClick={savedDraft ? addSection : () => onConfirmExtractedText(editableText)}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {savedDraft ? 'Add section to draft' : 'Confirm Extracted Text & Analyze'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
