// Sabotajes entre los jugadores de una misma calle (diseño y porqués, en docs/sabotaje.md; datos, en datos/sabotajes.js
// y datos/defensas.js). Solo entre personas: los vecinos automáticos ni sabotean ni son saboteados.
//
// Estado:
//   estado.barrio.sabotaje = { activo, cambio }   // ¿los permite el anfitrión?; intervalo del último cambio o null
//   local.sabotajes (solo personas; es de la PERSONA: se conserva al traspasar, sin el activo) = {
//     siguiente,                                       // uid del próximo que reciba
//     activos: [{ uid, id, inicio, queda, semilla, de? }],            // 0 o 1; `de` (índice del autor) SOLO con cámara
//     recibidos: [{ uid, id, intervalo, fin, como, de?, ayuda? }],    // los últimos (FINALES_SABOTAJE); ayuda: quién echó una mano
//     enviados: [{ id, a, intervalo, coste, resultado, pillado? }],   // los últimos; 'hecho' | 'frustrado' | 'pillado'
//     protegidoHasta, malaFama: { valor, desde }, revanchas: [{ contra, hasta }],
//   }
//   local.defensas (del LOCAL: se pierden al traspasar) = { videocamara?: true, antigrafiti?: true, alarma?: { lista }, vigilante?: { hasta } }
//
// Anonimato: sin cámara, el autor no se escribe en ningún sitio del local de la víctima, y el servidor le quita a cada
// jugador lo que no debe ver de los demás (vistaParaVecino). Por eso la simulación nunca lee `de`, `enviados`,
// `revanchas` ni la recarga de la alarma: el navegador y el servidor tienen que dar lo mismo con y sin esos datos.
//
// Congelado: con el dueño ausente (`atento`), un sabotaje activo ni hace efecto ni gasta su tiempo.
//
// Todo es determinista. El generador solo se usa al lanzar, con su propia semilla, para lo visual y la reseña falsa: ni
// el éxito ni los límites dependen del azar (el navegador conoce la semilla y podría adivinarlos).
import {
  SABOTAJES, MAX_RECIBIDOS, MAX_ENVIADOS, VENTANA, PROTECCION, PROTECCION_PERFECTO, PROTECCION_LLEGADA, PROTECCION_TRASPASO,
  ESPERA_ENVIOS, ESPERA_TIPO, ESPERA_OBJETIVO, MARGEN_ATENTO, MAX_RETRASO, ESPERA_REGLA, MAX_HISTORIAL_SABOTAJES,
  COSTE_MINIMO, RAZON_RECARGO, RAZON_MAXIMA, RECARGO, ARREGLO_POR_MIL, ARREGLO_MINIMO,
  MALA_FAMA_SUMA, MALA_FAMA_TOPE, MALA_FAMA_BAJA, MALA_FAMA_VETO, MALA_FAMA_EFECTO, DURACION_REVANCHA, MAX_REVANCHAS,
  CENA_DESDE, CENA_HASTA,
} from './datos/sabotajes.js';
import { DEFENSAS, REARME_ALARMA, DURACION_VIGILANTE } from './datos/defensas.js';
import { EVENTOS } from './datos/eventos.js';
import { bonoPrestigio, factorCostesPrestigio } from './datos/prestigio.js';
import { GRACIA_INTERVALOS } from './ausencia.js';
import { referenciaIngresos } from './diarias.js';
import { escalar, limitesCapacidad } from './local.js';
import { analizarPlano } from './plano.js';
import { datosNegocio } from './datos/negocios.js';
import { negocioDe } from './negocios/index.js';
import { MANO_MALA_FAMA, ESPERA_MANO } from './datos/vecinos.js';
import { asegurarVecindad, contextoDeCalle, motivoNoVecino, sonAliados, vistaVecindad } from './vecinos.js';
import { anfitrionDe } from './anfitrion.js';
import { crearPrng, mezclarSemilla } from './prng.js';
import { diaDeIntervalo, minutoDelDia, MS_POR_INTERVALO } from './tiempo.js';

const SAL_SABOTAJES = 0x5ab07a; // distingue esta semilla de las de las misiones, las reseñas y los eventos

// ---------- Estado ----------

/** local.sabotajes de una persona que aún no ha hecho ni recibido ninguno. */
export function sabotajesVacios(protegidoHasta = 0) {
  return {
    siguiente: 1, activos: [], recibidos: [], enviados: [], protegidoHasta, malaFama: { valor: 0, desde: 0 }, revanchas: [],
  };
}

/** estado.barrio.sabotaje de una calle nueva. */
export function reglaSabotajes(activo = false) {
  return { activo, cambio: null };
}

/** Deja en el local de una persona los campos de los sabotajes, sin cambiar los que ya tenga. Muta el local. */
export function asegurarSabotajes(local) {
  if (local.bot) return null;
  const s = local.sabotajes ?? {};
  local.sabotajes = {
    siguiente: s.siguiente ?? 1,
    activos: s.activos ?? [],
    recibidos: s.recibidos ?? [],
    enviados: s.enviados ?? [],
    protegidoHasta: s.protegidoHasta ?? 0,
    malaFama: s.malaFama ?? { valor: 0, desde: 0 },
    revanchas: s.revanchas ?? [],
  };
  local.defensas ??= {};
  return local.sabotajes;
}

/** Los campos de una persona que abre por primera vez en la calle: con la protección de quien llega. Muta el local. */
export function estrenarSabotajes(local, i) {
  local.sabotajes = sabotajesVacios(i + PROTECCION_LLEGADA);
  local.defensas = {};
}

/** ¿Permite el anfitrión los sabotajes en esta calle? */
export function sabotajesPermitidos(estado) {
  return estado?.barrio?.sabotaje?.activo === true;
}

/**
 * ¿Entra este local en el juego de los sabotajes? De momento, solo los restaurantes: las bromas (y sus defensas) están
 * pensadas para ellos. En un comercio no se reciben ni se gastan: si no, sería un refugio desde el que molestar.
 */
export function admiteSabotajes(local) {
  return datosNegocio(local).sabotajes === true;
}

/** Sabotaje activo de un local, o null. */
export function sabotajeActivo(local) {
  return local.sabotajes?.activos?.[0] ?? null;
}

/**
 * ¿Está el dueño atento al juego en el intervalo i? Sale de presenteHasta (su última señal + la gracia de ausencia.js),
 * pero con un margen mucho más corto: con `presente` se podría sabotear a quien cerró el juego hace 50 minutos.
 */
export function atento(local, i) {
  if (local.presenteHasta === undefined || local.presenteHasta === null) return true; // en solitario (modo desarrollador)
  return i < local.presenteHasta - GRACIA_INTERVALOS + MARGEN_ATENTO;
}

// ---------- Efectos en la simulación (intervalo.js) ----------

/** Sin sabotaje: siempre este mismo objeto, para que el motor se salte las cuentas (`sab !== NEUTRO`). */
export const NEUTRO = Object.freeze({ atraccion: 1, valoracion: 0, plazas: 1, terraza: 1, coste: 1, ambiente: 1, capacidad: 1 });
const EFECTOS = Object.fromEntries(Object.values(SABOTAJES).map((s) => [s.id, Object.freeze({ ...NEUTRO, ...s.efecto })]));

/** Lo que cambia hoy el sabotaje activo de un local en la franja (NEUTRO si nada: bot, apagados, sin activo o ausente). */
export function efectosSabotaje(estado, local, i, franja) {
  if (local.bot) return NEUTRO;
  const activo = sabotajeActivo(local);
  if (!activo || !sabotajesPermitidos(estado) || !Object.hasOwn(SABOTAJES, activo.id) || !atento(local, i)) return NEUTRO;
  if (!admiteSabotajes(local)) return NEUTRO;
  const { franjas } = SABOTAJES[activo.id];
  return franjas && !franjas.includes(franja) ? NEUTRO : EFECTOS[activo.id];
}

/** Análisis del plano con las plazas que quita el sabotaje. No lo muta (es compartido); sin cambios, el mismo objeto. */
export function analisisConSabotaje(sab, analisis) {
  if (sab.plazas === 1 && sab.terraza === 1) return analisis;
  return { ...analisis, plazas: (analisis.plazas - (analisis.plazasTerraza ?? 0) * (1 - sab.terraza)) * sab.plazas };
}

/** Puntos de mala fama que le quedan a un local en el intervalo i (0–100; baja sola, también con la calle dormida). */
export function malaFama(local, i) {
  const m = local.sabotajes?.malaFama;
  if (!m || !(m.valor > 0)) return 0;
  return Math.max(0, m.valor - Math.floor(Math.max(0, i - m.desde) / MALA_FAMA_BAJA));
}

/** Multiplicador de lo que atrae un local por la mala fama de su dueño (1 sin ella o si la calle no permite sabotajes). */
export function factorMalaFama(estado, local, i) {
  if (local.bot || !sabotajesPermitidos(estado)) return 1;
  const puntos = malaFama(local, i);
  return puntos > 0 ? 1 - Math.min(puntos, MALA_FAMA_VETO) * MALA_FAMA_EFECTO : 1;
}

/** Al final del intervalo i, con el local abierto: gasta un intervalo del sabotaje activo (si no está congelado). */
export function pasarSabotajes(estado, local, i) {
  const activo = sabotajeActivo(local);
  if (!activo || local.bot || !sabotajesPermitidos(estado) || !atento(local, i)) return;
  activo.queda -= 1;
  if (activo.queda <= 0) cerrarSabotaje(local, i + 1, 'tiempo');
}

function apuntar(lista, entrada) {
  lista.push(entrada);
  if (lista.length > MAX_HISTORIAL_SABOTAJES) lista.splice(0, lista.length - MAX_HISTORIAL_SABOTAJES);
}

/**
 * Quita el sabotaje activo, lo apunta en los recibidos y protege el local un rato (si no lo ha retirado el anfitrión).
 * ayuda: índice del vecino que lo ha arreglado, si no ha sido el dueño.
 */
function cerrarSabotaje(local, i, como, ayuda = undefined) {
  const s = asegurarSabotajes(local);
  const { uid, id, inicio, de } = s.activos[0];
  s.activos = [];
  apuntar(s.recibidos, { uid, id, intervalo: inicio, fin: i, como, ...(de === undefined ? {} : { de }), ...(ayuda === undefined ? {} : { ayuda }) });
  if (como !== 'retirado') s.protegidoHasta = Math.max(s.protegidoHasta, i + (como === 'perfecto' ? PROTECCION_PERFECTO : PROTECCION));
}

/**
 * Lo de los sabotajes que se lleva la persona al traspasar o prestigiar: historial, esperas, mala fama y revanchas, sin el
 * sabotaje activo y con PROTECCION_TRASPASO. Sin intervalo (una acción fuera de contexto), la protección no cambia.
 */
export function sabotajesAlReabrir(local, i) {
  if (sabotajeActivo(local)) cerrarSabotaje(local, Number.isInteger(i) ? i : sabotajeActivo(local).inicio, 'retirado');
  const s = asegurarSabotajes(local);
  if (Number.isInteger(i)) s.protegidoHasta = Math.max(s.protegidoHasta, i + PROTECCION_TRASPASO);
  return s;
}

// ---------- Defensas ----------

/** ¿Tiene el local esta defensa funcionando en el intervalo i? (alarma sin rearmar o vigilante que ya se fue: no) */
export function defensaLista(local, id, i) {
  const d = local.defensas;
  if (!d || !Object.hasOwn(d, id)) return false;
  if (id === 'alarma') return d.alarma.lista <= i;
  if (id === 'vigilante') return i < d.vigilante.hasta;
  return d[id] === true;
}

/** Precio de una defensa en este local (céntimos): el de su categoría, con la rebaja o el recargo del prestigio. */
export function costeDefensa(id, local) {
  const { precios } = DEFENSAS[id];
  const coste = escalar(precios[Math.min(local.categoria ?? 0, precios.length - 1)], factorCostesPrestigio(local));
  const rebaja = bonoPrestigio(local, 'defensas'); // «Ojo avizor»
  return rebaja > 0 ? escalar(coste, 100 - rebaja) : coste;
}

// ---------- Precios y esperas ----------

const revanchaContra = (local, a, i) => (local.sabotajes?.revanchas ?? []).find((r) => r.contra === a && i < r.hasta) ?? null;

/** Cuántas veces ingresa `de` lo que ingresa `a` (índices), según sus referencias de hoy. */
function razonDeTamano(estado, de, a, i) {
  const dia = diaDeIntervalo(i);
  return referenciaIngresos(estado.locales[de], dia) / referenciaIngresos(estado.locales[a], dia);
}

/**
 * Lo que le cuesta a `de` sabotear a `a` (céntimos): { coste, revancha }. Sale de lo que ingresa el que sabotea o, si es
 * mucho más pequeño, de la mitad de lo que ingresa el otro, para que un bar recién abierto no moleste a un restaurante de
 * lujo por calderilla. Con revancha, la mitad y sin recargo.
 */
export function costeSabotaje(estado, de, a, id, i) {
  const dia = diaDeIntervalo(i);
  const base = Math.max(referenciaIngresos(estado.locales[de], dia), Math.floor(referenciaIngresos(estado.locales[a], dia) / 2));
  const bruto = Math.floor((base * SABOTAJES[id].coste) / 1000);
  if (revanchaContra(estado.locales[de], a, i)) {
    return { coste: Math.max(COSTE_MINIMO, Math.floor(Math.max(COSTE_MINIMO, bruto) / 2)), revancha: true };
  }
  const recargo = razonDeTamano(estado, de, a, i) > RAZON_RECARGO ? RECARGO : 100;
  return { coste: Math.max(COSTE_MINIMO, escalar(bruto, recargo)), revancha: false };
}

/** Lo que cuesta pagar el arreglo del sabotaje activo (céntimos). */
export function costeArreglo(local, i) {
  return Math.max(ARREGLO_MINIMO, Math.floor((referenciaIngresos(local, diaDeIntervalo(i)) * ARREGLO_POR_MIL) / 1000));
}

/** Intervalos que tiene que esperar un jugador para lanzar el sabotaje `id` al local `a` (0 si ya puede). */
export function esperaSabotaje(local, a, id, i) {
  const enviados = local.sabotajes?.enviados ?? [];
  let hasta = i;
  for (const e of enviados) {
    hasta = Math.max(hasta, e.intervalo + ESPERA_ENVIOS);
    if (e.id === id) hasta = Math.max(hasta, e.intervalo + ESPERA_TIPO);
    if (e.a === a) hasta = Math.max(hasta, e.intervalo + ESPERA_OBJETIVO);
  }
  // Tope: tiene que salir de la ventana el que hace MAX_ENVIADOS contando desde el último.
  if (enviados.length >= MAX_ENVIADOS) hasta = Math.max(hasta, enviados[enviados.length - MAX_ENVIADOS].intervalo + VENTANA);
  return hasta - i;
}

// ---------- Validación ----------

/** ¿Friega el local con holgura? (la misma cuenta que la inspección de sanidad de los eventos) */
function friegaConHolgura(local) {
  const { holguraSanidad } = negocioDe(local);
  if (!holguraSanidad) return false;
  const analisis = analizarPlano(local);
  return holguraSanidad(limitesCapacidad(local, 8, analisis), local, analisis) >= EVENTOS.sanidad.efectos.sanidad.holgura;
}

/** ¿Tiene gracia este sabotaje en ese local y a esa hora? (palomas sin terraza o apagón de día, no) */
function aplicaSabotaje(local, id, i) {
  const { requiere } = SABOTAJES[id];
  if (requiere === 'terraza') return (analizarPlano(local).plazasTerraza ?? 0) > 0;
  if (requiere === 'cena') return minutoDelDia(i) >= CENA_DESDE && minutoDelDia(i) < CENA_HASTA;
  return true;
}

/**
 * ¿Puede el local `de` sabotear al local `a` (índices) con el sabotaje `id` en el intervalo i? null si puede; si no, el
 * primer motivo. No muta nada. La usan la acción (en el navegador y en el servidor) y la interfaz para apagar botones.
 */
export function motivoNoSabotear(estado, de, a, id, i) {
  if (typeof id !== 'string' || !Object.hasOwn(SABOTAJES, id)) return 'Ese sabotaje no existe.';
  const autor = estado.locales[de];
  const victima = Number.isInteger(a) && a >= 0 ? estado.locales[a] : undefined;
  if (!victima || !autor) return 'Ese local no existe.';
  if (a === de || autor.bot || victima.bot) return 'Solo se puede gastar una broma a otro jugador.';
  if (!sabotajesPermitidos(estado)) return 'En esta calle no se permiten sabotajes.';
  if (!admiteSabotajes(victima)) return 'Los comercios no entran en las bromas de la calle.';
  if (!admiteSabotajes(autor)) return 'Desde un comercio no se gastan bromas.';
  if (sonAliados(estado, de, a, i)) return 'Sois aliados: entre vosotros no hay bromas.';
  if (!atento(victima, i)) return 'Ahora no está: sería jugar sucio.';
  if (sabotajeActivo(victima)) return 'Ya tiene bastante con lo que tiene.';
  const recientes = (victima.sabotajes?.recibidos ?? []).filter((r) => r.intervalo > i - VENTANA).length;
  if (i < (victima.sabotajes?.protegidoHasta ?? 0) || defensaLista(victima, 'vigilante', i) || recientes >= MAX_RECIBIDOS) {
    return 'Está sobre aviso: prueba más tarde.';
  }
  if (victima.dinero < 0) return 'Bastante tiene ya con sus deudas.';
  if (razonDeTamano(estado, de, a, i) > RAZON_MAXIMA && !revanchaContra(autor, a, i)) return 'Es un local mucho más pequeño que el tuyo.';
  if (defensaLista(autor, 'vigilante', i)) return 'Con vigilante en la puerta no puedes hacer gamberradas.';
  if (malaFama(autor, i) >= MALA_FAMA_VETO) return 'Todo el barrio te vigila.';
  const espera = esperaSabotaje(autor, a, id, i);
  if (espera > 0) return `Tienes que esperar ${Math.ceil((espera * MS_POR_INTERVALO) / 60000)} min.`;
  if (!aplicaSabotaje(victima, id, i)) return 'Aquí no tendría gracia.';
  if (autor.dinero < costeSabotaje(estado, de, a, id, i).coste) return 'No tienes dinero suficiente.';
  return null;
}

// ---------- Acciones (acciones.js) ----------

/** Con «Persiana lavable» (árbol del prestigio), lo menos que dura un sabotaje: por debajo no daría tiempo ni a verlo. */
export const DURACION_MINIMA_PERSIANA = 6;

/** Intervalos que durará el sabotaje `id` en este local. Lo que acorta el árbol se decide al recibirlo; antes que el antigrafiti. */
export function duracionSabotaje(local, id) {
  const s = SABOTAJES[id];
  if (s.duraConHolgura !== undefined && friegaConHolgura(local)) return s.duraConHolgura;
  const menos = bonoPrestigio(local, 'sabotaje');
  const dura = menos > 0 ? Math.min(s.dura, Math.max(DURACION_MINIMA_PERSIANA, escalar(s.dura, 100 - menos))) : s.dura;
  if (DEFENSAS.antigrafiti.mitad.includes(id) && local.defensas?.antigrafiti === true) return Math.floor(dura / 2);
  return dura;
}

/** Semilla de lo visual de un sabotaje: la de la partida, el local que lo recibe y el intervalo (nunca el autor). */
function semillaSabotaje(semilla, a, i) {
  const r = crearPrng(mezclarSemilla(mezclarSemilla((semilla ^ SAL_SABOTAJES) >>> 0, a + 1), i >>> 0));
  return Math.floor(r() * 4294967296);
}

/**
 * Pone el sabotaje `id` en el local `a` sin mirar ninguna regla (eso es cosa de sabotear; el modo desarrollador lo usa a
 * propósito). de: índice del autor, solo si hay que revelarlo. Muta el estado.
 */
export function ponerSabotaje(estado, a, id, i, de = undefined) {
  const local = estado.locales[a];
  const s = asegurarSabotajes(local);
  s.activos = [{
    uid: s.siguiente, id, inicio: i, queda: duracionSabotaje(local, id), semilla: semillaSabotaje(estado.semilla, a, i),
    ...(de === undefined ? {} : { de }),
  }];
  s.siguiente += 1;
}

/** Puntos de mala fama que gana un local cuando lo graba una cámara («Buen vecino», del árbol del prestigio, los rebaja). */
export function malaFamaPorCamara(local) {
  return MALA_FAMA_SUMA - bonoPrestigio(local, 'mala_fama');
}

/** Suma al autor la mala fama de que lo grabe una cámara. Muta el local. */
function pillar(autor, i) {
  autor.sabotajes.malaFama = { valor: Math.min(MALA_FAMA_TOPE, malaFama(autor, i) + malaFamaPorCamara(autor)), desde: i };
}

/**
 * Acción `sabotear` { objetivo (índice del local), sabotaje (id) }. Necesita el contexto { estado, indice, intervalo } y,
 * en el servidor, { solicitado, ahora } para rechazar las que llegan tarde. Lo comprueba todo antes de tocar nada.
 */
export function sabotear(autor, { objetivo, sabotaje } = {}, { estado, indice, intervalo: i, solicitado, ahora } = {}) {
  if (!estado || !Number.isInteger(i) || estado.locales[indice] !== autor) return 'Ahora no se puede gastar una broma.';
  // Con la fecha que diga el navegador se podría pillar al otro cuando sí estaba: solo valen las recién pedidas.
  if (Number.isInteger(ahora) && Number.isInteger(solicitado) && ahora - solicitado > MAX_RETRASO) {
    return 'La broma ha llegado tarde: inténtalo otra vez.';
  }
  const motivo = motivoNoSabotear(estado, indice, objetivo, sabotaje, i);
  if (motivo) return motivo;

  const victima = estado.locales[objetivo];
  const { coste, revancha } = costeSabotaje(estado, indice, objetivo, sabotaje, i);
  const mio = asegurarSabotajes(autor);
  const suyo = asegurarSabotajes(victima);
  const grabado = defensaLista(victima, 'videocamara', i);
  const frustrado = defensaLista(victima, 'alarma', i);

  autor.dinero -= coste;
  mio.protegidoHasta = Math.min(mio.protegidoHasta, i); // no vale tirar la piedra y esconder la mano
  if (revancha) mio.revanchas = mio.revanchas.filter((r) => r.contra !== objetivo);
  if (frustrado) {
    victima.defensas.alarma = { lista: i + REARME_ALARMA };
    apuntar(suyo.recibidos, { uid: suyo.siguiente, id: sabotaje, intervalo: i, fin: i, como: 'frustrado', ...(grabado ? { de: indice } : {}) });
    suyo.siguiente += 1;
    suyo.protegidoHasta = Math.max(suyo.protegidoHasta, i + PROTECCION);
  } else ponerSabotaje(estado, objetivo, sabotaje, i, grabado ? indice : undefined);
  apuntar(mio.enviados, {
    id: sabotaje, a: objetivo, intervalo: i, coste, resultado: frustrado ? 'frustrado' : grabado ? 'pillado' : 'hecho',
    ...(grabado ? { pillado: true } : {}),
  });
  if (grabado) {
    pillar(autor, i);
    if (!revancha) { // una revancha grabada no abre otra
      const resto = victima.sabotajes.revanchas.filter((r) => r.contra !== indice && i < r.hasta);
      victima.sabotajes.revanchas = [...resto, { contra: indice, hasta: i + DURACION_REVANCHA }].slice(-MAX_REVANCHAS);
    }
  }
  return null;
}

/**
 * Acción `arreglarSabotaje` { uid, modo: 'minijuego', resultado: 'bien' | 'perfecto' } o { uid, modo: 'pagar' }. Jugar no
 * da dinero (dos amigos podrían sabotearse para cobrar): «perfecto» da el doble de protección.
 */
export function arreglarSabotaje(local, { uid, modo, resultado } = {}, { intervalo: i } = {}) {
  if (!Number.isInteger(i)) return 'Ahora no se puede arreglar.';
  const activo = sabotajeActivo(local);
  if (!activo || activo.uid !== uid) return 'Ese sabotaje ya no está.';
  if (modo === 'minijuego') {
    if (resultado !== 'bien' && resultado !== 'perfecto') return 'El resultado del minijuego no es válido.';
    if (i - activo.inicio < (SABOTAJES[activo.id]?.minimo ?? 0)) return 'Espera, que aún está fresca.';
    cerrarSabotaje(local, i, resultado === 'perfecto' ? 'perfecto' : 'limpio');
    return null;
  }
  if (modo !== 'pagar') return 'Ese arreglo no existe.';
  const coste = costeArreglo(local, i);
  if (local.dinero < coste) return 'No tienes dinero suficiente.';
  local.dinero -= coste;
  cerrarSabotaje(local, i, 'pagado');
  return null;
}

/**
 * ¿Puede el local `de` arreglarle a `a` (índices) el sabotaje que tiene? null si puede; si no, el motivo. No muta nada.
 * Quien gastó la broma no puede: así nadie la hace para limpiarla. Se mira en sus propios `enviados`, que solo ve él: ese
 * rechazo no lo delata ante nadie, y los demás nunca reciben nada que dependa del autor.
 */
export function motivoNoEcharMano(estado, de, a) {
  const motivo = motivoNoVecino(estado, de, a);
  if (motivo) return motivo;
  if (!sabotajesPermitidos(estado)) return 'En esta calle no se permiten sabotajes.';
  const activo = sabotajeActivo(estado.locales[a]);
  if (!activo) return 'Ahora mismo no le hace falta ayuda.';
  const mia = (estado.locales[de].sabotajes?.enviados ?? []).some((e) => e.a === a && e.id === activo.id && e.intervalo === activo.inicio);
  return mia ? 'Esa broma es cosa tuya: que la arregle otro.' : null;
}

/**
 * Acción `echarMano` { objetivo (índice del local), uid (del sabotaje), resultado: 'bien' | 'perfecto' }: arregla jugando el
 * sabotaje de otro, que gana la misma protección que si lo hubiera arreglado él. No da dinero. A quien ayuda le quita
 * MANO_MALA_FAMA puntos de mala fama y le cuenta como mérito, una vez cada ESPERA_MANO. También vale si el otro no está.
 */
export function echarMano(local, { objetivo, uid, resultado } = {}, contexto = {}) {
  if (!contextoDeCalle(local, contexto)) return 'Ahora no se puede echar una mano.';
  const { estado, indice, intervalo: i } = contexto;
  const motivo = motivoNoEcharMano(estado, indice, objetivo);
  if (motivo) return motivo;
  const victima = estado.locales[objetivo];
  const activo = sabotajeActivo(victima);
  if (activo.uid !== uid) return 'Ese sabotaje ya no está.';
  if (resultado !== 'bien' && resultado !== 'perfecto') return 'El resultado del minijuego no es válido.';
  if (i - activo.inicio < (SABOTAJES[activo.id]?.minimo ?? 0)) return 'Espera, que aún está fresca.';
  cerrarSabotaje(victima, i, resultado === 'perfecto' ? 'perfecto' : 'limpio', indice);
  const v = asegurarVecindad(local);
  if (!v.mano || i >= v.mano.ultima + ESPERA_MANO) {
    v.mano = { veces: (v.mano?.veces ?? 0) + 1, ultima: i };
    const puntos = malaFama(local, i);
    if (puntos > 0) asegurarSabotajes(local).malaFama = { valor: Math.max(0, puntos - MANO_MALA_FAMA), desde: i };
  }
  return null;
}

/** Acción `comprarDefensa` { id } (datos/defensas.js). */
export function comprarDefensa(local, { id } = {}, { estado, intervalo: i } = {}) {
  if (local.bot) return 'Los vecinos automáticos no compran defensas.';
  if (typeof id !== 'string' || !Object.hasOwn(DEFENSAS, id)) return 'Esa defensa no existe.';
  if (!Number.isInteger(i) || !sabotajesPermitidos(estado)) return 'En esta calle no hay sabotajes: no te hace falta.';
  if (!admiteSabotajes(local)) return 'A los comercios no se les gastan bromas: no te hace falta.';
  if (id === 'vigilante' ? defensaLista(local, id, i) : Object.hasOwn(local.defensas ?? {}, id)) return 'Ya la tienes.';
  const coste = costeDefensa(id, local);
  if (local.dinero < coste) return 'No tienes dinero suficiente.';
  local.dinero -= coste;
  asegurarSabotajes(local);
  local.defensas[id] = id === 'alarma' ? { lista: i } : id === 'vigilante' ? { hasta: i + DURACION_VIGILANTE } : true;
  return null;
}

/**
 * Acción `configurarCalle` { sabotajes: true | false }: solo el anfitrión (anfitrion.js: quien crea la calle, hasta que ceda
 * el puesto). Apagar es inmediato y quita los activos; volver a encender pide ESPERA_REGLA, para que no sirva de escudo de
 * quita y pon.
 */
export function configurarCalle(local, { sabotajes } = {}, { estado, indice, intervalo: i } = {}) {
  if (!estado || !Number.isInteger(i) || local.bot || indice !== anfitrionDe(estado)) return 'Solo el anfitrión puede cambiar las reglas de la calle.';
  if (typeof sabotajes !== 'boolean') return 'Esa regla no es válida.';
  const regla = estado.barrio.sabotaje ?? reglaSabotajes();
  if (regla.activo === sabotajes) return sabotajes ? 'Los sabotajes ya están permitidos.' : 'Los sabotajes ya están apagados.';
  if (sabotajes && regla.cambio !== null && i - regla.cambio < ESPERA_REGLA) {
    return `Acabas de apagarlos: espera ${Math.ceil(((ESPERA_REGLA - (i - regla.cambio)) * MS_POR_INTERVALO) / 60000)} min.`;
  }
  estado.barrio.sabotaje = { activo: sabotajes, cambio: i };
  if (!sabotajes) for (const l of estado.locales) if (sabotajeActivo(l)) cerrarSabotaje(l, i, 'retirado');
  return null;
}

// ---------- Alguien deja la calle ----------

/**
 * El jugador del local k se va (expulsion.js): se retiran las bromas suyas que sigan activas en otros locales y nadie guarda ya
 * nada que apunte a su sitio, que será de otro (`null`: alguien que ya no está). Su propio local lo cambia quien llama. Muta
 * el estado.
 */
export function olvidarEnSabotajes(estado, k, i) {
  const suyas = estado.locales[k]?.sabotajes?.enviados ?? [];
  estado.locales.forEach((l, n) => {
    if (n === k || l.bot || !l.sabotajes) return;
    asegurarSabotajes(l);
    const activo = sabotajeActivo(l);
    if (activo && (activo.de === k || suyas.some((e) => e.a === n && e.id === activo.id && e.intervalo === activo.inicio))) {
      cerrarSabotaje(l, i, 'retirado');
    }
    const { recibidos, enviados } = l.sabotajes;
    for (const r of recibidos) {
      if (r.de === k) r.de = null;
      if (r.ayuda === k) r.ayuda = null;
    }
    for (const e of enviados) if (e.a === k) e.a = null;
    l.sabotajes.revanchas = l.sabotajes.revanchas.filter((r) => r.contra !== k);
  });
}

// ---------- Anonimato ----------

const sinAutor = ({ de, ...resto }) => resto;

/**
 * Un local tal como lo puede ver OTRO jugador: sin lo que ha enviado, sin a quién ha grabado su cámara, sin sus
 * revanchas y sin la alarma mientras se rearma (en la fachada no se ve). No muta el local; los bots, tal cual.
 * quien: índice del que mira, para dejarle ver la alianza que le han propuesto a él (y solo esa).
 */
export function vistaParaVecino(local, i, quien = null) {
  if (local.bot || !local.sabotajes) return local;
  const s = local.sabotajes;
  const vista = {
    ...local,
    sabotajes: { ...s, activos: (s.activos ?? []).map(sinAutor), recibidos: (s.recibidos ?? []).map(sinAutor), enviados: [], revanchas: [] },
  };
  if (local.defensas?.alarma) {
    const { alarma, ...resto } = local.defensas;
    vista.defensas = defensaLista(local, 'alarma', i) ? { ...resto, alarma: { lista: 0 } } : resto;
  }
  if (local.vecindad) vista.vecindad = vistaVecindad(local.vecindad, quien);
  return vista;
}
