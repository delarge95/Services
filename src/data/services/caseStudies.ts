/**
 * caseStudies.ts — Casos propios por servicio (ciclo 27, 2026-09-30; rotulado veraz en WP5, 2026-11-15).
 *
 * Fuente: proyecto TwinSight X500 (E:\WebGL_tesis). Solo afirmaciones DEFENDIBLES según
 * portafolio_personal/documentacion/04_Breakdown_Pipeline_CAD_a_WebGL.md ("Que si se puede
 * afirmar hoy"); nada de métricas before/after no medidas ni herramientas no usadas.
 * Imágenes: Informe_final/figures (capturas propias). Videos: recordings/vertical (capturas
 * del visor), recortados a 10 s en WebM. Assets en public/cotizador/cases/twinsight/.
 */
/**
 * DESPACHO-17 WP5 (2026-11-15) — honestidad de la prueba social.
 * Estas piezas son trabajo PROPIO (proyecto de grado y demos), no encargos de clientes; por eso ya no se
 * rotulan «caso real». Cada pieza declara de dónde sale (`origin`) y qué respaldo tiene (`evidence`), y la
 * UI deriva de ahí su etiqueta veraz (ver `originLabel`, `evidenceLabel`, `caseKicker`, `caseContext`).
 *
 * CÓMO AÑADIR UNA PIEZA NUEVA (p. ej. Human Character Pipeline Study, ARA): solo cuando el usuario aporte el
 * material. Añade una entrada a CASE_STUDIES (vista de caso) y/o a SHOWCASE_PIECES (portada) con `origin` y
 * `evidence` explícitos; `validateCaseStudy` / `validateShowcasePiece` (con test) fallan si falta texto en
 * algún idioma, si un caso propio dice «caso real», o si una pieza `placeholder` trae cifras. Una pieza con
 * `evidence: 'placeholder'` queda registrada pero NO se muestra al público (`isPublishable`).
 */
/** De dónde sale la pieza. `client` solo es válido con respaldo verificable (se exige `evidence: 'verified'`). */
export type CaseOrigin = 'thesis' | 'own' | 'study' | 'client';
/**
 * Estado de la evidencia:
 * - verified: afirmaciones/cifras trazables a un documento citado en `source`.
 * - study: resultado de una investigación o análisis, sin producto entregable.
 * - prototype: demo/prototipo funcional, sin cifras validadas externamente.
 * - placeholder: material pendiente; se registra el hueco pero no se publica.
 */
export type EvidenceStatus = 'verified' | 'study' | 'prototype' | 'placeholder';
export const CASE_ORIGINS: readonly CaseOrigin[] = ['thesis', 'own', 'study', 'client'];
export const EVIDENCE_STATUSES: readonly EvidenceStatus[] = ['verified', 'study', 'prototype', 'placeholder'];
export type CaseLang = 'es' | 'en';

const ORIGIN_LABEL: Record<CaseOrigin, [string, string]> = {
  thesis: ['Proyecto propio · tesis', 'Own project · thesis'],
  own: ['Proyecto propio', 'Own project'],
  study: ['Estudio propio', 'Own study'],
  client: ['Caso de cliente', 'Client case'],
};
const EVIDENCE_LABEL: Record<EvidenceStatus, [string, string]> = {
  verified: ['Cifras con fuente', 'Sourced figures'],
  study: ['Estudio', 'Study'],
  prototype: ['Prototipo', 'Prototype'],
  placeholder: ['Material pendiente', 'Material pending'],
};
const ORIGIN_CONTEXT: Record<CaseOrigin, [string, string]> = {
  thesis: ['Proyecto de grado (UNAD): no es un encargo de cliente.', 'Degree project (UNAD): not a client engagement.'],
  own: ['Proyecto propio: no es un encargo de cliente.', 'Own project: not a client engagement.'],
  study: ['Estudio propio: muestra el método, no un trabajo entregado a un cliente.', 'Own study: shows the method, not work delivered to a client.'],
  client: ['Trabajo para un cliente.', 'Work for a client.'],
};
const pick2 = (p: [string, string], lang: CaseLang) => (lang === 'en' ? p[1] : p[0]);
export const originLabel = (o: CaseOrigin, lang: CaseLang = 'es') => pick2(ORIGIN_LABEL[o], lang);
export const evidenceLabel = (e: EvidenceStatus, lang: CaseLang = 'es') => pick2(EVIDENCE_LABEL[e], lang);
/** Etiqueta corta y veraz de una pieza: «Proyecto propio · tesis · Cifras con fuente». */
export const pieceLabel = (p: { origin: CaseOrigin; evidence: EvidenceStatus }, lang: CaseLang = 'es') =>
  `${originLabel(p.origin, lang)} · ${evidenceLabel(p.evidence, lang)}`;
/** Rótulo (kicker) de la vista de caso: solo el origen, sin la palabra «caso real». */
export const caseKicker = (cs: Pick<CaseStudy, 'origin'>, lang: CaseLang = 'es') => originLabel(cs.origin, lang);
/** Línea de contexto bajo el subtítulo: aclara que es proyecto propio y el respaldo de la evidencia. */
export const caseContext = (cs: Pick<CaseStudy, 'origin' | 'evidence'>, lang: CaseLang = 'es') =>
  `${pick2(ORIGIN_CONTEXT[cs.origin], lang)} ${evidenceLabel(cs.evidence, lang)}.`;
/** Insignia del selector de servicios (GuidedWizard): «Con proyecto propio», no «Con caso real». */
export const caseBadge = (cs: Pick<CaseStudy, 'origin'>, lang: CaseLang = 'es') => {
  const o = cs.origin;
  if (o === 'client') return lang === 'en' ? 'Client case inside' : 'Con caso de cliente';
  if (o === 'study') return lang === 'en' ? 'Own study inside' : 'Con estudio propio';
  return lang === 'en' ? 'Own project inside' : 'Con proyecto propio';
};
/** Las piezas con evidencia `placeholder` se registran, pero no se muestran al público. */
export const isPublishable = (p: { evidence: EvidenceStatus }) => p.evidence !== 'placeholder';
/** Navegación por teclado de pestañas (patrón WAI-ARIA): devuelve el índice destino o null si la tecla no aplica. */
export function nextTabIndex(key: string, current: number, count: number): number | null {
  if (count < 1) return null;
  if (key === 'ArrowRight') return (current + 1) % count;
  if (key === 'ArrowLeft') return (current - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}

export interface CaseStep { img: string; title: string; text: string }
export interface CaseVideo { src: string; poster: string; label: string }
export interface CaseFact { value: string; label: string }
/** Ciclo 30: textos en inglés (mismo orden que steps/videos/facts). */
export interface CaseStudyEn { title: string; subtitle: string; steps?: [string, string][]; videos?: string[]; facts?: string[]; source: string }
export interface CaseStudy {
  title: string;
  subtitle: string;
  /** WP5: de dónde sale la pieza (define la etiqueta pública). */
  origin: CaseOrigin;
  /** WP5: respaldo de lo que se afirma. */
  evidence: EvidenceStatus;
  en?: CaseStudyEn;
  /** Ciclo 30: muestra una presentación interactiva (MiniDeck) en lugar de pasos. */
  deck?: boolean;
  steps?: CaseStep[];
  videos?: CaseVideo[];
  facts?: CaseFact[];
  liveUrl?: string;
  source: string;
}

const B = `${import.meta.env?.BASE_URL ?? '/'}cotizador/cases/twinsight/`;
const v = (n: string, label: string): CaseVideo => ({ src: `${B}${n}.webm`, poster: `${B}${n}.webp`, label });
// WP5: URL canónica del prototipo funcional (la usa también src/data/cv/cvBase.ts). La ruta antigua
// https://alexwoodcock.me/Twinsight-X500/ redirige aquí (auditoría 2026-11-15); se evita el salto.
const LIVE = 'https://twinsight.alexwoodcock.me/';
const SRC = 'Proyecto TwinSight X500 (gemelo digital del dron Holybro X500 V2), capturas propias.';
const SRC_EN = 'TwinSight X500 project (digital twin of the Holybro X500 V2 drone), own captures.';

export const CASE_STUDIES: Record<string, CaseStudy> = {
  'CAD-01': {
    title: 'TwinSight X500: del CAD industrial al navegador',
    origin: 'thesis', evidence: 'verified',
    subtitle: 'Ensamblaje CAD del Holybro X500 convertido en un visor WebGL navegable, con piezas seleccionables, cortes y modos de inspección.',
    steps: [
      { img: `${B}p1-cad-importado.webp`, title: 'CAD importado', text: 'El ensamblaje llega con jerarquías inconsistentes y muchísimas subpiezas.' },
      { img: `${B}p2-topologia.webp`, title: 'Diagnóstico de topología', text: 'N-gons y granularidad excesiva: inviable tal cual para la web.' },
      { img: `${B}p3-low-poly.webp`, title: 'Versión optimizada (low)', text: 'Geometría ligera para tiempo real, conservando la silueta técnica.' },
      { img: `${B}p4-high-bake.webp`, title: 'High-poly para bake', text: 'El detalle se hornea en texturas en lugar de cargarlo como geometría.' },
      { img: `${B}p5-build-webgl.webp`, title: 'Build WebGL final', text: 'Visor en el navegador, en escritorio y móvil, sin instalar nada.' },
    ],
    videos: [v('inspeccion', 'Inspección de piezas'), v('corte', 'Corte transversal'), v('despiece', 'Despiece')],
    facts: [
      { value: '28', label: 'piezas canónicas con nombre y ficha técnica' },
      { value: '30', label: 'anclas de escena (28 piezas + tornillería + varios)' },
      { value: '257', label: 'renderers/colliders técnicos gestionados' },
      { value: '168', label: 'instancias de tornillería en 20 familias, con detalle bajo demanda' },
    ],
    liveUrl: LIVE,
    source: SRC,
    en: {
      title: 'TwinSight X500: from industrial CAD to the browser',
      subtitle: 'The Holybro X500 CAD assembly turned into a navigable WebGL viewer, with selectable parts, sections and inspection modes.',
      steps: [
        ['Imported CAD', 'The assembly arrives with inconsistent hierarchies and a huge number of sub-parts.'],
        ['Topology diagnosis', 'N-gons and excessive granularity: unusable as-is on the web.'],
        ['Optimized version (low)', 'Lightweight real-time geometry that keeps the technical silhouette.'],
        ['High-poly for baking', 'Detail is baked into textures instead of being loaded as geometry.'],
        ['Final WebGL build', 'A viewer in the browser, on desktop and mobile, nothing to install.'],
      ],
      videos: ['Part inspection', 'Cross-section', 'Exploded view'],
      facts: ['canonical parts with name and spec sheet', 'scene anchors (28 parts + fasteners + misc)', 'technical renderers/colliders managed', 'fastener instances in 20 families, detail on demand'],
      source: SRC_EN,
    },
  },
  'PIPE-01': {
    title: 'Automatización del pipeline del X500 en Blender',
    origin: 'thesis', evidence: 'verified',
    subtitle: 'Herramientas propias para limpiar, instanciar y catalogar un ensamblaje técnico sin trabajo manual repetitivo.',
    steps: [
      { img: `${B}blender-instancias.webp`, title: 'Masters e instancias', text: 'Piezas repetidas convertidas en instancias de un master: menos memoria y un solo punto de edición.' },
      { img: `${B}tornilleria-proxy.webp`, title: 'Tornillería: original → proxy', text: 'La tornillería densa del CAD se sustituye por proxies ligeros en reposo.' },
      { img: `${B}tornilleria-modular.webp`, title: 'Familias modulares', text: 'Cada tornillo pertenece a una familia; el detalle real se genera solo al seleccionarlo.' },
    ],
    facts: [
      { value: '3', label: 'add-ons/scripts propios: simetría CAD (v5 y v6 por lotes) e inventario automático' },
      { value: '20', label: 'familias de tornillería reconciliadas por datos (JSON)' },
      { value: '168', label: 'instancias con metadatos por pieza' },
    ],
    liveUrl: LIVE,
    source: SRC,
    en: {
      title: 'Automating the X500 pipeline in Blender',
      subtitle: 'In-house tools to clean, instance and catalog a technical assembly without repetitive manual work.',
      steps: [
        ['Masters and instances', 'Repeated parts turned into instances of a master: less memory and a single point of edit.'],
        ['Fasteners: original → proxy', 'The dense CAD fasteners are replaced by lightweight proxies at rest.'],
        ['Modular families', 'Each screw belongs to a family; the real detail is generated only when selected.'],
      ],
      facts: ['in-house add-ons/scripts: CAD symmetry (v5 and batch v6) and automatic inventory', 'fastener families reconciled through data (JSON)', 'instances with per-part metadata'],
      source: SRC_EN,
    },
  },
  // ciclo 32: se retira el caso de RTA-03 (Modelo animado). Eran grabaciones de la app de inspección,
  // que muestran CAD a la web, no un modelo animado. Ahora RTA-03 tiene demo en vivo (LiveDemoView).
  'CON-01': {
    title: 'Consultoría técnica aplicada: TwinSight X500',
    origin: 'thesis', evidence: 'verified',
    subtitle: 'Investigación y decisiones técnicas para llevar un ensamblaje CAD a WebGL en varios dispositivos.',
    steps: [
      { img: `${B}matriz-dispositivos.webp`, title: 'Matriz de dispositivos', text: 'Validación de la interfaz y el rendimiento en escritorio y móvil.' },
      { img: `${B}modos-visuales.webp`, title: 'Modos de inspección', text: 'Rayos X, sólido, térmico y blueprint: cada modo responde a una necesidad de ingeniería.' },
    ],
    facts: [
      { value: 'LOD', label: 'estrategia de niveles de detalle evaluada frente a alternativas para WebGL' },
      { value: '4', label: 'modos visuales de inspección diseñados y validados' },
    ],
    liveUrl: LIVE,
    source: SRC,
    en: {
      title: 'Applied technical consulting: TwinSight X500',
      subtitle: 'Research and technical decisions to bring a CAD assembly to WebGL across devices.',
      steps: [
        ['Device matrix', 'Interface and performance validated on desktop and mobile.'],
        ['Inspection modes', 'X-ray, solid, thermal and blueprint: each mode answers an engineering need.'],
      ],
      facts: ['level-of-detail strategy evaluated against alternatives for WebGL', 'visual inspection modes designed and validated'],
      source: SRC_EN,
    },
  },
  // ciclo 30: presentación interactiva = versión simplificada de la sustentación de la tesis
  'WEB-08': {
    title: 'Sustentación de TwinSight X500, en versión interactiva',
    origin: 'thesis', evidence: 'prototype',
    subtitle: 'La defensa de grado convertida en experiencia web: intro cinematográfica con el dron en vuelo, taxonomía 3D por pasos (hasta armar un tornillo pieza a pieza), simulación térmica en vivo y datos animados. Navega con las flechas, los puntos o deslizando.',
    deck: true,
    liveUrl: LIVE,
    source: 'Presentación de sustentación de TwinSight X500 (UNAD): 8 de sus diapositivas más fuertes, con sus modelos y efectos originales.',
    en: {
      title: 'TwinSight X500 thesis defense, as an interactive deck',
      subtitle: 'The degree defense turned into a web experience: a cinematic intro with the drone in flight, a step-by-step 3D taxonomy (down to assembling a screw piece by piece), a live thermal simulation and animated data. Navigate with the arrows, the dots or by swiping.',
      source: 'TwinSight X500 defense presentation (UNAD): 8 of its strongest slides, with their original models and effects.',
    },
  },
};

/** Texto que un cliente leería como encargo de cliente. Solo se permite en piezas con `origin: 'client'`. */
export const CLIENT_CLAIM = /caso(s)? real(es)?|real case|con caso real|real work|trabajo real/i;

const empty = (s: unknown) => typeof s !== 'string' || s.trim() === '';

/** Devuelve la lista de problemas del caso (vacía = válido). Pura y testeable. */
export function validateCaseStudy(id: string, cs: CaseStudy): string[] {
  const p: string[] = [];
  const at = (m: string) => p.push(`${id}: ${m}`);
  if (empty(cs.title)) at('falta title');
  if (empty(cs.subtitle)) at('falta subtitle');
  if (empty(cs.source)) at('falta source (toda pieza cita su fuente)');
  if (!CASE_ORIGINS.includes(cs.origin)) at(`origin inválido: ${String(cs.origin)}`);
  if (!EVIDENCE_STATUSES.includes(cs.evidence)) at(`evidence inválido: ${String(cs.evidence)}`);
  if (cs.origin === 'client' && cs.evidence !== 'verified') at('un caso de cliente exige evidence "verified"');
  if (cs.evidence === 'placeholder' && cs.facts?.length) at('una pieza placeholder no puede traer cifras');
  if (cs.facts?.some((f) => empty(f.value) || empty(f.label))) at('cifra sin valor o sin etiqueta');
  if (cs.liveUrl && !/^https:\/\//.test(cs.liveUrl)) at('liveUrl debe ser https');
  if (!cs.deck && !cs.steps?.length && !cs.videos?.length && !cs.facts?.length) at('sin contenido (steps/videos/facts/deck)');
  const en = cs.en;
  if (en) {
    if (empty(en.title) || empty(en.subtitle) || empty(en.source)) at('en: faltan title/subtitle/source');
    if ((en.steps?.length ?? 0) !== (cs.steps?.length ?? 0)) at('en.steps no coincide con steps');
    if ((en.videos?.length ?? 0) !== (cs.videos?.length ?? 0)) at('en.videos no coincide con videos');
    if ((en.facts?.length ?? 0) !== (cs.facts?.length ?? 0)) at('en.facts no coincide con facts');
  }
  if (cs.origin !== 'client') {
    const texts = [cs.title, cs.subtitle, cs.source, en?.title, en?.subtitle, en?.source,
      ...(cs.steps ?? []).flatMap((s) => [s.title, s.text]), ...(en?.steps ?? []).flat(),
      ...(cs.facts ?? []).map((f) => f.label), ...(en?.facts ?? [])];
    if (texts.some((t) => typeof t === 'string' && CLIENT_CLAIM.test(t))) at('un proyecto propio no puede rotularse «caso real»');
  }
  return p;
}

/**
 * Piezas de la portada (ShowcaseStrip). Esquema de datos para poder añadir piezas sin tocar el componente.
 * `target` es la rama del cotizador que abre la tarjeta (evento `cx-open-quote`).
 * NO se crean aquí piezas que no existan en docs: Human Character Pipeline Study y ARA entran cuando el
 * usuario aporte el material (ver PRODUCT.md y docs/portfolio/ESTRATEGIA_PORTAFOLIO.md para su descripción).
 */
export interface ShowcasePiece {
  id: string;
  img: string;
  video?: string;
  tag: [string, string];
  title: [string, string];
  desc: [string, string];
  origin: CaseOrigin;
  evidence: EvidenceStatus;
  target: { rootChoice: string; subChoice: string; answers?: Record<string, string | number | boolean> };
}

const SB = `${import.meta.env?.BASE_URL ?? '/'}cotizador/showcase/`;
export const SHOWCASE_PIECES: ShowcasePiece[] = [
  { id: 'deck', img: `${SB}presentacion.webp`, origin: 'thesis', evidence: 'prototype', tag: ['Presentación interactiva', 'Interactive presentation'],
    title: ['Una sustentación convertida en experiencia 3D', 'A thesis defense turned into a 3D experience'],
    desc: ['Intro cinematográfica, taxonomía por pasos, un tornillo que se arma solo y simulación térmica.', 'Cinematic intro, step-by-step taxonomy, a self-assembling screw and a thermal simulation.'],
    target: { rootChoice: 'otros', subChoice: 'WEB-08' } },
  { id: 'viewer', img: `${B}despiece.webp`, video: `${B}despiece.webm`, origin: 'thesis', evidence: 'prototype', tag: ['CAD a la web', 'CAD to the web'],
    title: ['Tu ensamblaje, inspeccionable en el móvil', 'Your assembly, inspectable on a phone'],
    desc: ['Despiece, corte y modos de inspección en el navegador, sin instalar nada.', 'Exploded view, section cuts and inspection modes in the browser, with no installs.'],
    target: { rootChoice: 'otros', subChoice: 'CAD-01' } },
  { id: 'config', img: `${SB}configurador.webp`, origin: 'own', evidence: 'prototype', tag: ['Configurador 3D', '3D configurator'],
    title: ['Tu cliente elige acabados y ve el resultado', 'Your customer picks finishes and sees the result'],
    desc: ['Paletas, materiales y vistas técnicas sobre el modelo real. Pruébalo aquí mismo.', 'Palettes, materials and technical views on the real model. Try it right here.'],
    target: { rootChoice: 'web-3d', subChoice: 'web-app', answers: { 'tipo-app': 'configurador' } } },
];

/** Problemas de una pieza de portada (vacío = válida). */
export function validateShowcasePiece(piece: ShowcasePiece): string[] {
  const p: string[] = [];
  const at = (m: string) => p.push(`${piece.id}: ${m}`);
  if (empty(piece.id)) at('falta id');
  if (empty(piece.img)) at('falta img');
  for (const k of ['tag', 'title', 'desc'] as const) {
    if (!Array.isArray(piece[k]) || piece[k].length !== 2 || piece[k].some(empty)) at(`${k} necesita texto ES y EN`);
  }
  if (!CASE_ORIGINS.includes(piece.origin)) at(`origin inválido: ${String(piece.origin)}`);
  if (!EVIDENCE_STATUSES.includes(piece.evidence)) at(`evidence inválido: ${String(piece.evidence)}`);
  if (piece.origin === 'client' && piece.evidence !== 'verified') at('un caso de cliente exige evidence "verified"');
  if (empty(piece.target?.rootChoice) || empty(piece.target?.subChoice)) at('falta target.rootChoice/subChoice');
  if (piece.origin !== 'client' && [...piece.tag, ...piece.title, ...piece.desc].some((t) => CLIENT_CLAIM.test(t))) at('un proyecto propio no puede rotularse «caso real»');
  return p;
}
