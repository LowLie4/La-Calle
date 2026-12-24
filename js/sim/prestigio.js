// Prestigio: «Abrir un nuevo negocio». Al cumplir todas las misiones de la última categoría de una línea de negocio
// (el restaurante de lujo o el supermercado), la persona puede cerrar ese local y volver a empezar con estrellas de prestigio
// permanentes, que gasta en el árbol de habilidades (datos/prestigio.js, docs/arbol-prestigio.md). Cuanto más tarde en reabrir, más ingresos lleva
// el local final y más estrellas gana, con rendimientos decrecientes (raíz cuadrada): siempre hay que decidir si
// seguir un poco más o reabrir ya.
//
// Adónde se va (docs/comercio.md, 7.1): la primera vez, siempre a la tienda de barrio de la línea de comercio, también
// quien ya lleve varias vueltas de restaurante. Desde que se termina el comercio una vez, la persona elige cada vez en qué
// línea abre (campo `linea` de la acción). Quién ha terminado qué sale del historial: no hay estado nuevo.
//
// Todo es determinista: sumas, restas, multiplicaciones, divisiones y Math.sqrt (correctamente redondeada en
// cualquier motor), la misma cuenta en el navegador y en el servidor.
import { datosNegocio, idNegocio } from './datos/negocios.js';
import {
  ESTRELLAS_BASE, TOPE_VUELTA, FAMA_BONUS_DESDE, FAMA_BONUS_MAX, RESENAS_MINIMAS, LINEAS, LINEA_COMERCIO, lineaDe,
  MEJORAS_PRESTIGIO, IDS_ARBOL, RAMAS, prestigioInicial, prestigioDe, nivelPrestigio, valorPrestigio, vueltasDe, estrellasGastadas,
  textosMejoraPrestigio,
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
 * ¿Ha terminado esta persona la línea de negocio `linea` alguna vez? Lo dice su historial (un local de esa línea que cerró
 * con estrellas; sin el campo `linea`, un restaurante) o el local de ahora, si es de esa línea y ya puede prestigiar.
 */
export function lineaCompletada(local, linea) {
  if ((local.historial ?? []).some((h) => h.estrellas !== undefined && lineaDe(h) === linea)) return true;
  return idNegocio(local) === linea && motivoNoPrestigiar(local) === null;
}

/** ¿Elige la persona en qué línea abre su próximo negocio? Desde que ha terminado el comercio; antes, no hay elección. */
export function puedeElegirLinea(local) {
  return lineaCompletada(local, LINEA_COMERCIO);
}

const existeLinea = (linea) => typeof linea === 'string' && Object.hasOwn(LINEAS, linea);

/** ¿Se puede pedir esta línea al prestigiar? null si sí (o si no se pide ninguna: undefined); si no, el motivo. */
export function motivoNoElegirLinea(local, linea) {
  if (linea === undefined) return null;
  if (!existeLinea(linea)) return 'Esa línea de negocio no existe.';
  if (!puedeElegirLinea(local)) return 'Todavía no puedes elegir: tu próximo negocio será una tienda de barrio.';
  return null;
}

/**
 * Adónde lleva el prestigio a este local: { linea, categoria }. Hasta terminar el comercio una vez, a la tienda de barrio,
 * esté donde esté. Después, a la línea `elegida` o, sin elegir (o si no existe), a la otra. La acción rechaza antes las
 * elecciones que no valen (motivoNoElegirLinea); aquí nunca falla, para que la interfaz pueda preguntar sin miedo.
 */
export function destinoPrestigio(local, elegida = null) {
  if (!puedeElegirLinea(local)) return { linea: LINEA_COMERCIO, categoria: 0 };
  const actual = idNegocio(local);
  return { linea: existeLinea(elegida) ? elegida : Object.keys(LINEAS).find((id) => id !== actual), categoria: 0 };
}

/**
 * Texto de la novedad de la calle cuando un prestigio cambia de línea («Marta cierra su restaurante de lujo y abre una tienda
 * de barrio 🏪.»), o null si la entrada no es de esas (una vuelta más en la misma línea). `r`: la entrada del registro, con
 * la línea nueva en `id` y la que se deja en `de`.
 */
export function textoCambioDeLinea(nombre, r) {
  if (r?.tipo !== 'prestigio' || !existeLinea(r.de) || !existeLinea(r.id)) return null;
  const antes = datosNegocio({ linea: r.de });
  const [ahora] = datosNegocio({ linea: r.id }).categorias;
  const un = r.id === LINEA_COMERCIO ? 'una' : 'un';
  return `${nombre} cierra su ${antes.categorias[antes.ultimaCategoria].nombre.toLowerCase()} y abre ${un} ${ahora.nombre.toLowerCase()} ${ahora.icono}.`;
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

/**
 * ¿Puede este local comprar el siguiente nivel del nodo `id`? null si sí; si no, el primer motivo, siempre en el mismo orden. No
 * cambia nada: la usan la acción (en el navegador y en el servidor) y la vista del árbol para pintar cada nodo. El requisito solo
 * se mira al comprar: un nodo ya comprado funciona siempre.
 */
export function motivoNoMejorar(local, id) {
  if (local.bot) return 'Los vecinos automáticos no tienen prestigio.';
  if (typeof id !== 'string' || !Object.hasOwn(MEJORAS_PRESTIGIO, id)) return 'Esa mejora de prestigio no existe.';
  const m = MEJORAS_PRESTIGIO[id];
  const nivel = nivelPrestigio(local, id);
  if (nivel >= m.max) return 'Esa mejora ya está al máximo.';
  const falta = motivoBloqueado(local, id);
  if (falta) return falta;
  if (!(prestigioDe(local).estrellas >= m.costes[nivel])) return 'No tienes estrellas de prestigio suficientes.';
  return null;
}

/** Lo que le falta al nodo `id` para poder comprarse, sin mirar las estrellas que se tienen (null: nada). */
export function motivoBloqueado(local, id) {
  const { listo, exige, enRama, rama } = MEJORAS_PRESTIGIO[id];
  if (listo === false) return 'Muy pronto.';
  if (exige && nivelPrestigio(local, exige[0]) < exige[1]) {
    return `Antes necesitas ${textosMejoraPrestigio(exige[0], lineaDe(local)).nombre} (nivel ${exige[1]}).`;
  }
  const faltan = enRama ? enRama - estrellasGastadas(local, rama) : 0;
  if (faltan > 0) return `Gasta ${faltan} ${faltan === 1 ? 'estrella' : 'estrellas'} más en la rama ${RAMAS.find((r) => r.id === rama).nombre}.`;
  return null;
}

/** Compra un nivel del nodo `id` con estrellas. Muta el local; null si va bien o el motivo. */
export function mejorarPrestigio(local, id) {
  if (!local.bot && typeof id === 'string' && Object.hasOwn(MEJORAS_PRESTIGIO, id)) asegurarPrestigio(local);
  const motivo = motivoNoMejorar(local, id);
  if (motivo) return motivo;
  const p = local.prestigio;
  const nivel = nivelPrestigio(local, id);
  p.estrellas -= costeMejoraPrestigio(id, nivel);
  p.mejoras[id] = nivel + 1;
  return null;
}

/**
 * Con qué se pueden repartir de nuevo las estrellas: 'fin' (la vez que da cada vuelta, cuando ya se puede abrir un negocio
 * nuevo), 'comodin' (una vez en toda la partida, en cualquier momento) o null. Primero, la de la vuelta: el comodín se guarda.
 * No se puede siempre porque «Ahorros», «Buena fama» y el recetario solo actúan al abrir: habría que moverlos en cada local.
 */
export function modoReinicio(local) {
  const { reinicio } = prestigioDe(local);
  if (reinicio?.vuelta !== vueltasDe(local) && motivoNoPrestigiar(local) === null) return 'fin';
  return reinicio?.comodin === true ? null : 'comodin';
}

/** ¿Se puede repartir de nuevo el árbol? null si sí; si no, el motivo. No cambia nada. */
export function motivoNoReiniciar(local) {
  if (local.bot) return 'Los vecinos automáticos no tienen prestigio.';
  if (estrellasGastadas(local) === 0) return 'No tienes nada que reiniciar.';
  if (modoReinicio(local)) return null;
  return motivoNoPrestigiar(local) === null
    ? 'Ya has repartido tus estrellas en esta vuelta: podrás hacerlo otra vez al terminar la próxima.'
    : 'Podrás repartir de nuevo tus estrellas cuando termines esta vuelta.';
}

/**
 * Acción `reiniciarArbol`: devuelve todas las estrellas gastadas y deja el árbol vacío. Las ganadas en total y las vueltas no
 * cambian, así que los exclusivos siguen abiertos. Los ids que este código no conozca se quedan como están. Muta el local; null
 * si va bien o el motivo.
 */
export function reiniciarArbol(local) {
  const motivo = motivoNoReiniciar(local);
  if (motivo) return motivo;
  const modo = modoReinicio(local);
  const p = asegurarPrestigio(local);
  p.estrellas += estrellasGastadas(local);
  p.mejoras = Object.fromEntries(Object.entries(p.mejoras).filter(([id]) => !IDS_ARBOL.includes(id)));
  p.reinicio = modo === 'fin' ? { ...p.reinicio, vuelta: p.vueltas } : { ...p.reinicio, comodin: true };
  return null;
}

export { prestigioDe };
