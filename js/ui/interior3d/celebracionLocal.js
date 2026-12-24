// Celebración al subir de categoría o al abrir un negocio nuevo (prestigio) (0.40.5): chispas y estrellitas de colores que
// brotan sobre el local y un breve plano de cámara (zoom suave al local). Cualquier tecla, clic, toque o giro de la rueda lo
// cancela y la cámara vuelve sola en un instante. Se dispara desde el evento visual que ya existe (vista3d.celebrar({ nivel:
// true }), que app.js llama al subir de categoría o prestigiar) y no toca nada de la lógica.
//
// Devuelve cuánto zoom y cuánto centrado pide en cada fotograma: quien lleva la cámara (vista3d.js) lo aplica.
import { zoomDelPlano, duracionPlano, pesoAlCancelar, PLANO } from './graficosLocal.js';

const COLORES = [[1, 0.35, 0.37], [1, 0.79, 0.23], [0.55, 0.79, 0.15], [0.1, 0.51, 0.77], [0.78, 0.49, 1], [1, 1, 1]];
const ALARGAR = 2.6; // s durante los que siguen saliendo chispas

const ENTRADAS = ['keydown', 'pointerdown', 'touchstart', 'wheel'];

/**
 * ventana: window (o un simulado con addEventListener/removeEventListener); particulas: { chispas, destellos }.
 * Devuelve { empezar, actualizar, cancelar, activa, fijar, info, dispose }.
 */
export function crearCelebracion({ ventana = globalThis.window, particulas }) {
  const { chispas, destellos } = particulas;
  let t = -1; // segundos desde que empezó (−1: no hay plano)
  let cancelado = null; // { desde (peso al cancelar), t }
  let conZoom = true;
  let conChispas = true;
  let centro = { x: 0, y: 0, z: 0, radio: 2 };
  let acumulado = 0;
  let escuchando = false;
  let pesoActual = 0; // lo acercada que va la cámara (0..1)

  const alCancelar = () => cancelar();
  function escuchar(si) {
    if (si === escuchando || !ventana?.addEventListener) return;
    escuchando = si;
    for (const e of ENTRADAS) {
      if (si) ventana.addEventListener(e, alCancelar, { capture: true, passive: true });
      else ventana.removeEventListener(e, alCancelar, { capture: true });
    }
  }

  /** `nuevoCentro`: { x, y, z, radio } del local (en el mundo). Sin zoom ni partículas no hace nada. */
  function empezar(nuevoCentro) {
    if (!conZoom && !conChispas) return false;
    centro = { ...centro, ...nuevoCentro };
    t = 0;
    cancelado = null;
    acumulado = 0;
    pesoActual = 0;
    escuchar(true);
    if (conChispas) salva(26);
    return true;
  }

  function salva(n) {
    for (let i = 0; i < n; i++) {
      const c = COLORES[Math.floor(Math.random() * COLORES.length)];
      const a = Math.random() * Math.PI * 2;
      const v = 0.8 + Math.random() * 1.8;
      chispas.emitir({
        x: centro.x + (Math.random() - 0.5) * centro.radio, y: 1.2 + Math.random() * 0.8, z: centro.z + (Math.random() - 0.5) * centro.radio,
        vx: Math.cos(a) * v, vy: 2.2 + Math.random() * 2.2, vz: Math.sin(a) * v, vida: 1.1 + Math.random() * 0.9, r: c[0], g: c[1], b: c[2], a: 1,
      });
    }
    for (let i = 0; i < 4; i++) {
      const c = COLORES[Math.floor(Math.random() * COLORES.length)];
      destellos.emitir({
        x: centro.x + (Math.random() - 0.5) * centro.radio, y: 1.4 + Math.random() * 1.1, z: centro.z + (Math.random() - 0.5) * centro.radio,
        vx: 0, vy: 0.25, vz: 0, vida: 0.7 + Math.random() * 0.5, r: c[0], g: c[1], b: c[2], a: 0.95,
      });
    }
  }

  /** Cancela el plano (si lo hay): la cámara vuelve en un momento y dejan de salir chispas. */
  function cancelar() {
    if (t < 0 || cancelado) return;
    cancelado = { desde: pesoActual, t: 0 };
  }

  /** Avanza `dt` segundos. Devuelve { zoom: multiplicador (1 = nada), centrar: 0..1 } para la cámara. */
  function actualizar(dt) {
    if (t < 0) return { zoom: 1, centrar: 0 };
    t += dt;
    if (cancelado) {
      cancelado.t += dt;
      pesoActual = pesoAlCancelar(cancelado.desde, cancelado.t);
      if (pesoActual <= 0.001) { fin(); return { zoom: 1, centrar: 0 }; }
    } else {
      if (conChispas && t < ALARGAR) { // sigue saliendo un chorrito
        acumulado += dt * 14;
        const n = Math.floor(acumulado);
        if (n > 0) { acumulado -= n; salva(Math.min(n, 4)); }
      }
      if (t >= duracionPlano()) { fin(); return { zoom: 1, centrar: 0 }; }
      pesoActual = conZoom ? (zoomDelPlano(t) - 1) / (PLANO.zoom - 1) : 0;
    }
    if (!conZoom) return { zoom: 1, centrar: 0 };
    return { zoom: 1 + (PLANO.zoom - 1) * pesoActual, centrar: pesoActual };
  }

  function fin() {
    t = -1;
    cancelado = null;
    pesoActual = 0;
    escuchar(false);
  }

  return {
    empezar,
    actualizar,
    cancelar,
    activa: () => t >= 0,
    /** conZoom: plano de cámara; conChispas: partículas. Sin ninguna de las dos no se celebra. */
    fijar({ zoom, chispas: ch }) {
      conZoom = Boolean(zoom);
      conChispas = Boolean(ch);
      if (!conZoom && !conChispas) fin();
    },
    info: () => ({ activa: t >= 0, t, cancelado: Boolean(cancelado), zoom: conZoom, chispas: conChispas }),
    dispose() { fin(); },
  };
}
