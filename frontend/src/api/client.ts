import type {
  AnalyzeRequest,
  AnalyzeResponse,
  ApiErrorEnvelope,
  ExplainRequest,
  ExplainResponse,
  HealthResponse,
  OcrExtractResponse,
  VoiceTranscript,
} from '../types/api';
import type { RegulatoryRequest, RegulatoryResponse } from '../types/regulatory';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: string[];

  constructor(message: string, status: number, code = 'API_ERROR', details: string[] = []) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getApiBaseUrl(): string {
  return (import.meta.env.VITE_API_BASE_URL?.trim() ?? '').replace(/\/+$/, '');
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(`${getApiBaseUrl()}/health`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
    signal,
  });

  if (!response.ok) {
    throw new ApiClientError(
      `Health check failed with status ${response.status}`,
      response.status,
    );
  }

  return (await response.json()) as HealthResponse;
}

export async function analyzeIngredients(
  payload: AnalyzeRequest,
  signal?: AbortSignal,
): Promise<AnalyzeResponse> {
  return postAnalysisRequest('analyze', payload, signal);
}

export async function explainIngredients(
  payload: ExplainRequest,
  signal?: AbortSignal,
): Promise<ExplainResponse> {
  return postAnalysisRequest('explain', payload, signal);
}

export async function fetchRegulatoryReferences(
  payload: RegulatoryRequest,
  signal?: AbortSignal,
): Promise<RegulatoryResponse> {
  return postAnalysisRequest('regulatory', payload, signal);
}

async function postAnalysisRequest<T>(
  endpoint: 'analyze' | 'explain' | 'regulatory',
  payload: AnalyzeRequest | ExplainRequest | RegulatoryRequest,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}/api/${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    let parsedEnvelope: ApiErrorEnvelope | null = null;
    try {
      parsedEnvelope = (await response.json()) as ApiErrorEnvelope;
    } catch {
      parsedEnvelope = null;
    }

    if (parsedEnvelope?.error) {
      const detailMessages = (parsedEnvelope.error.details ?? []).map((d) =>
        d.field ? `${d.field}: ${d.issue}` : d.issue,
      );
      throw new ApiClientError(
        parsedEnvelope.error.message,
        response.status,
        parsedEnvelope.error.code,
        detailMessages,
      );
    }

    const operation = { analyze: 'Analysis', explain: 'Summary', regulatory: 'Regulatory reference' };
    throw new ApiClientError(`${operation[endpoint]} request failed with HTTP ${response.status}.`, response.status);
  }

  return (await response.json()) as T;
}

async function fetchOcrWithColdStartRetry(
  url: string,
  file: File,
  signal?: AbortSignal,
): Promise<Response> {
  const send = () => {
    const formData = new FormData();
    formData.append('file', file);
    return fetch(url, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: formData,
      signal,
    });
  };

  const remoteHost = Boolean(getApiBaseUrl());
  try {
    const first = await send();
    if (remoteHost && (first.status === 502 || first.status === 503 || first.status === 504) && !signal?.aborted) {
      await fetch(`${getApiBaseUrl()}/health`, { method: 'GET', signal }).catch(() => undefined);
      await new Promise((resolve) => window.setTimeout(resolve, 1500));
      return await send();
    }
    return first;
  } catch (err) {
    if (!remoteHost || signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw err;
    }
    await fetch(`${getApiBaseUrl()}/health`, { method: 'GET', signal }).catch(() => undefined);
    await new Promise((resolve) => window.setTimeout(resolve, 1500));
    return await send();
  }
}

async function readOcrImage<T>(
  endpoint: 'extract' | 'product',
  file: File,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetchOcrWithColdStartRetry(
    `${getApiBaseUrl()}/api/ocr/${endpoint}`,
    file,
    signal,
  );

  if (!response.ok) {
    let parsedEnvelope: ApiErrorEnvelope | null = null;
    try {
      parsedEnvelope = (await response.json()) as ApiErrorEnvelope;
    } catch {
      parsedEnvelope = null;
    }

    if (parsedEnvelope?.error) {
      const detailMessages = (parsedEnvelope.error.details ?? []).map((d) =>
        d.field ? `${d.field}: ${d.issue}` : d.issue,
      );
      throw new ApiClientError(
        parsedEnvelope.error.message,
        response.status,
        parsedEnvelope.error.code,
        detailMessages,
      );
    }

    throw new ApiClientError(
      `OCR extraction failed with HTTP ${response.status}.`,
      response.status,
    );
  }

  return (await response.json()) as T;
}

export function extractIngredientsFromImage(file: File, signal?: AbortSignal): Promise<OcrExtractResponse> {
  return readOcrImage('extract', file, signal);
}

export async function readProductPhoto(file: File, signal: AbortSignal): Promise<string> {
  return (await readOcrImage<{ text: string }>('product', file, signal)).text;
}

export async function transcribeRecording(
  wav: Blob,
  signal: AbortSignal,
  mode: 'ingredient' | 'product' = 'ingredient',
): Promise<VoiceTranscript> {
  const query = mode === 'product' ? '?mode=product' : '';
  const response = await fetch(`${getApiBaseUrl()}/api/voice/transcribe${query}`, {
    method: 'POST',
    headers: { 'Content-Type': 'audio/wav', Accept: 'application/json' },
    body: wav,
    signal,
  });
  if (!response.ok) {
    const data: ApiErrorEnvelope | null = await response.json().catch(() => null);
    throw new ApiClientError(
      data?.error?.message ?? 'The voice service could not transcribe the recording.',
      response.status,
    );
  }
  return (await response.json()) as VoiceTranscript;
}
