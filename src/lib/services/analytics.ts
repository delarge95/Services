/**
 * Analítica del cotizador — sin cookies, sin almacenamiento y sin datos personales (DESPACHO-17 WP1).
 *
 * - No hace NADA mientras `ANALYTICS_ENDPOINT` esté vacío: el usuario aporta la cuenta/endpoint
 *   (placeholder, no se inventa proveedor). El formato enviado es JSON genérico por POST.
 * - Respeta Do-Not-Track y Global Privacy Control.
 * - Solo escucha eventos que ya existen (`cx-open-quote`, `cx-wizard-level`, `cx-open-chat`) y clics
 *   delegados en enlaces `mailto:` / `wa.me`. No edita componentes.
 * - Nunca envía: URL con query (el enlace compartido codifica la cotización), correo, teléfono,
 *   texto libre del visitante ni el contenido del chat. Solo nombre del evento, ruta y props escalares cortas.
 */

/** Endpoint de recolección. PENDIENTE usuario: vacío = analítica desactivada. */
export const ANALYTICS_ENDPOINT = '';

export type TrackProps = Record<string, string | number | boolean>;

/** Entorno inyectable (tests); en el navegador se toma de `window`. */
export interface AnalyticsEnv {
  endpoint?: string;
  navigator?: { doNotTrack?: string | null; msDoNotTrack?: string | null; globalPrivacyControl?: boolean; sendBeacon?: (url: string, data?: BodyInit | null) => boolean };
  win?: { doNotTrack?: string | null };
  pathname?: string;
  fetchFn?: (url: string, init: RequestInit) => unknown;
}

const MAX_STR = 40;
const MAX_KEYS = 6;
const EMAIL_RE = /\S+@\S+\.\S+/;
const PHONE_RE = /\+?\d[\d\s().-]{6,}\d/;

/** Props limpias: escalares, claves cortas, strings acotados, sin correos ni teléfonos. */
export function sanitizeProps(props?: TrackProps): TrackProps {
  const out: TrackProps = {};
  if (!props) return out;
  let n = 0;
  for (const [k, v] of Object.entries(props)) {
    if (n >= MAX_KEYS) break;
    if (!/^[a-z0-9_]{1,24}$/i.test(k)) continue;
    if (typeof v === 'number') { if (Number.isFinite(v)) { out[k] = v; n++; } continue; }
    if (typeof v === 'boolean') { out[k] = v; n++; continue; }
    if (typeof v === 'string') {
      if (v.length > MAX_STR || EMAIL_RE.test(v) || PHONE_RE.test(v)) continue;
      out[k] = v; n++;
    }
  }
  return out;
}

/** true si el visitante pidió no ser rastreado (DNT o GPC). */
export function trackingBlocked(env: AnalyticsEnv = {}): boolean {
  const nav = env.navigator ?? (typeof navigator !== 'undefined' ? (navigator as AnalyticsEnv['navigator']) : undefined);
  const win = env.win ?? (typeof window !== 'undefined' ? (window as AnalyticsEnv['win']) : undefined);
  const dnt = nav?.doNotTrack ?? win?.doNotTrack ?? nav?.msDoNotTrack;
  if (dnt === '1' || dnt === 'yes') return true;
  return nav?.globalPrivacyControl === true;
}

/**
 * Registra un evento. Devuelve `true` solo si se envió; no hace nada (y devuelve `false`)
 * sin endpoint configurado o con Do-Not-Track activo.
 */
export function track(event: string, props?: TrackProps, env: AnalyticsEnv = {}): boolean {
  const endpoint = env.endpoint ?? ANALYTICS_ENDPOINT;
  if (!endpoint) return false;
  if (!/^[a-z0-9_]{1,40}$/i.test(event)) return false;
  if (trackingBlocked(env)) return false;
  const nav = env.navigator ?? (typeof navigator !== 'undefined' ? (navigator as AnalyticsEnv['navigator']) : undefined);
  const pathname = env.pathname ?? (typeof location !== 'undefined' ? location.pathname : '');
  const body = JSON.stringify({ event, props: sanitizeProps(props), path: pathname });
  try {
    if (nav?.sendBeacon && nav.sendBeacon(endpoint, body)) return true;
    const f = env.fetchFn ?? (typeof fetch !== 'undefined' ? (fetch as unknown as AnalyticsEnv['fetchFn']) : undefined);
    if (!f) return false;
    f(endpoint, { method: 'POST', body, keepalive: true, credentials: 'omit', headers: { 'content-type': 'text/plain' } });
    return true;
  } catch {
    return false;
  }
}

/** Clasifica un enlace por su href; null si no es un canal de contacto. */
export function classifyLink(href: string | null | undefined): 'cta_email' | 'cta_whatsapp' | null {
  if (!href) return null;
  const h = href.trim().toLowerCase();
  if (h.startsWith('mailto:')) return 'cta_email';
  if (/^https?:\/\/(wa\.me|api\.whatsapp\.com)(\/|\?|$)/.test(h)) return 'cta_whatsapp';
  return null;
}

interface ListenerTarget {
  addEventListener(type: string, fn: (e: Event) => void, opts?: unknown): void;
  removeEventListener(type: string, fn: (e: Event) => void, opts?: unknown): void;
}

/**
 * Engancha los eventos existentes y los clics delegados. Si no hay endpoint no engancha nada.
 * Devuelve la función para desmontar.
 */
export function initAnalytics(target: ListenerTarget, env: AnalyticsEnv = {}): () => void {
  const endpoint = env.endpoint ?? ANALYTICS_ENDPOINT;
  if (!endpoint) return () => {};
  const send = (event: string, props?: TrackProps) => track(event, props, { ...env, endpoint });

  const onQuote = (e: Event) => {
    const d = (e as CustomEvent).detail as { kind?: unknown } | undefined;
    send('abrir_cotizacion', typeof d?.kind === 'string' ? { kind: d.kind } : undefined);
  };
  const onLevel = (e: Event) => {
    const level = Number(((e as CustomEvent).detail as { level?: unknown } | undefined)?.level);
    send('wizard_nivel', Number.isFinite(level) ? { level } : undefined);
  };
  const onChat = () => send('chat_abierto');   // el detail trae el prompt: nunca se envía
  const onClick = (e: Event) => {
    const el = (e.target as Element | null)?.closest?.('a[href]');
    const kind = classifyLink(el?.getAttribute('href'));
    if (kind) send(kind);
  };

  target.addEventListener('cx-open-quote', onQuote);
  target.addEventListener('cx-wizard-level', onLevel);
  const onPrice = () => send('ver_precio');    // sin detail: la cotización no viaja
  target.addEventListener('cx-open-chat', onChat);
  target.addEventListener('cx-view-price', onPrice);
  target.addEventListener('click', onClick, true);
  // 2026-11-16: `LeadForm` emite `cx-lead-sent` al guardar un lead. Solo viajan idioma y medio elegido
  // («email» | «whatsapp» | «both»): nunca nombre, correo, teléfono ni mensaje (sanitizeProps además los filtra).
  const onLead = (e: Event) => {
    const d = (e as CustomEvent).detail as { lang?: unknown; contact?: unknown } | undefined;
    const props: TrackProps = {};
    if (d?.lang === 'es' || d?.lang === 'en') props.lang = d.lang;
    if (d?.contact === 'email' || d?.contact === 'whatsapp' || d?.contact === 'both') props.contact = d.contact;
    send('lead_enviado', props);
  };
  target.addEventListener('cx-lead-sent', onLead);
  return () => {
    target.removeEventListener('cx-lead-sent', onLead);
    target.removeEventListener('cx-view-price', onPrice);
    target.removeEventListener('cx-open-quote', onQuote);
    target.removeEventListener('cx-wizard-level', onLevel);
    target.removeEventListener('cx-open-chat', onChat);
    target.removeEventListener('click', onClick, true);
  };
}
