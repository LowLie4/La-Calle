// Planos de cámara cinemáticos de la calle en 3D (sin DOM ni three.js, para poder probarlos). Un plano es una lista de
// fotogramas clave { t (segundos), x, giro (rad), distancia } entre los que la cámara se mueve con arranque y llegada suaves.
// La vista de la calle lo aplica sobre su cámara en raíl sin tocar el mando normal; cualquier tecla, clic o toque lo cancela.
//  - planoPresentacion: barrido desde lejos hasta el encuadre normal (~3 s), al abrir la calle y con el botón 🎬;
//  - planoCelebracion: un acercamiento breve a un local y vuelta (~3 s);
//  - crearReproductor(): el que lleva el reloj del plano activo.
// «Reducido» (prefers-reduced-motion): un movimiento mínimo (poco zoom, sin giro ni desplazamiento) y más corto.

export const DURACION_PRESENTACION = 3.2;
export const DURACION_CELEBRACION = 3;
export const DURACION_REDUCIDO = 1.2;

const suave = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Pose { x, giro, distancia } de un plano a los `t` segundos: entre fotogramas, con arranque y llegada suaves; antes
 * del primero y después del último se queda quieta.
 */
export function poseEnPlano(plano, t) {
  const f = plano.fotogramas;
  if (t <= f[0].t) return { x: f[0].x, giro: f[0].giro, distancia: f[0].distancia };
  for (let i = 1; i < f.length; i++) {
    if (t <= f[i].t) {
      const a = f[i - 1], b = f[i];
      const u = b.t === a.t ? 1 : suave((t - a.t) / (b.t - a.t));
      return { x: lerp(a.x, b.x, u), giro: lerp(a.giro, b.giro, u), distancia: lerp(a.distancia, b.distancia, u) };
    }
  }
  const u = f[f.length - 1];
  return { x: u.x, giro: u.giro, distancia: u.distancia };
}

/** La pose limitada a lo que permite el raíl de la cámara ({ x0, x1 }, giroMax, distMin, distMax). */
export function limitarPose(pose, { raiL, giroMax, distMin, distMax }) {
  return {
    x: Math.min(raiL.x1, Math.max(raiL.x0, pose.x)),
    giro: Math.min(giroMax, Math.max(-giroMax, pose.giro)),
    distancia: Math.min(distMax, Math.max(distMin, pose.distancia)),
  };
}

/**
 * Barrido de presentación hasta `final` ({ x, giro, distancia }): empieza más lejos, algo girado y desplazado, y llega
 * al encuadre normal. `distMax`: lo más lejos que llega la cámara en esta calle.
 */
export function planoPresentacion(final, { distMax = 34, reducido = false } = {}) {
  if (reducido) {
    return {
      nombre: 'presentacion', duracion: DURACION_REDUCIDO,
      fotogramas: [
        { t: 0, x: final.x, giro: final.giro, distancia: final.distancia * 1.12 },
        { t: DURACION_REDUCIDO, ...final },
      ],
    };
  }
  const lejos = Math.min(distMax, Math.max(final.distancia * 1.4, final.distancia + 8));
  const lado = final.giro > 0 ? -1 : 1; // llega desde el lado contrario al que acaba mirando
  return {
    nombre: 'presentacion', duracion: DURACION_PRESENTACION,
    fotogramas: [
      { t: 0, x: final.x + lado * 7, giro: final.giro + lado * 0.3, distancia: lejos },
      { t: DURACION_PRESENTACION, ...final },
    ],
  };
}

/** Acercamiento a `x` (el local que celebra) y vuelta al encuadre de antes. */
export function planoCelebracion(actual, x, { distMin = 9, reducido = false } = {}) {
  if (reducido) return planoPresentacion(actual, { reducido: true });
  const cerca = Math.max(distMin, actual.distancia * 0.62);
  return {
    nombre: 'celebracion', duracion: DURACION_CELEBRACION,
    fotogramas: [
      { t: 0, ...actual },
      { t: 1.1, x, giro: actual.giro + 0.12, distancia: cerca },
      { t: 1.9, x, giro: actual.giro + 0.12, distancia: cerca },
      { t: DURACION_CELEBRACION, ...actual },
    ],
  };
}

/**
 * El reproductor del plano activo. iniciar(plano) → empieza; avanzar(dt) → pose o null si no hay plano (al llegar
 * al final devuelve la última pose una vez más y se desactiva: `terminado` es true en esa llamada); cancelar() lo para.
 * El plano de una presentación al abrir la calle solo se lanza una vez por sesión (`haySesion` / `marcarSesion`).
 */
export function crearReproductor() {
  let plano = null;
  let t = 0;
  return {
    iniciar(nuevo) { plano = nuevo; t = 0; },
    cancelar() { plano = null; t = 0; },
    activo: () => plano !== null,
    plano: () => plano,
    tiempo: () => t,
    avanzar(dt) {
      if (!plano) return null;
      t += Math.max(0, dt);
      const pose = poseEnPlano(plano, t);
      const terminado = t >= plano.duracion;
      if (terminado) { plano = null; t = 0; }
      return { pose, terminado };
    },
  };
}

export const CLAVE_PRESENTACION_SESION = 'la-calle:presentacion-vista';
export const CLAVE_PRESENTACION = 'la-calle:presentacion';

/** ¿Está activado el plano de presentación al abrir la calle? (Sí por defecto: solo un «no» guardado lo apaga.) */
export function leerPresentacion(almacen) {
  try { return almacen?.getItem(CLAVE_PRESENTACION) !== 'no'; } catch { return true; }
}

export function guardarPresentacion(almacen, activa) {
  try { almacen?.setItem(CLAVE_PRESENTACION, activa ? 'si' : 'no'); } catch { /* sin espacio: no pasa nada */ }
}

/** ¿Ya se enseñó la presentación en esta sesión? (con el sessionStorage; sin él, sí: no molestar). */
export function presentacionVista(sesion) {
  try { return sesion ? sesion.getItem(CLAVE_PRESENTACION_SESION) === 'si' : true; } catch { return true; }
}

export function marcarPresentacionVista(sesion) {
  try { sesion?.setItem(CLAVE_PRESENTACION_SESION, 'si'); } catch { /* sin espacio: no pasa nada */ }
}
