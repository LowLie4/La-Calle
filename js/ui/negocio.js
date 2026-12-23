// Qué texto, icono o nombre toca según la línea de negocio del local (restaurante o comercio). Sin DOM: lo usan los paneles,
// las reseñas, los eventos y el resumen de ausencia. Lo propio de cada línea vive en `T.negocio.<linea>` (js/textos.js);
// lo que no está allí vale lo de siempre (el restaurante), así que añadir una línea no obliga a repetirlo todo.
import { T } from '../textos.js';
import { idNegocio } from '../sim/datos/negocios.js';
import { LINEA_RESTAURANTE, LINEA_COMERCIO } from '../sim/datos/prestigio.js';
import { MEJORAS, ESTILOS } from '../sim/datos/mejoras.js';

/** Id de la línea de un local (o de un id de línea suelto): siempre uno de los registrados. */
export function idLinea(localOLinea) {
  if (typeof localOLinea === 'string') return Object.hasOwn(T.negocio, localOLinea) ? localOLinea : LINEA_RESTAURANTE;
  return idNegocio(localOLinea);
}

/** Textos propios de la línea del local (o del id de línea). */
export function textosDe(localOLinea) {
  return T.negocio[idLinea(localOLinea)];
}

export const esComercio = (local) => idNegocio(local) === LINEA_COMERCIO;

/** Nombre de una pestaña del panel en esta línea («Tienda» es «Muebles» en un comercio). */
export function nombrePestana(id, linea = LINEA_RESTAURANTE) {
  return textosDe(linea).pestanas?.[id] ?? T.pestanas[id];
}

/** Nombre corto de la pestaña para la barra del móvil. */
export function nombreCortoPestana(id, linea, porDefecto) {
  return textosDe(linea).pestanasCortas?.[id] ?? porDefecto;
}

/** Icono de una pestaña en esta línea. */
export function iconoPestanaDe(id, linea, porDefecto) {
  return textosDe(linea).iconosPestana?.[id] ?? porDefecto;
}

/** Nombre y descripción de una mejora en la línea del local (las siete comunes se llaman distinto en un comercio). */
export function datosMejora(id, local) {
  const m = MEJORAS[id];
  const t = textosDe(local).mejoras?.[id];
  return { nombre: t?.nombre ?? m.nombre, descripcion: t?.descripcion ?? m.descripcion };
}

/** Nombre de un estilo de decoración en la línea del local («taberna» es «De toda la vida» en un comercio). */
export function nombreEstilo(id, localOLinea) {
  return textosDe(localOLinea).estilos?.[id] ?? ESTILOS[id]?.nombre ?? '';
}

/** Nombre de un campo del Aspecto (los uniformes de sala y cocina cambian de nombre en un comercio). */
export function nombreCampoAspecto(campo, localOLinea) {
  return textosDe(localOLinea).aspecto?.campos?.[campo] ?? T.aspecto.campos[campo];
}

/** Nombre de una causa de queja o de reseña en esta línea. */
export function nombreCausaDe(causa, linea, porDefecto) {
  return textosDe(linea).causas?.[causa]?.nombre ?? porDefecto;
}

/** Icono de una causa de queja o de reseña en esta línea. */
export function iconoCausaDe(causa, linea, porDefecto) {
  return textosDe(linea).causas?.[causa]?.icono ?? porDefecto;
}

/** Nombre de una franja del reloj («🍽️ Comidas» en un restaurante, «🛒 Mediodía» en una tienda). */
export function nombreFranja(franja, localOLinea) {
  return textosDe(localOLinea).franjas?.[franja] ?? T.franjas[franja];
}

/**
 * Una categoría con su artículo: «el bar de barrio», «la tienda de barrio»; con `indefinido`, «un bar de barrio», «una tienda
 * de barrio». El género sale de T.generoCategoria (sin entrada, masculino).
 */
export function categoriaConArticulo(categoria, { indefinido = false } = {}) {
  const femenino = T.generoCategoria[categoria.id] === 'f';
  const articulo = indefinido ? (femenino ? 'una' : 'un') : (femenino ? 'la' : 'el');
  return `${articulo} ${categoria.nombre.toLowerCase()}`;
}
