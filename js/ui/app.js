// Arranque de la interfaz: carga la partida, la pone al día, dibuja y atiende al jugador.
import { crearEstado, avanzar } from '../sim/estado.js';
import { aplicarAccion } from '../sim/acciones.js';
import { ponerseAlDia } from '../sim/sinConexion.js';
import { estadisticasLocal } from '../sim/local.js';
import { curvaEnMinuto } from '../sim/intervalo.js';
import { MEJORAS, ESTILOS } from '../sim/datos/mejoras.js';
import { PLATOS } from '../sim/datos/platos.js';
import {
  EPOCA_MS, MS_POR_INTERVALO, INTERVALOS_POR_DIA, MINUTOS_POR_INTERVALO, intervaloDesdeMs, diaDeIntervalo,
  franjaDeMinuto,
} from '../sim/tiempo.js';
import { guardar, cargar } from '../guardado.js';
import { formatearMonedas, formatearNumero, formatearEstrellas } from '../formato.js';
import { T, textoDuracion } from '../textos.js';
import { VERSION } from '../version.js';
import { PESTANAS, renderPestana, renderPestanas, actualizarBotones } from './paneles.js';
import { crearVistaCalle } from './vistaCalle.js';

const UMBRAL_RESUMEN = 48; // intervalos (5 min reales): a partir de aquí se muestra «Mientras no estabas»
const $ = (id) => document.getElementById(id);

const almacen = window.localStorage;
let estado = cargar(almacen);
const esNueva = !estado;
if (!estado) {
  const semilla = crypto.getRandomValues(new Uint32Array(1))[0];
  estado = crearEstado({ semilla, nombre: T.nombrePorDefecto, ahoraMs: Date.now() });
}

let pestana = 'cocina';
let ultimoResumen = { clientes: 0, ingresos: 0 };
const vista = crearVistaCalle($('calle'));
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
  } else {
    const r = avanzar(estado, objetivo);
    estado = r.estado;
    ultimoResumen = { clientes: r.resumen.clientes / r.resumen.intervalos, ingresos: r.resumen.ingresos };
    vista.alIntervalo(ultimoResumen);
  }
  comprobarCambioDeDia(diaAntes);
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
  contenido.innerHTML = renderPestana(pestana, estado);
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
  const { accion, id, estilo } = b.dataset;
  if (accion === 'comprarMejora' || accion === 'investigarPlato') ejecutar({ tipo: accion, id });
  else if (accion === 'cambiarEstilo') ejecutar({ tipo: accion, estilo });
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

document.addEventListener('keydown', (ev) => {
  if (ev.target instanceof HTMLInputElement || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const n = Number(ev.key);
  if (n >= 1 && n <= PESTANAS.length) cambiarPestana(PESTANAS[n - 1]);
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
Object.defineProperty(window, 'laCalle', { value: Object.freeze({ estado: () => structuredClone(estado) }) });

// ---------- Bucle ----------
function fotograma() {
  const ahora = Date.now();
  if (ponerAlDia(ahora)) renderPanel();
  actualizarBarra(ahora);
  const l = local();
  const stats = estadisticasLocal(l);
  const minuto = minutoActual(ahora);
  vista.dibujar(performance.now(), {
    minuto,
    nombre: l.nombre,
    niveles: l.niveles,
    estilo: l.estilo,
    mesas: stats.mesas,
    ocupacion: stats.capacidad > 0 ? Math.min(1, ultimoResumen.clientes / stats.capacidad) : 0,
    afluencia: curvaEnMinuto(Math.floor(minuto)) * Math.min(1, estado.barrio.fama / 3),
  });
  requestAnimationFrame(fotograma);
}

$('version').textContent = `La Calle v${VERSION}`;
if (esNueva) registrar(T.bienvenida);
else ponerAlDia(Date.now());
guardarAhora();
renderPanel(true);
requestAnimationFrame(fotograma);
