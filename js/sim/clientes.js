// Cómo decide un cliente: qué pediría en un local y cuánto le atrae ese local.
// Lo que pide lo decide el negocio del local (negocios/); la puntuación y el reparto son comunes a todas las líneas.
// Solo operaciones exactas (+ − × ÷, sqrt): el resultado es idéntico en cualquier motor.
import { ESTILOS } from './datos/mejoras.js';
import { estadisticasLocal, visibilidad, multiplicadorLocal, exigenciaLocal } from './local.js';
import { negocioDe } from './negocios/index.js';

/** Factores de atracción que tienen todos los negocios (los demás los añade factoresExtra). */
const FACTORES_COMUNES = ['precio', 'calidad', 'rapidez', 'ambiente', 'fama'];

function acotar(x, min, max) {
  return Math.min(max, Math.max(min, x));
}

/**
 * Presupuesto de un perfil en un local: los clientes esperan pagar más en un local de más categoría, así que
 * su presupuesto (y el valor que dan a cada plato) escala con multiplicadorLocal.
 */
export function presupuestoEn(local, perfil) {
  return (perfil.presupuesto * multiplicadorLocal(local)) / 100;
}

/**
 * Pedido medio de un perfil en un local y franja: lo que se llevaría, según el negocio del local (en un restaurante,
 * la media de los platos ponderada por gusto y por lo asequibles que le resultan). null si no hay nada que pedir.
 * { precio, coste, calidad, valor, gusto, preparacion } y, con `conReparto`, `reparto`: [[id del plato, parte del
 * pedido (0–1)], …] (para contar raciones). stats: las estadísticas del local, si ya se tienen.
 */
export function pedidoMedio(local, perfil, franja, calidadMult = estadisticasLocal(local).calidad, conReparto = false, stats = null) {
  return negocioDe(local).pedidoMedio(local, perfil, franja, calidadMult, conReparto, stats);
}

/**
 * Factores de 0 a ~3 que el perfil pondera según sus pesos.
 * Exigencia (datos/categorias.js): en un local de más categoría los clientes esperan más calidad, más ambiente y
 * más fama, así que con el mismo montaje esos factores salen más bajos (se dividen por la exigencia). Como la
 * calidad y el ambiente también dan la valoración (y de ella sale la fama), allí cuesta más ganarse la fama.
 */
export function factores(local, perfil, franja, pedido, stats) {
  const x = pedido.precio / presupuestoEn(local, perfil);
  const exigencia = exigenciaLocal(local) / 100;
  const ratioFama = local.fama / 3;
  const afinidad = ESTILOS[local.estilo]?.afinidad[perfil.id] ?? 1;
  const f = {
    precio: x <= 1 ? 1.2 - 0.5 * x : 0.7 / (x * x),
    calidad: acotar((pedido.calidad / 50) * Math.sqrt(pedido.valor) / exigencia, 0.1, 3),
    rapidez: 1 / (1 + 0.6 * local.espera + pedido.preparacion / 30),
    ambiente: (stats.ambiente / 40) * afinidad / exigencia,
    fama: (ratioFama * ratioFama) / exigencia,
  };
  const { factoresExtra } = negocioDe(local);
  if (factoresExtra) Object.assign(f, factoresExtra(local, perfil, pedido, stats));
  return f;
}

/** Puntuación (≥ 0) de un local para un perfil en una franja. pedido: su pedidoMedio con esas stats, si ya se tiene. */
export function puntuacion(local, perfil, franja, stats = estadisticasLocal(local), pedido = pedidoMedio(local, perfil, franja, stats.calidad, false, stats)) {
  if (!pedido) return 0;
  const f = factores(local, perfil, franja, pedido, stats);
  const w = perfil.pesos;
  let sumaPesos = w.precio + w.calidad + w.rapidez + w.ambiente + w.fama;
  let suma = w.precio * f.precio + w.calidad * f.calidad + w.rapidez * f.rapidez
    + w.ambiente * f.ambiente + w.fama * f.fama;
  if (negocioDe(local).factoresExtra) {
    for (const k of Object.keys(f)) {
      if (FACTORES_COMUNES.includes(k)) continue;
      sumaPesos += w[k];
      suma += w[k] * f[k];
    }
  }
  const base = suma / sumaPesos;
  return base * (0.5 + pedido.gusto / 4) * visibilidad(local, franja);
}

/**
 * Reparto de la demanda entre locales y «comer en otra parte».
 * Cuota proporcional al cubo de la puntuación: premia ser mejor sin que el líder se lo lleve todo.
 * opcionesFuera: cuántas «otras partes» compiten (una por local de la calle).
 */
export function cuotas(puntuaciones, puntuacionFuera, opcionesFuera = 1) {
  const cubos = puntuaciones.map((s) => s * s * s);
  const total = cubos.reduce((a, b) => a + b, 0) + opcionesFuera * puntuacionFuera * puntuacionFuera * puntuacionFuera;
  return cubos.map((c) => (total > 0 ? c / total : 0));
}
