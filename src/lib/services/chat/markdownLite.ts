/**
 * markdownLite.ts — Subconjunto SEGURO de Markdown para el chat (WP6, DESPACHO-17, P1-13).
 *
 * El modelo a veces escribe `**negritas**`, `- listas` o `# títulos` aunque el prompt se lo prohíbe,
 * y el panel los pintaba literalmente. Esto los convierte en una estructura de datos (bloques →
 * líneas → trozos con/sin negrita) que el componente pinta con elementos React normales:
 * NO produce HTML ni usa dangerouslySetInnerHTML, así que el contenido del modelo (o de un
 * atacante vía prompt injection) nunca se interpreta como marcado: `<script>` queda como texto.
 *
 * Soporta: negrita (`**x**`, `__x__`), listas (`- `, `* `, `• `, `1. `), títulos (`#` → negrita),
 * saltos de línea y párrafos. Todo lo demás (cursiva, código, enlaces, tablas) se limpia a texto plano.
 */

export interface Inline { text: string; bold?: boolean }
export type Block =
  | { type: 'p'; lines: Inline[][] }
  | { type: 'ul' | 'ol'; items: Inline[][] };

const BOLD_RE = /\*\*(.+?)\*\*|__(.+?)__/g;

/** Quita marcas que no se renderizan (cursiva, código, enlaces, asteriscos sueltos). */
function plain(s: string): string {
  return s
    .replace(/`+([^`\n]*)`+/g, '$1')
    .replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, '$1')
    .replace(/\*(?!\s)([^*\n]+?)\*/g, '$1')
    .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,;:!?]|$)/g, '$1$2')
    .replace(/\*+/g, '')
    .replace(/`/g, '');
}

/** Una línea → trozos con/sin negrita. */
export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  BOLD_RE.lastIndex = 0;
  const push = (t: string, bold?: boolean) => { const c = plain(t); if (c) out.push(bold ? { text: c, bold: true } : { text: c }); };
  while ((m = BOLD_RE.exec(line))) {
    if (m.index > last) push(line.slice(last, m.index));
    push(m[1] ?? m[2], true);
    last = m.index + m[0].length;
  }
  if (last < line.length) push(line.slice(last));
  return out;
}

const UL = /^\s*(?:[-*•–]|•)\s+(.*)$/;
const OL = /^\s*\d{1,2}[.)]\s+(.*)$/;
const HEAD = /^\s{0,3}#{1,6}\s+(.*)$/;
const FENCE = /^\s*```/;

/** Texto del chat → bloques renderizables. */
export function parseChatText(raw: string): Block[] {
  const blocks: Block[] = [];
  let para: Inline[][] | null = null;
  let list: { type: 'ul' | 'ol'; items: Inline[][] } | null = null;
  const close = () => {
    if (para?.length) blocks.push({ type: 'p', lines: para });
    if (list?.items.length) blocks.push(list);
    para = null; list = null;
  };
  for (const line of String(raw ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    if (FENCE.test(line)) continue;               // se descartan las cercas de código, el contenido queda como texto
    if (!line.trim()) { close(); continue; }
    const h = line.match(HEAD);
    const li = h ? null : (line.match(UL) ?? line.match(OL));
    if (li) {
      const kind: 'ul' | 'ol' = UL.test(line) ? 'ul' : 'ol';
      if (!list || list.type !== kind) { close(); list = { type: kind, items: [] }; }
      const inl = parseInline(li[1]);
      if (inl.length) list.items.push(inl);
      continue;
    }
    if (list) close();
    const inl = h ? parseInline(h[1]).map((x) => ({ ...x, bold: true })) : parseInline(line);
    if (!inl.length) continue;
    (para ??= []).push(inl);
  }
  close();
  return blocks;
}

/** Texto plano sin marcas (para el historial que se reenvía al modelo y para lectores de pantalla). */
export function stripChatMarkdown(raw: string): string {
  return parseChatText(raw).map((b) =>
    b.type === 'p' ? b.lines.map((l) => l.map((x) => x.text).join('')).join('\n')
      : b.items.map((it, i) => `${b.type === 'ol' ? `${i + 1}.` : '•'} ${it.map((x) => x.text).join('')}`).join('\n'),
  ).join('\n\n');
}
