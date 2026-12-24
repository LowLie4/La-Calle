// Partida en una calle con amigos. El navegador predice: aplica cada acción enseguida sobre su copia del
// estado y la apunta en una cola con el intervalo en que se hizo. Al sincronizar manda la cola, el servidor
// la rehace con la misma simulación y devuelve el estado bueno; aquí se vuelven a aplicar encima las acciones
// que aún no ha visto (las hechas mientras la petición iba y volvía). Si el servidor rechaza alguna, manda él.
//
// Presencia (sin ti el servicio rinde menos, js/sim/ausencia.js): el servidor marca al jugador como presente en
// cada acción y al sincronizar con el juego a la vista (`presente()`); con la pestaña oculta y sin hacer nada,
// no. Aquí se marca igual al rehacer las acciones, para predecir lo mismo que el servidor.
import { VERSION_ESTADO } from '../sim/estado.js';
import { aplicarAccion } from '../sim/acciones.js';
import { migrarEstado } from '../sim/migraciones.js';
import { avanzarCalle, marcarPresencia } from '../sim/sinConexion.js';
import { ERROR_NO_ES_DE_LA_CALLE } from '../sim/expulsion.js';
import { REGLAS_ARBOL } from '../sim/datos/prestigio.js';

export const PREFIJO_CACHE = 'la-calle:calle:'; // + id de la calle (claves nuevas: no tocar la partida en solitario)
export const MAX_POR_ENVIO = 60; // igual que MAX_ACCIONES del servidor
/** Con la web nueva y el servidor viejo (docs/sabotaje.md, 5.6): se puede jugar, pero sin lo que él aún no conoce. */
export const AVISO_SERVIDOR_ANTIGUO = 'El servidor aún no se ha actualizado: esto todavía no funciona en las calles con amigos.';
const MAX_COLA = 500;
const MAX_VUELTAS = 30; // peticiones seguidas como mucho mientras el servidor pone la calle al día

/**
 * Copia de `estado` con su jugador marcado como presente en el intervalo actual, como hace el servidor justo
 * antes de aplicar cada acción suya (aunque luego la rechace).
 */
export function conPresencia(estado) {
  const e = structuredClone(estado);
  marcarPresencia(e.locales[e.jugador], e.intervalo);
  return e;
}

/**
 * calle: { id, nombre, codigo, indice }; llamar(peticion) → Promise<respuesta>; almacen: tipo localStorage;
 * presente() → ¿tiene el jugador el juego a la vista? (sin indicar, sí).
 */
export function crearPartidaEnLinea({ calle, llamar, almacen, presente = () => true }) {
  const clave = PREFIJO_CACHE + calle.id;
  let cola = []; // [{ intervalo, accion }]
  let enviando = null; // promesa de la sincronización en curso
  let ultimaSync = null; // ms de la última respuesta buena
  let ultimoError = null;
  let miembros = []; // [{ indice, nombre, ultimaConexion }] de la última respuesta (quién está conectado)
  let faltanAcciones = false; // ¿ha dicho el servidor que no conoce alguna acción de esta web? (hasta recargar)
  const desconocidas = new Set(); // y cuáles: los tipos de esas acciones
  let versionServidor = null; // versión del estado que habla el servidor (null hasta la primera respuesta)
  let sinArbol = false; // ¿ha contestado un servidor que no conoce el árbol del prestigio? (docs/arbol-prestigio.md, 7.3)
  let retosConfirmados = false; // ¿ha mandado ya el servidor los retos de la calle? (uno sin actualizar no los conoce: lo que prediga esta web se borra solo)
  let sinExpulsar = false; // ¿ha dicho el servidor que no conoce la operación `expulsar`? (hasta recargar)
  let fuera = null; // ya no eres de esta calle: 'expulsado' (te han quitado) o 'salida' (te has ido); no tiene vuelta atrás
  let salidaEnDuda = false; // se pidió salir y no llegó la respuesta: si resulta que ya no estás, es que te fuiste tú
  let desfaseReloj = 0; // ms que va adelantado este navegador respecto al servidor

  function guardar(estado) {
    if (fuera) return false; // lo que quede de esa partida ya no le sirve a nadie
    try {
      almacen.setItem(clave, JSON.stringify({ version: VERSION_ESTADO, guardadoEn: Date.now(), calle, estado, cola }));
      return true;
    } catch {
      return false;
    }
  }

  /** Estado guardado en este navegador (o null). Recupera también la cola de acciones sin enviar. */
  function cargar() {
    try {
      const d = JSON.parse(almacen.getItem(clave));
      if (!d?.estado || !Array.isArray(d.estado.locales)) return null;
      cola = Array.isArray(d.cola) ? d.cola : [];
      return d.version === VERSION_ESTADO ? d.estado : migrarEstado(d.version, d.estado);
    } catch {
      return null;
    }
  }

  /** Ya no eres de la calle: se olvida su copia y su cola, y no se vuelve a llamar al servidor. */
  function dejarla(motivo) {
    fuera = motivo;
    cola = [];
    try { almacen.removeItem?.(clave); } catch { /* da igual */ }
  }
  const yaNoEstoy = (r) => r?.estadoHttp === 403 && r.error === ERROR_NO_ES_DE_LA_CALLE;

  function anotar(intervalo, accion) {
    if (fuera) return;
    cola.push({ intervalo, accion: structuredClone(accion) });
    if (cola.length > MAX_COLA) cola.splice(0, cola.length - MAX_COLA);
  }

  /** Aplica las acciones de `lista` sobre `estado` como lo haría el servidor (cada una en su intervalo). */
  function reaplicar(estado, lista) {
    let e = estado;
    for (const a of lista) {
      if (a.intervalo > e.intervalo) e = avanzarCalle(structuredClone(e), a.intervalo).estado;
      const marcado = conPresencia(e);
      const r = aplicarAccion(marcado, a.accion);
      e = r.ok ? r.estado : marcado;
    }
    return e;
  }

  /** Un servidor sin actualizar manda estados de una versión anterior: aquí se ponen al día para poder jugar con ellos. */
  function recibir(estado) {
    versionServidor = Number.isInteger(estado?.version) ? estado.version : versionServidor;
    retosConfirmados = Boolean(estado?.barrio?.retos);
    return estado?.version < VERSION_ESTADO ? migrarEstado(estado.version, estado) ?? estado : estado;
  }
  const servidorAntiguo = () => versionServidor !== null && versionServidor < VERSION_ESTADO;

  async function unaVuelta() {
    const enviadas = cola.slice(0, MAX_POR_ENVIO);
    const r = await llamar({ op: 'sincronizar', calle: calle.id, acciones: enviadas, presente: presente() !== false });
    if (yaNoEstoy(r)) dejarla(salidaEnDuda ? 'salida' : 'expulsado');
    if (!r?.ok) return { ok: false, ...(fuera ? { fuera } : {}), error: r?.error ?? 'Error del servidor.', estadoHttp: r?.estadoHttp, sinRed: r?.sinRed };
    salidaEnDuda = false; // sigues dentro: aquella petición no llegó
    sinArbol = !(r.arbol >= REGLAS_ARBOL);
    const siguen = new Set(r.noProcesadas ?? []);
    const estadoServidor = recibir(r.estado);
    // Esta web solo manda acciones que conoce: si el servidor no, es que está sin actualizar, tenga la versión de estado que
    // tenga (las de buen vecino llegaron sin subirla; docs/sabotaje.md, sección 15).
    const rechazadas = (r.rechazadas ?? []).map(({ n, motivo }) => {
      const desconocida = motivo === 'Acción desconocida.';
      faltanAcciones ||= desconocida;
      if (desconocida && enviadas[n]?.accion?.tipo) desconocidas.add(enviadas[n].accion.tipo);
      return { accion: enviadas[n]?.accion, motivo: desconocida ? AVISO_SERVIDOR_ANTIGUO : motivo };
    });
    if (Array.isArray(r.miembros)) miembros = r.miembros;
    if (Number.isFinite(r.horaServidor)) desfaseReloj = Date.now() - r.horaServidor;
    const aceptadas = enviadas.length - siguen.size - rechazadas.length;
    // Quedan en la cola las que el servidor no llegó a procesar y las hechas mientras tanto.
    cola = [...enviadas.filter((_, n) => siguen.has(n)), ...cola.slice(enviadas.length)];
    return { ok: true, estadoServidor, rechazadas, aceptadas, pendiente: Boolean(r.pendiente) || (enviadas.length === MAX_POR_ENVIO && cola.length > 0) };
  }

  /**
   * Manda la cola y trae el estado del servidor. Devuelve
   * { ok, estado (ya con la cola reaplicada), rechazadas: [{ accion, motivo }], aceptadas (cuántas acciones tuyas
   * ha aceptado el servidor: si hay alguna, conviene avisar a los vecinos) } o { ok: false, error, ... }.
   * Si ya no eres de la calle, { ok: false, fuera: 'expulsado' | 'salida', estado: null }: hay que dejarla (y no insiste más).
   * Si hay otra en marcha, espera a esa y hace otra después (para no perder acciones recién hechas).
   */
  async function sincronizar(alAvanzar = null) {
    while (enviando) await enviando.catch(() => {});
    if (fuera) return { ok: false, fuera, error: ERROR_NO_ES_DE_LA_CALLE, rechazadas: [], estado: null };
    const trabajo = (async () => {
      const rechazadas = [];
      let aceptadas = 0;
      let estadoServidor = null;
      for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
        const r = await unaVuelta();
        if (!r.ok) {
          ultimoError = r.error;
          return { ...r, rechazadas, estado: estadoServidor && !fuera ? reaplicar(estadoServidor, cola) : null };
        }
        estadoServidor = r.estadoServidor;
        rechazadas.push(...r.rechazadas);
        aceptadas += r.aceptadas;
        if (!r.pendiente) break;
        alAvanzar?.(vuelta + 1);
      }
      ultimaSync = Date.now();
      ultimoError = null;
      return { ok: true, estado: reaplicar(estadoServidor, cola), rechazadas, aceptadas };
    })();
    enviando = trabajo;
    try {
      return await trabajo;
    } finally {
      if (enviando === trabajo) enviando = null;
    }
  }

  /**
   * Pide al servidor que el local `objetivo` deje la calle. Espera su turno, como una sincronización más. Devuelve { ok: true },
   * { ok: false, error } o, si quien ya no está eres tú, { ok, fuera }.
   */
  async function pedirSalida(objetivo, nombre, meVoy) {
    while (enviando) await enviando.catch(() => {});
    if (fuera) return { ok: false, fuera, error: ERROR_NO_ES_DE_LA_CALLE };
    const trabajo = (async () => {
      let r;
      try {
        r = await llamar({ op: 'expulsar', calle: calle.id, objetivo, ...(nombre === null ? {} : { nombre }) });
      } catch {
        r = null;
      }
      if (r?.ok) {
        if (meVoy) dejarla('salida');
        return { ok: true, ...(fuera ? { fuera } : {}) };
      }
      if (yaNoEstoy(r)) { // si lo que se repite es una salida cuya respuesta se perdió, también acaba aquí
        dejarla(meVoy ? 'salida' : 'expulsado');
        return { ok: false, fuera, error: r.error };
      }
      if (r?.error === 'Operación desconocida.') {
        sinExpulsar = true;
        return { ok: false, error: AVISO_SERVIDOR_ANTIGUO };
      }
      if (meVoy && !(r?.estadoHttp >= 400 && r.estadoHttp < 500)) salidaEnDuda = true; // sin respuesta clara: puede que sí
      return { ok: false, error: r?.error ?? 'No se pudo hablar con el servidor.' };
    })();
    enviando = trabajo;
    try {
      return await trabajo;
    } finally {
      if (enviando === trabajo) enviando = null;
    }
  }

  return {
    calle,
    cargar,
    guardar,
    anotar,
    sincronizar,
    /** Quita de la calle a quien lleva el local `objetivo` (solo el anfitrión). nombre: el de su local, para no quitar a otro. */
    quitar: (objetivo, nombre = null) => pedirSalida(objetivo, nombre, false),
    /** Deja la calle (cualquiera menos el anfitrión). indice: el de tu local. */
    salir: (indice) => pedirSalida(indice, null, true),
    /** Miembros de la calle con su última conexión, ya pasada al reloj de este navegador. */
    miembros: () => miembros.map((m) => ({ ...m, ultimaConexion: m.ultimaConexion === null ? null : m.ultimaConexion + desfaseReloj })),
    info: () => ({ calle: calle.id, codigo: calle.codigo, indice: calle.indice, pendientes: cola.length, ultimaSync, ultimoError, enviando: Boolean(enviando), versionServidor, servidorAntiguo: servidorAntiguo(), faltanAcciones, accionesDesconocidas: [...desconocidas], retosConfirmados, sinArbol, sinExpulsar, fuera }),
  };
}
