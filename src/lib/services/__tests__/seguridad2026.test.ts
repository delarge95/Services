import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { initAnalytics } from '../analytics';
import { decodeShare, encodeShare, sanitizeShareVals, SHARE_LIMITS } from '../share';
import { parseChatText, stripChatMarkdown } from '../chat/markdownLite';
import { emitLeadSent, leadSentDetail } from '../../../components/services/LeadForm';

/** Segunda pasada de seguridad + analítica del lead (2026-11-16). Informe: docs/servicios/SEGURIDAD_COTIZADOR_2026-11-16.md */
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o), 'utf8').toString('base64');

describe('cx-lead-sent — LeadForm → analítica, sin datos personales', () => {
  it('el detail solo lleva idioma y medio de contacto', () => {
    expect(leadSentDetail('en', true, false)).toEqual({ lang: 'en', contact: 'email' });
    expect(leadSentDetail('es', false, true)).toEqual({ lang: 'es', contact: 'whatsapp' });
    expect(leadSentDetail(undefined, true, true)).toEqual({ lang: 'es', contact: 'both' });
    expect(Object.keys(leadSentDetail('es', true, true)).sort()).toEqual(['contact', 'lang']);
  });
  it('emitLeadSent dispara el evento en el destino y nunca lanza', () => {
    const seen: Event[] = [];
    const ok = emitLeadSent({ lang: 'es', contact: 'email' }, { dispatchEvent: (e) => { seen.push(e); return true; } });
    expect(ok).toBe(true);
    expect(seen[0].type).toBe('cx-lead-sent');
    expect((seen[0] as CustomEvent).detail).toEqual({ lang: 'es', contact: 'email' });
    // campos extra (p. ej. si alguien pasara el formulario entero) no viajan
    emitLeadSent({ lang: 'es', contact: 'email', email: 'ana@empresa.co', name: 'Ana' } as never, { dispatchEvent: (e) => { seen.push(e); return true; } });
    expect(JSON.stringify((seen[1] as CustomEvent).detail)).not.toMatch(/ana|empresa/i);
    expect(emitLeadSent({ lang: 'es', contact: 'email' }, { dispatchEvent: () => { throw new Error('x'); } })).toBe(false);
    expect(emitLeadSent({ lang: 'es', contact: 'email' })).toBe(false);   // entorno node: sin window
  });
  it('LeadForm emite el evento solo tras un envío correcto', () => {
    const src = readFileSync('src/components/services/LeadForm.tsx', 'utf8');
    const okBranch = src.slice(src.indexOf('if (res.ok) {'), src.indexOf('if (res.status === 422)'));
    expect(okBranch).toContain("setStatus('ok')");
    expect(okBranch).toContain('emitLeadSent(leadSentDetail(');
    expect(src.match(/emitLeadSent\(leadSentDetail\(/g)).toHaveLength(1);
  });
  it('analytics escucha cx-lead-sent → lead_enviado y descarta cualquier dato personal del detail', () => {
    const sendBeacon = vi.fn(() => true);
    const h = new Map<string, Array<(e: Event) => void>>();
    const target = {
      addEventListener: (t: string, f: (e: Event) => void) => { h.set(t, [...(h.get(t) ?? []), f]); },
      removeEventListener: (t: string, f: (e: Event) => void) => { h.set(t, (h.get(t) ?? []).filter((x) => x !== f)); },
    };
    const off = initAnalytics(target, { endpoint: 'https://collector.example.test/e', pathname: '/cotizador/', navigator: { doNotTrack: null, sendBeacon } });
    const fire = (detail: unknown) => (h.get('cx-lead-sent') ?? []).forEach((f) => f({ detail } as unknown as Event));
    fire({ lang: 'en', contact: 'whatsapp' });
    fire({ lang: 'es', contact: 'both', email: 'ana@empresa.co', name: 'Ana Pérez', whatsapp: '+573001112233', message: 'hola' });
    fire(undefined);
    const sent = sendBeacon.mock.calls.map((c) => JSON.parse((c as unknown as [string, string])[1]));
    expect(sent.map((s) => s.event)).toEqual(['lead_enviado', 'lead_enviado', 'lead_enviado']);
    expect(sent[0].props).toEqual({ lang: 'en', contact: 'whatsapp' });
    expect(sent[1].props).toEqual({ lang: 'es', contact: 'both' });
    expect(sent[2].props).toEqual({});
    expect(JSON.stringify(sent)).not.toMatch(/ana|empresa|3001112233|hola/i);
    off();
    expect(h.get('cx-lead-sent')).toHaveLength(0);
  });
});

describe('enlace compartido hostil — decodeShare', () => {
  it('ida y vuelta de un estado legítimo no cambia', () => {
    const st = { serviceId: 'WEB-05', vals: { numSecciones: 6, estilo: 'Realista', audio: true }, currency: 'COP' as const, firstClient: true, urgency: 'none' as const, quantity: 2 };
    expect(decodeShare('?' + encodeShare(st))).toEqual(st);
  });
  it('descarta estructuras anidadas, claves peligrosas y texto enorme', () => {
    const v = sanitizeShareVals({ ok: 3, t: 'x', b: false, nested: { a: 1 }, arr: [1], nul: null, inf: Infinity, 'con espacio': 1, constructor: 'x', big: 'y'.repeat(SHARE_LIMITS.maxStr + 1), ctl: 'a\u0000b\nc' });
    expect(v).toEqual({ ok: 3, t: 'x', b: false, ctl: 'abc' });
    expect(sanitizeShareVals(JSON.parse('{"__proto__":{"polluted":1},"a":1}'))).toEqual({ a: 1 });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(sanitizeShareVals([1, 2])).toEqual({});
    expect(sanitizeShareVals('x')).toEqual({});
    expect(Object.keys(sanitizeShareVals(Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`k${i}`, i]))))).toHaveLength(SHARE_LIMITS.maxKeys);
  });
  it('svc con marcado o demasiado largo → null; cantidad acotada; v no-objeto → vals vacíos', () => {
    expect(decodeShare('?svc=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E')).toBeNull();
    expect(decodeShare('?svc=' + 'A'.repeat(40))).toBeNull();
    expect(decodeShare('?svc=WEB-01&qty=1e9')!.quantity).toBe(SHARE_LIMITS.maxQty);
    expect(decodeShare('?svc=WEB-01&qty=-5')!.quantity).toBe(1);
    expect(decodeShare('?svc=WEB-01&qty=2.9')!.quantity).toBe(2);
    expect(decodeShare('?svc=WEB-01&v=' + encodeURIComponent(b64([1, 2, 3])))!.vals).toEqual({});
    expect(decodeShare('?svc=WEB-01&v=' + encodeURIComponent(b64({ a: { b: '<script>' } })))!.vals).toEqual({});
    expect(decodeShare('?svc=WEB-01&v=' + 'A'.repeat(SHARE_LIMITS.maxSearch))).toBeNull();
  });
});

describe('XSS — el chat no interpreta marcado', () => {
  it('parseChatText devuelve solo texto: etiquetas y esquemas quedan como caracteres', () => {
    const evil = '<img src=x onerror=alert(1)> **<script>alert(1)</script>** [clic](javascript:alert(1)) ![x](https://evil.test/p.png)';
    const blocks = parseChatText(evil);
    const texts = blocks.flatMap((b) => (b.type === 'p' ? b.lines : b.items).flat().map((x) => x.text));
    expect(texts.join('')).toContain('<img src=x onerror=alert(1)>');     // texto literal, React lo escapa
    expect(texts.join('')).not.toContain('javascript:');                   // el destino del enlace se descarta
    expect(texts.join('')).not.toContain('evil.test');
    expect(stripChatMarkdown(evil)).not.toContain('](');
    for (const b of blocks) expect(['p', 'ul', 'ol']).toContain(b.type);
  });
  it('los componentes del chat y del formulario no usan HTML crudo', () => {
    for (const f of ['src/components/services/chat/CotizadorChat.tsx', 'src/components/services/LeadForm.tsx', 'src/components/services/QuoteCta.tsx']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/dangerouslySetInnerHTML=|\.innerHTML\s*=/);
    }
  });
});
