// Arranque de la interfaz: carga la partida, la pone al día, dibuja y atiende al jugador.
import { crearEstado, avanzar } from '../sim/estado.js';
import { aplicarAccion } from '../sim/acciones.js';
import { ponerseAlDia } from '../sim/sinConexion.js';
import { estadisticasLocal } from '../sim/local.js';
import { curvaEnMinuto } from '../sim/intervalo.js';
import { MEJORAS, ESTILOS } from '../sim/datos/mejoras.js';
import { PLATOS } from '../sim/datos/platos.js';
import { OBJETOS } from '../sim/datos/objetos.js';
import { comprobarColocacion } from '../sim/plano.js';
import {
  EPOCA_MS, MS_POR_INTERVALO, INTERVALOS_POR_DIA, MINUTOS_POR_INTERVALO, intervaloDesdeMs, diaDeIntervalo,
  franjaDeMinuto,
} from '../sim/tiempo.js';
import { guardar, cargar, CLAVE } from '../guardado.js';
import { BOTS_POR_CALLE } from '../sim/datos/bots.js';
import { formatearMonedas, formatearNumero, formatearEstrellas } from '../formato.js';
import { T, textoDuracion } from '../textos.js';
import { VERSION } from '../version.js';
import { PESTANAS, renderPestana, renderPestanas, actualizarBotones, textoNovedad } from './paneles.js';
import { crearVistaCalle, disposicionCalle } from './vistaCalle.js';
import { crearVistaInterior, objetoEn, geometria } from './vistaInterior.js';
import { zonasDelLocal } from '../sim/plano.js';

const UMBRAL_RESUMEN = 48; // intervalos (5 min reales): a partir de aquí se muestra «Mientras no estabas»
const $ = (id) => document.getElementById(id);

const almacen = window.localStorage;
const versionGuardada = (() => { try { return JSON.parse(almacen.getItem(CLAVE))?.version ?? null; } catch { return null; } })();
let estado = cargar(almacen);
const esNueva = !estado;
if (!estado) {
  const semilla = crypto.getRandomValues(new Uint32Array(1))[0];
  estado = crearEstado({ semilla, nombre: T.nombrePorDefecto, ahoraMs: Date.now(), bots: BOTS_POR_CALLE });
}
const llegaLaCalle = !esNueva && versionGuardada !== null && versionGuardada < 3;

let pestana = 'mobiliario';
let ultimoResumen = { clientes: 0, ingresos: 0 };
let clientesUltimos = []; // clientes por intervalo de cada local en el último tramo simulado (para dibujar)
let localElegido = null; // local de la calle elegido con el ratón
let localEncima = null;
// Novedades de los vecinos ya contadas: las del registro con intervalo mayor son nuevas.
let ultimaNovedad = estado.registro.reduce((m, r) => Math.max(m, r.intervalo), -1);
const vista = crearVistaCalle($('calle'));
const interior = crearVistaInterior($('calle')); // vista 2D de reserva (sin WebGL o mientras carga el 3D)
// Vista 3D del interior: se carga aparte (three.js pesa) y, si el navegador no tiene WebGL, se queda la 2D.
const CLAVE_CALIDAD = 'la-calle:calidad';
let calidad = ['baja', 'media', 'alta'].includes(almacen.getItem(CLAVE_CALIDAD)) ? almacen.getItem(CLAVE_CALIDAD) : 'media';
let vista3d = null;
const hayWebGL = (() => {
  try { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
})();
(hayWebGL ? import('./interior3d/vista3d.js') : Promise.reject(new Error('el navegador no tiene WebGL'))).then((m) => {
  try {
    vista3d = m.crearVista3D($('interior3d'), { base: import.meta.env?.BASE_URL ?? './', calidad });
  } catch (e) {
    console.info('Sin WebGL: el interior se verá en 2D.', e?.message ?? e);
  }
  actualizarEdicion();
}).catch((e) => console.info('No se pudo cargar la vista 3D: el interior se verá en 2D.', e?.message ?? e));
// La calle en 3D (fase 3): también aparte; sin WebGL se queda la calle en 2D.
let calle3d = null;
(hayWebGL ? import('./calle3d/vistaCalle3d.js') : Promise.reject(new Error('el navegador no tiene WebGL'))).then((m) => {
  try {
    calle3d = m.crearVistaCalle3D($('calle3d'), { base: import.meta.env?.BASE_URL ?? './', calidad });
  } catch (e) {
    console.info('Sin WebGL: la calle se verá en 2D.', e?.message ?? e);
  }
  actualizarEdicion();
}).catch((e) => console.info('No se pudo cargar la calle en 3D: se verá en 2D.', e?.message ?? e));
/** La vista de la calle que se está usando (3D si está lista; si no, 2D). */
const vistaCalle = () => calle3d ?? vista;
let vistaActual = 'calle'; // 'calle' | 'interior'
// Edición del plano: modo = { tipo: 'comprar' | 'colocar' | 'mover', objeto, rot, uid? } o null.
let modo = null;
let seleccion = null; // uid del objeto seleccionado
let raton = null; // casilla bajo el ratón: { zona, x, y }
const local = () => estado.locales[estado.jugador];

// ---------- Registro y avisos ----------
function registrar(texto) {
  const li = document.createElement('li');
  li.textContent = texto;
  $('registro').prepend(li);
  while ($('registro').children.length > 40) $('registro').lastChild.remove();
}

let temporizadorAviso = 0;
function avisar(texto) {
  const el = $('aviso-flotante');
  el.textContent = texto;
  el.classList.add('visible');
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => el.classList.remove('visible'), 2200);
}

// ---------- Simulación ----------
function mostrarAusencia(resumen, ausenciaMs) {
  $('ausencia-tiempo').textContent = `Has estado fuera ${textoDuracion(ausenciaMs)}.`;
  $('ausencia-clientes').textContent = formatearNumero(Math.floor(resumen.clientes));
  $('ausencia-monedas').textContent = formatearMonedas(resumen.ingresos - resumen.gastos);
  $('ausencia-estrellas').textContent = resumen.clientes > 0 ? formatearEstrellas(resumen.valoracionMedia) : '—';
  $('ausencia-cerrado').textContent = resumen.cerrados > 0
    ? T.ausenciaCerrado(textoDuracion(resumen.cerrados * MS_POR_INTERVALO), `${estadisticasLocal(local()).limiteHoras} h`)
    : '';
  const nuevas = estado.registro.filter((r) => r.intervalo > ultimaNovedad).length;
  $('ausencia-calle').textContent = nuevas > 0 ? `${T.ausenciaCalle(nuevas)} Míralas en la pestaña Calle.` : '';
  const d = $('ausencia');
  if (!d.open) d.showModal();
}

function comprobarCambioDeDia(diaAntes) {
  const l = local();
  if (diaDeIntervalo(estado.intervalo - 1) !== diaAntes && l.stats.ayer && l.stats.ayer.clientes > 0) {
    const a = l.stats.ayer;
    const n = a.dia - diaDeIntervalo(estado.inicio) + 1;
    registrar(T.nuevoDia(n, formatearNumero(Math.floor(a.clientes)), formatearMonedas(a.ingresos - a.gastos),
      formatearEstrellas(a.sumaValoraciones / a.clientes)));
  }
}

function clientesHoy(e) {
  return e.locales.map((l) => ({ dia: l.stats.hoy.dia, clientes: l.stats.hoy.clientes }));
}

/** Apunta en el registro las novedades de los vecinos que aún no se habían contado (como mucho, las 4 últimas). */
function contarNovedades() {
  const nuevas = estado.registro.filter((r) => r.intervalo > ultimaNovedad);
  if (!nuevas.length) return;
  ultimaNovedad = nuevas[nuevas.length - 1].intervalo;
  for (const r of nuevas.slice(-4)) registrar(`🏪 ${textoNovedad(estado, r)}`);
}

function ponerAlDia(ahora) {
  const objetivo = intervaloDesdeMs(ahora);
  const faltan = objetivo - estado.intervalo;
  if (faltan <= 0) return false;
  const diaAntes = diaDeIntervalo(estado.intervalo - 1);
  if (faltan >= UMBRAL_RESUMEN) {
    const r = ponerseAlDia(estado, ahora);
    estado = r.estado;
    mostrarAusencia(r.resumen, r.ausenciaMs);
    ultimoResumen = { clientes: 0, ingresos: 0 };
    clientesUltimos = [];
  } else {
    const antes = clientesHoy(estado);
    const r = avanzar(estado, objetivo);
    estado = r.estado;
    ultimoResumen = { clientes: r.resumen.clientes / r.resumen.intervalos, ingresos: r.resumen.ingresos };
    const clientesPorLocal = clientesHoy(estado).map((d, k) => d.clientes - (d.dia === antes[k]?.dia ? antes[k].clientes : 0));
    clientesUltimos = clientesPorLocal.map((c) => c / r.resumen.intervalos);
    vistaCalle().alIntervalo({ clientesPorLocal, ingresos: r.resumen.ingresos, jugador: estado.jugador });
  }
  comprobarCambioDeDia(diaAntes);
  contarNovedades();
  return true;
}

// ---------- Interfaz ----------
function minutoActual(ahora) {
  const intervalos = (ahora - EPOCA_MS) / MS_POR_INTERVALO;
  const r = intervalos % INTERVALOS_POR_DIA;
  return (r < 0 ? r + INTERVALOS_POR_DIA : r) * MINUTOS_POR_INTERVALO;
}

function actualizarBarra(ahora) {
  const l = local();
  $('nombre-local').textContent = l.nombre;
  $('dinero').textContent = formatearMonedas(l.dinero);
  $('fama').textContent = formatearEstrellas(l.fama);
  $('clientes-hoy').textContent = formatearNumero(Math.floor(l.stats.hoy.clientes));
  const min = minutoActual(ahora);
  const dia = diaDeIntervalo(intervaloDesdeMs(ahora)) - diaDeIntervalo(estado.inicio) + 1;
  const hh = String(Math.floor(min / 60)).padStart(2, '0');
  const mm = String(Math.floor(min % 60)).padStart(2, '0');
  $('reloj').textContent = `Día ${dia} · ${hh}:${mm}`;
  $('franja').textContent = T.franjas[franjaDeMinuto(Math.floor(min))];
}

function renderPanel(forzar = false) {
  const contenido = $('contenido');
  const escribiendo = contenido.contains(document.activeElement) && document.activeElement.tagName === 'INPUT';
  if (escribiendo && !forzar) {
    actualizarBotones(contenido, local().dinero);
    return;
  }
  const scroll = contenido.scrollTop;
  $('pestanas').innerHTML = renderPestanas(pestana);
  contenido.innerHTML = renderPestana(pestana, estado, modo, localElegido);
  contenido.scrollTop = scroll;
}

function cambiarPestana(id) {
  if (!PESTANAS.includes(id) || id === pestana) return;
  pestana = id;
  $('contenido').scrollTop = 0;
  renderPanel(true);
}

function mensajeExito(accion, nuevo) {
  const l = nuevo.locales[nuevo.jugador];
  switch (accion.tipo) {
    case 'comprarMejora': {
      const m = MEJORAS[accion.id];
      const verbo = m.categoria === 'personal' && accion.id !== 'jefe' ? 'Has contratado' : 'Has mejorado';
      return `${verbo}: ${m.nombre} (nivel ${l.niveles[accion.id]}).`;
    }
    case 'investigarPlato': return `Nueva receta en la carta: ${PLATOS[accion.id].nombre}.`;
    case 'cambiarEstilo': return `Has redecorado el local en estilo ${ESTILOS[accion.estilo].nombre.toLowerCase()}.`;
    case 'renombrar': return `Tu restaurante ahora se llama «${l.nombre}».`;
    case 'comprarObjeto': return `Has comprado: ${OBJETOS[accion.objeto].nombre.toLowerCase()}.`;
    case 'guardarObjeto': return 'Guardado en el almacén.';
    case 'venderObjeto': return `Has vendido: ${OBJETOS[accion.objeto].nombre.toLowerCase()}.`;
    default: return null;
  }
}

function ejecutar(accion) {
  ponerAlDia(Date.now()); // las acciones se aplican sobre el estado al día
  const r = aplicarAccion(estado, accion);
  if (!r.ok) {
    avisar(r.error);
    renderPanel(true);
    return false;
  }
  estado = r.estado;
  const texto = mensajeExito(accion, estado);
  if (texto) registrar(texto);
  guardar(almacen, estado, Date.now());
  renderPanel(true);
  actualizarBarra(Date.now());
  return true;
}

// ---------- Eventos ----------
$('pestanas').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-pestana]');
  if (b) cambiarPestana(b.dataset.pestana);
});

$('contenido').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-accion]');
  if (!b || b.disabled) return;
  const { accion, id, estilo, objeto } = b.dataset;
  if (accion === 'comprarMejora' || accion === 'investigarPlato') ejecutar({ tipo: accion, id });
  else if (accion === 'cambiarEstilo') ejecutar({ tipo: accion, estilo });
  else if (accion === 'elegirObjeto') empezarModo({ tipo: 'comprar', objeto, rot: 0 });
  else if (accion === 'colocarAlmacen') empezarModo({ tipo: 'colocar', objeto, rot: 0 });
  else if (accion === 'venderObjeto') ejecutar({ tipo: 'venderObjeto', objeto });
  else if (accion === 'cancelarModo') terminarModo();
});

$('contenido').addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.dataset.alternar) {
    ejecutar({ tipo: 'alternarPlato', plato: el.dataset.alternar, activo: el.checked });
  } else if (el.dataset.precio) {
    const monedas = Number(String(el.value).replace(',', '.'));
    if (ejecutar({ tipo: 'fijarPrecio', plato: el.dataset.precio, precio: Math.round(monedas * 100) })) avisar('Precio actualizado.');
  }
});

$('nombre-local').addEventListener('click', () => {
  const nombre = window.prompt('¿Cómo se llama tu restaurante?', local().nombre);
  if (nombre !== null) ejecutar({ tipo: 'renombrar', nombre });
});

// ---------- La calle: elegir un local con el ratón ----------
for (const lienzo of [$('calle'), $('calle3d')]) {
  lienzo.addEventListener('mousemove', (ev) => {
    localEncima = vistaActual === 'calle' ? vistaCalle().localEn(ev.clientX, ev.clientY) : null;
    if (vistaActual === 'calle') lienzo.style.cursor = localEncima !== null ? 'pointer' : '';
  });
  lienzo.addEventListener('mouseleave', () => { localEncima = null; });
  lienzo.addEventListener('click', (ev) => {
    if (vistaActual !== 'calle') return;
    if (calle3d && lienzo.id === 'calle3d' && calle3d.ignorarClic()) return; // fue un arrastre
    localElegido = vistaCalle().localEn(ev.clientX, ev.clientY);
    if (localElegido === null) return;
    if (pestana !== 'calle') cambiarPestana('calle'); else renderPanel(true);
    $('contenido').querySelector('.fila-local.elegida')?.scrollIntoView({ block: 'nearest' });
  });
}
// Doble clic en tu local: entrar.
$('calle3d').addEventListener('dblclick', (ev) => {
  if (vistaActual === 'calle' && calle3d?.localEn(ev.clientX, ev.clientY) === estado.jugador) cambiarVista('interior');
});
$('contenido').addEventListener('click', (ev) => {
  const fila = ev.target.closest('.fila-local');
  if (!fila) return;
  localElegido = Number(fila.dataset.local);
  if (vistaActual === 'calle') calle3d?.centrarEn(localElegido);
  renderPanel(true);
});

// ---------- Interior y editor del plano ----------
function cambiarVista(nueva) {
  vistaActual = nueva ?? (vistaActual === 'calle' ? 'interior' : 'calle');
  if (vistaActual === 'calle') { modo = null; seleccion = null; } else { $('calle').style.cursor = ''; }
  actualizarEdicion();
  renderPanel(true);
}

function empezarModo(nuevo) {
  modo = nuevo;
  seleccion = null;
  if (vistaActual !== 'interior') vistaActual = 'interior';
  actualizarEdicion();
  renderPanel(true);
}

function terminarModo() {
  modo = null;
  actualizarEdicion();
  renderPanel(true);
}

function objetoSeleccionado() {
  return seleccion === null ? null : local().plano.objetos.find((o) => o.uid === seleccion) ?? null;
}

function girar() {
  if (modo) { modo.rot = modo.rot ? 0 : 1; return; }
  const o = objetoSeleccionado();
  if (o) ejecutar({ tipo: 'moverObjeto', uid: o.uid, x: o.x, y: o.y, rot: o.rot ? 0 : 1 });
}

function moverSeleccion() {
  const o = objetoSeleccionado();
  if (o) empezarModo({ tipo: 'mover', objeto: o.tipo, rot: o.rot, uid: o.uid });
}

function guardarSeleccion() {
  const o = objetoSeleccionado();
  if (!o) return;
  if (ejecutar({ tipo: 'guardarObjeto', uid: o.uid })) { seleccion = null; actualizarEdicion(); }
}

function actualizarEdicion() {
  const en3d = vistaActual === 'interior' && Boolean(vista3d);
  const calleEn3d = vistaActual === 'calle' && Boolean(calle3d);
  $('calle').hidden = en3d || calleEn3d;
  $('interior3d').hidden = !en3d;
  $('calle3d').hidden = !calleEn3d;
  $('controles-3d').hidden = !(en3d || calleEn3d);
  $('calidad').value = calidad;
  $('cambiar-vista').innerHTML = vistaActual === 'calle'
    ? '🚪 Entrar al local <kbd>E</kbd>' : '🏙️ Salir a la calle <kbd>E</kbd>';
  $('calle').classList.toggle('editando', Boolean(modo));
  $('interior3d').classList.toggle('editando', Boolean(modo));
  const el = $('estado-edicion');
  if (vistaActual !== 'interior') { el.innerHTML = ''; return; }
  if (modo) {
    const nombre = OBJETOS[modo.objeto].nombre;
    const verbo = modo.tipo === 'mover' ? 'Moviendo' : 'Colocando';
    el.innerHTML = `<span>${verbo}: <b>${nombre}</b> · clic para dejarlo · <kbd>R</kbd> girar · <kbd>Esc</kbd> terminar</span>`;
    return;
  }
  const o = objetoSeleccionado();
  if (o) {
    el.innerHTML = `<b>${OBJETOS[o.tipo].nombre}</b>
      <button class="boton secundario" data-edicion="mover">Mover <kbd>M</kbd></button>
      <button class="boton secundario" data-edicion="girar">Girar <kbd>R</kbd></button>
      <button class="boton secundario" data-edicion="guardar">Guardar <kbd>Supr</kbd></button>`;
    return;
  }
  el.innerHTML = '<span>Haz clic en un objeto para editarlo, o compra muebles en <b>Mobiliario</b>.</span>';
}

$('cambiar-vista').addEventListener('click', () => cambiarVista());
$('estado-edicion').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-edicion]');
  if (!b) return;
  if (b.dataset.edicion === 'mover') moverSeleccion();
  else if (b.dataset.edicion === 'girar') girar();
  else if (b.dataset.edicion === 'guardar') guardarSeleccion();
});

/** Casilla bajo el ratón en la vista del interior que se esté usando. */
function casillaBajo(ev) {
  if (vistaActual !== 'interior') return null;
  return vista3d ? vista3d.casillaEn(local(), ev.clientX, ev.clientY) : interior.casillaEn(local(), ev.clientX, ev.clientY);
}

function alHacerClic(ev) {
  if (vistaActual !== 'interior') return;
  if (vista3d && ev.currentTarget.id === 'interior3d' && vista3d.ignorarClic()) return; // fue un arrastre
  const c = casillaBajo(ev);
  if (modo) {
    if (!c) return;
    const posicion = { zona: c.zona, x: c.x, y: c.y, rot: modo.rot };
    if (modo.tipo === 'comprar') {
      ejecutar({ tipo: 'comprarObjeto', objeto: modo.objeto, posicion });
    } else if (modo.tipo === 'colocar') {
      if (ejecutar({ tipo: 'colocarObjeto', objeto: modo.objeto, ...posicion }) && !(local().almacen[modo.objeto] > 0)) terminarModo();
    } else if (modo.tipo === 'mover') {
      if (ejecutar({ tipo: 'moverObjeto', uid: modo.uid, x: c.x, y: c.y, rot: modo.rot })) {
        seleccion = modo.uid;
        modo = null;
        actualizarEdicion();
        renderPanel(true);
      }
    }
    return;
  }
  // En 3D se elige el objeto por su forma (un mueble alto tapa casillas de detrás); si no, por la casilla.
  const uid = vista3d && ev.currentTarget.id === 'interior3d' ? vista3d.objetoBajo(ev.clientX, ev.clientY) : null;
  const o = uid !== null ? { uid } : c ? objetoEn(local(), c.zona, c.x, c.y) : null;
  seleccion = o ? o.uid : null;
  actualizarEdicion();
}

for (const lienzo of [$('calle'), $('interior3d')]) {
  lienzo.addEventListener('mousemove', (ev) => { raton = casillaBajo(ev); });
  lienzo.addEventListener('mouseleave', () => { raton = null; });
  lienzo.addEventListener('contextmenu', (ev) => {
    if (modo) { ev.preventDefault(); terminarModo(); }
  });
  lienzo.addEventListener('click', alHacerClic);
}

$('controles-3d').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-camara]');
  const sentido = b?.dataset.camara === 'izquierda' ? -1 : 1;
  if (b && vistaActual === 'interior') vista3d?.girar(sentido);
  else if (b) calle3d?.girar(sentido);
});
$('calidad').addEventListener('change', (ev) => {
  calidad = ev.target.value;
  try { almacen.setItem(CLAVE_CALIDAD, calidad); } catch { /* sin espacio: no pasa nada */ }
  vista3d?.fijarCalidad(calidad);
  calle3d?.fijarCalidad(calidad);
  ev.target.blur();
});
$('ver-creditos').addEventListener('click', () => $('creditos').showModal());

document.addEventListener('keydown', (ev) => {
  if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLSelectElement || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const tecla = ev.key.toLowerCase();
  const n = Number(ev.key);
  if (n >= 1 && n <= PESTANAS.length) cambiarPestana(PESTANAS[n - 1]);
  else if (tecla === 'e') cambiarVista();
  else if (tecla === 'r' && vistaActual === 'interior') girar();
  else if (tecla === 'm' && vistaActual === 'interior') moverSeleccion();
  else if ((tecla === 'z' || tecla === 'x') && vistaActual === 'interior' && vista3d) vista3d.girar(tecla === 'z' ? -1 : 1);
  else if ((tecla === 'z' || tecla === 'x') && vistaActual === 'calle' && calle3d) calle3d.girar(tecla === 'z' ? -1 : 1);
  else if ((ev.key === 'ArrowLeft' || ev.key === 'ArrowRight' || tecla === 'a' || tecla === 'd') && vistaActual === 'calle' && calle3d) {
    ev.preventDefault();
    calle3d.desplazar(ev.key === 'ArrowLeft' || tecla === 'a' ? -1 : 1);
  }
  else if ((tecla === '+' || tecla === '-') && vistaActual === 'calle' && calle3d) calle3d.acercar(tecla === '+' ? 0.85 : 1.18);
  else if ((ev.key === 'Delete' || ev.key === 'Backspace') && vistaActual === 'interior') { ev.preventDefault(); guardarSeleccion(); }
  else if (ev.key === 'Escape') {
    if (modo) terminarModo();
    else if (seleccion !== null) { seleccion = null; actualizarEdicion(); }
  }
});

function guardarAhora() {
  guardar(almacen, estado, Date.now());
}
setInterval(guardarAhora, 10000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) guardarAhora();
  else if (ponerAlDia(Date.now())) renderPanel();
});
window.addEventListener('pagehide', guardarAhora);

// Acceso de solo lectura para depurar desde la consola.
Object.defineProperty(window, 'laCalle', {
  value: Object.freeze({
    estado: () => structuredClone(estado),
    /** Centro de una casilla del interior en coordenadas de pantalla (para las pruebas automáticas). */
    pantallaDeCasilla(zona, x, y) {
      if (vista3d) return vista3d.pantallaDeCasilla(local(), zona, x, y);
      const g = geometria(zonasDelLocal(local()));
      const r = $('calle').getBoundingClientRect();
      return { x: r.left + ((g.x0 + (x + 0.5) * g.t) / 1600) * r.width, y: r.top + ((g[zona] + (y + 0.5) * g.t) / 900) * r.height };
    },
    /** Centro de la fachada de un local de la calle en coordenadas de pantalla (para las pruebas automáticas). */
    pantallaDeLocal(indice) {
      if (calle3d) return calle3d.pantallaDeLocal(indice);
      const h = disposicionCalle(estado.locales.length, estado.jugador).find((x) => x.indice === indice);
      const r = $('calle').getBoundingClientRect();
      return h ? { x: r.left + ((h.x + h.ancho / 2) / 1600) * r.width, y: r.top + (450 / 900) * r.height } : null;
    },
    vista: () => (vistaActual === 'interior'
      ? { vista: vistaActual, en3d: Boolean(vista3d), ...(vista3d?.info() ?? {}) }
      : { vista: vistaActual, en3d: Boolean(calle3d), ...(calle3d?.info() ?? {}) }),
  }),
});

// ---------- Bucle ----------
function fotograma() {
  const ahora = Date.now();
  if (ponerAlDia(ahora)) renderPanel();
  actualizarBarra(ahora);
  const l = local();
  const stats = estadisticasLocal(l);
  const minuto = minutoActual(ahora);
  const ocupacion = stats.capacidad > 0 ? Math.min(1, ultimoResumen.clientes / stats.capacidad) : 0;
  if (seleccion !== null && !objetoSeleccionado()) { seleccion = null; actualizarEdicion(); }
  if (vistaActual === 'interior') {
    const motivo = modo && raton
      ? comprobarColocacion(l, modo.objeto, raton.zona, raton.x, raton.y, modo.rot, modo.uid ?? null)
      : null;
    (vista3d ?? interior).dibujar(performance.now(), {
      local: l,
      analisis: stats.analisis,
      ocupacion,
      manteles: l.niveles.manteles > 0,
      cocineros: stats.cocineros,
      camareros: Math.min(6, stats.analisis.mesas.some((m) => m.usable) ? 1 + l.niveles.camarero : 0),
      modo,
      raton,
      motivo,
      seleccion,
      oscuridad: minuto < 7 * 60 || minuto > 21 * 60 ? 1 : 0,
    });
  } else {
    vistaCalle().dibujar(performance.now(), {
      minuto,
      jugador: estado.jugador,
      elegido: localElegido,
      encima: localEncima,
      afluencia: curvaEnMinuto(Math.floor(minuto)) * Math.min(1, estado.barrio.fama / 3),
      locales: estado.locales.map((x, k) => {
        const s = k === estado.jugador ? stats : estadisticasLocal(x);
        const c = k === estado.jugador ? ultimoResumen.clientes : (clientesUltimos[k] ?? 0);
        return {
          nombre: x.nombre,
          niveles: x.niveles,
          estilo: x.estilo,
          mesas: s.mesas,
          terrazaMesas: s.analisis.colocados.mesa_terraza ?? 0,
          ocupacion: s.capacidad > 0 ? Math.min(1, c / s.capacidad) : 0,
          esJugador: k === estado.jugador,
        };
      }),
    });
  }
  requestAnimationFrame(fotograma);
}

$('version').textContent = `La Calle v${VERSION}`;
if (esNueva) registrar(T.bienvenida);
else {
  if (llegaLaCalle) registrar(T.llegaCalle);
  ponerAlDia(Date.now());
}
guardarAhora();
actualizarEdicion();
renderPanel(true);
requestAnimationFrame(fotograma);
