import { SiteLink } from '../SiteLink.jsx';
import { PageHero } from '../components/PageHero.jsx';
import { content } from '../content.js';

export function NotFoundPage() {
  return (
    <PageHero {...content.pageHeroes.notfound}>
      <SiteLink to="/" className="btn btn--primary">
        {content.pageHeroes.notfound.actions[0]}
      </SiteLink>
      <SiteLink to="/kako-deluje" className="btn btn--secondary">
        {content.pageHeroes.notfound.actions[1]}
      </SiteLink>
      <SiteLink to="/pomoc" className="btn btn--secondary">
        {content.pageHeroes.notfound.actions[2]}
      </SiteLink>
    </PageHero>
  );
}
