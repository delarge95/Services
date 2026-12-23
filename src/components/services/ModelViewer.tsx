/**
 * ModelViewer.tsx — Visor de un modelo del portafolio dentro de su ficha (2026-12-23).
 * La portada se ve al instante y el 3D la sustituye al llegar; si falla, la portada se queda. Los controles dependen
 * de lo que trae el archivo: colores (audífonos), separar y aislar piezas (si vienen separadas) y vistas técnicas.
 */
import { useEffect, useRef, useState } from 'react';
import { MODELOS, MODEL_SLOTS, modelUrl } from '../../data/services/modelSlots';
import type { SlotId } from '../../data/services/modelSlots';
import { tx } from '../../data/services/portfolio';
import type { Stage, StageView } from './modelStage';

const VIEWS: { id: StageView; es: string; en: string }[] = [{ id: 'real', es: 'Real', en: 'Real' }, { id: 'arcilla', es: 'Arcilla', en: 'Clay' }, { id: 'malla', es: 'Malla', en: 'Wireframe' }];

export default function ModelViewer({ id, alt, lang }: { id: SlotId; alt: string; lang: 'es' | 'en' }) {
  const en = lang === 'en'; const info = MODELOS[id]!; const slot = MODEL_SLOTS[id]; const url = modelUrl(info);
  const host = useRef<HTMLDivElement>(null); const stage = useRef<Stage | null>(null);
  const [state, setState] = useState<'carga' | 'listo' | 'error'>('carga'); const [pct, setPct] = useState(0);
  const [color, setColor] = useState(0); const [view, setView] = useState<StageView>('real'); const [ex, setEx] = useState(0); const [part, setPart] = useState<number | null>(null);

  useEffect(() => {
    let dead = false;
    import('./modelStage').then((m) => (dead ? null : m.mountStage(host.current!, { url: url.file, angle: slot.angle, still: matchMedia('(prefers-reduced-motion: reduce)').matches, onProgress: (p) => { if (!dead) setPct(p); } })))
      .then((s) => { if (!s) return; if (dead) { s.dispose(); return; } stage.current = s; setState('listo'); })
      .catch(() => { if (!dead) setState('error'); });
    return () => { dead = true; stage.current?.dispose(); stage.current = null; };
  }, [url.file, slot]);

  const s = () => stage.current;
  const onKey = (e: React.KeyboardEvent) => {
    const k: Record<string, () => void> = { ArrowLeft: () => s()?.rotate(-0.2, 0), ArrowRight: () => s()?.rotate(0.2, 0), ArrowUp: () => s()?.rotate(0, 0.15), ArrowDown: () => s()?.rotate(0, -0.15), '+': () => s()?.zoom(0.85), '-': () => s()?.zoom(1.18) };
    if (k[e.key]) { e.preventDefault(); k[e.key](); }
  };
  const pickPart = (i: number | null) => { const v = i === part ? null : i; setPart(v); s()?.focusPart(v); if (v !== null && ex === 0) { setEx(0.6); s()?.setExplode(0.6); } };
  const reset = () => { setColor(0); setView('real'); setEx(0); setPart(null); s()?.reset(); s()?.setColor(null); };

  return (
    <div className="mv" data-state={state}>
      <div className="mv-stage">
        <img src={url.poster} alt={state === 'listo' ? '' : alt} />
        <div ref={host} className="mv-canvas" role="group" tabIndex={state === 'listo' ? 0 : -1} onKeyDown={onKey}
          aria-label={en ? `${alt}. Drag or use the arrow keys to rotate, plus and minus to zoom.` : `${alt}. Arrastra o usa las flechas para girar; más y menos para acercar.`} />
        {state === 'carga' && <span className="mv-load" role="progressbar" aria-label={en ? 'Loading 3D' : 'Cargando 3D'} aria-valuenow={Math.round(pct * 100)}><i style={{ transform: `scaleX(${pct})` }} /></span>}
        {state === 'listo' && <div className="mv-zoom">
          <button type="button" aria-label={en ? 'Zoom in' : 'Acercar'} onClick={() => s()?.zoom(0.82)}>+</button>
          <button type="button" aria-label={en ? 'Zoom out' : 'Alejar'} onClick={() => s()?.zoom(1.22)}>−</button>
          <button type="button" aria-label={en ? 'Reset view' : 'Restablecer vista'} onClick={reset}><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 8a5 5 0 1 0 1.6-3.7M3 2.4V5h2.6" /></svg></button>
        </div>}
      </div>
      {state === 'error' && <p className="mv-msg" role="status">{en ? 'The 3D could not be opened here. This is a still image of the model.' : 'El 3D no se pudo abrir aquí. Esta es una imagen del modelo.'}</p>}
      {state !== 'error' && <div className="mv-ctl" inert={state !== 'listo'}>
        {slot.colors.length > 0 && <div className="mv-row" role="group" aria-label="Color">
          <span className="mv-name">{tx(slot.colors[color].name, lang)}</span>
          <div className="mv-sw">{slot.colors.map((c, i) => <button key={c.name[1]} type="button" aria-pressed={i === color} aria-label={tx(c.name, lang)} onClick={() => { setColor(i); s()?.setColor(c.hex); if (view !== 'real') { setView('real'); s()?.setView('real'); } }}><i style={c.hex ? { background: c.hex } : undefined} data-orig={c.hex ? undefined : ''} /></button>)}</div>
        </div>}
        {info.parts.length > 0 && <label className="mv-row"><span className="mv-name">{en ? 'Take apart' : 'Separar'}</span>
          <input type="range" min={0} max={1} step={0.01} value={ex} aria-valuetext={`${Math.round(ex * 100)} %`} onChange={(e) => { const v = Number(e.target.value); setEx(v); s()?.setExplode(v); }} /></label>}
        <div className="mv-row" role="group" aria-label={en ? 'View' : 'Vista'}><span className="mv-name">{en ? 'View' : 'Vista'}</span>
          <div className="mv-seg">{VIEWS.map((v) => <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => { setView(v.id); s()?.setView(v.id); }}>{v[lang]}</button>)}</div></div>
        {info.parts.length > 0 && <div className="mv-parts" role="group" aria-label={en ? 'Parts' : 'Piezas'}>{info.parts.map((p, i) => <button key={i} type="button" aria-pressed={part === i} onClick={() => pickPart(i)}>{tx(p, lang)}</button>)}</div>}
      </div>}
    </div>
  );
}
