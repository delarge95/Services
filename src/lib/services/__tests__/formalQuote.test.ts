import { describe, it, expect } from 'vitest';
import { formalText, formalHtml, deliveryText } from '../formalQuote';
import type { FormalQuote } from '../formalQuote';

const base = (lang: 'es' | 'en', delivery: [number, number] | null): FormalQuote => ({
  lang, id: 'ABC1234', date: new Date('2026-11-15T12:00:00Z'), validDays: 15, currency: 'COP',
  main: { name: 'Visor 3D', code: 'WEB-01', tier: 'N2', tierLabel: 'Medio', min: 400000, max: 520000 },
  extras: [], adjustments: [], total: { min: 400000, max: 520000 }, delivery, payment: '50/50', rounds: '2',
  includes: [], config: [], url: 'https://services.alexwoodcock.me/cotizador/?svc=WEB-01',
  issuer: { name: 'Alex Woodcock', role: 'Real-Time 3D Developer', email: '3d@alexwoodcock.me', phone: '573054396581', web: 'alexwoodcock.me' },
});

describe('formalQuote — plazo de entrega', () => {
  it('colapsa «4–4» en un solo valor (ES y EN)', () => {
    expect(deliveryText('es', [4, 4])).toBe('4 días hábiles');
    expect(deliveryText('en', [4, 4])).toBe('4 business days');
    expect(deliveryText('es', [1, 1])).toBe('1 día hábil');
    expect(deliveryText('en', [1, 1])).toBe('1 business day');
  });
  it('mantiene el rango cuando difiere', () => {
    expect(deliveryText('es', [3, 5])).toBe('3–5 días hábiles');
    expect(deliveryText('en', [3, 5])).toBe('3–5 business days');
  });
  it('WhatsApp, correo y PDF no muestran «4–4» ni «4-4»', () => {
    for (const lang of ['es', 'en'] as const) {
      const q = base(lang, [4, 4]);
      for (const out of [formalText(q, 'whatsapp'), formalText(q, 'email'), formalHtml(q)]) {
        expect(out).not.toMatch(/4\s*[–-]\s*4/);
        expect(out).toContain(lang === 'es' ? '4 días hábiles' : '4 business days');
      }
    }
  });
  it('rango distinto sigue saliendo como rango en el texto y el PDF; sin plazo no rompe', () => {
    const q = base('es', [3, 5]);
    expect(formalText(q)).toContain('Entrega: 3–5 días hábiles');
    expect(formalHtml(q)).toContain('3–5 días hábiles');
    expect(formalText(base('es', null))).not.toContain('Entrega');
  });
  it('no cambia ninguna cifra del presupuesto', () => {
    const t = formalText(base('es', [4, 4]));
    expect(t).toContain('400.000');
    expect(t).toContain('520.000');
  });
});
