import { SiteLink } from '../SiteLink.jsx';
import { useSite } from '../SiteContext.js';
import { content } from '../content.js';

// Glavni klic k dejanju: obiskovalcu odpre obstoječe okno za registracijo,
// prijavljenemu uporabniku pa vodi v aplikacijo.
export function PrimaryCta({ children, className = '', icon = null }) {
  const { user, openSignup } = useSite();
  if (user) {
    return (
      <SiteLink to="/" className={`btn btn--primary ${className}`.trim()}>
        {content.auth.openApp}
        {icon}
      </SiteLink>
    );
  }
  return (
    <button type="button" className={`btn btn--primary ${className}`.trim()} onClick={openSignup}>
      {children}
      {icon}
    </button>
  );
}
