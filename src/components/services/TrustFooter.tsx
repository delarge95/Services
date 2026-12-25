import type { CSSProperties } from 'react';
import { BRAND, PROFILE, TRUST_POINTS_EN } from '../../data/services/branding';
import type { Lang } from '../../data/services/i18n';
import { links, isPlaceholderLink } from '../../data/links';

/**
 * TrustFooter — «Quién hay detrás» + enlaces verificados + puntos de confianza (DESPACHO-17 · WP2, auditoría P0-3).
 *
 * Contrato: `<TrustFooter lang />` — no se monta aquí (lo montan WP3/WP4).
 * Solo hechos y URLs que ya existen en el repo (`branding.ts`, `src/data/links.ts`); un enlace con valor vacío o
 * placeholder («[...]») NO se renderiza. No reutiliza `ProcesoFaq.tsx`: es solo español, usa colores fijos claros
 * (desentona en tema oscuro) y su texto (anticipo 50 %, NDA, white label) no coincide con lo que dicen las
 * cotizaciones (pago según monto), así que no encaja sin editarlo.
 */
/** `profile={false}` omite «Quién hay detrás» donde la página ya trae la sección «Sobre mí» (portada). */
export interface TrustFooterProps { lang?: Lang; profile?: boolean }

type Item = { key: string; label: string; href: string };

const usable = (href: unknown): href is string => typeof href === 'string' && /^https:\/\//.test(href) && !isPlaceholderLink(href);

/** Enlaces del pie, en este orden; los que no tengan URL real se omiten (ver TODO_USUARIO_COTIZADOR.md · F). */
export function trustLinks(lang: Lang = 'es'): Item[] {
  const en = lang === 'en';
  const all: Item[] = [
    { key: 'portfolio', label: en ? 'Portfolio' : 'Portafolio', href: en ? 'https://alexwoodcock.me/en/' : 'https://alexwoodcock.me/' },
    { key: 'prototype', label: 'TwinSight X500', href: en ? `${BRAND.prototypeUrl}en/` : BRAND.prototypeUrl },   // primero: es el proyecto principal
    { key: 'github', label: 'GitHub', href: BRAND.links.github },
    { key: 'linkedin', label: 'LinkedIn', href: links.linkedIn },
    { key: 'artstation', label: 'ArtStation', href: BRAND.links.artstation },
  ];
  return all.filter((i) => usable(i.href));
}

const sr: CSSProperties = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' };

export function TrustFooter({ lang = 'es', profile = true }: TrustFooterProps) {
  const en = lang === 'en';
  const p = PROFILE[en ? 'en' : 'es'];
  const trust: string[] = en ? [...TRUST_POINTS_EN] : BRAND.trustPoints.map((x) => x.text);
  const items = trustLinks(lang);
  const wa = `https://wa.me/${BRAND.whatsappNumber}`;
  const newTab = en ? ' (opens in a new tab)' : ' (se abre en una pestaña nueva)';
  const linkStyle: CSSProperties = { display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 2px', color: 'var(--cx-text)', fontSize: 14, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 3 };

  return (
    <footer className="cx-trust" aria-labelledby={profile ? 'cx-trust-title' : 'cx-trust-points'} data-noprint style={{ position: 'relative', marginTop: 64, padding: '40px 0 8px', borderTop: '1px solid var(--cx-border-strong)', color: 'var(--cx-text)' }}>
      <style>{`.cx-trust a:focus-visible{outline:2px solid var(--cx-accent,#c4400d);outline-offset:2px}`}</style>
      <div style={{ display: 'grid', gap: 24, alignItems: 'start', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
        {profile && <div>
          <h2 id="cx-trust-title" style={{ margin: '0 0 8px', fontSize: 16 }}>{p.heading}</h2>
          <p style={{ margin: '0 0 6px', fontSize: 15, lineHeight: 1.6, fontWeight: 600 }}>{p.line1}</p>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: 'var(--cx-muted)' }}>{p.line2}</p>
        </div>}
        <details>
          <summary style={{ display: 'flex', alignItems: 'center', minHeight: 44, cursor: 'pointer' }}>
            <h3 id="cx-trust-points" style={{ margin: 0, fontSize: 15 }}>{en ? 'What you can count on' : 'Lo que puedes esperar'} <span aria-hidden="true">+</span></h3>
          </summary>
          <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 15, lineHeight: 1.6, color: 'var(--cx-muted)' }}>
            {trust.map((t) => <li key={t} style={{ marginBottom: 8 }}>{t}</li>)}
          </ul>
        </details>
      </div>

      <nav aria-label={en ? 'Profiles and contact' : 'Perfiles y contacto'} style={{ marginTop: 24, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 24px' }}>
        {items.map((i) => (
          <a key={i.key} href={i.href} target="_blank" rel="noopener noreferrer" style={linkStyle}>
            {i.label}<span style={sr}>{newTab}</span>
          </a>
        ))}
        <a href={`mailto:${BRAND.contactEmail}`} style={linkStyle}>{BRAND.contactEmail}</a>
        <a href={wa} target="_blank" rel="noopener noreferrer" style={linkStyle}>
          WhatsApp<span style={sr}>{newTab}</span>
        </a>
      </nav>
    </footer>
  );
}
