import { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Mic, MicOff } from 'lucide-react';
import { ApiClientError, transcribeRecording } from '../api/client';
import { normalizeSpokenIngredientTranscript, recordingToWav } from '../utils/speech';

interface VoiceIngredientInputProps {
  mode?: 'ingredient' | 'product';
  onConfirmSpokenText: (confirmedText: string) => void;
  onSwitchToTextMode: () => void;
  isAnalyzing: boolean;
}

type Stage = 'idle' | 'permission' | 'recording' | 'transcribing';
type Recording = { recorder: MediaRecorder; stream: MediaStream; timer: number };

function release(recording: Recording) {
  window.clearTimeout(recording.timer);
  recording.stream.getTracks().forEach((track) => track.stop());
}

export function VoiceIngredientInput({
  mode = 'ingredient',
  onConfirmSpokenText,
  onSwitchToTextMode,
  isAnalyzing,
}: VoiceIngredientInputProps) {
  const transcriptId = useId();
  const productMode = mode === 'product';
  const [stage, setStage] = useState<Stage>('idle');
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [uncertain, setUncertain] = useState<string[]>([]);
  const [quiet, setQuiet] = useState(false);
  const recording = useRef<Recording | null>(null);
  const active = useRef<AbortController | null>(null);
  const retryClip = useRef<Blob | null>(null);
  const supported = typeof navigator.mediaDevices?.getUserMedia === 'function'
    && typeof window.MediaRecorder === 'function' && typeof window.OfflineAudioContext === 'function';
  const busy = stage !== 'idle';

  function cancel() {
    active.current?.abort();
    active.current = null;
    retryClip.current = null;
    if (recording.current) {
      release(recording.current);
      recording.current = null;
    }
  }

  useEffect(() => cancel, []);

  async function submit(wav: Blob, controller: AbortController) {
    try {
      const result = await transcribeRecording(wav, controller.signal, mode);
      if (controller.signal.aborted) return;
      const transcript = productMode
        ? result.transcript.trim()
        : normalizeSpokenIngredientTranscript(result.transcript);
      retryClip.current = null;
      if (!transcript) {
        setError(result.quiet_audio
          ? 'No words were clear in this clip. Try moving the microphone closer.'
          : 'No words were detected. Try saying the name again.');
        return;
      }
      setDraft((previous) => productMode
        ? transcript
        : [previous.trim().replace(/,$/, ''), transcript].filter(Boolean).join(', '));
      setQuiet(result.quiet_audio);
      setUncertain(result.uncertain_words);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof ApiClientError && [413, 415, 422].includes(err.status)) {
        retryClip.current = null;
        setError(err.message);
      } else {
        retryClip.current = wav;
        setError(err instanceof ApiClientError
          ? err.message
          : 'Could not reach LabelLens to transcribe the clip. You can retry this recording.');
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setStage('idle');
      }
    }
  }

  function stop() {
    const current = recording.current;
    if (current?.recorder.state === 'recording') {
      setStage('transcribing');
      current.recorder.stop();
    }
  }

  async function start() {
    if (!supported || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    retryClip.current = null;
    setStage('permission');
    setError('');
    setUncertain([]);
    setQuiet(false);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        // Keep a quiet first syllable intact. Level correction and speech detection run on the backend.
        audio: { channelCount: 1, autoGainControl: false, noiseSuppression: false, echoCancellation: false },
      });
      if (controller.signal.aborted) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const recorder = new MediaRecorder(stream);
      const parts: Blob[] = [];
      recorder.onstart = () => {
        if (!controller.signal.aborted) setStage('recording');
      };
      recorder.ondataavailable = (event) => {
        if (!controller.signal.aborted && event.data.size > 0) parts.push(event.data);
      };
      recorder.onerror = () => {
        if (controller.signal.aborted) return;
        cancel();
        setError('Recording stopped unexpectedly. Check the microphone and try again.');
        setStage('idle');
      };
      recorder.onstop = async () => {
        if (controller.signal.aborted) return;
        if (recording.current) release(recording.current);
        recording.current = null;
        setStage('transcribing');
        let wav: Blob;
        try {
          wav = await recordingToWav(new Blob(parts, { type: recorder.mimeType }));
        } catch {
          if (controller.signal.aborted) return;
          active.current = null;
          setStage('idle');
          setError('Could not read the recorded audio. Try a new clip.');
          return;
        }
        if (!controller.signal.aborted) await submit(wav, controller);
      };
      recorder.start();
      recording.current = { recorder, stream, timer: window.setTimeout(stop, 30_000) };
    } catch (err) {
      stream?.getTracks().forEach((track) => track.stop());
      if (controller.signal.aborted) return;
      active.current = null;
      setStage('idle');
      setError(err instanceof DOMException && err.name === 'NotAllowedError'
        ? 'Allow microphone access in your browser and try again.'
        : 'The microphone could not start. Check that it is connected and available.');
    }
  }

  function retry() {
    if (active.current || !retryClip.current) return;
    const controller = new AbortController();
    active.current = controller;
    setError('');
    setStage('transcribing');
    void submit(retryClip.current, controller);
  }

  if (!supported) {
    return (
      <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
        <p>Microphone recording requires a supported browser on localhost or HTTPS.</p>
        <button type="button" className="underline" onClick={onSwitchToTextMode}>
          {productMode ? 'Type the product name' : 'Switch to Type / Paste'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">
            {productMode ? 'Say the brand and product name in English' : 'Read the ingredients aloud in English'}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            {!productMode && <>Say <strong>“next”</strong> between names. </>}
            Each clip can be up to 30 seconds.
          </p>
        </div>
        <button
          type="button"
          onClick={() => stage === 'recording' ? stop() : void start()}
          disabled={stage === 'permission' || stage === 'transcribing' || isAnalyzing}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
        >
          {stage === 'recording'
            ? <><MicOff size={16} aria-hidden="true" /> Stop Dictation</>
            : <><Mic size={16} aria-hidden="true" /> Start Voice Dictation</>}
        </button>
      </div>
      {busy && (
        <div className="flex justify-between gap-3 rounded-lg bg-brand-50 p-3 text-xs text-brand-900">
          <span role="status">
            {stage === 'permission' && 'Waiting for microphone permission…'}
            {stage === 'recording' && 'Recording now. Stop when you’re ready to review the transcript.'}
            {stage === 'transcribing' && 'Transcribing locally…'}
          </span>
          <button type="button" className="underline" onClick={() => { cancel(); setStage('idle'); }}>
            Cancel
          </button>
        </div>
      )}
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-950">
          <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
          <span>{error}</span>
          {retryClip.current && (
            <button type="button" onClick={retry} className="shrink-0 underline">Retry clip</button>
          )}
        </div>
      )}
      <div>
        <label htmlFor={transcriptId} className="block text-xs font-semibold text-slate-800">
          {productMode ? 'Review and edit the spoken product name' : 'Review & edit spoken transcript'}
        </label>
        <textarea
          id={transcriptId}
          rows={productMode ? 2 : 3}
          value={draft}
          readOnly={busy}
          onChange={(event) => { setDraft(event.target.value); setUncertain([]); }}
          placeholder={productMode ? 'Your spoken product name will appear here.' : 'Your spoken ingredients will appear here.'}
          className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
        />
        {quiet && <p className="mt-2 text-xs text-slate-600">The clip was quiet. Check the transcript against the label.</p>}
        {uncertain.length > 0 && <p className="mt-2 text-xs text-slate-700">Check these words · {uncertain.join(', ')}</p>}
      </div>
      <div className="flex flex-wrap justify-end gap-3">
        {(draft || error) && !busy && (
          <button type="button" className="text-xs text-slate-700 underline"
            onClick={() => { cancel(); setDraft(''); setError(''); setQuiet(false); setUncertain([]); }}
          >Reset</button>
        )}
        <button
          type="button"
          disabled={isAnalyzing || busy || !draft.trim()}
          onClick={() => onConfirmSpokenText(draft)}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
        >
          <CheckCircle2 size={16} aria-hidden="true" />
          {productMode ? 'Use This Product Name' : 'Confirm Spoken List & Analyze'}
        </button>
      </div>
    </div>
  );
}
