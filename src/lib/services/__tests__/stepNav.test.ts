/** 2026-12-24 — cambio de paso del cotizador: la vista va al inicio del paso y el foco a su título. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { stepScrollTarget } from '../../../components/services/stepNav';

const base = { fromHistory: false, toGoals: false, stepTop: 120, stepHeight: 1400, scrollY: 900, vh: 800 };
const src = (f: string) => readFileSync(new URL(`../../../components/services/${f}`, import.meta.url), 'utf8');

describe('stepScrollTarget', () => {
  it('al avanzar va arriba del todo, sin importar dónde quedó el desplazamiento', () => {
    expect(stepScrollTarget(base)).toBe(0);
    expect(stepScrollTarget({ ...base, scrollY: 0 })).toBe(0);
  });
  it('los objetivos están en mitad de la portada: va a su inicio', () => {
    expect(stepScrollTarget({ ...base, toGoals: true, stepTop: 2400.4 })).toBe(2400);
  });
  it('atrás del navegador: respeta la posición restaurada si cae dentro del paso', () => {
    expect(stepScrollTarget({ ...base, fromHistory: true })).toBeNull();
  });
  it('atrás del navegador: si lo restaurado queda fuera del paso, va a su inicio', () => {
    expect(stepScrollTarget({ ...base, fromHistory: true, scrollY: 3000 })).toBe(0);
    expect(stepScrollTarget({ ...base, fromHistory: true, toGoals: true, stepTop: 2400, scrollY: 0 })).toBe(2400);
  });
});

describe('cableado de los pasos', () => {
  it('cada paso del asistente y la pantalla de precio marcan su título para recibir el foco', () => {
    const wizard = src('GuidedWizard.tsx');
    expect(wizard.match(/data-step-title tabIndex=\{-1\}/g)?.length).toBeGreaterThanOrEqual(6);
    expect(wizard).toContain("'cx-wizard-step'");
    expect(src('CotizadorRedesign.tsx')).toMatch(/<h1 data-step-title tabIndex=\{-1\}/);
    expect(src('CotizadorRedesign.tsx')).toContain('useStepNav(stepKey');
  });
  it('respeta «reducir movimiento» y no actúa antes de que el usuario toque algo (recarga, ?svc=)', () => {
    const nav = src('stepNav.ts');
    expect(nav).toContain('(prefers-reduced-motion: reduce)');
    expect(nav).toContain('if (!s.touched');
    expect(nav).toContain('focus({ preventScroll: true })');
  });
});
