import { SiteLink } from '../SiteLink.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { PrimaryCta } from '../components/PrimaryCta.jsx';

export function NotFoundPage() {
  return (
    <>
      <PageHero
        eyebrow="Napaka 404"
        title="Te strani ni mogoče najti"
        lead="Povezava morda ni več veljavna ali pa je v njej tipkarska napaka. Nadaljuj na eno od strani spodaj."
      >
        <SiteLink to="/" className="btn btn--primary">
          Na začetno stran
        </SiteLink>
        <SiteLink to="/kako-deluje" className="btn btn--secondary">
          Kako deluje
        </SiteLink>
        <SiteLink to="/pomoc" className="btn btn--secondary">
          Pomoč
        </SiteLink>
      </PageHero>
      <section className="sec sec--flush" aria-label="Začni z Znamom">
        <div className="sec__inner sec__inner--narrow">
          <p className="prose">
            Če iščeš aplikacijo, se prijavi ali registriraj z gumbom zgoraj, ko pa ti kaj ni jasno,
            odgovore najdeš v razdelku Pomoč.
          </p>
          <p className="sec__more">
            <PrimaryCta>Začni se učiti brezplačno</PrimaryCta>
          </p>
        </div>
      </section>
    </>
  );
}
