import { useRef, useState } from 'react';
import { makeLabelPhoto } from '../utils/labelPhoto';

export function LabelPhotoCrop({ source, onCrop }: {
  source: string;
  onCrop: (file: File) => void;
}) {
  const photo = useRef<HTMLImageElement>(null);
  const [size, setSize] = useState(70);
  const [horizontal, setHorizontal] = useState(50);
  const [vertical, setVertical] = useState(50);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const left = (100 - size) * horizontal / 100;
  const top = (100 - size) * vertical / 100;

  async function crop() {
    const image = photo.current;
    if (!image?.naturalWidth) return;
    setSaving(true);
    setError('');
    try {
      const { naturalWidth, naturalHeight } = image;
      const file = await makeLabelPhoto(
        image, naturalWidth * left / 100, naturalHeight * top / 100,
        naturalWidth * size / 100, naturalHeight * size / 100,
      );
      if (photo.current === image) onCrop(file);
    } catch {
      if (photo.current === image) setError('Could not crop this image. Try another photo.');
    } finally {
      if (photo.current === image) setSaving(false);
    }
  }

  return (
    <details className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
      <summary className="cursor-pointer font-medium text-brand-800">Crop photo and retry</summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs text-slate-700">Fit the entire ingredient list inside the box.</p>
        <div className="flex justify-center">
          <div className="relative min-w-0 max-w-full">
            <img ref={photo} src={source} alt="Photo with adjustable ingredient crop"
              className="block max-h-72 max-w-full" />
            <div aria-hidden="true" className="pointer-events-none absolute border-2 border-white ring-2 ring-brand-700"
              style={{ left: `${left}%`, top: `${top}%`, width: `${size}%`, height: `${size}%` }} />
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="grid gap-1">Crop size
            <input type="range" min={30} max={100} value={size}
              onChange={(event) => setSize(event.target.valueAsNumber)} />
          </label>
          <label className="grid gap-1">Left / right
            <input type="range" min={0} max={100} value={horizontal}
              onChange={(event) => setHorizontal(event.target.valueAsNumber)} />
          </label>
          <label className="grid gap-1">Up / down
            <input type="range" min={0} max={100} value={vertical}
              onChange={(event) => setVertical(event.target.valueAsNumber)} />
          </label>
        </div>
        {error && <p role="alert" className="text-sm text-amber-950">{error}</p>}
        <button type="button" className="editorial-primary disabled:opacity-50"
          disabled={saving} onClick={() => void crop()}>
          {saving ? 'Cropping…' : 'Scan Cropped Photo'}
        </button>
      </div>
    </details>
  );
}
