import { useEffect, useState, type FormEvent } from 'react';
import type { Session, Subscription, SupabaseClient } from '@supabase/supabase-js';
import { Bookmark, Download } from 'lucide-react';
import {
  ingredientOptions, loadAccountClient, readHistory, readPreferences,
  type IngredientOption, type SavedAnalysis,
} from '../api/personal';
import type { AnalyzeRequest, AnalyzeResponse } from '../types/api';

interface Props {
  analysis: { request: AnalyzeRequest; result: AnalyzeResponse } | null;
  onAvoidanceChange: (ids: string[]) => void;
  onOpenReport: (request: AnalyzeRequest) => void;
}

const field = 'block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';

function SignIn({ client }: { client: SupabaseClient }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const credentials = { email: email.trim(), password };
      const result = creating
        ? await client.auth.signUp({
          ...credentials, options: { emailRedirectTo: window.location.origin },
        })
        : await client.auth.signInWithPassword(credentials);
      if (result.error) throw result.error;
      setPassword('');
      if (creating && !result.data.session) {
        setMessage('Check your email for the confirmation link, then sign in.');
      }
    } catch {
      setError(creating
        ? 'Account creation failed. Check your email address and password and try again.'
        : 'Sign-in failed. Check your email and password, or confirm your email first.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="max-w-md space-y-3">
      <label className="block text-sm">Email address
        <input className={field} type="email" autoComplete="email" value={email}
          maxLength={254} onChange={event => setEmail(event.target.value)} required />
      </label>
      <label className="block text-sm">Password
        <input className={field} type="password" autoComplete={creating ? 'new-password' : 'current-password'}
          value={password} minLength={creating ? 8 : undefined} maxLength={128}
          onChange={event => setPassword(event.target.value)} required />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="editorial-primary" disabled={busy}>
          {creating ? 'Create account' : 'Sign in'}
        </button>
        <button type="button" className="editorial-secondary" disabled={busy} onClick={() => {
          setCreating(!creating);
          setMessage('');
          setError('');
        }}>{creating ? 'Back to sign in' : 'Create a LabelLens account'}</button>
      </div>
      {message && <p role="status" className="text-sm">{message}</p>}
      {error && <p role="alert" className="text-sm text-amber-900">{error}</p>}
    </form>
  );
}

function AccountData({ client, analysis, onAvoidanceChange, onOpenReport }: Props & { client: SupabaseClient }) {
  const [catalog, setCatalog] = useState<IngredientOption[]>([]);
  const [catalogError, setCatalogError] = useState(false);
  const [selected, setSelected] = useState('');
  const [draft, setDraft] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [label, setLabel] = useState('');
  const [history, setHistory] = useState<{ rows: SavedAnalysis[]; more: boolean }>({ rows: [], more: false });
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void ingredientOptions(controller.signal).then(setCatalog).catch(() => {
      if (!controller.signal.aborted) setCatalogError(true);
    });
    void Promise.all([readPreferences(client), readHistory(client, 0)]).then(([ids, rows]) => {
      if (controller.signal.aborted) return;
      setDraft(ids);
      setSaved(ids);
      setHistory(rows);
      setLoading(false);
    }).catch(() => {
      if (controller.signal.aborted) return;
      setError('Your workspace could not load. Reload the page to try again.');
    });
    return () => controller.abort();
  }, [client]);

  useEffect(() => {
    onAvoidanceChange(saved);
    return () => onAvoidanceChange([]);
  }, [saved, onAvoidanceChange]);

  async function action(work: () => Promise<void>, success = '') {
    setBusy(true);
    setError('');
    setStatus('');
    try {
      await work();
      setStatus(success);
    } catch {
      setError('The account action could not be confirmed. Reload to check your saved data before retrying.');
    } finally {
      setBusy(false);
    }
  }

  const names = new Map(catalog.map(item => [item.id, item.name]));
  const modified = draft.length !== saved.length || draft.some(id => !saved.includes(id));

  async function loadPage(next: number) {
    const result = await readHistory(client, next);
    setHistory(result);
    setPage(next);
  }

  async function savePreferences() {
    if (!modified || (draft.length > 0 && !consent)) return;
    const payload = { avoid_ingredient_ids: draft, consent_version: 1 };
    const table = client.from('ingredient_preferences');
    const result = draft.length === 0
      ? await table.delete().not('user_id', 'is', null)
      : saved.length > 0
        ? await table.update(payload).not('user_id', 'is', null)
        : await table.insert(payload);
    if (result.error) throw result.error;
    setSaved(draft);
    setConsent(false);
  }

  async function saveReport() {
    if (!analysis || !label.trim()) return;
    const { error: failure } = await client.from('saved_analyses').insert({
      label: label.trim(), analysis_request: analysis.request,
      kb_version: analysis.result.knowledge_base_version, coverage: analysis.result.coverage_summary,
    });
    if (failure) throw failure;
    setLabel('');
    await loadPage(0);
  }

  async function updateReport(report: SavedAnalysis, remove = false) {
    const table = client.from('saved_analyses');
    const mutation = remove ? table.delete() : table.update({ bookmarked: !report.bookmarked });
    const { error: failure } = await mutation.eq('id', report.id);
    if (failure) throw failure;
    await loadPage(remove && history.rows.length === 1 ? Math.max(0, page - 1) : remove ? page : 0);
  }

  async function download() {
    const { data, error: failure } = await client.rpc('export_labellens_data');
    if (failure) throw failure;
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'labellens-personal-data.json';
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function clear() {
    const { error: failure } = await client.rpc('clear_labellens_data');
    if (failure) throw failure;
    setSaved([]);
    setDraft([]);
    setSelected('');
    setConsent(false);
    setLabel('');
    setHistory({ rows: [], more: false });
    setPage(0);
    setConfirmClear(false);
  }

  return (
    <>
      {error && <p role="alert" className="text-sm text-amber-900">{error}</p>}
      {status && <p role="status" className="text-sm text-brand-900">{status}</p>}
      {loading && !error && <p role="status" className="text-sm">Loading your workspace…</p>}
      <fieldset disabled={busy || loading} className="space-y-5">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="text-base font-semibold text-brand-900">Ingredient avoidance</h3>
            <p className="text-sm text-slate-600">Comparison flags confirmed matches to your list. For personal reference only. Allergy diagnosis requires a clinician.</p>
            <label className="block text-sm">Reviewed ingredient
              <select className={field} value={selected} onChange={event => setSelected(event.target.value)}>
                <option value="">Choose an ingredient</option>
                {catalog.filter(item => !draft.includes(item.id)).map(item =>
                  <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            {catalogError && <p className="text-sm text-amber-900">The ingredient list is unavailable. Reload to try again.</p>}
            <button type="button" className="editorial-secondary" disabled={!selected || draft.length >= 100}
              onClick={() => { setDraft([...draft, selected]); setSelected(''); }}>Add to draft</button>
            <ul className="space-y-2 text-sm">
              {draft.map(id => (
                <li key={id} className="flex justify-between gap-2">
                  <span>{names.get(id) ?? id}</span>
                  <button type="button" className="underline" aria-label={`Remove ${names.get(id) ?? id}`}
                    onClick={() => setDraft(draft.filter(value => value !== id))}>Remove</button>
                </li>
              ))}
            </ul>
            {modified && draft.length > 0 && (
              <label className="flex items-start gap-2 rounded-lg bg-brand-50 p-3 text-sm">
                <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
                I agree to store these ingredient preferences in my account.
              </label>
            )}
            <button type="button" className="editorial-primary" disabled={!modified || (draft.length > 0 && !consent)}
              onClick={() => void action(savePreferences, 'Ingredient preferences updated.')}>Save preferences</button>
          </div>
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="text-base font-semibold text-brand-900">Saved analyses</h3>
            <form className="space-y-2" onSubmit={event => { event.preventDefault(); void action(saveReport, 'Analysis saved.'); }}>
              <label className="block text-sm">Name for the latest analysis
                <input className={field} value={label} maxLength={100}
                  onChange={event => setLabel(event.target.value)} required disabled={!analysis} />
              </label>
              <button type="submit" className="editorial-secondary" disabled={!analysis || !label.trim()}>Save latest analysis</button>
            </form>
            {!analysis && <p className="text-sm text-slate-600">Analyze a label to save it here.</p>}
            <ul className="space-y-2">
              {history.rows.map(report => (
                <li key={report.id} className="space-y-2 rounded-lg border border-slate-200 p-2 text-sm [overflow-wrap:anywhere]">
                  <p className="font-semibold">{report.label}</p>
                  <p className="text-xs text-slate-600">KB {report.kb_version} · {report.coverage.recognized_entries} recognized of {report.coverage.total_entries}</p>
                  <div className="flex flex-wrap gap-3">
                    <button type="button" className="underline" onClick={() => onOpenReport(report.analysis_request)}>Analyze again</button>
                    <button type="button" className="inline-flex items-center gap-1 underline" aria-pressed={report.bookmarked}
                      onClick={() => void action(() => updateReport(report))}><Bookmark size={13} aria-hidden="true" /> Bookmark</button>
                    <button type="button" className="underline" onClick={() => {
                      if (window.confirm(`Permanently delete “${report.label}”?`)) {
                        void action(() => updateReport(report, true), 'Analysis deleted.');
                      }
                    }}>Delete</button>
                  </div>
                </li>
              ))}
            </ul>
            {(page > 0 || history.more) && (
              <div className="flex gap-3 text-sm">
                <button type="button" className="underline" disabled={page === 0}
                  onClick={() => void action(() => loadPage(page - 1))}>Previous reports</button>
                <button type="button" className="underline" disabled={!history.more}
                  onClick={() => void action(() => loadPage(page + 1))}>More reports</button>
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="editorial-secondary" onClick={() => void action(download)}>
            <Download size={15} aria-hidden="true" /> Export my LabelLens data
          </button>
          <button type="button" className="text-sm text-slate-700 underline"
            onClick={() => setConfirmClear(!confirmClear)}>Delete saved LabelLens data</button>
          {confirmClear && <>
            <span className="text-sm">Permanently remove your reports, bookmarks, and preferences?</span>
            <button type="button" className="editorial-secondary" onClick={() => void action(clear, 'Saved LabelLens data deleted.')}>Permanently delete data</button>
          </>}
        </div>
      </fieldset>
      <button type="button" className="editorial-secondary" disabled={busy} onClick={() => void action(async () => {
        const { error: failure } = await client.auth.signOut({ scope: 'local' });
        if (failure) throw failure;
      })}>Sign out</button>
    </>
  );
}

export function PersonalWorkspace(props: Props) {
  const [client, setClient] = useState<SupabaseClient | null>();
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    let disposed = false;
    let subscription: Subscription | undefined;
    void loadAccountClient().then(configured => {
      if (disposed) return;
      setClient(configured);
      subscription = configured?.auth.onAuthStateChange((_event, current) => setSession(current)).data.subscription;
    });
    return () => { disposed = true; subscription?.unsubscribe(); };
  }, []);

  return (
    <section id="personal" className="analyzer-workspace space-y-4" aria-labelledby="personal-heading">
      <h2 id="personal-heading" className="editorial-section-title">Your workspace</h2>
      {client && session && <AccountData key={session.user.id} client={client} {...props} />}
      {client && !session && <>
        <p className="text-sm text-slate-700">Sign in to save analyses and ingredient preferences. You can analyze and compare labels as a guest.</p>
        <SignIn client={client} />
      </>}
      {client === null && <p className="text-sm text-slate-700">Sign-in and saved reports are unavailable in this preview. You can analyze and compare labels as a guest.</p>}
    </section>
  );
}
