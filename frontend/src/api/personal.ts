import type { SupabaseClient } from '@supabase/supabase-js';
import { getApiBaseUrl } from './client';
import type { AnalyzeRequest, CoverageSummary } from '../types/api';

export interface SavedAnalysis {
  id: string;
  label: string;
  analysis_request: AnalyzeRequest;
  kb_version: string;
  coverage: CoverageSummary;
  bookmarked: boolean;
  created_at: string;
}

export const HISTORY_PAGE_SIZE = 20;

export function isPublicSupabaseKey(key: string) {
  if (key.startsWith('sb_publishable_')) return true;
  try {
    const segment = key.split('.')[1];
    if (!segment) return false;
    const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    return JSON.parse(atob(padded)).role === 'anon';
  } catch {
    return false;
  }
}

async function createAccountClient(): Promise<SupabaseClient | null> {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key || !isPublicSupabaseKey(key)) return null;
  try {
    const parsed = new URL(url);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
    if (parsed.protocol !== 'https:' && !(loopback && parsed.protocol === 'http:')) return null;
    const { createClient } = await import('@supabase/supabase-js');
    return createClient(url, key);
  } catch {
    return null;
  }
}

let accountClient: Promise<SupabaseClient | null> | undefined;

export function loadAccountClient() {
  accountClient ??= createAccountClient();
  return accountClient;
}

export interface IngredientOption {
  id: string;
  name: string;
}

export async function ingredientOptions(signal: AbortSignal): Promise<IngredientOption[]> {
  const response = await fetch(`${getApiBaseUrl()}/api/ingredients`, { signal });
  if (!response.ok) throw new Error('The reviewed ingredient list could not load.');
  return response.json();
}

export async function readPreferences(client: SupabaseClient) {
  const { data, error } = await client.from('ingredient_preferences')
    .select('avoid_ingredient_ids').maybeSingle<{ avoid_ingredient_ids: string[] }>();
  if (error) throw error;
  return data?.avoid_ingredient_ids ?? [];
}

export async function readHistory(client: SupabaseClient, page: number) {
  const first = page * HISTORY_PAGE_SIZE;
  const { data, error } = await client.from('saved_analyses')
    .select('id,label,analysis_request,kb_version,coverage,bookmarked,created_at')
    .order('bookmarked', { ascending: false }).order('created_at', { ascending: false })
    .order('id', { ascending: false }).range(first, first + HISTORY_PAGE_SIZE)
    .returns<SavedAnalysis[]>();
  if (error) throw error;
  return { rows: data.slice(0, HISTORY_PAGE_SIZE), more: data.length > HISTORY_PAGE_SIZE };
}
