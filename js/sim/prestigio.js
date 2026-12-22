// Prestigio: «Abrir un nuevo negocio». Al cumplir todas las misiones de la última categoría de una línea de negocio
// (hoy, el restaurante de lujo), la persona puede cerrar ese local y volver a empezar con estrellas de prestigio
// permanentes, que gasta en un árbol de mejoras (datos/prestigio.js). Cuanto más tarde en reabrir, más ingresos lleva
// el local final y más estrellas gana, con rendimientos decrecientes (raíz cuadrada): siempre hay que decidir si
// seguir un poco más o reabrir ya.
//
// Hoy el destino del prestigio es siempre el bar de barrio de la línea del restaurante (una vuelta más). La línea de
// comercio ya existe en la simulación, pero no se abre hasta la fase C5 (docs/comercio.md): entonces destinoPrestigio
// decidirá a qué línea se pasa; el resto del código ya lo lee de ahí.
//
// Todo es determinista: sumas, restas, multiplicaciones, divisiones y Math.sqrt (correctamente redondeada en
// cualquier motor), la misma cuenta en el navegador y en el servidor.
import { datosNegocio } from './datos/negocios.js';
import {
  ESTRELLAS_BASE, TOPE_VUELTA, FAMA_BONUS_DESDE, FAMA_BONUS_MAX, RESENAS_MINIMAS, LINEA_RESTAURANTE,
  MEJORAS_PRESTIGIO, prestigioInicial, prestigioDe, nivelPrestigio, valorPrestigio,
} from './datos/prestigio.js';
import { progresoMisiones } from './misiones.js';
import { analizarPlano } from './plano.js';
import { escalar, multiplicadorCostes, FAMA_INICIAL } from './local.js';

/** ¿Puede este local abrir un nuevo negocio? null si sí; si no, el motivo. */
export function motivoNoPrestigiar(local, analisis = analizarPlano(local)) {
  if (local.bot) return 'Los vecinos automáticos no abren negocios nuevos.';
  const { categorias, ultimaCategoria } = datosNegocio(local);
  if ((local.categoria ?? 0) < ultimaCategoria) {
    return `Podrás abrir un nuevo negocio cuando cumplas las misiones del ${categorias[ultimaCategoria].nombre.toLowerCase()}.`;
  }
  if (!progresoMisiones(local, analisis).every((m) => m.hecha)) return 'Te faltan misiones por cumplir.';
  return null;
}

/** Estrellas extra por el récord de fama del local: media estrella por décima por encima de 4,0 (hasta FAMA_BONUS_MAX). */
function bonusFama(local) {
  const fama = local.records?.mejorFama ?? 0;
  if (!(fama > FAMA_BONUS_DESDE)) return 0;
  // (+1e-9: que 4,1 − 4 = 0,0999… cuente como una décima entera; la misma cuenta en cualquier motor.)
  return Math.min(FAMA_BONUS_MAX, Math.floor((fama - FAMA_BONUS_DESDE) * 10 + 1e-9) / 2);
}

/**
 * Estrellas extra por las reseñas del local: con al menos RESENAS_MINIMAS, 2 con nota media ≥ 4 y 1 con nota ≥ 3,5
 * (un jugador razonable ronda el 3 en el lujo: hay que cuidar la clientela para llevarse este extra).
 */
function bonusResenas(local) {
  const o = local.opiniones;
  if (!o || !(o.total >= RESENAS_MINIMAS)) return 0;
  const media = o.sumaEstrellas / o.total;
  return media >= 4 ? 2 : media >= 3.5 ? 1 : 0;
}

/**
 * Estrellas que ganaría el local si abriera ahora un nuevo negocio, con el desglose (para la interfaz):
 * { total, base, raiz, fama, resenas, ingresos, tope }. `total` es el entero que se suma (con tope TOPE_VUELTA).
 */
export function estrellasPorPrestigio(local) {
  const ingresos = Math.max(0, Math.floor(local.stats?.ingresosTotales ?? 0));
  const raiz = Math.sqrt(ingresos / datosNegocio(local).escalaPrestigio);
  const fama = bonusFama(local);
  const resenas = bonusResenas(local);
  const sinTope = Math.floor(ESTRELLAS_BASE + raiz + fama + resenas);
  return { total: Math.min(TOPE_VUELTA, sinTope), base: ESTRELLAS_BASE, raiz, fama, resenas, ingresos, tope: sinTope >= TOPE_VUELTA };
}

/**
 * Cuántos ingresos más (céntimos) le faltan al local para ganar una estrella más al reabrir; null si ya está en
 * el tope. Solo para la interfaz («con X monedas más, ganarías una estrella más»).
 */
export function ingresosParaSiguiente(local) {
  const e = estrellasPorPrestigio(local);
  if (e.total >= TOPE_VUELTA) return null;
  const r = e.total + 1 - e.base - e.fama - e.resenas; // lo que tiene que dar la raíz
  if (!(r > 0)) return 0;
  const necesarios = Math.ceil(r * r * datosNegocio(local).escalaPrestigio) + 1;
  return Math.max(0, necesarios - e.ingresos);
}

/**
 * Adónde lleva el prestigio a este local: { linea, categoria }. Hoy, siempre al bar de barrio de la línea del
 * restaurante (una vuelta más). Aquí se decidirá el paso a la línea de comercio cuando exista.
 */
export function destinoPrestigio() {
  return { linea: LINEA_RESTAURANTE, categoria: 0 };
}

/** Estrellas que cuesta subir la mejora permanente `id` desde `nivel` (Infinity si ya está al máximo). */
export function costeMejoraPrestigio(id, nivel) {
  const m = MEJORAS_PRESTIGIO[id];
  return m && nivel < m.max ? m.costes[nivel] : Infinity;
}

/** Deja en el local un prestigio válido (lo crea si falta) y lo devuelve. Muta el local. */
export function asegurarPrestigio(local) {
  const p = local.prestigio ?? prestigioInicial();
  for (const k of ['estrellas', 'total', 'vueltas']) if (!Number.isInteger(p[k]) || p[k] < 0) p[k] = 0;
  if (!p.mejoras || typeof p.mejoras !== 'object') p.mejoras = {};
  local.prestigio = p;
  return p;
}

/**
 * Lo que da el prestigio a un local recién abierto (al prestigiar y al traspasar): más dinero (ahorros, escalados
 * con la categoría), más fama y el guiso de lentejas (o el primer proveedor) con el recetario. Sin prestigio no cambia
 * nada. Muta el local.
 */
export function aplicarApertura(nuevo) {
  if (!nuevo.prestigio) return;
  const ahorros = valorPrestigio(nuevo, 'ahorros');
  if (ahorros > 0) nuevo.dinero += escalar(ahorros, multiplicadorCostes({ linea: nuevo.linea, categoria: nuevo.categoria }));
  const fama = valorPrestigio(nuevo, 'fama_inicial');
  if (fama > 0) nuevo.fama = FAMA_INICIAL + fama / 100;
  // El recetario regala el guiso de lentejas; en un comercio, el primer proveedor (pasta y arroz).
  const regalo = nuevo.platos.guiso_lentejas ?? nuevo.platos.pasta_arroz;
  if (nivelPrestigio(nuevo, 'recetario') >= 1 && regalo) {
    regalo.desbloqueado = true;
    regalo.activo = true;
  }
}

/** Compra un nivel de la mejora permanente `id` con estrellas. Muta el local; null si va bien o el motivo. */
export function mejorarPrestigio(local, id) {
  if (local.bot) return 'Los vecinos automáticos no tienen prestigio.';
  if (typeof id !== 'string' || !Object.hasOwn(MEJORAS_PRESTIGIO, id)) return 'Esa mejora de prestigio no existe.';
  const p = asegurarPrestigio(local);
  const nivel = nivelPrestigio(local, id);
  if (nivel >= MEJORAS_PRESTIGIO[id].max) return 'Esa mejora ya está al máximo.';
  const coste = costeMejoraPrestigio(id, nivel);
  if (p.estrellas < coste) return 'No tienes estrellas de prestigio suficientes.';
  p.estrellas -= coste;
  p.mejoras[id] = nivel + 1;
  return null;
}

export { prestigioDe };
