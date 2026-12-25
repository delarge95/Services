/**
 * GuidedWizard.tsx — Cotizador guiado por árbol de decisión.
 * Nivel 1: ¿Qué quieres lograr? → Nivel 2: tipo de experiencia → Nivel 3: detalles.
 * Preview 3D interactiva que cambia con los sliders + i18n ES/EN (ciclo 2.1).
 */

import { useState, useMemo, useEffect, useId, useRef, lazy, Suspense, Component } from 'react';
import type { CSSProperties, Dispatch, SetStateAction, ReactNode } from 'react';
import { ROOT_OPTIONS, WEB3D_LEVEL2, WEB3D_BRANCHES, sliderDefault } from '../../data/services/decisionTree';
import type { TreeQuestion, TreeBranch, TreeOption } from '../../data/services/decisionTree';
import { planFromTreeAnswers } from '../../data/services/treeToQuote';
import { SERVICE_ROOTS, buildServiceBranch } from '../../data/services/serviceBranches';
import { Diagram, MediaVisual } from './OptionVisuals';
import { ShowcaseStrip } from './ShowcaseStrip';
import { TwinSightFeature } from './TwinSightFeature';
import { AboutSection } from './AboutSection';
import { pushStep } from './stepNav';
import { GoalPlates } from './GoalPlates';
import { IntroHero } from './hero/IntroHero';
import { TrustFooter } from './TrustFooter';
import { CASE_STUDIES, caseBadge } from '../../data/services/caseStudies';
import type { WizardQuotePlan } from '../../data/services/treeToQuote';
import { EN, TREE_EN, VARS_EN, CATALOG_EN } from '../../data/services/i18n';
import { SERVICE_ROOTS_EN, TREE_SHARED_EN } from '../../data/services/i18nMore';
import type { Lang } from '../../data/services/i18n';
import { BRAND } from '../../data/services/branding';
import { unitLabel } from '../../lib/services/unitLabel';
// ciclo 13: polyLabel se importa para la caption del detail (el contador de
// tris ya no flota como overlay sobre el canvas — vive en "Boceto — … · ≈ 4k tris")
import { VARIANT_SLOTS, SLOT_DEFAULT_COLORS, polyLabel } from './previewConstants';
import LazyModelPreview from './LazyModelPreview';
import type { PreviewMode, VariantSlotsState } from './previewConstants';
import { TreeIcon, ChatIcon, MailIcon, GearIcon, InfoIcon, ExternalIcon, SparkIcon } from './icons';

/* DESPACHO-17 WP4 (P1-7 / P1-14): las piezas con three.js de los niveles 2-3 (escenas, caso TwinSight, demos en vivo) ya
   no viajan en el bundle inicial: se descargan en su propio chunk al montarse. `IntroHero` (portada) se importa de forma
   estática para que titular y botones salgan en el HTML del servidor; su motor three.js y el GLB se descargan a pedido
   dentro del propio IntroHero (`loadEngineDeps`). */
const ShowcaseScene = lazy(() => import('./ShowcaseScene').then((m) => ({ default: m.ShowcaseScene })));
const CaseStudyView = lazy(() => import('./CaseStudyView').then((m) => ({ default: m.CaseStudyView })));
const LiveDemoView = lazy(() => import('./LiveDemoView').then((m) => ({ default: m.LiveDemoView })));
/** Ids con demo en vivo (insignia del nivel 2). Espejo de las claves de `LIVE_DEMOS` (LiveDemoView.tsx): importar esa
 *  constante arrastraría al bundle inicial la escena three.js; `GuidedWizard.test.ts` verifica que no se desincronicen. */
export const LIVE_DEMO_IDS: readonly string[] = ['RTA-03', 'WEB-07', 'VFX-04'];
const lazyBox = (h: number) => <div style={{ minHeight: h }} aria-hidden="true" />;
/** Si un chunk diferido no llega (red intermitente) se omite esa pieza en vez de tumbar todo el cotizador. */
class ChunkGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}
function Lazy({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  return <ChunkGuard><Suspense fallback={fallback}>{children}</Suspense></ChunkGuard>;
}

type Answers = Record<string, string | number | boolean>;

/** Espejo EN de una rama (tipado laxo: ids dinámicos, fallback a ES). */
type BranchEn = {
  title?: string; subtitle?: string;
  questions?: Record<string, {
    question?: string; help?: string; unit?: string;
    options?: Record<string, { label: string; desc?: string }>;
    advanced?: Record<string, { label?: string; help?: string; options?: Record<string, string> }>;
  }>;
};
const branchEn = (id: string): BranchEn | undefined => {
  // ciclo 30: ramas generadas del catálogo ('svc:ID') → espejo EN desde VARS_EN / SERVICE_ROOTS_EN
  if (id.startsWith('svc:')) {
    const sid = id.slice(4);
    const label = Object.values(SERVICE_ROOTS_EN).map((r) => r.options[sid]).find(Boolean)?.label;
    const vars = VARS_EN[sid] ?? {};
    return {
      title: label ?? CATALOG_EN[sid]?.name,
      subtitle: CATALOG_EN[sid]?.desc,
      questions: Object.fromEntries(Object.entries(vars).map(([vid, v]) => [vid, {
        question: v.question, help: v.help, unit: v.unit,
        options: v.opciones ? Object.fromEntries(Object.entries(v.opciones).map(([k, l]) => [k, { label: l }])) : undefined,
      }])),
    };
  }
  const b = (TREE_EN.branches as Record<string, BranchEn | undefined>)[id];
  // ciclo 30: completar con el inglés compartido por id de pregunta (preguntas/opciones/avanzadas nuevas)
  const qs: NonNullable<BranchEn['questions']> = { ...(b?.questions ?? {}) };
  for (const [qid, sh] of Object.entries(TREE_SHARED_EN)) {
    const cur = qs[qid] ?? {};
    qs[qid] = {
      ...sh, ...Object.fromEntries(Object.entries(cur).filter(([, v]) => v !== undefined)),
      options: { ...(sh.options ?? {}), ...(cur.options ?? {}) },
      advanced: { ...(sh.advanced ?? {}), ...(cur.advanced ?? {}) },
    };
  }
  return { ...(b ?? {}), questions: qs };
};

export function GuidedWizard({ onComplete, onProgress, lang = 'es', homeSignal = 0, priceSlot = null }: { onComplete?: (plan: WizardQuotePlan, answers?: Record<string, string | number | boolean>) => void; onProgress?: (plan: WizardQuotePlan) => void; lang?: Lang; homeSignal?: number; priceSlot?: ReactNode }) {
  // ciclo 25: el wizard se DESMONTA al abrir la cotización final; al volver con Atrás se
  // remonta y su listener de popstate aún no existía → caía al paso 1 sin respuestas.
  // Se hidrata el estado inicial desde history.state (fuente de verdad de la navegación).
  const initHist = typeof window !== 'undefined' ? window.history.state : null;
  const initOk = !!initHist && initHist.cx === 'cotizador' && (initHist.level === 2 || initHist.level === 3);
  const [level, setLevel] = useState(initOk ? initHist.level : 1);
  const [rootChoice, setRootChoice] = useState<string>(initOk ? initHist.rootChoice ?? 'web-3d' : '');
  const [subChoice, setSubChoice] = useState<string>(initOk && initHist.level === 3 ? initHist.subChoice ?? '' : '');
  const [answers, setAnswers] = useState<Answers>(initOk && initHist.level === 3 ? initHist.answers ?? {} : {});
  const [showAdvanced, setShowAdvanced] = useState(false);
  /** Rama a la que pertenecen las respuestas: «← Atrás» y volver a la misma rama las conserva; al cambiar de rama se vacían. */
  const answersOf = useRef(initOk && initHist.level === 3 ? `${initHist.rootChoice ?? 'web-3d'}/${initHist.subChoice ?? ''}` : '');
  const enter = (sub: string) => { const k = `${rootChoice}/${sub}`; if (answersOf.current !== k) setAnswers({}); answersOf.current = k; setSubChoice(sub); setLevel(3); };
  const en = lang === 'en';
  const W = EN.wizard;

  // ── Historial del navegador (ciclo 6): el botón atrás del navegador navega
  // entre pasos del wizard en vez de salir de /cotizador. Solo en cliente. ──

  // push/replace history al cambiar de paso (y actualiza answers en el nivel 3).
  useEffect(() => {
    if (level === 1) return;
    const state = level === 2
      ? { cx: 'cotizador', level: 2, rootChoice } // ciclo 25: recordar la raíz (antes volvía siempre a web-3d)
      : { cx: 'cotizador', level: 3, rootChoice, subChoice, answers };
    const cur = window.history.state;
    if (cur && cur.cx === 'cotizador' && cur.level === state.level && !cur.config) {
      window.history.replaceState(cur.cxLayer ? { ...state, cxLayer: 1 } : state, '');
    } else {
      pushStep(state);
    }
  }, [level, rootChoice, subChoice, answers]);
  /** Ciclo 17 — visor del precio: plan en vivo en cada cambio de respuesta
   *  (el padre lo deriva a COP/USD con el mismo motor que el panel final). */
  useEffect(() => {
    if (level !== 3) return;
    onProgress?.(planFromTreeAnswers(rootChoice, subChoice, answers));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, rootChoice, subChoice, answers]);

  // Escucha popstate: restaura el paso correspondiente (nivel 1 = base).
  useEffect(() => {
    const onPop = () => {
      const st = window.history.state;
      if (st && st.cx === 'cotizador') {
        if (st.level === 2) {
          setLevel(2); setRootChoice(st.rootChoice ?? 'web-3d'); setSubChoice('');
        } else if (st.level === 3) {
          setLevel(3); setRootChoice(st.rootChoice ?? 'web-3d'); setSubChoice(st.subChoice ?? ''); setAnswers(st.answers ?? {}); answersOf.current = `${st.rootChoice ?? 'web-3d'}/${st.subChoice ?? ''}`;
        } else if (st.config !== undefined) {
          // config lo maneja el padre
        } else {
          setLevel(1); setRootChoice(''); setSubChoice('');
        }
      } else {
        setLevel(1); setRootChoice(''); setSubChoice('');
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // ciclo 39: los iconos del nivel 2 se dibujan UNA vez; después el hover los redibuja sin repetir al salir
  useEffect(() => {
    const t = setTimeout(() => document.querySelectorAll('.cx-plategrid').forEach((g) => g.classList.add('cx-drawn')), 1900);
    return () => clearTimeout(t);
  }, [level, rootChoice]);

  // ciclo 27: el botón Atrás global (barra superior) conoce el nivel y delega aquí
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('cx-wizard-level', { detail: { level } }));
  }, [level]);
  // 2026-12-24: identificador del paso, para llevar la vista a su inicio y el foco a su título (stepNav.ts)
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('cx-wizard-step', { detail: { level, rootChoice, subChoice } }));
  }, [level, rootChoice, subChoice]);
  useEffect(() => {
    const onBack = () => goBackRef.current();
    window.addEventListener('cx-wizard-back', onBack);
    return () => {
      window.removeEventListener('cx-wizard-back', onBack);
      window.dispatchEvent(new CustomEvent('cx-wizard-level', { detail: { level: 1 } }));
    };
  }, []);

  // ciclo 26: "Abrir en el cotizador" desde el asistente (wizard montado)
  useEffect(() => {
    const onOpen = (e: Event) => {
      const t = (e as CustomEvent).detail as { kind: string; rootChoice?: string; subChoice?: string; answers?: Answers };
      if (t?.kind !== 'wizard' || !t.rootChoice) return;
      setRootChoice(t.rootChoice); setSubChoice(t.subChoice ?? ''); setAnswers(t.answers ?? {}); answersOf.current = `${t.rootChoice}/${t.subChoice ?? ''}`;
      setLevel(t.subChoice ? 3 : 2);
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('cx-open-quote', onOpen);
    return () => window.removeEventListener('cx-open-quote', onOpen);
  }, []);

  // #1: home → reset total del wizard (aunque esté montado en nivel 3)
  useEffect(() => {
    if (homeSignal > 0) {
      setLevel(1); setRootChoice(''); setSubChoice(''); setAnswers({}); setShowAdvanced(false); answersOf.current = '';
    }
  }, [homeSignal]);

  /** Ciclo 25: Atrás de la página. Usa el historial solo si la entrada anterior es del
   *  cotizador; si no (p.ej. se entró directo), retrocede un paso internamente. */
  const goBack = () => {
    const st = typeof window !== 'undefined' ? window.history.state : null;
    if (st && st.cx === 'cotizador' && (st.level === 2 || st.level === 3) && window.history.length > 1) {
      window.history.back();
      return;
    }
    if (level === 3) { setLevel(2); setSubChoice(''); }
    else { setLevel(1); setRootChoice(''); setSubChoice(''); }
  };

  const goBackRef = useRef(goBack); goBackRef.current = goBack;

  const branch: TreeBranch | null = useMemo(() => {
    if (rootChoice === 'web-3d' && subChoice) return WEB3D_BRANCHES[subChoice] ?? null;
    if (SERVICE_ROOTS[rootChoice] && subChoice) return buildServiceBranch(subChoice);
    return null;
  }, [rootChoice, subChoice]);

  const set = (id: string, val: string | number | boolean) =>
    setAnswers(p => ({ ...p, [id]: val }));

  /** Texto ES/EN de una opción del árbol (raíz, nivel 2 o pregunta de rama). */
  const optText = (scope: '__root' | '__level2' | { branchId: string; qId: string }, o: TreeOption): { label: string; desc?: string } => {
    if (!en) return { label: o.label, desc: o.desc };
    if (typeof scope === 'string') {
      const table = scope === '__root'
        ? (TREE_EN.root as Record<string, { label: string; desc?: string }>)
        : (TREE_EN.level2 as Record<string, { label: string; desc?: string }>);
      const t = table[o.id];
      return { label: t?.label ?? o.label, desc: t?.desc ?? o.desc };
    }
    const t = branchEn(scope.branchId)?.questions?.[scope.qId]?.options?.[o.id];
    return { label: t?.label ?? o.label, desc: t?.desc ?? o.desc };
  };

  return (
    <div style={{ maxWidth: 680, margin: '0 auto', padding: '0 20px 80px' }}>
      {/* ═══ NIVEL 1: ¿Qué quieres lograr? ═══ */}
      {level === 1 && (
        <div style={{ paddingTop: 0, textAlign: 'center' }}>
          {/* ciclo 32: pantalla de inicio que se convierte en el hero ("de lo complejo a lo esencial") */}
          {rootChoice !== 'no-se' && <IntroHero lang={en ? 'en' : 'es'} />}
          {/* ciclo 42: la sección ocupa la pantalla completa (como el hero y el trabajo real) y es un punto de ajuste */}
          {rootChoice !== 'no-se' && <section id="cx-goals" data-step data-snap data-snap-ahead="0.4" className="cx-goals-sec">
          <i className="cx-thread" aria-hidden="true" />
          {/* 2026-12-24: la píldora se retiró (su texto pasó al desplegable de abajo); el hueco se conserva porque el dron aterriza sobre él */}
          <span className="cx-eyebrow cx-eyebrow-gap" data-fly aria-hidden="true" />
          {/* ciclo 38: el título sale de la explosión del dron en LINEART y se rellena al asentarse (o con el cursor) */}
          <h2 className="cx-goals-title lt-on" data-fly data-step-title tabIndex={-1} style={{
            fontSize: 'clamp(2.2rem, 5vw, 3.5rem)', fontWeight: 700,
            letterSpacing: '-0.03em', color: 'var(--cx-text)', textAlign: 'center',
            margin: '0 0 16px', lineHeight: 1.1,
          }}>{en ? <><span className="lt">What do you want to </span><span className="cx-ember lt">achieve</span><span className="lt">?</span></> : <><span className="lt">¿Qué quieres </span><span className="cx-ember lt">lograr</span><span className="lt">?</span></>}</h2>
          <p data-fly style={{ fontSize: 17, color: 'var(--cx-muted)', textAlign: 'center', margin: '0 0 40px' }}>
            {en ? W.l1Sub : 'Elige una opción y te guiamos paso a paso.'}
          </p>
          {/* ciclo 37: láminas técnicas (esencial → complejo) en vez de cajas con icono */}
          <GoalPlates lang={en ? 'en' : 'es'} options={ROOT_OPTIONS.filter(o => o.id !== 'no-se').map(o => ({ id: o.id, ...optText('__root', o) }))}
            onPick={(id) => { setRootChoice(id); setLevel(2); }} />
          <div style={{ textAlign: 'center', marginTop: 32 }}>
            <button onClick={() => setRootChoice('no-se')} className="cx-softbtn"
              style={{ fontFamily: 'inherit', fontWeight: 500, fontSize: 15, color: 'var(--cx-muted)', background: 'none', border: 'none', cursor: 'pointer', padding: '8px 20px', minHeight: 44 }}>
              {en ? W.notSure : 'No estoy seguro — ayúdame a decidir →'}
            </button>
            {/* 2026-12-24: antes píldora y enlace sueltos sobre las opciones */}
            <details className="cx-goals-more">
              <summary>{en ? 'More information' : 'Más información'}</summary>
              <p>{en ? '3D · Web · AI — quote in 1 minute' : '3D · Web · IA — cotiza en 1 minuto'}</p>
              {/* ciclo 11: prototipo en vivo — la demo real del trabajo (Twinsight X500) */}
              <a href={en ? `${BRAND.prototypeUrl}en/` : BRAND.prototypeUrl} target="_blank" rel="noopener noreferrer" className="cx-prototype-link cx-protolink">
                {en ? W.prototypeLink : 'Mira un prototipo en vivo: TwinSight X500'}
                <ExternalIcon size={13} />
              </a>
            </details>
          </div>
          </section>}
          {/* ciclo 31 (auditoría de marketing): trabajo real visible desde la portada */}
          {/* 2026-12-23: portada = portafolio. TwinSight es el proyecto principal; después, el resto del trabajo y quién soy */}
          {rootChoice !== 'no-se' && <><TwinSightFeature lang={en ? 'en' : 'es'} /><ShowcaseStrip lang={en ? 'en' : 'es'} /><AboutSection lang={en ? 'en' : 'es'} /></>}
        </div>
      )}

      {/* NO ESTOY SEGURO */}
      {level === 1 && rootChoice === 'no-se' && (
        <div data-step className="cx-step" style={{ textAlign: 'center' }}>
          <h2 data-step-title tabIndex={-1} className="cx-lt-title" style={{ fontSize: 'clamp(1.8rem,3vw,2.4rem)', fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--cx-text)', margin: '0 0 8px' }}>{en ? W.ideaTitle : 'Cuéntame tu idea'}</h2>
          <p style={{ fontSize: 16, color: 'var(--cx-muted)', margin: '0 0 48px' }}>{en ? W.ideaSub : 'No necesitas saber cómo se llama — describe lo que imaginas.'}</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 14, maxWidth: 760, margin: '0 auto' }}>
            {/* ciclo 25: el asistente con precios reales también como camino para indecisos */}
            <button type="button" className="cx-option" onClick={() => window.dispatchEvent(new CustomEvent('cx-open-chat', { detail: { prompt: '¿Qué servicios hay?' } }))}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '28px 24px', background: 'var(--cx-card)', backdropFilter: 'blur(12px)', border: '1px solid var(--cx-accent-border)', borderRadius: 20, font: 'inherit', textAlign: 'center', cursor: 'pointer' }}>
              <span className="cx-option-icon" style={{ color: 'var(--cx-accent)', display: 'flex' }}><SparkIcon size={24} /></span>
              <strong style={{ fontSize: 17, fontWeight: 700, color: 'var(--cx-text)' }}>{en ? 'Ask the assistant' : 'Pregúntale al asistente'}</strong>
              <span style={{ fontSize: 13, color: 'var(--cx-muted)' }}>{en ? 'Instant answers with real prices' : 'Respuestas al instante con precios reales'}</span>
            </button>
            <a href={`https://wa.me/${BRAND.whatsappNumber}`} target='_blank' rel='noopener noreferrer' style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '28px 24px', background: 'var(--cx-card)', backdropFilter: 'blur(12px)', border: '1px solid var(--cx-border)', borderRadius: 20, textDecoration: 'none', font: 'inherit', textAlign: 'center' }}>
              <span style={{ color: 'var(--cx-accent)', display: 'flex' }}><ChatIcon size={30} /></span>
              <strong style={{ fontSize: 17, fontWeight: 700, color: 'var(--cx-text)' }}>{en ? W.whatsapp : 'WhatsApp'}</strong>
              <span style={{ fontSize: 13, color: 'var(--cx-muted)' }}>{en ? W.ideaWa : 'Describe tu idea y te respondo'}</span>
            </a>
            <a href={`mailto:${BRAND.contactEmail}?subject=${encodeURIComponent(en ? 'Project idea' : 'Idea de proyecto')}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '28px 24px', background: 'var(--cx-card)', backdropFilter: 'blur(12px)', border: '1px solid var(--cx-border)', borderRadius: 20, textDecoration: 'none', font: 'inherit', textAlign: 'center' }}>
              <span style={{ color: 'var(--cx-accent)', display: 'flex' }}><MailIcon size={30} /></span>
              <strong style={{ fontSize: 17, fontWeight: 700, color: 'var(--cx-text)' }}>{en ? W.email : 'Correo'}</strong>
              <span style={{ fontSize: 13, color: 'var(--cx-muted)' }}>{en ? W.ideaMail : 'Adjunta archivos si los tienes'}</span>
            </a>
          </div>
          <button onClick={() => setRootChoice('')} className="cx-back" style={{ marginTop: 32, fontFamily: 'inherit', fontWeight: 600, fontSize: 14, color: 'var(--cx-accent)', background: 'none', border: 'none', cursor: 'pointer' }}>{en ? W.back : '← Volver'}</button>
        </div>
      )}

      {/* DESPACHO-17 WP4 (P0-3): quién hay detrás, al final de la portada */}
      {level === 1 && <div className="pf-wide"><TrustFooter lang={lang} profile={rootChoice === 'no-se'} /></div>}

      {/* RAMAS PRÓXIMAMENTE (video / imágenes / IA): contacto directo, sin dead-end */}
      {/* ═══ NIVEL 2 (ciclo 24): ramas generadas del catálogo — video, imágenes, IA, otros ═══ */}
      {level === 2 && SERVICE_ROOTS[rootChoice] && (
        <div data-step data-snap data-snap-offset="9999" className="cx-step">
          <button onClick={goBack} className="cx-back"
            style={{ fontFamily: 'inherit', fontWeight: 500, fontSize: 14, color: 'var(--cx-accent)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, marginBottom: 20 }}>
            {en ? W.back : '← Atrás'}
          </button>
          <p className="cx-stepno">{en ? 'Step 1 of 3 · Service' : 'Paso 1 de 3 · Servicio'}</p>
          <h2 data-step-title tabIndex={-1} className="cx-lt-title" style={{ fontSize: 'clamp(1.8rem, 4vw, 2.5rem)', fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--cx-text)', margin: '0 0 12px' }}>
            {en ? SERVICE_ROOTS_EN[rootChoice]?.title ?? SERVICE_ROOTS[rootChoice].title : SERVICE_ROOTS[rootChoice].title}
          </h2>
          <p style={{ fontSize: 16, color: 'var(--cx-muted)', margin: '0 0 48px' }}>{en ? SERVICE_ROOTS_EN[rootChoice]?.subtitle ?? SERVICE_ROOTS[rootChoice].subtitle : SERVICE_ROOTS[rootChoice].subtitle}</p>
          <div className="cx-plategrid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 24 }}>
            {SERVICE_ROOTS[rootChoice].options.map((o, i) => (
              <button key={o.id}
                onClick={() => enter(o.id)}
                className={`cx-option ds-anim ds-anim-${(i % 3) + 1}`}
                style={{
                  display: 'flex', flexDirection: 'column', gap: 6, padding: '22px 20px',
                  background: 'var(--cx-card)', backdropFilter: 'blur(12px)',
                  border: '1px solid var(--cx-border)', borderRadius: 20,
                  cursor: 'pointer', font: 'inherit', textAlign: 'left',
                }}>
                <span className="cx-option-icon" style={{ color: 'var(--cx-accent)', display: 'flex', marginBottom: 8 }}>
                  <TreeIcon name={o.icon ?? ''} size={22} /><span className="cx-ico-over" aria-hidden="true"><TreeIcon name={o.icon ?? ''} size={22} /></span>
                </span>
                <strong style={{ fontSize: 18, fontWeight: 700, color: 'var(--cx-text)', letterSpacing: '-0.01em' }}>{en ? SERVICE_ROOTS_EN[rootChoice]?.options[o.id]?.label ?? o.label : o.label}</strong>
                {CASE_STUDIES[o.id] && <span className="cx-case-badge">{caseBadge(CASE_STUDIES[o.id], en ? 'en' : 'es')}</span>}
                {!CASE_STUDIES[o.id] && LIVE_DEMO_IDS.includes(o.id) &&<span className="cx-case-badge">{en ? 'Live demo inside' : 'Con demo en vivo'}</span>}
                <span style={{ fontSize: 15, color: 'var(--cx-muted)', lineHeight: 1.5 }}>{en ? SERVICE_ROOTS_EN[rootChoice]?.options[o.id]?.desc ?? o.desc : o.desc}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {level === 2 && rootChoice !== 'web-3d' && !SERVICE_ROOTS[rootChoice] && (
        <div data-step className="cx-step" style={{ textAlign: 'center' }}>
          <h2 data-step-title tabIndex={-1} className="cx-lt-title" style={{ fontSize: 'clamp(1.8rem,3vw,2.4rem)', fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--cx-text)', margin: '0 0 8px' }}>{en ? W.comingTitle : 'Te cotizo esto personalmente'}</h2>
          <p style={{ fontSize: 15, color: 'var(--cx-muted)', margin: '0 auto 40px', maxWidth: 440, lineHeight: 1.5 }}>
            {en ? W.comingSub : 'El cotizador guiado cubre webs con 3D. Para video, imágenes o IA escríbeme directamente y te respondo con una propuesta en menos de 24 h.'}
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 14, maxWidth: 520, margin: '0 auto' }}>
            <a href={`https://wa.me/${BRAND.whatsappNumber}`} target='_blank' rel='noopener noreferrer' style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '28px 24px', background: 'var(--cx-card)', backdropFilter: 'blur(12px)', border: '1px solid var(--cx-border)', borderRadius: 20, textDecoration: 'none', font: 'inherit', textAlign: 'center' }}>
              <span style={{ color: 'var(--cx-accent)', display: 'flex' }}><ChatIcon size={30} /></span>
              <strong style={{ fontSize: 17, fontWeight: 700, color: 'var(--cx-text)' }}>{en ? W.whatsapp : 'WhatsApp'}</strong>
              <span style={{ fontSize: 13, color: 'var(--cx-muted)' }}>{en ? W.comingWa : 'Cuéntame tu proyecto'}</span>
            </a>
            <a href={`mailto:${BRAND.contactEmail}?subject=${encodeURIComponent(en ? 'Project quote' : 'Cotización de proyecto')}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '28px 24px', background: 'var(--cx-card)', backdropFilter: 'blur(12px)', border: '1px solid var(--cx-border)', borderRadius: 20, textDecoration: 'none', font: 'inherit', textAlign: 'center' }}>
              <span style={{ color: 'var(--cx-accent)', display: 'flex' }}><MailIcon size={30} /></span>
              <strong style={{ fontSize: 17, fontWeight: 700, color: 'var(--cx-text)' }}>{en ? W.email : 'Correo'}</strong>
              <span style={{ fontSize: 13, color: 'var(--cx-muted)' }}>{en ? W.comingMail : 'Con referencias si tienes'}</span>
            </a>
          </div>
          <button onClick={() => setLevel(1)} className="cx-back" style={{ marginTop: 32, fontFamily: 'inherit', fontWeight: 600, fontSize: 14, color: 'var(--cx-accent)', background: 'none', border: 'none', cursor: 'pointer' }}>{en ? W.back : '← Volver'}</button>
        </div>
      )}

      {/* ═══ NIVEL 2 (web-3d): ¿Qué tipo de experiencia? ═══ */}
      {level === 2 && rootChoice === 'web-3d' && (
        <div data-step className="cx-step">
          <button onClick={goBack} className="cx-back"
            style={{ fontFamily: 'inherit', fontWeight: 600, fontSize: 14, color: 'var(--cx-accent)', background: 'none', border: 'none', cursor: 'pointer', marginBottom: 20 }}>{en ? W.back : '← Atrás'}</button>
          <p className="cx-stepno">{en ? 'Step 1 of 3 · Service' : 'Paso 1 de 3 · Servicio'}</p>
          <h2 data-step-title tabIndex={-1} className="cx-lt-title" style={{ fontSize: 'clamp(1.8rem, 4vw, 2.5rem)', fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--cx-text)', margin: '0 0 12px' }}>
            {en ? W.l2Title : '¿Qué tipo de web con 3D?'}
          </h2>
          <p style={{ fontSize: 16, color: 'var(--cx-muted)', margin: '0 0 48px' }}>{en ? W.l2Sub : 'No necesitas saber términos técnicos — describe lo que imaginas.'}</p>
          <div className="cx-plategrid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 24 }}>
            {WEB3D_LEVEL2.map((o, i) => {
              const t = optText('__level2', o);
              return (
                <button key={o.id}
                  onClick={() => enter(o.id)} // ciclo 25: sin arrastrar respuestas de otra rama
                  className={`cx-option ds-anim ds-anim-${(i % 3) + 1}`}
                  style={{
                    display: 'flex', flexDirection: 'column', gap: 6, padding: '22px 20px',
                    background: 'var(--cx-card)', backdropFilter: 'blur(12px)',
                    border: '1px solid var(--cx-border)', borderRadius: 20,
                    cursor: 'pointer', font: 'inherit', textAlign: 'left',
                  }}>
                  <span className="cx-option-icon" style={{ color: 'var(--cx-accent)', display: 'flex', marginBottom: 8 }}>
                    <TreeIcon name={o.icon ?? ''} size={22} /><span className="cx-ico-over" aria-hidden="true"><TreeIcon name={o.icon ?? ''} size={22} /></span>
                  </span>
                  <strong style={{ fontSize: 18, fontWeight: 700, color: 'var(--cx-text)', letterSpacing: '-0.01em' }}>{t.label}</strong>
                  <span style={{ fontSize: 15, color: 'var(--cx-muted)', lineHeight: 1.5 }}>{t.desc}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ═══ NIVEL 3: Preguntas específicas de la rama ═══ */}
      {level === 3 && branch && (
        <div data-step className="cx-step">
          <button onClick={goBack} className="cx-back"
            style={{ fontFamily: 'inherit', fontWeight: 600, fontSize: 14, color: 'var(--cx-accent)', background: 'none', border: 'none', cursor: 'pointer', marginBottom: 20 }}>{en ? W.back : '← Atrás'}</button>
          <p className="cx-stepno">{en ? 'Step 2 of 3 · Your answers' : 'Paso 2 de 3 · Tus respuestas'}</p>
          <h2 data-step-title tabIndex={-1} className="cx-lt-title" style={{ fontSize: 'clamp(1.6rem, 3vw, 2.2rem)', fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--cx-text)', margin: '0 0 12px' }}>
            {en ? branchEn(branch.id)?.title ?? branch.title : branch.title}
          </h2>
          <p style={{ fontSize: 16, color: 'var(--cx-muted)', margin: '0 0 56px' }}>
            {en ? branchEn(branch.id)?.subtitle ?? branch.subtitle : branch.subtitle}
          </p>

          {/* ciclo 27: caso real interactivo (TwinSight X500) para los servicios que lo tienen */}
          {branch.id.startsWith('svc:') && CASE_STUDIES[subChoice] && <Lazy fallback={lazyBox(320)}><CaseStudyView cs={CASE_STUDIES[subChoice]} lang={lang} /></Lazy>}
          {/* ciclo 32: demo en vivo donde ningún caso real encaja (modelo animado, catálogo 3D) */}
          {branch.id.startsWith('svc:') && !CASE_STUDIES[subChoice] && LIVE_DEMO_IDS.includes(subChoice) && <Lazy fallback={lazyBox(320)}><LiveDemoView id={subChoice} lang={en ? 'en' : 'es'} /></Lazy>}
          <div className="cx-qblock" data-snap data-snap-offset="70" style={{ display: 'flex', flexDirection: 'column' }}>
            {branch.questions.filter(q => (!q.advanced || showAdvanced) && (!q.showWhen || q.showWhen(answers))).map((q) => (
              <QuestionCard key={q.id} q={q} answers={answers} onAnswer={set} lang={lang} branchId={branch.id} />
            ))}

            {/* Opciones avanzadas */}
            {branch.questions.some(q => q.advanced) && !showAdvanced && (
              <button onClick={() => setShowAdvanced(true)}
                style={{
                  alignSelf: 'center', display: 'inline-flex', alignItems: 'center', gap: 8,
                  padding: '10px 24px', borderRadius: 999,
                  fontFamily: 'inherit', fontWeight: 600, fontSize: 14, color: 'var(--cx-accent)',
                  background: 'none', border: '1px solid var(--cx-accent-border)', cursor: 'pointer',
                }}>
                <GearIcon size={16} /> {en ? W.opcionesTecnicas : 'Opciones técnicas'}
              </button>
            )}
            {/* ciclo 38: visor del precio en vivo — 2026-12-24: ya no tapa opciones (margen derecho en pantallas anchas, bajo la barra en las demás) */}
            {priceSlot && <div className="cx-priceslot">{priceSlot}</div>}
          </div>

          {/* Ver precio → mapea respuestas a servicios y cotiza */}
          <button
            onClick={() => {
              const plan = planFromTreeAnswers(rootChoice, subChoice, answers);
              if (typeof window !== 'undefined') {
                pushStep({ cx: 'cotizador', config: plan.picks[0]?.serviceId, draft: { rootChoice, subChoice, answers }, plan });
              }
              onComplete?.(plan, answers);
            }}
            className="cx-go"
            style={{
              marginTop: 56, width: '100%', padding: '16px', borderRadius: 999,
              background: 'var(--cx-accent)', color: 'var(--cx-on-accent)', border: 'none',
              fontFamily: 'inherit', fontWeight: 700, fontSize: 16, letterSpacing: '-0.01em', cursor: 'pointer',
              transition: 'background 0.2s',
            }}
            onMouseEnter={e => e.currentTarget.style.background = 'var(--cx-accent-hover)'}
            onMouseLeave={e => e.currentTarget.style.background = 'var(--cx-accent)'}
          >
            {en ? W.verPrecio : 'Ver precio estimado →'}
          </button>
          <p style={{ fontSize: 14, color: 'var(--cx-faint)', textAlign: 'center', margin: '16px 0 0', lineHeight: 1.5 }}>
            {en ? W.hint : 'Si algo quedó sin responder usamos un valor recomendado — después lo ajustas.'}
          </p>
        </div>
      )}

      <style>{`
        .cx-tip:hover .cx-tip-box, .cx-tip:focus .cx-tip-box { opacity: 1 !important; visibility: visible !important; }
        /* ciclo 12 — área táctil del "?" invisible (16px visual -> 36px de hit
           area) sin romper el minimalismo; aplica en todos los viewports. */
        .cx-tip::before { content: ''; position: absolute; inset: -10px; border-radius: 50%; }
        /* ciclo 12 — móvil: pills de slots del configurador y opciones técnicas
           alcanzan 36px de alto táctil (antes ~27px). */
        @media (max-width: 768px) {
          button[data-slot-id] { min-height: 44px; }
          .cx-adv-btn { min-height: 44px; }
        }
      `}</style>
    </div>
  );
}

// ═══ Editor inline (ciclo 8, #4): todas las configuraciones del wizard en
// UNA sola card compacta, con las respuestas conservadas y previews 3D. ═══
export function WizardEditInline({ rootChoice, subChoice, initialAnswers, lang = 'es', onApply, onClose }: {
  rootChoice: string; subChoice: string;
  initialAnswers: Record<string, string | number | boolean>;
  lang?: Lang;
  onApply?: (answers: Record<string, string | number | boolean>) => void;
  onClose?: () => void;
}) {
  const [answers, setAnswers] = useState<Answers>(initialAnswers);
  const branch: TreeBranch | null = WEB3D_BRANCHES[subChoice] ?? null;
  const en = lang === 'en';
  const set = (id: string, val: string | number | boolean) => setAnswers(p => ({ ...p, [id]: val }));

  return (
    <div style={{
      background: 'var(--cx-card)', backdropFilter: 'blur(12px)',
      border: '1px solid var(--cx-accent-border)', borderRadius: 20, padding: 24,
      display: 'flex', flexDirection: 'column', gap: 20,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ fontSize: 15, color: 'var(--cx-text)' }}>
          {en ? 'Edit your configurations' : 'Edita tus configuraciones'}
        </strong>
        <button onClick={() => onClose?.()}
          style={{ fontFamily: 'inherit', fontWeight: 600, fontSize: 14, color: 'var(--cx-muted)', background: 'none', border: 'none', cursor: 'pointer', minHeight: 44, minWidth: 44 }}>
          {en ? 'Close ✕' : 'Cerrar ✕'}
        </button>
      </div>
      {branch ? branch.questions.filter(q => !q.showWhen || q.showWhen(answers)).map(q => (
        <QuestionCard key={q.id} q={q} answers={answers} onAnswer={set} lang={lang} branchId={branch.id} compact />
      )) : (
        <span style={{ fontSize: 13, color: 'var(--cx-muted)' }}>{en ? 'No questions for this branch.' : 'Sin preguntas para esta rama.'}</span>
      )}
      <button
        onClick={() => onApply?.(answers)}
        style={{
          padding: '13px', borderRadius: 999, background: 'var(--cx-accent)', color: 'var(--cx-on-accent)', border: 'none',
          fontFamily: 'inherit', fontWeight: 700, fontSize: 15, cursor: 'pointer',
        }}
        onMouseEnter={e => e.currentTarget.style.background = 'var(--cx-accent-hover)'}
        onMouseLeave={e => e.currentTarget.style.background = 'var(--cx-accent)'}
      >
        {en ? 'Apply and update price →' : 'Aplicar y actualizar precio →'}
      </button>
    </div>
  );
}

// ═══ InfoTip (#9): botón "?" con letrero al hover — aclara que lo que se ve
// en los previews son EJEMPLOS ilustrativos y explica la sección. ═══
function InfoTip({ text }: { text: string }) {
  return (
    <span className="cx-tip" tabIndex={0} role="note" aria-label={text}
      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', position: 'relative',
        width: 24, height: 24, borderRadius: '50%', flexShrink: 0,
        border: '1px solid var(--cx-border-strong)', color: 'var(--cx-muted)',
        fontSize: 14, fontWeight: 700, cursor: 'help', userSelect: 'none' }}>
      ?
      <span className="cx-tip-box" role="tooltip" style={{
        position: 'absolute', bottom: 'calc(100% + 8px)', right: -8, width: 'min(280px, 80vw)', zIndex: 30,
        background: 'var(--cx-card-solid)', color: 'var(--cx-text)', border: '1px solid var(--cx-border-strong)',
        borderRadius: 10, padding: '12px 14px', fontSize: 14, fontWeight: 500, lineHeight: 1.5,
        boxShadow: 'var(--cx-shadow-hover)', opacity: 0, visibility: 'hidden', transition: 'opacity .2s',
        pointerEvents: 'none', textAlign: 'left',
      }}>{text}</span>
    </span>
  );
}

/** Texto del "?" para una pregunta (ejemplos + descripción de la sección). */
function tipFor(q: TreeQuestion, en: boolean): string {
  const ex = en ? 'What you see are illustrative examples with a sample model.' : 'Lo que se ve son ejemplos ilustrativos con un modelo de muestra.';
  const byPreview: Record<string, string> = {
    'detail-level': en
      ? 'Shows how detail grows on a sample model as the level rises. Drag the model to spin it.'
      : 'Muestra cómo crece el detalle de un modelo de muestra al subir el nivel. Arrastra el modelo para girarlo.',
    assembly: en
      ? 'Real drone (HolyBro X500): each unit of the slider adds exactly one part. After 3 s idle it alternates assembled/exploded.'
      : 'Dron real (HolyBro X500): cada unidad del slider añade exactamente una pieza. Tras 3 s sin mover el slider alterna armado/explosionado.',
    'piece-count': en
      ? 'Real drone (HolyBro X500): each unit of the slider adds exactly one part. After 3 s idle it alternates assembled/exploded.'
      : 'Dron real (HolyBro X500): cada unidad del slider añade exactamente una pieza. Tras 3 s sin mover el slider alterna armado/explosionado.',
    story: en
      ? 'The animations are examples of the moments your page will play on scroll. Click a moment to view it.'
      : 'Las animaciones son ejemplos de los momentos que tu página reproducirá al hacer scroll. Haz clic en un momento para verlo.',
    'variant-swirl': en
      ? 'The options are examples of the real capabilities your configurator will offer.'
      : 'Las opciones son ejemplos de las capacidades reales que ofrecerá tu configurador.',
    'surface-morph': en
      ? 'The morph illustrates the surface complexity being quoted (sample part).'
      : 'El morph ilustra la complejidad de superficie que se está cotizando (pieza de muestra).',
    finish: en
      ? 'Real model (HolyBro X500) with the selected finish.'
      : 'Modelo real (HolyBro X500) con el acabado elegido.',
  };
  const extra = (q.slider?.preview && byPreview[q.slider.preview]) || (q.preview === 'finish' ? byPreview.finish : '') || ex;
  return extra;
}

// ═══ Question Card — renderiza según tipo ═══
function QuestionCard({ q, answers, onAnswer, lang, branchId, compact = false }: {
  q: TreeQuestion; answers: Answers; onAnswer: (id: string, val: string | number | boolean) => void; lang: Lang; branchId: string; compact?: boolean;
}) {
  const titleId = useId();
  const [hoverOpt, setHoverOpt] = useState<string | null>(null); // ciclo 26: preview de la opción señalada
  const current = answers[q.id];
  const en = lang === 'en';
  const qEn = en ? branchEn(branchId)?.questions?.[q.id] : undefined;

  return (
    <div className={compact ? undefined : 'cx-qcard'} style={compact ? {
      padding: 0,
    } : {
      background: 'var(--cx-card)', backdropFilter: 'blur(12px)',
      border: '1px solid var(--cx-border)', borderRadius: 20, padding: 24,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 12 }}>
        <div id={titleId} style={{ fontSize: 18, lineHeight: 1.35, fontWeight: 600, color: 'var(--cx-text)', flex: 1 }}>{qEn?.question ?? q.question}</div>
        <InfoTip text={tipFor(q, en) + ((qEn?.help ?? q.help) ? ` ${qEn?.help ?? q.help}` : '')} />
      </div>
      {(qEn?.help ?? q.help) && <div style={{ fontSize: 15, color: 'var(--cx-muted)', marginBottom: 20, lineHeight: 1.5 }}>{qEn?.help ?? q.help}</div>}

      {/* Ciclo 10: el preview usa un asset temporal — nota profesional aclaratoria */}
      {q.demoAsset && (
        <div style={{
          display: 'flex', alignItems: 'flex-start', gap: 7, marginBottom: 14,
          fontSize: 14, color: 'var(--cx-muted)', lineHeight: 1.5,
        }}>
          <span style={{ display: 'inline-flex', flexShrink: 0, marginTop: 1 }}>
            <InfoIcon size={14} />
          </span>
          <span>
            {en ? EN.wizard.demoAsset : 'Vista con un asset de demostración en desarrollo — en la versión final se representa tu producto con sus propios modelos.'}
          </span>
        </div>
      )}

      {/* Preview de tarjetas: acabados con el modelo real (HolyBro X500) */}
      {q.type === 'cards' && q.preview === 'finish' && (
        <div style={{ marginBottom: 14 }}>
          <LazyModelPreview mode="finish" finish={(typeof current === 'string' && ['simple', 'variado', 'detallado'].includes(current) ? current : 'variado') as 'simple' | 'variado' | 'detallado'} lang={lang} height={290} />
        </div>
      )}

      {/* CARDS */}
      {/* ciclo 26: vista 3D en vivo de la opción señalada/elegida */}
      {q.type === 'cards' && q.choicePreview && <Lazy fallback={lazyBox(current === 'juego' ? 470 : 300)}><ShowcaseScene kind={q.choicePreview === 'interaction' ? 'interaction' : 'app-type'} selected={typeof current === 'string' ? current : undefined} hovered={hoverOpt} lang={lang} height={current === 'juego' ? 470 : undefined} /></Lazy>}
      {/* ciclo 26: asset producido de la opción elegida (cuando exista) */}
      {q.type === 'cards' && (() => { const o = q.options?.find(x => x.id === current && x.visual); return o?.visual ? <MediaVisual v={o.visual} /> : null; })()}
      {q.type === 'cards' && q.options && (
        <div className="cx-choicegrid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16 }}>
          {q.options.map(o => {
            const t = en
              ? { label: qEn?.options?.[o.id]?.label ?? o.label, desc: qEn?.options?.[o.id]?.desc ?? o.desc }
              : { label: o.label, desc: o.desc };
            // ciclo 25: selección múltiple (ids separados por coma); las exclusivas limpian el resto
            const picked = q.multi ? String(current ?? '').split(',').filter(Boolean) : [];
            const isOn = q.multi ? picked.includes(o.id) : current === o.id;
            const toggle = () => {
              if (!q.multi) { onAnswer(q.id, o.id); return; }
              const exclusives = new Set((q.options ?? []).filter(x => x.exclusive).map(x => x.id));
              let next = isOn ? picked.filter(x => x !== o.id) : [...picked, o.id];
              if (!isOn && o.exclusive) next = [o.id];
              else if (!isOn) next = next.filter(x => !exclusives.has(x));
              onAnswer(q.id, next.join(','));
            };
            return (
              <button key={o.id} onClick={toggle} aria-pressed={isOn} className="cx-choice"
                onMouseEnter={() => setHoverOpt(o.id)} onMouseLeave={() => setHoverOpt(null)} onFocus={() => setHoverOpt(o.id)} onBlur={() => setHoverOpt(null)}
                style={{
                  padding: '16px 18px', borderRadius: 16, font: 'inherit', cursor: 'pointer', textAlign: 'left', position: 'relative',
                  border: isOn ? '2px solid var(--cx-accent)' : '1px solid var(--cx-border)',
                  background: isOn ? 'var(--cx-accent-soft)' : 'var(--cx-card-solid)',
                  color: 'var(--cx-text)',
                  transition: 'border-color 0.2s, background 0.2s',
                }}>
                {q.multi && <span className="cx-check" data-on={isOn} aria-hidden="true">{isOn ? '✓' : ''}</span>}
                <div style={{ fontSize: 16, fontWeight: 600, paddingRight: q.multi ? 26 : 0 }}>{t.label}</div>
                {t.desc && <div style={{ fontSize: 15, color: 'var(--cx-muted)', marginTop: 6, lineHeight: 1.5 }}>{t.desc}</div>}
              </button>
            );
          })}
        </div>
      )}

      {/* SLIDER */}
      {q.type === 'slider' && q.slider && (
        <SliderWithPreview
          branchId={branchId}
          questionId={q.id}
          label={q.question}
          config={q.slider}
          value={typeof current === 'number' ? current : sliderDefault(q)}
          onChange={(n) => onAnswer(q.id, n)}
          lang={lang}
        />
      )}

      {/* ciclo 26: diagrama animado que reacciona a la respuesta */}
      {q.diagram && <Diagram kind={q.diagram.kind} max={q.diagram.max} answers={answers} lang={lang}
        value={current ?? (q.type === 'slider' ? sliderDefault(q) : q.options?.[0]?.id)} />}

      {/* SELECT */}
      {q.type === 'select' && q.options && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {q.options.map(o => {
            const label = en ? qEn?.options?.[o.id]?.label ?? o.label : o.label;
            return (
              <button key={o.id} onClick={() => onAnswer(q.id, o.id)}
                style={{
                  padding: '10px 20px', minHeight: 44, borderRadius: 999, fontFamily: 'inherit', fontWeight: 500, fontSize: 14, cursor: 'pointer',
                  border: current === o.id ? '2px solid var(--cx-accent)' : '1px solid var(--cx-border-strong)',
                  background: current === o.id ? 'var(--cx-accent-soft)' : 'var(--cx-card-solid)', color: 'var(--cx-text)',
                }}>{label}</button>
            );
          })}
        </div>
      )}

      {/* TOGGLE (avanzado) */}
      {q.type === 'toggle' && (
        <div
          role="switch" className="cx-switch" aria-labelledby={titleId}
          aria-checked={Boolean(current)}
          tabIndex={0}
          onClick={() => onAnswer(q.id, !current)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onAnswer(q.id, !current); } }}
          style={{
            width: 48, height: 28, borderRadius: 14, cursor: 'pointer', position: 'relative',
            background: current ? 'var(--cx-accent)' : 'var(--cx-soft)', transition: 'background 0.25s',
          }}>
          <div style={{
            position: 'absolute', top: 2, left: current ? 22 : 2, width: 24, height: 24,
            borderRadius: '50%', background: 'var(--cx-card-solid)', boxShadow: 'var(--cx-shadow-knob)',
            transition: 'left 0.25s cubic-bezier(0.3,0.9,0.4,1)',
          }} />
        </div>
      )}
      {/* ciclo 25: solo se muestra si hay detalles técnicos que de verdad mueven el precio */}
      {(q.advancedOptions || []).length > 0 && <details style={{ marginTop: 16 }}>
        <summary style={{ cursor: 'pointer', fontSize: 14, color: 'var(--cx-muted)', listStyle: 'none', userSelect: 'none', display: 'flex', alignItems: 'center', minHeight: 44 }}>
          {en ? EN.wizard.detalles : '+ Detalles técnicos (opcional)'}
        </summary>
        <div style={{ marginTop: 8, paddingTop: 16, borderTop: '1px dashed var(--cx-soft)', display: 'flex', flexDirection: 'column', gap: 24 }}>
          {(q.advancedOptions || []).map((adv) => {
            const aEn = en ? qEn?.advanced?.[adv.id] : undefined;
            return (
              <div key={adv.id}>
                <div style={{ fontSize: 15, fontWeight: 500, color: 'var(--cx-muted)', marginBottom: 4 }}>{aEn?.label ?? adv.label}</div>
                {(aEn?.help ?? adv.help) && <div style={{ fontSize: 14, color: 'var(--cx-faint)', marginBottom: 8 }}>{aEn?.help ?? adv.help}</div>}
                {adv.type === 'select' && adv.options && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {adv.options.map((o) => (
                      <button key={o.id} onClick={() => onAnswer(adv.id, o.id)} className="cx-adv-btn" style={{ padding: '10px 14px', minHeight: 44, borderRadius: 8, fontSize: 14, fontFamily: 'inherit', cursor: 'pointer', border: answers[adv.id] === o.id ? '1.5px solid var(--cx-accent)' : '1px solid var(--cx-border)', background: answers[adv.id] === o.id ? 'var(--cx-accent-soft)' : 'var(--cx-tile)', color: answers[adv.id] === o.id ? 'var(--cx-accent)' : 'var(--cx-muted)' }}>{aEn?.options?.[o.id] ?? o.label}</button>
                    ))}
                  </div>
                )}
                {adv.type === 'slider' && (() => {
                  const av = answers[adv.id];
                  const shownAdv = typeof av === 'number' ? av : adv.defaultFrom?.(answers) ?? adv.defaultValue ?? adv.min ?? 1;
                  return (<>
                    <div style={{ font: '600 14px var(--cx-mono, monospace)', color: 'var(--cx-accent)' }}>{shownAdv}{adv.unit ? ` ${unitLabel(Number(shownAdv), adv.unit)}` : ''}</div>
                    <input type='range' min={adv.min || 1} max={adv.max || 5} step={adv.step || 1}
                      value={typeof av === 'number' ? av : adv.defaultFrom?.(answers) ?? adv.defaultValue ?? adv.min ?? 1}
                      onChange={e => onAnswer(adv.id, Number(e.target.value))}
                      aria-label={aEn?.label ?? adv.label}
                      style={{ width: '100%', height: 44, margin: 0, accentColor: 'var(--cx-accent)' }} />
                  </>);
                })()}
              </div>
            );
          })}
        </div>
      </details>}
    </div>
  );
}

// ═══ Slider con Preview 3D procedural ═══
function SliderWithPreview({ branchId, questionId, label, config, value, onChange, lang }: {
  branchId: string; questionId: string; label?: string; config: NonNullable<TreeQuestion['slider']>;
  value: number; onChange: (n: number) => void; lang: Lang;
}) {
  const en = lang === 'en';
  const qEn = en ? branchEn(branchId)?.questions?.[questionId] : undefined;

  // ciclo 5: estado de SLOTS ADITIVOS del configurador (sin ejes fijos).
  // Los slots desbloqueados nacen activos; apagar uno quita su efecto en vivo.
  // Las 3 luces son excluyentes: nace activa solo la primera (luz de estudio).
  const [slots, setSlots] = useState<VariantSlotsState>({
    on: VARIANT_SLOTS.map((_, i) => defaultSlotOn(i)),
    colors: { ...SLOT_DEFAULT_COLORS },
  });
  const preview = config.preview;
  const continuous = config.continuous === true;
  const shown = continuous ? Math.round(value * 10) / 10 : value;
  const pct = ((shown - config.min) / (config.max - config.min)) * 100;
  const unit = qEn?.unit ?? config.unit;

  // 1.1: snapping magnético a los puntos discretos al soltar
  const snapOnRelease = () => {
    if (!continuous) return;
    const snapped = Math.round(value);
    if (Math.abs(value - snapped) <= 0.25) onChange(snapped);
  };

  const applyValue = (clientX: number, el: HTMLDivElement) => {
    const r = el.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    const raw = config.min + p * (config.max - config.min);
    const step = continuous ? 0.1 : config.step;
    onChange(Math.round(raw / step) * step);
  };

  // (ciclo 5: la selección por ejes color/material/accesorio fue sustituida por
  // los slots aditivos — estado `slots` al inicio del componente)

  let mode: PreviewMode | undefined;
  let caption = '';
  if (preview === 'detail-level') {
    mode = 'detail';
    const caps = en ? EN.wizard.detailCaptions : ['Boceto — solo geometría', 'Base — formas simples', 'Web — listo para producción', 'Alto — detalles finos', 'Máximo — nivel fotorrealista'];
    // ciclo 13: el contador de tris se integra a la caption (antes era un
    // overlay flotante arriba a la derecha que confundía fuera de contexto)
    caption = `${caps[Math.round(Math.min(5, Math.max(1, value))) - 1]} · ${polyLabel(shown)}`;
  } else if (preview === 'piece-count') {
    mode = 'pieces';
    caption = en ? `${value} ${value === 1 ? EN.wizard.pieceSingular : EN.wizard.piecePlural}` : `${value} ${value === 1 ? 'pieza en el ensamblaje' : 'piezas en el ensamblaje'}`;
  } else if (preview === 'story') {
    mode = 'story';
    caption = en
      ? `Your page will play ${value} animated moment${value === 1 ? '' : 's'} — they play in sequence`
      : `Tu página reproducirá ${value} momento${value === 1 ? '' : 's'} animado${value === 1 ? '' : 's'} — se reproducen en secuencia`;
  } else if (preview === 'variant-swirl') {
    mode = 'variants';
  } else if (preview === 'assembly') {
    mode = 'assembly';
    caption = en
      ? 'Real model (HolyBro X500): each unit of the slider adds exactly one part'
      : 'Modelo real (HolyBro X500): cada unidad del slider añade exactamente una pieza';
  } else if (preview === 'shader-dial') {
    mode = 'shader-dial';
    const caps = en
      ? ['Photoreal (PBR)', 'Product — clean studio', 'Semi-real grading', 'Toon / stylized', 'Hologram — full effect']
      : ['Fotorrealista (PBR)', 'Producto — estudio limpio', 'Semirrealista', 'Toon / estilizado', 'Holograma — efecto completo'];
    caption = caps[Math.round(Math.min(5, Math.max(1, value))) - 1];
  } else if (preview === 'surface-morph') {
    mode = 'surface';
    const caps = en
      ? ['Hard prismatic', 'Softening edges', 'Curved surfaces', 'Complex freeform', 'Sculpted — quoted via discovery']
      : ['Prismática dura', 'Bordes suavizándose', 'Curvas complejas', 'Freeform compleja', 'Esculpidas — se acota en discovery'];
    caption = caps[Math.round(Math.min(5, Math.max(1, value))) - 1];
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Preview WebGL procedural — reacciona al slider, se puede arrastrar */}
      {mode && (
        <div>
          {/* ciclo 11: previews a 290px de alto (antes 240) — sin corte vertical */}
          <LazyModelPreview mode={mode} detail={shown} pieces={value} story={value} surface={value}
            variantSlots={mode === 'variants' ? slots : undefined} estilo={value} lang={lang}
            height={290} />
          {mode !== 'variants' && (
            <div style={{ textAlign: 'center', fontSize: 14, color: 'var(--cx-muted)', marginTop: 8, lineHeight: 1.5 }}>{caption}</div>
          )}
        </div>
      )}

      {/* ciclo 5: configurador por SLOTS ADITIVOS — cada slot una función única,
          desbloqueados por el slider, ON/OFF con click, efecto en tiempo real */}
      {mode === 'variants' && <VariantSlotsPanel value={value} lang={lang} slots={slots} setSlots={setSlots} />}

      {/* Valor actual — ciclo 10: en assembly el máximo se etiqueta "50+"
          (a 50 el modelo completo es visible, incluida tornillería) */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <strong style={{ fontSize: 24, fontWeight: 700, color: 'var(--cx-accent)', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>
          {shown}{config.preview === 'assembly' && value >= config.max ? '+' : ''}
          <span style={{ fontSize: 14, color: 'var(--cx-muted)', fontWeight: 400, marginLeft: 6 }}>{unitLabel(shown, unit)}</span>
        </strong>
      </div>
      {/* 2026-12-24: la marca suelta de nivel («L») se retiró; el nivel se muestra en la pantalla de precio */}

      {/* Track — con puntos de snapping visibles en los sliders continuos */}
      {/* hit-area generosa (±14px): con la pista de 6px el arrastre empezaba
          fuera, el navegador iniciaba SELECCIÓN DE TEXTO (cursor de
          bloqueo) y el slider no respondía — userSelect none + preventDefault */}
      <div
        className="cx-wz-slider" /* 2026-11-16: zona táctil de 44 px (antes 34) y foco visible, ver cotizador-brand.css */
        style={{ position: 'relative', padding: '19px 0', margin: '-5px 0', cursor: 'pointer', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
        // ciclo 23: slider accesible (antes un div mudo sin teclado ni lector de pantalla)
        role="slider" tabIndex={0}
        aria-label={qEn?.question ?? label ?? questionId}
        aria-valuemin={config.min} aria-valuemax={config.max} aria-valuenow={value}
        aria-valuetext={`${Math.round(value * 10) / 10} ${unitLabel(Math.round(value * 10) / 10, unit)}`}
        onKeyDown={(e) => {
          const step = continuous ? (e.shiftKey ? 0.1 : 1) : config.step;
          const k = e.key;
          let next: number | null = null;
          if (k === 'ArrowRight' || k === 'ArrowUp') next = value + step;
          else if (k === 'ArrowLeft' || k === 'ArrowDown') next = value - step;
          else if (k === 'Home') next = config.min;
          else if (k === 'End') next = config.max;
          if (next === null) return;
          e.preventDefault();
          onChange(Math.round(Math.min(config.max, Math.max(config.min, next)) * 10) / 10);
        }}
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); applyValue(e.clientX, e.currentTarget); }}
        onPointerMove={(e) => { if (e.buttons !== 1) return; applyValue(e.clientX, e.currentTarget); }}
        onPointerUp={snapOnRelease}
      >
      <div style={{ position: 'relative', height: 6, borderRadius: 3, background: 'var(--cx-soft)' }}>
        <div style={{
          position: 'absolute', left: 0, top: 0, height: '100%', borderRadius: 3,
          width: `${pct}%`, background: 'linear-gradient(90deg, var(--cx-accent), var(--cx-accent-2))',
        }} />
        {continuous && Array.from({ length: Math.round(config.max - config.min) + 1 }, (_, i) => {
          const sp = config.min + i;
          const spct = ((sp - config.min) / (config.max - config.min)) * 100;
          return <div key={sp} style={{ position: 'absolute', top: 1, left: `calc(${spct}% - 2.5px)`, width: 5, height: 5, borderRadius: '50%', background: 'var(--cx-card-solid)', boxShadow: '0 0 0 1px var(--cx-border-strong)' }} />;
        })}
        <div style={{
          position: 'absolute', top: -8, left: `calc(${pct}% - 11px)`, width: 22, height: 22,
          borderRadius: '50%', background: 'var(--cx-card-solid)', border: '0.5px solid var(--cx-border)',
          boxShadow: 'var(--cx-shadow-knob)',
        }} />
      </div>
      </div>

      {/* Labels min/max — ciclo 10: el máximo del assembly se muestra "50+" */}
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: 'var(--cx-faint)' }}>
        <span>{config.min} {unitLabel(config.min, unit)}</span>
        <span>{config.preview === 'assembly' ? `${config.max}+` : config.max} {unit}</span>
      </div>
    </div>
  );
}

/** Colores de los swatches de los slots de color (ES/EN iguales, hex). */
const SLOT_COLORS = ['#3a3f47', '#eef0f2', '#0071e3', '#ff6b57', '#2e7d4f', '#c9b99a'];

/** Estado inicial de un slot (ciclo 9): TODO nace apagado EXCEPTO la primera
 *  luz (excluyentes) — el drone arranca BLANCO PLANO y cada capacidad se
 *  enciende a mano; el color base tiñe el drone completo al activarse. */
const defaultSlotOn = (i: number) => {
  const s = VARIANT_SLOTS[i];
  if (s.kind === 'luz') return i === VARIANT_SLOTS.findIndex(x => x.kind === 'luz');
  return false;
};

/**
 * Panel de SLOTS del configurador (ciclo 7): PILLS compactas que envuelven
 * (como los chips de las otras secciones) — nada de filas verticales con toggle.
 * Color: click en la pill → selector de color nativo. N desbloquea N slots;
 * por encima del catálogo → chip "+N". Luces excluyentes. Sin aislamiento.
 */
function VariantSlotsPanel({ value, lang, slots, setSlots }: {
  value: number; lang: Lang; slots: VariantSlotsState; setSlots: Dispatch<SetStateAction<VariantSlotsState>>;
}) {
  const en = lang === 'en';
  const N = Math.max(0, Math.round(value));
  const unlocked = Math.min(VARIANT_SLOTS.length, N);

  // Al subir el slider, los slots recién desbloqueados NACEN ACTIVOS; los
  // bloqueados quedan OFF. Las luces son excluyentes (solo la primera nace ON).
  const prevUnlockedRef = useRef(unlocked);
  useEffect(() => {
    const prev = prevUnlockedRef.current;
    setSlots(sl => {
      const on = [...sl.on];
      for (let i = prev; i < unlocked; i++) on[i] = defaultSlotOn(i);
      for (let i = unlocked; i < VARIANT_SLOTS.length; i++) on[i] = false;
      return { ...sl, on };
    });
    prevUnlockedRef.current = unlocked;
  }, [unlocked, setSlots]);

  const toggleSlot = (i: number) => setSlots(sl => {
    const on = [...sl.on];
    on[i] = !on[i];
    if (on[i] && VARIANT_SLOTS[i].kind === 'luz') {
      VARIANT_SLOTS.forEach((sl2, j) => { if (sl2.kind === 'luz' && j !== i) on[j] = false; });
    }
    return { ...sl, on };
  });

  const setSlotColor = (slotId: string, color: string) => setSlots(sl => ({ ...sl, colors: { ...sl.colors, [slotId]: color } }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ fontSize: 14, color: 'var(--cx-accent)', fontWeight: 600, textAlign: 'center' }}>
        {en ? 'Each option is a real capability your customer can toggle' : 'Cada opción es una capacidad real que tu cliente puede encender o apagar'}
      </div>

      {/* Pills de slots (envuelven en horizontal) */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
        {VARIANT_SLOTS.slice(0, unlocked).map((slot, i) => {
          const active = !!slots.on[i];
          const label = en ? slot.en : slot.es;
          const isColor = slot.kind === 'color';
          const colorHex = slots.colors[slot.id] ?? '#eef0f2';
          return (
            <button key={slot.id} data-slot-id={slot.id} data-on={active ? '1' : '0'}
              onClick={() => toggleSlot(i)}
              title={active ? (en ? 'Turn off' : 'Apagar') : (en ? 'Turn on' : 'Encender')}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6, font: 'inherit', fontSize: 14, fontWeight: 600,
                padding: '8px 14px', minHeight: 44, borderRadius: 999, cursor: 'pointer',
                border: active ? '1.5px solid var(--cx-accent)' : '1px solid var(--cx-border-strong)',
                background: active ? 'var(--cx-accent-soft)' : 'var(--cx-card-solid)',
                color: active ? 'var(--cx-accent)' : 'var(--cx-muted)',
              }}>
              {isColor && active && (
                <input type="color" value={colorHex}
                  onClick={e => e.stopPropagation()}
                  onChange={e => setSlotColor(slot.id, e.target.value)}
                  aria-label={en ? `Color of ${label}` : `Color de ${label}`}
                  title={en ? 'Pick color' : 'Elegir color'}
                  style={{ width: 14, height: 14, borderRadius: '50%', border: 'none', background: 'none', cursor: 'pointer', padding: 0 }} />
              )}
              {label}
            </button>
          );
        })}
        {N > VARIANT_SLOTS.length && (
          <span title={en ? 'Quoted as additional variants' : 'Se cotizan como variantes adicionales'}
            style={{
              display: 'inline-flex', alignItems: 'center', fontSize: 14, fontWeight: 700,
              padding: '5px 12px', borderRadius: 999,
              border: '1px dashed var(--cx-border-strong)', color: 'var(--cx-faint)', cursor: 'default',
            }}>
            +{N - VARIANT_SLOTS.length}
          </span>
        )}
      </div>

      <div style={{ textAlign: 'center', fontSize: 14, lineHeight: 1.5, color: 'var(--cx-muted)', marginTop: 4 }}>
        {en
          ? 'Each variant adds a real capability to the configurator; extras are quoted as additional variants.'
          : 'Cada variante añade una capacidad real al configurador; las extra se cotizan como variantes adicionales.'}
      </div>
    </div>
  );
}

