/**
 * Tests de semillas y marcas «demo» del ranking (WP5, DESPACHO-17). Sin red ni datos reales:
 * fetch y localStorage se simulan.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OWNER_DEMO, SEED_SCORES, isDemoEntry, markDemo, withSeeds } from '../leaderboardSeeds';
import { countDemo, fetchTop, submitScore } from '../leaderboard';

afterEach(() => { vi.unstubAllGlobals(); });

describe('semillas', () => {
  it('siguen siendo las tres aprobadas (no se eliminan) y todas son demo', () => {
    expect(SEED_SCORES.map((s) => s.score)).toEqual([340, 270, 210]);
    expect(SEED_SCORES.every((s) => s.demo === true && s.id.startsWith('seed-'))).toBe(true);
  });
  it('withSeeds conserva su firma: lista → lista ordenada por puntaje desc, empate al más antiguo', () => {
    const r = withSeeds([{ id: 'a', name: 'Ana', score: 300, at: '2026-10-01' }]);
    expect(r.map((x) => x.score)).toEqual([340, 300, 270, 210]);
    const tie = withSeeds([{ id: 'z', name: 'Zed', score: 270, at: '2026-12-01' }]);
    expect(tie.filter((x) => x.score === 270).map((x) => x.id)).toEqual(['seed-2', 'z']);
  });
  it('withSeeds descarta semillas viejas guardadas y no duplica', () => {
    const r = withSeeds([{ id: 'seed-1', name: 'Vieja', score: 999 }]);
    expect(r.length).toBe(3);
    expect(r.some((x) => x.score === 999)).toBe(false);
  });
});

describe('isDemoEntry / markDemo', () => {
  it('marca semillas, demo:true explícito y las entradas del autor (Alex · AW)', () => {
    expect(isDemoEntry({ id: 'seed-9', name: 'x' })).toBe(true);
    expect(isDemoEntry({ name: 'x', demo: true })).toBe(true);
    expect(isDemoEntry({ id: 'k1', name: ' Alex ', company: 'AW' })).toBe(true);
    expect(OWNER_DEMO).toEqual({ name: 'alex', company: 'aw' });
  });
  it('no marca a visitantes reales, ni a un «Alex» sin la marca AW', () => {
    expect(isDemoEntry({ id: 'k2', name: 'Ana', company: 'ACME' })).toBe(false);
    expect(isDemoEntry({ id: 'k3', name: 'Alex' })).toBe(false);
    expect(isDemoEntry({ id: 'k4', name: 'Alex', company: 'Otra' })).toBe(false);
  });
  it('puntajes guardados antes (sin campo demo) siguen válidos y sin tocar', () => {
    const old = { id: 'k5', name: 'Ana', score: 80, at: '2026-10-02' };
    expect(markDemo(old)).toBe(old);
    const alex = { id: 'k6', name: 'Alex', company: 'AW', score: 4660 };
    expect(markDemo(alex)).toEqual({ ...alex, demo: true });
    expect(alex).not.toHaveProperty('demo');
  });
  it('withSeeds rotula al autor como demo sin tocar a los visitantes', () => {
    const r = withSeeds([
      { id: 'k6', name: 'Alex', company: 'AW', score: 4660, at: '2026-10-05' },
      { id: 'k7', name: 'Ana', company: 'ACME', score: 80, at: '2026-10-06' },
    ]) as { id: string; demo?: boolean }[];
    expect(r.find((x) => x.id === 'k6')?.demo).toBe(true);
    expect(r.find((x) => x.id === 'k7')?.demo).toBeUndefined();
    expect(r[0].id).toBe('k6');
  });
});

describe('leaderboard (cliente)', () => {
  it('fetchTop global marca como demo lo que un worker antiguo devuelve sin el campo', async () => {
    const scores = [
      { id: 'seed-1', name: 'Vale', company: 'Ocre Studio', score: 340, at: 'a' },
      { id: 'k6', name: 'Alex', company: 'AW', score: 4660, at: 'b' },
      { id: 'k7', name: 'Ana', score: 80, at: 'c' },
    ];
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ scores, total: 3 }) }));
    const st = await fetchTop();
    expect(st.mode).toBe('global');
    expect(st.scores.map((e) => !!e.demo)).toEqual([true, true, false]);
    expect(countDemo(st.scores)).toBe(2);
  });
  it('sin red cae a local: semillas con demo y puntaje propio sin demo', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } });
    vi.stubGlobal('fetch', async () => { throw new Error('offline'); });
    const top = await fetchTop();
    expect(top.mode).toBe('local');
    expect(top.scores.every((e) => isDemoEntry(e))).toBe(true);
    const res = await submitScore({ name: 'Ana', company: 'ACME', score: 100, durationMs: 9000 });
    expect(res.mode).toBe('local');
    const mine = res.scores.find((e) => e.name === 'Ana');
    expect(mine && isDemoEntry(mine)).toBe(false);
    expect(res.rank).toBe(4);
  });
});
