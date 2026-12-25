import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { CONTACT_EMAIL } from '../../lib/services/share';
import { BRAND } from '../../data/services/branding';
import { EN } from '../../data/services/i18n';
import type { Lang } from '../../data/services/i18n';
import { formalText, printFormal } from '../../lib/services/formalQuote';
import type { FormalQuote } from '../../lib/services/formalQuote';

/** Verde WhatsApp oscurecido: blanco sobre #0f7a40 = 5,41:1 (AA; el #128c4b anterior daba 4,30:1). */
export const WA_GREEN = '#0f7a40';

/**
 * S1+S5: CTA post-presupuesto sin dead-end.
 * WhatsApp/email con resumen prellenado · copiar enlace compartible · imprimir/PDF.
 * 2026-12-24: UN botón principal (WhatsApp); «Recibir por correo» despliega el correo y el formulario (`mailPanel`);
 * copiar y PDF quedan como enlaces discretos.
 * `quoteId` (opcional; por defecto el id de `formal`) viaja en el asunto y al final del mensaje.
 */
export function QuoteCta({ summary, url, lang = 'es', formal = null, quoteId, mailPanel = null }: { summary: string; url: string; lang?: Lang; formal?: FormalQuote | null; quoteId?: string; mailPanel?: ReactNode }) {
  const [feedback, setFeedback] = useState('');
  const [mailOpen, setMailOpen] = useState(false);
  const mailId = useId();
  const en = lang === 'en';

  const copy = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback(msg);
    } catch {
      setFeedback(en ? EN.cta.copyFail : 'No se pudo copiar automáticamente; selecciona el texto manualmente.');
    }
    setTimeout(() => setFeedback(''), 3500);
  };

  // quoteId (o el id de la cotización formal): todo lo que se envía lleva la referencia para que Alex reconozca la cotización exacta
  const qid = quoteId || formal?.id || '';
  const withRef = (text: string) => (qid && !text.includes(qid) ? `${text}\n\nRef. ${qid}` : text);
  const subject = encodeURIComponent((en ? EN.cta.subject : 'Cotización de proyecto 3D') + (qid ? ` · ${qid}` : ''));
  // ciclo 41: WhatsApp y correo llevan la cotización FORMAL (mismo contenido que el PDF)
  const mailSubject = formal ? encodeURIComponent(`${en ? 'Quote' : 'Cotización'} ${formal.id} — ${formal.main.name}`) : subject;
  const mailto = `mailto:${CONTACT_EMAIL}?subject=${mailSubject}&body=${encodeURIComponent(withRef(formal ? formalText(formal, 'email') : summary))}`;
  const whatsapp = `https://wa.me/${BRAND.whatsappNumber}?text=${encodeURIComponent(withRef(formal ? formalText(formal, 'whatsapp') : summary))}`;

  return (
    <div className="cx-cta">
      <a href={whatsapp} target="_blank" rel="noreferrer" className="cx-cta-main" style={{ background: WA_GREEN, color: '#fff' }}>
        {en ? EN.cta.whatsapp : 'Enviar por WhatsApp'}
      </a>
      <p className="cx-cta-note">
        {en ? EN.cta.promise : 'Respuesta en menos de 24 h · Sin compromiso · Tus referencias/archivos los envías después si quieres.'}
      </p>
      <button type="button" className="cx-cta-second" aria-expanded={mailOpen} aria-controls={mailId} onClick={() => setMailOpen((o) => !o)}>
        {en ? 'Get it by email' : 'Recibir por correo'}
      </button>
      {/* siempre montado (hidden): lo escrito en el formulario no se pierde al plegar */}
      <div id={mailId} className="cx-cta-mail" hidden={!mailOpen}>
        <a href={mailto} className="cx-cta-link">{en ? EN.cta.email : 'Enviar por email'}</a>
        {mailPanel}
      </div>
      <div className="cx-cta-links">
        <button type="button" className="cx-cta-link" onClick={() => copy(url, en ? EN.cta.copyOk : '✓ Enlace copiado: puedes pegarlo para compartir esta cotización exacta.')}>
          {en ? EN.cta.copy : 'Copiar enlace'}
        </button>
        <button type="button" className="cx-cta-link" onClick={() => (formal ? printFormal(formal) : window.print())}>
          {en ? 'PDF quote' : 'Cotización en PDF'}
        </button>
      </div>
      <p role="status" aria-live="polite" style={{ margin: feedback ? '8px 0 0' : 0, fontSize: 14, textAlign: 'center', color: 'var(--cx-signal)' }}>{feedback}</p>
    </div>
  );
}
