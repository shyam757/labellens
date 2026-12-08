import { Search } from 'lucide-react';
import type { CoverageSummary } from '../types/api';

export type StatusFilter = 'all' | 'recognized' | 'ambiguous' | 'unknown';

interface ResultsFilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (next: StatusFilter) => void;
  coverage: CoverageSummary;
  allExpanded: boolean;
  onToggleExpandAll: () => void;
}

export function ResultsFilterBar({
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  coverage,
  allExpanded,
  onToggleExpandAll,
}: ResultsFilterBarProps) {
  const tabs: Array<{ id: StatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: coverage.total_entries },
    { id: 'recognized', label: 'Recognized', count: coverage.recognized_entries },
    { id: 'ambiguous', label: 'Needs Confirmation', count: coverage.ambiguous_matches },
    { id: 'unknown', label: 'Unmatched', count: coverage.unknown_entries },
  ];

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter results by match status">
        {tabs.map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => onStatusFilterChange(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                active
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[11px] ${
                  active ? 'bg-brand-700 text-white' : 'bg-white text-slate-600'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-36 sm:w-56">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter by name or function…"
            aria-label="Filter analyzed ingredients"
            className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-600 focus:border-brand-600 focus:bg-white"
          />
        </div>

        {coverage.recognized_entries > 0 && (
          <button
            type="button"
            onClick={onToggleExpandAll}
            className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {allExpanded ? 'Collapse all' : 'Expand all'}
          </button>
        )}
      </div>
    </div>
  );
}
