// Naslovni del notranjih strani: oznaka, naslov, uvod in neobvezna dejanja.
export function PageHero({ eyebrow, title, lead, children }) {
  return (
    <section className="pagehero">
      <div className="pagehero__inner">
        <p className="eyebrow" data-reveal>
          {eyebrow}
        </p>
        <h1 className="pagehero__title" data-reveal>
          {title}
        </h1>
        <p className="pagehero__lead" data-reveal>
          {lead}
        </p>
        {children && (
          <div className="pagehero__actions" data-reveal>
            {children}
          </div>
        )}
      </div>
    </section>
  );
}

// Glava sekcije z oznako, naslovom in uvodnim odstavkom.
export function SectionHead({ eyebrow, title, lead, id }) {
  return (
    <div className="sec__head">
      {eyebrow && (
        <p className="eyebrow" data-reveal>
          {eyebrow}
        </p>
      )}
      <h2 className="sec__title" id={id} data-reveal>
        {title}
      </h2>
      {lead && (
        <p className="sec__lead" data-reveal>
          {lead}
        </p>
      )}
    </div>
  );
}
