/**
 * portfolioTool.ts — Lo que el asistente puede contar de Alex y de su trabajo (2026-12-23).
 * Una sola fuente: data/services/portfolio.ts. Lo usan la IA (herramienta `portafolio`) y el modo básico.
 * Los enlaces no van en el texto (el verificador los rechaza): viajan como botones con destino en lista blanca.
 */
import { ABOUT, TWINSIGHT, TWINSIGHT_LINKS, WORKS, tx } from '../../../data/services/portfolio';
import type { OpenQuoteAction } from './deepLink';
import type { Lang } from './tools';

export function portfolioInfo(lang: Lang = 'es') {
  return {
    ok: true, idioma: lang,
    principal: { nombre: TWINSIGHT.title, que_es: tx(TWINSIGHT.lead, lang), contexto: tx(TWINSIGHT.role, lang), cifras: TWINSIGHT.facts.map((f) => `${tx(f.value, lang)}: ${tx(f.label, lang)}`) },
    otros: WORKS.map((w) => ({ titulo: tx(w.title, lang), descripcion: tx(w.desc, lang), procedencia: tx(w.origin, lang) })),
    autor: `${tx(ABOUT.lead, lang)} ${tx(ABOUT.body, lang)}`,
    trayectoria: ABOUT.timeline.map((t) => `${tx(t.when, lang)}: ${tx(t.what, lang)}`),
  };
}

export const portfolioActions = (lang: Lang = 'es'): OpenQuoteAction[] => [
  { label: lang === 'en' ? 'Open TwinSight' : 'Abrir TwinSight', target: { kind: 'link', href: TWINSIGHT_LINKS.landing } },
  { label: lang === 'en' ? 'See all the work' : 'Ver todo el trabajo', target: { kind: 'section', selector: '.cx-show' } },
];

const TS_RE = /twin\s?sight|x500|gemelo digital de un dron|tesis|thesis|proyecto principal|flagship/;
const WHO_RE = /quien (eres|es alex|hay detras|esta detras)|sobre (ti|alex)|tu experiencia|experiencia (de|tiene) alex|que (estudio|estudiaste)|who (are you|is alex|is behind)|about (you|alex)|your (experience|background)/;
const WORK_RE = /portafolio|portfolio|trabajos? (anteriores|previos|realizados|propios)|(ver|muestrame|mostrar) (tu|tus|sus|el) trabajos?|proyectos (que has|anteriores|propios)|ejemplos de (tu )?trabajo|(your|previous|past) (work|projects)|case stud/;

/**
 * ¿Es una pregunta directa por TwinSight o por Alex? Esas las contesta la web con el dato fijo, sin gastar un mensaje de IA.
 * Solo frases completas: «quiero algo como TwinSight para mi producto» o «un modelo para mi tesis» son encargos y van a la IA.
 */
export function isAboutWork(text: string): boolean {
  const q = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[¿?¡!.,]/g, '').trim();
  return /^(que es|hablame de|cuentame de|what is|what's|tell me about) (el |the )?(proyecto |project )?twin\s?sight( x500)?$/.test(q)
    || /^(quien (eres|es alex( woodcock)?|hay detras|esta detras)|who (are you|is alex( woodcock)?|is behind this))$/.test(q);
}

/** Respuesta del modo básico a preguntas sobre el trabajo o el autor (entrada ya normalizada); null si no va de eso. */
export function portfolioReply(q: string, lang: Lang): string | null {
  const en = lang === 'en';
  if (TS_RE.test(q)) return `${TWINSIGHT.title}: ${tx(TWINSIGHT.lead, lang)}\n${tx(TWINSIGHT.role, lang)}`;
  if (WHO_RE.test(q)) return `${tx(ABOUT.lead, lang)} ${tx(ABOUT.body, lang)}`;
  if (WORK_RE.test(q)) return `${en ? 'My flagship project is' : 'Mi proyecto principal es'} ${TWINSIGHT.title}. ${en ? 'Also here' : 'También aquí'}:\n${WORKS.map((w) => `• ${tx(w.title, lang)}`).join('\n')}`;
  return null;
}
