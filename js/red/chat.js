// Chat de calle (solo en calles con amigos). Es una capa aparte de la partida: no forma parte de `estado` ni de
// la simulación, solo guarda los mensajes que da el servidor (acciones `listarMensajes` y `enviarMensaje` de la
// función `sync`), cuántos no has leído y el último que viste. Quien lo usa (app.js) decide cuándo preguntar por
// novedades: cada pocos segundos y cuando un vecino avisa por el canal de la calle.
import { limpiarMensaje, MAX_MENSAJE } from '../../servidor/textoMensaje.js';

export { MAX_MENSAJE };
export const PREFIJO_LEIDO = 'la-calle:chat-leido:'; // + id de la calle: id del último mensaje que viste (claves nuevas)
const MAX_EN_MEMORIA = 300; // mensajes que se guardan en pantalla como mucho (al entrar se cargan los últimos 100)

/**
 * calle: id de la calle; llamar(peticion) → Promise<respuesta> (la misma conexión que usa la partida);
 * almacen: tipo localStorage; alCambiar(): se llama cada vez que cambia algo que se ve;
 * alLlegar(mensajes): llegan mensajes de otros jugadores con el chat cerrado (para el pitido).
 */
export function crearChat({ calle, llamar, almacen, alCambiar = () => {}, alLlegar = () => {} }) {
  const claveLeido = PREFIJO_LEIDO + calle;
  let mensajes = []; // del más viejo al más nuevo
  let cargado = false;
  let abierto = false; // ¿lo está mirando el jugador ahora mismo?
  let noLeidos = 0;
  let error = null; // aviso para mostrar en el chat (sin conexión, error del servidor…)
  let sinRed = false;
  let enviando = false;
  let enCurso = null; // consulta de mensajes en marcha

  const ultimoId = () => (mensajes.length ? mensajes[mensajes.length - 1].id : 0);

  function leerLeido() {
    try {
      const v = almacen.getItem(claveLeido);
      const n = Number(v);
      return v !== null && v !== '' && Number.isFinite(n) && n >= 0 ? n : null;
    } catch {
      return null;
    }
  }
  let leidoHasta = leerLeido();
  function guardarLeido() {
    try { almacen.setItem(claveLeido, String(leidoHasta ?? 0)); } catch { /* sin espacio: no pasa nada */ }
  }

  function marcarLeidos() {
    noLeidos = 0;
    if (ultimoId() > (leidoHasta ?? 0)) { leidoHasta = ultimoId(); guardarLeido(); }
  }

  /** Añade los mensajes que no estaban (por id) y devuelve los nuevos. */
  function incorporar(lista) {
    const vistos = new Set(mensajes.map((m) => m.id));
    const nuevos = lista.filter((m) => m && Number.isSafeInteger(m.id) && typeof m.texto === 'string' && !vistos.has(m.id));
    if (!nuevos.length) return [];
    mensajes = [...mensajes, ...nuevos].sort((a, b) => a.id - b.id);
    if (mensajes.length > MAX_EN_MEMORIA) mensajes = mensajes.slice(mensajes.length - MAX_EN_MEMORIA);
    return nuevos;
  }

  function fallo(r) {
    sinRed = Boolean(r?.sinRed);
    error = sinRed ? 'Sin conexión: el chat se pondrá al día solo cuando vuelva.' : (r?.error ?? 'No se pudo hablar con el servidor.');
  }

  async function pedir(peticion) {
    try {
      return await llamar(peticion);
    } catch (e) {
      return { ok: false, error: 'No se pudo hablar con el servidor.', sinRed: true, detalle: e?.message };
    }
  }

  async function consultar() {
    const primera = !cargado;
    const r = await pedir({ op: 'listarMensajes', calle, ...(primera ? {} : { desde: ultimoId() }) });
    if (!r?.ok) { fallo(r); alCambiar(); return { ok: false, error }; }
    error = null;
    sinRed = false;
    const nuevos = incorporar(r.mensajes ?? []);
    const ajenos = nuevos.filter((m) => !m.mio);
    if (primera) {
      cargado = true;
      if (leidoHasta === null) { leidoHasta = ultimoId(); guardarLeido(); } // primera vez en esta calle: nada «sin leer»
      noLeidos = abierto ? 0 : mensajes.filter((m) => !m.mio && m.id > leidoHasta).length;
      if (abierto) marcarLeidos();
    } else if (ajenos.length) {
      if (abierto) marcarLeidos();
      else { noLeidos += ajenos.length; alLlegar(ajenos); }
    }
    alCambiar(); // también cuando solo se limpia el aviso de error
    return { ok: true, nuevos: nuevos.length };
  }

  /** Pregunta al servidor: la primera vez los últimos 100 mensajes, luego solo los nuevos. */
  function actualizar() {
    if (!enCurso) enCurso = consultar().finally(() => { enCurso = null; });
    return enCurso;
  }

  return {
    actualizar,
    /** Manda un mensaje. Devuelve { ok } o { ok: false, error } (con el texto sin enviar, para que el jugador lo conserve). */
    async enviar(texto) {
      const limpio = limpiarMensaje(texto);
      if (!limpio.ok) return { ok: false, error: limpio.error };
      if (enviando) return { ok: false, error: 'Se está enviando el mensaje anterior.' };
      enviando = true;
      alCambiar();
      const r = await pedir({ op: 'enviarMensaje', calle, texto: limpio.texto });
      enviando = false;
      if (!r?.ok || !r.mensaje) {
        fallo(r);
        alCambiar();
        return { ok: false, error: sinRed ? 'Sin conexión: tu mensaje no se ha enviado, vuelve a intentarlo.' : error, limite: r?.estadoHttp === 429, sinRed };
      }
      error = null;
      sinRed = false;
      incorporar([{ ...r.mensaje, mio: true }]);
      if (abierto) marcarLeidos();
      alCambiar();
      // Por si había mensajes de otros entre medias.
      actualizar();
      return { ok: true, mensaje: r.mensaje };
    },
    /** El jugador está mirando el chat (o ha dejado de hacerlo): al abrirlo, todo queda leído. */
    establecerAbierto(si) {
      const cambio = Boolean(si) !== abierto;
      abierto = Boolean(si);
      if (abierto && (noLeidos > 0 || ultimoId() > (leidoHasta ?? 0))) marcarLeidos(); // quien lo llama redibuja después
      return cambio;
    },
    mensajes: () => mensajes,
    estado: () => ({ cargado, noLeidos, error, sinRed, enviando, abierto, total: mensajes.length, ultimoId: ultimoId() }),
  };
}
