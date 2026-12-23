import { describe, it, expect } from 'vitest';
import * as React from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LeadForm, LEAD_ENDPOINT } from '../../../components/services/LeadForm';
import { TrustFooter, trustLinks } from '../../../components/services/TrustFooter';
import { QuoteCta, WA_GREEN } from '../../../components/services/QuoteCta';
import { HOW_IT_WORKS } from '../../../data/services/branding';

// Los componentes usan el runtime JSX automático de Astro; en vitest (esbuild clásico) hace falta React en el ámbito global.
(globalThis as { React?: unknown }).React = React;

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

describe('WP2 — LeadForm', () => {
  const props = { summary: 'Cotización N.º ABC1234 — visor 3D', url: 'https://services.alexwoodcock.me/cotizador/?svc=WEB-01', quoteId: 'ABC1234' };
  it('apunta al /lead del mismo worker que el chat', () => {
    expect(LEAD_ENDPOINT).toMatch(/^https:\/\/.+\/lead$/);
    expect(LEAD_ENDPOINT).not.toMatch(/\/chat/);
  });
  it('bilingüe, con etiquetas, honeypot y consentimiento', () => {
    const es = html(createElement(LeadForm, { ...props, lang: 'es' }));
    const en = html(createElement(LeadForm, { ...props, lang: 'en' }));
    expect(es).toContain('Envíame esta cotización');
    expect(en).toContain('Send me this quote');
    for (const out of [es, en]) {
      expect(out).toContain('name="website"');          // honeypot
      expect(out).toContain('aria-hidden="true"');
      expect(out).toContain('type="checkbox"');          // consentimiento
      expect(out).toMatch(/<label[^>]*for="[^"]+"/);     // etiquetas asociadas
      expect(out).not.toMatch(/\[[A-Z_]{3,}\]/);          // sin placeholders visibles
    }
    expect(es).not.toContain('Send me');
    expect(en).not.toContain('Envíame');
  });
});

describe('WP2 — TrustFooter', () => {
  it('renderiza identidad y enlaces reales, sin placeholders', () => {
    for (const lang of ['es', 'en'] as const) {
      const out = html(createElement(TrustFooter, { lang }));
      expect(out).toContain('Alex Woodcock');
      expect(out).toContain('github.com/delarge95');
      expect(out).not.toMatch(/\[[A-Z_]{3,}\]/);
      expect(out).not.toMatch(/href="\[/);
    }
    expect(html(createElement(TrustFooter, { lang: 'en' }))).toContain('Who is behind this');
  });
  it('todos los enlaces son https reales (ningún placeholder)', () => {
    const l = trustLinks('es');
    expect(l.length).toBeGreaterThanOrEqual(3);
    for (const i of l) expect(i.href).toMatch(/^https:\/\/[^[\]]+$/);
  });
});

describe('WP2 — QuoteCta y branding', () => {
  it('conserva mailto y wa.me, lleva el quoteId y el botón de WhatsApp cumple AA', () => {
    const out = html(createElement(QuoteCta, { summary: 'Resumen de prueba', url: 'https://x.test/', quoteId: 'ABC1234' }));
    expect(out).toContain('mailto:');
    expect(out).toContain('https://wa.me/');
    expect(decodeURIComponent(out)).toContain('Ref. ABC1234');
    expect(out).toContain(WA_GREEN);
    // contraste blanco sobre WA_GREEN ≥ 4,5:1
    const ch = [1, 3, 5].map((i) => parseInt(WA_GREEN.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    const lum = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    expect(1.05 / (lum + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
  it('no promete que el precio «rara vez cambia más de 10%»', () => {
    expect(JSON.stringify(HOW_IT_WORKS)).not.toMatch(/10\s?%/);
  });
});
