import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { BRAND } from '../../data/services/branding';
import { CHAT_ENDPOINT } from '../../data/services/chatConfig';
import type { Lang } from '../../data/services/i18n';
import { CONTACT_EMAIL } from '../../lib/services/share';
import { WA_GREEN } from './QuoteCta';

/**
 * LeadForm — «Envíame esta cotización» (DESPACHO-17 · WP2, auditoría P0-2).
 *
 * Envía nombre + contacto + resumen de la cotización a `POST /lead` del worker (misma base que el chat, ver
 * `chatConfig.ts`). Sin JS de terceros ni cookies. Si el worker no responde (sin red, sin KV, límite diario…)
 * ofrece caer a mailto / WhatsApp, como hasta ahora.
 *
 * Contrato: `<LeadForm summary url lang quoteId />` — no se monta aquí (lo monta WP3/WP4).
 * El texto de privacidad es un BORRADOR honesto: el usuario debe revisarlo (TODO_USUARIO_COTIZADOR.md · F).
 */
export interface LeadFormProps {
  /** Texto de la cotización (el mismo que va a WhatsApp/correo). Máx. 6000 caracteres; se recorta si excede. */
  summary: string;
  /** Enlace compartible con el estado de la cotización (https://…). */
  url: string;
  lang?: Lang;
  /** Id corto de la cotización (p. ej. `quoteId(shareState)`): solo letras, números, `_` y `-`. */
  quoteId: string;
}

/** `https://…/chat` → `https://…/lead`. Vacío si el chat no está configurado (entonces solo hay mailto/WhatsApp). */
export const LEAD_ENDPOINT: string = CHAT_ENDPOINT ? CHAT_ENDPOINT.replace(/\/chat\/?$/, '') + '/lead' : '';

const MAX_SUMMARY = 5990;
/** Igual que LEAD.maxMessage del worker: antes el campo admitía 2000 y el servidor recortaba a 1000 sin avisar. */
const MAX_MESSAGE = 1000;
const TIMEOUT_MS = 10000;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@.]+(\.[^\s@.]+)+$/;

const TXT = {
  es: {
    title: 'Envíame esta cotización',
    intro: 'Déjame tu contacto y me llegará la cotización que acabas de armar. Respondo en menos de 24 h.',
    name: 'Nombre', email: 'Correo', whatsapp: 'WhatsApp', message: 'Mensaje (opcional)',
    hintContact: 'Basta con uno de los dos: correo o WhatsApp.',
    waHint: 'Con código de país, p. ej. +57…',
    consent: 'Acepto que se use mi contacto para responder a esta cotización.',
    privacy: 'Tu nombre, contacto y la cotización se guardan en el servidor del cotizador (Cloudflare) hasta 90 días y pueden avisarme por un servicio de mensajería. Los uso solo para responderte; no los vendo ni los uso para publicidad. Para que los borre, escríbeme a',
    send: 'Enviar cotización', sending: 'Enviando…',
    okTitle: 'Recibido', ok: 'Gracias, recibí tu cotización. Te respondo en menos de 24 h por el medio que dejaste.',
    errTitle: 'No se pudo enviar', errGeneric: 'El envío automático falló. Puedes escribirme directamente con la misma cotización:',
    errDaily: 'Hoy ya se enviaron varias cotizaciones desde esta conexión. Puedes escribirme directamente:',
    viaWa: 'Enviar por WhatsApp', viaMail: 'Enviar por correo',
    fix: 'Revisa los campos marcados.',
    e: { name: 'Escribe tu nombre (mínimo 2 letras).', contact: 'Indica un correo o un WhatsApp.', email: 'Revisa el correo.', whatsapp: 'Revisa el WhatsApp: con código de país, 8 a 15 dígitos.', consent: 'Marca la casilla para poder enviar.', message: 'El mensaje es demasiado largo.' } as Record<string, string>,
    subject: 'Cotización de proyecto 3D',
  },
  en: {
    title: 'Send me this quote',
    intro: 'Leave your contact and I’ll receive the exact quote you just built. I reply within 24 h.',
    name: 'Name', email: 'Email', whatsapp: 'WhatsApp', message: 'Message (optional)',
    hintContact: 'One of the two is enough: email or WhatsApp.',
    waHint: 'With country code, e.g. +57…',
    consent: 'I agree to my contact details being used to reply to this quote.',
    privacy: 'Your name, contact details and the quote are stored on the quote tool’s server (Cloudflare) for up to 90 days and may be forwarded to me through a messaging service. I use them only to reply to you; I do not sell them or use them for advertising. To have them deleted, write to',
    send: 'Send quote', sending: 'Sending…',
    okTitle: 'Received', ok: 'Thank you, I received your quote. I will reply within 24 h through the channel you left.',
    errTitle: 'Could not send', errGeneric: 'The automatic submission failed. You can write to me directly with the same quote:',
    errDaily: 'Several quotes were already sent from this connection today. You can write to me directly:',
    viaWa: 'Send via WhatsApp', viaMail: 'Send via email',
    fix: 'Please check the highlighted fields.',
    e: { name: 'Enter your name (at least 2 letters).', contact: 'Enter an email or a WhatsApp number.', email: 'Check the email address.', whatsapp: 'Check the WhatsApp number: country code, 8 to 15 digits.', consent: 'Tick the box to be able to send.', message: 'The message is too long.' } as Record<string, string>,
    subject: '3D project quote',
  },
} as const;

/** 2026-11-16: `color-scheme` sigue al tema del cotizador (la página hereda `dark` y la casilla sin marcar salía como un cuadro oscuro en tema claro). */
/** Color de error con contraste AA en claro (#b3261e sobre blanco 6,5:1) y en oscuro (#ff8a80 sobre #14161a). */
const LEAD_CSS = `.cx-lead{--lf-err:#b3261e;color-scheme:light}html[data-cx-theme='dark'] .cx-lead,.cx-root[data-theme='dark'] .cx-lead{--lf-err:#ff8a80;color-scheme:dark}.cx-lead input:focus-visible,.cx-lead textarea:focus-visible,.cx-lead button:focus-visible,.cx-lead a:focus-visible{outline:2px solid var(--cx-accent,#c4400d);outline-offset:2px}.cx-lead button[type=submit]{transition:opacity .2s ease,transform .2s ease}.cx-lead button[type=submit]:not(:disabled):active{transform:translateY(1px)}@media (prefers-reduced-motion:reduce){.cx-lead button[type=submit]{transition:none}}@media (prefers-contrast:more){.cx-lead input,.cx-lead textarea{border-width:2px!important}}@media (forced-colors:active){.cx-lead button[type=submit]{border:1px solid ButtonText}}`;

type Status = 'idle' | 'sending' | 'ok' | 'error';

/** Detail de `cx-lead-sent`: SOLO idioma y medio de contacto elegido. Nunca nombre, correo, teléfono ni mensaje. */
export interface LeadSentDetail { lang: 'es' | 'en'; contact: 'email' | 'whatsapp' | 'both' }

export function leadSentDetail(lang: string | undefined, hasEmail: boolean, hasWhatsapp: boolean): LeadSentDetail {
  return { lang: lang === 'en' ? 'en' : 'es', contact: hasEmail && hasWhatsapp ? 'both' : hasWhatsapp ? 'whatsapp' : 'email' };
}

/** Avisa a la analítica (`lib/services/analytics.ts` → `lead_enviado`). No lanza: sin DOM no hace nada. */
export function emitLeadSent(detail: LeadSentDetail, target?: { dispatchEvent: (e: Event) => boolean }): boolean {
  try {
    const t = target ?? (typeof window !== 'undefined' ? window : undefined);
    if (!t || typeof CustomEvent === 'undefined') return false;
    t.dispatchEvent(new CustomEvent('cx-lead-sent', { detail: { lang: detail.lang, contact: detail.contact } }));
    return true;
  } catch { return false; }
}

export function LeadForm({ summary, url, lang = 'es', quoteId }: LeadFormProps) {
  const t = TXT[lang === 'en' ? 'en' : 'es'];
  const uid = useId();
  const id = (s: string) => `${uid}-${s}`;
  const formRef = useRef<HTMLFormElement>(null);
  const okRef = useRef<HTMLHeadingElement>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failKind, setFailKind] = useState<'generic' | 'daily'>('generic');
  const [v, setV] = useState({ name: '', email: '', whatsapp: '', message: '', website: '', consent: false });
  const set = (k: keyof typeof v) => (e: { target: { value: string; checked?: boolean; type?: string } }) =>
    setV((s) => ({ ...s, [k]: k === 'consent' ? !!e.target.checked : e.target.value }));

  const validate = () => {
    const er: Record<string, string> = {};
    if (v.name.trim().length < 2) er.name = 'name';
    const em = v.email.trim(), wa = v.whatsapp.replace(/\D/g, '');
    if (em && !EMAIL_RE.test(em)) er.email = 'email';
    if (v.whatsapp.trim() && (!/^\+?[\d\s().-]{8,24}$/.test(v.whatsapp.trim()) || wa.length < 8 || wa.length > 15)) er.whatsapp = 'whatsapp';
    if (!em && !v.whatsapp.trim()) er.contact = 'contact';
    if (v.message.trim().length > MAX_MESSAGE) er.message = 'message';
    if (!v.consent) er.consent = 'consent';
    return er;
  };

  const focusFirst = (er: Record<string, string>) => {
    const order = ['name', 'email', 'whatsapp', 'message', 'consent'];
    const first = order.find((k) => er[k] || (k === 'email' && er.contact));
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  };

  const onSubmit = async (e: { preventDefault: () => void }) => {
    e.preventDefault();
    if (status === 'sending') return;
    const er = validate();
    setErrors(er);
    if (Object.keys(er).length) { focusFirst(er); return; }
    setStatus('sending');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      if (!LEAD_ENDPOINT) throw new Error('no-endpoint');
      const res = await fetch(LEAD_ENDPOINT, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal,
        body: JSON.stringify({
          name: v.name.trim(), email: v.email.trim(), whatsapp: v.whatsapp.trim(), message: v.message.trim(),
          summary: summary.length > MAX_SUMMARY ? summary.slice(0, MAX_SUMMARY) + '…' : summary,
          url, quoteId, lang, consent: v.consent, website: v.website,
        }),
      });
      if (res.ok) {
        setStatus('ok');
        emitLeadSent(leadSentDetail(lang, !!v.email.trim(), !!v.whatsapp.trim()));
        return;
      }
      if (res.status === 422) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        if (j.error && t.e[j.error]) {   // el servidor señala un campo: se queda en el formulario
          setErrors({ [j.error === 'contact' ? 'contact' : j.error]: j.error });
          setStatus('idle');
          return;
        }
      }
      setFailKind(res.status === 429 ? 'daily' : 'generic');
      setStatus('error');
    } catch {
      setFailKind('generic');
      setStatus('error');
    } finally {
      clearTimeout(timer);
    }
  };

  // Al confirmar, el formulario desaparece: el foco pasa al título «Recibido» (si no, se pierde en <body>).
  useEffect(() => { if (status === 'ok') okRef.current?.focus(); }, [status]);

  // Caída a la vía de siempre: el mismo resumen por mailto / WhatsApp, con la referencia de la cotización.
  const body = [v.message.trim(), summary, `Ref. ${quoteId}`, url].filter(Boolean).join('\n\n');
  const mailto = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`${t.subject} · ${quoteId}`)}&body=${encodeURIComponent(body)}`;
  const whatsapp = `https://wa.me/${BRAND.whatsappNumber}?text=${encodeURIComponent(body)}`;

  const field: CSSProperties = { width: '100%', minHeight: 44, padding: '10px 12px', font: 'inherit', fontSize: 16, color: 'var(--cx-text)', background: 'var(--cx-card-solid, #fff)', border: '1px solid var(--cx-border-strong)', borderRadius: 0, boxSizing: 'border-box' };
  const label: CSSProperties = { display: 'block', fontSize: 14, fontWeight: 600, color: 'var(--cx-text)', marginBottom: 4 };
  const errStyle: CSSProperties = { margin: '4px 0 0', fontSize: 14, color: 'var(--lf-err)', lineHeight: 1.35 };
  const hint: CSSProperties = { margin: '4px 0 0', fontSize: 14, color: 'var(--cx-muted)', lineHeight: 1.35 };
  const linkBtn: CSSProperties = { display: 'inline-flex', alignItems: 'center', minHeight: 44, boxSizing: 'border-box', padding: '10px 14px', font: 'inherit', fontSize: 14, fontWeight: 600, textDecoration: 'none', color: 'var(--cx-text)', border: '1px solid var(--cx-border-strong)', background: 'transparent' };
  const box = (k: string) => ({ ...field, borderColor: errors[k] ? 'var(--lf-err)' : 'var(--cx-border-strong)' });
  const bad = (k: string) => (errors[k] ? true : undefined);
  const describedBy = (k: string, extra?: string) => [errors[k] ? id(`${k}-err`) : '', extra ?? ''].filter(Boolean).join(' ') || undefined;
  const contactErr = errors.contact ? t.e.contact : '';

  if (status === 'ok') {
    return (
      <section className="cx-lead" aria-labelledby={id('ok')} data-noprint style={{ marginTop: 16, padding: 16, border: '1px solid var(--cx-border-strong)', background: 'var(--cx-card-solid, #fff)' }}>
        <style>{LEAD_CSS}</style>
        <h3 id={id('ok')} ref={okRef} tabIndex={-1} style={{ margin: '0 0 6px', fontSize: 16, color: 'var(--cx-text)', outline: 'none' }}>{t.okTitle}</h3>
        <p role="status" style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: 'var(--cx-text)' }}>{t.ok}</p>
      </section>
    );
  }

  return (
    <section className="cx-lead" aria-labelledby={id('title')} data-noprint style={{ marginTop: 16, padding: 24, border: '1px solid var(--cx-border-strong)', background: 'var(--cx-card-solid, #fff)', color: 'var(--cx-text)' }}>
      <style>{LEAD_CSS}</style>
      <h3 id={id('title')} style={{ margin: '0 0 4px', fontSize: 16 }}>{t.title}</h3>
      <p style={{ margin: '0 0 20px', fontSize: 15, lineHeight: 1.5, color: 'var(--cx-muted)' }}>{t.intro}</p>

      <form ref={formRef} onSubmit={onSubmit} noValidate aria-busy={status === 'sending'} style={{ display: 'grid', gap: 20 }}>
        <div>
          <label htmlFor={id('name')} style={label}>{t.name}</label>
          <input id={id('name')} name="name" type="text" autoComplete="name" required maxLength={80} value={v.name} onChange={set('name')}
            aria-invalid={bad('name')} aria-describedby={describedBy('name')} style={box('name')} />
          {errors.name && <p id={id('name-err')} role="alert" style={errStyle}>{t.e.name}</p>}
        </div>

        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          <div>
            <label htmlFor={id('email')} style={label}>{t.email}</label>
            <input id={id('email')} name="email" type="email" inputMode="email" autoComplete="email" maxLength={120} value={v.email} onChange={set('email')}
              aria-invalid={bad('email') ?? bad('contact')} aria-describedby={describedBy('email', id('contact-hint'))} style={box(errors.email ? 'email' : 'contact')} />
            {errors.email && <p id={id('email-err')} role="alert" style={errStyle}>{t.e.email}</p>}
          </div>
          <div>
            <label htmlFor={id('whatsapp')} style={label}>{t.whatsapp}</label>
            <input id={id('whatsapp')} name="whatsapp" type="tel" inputMode="tel" autoComplete="tel" maxLength={24} value={v.whatsapp} onChange={set('whatsapp')}
              aria-invalid={bad('whatsapp') ?? bad('contact')} aria-describedby={describedBy('whatsapp', id('wa-hint'))} style={box(errors.whatsapp ? 'whatsapp' : 'contact')} />
            <p id={id('wa-hint')} style={hint}>{t.waHint}</p>
            {errors.whatsapp && <p id={id('whatsapp-err')} role="alert" style={errStyle}>{t.e.whatsapp}</p>}
          </div>
        </div>
        <p id={id('contact-hint')} style={{ ...(contactErr ? errStyle : hint), margin: '-6px 0 0' }} role={contactErr ? 'alert' : undefined}>{contactErr || t.hintContact}</p>

        <div>
          <label htmlFor={id('message')} style={label}>{t.message}</label>
          <textarea id={id('message')} name="message" rows={3} maxLength={MAX_MESSAGE} value={v.message} onChange={set('message')}
            aria-invalid={bad('message')} aria-describedby={describedBy('message')} style={{ ...box('message'), resize: 'vertical' }} />
          {errors.message && <p id={id('message-err')} role="alert" style={errStyle}>{t.e.message}</p>}
        </div>

        {/* Señuelo anti-bot: fuera de pantalla, sin foco y oculto a lectores de pantalla. Una persona nunca lo rellena. */}
        <div aria-hidden="true" style={{ position: 'absolute', left: -10000, top: 'auto', width: 1, height: 1, overflow: 'hidden' }}>
          <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" value={v.website} onChange={set('website')} /></label>
        </div>

        <div>
          <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', minHeight: 44, fontSize: 15, lineHeight: 1.4, cursor: 'pointer' }}>
            <input name="consent" type="checkbox" checked={v.consent} onChange={set('consent')} required
              aria-invalid={bad('consent')} aria-describedby={describedBy('consent', id('privacy'))}
              style={{ width: 22, height: 22, margin: 0, flex: '0 0 auto', accentColor: 'var(--cx-accent)' }} />
            <span>{t.consent}</span>
          </label>
          {errors.consent && <p id={id('consent-err')} role="alert" style={errStyle}>{t.e.consent}</p>}
          <p id={id('privacy')} style={{ ...hint, marginTop: 8 }}>{t.privacy} <a href={`mailto:${CONTACT_EMAIL}`} style={{ color: 'var(--cx-text)' }}>{CONTACT_EMAIL}</a>.</p>
        </div>

        {Object.keys(errors).length > 0 && <p role="alert" style={errStyle}>{t.fix}</p>}

        <div>
          <button type="submit" disabled={status === 'sending'}
            style={{ minHeight: 44, padding: '10px 18px', font: 'inherit', fontSize: 14, fontWeight: 700, cursor: status === 'sending' ? 'progress' : 'pointer', color: 'var(--cx-on-accent, #fff)', background: 'var(--cx-accent, #c4400d)', border: '1px solid var(--cx-accent, #c4400d)', borderRadius: 0, opacity: status === 'sending' ? 0.75 : 1 }}>
            {status === 'sending' ? t.sending : t.send}
          </button>
        </div>
      </form>

      <p aria-live="polite" style={{ margin: 0 }}>
        {status === 'sending' && <span style={{ display: 'block', marginTop: 8, fontSize: 14, color: 'var(--cx-muted)' }}>{t.sending}</span>}
      </p>

      {status === 'error' && (
        <div role="alert" style={{ marginTop: 14, padding: 12, border: '1px solid var(--lf-err)' }}>
          <strong style={{ display: 'block', fontSize: 14, marginBottom: 4 }}>{t.errTitle}</strong>
          <p style={{ margin: '0 0 10px', fontSize: 14, lineHeight: 1.45 }}>{failKind === 'daily' ? t.errDaily : t.errGeneric}</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" style={{ ...linkBtn, background: WA_GREEN, color: '#fff', borderColor: WA_GREEN }}>{t.viaWa}</a>
            <a href={mailto} style={linkBtn}>{t.viaMail}</a>
          </div>
        </div>
      )}
    </section>
  );
}
