import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { fetchRegulatoryReferences } from '../api/client';
import type { AnalyzeRequest } from '../types/api';
import type { RegulatoryResponse } from '../types/regulatory';
import { RegulatoryStatus } from './RegulatoryStatus';

vi.mock('../api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../api/client')>(),
  fetchRegulatoryReferences: vi.fn(),
}));

const request: AnalyzeRequest = {
  ingredients_text: 'Zinc Oxide, Polysorbate',
  product_context: { category: 'sunscreen', leave_on: true, product_form: 'cream' },
  confirmed_resolutions: {},
};
const framework = {
  title: 'EU Cosmetics Regulation',
  reference: 'Annex VI',
  source_url: 'https://eur-lex.europa.eu/eli/reg/2009/1223/oj',
  effective_date: '2016-05-12',
  last_checked_date: '2026-12-06',
  conditions: 'Combined ceiling for both forms.',
};
const euReport: RegulatoryResponse = {
  jurisdiction: 'EU',
  catalog_version: '1.0.0',
  as_of: '2026-12-06',
  framework,
  entries: [
    {
      position: 1, original_text: 'Zinc Oxide', ingredient_name: 'Zinc Oxide',
      state: 'verified_reference', match_basis: 'resolved_ingredient', reason: null,
      rules: [{
        ...framework, rule_id: 'zinc-oxide-uv-filter', max_concentration_pct: 25,
        concentration_basis: 'as a UV filter',
      }],
    },
    {
      position: 2, original_text: 'Polysorbate', ingredient_name: 'Polysorbate',
      state: 'unverified', match_basis: null, reason: 'unresolved', rules: [],
    },
  ],
};

afterEach(() => vi.resetAllMocks());

test('requests regulations only after market selection and shows scope, citation, and unknowns', async () => {
  vi.mocked(fetchRegulatoryReferences).mockResolvedValue(euReport);
  const user = userEvent.setup();
  render(<RegulatoryStatus request={request} knowledgeBaseVersion="0.5.1" />);
  expect(fetchRegulatoryReferences).not.toHaveBeenCalled();
  await user.selectOptions(screen.getByLabelText('Reference market'), 'EU');
  expect(fetchRegulatoryReferences).toHaveBeenCalledWith({
    jurisdiction: 'EU', analysis: request, knowledge_base_version: '0.5.1',
  }, expect.any(AbortSignal));
  const rows = await screen.findAllByRole('listitem');
  expect(within(rows[0]).getByText('25%')).toBeVisible();
  expect(within(rows[0]).getByRole('link', { name: /annex vi/i }))
    .toHaveAttribute('href', framework.source_url);
  expect(within(rows[1]).getByText('Unverified / Not Checked')).toBeVisible();
});

test('drops a late response from the previous market', async () => {
  let resolveEU!: (report: RegulatoryResponse) => void;
  const oldResponse = new Promise<RegulatoryResponse>((resolve) => {
    resolveEU = resolve;
  });
  vi.mocked(fetchRegulatoryReferences)
    .mockReturnValueOnce(oldResponse)
    .mockResolvedValueOnce({ ...euReport, jurisdiction: 'IN', framework: null, entries: [] });
  const user = userEvent.setup();
  render(<RegulatoryStatus request={request} knowledgeBaseVersion="0.5.1" />);
  const selector = screen.getByLabelText('Reference market');
  await user.selectOptions(selector, 'EU');
  await user.selectOptions(selector, 'IN');
  await screen.findByText('Market overview: Unverified / Not Checked');
  await act(async () => resolveEU(euReport));
  expect(screen.queryByText('25%')).not.toBeInTheDocument();
  expect(vi.mocked(fetchRegulatoryReferences).mock.calls[0][1]?.aborted).toBe(true);
});
