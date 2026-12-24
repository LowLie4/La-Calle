// Lógica pura de las mejoras gráficas del interior del local (0.40.5; docs/graficos-local.md): qué reacción enseña un cliente,
// cuánto se dibuja según la calidad gráfica, cómo se reparte un cobro entre precio y propina y la curva del zoom de la
// celebración. Sin DOM ni three.js, para poder probarlo (tests/graficosLocal.test.js). Es solo visual: no toca js/sim.
import { formatearMonedas } from '../../formato.js';

// ---------- Ajustes del jugador ----------
// Dos claves nuevas de localStorage (no se renombra ninguna): 'si' por defecto; solo un «no» guardado lo apaga.
export const CLAVE_EFECTOS = 'la-calle:efectos-local';
export const CLAVE_ZOOM_CELEBRACION = 'la-calle:zoom-celebracion';

export function leerAjuste(almacen, clave) {
  try { return almacen?.getItem(clave) !== 'no'; } catch { return true; }
}

export function guardarAjuste(almacen, clave, activo) {
  try { almacen?.setItem(clave, activo ? 'si' : 'no'); } catch { /* sin espacio: no pasa nada */ }
}

// ---------- Presupuesto por calidad ----------
// Todo lo nuevo sale de piscinas de tamaño fijo: estos son los topes de lo que puede verse a la vez.
//   reacciones   globos con un emoji sobre los clientes
//   textos       «+X» flotantes de los cobros
//   monedas      monedas que vuelan del cliente a la barra o la caja
//   destellos    estrellitas de las propinas altas y de reponer un estante (partículas)
//   humo, chispas  partículas de la cocina viva (vapor, humo, chispas y la llama del horno)
//   celebracion  partículas extra de la celebración al subir de categoría
//   zoom         plano de cámara de la celebración
const BASE = {
  baja: { reacciones: 2, textos: 3, monedas: 3, destellos: 0, humo: 0, chispas: 0, celebracion: 0 },
  media: { reacciones: 5, textos: 5, monedas: 10, destellos: 12, humo: 70, chispas: 80, celebracion: 70 },
  alta: { reacciones: 8, textos: 8, monedas: 18, destellos: 24, humo: 140, chispas: 160, celebracion: 150 },
};
export const TOPES_MAXIMOS = { destellos: 24, humo: 140, chispas: 160, celebracion: 150, monedas: 18 }; // lo que se reserva de una vez

/**
 * Topes de lo que se dibuja con esta calidad. `activado`: el ajuste «Efectos del local» (todo a cero si está en no);
 * `movimientoReducido`: prefers-reduced-motion (sin partículas, sin vuelo de monedas, sin zoom y los globos no saltan);
 * `zoom`: el ajuste del plano de cámara de la celebración.
 */
export function presupuestoDe(calidad, { activado = true, movimientoReducido = false, zoom = true } = {}) {
  const b = BASE[calidad] ?? BASE.media;
  if (!activado) {
    return { reacciones: 0, textos: 0, monedas: 0, destellos: 0, humo: 0, chispas: 0, celebracion: 0, zoom: false, movimiento: false, activo: false };
  }
  if (movimientoReducido) {
    return { ...b, monedas: 0, destellos: 0, humo: 0, chispas: 0, celebracion: 0, zoom: false, movimiento: false, activo: true };
  }
  return { ...b, zoom: Boolean(zoom), movimiento: true, activo: true };
}

// ---------- Reacciones de los clientes ----------
export const EMOJIS_REACCION = { contento: '😋', amor: '❤️', normal: '😐', enfadado: '😠' };
export const PAUSA_ENTRE_REACCIONES = 0.35; // s entre dos globos nuevos: que no salgan todos a la vez

/**
 * Qué reacción tiene el cliente que paga y se va. Sale SOLO de lo que la interfaz ya conoce:
 *  - si le toca reseña, de esa reseña (estrellas y causa reales: 5 estrellas con la causa «todoBien» es amor);
 *  - si no, de la valoración media del último tramo simulado (estrellas de 1 a 5 de la simulación).
 * Sin ninguna de las dos devuelve null: no se inventa nada.
 */
export function reaccionDePago({ estrellas = null, causa = null, valoracion = null } = {}) {
  if (Number.isFinite(estrellas)) {
    if (estrellas >= 5 && causa === 'todoBien') return 'amor';
    if (estrellas >= 4) return 'contento';
    if (estrellas >= 3) return 'normal';
    return 'enfadado';
  }
  if (!Number.isFinite(valoracion) || valoracion <= 0) return null;
  if (valoracion >= 3.8) return 'contento';
  if (valoracion >= 2.8) return 'normal';
  return 'enfadado';
}

export const ESPERA_IMPACIENTE = 14; // s sentado esperando (llamando al camarero o a la comida) hasta el 😐
export const ESPERA_ENFADADO = 28; // y hasta el 😠

/**
 * Reacción de quien lleva `segundos` esperando en la mesa. Solo se enfada si la simulación también lo dice (valoración media
 * del último tramo por debajo de 4,2): con un local que va de maravilla, o sin dato todavía, la espera visual de un camarero
 * ocupado se queda en una cara de impaciencia.
 */
export function reaccionDeEspera(segundos, valoracion = null) {
  if (!(segundos >= ESPERA_IMPACIENTE)) return null;
  const mala = Number.isFinite(valoracion) && valoracion > 0 && valoracion < 4.2;
  return segundos >= ESPERA_ENFADADO && mala ? 'enfadado' : 'normal';
}

/** ¿Toca sacar otro globo? (pausa mínima entre dos, en segundos; `ultimo` en segundos o null si no ha habido). */
export function puedeReaccionar(ultimo, ahora, pausa = PAUSA_ENTRE_REACCIONES) {
  return ultimo === null || ultimo === undefined || ahora - ultimo >= pausa;
}

/** Cómo se anima un globo en su vida (0 a 1): escala del «pop» (nace con sobreimpulso), subida y opacidad (se desvanece al final). */
export function formaDelGlobo(k, movimiento = true) {
  const x = Math.min(1, Math.max(0, Number.isFinite(k) ? k : 0));
  const entrada = Math.min(1, x / 0.16);
  const c1 = 1.70158, c3 = c1 + 1; // «easeOutBack»: pasa de 1 y vuelve
  const pop = 1 + c3 * (entrada - 1) ** 3 + c1 * (entrada - 1) ** 2;
  const escala = movimiento ? pop : Math.min(1, x / 0.05);
  const opacidad = x < 0.7 ? 1 : Math.max(0, 1 - (x - 0.7) / 0.3);
  return { escala, subida: movimiento ? x * 0.28 : 0, opacidad };
}

// ---------- Cobro y propina ----------
const ALTA_FRACCION = 0.2; // propina de un 20 % del cobro o más
const ALTA_CENTIMOS = 200; // o de 2 monedas o más

/**
 * Reparte un cobro (en céntimos, con la propina ya dentro) entre lo que vale el servicio y la propina. `factor` es el
 * multiplicador de propina del local (js/sim/local.js: mesas mejoradas y propinas del prestigio; 1 si no hay).
 */
export function desglosePago(pago, factor = 1) {
  const total = Math.max(0, Math.round(Number(pago) || 0));
  const f = Number.isFinite(factor) && factor > 1.0005 ? factor : 1;
  const base = f === 1 ? total : Math.round(total / f);
  return { total, base, propina: total - base };
}

/** ¿Es una propina que merece destello? */
export function esPropinaAlta(propina, total) {
  if (!(propina > 0) || !(total > 0)) return false;
  return propina >= ALTA_CENTIMOS || propina / total >= ALTA_FRACCION;
}

/** «+2,99»: lo que flota sobre el cliente que paga. */
export function textoMas(centimos) {
  return `+${formatearMonedas(Math.max(0, Math.round(centimos)))}`;
}

/** Cuántas monedas vuelan por un cobro: de 1 a 3 por comensal o artículo, y una más si hay propina alta. */
export function monedasDelCobro(personas, propinaAlta, tope = 3) {
  const n = Math.max(1, Math.floor(personas) || 1);
  return Math.min(tope, 1 + Math.floor(n / 2)) + (propinaAlta ? 1 : 0);
}

// ---------- Plano de cámara de la celebración ----------
export const PLANO = { entra: 1.0, mantiene: 1.7, sale: 1.4, zoom: 1.28 };

const suave = (x) => x * x * (3 - 2 * x);

/** Duración total del plano, en segundos. */
export const duracionPlano = (p = PLANO) => p.entra + p.mantiene + p.sale;

/** Multiplicador del zoom (1 = nada) a los `t` segundos de empezar el plano. Suave al entrar y al salir. */
export function zoomDelPlano(t, p = PLANO) {
  if (!(t > 0)) return 1;
  if (t < p.entra) return 1 + (p.zoom - 1) * suave(t / p.entra);
  if (t < p.entra + p.mantiene) return p.zoom;
  const s = t - p.entra - p.mantiene;
  if (s < p.sale) return 1 + (p.zoom - 1) * (1 - suave(s / p.sale));
  return 1;
}

/** Cuánto pesa lo ya acercado al cancelar: baja de `desde` a 0 en `duracion` segundos (más rápido que la salida normal). */
export function pesoAlCancelar(desde, t, duracion = 0.35) {
  if (!(t > 0)) return desde;
  return Math.max(0, desde * (1 - suave(Math.min(1, t / duracion))));
}
