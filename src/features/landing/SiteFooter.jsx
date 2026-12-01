import { ExternalLink } from 'lucide-react';
import { SiteLink } from './SiteLink.jsx';
import { content } from './content.js';

function External({ href, children }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <ExternalLink size={13} strokeWidth={2} aria-hidden="true" />
      <span className="sr-only"> (odpre se v novem zavihku)</span>
    </a>
  );
}

export function SiteFooter() {
  return (
    <footer className="landing-footer">
      <div className="landing-footer__grid">
        <div className="landing-footer__brand">
          <SiteLink to="/" className="landing-logo landing-logo--footer">
            <span className="landing-logo__mark" aria-hidden="true">
              <img className="landing-logo__img" src="/favicon.png" alt="" />
            </span>
            {content.logo}
          </SiteLink>
          <p className="landing-footer__blurb">{content.footer.blurb}</p>
          <p className="landing-footer__contact">
            {content.footer.contact}{' '}
            <a href={`mailto:${content.footer.email}`}>{content.footer.email}</a>
          </p>
        </div>

        <nav className="landing-footer__col" aria-label="Znam">
          <h2 className="landing-footer__heading">Znam</h2>
          <ul>
            {content.nav.map((item) => (
              <li key={item.to}>
                <SiteLink to={item.to}>{item.label}</SiteLink>
              </li>
            ))}
          </ul>
        </nav>

        <nav className="landing-footer__col" aria-label="Hitre povezave">
          <h2 className="landing-footer__heading">Hitre povezave</h2>
          <ul>
            <li>
              <SiteLink to="/pomoc#kdo-se-lahko-registrira">Kdo se lahko registrira</SiteLink>
            </li>
            <li>
              <SiteLink to="/pomoc#krediti">Krediti in cena</SiteLink>
            </li>
            <li>
              <SiteLink to="/pomoc#podprte-datoteke">Podprte datoteke</SiteLink>
            </li>
            <li>
              <SiteLink to="/kako-deluje#omejitve">Omejitve</SiteLink>
            </li>
          </ul>
        </nav>

        <nav className="landing-footer__col" aria-label="Inštitut KIZAT">
          <h2 className="landing-footer__heading">Inštitut KIZAT</h2>
          <ul>
            <li>
              <External href={content.kizat.home}>kizat.si</External>
            </li>
            <li>
              <External href={content.kizat.about}>O nas</External>
            </li>
            <li>
              <External href={content.kizat.znam}>Znam na kizat.si</External>
            </li>
            <li>
              <External href={content.kizat.contact}>Kontakt</External>
            </li>
          </ul>
        </nav>
      </div>

      <div className="landing-footer__legal">
        <p>
          {content.footer.credit}{' '}
          <a href={content.footer.instituteUrl} target="_blank" rel="noopener noreferrer">
            {content.footer.institute}
            <span className="sr-only"> (odpre se v novem zavihku)</span>
          </a>
          . {content.footer.status}
        </p>
        <p>
          © {new Date().getFullYear()} {content.logo}. {content.footer.copyright}
        </p>
      </div>
    </footer>
  );
}
