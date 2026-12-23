// Partículas del interior del local (0.40.5): vapor, humo, chispas y destellos. Cada sistema es UN solo `THREE.Points` con
// matrices fijas (se reserva una vez, al tope máximo) y se reutilizan las partículas: nada se crea por fotograma. El tope
// activo lo marca la calidad gráfica (graficosLocal.js, presupuestoDe) y puede cambiar sin volver a reservar. Con tope 0 no se
// emite nada y el sistema ni se dibuja.
//
// El tamaño de cada punto es el mismo para todo el sistema (PointsMaterial); se da en unidades del mundo y se convierte a
// píxeles con la cámara ortográfica en cada fotograma (`escalar`), así que crece y se encoge con el zoom. La opacidad de cada
// partícula va en el cuarto canal del color por vértice.
import * as THREE from 'three';

const PUNTO_MAXIMO_PX = 96; // las tarjetas gráficas suelen limitar el punto (muchas móviles a 64 o 128)

let texturaSuave = null;
let usos = 0;
/** Un punto blanco con borde difuso (lo comparten los sistemas; se libera con el último). */
function crearTexturaSuave() {
  if (texturaSuave) { usos += 1; return texturaSuave; }
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  texturaSuave = new THREE.CanvasTexture(c);
  texturaSuave.colorSpace = THREE.SRGBColorSpace;
  usos = 1;
  return texturaSuave;
}
function soltarTexturaSuave() {
  usos -= 1;
  if (usos <= 0 && texturaSuave) { texturaSuave.dispose(); texturaSuave = null; usos = 0; }
}

/**
 * Un sistema de partículas.
 *  maximo: partículas reservadas; diametro: tamaño de cada punto en unidades del mundo; aditivo: se suma a lo de detrás (luces);
 *  gravedad: aceleración en y (negativa cae, positiva sube como el humo); arrastre: frenado por segundo (0..1).
 * emitir({ x, y, z, vx, vy, vz, vida, r, g, b, a }) coloca una partícula (false si no hay sitio o el tope activo está lleno).
 */
export function crearSistema({ maximo, diametro = 0.2, aditivo = false, gravedad = 0, arrastre = 0 }) {
  const posiciones = new Float32Array(maximo * 3);
  const colores = new Float32Array(maximo * 4);
  const vel = new Float32Array(maximo * 3);
  const vida = new Float32Array(maximo); // segundos que le quedan
  const total = new Float32Array(maximo); // duración con la que nació
  const alfa0 = new Float32Array(maximo);
  let vivas = 0;
  let tope = maximo;
  let cursor = 0;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posiciones, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(colores, 4).setUsage(THREE.DynamicDrawUsage));
  geo.setDrawRange(0, maximo);
  const mat = new THREE.PointsMaterial({
    map: crearTexturaSuave(), size: 10, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false,
    blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const puntos = new THREE.Points(geo, mat);
  puntos.frustumCulled = false; // las posiciones cambian cada fotograma: no se recalcula la esfera envolvente
  puntos.renderOrder = aditivo ? 9 : 8;
  puntos.visible = false;

  function emitir(o) {
    if (vivas >= tope) return false;
    for (let n = 0; n < maximo; n++) { // el primer hueco libre a partir del último usado
      const i = (cursor + n) % maximo;
      if (vida[i] > 0) continue;
      cursor = (i + 1) % maximo;
      posiciones[i * 3] = o.x; posiciones[i * 3 + 1] = o.y; posiciones[i * 3 + 2] = o.z;
      vel[i * 3] = o.vx ?? 0; vel[i * 3 + 1] = o.vy ?? 0; vel[i * 3 + 2] = o.vz ?? 0;
      const v = Math.max(0.05, o.vida ?? 1);
      vida[i] = v; total[i] = v;
      alfa0[i] = o.a ?? 1;
      colores[i * 4] = o.r ?? 1; colores[i * 4 + 1] = o.g ?? 1; colores[i * 4 + 2] = o.b ?? 1; colores[i * 4 + 3] = alfa0[i];
      vivas += 1;
      puntos.visible = true;
      return true;
    }
    return false;
  }

  /** Mueve y apaga las partículas. Devuelve cuántas siguen vivas. */
  function actualizar(dt) {
    if (vivas === 0) return 0;
    let quedan = 0;
    const frena = Math.max(0, 1 - arrastre * dt);
    for (let i = 0; i < maximo; i++) {
      if (vida[i] <= 0) continue;
      vida[i] -= dt;
      if (vida[i] <= 0) { colores[i * 4 + 3] = 0; continue; }
      quedan += 1;
      const k = vida[i] / total[i]; // 1 al nacer, 0 al morir
      vel[i * 3 + 1] += gravedad * dt;
      if (arrastre > 0) { vel[i * 3] *= frena; vel[i * 3 + 1] *= frena; vel[i * 3 + 2] *= frena; }
      posiciones[i * 3] += vel[i * 3] * dt;
      posiciones[i * 3 + 1] += vel[i * 3 + 1] * dt;
      posiciones[i * 3 + 2] += vel[i * 3 + 2] * dt;
      colores[i * 4 + 3] = alfa0[i] * Math.min(1, k * 2.2) * Math.min(1, (1 - k) * 8); // aparece rápido y se apaga despacio
    }
    vivas = quedan;
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    if (vivas === 0) puntos.visible = false;
    return vivas;
  }

  /** Píxeles del dibujo por unidad del mundo (de la cámara y del tamaño del lienzo): ajusta el tamaño de los puntos. */
  function escalar(pxPorUnidad) {
    mat.size = Math.max(1, Math.min(PUNTO_MAXIMO_PX, diametro * pxPorUnidad));
  }

  function fijarTope(n) {
    tope = Math.max(0, Math.min(maximo, Math.floor(n) || 0));
    if (tope === 0) vaciar();
  }

  function vaciar() {
    vida.fill(0);
    colores.fill(0);
    vivas = 0;
    puntos.visible = false;
  }

  function dispose() {
    puntos.parent?.remove(puntos);
    geo.dispose();
    mat.dispose();
    soltarTexturaSuave();
  }

  return { objeto: puntos, emitir, actualizar, escalar, fijarTope, vaciar, dispose, vivas: () => vivas, tope: () => tope };
}

/**
 * Los tres sistemas que comparten cocina viva, propinas y celebración: humo (suave y grande, sube), chispas (pequeñas, saltan
 * y caen, se suman a la luz) y destellos (estrellitas grandes y cortas, aditivas). `escena`: donde se cuelgan.
 */
export function crearParticulasLocal(escena, topes) {
  const humo = crearSistema({ maximo: topes.humo, diametro: 0.34, gravedad: 0.35, arrastre: 0.5 });
  const chispas = crearSistema({ maximo: topes.chispas + topes.celebracion, diametro: 0.07, aditivo: true, gravedad: -2.6, arrastre: 0.3 });
  const destellos = crearSistema({ maximo: topes.destellos, diametro: 0.3, aditivo: true, arrastre: 1.2 });
  const sistemas = [humo, chispas, destellos];
  for (const s of sistemas) escena.add(s.objeto);
  return {
    humo, chispas, destellos,
    actualizar(dt, pxPorUnidad) {
      for (const s of sistemas) { s.escalar(pxPorUnidad); s.actualizar(dt); }
    },
    info: () => ({ humo: humo.vivas(), chispas: chispas.vivas(), destellos: destellos.vivas() }),
    vaciar() { for (const s of sistemas) s.vaciar(); },
    dispose() { for (const s of sistemas) s.dispose(); },
  };
}
