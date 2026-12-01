// Strukturirani podatki strani Pomoč za gradnjo in odjemalsko navigacijo.
import { faqGroups, plainText } from './faq.js';

export function faqJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: 'sl',
    mainEntity: faqGroups.flatMap((group) =>
      group.items.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: { '@type': 'Answer', text: plainText(item.a) },
      }))
    ),
  };
}
