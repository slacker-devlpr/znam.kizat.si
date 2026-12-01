import { SiteLink } from './SiteLink.jsx';
import { content } from './content.js';

export function StickyAuthBar({ user = null, onSignup, onLogin }) {
  return (
    <div className="authbar">
      <div className="authbar__inner">
        {user ? (
          <SiteLink to="/" className="btn btn--primary">
            {content.auth.openApp}
          </SiteLink>
        ) : (
          <>
            <button type="button" className="btn btn--primary" onClick={onSignup}>
              {content.auth.signup}
            </button>
            <button type="button" className="btn btn--secondary" onClick={onLogin}>
              {content.auth.login}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
