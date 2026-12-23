// Clientes especiales (diseño y porqués, en docs/clientes-especiales.md; quiénes son, en datos/especiales.js).
//
// Cada día vienen a la calle uno, dos o tres por línea de negocio. Quién y a qué hora sale solo de la semilla de la partida y
// del día (se puede anunciar). Al llegar, cada uno elige un local abierto de su línea, se queda DURA_VISITA intervalos y, al
// irse, puntúa las tres cosas de su `prueba` tal como estén entonces. Si se va contento deja propina (y, según quién sea,
// fama o gente nueva); si no, una mala reseña. Quien vuelve contento varias veces seguidas se hace cliente fiel.
//
// La visita va aparte de los clientes de siempre: no ocupa plaza, no gasta del reparto de la demanda ni entra en las
// estadísticas del día. Así, mientras no haya una propina, nada cambia ni una milésima.
//
// Estado (campos opcionales, sin subir la versión: si no están, no hay especiales ni se hace una sola cuenta de más):
//   estado.barrio.especiales = { desde, enCurso: [{ id, linea, local, desde, fin }] }   // lo pone la acción estrenarEspeciales
//   local.especiales (de la PERSONA: se conserva al traspasar; los vecinos automáticos no llevan) = {
//     conocidos: { id: { veces, buenas, racha, mejor, primera, ultima, estrellas } },   // racha: buenas seguidas; primera y
//                                                                // ultima: intervalos; estrellas: las de la última visita
//     propinas,                                                  // céntimos que han dejado entre todos
//     promo?,                                                    // hasta qué intervalo atrae más por haberlo enseñado alguien
//     comentado?: { fama, hasta },                               // alguien importante habla de él: puntos de fama y hasta cuándo
//   }
// Y en lo que ya existía: entradas del registro { tipo: 'especial', id, estrellas, propina? } y reseñas con `especial` (y `falta`, el
// tipo de lo que más le ha fallado). Con generadores propios: no gasta números de ningún otro. Solo + − × ÷.
import { crearPrng, mezclarSemilla } from './prng.js';
import { datosNegocio, idNegocio } from './datos/negocios.js';
import { negocioDe } from './negocios/index.js';
import { PLATOS, platoDisponibleEnFranja } from './datos/platos.js';
import { LINEA_RESTAURANTE, LINEA_COMERCIO } from './datos/prestigio.js';
import {
  estadisticasLocal, exigenciaLocal, escalar, limitesCapacidad, multiplicadorLocal, precioReferencia,
} from './local.js';
import { pedidoMedio, factores, puntuacion } from './clientes.js';
import { anotarResenas, VARIANTES } from './resenas.js';
import { eventoDelDia } from './eventos.js';
import { presente, factorAusencia } from './ausencia.js';
import { diaDeIntervalo, minutoDelDia, franjaDeMinuto, INTERVALOS_POR_DIA } from './tiempo.js';
import { MAX_REGISTRO } from './bots.js';
import {
  ESPECIALES, especialesDe, DURA_VISITA, MAX_VISITAS_DIA, LOCALES_POR_VISITA, RACHA_FIEL, RACHA_FIEL_HABITUAL, DIAS_HABITUAL,
  PESO_PERSONA, PESO_NUEVO, PESO_FIEL, PROPINA_MINIMA, ATRACCION_PROMO, DURA_PROMO, DURA_COMENTARIO, ESTRELLAS_POR_ACIERTOS, ESTRELLAS_BUENA,
} from './datos/especiales.js';

const SAL_ESPECIALES = 0xe59ec1; // distingue estas semillas de las de los eventos, las misiones y las reseñas
const LINEAS_CON_ESPECIALES = [LINEA_RESTAURANTE, LINEA_COMERCIO]; // en este orden se recorren siempre; se añade por el final
const INTERVALOS_POR_HORA = INTERVALOS_POR_DIA / 24;

// ---------- Lecturas ----------

/** ¿Vienen clientes especiales a esta calle? */
export function hayEspeciales(estado) {
  return Boolean(estado?.barrio?.especiales);
}

/** Lo que recuerda un local de un personaje, o null si aún no ha venido. */
export function conocido(local, id) {
  return local?.especiales?.conocidos?.[id] ?? null;
}

/** Visitas buenas seguidas que necesita un personaje para hacerse cliente fiel. */
export function rachaParaFiel(personaje) {
  return personaje.habitual ? RACHA_FIEL_HABITUAL : RACHA_FIEL;
}

/** ¿Es ese personaje cliente fiel de este local? Deja de serlo en cuanto se va descontento una vez. */
export function esFiel(local, personaje) {
  return (conocido(local, personaje.id)?.racha ?? 0) >= rachaParaFiel(personaje);
}

/** Multiplicador de lo que atrae el local en el intervalo i porque alguien lo ha enseñado por ahí (intervalo.js); 1 si no. */
export function factorPromo(local, i) {
  return i < (local.especiales?.promo ?? 0) ? ATRACCION_PROMO : 1;
}

/**
 * La valoración media de los clientes de un intervalo tal como se cuenta por ahí: si alguien importante ha hablado del local
 * (la crítica, la alcaldesa…), unos puntos más o menos durante DURA_COMENTARIO. Es hacia donde va la fama (intervalo.js).
 */
export function mediaComentada(local, i, media) {
  const c = local.especiales?.comentado;
  if (!c || i >= c.hasta) return media;
  return Math.min(5, Math.max(1, media + c.fama));
}

/** Alguien importante ha hablado del local. Si aún se comenta algo de más peso, manda lo de antes. */
function comentar(local, i, fama) {
  const c = local.especiales.comentado;
  if (c && i < c.hasta && Math.abs(c.fama) > Math.abs(fama)) return;
  local.especiales.comentado = { fama, hasta: i + 1 + DURA_COMENTARIO };
}

// ---------- Quién viene cada día ----------

/** El evento de calle de un día: el que ya está puesto (hoy y mañana) o el que saldrá. */
function eventoDe(estado, dia) {
  const ev = estado.barrio?.evento;
  if (ev?.dia === dia) return ev.id;
  if (ev?.dia === dia - 1) return ev.proximo;
  return eventoDelDia(estado.semilla >>> 0, dia);
}

function horaDeLlegada(personaje, dia, azar) {
  const [desde, hasta] = personaje.horas;
  return dia * INTERVALOS_POR_DIA + Math.floor((desde + (hasta - desde) * azar) * INTERVALOS_POR_HORA);
}

/** El visitante de un hueco del día: uno que no esté en `yaVienen`, o null si no queda ninguno. */
function deHueco(estado, dia, linea, hueco, yaVienen, evento) {
  const lista = especialesDe(linea).filter((p) => !yaVienen.has(p.id));
  if (!lista.length) return null;
  const semilla = mezclarSemilla(mezclarSemilla((estado.semilla ^ SAL_ESPECIALES) >>> 0, dia >>> 0), LINEAS_CON_ESPECIALES.indexOf(linea) * 16 + hueco);
  const prng = crearPrng(semilla);
  let x = prng() * lista.reduce((a, p) => a + p.peso, 0);
  const azar = prng();
  // El día de su evento viene seguro, en el primer hueco (el crítico del «Crítico de paso» es siempre la misma persona).
  let elegido = hueco === 0 && evento ? lista.find((p) => p.evento === evento) : null;
  if (!elegido) {
    elegido = lista[lista.length - 1];
    for (const p of lista) { x -= p.peso; if (x < 0) { elegido = p; break; } }
  }
  return { id: elegido.id, linea, intervalo: horaDeLlegada(elegido, dia, azar) };
}

/**
 * Los especiales que vienen el día `dia` a los locales de una línea, por orden de llegada: [{ id, linea, intervalo, fijo? }].
 * Cuántos depende de los locales de la línea que haya ahora: si llega uno más, se añade un hueco y los otros no cambian.
 * `fijo`: un habitual que viene a su local de siempre (solo mira los locales en los que es cliente fiel).
 */
export function visitasDelDia(estado, dia, linea) {
  const locales = estado.locales.filter((l) => idNegocio(l) === linea);
  if (!locales.length) return [];
  const huecos = Math.min(MAX_VISITAS_DIA, 1 + Math.floor(locales.length / LOCALES_POR_VISITA));
  const evento = eventoDe(estado, dia);
  const vienen = new Set();
  const visitas = [];
  for (let h = 0; h < huecos; h++) {
    const v = deHueco(estado, dia, linea, h, vienen, evento);
    if (!v) break;
    vienen.add(v.id);
    visitas.push(v);
  }
  if (dia % DIAS_HABITUAL === 0) {
    especialesDe(linea).forEach((p, n) => {
      if (!p.habitual || vienen.has(p.id) || !locales.some((l) => !l.bot && esFiel(l, p))) return;
      const semilla = mezclarSemilla(mezclarSemilla((estado.semilla ^ SAL_ESPECIALES) >>> 0, dia >>> 0), 1024 + n);
      visitas.push({ id: p.id, linea, intervalo: horaDeLlegada(p, dia, crearPrng(semilla)()), fijo: true });
    });
  }
  return visitas.sort((a, b) => a.intervalo - b.intervalo);
}

// ---------- La prueba ----------

/** Precio medio de lo que hay a la venta a esa hora frente al de referencia (1: los de siempre); null si no hay nada. */
function precioRelativo(local, franja) {
  let n = 0, suma = 0;
  for (const id of datosNegocio(local).idsProductos) {
    const e = local.platos[id];
    if (!e?.desbloqueado || !e.activo || !seVende(local, id, franja)) continue;
    n += 1;
    suma += e.precio / precioReferencia(id, local);
  }
  return n > 0 ? suma / n : null;
}

/** ¿Se puede pedir ese producto a esa hora? (en una tienda se vende todo a cualquier hora) */
function seVende(local, id, franja) {
  return idNegocio(local) !== LINEA_RESTAURANTE || platoDisponibleEnFranja(PLATOS[id], franja);
}

/** Cada tipo de prueba: (x, p) → { ok, valor, meta }. x: lo que se mira del local; p: la entrada de `prueba`. */
const alMenos = (valor, meta) => ({ ok: valor !== null && valor >= meta, valor, meta });
const comoMucho = (valor, meta) => ({ ok: valor !== null && valor <= meta, valor, meta });
const PRUEBAS = {
  plato: (x, p) => alMenos(datosNegocio(x.local).idsProductos.filter((id) => {
    const e = x.local.platos[id];
    return e?.desbloqueado && e.activo && p.categorias.includes(PLATOS[id].categoria) && seVende(x.local, id, x.franja);
  }).length, p.cantidad),
  seccion: (x, p) => {
    let mejor = 0;
    for (const s of p.secciones) mejor = Math.max(mejor, x.pedido?.lleno?.[s] ?? 0); // 0–1: lo llena que se ve la balda
    return alMenos(mejor, 0.9);
  },
  espera: (x, p) => comoMucho(x.local.espera, p.max),
  rapidez: (x, p) => comoMucho(x.pedido?.preparacion ?? null, p.max),
  precio: (x, p) => {
    const r = precioRelativo(x.local, x.franja);
    return { ...comoMucho(r, p.max + 0.005), meta: p.max }; // medio punto de margen: los precios son céntimos enteros
  },
  calidad: (x, p) => alMenos(x.factores?.calidad ?? null, p.min),
  ambiente: (x, p) => alMenos((x.stats.ambiente * 100) / 40 / exigenciaLocal(x.local), p.min),
  fama: (x, p) => alMenos(x.local.fama, p.min),
  mesa: (x, p) => alMenos(x.stats.analisis.mesas.reduce((m, y) => (y.usable && y.plazas > m ? y.plazas : m), 0), p.plazas),
  terraza: (x) => alMenos(x.stats.analisis.plazasTerraza ?? 0, 1),
  limpieza: (x, p) => alMenos(negocioDe(x.local).holguraSanidad(limitesCapacidad(x.local, x.pedido?.preparacion ?? 8, x.stats.analisis), x.local, x.stats.analisis), p.min),
  tranquilo: (x, p) => alMenos(x.stats.analisis.agobio, p.min),
  objeto: (x, p) => alMenos(p.objetos.reduce((n, id) => n + (x.stats.analisis.colocados[id] ?? 0), 0), 1),
};
export const TIPOS_PRUEBA = Object.keys(PRUEBAS);

/**
 * Cómo saldría ahora la prueba de un personaje en un local, a la hora de `franja`: [{ tipo, ok, valor, meta }], en el orden
 * de su `prueba`. No cambia nada: es lo que enseña la interfaz antes de que venga y lo que decide la visita.
 */
export function pasarPrueba(local, personaje, franja, stats = estadisticasLocal(local)) {
  const pedido = pedidoMedio(local, personaje.perfil, franja, stats.calidad, false, stats);
  const x = { local, franja, stats, pedido, factores: pedido ? factores(local, personaje.perfil, franja, pedido, stats) : null };
  return personaje.prueba.map((p) => ({ tipo: p.tipo, ...PRUEBAS[p.tipo](x, p) }));
}

/** Estrellas (1–5) que da el resultado de una prueba. */
export function estrellasDePrueba(resultado) {
  return ESTRELLAS_POR_ACIERTOS[resultado.filter((r) => r.ok).length];
}

/** Franja del día en que llega una visita: en ella se mira qué hay a la venta. */
export const franjaDeVisita = (intervalo) => franjaDeMinuto(minutoDelDia(intervalo));

/** Propina que dejaría en este local con esas estrellas (céntimos), sin contar si el dueño está o no. */
export function propinaDe(local, personaje, estrellas) {
  if (estrellas < ESTRELLAS_BUENA) return 0;
  const minima = escalar(PROPINA_MINIMA, multiplicadorLocal(local));
  const entera = Math.max(minima, Math.floor(((local.stats?.ayer?.ingresos ?? 0) * personaje.propina) / 1000));
  return estrellas >= 5 ? entera : Math.floor(entera / 2);
}

// Causa de la reseña (claves de resenas.js) según lo que le ha fallado; la que no tenga su línea de negocio, 'calidad'.
const CAUSA = {
  espera: 'espera', rapidez: 'espera', precio: 'precio', tranquilo: 'agobio', mesa: 'agobio', limpieza: 'limpieza', seccion: 'surtido',
};

// ---------- La simulación (intervalo.js) ----------

function anotarVisita(local, id, i, estrellas) {
  local.especiales ??= { conocidos: {}, propinas: 0 };
  const c = (local.especiales.conocidos[id] ??= { veces: 0, buenas: 0, racha: 0, mejor: 0, primera: i, ultima: i, estrellas: 0 });
  const buena = estrellas >= ESTRELLAS_BUENA;
  c.veces += 1;
  if (buena) c.buenas += 1;
  c.racha = buena ? c.racha + 1 : 0;
  c.mejor = Math.max(c.mejor, estrellas);
  c.ultima = i;
  c.estrellas = estrellas;
}

/** Se acaba una visita: puntúa, deja lo que deja y se cuenta en la calle. Devuelve { id, estrellas, propina } o null. */
function despedir(estado, visita, d, i) {
  const personaje = ESPECIALES[visita.id];
  if (!personaje || !d || d.cerrado || idNegocio(d.local) !== visita.linea) return null; // ha cerrado o ya es otra cosa: se va sin más
  const { local, stats } = d;
  const resultado = pasarPrueba(local, personaje, franjaDeVisita(visita.desde), stats);
  const estrellas = estrellasDePrueba(resultado);
  let propina = local.bot ? 0 : propinaDe(local, personaje, estrellas); // en un vecino automático solo es noticia
  if (!presente(local, i)) propina = Math.floor((propina * factorAusencia(local)) / 100); // sin ti rinde como lo demás (ausencia.js)
  estado.registro.push({ intervalo: i, local: visita.local, tipo: 'especial', id: personaje.id, estrellas, ...(propina > 0 ? { propina } : {}) });
  if (estado.registro.length > MAX_REGISTRO) estado.registro.splice(0, estado.registro.length - MAX_REGISTRO);
  if (local.bot) return null;
  anotarVisita(local, personaje.id, i, estrellas);
  local.dinero += propina;
  local.especiales.propinas += propina;
  const buena = estrellas >= ESTRELLAS_BUENA;
  const cambio = !buena ? -personaje.famaMal : estrellas >= 5 ? personaje.fama : personaje.fama / 2;
  if (cambio !== 0) comentar(local, i, cambio);
  if (buena && personaje.promo) local.especiales.promo = i + 1 + DURA_PROMO;
  const falta = resultado.find((r) => !r.ok)?.tipo ?? null;
  const causa = CAUSA[falta] ?? 'calidad';
  const prng = crearPrng(mezclarSemilla(mezclarSemilla((estado.semilla ^ SAL_ESPECIALES) >>> 0, i >>> 0), 4096 + visita.local));
  const resena = {
    intervalo: i, estrellas, causa: buena ? 'todoBien' : datosNegocio(local).causasQueja.includes(causa) ? causa : 'calidad',
    frase: Math.floor(prng() * VARIANTES), autor: Math.floor(prng() * VARIANTES), especial: personaje.id,
    ...(falta ? { falta } : {}),
  };
  anotarResenas(local, [resena]);
  return { id: personaje.id, estrellas, propina, resena };
}

/** A qué local va un personaje que llega ahora: el índice, o null si no hay ninguno donde pedir algo. */
function elegirLocal(estado, visita, datos, i) {
  const personaje = ESPECIALES[visita.id];
  const franja = franjaDeVisita(visita.intervalo);
  const pesos = datos.map((d) => {
    const { local } = d;
    if (d.cerrado || idNegocio(local) !== visita.linea) return 0;
    if (visita.fijo && (local.bot || !esFiel(local, personaje))) return 0;
    let peso = puntuacion(local, personaje.perfil, franja, d.stats) * d.atraccion;
    if (local.bot) return peso;
    peso *= PESO_PERSONA;
    if (!conocido(local, personaje.id)) peso *= PESO_NUEVO;
    else if (esFiel(local, personaje)) peso *= PESO_FIEL;
    return peso;
  });
  const total = pesos.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return null;
  const semilla = mezclarSemilla(mezclarSemilla((estado.semilla ^ SAL_ESPECIALES) >>> 0, i >>> 0), 8192 + LINEAS_CON_ESPECIALES.indexOf(visita.linea));
  let x = crearPrng(semilla)() * total;
  let ultimo = null;
  for (let k = 0; k < pesos.length; k++) {
    if (!(pesos[k] > 0)) continue;
    ultimo = k;
    x -= pesos[k];
    if (x < 0) break;
  }
  return ultimo;
}

/**
 * Los especiales del intervalo i: se van los que acaban y entran los que llegan. Lo llama simularIntervalo al final, con lo
 * que ya ha calculado de cada local (`datos`: { local, cerrado?, stats, atraccion }) y los resultados del intervalo, donde
 * apunta `especiales` en los locales de personas que han despedido a alguno. Muta el estado.
 */
export function pasarEspeciales(estado, i, datos, resultados) {
  const b = estado.barrio.especiales;
  if (b.enCurso.length && b.enCurso.some((v) => v.fin <= i)) {
    const acaban = b.enCurso.filter((v) => v.fin <= i);
    b.enCurso = b.enCurso.filter((v) => v.fin > i);
    for (const v of acaban) {
      if (v.fin < i) continue; // la calle ha dormido o el local ha cerrado: hace rato que se fue
      const r = despedir(estado, v, datos[v.local], i);
      if (!r) continue;
      const { resena, ...cuenta } = r;
      (resultados[v.local].especiales ??= []).push(cuenta);
      (resultados[v.local].resenas ??= []).push(resena);
    }
  }
  const dia = diaDeIntervalo(i);
  for (const linea of LINEAS_CON_ESPECIALES) {
    for (const v of visitasDelDia(estado, dia, linea)) {
      if (v.intervalo !== i || b.enCurso.some((x) => x.id === v.id)) continue;
      const k = elegirLocal(estado, v, datos, i);
      if (k !== null) b.enCurso.push({ id: v.id, linea, local: k, desde: i, fin: i + DURA_VISITA });
    }
  }
}

// ---------- Acciones y cambios de la calle ----------

/**
 * Acción `estrenarEspeciales`: desde ahora vienen clientes especiales a la calle. La manda sola la web la primera vez que abre
 * una partida que no los tiene; repetirla no hace nada. Así, una partida guardada (o un servidor con una web antigua) no
 * cambia por su cuenta, y el navegador y el servidor empiezan en el mismo intervalo.
 */
export function estrenarEspeciales(local, accion, { estado, indice, intervalo } = {}) {
  if (!estado || !Number.isInteger(intervalo) || estado.locales[indice] !== local) return 'Ahora no se puede.';
  estado.barrio.especiales ??= { desde: intervalo, enCurso: [] };
  return null;
}

/** El local k cambia de manos (expulsion.js): quien estuviera de visita se va sin decir nada. Muta el estado. */
export function olvidarEnEspeciales(estado, k) {
  const b = estado.barrio.especiales;
  if (b?.enCurso.some((v) => v.local === k)) b.enCurso = b.enCurso.filter((v) => v.local !== k);
}
