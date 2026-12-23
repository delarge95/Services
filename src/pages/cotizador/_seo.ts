/**
 * _seo.ts — Textos y datos estructurados SEO del cotizador (ES / EN). 2026-11-16.
 *
 * El guion bajo evita que Astro lo trate como ruta. SOLO LECTURA sobre el catálogo y el motor:
 * nombres, descripciones y entregables salen de `src/data/services/**`; los precios del JSON-LD los calcula
 * el motor en cada compilación (precio de lista, igual que DESPACHO-17). Aquí no se inventa ninguna cifra.
 * Cada respuesta de FAQ cita, en el comentario, la fuente del repo que la respalda.
 */
import { SERVICES } from '../../data/services/catalogCore';
import { LEVELS, computeQuoteAtLevel, minContinuousPrice } from '../../data/services/continuousQuote';
import { CATALOG_EN, EN } from '../../data/services/i18n';
import { NAME_ES_DISPLAY, esDisplay } from '../../data/services/i18nMore';
import { BRAND, HOW_IT_WORKS } from '../../data/services/branding';
import { links, isPlaceholderLink } from '../../data/links';
import { TWINSIGHT, tx } from '../../data/services/portfolio';

export type SeoLang = 'es' | 'en';

export const SITE = 'https://services.alexwoodcock.me';
/** 2026-12-23: el portafolio es esta misma web (antes apuntaba a alexwoodcock.me, que es otro sitio). */
export const PORTFOLIO_URL = `${SITE}/cotizador/`;
export const PAGE_URLS: Record<SeoLang, string> = { es: `${SITE}/cotizador/`, en: `${SITE}/cotizador/en/` };
/** Rutas relativas para enlaces internos (mismo origen, también en dev/preview). */
export const PAGE_PATHS: Record<SeoLang, string> = { es: '/cotizador/', en: '/cotizador/en/' };
export const OG_IMAGES: Record<SeoLang, string> = { es: `${SITE}/cotizador/og-portafolio.jpg`, en: `${SITE}/cotizador/og-portafolio-en.jpg` };

/** hreflang recíprocos (idénticos en las dos páginas). `es` cubre todo el español; `es-CO` afina Colombia; x-default → EN. */
export const HREFLANG: Array<{ hreflang: string; href: string }> = [
  { hreflang: 'es', href: PAGE_URLS.es },
  { hreflang: 'es-CO', href: PAGE_URLS.es },
  { hreflang: 'en', href: PAGE_URLS.en },
  { hreflang: 'x-default', href: PAGE_URLS.en },
];

const N = SERVICES.length;

export const META: Record<SeoLang, { title: string; description: string; ogAlt: string; ogLocale: string; ogLocaleAlt: string }> = {
  es: {
    title: 'Alex Woodcock — Portafolio 3D web y cotizador en línea',
    description: 'Portafolio de Alex Woodcock: TwinSight X500, gemelo digital de un dron en el navegador, y más trabajo 3D. Cotiza tu proyecto 3D web o render al instante.',
    ogAlt: 'Alex Woodcock — Portafolio 3D y cotizador en tiempo real',
    ogLocale: 'es_CO', ogLocaleAlt: 'en_US',
  },
  en: {
    title: 'Alex Woodcock — 3D Web Portfolio & Project Cost Estimator',
    description: 'Alex Woodcock’s portfolio: TwinSight X500, a drone digital twin in your browser, and more 3D work. Get an instant cost range for your 3D web or render project.',
    ogAlt: 'Alex Woodcock — 3D portfolio and real-time estimator',
    ogLocale: 'en_US', ogLocaleAlt: 'es_CO',
  },
};

/** Etiquetas de familia en español (espejo de FAMILY_LABELS de CotizadorRedesign.tsx, que no se exporta). */
const FAMILY_ES: Record<string, string> = {
  'web-3d': 'Web 3D', 'asset-rt': '3D en tiempo real', render: 'Render 3D', ia: 'IA', vfx: 'VFX',
  datos: 'CAD → Web', texturas: 'Texturas', pipeline: 'Pipeline', soporte: 'Soporte',
};

export interface SeoService { id: string; name: string; desc: string; includes: string[] }
export interface SeoFamily { id: string; label: string; services: SeoService[] }

/** Los servicios del catálogo agrupados por familia, en el orden del catálogo. */
export function catalogFor(lang: SeoLang): SeoFamily[] {
  const out: SeoFamily[] = [];
  for (const s of SERVICES) {
    let fam = out.find((f) => f.id === s.family);
    if (!fam) {
      fam = { id: s.family, label: lang === 'en' ? EN.families[s.family] ?? s.family : FAMILY_ES[s.family] ?? s.family, services: [] };
      out.push(fam);
    }
    const en = CATALOG_EN[s.id];
    fam.services.push(lang === 'en'
      ? { id: s.id, name: en?.name ?? s.nameEs, desc: en?.desc ?? s.descripcionEs, includes: en?.entregables ?? [] }
      : { id: s.id, name: NAME_ES_DISPLAY[s.id] ?? s.nameEs, desc: esDisplay(s.descripcionEs), includes: s.entregablesEs.map(esDisplay) });
  }
  return out;
}

/** Proceso: ES = HOW_IT_WORKS (branding.ts); EN = traducción literal, sin promesas nuevas. */
const STEPS_EN = [
  { n: 1, title: 'Tell me what you need', desc: 'Pick your goal and answer 2–4 questions. If you are unsure about something, choose “Not sure” and the recommended value for projects like yours is used.' },
  { n: 2, title: 'See the range instantly', desc: 'You get an estimated cost and timeline with a breakdown of what is included. No sign-up, no call required.' },
  { n: 3, title: 'Send it and I confirm it', desc: 'Send the estimate by WhatsApp or email. I reply with the final scope and date; the final amount is confirmed in writing after reviewing your references.' },
];
export function stepsFor(lang: SeoLang): Array<{ n: number; title: string; desc: string }> {
  return lang === 'en' ? STEPS_EN : HOW_IT_WORKS.map((s) => ({ n: s.n, title: s.title, desc: s.desc }));
}

export interface Faq { q: string; a: string }
const famList = (lang: SeoLang) => catalogFor(lang).map((f) => f.label).join(', ');
/**
 * FAQ visible (y solo por eso marcada como FAQPage). Fuentes:
 *  1 rango orientativo / confirmación por escrito → HOW_IT_WORKS[2], EN.rangeValidity (15 días → formalQuote validDays 15).
 *  2 sin registro ni llamada → HOW_IT_WORKS[1].   3 catálogo → SERVICES (conteo y familias calculados).
 *  4 monedas → selector COP·Nacional / USD·Internacional de CotizadorRedesign.tsx.   5 «No sé» → HOW_IT_WORKS[0].
 *  6 formatos → FORMAT_OPTS / QUALITY_OPTS (i18nMore.ts).   7 rondas, entregables y fecha → BRAND.trustPoints.
 *  8 confidencialidad → BRAND.trustPoints[3].
 */
export function faqFor(lang: SeoLang): Faq[] {
  return lang === 'en' ? [
    { q: 'Is the price shown by the estimator final?', a: 'No. It is an indicative cost and timeline range calculated from your answers, valid for 15 days. The final amount is confirmed in writing after reviewing your references and files.' },
    { q: 'Do I need to sign up or book a call to see a price?', a: 'No. The range appears instantly, with no sign-up and no call required. If you want to go ahead, you send the estimate by WhatsApp or email.' },
    { q: 'What kinds of 3D projects can I estimate?', a: `${N} services grouped into ${catalogFor('en').length} families: ${famList('en')}. They range from product renders and real-time 3D assets to custom Three.js/WebGL viewers, 3D product configurators and CAD-to-web conversion.` },
    { q: 'Which currencies do you quote in?', a: 'USD for international contracts and COP for domestic contracts in Colombia. You can switch currency in the top bar at any time.' },
    { q: 'What if I cannot answer a technical question?', a: 'Choose “Not sure”. The estimator uses the recommended value for projects like yours and you can adjust it later.' },
    { q: 'What files can I start from?', a: 'The estimator covers CAD (STEP/STP), Blender, FBX, STL, OBJ and glTF/GLB sources, as well as starting from photos or drawings only. The state of the source file affects the range.' },
    { q: 'What is included in every quote?', a: 'Deliverables defined in writing before starting, 2 adjustment rounds, and timelines in business days with the delivery date in the contract.' },
    { q: 'Are my CAD files and models kept private?', a: 'Yes. Your CAD files and models are not published without your authorization.' },
  ] : [
    { q: '¿El precio que muestra el cotizador es definitivo?', a: 'No. Es un rango orientativo de costo y tiempo calculado con tus respuestas, válido por 15 días. El valor final se confirma por escrito después de revisar tus referencias y archivos.' },
    { q: '¿Tengo que registrarme o agendar una llamada para ver el precio?', a: 'No. El rango aparece al instante, sin registro y sin llamada previa. Si quieres continuar, envías la cotización por WhatsApp o correo.' },
    { q: '¿Qué tipo de proyectos 3D puedo cotizar?', a: `${N} servicios agrupados en ${catalogFor('es').length} familias: ${famList('es')}. Van desde renders de producto y modelos 3D en tiempo real hasta visores Three.js/WebGL a medida, configuradores de producto 3D y conversión de CAD a web.` },
    { q: '¿En qué monedas se cotiza?', a: 'En COP para contratos nacionales (Colombia) y en USD para contratos internacionales. Puedes cambiar la moneda en la barra superior en cualquier momento.' },
    { q: '¿Qué pasa si no sé responder una pregunta técnica?', a: 'Marca «No sé». El cotizador usa el valor recomendado para proyectos como el tuyo y puedes ajustarlo después.' },
    { q: '¿Con qué archivos puedo empezar?', a: 'El cotizador contempla archivos CAD (STEP/STP), Blender, FBX, STL, OBJ y glTF/GLB, y también partir solo de fotos o planos. El estado del archivo de origen influye en el rango.' },
    { q: '¿Qué incluye cada cotización?', a: 'Entregables definidos por escrito antes de empezar, 2 rondas de ajuste y tiempos en días hábiles, con fecha de entrega en el contrato.' },
    { q: '¿Mis archivos CAD y modelos son confidenciales?', a: 'Sí. Tus archivos CAD y modelos no se publican sin tu autorización.' },
  ];
}

/** Textos del bloque SSR (encabezados y párrafo de presentación). Solo hechos de branding.ts y del catálogo. */
export const COPY = {
  es: {
    aria: 'Servicios, proceso y preguntas frecuentes',
    h2: 'Servicios 3D que puedes cotizar aquí',
    intro: `${BRAND.name} es desarrollador 3D en tiempo real en Colombia y trabaja en español e inglés. Este cotizador calcula un rango orientativo de costo y tiempo para proyectos de web 3D interactiva, configuradores de producto 3D, visores Three.js y WebGL, conversión de CAD a web, render y animación de producto, VFX e integraciones de IA.`,
    servicesSummary: `Catálogo completo: ${N} servicios`,
    includes: 'Incluye',
    processSummary: 'Cómo funciona: 3 pasos',
    faqSummary: 'Preguntas frecuentes',
    linksLabel: 'Enlaces',
    portfolio: 'Portafolio de Alex Woodcock',
    prototype: 'TwinSight X500: gemelo digital de un dron',
    other: 'English version: 3D project cost estimator',
    breadcrumbHome: 'Alex Woodcock', breadcrumbPage: 'Portafolio y cotizador 3D',
    serviceName: 'Desarrollo 3D web en tiempo real',
    catalogName: 'Catálogo de servicios 3D',
    siteName: 'Alex Woodcock — Portafolio y servicios 3D',
  },
  en: {
    aria: 'Services, process and frequently asked questions',
    h2: '3D services you can estimate here',
    intro: `${BRAND.name} is a real-time 3D developer based in Colombia, working in English and Spanish. This estimator gives an indicative cost and timeline range for interactive 3D websites, 3D product configurators, Three.js and WebGL viewers, CAD-to-web conversion, product rendering and animation, VFX and AI integrations.`,
    servicesSummary: `Full catalog: ${N} services`,
    includes: 'Includes',
    processSummary: 'How it works: 3 steps',
    faqSummary: 'Frequently asked questions',
    linksLabel: 'Links',
    portfolio: 'Alex Woodcock’s portfolio',
    prototype: 'TwinSight X500: drone digital twin',
    other: 'Versión en español: cotizador de proyectos 3D',
    breadcrumbHome: 'Alex Woodcock', breadcrumbPage: '3D portfolio and estimator',
    serviceName: 'Real-time 3D web development',
    catalogName: '3D services catalog',
    siteName: 'Alex Woodcock — 3D portfolio and services',
  },
} as const;

/** Perfiles verificados en el código (src/data/links.ts). Un placeholder «[...]» nunca entra en sameAs. */
const PROFILES: Array<{ label: string; href: string }> = [
  { label: 'LinkedIn', href: links.linkedIn }, { label: 'GitHub', href: links.githubProfile }, { label: 'ArtStation', href: links.artStation },
];
export const PROFILE_LINKS = PROFILES.filter((l) => /^https:\/\//.test(l.href) && !isPlaceholderLink(l.href));
export const SAME_AS: string[] = PROFILE_LINKS.map((l) => l.href);
export const PROTOTYPE_URL: string = links.twinsightLiveDemo;

/** «Desde / hasta» del motor a precio de lista (misma lógica que DESPACHO-17 WP1; no se escribe nada a mano). */
const offerFor = (currency: 'COP' | 'USD') => {
  const lows = SERVICES.map((s) => minContinuousPrice(s.id, currency)).filter((n): n is number => n != null && n > 0);
  const highs = SERVICES.flatMap((s) => LEVELS.map((l) => computeQuoteAtLevel(s.id, l, currency, {})?.totalMax ?? 0));
  return { '@type': 'AggregateOffer', priceCurrency: currency, lowPrice: String(Math.min(...lows)), highPrice: String(Math.max(...highs)), offerCount: String(N) };
};

/** Grafo JSON-LD de la página: WebSite, Person, ProfessionalService, WebPage, BreadcrumbList, Service+OfferCatalog y FAQPage. */
export function jsonLdFor(lang: SeoLang): string {
  const url = PAGE_URLS[lang];
  const c = COPY[lang];
  const m = META[lang];
  const ids = { site: `${SITE}/#website`, person: `${PORTFOLIO_URL}#person`, biz: `${SITE}/#business`, page: `${url}#webpage`, crumbs: `${url}#breadcrumb`, service: `${url}#service`, faq: `${url}#faq`, work: `${PROTOTYPE_URL}#creativework` };
  const graph = [
    { '@type': 'WebSite', '@id': ids.site, url: `${SITE}/`, name: c.siteName, inLanguage: ['es', 'en'], publisher: { '@id': ids.person } },
    {
      '@type': 'Person', '@id': ids.person, name: BRAND.name, url: PORTFOLIO_URL,
      jobTitle: lang === 'es' ? 'Ingeniero multimedia · 3D en tiempo real e IA aplicada' : 'Multimedia Engineer · Real-time 3D and applied AI', knowsLanguage: ['es', 'en'],
      address: { '@type': 'PostalAddress', addressCountry: 'CO' }, sameAs: SAME_AS,
    },
    {
      '@type': 'ProfessionalService', '@id': ids.biz, name: c.siteName, url: `${SITE}/`, image: OG_IMAGES[lang],
      founder: { '@id': ids.person }, areaServed: 'Worldwide', availableLanguage: ['es', 'en'],
      address: { '@type': 'PostalAddress', addressCountry: 'CO' }, email: BRAND.contactEmail, sameAs: SAME_AS,
    },
    {
      '@type': 'WebPage', '@id': ids.page, url, name: m.title, description: m.description, inLanguage: lang === 'es' ? 'es-CO' : 'en',
      isPartOf: { '@id': ids.site }, about: [{ '@id': ids.person }, { '@id': ids.service }], mainEntity: { '@id': ids.work }, breadcrumb: { '@id': ids.crumbs },
      primaryImageOfPage: { '@type': 'ImageObject', url: OG_IMAGES[lang], width: 1200, height: 630 },
    },
    {
      '@type': 'CreativeWork', '@id': ids.work, name: TWINSIGHT.title, url: PROTOTYPE_URL, description: tx(TWINSIGHT.lead, lang), abstract: tx(TWINSIGHT.role, lang),
      creator: { '@id': ids.person }, dateCreated: '2026', inLanguage: ['es', 'en'], image: `${SITE}/cotizador/portafolio/ts-despiece.webp`,
    },
    {
      '@type': 'BreadcrumbList', '@id': ids.crumbs,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: c.breadcrumbHome, item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: c.breadcrumbPage, item: url },
      ],
    },
    {
      '@type': 'Service', '@id': ids.service, name: c.serviceName, url, description: m.description,
      provider: { '@id': ids.biz }, areaServed: 'Worldwide', serviceType: 'Real-time 3D web development',
      offers: [offerFor('COP'), offerFor('USD')],
      hasOfferCatalog: {
        '@type': 'OfferCatalog', name: c.catalogName, numberOfItems: N,
        itemListElement: catalogFor(lang).map((f) => ({
          '@type': 'OfferCatalog', name: f.label,
          itemListElement: f.services.map((s) => ({
            '@type': 'Offer', url,
            itemOffered: { '@type': 'Service', name: s.name, description: s.desc, identifier: s.id, provider: { '@id': ids.biz } },
          })),
        })),
      },
    },
    {
      '@type': 'FAQPage', '@id': ids.faq, inLanguage: lang, isPartOf: { '@id': ids.page },
      mainEntity: faqFor(lang).map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    },
  ];
  // `<` escapado: el JSON va dentro de <script>, y un «</script>» en un texto del catálogo lo cerraría.
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}
