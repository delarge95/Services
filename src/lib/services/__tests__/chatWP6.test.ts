import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { parseChatText, stripChatMarkdown } from '../chat/markdownLite';
import { listServices, serviceDetails, quoteTool, explainTool, validateVals, nameIn } from '../chat/tools';
import { basicReply } from '../chat/basicAssistant';
import { answerWithQuote } from '../chat/quoteAssistant';
import { SERVICES } from '../../../data/services/catalogCore';
import { ChatText } from '../../../components/services/chat/CotizadorChat';

// WP6 (DESPACHO-17): inglés limpio, sin markdown crudo, sin afirmar posición de precio.
const POSICION = /\b(piso|floor|techo|ceiling)\b.*(rango|mercado|market|range)|(rango|mercado|market|range).*\b(piso|floor|techo|ceiling)\b/i;

describe('WP6 — markdown seguro del chat', () => {
  it('negritas y listas pasan a estructura; no quedan asteriscos', () => {
    const b = parseChatText('**Imágenes y modelos 3D** – Renders\n\n- uno\n* dos **clave**\n1. tres');
    expect(b[0]).toEqual({ type: 'p', lines: [[{ text: 'Imágenes y modelos 3D', bold: true }, { text: ' – Renders' }]] });
    expect(b[1]).toMatchObject({ type: 'ul' });
    expect((b[1] as { items: unknown[] }).items).toHaveLength(2);
    expect(b[2]).toMatchObject({ type: 'ol' });
    expect(stripChatMarkdown('**a** y *b* y `c` y [d](http://x)')).toBe('a y b y c y d');
  });
  it('títulos y cercas de código se limpian; los asteriscos sueltos desaparecen', () => {
    expect(stripChatMarkdown('## Resumen\n```\ncódigo\n```\nfin **sin cerrar')).toBe('Resumen\ncódigo\nfin sin cerrar');
  });
  it('el HTML del modelo NO se interpreta: se escapa como texto (sin innerHTML)', () => {
    const html = renderToStaticMarkup(createElement(ChatText, { text: '**ok** <img src=x onerror=alert(1)> <script>alert(1)</script>' }));
    expect(html).toContain('<strong>ok</strong>');
    expect(html).not.toMatch(/<img|<script/i);
    expect(html).toContain('&lt;script&gt;');
  });
  it('la lista se pinta como ul/li', () => {
    const html = renderToStaticMarkup(createElement(ChatText, { text: 'Incluye:\n• A\n• B' }));
    expect(html).toMatch(/<ul><li><span>A<\/span><\/li><li><span>B<\/span><\/li><\/ul>/);
  });
});

describe('WP6 — herramientas en inglés', () => {
  it('todos los servicios tienen nombre y descripción en inglés distintos del español', () => {
    const es = listServices('es'), en = listServices('en');
    expect(en).toHaveLength(SERVICES.length);
    en.forEach((e, i) => { expect(e.nombre).not.toBe(es[i].nombre); expect(e.descripcion).not.toBe(es[i].descripcion); });
  });
  it('detalles/cotizar/explicar devuelven nombres, preguntas y roles en inglés', () => {
    expect(nameIn('RND-01', 'en')).toBe('Product renders');
    const d = serviceDetails('RND-02', 'en') as { nombre: string; variables: { pregunta: string }[]; idioma: string };
    expect(d.nombre).toBe('3D product animation');
    expect(d.variables[0].pregunta).toBe('How many seconds should the video last?');
    expect(d.idioma).toBe('en');
    const q = quoteTool('RND-02', { duracion: 30 }, 'USD', 'en');
    expect(q.nombre).toBe('3D product animation');
    expect(q.contrato).toMatch(/International contract/);
    const e = explainTool('AI-01', { canales: 4 }, 'USD', 'en') as { tareas: { tarea: string }[]; tarifas: string; queLoEncarece: { variable: string }[] };
    expect(e.tareas.map((t) => t.tarea)).toContain('Applied AI');
    expect(e.queLoEncarece[0].variable).toMatch(/channels/);
    expect(JSON.stringify(e)).not.toMatch(/IA aplicada|Dev Web 3D/);
  });
  it('el español conserva su forma y ya no califica la posición de la tarifa', () => {
    const e = explainTool('AI-01', { canales: 4 }, 'COP') as { tarifas: string };
    expect(e.tarifas).toBe('Tarifas de contrato nacional (COP)');
    expect(e.tarifas).not.toMatch(POSICION);
    expect(quoteTool('RND-02', { duracion: 30 }, 'COP').nombre).toBe(nameIn('RND-02', 'es'));
  });
  it('las opciones en inglés que devuelve el modelo se traducen al valor interno', () => {
    let probadas = 0;
    for (const s of SERVICES) {
      const det = serviceDetails(s.id, 'en') as { variables: { id: string; tipo: string; opciones: string[] | null }[] };
      for (const v of det.variables.filter((x) => x.opciones?.length)) {
        for (const o of v.opciones!) {
          const r = validateVals(s.id, { [v.id]: o });
          expect(r.errors, `${s.id}.${v.id}="${o}"`).toEqual([]);
          probadas++;
        }
      }
    }
    expect(probadas).toBeGreaterThan(5);
  });
});

describe('WP6 — sin afirmar posición de precio (P1-5)', () => {
  const ctx = { currency: 'USD' as const };
  it('modo básico (ES y EN) y quoteAssistant: «por qué este precio» no menciona piso/techo del mercado', () => {
    for (const lang of ['es', 'en'] as const) {
      const r = basicReply(lang === 'en' ? 'why this price for the chatbot?' : '¿por qué este precio del chatbot?', { ...ctx, lang });
      expect(r.text).toMatch(/h ×/);
      expect(r.text).not.toMatch(POSICION);
    }
    const w = answerWithQuote('¿por qué el precio de un chatbot?', { currency: 'COP' }) ?? '';
    expect(w.length).toBeGreaterThan(20);
    expect(w).not.toMatch(POSICION);
  });
});
