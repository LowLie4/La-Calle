// Avisos (notificaciones; docs/avisos.md): textos y horario de silencio, ajustes, novedades de un estado y agrupación, lo que manda
// el servidor (con una suscripción y un enviador falsos) y el cifrado de Web Push.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  TIPOS_AVISO, IDS_AVISO, IDS_AVISO_PUSH, SILENCIO_POR_DEFECTO, enSilencio, minutoEnZona, quiereAviso, componerAviso, etiquetaAviso,
} from '../servidor/textoAviso.js';
import {
  crearAvisador, sucesosDeAcciones, validarSuscripcion, suscripcionesEnMemoria, ENDPOINT_VALIDO, MAX_SUSCRIPCIONES, RECIEN_CONECTADO_MS, ESPERA_PRUEBA_MS,
} from '../servidor/avisos.js';
import { aBase64Url, deBase64Url, cifrar, importarClavesVapid, cabeceraVapid, enviarPush } from '../servidor/webPush.js';
import { atender, crearAlmacenMemoria } from '../servidor/sync.js';
import {
  CLAVE_AVISOS, leerAjustes, guardarAjustes, normalizarAjustes, horaDeMinuto, minutoDeHora, sucesosDeEstado, crearAgrupador, destinoDeBusqueda,
} from '../js/avisos/logica.js';
import { datosDeSuscripcion, suscribir } from '../js/avisos/suscripcion.js';
import { PESTANAS } from '../js/ui/paneles.js';
import { crearPanelAvisos } from '../js/ui/panelAvisos.js';
import { T } from '../js/textos.js';
import { ponerSabotaje, asegurarSabotajes } from '../js/sim/sabotajes.js';
import { EPOCA_MS, MS_POR_INTERVALO } from '../js/sim/tiempo.js';

const MINUTO = 60000;
const HORA = 60 * MINUTO;
const T0 = EPOCA_MS + 400 * 24 * HORA + 13 * HORA; // las 13:00 UTC
const claves = { p256dh: 'B'.padEnd(87, 'A'), auth: 'C'.repeat(22) };
const endpoint = (n) => `https://fcm.googleapis.com/fcm/send/${n}`;
const datos = (n, extra = {}) => ({ suscripcion: { endpoint: endpoint(n), ...claves }, zona: 'UTC', ...extra });

// ---------- Textos, silencio y filtro ----------

test('tipos: todos con texto, espera y destino que existe; los del servidor caben en la cabecera Topic', () => {
  assert.deepEqual(IDS_AVISO, ['broma', 'libre', 'alianza', 'chat', 'misiones', 'local']);
  assert.deepEqual(IDS_AVISO_PUSH, ['broma', 'libre', 'alianza', 'chat']);
  for (const id of IDS_AVISO) {
    const t = TIPOS_AVISO[id];
    assert.ok(t.espera >= 5 * MINUTO && t.nombre && t.detalle && t.icono, id);
    assert.ok(t.abrir === 'arreglo' || t.abrir === 'chat' || PESTANAS.includes(t.abrir), `${id} abre ${t.abrir}`); // sin red, el Chat no está en la lista
    for (const [que, par] of Object.entries(t.textos)) assert.ok(par.length === 2 && par.every((x) => x.length > 5), `${id}.${que}`);
    assert.match(etiquetaAviso(id), /^[A-Za-z0-9_-]{1,32}$/);
    if (t.push) assert.ok(Number.isInteger(t.vida) && t.vida > 0, id);
  }
});

test('horario de silencio: cruza la medianoche, incluye la primera hora y no la última', () => {
  const s = SILENCIO_POR_DEFECTO;
  assert.deepEqual([s.desde, s.hasta], [23 * 60, 8 * 60]);
  assert.equal(enSilencio(23 * 60, s), true);
  assert.equal(enSilencio(3 * 60, s), true);
  assert.equal(enSilencio(8 * 60 - 1, s), true);
  assert.equal(enSilencio(8 * 60, s), false);
  assert.equal(enSilencio(22 * 60 + 59, s), false);
  assert.equal(enSilencio(15 * 60, { desde: 14 * 60, hasta: 16 * 60 }), true, 'en el mismo día');
  assert.equal(enSilencio(17 * 60, { desde: 14 * 60, hasta: 16 * 60 }), false);
  assert.equal(enSilencio(600, { desde: 600, hasta: 600 }), false, 'dos horas iguales: sin silencio');
  assert.equal(enSilencio(0, { ...s, activo: false }), false);
  assert.equal(enSilencio(0, null), false);
});

test('minutoEnZona: la hora de cada sitio, con el cambio de verano; una zona rara cuenta como UTC', () => {
  const enero = Date.UTC(2027, 0, 15, 22, 30);
  const julio = Date.UTC(2027, 6, 15, 22, 30);
  assert.equal(minutoEnZona(enero, 'Europe/Madrid'), 23 * 60 + 30);
  assert.equal(minutoEnZona(julio, 'Europe/Madrid'), 30);
  assert.equal(minutoEnZona(enero, 'UTC'), 22 * 60 + 30);
  assert.equal(minutoEnZona(enero, 'Marte/Olimpo'), 22 * 60 + 30);
});

test('quiereAviso: tipo apagado, silencio y tipo desconocido', () => {
  const silencio = { desde: 23 * 60, hasta: 8 * 60 };
  assert.equal(quiereAviso('chat', 12 * 60, { apagados: [], silencio }), true);
  assert.equal(quiereAviso('chat', 12 * 60, { apagados: ['chat'], silencio }), false);
  assert.equal(quiereAviso('chat', 2 * 60, { apagados: [], silencio }), false);
  assert.equal(quiereAviso('chat', 2 * 60, { apagados: [], silencio: null }), true);
  assert.equal(quiereAviso('toString', 12 * 60), false);
});

test('componerAviso: uno, varios, mensajes contados y categoría', () => {
  assert.equal(componerAviso([]), null);
  assert.equal(componerAviso([{ tipo: 'broma', que: 'inventado' }]), null);
  const uno = componerAviso([{ tipo: 'broma', que: 'broma' }]);
  assert.equal(uno.titulo, '😈 Te han gastado una broma');
  assert.equal(uno.abrir, 'arreglo');
  assert.match(componerAviso([{ tipo: 'alianza', que: 'recomendado' }, { tipo: 'alianza', que: 'propuesta' }]).titulo, /Te proponen una alianza/);
  assert.match(componerAviso([{ tipo: 'alianza', que: 'recomendado' }, { tipo: 'alianza', que: 'propuesta' }]).texto, /Y otra novedad más\.$/);
  assert.match(componerAviso([{ tipo: 'misiones', que: 'subir' }, { tipo: 'misiones', que: 'diaria' }]).titulo, /subir de categoría/, 'manda lo más importante');
  assert.match(componerAviso([1, 2, 3].map(() => ({ tipo: 'misiones', que: 'mision' }))).texto, /Y otras 2 novedades\.$/);
  assert.equal(componerAviso([{ tipo: 'chat', que: 'mensajes', n: 1 }]).texto, 'Tienes 1 mensaje nuevo.');
  assert.equal(componerAviso([{ tipo: 'chat', que: 'mensajes', n: 1 }, { tipo: 'chat', que: 'mensajes', n: 2 }]).texto, 'Tienes 3 mensajes nuevos.');
  assert.equal(componerAviso([{ tipo: 'chat', que: 'mensajes' }]).texto, TIPOS_AVISO.chat.textos.mensajes[1], 'el servidor no los cuenta');
  assert.match(componerAviso([{ tipo: 'misiones', que: 'subir', dato: 'Bistró' }]).texto, /te espera Bistró\.$/);
});

// ---------- Ajustes ----------

test('ajustes: apagados por defecto, clave nueva y a prueba de datos rotos', () => {
  const m = new Map();
  const almacen = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const a = leerAjustes(almacen);
  assert.deepEqual(a, { activo: false, push: false, apagados: [], silencio: { ...SILENCIO_POR_DEFECTO }, ultimos: {}, firma: null });
  a.activo = true;
  a.apagados = ['chat'];
  a.silencio.desde = 600;
  guardarAjustes(almacen, a);
  assert.deepEqual([...m.keys()], [CLAVE_AVISOS]);
  assert.equal(CLAVE_AVISOS, 'la-calle:avisos');
  assert.deepEqual(leerAjustes(almacen), a);
  m.set(CLAVE_AVISOS, '{roto');
  assert.equal(leerAjustes(almacen).activo, false);
  const raro = normalizarAjustes({ activo: 'sí', apagados: ['chat', 'nada'], silencio: { desde: -1, hasta: 99999 }, ultimos: { chat: 5, otro: 1, broma: 'x' } });
  assert.deepEqual(raro, { activo: false, push: false, apagados: ['chat'], silencio: { ...SILENCIO_POR_DEFECTO }, ultimos: { chat: 5 }, firma: null });
  assert.doesNotThrow(() => guardarAjustes({ setItem() { throw new Error('lleno'); } }, a));
});

test('horas de los campos ↔ minutos', () => {
  assert.equal(horaDeMinuto(23 * 60), '23:00');
  assert.equal(horaDeMinuto(8 * 60 + 5), '08:05');
  assert.equal(minutoDeHora('08:05'), 485);
  assert.equal(minutoDeHora('08:05:30'), 485);
  for (const malo of ['', '24:00', '8:5', '10:75', undefined]) assert.equal(minutoDeHora(malo), null, String(malo));
});

// ---------- Novedades de un estado ----------

/** Calle con Ana (0) y Beto (1), sin vecinos automáticos y con las bromas permitidas. */
async function calleDeDos(avisador = null) {
  const almacen = crearAlmacenMemoria();
  const c = await atender(almacen, 'ana', { op: 'crear', nombreCalle: 'Calle Mayor', nombreLocal: 'Casa Ana', bots: 0, sabotajes: true }, T0, 1234, avisador);
  const b = await atender(almacen, 'beto', { op: 'unirse', codigo: c.calle.codigo, nombreLocal: 'Bar Beto' }, T0);
  return { almacen, id: c.calle.id, estado: b.estado };
}
const nuevos = (antes, despues) => {
  const vistos = new Set(sucesosDeEstado(antes).map((s) => s.clave));
  return sucesosDeEstado(despues).filter((s) => !vistos.has(s.clave)).map((s) => [s.tipo, s.que]);
};

test('sucesosDeEstado: broma, broma acabada, alarma y ayuda, solo del local del jugador y sin decir quién', async () => {
  const { estado } = await calleDeDos();
  assert.equal(estado.jugador, 1);
  assert.deepEqual(nuevos(estado, estado), []);
  const conBroma = structuredClone(estado);
  ponerSabotaje(conBroma, 1, 'mancha', conBroma.intervalo, 0); // con cámara: consta el autor
  assert.deepEqual(nuevos(estado, conBroma), [['broma', 'broma']]);
  assert.ok(!('de' in sucesosDeEstado(conBroma).find((s) => s.tipo === 'broma')));
  const alOtro = structuredClone(estado);
  ponerSabotaje(alOtro, 0, 'mancha', alOtro.intervalo);
  assert.deepEqual(nuevos(estado, alOtro), []);

  const acabada = (como, extra = {}) => {
    const e = structuredClone(conBroma);
    const s = asegurarSabotajes(e.locales[1]);
    const { uid, id, inicio } = s.activos[0];
    s.activos = [];
    s.recibidos = [{ uid, id, intervalo: inicio, fin: e.intervalo, como, ...extra }];
    return e;
  };
  assert.deepEqual(nuevos(conBroma, acabada('tiempo')), [['libre', 'fin']]);
  assert.deepEqual(nuevos(conBroma, acabada('limpio', { ayuda: 0 })), [['libre', 'ayuda']]);
  assert.deepEqual(nuevos(conBroma, acabada('pagado')), [], 'si la arregla él, no es noticia');
  assert.deepEqual(nuevos(estado, acabada('frustrado')), [['broma', 'alarma']]);
});

test('sucesosDeEstado: propuesta, misiones, categoría y local cerrado', async () => {
  const { estado } = await calleDeDos();
  const propuesta = structuredClone(estado);
  propuesta.locales[0].vecindad = { propuesta: { a: 1, intervalo: propuesta.intervalo } };
  assert.deepEqual(nuevos(estado, propuesta), [['alianza', 'propuesta']]);

  const diaria = structuredClone(estado);
  diaria.locales[1].diaria = { dia: 5, misiones: [{ id: 'd0', hecha: true, reclamada: false }, { id: 'd1', hecha: false, reclamada: false }] };
  assert.deepEqual(nuevos(estado, diaria), [['misiones', 'diaria']]);
  const cobrada = structuredClone(diaria);
  cobrada.locales[1].diaria.misiones[0].reclamada = true;
  assert.deepEqual(nuevos(estado, cobrada), []);

  const cerrado = structuredClone(estado);
  cerrado.intervalo = cerrado.locales[1].abiertoHasta;
  assert.deepEqual(nuevos(estado, cerrado), [['local', 'cerrado']]);
  const solo = structuredClone(cerrado);
  delete solo.locales[1].abiertoHasta; // en solitario, jugando, no hay límite
  assert.deepEqual(nuevos(estado, solo), []);
});

test('agrupador: junta lo del mismo tipo y espera entre avisos', () => {
  const ultimos = {};
  const g = crearAgrupador(ultimos);
  const mensaje = { tipo: 'chat', que: 'mensajes', n: 1 };
  g.anadir(mensaje);
  g.anadir({ tipo: 'broma', que: 'broma' });
  assert.deepEqual(g.sacar(T0).map((a) => a.tipo).sort(), ['broma', 'chat'], 'cada tipo, por su cuenta');
  assert.deepEqual(ultimos, { chat: T0, broma: T0 });
  assert.deepEqual(g.sacar(T0 + HORA), [], 'no queda nada');
  g.anadir(mensaje);
  assert.equal(g.sacar(T0 + HORA).length, 1);
  const espera = TIPOS_AVISO.chat.espera;
  g.anadir(mensaje);
  g.anadir(mensaje);
  assert.deepEqual(g.sacar(T0 + HORA + espera - 1), []);
  assert.equal(g.pendientes(), 2);
  assert.equal(g.sacar(T0 + HORA + espera)[0].texto, 'Tienes 2 mensajes nuevos.');
  g.anadir(mensaje);
  assert.equal(g.sacar(T0).length, 1, 'con el reloj hacia atrás no se queda mudo');
  g.anadir(mensaje);
  g.vaciar();
  assert.equal(g.pendientes(), 0);
});

test('destinoDeBusqueda: saca lo del aviso y deja el resto de la dirección igual', () => {
  assert.deepEqual(destinoDeBusqueda('?aviso=chat&calle=abc'), { destino: { abrir: 'chat', calle: 'abc' }, busqueda: '' });
  assert.deepEqual(destinoDeBusqueda('?red-prueba&aviso=misiones'), { destino: { abrir: 'misiones', calle: null }, busqueda: '?red-prueba' });
  assert.deepEqual(destinoDeBusqueda('?red-prueba&calle=x'), { destino: null, busqueda: '?red-prueba&calle=x' });
  assert.deepEqual(destinoDeBusqueda(''), { destino: null, busqueda: '' });
});

// ---------- Suscripción del navegador ----------

test('suscribir: reutiliza la que hay y la cambia si las claves del juego son otras', async () => {
  const publica = aBase64Url(new Uint8Array(65).fill(4));
  let actual = null;
  const pedidas = [];
  const crear = (clave) => ({
    options: { applicationServerKey: clave.buffer }, bajas: 0,
    async unsubscribe() { this.bajas += 1; actual = null; return true; },
    toJSON: () => ({ endpoint: endpoint('n'), keys: claves }),
  });
  const registro = { pushManager: { getSubscription: async () => actual, subscribe: async (o) => { pedidas.push(o); actual = crear(o.applicationServerKey); return actual; } } };
  const s = await suscribir(registro, publica);
  assert.equal(pedidas[0].userVisibleOnly, true);
  assert.equal(await suscribir(registro, publica), s);
  assert.equal(pedidas.length, 1);
  await suscribir(registro, aBase64Url(new Uint8Array(65).fill(5)));
  assert.equal(s.bajas, 1);
  assert.equal(pedidas.length, 2);
  assert.deepEqual(datosDeSuscripcion(s), { endpoint: endpoint('n'), ...claves });
  assert.equal(datosDeSuscripcion(null), null);
});

// ---------- Panel (Ajustes y avisos con la pestaña oculta) ----------

/** Navegador de mentira con lo justo para el panel. permiso: el que hay; respuesta: lo que contesta el jugador si se le pide. */
function panelFalso({ permiso = 'default', respuesta = 'granted', ajustes = null, estado, calle = null, clavePublica = '', llamar = async () => ({ ok: false }), sesion = null, waiting = null } = {}) {
  const m = new Map(ajustes ? [[CLAVE_AVISOS, JSON.stringify(ajustes)]] : []);
  const almacen = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const elementos = new Map();
  const elemento = (sel) => {
    if (!elementos.has(sel)) elementos.set(sel, { dataset: {}, focus() {}, textContent: '', hidden: false, checked: false, disabled: false, value: '' });
    return elementos.get(sel);
  };
  const oyentes = {};
  const contenedor = { querySelector: elemento, querySelectorAll: () => [], addEventListener: (tipo, fn) => { oyentes[tipo] = fn; } };
  const v = { pedidos: 0, vistos: [], abiertos: [], llamadas: [], estado, bajas: 0, mensajeSw: null };
  let suscripcion = null;
  const registro = {
    active: {}, waiting,
    getNotifications: async () => [],
    showNotification: async (titulo, o) => { v.vistos.push({ titulo, ...o }); },
    pushManager: {
      getSubscription: async () => suscripcion,
      subscribe: async () => { suscripcion = { endpoint: endpoint('n'), toJSON: () => ({ endpoint: endpoint('n'), keys: claves }), unsubscribe: async () => { v.bajas += 1; suscripcion = null; } }; return suscripcion; },
    },
  };
  class Notificacion {
    static permission = permiso;
    static async requestPermission() { v.pedidos += 1; Notificacion.permission = respuesta; return respuesta; }
  }
  const panel = crearPanelAvisos({
    ventana: { Notification: Notificacion, PushManager: class {}, navigator: { userAgent: '', serviceWorker: { addEventListener: (t, fn) => { v.mensajeSw = fn; } } } },
    documento: { baseURI: 'https://ejemplo.test/La-Calle/', hidden: false, activeElement: null },
    almacen, contenedor, registro: Promise.resolve(registro), clavePublica,
    conexion: async () => ({ sesion: async () => sesion, llamar: async (p) => { v.llamadas.push(p); return llamar(p); } }),
    leerEstado: () => v.estado, ahora: () => Date.now(), calle: () => calle, pruebas: () => false, abrir: (d) => v.abiertos.push(d),
  });
  const pulsar = (accion) => oyentes.click({ target: { closest: () => ({ dataset: { avisos: accion } }) } });
  const cambiar = (dataset, extra) => oyentes.change({ target: { dataset, ...extra } });
  return { panel, v, pulsar, cambiar, elemento: (n) => elemento(`[data-avisos="${n}"]`), guardado: () => leerAjustes(almacen) };
}
const reposar = () => new Promise((ok) => setTimeout(ok, 10));
const SIN_SILENCIO = { activo: false, desde: 0, hasta: 0 };

test('panel: el permiso solo se pide al pulsar, y si se niega no se activa nada', async () => {
  const { estado } = await calleDeDos();
  const a = panelFalso({ estado });
  a.panel.actualizarAjustes();
  a.panel.alOcultar();
  await reposar();
  assert.equal(a.v.pedidos, 0);
  assert.equal(a.elemento('opciones').hidden, true);
  await a.pulsar('activar');
  await reposar();
  assert.equal(a.v.pedidos, 1);
  assert.equal(a.guardado().activo, true);
  assert.equal(a.elemento('opciones').hidden, false);
  assert.equal(a.elemento('nota-push').textContent, T.avisos.push['sin-servidor'], 'sin clave en la web, el push queda apagado y se explica');
  assert.equal(a.elemento('push').disabled, true);

  const b = panelFalso({ estado, respuesta: 'denied' });
  await b.pulsar('activar');
  assert.equal(b.guardado().activo, false);
  assert.equal(b.elemento('estado').textContent, T.avisos.estado.bloqueado);
  assert.equal(b.elemento('activar').hidden, true);
});

test('panel: con la pestaña oculta avisa de lo nuevo; a la vista, apagado el tipo o en silencio, no', async () => {
  const { estado } = await calleDeDos();
  const conBroma = structuredClone(estado);
  ponerSabotaje(conBroma, 1, 'mancha', conBroma.intervalo);
  const probar = async (ajustes, antes = () => {}) => {
    const p = panelFalso({ estado, calle: 'calle-1', permiso: 'granted', ajustes: { activo: true, silencio: SIN_SILENCIO, ...ajustes } });
    p.panel.alOcultar();
    antes(p);
    p.panel.revisar(conBroma);
    p.panel.revisar(conBroma);
    p.panel.mensajes(2);
    await reposar();
    p.panel.alVolver();
    return p.v.vistos;
  };
  const vistos = await probar({});
  assert.deepEqual(vistos.map((x) => [x.tag, x.data.abrir, x.data.calle]), [['la-calle-broma', 'arreglo', 'calle-1'], ['la-calle-chat', 'chat', 'calle-1']]);
  assert.equal(vistos[1].body, 'Tienes 2 mensajes nuevos.');
  assert.deepEqual((await probar({}, (p) => p.panel.alVolver())), [], 'a la vista');
  assert.deepEqual((await probar({ activo: false })), []);
  assert.deepEqual((await probar({ apagados: ['broma'] })).map((x) => x.tag), ['la-calle-chat']);
  const hora = new Date();
  const ya = hora.getHours() * 60 + hora.getMinutes();
  assert.deepEqual(await probar({ silencio: { activo: true, desde: (ya + 1435) % 1440, hasta: (ya + 5) % 1440 } }), [], 'en silencio');
  assert.deepEqual((await probar({ ultimos: { broma: Date.now() - 1000 } })).map((x) => x.tag), ['la-calle-chat'], 'hace nada que salió otro igual');
});

test('panel: push con el juego cerrado: suscribirse, guardar en el servidor una sola vez y darse de baja', async () => {
  const { estado } = await calleDeDos();
  const servidor = (publica) => async (p) => (p.op === 'avisosPush' ? { ok: true, activo: true, publica } : { ok: true });
  const base = { estado, calle: 'calle-1', permiso: 'granted', ajustes: { activo: true }, clavePublica: 'CLAV', sesion: { id: 'beto' } };
  const a = panelFalso({ ...base, llamar: servidor('CLAV') });
  a.panel.actualizarAjustes();
  await reposar();
  assert.equal(a.elemento('push').disabled, false);
  a.cambiar({ avisos: 'push' }, { checked: true });
  await reposar();
  assert.equal(a.guardado().push, true);
  const guardadas = () => a.v.llamadas.filter((p) => p.op === 'guardarSuscripcion');
  assert.equal(guardadas().length, 1);
  assert.equal(validarSuscripcion(guardadas()[0]).error, undefined, 'el servidor la admite tal cual');
  a.panel.actualizarAjustes();
  await reposar();
  assert.equal(guardadas().length, 1, 'sin cambios no se repite');
  await a.panel.alSalirDeCuenta();
  assert.deepEqual(a.v.llamadas.at(-1), { op: 'borrarSuscripcion', endpoint: endpoint('n') });
  assert.equal(a.v.bajas, 1);
  assert.deepEqual([a.guardado().push, a.guardado().firma], [false, null]);

  for (const [extra, nota] of [
    [{ llamar: servidor('OTRA') }, 'claves'], [{ llamar: async () => ({ ok: false, estadoHttp: 400, error: 'Operación desconocida.' }) }, 'sin-servidor'],
    [{ llamar: async () => ({ ok: false, sinRed: true }) }, 'sin-red'], [{ sesion: null }, 'sin-cuenta'], [{ llamar: servidor('CLAV'), waiting: {} }, 'actualizar'],
  ]) {
    const b = panelFalso({ ...base, ...extra });
    b.panel.actualizarAjustes();
    await reposar();
    assert.equal(b.elemento('nota-push').textContent, T.avisos.push[nota], nota);
    assert.equal(b.elemento('push').disabled, true, nota);
  }
});

test('panel: el service worker dice qué abrir al pulsar un aviso', async () => {
  const { estado } = await calleDeDos();
  const { v } = panelFalso({ estado });
  v.mensajeSw({ data: { tipo: 'version' } });
  v.mensajeSw({ data: { tipo: 'aviso', abrir: 'chat', calle: 'x' } });
  assert.deepEqual(v.abiertos, [{ abrir: 'chat', calle: 'x' }]);
});

// ---------- Servidor ----------

test('ENDPOINT_VALIDO: solo los servicios de push conocidos (lo mismo que la tabla)', () => {
  for (const bueno of [endpoint('a'), 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://wns2-par02p.notify.windows.com/w/?token=x']) {
    assert.match(bueno, ENDPOINT_VALIDO);
  }
  for (const malo of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.malo.test/x', 'https://malo.test/fcm.googleapis.com/', 'https://a@malo.test/',
    'https://fcm.googleapis.com:8080/x', 'https://fcm.googleapis.com@malo.test/', 'https://malopush.apple.com/x', 'https://127.0.0.1/', 'https://fcm.googleapis.com']) {
    assert.doesNotMatch(malo, ENDPOINT_VALIDO);
  }
  const sql = readFileSync(new URL('../supabase/migrations/20261223200000_suscripciones_push.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes(`'${ENDPOINT_VALIDO.source.replaceAll('\\/', '/')}'`), 'la tabla y la función comprueban lo mismo');
});

test('validarSuscripcion: forma, tipos conocidos, silencio y zona', () => {
  const bien = validarSuscripcion(datos('a', { apagados: ['chat', 'inventado'], silencio: { desde: 1380, hasta: 480, otro: 1 }, zona: 'Europe/Madrid' }));
  assert.deepEqual(bien.datos, { endpoint: endpoint('a'), ...claves, zona: 'Europe/Madrid', apagados: ['chat'], silencio: { desde: 1380, hasta: 480 } });
  assert.equal(validarSuscripcion(datos('a')).datos.silencio, null);
  for (const malo of [{}, undefined, datos('a', { zona: 'Marte/Olimpo' }), datos('a', { zona: 7 }), datos('a', { silencio: { desde: 1, hasta: 1440 } }), datos('a', { apagados: 'chat' }),
    { suscripcion: { endpoint: 'https://malo.test/', ...claves } }, { suscripcion: { endpoint: endpoint('a'), p256dh: 'corta', auth: claves.auth } },
    { suscripcion: { endpoint: endpoint('a'), p256dh: claves.p256dh, auth: `${claves.auth}=` } }, { suscripcion: { endpoint: endpoint('a'.repeat(1000)), ...claves } }]) {
    assert.ok(validarSuscripcion(malo).error, JSON.stringify(malo)?.slice(0, 80));
  }
});

/** Avisador sobre un almacén, con un enviador falso que apunta lo que sale. acabar(): espera a lo que quede por detrás. */
function avisadorFalso(almacen, responder = () => 201) {
  const enviados = [];
  const detras = [];
  const fallos = [];
  const avisador = crearAvisador({
    almacen, publica: 'PUBLICA', segundoPlano: (p) => detras.push(p), alFallar: (e) => fallos.push(e),
    enviar: async (s, contenido, opciones) => { enviados.push({ a: s.usuario, endpoint: s.endpoint, ...JSON.parse(contenido), opciones }); return responder(s); },
  });
  return { avisador, enviados, fallos, acabar: () => Promise.all(detras) };
}

test('sincronizar avisa a la víctima de una broma sin decir quién ha sido, y a nadie más', async () => {
  const { almacen, id, estado } = await calleDeDos();
  const { avisador, enviados, fallos, acabar } = avisadorFalso(almacen);
  const pedir = (usuario, peticion, t) => atender(almacen, usuario, peticion, t, null, avisador);
  assert.deepEqual(await pedir('beto', { op: 'guardarSuscripcion', ...datos('beto') }, T0), { ok: true });
  await pedir('ana', { op: 'guardarSuscripcion', ...datos('ana') }, T0);

  // Las dos partidas tienen protección de recién llegadas y poco dinero: se les quita para poder bromear.
  const leido = await almacen.leerEstado(id);
  for (const l of leido.estado.locales) { l.sabotajes.protegidoHasta = 0; l.dinero = 1e7; }
  assert.equal(await almacen.guardarEstado(id, leido.estado, leido.version), true);
  const t = T0 + MINUTO; // Beto cerró el juego hace un minuto
  const r = await pedir('ana', { op: 'sincronizar', calle: id, acciones: [{ intervalo: estado.intervalo + 9, accion: { tipo: 'sabotear', objetivo: 1, sabotaje: 'mancha' } }] }, t);
  assert.deepEqual(r.rechazadas, []);
  await acabar();
  assert.deepEqual(fallos, []);
  assert.equal(enviados.length, 1);
  const [{ opciones, ...aviso }] = enviados;
  assert.deepEqual(aviso, { a: 'beto', endpoint: endpoint('beto'), tipo: 'broma', titulo: '😈 Te han gastado una broma', texto: TIPOS_AVISO.broma.textos.broma[1], abrir: 'arreglo', calle: id });
  assert.deepEqual(opciones, { vida: TIPOS_AVISO.broma.vida, tema: 'la-calle-broma', ahoraMs: t });
  assert.ok(!/ana/i.test(JSON.stringify(aviso)), 'ni rastro de quién ha sido');
});

test('sucesosDeAcciones: qué se cuenta y a quién', () => {
  const estado = {
    intervalo: 100,
    locales: [{ vecindad: { propuesta: { a: 1, intervalo: 100 } }, sabotajes: { enviados: [{ id: 'mancha', a: 1, resultado: 'frustrado' }, { id: 'basura', a: 2, resultado: 'pillado' }] } }, {}, {}],
  };
  const de = (...acciones) => sucesosDeAcciones(estado, 0, acciones).map((s) => [s.para, s.tipo, s.que]);
  assert.deepEqual(de({ tipo: 'sabotear', objetivo: 1, sabotaje: 'mancha' }), [[1, 'broma', 'alarma']]);
  assert.deepEqual(de({ tipo: 'sabotear', objetivo: 2, sabotaje: 'basura' }), [[2, 'broma', 'broma']], 'grabada por la cámara: tampoco se dice quién');
  assert.deepEqual(de({ tipo: 'echarMano', objetivo: 2, uid: 1 }, { tipo: 'recomendar', objetivo: 1 }), [[2, 'libre', 'ayuda'], [1, 'alianza', 'recomendado']]);
  assert.deepEqual(de({ tipo: 'alianza', paso: 'proponer', objetivo: 1 }), [[1, 'alianza', 'propuesta']]);
  assert.deepEqual(de({ tipo: 'alianza', paso: 'proponer', objetivo: 2 }), [], 'propuesta que ya ha retirado');
  assert.deepEqual(de(...['retirar', 'aceptar', 'rechazar', 'romper'].map((paso) => ({ tipo: 'alianza', paso, objetivo: 1 }))), [[1, 'alianza', 'aceptada'], [1, 'alianza', 'rechazada'], [1, 'alianza', 'rota']]);
  assert.deepEqual(de({ tipo: 'comprarMejora', id: 'rotulo' }, { tipo: 'cederAnfitrion', objetivo: 1 }, { tipo: 'recomendar', objetivo: 0 }, { tipo: 'recomendar' }), []);
});

test('chat: avisa a los demás sin el texto, una vez cada tanto y no a quien está mirando', async () => {
  const { almacen, id } = await calleDeDos();
  const { avisador, enviados, acabar } = avisadorFalso(almacen);
  await almacen.guardarSuscripcion('beto', validarSuscripcion(datos('beto')).datos, T0, 10);
  await almacen.guardarSuscripcion('ana', validarSuscripcion(datos('ana')).datos, T0, 10);
  const escribir = async (t, texto = 'secreto') => { await atender(almacen, 'ana', { op: 'enviarMensaje', calle: id, texto }, t, null, avisador); await acabar(); return enviados.length; };
  assert.equal(await escribir(T0 + RECIEN_CONECTADO_MS - 1), 0, 'Beto acaba de sincronizar: tiene el juego delante');
  assert.equal(await escribir(T0 + MINUTO), 1);
  assert.equal(enviados[0].a, 'beto');
  assert.ok(!JSON.stringify(enviados[0]).includes('secreto'));
  assert.equal(await escribir(T0 + 2 * MINUTO), 1, 'dentro de la espera no se repite');
  assert.equal(await escribir(T0 + MINUTO + TIPOS_AVISO.chat.espera), 2);
});

test('el servidor respeta los tipos apagados y el silencio, en la hora de cada uno', async () => {
  const { almacen, id } = await calleDeDos();
  const { avisador, enviados, acabar } = avisadorFalso(almacen);
  const guardar = (n, extra) => almacen.guardarSuscripcion('beto', validarSuscripcion(datos(n, extra)).datos, T0, 10);
  await guardar('apagado', { apagados: ['chat'] });
  await guardar('callado', { silencio: { desde: 13 * 60, hasta: 14 * 60 } });
  await guardar('tokio', { silencio: { desde: 13 * 60, hasta: 14 * 60 }, zona: 'Asia/Tokyo' }); // allí son las 22:00
  avisador.lanzar(id, 'ana', [{ para: 'todos', tipo: 'chat', que: 'mensajes' }], T0 + MINUTO);
  await acabar();
  assert.deepEqual(enviados.map((e) => e.endpoint), [endpoint('tokio')]);
  avisador.lanzar(id, 'ana', [{ para: 1, tipo: 'misiones', que: 'mision' }], T0 + MINUTO); // no es de los que manda el servidor
  await acabar();
  assert.equal(enviados.length, 1);
});

test('las suscripciones muertas (404 y 410) se borran; con otros fallos, siguen', async () => {
  const { almacen, id } = await calleDeDos();
  const respuesta = { [endpoint('a')]: 410, [endpoint('b')]: 404, [endpoint('c')]: 500, [endpoint('d')]: 201 };
  const { avisador, enviados, fallos, acabar } = avisadorFalso(almacen, (s) => { if (s.endpoint === endpoint('e')) throw new Error('sin red'); return respuesta[s.endpoint]; });
  for (const n of ['a', 'b', 'c', 'd', 'e']) await almacen.guardarSuscripcion('beto', validarSuscripcion(datos(n)).datos, T0, 10);
  avisador.lanzar(id, 'ana', [{ para: 1, tipo: 'alianza', que: 'propuesta' }], T0 + MINUTO);
  await acabar();
  assert.equal(enviados.length, 5);
  assert.equal(fallos.length, 1);
  assert.deepEqual((await almacen.suscripcionesDe(['beto'])).map((s) => s.endpoint), ['c', 'd', 'e'].map(endpoint));
});

test('un avisador que falla o no contesta nunca no rompe ni retrasa a sincronizar', async () => {
  const { almacen, id } = await calleDeDos();
  await almacen.guardarSuscripcion('beto', validarSuscripcion(datos('beto')).datos, T0, 10);
  const colgado = crearAvisador({ almacen, publica: 'P', enviar: () => new Promise(() => {}) });
  assert.equal((await atender(almacen, 'ana', { op: 'enviarMensaje', calle: id, texto: 'uno' }, T0 + MINUTO, null, colgado)).ok, true);
  const fallos = [];
  const roto = crearAvisador({
    almacen: { ...almacen, miembros: async () => { throw new Error('la tabla no existe'); } }, publica: 'P', enviar: async () => 201,
    segundoPlano: () => { throw new Error('sin segundo plano'); }, alFallar: (e) => fallos.push(e.message),
  });
  assert.equal(roto.lanzar(id, 'ana', [{ para: 1, tipo: 'chat', que: 'mensajes' }], T0), undefined);
  await new Promise((ok) => setTimeout(ok, 5));
  assert.deepEqual(fallos.sort(), ['la tabla no existe', 'sin segundo plano']);
});

test('operaciones: sin claves el servidor lo dice y no guarda nada; con ellas, guardar, probar y borrar', async () => {
  const { almacen } = await calleDeDos();
  const sin = (peticion, usuario = 'beto') => atender(almacen, usuario, peticion, T0);
  assert.deepEqual(await sin({ op: 'avisosPush' }), { ok: true, activo: false, publica: null });
  await assert.rejects(sin({ op: 'guardarSuscripcion', ...datos('a') }), { estadoHttp: 400 });
  await assert.rejects(sin({ op: 'avisosPush' }, null), { estadoHttp: 401 });
  assert.deepEqual(await almacen.suscripcionesDe(['beto']), []);

  const { avisador, enviados } = avisadorFalso(almacen);
  const con = (peticion, usuario = 'beto', t = T0) => atender(almacen, usuario, peticion, t, null, avisador);
  assert.deepEqual(await con({ op: 'avisosPush' }), { ok: true, activo: true, publica: 'PUBLICA' });
  await assert.rejects(con({ op: 'guardarSuscripcion', suscripcion: { endpoint: 'https://malo.test/', ...claves } }), { estadoHttp: 400 });
  await con({ op: 'guardarSuscripcion', ...datos('a') });
  assert.deepEqual(await con({ op: 'probarPush', endpoint: endpoint('a') }), { ok: true });
  assert.equal(enviados[0].tipo, 'prueba');
  assert.equal((await con({ op: 'probarPush', endpoint: endpoint('a') })).ok, false, 'dos seguidas, no');
  assert.equal((await con({ op: 'probarPush', endpoint: endpoint('a') }, 'beto', T0 + ESPERA_PRUEBA_MS)).ok, true);
  assert.equal((await con({ op: 'probarPush', endpoint: endpoint('a') }, 'ana', T0 + HORA)).ok, false, 'la de otro, no');
  await con({ op: 'borrarSuscripcion', endpoint: endpoint('a') }, 'ana');
  assert.equal((await almacen.suscripcionesDe(['beto'])).length, 1, 'nadie borra la de otro');
  await sin({ op: 'borrarSuscripcion', endpoint: endpoint('a') }); // aunque le hayan quitado las claves
  assert.deepEqual(await almacen.suscripcionesDe(['beto']), []);
});

test('suscripciones: una por navegador, pasa a la última cuenta y hay un tope por persona', async () => {
  const a = suscripcionesEnMemoria();
  const d = (n, extra) => validarSuscripcion(datos(n, extra)).datos;
  await a.guardarSuscripcion('beto', d('x'), 1, 10);
  await a.guardarSuscripcion('beto', d('x', { apagados: ['chat'] }), 2, 10);
  const [s] = await a.suscripcionesDe(['beto']);
  assert.deepEqual([s.id, s.apagados], [1, ['chat']]);
  assert.equal(await a.reservarAviso(1, 'chat', 1000, 500), true);
  assert.equal(await a.reservarAviso(1, 'chat', 1499, 500), false);
  assert.equal(await a.reservarAviso(1, 'broma', 1499, 500), true);
  assert.equal(await a.reservarAviso(1, 'chat', 1500, 500), true);
  await a.guardarSuscripcion('ana', d('x'), 3, 10);
  assert.deepEqual([(await a.suscripcionesDe(['beto'])).length, (await a.suscripcionesDe(['ana'])).length], [0, 1]);
  assert.equal(await a.reservarAviso(1, 'chat', 1600, 1000), true, 'la cuenta nueva empieza de cero');
  for (let n = 0; n < MAX_SUSCRIPCIONES + 2; n++) await a.guardarSuscripcion('beto', d(`n${n}`), 10 + n, MAX_SUSCRIPCIONES);
  const suyas = (await a.suscripcionesDe(['beto'])).map((x) => x.endpoint);
  assert.equal(suyas.length, MAX_SUSCRIPCIONES);
  assert.ok(!suyas.includes(endpoint('n0')) && !suyas.includes(endpoint('n1')), 'se van las más viejas');
});

// ---------- Web Push ----------

// Claves del ejemplo del RFC 8291 (sección 5 y apéndice A): son públicas y no las usa nadie.
const RFC = {
  publica: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  privada: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  sal: 'DGv6ra1nlYgDCS1FRnbzlw',
  cuerpo: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

test('cifrado: da exactamente el ejemplo del RFC 8291, y cada envío es distinto', async () => {
  const punto = deBase64Url(RFC.publica);
  const jwk = { kty: 'EC', crv: 'P-256', x: aBase64Url(punto.slice(1, 33)), y: aBase64Url(punto.slice(33)), ext: true };
  const curva = { name: 'ECDH', namedCurve: 'P-256' };
  const par = {
    publicKey: await crypto.subtle.importKey('jwk', jwk, curva, true, []),
    privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: RFC.privada }, curva, true, ['deriveBits']),
  };
  const mensaje = 'When I grow up, I want to be a watermelon';
  assert.equal(aBase64Url(await cifrar(mensaje, RFC, { par, sal: deBase64Url(RFC.sal) })), RFC.cuerpo);
  assert.notEqual(aBase64Url(await cifrar(mensaje, RFC)), aBase64Url(await cifrar(mensaje, RFC)));
});

test('VAPID: firma que se comprueba con la clave pública; las claves malas se rechazan', async () => {
  const k = await importarClavesVapid(RFC.publica, RFC.privada);
  const cabecera = await cabeceraVapid('https://web.push.apple.com/abc?x=1', k, 'mailto:a@ejemplo.test', T0);
  const [, jwt, publica] = /^vapid t=([^,]+), k=(.+)$/.exec(cabecera);
  assert.equal(publica, RFC.publica);
  const [cab, cuerpo, firma] = jwt.split('.');
  const leer = (x) => JSON.parse(new TextDecoder().decode(deBase64Url(x)));
  assert.deepEqual(leer(cab), { typ: 'JWT', alg: 'ES256' });
  assert.deepEqual(leer(cuerpo), { aud: 'https://web.push.apple.com', exp: T0 / 1000 + 12 * 3600, sub: 'mailto:a@ejemplo.test' });
  const comprobar = await crypto.subtle.importKey('raw', deBase64Url(RFC.publica), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.equal(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, comprobar, deBase64Url(firma), new TextEncoder().encode(`${cab}.${cuerpo}`)), true);
  await assert.rejects(importarClavesVapid('cort', RFC.privada), /VAPID_PUBLICA/);
  await assert.rejects(importarClavesVapid(RFC.publica, 'cort'), /VAPID_PRIVADA/);
});

test('enviarPush: cabeceras del envío, sin seguir redirecciones, y devuelve el código', async () => {
  const opciones = { claves: await importarClavesVapid(RFC.publica, RFC.privada), contacto: 'https://ejemplo.test/', ahoraMs: T0, vida: 60, tema: 'la-calle-chat' };
  let visto = null;
  const codigo = await enviarPush({ endpoint: endpoint('x'), p256dh: RFC.p256dh, auth: RFC.auth }, '{"a":1}', {
    ...opciones, pedir: async (url, o) => { visto = { url, ...o }; return new Response(null, { status: 410 }); },
  });
  assert.equal(codigo, 410);
  assert.equal(visto.url, endpoint('x'));
  assert.equal(visto.method, 'POST');
  assert.equal(visto.redirect, 'manual');
  assert.equal(visto.headers.TTL, '60');
  assert.equal(visto.headers.Topic, 'la-calle-chat');
  assert.equal(visto.headers['Content-Encoding'], 'aes128gcm');
  assert.equal(visto.body.length, 16 + 4 + 1 + 65 + '{"a":1}'.length + 1 + 16);
});

test('el service worker usa las mismas etiquetas y el mismo formato que el resto', () => {
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.ok(sw.includes('`la-calle-${d.tipo}`'), 'misma etiqueta que etiquetaAviso: el aviso local y el del servidor no salen dos veces');
  assert.match(sw, /addEventListener\('push'/);
  assert.match(sw, /addEventListener\('notificationclick'/);
});
