import { describe, it, expect } from 'vitest';
import * as React from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CASE_STUDIES, CLIENT_CLAIM, caseBadge } from '../../../data/services/caseStudies';
import { keepsNativeWheel, NATIVE_WHEEL_SELECTOR } from '../smoothScroll';

// Los componentes usan el runtime JSX automático de Astro; en vitest (esbuild clásico) hace falta React en el ámbito global.
(globalThis as { React?: unknown }).React = React;

// Import dinámico: con JSX a nivel de módulo (GoalPlates) React debe estar en el ámbito global ANTES de evaluar el módulo.
const load = async () => ({
  ...(await import('../../../components/services/hero/IntroHero')),
  ...(await import('../../../components/services/LiveDemoView')),
  ...(await import('../../../components/services/GuidedWizard')),
});

const read = (rel: string) => readFileSync(resolve(__dirname, '../../../', rel), 'utf8');

describe('WP4 — portada visible sin JS (P1-3)', () => {
  it('el HTML del servidor trae el titular y los dos botones como enlaces de ancla', async () => {
    const { IntroHero } = await load();
    const es = renderToStaticMarkup(createElement(IntroHero, { lang: 'es' }));
    const en = renderToStaticMarkup(createElement(IntroHero, { lang: 'en' }));
    expect(es).toMatch(/<h1[^>]*>.*De lo complejo.*esencial/s);
    expect(en).toMatch(/<h1[^>]*>.*From complex.*essential/s);
    expect(es).toContain('href="#cx-goals"');
    expect(es).toContain('href="#cx-show-h"');
    expect(es).not.toContain('<button');           // los botones de la portada ahora son <a href="#…">: operan sin hidratar
    expect(es).toContain('Cotizar mi proyecto');
    expect(en).toContain('Quote my project');
  });
  it('el HUD de la intro y su botón «Saltar» no existen en el HTML inicial (solo tras hidratar y solo si hay intro)', async () => {
    const { IntroHero } = await load();
    expect(renderToStaticMarkup(createElement(IntroHero, { lang: 'es' }))).not.toContain('ih-skip');
  });
  it('hero.css: solo se oculta el titular mientras haya (o vaya a haber) intro', () => {
    const css = read('components/services/hero/hero.css');
    expect(css).toMatch(/html:not\(\[data-cx-intro\]\) \.ih-hero:not\(\[data-seq\]\) \.ih-h1 \{ opacity: 1; \}/);
    expect(css).toMatch(/html:not\(\[data-cx-intro\]\) \.ih-hero:not\(\[data-seq\]\) :is\(\.ih-kicker, \.ih-sub, \.ih-ctas, \.ih-cue\)/);
    // «Saltar intro» ya no espera 1,5 s
    expect(css).not.toMatch(/\.ih-v34\.skip-on \.ih-skip/);
    expect(css).toMatch(/\.ih-v34 \.ih-skip \{ opacity: 1; pointer-events: auto;/);
  });
  it('IntroHero: «Saltar intro / Skip intro», Escape y reduced-motion', () => {
    const src = read('components/services/hero/IntroHero.tsx');
    expect(src).toContain("skip: 'Saltar intro'");
    expect(src).toContain("skip: 'Skip intro'");
    expect(src).toMatch(/e\.key === 'Escape'\) skipRef\.current\(\)/);
    expect(src).toContain('skipRef.current = ff;');
    expect(src).toContain("matchMedia('(prefers-reduced-motion: reduce)')");
    // 2026-12-25: auditoría aceptada por el usuario — el guion completo se conserva, pero corre rápido (ritmo anterior con ?intro=larga)
    expect(src).toContain('const K = slow ? 1.3 : short ? 0.35 : 0.42;');
    expect(src).toContain('w0: 5.6, w: 1.7');
  });
});

describe('WP4 — bundle inicial (P1-7 / P1-14)', () => {
  const src = read('components/services/GuidedWizard.tsx');
  it('GuidedWizard no importa de forma estática las piezas con three.js', () => {
    for (const m of ['./ShowcaseScene', './CaseStudyView', './LiveDemoView']) {
      expect(src).not.toMatch(new RegExp(`^import [^\\n]* from '${m.replace(/[./]/g, '\\$&')}';`, 'm'));
      expect(src).toContain(`import('${m}')`);
    }
    // IntroHero sí es estático (su titular sale en el HTML del servidor), pero SU motor 3D no
    expect(src).toMatch(/^import \{ IntroHero \} from '\.\/hero\/IntroHero';/m);
  });
  it('IntroHero no importa three.js, GLTF ni el GLB de forma estática: solo tipos + import() a pedido', () => {
    const hero = read('components/services/hero/IntroHero.tsx');
    expect(hero).toMatch(/^import type \* as THREE from 'three';/m);
    expect(hero).not.toMatch(/^import (?!type)[^\n]*from '(three|three\/|\.\.\/holybro)/m);
    for (const m of ["'three'", "'three/examples/jsm/environments/RoomEnvironment.js'", "'three/examples/jsm/libs/meshopt_decoder.module.js'", "'../holybro'"]) expect(hero).toContain(`import(${m})`);
  });
  it('LIVE_DEMO_IDS (espejo ligero) coincide con las claves de LIVE_DEMOS', async () => {
    const { LIVE_DEMOS, LIVE_DEMO_IDS } = await load();
    expect([...LIVE_DEMO_IDS].sort()).toEqual(Object.keys(LIVE_DEMOS).sort());
  });
  it('monta el pie de confianza en la portada, tras el trabajo propio', () => {
    const strip = src.indexOf('<ShowcaseStrip'), footer = src.indexOf('<TrustFooter lang={lang}');
    expect(strip).toBeGreaterThan(0);
    expect(footer).toBeGreaterThan(strip);
    expect(src.match(/<TrustFooter\b/g)).toHaveLength(1);   // una sola vez (la vista de resultado la monta WP3)
  });
  it('mantiene los eventos y el formato de history.state del wizard', () => {
    expect(src).toContain("new CustomEvent('cx-wizard-level'");
    expect(src).toContain("addEventListener('cx-wizard-back'");
    expect(src).toContain("cx: 'cotizador'");
  });
});

describe('WP4 — insignia del nivel 2 (P1-19)', () => {
  it('ninguna etiqueta dice «caso real» para trabajo propio', () => {
    const src = read('components/services/GuidedWizard.tsx');
    expect(src).not.toMatch(/Real case inside|Con caso real/);
    expect(src).toContain('caseBadge(CASE_STUDIES[o.id]');
    for (const [id, cs] of Object.entries(CASE_STUDIES)) {
      for (const lang of ['es', 'en'] as const) {
        const b = caseBadge(cs, lang);
        if (cs.origin !== 'client') expect(b, `${id}/${lang}`).not.toMatch(CLIENT_CLAIM);
        expect(b).not.toMatch(/caso real|real case/i);
      }
    }
  });
});

describe('WP4 — rueda del ratón (P1-14)', () => {
  type N = { parentElement: N | null; matches?: (s: string) => boolean; scrollTop: number; scrollHeight: number; clientHeight: number; oy?: string; ob?: string; sel?: string };
  const node = (o: Partial<N> & { parent?: N | null } = {}): N => ({
    parentElement: o.parent ?? null, scrollTop: 0, scrollHeight: 100, clientHeight: 100, oy: 'visible', ...o,
    matches: (s: string) => !!o.sel && s.includes(o.sel),
  });
  const style = (n: unknown) => ({ overflowY: (n as N).oy ?? 'visible', overscrollBehaviorY: (n as N).ob });
  const root = node(), body = node({ parent: root });
  const run = (start: N, dy: number) => keepsNativeWheel(start, dy, style, root, body);

  it('página normal: se amortigua (no es nativo)', () => {
    expect(run(node({ parent: body }), 100)).toBe(false);
  });
  it('contenedor con scroll propio que aún se mueve: nativo', () => {
    const list = node({ parent: body, oy: 'auto', scrollHeight: 600, clientHeight: 200, scrollTop: 0 });
    expect(run(node({ parent: list }), 100)).toBe(true);
    expect(run(node({ parent: list }), -100)).toBe(false);   // ya arriba y subiendo → cede a la página
  });
  it('en el tope con overscroll-behavior: contain/none la rueda NO se encadena a la página', () => {
    for (const ob of ['contain', 'none']) {
      const list = node({ parent: body, oy: 'auto', ob, scrollHeight: 600, clientHeight: 200, scrollTop: 400 });
      expect(run(node({ parent: list }), 100)).toBe(true);   // al final y bajando
    }
  });
  it('diálogos, chat y modales conservan la rueda nativa aunque no tengan scroll propio', () => {
    for (const sel of ['[role="dialog"]', '[aria-modal="true"]', '[data-wheel-native]', 'dialog', 'textarea']) {
      expect(NATIVE_WHEEL_SELECTOR).toContain(sel);
      const dlg = node({ parent: body, sel });
      expect(run(node({ parent: dlg }), 100)).toBe(true);
    }
  });
  it('overflow overlay también cuenta; contenedores sin desbordamiento real, no', () => {
    expect(run(node({ parent: node({ parent: body, oy: 'overlay', scrollHeight: 500, clientHeight: 100 }) }), 50)).toBe(true);
    expect(run(node({ parent: node({ parent: body, oy: 'auto', scrollHeight: 100, clientHeight: 100 }) }), 50)).toBe(false);
  });
});
