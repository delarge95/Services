/**
 * leaderboardSeeds.ts — Top 3 sembrado del minijuego (ciclo 32, decisión del usuario).
 * En vez de letreros que pidan "pon tu empresa", el ranking ya trae tres jugadores con un
 * nombre corto y su estudio/marca: el visitante ve que se puede firmar con la marca y lo
 * imita por sí mismo. Son nombres INVENTADOS (no empresas ni personas reales, para no
 * insinuar respaldos). Puntajes alcanzables para que valga la pena intentarlo.
 * Lo comparten el cliente (modo local) y el worker (modo global): una sola fuente.
 */
/**
 * `demo: true` (WP5, 2026-11-15) marca una entrada de demostración (sembrada o del propio autor) para que la UI
 * la rotule como «demo». Es opcional: los puntajes guardados antes (sin el campo) siguen siendo válidos.
 */
export interface SeedEntry { id: string; name: string; company?: string; score: number; at: string; demo?: true }

export const SEED_SCORES: SeedEntry[] = [
  { id: 'seed-1', name: 'Vale', company: 'Ocre Studio', score: 340, at: '2026-09-28T15:12:00.000Z', demo: true },
  { id: 'seed-2', name: 'Juanpa', company: 'Kilovolt', score: 270, at: '2026-09-29T21:40:00.000Z', demo: true },
  { id: 'seed-3', name: 'Mafe', company: 'Norte & Lima', score: 210, at: '2026-09-30T18:05:00.000Z', demo: true },
];

/**
 * Entradas propias del autor (Alex · AW) que ya viven en el ranking global: se rotulan «demo» porque son
 * partidas de prueba del autor, no de visitantes. Coincidencia por nombre + marca (sin distinguir mayúsculas).
 * SUPUESTO: el formato «Alex · AW» sale del texto de la auditoría (P1-18); no se pudo leer el KV real.
 */
export const OWNER_DEMO = { name: 'alex', company: 'aw' } as const;

type Maybe = { id?: string; name?: string; company?: string; demo?: boolean };
const norm = (s: unknown) => String(s ?? '').trim().toLowerCase();

/** ¿Es una entrada de demostración? (sembrada, con `demo: true` o del propio autor). */
export function isDemoEntry(e: Maybe): boolean {
  if (e.demo === true) return true;
  if (String(e.id ?? '').startsWith('seed-')) return true;
  return norm(e.name) === OWNER_DEMO.name && norm(e.company) === OWNER_DEMO.company;
}

/** Devuelve la entrada con `demo: true` si corresponde; si no, la deja intacta (misma referencia). */
export function markDemo<T extends Maybe>(e: T): T {
  return isDemoEntry(e) && e.demo !== true ? { ...e, demo: true } : e;
}

/** Mezcla el ranking real con el sembrado (desc por puntaje; en empate, el más antiguo primero). */
export function withSeeds<T extends { id?: string; score: number; at?: string }>(list: T[]): (T | SeedEntry)[] {
  return [...list.filter((x) => !String(x.id ?? '').startsWith('seed-')).map((x) => markDemo(x as T & Maybe)), ...SEED_SCORES]
    .sort((a, b) => b.score - a.score || String(a.at ?? '').localeCompare(String(b.at ?? '')));
}
