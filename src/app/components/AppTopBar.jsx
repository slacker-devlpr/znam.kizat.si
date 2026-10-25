import { TokenBadge } from './TokenBadge.jsx';

export function AppTopBar({ title, remaining, total, onTokenClick }) {
  return (
    <header className="apptopbar">
      <div className="apptopbar__inner">
        <div className="apptopbar__left">
          <span className="landing-logo">
            <span className="landing-logo__mark" aria-hidden="true">
              <img className="landing-logo__img" src="/favicon.png" alt="" />
            </span>
            {title}
          </span>
        </div>
        <TokenBadge remaining={remaining} total={total} onClick={onTokenClick} />
      </div>
    </header>
  );
}
