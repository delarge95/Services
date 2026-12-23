import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { ABOUT, TWINSIGHT, TWINSIGHT_LINKS, WORKS, validateWork } from '../portfolio';
import { LAUNCH_END_ISO, launchActive } from '../rateCard';
import { ROOT_OPTIONS } from '../decisionTree';
import { BRAND } from '../branding';

const pub = (u: string) => resolve(__dirname, '../../../../public', u.replace(/^\//, ''));

describe('portafolio de la portada', () => {
  it('cada pieza está completa en ES y EN y no se presenta como de cliente', () => {
    expect(WORKS.flatMap(validateWork)).toEqual([]);
    expect(new Set(WORKS.map((w) => w.id)).size).toBe(WORKS.length);
  });
  it('todas las imágenes y clips existen', () => {
    const files = [...WORKS.flatMap((w) => [w.img, ...(w.imgEn ? [w.imgEn] : []), ...(w.detail?.images.map((i) => i.src) ?? [])]), ...TWINSIGHT.views.flatMap((v) => Object.values(TWINSIGHT.clip(v.id)))];
    expect(files.filter((f) => !existsSync(pub(f)))).toEqual([]);
  });
  it('las piezas que abren el cotizador apuntan a una rama que existe', () => {
    const roots = ROOT_OPTIONS.map((o) => o.id);
    for (const w of WORKS) if (w.action.kind === 'quote') expect(roots, w.id).toContain(w.action.rootChoice);
  });
  it('TwinSight: enlaces https canónicos, cifras con fuente y textos en los dos idiomas', () => {
    for (const u of Object.values(TWINSIGHT_LINKS)) expect(u).toMatch(/^https:\/\//);
    expect(TWINSIGHT_LINKS.landing).toBe(BRAND.prototypeUrl);
    for (const f of TWINSIGHT.facts) { expect(f.source).toMatch(/^[LICP]$/); expect(f.label.every((t) => t.trim())).toBe(true); }
    for (const t of [ABOUT.lead, ABOUT.body, ...ABOUT.timeline.map((x) => x.what)]) expect(t.every((s) => s.trim())).toBe(true);
  });
});

describe('precio de lanzamiento: vence solo', () => {
  it('vale todo el último día en Colombia y deja de aplicarse al siguiente', () => {
    expect(launchActive(Date.parse(`${LAUNCH_END_ISO}T23:30:00-05:00`))).toBe(true);
    expect(launchActive(Date.parse(`${LAUNCH_END_ISO}T23:59:59.999-05:00`) + 1)).toBe(false);
  });
});
