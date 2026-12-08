const MAX_OCR_UPLOAD_BYTES = 5 * 1024 * 1024;
const TARGET_OCR_UPLOAD_BYTES = 2 * 1024 * 1024;
const MAX_OCR_EDGE_PX = 1800;

type PhotoCapture = {
  getPhotoCapabilities?: () => Promise<{ imageWidth?: { max?: number }; imageHeight?: { max?: number } }>;
  takePhoto: (settings?: { imageWidth?: number; imageHeight?: number }) => Promise<Blob>;
};

export type FrameInsets = { horizontal: number; vertical: number };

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
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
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

export async function prepareUploadPhoto(file: File): Promise<File> {
  if (typeof createImageBitmap !== 'function') return file;
  try {
    const image = await createImageBitmap(file);
    try {
      const longest = Math.max(image.width, image.height);
      if (longest <= MAX_OCR_EDGE_PX && file.size <= TARGET_OCR_UPLOAD_BYTES) return file;
      return await makeLabelPhoto(image, 0, 0, image.width, image.height);
    } finally {
      image.close();
    }
  } catch {
    return file;
  }
}

export async function captureNativeStill(
  track?: MediaStreamTrack,
  guide?: { insets: FrameInsets; aspectRatio: number },
): Promise<File | null> {
  const { ImageCapture } = window as Window & {
    ImageCapture?: new (videoTrack: MediaStreamTrack) => PhotoCapture;
  };
  if (!ImageCapture || !track) return null;
  try {
    const capture = new ImageCapture(track);
    const capabilities = await capture.getPhotoCapabilities?.().catch(() => undefined);
    const width = capabilities?.imageWidth?.max;
    const height = capabilities?.imageHeight?.max;
    const scale = width && height ? Math.min(1, Math.sqrt(16_000_000 / (width * height))) : 1;
    const blob = await capture.takePhoto({
      imageWidth: width ? Math.floor(width * scale) : undefined,
      imageHeight: height ? Math.floor(height * scale) : undefined,
    });
    const image = await createImageBitmap(blob);
    try {
      // A native still can show a different field of view from the preview.
      // Preserve the whole shot for manual cropping if their proportions differ.
      if (guide && Math.abs(image.width / image.height / guide.aspectRatio - 1) < 0.02) {
        return await makeLabelPhoto(image, ...labelFrame(image.width, image.height, guide.insets));
      }
      if (blob.type === 'image/jpeg' && blob.size <= TARGET_OCR_UPLOAD_BYTES
        && Math.max(image.width, image.height) <= MAX_OCR_EDGE_PX
        && blob.size <= MAX_OCR_UPLOAD_BYTES) {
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
