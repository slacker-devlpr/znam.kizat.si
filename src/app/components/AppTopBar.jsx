import { TokenBadge } from './TokenBadge.jsx';

export function AppTopBar({ title, remaining, total, onTokenClick }) {
  return (
    <header className="apptopbar">
      <div className="apptopbar__inner">
        <div className="apptopbar__left">
          <span className="apptopbar__title">{title}</span>
        </div>
        <TokenBadge remaining={remaining} total={total} onClick={onTokenClick} />
      </div>
    </header>
  );
}
