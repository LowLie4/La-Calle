// Nieve de Navidad de la calle en 3D (solo decorado, de diciembre al 6 de enero; lógica del ciclo en nieve.js).
// Un único THREE.Points con un tope fijo de copos según la calidad (150 / 400 / 900) que se reutilizan: al llegar al suelo
// o salirse de la vista reaparecen arriba; cuántos se ven lo marca la intensidad de la nevada. Fuera de temporada, con el ajuste
// apagado o mientras no nieva no se crea ni se dibuja nada; al apagarla o destruir la vista se libera todo (dispose).
// Con el evento de calle «lluvia» no nieva (llueve). Es parte visual: puede usar Math.random.
import * as THREE from 'three';
import { enTemporadaNavidena, crearNevadas } from './nieve.js';

export const COPOS_POR_CALIDAD = { baja: 150, media: 400, alta: 900 };
const MAXIMO = COPOS_POR_CALIDAD.alta;
const CAJA = { ancho: 34, alto: 11, z0: -1, z1: 12 }; // volumen con nieve alrededor del centro de la vista
const VIENTO = 0.35;

const NADA = {
  actualizar() {}, fijarActivo() {}, fijarCalidad() {}, forzar() {}, liberar() {}, intensidad: () => 0,
  info: () => ({ temporada: false, activa: false, fase: 'despejado', intensidad: 0, copos: 0 }),
};

function texturaCopo() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.8)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * escena: la escena de three.js. Opciones: calidad ('baja'|'media'|'alta'), activo (ajuste del jugador),
 * forzado (true: ignora la temporada y nieva fuerte, solo para probar; también se puede forzar después con forzar(true)). Devuelve { actualizar(evento, dt, centroX, noche),
 * fijarActivo(bool), fijarCalidad(c), forzar(true|false|null), info(), liberar() }.
 */
export function crearNieve(escena, { calidad = 'media', activo = true, forzado = false, fecha = new Date() } = {}) {
  if (typeof document === 'undefined') return NADA;
  // Fuera de temporada no se hace nada (ni el reloj de nevadas), salvo que se fuerce con `?nieve` o desde el modo desarrollador.
  const enTemporada = enTemporadaNavidena(fecha);
  let fuerza = Boolean(forzado); // true: nieva aunque no sea temporada (forzar(true)); forzar(false/null) lo quita
  const nevadas = crearNevadas();
  if (forzado) nevadas.forzar(true);
  let hay = Boolean(activo);
  let nivel = 0; // intensidad suavizada (la lluvia y el ajuste la bajan sin saltos)
  let fase = 'despejado';
  let tope = COPOS_POR_CALIDAD[calidad] ?? COPOS_POR_CALIDAD.media;
  let r = null; // { geo, mat, tex, puntos, pos, vel, fas, num }
  let ancho = CAJA.ancho;

  function colocar(i, cx, y) {
    r.pos[i * 3] = cx + (Math.random() - 0.5) * ancho;
    r.pos[i * 3 + 1] = y;
    r.pos[i * 3 + 2] = CAJA.z0 + Math.random() * (CAJA.z1 - CAJA.z0);
    r.vel[i] = 0.5 + Math.random() * 0.7; // m/s: caída lenta
    r.fas[i] = Math.random() * Math.PI * 2;
  }

  function crear(cx) {
    const pos = new Float32Array(MAXIMO * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const tex = texturaCopo();
    const mat = new THREE.PointsMaterial({ map: tex, size: 0.11, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false });
    const puntos = new THREE.Points(geo, mat);
    puntos.frustumCulled = false; // los copos se mueven por todo el volumen
    puntos.renderOrder = 3;
    escena.add(puntos);
    r = { geo, mat, tex, puntos, pos, vel: new Float32Array(MAXIMO), fas: new Float32Array(MAXIMO) };
    for (let i = 0; i < MAXIMO; i++) colocar(i, cx, Math.random() * CAJA.alto);
  }

  function liberar() {
    if (!r) return;
    escena.remove(r.puntos);
    r.geo.dispose();
    r.mat.dispose();
    r.tex.dispose();
    r = null;
  }

  /** lejania: 1 o más si la cámara está más lejos que en una calle de seis locales (factorLejania, disposicion.js). */
  function actualizar(evento, dt, cx, noche = 0, lejania = 1) {
    ancho = CAJA.ancho * lejania;
    if (!enTemporada && !fuerza) { // fuera de temporada: nada que hacer
      if (r || nivel > 0) { nivel = 0; fase = 'despejado'; liberar(); }
      return;
    }
    const ciclo = nevadas.avanzar(dt);
    fase = ciclo.fase;
    const objetivo = hay && evento !== 'lluvia' ? ciclo.intensidad : 0;
    nivel += (objetivo - nivel) * Math.min(1, dt * 1.5);
    if (nivel < 0.01) {
      if (objetivo === 0 && nivel < 0.01) { nivel = 0; liberar(); } // sin nieve: nada en memoria
      return;
    }
    if (!r) crear(cx);
    const n = Math.max(1, Math.round(tope * nivel));
    const t = performance.now() / 1000;
    const { pos, vel, fas } = r;
    for (let i = 0; i < n; i++) {
      const o = i * 3;
      pos[o + 1] -= vel[i] * dt;
      pos[o] += (Math.sin(t * 0.9 + fas[i]) * 0.35 + VIENTO) * dt; // vaivén lateral y deriva del viento
      pos[o + 2] += Math.cos(t * 0.7 + fas[i] * 1.3) * 0.15 * dt;
      if (pos[o + 1] < 0 || Math.abs(pos[o] - cx) > ancho / 2) colocar(i, cx, CAJA.alto * (0.7 + 0.3 * Math.random()));
    }
    r.geo.attributes.position.needsUpdate = true;
    r.geo.setDrawRange(0, n);
    r.mat.color.setScalar(0.62 + 0.38 * (1 - noche)); // de noche, menos brillo para que no deslumbre
    r.mat.opacity = 0.55 + 0.4 * Math.min(1, nivel * 1.5);
    r.puntos.visible = true;
  }

  return {
    actualizar,
    fijarActivo(v) { hay = Boolean(v); if (!hay) { nivel = 0; liberar(); } },
    fijarCalidad(c) { if (COPOS_POR_CALIDAD[c]) tope = COPOS_POR_CALIDAD[c]; },
    forzar(v) { fuerza = v === true; nevadas.forzar(v); },
    info: () => ({ temporada: enTemporada || fuerza, activa: hay, fase, intensidad: Number(nivel.toFixed(2)), copos: r ? Math.round(tope * nivel) : 0 }),
    /** Cuánto nieva ahora (0–1, suavizado): lo que usa el clima del suelo para acumular nieve. */
    intensidad: () => nivel,
    liberar,
  };
}
