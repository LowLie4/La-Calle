// Avisos (notificaciones): el bloque «Avisos» de Ajustes, el permiso del navegador, los avisos con el juego abierto en segundo
// plano y la suscripción para recibirlos con el juego cerrado. La lógica sin DOM está en js/avisos/; el diseño, en docs/avisos.md.
//
// El permiso solo se pide al pulsar «Activar los avisos». La partida no se toca: aquí solo se lee.
import { T } from '../textos.js';
import { ponerseAlDia, marcarPresencia } from '../sim/sinConexion.js';
import {
  leerAjustes, guardarAjustes, sucesosDeEstado, crearAgrupador, horaDeMinuto, minutoDeHora,
} from '../avisos/logica.js';
import { admitePush, datosDeSuscripcion, suscribir } from '../avisos/suscripcion.js';
import { TIPOS_AVISO, IDS_AVISO, enSilencio, etiquetaAviso } from '../../servidor/textoAviso.js';
import { esDispositivoApple } from './instalacion.js';

const tx = T.avisos;
const CADA_MS = 60000; // con la pestaña oculta los navegadores no dejan mirar mucho más a menudo
const REPETIDO_MS = 60000; // el mismo aviso por los dos caminos (el juego y el servidor): el segundo no vuelve a sonar

/**
 * ctx: {
 *   ventana, documento, almacen (tipo localStorage), contenedor (elemento de Ajustes), registro (promesa del service worker o null),
 *   clavePublica (VAPID, o ''), conexion() → Promise<conexión | null>, leerEstado(), ahora() → ms del reloj del juego,
 *   calle() → id de la calle con amigos o null, pruebas() → ¿partida del modo desarrollador?, abrir({ abrir, calle }): lo que pide un aviso pulsado
 * }
 */
export function crearPanelAvisos({ ventana, documento, almacen, contenedor, registro, clavePublica, conexion, leerEstado, ahora, calle, pruebas, abrir }) {
  const ajustes = leerAjustes(almacen);
  const agrupador = crearAgrupador(ajustes.ultimos);
  const Aviso = ventana.Notification;
  let vigilando = null; // con la pestaña oculta: { vistos: Set de claves, sombra: copia de la partida en solitario o null, reloj }
  let estadoPush = null; // null (sin mirar) | 'mirando' | 'sin-servidor' | 'sin-cuenta' | 'sin-red' | 'claves' | 'no-admite' | 'actualizar' | 'listo'
  let notaPush = null; // resultado de lo último que se ha hecho con el push (error o «enviado»)
  let ocupado = false;

  const guardar = () => guardarAjustes(almacen, ajustes);
  const permiso = () => Aviso?.permission ?? 'no';
  const activo = () => ajustes.activo && permiso() === 'granted';

  // ---------- Enseñar un aviso ----------
  async function mostrar(aviso, deCalle = null) {
    const tag = etiquetaAviso(aviso.tipo);
    const data = { abrir: aviso.abrir, calle: deCalle, ms: Date.now() };
    const opciones = { body: aviso.texto, tag, lang: 'es', icon: new URL('iconos/icon-192.png', documento.baseURI).href, data };
    try {
      const reg = await registro;
      if (reg?.active) { // en Android es la única forma
        const iguales = await reg.getNotifications({ tag });
        const repetido = iguales.some((n) => n.data?.ms > Date.now() - REPETIDO_MS);
        await reg.showNotification(aviso.titulo, { ...opciones, renotify: !repetido });
        return true;
      }
      const n = new Aviso(aviso.titulo, opciones); // sin service worker (en desarrollo)
      n.onclick = () => { ventana.focus(); n.close(); abrir(data); };
      return true;
    } catch (e) {
      console.info('No se pudo enseñar el aviso:', e?.message ?? e);
      return false;
    }
  }

  // ---------- Vigilar con la pestaña oculta ----------
  function emitir() {
    const hora = new Date();
    if (enSilencio(hora.getHours() * 60 + hora.getMinutes(), ajustes.silencio)) { agrupador.vaciar(); return; }
    const salen = agrupador.sacar(hora.getTime());
    if (!salen.length) return;
    guardar();
    for (const a of salen) mostrar(a, calle());
  }

  function anotar(suceso) {
    if (!ajustes.apagados.includes(suceso.tipo)) agrupador.anadir(suceso);
  }

  function revisar(estado) {
    if (!vigilando) return;
    for (const s of sucesosDeEstado(estado)) {
      if (vigilando.vistos.has(s.clave)) continue;
      vigilando.vistos.add(s.clave);
      anotar(s);
    }
    emitir();
  }

  function alVolver() {
    if (!vigilando) return;
    clearInterval(vigilando.reloj);
    vigilando = null;
    agrupador.vaciar(); // lo que quedara por avisar ya lo está viendo
  }

  function alOcultar() {
    alVolver();
    if (!activo() || pruebas()) return;
    const estado = leerEstado();
    // En solitario la partida no avanza oculta: se simula una copia, solo para saber de qué avisar.
    let sombra = null;
    if (calle() === null) {
      sombra = structuredClone(estado);
      marcarPresencia(sombra.locales[sombra.jugador], sombra.intervalo);
    }
    vigilando = { vistos: new Set(sucesosDeEstado(estado).map((s) => s.clave)), sombra, reloj: setInterval(vigilar, CADA_MS) };
  }

  function vigilar() {
    if (!vigilando) return;
    if (!activo()) { alVolver(); return; } // ha quitado el permiso
    if (!vigilando.sombra) { emitir(); return; } // en una calle, las novedades llegan al sincronizar (revisar)
    vigilando.sombra = ponerseAlDia(vigilando.sombra, ahora()).estado;
    revisar(vigilando.sombra);
  }

  // ---------- Con el juego cerrado (Web Push) ----------
  const preferencias = () => ({
    apagados: ajustes.apagados,
    silencio: ajustes.silencio.activo ? { desde: ajustes.silencio.desde, hasta: ajustes.silencio.hasta } : null,
    zona: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  });

  /** ¿Se puede? Pregunta al servidor si tiene los avisos activados. Deja el resultado en estadoPush. */
  async function mirarPush() {
    const resultado = await (async () => {
      if (!clavePublica) return 'sin-servidor';
      const reg = await registro;
      if (!admitePush(ventana) || !reg) return 'no-admite';
      if (reg.waiting) return 'actualizar'; // manda aún el service worker anterior, que puede no saber recibirlos
      const c = await conexion();
      if (!c) return 'sin-servidor';
      if (!(await c.sesion())) return 'sin-cuenta';
      const r = await c.llamar({ op: 'avisosPush' });
      if (!r?.ok) return r?.sinRed ? 'sin-red' : r?.estadoHttp === 401 ? 'sin-cuenta' : 'sin-servidor'; // también si la función no conoce la operación
      if (!r.activo) return 'sin-servidor';
      return r.publica === clavePublica ? 'listo' : 'claves';
    })().catch(() => 'sin-red');
    estadoPush = resultado;
    return resultado;
  }

  /** Suscribe este navegador (si hace falta) y manda al servidor sus preferencias, si han cambiado. Devuelve null o el error. */
  async function renovar() {
    const c = await conexion();
    const usuario = (await c?.sesion())?.id;
    if (!usuario) return tx.push['sin-cuenta'];
    const reg = await registro;
    const suscripcion = datosDeSuscripcion(await suscribir(reg, clavePublica));
    if (!suscripcion) return tx.push.fallo;
    const peticion = { op: 'guardarSuscripcion', suscripcion, ...preferencias() };
    const firma = JSON.stringify([usuario, clavePublica, peticion]);
    if (firma === ajustes.firma) return null;
    const r = await c.llamar(peticion);
    if (!r?.ok) return r?.error ?? tx.push.fallo;
    ajustes.firma = firma;
    guardar();
    return null;
  }

  /** Deja de recibirlos en este navegador. Aunque el servidor no conteste, la suscripción muere: él la borrará al fallarle. */
  async function darDeBaja() {
    ajustes.push = false;
    ajustes.firma = null;
    guardar();
    const reg = await registro;
    const sub = await reg?.pushManager?.getSubscription();
    if (!sub) return;
    const c = await conexion().catch(() => null);
    await Promise.allSettled([c?.llamar({ op: 'borrarSuscripcion', endpoint: sub.endpoint }), sub.unsubscribe()]);
  }

  /** Hace algo con el push sin que se pisen dos cosas y enseña cómo ha quedado. fn devuelve la nota (o null). */
  async function conPush(fn) {
    if (ocupado) return;
    ocupado = true;
    notaPush = null;
    pintar();
    try {
      notaPush = await fn();
    } catch (e) {
      console.info('Avisos con el juego cerrado:', e?.message ?? e);
      notaPush = tx.push.fallo;
    }
    ocupado = false;
    pintar();
  }

  const encenderPush = () => conPush(async () => {
    if (await mirarPush() !== 'listo') return null;
    const error = await renovar();
    ajustes.push = error === null;
    guardar();
    return error;
  });

  /** Al cambiar un ajuste: que el servidor también se entere (al dejar de tocar: escribir una hora son varios cambios). */
  let porRenovar = 0;
  function programarRenovar() {
    clearTimeout(porRenovar);
    porRenovar = setTimeout(() => {
      if (!ajustes.push) return;
      if (ocupado) programarRenovar();
      else conPush(renovar);
    }, 800);
  }
  function alCambiarAjuste() {
    guardar();
    pintar();
    if (ajustes.push) programarRenovar();
  }

  // ---------- Bloque de Ajustes ----------
  const buscar = (nombre) => contenedor.querySelector(`[data-avisos="${nombre}"]`);

  function montar() {
    contenedor.innerHTML = `
      <p class="nota" data-avisos="estado" role="status"></p>
      <button type="button" class="boton principal" data-avisos="activar">${tx.activar}</button>
      <div class="avisos-opciones" data-avisos="opciones" hidden>
        <fieldset>
          <legend>${tx.tipos}</legend>
          ${IDS_AVISO.map((id) => `<label class="dev-check"><input type="checkbox" data-avisos-tipo="${id}">
            <span>${TIPOS_AVISO[id].icono} ${TIPOS_AVISO[id].nombre}<small>${TIPOS_AVISO[id].detalle}</small></span></label>`).join('')}
        </fieldset>
        <fieldset>
          <legend>${tx.silencio}</legend>
          <label class="dev-check"><input type="checkbox" data-avisos="silencio"> <span>${tx.silencioSi}</span></label>
          <div class="avisos-horas">
            <label>${tx.desde} <input type="time" data-avisos="desde" required></label>
            <label>${tx.hasta} <input type="time" data-avisos="hasta" required></label>
          </div>
        </fieldset>
        <fieldset>
          <legend>${tx.push.titulo}</legend>
          <label class="dev-check"><input type="checkbox" data-avisos="push"> <span>${tx.push.si}</span></label>
          <p class="nota" data-avisos="nota-push" role="status"></p>
        </fieldset>
        <div class="avisos-botones">
          <button type="button" class="boton secundario" data-avisos="probar">${tx.probar}</button>
          <button type="button" class="boton secundario" data-avisos="apagar">${tx.apagar}</button>
        </div>
      </div>`;
  }

  function textoEstado() {
    if (!Aviso) return esDispositivoApple(ventana.navigator) ? tx.estado.apple : tx.estado.noAdmite;
    if (permiso() === 'denied') return tx.estado.bloqueado;
    return activo() ? tx.estado.activo : tx.estado.apagado;
  }

  function pintar() {
    const si = activo();
    buscar('estado').textContent = textoEstado();
    buscar('activar').hidden = si || !Aviso || permiso() === 'denied';
    buscar('opciones').hidden = !si;
    for (const el of contenedor.querySelectorAll('[data-avisos-tipo]')) el.checked = !ajustes.apagados.includes(el.dataset.avisosTipo);
    buscar('silencio').checked = ajustes.silencio.activo;
    for (const id of ['desde', 'hasta']) {
      const el = buscar(id);
      if (documento.activeElement !== el) el.value = horaDeMinuto(ajustes.silencio[id]); // sin pisar lo que se está escribiendo
      el.disabled = !ajustes.silencio.activo;
    }
    const push = buscar('push');
    push.checked = ajustes.push;
    push.disabled = ocupado || (!ajustes.push && estadoPush !== 'listo');
    buscar('nota-push').textContent = ocupado ? tx.push.mirando : notaPush ?? (ajustes.push && estadoPush === 'listo' ? tx.push.activo : tx.push[estadoPush] ?? '');
    buscar('probar').disabled = ocupado;
  }

  const mirar = () => conPush(async () => { await mirarPush(); return ajustes.push && estadoPush === 'listo' ? renovar() : null; });

  contenedor.addEventListener('click', async (ev) => {
    const accion = ev.target.closest('button[data-avisos]')?.dataset.avisos;
    if (accion === 'activar') {
      // Safari antiguo contesta por la función que se le pasa y no con una promesa.
      const respuesta = await new Promise((ok) => { Promise.resolve(Aviso.requestPermission(ok)).then((r) => { if (r) ok(r); }, () => ok('default')); });
      ajustes.activo = respuesta === 'granted';
      guardar();
      pintar();
      if (!ajustes.activo) return;
      contenedor.querySelector('[data-avisos-tipo]').focus({ preventScroll: true }); // el botón que tenía el foco se ha escondido
      mirar();
    } else if (accion === 'apagar') {
      ajustes.activo = false;
      guardar();
      await conPush(async () => { await darDeBaja(); return null; });
      buscar('activar').focus({ preventScroll: true });
    } else if (accion === 'probar') {
      if (ajustes.push && estadoPush === 'listo') {
        await conPush(async () => {
          const sub = await (await registro).pushManager.getSubscription();
          const r = await (await conexion()).llamar({ op: 'probarPush', endpoint: sub?.endpoint ?? '' });
          return r?.ok ? tx.push.enviado : r?.error ?? tx.push.fallo;
        });
      } else if (!(await mostrar({ tipo: 'prueba', titulo: tx.prueba.titulo, texto: tx.prueba.texto, abrir: 'calle' }))) buscar('estado').textContent = tx.estado.noSale;
    }
  });
  contenedor.addEventListener('change', (ev) => {
    const el = ev.target;
    const { avisos: accion, avisosTipo: tipo } = el.dataset;
    if (tipo) {
      ajustes.apagados = IDS_AVISO.filter((id) => (id === tipo ? !el.checked : ajustes.apagados.includes(id)));
      alCambiarAjuste();
    } else if (accion === 'silencio') {
      ajustes.silencio.activo = el.checked;
      alCambiarAjuste();
    } else if (accion === 'desde' || accion === 'hasta') {
      const minuto = minutoDeHora(el.value);
      if (minuto === null) return; // a medio escribir
      ajustes.silencio[accion] = minuto;
      alCambiarAjuste();
    } else if (accion === 'push') {
      if (el.checked) encenderPush();
      else conPush(async () => { await darDeBaja(); return null; });
    }
  });

  // Un aviso pulsado con el juego abierto: el service worker enfoca esta ventana y le dice qué abrir (public/sw.js).
  ventana.navigator.serviceWorker?.addEventListener('message', (ev) => {
    if (ev.data?.tipo === 'aviso') abrir({ abrir: ev.data.abrir, calle: ev.data.calle ?? null });
  });

  montar();
  pintar();
  if (documento.hidden) alOcultar();
  // El navegador puede cambiar la suscripción, y el jugador, de zona horaria: al entrar en una calle se comprueba (sin red si todo sigue igual).
  if (activo() && ajustes.push && clavePublica && admitePush(ventana) && calle() !== null) {
    renovar().catch((e) => console.info('No se pudo renovar la suscripción a los avisos:', e?.message ?? e));
  }

  return {
    activo,
    alOcultar,
    alVolver,
    /** Ha llegado un estado nuevo de la calle con la pestaña oculta. */
    revisar,
    /** Han llegado `n` mensajes de otros al chat. */
    mensajes(n) {
      if (!vigilando || !(n > 0)) return;
      anotar({ tipo: 'chat', que: 'mensajes', n });
      emitir();
    },
    /** Al abrir Ajustes: el permiso ha podido cambiar, y se mira si el servidor tiene los avisos activados. */
    actualizarAjustes() {
      pintar();
      if (activo()) mirar();
    },
    /** Al cerrar la sesión: este navegador deja de recibir los avisos de esa cuenta. */
    async alSalirDeCuenta() {
      if (ajustes.push || ajustes.firma) await darDeBaja();
      estadoPush = null;
      pintar();
    },
  };
}
