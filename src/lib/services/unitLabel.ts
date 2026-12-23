/**
 * unitLabel.ts — Unidad en singular cuando el valor es exactamente 1 (pulido 2026-11-16: «1 scenes», «1 escenas»).
 *
 * Tabla EXPLÍCITA de las unidades que existen hoy en `serviceVariables.ts`, `decisionTree.ts` e `i18n.ts`
 * (no se deduce el singular con reglas: una unidad desconocida se devuelve tal cual, nunca se inventa).
 * Solo presentación: no toca cálculos ni datos.
 */
const SINGULAR: Record<string, string> = {
  // español
  canales: 'canal', clips: 'clip', efectos: 'efecto', elementos: 'elemento', escenas: 'escena', estados: 'estado',
  flujos: 'flujo', formatos: 'formato', fuentes: 'fuente', hotspots: 'hotspot', idiomas: 'idioma', 'imágenes': 'imagen',
  materiales: 'material', partes: 'parte', piezas: 'pieza', procesos: 'proceso', productos: 'producto', puntos: 'punto',
  scripts: 'script', secciones: 'sección', segundos: 'segundo', sesiones: 'sesión', sets: 'set', shaders: 'shader',
  shots: 'shot', sistemas: 'sistema', slides: 'slide', variantes: 'variante', 'áreas': 'área', SKUs: 'SKU',
  // inglés
  areas: 'area', channels: 'channel', effects: 'effect', elements: 'element', flows: 'flow', formats: 'format',
  images: 'image', languages: 'language', materials: 'material', parts: 'part', points: 'point', processes: 'process',
  products: 'product', scenes: 'scene', seconds: 'second', sections: 'section', sessions: 'session', sources: 'source',
  states: 'state', systems: 'system', variants: 'variant',
};

/** `unitLabel(1, 'scenes')` → 'scene'; `unitLabel(3, 'scenes')` → 'scenes'; desconocida o vacía → igual. */
export function unitLabel(value: number, unit: string | undefined | null): string {
  if (!unit) return '';
  return Number(value) === 1 ? SINGULAR[unit] ?? unit : unit;
}

/** «1 scene», «3 scenes», «5» (sin unidad). */
export function withUnit(value: number | string, unit: string | undefined | null): string {
  const u = unitLabel(Number(value), unit);
  return u ? `${value} ${u}` : String(value);
}
