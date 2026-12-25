import { describe, it, expect } from 'vitest';
import * as React from 'react';
import { encodeShare, decodeShare, sanitizeShareExtras, quoteId } from '../share';
import type { ShareState } from '../share';
import { SERVICES } from '../../../data/services/catalogCore';
import { esDisplay } from '../../../data/services/i18nMore';

(globalThis as { React?: unknown }).React = React;
const { validityDays, validityNote } = await import('../../../components/services/CotizadorRedesign');

const base: ShareState = { serviceId: 'WEB-01', vals: { numHotspots: 6 }, currency: 'COP', firstClient: true, urgency: '72h', quantity: 1 };

describe('Enlace compartido con servicios añadidos (U-06)', () => {
  it('ida y vuelta exacta con añadidos', () => {
    const s: ShareState = { ...base, extras: [{ serviceId: 'RTA-01', vals: { numPiezas: 12, rigged: false }, labelEs: 'La creación del modelo 3D', notaEs: undefined }] };
    expect(decodeShare(`?${encodeShare(s)}`)).toEqual(s);
  });
  it('sin añadidos el enlace y el id no cambian', () => {
    expect(encodeShare({ ...base, extras: [] })).toBe(encodeShare(base));
    expect(encodeShare(base)).not.toContain('x=');
    expect(quoteId({ ...base, extras: [] })).toBe(quoteId(base));
  });
  it('descarta entradas manipuladas', () => {
    expect(sanitizeShareExtras('x')).toEqual([]);
    expect(sanitizeShareExtras([null, { s: '<b>' }, { s: 5 }])).toEqual([]);
    expect(sanitizeShareExtras(Array.from({ length: 50 }, () => ({ s: 'RTA-01', v: {} })))).toHaveLength(6);
    expect(sanitizeShareExtras([{ s: 'RTA-01', v: { __proto__: 1, a: [1] }, l: 'x'.repeat(500) }])).toEqual([{ serviceId: 'RTA-01', vals: {}, labelEs: '', notaEs: undefined }]);
  });
});

describe('Validez de la cotización (U-11)', () => {
  it('con descuento, nunca pasa del último día del descuento', () => {
    expect(validityDays(true, new Date('2026-12-25T15:00:00Z'))).toBe(6);
    expect(validityDays(true, new Date('2027-01-01T03:00:00Z'))).toBe(0);    // 31 dic, 22:00 en Colombia
    expect(validityDays(true, new Date('2026-12-01T15:00:00Z'))).toBe(15);
    expect(validityNote('es', true, new Date('2026-12-25T15:00:00Z'))).toBe('Rango orientativo · válido hasta el 31 dic 2026');
  });
  it('sin descuento, o ya vencido, son 15 días', () => {
    expect(validityDays(false, new Date('2026-12-25T15:00:00Z'))).toBe(15);
    expect(validityDays(true, new Date('2027-01-05T15:00:00Z'))).toBe(15);
  });
});

describe('Textos del catálogo en español (T-04, T-13)', () => {
  it('lo que se muestra no lleva códigos internos ni palabras sin tilde conocidas', () => {
    const bad = /\b(RTA-\d|SLA|DOM|disolucion|orbita|tecnic[ao]s?|busqueda|particulas|iluminacion|composicion|semantica|generacion|Diagnostico|Consultoria|auditorias?|grabacion|liquidos|energia|automatico|explicito|Parametros|Version)\b|tier L/;
    const shown = SERVICES.flatMap((s) => [s.descripcionEs, ...s.entregablesEs].map(esDisplay));
    expect(shown.filter((t) => bad.test(t))).toEqual([]);
  });
});
