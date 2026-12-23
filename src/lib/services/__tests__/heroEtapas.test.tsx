import { describe, it, expect } from 'vitest';
import * as React from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
(globalThis as { React?: unknown }).React = React;
const load = () => import('../../../components/services/hero/IntroHero');
const read = (rel: string) => readFileSync(resolve(__dirname, '../../../', rel), 'utf8');

describe('ciclo 49 — recorrido continuo del dron', () => {
  it('siempre hay algo moviéndose: los tramos cubren todo el recorrido sin huecos', async () => {
    const { ST } = await load();
    // la cámara orbita hasta 5 y el icono gira hasta el final; aquí, los cambios del propio dron
    const spans = [[ST.a0, ST.a1], [ST.x0, ST.x1], [ST.b0, ST.b1], [ST.c0, ST.c1], [ST.y0, ST.y1], [ST.d0, ST.d1], [ST.i0, ST.i1]];
    for (const [a, b] of spans) expect(b).toBeGreaterThan(a);
    for (let i = 1; i < spans.length; i++) expect(spans[i][0] - Math.max(...spans.slice(0, i).map((x) => x[1]))).toBeLessThanOrEqual(0.61);
  });
  it('se desarma entre realista y esencial, y se arma entre líneas y plano 2D', async () => {
    const { ST } = await load();
    expect(ST.x0).toBeLessThan(ST.b0); expect(ST.x1).toBeLessThanOrEqual(ST.b1);
    expect(ST.y0).toBeGreaterThanOrEqual(ST.c1); expect(ST.y1).toBeLessThanOrEqual(ST.d1); expect(ST.d1).toBeLessThanOrEqual(ST.i0);
  });
  it('el icono se queda grande al menos 0,7 pantallas antes de encogerse', async () => {
    const { ST } = await load(); expect(ST.pin - ST.i1).toBeGreaterThanOrEqual(0.7);
  });
  it('una frase por tramo, sin solaparse, en los dos idiomas', async () => {
    const { STAGES, LINES_AT } = await load();
    for (const l of ['es', 'en'] as const) { expect(STAGES[l].lines).toHaveLength(LINES_AT.length); STAGES[l].lines.forEach((x) => expect(x.trim()).not.toBe('')); }
    LINES_AT.flat().reduce((a, b) => { expect(b).toBeGreaterThan(a); return b; }, 0);
  });
  it('sin hidratar la portada no reserva el recorrido: el alto extra solo existe con data-cx-hero', async () => {
    const { IntroHero } = await load();
    expect(renderToStaticMarkup(createElement(IntroHero, { lang: 'es' }))).not.toContain('ih-stage');
    expect(read('components/services/hero/hero.css')).toMatch(/html\[data-cx-hero='etapas'\] \.ih-run \{ height:/);
  });
  it('el azar del despiece es el mismo en GPU y CPU (cxHq), para que realista y esencial coincidan en la línea', () => {
    const src = read('components/services/hero/IntroHero.tsx');
    expect(src).not.toMatch(/cxHash\(aOff/);
  });
});
