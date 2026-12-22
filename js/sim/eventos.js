// Eventos de calle (catálogo en datos/eventos.js): cada día de juego (diaDeIntervalo, el mismo día de las misiones
// diarias) puede pasar algo que afecta a todos los locales de la calle a la vez.
//
// El evento de un día sale solo de la semilla de la partida (la de la calle) y del número de día, con el generador
// repetible: el navegador, el servidor y cualquier local de la calle sacan exactamente el mismo. Así se puede
// anunciar el de mañana (la víspera) sin guardar nada más.
//
// Estado: estado.barrio.evento = { dia, id, proximo }  (id y proximo: id del evento o null si es un día normal).
// Se rota dentro de simularIntervalo al empezar cada día, como el relevo de stats.hoy.
// Solo operaciones exactas (+ − × ÷).
import { crearPrng, mezclarSemilla } from './prng.js';
import { EVENTOS, IDS_EVENTOS, PROB_EVENTO } from './datos/eventos.js';
import { IDS_PERFILES } from './datos/perfiles.js';
import { DATOS_NEGOCIOS } from './datos/negocios.js';
import { LINEA_RESTAURANTE } from './datos/prestigio.js';

const SAL_EVENTOS = 0xe7e470; // distingue esta semilla de la de las misiones, las reseñas y la variación del día

/** Id del evento del día `dia` en la calle de semilla `semilla`, o null si es un día normal. */
export function eventoDelDia(semilla, dia) {
  const r = crearPrng(mezclarSemilla((semilla ^ SAL_EVENTOS) >>> 0, dia >>> 0));
  if (r() * 100 >= PROB_EVENTO) return null;
  let total = 0;
  for (const id of IDS_EVENTOS) total += EVENTOS[id].peso;
  let x = r() * total;
  for (const id of IDS_EVENTOS) {
    x -= EVENTOS[id].peso;
    if (x < 0) return id;
  }
  return IDS_EVENTOS[IDS_EVENTOS.length - 1];
}

/** Estado del evento de un día: el de hoy y el anunciado para mañana. */
export function estadoEvento(semilla, dia) {
  return { dia, id: eventoDelDia(semilla, dia), proximo: eventoDelDia(semilla, dia + 1) };
}

/** Pone al día estado.barrio.evento para el día `dia` (si ya lo está, no cambia nada). Devuelve el evento. */
export function asegurarEvento(estado, dia) {
  if (!estado.barrio) estado.barrio = { fama: 1 };
  const ev = estado.barrio.evento;
  if (!ev || ev.dia !== dia) estado.barrio.evento = estadoEvento(estado.semilla >>> 0, dia);
  return estado.barrio.evento;
}

/** Datos del catálogo del evento de hoy (o null en un día normal). */
export function eventoActual(estado) {
  const id = estado?.barrio?.evento?.id;
  return id ? EVENTOS[id] ?? null : null;
}

// ---------- Efectos ----------
// El evento es de toda la calle, pero cada línea de negocio puede notarlo a su manera: si la entrada del catálogo
// tiene un campo con el id de la línea, esos efectos sustituyen a `efectos` en sus locales.
// Sin evento, cada línea recibe siempre el mismo objeto neutro, así que un día normal no cambia nada de la simulación.
const neutros = new Map();
const cachePerfiles = new Map(); // `linea:id` → perfiles

function neutro(linea) {
  if (!neutros.has(linea)) neutros.set(linea, { id: null, efectos: {}, perfiles: DATOS_NEGOCIOS[linea].perfiles });
  return neutros.get(linea);
}

/** Perfiles de cliente del día: los de siempre con lo que cambia el evento (presupuesto, gustos, prisa, abandono). */
function perfilesConEvento(id, ef, linea) {
  const clave = `${linea}:${id}`;
  if (cachePerfiles.has(clave)) return cachePerfiles.get(clave);
  const base = DATOS_NEGOCIOS[linea].perfiles;
  const cambia = ef.presupuesto || ef.gustos || ef.rapidez || ef.abandono;
  let perfiles = base;
  if (cambia) {
    perfiles = {};
    for (const pid of IDS_PERFILES) {
      const p = base[pid];
      const gustos = { ...p.gustos };
      for (const [cat, suma] of Object.entries(ef.gustos ?? {})) gustos[cat] = (gustos[cat] ?? 0) + suma;
      perfiles[pid] = {
        ...p,
        presupuesto: p.presupuesto * (ef.presupuesto?.[pid] ?? 1),
        abandono: Math.min(0.9, p.abandono * (ef.abandono ?? 1)),
        pesos: { ...p.pesos, rapidez: p.pesos.rapidez * (ef.rapidez ?? 1) },
        gustos,
      };
    }
  }
  cachePerfiles.set(clave, perfiles);
  return perfiles;
}

/** Lo que necesita la simulación del evento de hoy en los locales de una línea: { id, efectos, perfiles }. */
export function efectosDelDia(id, linea = LINEA_RESTAURANTE) {
  const e = id ? EVENTOS[id] : null;
  if (!e) return neutro(linea);
  const efectos = e[linea] ?? e.efectos;
  return { id, efectos, perfiles: perfilesConEvento(id, efectos, linea) };
}

/** Multiplicador de los paseantes de un perfil en una franja. */
export function factorDemanda(ev, franja, idPerfil) {
  const ef = ev.efectos;
  return (ef.demanda ?? 1) * (ef.franjas?.[franja] ?? 1) * (ef.perfiles?.[idPerfil] ?? 1);
}

/** Plazas de terraza que no se usan hoy (la lluvia). */
export function plazasPerdidas(ev, analisis) {
  const t = ev.efectos.terraza;
  return t === undefined ? 0 : (analisis.plazasTerraza ?? 0) * (1 - t);
}

/** Análisis del plano con lo que cambia el evento (con lluvia, menos plazas usables). Sin cambios, el mismo objeto. */
export function analisisConEvento(ev, analisis) {
  const perdidas = plazasPerdidas(ev, analisis);
  return perdidas > 0 ? { ...analisis, plazas: analisis.plazas - perdidas } : analisis;
}

/** Multiplicador de lo que atrae un local hoy, según cómo está montado (barra, terraza, cámara, fama). */
export function factorAtraccion(ev, local, analisis) {
  const a = ev.efectos.atraccion;
  if (!a) return 1;
  let f = 1;
  const plazas = analisis.plazas;
  if (a.barra) f *= 1 + (a.barra * (plazas > 0 ? (analisis.plazasBarra ?? 0) / plazas : 0));
  if (a.interior !== undefined || a.terraza !== undefined) {
    // Parte del local que está fuera: las plazas de terraza o, en un comercio (sin plazas), los puestos de la acera.
    f *= (a.interior ?? 1) + (a.terraza ?? 0) * (plazas > 0 ? (analisis.plazasTerraza ?? 0) / plazas : analisis.parteAcera ?? 0);
  }
  if (a.sinCamara !== undefined || a.conCamara !== undefined) f *= analisis.camaras > 0 ? a.conCamara ?? 1 : a.sinCamara ?? 1;
  if (a.famaDesde !== undefined && local.fama >= a.famaDesde) f *= a.fama ?? 1;
  return f;
}

/** Multiplicador de lo que resta la espera a la valoración. */
export function factorEspera(ev) {
  return ev.efectos.espera ?? 1;
}

/** Multiplicador del coste de los ingredientes. */
export function factorCoste(ev) {
  return ev.efectos.coste ?? 1;
}

/**
 * Inspección de sanidad: holgura del fregado frente al resto del local (fregado / mínimo de mesas, cocina y sala),
 * a partir de los límites de capacidad (local.js). Infinity si el resto no atiende a nadie.
 */
export function holguraFregado(limites) {
  const otros = Math.min(limites.mesas, limites.cocina, limites.sala);
  return otros > 0 ? limites.fregado / otros : Infinity;
}

/** Lo que suma (o resta) la inspección de sanidad a la valoración de cada cliente de un local con esa holgura. */
export function ajusteSanidad(ev, holgura) {
  const s = ev.efectos.sanidad;
  if (!s) return 0;
  if (holgura >= s.holgura) return s.bonus;
  if (holgura >= s.limite) return 0;
  return -Math.min(s.castigo, 0.3 + (s.limite - holgura));
}

/** Veredicto de la inspección para la interfaz: 'holgura' (premio), 'justo' (nada) o 'limite' (castigo). */
export function veredictoSanidad(holgura) {
  const s = EVENTOS.sanidad.efectos.sanidad;
  return holgura >= s.holgura ? 'holgura' : holgura >= s.limite ? 'justo' : 'limite';
}
