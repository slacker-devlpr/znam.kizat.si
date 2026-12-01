import { useEffect } from 'react';
import { routeUrl, SITE_URL } from './routes.js';
import { faqJsonLd } from './jsonld.js';

function setMeta(selector, attribute, value) {
  const element = document.head.querySelector(selector);
  if (element) element.setAttribute(attribute, value);
}

function setRobots(noindex) {
  let element = document.head.querySelector('meta[name="robots"]');
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute('name', 'robots');
    document.head.appendChild(element);
  }
  element.setAttribute('content', noindex ? 'noindex, follow' : 'index, follow');
}

// Za izbrano javno stran osveži naslov zavihka in metapodatke (opis, kanonična
// povezava, Open Graph, Twitter). Statični HTML za vsako pot jih ob gradnji
// vsebuje že vnaprej; to poskrbi za pravilne vrednosti pri navigaciji brez
// ponovnega nalaganja.
export function useSeo(route) {
  useEffect(() => {
    const url = route.path ? routeUrl(route) : `${SITE_URL}/`;
    document.title = route.title;
    setMeta('meta[name="description"]', 'content', route.description);
    setMeta('link[rel="canonical"]', 'href', url);
    setMeta('meta[property="og:title"]', 'content', route.title);
    setMeta('meta[property="og:description"]', 'content', route.description);
    setMeta('meta[property="og:url"]', 'content', url);
    setMeta('meta[name="twitter:title"]', 'content', route.title);
    setMeta('meta[name="twitter:description"]', 'content', route.description);
    setRobots(Boolean(route.noindex));
    let faq = document.getElementById('faq-jsonld');
    if (route.id === 'help') {
      if (!faq) {
        faq = document.createElement('script');
        faq.id = 'faq-jsonld';
        faq.type = 'application/ld+json';
        document.head.appendChild(faq);
      }
      faq.textContent = JSON.stringify(faqJsonLd());
    } else if (faq) {
      faq.remove();
    }
    return () => {
      if (route.id === 'help') document.getElementById('faq-jsonld')?.remove();
      setRobots(false);
    };
  }, [route]);
}
