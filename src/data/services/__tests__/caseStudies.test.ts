/**
 * Tests de caseStudies.ts (WP5, DESPACHO-17): esquema de casos/piezas, etiquetas veraces y navegación de pestañas.
 * Solo lectura: no escribe nada.
 */
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  CASE_STUDIES, SHOWCASE_PIECES, CLIENT_CLAIM, caseBadge, caseContext, caseKicker, evidenceLabel, isPublishable,
  nextTabIndex, originLabel, pieceLabel, validateCaseStudy, validateShowcasePiece,
} from '../caseStudies';
import type { CaseStudy, ShowcasePiece } from '../caseStudies';

const base: CaseStudy = {
  title: 'T', subtitle: 'S', source: 'Fuente', origin: 'own', evidence: 'verified',
  facts: [{ value: '1', label: 'x' }],
};

describe('casos existentes', () => {
  it('todos son válidos y ninguno es de cliente', () => {
    for (const [id, cs] of Object.entries(CASE_STUDIES)) {
      expect(validateCaseStudy(id, cs), id).toEqual([]);
      expect(cs.origin, id).not.toBe('client');
    }
  });
  it('ninguna etiqueta pública dice «caso real» (ES/EN) para trabajo propio', () => {
    for (const cs of Object.values(CASE_STUDIES)) {
      for (const lang of ['es', 'en'] as const) {
        for (const t of [caseKicker(cs, lang), caseBadge(cs, lang), caseContext(cs, lang), pieceLabel(cs, lang)]) expect(t).not.toMatch(CLIENT_CLAIM);
      }
    }
  });
  it('rotula el proyecto de grado como «Proyecto propio · tesis» / «Own project · thesis»', () => {
    expect(caseKicker(CASE_STUDIES['CAD-01'], 'es')).toBe('Proyecto propio · tesis');
    expect(caseKicker(CASE_STUDIES['CAD-01'], 'en')).toBe('Own project · thesis');
    expect(caseBadge(CASE_STUDIES['CAD-01'], 'es')).toBe('Con proyecto propio');
    expect(caseBadge(CASE_STUDIES['CAD-01'], 'en')).toBe('Own project inside');
  });
  it('la línea de contexto aclara que no es un encargo de cliente', () => {
    expect(caseContext(CASE_STUDIES['CAD-01'], 'es')).toContain('no es un encargo de cliente');
    expect(caseContext(CASE_STUDIES['CAD-01'], 'en')).toContain('not a client engagement');
    expect(caseContext(CASE_STUDIES['CAD-01'], 'es')).toContain('Cifras con fuente');
  });
  it('las cifras de CAD-01 no cambiaron (breakdown 04)', () => {
    expect(CASE_STUDIES['CAD-01'].facts?.map((f) => f.value)).toEqual(['28', '30', '257', '168']);
    expect(CASE_STUDIES['PIPE-01'].facts?.map((f) => f.value)).toEqual(['3', '20', '168']);
    expect(CASE_STUDIES['CON-01'].facts?.map((f) => f.value)).toEqual(['LOD', '4']);
  });
  it('el enlace del prototipo es https y apunta al dominio canónico del código', () => {
    for (const cs of Object.values(CASE_STUDIES)) expect(cs.liveUrl).toBe('https://twinsight.alexwoodcock.me/');
  });
});

describe('validateCaseStudy', () => {
  it('acepta un caso mínimo válido', () => expect(validateCaseStudy('X', base)).toEqual([]));
  it('exige título, subtítulo y fuente', () => {
    const p = validateCaseStudy('X', { ...base, title: '', subtitle: ' ', source: '' });
    expect(p.length).toBe(3);
  });
  it('rechaza origin/evidence inválidos', () => {
    const p = validateCaseStudy('X', { ...base, origin: 'real' as never, evidence: 'ok' as never });
    expect(p.join('|')).toMatch(/origin inválido/);
    expect(p.join('|')).toMatch(/evidence inválido/);
  });
  it('un caso de cliente exige evidencia verificada', () => {
    expect(validateCaseStudy('X', { ...base, origin: 'client', evidence: 'prototype' }).join('|')).toMatch(/exige evidence/);
    expect(validateCaseStudy('X', { ...base, origin: 'client', evidence: 'verified' })).toEqual([]);
  });
  it('una pieza placeholder no puede traer cifras', () => {
    expect(validateCaseStudy('X', { ...base, evidence: 'placeholder' }).join('|')).toMatch(/placeholder/);
    expect(validateCaseStudy('X', { ...base, evidence: 'placeholder', facts: undefined, deck: true })).toEqual([]);
  });
  it('un proyecto propio no puede llamarse «caso real» en ningún idioma; uno de cliente sí', () => {
    expect(validateCaseStudy('X', { ...base, subtitle: 'Un caso real de ingeniería' }).join('|')).toMatch(/caso real/);
    expect(validateCaseStudy('X', { ...base, en: { title: 't', subtitle: 'A real case', source: 's', facts: ['x'] } }).join('|')).toMatch(/caso real/);
    expect(validateCaseStudy('X', { ...base, origin: 'client', subtitle: 'Un caso real' })).toEqual([]);
  });
  it('exige que EN coincida en longitud con ES', () => {
    const cs: CaseStudy = { ...base, en: { title: 't', subtitle: 's', source: 'f', facts: [] } };
    expect(validateCaseStudy('X', cs).join('|')).toMatch(/en\.facts/);
  });
  it('exige liveUrl https y contenido', () => {
    expect(validateCaseStudy('X', { ...base, liveUrl: 'http://x' }).join('|')).toMatch(/https/);
    expect(validateCaseStudy('X', { ...base, facts: undefined }).join('|')).toMatch(/sin contenido/);
  });
});

describe('etiquetas', () => {
  it('cubren origen y evidencia en ES y EN', () => {
    expect(originLabel('thesis', 'en')).toBe('Own project · thesis');
    expect(originLabel('study', 'es')).toBe('Estudio propio');
    expect(originLabel('client', 'es')).toBe('Caso de cliente');
    expect(evidenceLabel('placeholder', 'es')).toBe('Material pendiente');
    expect(evidenceLabel('verified', 'en')).toBe('Sourced figures');
    expect(pieceLabel({ origin: 'own', evidence: 'prototype' }, 'es')).toBe('Proyecto propio · Prototipo');
  });
  it('isPublishable oculta solo los placeholder', () => {
    expect(isPublishable({ evidence: 'placeholder' })).toBe(false);
    for (const e of ['verified', 'study', 'prototype'] as const) expect(isPublishable({ evidence: e })).toBe(true);
  });
});

describe('SHOWCASE_PIECES', () => {
  it('son válidas, con ids únicos y todas publicables hoy', () => {
    const ids = SHOWCASE_PIECES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of SHOWCASE_PIECES) { expect(validateShowcasePiece(p), p.id).toEqual([]); expect(isPublishable(p)).toBe(true); }
  });
  it('no incluye casos que aún no existen en docs (Human Character Pipeline, ARA)', () => {
    const txt = JSON.stringify(SHOWCASE_PIECES) + JSON.stringify(CASE_STUDIES);
    expect(txt).not.toMatch(/Human Character|\bARA\b/);
  });
  it('sus imágenes y videos existen en public/', () => {
    const root = join(process.cwd(), 'public');
    for (const p of SHOWCASE_PIECES) {
      for (const f of [p.img, p.video]) {
        if (!f) continue;
        expect(existsSync(join(root, f.replace(/^\//, ''))), f).toBe(true);
      }
    }
  });
  it('validateShowcasePiece detecta textos faltantes, evidencia inválida y rótulo «trabajo real»', () => {
    const ok: ShowcasePiece = { ...SHOWCASE_PIECES[0] };
    expect(validateShowcasePiece({ ...ok, title: ['solo es', ''] }).join('|')).toMatch(/title necesita/);
    expect(validateShowcasePiece({ ...ok, evidence: 'x' as never }).join('|')).toMatch(/evidence inválido/);
    expect(validateShowcasePiece({ ...ok, tag: ['Trabajo real', 'Real work'] }).join('|')).toMatch(/caso real/);
    expect(validateShowcasePiece({ ...ok, target: { rootChoice: '', subChoice: 'a' } }).join('|')).toMatch(/target/);
  });
});

describe('nextTabIndex (pestañas con teclado)', () => {
  it('flechas con vuelta, Home y End', () => {
    expect(nextTabIndex('ArrowRight', 2, 3)).toBe(0);
    expect(nextTabIndex('ArrowLeft', 0, 3)).toBe(2);
    expect(nextTabIndex('ArrowRight', 0, 3)).toBe(1);
    expect(nextTabIndex('Home', 2, 3)).toBe(0);
    expect(nextTabIndex('End', 0, 3)).toBe(2);
  });
  it('ignora otras teclas y listas vacías', () => {
    expect(nextTabIndex('Enter', 0, 3)).toBeNull();
    expect(nextTabIndex('ArrowRight', 0, 0)).toBeNull();
  });
});
