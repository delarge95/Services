/**
 * modelSlots.ts — Modelos 3D previstos para el portafolio (2026-12-23).
 *
 * Cada hueco ya tiene textos, colores y destino en el cotizador. Mientras no exista su GLB, `modelos.json` guarda null
 * y la pieza NO aparece en la web. Para incluirlo: `npm.cmd run modelo -- audifonos` (scripts/modelo-3d.mjs), que
 * valida, optimiza, hace la portada y escribe aquí las cifras MEDIDAS del archivo.
 */
import data from './modelos.json';
import type { Txt, WorkItem } from './portfolio';

export interface ModelInfo {
  /** Rutas bajo public/cotizador/. */
  file: string; poster: string;
  tris: number; trisOrigen: number; bytes: number;
  /** Nombres de las piezas en el orden del GLB; vacío si vino como una sola malla. */
  parts: Txt[];
  herramienta: string;
}
export type SlotId = 'audifonos' | 'bomba';
export interface ModelSlot {
  id: SlotId; angle: [number, number];
  /** Paletas del cuerpo; null = color original. */
  colors: { name: Txt; hex: string | null }[];
  work: (m: ModelInfo) => Omit<WorkItem, 'span' | 'img'>;
}

const B = `${import.meta.env?.BASE_URL ?? '/'}cotizador/`;
export const MODELOS = data as Record<SlotId, ModelInfo | null>;
export const modelUrl = (m: ModelInfo) => ({ file: B + m.file, poster: B + m.poster });

const origen: Txt = ['Demo propia · modelo generado con IA', 'Own demo · AI-generated model'];
const nota = (m: ModelInfo): Txt => [
  `Modelo generado con ${m.herramienta} y preparado por mí para la web. No es un producto real ni un encargo de cliente.`,
  `Model generated with ${m.herramienta} and prepared by me for the web. Not a real product nor a client commission.`,
];
const n = (x: number, l: string) => x.toLocaleString(l, { useGrouping: true });
const mb = (b: number, l: string) => (b / 1048576).toLocaleString(l, { maximumFractionDigits: 1 });
/** Frase con las cifras medidas por el script; si no se redujo nada, no presume de haberlo hecho. */
const peso = (m: ModelInfo): Txt => (m.trisOrigen > m.tris * 1.05
  ? [`De ${n(m.trisOrigen, 'es-CO')} a ${n(m.tris, 'es-CO')} triángulos, para que cargue rápido: ${mb(m.bytes, 'es-CO')} MB.`, `From ${n(m.trisOrigen, 'en-US')} to ${n(m.tris, 'en-US')} triangles, so it loads fast: ${mb(m.bytes, 'en-US')} MB.`]
  : [`${n(m.tris, 'es-CO')} triángulos en ${mb(m.bytes, 'es-CO')} MB.`, `${n(m.tris, 'en-US')} triangles in ${mb(m.bytes, 'en-US')} MB.`]);

export const MODEL_SLOTS: Record<SlotId, ModelSlot> = {
  audifonos: {
    id: 'audifonos', angle: [32, 12],
    colors: [
      { name: ['Original', 'Original'], hex: null }, { name: ['Hueso', 'Bone'], hex: '#e9e2d3' }, { name: ['Grafito', 'Graphite'], hex: '#33363b' },
      { name: ['Ascua', 'Ember'], hex: '#e8622a' }, { name: ['Azul noche', 'Midnight'], hex: '#24406b' }, { name: ['Bosque', 'Forest'], hex: '#2f5a43' },
    ],
    work: (m) => ({
      id: 'audifonos',
      alt: ['Audífonos de diadema en 3D', '3D over-ear headphones'],
      tag: ['Configurador para tienda', 'Store configurator'],
      title: ['Audífonos: cambia el color y gíralos', 'Headphones: change the colour, spin them'],
      desc: ['El comprador ve justo la versión que va a pedir.', 'Shoppers see the exact version they are about to order.'],
      origin: origen, cta: ['Probarlo', 'Try it'], action: { kind: 'case' },
      detail: {
        model: 'audifonos', images: [], stack: ['Three.js', 'glTF', 'Meshopt'], note: nota(m),
        body: [['Un solo archivo 3D sirve para todos los colores: no hace falta una sesión de fotos por variante.', 'One 3D file covers every colour: no photo shoot per variant.'], peso(m)],
        quote: { rootChoice: 'web-3d', subChoice: 'web-app', answers: { 'tipo-app': 'configurador' } },
      },
    }),
  },
  bomba: {
    id: 'bomba', angle: [-38, 18], colors: [],
    work: (m) => ({
      id: 'bomba',
      alt: ['Bomba centrífuga industrial con motor eléctrico en 3D', '3D industrial centrifugal pump with an electric motor'],
      tag: ['Equipo industrial', 'Industrial equipment'],
      title: m.parts.length ? ['Bomba centrífuga: sepárala pieza por pieza', 'Centrifugal pump: take it apart piece by piece'] : ['Bomba centrífuga: revísala por todos los lados', 'Centrifugal pump: inspect it from every side'],
      desc: m.parts.length ? ['Para manuales, repuestos y capacitación.', 'For manuals, spare parts and training.'] : ['Para catálogos técnicos y ventas.', 'For technical catalogues and sales.'],
      origin: origen, cta: ['Explorarla', 'Explore it'], action: { kind: 'case' },
      detail: {
        model: 'bomba', images: [], stack: ['Three.js', 'glTF', 'Meshopt'], note: nota(m),
        body: [m.parts.length
          ? ['Un técnico ubica la pieza, la aísla y sabe cómo se llama antes de pedir el repuesto.', 'A technician finds the part, isolates it and knows its name before ordering the spare.']
          : ['El cliente recorre el equipo desde el navegador, sin planos ni programas.', 'Customers walk around the equipment in the browser, with no drawings or software.'], peso(m)],
        quote: { rootChoice: 'web-3d', subChoice: 'interactivo', answers: { 'tipo-interactividad': m.parts.length ? 'desarmar' : 'rotar' } },
      },
    }),
  },
};

/** Tarjetas de los modelos ya incluidos. Dos van a media anchura; una sola ocupa la fila. */
export function modelWorks(models: Record<SlotId, ModelInfo | null> = MODELOS): WorkItem[] {
  const ready = (Object.keys(MODEL_SLOTS) as SlotId[]).filter((k) => models[k]);
  return ready.map((k) => ({ ...MODEL_SLOTS[k].work(models[k]!), span: ready.length > 1 ? 'half' as const : 'strip' as const, img: modelUrl(models[k]!).poster }));
}
