/**
 * DESPACHO-17 · WP3 — idioma por defecto, EN limpio en la cotización formal, deslizador accesible, contraste AA.
 * Sin DOM: las funciones puras se importan de CotizadorRedesign.tsx; el contraste se calcula con la fórmula WCAG
 * sobre los tokens reales (cotizador-brand.css y el bloque de tema de CotizadorRedesign.tsx).
 */
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import * as React from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { QuoteCtx } from '../../../components/services/CotizadorRedesign';
import { SERVICES } from '../../../data/services/catalogCore';
import { SERVICE_VARIABLES, derivarTier, recommendedValue } from '../../../data/services/serviceVariables';
import type { ServiceVariable } from '../../../data/services/serviceVariables';
import { computeQuoteContinuous } from '../../../data/services/continuousQuote';
import { deliveryDays } from '../../../data/services/variableEffects';
import { CATALOG_EN } from '../../../data/services/i18n';
import { esquemaPago, URGENCY_PCT, bundlePct } from '../quoteSummary';
import { formalText, formalHtml } from '../formalQuote';
import { BRAND } from '../../../data/services/branding';

// El precio de lanzamiento vence solo (rateCard.ts · launchActive): se fija una fecha con la oferta vigente.
beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T12:00:00-05:00') }); });
afterAll(() => { vi.useRealTimers(); });

// Los componentes usan el runtime JSX automático de Astro (y GoalPlates evalúa JSX al importarse): React debe existir ANTES del import.
(globalThis as { React?: unknown }).React = React;
const {
  initialPrefs, sliderKeyValue, buildFormalQuote, buildSummary, cfgBitsFor, launchPriceNote, launchEndIso, LuxeSlider, VariableControl,
} = await import('../../../components/services/CotizadorRedesign');

const ROOT = resolve(__dirname, '../../../components/services');
const css = readFileSync(resolve(ROOT, 'cotizador-brand.css'), 'utf8');
const tsx = readFileSync(resolve(ROOT, 'CotizadorRedesign.tsx'), 'utf8');

// ── WCAG ──
const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (hex: string) => { const n = parseInt(hex.slice(1), 16); return 0.2126 * lin((n >> 16 & 255) / 255) + 0.7152 * lin((n >> 8 & 255) / 255) + 0.0722 * lin((n & 255) / 255); };
const ratio = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const tok = (block: string, name: string) => new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block)?.[1] ?? '';

describe('WP3 · idioma y moneda iniciales (P1-2)', () => {
  it('sin nada guardado, el idioma sigue a navigator.language', () => {
    expect(initialPrefs({}, 'en-US').lang).toBe('en');
    expect(initialPrefs({}, 'EN-gb').lang).toBe('en');
    expect(initialPrefs({}, 'es-CO').lang).toBe('es');
    expect(initialPrefs({}, 'fr-FR').lang).toBe('es');
    expect(initialPrefs({}, undefined).lang).toBe('es');
  });
  it('el idioma guardado manda sobre el navegador', () => {
    expect(initialPrefs({ lang: 'es' }, 'en-US').lang).toBe('es');
    expect(initialPrefs({ lang: 'en' }, 'es-CO').lang).toBe('en');
    expect(initialPrefs({ lang: 'xx' }, 'en-US').lang).toBe('en');   // valor inválido se ignora
  });
  it('un visitante EN sin moneda guardada arranca en USD; ES en COP', () => {
    expect(initialPrefs({}, 'en-US').currency).toBe('USD');
    expect(initialPrefs({}, 'es-CO').currency).toBe('COP');
  });
  it('la moneda guardada manda (también para un visitante EN)', () => {
    expect(initialPrefs({ cur: 'COP' }, 'en-US').currency).toBe('COP');
    expect(initialPrefs({ cur: 'USD' }, 'es-CO').currency).toBe('USD');
    expect(initialPrefs({ cur: 'EUR' }, 'en-US').currency).toBe('USD');
  });
  it('un enlace compartido sigue pisando la moneda (efecto posterior) y la elección se persiste solo al pulsar', () => {
    // el efecto del enlace compartido (decodeShare → setCurrency) va DESPUÉS del de preferencias iniciales
    expect(tsx.indexOf('const ini = initialPrefs(')).toBeGreaterThan(0);
    expect(tsx.indexOf('const st = decodeShare(window.location.search)')).toBeGreaterThan(tsx.indexOf('const ini = initialPrefs('));
    expect(tsx).toContain("localStorage.setItem('cx-cur', c)");
  });
});

describe('WP3 · deslizador accesible (P1-10)', () => {
  it('flechas, RePág/AvPág, Inicio/Fin y acotado', () => {
    expect(sliderKeyValue('ArrowRight', 5, 1, 10, 1)).toBe(6);
    expect(sliderKeyValue('ArrowUp', 5, 1, 10, 1)).toBe(6);
    expect(sliderKeyValue('ArrowLeft', 5, 1, 10, 1)).toBe(4);
    expect(sliderKeyValue('ArrowDown', 5, 1, 10, 1)).toBe(4);
    expect(sliderKeyValue('Home', 5, 1, 10, 1)).toBe(1);
    expect(sliderKeyValue('End', 5, 1, 10, 1)).toBe(10);
    expect(sliderKeyValue('PageUp', 5, 1, 100, 2)).toBe(25);
    expect(sliderKeyValue('PageDown', 50, 1, 100, 2)).toBe(30);
    expect(sliderKeyValue('ArrowRight', 10, 1, 10, 1)).toBe(10);
    expect(sliderKeyValue('ArrowLeft', 1, 1, 10, 1)).toBe(1);
    expect(sliderKeyValue('ArrowRight', 0.1, 0, 1, 0.1)).toBe(0.2);   // sin ruido de coma flotante
    expect(sliderKeyValue('Tab', 5, 1, 10, 1)).toBeNull();
    expect(sliderKeyValue('a', 5, 1, 10, 1)).toBeNull();
  });
  const numVar: ServiceVariable = { id: 'numHotspots', preguntaEs: '¿Cuántas partes?', type: 'number', min: 1, max: 20, step: 1, unidadEs: 'puntos' };
  it('expone role=slider con valores y aria-valuetext (ES y EN)', () => {
    const es = renderToStaticMarkup(createElement(LuxeSlider, { v: numVar, value: 7, onChange: () => {}, lang: 'es', serviceId: 'WEB-01' }));
    expect(es).toContain('role="slider"');
    expect(es).toContain('tabindex="0"');
    expect(es).toContain('aria-valuemin="1"');
    expect(es).toContain('aria-valuemax="20"');
    expect(es).toContain('aria-valuenow="7"');
    expect(es).toContain('aria-valuetext="7 puntos"');
    expect(es).toMatch(/aria-labelledby="[^"]+"/);
    const en = renderToStaticMarkup(createElement(LuxeSlider, { v: numVar, value: 7, onChange: () => {}, lang: 'en', serviceId: 'WEB-01' }));
    expect(en).toContain('aria-valuetext="7 points"');
  });
});

describe('WP3 · interruptores (P1-10)', () => {
  it('toggle de variable: role=switch + aria-checked + nombre accesible', () => {
    const v: ServiceVariable = { id: 'auth', preguntaEs: '¿Necesita inicio de sesión?', type: 'toggle' };
    const on = renderToStaticMarkup(createElement(VariableControl, { v, value: true, onValue: () => {}, lang: 'es', serviceId: 'WEB-04' }));
    const off = renderToStaticMarkup(createElement(VariableControl, { v, value: false, onValue: () => {}, lang: 'en', serviceId: 'WEB-04' }));
    expect(on).toContain('role="switch"');
    expect(on).toContain('aria-checked="true"');
    expect(on).toContain('aria-label="¿Necesita inicio de sesión?"');
    expect(off).toContain('aria-checked="false"');
    expect(off).toContain('aria-label="Does it need login/authentication?"');
  });
  it('el interruptor de lanzamiento (oculto por P1-6) conserva role=switch, aria-checked y nombre', () => {
    expect(tsx).toMatch(/role="switch" aria-checked=\{firstClient\}/);
    expect(tsx).toContain('aria-label={`${lang === \'es\' ? \'Descuento lanzamiento\'');
  });
});

describe('WP3 · contraste de texto ≥ 4,5:1 (P1-11)', () => {
  const light = { bg: '#f4f6f9', card: '#ffffff', tile: '#eaeef3' };
  const dark = { bg: '#0a0b0d', card: '#14161a', tile: '#1c1f24' };
  const cssLight = /\.cx-root\.cx-root \{([^}]*)\}/.exec(css)?.[1] ?? '';
  const cssDark = /data-theme='dark'\] \{([^}]*)\}/.exec(css.slice(css.indexOf('DESPACHO-17 · WP3')))?.[1] ?? '';

  it('bloque de tokens de WP3 presente en claro y oscuro', () => {
    expect(tok(cssLight, '--cx-faint')).toMatch(/^#/);
    expect(tok(cssDark, '--cx-faint')).toMatch(/^#/);
  });
  for (const [name, t, themeBlock] of [['claro', light, cssLight], ['oscuro', dark, cssDark]] as const) {
    for (const token of ['--cx-muted', '--cx-faint', '--cx-ok']) {
      it(`${token} en ${name}: ≥ 4,5:1 sobre fondo, tarjeta y baldosa`, () => {
        const c = tok(themeBlock, token);
        for (const [surf, hex] of Object.entries(t)) expect(ratio(c, hex), `${token} ${c} sobre ${surf} ${hex}`).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
  it('texto principal, acento y texto sobre acento cumplen AA (claro y oscuro)', () => {
    // [texto, fondo]: tokens de CotizadorRedesign.tsx (acento claro #c4400d sobre baldosa #eaeef3 no se usa como texto)
    const pairs: [string, string, string][] = [
      ['#0e1726', light.bg, 'text/bg claro'], ['#0e1726', light.card, 'text/card claro'],
      ['#c4400d', light.bg, 'accent/bg claro'], ['#c4400d', light.card, 'accent/card claro'], ['#ffffff', '#c4400d', 'on-accent claro'],
      ['#0369a1', light.bg, 'signal claro'],
      ['#f2f3f5', dark.bg, 'text/bg oscuro'], ['#f2f3f5', dark.card, 'text/card oscuro'],
      ['#ff7a3d', dark.bg, 'accent/bg oscuro'], ['#ff7a3d', dark.card, 'accent/card oscuro'], ['#1a0a02', '#ff7a3d', 'on-accent oscuro'],
      ['#67d4ff', dark.bg, 'signal oscuro'],
      ['#555555', '#ffffff', 'impresión muted'], ['#666666', '#ffffff', 'impresión faint'], ['#0f7b3d', '#ffffff', 'impresión ok'],
      ['#ffffff', '#0f7a40', 'WhatsApp'],
    ];
    for (const [fg, bg, label] of pairs) expect(ratio(fg, bg), label).toBeGreaterThanOrEqual(4.5);
  });
  it('los valores en línea de CotizadorRedesign.tsx coinciden con los de cotizador-brand.css', () => {
    const inlineLight = /\.cx-root \{(\s*--cx-bg:[^}]*)\}/.exec(tsx)?.[1] ?? '';
    const inlineDark = /\.cx-root\[data-theme='dark'\] \{([^}]*)\}/.exec(tsx)?.[1] ?? '';
    expect(tok(inlineLight, '--cx-faint')).toBe(tok(cssLight, '--cx-faint'));
    expect(tok(inlineLight, '--cx-muted')).toBe(tok(cssLight, '--cx-muted'));
    expect(tok(inlineDark, '--cx-faint')).toBe(tok(cssDark, '--cx-faint'));
    expect(tok(inlineDark, '--cx-muted')).toBe(tok(cssDark, '--cx-muted'));
  });
  it('sin restos de la paleta azul antigua en el componente', () => {
    expect(tsx).not.toMatch(/#0071e3|#5ac8fa|#2997ff|0x0071e3|0x2997ff/i);
    expect(tsx).not.toContain('#30d158');
  });
  it('movimiento reducido: la hoja apaga transiciones y animaciones en .cx-root', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.cx-root \*/);
  });
});

// ── Cotización formal en EN sin palabras en español (P1-12) ──
const ES_WORDS = /\b(puntos?|fijos?|hardcode|din[aá]micos?|aplicada|d[ií]as|h[aá]biles|nivel|cotizaci[oó]n|rango|entrega|pago|sugerido|proyecto|incluye|incluidas?|rondas?|ajuste|servicios|urgencia|descuento|lanzamiento|agrupaci[oó]n|piezas|acabado|ahora|pronto|cr[ií]tic[oa]|est[aá]ndar|esencial|m[aá]ximo|m[ií]nimo|escenas?|secciones|variantes|cu[aá]ntos?|necesita|quieres?|tienes?|dónde|d[oó]nde)\b/i;
const ES_CHARS = /[áéíóúñ¿¡]/i;
const bad = (t: string) => t.split('\n').filter((l) => ES_WORDS.test(l) || ES_CHARS.test(l));

function ctxFor(serviceId: string, vals: Record<string, number | string | boolean>, o: { lang: 'es' | 'en'; currency: 'COP' | 'USD'; urgency?: 'none' | '72h' | '24h'; firstClient?: boolean; extras?: string[] }): QuoteCtx | null {
  const svc = SERVICES.find((s) => s.id === serviceId);
  if (!svc) return null;
  const urgency = o.urgency ?? 'none';
  const urgencyPct = urgency === '72h' ? URGENCY_PCT.pronto : urgency === '24h' ? URGENCY_PCT.critico : 0;
  const opts = { firstClientLaunch: o.firstClient ?? true, urgencyPct };
  const quote = computeQuoteContinuous(serviceId, vals, o.currency, opts);
  if (!quote) return null;
  const tier = derivarTier(serviceId, vals);
  const extraQuotes = (o.extras ?? []).map((id) => {
    const q = computeQuoteContinuous(id, {}, o.currency, opts);
    return q ? { pick: { serviceId: id, vals: {}, role: 'complemento' as const, labelEs: 'La creación del modelo 3D' }, tier: derivarTier(id, {}), quote: q } : null;
  }).filter((x): x is NonNullable<typeof x> => x !== null);
  const numServicios = 1 + extraQuotes.length;
  const bundle = bundlePct(numServicios, urgencyPct);
  const total = extraQuotes.length ? { min: quote.totalMin + extraQuotes.reduce((a, e) => a + e.quote.totalMin, 0), max: quote.totalMax + extraQuotes.reduce((a, e) => a + e.quote.totalMax, 0) } : null;
  const hMin = quote.hoursMin + extraQuotes.reduce((a, e) => a + e.quote.hoursMin, 0);
  const hMax = quote.hoursMax + extraQuotes.reduce((a, e) => a + e.quote.hoursMax, 0);
  const name = o.lang === 'en' ? CATALOG_EN[serviceId]?.name ?? svc.nameEs : svc.nameEs;
  return {
    svc, quote, tier, lang: o.lang, currency: o.currency, urgency, urgencyPct, firstClient: o.firstClient ?? true, bundle, numServicios, vals,
    qId: 'ABC1234', svcName: name, extraQuotes, totalProyecto: total, entregaDias: serviceId === 'RET-01' ? null : deliveryDays(hMin, hMax, urgencyPct),
    pagoSugerido: esquemaPago(total ? total.min : quote.totalMin, o.currency), shareUrl: `${BRAND.quoteUrl}?svc=${serviceId}&cur=${o.currency}`, cfgBits: [],
  };
}

/** Variantes de valores de un servicio: recomendados + cada opción de cada select + extremos de cada número. */
function valVariants(serviceId: string): Record<string, number | string | boolean>[] {
  const vars = SERVICE_VARIABLES[serviceId]?.variables ?? [];
  const base: Record<string, number | string | boolean> = {};
  for (const v of vars) { const r = recommendedValue(v, 'default'); if (r !== null) base[v.id] = r; }
  const out = [base];
  for (const v of vars) {
    if (v.type === 'select') for (const o of v.opciones ?? []) out.push({ ...base, [v.id]: o.valorEs });
    if (v.type === 'number') { if (v.min !== undefined) out.push({ ...base, [v.id]: v.min }); if (v.max !== undefined) out.push({ ...base, [v.id]: v.max }); }
    if (v.type === 'toggle') out.push({ ...base, [v.id]: true });
  }
  return out;
}

describe('WP3 · cotización formal en inglés sin palabras en español (P1-12)', () => {
  it('el detector atrapa las mezclas reales de la auditoría (prueba de que el test no es vacuo)', () => {
    expect(bad('Fijos (hardcode)\n0 puntos\nIA aplicada\n4 días hábiles\nNivel 2\nbusiness days')).toHaveLength(5);
  });
  const WEB3D = ['RTA-04', 'RTA-05', 'WEB-01', 'WEB-02', 'WEB-03', 'WEB-04', 'WEB-05', 'WEB-06'];
  it('formalText (correo y WhatsApp), PDF y resumen en EN: sin español — servicios Web 3D y sus extras', () => {
    const offenders: string[] = [];
    for (const id of WEB3D) {
      for (const vals of valVariants(id)) {
        for (const cur of ['USD', 'COP'] as const) {
          const c = ctxFor(id, vals, { lang: 'en', currency: cur, urgency: '72h', firstClient: true, extras: id === 'WEB-01' ? ['RND-01'] : [] });
          if (!c) continue;
          const f = buildFormalQuote(c);
          for (const [label, text] of [['email', formalText(f, 'email')], ['whatsapp', formalText(f, 'whatsapp')], ['summary', buildSummary(c)]] as const)
            for (const l of bad(text)) offenders.push(`${id} ${label}: ${l}`);
        }
      }
    }
    expect([...new Set(offenders)]).toEqual([]);
  });

  it('PDF (formalHtml) en EN: el texto visible no tiene español', () => {
    const c = ctxFor('WEB-01', Object.fromEntries((SERVICE_VARIABLES['WEB-01']?.variables ?? []).map((v) => [v.id, recommendedValue(v, 'default') as number | string | boolean])), { lang: 'en', currency: 'USD', urgency: '24h', firstClient: true })!;
    const html = formalHtml(buildFormalQuote(c));
    const text = html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '\n');
    expect(bad(text)).toEqual([]);
  });

  it('el rol del emisor en EN no mezcla «IA aplicada»', () => {
    const c = ctxFor('WEB-01', {}, { lang: 'en', currency: 'USD' })!;
    expect(buildFormalQuote(c).issuer.role).not.toMatch(/IA aplicada/);
    expect(formalText(buildFormalQuote(c), 'email')).not.toMatch(/IA aplicada/);
  });

  it('lo que NO debe cambiar: las cifras del motor pasan intactas a FormalQuote', () => {
    const c = ctxFor('WEB-01', { numHotspots: 6 }, { lang: 'en', currency: 'USD', firstClient: true })!;
    const f = buildFormalQuote(c);
    expect(f.main.min).toBe(c.quote.totalMin);
    expect(f.main.max).toBe(c.quote.totalMax);
    expect(f.total).toEqual({ min: c.quote.totalMin, max: c.quote.totalMax });
    expect(f.currency).toBe('USD');
    expect(f.validDays).toBe(15);
  });

  it('en ES conserva el español (no se tradujo de más)', () => {
    const c = ctxFor('WEB-01', { numHotspots: 6 }, { lang: 'es', currency: 'COP', urgency: '72h' })!;
    const t = formalText(buildFormalQuote(c), 'email');
    expect(t).toMatch(/Urgencia pronto/);
    expect(t).toMatch(/Descuento de lanzamiento/);
    expect(t).toMatch(/días hábiles|día hábil/);
  });

  it('cfgBitsFor: en EN no deja ids ni etiquetas en español', () => {
    const a = { 'nivel-detalle': 3, 'cantidad-piezas': 4, 'materiales-acabado': 'variado' };
    expect(bad(cfgBitsFor(a, 'ver-modelo', 'en').join('\n'))).toEqual([]);
    expect(cfgBitsFor(a, 'ver-modelo', 'en').join(' ')).toContain('Varied');
    expect(cfgBitsFor(a, 'ver-modelo', 'es').join(' ')).toContain('variado');
    expect(cfgBitsFor(undefined, undefined, 'en')).toEqual([]);
  });
});

describe('WP3 · precio de lanzamiento visible (P1-6, solo interfaz)', () => {
  it('toma la fecha de fin de LAUNCH_DISCOUNT (no inventa otra) y se muestra en ES y EN', () => {
    expect(launchEndIso()).toBe('2026-12-31');
    expect(launchPriceNote('es')).toBe('Precio de lanzamiento (−25 %), hasta el 31 dic 2026');
    expect(launchPriceNote('en')).toBe('Launch price (−25%), until Dec 31, 2026');
    expect(bad(launchPriceNote('en'))).toEqual([]);
  });
  it('el interruptor está oculto por la constante, pero el código se conserva', () => {
    expect(tsx).toContain('const SHOW_LAUNCH_TOGGLE = false');
    expect(tsx).toContain('{SHOW_LAUNCH_TOGGLE && (');
  });
});
