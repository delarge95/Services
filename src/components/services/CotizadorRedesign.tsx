/**
 * CotizadorRedesign.tsx — Rediseño completo Awwwards-level.
 * Solo servicios Web 3D. Full-width desktop. WebGL background.
 * Dos modos: guiado + catálogo. Mínimo texto, máximo impacto visual.
 */

import { BrandLockup } from './hero/BrandLockup';
import { NAME_ES_DISPLAY, SERVICE_ROOTS_EN, UNIT_ES_DISPLAY, esDisplay } from '../../data/services/i18nMore';
import './cotizador-brand.css';
import { useState, useMemo, useEffect, useLayoutEffect, useRef, useId } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { SERVICES } from '../../data/services/catalogCore';
import { deliveryDays, JORNADA } from '../../data/services/variableEffects';
import { optionVisual, FAMILY_PHOTO } from '../../data/services/optionVisuals';
import { getRateCard } from '../../data/services/formula';
import { computeQuoteContinuous, minContinuousPrice } from '../../data/services/continuousQuote';
import { CotizadorChat } from './chat/CotizadorChat';
import { LAUNCH_DISCOUNT, launchActive } from '../../data/services/rateCard';
import { SERVICE_VARIABLES, derivarTier, recommendedValue } from '../../data/services/serviceVariables';
import type { ServiceVariable } from '../../data/services/serviceVariables';
import { BRAND } from '../../data/services/branding';
import { EN, CATALOG_EN, VARS_EN, EXTRA_LABELS_EN, EXTRA_NOTAS_EN, TREE_EN } from '../../data/services/i18n';
import type { Lang } from '../../data/services/i18n';
import type { Currency } from '../../data/services/types';
import type { WizardPick, WizardQuotePlan } from '../../data/services/treeToQuote';
import { bundlePct, esquemaPago, RONDAS_NOTA, URGENCY_PCT } from '../../lib/services/quoteSummary';
import { deliveryText, formalText } from '../../lib/services/formalQuote';
import type { FormalQuote } from '../../lib/services/formalQuote';
import { installSmoothScroll } from '../../lib/services/smoothScroll';
import { encodeShare, decodeShare, quoteId } from '../../lib/services/share';
import type { ShareState } from '../../lib/services/share';
import { QuoteCta } from './QuoteCta';
import { LeadForm } from './LeadForm';
import { TrustFooter } from './TrustFooter';
import { GuidedWizard, WizardEditInline } from './GuidedWizard';
import { PriceBar, PriceHero } from './PriceDisplay';
import { planFromTreeAnswers } from '../../data/services/treeToQuote';
import { RefDropzone } from './RefDropzone';
import { withUnit } from '../../lib/services/unitLabel';
import { useStepNav, pushStep } from './stepNav';
import { SunIcon, MoonIcon, HomeIcon, GearIcon, ExternalIcon } from './icons';

/** Etiqueta/nota de un pick en el idioma activo (fallback: español). */
const pickLabel = (p: WizardPick, lang: Lang) => (lang === 'en' ? EXTRA_LABELS_EN[p.labelEs] ?? p.labelEs : p.labelEs);
const pickNota = (p: WizardPick, lang: Lang) => (lang === 'en' ? p.notaEs ? EXTRA_NOTAS_EN[p.notaEs] ?? p.notaEs : undefined : p.notaEs);

/** Icono del toggle de tema (sol en oscuro, luna en claro). */
function ThemeIcon({ dark }: { dark: boolean }) {
  return dark ? <SunIcon size={16} /> : <MoonIcon size={16} />;
}

/** Variables que el wizard YA pregunta (ocultas en el panel de configuración;
 *  se editan con el botón 'Editar detalles' → menú anterior con respuestas). */
const WIZARD_INFORMED: Record<string, string[]> = {
  'WEB-01': ['numHotspots'],
  'WEB-05': ['numSecciones'],
  'WEB-04': ['numVariantes', 'auth', 'fuenteDatos'],
};

type Val = number | string | boolean;
/** Ciclo 30: etiqueta EN de un servicio de las ramas generadas. */
const SERVICE_ROOTS_EN_LABEL = (id: string): string | undefined => Object.values(SERVICE_ROOTS_EN).map((r) => r.options[id]?.label).find(Boolean);
type Urgency = 'none' | '72h' | '24h';

/** COP y USD son mercados distintos (contrato nacional vs internacional), no una conversión. */
const marketNote = (c: Currency, lang: Lang) => (c === 'COP'
  ? (lang === 'en' ? 'Domestic contract (Colombia) — Colombian market rates' : 'Contrato nacional (Colombia) — tarifas del mercado colombiano')
  : (lang === 'en' ? 'International contract — international market rates' : 'Contrato internacional — tarifas del mercado internacional'));

/** Solo Web 3D — el enfoque del negocio. */
const WEB3D_IDS = [
  'RTA-04', 'RTA-05', 'WEB-01', 'WEB-02', 'WEB-03', 'WEB-04', 'WEB-05', 'WEB-06',
].filter(id => SERVICES.some(s => s.id === id));

const WEB3D = SERVICES.filter(s => WEB3D_IDS.includes(s.id));

/** Familias del catálogo con etiqueta humana (para los filtros). */
const FAMILY_LABELS: Record<string, string> = {
  'web-3d': 'Web 3D',
  'asset-rt': '3D en tiempo real',
  'render': 'Render 3D',
  'ia': 'IA',
  'vfx': 'VFX',
  'datos': 'CAD → Web',
  'texturas': 'Texturas',
  'pipeline': 'Pipeline',
  'soporte': 'Soporte',
};
const CATALOG_FAMILIES = Array.from(new Set(SERVICES.map(s => s.family)));

const fmt = (cur: Currency, v: number) =>
  new Intl.NumberFormat(cur === 'COP' ? 'es-CO' : 'en-US', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(v);

// ═══════════════════════════════════════════════════════════════
// DESPACHO-17 · WP3 — lógica pura (testeable sin DOM): preferencias iniciales, resumen y cotización formal
// ═══════════════════════════════════════════════════════════════

/** Preferencias iniciales de idioma y moneda (P1-2). Solo el estado por defecto de la interfaz: no toca tarifas ni cálculo.
 *  - Idioma: el guardado (`cx-lang`) manda; sin él, `navigator.language` que empiece por «en» → EN.
 *  - Moneda: la guardada (`cx-cur`, solo si el visitante la eligió) manda; sin ella, un visitante EN arranca en USD
 *    (un enlace compartido con `?svc=` trae su propia moneda y la aplica después). */
export function initialPrefs(saved: { lang?: string | null; cur?: string | null }, navLang?: string | null): { lang: Lang; currency: Currency } {
  const lang: Lang = saved.lang === 'en' || saved.lang === 'es' ? saved.lang : (navLang && navLang.toLowerCase().startsWith('en') ? 'en' : 'es');
  const currency: Currency = saved.cur === 'USD' || saved.cur === 'COP' ? saved.cur : (lang === 'en' ? 'USD' : 'COP');
  return { lang, currency };
}

/** Fecha ISO (AAAA-MM-DD) de fin del descuento de lanzamiento, tomada del texto de `LAUNCH_DISCOUNT.alcanceEs` (no se inventa otra). */
export function launchEndIso(): string | null {
  return LAUNCH_DISCOUNT.activo ? (/\b(\d{4}-\d{2}-\d{2})\b/.exec(LAUNCH_DISCOUNT.alcanceEs)?.[1] ?? null) : null;
}
/** «31 dic 2026» / «Dec 31, 2026» (formato fijo: no depende del ICU del navegador). */
export function launchEndLabel(lang: Lang): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(launchEndIso() ?? '');
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12) return null;
  const es = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const en = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return lang === 'es' ? `${d} ${es[mo - 1]} ${y}` : `${en[mo - 1]} ${d}, ${y}`;
}
/** Texto «Precio de lanzamiento (−25 %), hasta el 31 dic 2026» (P1-6, solo interfaz). */
export function launchPriceNote(lang: Lang): string {
  const until = launchEndLabel(lang);
  return lang === 'en'
    ? EN.launchPrice(until, LAUNCH_DISCOUNT.defaultPct)
    : `Precio de lanzamiento (−${LAUNCH_DISCOUNT.defaultPct} %)${until ? `, hasta el ${until}` : ''}`;
}
/** Días de validez: 15, o hasta el último día del precio de lanzamiento si la cotización lo lleva (nunca se promete después). */
export function validityDays(withLaunch: boolean, now: Date = new Date()): number {
  const end = launchEndIso();
  if (!withLaunch || !end || !launchActive(now.getTime())) return 15;
  const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86400000;
  const today = new Date(now.getTime() - 5 * 3600000).toISOString().slice(0, 10);   // fecha en Colombia (UTC−5)
  return Math.max(0, Math.min(15, day(end) - day(today)));
}
/** «Rango orientativo · válido 15 días» o «… hasta el 31 dic 2026» cuando el descuento vence antes. */
export function validityNote(lang: Lang, withLaunch: boolean, now: Date = new Date()): string {
  const until = validityDays(withLaunch, now) < 15 ? launchEndLabel(lang) : null;
  if (lang === 'en') return until ? `Indicative range · valid until ${until}` : EN.rangeValidity;
  return until ? `Rango orientativo · válido hasta el ${until}` : 'Rango orientativo · válido 15 días';
}
/** El interruptor «Descuento lanzamiento» queda oculto por decisión de la auditoría (P1-6): el cliente no debe poder
 *  apagar un descuento que figura en la oferta. El código del interruptor se conserva (Regla de Oro) y es accesible. */
const SHOW_LAUNCH_TOGGLE = false;

/** WCAG 2.3.3: sin desplazamientos animados si el visitante pidió menos movimiento. */
const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type Svc = (typeof SERVICES)[number];
type QuoteC = NonNullable<ReturnType<typeof computeQuoteContinuous>>;
export interface QuoteCtx {
  svc: Svc; quote: QuoteC; tier: string; lang: Lang; currency: Currency; urgency: Urgency; urgencyPct: number;
  firstClient: boolean; bundle: number; numServicios: number; vals: Record<string, Val>; qId: string; svcName: string;
  extraQuotes: { pick: WizardPick; tier: string; quote: QuoteC }[]; totalProyecto: { min: number; max: number } | null;
  entregaDias: [number, number] | null; pagoSugerido: string | null; shareUrl: string; cfgBits: string[];
}

/** Respuestas clave del wizard para la línea «Config: …» (en EN, las opciones traducidas; nunca el id en español). */
export function cfgBitsFor(a: Record<string, string | number | boolean> | undefined, subChoice: string | undefined, lang: Lang): string[] {
  if (!a) return [];
  const es = lang === 'es';
  const b: string[] = [];
  const optLabel = (qid: string, v: unknown) => {
    if (es) return String(v);
    const br = (TREE_EN.branches as unknown as Record<string, { questions?: Record<string, { options?: Record<string, { label: string }> }> }>)[subChoice ?? ''];
    return br?.questions?.[qid]?.options?.[String(v)]?.label ?? String(v);
  };
  if (a['nivel-detalle'] !== undefined) b.push(`${es ? 'nivel de detalle' : 'detail level'}: ${a['nivel-detalle']}`);
  if (a['cantidad-piezas'] !== undefined) b.push(`${es ? 'piezas' : 'parts'}: ${a['cantidad-piezas']}`);
  if (a['materiales-acabado'] !== undefined) b.push(`${es ? 'acabado' : 'finish'}: ${optLabel('materiales-acabado', a['materiales-acabado'])}`);
  return b;
}

/** Nombre de servicio de un complemento en el idioma activo (EN: nunca el nombre en español del motor). */
const extraServiceName = (id: string, fallback: string, lang: Lang) => (lang === 'en' ? CATALOG_EN[id]?.name ?? SERVICE_ROOTS_EN_LABEL(id) ?? fallback : fallback);

/** Resumen de la cotización (WhatsApp/correo de respaldo y `summary` del LeadForm). Máx. ~15 líneas. */
export function buildSummary(c: QuoteCtx): string {
  const { svc, quote, tier, lang, currency, qId, svcName, extraQuotes, totalProyecto, bundle, pagoSugerido, entregaDias, cfgBits, shareUrl } = c;
  const es = lang === 'es';
  const lvl = es ? 'nivel' : EN.level;
  const lines: string[] = [`${es ? 'Cotización' : EN.quoteWord} ${qId} — ${BRAND.name}`];
  lines.push(`${svcName} (${svc.id}) · ${lvl} ${tier} · ${fmt(currency, quote.totalMin)}–${fmt(currency, quote.totalMax)} ${currency}`);
  for (const e of extraQuotes) {
    lines.push(`${pickLabel(e.pick, lang)} — ${extraServiceName(e.pick.serviceId, e.quote.serviceName, lang)} (${e.pick.serviceId}) · ${lvl} ${e.tier} · ${fmt(currency, e.quote.totalMin)}–${fmt(currency, e.quote.totalMax)} ${currency}`);
  }
  if (totalProyecto) {
    lines.push(`${es ? 'Total proyecto' : EN.totalProject}${bundle ? ` (−${bundle}% bundle)` : ''}: ${fmt(currency, totalProyecto.min)}–${fmt(currency, totalProyecto.max)} ${currency}`);
  } else {
    // servicio único: el total del proyecto ES el rango del principal — la línea va siempre para que el deep link tenga cierre de total
    lines.push(`${es ? 'Total proyecto' : EN.totalProject}: ${fmt(currency, quote.totalMin)}–${fmt(currency, quote.totalMax)} ${currency}`);
  }
  if (pagoSugerido) lines.push(`${es ? 'Pago sugerido' : 'Suggested payment'}: ${es ? pagoSugerido : EN.pago[pagoSugerido] ?? pagoSugerido}`);
  if (entregaDias) lines.push(`${es ? 'Entrega' : EN.delivery}: ${deliveryText(lang, entregaDias)}`);
  if (cfgBits.length) lines.push(`Config: ${cfgBits.join(' · ')}`);
  lines.push(shareUrl);
  lines.push(es ? '(Rango orientativo, no cotización formal.)' : '(Indicative range, not a formal quote.)');
  return lines.join('\n');
}

/** Cotización FORMAL (PDF, WhatsApp y correo con el mismo contenido). Las cifras salen del motor: aquí solo se arman textos. */
export function buildFormalQuote(c: QuoteCtx, now: Date = new Date()): FormalQuote {
  const { svc, quote, tier, lang, currency, urgency, urgencyPct, firstClient, bundle, numServicios, vals, qId, svcName, extraQuotes, totalProyecto, entregaDias, pagoSugerido, shareUrl } = c;
  const es = lang === 'es';
  const tierName = es ? (tier === 'XS' ? 'esencial' : tier === 'S' ? 'estándar' : tier === 'M' ? 'profesional' : tier === 'L' ? 'premium' : 'máximo') : (EN.tierNames[tier] ?? '');
  const adjustments: string[] = [];
  if (urgencyPct) adjustments.push(es ? `Urgencia ${urgency === '72h' ? 'pronto' : 'crítica'} (+${urgencyPct} %)` : `${urgency === '72h' ? 'Rush' : 'Critical'} urgency (+${urgencyPct}%)`);
  if (firstClient && LAUNCH_DISCOUNT.activo) adjustments.push(es ? `Descuento de lanzamiento (−${LAUNCH_DISCOUNT.defaultPct} %)` : `Launch discount (−${LAUNCH_DISCOUNT.defaultPct}%)`);
  if (bundle > 0) adjustments.push(es ? `Agrupación de ${numServicios} servicios (−${bundle} %)` : `${numServicios}-service bundle (−${bundle}%)`);
  const validDays = validityDays(firstClient, now);
  const fmtVal = (v: ServiceVariable, x: unknown): string | null => {
    if (x === undefined || x === null || x === '') return null;
    const en = VARS_EN[svc.id]?.[v.id];
    if (typeof x === 'boolean') return x ? (es ? 'Sí' : 'Yes') : 'No';
    if (typeof x === 'number') { const unit = es ? v.unidadEs : en?.unit ?? v.unidadEs; return withUnit(x, unit); }
    return es ? String(x) : en?.opciones?.[String(x)] ?? String(x);
  };
  const config: [string, string][] = [];
  for (const v of SERVICE_VARIABLES[svc.id]?.variables ?? []) {
    const val = fmtVal(v, (vals as Record<string, unknown>)[v.id]); if (!val) continue;
    const q = (es ? v.preguntaEs : VARS_EN[svc.id]?.[v.id]?.question ?? v.preguntaEs).replace(/[¿?]/g, '').trim();
    config.push([q.charAt(0).toUpperCase() + q.slice(1), val]);
    if (config.length >= 8) break;
  }
  return {
    lang: es ? 'es' : 'en', id: qId, date: now, validDays, currency,
    main: { name: svcName, code: svc.id, tier, tierLabel: tierName, min: quote.totalMin, max: quote.totalMax },
    extras: extraQuotes.map((e) => ({ name: pickLabel(e.pick, lang), code: e.pick.serviceId, tier: e.tier, min: e.quote.totalMin, max: e.quote.totalMax })),
    adjustments, total: totalProyecto ?? { min: quote.totalMin, max: quote.totalMax }, delivery: entregaDias,
    payment: pagoSugerido ? (es ? pagoSugerido : EN.pago[pagoSugerido] ?? pagoSugerido) : null,
    rounds: es ? RONDAS_NOTA : EN.rondas,
    includes: ((lang === 'en' ? (CATALOG_EN[svc.id]?.entregables ?? quote.entregables) : quote.entregables) as string[]).slice(0, 6).map((e) => (lang === 'en' ? e : esDisplay(e))),
    config, url: shareUrl,
    // EN: `BRAND.role` mezcla «IA aplicada»; EN.role es el mismo rol en inglés
    issuer: { name: BRAND.name, role: es ? 'Desarrollo 3D en tiempo real · Web 3D · IA aplicada' : EN.role, email: BRAND.contactEmail, phone: BRAND.whatsappNumber, web: 'alexwoodcock.me' },
  };
}

// ═══════════════════════════════════════════════════════════════
// FONDO WEBGL — campo geométrico sutil que responde al mouse
// ═══════════════════════════════════════════════════════════════
function WebGLBackground({ dark = false }: { dark?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const mount = ref.current;
    if (!mount) return;
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 100);
    cam.position.z = 8;
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    mount.appendChild(renderer.domElement);

    // Grid de cubos flotantes — minimal, elegante
    const group = new THREE.Group();
    const geo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const mat = new THREE.MeshBasicMaterial({ color: dark ? 0xff7a3d : 0xc4400d, transparent: true, opacity: dark ? 0.10 : 0.06 });
    const nodes: THREE.Mesh[] = [];
    const N = 14;
    for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) {
      if (Math.random() > 0.12) continue;
      const m = new THREE.Mesh(geo, mat);
      m.position.set((x - N / 2) * 0.8 + (Math.random() - 0.5) * 0.4, (y - N / 2) * 0.8 + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 2);
      group.add(m);
      nodes.push(m);
    }
    scene.add(group);

    let mx = 0, my = 0;
    const onMouse = (e: MouseEvent) => { mx = (e.clientX / window.innerWidth - 0.5) * 2; my = (e.clientY / window.innerHeight - 0.5) * 2; };
    window.addEventListener('mousemove', onMouse);

    let raf = 0;
    const loop = (t: number) => {
      group.rotation.y = mx * 0.08;
      group.rotation.x = my * 0.06;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.rotation.x = t * 0.0002 + i;
        n.rotation.y = t * 0.00015 + i * 0.5;
        n.scale.setScalar(1 + Math.sin(t * 0.001 + i * 0.3) * 0.3);
      }
      renderer.render(scene, cam);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('mousemove', onMouse); renderer.dispose(); mount.replaceChildren(); };
  }, [dark]);
  return <div ref={ref} className="cx-webgl-bg" style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none' }} aria-hidden="true" />;
}

// ═══════════════════════════════════════════════════════════════
// CARD 3D INTERACTIVA — tilt al hover con WebGL lighting
// ═══════════════════════════════════════════════════════════════
function ServiceCard({ svc, currency, onPick, index, lang }: {
  svc: typeof SERVICES[0]; currency: Currency; onPick: () => void; index: number; lang: Lang;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const desde = useMemo(() => {
    // Mismo motor que el precio mostrado (continuousQuote), no el discreto.
    try { return minContinuousPrice(svc.id, currency); } catch { return null; }
  }, [svc, currency]);

  const onMove = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(600px) rotateY(${x * 6}deg) rotateX(${-y * 6}deg) translateY(-4px)`;
    el.style.setProperty('--glare-x', `${(x + 0.5) * 100}%`);
    el.style.setProperty('--glare-y', `${(y + 0.5) * 100}%`);
  };
  const onLeave = () => { const el = ref.current; if (el) el.style.transform = ''; };

  return (
    <button
      ref={ref}
      onClick={onPick}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      className={`ds-anim ds-anim-${(index % 3) + 1}`}
      style={{
        position: 'relative', display: 'flex', flexDirection: 'column', gap: 6,
        padding: '22px 20px 18px', textAlign: 'left', font: 'inherit',
        background: 'var(--cx-card)', backdropFilter: 'blur(12px)',
        border: '1px solid var(--cx-border)', borderRadius: 20,
        cursor: 'pointer', overflow: 'hidden',
        transition: 'transform 0.3s cubic-bezier(0.25,0.8,0.4,1), box-shadow 0.3s',
        boxShadow: '0 2px 16px var(--cx-border)',
      }}
    >
      {/* Glare effect */}
      <div style={{
        position: 'absolute', inset: 0, pointerEvents: 'none',
        background: 'radial-gradient(circle at var(--glare-x,50%) var(--glare-y,50%), rgba(255,122,61,0.08) 0%, transparent 60%)',
        opacity: 0, transition: 'opacity 0.3s',
      }} className="card-glare" />
      {/* ciclo 45: miniatura del X500 por familia (render propio, tools/visuales) */}
      {FAMILY_PHOTO[svc.family] && (
        <picture style={{ display: 'block', margin: '-22px -20px 8px', aspectRatio: '16 / 10', overflow: 'hidden', background: '#0b0c0e' }}>
          <source srcSet={`${FAMILY_PHOTO[svc.family]}.avif`} type="image/avif" />
          <img src={`${FAMILY_PHOTO[svc.family]}.webp`} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        </picture>
      )}
      <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--cx-accent)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
        {lang === 'en' ? EN.families[svc.family] ?? svc.family : FAMILY_LABELS[svc.family] ?? svc.family}
      </span>
      <strong style={{ fontSize: 17, fontWeight: 700, color: 'var(--cx-text)', letterSpacing: '-0.01em', lineHeight: 1.3 }}>{lang === 'en' ? (CATALOG_EN[svc.id]?.name ?? svc.nameEs) : NAME_ES_DISPLAY[svc.id] ?? svc.nameEs}</strong>
      <span style={{ fontSize: 13, color: 'var(--cx-muted)', lineHeight: 1.4 }}>{lang === 'en' ? (CATALOG_EN[svc.id]?.unit ?? svc.unitEs) : UNIT_ES_DISPLAY[svc.unitEs] ?? svc.unitEs}</span>
      {desde != null && (
        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--cx-text)', marginTop: 6 }}>
          {lang === 'es' ? 'desde' : EN.from} <strong style={{ fontSize: 18, color: 'var(--cx-accent)', letterSpacing: '-0.02em' }}>{fmt(currency, desde)}</strong>
        </span>
      )}
      <style>{`
        button:hover .card-glare { opacity: 1; }
      `}</style>
    </button>
  );
}

// ═══════════════════════════════════════════════════════════════
// SLIDER LUXE — segmentos con relleno animado
// ═══════════════════════════════════════════════════════════════
/** Teclado del deslizador (WAI-ARIA «slider»): flechas ±1 paso, RePág/AvPág ±10 pasos, Inicio/Fin = extremos.
 *  Devuelve el valor nuevo (acotado y alineado al paso) o null si la tecla no aplica. */
export function sliderKeyValue(key: string, value: number, min: number, max: number, step: number): number | null {
  const st = step > 0 ? step : 1;
  let next: number;
  if (key === 'ArrowRight' || key === 'ArrowUp') next = value + st;
  else if (key === 'ArrowLeft' || key === 'ArrowDown') next = value - st;
  else if (key === 'PageUp') next = value + st * 10;
  else if (key === 'PageDown') next = value - st * 10;
  else if (key === 'Home') next = min;
  else if (key === 'End') next = max;
  else return null;
  const clamped = Math.min(max, Math.max(min, next));
  return Math.round(clamped * 1e6) / 1e6;
}

export function LuxeSlider({ v, value, onChange, lang, serviceId }: { v: ServiceVariable; value: number; onChange: (n: number) => void; lang: Lang; serviceId: string }) {
  const enVar = lang === 'en' ? VARS_EN[serviceId]?.[v.id] : undefined;
  const labelId = useId();
  const min = v.min ?? 0, max = v.max ?? 1;
  const step = v.step && v.step > 0 ? v.step : 1;
  const unit = enVar?.unit ?? v.unidadEs;
  const pct = v.max != null && v.min != null && v.max !== v.min ? ((value - v.min) / (v.max - v.min)) * 100 : 50;
  const applyFromClientX = (clientX: number, el: HTMLDivElement) => {
    const r = el.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    onChange(Math.round((min + p * (max - min)) / step) * step);
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span id={labelId} style={{ fontSize: 15, fontWeight: 600, color: 'var(--cx-text)' }}>{enVar?.question ?? v.preguntaEs}</span>
        <strong style={{ fontSize: 22, fontWeight: 700, color: 'var(--cx-accent)', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>
          {value}<span style={{ fontSize: 13, color: 'var(--cx-muted)', fontWeight: 400, marginLeft: 4 }}>{unit}</span>
        </strong>
      </div>
      {(enVar?.help ?? v.ayudaEs) && (
        <div style={{ fontSize: 12.5, color: 'var(--cx-muted)', lineHeight: 1.45, marginTop: -2 }}>{enVar?.help ?? v.ayudaEs}</div>
      )}
      {/* P1-10: pista operable con teclado (role=slider + aria-valuetext); la zona táctil mide 28 px, la pista visible 6 px */}
      <div className="cx-slider" role="slider" tabIndex={0} aria-labelledby={labelId} aria-orientation="horizontal"
        aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={`${value}${unit ? ` ${unit}` : ''}`}
        style={{ position: 'relative', height: 28, display: 'flex', alignItems: 'center', cursor: 'pointer', touchAction: 'none' }}
        onKeyDown={(e) => {
          const nv = sliderKeyValue(e.key, value, min, max, step);
          if (nv === null) return;
          e.preventDefault();
          if (nv !== value) onChange(nv);
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          applyFromClientX(e.clientX, e.currentTarget);
        }}
        onPointerMove={(e) => {
          if (e.buttons !== 1) return;
          applyFromClientX(e.clientX, e.currentTarget);
        }}>
        <div style={{ position: 'relative', height: 6, borderRadius: 3, background: 'var(--cx-soft)', width: '100%' }}>
          <div className="cx-slider-fill" style={{
            position: 'absolute', left: 0, top: 0, height: '100%', borderRadius: 3,
            width: `${pct}%`, background: 'linear-gradient(90deg, var(--cx-accent) 0%, var(--cx-accent-2) 100%)',
            transition: 'width 0.25s cubic-bezier(0.25,0.8,0.4,1)',
          }} />
          <div className="cx-slider-knob" style={{
            position: 'absolute', top: -8, left: `calc(${pct}% - 11px)`, width: 22, height: 22,
            borderRadius: '50%', background: 'var(--cx-card-solid)', border: '1px solid var(--cx-border-strong)',
            boxShadow: 'var(--cx-shadow-knob)', transition: 'left 0.25s cubic-bezier(0.25,0.8,0.4,1)',
          }} />
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// Control de UNA variable del panel de configuración (ciclo 6: extraído para
// poder agruparlas en un acordeón colapsable).
// ═══════════════════════════════════════════════════════════════
export function VariableControl({ v, value, onValue, lang, serviceId }: {
  v: ServiceVariable; value: Val | undefined; onValue: (n: Val) => void; lang: Lang; serviceId: string;
}) {
  const val = value ?? (v.type === 'number' ? (v.min ?? 0) : undefined);
  return (
    <div>
      {v.type === 'number' && (
        <LuxeSlider v={v} value={typeof val === 'number' ? val : v.min ?? 0} lang={lang} serviceId={serviceId} onChange={onValue} />
      )}
      {v.type === 'select' && v.opciones && (
        <div>
          <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--cx-text)', display: 'block', marginBottom: 10 }}>{lang === 'en' ? VARS_EN[serviceId]?.[v.id]?.question ?? v.preguntaEs : v.preguntaEs}</span>
          {(lang === 'en' ? VARS_EN[serviceId]?.[v.id]?.help : undefined) ?? v.ayudaEs ? (
            <div style={{ fontSize: 12.5, color: 'var(--cx-muted)', lineHeight: 1.45, marginTop: -6, marginBottom: 8 }}>
              {(lang === 'en' ? VARS_EN[serviceId]?.[v.id]?.help : undefined) ?? v.ayudaEs}
            </div>
          ) : null}
          {(() => {   // ciclo 45: visual de la opción (render real del X500)
            const ov = optionVisual(`${serviceId}.${v.id}`, v.opciones!.map((o) => o.valorEs), val);
            if (!ov) return null;
            return (
              <figure className="cx-optvis" style={{ margin: '0 0 10px', position: 'relative', aspectRatio: '16 / 9', maxWidth: 320, overflow: 'hidden', background: '#0b0c0e', border: '1px solid var(--cx-border)' }}>
                {ov.v.kind === 'video'
                  ? <video key={ov.v.src} src={ov.v.src} autoPlay muted loop playsInline style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                  : <picture key={ov.v.src}><source srcSet={ov.v.src} type="image/avif" /><img src={ov.v.fallback ?? ov.v.src} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></picture>}
                <figcaption style={{ position: 'absolute', left: 8, bottom: 8, right: 8, font: '500 11.5px var(--cx-sans, system-ui)', color: '#edeee8', textShadow: '0 1px 6px rgba(0,0,0,.8)' }}>
                  {!ov.exact && <b style={{ color: '#ff9a66' }}>{lang === 'en' ? 'Reference · ' : 'Referencia · '}</b>}{ov.v.label[lang === 'en' ? 1 : 0]}{ov.v.ia ? (lang === 'en' ? ' · AI-generated' : ' · Generada con IA') : ''}
                </figcaption>
              </figure>
            );
          })()}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {v.opciones.map((o: { valorEs: string }) => (
              <button key={o.valorEs} onClick={() => onValue(o.valorEs)}
                style={{
                  padding: '10px 18px', borderRadius: 999, fontFamily: 'inherit', fontWeight: 500, fontSize: 14, cursor: 'pointer',
                  border: val === o.valorEs ? '2px solid var(--cx-accent)' : '1px solid var(--cx-border-strong)',
                  background: val === o.valorEs ? 'var(--cx-accent-soft)' : 'var(--cx-card-solid)', color: 'var(--cx-text)',
                }}>{(lang === 'en' ? VARS_EN[serviceId]?.[v.id]?.opciones?.[o.valorEs] : undefined) ?? esDisplay(o.valorEs)}</button>
            ))}
          </div>
        </div>
      )}
      {v.type === 'toggle' && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(val)}
            aria-label={lang === 'en' ? VARS_EN[serviceId]?.[v.id]?.question ?? v.preguntaEs : v.preguntaEs}
            className="cx-switch"
            onClick={() => onValue(!val)}
            style={{ width: 44, height: 26, borderRadius: 13, background: val ? 'var(--cx-accent)' : 'var(--cx-border-strong)', position: 'relative', transition: 'background 0.25s', flexShrink: 0, border: 'none', padding: 0, cursor: 'pointer' }}>
            <span style={{ position: 'absolute', top: 2, left: val ? 20 : 2, width: 22, height: 22, borderRadius: '50%', background: 'var(--cx-card-solid)', boxShadow: '0 1px 3px rgba(0,0,0,0.2)', transition: 'left 0.25s cubic-bezier(0.3,0.9,0.4,1)', display: 'block' }} />
          </button>
          <span style={{ fontSize: 15, color: 'var(--cx-text)' }}>{lang === 'en' ? VARS_EN[serviceId]?.[v.id]?.question ?? v.preguntaEs : v.preguntaEs}</span>
        </label>
      )}
      {v.type === 'toggle' && ((lang === 'en' ? VARS_EN[serviceId]?.[v.id]?.help : undefined) ?? v.ayudaEs) && (
        <div style={{ fontSize: 12.5, color: 'var(--cx-muted)', lineHeight: 1.45, marginTop: 4, marginLeft: 56 }}>
          {(lang === 'en' ? VARS_EN[serviceId]?.[v.id]?.help : undefined) ?? v.ayudaEs}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// MAIN — Rediseño completo
// ═══════════════════════════════════════════════════════════════
/** `lang` (opcional, SEO 2026-11-16): idioma de la RUTA (/cotizador/ = es, /cotizador/en/ = en). Con él, el HTML del servidor
 *  ya sale en ese idioma y `navigator.language` deja de decidir (un rastreador con navegador en inglés ya no convierte la
 *  ruta ES en una copia de la EN); el idioma guardado por el visitante (`cx-lang`) sigue mandando. Sin prop: igual que antes. */
export function CotizadorRedesign({ lang: routeLang }: { lang?: Lang } = {}) {
  const [lang, setLang] = useState<Lang>(routeLang ?? 'es');
  /** Ciclo 15: idioma persistido (cx-lang) con deteccion inicial de navigator.
   *  El estado nace en 'es' (SSR-safe); el ajuste ocurre post-hidratacion. */
  /** Moneda independiente del idioma (ciclo 8): por defecto ES + COP; un visitante EN sin moneda guardada arranca en USD
   *  (P1-2, DESPACHO-17). Solo es el estado inicial de la interfaz: no cambia tarifas ni cálculos. */
  const [currency, setCurrency] = useState<Currency>(routeLang === 'en' ? 'USD' : 'COP');
  /** Elección explícita del visitante (botones COP/USD): se persiste en `cx-cur`. El valor por defecto o el de un enlace compartido no se guardan. */
  const pickCurrency = (c: Currency) => {
    setCurrency(c);
    try { localStorage.setItem('cx-cur', c); } catch { /* sin almacenamiento */ }
  };
  useEffect(() => {
    let saved: { lang?: string | null; cur?: string | null } = {};
    try { saved = { lang: localStorage.getItem('cx-lang'), cur: localStorage.getItem('cx-cur') }; } catch { /* sin almacenamiento */ }
    const ini = initialPrefs(saved, routeLang ?? (typeof navigator !== 'undefined' ? navigator.language : null));
    if (ini.lang !== (routeLang ?? 'es')) setLang(ini.lang);
    if (ini.currency !== (routeLang === 'en' ? 'USD' : 'COP')) setCurrency(ini.currency);   // un enlace compartido (?svc=…&cur=…) lo pisa después, en su propio efecto
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** Persiste el idioma solo tras la lectura inicial (antes escribía 'es' en el primer render y pisaba el guardado). */
  const langReady = useRef(false);
  useEffect(() => {
    if (!langReady.current) { langReady.current = true; return; }
    try { localStorage.setItem('cx-lang', lang); } catch { /* sin almacenamiento */ }
  }, [lang]);
  const [serviceId, setServiceId] = useState('');
  const [vals, setVals] = useState<Record<string, Val>>({});
  const [unsure, setUnsure] = useState<Record<string, boolean>>({});
  const [firstClient, setFirstClient] = useState(true);
  const [urgency, setUrgency] = useState<Urgency>('none');
  const [quantity, setQuantity] = useState(1);
  const [adjuntos, setAdjuntos] = useState<string[]>([]);
  const [mode, setMode] = useState<'guided' | 'catalog'>('guided');
  // ciclo 26: refs para leer el estado actual dentro de listeners registrados una sola vez
  const serviceIdRef = useRef(serviceId); serviceIdRef.current = serviceId;
  const modeRef = useRef(mode); modeRef.current = mode;
  /** Complementos del plan del wizard (ej: el modelo 3D cuando hay que crearlo). */
  const [extras, setExtras] = useState<WizardPick[]>([]);
  /** Filtro activo del catálogo ('todas' = sin filtrar). */
  const [familyFilter, setFamilyFilter] = useState<string>('todas');
  /** Tema claro/oscuro (persistido; respeta prefers-color-scheme la primera vez).
   *  Ciclo 12: el estado arranca SIEMPRE en 'light' — exactamente lo que SSR
   *  renderizó (data-theme + icono luna) — para que la hidratación coincida en
   *  modo dark (antes: el lazy init leía el attr del <html> ANTES del primer
   *  render, el árbol cliente difería del server y React regeneraba todo con
   *  un pageerror "Hydration failed"). El tema real pre-pintado por el script
   *  inline de cotizador.astro se ADOPTA en el efecto de sync de abajo;
   *  visualmente no hay flash porque el CSS blindado del ciclo 10b
   *  (html[data-cx-theme] vars a nivel documento) pinta dark desde el primer
   *  frame, antes de que la isla hidrate. */
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [chatHost, setChatHost] = useState(false); useEffect(() => setChatHost(true), []);   // el portal del chat existe solo tras hidratar
  const [navOpen, setNavOpen] = useState(false); // ciclo 32: menú compacto en móvil
  // ciclo 41 — barra que no roba espacio (escritorio): arriba del todo se ven los botones sin barra; al bajar se
  // ocultan; al acercar el cursor a la zona superior aparecen con la barra de cristal. Al alejarlo se va primero
  // la barra y luego los botones (al deslizar o tras 1,8 s lejos). La marca queda siempre.
  const navRef = useRef<HTMLElement>(null);
  // ciclo 41: rueda amortiguada y ajuste a las secciones marcadas con [data-snap]
  useEffect(() => installSmoothScroll(), []);
  useEffect(() => {
    const nav = navRef.current; if (!nav) return;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    let near = false, timer = 0;
    const set = (show: boolean, glass: boolean) => { nav.classList.toggle('nav-show', show); nav.classList.toggle('nav-glass', glass); };
    const top = () => window.scrollY < 12;
    const hideLater = () => { clearTimeout(timer); timer = window.setTimeout(() => { if (!near && !top() && !nav.matches(':focus-within')) set(false, false); }, 1800); };
    const onMove = (e: PointerEvent) => {
      if (!fine.matches || document.documentElement.dataset.cxIntro) return;
      const z = e.clientY < 96;
      if (z && !near) { near = true; clearTimeout(timer); set(true, true); }
      else if (!z && near) { near = false; set(true, false); hideLater(); }
    };
    const onScroll = () => { if (near) return; if (top()) set(true, false); else { set(false, false); clearTimeout(timer); } };
    const onFocus = () => set(true, true);
    const onBlur = () => { if (!near) { set(true, false); hideLater(); } };
    set(true, false); onScroll();
    window.addEventListener('pointermove', onMove, { passive: true }); window.addEventListener('scroll', onScroll, { passive: true });
    nav.addEventListener('focusin', onFocus); nav.addEventListener('focusout', onBlur);
    return () => { clearTimeout(timer); window.removeEventListener('pointermove', onMove); window.removeEventListener('scroll', onScroll); nav.removeEventListener('focusin', onFocus); nav.removeEventListener('focusout', onBlur); };
  }, []);
  // ciclo 35: marca AW ↔ «Alex Woodcock». Acrónimo durante la intro, en móvil y al bajar del hero;
  // nombre en escritorio arriba del todo o al pasar el cursor por la marca.
  const [brandHover, setBrandHover] = useState(false);
  const [brandWide, setBrandWide] = useState(false);
  useEffect(() => {
    const html = document.documentElement;
    let t: ReturnType<typeof setTimeout> | undefined;
    const upd = () => {
      const intro = html.dataset.cxIntro !== undefined;
      const wide = !intro && window.innerWidth > 768 && window.scrollY < window.innerHeight * 0.5;
      clearTimeout(t);
      // tras la intro, el despliegue espera a que la barra termine de aparecer (escalonado)
      if (wide && !brandWideRef.current) t = setTimeout(() => { brandWideRef.current = true; setBrandWide(true); }, introJustEnded.current ? 650 : 0);
      else if (!wide) { brandWideRef.current = false; setBrandWide(false); }
      introJustEnded.current = false;
    };
    const mo = new MutationObserver(() => { if (html.dataset.cxIntro === undefined) introJustEnded.current = true; upd(); });
    mo.observe(html, { attributes: true, attributeFilter: ['data-cx-intro'] });
    window.addEventListener('scroll', upd, { passive: true }); window.addEventListener('resize', upd);
    upd();
    return () => { mo.disconnect(); window.removeEventListener('scroll', upd); window.removeEventListener('resize', upd); clearTimeout(t); };
  }, []);
  const brandWideRef = useRef(false);
  // ciclo 43: la marca se pinta en NEGATIVO de lo que tenga detrás (blanco sobre oscuro, negro sobre blanco).
  // La barra es pegajosa (crea su propio contexto de apilado y ahí un blend no ve la página), así que se dibuja
  // una copia fija en <body> con mix-blend-mode: difference justo encima de la marca real (que queda invisible
  // pero sigue siendo el botón y la zona de hover).
  const brandSrcRef = useRef<HTMLSpanElement>(null);
  const [brandPos, setBrandPos] = useState<{ l: number; t: number } | null>(null);

  useEffect(() => {
    const el = brandSrcRef.current; if (!el) return;
    let raf = 0;
    const upd = () => { raf = 0; const r = el.getBoundingClientRect(); setBrandPos((p) => (p && Math.abs(p.l - r.left) < 0.5 && Math.abs(p.t - r.top) < 0.5 ? p : { l: r.left, t: r.top })); };
    const on = () => { if (!raf) raf = requestAnimationFrame(upd); };
    const ro = new ResizeObserver(on); ro.observe(el); if (el.parentElement) ro.observe(el.parentElement);
    window.addEventListener('scroll', on, { passive: true }); window.addEventListener('resize', on); upd();
    const t = setInterval(on, 800);   // la barra puede moverse sin scroll ni resize (cambio de vista, idioma…)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); clearInterval(t); window.removeEventListener('scroll', on); window.removeEventListener('resize', on); };
  }, []);
  const introJustEnded = useRef(false);
  const themeAdopted = useRef(false);
  /** true si se llegó por el wizard (historial con draft) → muestra 'Editar detalles'. */
  const [canEditDetails, setCanEditDetails] = useState(false);
  useEffect(() => {
    const st = window.history.state;
    setCanEditDetails(!!(st && st.cx === 'cotizador' && st.draft));
  }, [serviceId]);

  useEffect(() => {
    // Primera corrida: ADOPTA el atributo pre-pintado por cotizador.astro para
    // que el estado JS alcance al <html> (icono sol/luna, fondo WebGL). Si ya
    // coincide, cae al sync de abajo sin escribir nada.
    if (!themeAdopted.current) {
      themeAdopted.current = true;
      try {
        const attr = document.documentElement.dataset.cxTheme;
        if ((attr === 'dark' || attr === 'light') && attr !== theme) {
          setTheme(attr); // re-render; la siguiente corrida sincroniza todo
          return;
        }
      } catch { /* sin DOM */ }
    }
    // Sincroniza el atributo del <html> con el estado del toggle: sin esto,
    // html[data-cx-theme] queda desfasado y el CSS blindado del ciclo 10b
    // (html[data-cx-theme='dark'] .cx-root) pisa el tema elegido por el usuario.
    try {
      document.documentElement.dataset.cxTheme = theme;
      localStorage.setItem('cx-theme', theme);
    } catch { /* almacenamiento no disponible */ }
    document.body.style.background = theme === 'dark' ? '#0b0b0f' : '#fbfbfd';
  }, [theme]);

  /** Elección del visitante: se comparte con alexwoodcock.me y TwinSight mediante la cookie `tema`. */
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try { if (location.hostname.endsWith('alexwoodcock.me')) document.cookie = `tema=${next === 'dark' ? 'oscuro' : 'claro'};domain=alexwoodcock.me;path=/;max-age=31536000;samesite=lax;secure`; } catch { /* sin cookies */ }
  };

  // ── Historial (ciclo 6): restaura config ↔ wizard al navegar atrás/adelante ──
  useEffect(() => {
    const onPop = () => {
      const st = window.history.state;
      if (!st || st.cx !== 'cotizador') return; // página base / navegación externa
      if (st.config !== undefined) {
        const plan = st.plan as WizardQuotePlan | undefined;
        if (plan && plan.picks?.[0]) {
          setServiceId(plan.picks[0].serviceId);
          setVals(plan.picks[0].vals);
          setExtras(plan.picks.slice(1));
        } else {
          setServiceId(st.config as string); setVals({}); setExtras([]);
        }
      } else {
        setServiceId(''); setExtras([]);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // ── Ciclo 11: ENLACE COMPARTIDO CON ESTADO. Al abrir la página con params
  // (?svc=&cur=&fc=&urg=&qty=&v=), decodeShare restaura la cotización EXACTA:
  // mismo servicio, valores, moneda, urgencia, descuento, cantidad y servicios añadidos
  // (estos últimos desde el 2026-12-25). ──
  useEffect(() => {
    if (typeof window === 'undefined') return;
    // 2026-12-25: recargar en la pantalla de precio conserva la cotización (la guarda el efecto de abajo en el historial)
    const h = window.history.state;
    const saved = h?.cx === 'cotizador' && h.config ? (h.plan as WizardQuotePlan | undefined) : undefined;
    if (saved?.picks?.[0]) {
      setServiceId(saved.picks[0].serviceId); setVals(saved.picks[0].vals); setExtras(saved.picks.slice(1));
      if (h.draft) setWizardDraft(h.draft);
      if (h.opts) { setUrgency(h.opts.urgency ?? 'none'); setQuantity(h.opts.quantity ?? 1); setFirstClient(h.opts.firstClient !== false); setCurrency(h.opts.currency === 'USD' ? 'USD' : 'COP'); }
      return;
    }
    if (window.location.hash === '#minijuego') {   // enlace directo al minijuego (desde alexwoodcock.me)
      window.dispatchEvent(new CustomEvent('cx-open-quote', { detail: { kind: 'wizard', rootChoice: 'web-3d', subChoice: 'web-app', answers: { 'tipo-app': 'juego' } } }));
      let n = 0; const t = setInterval(() => { const el = document.querySelector('.sc-wrap'); if (el || ++n > 40) clearInterval(t); el?.scrollIntoView({ block: 'center', behavior: 'auto' }); }, 150);
      return;
    }
    const st = decodeShare(window.location.search);
    if (!st) return;
    setCurrency(st.currency);
    setFirstClient(st.firstClient);
    setUrgency(st.urgency);
    setQuantity(st.quantity);
    setServiceId(st.serviceId);
    setVals(st.vals);
    setExtras((st.extras ?? []).filter((e) => SERVICES.some((s) => s.id === e.serviceId)).map((e) => ({
      serviceId: e.serviceId, vals: e.vals, role: 'complemento' as const,
      // solo rótulos conocidos: el enlace lo puede escribir cualquiera
      labelEs: e.labelEs in EXTRA_LABELS_EN ? e.labelEs : NAME_ES_DISPLAY[e.serviceId] ?? e.serviceId,
      notaEs: e.notaEs && e.notaEs in EXTRA_NOTAS_EN ? e.notaEs : undefined,
    })));
  }, []);

  // ciclo 26: "Abrir en el cotizador" (asistente). Si el wizard NO está montado (vista de
  // configuración o catálogo), se deja el destino en history.state y se vuelve al modo
  // guiado: el wizard se hidrata desde ahí al montarse. Si ya está montado, él lo maneja.
  useEffect(() => {
    const onOpen = (e: Event) => {
      const t = (e as CustomEvent).detail as { kind: string; rootChoice?: string; subChoice?: string; answers?: Record<string, Val>; serviceId?: string; vals?: Record<string, Val> };
      if (!t) return;
      if (t.kind === 'config' && t.serviceId) {
        setMode('guided'); setServiceId(t.serviceId); setVals(t.vals ?? {}); setExtras([]);
        pushStep({ cx: 'cotizador', config: t.serviceId });
        window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
        return;
      }
      if (t.kind === 'wizard' && (serviceIdRef.current || modeRef.current !== 'guided')) {
        pushStep({ cx: 'cotizador', level: t.subChoice ? 3 : 2, rootChoice: t.rootChoice, subChoice: t.subChoice, answers: t.answers ?? {} });
        setServiceId(''); setExtras([]); setMode('guided');
        window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      }
    };
    window.addEventListener('cx-open-quote', onOpen);
    return () => window.removeEventListener('cx-open-quote', onOpen);
  }, []);

  // ciclo 30: título de la pestaña y atributo lang del documento en el idioma activo
  // SEO 2026-11-16: en el idioma de la ruta se conserva el <title> que escribió el servidor (el que indexan los buscadores).
  const ssrTitle = useRef<string | null>(null);
  useEffect(() => {
    if (ssrTitle.current === null) ssrTitle.current = document.title;
    document.title = routeLang && lang === routeLang ? ssrTitle.current : lang === 'en' ? '3D project estimator — Alex Woodcock' : 'Cotizador de proyectos 3D — Alex Woodcock';
    document.documentElement.lang = lang;
  }, [lang]);

  // ciclo 27: nivel del wizard (lo emite GuidedWizard) para el botón Atrás global
  const [wizardLevel, setWizardLevel] = useState(1);
  useEffect(() => {
    const on = (e: Event) => setWizardLevel(Number((e as CustomEvent).detail?.level ?? 1));
    window.addEventListener('cx-wizard-level', on);
    return () => window.removeEventListener('cx-wizard-level', on);
  }, []);
  const canGoBack = !!serviceId || mode === 'catalog' || wizardLevel > 1;
  // 2026-12-24: en cada cambio de paso la vista va a su inicio y el foco a su título (stepNav.ts). El asistente avisa con
  // `cx-wizard-step`; se escucha en useLayoutEffect para recibir también el primer aviso (antes de sus useEffect).
  const [wizStep, setWizStep] = useState('goals');
  useLayoutEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ level: number; rootChoice: string; subChoice: string }>).detail;
      setWizStep(d.level === 1 && d.rootChoice !== 'no-se' ? 'goals' : `${d.level}:${d.rootChoice}:${d.subChoice}`);
    };
    window.addEventListener('cx-wizard-step', on);
    return () => window.removeEventListener('cx-wizard-step', on);
  }, []);
  const stepKey = mode === 'catalog' ? 'catalog' : serviceId ? `price:${serviceId}` : `wiz:${wizStep}`;
  const stepNav = useStepNav(stepKey, stepKey === 'wiz:goals');
  const navBack = () => {
    if (serviceId) {
      const st = window.history.state;
      if (st && st.cx === 'cotizador' && st.config !== undefined && window.history.length > 1) window.history.back();
      else { setServiceId(''); setExtras([]); }
      return;
    }
    if (mode === 'catalog') { setMode('guided'); return; }
    window.dispatchEvent(new CustomEvent('cx-wizard-back'));
  };

  /** #15: home real — resetea también al wizard montado (vía homeKey). */
  const [homeKey, setHomeKey] = useState(0);
  const [wizardDraft, setWizardDraft] = useState<{ rootChoice: string; subChoice: string; answers: Record<string, string | number | boolean> } | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const goHome = () => {
    stepNav.home();
    setMode('guided'); setServiceId(''); setVals({}); setExtras([]);
    setUnsure({}); setFirstClient(true); setUrgency('none');
    setWizardDraft(null); setEditOpen(false);
    setHomeKey(k => k + 1);
    if (typeof window !== 'undefined') window.history.pushState({ cx: 'cotizador', level: 1 }, '');
  };

  /** Enlaces de la barra a secciones de la portada: si no está montada (wizard o resultado), vuelve primero al inicio. */
  const goSection = (sel: string) => {
    const go = (n: number) => { const el = document.querySelector(sel); if (el) el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' }); else if (n > 0) setTimeout(() => go(n - 1), 60); };
    if (!document.querySelector(sel)) { goHome(); stepNav.skip(); }   // el desplazamiento lo hace este enlace
    go(25);
  };

  const goSectionRef = useRef(goSection); goSectionRef.current = goSection;
  useEffect(() => {   // botones del chat («Ver todo el trabajo»): solo secciones conocidas
    const on = (e: Event) => { const s = (e as CustomEvent<string>).detail; if (['.cx-show', '#cx-twinsight', '#cx-about', '#cx-goals'].includes(s)) goSectionRef.current(s); };
    window.addEventListener('cx-go-section', on); return () => window.removeEventListener('cx-go-section', on);
  }, []);

  // ciclo 25: cualquier servicio del catálogo (antes solo los 8 de WEB3D → las ramas nuevas no abrían su cotización)
  const svc = SERVICES.find(s => s.id === serviceId);
  // ocultarEnConfig (ciclo 8/WEB-04): la variable existe y su valor viene del
  // wizard vía planWebApp, pero no se muestra en el panel por redundante.
  const variables: ServiceVariable[] = serviceId
    ? (SERVICE_VARIABLES[serviceId]?.variables ?? [])
      .filter(v => !v.ocultarEnConfig)
      .filter(v => !(WIZARD_INFORMED[serviceId] ?? []).includes(v.id)) // ya se preguntó en el wizard (#6)
    : [];
  const tier = useMemo(() => serviceId ? derivarTier(serviceId, vals) : null, [serviceId, vals]);
  // D1 ciclo 2.1: urgencia alineada a docs (+30/+50); descuento lanzamiento −25% se conserva.
  const urgencyPct = urgency === '72h' ? URGENCY_PCT.pronto : urgency === '24h' ? URGENCY_PCT.critico : 0;
  const quoteOpts = useMemo(() => ({
    firstClientLaunch: firstClient, batchUnits: quantity > 1 ? quantity : undefined, urgencyPct,
  }), [firstClient, quantity, urgencyPct]);
  const quote = useMemo(() => {
    if (!svc || !tier) return null;
    // ciclo 21: motor continuo — cada variable mueve el precio (DESPACHO-11 LAB-C1)
    try { return computeQuoteContinuous(svc.id, vals, currency, quoteOpts); } catch { return null; }
  }, [svc, tier, vals, currency, quoteOpts]);

  /** Aplica el plan del wizard: principal en configuración, resto como líneas extra. */
  /** Ciclo 17 — visor del precio: plan EN VIVO del wizard (antes de aplicar)
   *  derivado con el mismo motor y mismo math de bundle que totalProyecto. */
  const [livePlan, setLivePlan] = useState<WizardQuotePlan | null>(null);
  const liveQuote = useMemo(() => {
    if (!livePlan) return null;
    const principal = livePlan.picks[0];
    if (!principal) return null;
    try {
      const q = computeQuoteContinuous(principal.serviceId, principal.vals, currency, quoteOpts);
      if (!q) return null;
      const extrasQ = livePlan.picks.slice(1).map(p2 => {
        return computeQuoteContinuous(p2.serviceId, p2.vals, currency, quoteOpts);
      }).filter((x): x is NonNullable<typeof x> => x !== null);
      const rawMin = q.totalMin + extrasQ.reduce((a, e) => a + e.totalMin, 0);
      const rawMax = q.totalMax + extrasQ.reduce((a, e) => a + e.totalMax, 0);
      const n = 1 + extrasQ.length;
      const bundleLive = bundlePct(n, 0); // urgencia aùn sin preguntar en el wizard
      if (bundleLive === 0) return { min: rawMin, max: rawMax };
      const card = getRateCard(currency);
      const step = card.roundStep(rawMin);
      const factor = 1 - bundleLive / 100;
      return { min: Math.max(Math.floor((rawMin * factor) / step) * step, card.minProject), max: Math.ceil((rawMax * factor) / step) * step };
    } catch { return null; }
  }, [livePlan, currency, quoteOpts]);

  const applyPlan = (plan: WizardQuotePlan, answers?: Record<string, string | number | boolean>) => {
    const principal = plan.picks[0];
    if (!principal) return;
    setServiceId(principal.serviceId);
    setVals(principal.vals);
    setExtras(plan.picks.slice(1));
    setWizardDraft({ rootChoice: plan.rootChoice, subChoice: plan.subChoice, answers: answers ?? {} });
    setCanEditDetails(true);
  };

  /** Cotización de cada complemento del wizard. */
  const extraQuotes = useMemo(() => extras.map(p => {
    try {
      const t = derivarTier(p.serviceId, p.vals);
      const q = computeQuoteContinuous(p.serviceId, p.vals, currency, quoteOpts);
      return q ? { pick: p, tier: t, quote: q } : null;
    } catch { return null; }
  }).filter((x): x is NonNullable<typeof x> => x !== null), [extras, currency, quoteOpts]);

  // D2 ciclo 2.1: bundle por agrupar servicios (no acumula con urgencia).
  const numServicios = 1 + extraQuotes.length;
  const bundle = bundlePct(numServicios, urgencyPct);

  const totalProyecto = extraQuotes.length > 0 && quote
    ? (() => {
      const rawMin = quote.totalMin + extraQuotes.reduce((a, e) => a + e.quote.totalMin, 0);
      const rawMax = quote.totalMax + extraQuotes.reduce((a, e) => a + e.quote.totalMax, 0);
      if (bundle === 0) return { min: rawMin, max: rawMax };
      const card = getRateCard(currency);
      const step = card.roundStep(rawMin);
      const factor = 1 - bundle / 100;
      return { min: Math.max(Math.floor((rawMin * factor) / step) * step, card.minProject), max: Math.ceil((rawMax * factor) / step) * step };
    })()
    : null;

  // D5 ciclo 2.1: esquema de pago sugerido según el total (piso del rango).
  const pagoSugerido = quote ? esquemaPago(totalProyecto ? totalProyecto.min : quote.totalMin, currency) : null;

  // ── Ciclo 11: estado compartible + ID corto + URL pública con estado.
  // La URL de compartición SIEMPRE apunta a BRAND.quoteUrl (nunca a
  // window.location, para no filtrar el dominio del dev). ──
  const shareState: ShareState = useMemo(
    () => ({ serviceId, vals, currency, firstClient, urgency, quantity, ...(extras.length ? { extras: extras.map(({ serviceId: id, vals: v, labelEs, notaEs }) => ({ serviceId: id, vals: v, labelEs, notaEs })) } : {}) }),
    [serviceId, vals, currency, firstClient, urgency, quantity, extras],
  );
  // La pantalla de precio guarda su estado en la entrada del historial: recargar o volver con Atrás la recupera entera.
  useEffect(() => {
    const h = window.history.state;
    if (!serviceId || h?.cx !== 'cotizador' || h.config !== serviceId) return;
    const first = (h.plan as WizardQuotePlan | undefined)?.picks?.[0];
    const plan: WizardQuotePlan = {
      rootChoice: wizardDraft?.rootChoice ?? h.plan?.rootChoice ?? '', subChoice: wizardDraft?.subChoice ?? h.plan?.subChoice ?? '',
      picks: [{ role: 'principal', labelEs: '', ...(first ?? {}), serviceId, vals }, ...extras],
    };
    window.history.replaceState({ ...h, plan, draft: wizardDraft ?? h.draft, opts: { urgency, quantity, firstClient, currency } }, '');
  }, [serviceId, vals, extras, wizardDraft, urgency, quantity, firstClient, currency]);
  const qId = useMemo(() => (svc ? quoteId(shareState) : ''), [svc, shareState]);
  const shareUrl = useMemo(
    // 2026-12-23: en inglés se comparte la ruta inglesa (antes el destinatario abría la página en español)
    () => { const base = `${BRAND.quoteUrl}${lang === 'en' ? 'en/' : ''}`; return svc ? `${base}?${encodeShare(shareState)}` : base; },
    [svc, shareState, lang],
  );

  // Ciclo 10 — regla de entrega con extras (extraída del aside para
  // reusarla en el desglose): lo MÁS CONSERVADOR de cada extremo —
  // min = el mayor de los mínimos, max = el mayor de los máximos.
  // ciclo 44c: el plazo sale de las HORAS (una persona, servicios en serie): Σ horas ÷ horas/día + revisión;
  // la urgencia sube el ritmo (12 h/día) y «crítico» quita la espera de revisión
  const entregaDias = useMemo<[number, number] | null>(() => {
    if (!quote) return null;
    if (svc?.id === 'RET-01') return null;   // el retainer es mensual, no tiene fecha de entrega
    const hMin = quote.hoursMin + extraQuotes.reduce((a, e) => a + e.quote.hoursMin, 0);
    const hMax = quote.hoursMax + extraQuotes.reduce((a, e) => a + e.quote.hoursMax, 0);
    return deliveryDays(hMin, hMax, urgencyPct);
  }, [quote, svc, extraQuotes, urgencyPct]);

  // Ciclo 11: respuestas clave del wizard (nivel de detalle, piezas, acabados)
  // para la línea "Config: ..." del desglose — solo si existen. (WP3: lógica pura en cfgBitsFor, con EN limpio.)
  const cfgBits = useMemo(() => cfgBitsFor(wizardDraft?.answers, wizardDraft?.subChoice, lang), [wizardDraft, lang]);

  const svcName = svc ? (lang === 'en' ? CATALOG_EN[svc.id]?.name ?? svc.nameEs : NAME_ES_DISPLAY[svc.id] ?? svc.nameEs) : '';
  // ── Ciclo 11: DESGLOSE EXACTO para el deep link de WhatsApp (y email) y ciclo 41: cotización FORMAL (PDF de una
  // página, WhatsApp y correo con el mismo contenido). WP3: ambos se arman con funciones puras (buildSummary /
  // buildFormalQuote, arriba) para poder comprobar por test que en EN no hay palabras en español. ──
  const quoteCtx = useMemo<QuoteCtx | null>(() => {
    if (!svc || !quote || !tier) return null;
    return { svc, quote, tier, lang, currency, urgency, urgencyPct, firstClient, bundle, numServicios, vals, qId, svcName, extraQuotes, totalProyecto, entregaDias, pagoSugerido, shareUrl, cfgBits };
  }, [svc, quote, tier, lang, currency, urgency, urgencyPct, firstClient, bundle, numServicios, vals, qId, svcName, extraQuotes, totalProyecto, entregaDias, pagoSugerido, shareUrl, cfgBits]);
  const summary = useMemo(() => (quoteCtx ? buildSummary(quoteCtx) : ''), [quoteCtx]);
  const formal = useMemo<FormalQuote | null>(() => (quoteCtx ? buildFormalQuote(quoteCtx) : null), [quoteCtx]);
  /** Id para el LeadForm: solo [A-Za-z0-9_-], máx. 32 (contrato del worker). */
  const leadId = useMemo(() => qId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32), [qId]);
  // Analítica barata (P1-1): `cx-view-price` al abrir el resultado de un servicio (una vez por servicio y vista). Sin datos personales.
  const viewedPriceFor = useRef('');
  useEffect(() => {
    if (!svc || !quote) { viewedPriceFor.current = ''; return; }
    if (viewedPriceFor.current === svc.id) return;
    viewedPriceFor.current = svc.id;
    try { window.dispatchEvent(new CustomEvent('cx-view-price', { detail: { serviceId: svc.id, currency } })); } catch { /* sin DOM */ }
  }, [svc, quote, currency]);


  return (
    <div className="cx-root" data-theme={theme} style={{ minHeight: '100vh', background: 'var(--cx-bg)', position: 'relative' }}>
      {/* ciclo 24: fondo WebGL de cubos retirado del montaje (canvas a pantalla completa
          renderizando oculto); el fondo es la retícula CSS de cotizador-brand.css. */}
      <a className="cx-skip" href="#contenido" data-noprint>{lang === 'es' ? 'Saltar al contenido' : 'Skip to content'}</a>
      {/* ciclo 27: en móvil la barra no es fija → Atrás flotante (simétrico al botón del chat) */}
      {canGoBack && <button type="button" onClick={navBack} className="cx-navback-float" data-noprint aria-label={lang === 'es' ? 'Atrás' : 'Back'}>←</button>}
      {/* ciclo 24: asistente con cotización real, montado en toda la página (antes solo en DirectCotizador, que no se usa) */}
      {/* 2026-12-23: en <body>, por encima de la capa 3D del hero (dentro de .cx-root el dron se dibujaba sobre el chat) */}
      {chatHost && createPortal(<div className="cx-root cx-chat-host" data-theme={theme} data-noprint>
      <CotizadorChat
        section={svc ? 'variables' : livePlan?.picks[0] ? 'variables' : 'inicio'}
        serviceName={svc ? (lang === 'en' ? CATALOG_EN[svc.id]?.name ?? svc.nameEs : NAME_ES_DISPLAY[svc.id] ?? svc.nameEs) : livePlan?.picks[0] ? (lang === 'en' ? EXTRA_LABELS_EN[livePlan.picks[0].labelEs] ?? SERVICE_ROOTS_EN_LABEL(livePlan.picks[0].serviceId) ?? livePlan.picks[0].labelEs : livePlan.picks[0].labelEs) : undefined}
        serviceId={svc ? svc.id : livePlan?.picks[0]?.serviceId}
        vals={svc ? vals : livePlan?.picks[0]?.vals}
        currency={currency}
        lang={lang}
        totalRange={quote ? `${quote.totalMin}–${quote.totalMax} ${currency}` : undefined}
        contactEmail={BRAND.contactEmail}
      />
      </div>, document.body)}
      <style>{`
        .cx-root {
          --cx-bg: #f4f6f9;
          --cx-card: rgba(255,255,255,0.86);
          --cx-card-solid: #ffffff;
          --cx-tile: #eaeef3;
          --cx-text: #0e1726;
          --cx-muted: #556070;
          --cx-faint: #5f6b7a;   /* WP3 P1-11: antes #8792a2 (2,91:1); ahora ≥ 4,5:1 sobre fondo, tarjeta y baldosa (ver cotizador-brand.css) */
          --cx-ok: #0f7b3d;
          --cx-border: rgba(14,23,38,0.09);
          --cx-border-strong: rgba(14,23,38,0.17);
          --cx-soft: rgba(14,23,38,0.06);
          --cx-accent: #c4400d;
          --cx-accent-hover: #a3350a;
          --cx-accent-soft: rgba(196,64,13,0.09);
          --cx-accent-border: rgba(196,64,13,0.30);
          --cx-shadow-card: 0 1px 2px rgba(14,23,38,0.05), 0 10px 28px -14px rgba(14,23,38,0.14);
          --cx-shadow-hover: 0 2px 4px rgba(14,23,38,0.05), 0 20px 44px -20px rgba(196,64,13,0.38);
          --cx-shadow-knob: 0 2px 8px rgba(14,23,38,0.18);
          --cx-obj-shadow: rgba(14,23,38,0.16);
          --cx-on-accent: #ffffff;
          --cx-accent-2: #f59e0b;
          --cx-glow: rgba(196,64,13,0.09);
          --cx-glow-2: rgba(3,105,161,0.07);
          --cx-grid: rgba(14,23,38,0.045); --cx-signal: #0369a1; --cx-signal-soft: rgba(3,105,161,0.08);
        
        }
        /* Blindaje ciclo 10b: las variables oscuras aplican si html ya sabe el
           tema (script inline) aunque el data-theme del div llegue tarde. */
        html[data-cx-theme='dark'] .cx-root, .cx-root[data-theme='dark'] {
          --cx-bg: #0a0b0d;
          --cx-card: rgba(20,22,26,0.78);
          --cx-card-solid: #14161a;
          --cx-tile: #1c1f24;
          --cx-text: #f2f3f5;
          --cx-muted: #9aa1ab;
          --cx-faint: #868d98;   /* WP3 P1-11: antes #6c737e (3,79:1 sobre tarjeta) */
          --cx-ok: #34d399;
          --cx-border: rgba(242,243,245,0.08);
          --cx-border-strong: rgba(242,243,245,0.16);
          --cx-soft: rgba(242,243,245,0.08);
          --cx-accent: #ff7a3d;
          --cx-accent-hover: #ff9566;
          --cx-accent-soft: rgba(255,122,61,0.12);
          --cx-accent-border: rgba(255,122,61,0.38);
          --cx-shadow-card: 0 1px 0 rgba(242,243,245,0.03) inset, 0 12px 32px -16px rgba(0,0,0,0.8);
          --cx-shadow-hover: 0 1px 0 rgba(242,243,245,0.05) inset, 0 24px 48px -22px rgba(255,122,61,0.30);
          --cx-shadow-knob: 0 2px 8px rgba(0,0,0,0.6);
          --cx-obj-shadow: rgba(0,0,0,0.7);
          --cx-on-accent: #1a0a02;
          --cx-accent-2: #ffb547;
          --cx-glow: rgba(255,122,61,0.11);
          --cx-glow-2: rgba(103,212,255,0.06);
          --cx-grid: rgba(242,243,245,0.04); --cx-signal: #67d4ff; --cx-signal-soft: rgba(103,212,255,0.10);
        
        }
        * { box-sizing: border-box; }
        body { margin: 0; font-family: 'Inter', -apple-system, 'Segoe UI', system-ui, sans-serif; }
        @media (max-width: 768px) { .cx-desktop-only { display: none !important; } }
        @media (max-width: 768px) {
          /* ciclo 12 — NAV móvil: los switches envuelven en vez de desbordar
             (scrollWidth <= innerWidth) y todo botón del nav alcanza 40px de
             alto táctil (antes: 17-32px). El !important solo vence al inline. */
          .cx-nav { flex-wrap: wrap; row-gap: 8px !important; padding: 14px 16px !important; }
          .cx-nav-right { flex-wrap: wrap; justify-content: flex-end; row-gap: 6px !important; }
          .cx-nav button { min-height: 40px; min-width: 40px; }
          .cx-nav-right button { min-height: 40px; }
          /* back-links ("← Atrás", "← Cambiar servicio") con área táctil 40px */
          .cx-back { min-height: 40px; }
          /* chips de filtro del catálogo: 35px -> 40px de alto táctil */
          .cx-chip { min-height: 40px; }
          /* enlaces secundarios y botón fantasma: >=40px de alto táctil */
          .cx-protolink { min-height: 40px; }
          .cx-softbtn { min-height: 40px; }
        }
        /* ciclo 12 — pantallas táctiles en layout desktop (teléfono landscape,
           tablet): el nav mantiene el mínimo táctil de 40px; el mouse de
           escritorio no se ve afectado (pointer: fine). */
        @media (pointer: coarse) {
          .cx-nav button { min-height: 40px; min-width: 40px; }
        }
        /* ciclo 12 — más aire lateral en móviles estrechos (360px): menos
           padding del contenedor de contenido, sin tocar desktop. */
        @media (max-width: 640px) {
          .cx-content { padding: 0 16px; }
        }
        @media (min-width: 769px) { .cx-grid { grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)) !important; max-width: 1200px !important; } }
        /* ciclo 11 — PRINT/PDF limpio: documento 1-2 páginas con fondo blanco,
           tipografía negra, panel de cotización a ancho completo y cabecera
           propia (id + fecha + enlace con estado). Se oculta nav, fondo WebGL,
           wizard, CTA y todo [data-noprint]. */
        @media print {
          [data-noprint] { display: none !important; }
          body { background: #fff !important; }
          .cx-webgl-bg { display: none !important; }
          .cx-root { background: #fff !important; --cx-text: #000; --cx-muted: #555; --cx-faint: #666; --cx-ok: #0f7b3d; --cx-card: #fff; --cx-card-solid: #fff; --cx-tile: #f5f5f7; --cx-accent: #c4400d; }
          .cx-root * { text-shadow: none !important; box-shadow: none !important; }
          .cx-content { max-width: 100% !important; padding: 0 !important; }
          .cx-result { max-width: none !important; padding: 0 !important; }
          .cx-print-header { display: flex !important; flex-direction: column; gap: 2px; margin: 0 0 14px; font-size: 13px; color: #000; }
          .cx-print-header strong { font-size: 16px; }
          .cx-prototype-link { color: #000 !important; }
        }
        .cx-content { position: relative; z-index: 1; max-width: 1280px; margin: 0 auto; padding: 0 24px; }
        @media (min-width: 1440px) { .cx-content { max-width: 1400px; } }
      `}</style>

      {/* NAV minimal — ciclo 12: clases cx-nav/cx-nav-right para que en móvil
          los switches envuelvan a una segunda línea en vez de desbordar el
          viewport (425px de grupo no caben en 360-430px). */}
      <nav ref={navRef} data-noprint className="cx-nav nav-show" style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '20px 32px', position: 'relative', zIndex: 2,
        borderBottom: '1px solid var(--cx-border)',
      }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {/* ciclo 27: Atrás SIEMPRE visible en la barra superior (deshabilitado en el inicio) */}
          {canGoBack && <button onClick={navBack} className="cx-navback" aria-label={lang === 'es' ? 'Atrás' : 'Back'} title={lang === 'es' ? 'Atrás' : 'Back'}>←</button>}
          <button onClick={goHome} className="cx-home" aria-label={lang === 'es' ? 'Inicio' : 'Home'} title={lang === 'es' ? 'Inicio' : 'Home'}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, borderRadius: '50%', background: 'var(--cx-tile)', border: 'none', cursor: 'pointer', color: 'var(--cx-text)' }}>
            <HomeIcon size={16} />
          </button>
          {/* ciclo 33: monograma AW (W con la barra de la A) + logotipo; la intro aterriza aquí */}
          <button onClick={goHome} className="cx-brand" aria-label={BRAND.name}
            style={{ color: 'var(--cx-text)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            {/* ciclo 34: sin monograma hasta que se decida la marca (exploración en curso) */}
            <span ref={brandSrcRef} className={brandPos ? 'cx-brand-src' : undefined} onMouseEnter={() => setBrandHover(true)} onMouseLeave={() => setBrandHover(false)} style={{ display: 'inline-flex' }}>
              <BrandLockup state={brandWide || (brandHover && window.innerWidth > 768) ? 'name' : 'mark'} height={13} />
            </span>
            {brandPos && createPortal(
              <span className="cx-brand-neg" data-noprint aria-hidden="true" style={{ left: brandPos.l, top: brandPos.t }}>
                <BrandLockup state={brandWide || (brandHover && window.innerWidth > 768) ? 'name' : 'mark'} height={13} />
              </span>, document.body)}
          </button>
        </div>
        <button type="button" className="cx-nav-menu" aria-expanded={navOpen} aria-controls="cx-nav-right" onClick={() => setNavOpen((o) => !o)}
          aria-label={lang === 'es' ? (navOpen ? 'Cerrar menú' : 'Abrir menú') : (navOpen ? 'Close menu' : 'Open menu')}>
          <span>{lang === 'es' ? 'Menú' : 'Menu'}</span><i aria-hidden="true" />
        </button>
        <div id="cx-nav-right" className={`cx-nav-right${navOpen ? ' open' : ''}`} onClick={(e) => { if ((e.target as HTMLElement).closest('button')) setNavOpen(false); }} style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          {/* ciclo 41: «Cotizar» y «Catálogo» retirados de la barra (decisión del usuario) */}
          {/* 2026-12-23: portafolio — TwinSight es el enlace principal */}
          <div className="pf-nav">
            <a className="main" href={lang === 'en' ? `${BRAND.prototypeUrl}en/` : BRAND.prototypeUrl} target="_blank" rel="noopener">TwinSight <span aria-hidden="true">&nbsp;↗</span><span className="pf-sr">{lang === 'es' ? ' (se abre en una pestaña nueva)' : ' (opens in a new tab)'}</span></a>
            <a href={lang === 'en' ? 'https://alexwoodcock.me/en/' : 'https://alexwoodcock.me/'}>{lang === 'es' ? 'Portafolio' : 'Portfolio'}</a>
            <button type="button" onClick={() => goSection('.cx-show')}>{lang === 'es' ? 'Trabajo' : 'Work'}</button>
            <button type="button" onClick={() => goSection('#cx-about')}>{lang === 'es' ? 'Sobre mí' : 'About'}</button>
          </div>
          {/* Tema claro/oscuro */}
          <button onClick={toggleTheme} aria-label={theme === 'dark' ? (lang === 'en' ? EN.a11y.lightMode : 'Modo claro') : (lang === 'en' ? EN.a11y.darkMode : 'Modo oscuro')}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, borderRadius: '50%', background: 'var(--cx-tile)', border: 'none', cursor: 'pointer', color: 'var(--cx-text)' }}>
            <ThemeIcon dark={theme === 'dark'} />
          </button>
          {/* Idioma */}
          <div role="group" aria-label={lang === 'en' ? EN.a11y.language : 'Idioma'} style={{ display: 'inline-flex', borderRadius: 999, overflow: 'hidden', border: '1px solid var(--cx-border-strong)' }}>
            {(['es', 'en'] as Lang[]).map(l => (
              <button key={l} onClick={() => setLang(l)} aria-pressed={lang === l} lang={l}
                style={{
                  padding: '6px 14px', fontFamily: 'inherit', fontWeight: 600, fontSize: 14, border: 'none', cursor: 'pointer',
                  background: lang === l ? 'var(--cx-accent)' : 'transparent',
                  color: lang === l ? 'var(--cx-on-accent)' : 'var(--cx-muted)',
                }}>{l.toUpperCase()}</button>
            ))}
          </div>
          {/* Moneda */}
          <div role="group" aria-label={lang === 'en' ? EN.a11y.currency : 'Moneda'} style={{ display: 'inline-flex', borderRadius: 999, overflow: 'hidden', border: '1px solid var(--cx-border-strong)' }}>
            {(['COP', 'USD'] as Currency[]).map(c => (
              <button key={c} onClick={() => pickCurrency(c)}
                aria-pressed={currency === c}
                // ciclo 23: COP y USD son MERCADOS distintos (contrato nacional vs internacional), no una conversión
                title={marketNote(c, lang)}
                style={{
                  padding: '6px 14px', fontFamily: 'inherit', fontWeight: 600, fontSize: 14, border: 'none', cursor: 'pointer',
                  background: currency === c ? 'var(--cx-accent)' : 'transparent',
                  color: currency === c ? 'var(--cx-on-accent)' : 'var(--cx-muted)',
                }}>{c}</button>
            ))}
          </div>
        </div>
      </nav>

      <main id="contenido" tabIndex={-1} className="cx-content">
        {/* ═══ MODO GUIADO ═══ */}
        {mode === 'guided' && !svc && <GuidedWizard onComplete={applyPlan} onProgress={setLivePlan} lang={lang} homeSignal={homeKey}
          priceSlot={wizardLevel === 3 && liveQuote ? <PriceBar min={liveQuote.min} max={liveQuote.max} currency={currency} lang={lang} /> : null} />}

        {/* ═══ CICLO 17 — VISOR DEL PRECIO (sticky, solo modo guiado) ═══ */}
        {/* ciclo 32 (decisión del usuario): la barra fija de "Inversión estimada" ya NO se muestra al
            abrir un servicio — tapaba el contenido (casos, presentación, minijuego) y adelantaba el precio
            antes de que el cliente viera el trabajo. El precio aparece en "Ver precio estimado".
            PriceBar se conserva por si se reutiliza. */}
        {false && mode === 'guided' && !svc && liveQuote && (
          <PriceBar min={liveQuote!.min} max={liveQuote!.max} currency={currency} lang={lang} />
        )}

        {/* ═══ PRECIO (modo guiado, con servicio) — 2026-12-24: una sola columna: servicio, precio, plazo, urgencia,
            UN botón principal; el resto (correo, qué incluye, pago, ajustes, quién hay detrás) plegado ═══ */}
        {mode === 'guided' && svc && (
          <section className="cx-result" data-step>
            <button type="button" onClick={navBack} data-noprint className="cx-back"
              style={{ fontWeight: 600, color: 'var(--cx-accent)' }}>
              {lang === 'es' ? '← Cambiar servicio' : EN.changeService}
            </button>
            <p className="cx-stepno" data-noprint>{lang === 'es' ? 'Paso 3 de 3 · Tu precio' : 'Step 3 of 3 · Your price'}</p>
            <h1 data-step-title tabIndex={-1} className="cx-lt-title cx-res-title">{lang === 'en' ? (CATALOG_EN[svc.id]?.name ?? svc.nameEs) : NAME_ES_DISPLAY[svc.id] ?? svc.nameEs}</h1>

            {quote && tier ? (
              <>
                <div className="cx-res-block cx-res-quote">
                  {/* ciclo 11: cabecera SOLO visible en el PDF impreso — id de la cotización + fecha + enlace con estado */}
                  <div className="cx-print-header" style={{ display: 'none' }}>
                    <strong>{lang === 'es' ? 'Cotización' : 'Quote'} {qId} — {BRAND.name}</strong>
                    <span>{typeof window !== 'undefined' ? new Date().toLocaleDateString(lang === 'es' ? 'es-CO' : 'en-US') : ''}</span>
                    <span>{shareUrl}</span>
                  </div>
                  {/* ciclo 10 — precio grande: con extras es EL RANGO DEL PROYECTO (principal + extras, ya con bundle);
                      el nivel solo se muestra para un servicio sin extras. ciclo 39: mismas animaciones del visor */}
                  {extraQuotes.length > 0 && totalProyecto ? (
                    <PriceHero label={lang === 'en' ? EN.yourProject(numServicios) : `Tu proyecto · ${numServicios} servicios`} min={totalProyecto.min} max={totalProyecto.max} currency={currency} lang={lang} />
                  ) : (
                    <PriceHero label={lang === 'en'
                      ? `${EN.tierNames[tier] ?? tier} ${EN.tierWord}`
                      : `Nivel ${tier === 'XS' ? 'esencial' : tier === 'S' ? 'estándar' : tier === 'M' ? 'profesional' : tier === 'L' ? 'premium' : 'máximo'}`}
                      min={quote.totalMin} max={quote.totalMax} currency={currency} lang={lang} />
                  )}
                  {firstClient && LAUNCH_DISCOUNT.activo && <p className="cx-launch-note cx-res-note">{launchPriceNote(lang)}</p>}
                  <p className="cx-deliv cx-res-deliv">
                    <span>{lang === 'es' ? 'Entrega' : EN.delivery}</span>
                    <strong>{entregaDias ? `${entregaDias[0] === entregaDias[1] ? entregaDias[0] : `${entregaDias[0]}–${entregaDias[1]}`} ${lang === 'en' ? 'business days' : 'días hábiles'}` : '—'}</strong>
                  </p>
                  <p className="cx-res-valid">{validityNote(lang, firstClient)}</p>

                  {svc.id === 'RND-01' && String(vals.pipelineImagen ?? '').startsWith('Solo IA') && (
                    <p className="cx-res-hint">{lang === 'es' ? 'Este precio es para imágenes generadas con IA, sin modelo 3D. Si necesitas medidas y materiales exactos, cámbialo en «Ajustar detalles».' : 'This price is for AI-generated images, with no 3D model. If you need exact dimensions and materials, change it under “Adjust details”.'}</p>
                  )}

                  <div className="cx-urg" data-noprint role="group" aria-label={lang === 'es' ? 'Urgencia' : 'Urgency'}>
                    {([['none', lang === 'es' ? 'Normal' : EN.urgency.normal], ['72h', lang === 'es' ? 'Pronto +30%' : EN.urgency.soon], ['24h', lang === 'es' ? 'Crítico +50%' : EN.urgency.critical]] as const).map(([id, label]) => (
                      <button key={id} type="button" aria-pressed={urgency === id} onClick={() => setUrgency(id as Urgency)}
                        style={{ background: urgency === id ? 'var(--cx-accent-soft)' : 'transparent' }}>{label}</button>
                    ))}
                  </div>
                  {urgencyPct > 0 && ((firstClient && LAUNCH_DISCOUNT.activo) || bundlePct(numServicios, 0) > 0) && (
                    <p className="cx-res-hint">
                      {firstClient && LAUNCH_DISCOUNT.activo && (lang === 'es' ? `El +${urgencyPct} % se calcula sobre el precio de lista, antes del descuento. ` : `The +${urgencyPct}% is worked out on the list price, before the discount. `)}
                      {bundlePct(numServicios, 0) > 0 && (lang === 'es' ? `Con urgencia no se aplica el −${bundlePct(numServicios, 0)} % por agrupar servicios.` : `Rush work does not get the −${bundlePct(numServicios, 0)}% bundle discount.`)}
                    </p>
                  )}
                  {/* P1-6: el interruptor se conserva pero oculto (SHOW_LAUNCH_TOGGLE); la oferta se explica junto al precio */}
                  {SHOW_LAUNCH_TOGGLE && (
                  <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 16, cursor: 'pointer' }}>
                    <button type="button" role="switch" aria-checked={firstClient} className="cx-switch"
                      aria-label={`${lang === 'es' ? 'Descuento lanzamiento' : EN.a11y.launchDiscount} −${LAUNCH_DISCOUNT.defaultPct}%`}
                      onClick={() => setFirstClient(!firstClient)}
                      style={{ width: 44, height: 26, borderRadius: 13, background: firstClient ? 'var(--cx-accent)' : 'var(--cx-border-strong)', position: 'relative', flexShrink: 0, border: 'none', padding: 0, cursor: 'pointer' }}>
                      <div style={{ position: 'absolute', top: 2, left: firstClient ? 20 : 2, width: 22, height: 22, borderRadius: '50%', background: 'var(--cx-card-solid)', boxShadow: '0 1px 3px rgba(0,0,0,0.2)', transition: 'left 0.25s' }} />
                    </button>
                    <span style={{ fontSize: 14, color: 'var(--cx-muted)' }}>{lang === 'es' ? 'Descuento lanzamiento' : 'Launch discount'} −{LAUNCH_DISCOUNT.defaultPct}%</span>
                  </label>
                  )}
                </div>

                <div data-noprint className="cx-res-block cx-ctawrap">
                  {/* P0-2 (WP3 monta lo que entregó WP2): formulario de captura con el resumen formal, el enlace con estado y el id */}
                  <QuoteCta summary={summary} url={shareUrl} lang={lang} formal={formal} quoteId={qId}
                    mailPanel={leadId && summary ? <LeadForm summary={formal ? formalText(formal, 'email') : summary} url={shareUrl} lang={lang} quoteId={leadId} /> : null} />
                </div>
              </>
            ) : (
              <p className="cx-res-block" style={{ color: 'var(--cx-muted)', fontSize: 16, textAlign: 'center' }}>{lang === 'es' ? 'Configura las variables para ver el precio' : EN.configurePrice}</p>
            )}

            <div className="cx-res-block cx-res-folds">
              {quote && tier && (
                <>
                  <details className="cx-fold cx-incl">
                    <summary>{lang === 'es' ? 'Qué incluye' : "What's included"}</summary>
                    <div className="cx-fold-body">
                      {quote.entregables.length > 0 && (
                        <ul>
                          {(lang === 'en' ? (CATALOG_EN[svc.id]?.entregables ?? quote.entregables) : quote.entregables).slice(0, 4).map((e: string) => (
                            <li key={e}><span style={{ color: 'var(--cx-signal)' }} aria-hidden="true">✓</span> {lang === 'en' ? e : esDisplay(e)}</li>
                          ))}
                        </ul>
                      )}
                      {extraQuotes.length > 0 && (
                        <div>
                          <strong>{lang === 'es' ? 'Tu proyecto también incluye' : EN.alsoIncludes}</strong>
                          {extraQuotes.map(e => (
                            <div key={e.pick.serviceId} className="cx-res-extra">
                              <span>{pickLabel(e.pick, lang)}</span>
                              <strong style={{ whiteSpace: 'nowrap' }}>{fmt(currency, e.quote.totalMin)}–{fmt(currency, e.quote.totalMax)}</strong>
                              <span className="cx-fold-muted" style={{ flexBasis: '100%' }}>{extraServiceName(e.pick.serviceId, e.quote.serviceName, lang)} · {lang === 'en' ? EN.level : 'nivel'} {e.tier}{pickNota(e.pick, lang) ? ` · ${pickNota(e.pick, lang)}` : ''}</span>
                            </div>
                          ))}
                          {bundle > 0 && (
                            <p className="cx-fold-muted" style={{ color: 'var(--cx-ok)', marginTop: 8 }}>
                              {lang === 'es' ? `Incluye −${bundle}% por agrupar ${numServicios} servicios` : EN.bundleLine(bundle, numServicios)}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </details>
                  {/* D3+D5 ciclo 2.1: rondas incluidas y esquema de pago sugerido */}
                  <details className="cx-fold cx-pay">
                    <summary>{lang === 'es' ? 'Forma de pago y plazo' : 'Payment and timing'}</summary>
                    <div className="cx-fold-body">
                      {pagoSugerido && <p><strong>{lang === 'es' ? 'Pago sugerido:' : EN.paymentSuggested}</strong> {lang === 'en' ? EN.pago[pagoSugerido] ?? pagoSugerido : pagoSugerido}</p>}
                      <p>{lang === 'es' ? RONDAS_NOTA : EN.rondas}</p>
                      {entregaDias && <p>
                        {lang === 'en'
                          ? (urgencyPct ? `Priority pace: ${JORNADA.horasDiaMax} h/day${urgencyPct >= 50 ? ', same-day reviews' : ''}.` : `${JORNADA.horasDia} h/day + ${JORNADA.diasRevision} review days. "Rush" speeds it up to ${JORNADA.horasDiaMax} h/day.`)
                          : (urgencyPct ? `Ritmo prioritario: ${JORNADA.horasDiaMax} h/día${urgencyPct >= 50 ? ', revisiones el mismo día' : ''}.` : `${JORNADA.horasDia} h/día + ${JORNADA.diasRevision} días de revisión. «Pronto» lo acelera a ${JORNADA.horasDiaMax} h/día.`)}
                      </p>}
                      <p className="cx-fold-muted">{currency} · {marketNote(currency, lang)}</p>
                    </div>
                  </details>
                </>
              )}

              {/* #6: 'Editar detalles' (menú anterior con las respuestas) + ajustes que el wizard no pregunta */}
              {(variables.length > 0 || (canEditDetails && wizardDraft)) && (
                <details className="cx-fold" data-noprint open={!quote || editOpen || undefined}>
                  <summary>{lang === 'es' ? 'Ajustar detalles' : 'Adjust details'}</summary>
                  <div className="cx-fold-body">
                    {/* P1-8 (WP3): el rango acompaña mientras se ajustan los controles (aria-hidden: el precio grande ya se anuncia) */}
                    {quote && variables.length > 0 && (
                      <div className="cx-m-price" aria-hidden="true">
                        <span className="cx-m-price-label">{lang === 'es' ? 'Inversión estimada' : 'Estimated investment'}</span>
                        <strong className="cx-m-price-range">
                          {(() => { const r = totalProyecto ?? { min: quote.totalMin, max: quote.totalMax }; return r.max > r.min ? `${fmt(currency, r.min)} – ${fmt(currency, r.max)}` : fmt(currency, r.min); })()}
                        </strong>
                        <span className="cx-m-price-cur">{currency}</span>
                      </div>
                    )}
                    {canEditDetails && wizardDraft && (
                      editOpen ? (
                        <WizardEditInline
                          rootChoice={wizardDraft.rootChoice}
                          subChoice={wizardDraft.subChoice}
                          initialAnswers={wizardDraft.answers}
                          lang={lang}
                          onApply={(answers) => {
                            const plan = planFromTreeAnswers(wizardDraft.rootChoice, wizardDraft.subChoice, answers);
                            applyPlan(plan, answers);
                          }}
                          onClose={() => setEditOpen(false)}
                        />
                      ) : (
                        <button type="button" className="cx-res-link"
                          onClick={() => { if (typeof window !== 'undefined' && window.history.state?.config !== undefined) window.history.back(); else setEditOpen(true); }}>
                          <GearIcon size={16} />&nbsp;{lang === 'es' ? 'Editar detalles' : 'Edit details'}
                        </button>
                      )
                    )}
                    {variables.length > 0 && (
                      <div className="cx-res-vars">
                        {variables.map(v => (
                          <VariableControl key={v.id} v={v} value={vals[v.id]} lang={lang} serviceId={serviceId}
                            onValue={(n) => { setVals(p => ({ ...p, [v.id]: n })); setUnsure(p => { const q = { ...p }; delete q[v.id]; return q; }); }} />
                        ))}
                      </div>
                    )}
                  </div>
                </details>
              )}

              {/* P0-3 (WP3): pie de confianza, plegado en la vista de resultado (la portada lo monta a la vista) */}
              <details className="cx-fold" data-noprint>
                <summary>{lang === 'es' ? 'Quién hay detrás' : 'Who is behind this'}</summary>
                <div className="cx-fold-body">
                  {/* ciclo 11: prototipo en vivo — la demo real del trabajo */}
                  <a href={lang === 'en' ? `${BRAND.prototypeUrl}en/` : BRAND.prototypeUrl} target="_blank" rel="noopener noreferrer" className="cx-prototype-link cx-res-link"
                    style={{ color: 'var(--cx-accent)', gap: 6 }}>
                    {lang === 'es' ? '¿Dudas del trabajo? Ve el prototipo: TwinSight X500' : EN.prototypeAside}
                    <ExternalIcon size={13} />
                  </a>
                  <TrustFooter lang={lang} />
                </div>
              </details>
            </div>
          </section>
        )}

        {/* ═══ MODO CATÁLOGO ═══ */}
        {mode === 'catalog' && (
          <section data-step style={{ paddingTop: 60, paddingBottom: 60 }}>
            <h2 data-step-title tabIndex={-1} style={{ fontSize: 'clamp(2rem, 4vw, 3rem)', fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--cx-text)', margin: '0 0 8px' }}>
              {lang === 'es' ? 'Todos los servicios' : EN.catalogTitle}
            </h2>
            <p style={{ fontSize: 16, color: 'var(--cx-muted)', margin: '0 0 28px' }}>{lang === 'es' ? '3D, web, IA y VFX: precios desde, en COP o USD. Toca un servicio para configurarlo.' : EN.catalogSubtitle}</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 32 }}>
              {['todas', ...CATALOG_FAMILIES].map(f => (
                <button key={f} onClick={() => setFamilyFilter(f)} className="cx-chip"
                  style={{
                    padding: '8px 18px', borderRadius: 999, fontFamily: 'inherit', fontWeight: 500, fontSize: 14, cursor: 'pointer',
                    border: familyFilter === f ? '2px solid var(--cx-accent)' : '1px solid var(--cx-border-strong)',
                    background: familyFilter === f ? 'var(--cx-accent-soft)' : 'var(--cx-card)',
                    color: familyFilter === f ? 'var(--cx-accent)' : 'var(--cx-text)',
                  }}>
                  {f === 'todas' ? (lang === 'es' ? 'Todos' : EN.all) : (lang === 'en' ? EN.families[f] ?? f : FAMILY_LABELS[f] ?? f)}
                </button>
              ))}
            </div>
            <div style={{
              display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
              gap: 16,
            }} className="cx-grid">
              {SERVICES.filter(s => familyFilter === 'todas' || s.family === familyFilter).map((s, i) => (
                <ServiceCard key={s.id} svc={s} currency={currency} index={i} lang={lang}
                  onPick={() => { setMode('guided'); setServiceId(s.id); setVals({}); setExtras([]); }} />
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
