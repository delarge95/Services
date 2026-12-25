/**
 * ShowcaseStrip.tsx — «Trabajo» del portafolio en la portada (ciclo 31; ampliado el 2026-12-23).
 * Muestra solo piezas PROPIAS, con su procedencia a la vista. Los datos viven en src/data/services/portfolio.ts
 * (`WORKS`, con validador y test): añadir una pieza = añadir un dato. Cada tarjeta abre su ficha (diálogo) o su rama
 * del cotizador ya configurada, con el evento `cx-open-quote`.
 */
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { WORKS, tx } from '../../data/services/portfolio';
import type { WorkItem } from '../../data/services/portfolio';
import { useBackClose } from './stepNav';
import './portfolio.css';

const ModelViewer = lazy(() => import('./ModelViewer'));   // three.js solo llega al abrir una ficha con modelo

type Lang = 'es' | 'en';
const SHOWN = 3;

function WorkDialog({ w, lang, onClose }: { w: WorkItem; lang: Lang; onClose: () => void }) {
  const en = lang === 'en';
  const ref = useRef<HTMLDialogElement>(null);
  const [k, setK] = useState(0);
  useBackClose(true, () => ref.current?.close());   // Atrás cierra la ficha
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => { d?.close(); }; }, []);
  const d = w.detail!;
  const img = d.images[k];
  return (
    <dialog ref={ref} className={`pf-dialog${d.model ? ' model' : ''}`} aria-labelledby="pf-d-h" onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <div className="pf-d-in">
        <button type="button" className="pf-close" aria-label={en ? 'Close' : 'Cerrar'} onClick={() => ref.current?.close()}>×</button>
        <div className="pf-d-media">
          {d.model ? <Suspense fallback={<div className="mv-stage"><img src={w.img} alt={tx(w.alt, lang)} /></div>}><ModelViewer id={d.model} alt={tx(w.alt, lang)} lang={lang} /></Suspense>
            : <img src={(en && img.srcEn) || img.src} alt={tx(img.alt, lang)} />}
          {d.images.length > 1 && <div className="pf-thumbs">
            {d.images.map((im, n) => <button key={im.src} type="button" aria-pressed={n === k} aria-label={tx(im.alt, lang)} onClick={() => setK(n)}><img src={im.src} alt="" loading="lazy" /></button>)}
          </div>}
        </div>
        <div className="pf-d-text">
          <p className="pf-kicker">{tx(w.tag, lang)}</p>
          <h2 id="pf-d-h">{tx(w.title, lang)}</h2>
          {d.body.map((b) => <p key={b[0]}>{tx(b, lang)}</p>)}
          <p className="pf-stack">{d.stack.join(' · ')}</p>
          <p className="pf-note">{tx(d.note ?? w.origin, lang)}</p>
          <button type="button" className="pf-btn pri" onClick={() => { ref.current?.close(); if (d.quote) window.dispatchEvent(new CustomEvent('cx-open-quote', { detail: { kind: 'wizard', answers: {}, ...d.quote } })); else document.querySelector('#cx-goals')?.scrollIntoView({ behavior: 'smooth' }); }}>{en ? 'Quote something like this' : 'Cotizar algo parecido'}</button>
        </div>
      </div>
    </dialog>
  );
}

export function ShowcaseStrip({ lang = 'es' }: { lang?: Lang }) {
  const en = lang === 'en';
  const [openId, setOpenId] = useState<string | null>(null);
  const [all, setAll] = useState(false);   // 2026-12-24: tres piezas a la vista; el resto sigue en el HTML, tras «Ver todo»
  const last = useRef<HTMLButtonElement | null>(null);
  const go = (w: WorkItem, el: HTMLButtonElement) => {
    if (w.action.kind === 'case') { last.current = el; setOpenId(w.id); return; }
    const { rootChoice, subChoice, answers = {} } = w.action;
    window.dispatchEvent(new CustomEvent('cx-open-quote', { detail: { kind: 'wizard', rootChoice, subChoice, answers } }));
  };
  const opened = WORKS.find((w) => w.id === openId);
  return (
    <section data-snap className="cx-show pf-work pf-wide" aria-labelledby="cx-show-h">
      <div className="pf-head">
        <h2 id="cx-show-h">{en ? 'More work' : 'Más trabajo'}</h2>
        <p>{en ? 'All of it is my own. Open a piece, or try it live.' : 'Todo es propio. Abre una pieza o pruébala en vivo.'}</p>
      </div>
      <div className={`pf-grid${all ? ' all' : ''}`} id="pf-grid">
        {WORKS.map((w, n) => (
          <button key={w.id} type="button" hidden={!all && n >= SHOWN} className={`cx-show-card pf-card ${w.span}`} onClick={(e) => go(w, e.currentTarget)}>
            <span className="pf-media"><img src={(en && w.imgEn) || w.img} alt={tx(w.alt, lang)} loading="lazy" decoding="async" /></span>
            <span className="pf-body">
              <span className="pf-tag">{tx(w.tag, lang)}</span>
              <span className="pf-title">{tx(w.title, lang)}</span>
              <span className="pf-desc">{tx(w.desc, lang)}</span>
              <span className="pf-foot"><span className="pf-origin">{tx(w.origin, lang)}</span><span className="pf-go">{tx(w.cta, lang)} →</span></span>
            </span>
          </button>
        ))}
      </div>
      <div className="pf-all">
        <button type="button" className="pf-btn" aria-expanded={all} aria-controls="pf-grid" onClick={() => setAll((v) => !v)}>
          {all ? (en ? 'Show less' : 'Ver menos') : (en ? 'See all' : 'Ver todo')}
        </button>
      </div>
      {opened && <WorkDialog w={opened} lang={lang} onClose={() => { setOpenId(null); last.current?.focus({ preventScroll: true }); }} />}
    </section>
  );
}
