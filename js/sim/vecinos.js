// Buen vecino: recomendar y aliarse con otro jugador de la calle (docs/sabotaje.md, secciones 7.1 y 15; datos, en
// datos/vecinos.js). Echar una mano está en sabotajes.js, porque arregla uno; espiar la carta es solo interfaz.
//
// Estado (campos opcionales, sin subir la versión: si no existen, nadie ha hecho nada; léanse siempre con `?.`):
//   estado.barrio.alianzas = [{ a, b, desde, fin, rompe? }]   // a: quien la propuso; b: quien aceptó (índices). fin: null, o el
//                                                             // intervalo en que acaba desde que `rompe` avisó
//   local.vecindad (de la PERSONA: se conserva al traspasar) = {
//     recomienda?: { a, intervalo }, recomendado?: { por, intervalo },   // la última hecha y la última recibida
//     propuesta?: { a, intervalo }, propuso?,                            // la que espera respuesta; cuándo hizo la última
//     rechazo?: { a, intervalo }, esperaAlianza?,                        // el último «no»; hasta cuándo no puede tener otra
//     mano?: { veces, ultima },                                          // ayudas que han contado (sabotajes.js, echarMano)
//   }
//
// No depende de la regla de los sabotajes: son buenas acciones y no molestan a nadie. Todo es determinista y sin azar.
import {
  ATRACCION_RECOMENDAR, DURA_RECOMENDACION, ESPERA_RECOMENDAR, ESPERA_RECOMENDADO, ATRACCION_ALIANZA, PREAVISO_ALIANZA,
  ESPERA_ALIANZA, DURA_PROPUESTA, ESPERA_PROPUESTA, ESPERA_RECHAZO, PASOS_ALIANZA,
} from './datos/vecinos.js';
import { idNegocio } from './datos/negocios.js';
import { LINEA_RESTAURANTE } from './datos/prestigio.js';
import { MS_POR_INTERVALO } from './tiempo.js';

/**
 * ¿Admite este local tratos entre vecinos? Solo los de personas y solo los restaurantes (hoy, todos): es el único sitio que
 * hay que tocar cuando haya otras líneas de negocio.
 */
export function admiteVecindad(local) {
  return Boolean(local) && !local.bot && idNegocio(local) === LINEA_RESTAURANTE;
}

/** local.vecindad, creándolo si aún no existe. Muta el local. */
export function asegurarVecindad(local) {
  local.vecindad ??= {};
  return local.vecindad;
}

const minutos = (intervalos) => `${Math.ceil((intervalos * MS_POR_INTERVALO) / 60000)} min`;

// ---------- Lecturas ----------

/** La alianza en pie del local k en el intervalo i (también la que ya tiene fecha de fin), o null. */
export function alianzaDe(estado, k, i) {
  for (const x of estado?.barrio?.alianzas ?? []) {
    if ((x.a === k || x.b === k) && (x.fin === null || i < x.fin)) return x;
  }
  return null;
}

/** Índice del aliado del local k, o null. */
export function aliadoDe(estado, k, i) {
  const x = alianzaDe(estado, k, i);
  return x ? (x.a === k ? x.b : x.a) : null;
}

/** ¿Son aliados los locales k y otro? (mientras dure, no se pueden gastar bromas) */
export function sonAliados(estado, k, otro, i) {
  const x = alianzaDe(estado, k, i);
  return x !== null && (x.a === otro || x.b === otro);
}

/** Índice del local al que `local` ha propuesto una alianza que sigue esperando respuesta, o null. */
export function propuestaDe(local, i) {
  const p = local?.vecindad?.propuesta;
  return p && i < p.intervalo + DURA_PROPUESTA ? p.a : null;
}

const recomendacionViva = (r, i) => Boolean(r) && i >= r.intervalo && i < r.intervalo + DURA_RECOMENDACION;

/** ¿Está el local atrayendo más gente ahora por una recomendación, hecha o recibida? */
export function recomendacionActiva(local, i) {
  const v = local?.vecindad;
  return Boolean(v) && (recomendacionViva(v.recomienda, i) || recomendacionViva(v.recomendado, i));
}

/**
 * Multiplicador de lo que atrae el local k por sus buenas relaciones (intervalo.js): 1 si no tiene ninguna. No se acumulan
 * varias recomendaciones; una recomendación y una alianza, sí. No lee nada de lo que vistaVecindad oculta a los demás.
 */
export function factorVecindad(estado, local, k, i) {
  if (!admiteVecindad(local)) return 1;
  let factor = recomendacionActiva(local, i) ? ATRACCION_RECOMENDAR : 1;
  const aliado = aliadoDe(estado, k, i);
  if (aliado !== null && admiteVecindad(estado.locales[aliado])) factor *= ATRACCION_ALIANZA;
  return factor;
}

/** Lo que otro jugador (índice `quien`) puede ver de local.vecindad: una propuesta, solo si es para él, y ningún «no». */
export function vistaVecindad(vecindad, quien) {
  const { propuesta, propuso, rechazo, ...visible } = vecindad;
  return propuesta && propuesta.a === quien ? { ...visible, propuesta } : visible;
}

// ---------- Validación (en el navegador, para apagar botones, y en el servidor) ----------

/** Lo común a todos los tratos: que el otro exista y que los dos sean de jugadores distintos. */
export function motivoNoVecino(estado, de, a) {
  const otro = Number.isInteger(a) && a >= 0 ? estado.locales[a] : undefined;
  if (!otro || !estado.locales[de]) return 'Ese local no existe.';
  if (a === de || !admiteVecindad(estado.locales[de]) || !admiteVecindad(otro)) return 'Solo se puede con otro jugador.';
  return null;
}

/** ¿Puede `de` recomendar a `a` en el intervalo i? null si puede; si no, el motivo. No muta nada. */
export function motivoNoRecomendar(estado, de, a, i) {
  const motivo = motivoNoVecino(estado, de, a);
  if (motivo) return motivo;
  const mia = estado.locales[de].vecindad?.recomienda;
  if (mia && i < mia.intervalo + ESPERA_RECOMENDAR) {
    return `Ya has recomendado a alguien hace poco: espera ${minutos(mia.intervalo + ESPERA_RECOMENDAR - i)}.`;
  }
  const otro = estado.locales[a];
  if (i >= (otro.abiertoHasta ?? Infinity)) return 'Ahora tiene el local cerrado.';
  const suya = otro.vecindad?.recomendado;
  if (suya && i < suya.intervalo + ESPERA_RECOMENDADO) return 'Ya lo han recomendado hace poco: prueba más tarde.';
  return null;
}

/** ¿Puede `de` dar ese paso de una alianza con `a`? null si puede; si no, el motivo. No muta nada. */
export function motivoNoAlianza(estado, de, paso, a, i) {
  if (typeof paso !== 'string' || !PASOS_ALIANZA.includes(paso)) return 'Ese paso no existe.';
  const motivo = motivoNoVecino(estado, de, a);
  if (motivo) return motivo;
  const yo = estado.locales[de];
  const otro = estado.locales[a];
  if (paso === 'romper') {
    if (!sonAliados(estado, de, a, i)) return 'No sois aliados.';
    return alianzaDe(estado, de, i).fin === null ? null : 'La alianza ya se está acabando.';
  }
  if (paso === 'retirar') return propuestaDe(yo, i) === a ? null : 'No le has propuesto ninguna alianza.';
  if (paso === 'rechazar') return propuestaDe(otro, i) === de ? null : 'Esa propuesta ya no está.';
  if (paso === 'aceptar' && propuestaDe(otro, i) !== de) return 'Esa propuesta ya no está.';
  // Proponer y aceptar: los dos tienen que estar libres.
  if (sonAliados(estado, de, a, i)) return 'Ya sois aliados.';
  if (alianzaDe(estado, de, i)) return 'Ya tienes una alianza: solo puede haber una.';
  if (alianzaDe(estado, a, i)) return 'Ya tiene una alianza con otro vecino.';
  const espera = (yo.vecindad?.esperaAlianza ?? 0) - i;
  if (espera > 0) return `Has roto una alianza hace poco: espera ${minutos(espera)}.`;
  if (i < (otro.vecindad?.esperaAlianza ?? 0)) return 'Ha roto una alianza hace poco: todavía no puede tener otra.';
  if (paso === 'aceptar') return null;
  if (propuestaDe(otro, i) === de) return 'Ya te lo ha propuesto: solo tienes que aceptar.';
  if (propuestaDe(yo, i) !== null) return 'Ya tienes una propuesta esperando respuesta.';
  const { rechazo, propuso } = yo.vecindad ?? {};
  if (rechazo && rechazo.a === a && i < rechazo.intervalo + ESPERA_RECHAZO) {
    return `Te ha dicho que no hace poco: espera ${minutos(rechazo.intervalo + ESPERA_RECHAZO - i)}.`;
  }
  if (propuso !== undefined && i < propuso + ESPERA_PROPUESTA) {
    return `Acabas de hacer otra propuesta: espera ${minutos(propuso + ESPERA_PROPUESTA - i)}.`;
  }
  return null;
}

/**
 * Al pasar a una línea sin tratos entre vecinos (un comercio), se cierra lo que la persona tuviera a medias: su alianza y las
 * propuestas suyas y las que le habían hecho. Si no, su aliado no podría romperla (ya no es un vecino con el que tratar) ni
 * tener otra mientras dure el comercio. No castiga a nadie con esperas. Muta el estado.
 */
export function cerrarTratos(estado, indice) {
  const { alianzas } = estado.barrio;
  if (alianzas?.some((x) => x.a === indice || x.b === indice)) estado.barrio.alianzas = alianzas.filter((x) => x.a !== indice && x.b !== indice);
  estado.locales.forEach((l, k) => {
    if (l.vecindad?.propuesta && (k === indice || l.vecindad.propuesta.a === indice)) delete l.vecindad.propuesta;
  });
}

// ---------- Acciones (acciones.js) ----------

/** ¿Trae la acción la calle entera y de verdad? (los vecinos automáticos las lanzan sin contexto) */
export function contextoDeCalle(local, { estado, indice, intervalo } = {}) {
  return Boolean(estado) && Number.isInteger(intervalo) && estado.locales[indice] === local;
}

/** Acción `recomendar` { objetivo (índice del local) }: gratis; los dos atraen algo más de gente un rato. */
export function recomendar(local, { objetivo } = {}, contexto = {}) {
  if (!contextoDeCalle(local, contexto)) return 'Ahora no se puede recomendar a nadie.';
  const { estado, indice, intervalo: i } = contexto;
  const motivo = motivoNoRecomendar(estado, indice, objetivo, i);
  if (motivo) return motivo;
  asegurarVecindad(local).recomienda = { a: objetivo, intervalo: i };
  asegurarVecindad(estado.locales[objetivo]).recomendado = { por: indice, intervalo: i };
  return null;
}

/**
 * Acción `alianza` { paso: 'proponer' | 'retirar' | 'aceptar' | 'rechazar' | 'romper', objetivo (índice del otro) }.
 * Romperla avisa: sigue en pie PREAVISO_ALIANZA intervalos más, y quien la rompe espera además ESPERA_ALIANZA para otra.
 */
export function alianza(local, { paso, objetivo } = {}, contexto = {}) {
  if (!contextoDeCalle(local, contexto)) return 'Ahora no se puede hablar de alianzas.';
  const { estado, indice, intervalo: i } = contexto;
  const motivo = motivoNoAlianza(estado, indice, paso, objetivo, i);
  if (motivo) return motivo;
  const mia = asegurarVecindad(local);
  if (paso === 'proponer') {
    mia.propuesta = { a: objetivo, intervalo: i };
    mia.propuso = i;
    return null;
  }
  if (paso === 'retirar') {
    delete mia.propuesta;
    return null;
  }
  if (paso === 'romper') {
    const x = alianzaDe(estado, indice, i);
    x.fin = i + PREAVISO_ALIANZA;
    x.rompe = indice;
    mia.esperaAlianza = x.fin + ESPERA_ALIANZA;
    return null;
  }
  const suya = asegurarVecindad(estado.locales[objetivo]);
  delete suya.propuesta;
  if (paso === 'rechazar') {
    suya.rechazo = { a: indice, intervalo: i };
    return null;
  }
  delete mia.propuesta; // si yo se lo había propuesto a otro, ya no puede ser
  const enPie = (estado.barrio.alianzas ?? []).filter((x) => x.fin === null || i < x.fin);
  estado.barrio.alianzas = [...enPie, { a: objetivo, b: indice, desde: i, fin: null }];
  return null;
}

// ---------- Alguien deja la calle ----------

/**
 * El jugador del local k se va (expulsion.js): se acaban sus alianzas y las propuestas que esperaban su respuesta, sin esperas
 * para el otro, y nadie guarda ya nada que apunte a su sitio, que será de otro (`null`: alguien que ya no está). Muta el estado.
 */
export function olvidarEnVecindad(estado, k) {
  const { alianzas } = estado.barrio;
  if (alianzas) estado.barrio.alianzas = alianzas.filter((x) => x.a !== k && x.b !== k);
  estado.locales.forEach((l, n) => {
    const v = l.vecindad;
    if (n === k || !v) return;
    if (v.propuesta?.a === k) {
      delete v.propuesta;
      delete v.propuso;
    }
    if (v.rechazo?.a === k) delete v.rechazo;
    if (v.recomienda?.a === k) v.recomienda.a = null; // lo que atrae de más, y la espera, siguen su curso
    if (v.recomendado?.por === k) v.recomendado.por = null;
  });
}
