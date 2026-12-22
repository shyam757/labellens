import { RefreshCw } from 'lucide-react';
import mark from '../assets/labellens-mark.svg';

export type ApiConnectionState =
  | { status: 'checking' }
  | { status: 'connected' }
  | { status: 'offline' };

interface HeaderProps {
  apiState: ApiConnectionState;
  onRetryHealth: () => void;
}

export function Header({ apiState, onRetryHealth }: HeaderProps) {
  return (
    <header className="masthead">
      <div className="site-shell masthead-inner">
        <a href="#top" className="wordmark" aria-label="LabelLens home">
          <img className="wordmark-icon" src={mark} alt="" width={40} height={40} />
          <span translate="no" className="notranslate">LabelLens<span className="wordmark-dot">.</span></span>
        </a>

        <nav aria-label="Main navigation" className="masthead-nav">
          <a href="#analyzer">Analyzer</a>
          <a href="#compare">Compare</a>
          <a href="#personal">Your workspace</a>
          <a href="#method">Methodology</a>
        </nav>

        {apiState.status === 'offline' && (
          <div className="connection-status" role="status">
            <span>Analysis is temporarily unavailable.</span>
            <button
              type="button"
              onClick={onRetryHealth}
              className="ml-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-brand-700 hover:bg-brand-50"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              Retry
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
