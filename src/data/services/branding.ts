/**
 * branding.ts — Identidad pública del cotizador (lo que ve el CLIENTE).
 *
 * AG-SERV es el nombre interno del agente (docs/agents); NUNCA se muestra.
 * Los campos marcados PENDIENTE requieren confirmación del usuario.
 */

export const BRAND = {
  /** Nombre profesional público. */
  name: 'Alex Woodcock',
  role: 'Desarrollador 3D web en tiempo real · Three.js y Unity',
  /** Una línea para un visitante B2B que no sabe qué es render ni pipeline. */
  valueProp:
    'Convierto productos y datos industriales en experiencias 3D interactivas: desde renders fotorrealistas hasta configuradores web que tu cliente puede usar sin instalar nada.',
  /** Email público (ciclo 11: 3d@alexwoodcock.me reemplaza al anterior). */
  contactEmail: '3d@alexwoodcock.me',
  whatsappNumber: '573054396581',
  /** Prototipo en vivo (demo real de trabajo, ciclo 11). */
  prototypeUrl: 'https://twinsight.alexwoodcock.me/',   // 2026-12-23: dirección definitiva (la anterior redirigía aquí)
  /** URL pública base de las cotizaciones compartidas con estado (ciclo 11):
   *  los enlaces copiados/impresos apuntan aquí — nunca al dominio del dev. */
  quoteUrl: 'https://services.alexwoodcock.me/cotizador/',
  links: {
    portfolio: 'https://services.alexwoodcock.me/cotizador/',   // 2026-12-23: el portafolio ES esta web (antes llevaba a la app interna)
    artstation: 'https://www.artstation.com/alexanderwoodcocksalomon3',
    github: 'https://github.com/delarge95',
  },
  /** Garantías que un comprador B2B quiere leer antes de cotizar. */
  trustPoints: [
    { icon: '📦', text: 'Entregables definidos por escrito antes de empezar' },
    { icon: '🔁', text: '2 rondas de ajuste incluidas en cada cotización' },
    { icon: '🗓️', text: 'Tiempos en días hábiles, con fecha de entrega en el contrato' },
    { icon: '🔒', text: 'Tus archivos CAD/modelos no se publican sin autorización' },
  ],
} as const;

/** Cómo funciona (3 pasos, lenguaje no-engineer). */
export const HOW_IT_WORKS = [
  {
    n: 1,
    title: 'Cuéntame qué necesitas',
    desc: 'Elige tu objetivo y responde 2–4 preguntas. Si no sabes algo, marca “No sé” y uso el valor recomendado para proyectos como el tuyo.',
  },
  {
    n: 2,
    title: 'Ve el rango al instante',
    desc: 'Obtienes costo y tiempo estimados con el desglose de lo que incluye. Sin registro, sin llamada previa.',
  },
  {
    n: 3,
    title: 'Envíalo y lo confirmo',
    // DESPACHO-17 WP2: se retiró «rara vez cambia más de 10%» (sin historial que lo sustente, auditoría P0-3).
    desc: 'Mandas la cotización por WhatsApp o correo. Te respondo con el alcance final y la fecha; el valor final se confirma por escrito después de revisar tus referencias.',
  },
] as const;

/** Puntos de confianza en inglés: misma lista y mismo orden que `BRAND.trustPoints` (traducción, sin garantías nuevas). */
export const TRUST_POINTS_EN = [
  'Deliverables defined in writing before starting',
  '2 adjustment rounds included in every quote',
  'Timelines in business days, with the delivery date in the contract',
  'Your CAD files/models are not published without your authorization',
] as const;

/**
 * «Quién hay detrás» (DESPACHO-17 WP2). Solo hechos ya presentes en el repo:
 * rol y propuesta de valor (BRAND), TwinSight X500 como prototipo académico/de portafolio (src/data/projects.ts, statusNote),
 * Colombia (contrato nacional y teléfono +57 en formalQuote.ts / BRAND) y sitio ES/EN. Pendiente de revisión del usuario (TODO F).
 */
export const PROFILE = {
  es: {
    heading: 'Quién hay detrás',
    line1: `${BRAND.name} · ${BRAND.role}. Colombia · español e inglés.`,
    line2: `${BRAND.valueProp} Prueba en vivo: TwinSight X500, gemelo digital de un dron que se abre en el navegador (proyecto de grado, mención meritoria).`,
  },
  en: {
    heading: 'Who is behind this',
    line1: `${BRAND.name} · Real-Time 3D Developer · Unity WebGL · Applied AI. Colombia · Spanish and English.`,
    line2: 'I turn industrial products and data into interactive 3D experiences: from photorealistic renders to web configurators your customer can use without installing anything. Live proof: TwinSight X500, a drone digital twin that opens in the browser (degree project, merit distinction).',
  },
} as const;
