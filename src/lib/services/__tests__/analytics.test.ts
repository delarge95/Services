import { describe, expect, it, vi } from 'vitest';
import { ANALYTICS_ENDPOINT, classifyLink, initAnalytics, sanitizeProps, track, trackingBlocked } from '../analytics';

const EP = 'https://collector.example.test/e';

function mkEnv(over: Record<string, unknown> = {}) {
  const sendBeacon = vi.fn(() => true);
  return { sendBeacon, env: { endpoint: EP, pathname: '/cotizador/', navigator: { doNotTrack: null, sendBeacon }, ...over } };
}

/** EventTarget mínimo (el entorno de vitest es node, sin DOM). */
function mkTarget() {
  const h = new Map<string, Array<(e: Event) => void>>();
  return {
    addEventListener: (t: string, f: (e: Event) => void) => { h.set(t, [...(h.get(t) ?? []), f]); },
    removeEventListener: (t: string, f: (e: Event) => void) => { h.set(t, (h.get(t) ?? []).filter((x) => x !== f)); },
    fire: (t: string, e: unknown) => (h.get(t) ?? []).forEach((f) => f(e as Event)),
    count: () => [...h.values()].reduce((n, a) => n + a.length, 0),
  };
}

describe('analytics · sin endpoint no hace nada', () => {
  it('el endpoint por defecto está vacío (el usuario aporta la cuenta)', () => {
    expect(ANALYTICS_ENDPOINT).toBe('');
  });
  it('track devuelve false y no envía', () => {
    const sendBeacon = vi.fn(() => true);
    expect(track('wizard_nivel', { level: 2 }, { navigator: { sendBeacon } })).toBe(false);
    expect(sendBeacon).not.toHaveBeenCalled();
  });
  it('initAnalytics no engancha ningún listener', () => {
    const t = mkTarget();
    const off = initAnalytics(t, {});
    expect(t.count()).toBe(0);
    expect(typeof off).toBe('function');
  });
});

describe('analytics · Do-Not-Track', () => {
  it('DNT=1, "yes" o GPC bloquean', () => {
    expect(trackingBlocked({ navigator: { doNotTrack: '1' } })).toBe(true);
    expect(trackingBlocked({ navigator: { doNotTrack: 'yes' } })).toBe(true);
    expect(trackingBlocked({ navigator: { globalPrivacyControl: true } })).toBe(true);
    expect(trackingBlocked({ navigator: { doNotTrack: '0' } })).toBe(false);
  });
  it('con DNT no se envía aunque haya endpoint', () => {
    const { sendBeacon, env } = mkEnv({ navigator: { doNotTrack: '1', sendBeacon: vi.fn(() => true) } });
    expect(track('x', {}, env)).toBe(false);
    expect(sendBeacon).not.toHaveBeenCalled();
  });
});

describe('analytics · envío', () => {
  it('con endpoint envía JSON con evento, props limpias y solo la ruta (sin query)', () => {
    const { sendBeacon, env } = mkEnv();
    expect(track('wizard_nivel', { level: 2 }, env)).toBe(true);
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    const [url, body] = sendBeacon.mock.calls[0] as unknown as [string, string];
    expect(url).toBe(EP);
    expect(JSON.parse(body)).toEqual({ event: 'wizard_nivel', props: { level: 2 }, path: '/cotizador/' });
  });
  it('cae a fetch (sin credenciales) si sendBeacon no está o falla', () => {
    const fetchFn = vi.fn();
    expect(track('a', {}, { endpoint: EP, pathname: '/', navigator: {}, fetchFn })).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect((fetchFn.mock.calls[0][1] as RequestInit).credentials).toBe('omit');
  });
  it('rechaza nombres de evento inválidos', () => {
    const { sendBeacon, env } = mkEnv();
    expect(track('con espacios y @', {}, env)).toBe(false);
    expect(sendBeacon).not.toHaveBeenCalled();
  });
});

describe('analytics · sanitizeProps (sin datos personales)', () => {
  it('descarta correos, teléfonos, textos largos y claves raras', () => {
    const p = sanitizeProps({ ok: 'web-app', n: 3, b: true, mail: 'alguien@correo.com', tel: '+57 300 123 4567', largo: 'x'.repeat(41), 'mala clave': 'a' });
    expect(p).toEqual({ ok: 'web-app', n: 3, b: true });
  });
  it('limita el número de claves', () => {
    const many = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`k${i}`, i]));
    expect(Object.keys(sanitizeProps(many))).toHaveLength(6);
  });
});

describe('analytics · enlaces y eventos existentes', () => {
  it('classifyLink reconoce mailto y wa.me, ignora el resto', () => {
    expect(classifyLink('mailto:a@b.co?subject=x')).toBe('cta_email');
    expect(classifyLink('https://wa.me/573000000000?text=hola')).toBe('cta_whatsapp');
    expect(classifyLink('https://api.whatsapp.com/send?phone=1')).toBe('cta_whatsapp');
    expect(classifyLink('https://example.com/wa.me')).toBeNull();
    expect(classifyLink('https://wa.me.evil.com/')).toBeNull();
    expect(classifyLink(null)).toBeNull();
  });

  it('escucha cx-open-quote, cx-wizard-level, cx-open-chat y clics; el prompt del chat nunca viaja', () => {
    const { sendBeacon, env } = mkEnv();
    const t = mkTarget();
    const off = initAnalytics(t, env);
    expect(t.count()).toBe(6);   // 2026-11-16: + cx-lead-sent
    t.fire('cx-open-quote', { detail: { kind: 'wizard', answers: { x: 1 } } });
    t.fire('cx-wizard-level', { detail: { level: 3 } });
    t.fire('cx-open-chat', { detail: { prompt: 'mi correo es a@b.com' } });
    const link = (href: string) => ({ target: { closest: () => ({ getAttribute: () => href }) } });
    t.fire('click', link('mailto:x@y.co'));
    t.fire('click', link('https://wa.me/57300'));
    t.fire('click', link('https://example.com'));
    const sent = sendBeacon.mock.calls.map((c) => JSON.parse((c as unknown as [string, string])[1]));
    expect(sent.map((s) => s.event)).toEqual(['abrir_cotizacion', 'wizard_nivel', 'chat_abierto', 'cta_email', 'cta_whatsapp']);
    expect(sent[0].props).toEqual({ kind: 'wizard' });
    expect(sent[1].props).toEqual({ level: 3 });
    expect(sent[2].props).toEqual({});
    off();
    expect(t.count()).toBe(0);
  });
});
