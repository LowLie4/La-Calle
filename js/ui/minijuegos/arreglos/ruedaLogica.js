// Lógica pura del minijuego «Rueda» (docs/sabotaje.md, 6.4): sin DOM ni reloj. La furgoneta del proveedor tiene una rueda
// pinchada y hay que cambiarla en cuatro pasos sobre un lienzo de 360 × 240:
//   1. Aflojar: las cuatro tuercas EN CRUZ (una, la de enfrente, la siguiente, la de enfrente): se mantiene pulsada cada una un
//      momento. La que toca está marcada; pulsar otra solo suma un fallo (para el «perfecto»).
//   2. Quitar: arrastrar la rueda pinchada fuera del cubo.
//   3. Poner: arrastrar la rueda de repuesto al cubo.
//   4. Apretar: las cuatro tuercas otra vez, en cruz.
// Sin límite de tiempo y sin forma de fallar. «Perfecto»: menos de 26 s de juego y como mucho un fallo (una tuerca fuera de orden).
// Ratón o dedo: mantener pulsado sobre la tuerca, o arrastrar las ruedas. Teclado: flechas (o WASD) para moverse y Espacio: mantener
// sobre la tuerca, o coger y soltar una rueda. Todos los ajustes están en DIFICULTAD para retocarlos tras probar a mano.
import { crearPrng, mezclarSemilla } from '../../../sim/prng.js';

export const DIFICULTAD = Object.freeze({
  ancho: 360,
  alto: 240,
  cubo: Object.freeze({ x: 180, y: 120, radio: 62 }), // centro y radio de la rueda montada
  tuercas: Object.freeze([ // 0 arriba-izquierda · 1 arriba-derecha · 2 abajo-derecha · 3 abajo-izquierda
    Object.freeze({ x: 156, y: 96 }),
    Object.freeze({ x: 204, y: 96 }),
    Object.freeze({ x: 204, y: 144 }),
    Object.freeze({ x: 156, y: 144 }),
  ]),
  radioTuerca: 22, // radio para pulsar una tuerca
  tiempoTuerca: 0.9, // s de pulsación para aflojar o apretar una tuerca
  suelo: Object.freeze({ x: 62, y: 196 }), // donde queda la rueda pinchada al sacarla
  repuesto: Object.freeze({ x: 304, y: 196 }), // donde espera la de repuesto
  radioRueda: 44, // radio de una rueda en el suelo (para cogerla)
  agarre: 1.3, // la rueda se coge desde un poco más lejos que su radio
  distanciaQuitar: 96, // la pinchada cuenta como quitada al soltarla a más de esta distancia del cubo
  distanciaPoner: 38, // el repuesto cuenta como puesto al soltarlo a menos de esta distancia del cubo
  perfectoSegundos: 26,
  fallosPerfecto: 1,
  tactil: 1.25, // los radios, un 25 % más grandes con el dedo
  teclado: 1.6, // radio extra para coger o pulsar con el teclado
});

export const FASES = Object.freeze(['aflojar', 'quitar', 'poner', 'apretar']);
/** Los cuatro órdenes «en cruz» posibles (la primera, la de enfrente, la siguiente y la de enfrente). La semilla elige uno. */
export const CRUCES = Object.freeze([[0, 2, 1, 3], [1, 3, 0, 2], [2, 0, 3, 1], [3, 1, 2, 0]].map((c) => Object.freeze(c)));

const VERSION_GUARDADO = 1;
const limitar = (v, min, max) => Math.min(max, Math.max(min, v));

/**
 * Crea una partida.
 *   semilla: la del sabotaje (elige por qué tuerca se empieza) · tactil: ¿dedo?
 *   progreso: lo que devolvió `guardar()` de una partida anterior del MISMO sabotaje (si no encaja, se empieza de cero).
 * Posiciones en píxeles del lienzo. Uso: `presionar(x, y)` al pulsar, `mantener(x, y, dt)` en cada fotograma mientras se mantiene,
 * `mover(x, y)` al arrastrar una rueda y `soltar(x, y)` al soltar. `avanzar(dt)` cuenta el tiempo de juego.
 */
export function crearJuego({ semilla = 0, tactil = false, progreso = null } = {}) {
  const D = DIFICULTAD;
  const sem = Number.isFinite(semilla) ? Math.floor(semilla) >>> 0 : 0;
  const cruz = CRUCES[Math.floor(crearPrng(mezclarSemilla(sem, 0x2ae0))() * CRUCES.length) % CRUCES.length];
  const factor = tactil ? D.tactil : 1;

  let indiceFase = 0;
  const giro = [0, 0, 0, 0]; // 0..1 de cada tuerca en la fase actual
  let hechas = 0; // tuercas acabadas en la fase actual (la siguiente es cruz[hechas])
  const pinchada = { x: D.cubo.x, y: D.cubo.y, fuera: false };
  const repuesto = { x: D.repuesto.x, y: D.repuesto.y, puesto: false };
  let llevando = null; // 'pinchada' | 'repuesto' | null
  let sosteniendo = false; // ¿se mantiene pulsada una tuerca?
  let avisado = false; // ya se ha contado el fallo de esta pulsación
  let t = 0;
  let empezado = false;
  let acabado = false;
  let fallos = 0;

  const fase = () => FASES[Math.min(indiceFase, FASES.length - 1)];
  const deTuercas = () => fase() === 'aflojar' || fase() === 'apretar';
  const actual = () => (deTuercas() && hechas < 4 ? cruz[hechas] : null);

  /** Índice de la tuerca bajo (x, y) o -1. `escala` agranda el radio (teclado). */
  function tuercaEn(x, y, escala = 1) {
    let mejor = -1;
    let mejorD = D.radioTuerca * factor * escala;
    D.tuercas.forEach((n, k) => {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d <= mejorD) { mejor = k; mejorD = d; }
    });
    return mejor;
  }

  function pasarDeFase() {
    indiceFase += 1;
    hechas = 0;
    giro.fill(0);
    sosteniendo = false;
    if (indiceFase >= FASES.length) { indiceFase = FASES.length - 1; acabado = true; }
  }

  // ----- Retomar un avance guardado -----
  function restaurar(p) {
    if (!p || typeof p !== 'object' || p.v !== VERSION_GUARDADO || p.semilla !== sem) return false;
    if (!FASES.includes(p.fase) || !Number.isFinite(p.t) || p.t < 0 || !Number.isInteger(p.fallos) || p.fallos < 0) return false;
    if (!Number.isInteger(p.hechas) || p.hechas < 0 || p.hechas > 3) return false;
    if (!Array.isArray(p.giro) || p.giro.length !== 4 || !p.giro.every((g) => Number.isFinite(g) && g >= 0 && g <= 1)) return false;
    if (typeof p.pinchadaFuera !== 'boolean' || typeof p.repuestoPuesto !== 'boolean') return false;
    const i = FASES.indexOf(p.fase);
    if ((i >= 2) !== p.pinchadaFuera || (i >= 3) !== p.repuestoPuesto) return false; // tiene que casar con la fase
    indiceFase = i;
    hechas = p.hechas;
    p.giro.forEach((g, k) => { giro[k] = g; });
    pinchada.fuera = p.pinchadaFuera;
    if (pinchada.fuera) { pinchada.x = limitar(Number(p.pinchadaX) || D.suelo.x, 0, D.ancho); pinchada.y = limitar(Number(p.pinchadaY) || D.suelo.y, 0, D.alto); }
    repuesto.puesto = p.repuestoPuesto;
    if (repuesto.puesto) { repuesto.x = D.cubo.x; repuesto.y = D.cubo.y; }
    t = p.t;
    fallos = p.fallos;
    empezado = true;
    return true;
  }
  const retomado = restaurar(progreso);

  // ----- Acciones del jugador -----
  /**
   * Pulsar o apretar la tecla en (x, y). Devuelve 'tuerca' (se empieza a girar la que toca), 'orden' (otra tuerca: fallo, no
   * pasa nada más), 'coger' (se coge una rueda) o null (no pasa nada). `escala` agranda el radio (teclado).
   */
  function presionar(x, y, escala = 1) {
    if (acabado) return null;
    if (deTuercas()) {
      const k = tuercaEn(x, y, escala);
      if (k < 0) { sosteniendo = false; return null; }
      empezado = true;
      if (k !== actual()) {
        sosteniendo = false;
        if (!avisado) { fallos += 1; avisado = true; }
        return 'orden';
      }
      sosteniendo = true;
      avisado = false;
      return 'tuerca';
    }
    const f = fase();
    const rueda = f === 'quitar' ? pinchada : repuesto;
    const centro = f === 'quitar' ? { x: D.cubo.x, y: D.cubo.y, r: D.cubo.radio } : { x: repuesto.x, y: repuesto.y, r: D.radioRueda };
    if (Math.hypot(centro.x - x, centro.y - y) <= centro.r * D.agarre * factor * escala) {
      empezado = true;
      llevando = f === 'quitar' ? 'pinchada' : 'repuesto';
      rueda.x = limitar(x, 0, D.ancho);
      rueda.y = limitar(y, 0, D.alto);
      return 'coger';
    }
    return null;
  }

  /** Se mantiene pulsado en (x, y) durante `dt` segundos. Devuelve true si esa tuerca ha avanzado; si acaba la fase, pasa a la siguiente. */
  function mantener(x, y, dt, escala = 1) {
    if (acabado || !sosteniendo || !deTuercas() || !(dt > 0)) return false;
    const k = actual();
    if (k === null || tuercaEn(x, y, escala) !== k) return false; // si te sales de la tuerca, se pausa (no se pierde lo girado)
    giro[k] = Math.min(1, giro[k] + dt / D.tiempoTuerca);
    if (giro[k] >= 1) {
      hechas += 1;
      sosteniendo = false;
      if (hechas >= 4) pasarDeFase();
    }
    return true;
  }

  /** Mueve la rueda que llevas. */
  function mover(x, y) {
    if (!llevando) return;
    const r = llevando === 'pinchada' ? pinchada : repuesto;
    r.x = limitar(x, 0, D.ancho);
    r.y = limitar(y, 0, D.alto);
  }

  /** Suelta (el dedo, el botón o la tecla). Devuelve 'quitada' | 'puesta' si la rueda queda donde tiene que estar, 'vuelve' si no, o null. */
  function soltar(x, y) {
    sosteniendo = false;
    avisado = false;
    if (!llevando) return null;
    mover(x, y);
    const quien = llevando;
    llevando = null;
    if (quien === 'pinchada') {
      if (Math.hypot(pinchada.x - D.cubo.x, pinchada.y - D.cubo.y) >= D.distanciaQuitar) {
        pinchada.fuera = true;
        pasarDeFase();
        return 'quitada';
      }
      pinchada.x = D.cubo.x;
      pinchada.y = D.cubo.y;
      return 'vuelve';
    }
    if (Math.hypot(repuesto.x - D.cubo.x, repuesto.y - D.cubo.y) <= D.distanciaPoner) {
      repuesto.puesto = true;
      repuesto.x = D.cubo.x;
      repuesto.y = D.cubo.y;
      pasarDeFase();
      return 'puesta';
    }
    repuesto.x = D.repuesto.x;
    repuesto.y = D.repuesto.y;
    return 'vuelve';
  }

  /** Hace pasar `dt` segundos (el tiempo de juego solo corre con la partida empezada y sin acabar). */
  function avanzar(dt) {
    if (acabado || !empezado || !(dt > 0)) return;
    t += dt;
  }

  // ----- Lo que se pregunta desde fuera -----
  function fraccionFase() {
    const f = fase();
    if (deTuercas()) return Math.min(0.99, (hechas + (actual() !== null ? giro[actual()] : 0)) / 4);
    if (f === 'quitar') return llevando ? 0.5 : 0;
    return llevando ? 0.5 : 0;
  }
  /** Cuánto llevas de todo, de 0 a 1. */
  function fraccion() {
    if (acabado) return 1;
    return Math.min(0.99, (indiceFase + fraccionFase()) / FASES.length);
  }

  /** El avance, listo para guardar (JSON simple), o null si todavía no se ha empezado. La rueda que llevas en la mano se queda donde estaba. */
  function guardar() {
    if (!empezado || acabado) return null;
    return {
      v: VERSION_GUARDADO,
      semilla: sem,
      fase: fase(),
      hechas,
      giro: giro.map((g) => Math.round(g * 1000) / 1000),
      pinchadaFuera: pinchada.fuera,
      pinchadaX: Math.round(pinchada.x * 10) / 10,
      pinchadaY: Math.round(pinchada.y * 10) / 10,
      repuestoPuesto: repuesto.puesto,
      t,
      fallos,
      fraccion: fraccion(),
    };
  }

  return {
    fases: FASES,
    cruz,
    giro,
    pinchada,
    repuesto,
    presionar,
    mantener,
    mover,
    soltar,
    avanzar,
    guardar,
    fraccion,
    fraccionFase,
    tuercaEn,
    /** Tuerca que toca ahora (índice) o null fuera de las fases de tuercas. */
    get actual() { return actual(); },
    get hechas() { return hechas; },
    get fase() { return acabado ? 'fin' : fase(); },
    get indiceFase() { return Math.min(indiceFase, FASES.length - 1); },
    get llevando() { return llevando; },
    get sosteniendo() { return sosteniendo; },
    get terminado() { return acabado; },
    get segundos() { return t; },
    get empezado() { return empezado; },
    get retomado() { return retomado; },
    get fallos() { return fallos; },
    /** 'perfecto' si has tardado menos de 26 s de juego y has fallado como mucho una vez; si no, 'bien'. Nunca falla. */
    resultado() { return t <= D.perfectoSegundos && fallos <= D.fallosPerfecto ? 'perfecto' : 'bien'; },
  };
}
