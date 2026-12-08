import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { isPublicSupabaseKey } from '../api/personal';
import { PersonalWorkspace } from './PersonalWorkspace';

const api = vi.hoisted(() => ({
  insert: vi.fn().mockResolvedValue({ error: null }),
  updatePayload: vi.fn(),
  updateNot: vi.fn().mockResolvedValue({ error: null }),
  deleteNot: vi.fn().mockResolvedValue({ error: null }),
  rpc: vi.fn().mockResolvedValue({ error: null }),
}));

vi.mock('../api/personal', async (importOriginal) => ({
  ...await importOriginal<typeof import('../api/personal')>(),
  loadAccountClient: async () => ({
    auth: {
      onAuthStateChange: (callback: (event: string, session: unknown) => void) => {
        callback('INITIAL_SESSION', { user: { id: 'test-user' } });
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    },
    from: () => ({
      insert: api.insert,
      update: (payload: unknown) => {
        api.updatePayload(payload);
        return { not: api.updateNot };
      },
      delete: () => ({ not: api.deleteNot }),
    }),
    rpc: api.rpc,
  }),
  ingredientOptions: async () => [
    { id: 'ing_glycerin', name: 'Glycerin' },
    { id: 'ing_aqua', name: 'Aqua' },
  ],
  readPreferences: async () => [],
  readHistory: async () => ({ rows: [], more: false }),
}));

it('validates publishable and unpadded Base64URL anon JWT keys while rejecting service_role keys', () => {
  const toBase64Url = (obj: object) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const anonJwt = `eyJhbGciOiJIUzI1NiJ9.${toBase64Url({ role: 'anon', iss: 'supabase' })}.sig`;
  const serviceJwt = `eyJhbGciOiJIUzI1NiJ9.${toBase64Url({ role: 'service_role' })}.sig`;

  expect(isPublicSupabaseKey('sb_publishable_demo')).toBe(true);
  expect(isPublicSupabaseKey(anonJwt)).toBe(true);
  expect(isPublicSupabaseKey(serviceJwt)).toBe(false);
  expect(isPublicSupabaseKey('malformed-token')).toBe(false);
});

it('publishes avoidance flags only after consent, updates existing preferences, and clears them after permanent deletion', async () => {
  const changed = vi.fn();
  const user = userEvent.setup();
  render(<PersonalWorkspace analysis={null} onAvoidanceChange={changed} onOpenReport={vi.fn()} />);
  await screen.findByRole('option', { name: 'Glycerin' });
  await user.selectOptions(screen.getByRole('combobox', { name: 'Reviewed ingredient' }), 'ing_glycerin');
  await user.click(screen.getByRole('button', { name: 'Add to draft' }));
  const save = screen.getByRole('button', { name: 'Save preferences' });
  expect(save).toBeDisabled();
  expect(api.insert).not.toHaveBeenCalled();
  await user.click(screen.getByRole('checkbox', { name: /agree to store/i }));
  await user.click(save);
  await waitFor(() => expect(changed).toHaveBeenLastCalledWith(['ing_glycerin']));
  expect(api.insert).toHaveBeenCalledWith({ avoid_ingredient_ids: ['ing_glycerin'], consent_version: 1 });

  await user.selectOptions(screen.getByRole('combobox', { name: 'Reviewed ingredient' }), 'ing_aqua');
  await user.click(screen.getByRole('button', { name: 'Add to draft' }));
  await user.click(screen.getByRole('checkbox', { name: /agree to store/i }));
  await user.click(screen.getByRole('button', { name: 'Save preferences' }));
  await waitFor(() => expect(changed).toHaveBeenLastCalledWith(['ing_glycerin', 'ing_aqua']));
  expect(api.updatePayload).toHaveBeenCalledWith({
    avoid_ingredient_ids: ['ing_glycerin', 'ing_aqua'],
    consent_version: 1,
  });
  expect(api.updateNot).toHaveBeenCalledWith('user_id', 'is', null);

  await user.click(screen.getByRole('button', { name: 'Delete saved LabelLens data' }));
  expect(api.rpc).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Permanently delete data' }));
  await waitFor(() => expect(changed).toHaveBeenLastCalledWith([]));
  expect(api.rpc).toHaveBeenCalledWith('clear_labellens_data');
});
