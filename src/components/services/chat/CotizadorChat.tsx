import React, { useEffect, useMemo, useRef, useState } from 'react'; // `React` explícito: los tests (vitest) usan el runtime JSX clásico
import { useBackClose } from '../stepNav';
import { MessageCircle } from 'lucide-react';
import { CONTACT_EMAIL } from '../../../lib/services/share';
import { BRAND } from '../../../data/services/branding';
import { parseChatText, stripChatMarkdown } from '../../../lib/services/chat/markdownLite';
import type { Inline } from '../../../lib/services/chat/markdownLite';
import { quickRepliesFor } from '../../../lib/services/chat/chatIntents';
import type { ChatContext } from '../../../lib/services/chat/chatIntents';
import { basicReply } from '../../../lib/services/chat/basicAssistant';
import type { OpenQuoteAction } from '../../../lib/services/chat/deepLink';
import { openInCotizador } from '../../../lib/services/chat/deepLink';
import { isAboutWork } from '../../../lib/services/chat/portfolioTool';
import { CHAT_ENDPOINT, CHAT_TIMEOUT_MS, CHAT_PRIVACY_NOTE } from '../../../data/services/chatConfig';
import type { Currency } from '../../../data/services/types';

/** WP6: negritas/listas/saltos del chat como elementos React (sin HTML crudo: React escapa todo el texto). */
export function ChatText({ text }: { text: string }) {
  const blocks = useMemo(() => parseChatText(text), [text]);
  const inl = (xs: Inline[]) => xs.map((x, i) => (x.bold ? <strong key={i}>{x.text}</strong> : <span key={i}>{x.text}</span>));
  return (
    <>
      {blocks.map((b, i) => b.type === 'p'
        ? <p key={i}>{b.lines.map((l, j) => <span key={j}>{j > 0 && <br />}{inl(l)}</span>)}</p>
        : b.type === 'ul'
          ? <ul key={i}>{b.items.map((it, j) => <li key={j}>{inl(it)}</li>)}</ul>
          : <ol key={i}>{b.items.map((it, j) => <li key={j}>{inl(it)}</li>)}</ol>)}
    </>
  );
}

interface Msg { role: 'user' | 'bot'; text: string; actions?: OpenQuoteAction[]; chips?: string[]; source?: 'ai' | 'rules' }

/** Ciclo 24: además del contexto de sección, el asistente recibe el servicio y los
 *  valores en pantalla para cotizar y desglosar con el motor real. */
export interface CotizadorChatProps extends ChatContext {
  currency?: Currency;
  serviceId?: string;
  vals?: Record<string, number | string | boolean>;
  /** Ciclo 30: idioma del visitante (UI del chat y respuestas). */
  lang?: 'es' | 'en';
}

/**
 * Ciclo 26 — asistente en dos capas:
 *  1. IA (worker `cotizador-chat`: Groq → Gemini) si CHAT_ENDPOINT está configurado.
 *     El worker solo publica respuestas cuyas cifras salen del motor (verificador).
 *  2. Modo básico reforzado (basicAssistant) ante CUALQUIER falla: sin endpoint, timeout,
 *     cuota, red o rechazo del verificador. El chat nunca queda mudo.
 * Cada respuesta puede traer acciones "Abrir en el cotizador" (deepLink).
 */
export function CotizadorChat(props: CotizadorChatProps) {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState(false);
  useEffect(() => { if (open) setPhone(window.innerWidth < 640); }, [open]);
  useBackClose(open && phone, () => setOpen(false));   // en móvil el chat ocupa la pantalla: Atrás lo cierra
  const [input, setInput] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  /** Último servicio del que se habló: permite seguir la conversación (“¿y con 10?”). */
  const lastSvc = useRef<string | undefined>(undefined);
  const lastVals = useRef<Record<string, string | number | boolean>>({});
  /** Tras 2 fallos seguidos de la IA, el resto de la sesión va en modo básico (no hacer esperar). */
  const aiFailures = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  /** Elemento que abrió el chat: al cerrar, el foco vuelve ahí (o al botón flotante). */
  const returnFocus = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  const aiEnabled = !!CHAT_ENDPOINT;
  const en = props.lang === 'en';
  const L = en
    ? { badge: 'QUESTIONS?', open: 'Open estimate assistant', head: 'Assistant · real prices', title: 'Chat your estimate', close: 'Close assistant', dialog: 'Estimate assistant',
        typing: 'Typing', ai: 'AI · verified figures', basic: 'Basic mode', send: 'Send', ph: 'E.g. how much is a 30-second video?', input: 'Message for the assistant',
        privacy: 'AI-powered (Groq and Google Gemini). Do not share sensitive personal data.',
        talk: 'Talk to Alex', email: 'Email Alex', wa: 'WhatsApp', waMsg: 'Hi Alex, I have a question about my estimate', subj: 'Question about my estimate' }
    : { badge: '¿DUDAS?', open: 'Abrir asistente de cotización', head: 'Asistente · precios reales', title: 'Cotiza conversando', close: 'Cerrar asistente', dialog: 'Asistente de cotización',
        typing: 'Escribiendo', ai: 'IA · cifras verificadas', basic: 'Modo básico', send: 'Enviar', ph: 'Ej.: ¿cuánto cuesta un video de 30 segundos?', input: 'Mensaje para el asistente',
        privacy: CHAT_PRIVACY_NOTE,
        talk: 'Hablar con Alex', email: 'Escribir a Alex', wa: 'WhatsApp', waMsg: 'Hola Alex, tengo una consulta sobre mi cotización', subj: 'Consulta sobre mi cotización' };

  const ctx: ChatContext = useMemo(() => ({ ...props, contactEmail: CONTACT_EMAIL }), [props]);

  const openChat = () => { returnFocus.current = (document.activeElement as HTMLElement | null) ?? null; setOpen(true); };

  // foco: al cerrar vuelve a quien abrió el chat (si sigue en el DOM) o al botón flotante
  useEffect(() => {
    if (open) { wasOpen.current = true; return; }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    const t = setTimeout(() => {
      const el = returnFocus.current;
      returnFocus.current = null;
      if (el && el.isConnected && el !== document.body) el.focus(); else fabRef.current?.focus();
    }, 0);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (open && msgs.length === 0) setMsgs([{ role: 'bot', text: greetingFor(ctx.section, ctx.serviceName, en) }]);
    if (open) setTimeout(() => inputRef.current?.focus(), 120);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, open, typing]);

  // ciclo 25: otros componentes pueden abrir el chat (p.ej. "No estoy seguro") con una pregunta inicial
  const pendingPrompt = useRef<string | null>(null);
  useEffect(() => {
    const onOpen = (e: Event) => {
      const prompt = (e as CustomEvent<{ prompt?: string }>).detail?.prompt;
      if (prompt) pendingPrompt.current = prompt;
      if (!panelRef.current) returnFocus.current = (document.activeElement as HTMLElement | null) ?? null;
      setOpen(true);
    };
    window.addEventListener('cx-open-chat', onOpen);
    return () => window.removeEventListener('cx-open-chat', onOpen);
  }, []);
  useEffect(() => {
    if (open && pendingPrompt.current && msgs.length > 0 && !typing) {
      const p = pendingPrompt.current; pendingPrompt.current = null; void send(p);
    }
  }, [open, msgs.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    // diálogo modal: si el foco escapa del panel (clic fuera, lector de pantalla), vuelve dentro
    const onFocusIn = (e: FocusEvent) => {
      const panel = panelRef.current;
      if (panel && e.target instanceof Node && !panel.contains(e.target)) inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocusIn);
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('focusin', onFocusIn); };
  }, [open]);

  /** Trampa de foco: Tab / Shift+Tab ciclan dentro del diálogo. */
  const trapTab = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return;
    const nodes = Array.from(panelRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? []);
    if (!nodes.length) return;
    const first = nodes[0], lastEl = nodes[nodes.length - 1];
    const active = document.activeElement;
    const inside = !!panelRef.current?.contains(active);
    if (e.shiftKey && (active === first || !inside)) { e.preventDefault(); lastEl.focus(); }
    else if (!e.shiftKey && (active === lastEl || !inside)) { e.preventDefault(); first.focus(); }
  };

  /** Modo básico (determinista). Actualiza la memoria del último servicio. */
  const basic = (clean: string): Msg => {
    const r = basicReply(clean, { currency: props.currency ?? 'COP', serviceId: props.serviceId, vals: props.vals, lastServiceId: lastSvc.current, lastVals: lastVals.current, lang: props.lang });
    if (r.serviceId) {
      lastVals.current = r.serviceId === lastSvc.current ? { ...lastVals.current, ...(r.vals ?? {}) } : { ...(r.vals ?? {}) };
      lastSvc.current = r.serviceId;
    }
    return { role: 'bot', text: r.text, actions: r.actions, chips: r.chips, source: 'rules' };
  };

  /** Capa IA: null ante cualquier problema (el llamador cae al modo básico). */
  const askAI = async (history: Msg[]): Promise<Msg | null> => {
    if (!aiEnabled || aiFailures.current >= 2) return null;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), CHAT_TIMEOUT_MS);
    try {
      const res = await fetch(CHAT_ENDPOINT, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal,
        body: JSON.stringify({
          messages: history.slice(-12).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', text: m.role === 'user' ? m.text : stripChatMarkdown(m.text) })),
          context: { currency: props.currency ?? 'COP', serviceId: props.serviceId ?? lastSvc.current, vals: props.vals, lang: props.lang ?? 'es' },
        }),
      });
      const data = (await res.json()) as { reply?: string; actions?: OpenQuoteAction[]; fallback?: boolean };
      if (!res.ok || data.fallback || !data.reply) { aiFailures.current++; return null; }
      aiFailures.current = 0;
      return { role: 'bot', text: data.reply, actions: (data.actions ?? []).slice(0, 3), source: 'ai' };
    } catch {
      aiFailures.current++;
      return null;
    } finally { clearTimeout(timer); }
  };

  const send = async (text: string) => {
    const clean = text.trim().slice(0, 600);
    if (!clean || typing) return;
    const userMsg: Msg = { role: 'user', text: clean };
    const history = [...msgs, userMsg];
    setMsgs(history);
    setInput('');
    setTyping(true);
    const started = performance.now();
    const ai = isAboutWork(clean) ? null : await askAI(history); // «¿Qué es TwinSight?»: dato fijo, al instante
    const rules = basic(clean); // siempre: mantiene la memoria y aporta sugerencias coherentes
    const answer: Msg = ai ? { ...ai, chips: rules.chips, actions: ai.actions?.length ? ai.actions : rules.actions } : isAboutWork(clean) ? { ...rules, source: undefined } : rules;
    // microinteracción: "escribiendo…" mínimo breve (el modo básico es instantáneo)
    const wait = Math.max(0, Math.min(650, 250 + answer.text.length * 2) - (performance.now() - started));
    setTimeout(() => { setMsgs((m) => [...m, answer]); setTyping(false); }, wait);
  };

  const go = (a: OpenQuoteAction) => {
    openInCotizador(a.target);
    if (typeof window !== 'undefined' && (window.innerWidth < 640 || a.target.kind === 'section')) setOpen(false);
  };

  const last = msgs[msgs.length - 1];
  const chips = last?.role === 'bot' && last.chips?.length ? last.chips.slice(0, 4)
    : props.serviceId
      ? (en ? ['Why this price?', "What's included?", 'How can I make it cheaper?'] : ['¿Por qué este precio?', '¿Qué incluye?', '¿Cómo lo hago más barato?'])
      : (en ? ['What services do you offer?', '30-second product video', 'How much is a chatbot?', 'What is TwinSight?'] : ['¿Qué servicios hay?', 'Video de producto de 30 segundos', '¿Cuánto cuesta un chatbot?', '¿Qué es TwinSight?']);

  return (
    <>
      <style>{`
        .cx-chat-fab { position: fixed; right: 18px; bottom: 96px; z-index: 60; width: 54px; height: 54px; border-radius: 16px; border: 1px solid var(--cx-accent-border); cursor: pointer;
          background: var(--cx-accent); color: var(--cx-on-accent); box-shadow: var(--cx-shadow-hover); display: grid; place-items: center;
          transition: transform .3s var(--cx-ease, ease), box-shadow .3s; }
        .cx-chat-fab:hover { transform: translateY(-3px) rotate(-4deg); }
        .cx-chat-fab .cx-chat-badge { position: absolute; top: -8px; right: -6px; font: 500 10px var(--cx-mono, monospace); letter-spacing: .08em;
          padding: 3px 7px; border-radius: 6px; background: var(--cx-signal, #67d4ff); color: var(--cx-bg); white-space: nowrap; }
        .cx-chat-panel { position: fixed; right: 18px; bottom: 96px; z-index: 61; width: min(380px, calc(100vw - 32px)); height: 540px; max-height: calc(100vh - 140px);
          display: flex; flex-direction: column; background: var(--cx-card-solid); color: var(--cx-text); border: 1px solid var(--cx-border-strong);
          border-radius: 16px; overflow: hidden; box-shadow: 0 24px 60px -20px rgba(0,0,0,.5); transform-origin: bottom right; animation: cx-chat-in .32s var(--cx-ease, ease) both; }
        @keyframes cx-chat-in { from { opacity: 0; transform: translateY(12px) scale(.96); } to { opacity: 1; transform: none; } }
        .cx-chat-head { display: flex; justify-content: space-between; align-items: center; padding: 12px 14px; border-bottom: 1px solid var(--cx-border); }
        .cx-chat-head small { display: block; font: 500 10px var(--cx-mono, monospace); letter-spacing: .14em; color: var(--cx-signal, var(--cx-accent)); text-transform: uppercase; }
        .cx-chat-msg { max-width: 88%; padding: 9px 12px; border-radius: 12px; font-size: 13px; line-height: 1.5; white-space: pre-wrap; animation: cx-chat-msg .28s var(--cx-ease, ease) both; }
        @keyframes cx-chat-msg { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
        .cx-chat-msg.rich { white-space: normal; overflow-wrap: anywhere; }
        .cx-chat-msg.rich p { margin: 0; } .cx-chat-msg.rich p + p, .cx-chat-msg.rich ul + p, .cx-chat-msg.rich ol + p, .cx-chat-msg.rich p + ul, .cx-chat-msg.rich p + ol { margin-top: 6px; }
        .cx-chat-msg.rich ul, .cx-chat-msg.rich ol { margin: 4px 0 0; padding-left: 18px; } .cx-chat-msg.rich li { margin: 2px 0; }
        .cx-chat-contact { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; font-size: 11.5px; color: var(--cx-muted); }
        .cx-chat-contact a { color: var(--cx-accent); font-weight: 600; text-decoration: underline; text-underline-offset: 2px; padding: 4px 2px; }
        .cx-chat-msg.user { background: var(--cx-accent); color: var(--cx-on-accent); border-bottom-right-radius: 4px; }
        .cx-chat-msg.bot { background: var(--cx-tile); color: var(--cx-text); border-bottom-left-radius: 4px; }
        .cx-chat-action { font: inherit; font-size: 12.5px; font-weight: 600; text-align: left; cursor: pointer; padding: 8px 12px; border-radius: 10px;
          color: var(--cx-accent); background: var(--cx-card-solid); border: 1px solid var(--cx-accent-border); transition: background .2s, transform .2s; }
        .cx-chat-action:hover { background: var(--cx-accent-soft); transform: translateX(2px); }
        .cx-chat-src { font: 500 9.5px var(--cx-mono, monospace); letter-spacing: .12em; text-transform: uppercase; color: var(--cx-faint); padding-left: 4px; }
        .cx-chat-typing { align-self: flex-start; display: inline-flex; gap: 4px; padding: 10px 12px; border-radius: 12px; background: var(--cx-tile); }
        .cx-chat-typing i { width: 6px; height: 6px; border-radius: 50%; background: var(--cx-muted); animation: cx-dot 1s infinite; }
        .cx-chat-typing i:nth-child(2) { animation-delay: .15s; } .cx-chat-typing i:nth-child(3) { animation-delay: .3s; }
        @keyframes cx-dot { 0%, 100% { opacity: .3; transform: none; } 50% { opacity: 1; transform: translateY(-3px); } }
        .cx-chat-chip { font: inherit; font-size: 11.5px; cursor: pointer; color: var(--cx-accent); border: 1px solid var(--cx-accent-border); background: var(--cx-accent-soft);
          border-radius: 999px; padding: 5px 10px; transition: transform .2s, background .2s; }
        .cx-chat-chip:hover { transform: translateY(-1px); }
        .cx-chat-input { flex: 1; font: inherit; font-size: 13px; padding: 10px 12px; border: 1px solid var(--cx-border-strong); border-radius: 10px; background: var(--cx-tile); color: var(--cx-text); }
        .cx-chat-send { font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; background: var(--cx-accent); color: var(--cx-on-accent); border: none; border-radius: 10px; padding: 10px 14px; }
        .cx-chat-send:disabled { opacity: .5; cursor: default; }
        @media (max-width: 640px) {
          /* WP6 (P1-9): a 375 px el botón no tapa los botones del hero ni la fila del descuento: más pequeño, pegado a la esquina inferior, respeta el área segura y sin la etiqueta que se extendía hacia el contenido */
          .cx-chat-fab { width: 46px; height: 46px; border-radius: 14px; right: max(10px, env(safe-area-inset-right)); bottom: max(10px, env(safe-area-inset-bottom)); }
          .cx-chat-fab .cx-chat-badge { display: none; }
          .cx-chat-panel { right: 12px; left: 12px; width: auto; bottom: max(12px, env(safe-area-inset-bottom)); height: min(580px, calc(100dvh - 24px)); max-height: none; }
        }
        @media (prefers-reduced-motion: reduce) { .cx-chat-panel, .cx-chat-msg, .cx-chat-typing i { animation: none; } }
        /* 2026-11-16 (pulido): foco visible, objetivos táctiles ≥ 44 px, 16 px en el campo (iOS no hace zoom), alto contraste y sin transiciones con movimiento reducido */
        .cx-chat-fab:focus-visible, .cx-chat-panel :is(button, a, input):focus-visible { outline: 2px solid var(--cx-accent); outline-offset: 2px; }
        .cx-chat-fab:focus-visible { outline-color: var(--cx-text); }
        .cx-chat-close { border: none; background: none; cursor: pointer; font-size: 20px; color: var(--cx-muted); line-height: 1; min-width: 44px; min-height: 44px; margin: -8px -10px -8px 0; border-radius: 10px; }
        .cx-chat-close:hover { color: var(--cx-text); background: var(--cx-tile); }
        .cx-chat-send { min-height: 44px; } .cx-chat-input { min-height: 44px; box-sizing: border-box; min-width: 0; }
        .cx-chat-action { min-height: 40px; }
        @media (pointer: coarse) {
          .cx-chat-chip { min-height: 44px; padding: 8px 14px; font-size: 12.5px; }
          .cx-chat-action { min-height: 44px; }
          .cx-chat-input { font-size: 16px; }
          .cx-chat-contact a { display: inline-flex; align-items: center; min-height: 44px; padding: 0 6px; }
        }
        @media (max-width: 640px) { .cx-chat-fab { width: 48px; height: 48px; } }
        @media (prefers-reduced-motion: reduce) { .cx-chat-fab, .cx-chat-action, .cx-chat-chip { transition: none; } .cx-chat-fab:hover, .cx-chat-action:hover, .cx-chat-chip:hover { transform: none; } }
        @media (prefers-contrast: more) { .cx-chat-panel { border-width: 2px; } .cx-chat-msg.bot { outline: 1px solid var(--cx-border-strong); } .cx-chat-src, .cx-chat-privacy { color: var(--cx-text) !important; } }
        @media (forced-colors: active) { .cx-chat-fab, .cx-chat-send { border: 1px solid ButtonText; } }
      `}</style>
      {!open && (
        <button ref={fabRef} className="cx-chat-fab" data-noprint onClick={openChat} aria-label={L.open} aria-haspopup="dialog">
          <MessageCircle size={22} aria-hidden="true" />
          <span className="cx-chat-badge">{L.badge}</span>
        </button>
      )}
      {open && (
        <div ref={panelRef} className="cx-chat-panel" role="dialog" aria-modal="true" aria-label={L.dialog} data-noprint onKeyDown={trapTab}>
          <div className="cx-chat-head">
            <div>
              <small>{L.head}{aiEnabled ? (en ? ' · AI' : ' · IA') : ''}</small>
              <strong style={{ fontSize: 14 }}>{props.serviceName ?? L.title}</strong>
            </div>
            <button type="button" className="cx-chat-close" onClick={() => setOpen(false)} aria-label={L.close}><span aria-hidden="true">×</span></button>
          </div>

          <div ref={listRef} aria-live="polite" style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {msgs.map((m, i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: m.role === 'user' ? 'flex-end' : 'flex-start' }}>
                <div className={`cx-chat-msg ${m.role}${m.role === 'bot' ? ' rich' : ''}`}>{m.role === 'bot' ? <ChatText text={m.text} /> : m.text}</div>
                {m.actions && m.actions.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: '88%' }}>
                    {m.actions.map((a, k) => <button key={k} type="button" className="cx-chat-action" onClick={() => go(a)}>{a.label} →</button>)}
                  </div>
                )}
                {m.role === 'bot' && m.actions && m.actions.length > 0 && (
                  <div className="cx-chat-contact">
                    <span>{L.talk}:</span>
                    <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(L.subj)}`}>{L.email}</a>
                    <a href={`https://wa.me/${BRAND.whatsappNumber}?text=${encodeURIComponent(L.waMsg)}`} target="_blank" rel="noopener noreferrer">{L.wa}</a>
                  </div>
                )}
                {m.role === 'bot' && m.source && <span className="cx-chat-src">{m.source === 'ai' ? L.ai : L.basic}</span>}
              </div>
            ))}
            {typing && <div className="cx-chat-typing" role="status" aria-label={L.typing}><i /><i /><i /></div>}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', padding: '8px 12px 0' }}>
            {chips.map((c) => <button key={c} type="button" className="cx-chat-chip" disabled={typing} onClick={() => void send(c)}>{c}</button>)}
          </div>

          {aiEnabled && <div className="cx-chat-privacy" style={{ padding: '6px 12px 0', fontSize: 11, lineHeight: 1.35, color: 'var(--cx-faint)' }}>{L.privacy}</div>}
          <form onSubmit={(e) => { e.preventDefault(); void send(input); }} style={{ display: 'flex', gap: 8, padding: 12 }}>
            <input ref={inputRef} className="cx-chat-input" value={input} onChange={(e) => setInput(e.target.value)} maxLength={600}
              placeholder={L.ph} aria-label={L.input} />
            <button type="submit" className="cx-chat-send" disabled={typing || !input.trim()}>{L.send}</button>
          </form>
        </div>
      )}
    </>
  );
}

function greetingFor(section: ChatContext['section'], serviceName?: string, en = false): string {
  if (en) {
    if (section === 'inicio') return 'Hi! Tell me what you want to achieve or ask a price with your quantities — e.g. “30-second product video” — and I will answer with the real figure from the estimator and a link to fine-tune it.';
    if (section === 'variables') return `You are configuring ${serviceName ?? 'a service'}. I can break down the price, tell you how to lower it, what is included, or estimate other quantities.`;
    return 'Questions about your estimate? Ask me about the breakdown, timelines, process or files.';
  }
  if (section === 'inicio') {
    return '¡Hola! Cuéntame qué quieres lograr o pregúntame un precio con tus cantidades —por ejemplo “video de producto de 30 segundos”— y te respondo con la cifra real del cotizador y un enlace para ajustarlo.';
  }
  if (section === 'variables') {
    return `Estás configurando ${serviceName ?? 'un servicio'}. Puedo desglosarte el precio, decirte cómo bajarlo, qué incluye o cotizar otras cantidades.`;
  }
  return '¿Dudas sobre tu presupuesto? Pregúntame por el desglose, los plazos, el proceso o los archivos.';
}
