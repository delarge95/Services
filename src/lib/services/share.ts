import type { Currency, LevelId } from '../../data/services/types';

import { BRAND } from '../../data/services/branding';

/** Fuente única del email público: branding.ts (PENDIENTE usuario: confirmar real). */
export const CONTACT_EMAIL = BRAND.contactEmail;
const LS_KEY = 'agserv-quote-v1';

type UrgencyId = 'none' | '72h' | '24h';

export interface ShareExtra { serviceId: string; vals: Record<string, number | string | boolean>; labelEs: string; notaEs?: string }
export interface ShareState {
  serviceId: string;
  vals: Record<string, number | string | boolean>;
  currency: Currency;
  firstClient: boolean;
  urgency: UrgencyId;
  quantity: number;
  /** Servicios añadidos por el asistente (opcional). */
  extras?: ShareExtra[];
}

// ── base64 unicode-safe (browser + node) ──
function b64uEncode(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
function b64uDecode(s: string): string {
  const bin = atob(s);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeShare(s: ShareState): string {
  const p = new URLSearchParams();
  p.set('svc', s.serviceId);
  p.set('cur', s.currency);
  p.set('fc', s.firstClient ? '1' : '0');
  p.set('urg', s.urgency);
  p.set('qty', String(Math.max(1, Math.floor(s.quantity))));
  p.set('v', b64uEncode(JSON.stringify(s.vals)));
  // 2026-12-25: los servicios añadidos viajan también (antes el destinatario veía un total menor). Sin añadidos, el enlace no cambia.
  if (s.extras?.length) p.set('x', b64uEncode(JSON.stringify(s.extras.map((e) => ({ s: e.serviceId, v: e.vals, l: e.labelEs, n: e.notaEs })))));
  return p.toString();
}

/** Límites del enlace compartido (seguridad 2026-11-16): lo escribe cualquiera, así que se trata como entrada hostil. */
export const SHARE_LIMITS = { maxSearch: 8000, maxKeys: 60, maxStr: 200, maxQty: 999 };

/**
 * Valores del enlace → solo un objeto plano de escalares (número finito, booleano o texto corto sin controles).
 * Descarta arrays, objetos anidados, claves raras (`__proto__`, con espacios…) y cadenas enormes: un enlace
 * manipulado no puede meter estructuras inesperadas en el estado ni texto arbitrario largo en la cotización.
 */
export function sanitizeShareVals(input: unknown): Record<string, number | string | boolean> {
  const out: Record<string, number | string | boolean> = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  let n = 0;
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (n >= SHARE_LIMITS.maxKeys) break;
    if (!/^[A-Za-z][\w-]{0,47}$/.test(k) || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    if (typeof v === 'number') { if (Number.isFinite(v)) { out[k] = v; n++; } continue; }
    if (typeof v === 'boolean') { out[k] = v; n++; continue; }
    if (typeof v === 'string' && v.length <= SHARE_LIMITS.maxStr) { out[k] = v.replace(/[\u0000-\u001F\u007F]/g, ''); n++; }
  }
  return out;
}

/** Servicios añadidos del enlace: mismo trato hostil que `vals` (ids con forma válida, máximo 6, textos cortos). */
export function sanitizeShareExtras(input: unknown): ShareExtra[] {
  if (!Array.isArray(input)) return [];
  const text = (t: unknown) => (typeof t === 'string' && t.length <= SHARE_LIMITS.maxStr ? t.replace(/[\u0000-\u001F\u007F]/g, '') : undefined);
  return input.slice(0, 6).flatMap((raw) => {
    const e = raw as { s?: unknown; v?: unknown; l?: unknown; n?: unknown } | null;
    if (!e || typeof e.s !== 'string' || !/^[A-Za-z0-9_-]{1,24}$/.test(e.s)) return [];
    return [{ serviceId: e.s, vals: sanitizeShareVals(e.v), labelEs: text(e.l) ?? '', notaEs: text(e.n) }];
  });
}

export function decodeShare(search: string): ShareState | null {
  try {
    const raw = search.startsWith('?') ? search.slice(1) : search;
    if (!raw || raw.length > SHARE_LIMITS.maxSearch) return null;
    const p = new URLSearchParams(raw);
    const svc = p.get('svc');
    if (!svc || !/^[A-Za-z0-9_-]{1,24}$/.test(svc)) return null;
    const urgRaw = p.get('urg') ?? 'none';
    const curRaw = p.get('cur') ?? 'USD';
    const extras = p.get('x') ? sanitizeShareExtras(JSON.parse(b64uDecode(p.get('x')!))) : [];
    return {
      ...(extras.length ? { extras } : {}),
      serviceId: svc,
      currency: curRaw === 'COP' ? 'COP' : 'USD',
      firstClient: p.get('fc') !== '0',
      urgency: (['none', '72h', '24h'].includes(urgRaw) ? urgRaw : 'none') as UrgencyId,
      quantity: Math.min(SHARE_LIMITS.maxQty, Math.max(1, Math.floor(Number(p.get('qty') ?? '1')) || 1)),
      vals: p.get('v') ? sanitizeShareVals(JSON.parse(b64uDecode(p.get('v')!))) : {},
    };
  } catch {
    return null;
  }
}

export function loadLocal(): ShareState | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as ShareState) : null;
  } catch {
    return null;
  }
}

export function saveLocal(s: ShareState): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(s));
  } catch {
    /* almacenamiento no disponible */
  }
}

/** ID corto estable de la cotización (hash djb2 del estado serializado). */
export function quoteId(s: ShareState): string {
  const str = encodeShare(s);
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return h.toString(36).toUpperCase().padStart(7, '0').slice(-7);
}

export interface SummaryArgs {
  id: string;
  serviceName: string;
  serviceCode: string;
  tier: LevelId;
  currency: Currency;
  totalRange: string;
  hoursRange: string;
  entrega?: string;
  entregables: string[];
  noIncluye: string[];
  url: string;
  adjuntos?: string;
}

export function buildSummary(a: SummaryArgs): string {
  const lines = [
    `Cotización de proyecto 3D · ${a.id}`,
    `Servicio: ${a.serviceName} (${a.serviceCode})`,
    `Nivel calculado: ${a.tier}`,
    `Horas estimadas: ${a.hoursRange}`,
    `Total orientativo (${a.currency}): ${a.totalRange}`,
  ];
  if (a.entrega) lines.push(`Entrega: ${a.entrega}`);
  if (a.entregables.length > 0) lines.push(`Incluye: ${a.entregables.slice(0, 6).join(' · ')}`);
  if (a.noIncluye.length > 0) lines.push(`No incluye: ${a.noIncluye.slice(0, 3).join(' · ')}`);
  if (a.adjuntos) lines.push(a.adjuntos);
  lines.push(`Ver cotización: ${a.url}`);
  lines.push('(Rango orientativo, no cotización formal.)');
  return lines.join('\n');
}
