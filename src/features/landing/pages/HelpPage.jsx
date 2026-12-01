import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Mail, Search } from 'lucide-react';
import { SiteLink } from '../SiteLink.jsx';
import { useLocation } from '../router.js';
import { PageHero } from '../components/PageHero.jsx';
import { Accordion, useOpenSet } from '../components/Accordion.jsx';
import { CreditPlanner } from '../components/CreditPlanner.jsx';
import { ClosingCta } from '../components/ClosingCta.jsx';
import { content } from '../content.js';
import { faqGroups, plainText } from '../faq.js';

// Iskanje naj ne bo občutljivo na velikost črk in strešice (c najde tudi č).
const fold = (value) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const searchable = faqGroups.flatMap((group) =>
  group.items.map((item) => ({ id: item.id, text: fold(`${item.q} ${plainText(item.a)}`) }))
);

export function HelpPage({ prerender = false }) {
  const { hash } = useLocation();
  const { open, toggle, show } = useOpenSet();
  const [query, setQuery] = useState('');

  // Povezava na posamezno vprašanje (#id) ga odpre.
  useEffect(() => {
    const id = decodeURIComponent(hash.replace(/^#/, ''));
    if (id && searchable.some((item) => item.id === id)) show(id);
  }, [hash, show]);

  const needle = fold(query.trim());
  const visibleIds = useMemo(() => {
    if (!needle) return null;
    return new Set(searchable.filter((item) => item.text.includes(needle)).map((item) => item.id));
  }, [needle]);

  const groups = faqGroups
    .map((group) => ({
      ...group,
      items: visibleIds ? group.items.filter((item) => visibleIds.has(item.id)) : group.items,
    }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      <PageHero
        eyebrow="Pomoč"
        title="Odgovori na pogosta vprašanja"
        lead="Registracija, krediti, podprte datoteke, vadba, tutor in deljenje. Če odgovora ne najdeš, nam piši."
      />

      <section className="sec sec--flush" aria-label="Iskanje po vprašanjih">
        <div className="sec__inner sec__inner--narrow">
          <div className="helpsearch" data-reveal>
            <label className="helpsearch__label" htmlFor="help-search">
              Poišči odgovor
            </label>
            <div className="helpsearch__field">
              <Search size={20} strokeWidth={1.75} aria-hidden="true" />
              <input
                id="help-search"
                type="search"
                className="helpsearch__input"
                placeholder="Na primer: krediti, PDF, geslo"
                value={query}
                autoComplete="off"
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <p className="helpsearch__status" role="status">
              {visibleIds
                ? visibleIds.size === 0
                  ? 'Ni zadetkov. Poskusi z drugo besedo ali nam piši.'
                  : `Najdenih odgovorov: ${visibleIds.size}`
                : ''}
            </p>
          </div>

          {!visibleIds && (
            <nav className="helpnav" aria-label="Skoči na temo" data-reveal>
              {faqGroups.map((group) => (
                <SiteLink key={group.id} to={`/pomoc#${group.id}`} className="helpnav__link">
                  {group.title}
                </SiteLink>
              ))}
              <SiteLink to="/pomoc#kontakt" className="helpnav__link">
                Kontakt
              </SiteLink>
            </nav>
          )}
        </div>
      </section>

      {groups.map((group) => (
        <section
          className="sec sec--flush helpgroup"
          id={group.id}
          key={group.id}
          aria-labelledby={`${group.id}-title`}
        >
          <div className="sec__inner sec__inner--narrow">
            <h2 className="helpgroup__title" id={`${group.id}-title`}>
              {group.title}
            </h2>
            <Accordion items={group.items} open={open} onToggle={toggle} forceOpen={prerender || Boolean(visibleIds)} />
            {group.id === 'krediti' && !visibleIds && (
              <div className="helpgroup__extra">
                <CreditPlanner />
              </div>
            )}
          </div>
        </section>
      ))}

      <section className="sec" id="kontakt" aria-labelledby="contact-title">
        <div className="sec__inner sec__inner--narrow">
          <div className="contact" data-reveal>
            <span className="contact__icon" aria-hidden="true">
              <Mail size={24} strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="contact__title" id="contact-title">
                Nisi našel/-a odgovora?
              </h2>
              <p>
                Piši na{' '}
                <a className="text-link" href={`mailto:${content.footer.email}`}>
                  {content.footer.email}
                </a>
                . Če gre za težavo, napiši, kaj si poskusil/-a in kaj se je zgodilo; če gre za
                registracijo, dodaj še šolo, ki jo obiskuješ. Gesel in potrditvenih kod nikoli ne
                pošiljaj.
              </p>
              <p className="contact__small">
                Inštitut na svoji strani navaja uradne ure odgovarjanja med 15:00 in 21:00. Roka za
                odgovor ne obljubljamo.{' '}
                <a
                  className="text-link"
                  href={content.kizat.contact}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Kontakt inštituta
                  <ExternalLink size={14} strokeWidth={2} aria-hidden="true" />
                  <span className="sr-only"> (odpre se v novem zavihku)</span>
                </a>
              </p>
            </div>
          </div>
        </div>
      </section>

      <ClosingCta />
    </>
  );
}
