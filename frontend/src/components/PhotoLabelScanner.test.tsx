import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractIngredientsFromImage } from '../api/client';
import type { OcrExtractResponse } from '../types/api';
import { captureNativeStill, makeLabelPhoto } from '../utils/labelPhoto';
import { PhotoLabelScanner } from './PhotoLabelScanner';

vi.mock('../api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../api/client')>(),
  extractIngredientsFromImage: vi.fn(),
}));

vi.mock('../utils/labelPhoto', async (importOriginal) => ({
  ...await importOriginal<typeof import('../utils/labelPhoto')>(),
  captureNativeStill: vi.fn(),
  makeLabelPhoto: vi.fn(),
}));

const photo = new File(['fixture'], 'label.jpg', { type: 'image/jpeg' });

function reading(ingredient: string): OcrExtractResponse {
  return {
    detected_format: 'jpeg', image_width: 1200, image_height: 800,
    raw_transcription: ingredient, extracted_ingredients_text: ingredient,
    mean_confidence: 0.96, low_confidence_count: 0,
    lines: [{ text: ingredient, confidence: 0.96 }],
    tokens: [{ original_text: ingredient, confidence: 0.96, low_confidence: false }],
    requires_user_confirmation: true, privacy_note: '',
  };
}

const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');

afterEach(() => {
  vi.resetAllMocks();
  if (originalMediaDevices) Object.defineProperty(navigator, 'mediaDevices', originalMediaDevices);
  else Reflect.deleteProperty(navigator, 'mediaDevices');
});

describe('PhotoLabelScanner close-ups', () => {
  it('preserves focus while switching the camera light and scans the close-up guide', async () => {
    const user = userEvent.setup();
    const stop = vi.fn();
    let constraints: MediaTrackConstraints = { width: { ideal: 3840 } };
    const applyConstraints = vi.fn(async (requested: MediaTrackConstraints) => { constraints = requested; });
    const track = {
      getCapabilities: () => ({ focusMode: ['continuous'], torch: [true, false] }),
      getConstraints: () => constraints,
      getSettings: () => constraints.advanced?.at(-1) ?? {},
      applyConstraints,
      stop,
    };
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue({
        getVideoTracks: () => [track], getTracks: () => [track],
      }) },
    });
    vi.mocked(captureNativeStill).mockResolvedValue(null);
    vi.mocked(makeLabelPhoto).mockResolvedValue(photo);
    vi.mocked(extractIngredientsFromImage).mockResolvedValue(reading('Glycerin'));
    const { container } = render(<PhotoLabelScanner onConfirmExtractedText={vi.fn()} isAnalyzing={false} />);

    await user.click(screen.getByRole('button', { name: 'Close-up Camera' }));
    const light = await screen.findByRole('button', { name: 'Camera light' });
    expect(light).toHaveAttribute('aria-pressed', 'false');
    await user.click(light);
    await waitFor(() => expect(light).toHaveAttribute('aria-pressed', 'true'));
    await user.click(light);
    await waitFor(() => expect(light).toHaveAttribute('aria-pressed', 'false'));
    expect(applyConstraints).toHaveBeenLastCalledWith({
      width: { ideal: 3840 }, advanced: [{ focusMode: 'continuous' }, { torch: false }],
    });

    const video = container.querySelector('video')!;
    Object.defineProperties(video, { videoWidth: { value: 1200 }, videoHeight: { value: 800 } });
    fireEvent.playing(video);
    await user.click(screen.getByRole('button', { name: 'Capture Close-up' }));
    expect(makeLabelPhoto).toHaveBeenCalledWith(video, 84, 192, 1032, 416);
    expect(stop).toHaveBeenCalledOnce();
    expect(await screen.findByRole('textbox', { name: 'Editable extracted ingredient list' })).toHaveValue('Glycerin');
  });

  it('keeps corrections when another section is canceled or added from a photo', async () => {
    const user = userEvent.setup();
    const confirm = vi.fn();
    vi.mocked(extractIngredientsFromImage)
      .mockResolvedValueOnce(reading('Glycern')).mockResolvedValueOnce(reading('Zinc Oxide'));
    render(<PhotoLabelScanner onConfirmExtractedText={confirm} isAnalyzing={false} />);

    await user.upload(screen.getByLabelText('Upload ingredient label image'), photo);
    const first = await screen.findByRole('textbox', { name: 'Editable extracted ingredient list' });
    fireEvent.change(first, { target: { value: 'Glycerin' } });
    await user.click(screen.getByRole('button', { name: 'Add another section' }));
    await user.click(screen.getByRole('button', { name: 'Keep current draft' }));
    expect(screen.getByRole('textbox', { name: 'Editable extracted ingredient list' })).toHaveValue('Glycerin');

    await user.click(screen.getByRole('button', { name: 'Add another section' }));
    await user.upload(screen.getByLabelText('Upload ingredient label image'), photo);
    expect(await screen.findByRole('textbox', { name: 'Editable extracted ingredient list' })).toHaveValue('Zinc Oxide');
    await user.click(screen.getByRole('button', { name: 'Add section to draft' }));
    expect(screen.getByRole('textbox', { name: 'Editable extracted ingredient list' })).toHaveValue('Glycerin\nZinc Oxide');
    expect(confirm).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Confirm Extracted Text & Analyze' }));
    expect(confirm).toHaveBeenCalledWith('Glycerin\nZinc Oxide');
  });
});
