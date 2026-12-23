import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { ABOUT, TWINSIGHT, TWINSIGHT_LINKS, WORKS, validateWork } from '../portfolio';
import { LAUNCH_END_ISO, launchActive } from '../rateCard';
import { ROOT_OPTIONS } from '../decisionTree';
import { BRAND } from '../branding';
import { isAboutWork } from '../../../lib/services/chat/portfolioTool';
import { basicReply } from '../../../lib/services/chat/basicAssistant';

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

describe('chat: preguntas directas por el trabajo se contestan en la web', () => {
  it('TwinSight y autor no gastan IA y traen el dato fijo con su enlace', () => {
    for (const [q, lang] of [['¿Qué es TwinSight?', 'es'], ['What is TwinSight?', 'en'], ['¿Quién es Alex?', 'es']] as const) {
      expect(isAboutWork(q), q).toBe(true);
      const r = basicReply(q, { section: 'inicio', currency: 'COP', lang } as never);
      expect(r.actions?.[0].target, q).toEqual({ kind: 'link', href: TWINSIGHT_LINKS.landing });
    }
  });
  it('un encargo que menciona TwinSight o una tesis sigue yendo a la IA', () => {
    for (const q of ['Quiero algo como TwinSight para mi producto', 'Un modelo 3D para mi tesis', '¿Cuánto cuesta un TwinSight?', 'video de producto de 30 segundos']) expect(isAboutWork(q), q).toBe(false);
  });
});
