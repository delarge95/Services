/**
 * tools.ts — Herramientas DETERMINISTAS del asistente (ciclo 26, 2026-09-30).
 *
 * Única fuente de cifras del chat, con IA o sin ella. La IA (worker-cotizador) las
 * invoca por function calling; el modo básico (quoteAssistant) las llama directo.
 * Todo sale de catalogCore / serviceVariables / rateCard / continuousQuote.
 * Entradas validadas: números acotados a [min,max], opciones fuera de catálogo
 * se rechazan con un error explícito (la IA debe preguntar en vez de adivinar).
 * Salidas JSON-serializables (viajan del worker al modelo).
 */
import { pagoTexto, urgenciaTexto } from '../quoteSummary';
import { NAME_ES_DISPLAY } from '../../../data/services/i18nMore';
import { SERVICES } from '../../../data/services/catalogCore';
import { SERVICE_VARIABLES } from '../../../data/services/serviceVariables';
import { serviceValsFromAnswers, SERVICE_ROOTS } from '../../../data/services/serviceBranches';
import { computeQuoteContinuous, breakdownContinuous } from '../../../data/services/continuousQuote';
import { RATE_CLASSES, TRM_REFERENCIA } from '../../../data/services/rateCard';
import { VARS_EN, CATALOG_EN } from '../../../data/services/i18n';
import { SERVICE_ROOTS_EN } from '../../../data/services/i18nMore';
import type { Currency, RateClass } from '../../../data/services/types';
import { openQuoteAction, rootOf } from './deepLink';
import type { OpenQuoteAction } from './deepLink';

type Val = string | number | boolean;

/** WP6 (DESPACHO-17): idioma de las salidas de las herramientas (el chat en EN no debe citar nombres en español). */
export type Lang = 'es' | 'en';

export const LINE_LABELS: Record<string, string> = {
  'web-3d': 'Webs con 3D', 'video-anim': 'Video y animación', imagenes: 'Imágenes y modelos 3D',
  ia: 'Inteligencia artificial', otros: 'Técnicos y soporte',
};
export const LINE_LABELS_EN: Record<string, string> = {
  'web-3d': '3D websites', 'video-anim': 'Video and animation', imagenes: 'Images and 3D models',
  ia: 'Artificial intelligence', otros: 'Technical and support',
};
export const ROLE_EN: Record<string, string> = { 'Arte 3D': '3D art', 'Asset RT': 'Real-time assets', 'Dev Web 3D': '3D web development', 'IA aplicada': 'Applied AI', 'Consultoría': 'Consulting' };
const WEB3D_IDS = ['WEB-01', 'WEB-02', 'WEB-03', 'WEB-04', 'WEB-05', 'WEB-06', 'RTA-02', 'RTA-04', 'RTA-05', 'RTA-06'];

export const fmtMoney = (c: Currency, v: number) =>
  new Intl.NumberFormat(c === 'COP' ? 'es-CO' : 'en-US', { style: 'currency', currency: c, maximumFractionDigits: 0 }).format(v);

export const displayName = (id: string): string =>
  Object.values(SERVICE_ROOTS).flatMap((r) => r.options).find((o) => o.id === id)?.label
  ?? NAME_ES_DISPLAY[id] ?? SERVICES.find((s) => s.id === id)?.nameEs ?? id;

export function lineOf(id: string): string {
  return rootOf(id) ?? (WEB3D_IDS.includes(id) ? 'web-3d' : 'otros');
}

/** Nombre del servicio en el idioma del visitante (tablas i18n existentes, solo lectura). */
export function nameIn(id: string, lang: Lang): string {
  if (lang !== 'en') return displayName(id);
  for (const r of Object.values(SERVICE_ROOTS_EN)) if (r.options[id]) return r.options[id].label;
  return CATALOG_EN[id]?.name ?? displayName(id);
}
const lineIn = (id: string, lang: Lang) => (lang === 'en' ? LINE_LABELS_EN : LINE_LABELS)[lineOf(id)];
/** Texto de una opción de variable en el idioma pedido (los valores internos del motor siguen siendo los españoles). */
const optIn = (id: string, varId: string, valorEs: string, lang: Lang) => (lang === 'en' ? VARS_EN[id]?.[varId]?.opciones?.[valorEs] ?? valorEs : valorEs);
const valsIn = (id: string, vals: Record<string, Val>, lang: Lang): Record<string, Val> =>
  lang === 'en' ? Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, typeof v === 'string' ? optIn(id, k, v, 'en') : v])) : vals;

// ─── listar_servicios ───
export function listServices(lang: Lang = 'es') {
  return SERVICES.map((s) => ({ id: s.id, nombre: nameIn(s.id, lang), linea: lineIn(s.id, lang), descripcion: lang === 'en' ? CATALOG_EN[s.id]?.desc ?? s.descripcionEs : s.descripcionEs }));
}

// ─── detalles_servicio ───
export function serviceDetails(id: string, lang: Lang = 'es') {
  const s = SERVICES.find((x) => x.id === id);
  if (!s) return { error: `Servicio desconocido: ${id}. Usa listar_servicios.` };
  const en = lang === 'en';
  return {
    id: s.id, nombre: nameIn(s.id, lang), linea: lineIn(s.id, lang), descripcion: en ? CATALOG_EN[id]?.desc ?? s.descripcionEs : s.descripcionEs,
    entregables: en ? CATALOG_EN[id]?.entregables ?? s.entregablesEs : s.entregablesEs, noIncluye: s.noIncluyeEs ?? [],
    entregaDiasHabiles: s.entregaDiasEs ?? null, confianzaEstimacion: s.confidence,
    variables: (SERVICE_VARIABLES[id]?.variables ?? []).map((v) => {
      const e = en ? VARS_EN[id]?.[v.id] : undefined;
      return {
        id: v.id, pregunta: e?.question ?? v.preguntaEs, tipo: v.type, ayuda: (e?.help ?? v.ayudaEs) ?? null,
        min: v.min ?? null, max: v.max ?? null, unidad: (e?.unit ?? v.unidadEs) ?? null,
        opciones: v.opciones?.map((o) => optIn(id, v.id, o.valorEs, lang)) ?? null,
      };
    }),
    valoresPorDefecto: valsIn(id, serviceValsFromAnswers(id, {}), lang),
    idioma: lang,
  };
}

/** Valida y normaliza valores para un servicio. Devuelve errores legibles. */
export function validateVals(id: string, vals: Record<string, unknown>): { vals: Record<string, Val>; errors: string[]; given: string[] } {
  const vars = SERVICE_VARIABLES[id]?.variables ?? [];
  const out = serviceValsFromAnswers(id, {});
  const errors: string[] = [];
  const given: string[] = [];
  for (const [k, raw] of Object.entries(vals ?? {})) {
    const v = vars.find((x) => x.id === k);
    if (!v) { errors.push(`La variable "${k}" no existe en ${id}.`); continue; }
    if (v.type === 'number') {
      const n = Number(raw);
      if (!Number.isFinite(n)) { errors.push(`"${k}" debe ser un número.`); continue; }
      const c = Math.max(v.min ?? n, Math.min(v.max ?? n, n));
      if (c !== n) errors.push(`"${k}" se ajustó a ${c} (rango ${v.min}–${v.max}).`);
      out[k] = c; given.push(k);
    } else if (v.type === 'toggle') {
      out[k] = raw === true || raw === 'true' || raw === 'sí' || raw === 'si'; given.push(k);
    } else {
      const rawL = String(raw).toLowerCase();
      const opt = v.opciones?.find((o) => o.valorEs === raw)
        ?? v.opciones?.find((o) => o.valorEs.toLowerCase().includes(rawL))
        // WP6: el modelo en EN ve y devuelve las etiquetas en inglés; se traducen al valor interno (español)
        ?? v.opciones?.find((o) => VARS_EN[id]?.[k]?.opciones?.[o.valorEs]?.toLowerCase() === rawL)
        ?? (rawL.length >= 2 ? v.opciones?.find((o) => (VARS_EN[id]?.[k]?.opciones?.[o.valorEs] ?? '').toLowerCase().includes(rawL)) : undefined);
      if (!opt) { errors.push(`"${raw}" no es una opción de "${k}". Opciones: ${(v.opciones ?? []).map((o) => o.valorEs).join(' | ')}`); continue; }
      out[k] = opt.valorEs; given.push(k);
    }
  }
  return { vals: out, errors, given };
}

export interface QuoteToolResult {
  ok: boolean; error?: string;
  servicio?: string; nombre?: string; moneda?: Currency;
  rango?: { min: number; max: number }; rangoTexto?: string;
  horasEstimadas?: number; entregaDiasHabiles?: [number, number] | null;
  valoresUsados?: Record<string, Val>; tusDatos?: string[]; avisos?: string[];
  contrato?: string; accion?: OpenQuoteAction | null; idioma?: Lang;
}

// ─── cotizar ───
export function quoteTool(id: string, vals: Record<string, unknown>, currency: Currency, lang: Lang = 'es'): QuoteToolResult {
  const s = SERVICES.find((x) => x.id === id);
  if (!s) return { ok: false, error: `Servicio desconocido: ${id}. Usa listar_servicios.` };
  const { vals: v, errors, given } = validateVals(id, vals);
  const q = computeQuoteContinuous(id, v, currency);
  if (!q) return { ok: false, error: 'No se pudo cotizar.' };
  const en = lang === 'en';
  return {
    ok: true, servicio: id, nombre: nameIn(id, lang), moneda: currency,
    rango: { min: q.totalMin, max: q.totalMax },
    rangoTexto: q.totalMax > q.totalMin ? `${fmtMoney(currency, q.totalMin)} – ${fmtMoney(currency, q.totalMax)} ${currency}` : `${fmtMoney(currency, q.totalMin)} ${currency} ${en ? '(minimum project)' : '(proyecto mínimo)'}`,
    horasEstimadas: q.hoursPoint, entregaDiasHabiles: q.entregaDias ?? s.entregaDiasEs ?? null,
    valoresUsados: valsIn(id, v, lang), tusDatos: given, avisos: errors,
    contrato: en
      ? (currency === 'COP' ? 'Domestic contract (Colombia)' : 'International contract')
      : (currency === 'COP' ? 'Contrato nacional (Colombia), tarifas del mercado colombiano' : 'Contrato internacional, tarifas del mercado internacional'),
    accion: openQuoteAction(id, Object.fromEntries(given.map((k) => [k, v[k]]))),
    idioma: lang,
  };
}

// ─── explicar_precio ───
export function explainTool(id: string, vals: Record<string, unknown>, currency: Currency, lang: Lang = 'es') {
  const s = SERVICES.find((x) => x.id === id);
  if (!s) return { error: `Servicio desconocido: ${id}.` };
  const en = lang === 'en';
  const { vals: v } = validateVals(id, vals);
  const q = computeQuoteContinuous(id, v, currency)!;
  const lines = breakdownContinuous(id, v, currency).sort((a, b) => b.cost - a.cost);
  // EN: los nombres de subtarea del catálogo están en español → se agrupa por rol (horas y costo sumados)
  const tareas = en
    ? [...lines.reduce((m, l) => {
        const rol = ROLE_EN[RATE_CLASSES[l.rateClass as RateClass].labelEs] ?? RATE_CLASSES[l.rateClass as RateClass].labelEs;
        const g = m.get(rol) ?? { tarea: rol, horas: 0, tarifaHora: l.rate, rol, costo: 0 };
        g.horas = Math.round((g.horas + l.hours) * 10) / 10; g.costo += l.cost; m.set(rol, g); return m;
      }, new Map<string, { tarea: string; horas: number; tarifaHora: number; rol: string; costo: number }>()).values()].sort((a, b) => b.costo - a.costo)
    : lines.map((l) => ({ tarea: l.nameEs, horas: l.hours, tarifaHora: l.rate, rol: RATE_CLASSES[l.rateClass as RateClass].labelEs, costo: l.cost }));
  // qué variables lo encarecen: cuánto bajaría el centro llevando cada una a su mínimo/primera opción
  const drivers = (SERVICE_VARIABLES[id]?.variables ?? []).map((x) => {
    const alt = { ...v, [x.id]: x.type === 'number' ? x.min ?? v[x.id] : x.type === 'toggle' ? false : x.opciones?.[0]?.valorEs ?? v[x.id] };
    const a = computeQuoteContinuous(id, alt, currency)!;
    const step = currency === 'COP' ? 1000 : 10; // cifras redondas, como el resto del cotizador
    return { variable: x.preguntaEs, valorActual: v[x.id], ahorroSiSeReduce: Math.round(Math.max(0, q.totalPoint - a.totalPoint) / step) * step };
  }).filter((d) => d.ahorroSiSeReduce > 0).sort((a, b) => b.ahorroSiSeReduce - a.ahorroSiSeReduce).slice(0, 3);
  return {
    nombre: nameIn(id, lang), moneda: currency, puntoCentral: q.totalPoint, bandaPct: q.spreadPct,
    tareas,
    // WP6 (P1-5): se explica por alcance y horas; NO se califica en qué punto del rango de mercado se cobra (decisión del usuario pendiente)
    tarifas: en
      ? (currency === 'COP' ? 'Domestic contract (COP) rates' : 'International contract (USD) rates')
      : (currency === 'COP' ? 'Tarifas de contrato nacional (COP)' : 'Tarifas de contrato internacional (USD)'),
    queLoEncarece: drivers.map((d) => {
      const vid = (SERVICE_VARIABLES[id]?.variables ?? []).find((x) => x.preguntaEs === d.variable)?.id ?? '';
      return {
        ...d,
        variable: en ? VARS_EN[id]?.[vid]?.question ?? d.variable : d.variable,
        valorActual: en && typeof d.valorActual === 'string' ? optIn(id, vid, d.valorActual, 'en') : d.valorActual,
        ahorroTexto: `≈ ${fmtMoney(currency, d.ahorroSiSeReduce)}`,
      };
    }),
    idioma: lang,
  };
}

export const CURRENCY_NOTE = `COP = contrato nacional (cliente en Colombia, tarifas del mercado colombiano). USD = contrato internacional (tarifas del mercado internacional). No son conversión una de otra; la TRM (${TRM_REFERENCIA.usdCop}, ${TRM_REFERENCIA.fecha}) es solo referencia.`;

/** Reglas comerciales FIJAS que el asistente puede citar (fuente: chatIntents/ProcesoFaq). */
export const BUSINESS_FACTS = [
  pagoTexto(false, false),   // sin importes: el verificador del worker los descartaría (ver quoteSummary.pagoTexto)
  'Incluye 2 rondas de revisión; cambios fuera de alcance se estiman y aprueban antes.',
  `Urgencia: ${urgenciaTexto(false)}, según disponibilidad.`,
  'Costos de API/servidores de IA los paga el cliente (BYOK).',
  'Respuesta a contacto en menos de 24 h.',
  'Toda cifra del cotizador es un rango orientativo, no una cotización formal.',
];
