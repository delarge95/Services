/**
 * modelStage.ts — Escena de los modelos del portafolio (audífonos, bomba…), sin React (2026-12-23).
 * La usan la ficha (ModelViewer.tsx) y scripts/modelo-3d.mjs para hacer la portada: la misma luz en los dos sitios.
 *
 * Funciona con lo que entregue Tripo o Meshy: si el GLB trae piezas separadas se puede abrir y aislar cada una; si es
 * una sola malla, quedan el color y las vistas (real, arcilla, malla). Dibuja solo cuando algo cambia.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type StageView = 'real' | 'arcilla' | 'malla';
export interface StageOptions {
  url: string;
  /** Ángulo inicial en grados: [giro, altura]. */
  angle?: [number, number];
  onProgress?: (p: number) => void;
  /** Sin giro de presentación ni inercia (prefers-reduced-motion o captura). */
  still?: boolean;
}
export interface Stage {
  parts: number;
  /** Color del cuerpo; null = original. Conserva la textura: escala su luminosidad hasta el tono pedido. */
  setColor(hex: string | null): void;
  setView(v: StageView): void;
  /** 0 = montado, 1 = separado. */
  setExplode(k: number): void;
  /** Aísla una pieza (las demás quedan translúcidas); null = todas. */
  focusPart(i: number | null): void;
  rotate(dx: number, dy: number): void;
  zoom(f: number): void;
  reset(): void;
  dispose(): void;
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** Color medio de la textura base (lineal), para que un gris claro y uno oscuro acaben en el mismo tono pedido. */
function average(mat: THREE.MeshStandardMaterial): THREE.Color {
  const out = mat.color.clone(); const img = mat.map?.image as CanvasImageSource | undefined; if (!img) return out;
  try {
    const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, 16, 16); const d = g.getImageData(0, 0, 16, 16).data; const s = new THREE.Color(0, 0, 0); let n = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; s.add(new THREE.Color().setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace)); n++; }
    return n ? out.multiply(s.multiplyScalar(1 / n)) : out;
  } catch { return out; }
}

export async function mountStage(host: HTMLElement, o: StageOptions): Promise<Stage> {
  const res = await fetch(o.url); if (!res.ok) throw new Error(`GLB ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0; const chunks: Uint8Array[] = []; let got = 0;
  if (res.body) { const rd = res.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; if (total) o.onProgress?.(Math.min(0.95, got / total)); } }
  const buf = res.body ? await new Blob(chunks as BlobPart[]).arrayBuffer() : await res.arrayBuffer();
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const root = (await loader.parseAsync(buf, '')).scene;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!o.still });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  const cv = renderer.domElement; cv.style.cssText = 'display:block;width:100%;height:100%'; host.append(cv);
  const scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 60);
  const pmrem = new THREE.PMREMGenerator(renderer); const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04).texture; scene.environment = env; pmrem.dispose(); room.dispose();
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(3, 5, 4);
  const rim = new THREE.DirectionalLight(0xffb48a, 1.4); rim.position.set(-4, 2.5, -4); scene.add(key, rim);

  // normaliza: el lado mayor mide 2 y el centro queda en el origen
  const box = new THREE.Box3().setFromObject(root); const size = box.getSize(new THREE.Vector3());
  root.scale.multiplyScalar(2 / Math.max(size.x, size.y, size.z, 1e-6)); root.updateMatrixWorld(true);
  box.setFromObject(root); root.position.sub(box.getCenter(new THREE.Vector3())); root.updateMatrixWorld(true);
  const pivot = new THREE.Group(); pivot.add(root); scene.add(pivot); box.setFromObject(root); box.getSize(size);
  const radius = size.length() / 2;

  interface Part { mesh: THREE.Mesh; real: THREE.MeshStandardMaterial; base: THREE.Color; avg: THREE.Color; clay: THREE.MeshStandardMaterial; home: THREE.Vector3; dir: THREE.Vector3 }
  const parts: Part[] = []; const axis = size.x >= size.y && size.x >= size.z ? 'x' : size.y >= size.z ? 'y' : 'z';
  root.traverse((x) => {
    const mesh = x as THREE.Mesh; if (!mesh.isMesh) return;
    const real = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).clone() as THREE.MeshStandardMaterial;
    const clay = new THREE.MeshStandardMaterial({ color: 0xb9b4ab, roughness: 0.78, metalness: 0, side: real.side });
    const c = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
    // se separa sobre todo a lo largo del eje mayor (el del árbol, en una máquina) y algo hacia fuera
    const w = c.clone().multiplyScalar(0.55); w[axis] = c[axis] * 1.5;
    const inv = new THREE.Matrix3().setFromMatrix4(mesh.parent!.matrixWorld).invert();
    parts.push({ mesh, real, base: real.color.clone(), avg: average(real), clay, home: mesh.position.clone(), dir: w.applyMatrix3(inv) });
    mesh.material = real; mesh.frustumCulled = false;
  });
  // el cuerpo toma el color; lo casi negro (almohadillas, goma) conserva el suyo cuando hay piezas claras
  const light = parts.filter((p) => lum(p.avg) > 0.045); const body = light.length ? light : parts;

  const [a0, h0] = (o.angle ?? [35, 16]).map((d) => THREE.MathUtils.degToRad(d));
  let yaw = a0, pitch = h0, dist = 1, ex = 0; let tYaw = yaw, tPitch = pitch, tDist = 1, tEx = 0;
  let view: StageView = 'real'; let focus: number | null = null; let raf = 0; let dead = false; let touched = !!o.still; let onScreen = true;

  const paint = () => parts.forEach((p, i) => {
    const off = focus !== null && focus !== i; const m = view === 'arcilla' ? p.clay : p.real;
    p.real.wireframe = view === 'malla'; p.mesh.material = m;
    if (m.transparent !== off) { m.transparent = off; m.needsUpdate = true; } m.opacity = off ? 0.1 : 1; m.depthWrite = !off;
  });
  const wake = () => { if (!raf && !dead && onScreen) raf = requestAnimationFrame(frame); };
  function frame() {
    raf = 0; if (dead) return;
    if (!touched) tYaw += 0.0035;
    const k = o.still ? 1 : 0.14; yaw += (tYaw - yaw) * k; pitch += (tPitch - pitch) * k; dist += (tDist - dist) * k; ex += (tEx - ex) * k;
    for (const p of parts) p.mesh.position.copy(p.home).addScaledVector(p.dir, ex);
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); const fit = radius * (1 + ex * 0.75) / (half * Math.min(1, camera.aspect)) * 0.9 * dist;
    camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(fit); camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    if (!touched || Math.abs(tYaw - yaw) + Math.abs(tPitch - pitch) + Math.abs(tDist - dist) + Math.abs(tEx - ex) > 1e-3) wake();
  }
  const fitSize = () => { const w = host.clientWidth || 1, h = host.clientHeight || 1; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); wake(); };
  const ro = new ResizeObserver(fitSize); ro.observe(host);
  const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; wake(); }); io.observe(host);

  // arrastre con ratón o dedo; en móvil el gesto vertical sigue desplazando la ficha
  cv.style.touchAction = 'pan-y'; cv.style.cursor = 'grab'; let last: { x: number; y: number } | null = null;
  const down = (e: PointerEvent) => { last = { x: e.clientX, y: e.clientY }; touched = true; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; };
  const move = (e: PointerEvent) => { if (!last) return; api.rotate((e.clientX - last.x) * 0.009, (e.clientY - last.y) * 0.007); last = { x: e.clientX, y: e.clientY }; };
  const up = () => { last = null; cv.style.cursor = 'grab'; };
  cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  const api: Stage = {
    parts: parts.length,
    setColor(hex) {
      for (const p of body) {
        if (!hex) { p.real.color.copy(p.base); continue; }
        const t = new THREE.Color(hex); const l = Math.max(lum(p.avg), 0.02) / Math.max(lum(p.base), 0.02);
        p.real.color.copy(t).multiplyScalar(clamp(1 / l, 0.5, 6));
      }
      wake();
    },
    setView(v) { view = v; paint(); wake(); },
    setExplode(k) { tEx = clamp(k, 0, 1); touched = true; wake(); },
    focusPart(i) { focus = i; touched = true; paint(); wake(); },
    rotate(dx, dy) { touched = true; tYaw -= dx; tPitch = clamp(tPitch + dy, -0.6, 1.35); wake(); },
    zoom(f) { touched = true; tDist = clamp(tDist * f, 0.55, 1.6); wake(); },
    reset() { tYaw = a0; tPitch = h0; tDist = 1; tEx = 0; focus = null; view = 'real'; paint(); wake(); },
    dispose() {
      dead = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); cv.remove();
      for (const p of parts) { p.mesh.geometry.dispose(); p.clay.dispose(); for (const t of Object.values(p.real)) if (t instanceof THREE.Texture) t.dispose(); p.real.dispose(); }
      env.dispose(); renderer.dispose();
    },
  };
  fitSize(); o.onProgress?.(1);
  return api;
}
