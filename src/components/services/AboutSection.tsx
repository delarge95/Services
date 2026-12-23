/** AboutSection.tsx — «Sobre mí» de la portada. Textos en data/services/portfolio.ts (`ABOUT`, del perfil revisado). */
import { ABOUT, tx } from '../../data/services/portfolio';
import './portfolio.css';

export function AboutSection({ lang = 'es' }: { lang?: 'es' | 'en' }) {
  return (
    <section id="cx-about" className="pf-about pf-wide" aria-labelledby="pf-about-h">
      <div>
        <h2 id="pf-about-h">{tx(ABOUT.heading, lang)}</h2>
        <p className="pf-lead">{tx(ABOUT.lead, lang)}</p>
        <p>{tx(ABOUT.body, lang)}</p>
      </div>
      <div className="pf-about-side">
        <dl className="pf-time">{ABOUT.timeline.map((t) => <div key={t.when[0]}><dt>{tx(t.when, lang)}</dt><dd>{tx(t.what, lang)}</dd></div>)}</dl>
        <dl className="pf-time">{ABOUT.groups.map((g) => <div key={g.title[0]}><dt>{tx(g.title, lang)}</dt><dd>{g.items.join(' · ')}</dd></div>)}</dl>
      </div>
    </section>
  );
}
