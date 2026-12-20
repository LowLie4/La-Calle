// Utilidades comunes de los minijuegos de ayuda. Es solo interfaz: puede usar el DOM y Math.random.
//
// Contrato de cada minijuego (js/ui/minijuegos/<id>.js, lista en index.js):
//   export default {
//     id,            // el mismo id que en js/sim/minijuegos.js (viaja en la acción cobrarMinijuego)
//     nombre, icono, // para la bolita y el aviso
//     titulo,        // título del diálogo
//     aviso,         // texto del aviso del HUD («El friegaplatos necesita ayuda»)
//     ayudaste,      // texto del registro («Ayudaste al friegaplatos»)
//     instrucciones, // una o dos frases (la versión con dedo se elige con `instruccionesTactil`, si la hay)
//     ancla,         // sobre quién flota la bolita en 3D: 'fregadero' | 'cocinero' | 'camarero' | 'cliente' | 'suelo' | 'fogon'
//     iniciar(contenedor, { terminar, tactil }) → { destruir() }
//   }
// `terminar('perfecto' | 'bien' | 'fallo')` se llama una sola vez, al acabar. `destruir()` debe parar bucles y
// quitar los oyentes que el juego haya puesto en document o window (el contenedor lo vacía el controlador).

export const azar = (a, b) => a + Math.random() * (b - a);
export const entero = (a, b) => Math.floor(azar(a, b + 1));
export const limitar = (v, min, max) => Math.min(max, Math.max(min, v));

/** Crea un elemento con clase y texto opcionales. */
export function el(etiqueta, clase = '', texto = '') {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
}

/** Bucle de animación: llama a paso(dt en segundos) en cada fotograma. Devuelve la función que lo para. */
export function bucle(paso) {
  let id = 0;
  let ultimo = 0;
  let vivo = true;
  const marco = (ms) => {
    if (!vivo) return;
    const dt = ultimo ? Math.min(0.05, (ms - ultimo) / 1000) : 0;
    ultimo = ms;
    paso(dt);
    if (vivo) id = requestAnimationFrame(marco);
  };
  id = requestAnimationFrame(marco);
  return () => { vivo = false; cancelAnimationFrame(id); };
}

/** Barra de tiempo (o de progreso): { el, fijar(fracción 0..1) }. */
export function crearBarra(clase = '') {
  const caja = el('div', `mj-barra ${clase}`.trim());
  const relleno = el('div', 'mj-barra-relleno');
  caja.append(relleno);
  return { el: caja, fijar: (f) => { relleno.style.width = `${Math.round(limitar(f, 0, 1) * 100)}%`; } };
}

const TECLAS_DE_JUEGO = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Enter', 'Backspace']);
const normalizar = (k) => (k.length === 1 ? k.toLowerCase() : k);

/**
 * Teclado del minijuego. `alPulsar(tecla, ev)` se llama en cada pulsación nueva (sin repetición). Con el foco en un
 * botón, Espacio e Intro los atiende el propio botón (no se llama a alPulsar), para no hacer las cosas dos veces.
 * Devuelve { pulsada(...teclas), quitar() }.
 */
export function crearTeclas(alPulsar = null) {
  const abajo = new Set();
  const bajar = (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const k = normalizar(ev.key);
    const enBoton = ev.target instanceof Element && ev.target.closest('button, select, input');
    if (enBoton && (k === ' ' || k === 'Enter')) return;
    if (TECLAS_DE_JUEGO.has(k)) ev.preventDefault(); // sin desplazar el diálogo ni activar botones
    if (abajo.has(k)) return;
    abajo.add(k);
    alPulsar?.(k, ev);
  };
  const subir = (ev) => abajo.delete(normalizar(ev.key));
  const perder = () => abajo.clear();
  document.addEventListener('keydown', bajar);
  document.addEventListener('keyup', subir);
  window.addEventListener('blur', perder);
  return {
    pulsada: (...teclas) => teclas.some((k) => abajo.has(k)),
    quitar() {
      document.removeEventListener('keydown', bajar);
      document.removeEventListener('keyup', subir);
      window.removeEventListener('blur', perder);
    },
  };
}

/**
 * Frotar sobre un lienzo (esponja, fregona): se arrastra con el ratón o el dedo, o se mueve con las flechas
 * (o WASD). `alFrotar(x, y, paso)` se llama por cada tramo de unos 6 px recorrido, con coordenadas del lienzo
 * (ancho × alto lógicos) y la distancia del tramo. `pos` = { x, y, activa, visible } sirve para dibujar el útil.
 * Devuelve { pos, actualizar(dt) (llamar en cada fotograma, mueve con el teclado), quitar() }.
 */
export function crearFrotador({ lienzo, ancho, alto, alFrotar, velocidadTeclas = 180 }) {
  const pos = { x: ancho / 2, y: alto / 2, activa: false, visible: false };
  let puntero = null;
  const teclas = crearTeclas();
  lienzo.style.touchAction = 'none';

  const aLienzo = (ev) => {
    const r = lienzo.getBoundingClientRect();
    return { x: limitar(((ev.clientX - r.left) * ancho) / Math.max(1, r.width), 0, ancho), y: limitar(((ev.clientY - r.top) * alto) / Math.max(1, r.height), 0, alto) };
  };
  function mover(nx, ny) {
    const dx = nx - pos.x;
    const dy = ny - pos.y;
    const d = Math.hypot(dx, dy);
    const pasos = Math.max(1, Math.ceil(d / 6));
    for (let i = 1; i <= pasos; i++) alFrotar(pos.x + (dx * i) / pasos, pos.y + (dy * i) / pasos, d / pasos);
    pos.x = nx;
    pos.y = ny;
  }
  lienzo.addEventListener('pointerdown', (ev) => {
    if (puntero !== null) return;
    puntero = ev.pointerId;
    try { lienzo.setPointerCapture(ev.pointerId); } catch { /* puntero ya liberado */ }
    const p = aLienzo(ev);
    pos.x = p.x; pos.y = p.y; pos.activa = true; pos.visible = true;
    ev.preventDefault();
  });
  lienzo.addEventListener('pointermove', (ev) => {
    const p = aLienzo(ev);
    if (puntero === null) { // con el ratón se ve el útil sin pulsar; con el dedo, solo mientras se toca
      if (ev.pointerType === 'mouse') { pos.x = p.x; pos.y = p.y; pos.visible = true; }
      return;
    }
    if (ev.pointerId === puntero) mover(p.x, p.y);
  });
  const soltar = (ev) => { if (ev.pointerId === puntero) { puntero = null; pos.activa = false; } };
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', soltar);

  return {
    pos,
    actualizar(dt) {
      const dx = (teclas.pulsada('ArrowRight', 'd') ? 1 : 0) - (teclas.pulsada('ArrowLeft', 'a') ? 1 : 0);
      const dy = (teclas.pulsada('ArrowDown', 's') ? 1 : 0) - (teclas.pulsada('ArrowUp', 'w') ? 1 : 0);
      if (dx !== 0 || dy !== 0) {
        const n = Math.hypot(dx, dy);
        pos.visible = true;
        pos.activa = true;
        mover(limitar(pos.x + (dx / n) * velocidadTeclas * dt, 0, ancho), limitar(pos.y + (dy / n) * velocidadTeclas * dt, 0, alto));
      } else if (puntero === null) pos.activa = false;
    },
    quitar: () => teclas.quitar(),
  };
}
