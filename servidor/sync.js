// Núcleo del servidor de las calles con amigos. Es JavaScript puro, sin Supabase: lo usan la función Edge
// `sync` (Deno, supabase/functions/sync), los tests (Node) y el modo de prueba del navegador.
//
// El servidor manda: guarda el estado de cada calle y lo hace avanzar con la misma simulación determinista
// que el navegador. Los jugadores solo envían acciones (comprar, fijar un precio…) con el intervalo en que
// las hicieron; aquí se rehacen en orden y se rechaza la que no sea válida. Así nadie puede inventarse dinero.
//
// almacen (todas las funciones son asíncronas):
//   crearCalle({ nombre, codigo, creadaPor, estado }) → id  (lanza { duplicado: true } si el código ya existe)
//   calleDeCodigo(codigo) → { id, nombre } | null
//   miembro(calleId, usuario) → { indice } | null
//   miembros(calleId) → [{ usuario, indice, nombre, ultimaConexion }]  (nombre del perfil o null; ultimaConexion en ms o null)
//   conectar(calleId, usuario, ahoraMs) → { indice } | null  (apunta la última conexión del miembro)
//   anadirMiembro(calleId, usuario, indice) → true | false (false si el hueco o el usuario ya estaban)
//   leerEstado(calleId) → { version, estado } | null
//   guardarEstado(calleId, estado, versionAnterior) → true | false (false si otro lo cambió antes)
//   registrarAcciones(calleId, usuario, [{ intervalo, accion, aceptada, motivo }])
//   callesDe(usuario) → [{ id, nombre, codigo, indice }]
//   guardarMensaje(calleId, usuario, texto, ahoraMs, esperaMs) → { id, creado (ms), nombre } | null  (null: ese usuario
//     escribió hace menos de esperaMs, y no se guarda nada; es una sola operación para que no haya carreras)
//   listarMensajes(calleId, { desde, limite }) → [{ id, usuario, indice, nombre, texto, creado (ms) }]  (los `limite`
//     últimos con id > desde, del más viejo al más nuevo)
import { crearEstado, avanzar, statsIniciales, VERSION_ESTADO } from '../js/sim/estado.js';
import { aplicarEnLocal, inversionBase } from '../js/sim/acciones.js';
import { crearLocal } from '../js/sim/local.js';
import { limiteIntervalos } from '../js/sim/sinConexion.js';
import { intervaloDesdeMs } from '../js/sim/tiempo.js';
import { BOTS_POR_CALLE } from '../js/sim/datos/bots.js';
import { anotar, crearBots, MAX_REGISTRO } from '../js/sim/bots.js';
import { migrarEstado } from '../js/sim/migraciones.js';
import { IDS_PERFILES } from '../js/sim/datos/perfiles.js';
import { limpiarMensaje } from './textoMensaje.js';

export const MAX_ACCIONES = 60; // por llamada
export const PRESUPUESTO_INTERVALOS = 6000; // intervalos simulados como mucho por llamada (≈0,3 s de CPU con la calle llena)
const INTENTOS = 6; // reintentos si otro jugador guarda la calle a la vez
// Límite de jugadores: una calle tiene como mucho MAX_LOCALES locales (los mismos que una calle de solitario).
// Al crearla se eligen cuántos vecinos automáticos lleva (de 0 a BOTS_POR_CALLE); la calle empieza con esos
// locales y crece hasta MAX_LOCALES con cada amigo que se une. Con la calle llena, el amigo nuevo ocupa el
// hueco de un vecino automático. Así no hacen falta locales «vacíos» en la simulación: cada local trae sus
// propios paseantes, y una calle corta está igual de equilibrada que una larga.
export const MAX_LOCALES = BOTS_POR_CALLE + 1;
// Chat de calle: no forma parte del estado de la partida ni de la simulación; son operaciones aparte de `sync`.
export const ESPERA_MENSAJE_MS = 1000; // un mensaje por segundo y usuario como mucho
export const MAX_HISTORIAL = 100; // mensajes que devuelve listarMensajes como mucho (los últimos)
const LETRAS_CODIGO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin 0/O ni 1/I

export class ErrorServidor extends Error {
  constructor(estadoHttp, mensaje) {
    super(mensaje);
    this.estadoHttp = estadoHttp;
  }
}
const prohibido = (m) => new ErrorServidor(403, m);
const malaPeticion = (m) => new ErrorServidor(400, m);

/** Código de invitación de 6 letras (no forma parte de la simulación: puede usar crypto). */
export function nuevoCodigo(aleatorio = (n) => crypto.getRandomValues(new Uint32Array(n))) {
  return Array.from(aleatorio(6), (v) => LETRAS_CODIGO[v % LETRAS_CODIGO.length]).join('');
}

export function normalizarCodigo(codigo) {
  return typeof codigo === 'string' ? codigo.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
}

function nombreValido(nombre, max = 32) {
  const limpio = typeof nombre === 'string' ? nombre.trim() : '';
  if (limpio.length < 1 || limpio.length > max) throw malaPeticion(`El nombre debe tener entre 1 y ${max} caracteres.`);
  return limpio;
}

/** Locales que llevan personas (no bots). */
function humanos(estado) {
  return estado.locales.filter((l) => !l.bot);
}

/** Deja la calle dormida hasta `hasta`: nadie está abierto, así que no pasa nada (ni bots ni colas). */
function dormir(estado, hasta) {
  for (const l of estado.locales) {
    for (const id of IDS_PERFILES) l.cola[id] = 0;
    l.espera = 0;
  }
  estado.intervalo = hasta;
}

/**
 * Avanza la calle hasta `hasta` gastando como mucho presupuesto.restante intervalos simulados.
 * Si todos los locales de personas están cerrados, la calle duerme (salta sin simular).
 * Devuelve el estado nuevo y si ha llegado.
 */
export function avanzarCalle(estado, hasta, presupuesto) {
  let e = estado;
  while (e.intervalo < hasta) {
    let finActividad = -Infinity;
    for (const l of humanos(e)) finActividad = Math.max(finActividad, l.abiertoHasta ?? Infinity);
    if (e.intervalo >= finActividad) { dormir(e, hasta); break; }
    const paso = Math.min(hasta, finActividad, e.intervalo + presupuesto.restante);
    if (paso <= e.intervalo) return { estado: e, llegado: false };
    presupuesto.restante -= paso - e.intervalo;
    e = avanzar(e, paso).estado;
  }
  return { estado: e, llegado: true };
}

/** Comprueba la forma de la lista de acciones que manda el navegador. */
export function validarAcciones(acciones) {
  if (!Array.isArray(acciones)) throw malaPeticion('Faltan las acciones.');
  if (acciones.length > MAX_ACCIONES) throw malaPeticion(`Como mucho ${MAX_ACCIONES} acciones por envío.`);
  return acciones.map((a, n) => {
    if (!a || typeof a !== 'object' || !Number.isInteger(a.intervalo) || !a.accion || typeof a.accion !== 'object'
      || typeof a.accion.tipo !== 'string') throw malaPeticion(`La acción ${n + 1} no tiene la forma esperada.`);
    return { n, intervalo: a.intervalo, accion: a.accion };
  });
}

/**
 * Rehace las acciones de un jugador sobre la calle y la lleva hasta `ahora`. Muta y devuelve el estado.
 * Las acciones se ordenan por intervalo; una acción «del pasado» (anterior al estado del servidor) se aplica
 * en el intervalo actual del servidor, y una «del futuro», en `ahora`.
 */
export function procesar(estadoEntrada, indice, acciones, ahora, presupuesto = { restante: PRESUPUESTO_INTERVALOS }) {
  let estado = estadoEntrada;
  const rechazadas = [];
  const aceptadas = [];
  const local = () => estado.locales[indice];
  const limite = limiteIntervalos(local());
  const ordenadas = [...acciones].sort((a, b) => a.intervalo - b.intervalo || a.n - b.n);
  // El jugador está aquí: su local abre (al menos) desde su primera acción o desde ahora.
  const desde = Math.max(estado.intervalo, Math.min(ahora, ordenadas[0]?.intervalo ?? ahora));
  local().abiertoHasta = Math.max(local().abiertoHasta ?? 0, desde + limite);

  let sinProcesar = 0;
  for (let k = 0; k < ordenadas.length; k++) {
    const a = ordenadas[k];
    const cuando = Math.min(ahora, Math.max(estado.intervalo, a.intervalo));
    const r = avanzarCalle(estado, cuando, presupuesto);
    estado = r.estado;
    if (!r.llegado) { sinProcesar = ordenadas.length - k; break; }
    local().abiertoHasta = Math.max(local().abiertoHasta, estado.intervalo + limite);
    const motivo = aplicarEnLocal(local(), a.accion, { intervalo: estado.intervalo });
    if (motivo) rechazadas.push({ n: a.n, motivo });
    else {
      aceptadas.push(a.n);
      anotar(estado, indice, a.accion, local());
    }
  }
  let pendiente = sinProcesar > 0;
  if (!pendiente) {
    const r = avanzarCalle(estado, ahora, presupuesto);
    estado = r.estado;
    pendiente = !r.llegado;
    if (r.llegado) local().abiertoHasta = Math.max(local().abiertoHasta, ahora + limite);
  }
  const procesadas = new Set([...aceptadas, ...rechazadas.map((r) => r.n)]);
  const noProcesadas = ordenadas.filter((a) => !procesadas.has(a.n)).map((a) => a.n);
  return { estado, aceptadas, rechazadas, noProcesadas, pendiente };
}

function actualizar(estado) {
  return estado.version === VERSION_ESTADO ? estado : { ...migrarEstado(estado.version, estado), version: VERSION_ESTADO };
}

/** Respuesta con el estado tal como lo ve el jugador `indice`. */
function vistaPara(estado, indice) {
  return { ...estado, jugador: indice };
}

/** Vecinos automáticos al crear la calle: un entero de 0 a BOTS_POR_CALLE (sin indicar, todos). */
function botsValidos(bots) {
  if (bots === undefined || bots === null || bots === '') return BOTS_POR_CALLE;
  const n = Number(bots);
  if (!Number.isInteger(n) || n < 0 || n > BOTS_POR_CALLE) throw malaPeticion(`Los vecinos automáticos van de 0 a ${BOTS_POR_CALLE}.`);
  return n;
}

/** Miembros de la calle tal como los ve un jugador (sin los ids de usuario). */
async function listaMiembros(almacen, calleId) {
  return (await almacen.miembros(calleId))
    .map((m) => ({ indice: m.indice, nombre: m.nombre ?? null, ultimaConexion: m.ultimaConexion ?? null }))
    .sort((a, b) => a.indice - b.indice);
}

async function crear(almacen, usuario, { nombreCalle, nombreLocal, bots }, ahoraMs, semilla) {
  const nombre = nombreValido(nombreCalle, 40);
  const local = nombreValido(nombreLocal);
  const estado = crearEstado({ semilla, nombre: local, ahoraMs, bots: botsValidos(bots) });
  estado.locales[0].abiertoHasta = estado.intervalo + limiteIntervalos(estado.locales[0]);
  for (let intento = 0; intento < 5; intento++) {
    const codigo = nuevoCodigo();
    try {
      const id = await almacen.crearCalle({ nombre, codigo, creadaPor: usuario, estado });
      await almacen.anadirMiembro(id, usuario, 0);
      await almacen.conectar(id, usuario, ahoraMs);
      return {
        ok: true, calle: { id, nombre, codigo, indice: 0 }, version: 1, estado: vistaPara(estado, 0),
        miembros: await listaMiembros(almacen, id), horaServidor: ahoraMs,
      };
    } catch (e) {
      if (!e?.duplicado) throw e;
    }
  }
  throw new ErrorServidor(500, 'No se pudo crear la calle. Prueba otra vez.');
}

async function unirse(almacen, usuario, { codigo, nombreLocal }, ahoraMs) {
  const calle = await almacen.calleDeCodigo(normalizarCodigo(codigo));
  if (!calle) throw new ErrorServidor(404, 'No hay ninguna calle con ese código.');
  const nombre = nombreValido(nombreLocal);
  let m = await almacen.miembro(calle.id, usuario);
  for (let intento = 0; !m && intento < INTENTOS; intento++) {
    const leido = await almacen.leerEstado(calle.id);
    const estado = actualizar(structuredClone(leido.estado));
    const ocupados = new Set((await almacen.miembros(calle.id)).map((x) => x.indice));
    const k = huecoLibre(estado, ocupados);
    if (k === null) throw new ErrorServidor(409, 'La calle está llena.');
    if (await almacen.anadirMiembro(calle.id, usuario, k)) m = { indice: k };
    else m = await almacen.miembro(calle.id, usuario); // otro se quedó el hueco, o te uniste en otra pestaña
  }
  if (!m) throw new ErrorServidor(503, 'La calle está muy ocupada. Prueba otra vez.');
  // sincronizar abre tu local en el hueco (si aún era de un bot) y pone la calle al día.
  const r = await sincronizar(almacen, usuario, { calle: calle.id, acciones: [] }, ahoraMs, nombre);
  return { ...r, calle: { id: calle.id, nombre: calle.nombre, codigo: normalizarCodigo(codigo), indice: m.indice } };
}

/**
 * Hueco para un amigo que llega: el primer sitio libre al final de la calle (la calle crece) o, si ya tiene
 * MAX_LOCALES locales, el del bot que menos ha invertido. null si no queda ninguno. `ocupados` son los índices
 * de los miembros (también los que acaban de unirse y aún no tienen su local en el estado).
 */
export function huecoLibre(estado, ocupados) {
  for (let k = estado.locales.length; k < MAX_LOCALES; k++) if (!ocupados.has(k)) return k;
  const bots = estado.locales.map((l, k) => ({ l, k })).filter(({ l, k }) => l.bot && !ocupados.has(k));
  if (!bots.length) return null;
  bots.sort((a, b) => inversionBase(a.l) - inversionBase(b.l) || a.k - b.k);
  return bots[0].k;
}

/**
 * Si el hueco del jugador aún lo lleva un bot, o la calle todavía no llega hasta él (acaba de unirse), abre
 * ahí su local, nuevo y con el dinero inicial. Se hace con la calle ya al día, para que el local no herede
 * nada del bot. Si dos amigos se unen a la vez y el segundo sincroniza antes, el sitio del primero lo guarda
 * un bot provisional, que el primero sustituye en cuanto sincroniza.
 */
function abrirLocalSiHaceFalta(estado, indice, nombre) {
  if (estado.locales[indice] && !estado.locales[indice].bot) return estado;
  while (estado.locales.length < indice) {
    const [provisional] = crearBots((estado.semilla + estado.locales.length) >>> 0, statsIniciales(estado.intervalo), 1);
    estado.locales.push(provisional);
  }
  const local = crearLocal(nombre ?? 'Nuevo local');
  local.stats = statsIniciales(estado.intervalo);
  local.abiertoHasta = estado.intervalo + limiteIntervalos(local);
  estado.locales[indice] = local;
  estado.registro.push({ intervalo: estado.intervalo, local: indice, tipo: 'llegada' });
  if (estado.registro.length > MAX_REGISTRO) estado.registro.splice(0, estado.registro.length - MAX_REGISTRO);
  return estado;
}

async function sincronizar(almacen, usuario, { calle, acciones = [] }, ahoraMs, nombreNuevo = null) {
  if (typeof calle !== 'string' || !calle) throw malaPeticion('Falta la calle.');
  const m = await almacen.conectar(calle, usuario, ahoraMs);
  if (!m) throw prohibido('No juegas en esta calle.');
  const lista = validarAcciones(acciones);
  const ahora = intervaloDesdeMs(ahoraMs);
  for (let intento = 0; intento < INTENTOS; intento++) {
    const leido = await almacen.leerEstado(calle);
    if (!leido) throw new ErrorServidor(404, 'Esa calle ya no existe.');
    let estado = actualizar(structuredClone(leido.estado));
    if (!estado.locales[m.indice] || estado.locales[m.indice].bot) {
      estado = avanzarCalle(estado, ahora, { restante: PRESUPUESTO_INTERVALOS }).estado;
      abrirLocalSiHaceFalta(estado, m.indice, nombreNuevo);
    }
    const r = procesar(estado, m.indice, lista, ahora);
    if (await almacen.guardarEstado(calle, r.estado, leido.version)) {
      const registro = [
        ...r.aceptadas.map((n) => ({ ...lista[n], aceptada: true, motivo: null })),
        ...r.rechazadas.map(({ n, motivo }) => ({ ...lista[n], aceptada: false, motivo })),
      ].map(({ intervalo, accion, aceptada, motivo }) => ({ intervalo, accion, aceptada, motivo }));
      if (registro.length) await almacen.registrarAcciones(calle, usuario, registro);
      return {
        ok: true, calle: { id: calle, indice: m.indice }, version: leido.version + 1, estado: vistaPara(r.estado, m.indice),
        rechazadas: r.rechazadas, noProcesadas: r.noProcesadas, pendiente: r.pendiente,
        miembros: await listaMiembros(almacen, calle), horaServidor: ahoraMs,
      };
    }
  }
  throw new ErrorServidor(503, 'La calle está muy ocupada. Prueba otra vez.');
}

/** Quién es miembro de la calle (403 si no): el chat es solo para quien juega en ella. */
async function miembroDe(almacen, usuario, calle) {
  if (typeof calle !== 'string' || !calle) throw malaPeticion('Falta la calle.');
  const m = await almacen.miembro(calle, usuario);
  if (!m) throw prohibido('No juegas en esta calle.');
  return m;
}

/** Mensaje tal como lo ve el jugador: sin ids de usuario, con `mio` para distinguir los tuyos. */
function vistaMensaje(f, indice, mio) {
  return { id: f.id, indice, nombre: f.nombre ?? null, texto: f.texto, creado: f.creado, mio };
}

async function enviarMensaje(almacen, usuario, { calle, texto }, ahoraMs) {
  const m = await miembroDe(almacen, usuario, calle);
  const limpio = limpiarMensaje(texto);
  if (!limpio.ok) throw malaPeticion(limpio.error);
  const guardado = await almacen.guardarMensaje(calle, usuario, limpio.texto, ahoraMs, ESPERA_MENSAJE_MS);
  if (!guardado) throw new ErrorServidor(429, 'Vas muy rápido, espera un momento.');
  return {
    ok: true,
    mensaje: vistaMensaje({ id: guardado.id, nombre: guardado.nombre, texto: limpio.texto, creado: guardado.creado }, m.indice, true),
  };
}

async function listarMensajes(almacen, usuario, { calle, desde, limite }) {
  await miembroDe(almacen, usuario, calle);
  if (desde !== undefined && desde !== null && (!Number.isSafeInteger(desde) || desde < 0)) throw malaPeticion('«desde» no es válido.');
  if (limite !== undefined && limite !== null && (!Number.isInteger(limite) || limite < 1 || limite > MAX_HISTORIAL)) {
    throw malaPeticion(`El límite va de 1 a ${MAX_HISTORIAL}.`);
  }
  const filas = await almacen.listarMensajes(calle, { desde: desde ?? 0, limite: limite ?? MAX_HISTORIAL });
  return { ok: true, mensajes: filas.map((f) => vistaMensaje(f, f.indice ?? null, f.usuario === usuario)) };
}

/**
 * Atiende una petición de un usuario ya autenticado.
 * peticion: { op: 'crear', nombreCalle, nombreLocal, bots? } | { op: 'unirse', codigo, nombreLocal }
 *         | { op: 'sincronizar', calle, acciones: [{ intervalo, accion }] } | { op: 'calles' }
 *         | { op: 'enviarMensaje', calle, texto } | { op: 'listarMensajes', calle, desde?, limite? }
 * Devuelve { ok: true, ... } o lanza ErrorServidor. crear, unirse y sincronizar devuelven también
 * miembros: [{ indice, nombre, ultimaConexion }] y horaServidor (ms), para saber quién está conectado.
 * enviarMensaje devuelve { ok, mensaje } y listarMensajes { ok, mensajes: [{ id, indice, nombre, texto, creado, mio }] }.
 */
export async function atender(almacen, usuario, peticion, ahoraMs = Date.now(), semilla = null) {
  if (!usuario) throw new ErrorServidor(401, 'Tienes que entrar con tu cuenta.');
  if (!peticion || typeof peticion !== 'object') throw malaPeticion('Petición vacía.');
  switch (peticion.op) {
    case 'crear': return crear(almacen, usuario, peticion, ahoraMs, semilla ?? crypto.getRandomValues(new Uint32Array(1))[0]);
    case 'unirse': return unirse(almacen, usuario, peticion, ahoraMs);
    case 'sincronizar': return sincronizar(almacen, usuario, peticion, ahoraMs);
    case 'calles': return { ok: true, calles: await almacen.callesDe(usuario) };
    case 'enviarMensaje': return enviarMensaje(almacen, usuario, peticion, ahoraMs);
    case 'listarMensajes': return listarMensajes(almacen, usuario, peticion);
    default: throw malaPeticion('Operación desconocida.');
  }
}

/** Almacén en memoria (tests y modo de prueba del navegador). Guarda copias, como haría una base de datos. */
export function crearAlmacenMemoria() {
  // id → { id, nombre, codigo, creadaPor, version, estado, miembros: Map(usuario → indice),
  //        conexiones: { usuario: ms de la última conexión }, acciones: [] }
  const calles = new Map();
  const copia = (x) => structuredClone(x);
  return {
    calles,
    async crearCalle({ nombre, codigo, creadaPor, estado }) {
      for (const c of calles.values()) if (c.codigo === codigo) throw { duplicado: true };
      const id = `calle-${calles.size + 1}`; // no se borran calles: el número no se repite
      calles.set(id, { id, nombre, codigo, creadaPor, version: 1, estado: copia(estado), miembros: new Map(), conexiones: {}, acciones: [] });
      return id;
    },
    async calleDeCodigo(codigo) {
      for (const c of calles.values()) if (c.codigo === codigo) return { id: c.id, nombre: c.nombre };
      return null;
    },
    async miembro(id, usuario) {
      const c = calles.get(id);
      return c && c.miembros.has(usuario) ? { indice: c.miembros.get(usuario) } : null;
    },
    async miembros(id) {
      const c = calles.get(id);
      return [...(c?.miembros ?? [])].map(([usuario, indice]) => ({
        usuario, indice, nombre: null, ultimaConexion: c.conexiones?.[usuario] ?? null,
      }));
    },
    async conectar(id, usuario, ahoraMs) {
      const c = calles.get(id);
      if (!c || !c.miembros.has(usuario)) return null;
      c.conexiones = { ...c.conexiones, [usuario]: ahoraMs };
      return { indice: c.miembros.get(usuario) };
    },
    async anadirMiembro(id, usuario, indice) {
      const c = calles.get(id);
      if (c.miembros.has(usuario) || [...c.miembros.values()].includes(indice)) return false;
      c.miembros.set(usuario, indice);
      return true;
    },
    async leerEstado(id) {
      const c = calles.get(id);
      return c ? { version: c.version, estado: copia(c.estado) } : null;
    },
    async guardarEstado(id, estado, versionAnterior) {
      const c = calles.get(id);
      if (!c || c.version !== versionAnterior) return false;
      c.estado = copia(estado);
      c.version += 1;
      return true;
    },
    async registrarAcciones(id, usuario, lista) {
      calles.get(id)?.acciones.push(...lista.map((a) => ({ usuario, ...copia(a) })));
    },
    async guardarMensaje(id, usuario, texto, ahoraMs, esperaMs) {
      const c = calles.get(id);
      if (!c) return null;
      c.mensajes ??= [];
      for (const m of c.mensajes) if (m.usuario === usuario && m.creado > ahoraMs - esperaMs) return null;
      c.ultimoMensaje = (c.ultimoMensaje ?? 0) + 1;
      c.mensajes.push({ id: c.ultimoMensaje, usuario, texto, creado: ahoraMs });
      if (c.mensajes.length > 500) c.mensajes.splice(0, c.mensajes.length - 500); // el modo de prueba vive en localStorage
      return { id: c.ultimoMensaje, creado: ahoraMs, nombre: null };
    },
    async listarMensajes(id, { desde = 0, limite = 100 }) {
      const c = calles.get(id);
      return (c?.mensajes ?? []).filter((m) => m.id > desde).slice(-limite)
        .map((m) => ({ ...m, indice: c.miembros.get(m.usuario) ?? null, nombre: null }));
    },
    async callesDe(usuario) {
      return [...calles.values()].filter((c) => c.miembros.has(usuario))
        .map((c) => ({ id: c.id, nombre: c.nombre, codigo: c.codigo, indice: c.miembros.get(usuario) }));
    },
  };
}
