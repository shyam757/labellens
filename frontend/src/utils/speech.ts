const SAMPLE_RATE = 16_000;

/** Convert the browser's recording format to the single PCM format accepted by the API. */
export async function recordingToWav(recording: Blob): Promise<Blob> {
  const decoder = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const audio = await decoder.decodeAudioData(await recording.arrayBuffer());
  const count = Math.min(audio.length, SAMPLE_RATE * 32);
  const output = new DataView(new ArrayBuffer(44 + count * 2));
  const tag = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      output.setUint8(offset + index, value.charCodeAt(index));
    }
  };
  tag(0, 'RIFF');
  output.setUint32(4, output.byteLength - 8, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  output.setUint32(16, 16, true);
  output.setUint16(20, 1, true);
  output.setUint16(22, 1, true);
  output.setUint32(24, SAMPLE_RATE, true);
  output.setUint32(28, SAMPLE_RATE * 2, true);
  output.setUint16(32, 2, true);
  output.setUint16(34, 16, true);
  tag(36, 'data');
  output.setUint32(40, count * 2, true);
  const channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i));
  for (let i = 0; i < count; i += 1) {
    let sample = 0;
    for (const channel of channels) sample += channel[i];
    sample = Math.max(-1, Math.min(1, sample / channels.length));
    output.setInt16(44 + i * 2, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
  }
  return new Blob([output.buffer], { type: 'audio/wav' });
}

/** Format dictated separators while preserving chemistry such as 1,2-Hexanediol. */
export function normalizeSpokenIngredientTranscript(raw: string): string {
  return raw.trim()
    .replace(/[.!?]?\s*\b(?:next(?:\s+ingredient)?|new\s+line|semicolon|comma)\b[.!?]?/gi, ',')
    .replace(/\s+\bslash\b\s+/gi, '/')
    .replace(/;\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .replace(/\s*(?:(?<!\d),|,(?!\d))\s*/g, ', ')
    .replace(/(?:,\s*){2,}/g, ', ')
    .replace(/^,\s*|[,.!?]\s*$/g, '')
    .trim();
}
