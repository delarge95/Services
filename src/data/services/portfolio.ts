/**
 * portfolio.ts — Contenido del PORTAFOLIO de la portada (2026-12-23).
 *
 * Regla: ninguna cifra ni afirmación sin fuente. Cada dato cita de dónde sale (`source`); si una fuente cambia, se
 * corrige aquí y no en el componente. Nada de clientes ni testimonios: todo es trabajo propio y así se rotula.
 *
 * Fuentes:
 *  - L = landing oficial https://twinsight.alexwoodcock.me/ (repo TwinSight_landing), leída el 2026-12-23.
 *  - I = informe final TwinSight (twinsight.alexwoodcock.me/manuals/informe_final.pdf), citado en src/data/projects.ts.
 *  - C = código de este repo (catalogCore.ts, chat/tools.ts, worker-cotizador).
 *  - P = tools/perfil/perfil-es.html (perfil revisado por Alex, 2026-11-19) y docs/portfolio/INVENTARIO_BLENDER.md §5.
 */
import { SERVICES } from './catalogCore';
import { links } from '../links';
import { SHOWCASE_PIECES } from './caseStudies';
import { modelWorks } from './modelSlots';
import type { SlotId } from './modelSlots';

export type Txt = readonly [es: string, en: string];
export const tx = (t: Txt, lang: 'es' | 'en') => (lang === 'en' ? t[1] : t[0]);

const B = `${import.meta.env?.BASE_URL ?? '/'}cotizador/portafolio/`;
/** Imagen y destino de una pieza ya registrada en caseStudies.ts (una sola fuente; allí se validan). */
const piece = (id: string) => { const p = SHOWCASE_PIECES.find((x) => x.id === id)!; return { img: p.img, action: { kind: 'quote', ...p.target } as WorkAction }; };

/** Enlaces de TwinSight (los mismos que usa el resto del sitio). `app` es la aplicación web que incrusta la landing. */
export const TWINSIGHT_LINKS = {
  landing: links.twinsightLiveDemo,
  app: `${links.twinsightLiveDemo}app/`,
  code: links.twinsightGithub,
} as const;

export interface FeatureView { id: string; tab: Txt; caption: Txt }
export interface Fact { value: Txt; label: Txt; source: 'L' | 'I' | 'C' | 'P' }

export const TWINSIGHT = {
  kicker: ['Proyecto principal', 'Flagship project'] as Txt,
  title: 'TwinSight X500',
  lead: [
    'Un dron real, convertido en un gemelo digital que abres en el navegador. Lo desarmas pieza a pieza, miras dentro, revives un vuelo real y lo pilotas en un simulador.',
    'A real drone turned into a digital twin that opens in your browser. Take it apart piece by piece, look inside, replay a real flight and fly it in a simulator.',
  ] as Txt,
  role: [
    'Proyecto de grado en Ingeniería Multimedia (UNAD, 2026), con mención meritoria. Diseño, modelo 3D, programación y evaluación con usuarios.',
    'Multimedia Engineering degree project (UNAD, 2026), awarded a merit distinction. Design, 3D model, programming and user evaluation.',
  ] as Txt,
  /** Clips del vídeo oficial de la landing (docs/media/video/twinsight-es-1080.mp4), con sus rótulos originales. */
  views: [
    { id: 'despiece', tab: ['Desarmar', 'Take apart'], caption: ['Vista explotada: cada pieza se separa y se identifica.', 'Exploded view: every part separates and can be identified.'] },
    { id: 'rayosx', tab: ['Rayos X', 'X-ray'], caption: ['Modos de análisis para ver dentro sin desmontar.', 'Analysis modes to look inside without disassembly.'] },
    { id: 'telemetria', tab: ['Vuelo real', 'Real flight'], caption: ['Un vuelo real de PX4 reproducido, con cada lectura rotulada como medida o estimada.', 'A real PX4 flight replayed, with every reading labelled as measured or estimated.'] },
    { id: 'simulador', tab: ['Simulador', 'Simulator'], caption: ['Simulador de vuelo en el navegador: no es PX4 ni un dron real.', 'In-browser flight simulator: not PX4 and not a real drone.'] },
  ] as readonly FeatureView[],
  facts: [
    { value: ['6,5 M → 78 974', '6.5M → 78,974'], label: ['triángulos: del CAD original a la versión web', 'triangles: from the original CAD to the web version'], source: 'L' },
    { value: ['28 · 93', '28 · 93'], label: ['piezas identificadas y fichas técnicas', 'identified parts and spec sheets'], source: 'L' },
    { value: ['91,88 / 100', '91.88 / 100'], label: ['usabilidad (SUS), evaluación formativa con 12 participantes', 'usability (SUS), formative evaluation with 12 participants'], source: 'I' },
    { value: ['8,69 vs 19,89', '8.69 vs 19.89'], label: ['carga mental (NASA-TLX): visor 3D frente a manual 2D', 'workload (NASA-TLX): 3D viewer vs 2D manual'], source: 'I' },
  ] as readonly Fact[],
  clip: (id: string) => ({ video: `${B}ts-${id}.webm`, poster: `${B}ts-${id}.webp` }),
} as const;

/** Qué hace la tarjeta al abrirla: ficha con más detalle, o su rama del cotizador ya configurada. */
export type WorkAction =
  | { kind: 'case' }
  | { kind: 'quote'; rootChoice: string; subChoice: string; answers?: Record<string, string | number | boolean> };

export interface WorkItem {
  id: string;
  /** Tamaño en la retícula de 6 columnas. */
  span: 'wide' | 'tall' | 'std' | 'half' | 'strip';
  img: string;
  /** Captura con la interfaz en inglés, si la imagen lleva texto. */
  imgEn?: string;
  alt: Txt;
  tag: Txt;
  title: Txt;
  desc: Txt;
  /** Procedencia veraz: siempre visible en la tarjeta. */
  origin: Txt;
  cta: Txt;
  action: WorkAction;
  detail?: { body: Txt[]; images: { src: string; srcEn?: string; alt: Txt }[]; stack: string[]; note?: Txt;
    /** Visor 3D en lugar de imágenes (modelSlots.ts). */ model?: SlotId;
    /** Rama del cotizador para «Cotizar algo parecido»; sin ella, va al inicio del asistente. */ quote?: { rootChoice: string; subChoice: string; answers?: Record<string, string | number | boolean> } };
}

const N = SERVICES.length;

export const WORKS: readonly WorkItem[] = [
  {
    id: 'cotizador', span: 'wide', img: `${B}cotizador.webp`, imgEn: `${B}cotizador-en.webp`,
    alt: ['Paso del cotizador con un dron 3D en vivo, paletas de color y opciones', 'Estimator step with a live 3D drone, colour palettes and options'],
    tag: ['Producto web 3D + IA', '3D web product + AI'],
    title: ['Este cotizador: el precio cambia mientras juegas con el 3D', 'This estimator: the price changes as you play with the 3D'],
    desc: [`${N} servicios, vistas previas 3D en cada pregunta y un asistente de IA que no puede inventar precios.`, `${N} services, live 3D previews on each question and an AI assistant that cannot make prices up.`],
    origin: ['Proyecto propio · en producción', 'Own project · in production'],
    cta: ['Cómo está hecho', 'How it is built'],
    action: { kind: 'case' },
    detail: {
      body: [
        ['Cotizar trabajo 3D suele fallar porque el cliente no sabe qué es «nivel de detalle» y el proveedor responde con rangos enormes. Aquí cada pregunta técnica se ve en 3D y el precio responde en el momento.', 'Quoting 3D work usually fails because the client does not know what “level of detail” means and the provider answers with huge ranges. Here every technical question is shown in 3D and the price responds instantly.'],
        ['El precio sale de un motor determinista: horas por tarea × tarifa por rol. El asistente de IA conversa, pero las cifras se las da ese motor, y un verificador descarta cualquier respuesta con un importe que no venga de él.', 'The price comes from a deterministic engine: hours per task × rate per role. The AI assistant does the talking, but the figures come from that engine, and a verifier discards any reply with an amount that did not.'],
        ['Todo carga por partes: el texto primero y los modelos 3D solo cuando hacen falta.', 'Everything loads in stages: text first, 3D models only when needed.'],
      ],
      images: [{ src: `${B}cotizador.webp`, srcEn: `${B}cotizador-en.webp`, alt: ['Configurador de producto dentro del cotizador', 'Product configurator inside the estimator'] }],
      stack: ['Three.js', 'React', 'TypeScript', 'Astro', 'Cloudflare Workers'],
    },
  },
  {
    id: 'retrato', span: 'tall', img: `${B}retrato-1.webp`,
    alt: ['Retrato 3D de un hombre con barba y gafas de lente ámbar', '3D portrait of a bearded man wearing amber-lens glasses'],
    tag: ['Personaje y render', 'Character and render'],
    title: ['Retrato hiperrealista', 'Hyperrealistic portrait'],
    desc: ['Escultura, piel, pelo e iluminación en Blender.', 'Sculpting, skin, hair and lighting in Blender.'],
    origin: ['Estudio propio · curso HUMAN (CG Cookie)', 'Own study · HUMAN course (CG Cookie)'],
    cta: ['Ver el proceso', 'See the process'],
    action: { kind: 'case' },
    detail: {
      body: [
        ['Un estudio completo de personaje: forma, topología, UVs, materiales de piel, pelo y barba, iluminación y render.', 'A full character study: form, topology, UVs, skin materials, hair and beard, lighting and render.'],
        ['De la arcilla digital al render final, con varias iteraciones de peinado e iluminación.', 'From digital clay to the final render, with several iterations of hair and lighting.'],
      ],
      images: [
        { src: `${B}retrato-4.webp`, alt: ['Escultura en arcilla digital', 'Digital clay sculpt'] },
        { src: `${B}retrato-3.webp`, alt: ['Prueba de iluminación lateral', 'Side lighting test'] },
        { src: `${B}retrato-2.webp`, alt: ['Iteración de pelo y barba', 'Hair and beard iteration'] },
        { src: `${B}retrato-1.webp`, alt: ['Render con gafas', 'Render with glasses'] },
      ],
      stack: ['Blender', 'Cycles'],
      note: ['Estudio a partir del material del curso HUMAN de CG Cookie. No es un encargo de cliente y sigue en evolución.', 'Study based on CG Cookie’s HUMAN course material. Not a client commission, and still evolving.'],
    },
  },
  {
    id: 'deck', span: 'std', ...piece('deck'),
    alt: ['Dron en una escena oscura con trazos de luz', 'Drone in a dark scene with light trails'],
    tag: ['Presentación interactiva', 'Interactive presentation'],
    title: ['La sustentación, en 3D', 'The thesis defence, in 3D'],
    desc: ['Una presentación con intro cinematográfica y un tornillo que se arma solo.', 'A presentation with a cinematic intro and a screw that assembles itself.'],
    origin: ['Proyecto propio · tesis', 'Own project · thesis'],
    cta: ['Abrirla', 'Open it'],
  },
  {
    id: 'config', span: 'std', ...piece('config'),
    alt: ['Dron con acabado claro en el configurador', 'Drone with a light finish in the configurator'],
    tag: ['Configurador 3D', '3D configurator'],
    title: ['Elige acabados y mira el resultado', 'Pick finishes, see the result'],
    desc: ['Paletas, materiales y vistas técnicas sobre un modelo real.', 'Palettes, materials and technical views on a real model.'],
    origin: ['Demo propia', 'Own demo'],
    cta: ['Probarlo', 'Try it'],
  },
  ...modelWorks(),
  {
    id: 'juego', span: 'strip', img: `${B}minijuego.webp`,
    alt: ['Minijuego: el dron vuela entre obstáculos y recoge herramientas', 'Minigame: the drone flies between obstacles and collects tools'],
    tag: ['Minijuego web', 'Web minigame'],
    title: ['Pilota el dron y entra al ranking', 'Fly the drone, make the leaderboard'],
    desc: ['Niveles, combos y tabla de puntuaciones, sin instalar nada.', 'Levels, combos and a leaderboard, with nothing to install.'],
    origin: ['Demo propia', 'Own demo'],
    cta: ['Jugar', 'Play'],
    action: { kind: 'quote', rootChoice: 'web-3d', subChoice: 'web-app', answers: { 'tipo-app': 'juego' } },
  },
];

/** «Sobre mí»: resumen del perfil revisado por Alex (fuente P). Sin adjetivos ni cifras que no estén allí. */
export const ABOUT = {
  heading: ['Sobre mí', 'About me'] as Txt,
  lead: [
    'Soy Alexander Woodcock, ingeniero multimedia. Construyo experiencias 3D interactivas para la web y en tiempo real, y las combino con inteligencia artificial y automatización.',
    'I’m Alexander Woodcock, a multimedia engineer. I build interactive 3D experiences for the web and in real time, and combine them with artificial intelligence and automation.',
  ] as Txt,
  body: [
    'Trabajo con Unity y con Three.js, preparo modelos pesados para que corran en el navegador y uso IA con verificación propia. Desde Pasto, Colombia, en español e inglés.',
    'I work with Unity and Three.js, prepare heavy models so they run in the browser, and use AI with my own verification. Based in Pasto, Colombia, working in Spanish and English.',
  ] as Txt,
  groups: [
    { title: ['3D en tiempo real', 'Real-time 3D'], items: ['Three.js / WebGL', 'Unity · C#', 'Shader Graph', 'CAD → web'] },
    { title: ['Arte 3D', '3D art'], items: ['Blender', 'Marmoset Toolbag', 'RizomUV'] },
    { title: ['Código e IA', 'Code and AI'], items: ['TypeScript', 'Python', 'LangGraph'] },
  ] as readonly { title: Txt; items: string[] }[],
  timeline: [
    { when: ['2024 – hoy', '2024 – today'], what: ['Desarrollador y Technical Artist independiente', 'Independent developer and Technical Artist'] },
    { when: ['2026', '2026'], what: ['Ingeniería Multimedia, UNAD. Tesis con mención meritoria', 'Multimedia Engineering, UNAD. Thesis with merit distinction'] },
    { when: ['2013 – 2018', '2013 – 2018'], what: ['Ingeniería Electrónica, Universidad Nacional de Colombia (122 créditos cursados)', 'Electronic Engineering, Universidad Nacional de Colombia (122 credits completed)'] },
  ] as readonly { when: Txt; what: Txt }[],
} as const;

/** Problemas de una pieza (vacío = válida). Lo usa el test: ningún texto vacío, ni una pieza propia con lenguaje de cliente. */
export function validateWork(w: WorkItem): string[] {
  const p: string[] = [];
  const all: Txt[] = [w.alt, w.tag, w.title, w.desc, w.origin, w.cta, ...(w.detail?.body ?? []), ...(w.detail?.images.map((i) => i.alt) ?? [])];
  if (all.some((t) => t.length !== 2 || t.some((s) => !s.trim()))) p.push(`${w.id}: falta texto ES o EN`);
  if (w.action.kind === 'case' && !w.detail) p.push(`${w.id}: una ficha necesita detail`);
  if (w.detail && !w.detail.model && !w.detail.images.length) p.push(`${w.id}: la ficha necesita un modelo o imágenes`);
  if (w.detail?.model && !/generad|AI-generated/i.test(w.origin.join(' '))) p.push(`${w.id}: un modelo generado con IA se rotula como tal`);
  if (all.some((t) => t.some((s) => /caso real|real case|nuestro cliente|our client\b/i.test(s)))) p.push(`${w.id}: un proyecto propio no se presenta como de cliente`);
  return p;
}
