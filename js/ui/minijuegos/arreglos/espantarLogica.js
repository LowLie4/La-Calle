// Lógica pura del minijuego «Espantar» (docs/sabotaje.md, 6.4): sin DOM ni reloj. Quien lo usa (espantar.js, o los tests) le da
// las posiciones del útil y el tiempo que pasa, y él lleva la cuenta de los bichos, del tiempo, de los fallos y de cómo guardar
// y retomar el avance.
//
// Dos variantes sobre un lienzo de 360 × 240:
//   · `moscas` (el bote de moscas): 12 moscas que zigzaguean y a veces se posan. Se tocan (matamoscas). «Perfecto»: menos de
//     22 s de juego y no más de 6 manotazos en falso.
//   · `palomas` (el pan en la terraza): 8 palomas que picotean. Se barren con la escoba hasta que levantan el vuelo: hace falta
//     pasar la escoba cerca (36 px de recorrido), no vale solo rozarlas. «Perfecto»: menos de 24 s de juego.
// Sin límite de tiempo y sin forma de fallar: un manotazo en falso solo cuenta como «fallo» para el «perfecto».
//
// Todos los ajustes están en DIFICULTAD para retocarlos tras probar a mano. En táctil, los radios son un 25 % mayores.
import { crearPrng, mezclarSemilla } from '../../../sim/prng.js';

export const DIFICULTAD = Object.freeze({
  ancho: 360,
  alto: 240,
  margen: 16,
  moscas: Object.freeze({
    cantidad: 12,
    radio: 21, // radio del manotazo
    velocidad: 74, // px/s (cada mosca, entre 0,7 y 1,3 de esto)
    giro: Object.freeze([0.9, 2.2]), // rad que gira al cambiar de rumbo (zigzag)
    cambio: Object.freeze([0.3, 0.85]), // s entre cambios de rumbo
    posarse: 0.24, // probabilidad de posarse en un cambio de rumbo
    reposo: Object.freeze([0.5, 1.0]), // s posada
  }),
  palomas: Object.freeze({
    cantidad: 8,
    radio: 30, // radio de la escoba
    barrido: 36, // px de escoba recorridos junto a una paloma hasta que levanta el vuelo
    golpe: 45, // lo que da un escobazo fuerte con el teclado (Espacio)
    velocidad: 13, // px/s al andar
    separacion: 62, // distancia mínima entre dos palomas al repartirlas
    vuelo: 0.9, // s que dura el vuelo (animación)
  }),
  perfectoSegundos: Object.freeze({ moscas: 22, palomas: 24 }),
  fallosPerfecto: 6, // manotazos en falso que admite un «perfecto» (solo moscas)
  tactil: 1.25, // los radios, un 25 % más grandes con el dedo
  golpe: 1.5, // el golpe del teclado (Espacio): radio ×1,5
});

const VERSION_GUARDADO = 1;
const TAU = Math.PI * 2;
const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
const entre = (r, [a, b]) => a + r() * (b - a);

/** Reparte `n` puntos en un rectángulo con una separación mínima (si no caben, usa una rejilla). */
function repartir(r, n, caja, separacion) {
  const puntos = [];
  for (let intento = 0; puntos.length < n && intento < 500; intento++) {
    const x = caja.x0 + r() * (caja.x1 - caja.x0);
    const y = caja.y0 + r() * (caja.y1 - caja.y0);
    if (puntos.every((p) => Math.hypot(p.x - x, p.y - y) >= separacion)) puntos.push({ x, y });
  }
  for (let k = 0; puntos.length < n; k++) {
    puntos.push({ x: caja.x0 + ((k * 0.37 + 0.1) % 1) * (caja.x1 - caja.x0), y: caja.y0 + ((k * 0.61 + 0.1) % 1) * (caja.y1 - caja.y0) });
  }
  return puntos;
}

/**
 * Crea una partida.
 *   variante: 'moscas' | 'palomas' · semilla: la del sabotaje (reparte los bichos) · tactil: ¿dedo?
 *   progreso: lo que devolvió `guardar()` de una partida anterior del MISMO sabotaje (si no encaja, se empieza de cero).
 * Las posiciones son píxeles del lienzo (DIFICULTAD.ancho × alto). `avanzar(dt)` mueve a los bichos (siempre) y cuenta el
 * tiempo de juego (solo desde el primer toque).
 */
export function crearJuego({ variante = 'moscas', semilla = 0, tactil = false, progreso = null } = {}) {
  const D = DIFICULTAD;
  const vari = variante === 'palomas' ? 'palomas' : 'moscas';
  const palomas = vari === 'palomas';
  const factor = tactil ? D.tactil : 1;
  const sem = Number.isFinite(semilla) ? Math.floor(semilla) >>> 0 : 0;
  const caja = { x0: D.margen, x1: D.ancho - D.margen, y0: D.margen, y1: D.alto - D.margen };
  const cajaPalomas = { x0: 34, x1: D.ancho - 34, y0: 72, y1: D.alto - 26 };
  let azar = crearPrng(mezclarSemilla(sem, 0xe5ba));

  // ----- Bichos -----
  const bichos = [];
  if (palomas) {
    repartir(azar, D.palomas.cantidad, cajaPalomas, D.palomas.separacion).forEach((p, k) => {
      bichos.push({
        x: p.x, y: p.y, ang: azar() * TAU, anda: 0, pica: azar(), mira: azar() < 0.5 ? -1 : 1, susto: 0, vuela: false, vuelo: 0, k,
      });
    });
  } else {
    for (let k = 0; k < D.moscas.cantidad; k++) {
      bichos.push({
        x: 30 + azar() * (D.ancho - 60), y: 30 + azar() * (D.alto - 60), ang: azar() * TAU,
        v: D.moscas.velocidad * (0.7 + 0.6 * azar()), cambio: entre(azar, D.moscas.cambio), posada: 0, viva: true, fase: azar() * TAU, k,
      });
    }
  }
  let t = 0; // segundos de juego (solo corre con la partida empezada y sin acabar)
  let empezado = false;
  let fallos = 0;
  let acabado = false;
  let golpes = 0; // manotazos o escobazos en total

  const hecho = (b) => (palomas ? b.vuela : !b.viva);
  const quedan = () => bichos.filter((b) => !hecho(b)).length;

  // ----- Retomar un avance guardado -----
  function restaurar(p) {
    if (!p || typeof p !== 'object' || p.v !== VERSION_GUARDADO) return false;
    if (p.variante !== vari || p.semilla !== sem) return false;
    if (!Number.isFinite(p.t) || p.t < 0 || !Number.isInteger(p.fallos) || p.fallos < 0) return false;
    if (!Array.isArray(p.bichos) || p.bichos.length !== bichos.length) return false;
    const ok = p.bichos.every((g) => Array.isArray(g) && g.length >= 5 && g.slice(0, 5).every((x) => Number.isFinite(x)));
    if (!ok) return false;
    p.bichos.forEach((g, k) => {
      const b = bichos[k];
      b.x = limitar(g[0], 0, D.ancho);
      b.y = limitar(g[1], 0, D.alto);
      b.ang = g[2];
      if (palomas) { b.vuela = g[3] === 1; b.susto = limitar(g[4], 0, D.palomas.barrido); if (b.vuela) b.vuelo = D.palomas.vuelo; } else { b.viva = g[3] !== 1; b.posada = Math.max(0, g[4]); }
    });
    t = p.t;
    fallos = p.fallos;
    golpes = Number.isInteger(p.golpes) ? p.golpes : 0;
    empezado = true;
    azar = crearPrng(mezclarSemilla(sem, 0xe5ba + 1 + Math.floor(t * 100)));
    return true;
  }
  const retomado = restaurar(progreso);
  if (acabadoSiNoQueda()) acabado = true;

  function acabadoSiNoQueda() { return bichos.length > 0 && quedan() === 0; }

  // ----- Acciones del jugador -----
  /**
   * Manotazo en (x, y) (moscas): mata las moscas a `radio` o menos. `escala` agranda el radio (teclado). Devuelve cuántas ha matado;
   * 0 es un manotazo en falso (cuenta como fallo para el «perfecto», nada más).
   */
  function golpear(x, y, escala = 1) {
    if (acabado || palomas) return 0;
    empezado = true;
    golpes += 1;
    const radio = D.moscas.radio * factor * escala;
    let muertas = 0;
    for (const b of bichos) {
      if (b.viva && Math.hypot(b.x - x, b.y - y) <= radio) { b.viva = false; muertas += 1; }
    }
    if (muertas === 0) fallos += 1;
    if (quedan() === 0) acabado = true;
    return muertas;
  }

  /** Mete miedo `cantidad` px a las palomas a `radio` o menos de la escoba; las que llegan al barrido levantan el vuelo. Devuelve cuántas han volado. */
  function asustar(x, y, cantidad, escala = 1) {
    if (acabado || !palomas || !(cantidad > 0)) return 0;
    empezado = true;
    const radio = D.palomas.radio * factor * escala;
    let volaron = 0;
    for (const b of bichos) {
      if (b.vuela || Math.hypot(b.x - x, b.y - y) > radio) continue;
      b.susto += cantidad;
      if (b.susto >= D.palomas.barrido) {
        b.vuela = true;
        b.vuelo = 0;
        b.ang = Math.atan2(b.y - y, b.x - x);
        volaron += 1;
      }
    }
    if (quedan() === 0) acabado = true;
    return volaron;
  }

  /** La escoba recorre `paso` px y está en (x, y) (se llama por tramos pequeños, como el frotador). */
  const barrer = (x, y, paso, escala = 1) => asustar(x, y, paso, escala);
  /** Un escobazo fuerte (Espacio): da de golpe un buen susto a las palomas del radio (más grande). */
  const escobazo = (x, y) => asustar(x, y, D.palomas.golpe, D.golpe);

  /** Hace pasar `dt` segundos: los bichos se mueven siempre; el tiempo de juego solo cuenta con la partida empezada. */
  function avanzar(dt) {
    if (!(dt > 0)) return;
    if (empezado && !acabado) t += dt;
    for (const b of bichos) {
      if (palomas) {
        if (b.vuela) { b.vuelo += dt; continue; }
        // Anda un poco, se para a picotear: nada de esto cambia el juego, solo lo hace vivo.
        b.pica -= dt;
        if (b.pica <= 0) {
          b.anda = b.anda > 0 ? 0 : 0.5 + azar() * 0.9;
          b.pica = b.anda > 0 ? b.anda : 0.6 + azar() * 1.2;
          if (b.anda > 0) b.ang = azar() * TAU;
        }
        if (b.anda > 0) {
          b.x = limitar(b.x + Math.cos(b.ang) * D.palomas.velocidad * dt, cajaPalomas.x0, cajaPalomas.x1);
          b.y = limitar(b.y + Math.sin(b.ang) * D.palomas.velocidad * dt, cajaPalomas.y0, cajaPalomas.y1);
          b.mira = Math.cos(b.ang) >= 0 ? 1 : -1;
        }
        continue;
      }
      if (!b.viva) continue;
      if (b.posada > 0) { b.posada -= dt; continue; }
      b.cambio -= dt;
      if (b.cambio <= 0) {
        b.cambio = entre(azar, D.moscas.cambio);
        if (azar() < D.moscas.posarse) b.posada = entre(azar, D.moscas.reposo);
        else b.ang += (azar() < 0.5 ? -1 : 1) * entre(azar, D.moscas.giro);
        b.v = D.moscas.velocidad * (0.7 + 0.6 * azar());
      }
      b.x += Math.cos(b.ang) * b.v * dt;
      b.y += Math.sin(b.ang) * b.v * dt;
      if (b.x < caja.x0) { b.x = caja.x0; b.ang = Math.PI - b.ang; } else if (b.x > caja.x1) { b.x = caja.x1; b.ang = Math.PI - b.ang; }
      if (b.y < caja.y0) { b.y = caja.y0; b.ang = -b.ang; } else if (b.y > caja.y1) { b.y = caja.y1; b.ang = -b.ang; }
    }
  }

  // ----- Lo que se pregunta desde fuera -----
  /** Cuánto llevas, de 0 a 1 (las palomas a medio asustar cuentan un poco). */
  function fraccion() {
    if (acabado) return 1;
    let suma = 0;
    for (const b of bichos) suma += hecho(b) ? 1 : palomas ? Math.min(0.9, b.susto / D.palomas.barrido) : 0;
    return Math.min(0.99, suma / Math.max(1, bichos.length));
  }

  /** El avance, listo para guardar (JSON simple), o null si todavía no se ha empezado. */
  function guardar() {
    if (!empezado || acabado) return null;
    const redondo = (x) => Math.round(x * 10) / 10;
    return {
      v: VERSION_GUARDADO,
      variante: vari,
      semilla: sem,
      t,
      fallos,
      golpes,
      fraccion: fraccion(),
      bichos: bichos.map((b) => (palomas ? [redondo(b.x), redondo(b.y), redondo(b.ang), b.vuela ? 1 : 0, redondo(b.susto)] : [redondo(b.x), redondo(b.y), redondo(b.ang), b.viva ? 0 : 1, redondo(b.posada)])),
    };
  }

  return {
    variante: vari,
    bichos,
    golpear,
    barrer,
    asustar,
    escobazo,
    avanzar,
    guardar,
    fraccion,
    hecho,
    get quedan() { return quedan(); },
    get total() { return bichos.length; },
    get terminado() { return acabado; },
    get segundos() { return t; },
    get empezado() { return empezado; },
    get retomado() { return retomado; },
    get fallos() { return fallos; },
    get golpes() { return golpes; },
    /** 'perfecto' si has tardado menos del tiempo de la variante y (moscas) has fallado pocos manotazos; si no, 'bien'. Nunca falla. */
    resultado() {
      const limite = D.perfectoSegundos[vari];
      return t <= limite && (palomas || fallos <= D.fallosPerfecto) ? 'perfecto' : 'bien';
    },
  };
}
