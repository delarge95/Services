import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { unitLabel, withUnit } from '../unitLabel';
import { SERVICE_VARIABLES } from '../../../data/services/serviceVariables';

describe('unitLabel — singular cuando el valor es 1 (pulido 2026-11-16)', () => {
  it('«1 scenes» → «1 scene»; el plural no cambia', () => {
    expect(withUnit(1, 'scenes')).toBe('1 scene');
    expect(withUnit(3, 'scenes')).toBe('3 scenes');
    expect(withUnit(1, 'escenas')).toBe('1 escena');
    expect(withUnit(1, 'imágenes')).toBe('1 imagen');
    expect(withUnit(1, 'secciones')).toBe('1 sección');
    expect(withUnit(0, 'puntos')).toBe('0 puntos');
    expect(withUnit(1.5, 'seconds')).toBe('1.5 seconds');
  });
  it('unidad vacía o desconocida: sin inventar', () => {
    expect(unitLabel(1, undefined)).toBe('');
    expect(withUnit(5, '')).toBe('5');
    expect(unitLabel(1, 'tris')).toBe('tris');
    expect(unitLabel(1, 'nivel')).toBe('nivel');
    expect(unitLabel(1, 'superficie')).toBe('superficie');
  });
  it('todas las unidades en plural del catálogo tienen singular (o están exentas a propósito)', () => {
    const exentas = new Set(['tris', 'superficie']);
    const units = new Set<string>();
    for (const s of Object.values(SERVICE_VARIABLES)) for (const v of s.variables) if (v.unidadEs) units.add(v.unidadEs);
    expect(units.size).toBeGreaterThan(10);
    for (const u of units) if (!exentas.has(u)) expect(unitLabel(1, u), u).not.toBe(u);
  });
  it('el wizard usa unitLabel en el valor, el mínimo y el texto para lectores de pantalla', () => {
    const src = readFileSync('src/components/services/GuidedWizard.tsx', 'utf8');
    expect(src.match(/unitLabel\(/g)!.length).toBeGreaterThanOrEqual(4);
  });
});
