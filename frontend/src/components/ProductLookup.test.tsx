import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProductLookup } from './ProductLookup';
import { makeLabelPhoto } from '../utils/labelPhoto';

vi.mock('../utils/labelPhoto', async (importOriginal) => ({
  ...await importOriginal<typeof import('../utils/labelPhoto')>(),
  makeLabelPhoto: vi.fn(),
}));

const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');

function mockCamera(getUserMedia: MediaDevices['getUserMedia']) {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
}

describe('visual product lookup', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(makeLabelPhoto).mockReset();
    if (originalMediaDevices) Object.defineProperty(navigator, 'mediaDevices', originalMediaDevices);
    else Reflect.deleteProperty(navigator, 'mediaDevices');
  });

  it('opens the webcam without a file picker and sends the captured frame to product lookup', async () => {
    const user = userEvent.setup();
    const stop = vi.fn();
    const track = { stop };
    const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [track], getVideoTracks: () => [track] });
    mockCamera(getUserMedia);
    const file = new File(['frame'], 'front.jpg', { type: 'image/jpeg' });
    vi.mocked(makeLabelPhoto).mockResolvedValue(file);
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({
      text: 'Himalaya Sun Protect Ultra Light Sunscreen Light Tint SPF 50 PA++++',
    }));
    const { container } = render(<ProductLookup onUseFormula={vi.fn()} onScanIngredients={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Use a product photo' }));
    const picker = vi.spyOn(HTMLInputElement.prototype, 'click');
    await user.click(screen.getByRole('button', { name: 'Take product photo' }));
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: false }));
    expect(picker).not.toHaveBeenCalled();
    const video = container.querySelector('video')!;
    const capture = screen.getByRole('button', { name: 'Capture product photo' });
    expect(capture).toBeDisabled();
    Object.defineProperties(video, { videoWidth: { value: 1200 }, videoHeight: { value: 800 } });
    fireEvent.playing(video);
    await user.click(capture);
    expect(makeLabelPhoto).toHaveBeenCalledWith(video, 0, 0, 1200, 800);
    expect(stop).toHaveBeenCalledOnce();
    expect(await screen.findByRole('region', { name: 'Possible matches' })).toBeVisible();
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/api\/ocr\/product$/), expect.anything());
  });

  it('keeps the upload choice available when camera permission is denied', async () => {
    const user = userEvent.setup();
    mockCamera(vi.fn().mockRejectedValue(new DOMException('Denied', 'NotAllowedError')));
    render(<ProductLookup onUseFormula={vi.fn()} onScanIngredients={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Use a product photo' }));
    await user.click(screen.getByRole('button', { name: 'Take product photo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/camera permission was denied/i);
    expect(screen.getByRole('button', { name: 'Upload product photo' })).toBeEnabled();
  });

  it('asks for a front photo after an unsuccessful name search and offers label scanning', async () => {
    const user = userEvent.setup();
    const onScanIngredients = vi.fn();
    render(<ProductLookup onUseFormula={vi.fn()} onScanIngredients={onScanIngredients} />);
    await user.type(screen.getByLabelText('Product name or front-label text'), 'Unknown sunscreen brand');
    await user.click(screen.getByRole('button', { name: 'Find product' }));
    expect(screen.getByRole('heading', { name: 'Share a photo of the front label' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Scan the ingredient panel' }));
    expect(onScanIngredients).toHaveBeenCalledOnce();
  });

  it('uses the product OCR endpoint and requires a choice between possible matches', async () => {
    const user = userEvent.setup();
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({
      text: 'Himalaya Sun Protect Ultra Light Sunscreen Light Tint\nSPF 50 PA++++',
    }));
    const onUseFormula = vi.fn();
    render(<ProductLookup onUseFormula={onUseFormula} onScanIngredients={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Use a product photo' }));
    await user.upload(screen.getByLabelText('Product front photo'),
      new File(['sample'], 'front.jpg', { type: 'image/jpeg' }));

    const matches = await screen.findByRole('region', { name: 'Possible matches' });
    expect(within(matches).getByRole('heading', { name: /Himalaya.*Light Tint/ })).toBeInTheDocument();
    expect(within(matches).getByRole('img', { name: /Himalaya.*Light Tint.*packaging/i }))
      .toHaveAttribute('src', expect.stringMatching(/^https:\/\/himalayawellness\.in\//));
    expect(within(await screen.findByRole('region', { name: 'Related products' }))
      .getByRole('img', { name: /Himalaya.*Crème Gel.*packaging/i })).toBeInTheDocument();
    expect(onUseFormula).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/api\/ocr\/product$/),
      expect.objectContaining({ method: 'POST', body: expect.any(FormData) }));
    await user.click(within(matches).getByRole('button', { name: /review published ingredient list/i }));
    expect(onUseFormula).toHaveBeenCalledWith(expect.stringContaining('CI 77492'),
      expect.objectContaining({ category: 'sunscreen' }));
  });
});
