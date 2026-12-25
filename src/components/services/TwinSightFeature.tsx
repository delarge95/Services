/**
 * TwinSightFeature.tsx — Proyecto principal del portafolio (2026-12-23).
 * Clips del vídeo oficial, cifras con fuente (data/services/portfolio.ts) y la app incrustada A PEDIDO: el <iframe>
 * solo se crea al pulsar «Probarlo aquí» (en móvil se abre aparte: la app necesita la pantalla entera).
 */
import { useEffect, useRef, useState } from 'react';
import { TWINSIGHT, TWINSIGHT_LINKS, tx } from '../../data/services/portfolio';
import { nextTabIndex } from '../../data/services/caseStudies';
import './portfolio.css';

type Lang = 'es' | 'en';

export function TwinSightFeature({ lang = 'es' }: { lang?: Lang }) {
  const en = lang === 'en';
  const [i, setI] = useState(0);
  const [live, setLive] = useState(false);      // app incrustada
  const [near, setNear] = useState(false);      // descarga el clip solo al acercarse
  const [paused, setPaused] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const visible = useRef(false);
  const view = TWINSIGHT.views[i];
  const clip = TWINSIGHT.clip(view.id);

  useEffect(() => { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPaused(true); }, []);
  useEffect(() => {
    const el = box.current; if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) setNear(true);
      visible.current = e.intersectionRatio > 0.35;
      const v = vid.current; if (!v) return;
      if (visible.current && v.dataset.paused !== '1') v.play().catch(() => {}); else v.pause();
    }, { rootMargin: '300px 0px', threshold: [0, 0.4] });
    io.observe(el); return () => io.disconnect();
  }, []);
  useEffect(() => {
    const v = vid.current; if (!v) return;
    if (paused) v.pause(); else if (visible.current) v.play().catch(() => {});
  }, [paused, i, near, live]);

  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const n = nextTabIndex(e.key, i, TWINSIGHT.views.length); if (n === null) return;
    e.preventDefault(); setI(n); (e.currentTarget.children[n] as HTMLElement).focus();
  };
  const ext = en ? ' (opens in a new tab)' : ' (se abre en una pestaña nueva)';
  const SHOWN = [TWINSIGHT.facts[0], TWINSIGHT.facts[2]];
  const facts = (list: typeof SHOWN) => list.map((f) => <div key={f.label[0]}><dt>{tx(f.label, lang)}</dt><dd>{tx(f.value, lang)}</dd></div>);

  return (
    <section id="cx-twinsight" data-snap className="pf-ts pf-wide" aria-labelledby="pf-ts-h">
      <div className="pf-ts-copy">
        <p className="pf-kicker">{tx(TWINSIGHT.kicker, lang)}</p>
        <h2 id="pf-ts-h">{TWINSIGHT.title}</h2>
        <p className="pf-lead">{tx(TWINSIGHT.lead, lang)}</p>
        <div className="pf-ctas">
          <a className="pf-btn pri" href={en ? `${TWINSIGHT_LINKS.landing}en/` : TWINSIGHT_LINKS.landing} target="_blank" rel="noopener">{en ? 'Open TwinSight' : 'Abrir TwinSight'} <span aria-hidden="true">↗</span><span className="pf-sr">{ext}</span></a>
          <button type="button" className="pf-btn pf-try" aria-pressed={live} onClick={() => setLive((v) => !v)}>{live ? (en ? 'Back to the clips' : 'Volver a los clips') : (en ? 'Try it here' : 'Probarlo aquí')}</button>
        </div>
      </div>
      <div className="pf-ts-stage" ref={box}>
        <div className="pf-frame" id="pf-ts-panel" role={live ? undefined : 'tabpanel'} aria-labelledby={live ? undefined : `pf-tab-${view.id}`}>
          {live
            ? <iframe src={TWINSIGHT_LINKS.app} title={en ? 'TwinSight X500, interactive app' : 'TwinSight X500, aplicación interactiva'} allow="fullscreen; gamepad" />
            : <>
                <video key={view.id} ref={vid} data-paused={paused ? '1' : '0'} src={near ? clip.video : undefined} poster={near ? clip.poster : undefined} muted loop playsInline preload="metadata" aria-label={tx(view.caption, lang)} />
                <button type="button" className="pf-pause" onClick={() => setPaused((p) => !p)} aria-label={paused ? (en ? 'Play clip' : 'Reproducir clip') : (en ? 'Pause clip' : 'Pausar clip')}>
                  <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">{paused ? <path d="M4 2.5v11l9-5.5z" /> : <path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z" />}</svg>
                </button>
              </>}
        </div>
        {!live && <>
          <div role="tablist" aria-label={en ? 'What TwinSight does' : 'Qué hace TwinSight'} className="pf-tabs" onKeyDown={onKey}>
            {TWINSIGHT.views.map((v, k) => (
              <button key={v.id} id={`pf-tab-${v.id}`} type="button" role="tab" aria-selected={k === i} aria-controls="pf-ts-panel" tabIndex={k === i ? 0 : -1} onClick={() => setI(k)}>{tx(v.tab, lang)}</button>
            ))}
          </div>
          <p className="pf-caption">{tx(view.caption, lang)}</p>
        </>}
      </div>
      {/* 2026-12-24: a la vista, dos cifras (triángulos y usabilidad); las demás, el papel y el código, plegados */}
      <dl className="pf-facts">{facts(SHOWN)}</dl>
      <details className="pf-more">
        <summary>{en ? 'More about the project' : 'Más sobre el proyecto'}</summary>
        <dl className="pf-facts">{facts(TWINSIGHT.facts.filter((f) => !SHOWN.includes(f)))}</dl>
        <p className="pf-role">{tx(TWINSIGHT.role, lang)}</p>
        <a className="pf-link" href={TWINSIGHT_LINKS.code} target="_blank" rel="noopener">{en ? 'Code on GitHub' : 'Código en GitHub'}<span className="pf-sr">{ext}</span></a>
      </details>
    </section>
  );
}
