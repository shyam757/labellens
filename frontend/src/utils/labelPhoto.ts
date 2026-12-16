const MAX_OCR_UPLOAD_BYTES = 5 * 1024 * 1024;
const TARGET_OCR_UPLOAD_BYTES = 2 * 1024 * 1024;
const MAX_OCR_EDGE_PX = 1280;

const SERVER_READY_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const BROWSER_DECODABLE_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/avif',
  'image/bmp',
]);
const RASTER_EXTENSION_RE = /\.(?:jpe?g|png|webp|heic|heif|avif|bmp)$/i;

type PhotoCapture = {
  getPhotoCapabilities?: () => Promise<{ imageWidth?: { max?: number }; imageHeight?: { max?: number } }>;
  takePhoto: (settings?: { imageWidth?: number; imageHeight?: number }) => Promise<Blob>;
};

export type FrameInsets = { horizontal: number; vertical: number };

export function isSupportedPhotoFile(file: File): boolean {
  const mime = file.type.toLowerCase().trim();
  if (mime === 'image/svg+xml') return false;
  if (BROWSER_DECODABLE_IMAGE_TYPES.has(mime)) return true;
  if (mime.startsWith('image/')) return true;
  return mime === '' && RASTER_EXTENSION_RE.test(file.name);
}

export async function openRearCameraStream(): Promise<MediaStream> {
  const attempts: MediaStreamConstraints[] = [
    {
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
      audio: false,
    },
    {
      video: { facingMode: 'environment' },
      audio: false,
    },
    {
      video: true,
      audio: false,
    },
  ];

  let lastError: unknown;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastError = err;
      // Do not re-prompt if the user or browser security policy explicitly denied permission.
      if (
        err instanceof DOMException
        && (err.name === 'NotAllowedError' || err.name === 'SecurityError' || err.name === 'PermissionDeniedError')
      ) {
        throw err;
      }
    }
  }
  throw lastError;
}

export function safePlayVideo(video: HTMLVideoElement): void {
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return;
  try {
    const maybePromise = video.play?.();
    if (maybePromise && typeof maybePromise.catch === 'function') {
      maybePromise.catch(() => {});
    }
  } catch {
    // Ignore synchronous autoplay rejections
  }
}

export function attachStreamToVideo(video: HTMLVideoElement, stream: MediaStream | null): void {
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  if (video.srcObject !== stream) {
    video.srcObject = stream;
  }
  if (stream) {
    safePlayVideo(video);
  }
}

export function labelFrame(
  width: number, height: number, { horizontal, vertical }: FrameInsets,
): [x: number, y: number, width: number, height: number] {
  const x = Math.round(width * horizontal);
  const y = Math.round(height * vertical);
  return [x, y, width - x * 2, height - y * 2];
}

export function makeLabelPhoto(
  source: CanvasImageSource,
  x: number,
  y: number,
  width: number,
  height: number,
): Promise<File> {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, MAX_OCR_EDGE_PX / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context || width <= 0 || height <= 0) return Promise.reject(new Error('Photo unavailable'));
  context.drawImage(source, x, y, width, height, 0, 0, canvas.width, canvas.height);

  return new Promise((resolve, reject) => {
    const encode = (quality: number) => {
      canvas.toBlob((blob) => {
        if (!blob) reject(new Error('Photo could not be encoded'));
        else if (blob.size > TARGET_OCR_UPLOAD_BYTES && quality > 0.8) encode(0.78);
        else resolve(new File([blob], 'label-close-up.jpg', { type: 'image/jpeg' }));
      }, 'image/jpeg', quality);
    };
    encode(0.9);
  });
}

function loadHtmlImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (
      typeof URL.createObjectURL !== 'function'
      || (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))
    ) {
      reject(new Error('HTMLImageElement decoding unavailable'));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    const timer = window.setTimeout(() => {
      URL.revokeObjectURL(url);
      reject(new Error('Image decode timed out'));
    }, 4000);
    img.onload = () => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      reject(new Error('Image decode failed'));
    };
    img.src = url;
  });
}

export async function prepareUploadPhoto(file: File): Promise<File> {
  const serverReady = SERVER_READY_IMAGE_TYPES.has(file.type.toLowerCase());
  if (typeof createImageBitmap === 'function') {
    try {
      const image = await createImageBitmap(file);
      try {
        const longest = Math.max(image.width, image.height);
        if (serverReady && longest <= MAX_OCR_EDGE_PX && file.size <= TARGET_OCR_UPLOAD_BYTES) {
          return file;
        }
        return await makeLabelPhoto(image, 0, 0, image.width, image.height);
      } finally {
        image.close();
      }
    } catch {
      // Fall through to HTMLImageElement decoder (e.g. Safari HEIC/HEIF) or raw fallback.
    }
  }

  if (!serverReady || file.size > TARGET_OCR_UPLOAD_BYTES) {
    try {
      const img = await loadHtmlImage(file);
      return await makeLabelPhoto(img, 0, 0, img.naturalWidth, img.naturalHeight);
    } catch {
      if (!serverReady) {
        throw new Error(
          'This photo format could not be converted on your browser. Try taking a photo directly or choose a JPEG, PNG, or WebP image.',
        );
      }
    }
  }
  return file;
}

function cropStillToGuide(
  imgWidth: number,
  imgHeight: number,
  guide: { insets: FrameInsets; aspectRatio: number },
): [x: number, y: number, width: number, height: number] {
  const stillRatio = imgWidth / imgHeight;
  let viewX = 0;
  let viewY = 0;
  let viewW = imgWidth;
  let viewH = imgHeight;
  if (Math.abs(stillRatio / guide.aspectRatio - 1) >= 0.02) {
    if (stillRatio > guide.aspectRatio) {
      viewW = Math.round(imgHeight * guide.aspectRatio);
      viewX = Math.round((imgWidth - viewW) / 2);
    } else {
      viewH = Math.round(imgWidth / guide.aspectRatio);
      viewY = Math.round((imgHeight - viewH) / 2);
    }
  }
  const [gx, gy, gw, gh] = labelFrame(viewW, viewH, guide.insets);
  return [viewX + gx, viewY + gy, gw, gh];
}

export async function captureNativeStill(
  track?: MediaStreamTrack,
  guide?: { insets: FrameInsets; aspectRatio: number },
): Promise<File | null> {
  const { ImageCapture } = window as Window & {
    ImageCapture?: new (videoTrack: MediaStreamTrack) => PhotoCapture;
  };
  if (!ImageCapture || !track) return null;
  // When the live video stream already delivers >= 960px (standard 1080p phone camera),
  // direct <video> canvas capture is instant (15ms), preserves the exact guide framing,
  // and avoids Android ImageCapture.takePhoto() driver hangs.
  const settings = track.getSettings?.();
  if ((settings?.width ?? 0) >= 960 || (settings?.height ?? 0) >= 960) {
    return null;
  }
  try {
    const capture = new ImageCapture(track);
    const blob = await Promise.race([
      capture.takePhoto(),
      new Promise<never>((_, reject) => {
        window.setTimeout(() => reject(new Error('takePhoto timeout')), 1500);
      }),
    ]);
    const image = await createImageBitmap(blob);
    try {
      if (guide) {
        return await makeLabelPhoto(image, ...cropStillToGuide(image.width, image.height, guide));
      }
      if (
        blob.type === 'image/jpeg'
        && blob.size <= TARGET_OCR_UPLOAD_BYTES
        && Math.max(image.width, image.height) <= MAX_OCR_EDGE_PX
        && blob.size <= MAX_OCR_UPLOAD_BYTES
      ) {
        return new File([blob], 'camera-still.jpg', { type: blob.type });
      }
      return await makeLabelPhoto(image, 0, 0, image.width, image.height);
    } finally {
      image.close();
    }
  } catch {
    return null;
  }
}

export function frameDetail(
  video: HTMLVideoElement, x: number, y: number, width: number, height: number,
): number {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 320 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !width || !height) return 0;
  ctx.drawImage(video, x, y, width, height, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const luminance = new Float32Array(canvas.width * canvas.height);
  let mean = 0;
  for (let i = 0; i < luminance.length; i += 1) {
    luminance[i] = 0.299 * pixels[i * 4] + 0.587 * pixels[i * 4 + 1] + 0.114 * pixels[i * 4 + 2];
    mean += luminance[i];
  }
  mean /= luminance.length;
  let details = 0;
  for (let row = 1; row < canvas.height - 1; row += 1) {
    for (let col = 1; col < canvas.width - 1; col += 1) {
      const i = row * canvas.width + col;
      const detail = 4 * luminance[i] - luminance[i - 1] - luminance[i + 1]
        - luminance[i - canvas.width] - luminance[i + canvas.width];
      details += detail * detail;
    }
  }
  return details / luminance.length * Math.min(1, mean / 75, (255 - mean) / 45);
}
