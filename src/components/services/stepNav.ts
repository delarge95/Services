/**
 * stepNav.ts — Al cambiar de paso del cotizador, la vista va al inicio del paso y el foco a su título (2026-12-24).
 *
 * Antes cada paso nuevo heredaba el desplazamiento del anterior: el usuario quedaba en el pie o en el formulario,
 * con la pregunta o el precio fuera de pantalla.
 *  · Avanzar (o «Inicio»): se va al inicio del paso.
 *  · Atrás/adelante del navegador: se respeta la posición que el navegador restaura si ya cae dentro del paso.
 *  · Carga inicial (recarga con historial o enlace `?svc=`): no se toca nada hasta que el usuario interactúe.
 */
import { useEffect, useMemo, useRef } from 'react';

export interface StepScrollInput {
  /** El cambio viene del historial del navegador (popstate) y el navegador restaura posiciones. */
  fromHistory: boolean;
  /** El paso es la sección de objetivos, que está en mitad de la portada (no arriba del todo). */
  toGoals: boolean;
  stepTop: number; stepHeight: number; scrollY: number; vh: number;
}

/** Posición a la que hay que ir, o `null` si no hay que mover nada. Función pura (probada sin navegador). */
export function stepScrollTarget(i: StepScrollInput): number | null {
  if (i.fromHistory) {
    const mid = i.scrollY + i.vh / 2;
    if (mid >= i.stepTop && mid <= i.stepTop + i.stepHeight) return null;
  }
  return i.toGoals ? Math.max(0, Math.round(i.stepTop)) : 0;
}

export function useStepNav(key: string, isGoals: boolean) {
  const prev = useRef(key);
  const st = useRef({ touched: false, popAt: -1e9, skipUntil: 0, homeAt: -1e9 });

  useEffect(() => {
    const s = st.current;
    const touch = () => { s.touched = true; };
    const pop = () => { s.touched = true; s.popAt = performance.now(); };
    const types = ['pointerdown', 'keydown', 'click'] as const;
    types.forEach((t) => window.addEventListener(t, touch, true));
    window.addEventListener('popstate', pop, true);
    return () => { types.forEach((t) => window.removeEventListener(t, touch, true)); window.removeEventListener('popstate', pop, true); };
  }, []);

  useEffect(() => {
    if (prev.current === key) return;
    prev.current = key;
    const s = st.current, now = performance.now();
    if (!s.touched || now < s.skipUntil) return;
    const home = now - s.homeAt < 1000;
    const fromHistory = !home && now - s.popAt < 1500 && history.scrollRestoration !== 'manual';
    const toGoals = isGoals && !home;
    let raf = 0;
    const go = () => {
      const title = document.querySelector<HTMLElement>('[data-step-title]');
      if (!title) return;
      const box = (title.closest<HTMLElement>('[data-step]') ?? title).getBoundingClientRect();
      const top = stepScrollTarget({ fromHistory, toGoals, stepTop: box.top + window.scrollY, stepHeight: box.height, scrollY: window.scrollY, vh: window.innerHeight });
      if (top !== null && Math.abs(top - window.scrollY) > 2) {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top, behavior: reduce ? 'instant' : 'smooth' });
      }
      if (!home) title.focus({ preventScroll: true });   // «Inicio» lleva a la portada: el título de objetivos queda fuera de pantalla
    };
    // dos cuadros: React ya pintó el paso y el navegador ya aplicó su restauración. La portada necesita algo más (monta el dron).
    const wait = setTimeout(() => { raf = requestAnimationFrame(() => { raf = requestAnimationFrame(go); }); }, isGoals ? 320 : 0);
    return () => { clearTimeout(wait); cancelAnimationFrame(raf); };
  }, [key, isGoals]);

  return useMemo(() => ({
    /** El siguiente cambio de paso lo gobierna otro desplazamiento (enlaces de la barra a una sección). */
    skip: () => { st.current.skipUntil = performance.now() + 2000; },
    /** «Inicio»: arriba del todo (portada), no a los objetivos. */
    home: () => { st.current.homeAt = performance.now(); },
  }), []);
}
