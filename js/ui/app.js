// Arranque de la interfaz: carga la partida, la pone al día, dibuja y atiende al jugador.
import '@fontsource-variable/fredoka'; // tipografía del juego (OFL), servida con el juego
import { crearEstado, avanzar } from '../sim/estado.js';
import { aplicarAccion, valorVenta } from '../sim/acciones.js';
import { ponerseAlDia, factorAusencia, GRACIA_INTERVALOS } from '../sim/sinConexion.js';
import { estadisticasLocal } from '../sim/local.js';
import { datosNegocio } from '../sim/datos/negocios.js';
import { progresoMisiones, motivoNoSubir } from '../sim/misiones.js';
import { motivoNoPrestigiar, destinoPrestigio } from '../sim/prestigio.js';
import { MEJORAS_PRESTIGIO, prestigioDe, nivelPrestigio, textosMejoraPrestigio } from '../sim/datos/prestigio.js';
import { diariaPorReclamar, textoDiaria, premioDiaria } from '../sim/diarias.js';
import { momentosDestacados, cambiosClasificacion } from './resumenAusencia.js';
import { tarjetaEvento, textoInicioDia } from './textosEventos.js';
import { curvaEnMinuto } from '../sim/intervalo.js';
import { MEJORAS } from '../sim/datos/mejoras.js';
import { PLATOS } from '../sim/datos/platos.js';
import { OBJETOS, nivelObjeto } from '../sim/datos/objetos.js';
import { opcionDe, MAPA_ICONOS_LOGO } from '../sim/datos/apariencia.js';
import { aparienciaVisible } from './aspecto.js';
import { comprobarColocacion } from '../sim/plano.js';
import { efectoDeColocar, textoAvisoCuello } from './avisoCuello.js';
import {
  EPOCA_MS, MS_POR_INTERVALO, INTERVALOS_POR_DIA, MINUTOS_POR_INTERVALO, intervaloDesdeMs, diaDeIntervalo,
  franjaDeMinuto,
} from '../sim/tiempo.js';
import { guardar, cargar, CLAVE } from '../guardado.js';
import { BOTS_POR_CALLE } from '../sim/datos/bots.js';
import { formatearMonedas, formatearNumero, formatearEstrellas } from '../formato.js';
import { T, textoDuracion } from '../textos.js';
import { VERSION } from '../version.js';
import { sonido } from './sonido.js';
import {
  PESTANAS, TECLAS_PESTANAS, pestanaDeTecla, iconoDePestana, nombrePestana, FILTRO_TIENDA_INICIAL, renderPestana, renderPestanas, actualizarBotones, textoNovedad, iconoNovedad, escapar,
  edicionNivelMueble, textoBonoEstilo,
} from './paneles.js';
import { notaMedia } from '../sim/resenas.js';
import { textoResena, autorResena, estrellasTexto, resenaBreve } from './textosResenas.js';
import { crearVistaCalle, disposicionCalle } from './vistaCalle.js';
import { crearVistaInterior, objetoEn, geometria } from './vistaInterior.js';
import { zonasDelLocal } from '../sim/plano.js';
import { redDisponible, modoPrueba, CLAVE_AVISOS_PUSH } from '../red/config.js';
import { obtenerConexion, vuelveDeEntrar } from '../red/conexion.js';
import { crearPartidaEnLinea, conPresencia } from '../red/enLinea.js';
import { crearPanelExpulsion } from './panelExpulsion.js';
import { motivoSinExpulsar, avisoFuera } from './textosExpulsion.js';
import { esAnfitrion } from '../sim/expulsion.js';
import { renderAmigos, peticionCrearCalle } from '../red/panelAmigos.js';
import { crearChat } from '../red/chat.js';
import { crearPanelChat } from './panelChat.js';
import { crearTutorial } from './tutorial.js';
import { escenaDe, escenaCalleDe, placaOroDe } from './escena.js';
import { abrirPasoALinea, accionPrestigio, htmlEstilos, datosEstilos } from './pasoALinea.js';
import { idLinea, textosDe, datosMejora, nombreFranja, categoriaConArticulo } from './negocio.js';
import { crearDispositivo } from './dispositivo.js';
import { crearInstalacion, registrarServiceWorker } from './instalacion.js';
import { crearPanelAvisos } from './panelAvisos.js';
import { destinoDeBusqueda } from '../avisos/logica.js';
import { crearControlador } from './minijuegos/controlador.js';
import { crearPanelSabotajes } from './panelSabotajes.js';
import { crearPanelVecinos } from './panelVecinos.js';
import { crearPanelEspeciales, ACCION_ESTRENAR } from './panelEspeciales.js';
import { especialesDentro, especialesEnLaCalle, estrellasAlSalir } from './especialesVista.js';
import { crearPanelAnfitrion } from './panelAnfitrion.js';
import { crearArbol } from './arbol.js';
import { nodosComprables } from './modeloArbol.js';
import { textoBoton, textoHecho, relacionCon } from './textosVecinos.js';
import { visualDeLocal } from './sabotajeVisual.js';
import { textoResultado, duracionReal } from './textosSabotajes.js';
import { visualRetos } from './textosRetos.js';
import { ESPERA_REGLA } from '../sim/datos/sabotajes.js';
import { enTemporadaNavidena, leerNieve, guardarNieve } from './calle3d/nieve.js';
import { leerDecoracion, guardarDecoracion } from './calle3d/temporada.js';
import { leerVida, guardarVida } from './calle3d/presupuesto.js';
import { leerPresentacion, guardarPresentacion } from './calle3d/camaraCine.js';
import { CLAVE_EFECTOS, CLAVE_ZOOM_CELEBRACION, leerAjuste, guardarAjuste } from './interior3d/graficosLocal.js';
import { crearPanelFotoLocal } from './panelFotoLocal.js';
import { MINIJUEGOS_UI } from './minijuegos/index.js';
import { recompensaMinijuego, motivoNoMinijuego } from '../sim/minijuegos.js';
import { motivoNoSabotear, sabotajeActivo, sabotajesPermitidos } from '../sim/sabotajes.js';
import { DEFENSAS } from '../sim/datos/defensas.js';
import { crearReloj } from '../dev/reloj.js';
import { crearSesionDesarrollo } from '../dev/sandbox.js';
import { crearGestorClave } from '../dev/clave.js';
import { aplicarProgramado, reponerDinero, reiniciarCupoMinijuegos } from '../dev/herramientas.js';
import { crearDesarrollador } from './desarrollador.js';

const UMBRAL_RESUMEN = 48; // intervalos (5 min reales): a partir de aquí se muestra «Mientras no estabas»
const $ = (id) => document.getElementById(id);

const almacen = window.localStorage;
// Modo desarrollador (js/dev, js/ui/desarrollador.js): una partida de pruebas aparte con su propio reloj. Fuera del modo, el
// reloj del juego es exactamente Date.now() y no se guarda nada distinto: la partida real no nota que existe.
const reloj = crearReloj();
const ahoraJuego = () => reloj.ahora();
const sesionDev = crearSesionDesarrollo({ almacen, reloj });
const gestorClave = crearGestorClave({ almacen });
// Tipo de dispositivo y modo de controles (táctil o ratón y teclado): pone las clases de <body> antes de pintar nada.
const dispositivo = crearDispositivo({ ventana: window, cuerpo: document.body, almacen });
const versionGuardada = (() => { try { return JSON.parse(almacen.getItem(CLAVE))?.version ?? null; } catch { return null; } })();

// ---------- Invitación con un enlace (?unirse=CODIGO) ----------
// El código se guarda en localStorage (no en la pestaña): el enlace mágico del correo puede abrirse en otra
// pestaña, y al volver de entrar hay que seguir sabiendo a qué calle te invitaron. Caduca en un día.
const CLAVE_INVITACION = 'la-calle:invitacion'; // { codigo, hasta }
const DURACION_INVITACION = 24 * 3600 * 1000;
const normalizarCodigo = (c) => String(c ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
/** Parámetros de la dirección salvo ?unirse=, tal cual (para no convertir «?red-prueba» en «?red-prueba=»). */
const parametrosSinUnirse = () => location.search.slice(1).split('&').filter((x) => x && !/^unirse(=|$)/.test(x));
{
  const parametros = new URLSearchParams(location.search);
  if (parametros.has('unirse')) {
    const codigo = normalizarCodigo(parametros.get('unirse'));
    if (codigo.length === 6 && redDisponible) {
      try { almacen.setItem(CLAVE_INVITACION, JSON.stringify({ codigo, hasta: Date.now() + DURACION_INVITACION })); } catch { /* sin espacio */ }
    }
    // Se limpia la dirección (sin tocar el #, donde vuelve la sesión de Supabase).
    const resto = parametrosSinUnirse().join('&');
    history.replaceState(history.state, '', `${location.pathname}${resto ? `?${resto}` : ''}${location.hash}`);
  }
}
// ---------- Abierto desde un aviso (?aviso=PESTAÑA&calle=ID, lo pone public/sw.js) ----------
const { destino: destinoAviso, busqueda: busquedaSinAviso } = destinoDeBusqueda(location.search);
if (destinoAviso) history.replaceState(history.state, '', `${location.pathname}${busquedaSinAviso}${location.hash}`);

function leerInvitacion() {
  if (!redDisponible) return null;
  try {
    const i = JSON.parse(almacen.getItem(CLAVE_INVITACION));
    if (i?.codigo && i.hasta > Date.now()) return i.codigo;
    if (i) almacen.removeItem(CLAVE_INVITACION);
  } catch { /* nada guardado */ }
  return null;
}
function olvidarInvitacion() {
  try { almacen.removeItem(CLAVE_INVITACION); } catch { /* da igual */ }
}

// ---------- ¿Solitario o calle con amigos? ----------
const CLAVE_MODO = 'la-calle:modo'; // calle con amigos en la que se juega ({ id, nombre, codigo, indice }); sin ella, solitario
const CLAVE_AVISO_SALIDA = 'la-calle:aviso-salida'; // en sessionStorage: por qué has vuelto a tu partida, para contarlo tras recargar
const avisosInicio = [];
let avisoSalida = null; // «Has salido de la calle» o «El anfitrión te ha sacado…»: además del registro, se avisa bien visible
try {
  avisoSalida = sessionStorage.getItem(CLAVE_AVISO_SALIDA);
  sessionStorage.removeItem(CLAVE_AVISO_SALIDA);
} catch { /* sin sessionStorage: no se cuenta */ }
if (avisoSalida) avisosInicio.push(avisoSalida);
let enLinea = null; // partida en una calle con amigos (js/red/enLinea.js)
let chat = null; // chat de esa calle (js/red/chat.js); null en solitario
let estado = null;
// Pestaña «Chat»: se monta una vez y se va completando (no se redibuja entera como los demás menús).
const panelChat = crearPanelChat({
  obtenerChat: () => chat,
  nombreDe: (m) => m.nombre || estado.locales[m.indice]?.nombre || T.chat.vecino,
  alCerrar: () => cerrarVentana(),
  alEnviado: () => conexionCalle?.avisarMensajes?.(),
});
const calleGuardada = (() => {
  if (!redDisponible) return null;
  try { const c = JSON.parse(almacen.getItem(CLAVE_MODO)); return c?.id ? c : null; } catch { return null; }
})();
let conexionCalle = null; // conexión (Supabase o prueba) de la calle en la que se juega
if (calleGuardada) {
  const conexion = await obtenerConexion();
  conexionCalle = conexion;
  // presente: con la pestaña oculta, sincronizar no cuenta como estar (sin ti el servicio rinde menos).
  enLinea = crearPartidaEnLinea({ calle: calleGuardada, llamar: (p) => conexion.llamar(p), almacen, presente: () => !document.hidden });
  estado = enLinea.cargar();
  // La primera vez se espera al servidor (como mucho unos segundos); si no contesta, se juega con lo guardado.
  const r = await Promise.race([enLinea.sincronizar(), new Promise((res) => setTimeout(() => res(null), 12000))]);
  if (r?.estado) estado = r.estado;
  if (r?.fuera) { // ya no es de esta calle: se olvida y se sigue en solitario
    estado = null;
    avisoSalida = avisoFuera(r.fuera, calleGuardada.nombre);
    try { almacen.removeItem(CLAVE_MODO); } catch { /* da igual */ }
  }
  for (const x of r?.rechazadas ?? []) if (x.accion?.tipo !== ACCION_ESTRENAR) avisosInicio.push(`⚠️ El servidor no aceptó un cambio: ${x.motivo}`);
  if (!estado) {
    enLinea = null;
    avisosInicio.push(r?.fuera ? avisoSalida : `No se pudo entrar en la calle «${calleGuardada.nombre}» (${r?.error ?? 'el servidor no responde'}). Juegas en solitario.`);
  } else if (!r?.ok) {
    avisosInicio.push(`Sin conexión con la calle (${r?.error ?? 'el servidor no responde'}): juegas con lo último que viste y tus cambios se enviarán luego.`);
  }
}
if (!estado) estado = cargar(almacen);
const esNueva = !estado;
if (!estado) {
  const semilla = crypto.getRandomValues(new Uint32Array(1))[0];
  estado = crearEstado({ semilla, nombre: T.nombrePorDefecto, ahoraMs: Date.now(), bots: BOTS_POR_CALLE });
}
const llegaLaCalle = !enLinea && !esNueva && versionGuardada !== null && versionGuardada < 3;

const TOQUE_LARGO_MS = 550; // toque largo = clic derecho
let filtroTienda = FILTRO_TIENDA_INICIAL; // categoría elegida en la Tienda (solo en memoria)
let pestana = 'mobiliario'; // último menú elegido en la barra de abajo
let ventanaAbierta = false; // ¿está abierta su ventana?
const esMovil = () => window.matchMedia('(max-width: 899px)').matches;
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
// Qué suena con cada suceso del servicio de la vista 3D (restaurante: cobro y campanilla; comercio: caja, lector, carro, camión…).
const SONIDO_DE_EVENTO = { pago: 'cobro', pago_tienda: 'caja_registradora', escaner: 'escaner', carrito: 'carrito', camion: 'camion', reponer: 'reponer' };
let vista3d = null;
const hayWebGL = (() => {
  try { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
})();
(hayWebGL ? import('./interior3d/vista3d.js') : Promise.reject(new Error('el navegador no tiene WebGL'))).then((m) => {
  try {
    vista3d = m.crearVista3D($('interior3d'), { base: import.meta.env?.BASE_URL ?? './', calidad,
      efectos: leerAjuste(almacen, CLAVE_EFECTOS), zoomCelebracion: leerAjuste(almacen, CLAVE_ZOOM_CELEBRACION), // mejoras gráficas del local (0.40.5)
      alEvento: (t) => sonido.efecto(SONIDO_DE_EVENTO[t] ?? 'campanilla') });
  } catch (e) {
    console.info('Sin WebGL: el interior se verá en 2D.', e?.message ?? e);
  }
  actualizarEdicion();
}).catch((e) => console.info('No se pudo cargar la vista 3D: el interior se verá en 2D.', e?.message ?? e));
// La calle en 3D (fase 3): también aparte; sin WebGL se queda la calle en 2D.
let calle3d = null;
(hayWebGL ? import('./calle3d/vistaCalle3d.js') : Promise.reject(new Error('el navegador no tiene WebGL'))).then((m) => {
  try {
    calle3d = m.crearVistaCalle3D($('calle3d'), {
      base: import.meta.env?.BASE_URL ?? './', calidad,
      alSonido: (nombre) => sonido.efecto(nombre), // claxon lejano, ladridos y aleteo de palomas, con el volumen de los efectos
      almacen, sesion: window.sessionStorage,
    });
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
let raton = null; // casilla bajo el ratón (o la que se tocó con el dedo, el «fantasma»): { zona, x, y }
let ventaPendiente = null; // uid del mueble cuya venta espera el segundo toque
let largoPulsado = false; // un toque largo acaba de cancelar: el clic que le sigue se ignora
let visitando = null; // índice del local que se está visitando por dentro (solo mirar), o null en el tuyo
let sabotajes = null; // diálogos y avisos de los sabotajes entre jugadores (js/ui/panelSabotajes.js); se crea más abajo
let anfitrion = null; // diálogo de ceder el anfitrión (js/ui/panelAnfitrion.js); se crea más abajo
let vecinos = null; // diálogo y avisos de buen vecino (js/ui/panelVecinos.js); se crea más abajo
let arbol = null; // árbol de habilidades del prestigio (js/ui/arbol.js); se crea más abajo
let especiales = null; // clientes especiales: avisos, ficha fija y álbum (js/ui/panelEspeciales.js); se crea más abajo
let avisos = null; // avisos del navegador (js/ui/panelAvisos.js); se crea más abajo
let ultimoErrorAccion = null; // por qué rechazó la última acción el simulador (el diálogo de sabotear lo enseña dentro)
const local = () => estado.locales[estado.jugador];

// ---------- Registro y avisos ----------
function registrar(texto) {
  const li = document.createElement('li');
  li.textContent = texto;
  $('registro').prepend(li);
  while ($('registro').children.length > 40) $('registro').lastChild.remove();
}

let temporizadorAviso = 0;
/** Aviso flotante. `boton`: { texto, alPulsar } para ofrecer ahí mismo lo siguiente que toca. */
function avisar(texto, ms = 2200, boton = null) {
  const el = $('aviso-flotante');
  el.textContent = texto;
  el.classList.toggle('con-boton', Boolean(boton));
  if (boton) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'boton secundario';
    b.textContent = boton.texto;
    b.addEventListener('click', () => { el.classList.remove('visible'); boton.alPulsar(); });
    el.append(' ', b);
  }
  el.classList.add('visible');
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => el.classList.remove('visible'), ms);
}

// ---------- Misiones de la categoría ----------
let categoriaVigilada = null; // categoría cuyas misiones se están vigilando
const misionesAvisadas = new Set(); // misiones de esa categoría que ya se han anunciado como cumplidas
let avisadoTodas = false;

/** Avisa de las misiones que se acaban de cumplir (y de que ya se puede subir). Sin `avisos`, solo apunta el estado. */
function revisarMisiones(avisos = true) {
  const l = local();
  const cat = l.categoria ?? 0;
  if (cat !== categoriaVigilada) { // primera vez o local nuevo: lo ya cumplido no es noticia
    categoriaVigilada = cat;
    misionesAvisadas.clear();
    avisadoTodas = false;
    avisos = false;
  }
  const progreso = progresoMisiones(l);
  const nuevas = progreso.filter((m) => m.hecha && !misionesAvisadas.has(m.id));
  for (const m of nuevas) misionesAvisadas.add(m.id);
  // En la última categoría no se sube: con todas las misiones se puede abrir un nuevo negocio (prestigio).
  const ultima = cat >= datosNegocio(l).ultimaCategoria;
  const todas = ultima ? motivoNoPrestigiar(l) === null : motivoNoSubir(l) === null;
  const anunciarTodas = todas && !avisadoTodas;
  if (todas) avisadoTodas = true;
  if (!avisos) return;
  if (nuevas.length || anunciarTodas) { sonido.efecto('mision'); vista3d?.celebrar(); }
  for (const m of nuevas) registrar(`🎯 Misión cumplida: ${m.texto}.`);
  if (anunciarTodas && ultima) {
    registrar(idLinea(l) === 'comercio' ? T.negocio.comercio.prestigio.avisoListo : T.prestigio.avisoListo);
    avisar(T.prestigio.avisoListoCorto, 4000);
  } else if (anunciarTodas) {
    registrar(`🎉 ¡Has cumplido todas las misiones! Ya puedes subir de categoría (pestaña Misiones).`);
    avisar('🎉 ¡Misiones completas! Ya puedes subir de categoría', 4000);
  } else if (nuevas.length === 1) avisar(`🎯 Misión cumplida: ${nuevas[0].texto}`, 3200);
  else if (nuevas.length > 1) avisar(`🎯 ${nuevas.length} misiones cumplidas`, 3200);
}

// ---------- Misiones diarias ----------
const diariasAvisadas = new Set(); // «día:id» de las misiones diarias ya anunciadas como cumplidas
let diariasVigiladas = false;

/** Avisa de las misiones diarias que se acaban de cumplir (la primera vez solo apunta las que ya lo estaban). */
function revisarDiarias() {
  const d = local().diaria;
  if (!d) return;
  const nuevas = d.misiones.filter((m) => m.hecha && !diariasAvisadas.has(`${d.dia}:${m.id}`));
  for (const m of nuevas) diariasAvisadas.add(`${d.dia}:${m.id}`);
  if (!diariasVigiladas) { diariasVigiladas = true; return; }
  for (const m of nuevas) registrar(`📅 Misión diaria cumplida: ${textoDiaria(m)}. Reclama 🪙 ${formatearMonedas(premioDiaria(local(), m.nivel))} en Misiones.`);
  if (nuevas.length === 1) avisar(`📅 Misión diaria cumplida: ¡reclámala en Misiones!`, 3200);
  else if (nuevas.length > 1) avisar(`📅 ${nuevas.length} misiones diarias cumplidas: ¡reclámalas en Misiones!`, 3200);
}

// ---------- Reseñas de los clientes (pestaña Opiniones) ----------
// Las reseñas con intervalo mayor que ultimaResena son nuevas. Las de 1–2 estrellas encienden el punto de la
// pestaña Opiniones hasta que se abre; las que llegan con el local abierto flotan sobre una mesa en 3D al cobrar.
const ultimaDe = (l) => (l?.opiniones?.resenas ?? []).reduce((m, r) => Math.max(m, r.intervalo), -1);
let ultimaResena = ultimaDe(estado.locales[estado.jugador]);
let avisoResena = false;
let colaResenas = []; // reseñas por enseñar en 3D: { r, hasta (ms) }

function revisarResenas(enDirecto) {
  const nuevas = (local().opiniones?.resenas ?? []).filter((r) => r.intervalo > ultimaResena);
  if (!nuevas.length) return;
  ultimaResena = nuevas[nuevas.length - 1].intervalo;
  const malas = nuevas.filter((r) => r.estrellas <= 2);
  const corrientes = nuevas.filter((r) => !r.especial); // las de los clientes especiales las cuenta y las dibuja su panel
  if (malas.length && !(ventanaAbierta && pestana === 'opiniones')) avisoResena = true;
  if (enDirecto) {
    const peor = malas.filter((r) => !r.especial).at(-1);
    if (peor) registrar(`💬 Reseña de ${estrellasTexto(peor.estrellas)}: «${textoResena(peor, idLinea(local()))}» — ${autorResena(peor)}`);
    const hasta = Date.now() + 45000;
    colaResenas = [...colaResenas.filter((c) => c.hasta > Date.now()), ...corrientes.map((r) => ({ r, hasta }))].slice(-3);
  }
}

let ultimaResenaSacada = null; // la reseña que acaba de dar `sacarResena` (null si no había ninguna): la vista 3D le pone cara al cliente
/** Texto breve de la próxima reseña pendiente (lo pide la vista 3D cuando un cliente paga y se va). */
function sacarResena() {
  while (colaResenas.length && colaResenas[0].hasta < Date.now()) colaResenas.shift();
  const c = colaResenas.shift();
  ultimaResenaSacada = c ? c.r : null;
  return c ? resenaBreve(c.r, idLinea(local())) : null;
}

// ---------- Simulación ----------
let ausenciaAntes = null; // en una calle con amigos: el estado de antes de la ausencia, para comparar con el del servidor

/** Pinta en «Mientras no estabas» los momentos destacados (y, si llegan, los cambios en la clasificación). */
function anadirDestacados(textos) {
  const ul = $('ausencia-destacados');
  for (const t of textos) {
    const li = document.createElement('li');
    li.textContent = t;
    ul.append(li);
  }
  ul.hidden = ul.children.length === 0;
}

function mostrarAusencia(resumen, ausenciaMs, antes = null) {
  $('ausencia-tiempo').textContent = `Has estado fuera ${textoDuracion(ausenciaMs)}.`;
  $('ausencia-clientes').textContent = formatearNumero(Math.floor(resumen.clientes));
  // Lo ganado de verdad: sin ti el servicio rinde menos (resumen.recorte, js/sim/ausencia.js).
  const sinRecorte = resumen.ingresos - resumen.gastos;
  const recorte = resumen.recorte ?? 0;
  $('ausencia-monedas').textContent = formatearMonedas(sinRecorte - recorte);
  $('ausencia-recorte').textContent = recorte >= 1
    ? T.ausenciaRecorte(formatearMonedas(sinRecorte - recorte), formatearMonedas(sinRecorte), factorAusencia(local()),
      textoDuracion(GRACIA_INTERVALOS * MS_POR_INTERVALO))
    : '';
  $('ausencia-estrellas').textContent = resumen.clientes > 0 ? formatearEstrellas(resumen.valoracionMedia) : '—';
  $('ausencia-cerrado').textContent = resumen.cerrados > 0
    ? T.ausenciaCerrado(textoDuracion(resumen.cerrados * MS_POR_INTERVALO), `${estadisticasLocal(local()).limiteHoras} h`)
    : '';
  const nuevas = estado.registro.filter((r) => r.intervalo > ultimaNovedad && r.local !== estado.jugador).length;
  $('ausencia-calle').textContent = nuevas > 0 ? `${T.ausenciaCalle(nuevas)} Míralas en la pestaña Calle.` : '';
  $('ausencia-destacados').replaceChildren();
  anadirDestacados(antes ? momentosDestacados(antes, estado, resumen) : []);
  const d = $('ausencia');
  if (!d.open) d.showModal();
}

function comprobarCambioDeDia(diaAntes) {
  const l = local();
  if (diaDeIntervalo(estado.intervalo - 1) !== diaAntes) anunciarEvento(true);
  if (diaDeIntervalo(estado.intervalo - 1) !== diaAntes && l.stats.ayer && l.stats.ayer.clientes > 0) {
    const a = l.stats.ayer;
    const n = a.dia - diaDeIntervalo(estado.inicio) + 1;
    registrar(T.nuevoDia(n, formatearNumero(Math.floor(a.clientes)), formatearMonedas(a.ingresos - a.gastos),
      formatearEstrellas(a.sumaValoraciones / a.clientes)));
  }
}

// ---------- Evento de calle (js/sim/eventos.js): tarjeta del HUD y aviso al empezar el día ----------
let claveEvento = null;

/** Pinta la tarjeta del evento de hoy en el HUD (solo si ha cambiado algo). */
function actualizarEvento() {
  const t = tarjetaEvento(estado);
  const boton = $('evento-calle');
  if (!t) { boton.hidden = true; return; }
  const clave = [t.id, t.proximo, t.efecto].join('|');
  if (clave === claveEvento) return;
  claveEvento = clave;
  boton.hidden = false;
  boton.dataset.evento = t.id ?? 'normal';
  boton.classList.toggle('normal', !t.id);
  boton.querySelector('.evento-icono').textContent = t.icono;
  boton.querySelector('.evento-nombre').textContent = t.nombre;
  boton.querySelector('.evento-manana').textContent = `Mañana: ${t.manana}`;
  boton.querySelector('.evento-detalle').textContent = [t.descripcion, t.efecto, t.consejo && `💡 ${t.consejo}`, `Mañana: ${t.manana}.`]
    .filter(Boolean).join(' ');
  boton.setAttribute('aria-label', `Evento de hoy: ${t.nombre}. Mañana: ${t.manana}. Pulsa para ver la calle.`);
}

/** Al empezar un día (o al abrir el juego): lo apunta en el registro y, si es un día nuevo, lo destaca. */
let diaAnunciado = null;
function anunciarEvento(diaNuevo) {
  const texto = textoInicioDia(estado);
  if (!texto || estado.barrio.evento.dia === diaAnunciado) return;
  diaAnunciado = estado.barrio.evento.dia;
  registrar(texto);
  if (!diaNuevo) return;
  if (estado.barrio.evento?.id) sonido.efecto('campanilla');
  const boton = $('evento-calle');
  boton.classList.remove('nuevo');
  void boton.offsetWidth; // reinicia la animación
  boton.classList.add('nuevo');
}

function clientesHoy(e) {
  return e.locales.map((l) => ({ dia: l.stats.hoy.dia, clientes: l.stats.hoy.clientes }));
}

/** Apunta en el registro las novedades de los vecinos que aún no se habían contado (como mucho, las 4 últimas). */
function contarNovedades() {
  const nuevas = estado.registro.filter((r) => r.intervalo > ultimaNovedad);
  if (!nuevas.length) return;
  ultimaNovedad = nuevas[nuevas.length - 1].intervalo;
  // En una calle con amigos, un reto conseguido lo cuenta ya su propio aviso (avisosDeRetos).
  for (const r of nuevas.filter((x) => (x.tipo === 'reto' ? !enLinea || sesionDev.activa() : x.local !== estado.jugador)).slice(-4)) registrar(`${iconoNovedad(r) || '🏪'} ${textoNovedad(estado, r)}`);
}

function ponerAlDia(ahora) {
  const objetivo = intervaloDesdeMs(ahora);
  const faltan = objetivo - estado.intervalo;
  if (faltan <= 0) return false;
  const diaAntes = diaDeIntervalo(estado.intervalo - 1);
  if (faltan >= UMBRAL_RESUMEN) {
    const antes = estado;
    const r = ponerseAlDia(estado, ahora);
    estado = r.estado;
    mostrarAusencia(r.resumen, r.ausenciaMs, antes);
    if (enLinea) ausenciaAntes = antes; // la clasificación se compara con lo que diga el servidor
    ultimoResumen = { clientes: 0, ingresos: 0 };
    clientesUltimos = [];
  } else {
    const antes = clientesHoy(estado);
    const r = avanzar(estado, objetivo);
    estado = r.estado;
    ultimoResumen = { clientes: r.resumen.clientes / r.resumen.intervalos, ingresos: r.resumen.ingresos,
      porCliente: r.resumen.clientes > 0 ? r.resumen.ingresos / r.resumen.clientes : 0,
      valoracion: r.resumen.clientes > 0 ? r.resumen.valoracionMedia : null }; // estrellas medias del tramo: la cara de quien paga
    if (vistaActual !== 'interior' && r.resumen.ingresos > 0) sonido.efecto('cobro'); // en el interior suena cada cobro de mesa
    const clientesPorLocal = clientesHoy(estado).map((d, k) => d.clientes - (d.dia === antes[k]?.dia ? antes[k].clientes : 0));
    clientesUltimos = clientesPorLocal.map((c) => c / r.resumen.intervalos);
    vistaCalle().alIntervalo({ clientesPorLocal, ingresos: r.resumen.ingresos, jugador: estado.jugador });
  }
  if (sesionDev.activa()) { // partida de pruebas: el evento forzado de mañana y el dinero infinito siguen tras el cambio de día
    aplicarProgramado(estado, sesionDev.ajustes().programado);
    reponerDinero(estado, sesionDev.ajustes());
  }
  comprobarCambioDeDia(diaAntes);
  contarNovedades();
  revisarMisiones();
  revisarDiarias();
  revisarResenas(faltan < UMBRAL_RESUMEN);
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
  // Estrellas de prestigio junto al nombre (🌟 N para gastar), solo si ya has ganado alguna.
  const p = prestigioDe(l);
  const conPrestigio = !l.bot && (p.total > 0 || p.vueltas > 0);
  $('prestigio-hud').hidden = !conPrestigio;
  if (conPrestigio) {
    const comprables = p.estrellas > 0 ? nodosComprables(l, { sinServidor: servidorSinArbol() }) : 0;
    $('prestigio-hud').textContent = `🌟 ${formatearNumero(p.estrellas)}`;
    $('prestigio-hud').classList.toggle('con-punto', comprables > 0); // hay algo que comprar en el árbol
    $('prestigio-hud').title = T.prestigio.hud(p.estrellas, comprables);
    $('prestigio-hud').setAttribute('aria-label', T.prestigio.hud(p.estrellas, comprables));
  }
  const cat = datosNegocio(l).categorias[l.categoria ?? 0];
  $('categoria-local').textContent = `${cat.icono} ${cat.nombre}`;
  $('categoria-local').title = `Categoría del local: ${cat.nombre}. Pulsa para ver las misiones.`;
  $('dinero').textContent = formatearMonedas(l.dinero);
  $('dinero').classList.toggle('deuda', l.dinero < 0);
  $('fama').textContent = formatearEstrellas(l.fama);
  $('clientes-hoy').textContent = formatearNumero(Math.floor(l.stats.hoy.clientes));
  const min = minutoActual(ahora);
  const dia = diaDeIntervalo(intervaloDesdeMs(ahora)) - diaDeIntervalo(estado.inicio) + 1;
  const hh = String(Math.floor(min / 60)).padStart(2, '0');
  const mm = String(Math.floor(min % 60)).padStart(2, '0');
  $('reloj').textContent = `Día ${dia} · ${hh}:${mm}`;
  $('franja').textContent = nombreFranja(franjaDeMinuto(Math.floor(min)), l); // «🍽️ Comidas» en un restaurante, «🛒 Mediodía» en una tienda
  actualizarEvento();
}

/** ¿El servidor de la calle es de antes de los sabotajes (estado v13)? Uno al que solo le falte el comercio (v14) sí los conoce. */
const servidorSinSabotajes = (info) => Number.isInteger(info?.versionServidor) && info.versionServidor < 13;

/** ¿Ha dicho el servidor que no conoce esa acción? (solo se sabe tras intentarla) */
const noConoce = (info, tipo) => Boolean(info?.accionesDesconocidas?.includes(tipo));

/** ¿El servidor de la calle es de antes del árbol del prestigio? Se sabe en cuanto contesta (js/red/enLinea.js). */
const servidorSinArbol = () => Boolean(enLinea) && !sesionDev.activa() && Boolean(enLinea.info().sinArbol);

/** Lo que la pestaña Calle y Local necesitan saber de la red para los sabotajes y para quitar gente (js/ui/paneles.js). */
function opcionesSabotaje() {
  const info = enLinea?.info();
  return { enLinea: Boolean(enLinea) && !sesionDev.activa(), servidorAntiguo: servidorSinSabotajes(info), sinCeder: noConoce(info, 'cederAnfitrion'), sinReglaRetos: noConoce(info, 'configurarRetos'), retosConfirmados: Boolean(info?.retosConfirmados), sinExpulsar: motivoSinExpulsar(info), sinEspeciales: noConoce(info, ACCION_ESTRENAR), sinArbol: servidorSinArbol() };
}

function renderPanel(forzar = false) {
  // Tutorial por objetivos (js/ui/tutorial.js): el de cada línea. La partida de pruebas no toca el de verdad (el de una tienda se prueba en memoria).
  tutorial.actualizar(estado, ventanaAbierta ? pestana : null, sesionDev.activa());
  actualizarBotones($('estado-edicion'), local().dinero); // «Mejorar» del mueble elegido, según el dinero
  arbol?.actualizar();
  const botonVecino = visitando === null ? null : $('estado-edicion').querySelector('[data-edicion="vecinos"]');
  if (botonVecino && botonVecino.textContent !== textoBoton(estado, visitando)) botonVecino.textContent = textoBoton(estado, visitando);
  const chatAbierto = ventanaAbierta && pestana === 'chat' && !document.hidden;
  if (chat?.establecerAbierto(chatAbierto) && chatAbierto) programarChat(); // al abrirlo, se pregunta por novedades ya
  const contenido = $('contenido');
  const escribiendo = contenido.contains(document.activeElement) && document.activeElement.tagName === 'INPUT';
  if (escribiendo && !forzar) {
    actualizarBotones(contenido, local().dinero);
    return;
  }
  const scroll = contenido.scrollTop;
  const scrollFiltros = contenido.querySelector('.filtros')?.scrollLeft ?? 0; // la fila de filtros de la Tienda se desplaza en el móvil
  const filtroConFoco = document.activeElement?.dataset?.filtro ?? null; // chip de la Tienda con el foco del teclado
  const puedeSubir = motivoNoSubir(local()) === null;
  const avisoMisiones = puedeSubir ? '¡Ya puedes subir de categoría!' : diariaPorReclamar(local()) ? 'Tienes premios diarios por reclamar' : null;
  if (ventanaAbierta && pestana === 'opiniones') avisoResena = false;
  const avisos = {};
  if (avisoMisiones) avisos.misiones = avisoMisiones;
  if (avisoResena) avisos.opiniones = 'Hay una reseña mala nueva';
  if (estado.locales.some((l, k) => vecinos?.puedeOfrecer(k) && relacionCon(estado, k).propone)) avisos.calle = T.vecinos.pestana;
  const numeros = {};
  const sinLeer = chat?.estado().noLeidos ?? 0;
  if (sinLeer > 0) { avisos.chat = T.chat.sinLeer(sinLeer); numeros.chat = sinLeer; }
  // Solo se redibuja la barra si cambió: si no, un toque que empieza justo antes de un redibujado (cada intervalo del juego)
  // pierde su botón y no llega a hacer clic.
  const htmlPestanas = renderPestanas(ventanaAbierta ? pestana : null, avisos, numeros, [...(enLinea ? [] : ['chat']), ...(sesionDev.activa() ? ['amigos'] : [])], idLinea(local()));
  if (htmlPestanas !== ultimoHtmlPestanas) { $('pestanas').innerHTML = htmlPestanas; ultimoHtmlPestanas = htmlPestanas; }
  $('ventana').hidden = !ventanaAbierta;
  document.body.classList.toggle('con-ventana', ventanaAbierta);
  if (!ventanaAbierta) { filtroVisto = null; return; }
  $('ventana-icono').textContent = iconoDePestana(pestana, idLinea(local()));
  $('ventana-titulo').textContent = nombrePestana(pestana, idLinea(local())); // «Muebles» o «Surtido» en un comercio
  if (pestana === 'chat') {
    panelChat.montar(contenido); // idempotente: si ya está montado solo se completa
    panelChat.actualizar();
    return;
  }
  panelChat.desmontar();
  contenido.innerHTML = pestana === 'amigos' ? renderAmigos(infoAmigos())
    : renderPestana(pestana, estado, modo, localElegido, { miembros: enLinea ? enLinea.miembros() : [], ahora: ahoraJuego(), visitando, ...opcionesSabotaje() }, filtroTienda);
  contenido.scrollTop = scroll;
  if (filtroConFoco) contenido.querySelector(`button[data-filtro="${filtroConFoco}"]`)?.focus({ preventScroll: true });
  mostrarFiltroActivo(contenido.querySelector('.filtros'), scrollFiltros);
}

/**
 * Devuelve a la fila de filtros de la Tienda su desplazamiento tras redibujar el panel y, si el chip activo
 * ha quedado fuera de la vista (al abrir la Tienda o al cambiar de filtro), lo centra sin mover nada más.
 */
let filtroVisto = null;
let ultimoHtmlPestanas = '';
function mostrarFiltroActivo(fila, scrollAnterior) {
  if (!fila) { filtroVisto = null; return; }
  fila.scrollLeft = scrollAnterior;
  const activo = fila.querySelector('.filtro[aria-pressed="true"]');
  if (!activo) return;
  const cambio = filtroVisto !== activo.dataset.filtro;
  filtroVisto = activo.dataset.filtro;
  const fuera = activo.offsetLeft < fila.scrollLeft || activo.offsetLeft + activo.offsetWidth > fila.scrollLeft + fila.clientWidth;
  if (cambio && fuera) fila.scrollLeft = activo.offsetLeft - (fila.clientWidth - activo.offsetWidth) / 2;
}

/** Abre la ventana de un menú (o la deja abierta si ya lo estaba). */
function cambiarPestana(id) {
  if (!PESTANAS.includes(id) || (id === 'chat' && !enLinea)) return; // el Chat es solo para calles con amigos
  if (id === 'amigos' && sesionDev.activa()) { avisar(T.desarrollador.avisoSinAmigos); return; } // la partida de pruebas no habla con el servidor
  const nueva = id !== pestana || !ventanaAbierta;
  pestana = id;
  ventanaAbierta = true;
  if (nueva) {
    $('contenido').scrollTop = 0;
    if (id === 'amigos') refrescarAmigos();
  }
  renderPanel(true);
  if (id === 'chat' && nueva && !dispositivo.tactil()) panelChat.enfocar(); // con el dedo no: saltaría el teclado
}

function cerrarVentana() {
  if (!ventanaAbierta) return;
  ventanaAbierta = false;
  ponerHojaGrande(false);
  renderPanel(true);
}

/** En el móvil la ventana es una hoja que sube desde abajo: normal (~55 % de la altura) o ampliada. */
function ponerHojaGrande(grande) {
  document.body.classList.toggle('hoja-grande', grande);
  const b = $('ampliar-ventana');
  b.setAttribute('aria-pressed', String(grande));
  b.setAttribute('aria-label', grande ? 'Reducir la ventana' : 'Ampliar la ventana');
  b.textContent = grande ? '⤡' : '⤢';
}
$('ampliar-ventana').addEventListener('click', () => ponerHojaGrande(!document.body.classList.contains('hoja-grande')));
// Gesto sobre la cabecera de la hoja: deslizar hacia arriba la amplía, hacia abajo la reduce y, ya reducida, la cierra.
{
  let inicio = null;
  const cab = document.querySelector('.ventana-cabecera');
  cab.addEventListener('pointerdown', (ev) => { if (!ev.target.closest('button')) inicio = { y: ev.clientY, id: ev.pointerId }; });
  cab.addEventListener('pointerup', (ev) => {
    if (!inicio || inicio.id !== ev.pointerId) return;
    const dy = ev.clientY - inicio.y;
    inicio = null;
    if (Math.abs(dy) < 40) return;
    const grande = document.body.classList.contains('hoja-grande');
    if (dy < 0) ponerHojaGrande(true);
    else if (grande) ponerHojaGrande(false);
    else cerrarVentana();
  });
  cab.addEventListener('pointercancel', () => { inicio = null; });
}

// La interfaz de arriba mide lo que mide en cada móvil: la hoja deja al mundo el hueco que queda debajo de ella.
if (typeof ResizeObserver === 'function') {
  new ResizeObserver(() => document.documentElement.style.setProperty('--alto-hud', `${$('barra').offsetHeight}px`)).observe($('barra'));
}

/** Barra de abajo y teclas 1–7: el mismo botón abre y cierra. */
function alternarPestana(id) {
  if (ventanaAbierta && pestana === id) cerrarVentana();
  else cambiarPestana(id);
}

function mensajeExito(accion, nuevo) {
  const l = nuevo.locales[nuevo.jugador];
  switch (accion.tipo) {
    case 'comprarMejora': {
      const m = MEJORAS[accion.id];
      const verbo = m.categoria === 'personal' && accion.id !== 'jefe' && accion.id !== 'jefe_tienda' ? 'Has contratado' : 'Has mejorado';
      return `${verbo}: ${datosMejora(accion.id, l).nombre} (nivel ${l.niveles[accion.id]}).`;
    }
    case 'investigarPlato': return textosDe(l).investigado(PLATOS[accion.id].nombre);
    case 'subirCategoria': {
      const c = datosNegocio(l).categorias[l.categoria ?? 0];
      return `🎉 ¡Enhorabuena! Has traspasado el local y abres como ${c.nombre.toLowerCase()} ${c.icono}: empiezas de cero, pero ahora ganas más.`;
    }
    case 'prestigiar': {
      const ganadas = l.historial?.at(-1)?.estrellas ?? 0;
      return T.prestigio.exito(ganadas, categoriaConArticulo(datosNegocio(l).categorias[l.categoria ?? 0]));
    }
    case 'mejorarPrestigio': {
      return MEJORAS_PRESTIGIO[accion.id] ? T.prestigio.exitoMejora(textosMejoraPrestigio(accion.id, idLinea(l)).nombre, nivelPrestigio(l, accion.id)) : null;
    }
    case 'reiniciarArbol': return T.arbol.repartido(prestigioDe(l).estrellas - prestigioDe(local()).estrellas);
    case 'renombrar': return textosDe(l).renombrado(l.nombre);
    case 'reclamarDiaria': return accion.id === 'bonus' ? '🎁 Has cobrado el premio extra de las tres misiones diarias.' : '📅 Has cobrado el premio de una misión diaria.';
    case 'cobrarMinijuego': {
      const ui = MINIJUEGOS_UI[accion.juego];
      const premio = formatearMonedas(recompensaMinijuego(l, accion.juego, accion.resultado));
      return `🫧 ¡${ui?.ayudaste ?? 'Ayudaste'}! +🪙 ${premio}${accion.resultado === 'perfecto' ? ' (¡perfecto!)' : ''}`;
    }
    case 'personalizar': {
      if (accion.campo === 'logo') {
        const ic = MAPA_ICONOS_LOGO[l.apariencia?.logo?.icono];
        return ic && ic.id !== 'ninguno' ? `🎨 Nuevo logo en la fachada: ${ic.nombre.toLowerCase()}.` : '🎨 Has quitado el logo de la fachada.';
      }
      const op = opcionDe(accion.campo, l.apariencia?.[accion.campo]);
      return op ? `🎨 ${T.aspecto.campos[accion.campo]}: ${op.nombre.toLowerCase()}.` : null;
    }
    case 'configurarCalle': return accion.sabotajes ? T.sabotaje.regla.hechoSi : T.sabotaje.regla.hechoNo;
    case 'configurarRetos': return accion.activos ? T.retos.regla.hechoSi : T.retos.regla.hechoNo;
    case 'cederAnfitrion': return `👑 ${T.anfitrion.hecho(nuevo.locales[accion.objetivo]?.nombre ?? T.anfitrion.alguien)}`;
    case 'comprarDefensa': return `🛡️ Has comprado: ${DEFENSAS[accion.id]?.nombre.toLowerCase() ?? 'una defensa'}.`;
    case 'sabotear': {
      const r = textoResultado(l.sabotajes?.enviados?.at(-1), nuevo.locales[accion.objetivo]?.nombre ?? T.sabotaje.vecino);
      return `${r.icono} ${r.titulo}`;
    }
    case 'echarMano': case 'recomendar': case 'alianza': return textoHecho(accion, nuevo);
    case 'comprarObjeto': return `Has comprado: ${OBJETOS[accion.objeto].nombre.toLowerCase()}.`;
    case 'guardarObjeto': return 'Guardado en el almacén.';
    case 'mejorarObjeto': {
      const o = l.plano.objetos.find((x) => x.uid === accion.uid);
      return o ? `⬆️ Has mejorado: ${OBJETOS[o.tipo].nombre.toLowerCase()} (nivel ${o.nivel}).` : null;
    }
    case 'venderObjeto': return `Has vendido: ${OBJETOS[accion.objeto].nombre.toLowerCase()}.`;
    default: return null;
  }
}

// Sonido de cada acción que sale bien (y confeti al subir de categoría).
const ACCIONES_MUEBLE = new Set(['comprarObjeto', 'colocarObjeto', 'moverObjeto']);
const ACCIONES_GASTO = new Set(['comprarMejora', 'investigarPlato', 'personalizar', 'comprarDefensa', 'arreglarSabotaje']);
function sonidoDeAccion(tipo, accion = null) {
  if (tipo === 'arreglarSabotaje' && accion?.modo === 'minijuego') return; // arreglarlo jugando no cuesta nada: ya suena el «limpio» del minijuego
  if (tipo === 'subirCategoria' || tipo === 'prestigiar') {
    sonido.efecto('categoria');
    vista3d?.celebrar({ nivel: true }); // con chispas y plano de cámara
    if (vistaActual === 'calle') calle3d?.celebrar(); // plano de celebración: un acercamiento a tu local en la calle
  }
  else if (tipo === 'mejorarPrestigio' && MEJORAS_PRESTIGIO[accion?.id]?.enRama) { sonido.efecto('categoria'); vista3d?.celebrar({ nivel: true }); } // el final de una rama
  else if (tipo === 'mejorarPrestigio' || tipo === 'reiniciarArbol' || tipo === 'recomendar' || tipo === 'cederAnfitrion' || (tipo === 'alianza' && accion?.paso === 'aceptar')) sonido.efecto('mision');
  else if (tipo === 'mejorarObjeto') sonido.efecto('mision'); // el mueble rebota con estrellas en vista3d.js
  else if (ACCIONES_MUEBLE.has(tipo)) sonido.efecto('colocar');
  else if (ACCIONES_GASTO.has(tipo)) sonido.efecto('cobro');
}

// De visita en otro local solo se mira, salvo lo que se hace entre vecinos (gastarle una broma, echarle una mano,
// recomendarlo, aliarse, cederle el anfitrión), arreglar la broma que te hayan gastado y el árbol: nada de eso toca tu plano ni el suyo.
const ACCIONES_DE_VISITA = new Set(['sabotear', 'arreglarSabotaje', 'echarMano', 'recomendar', 'alianza', 'cederAnfitrion', 'mejorarPrestigio', 'reiniciarArbol']);
// Las que se lanzan desde un diálogo que ya enseña el motivo si no se puede: no hace falta además un aviso flotante.
const ERRORES_EN_DIALOGO = new Set(['sabotear', 'echarMano', 'recomendar', 'alianza', 'cederAnfitrion', 'mejorarPrestigio', 'reiniciarArbol']);

function ejecutar(accion) {
  ultimoErrorAccion = null;
  if (visitando !== null && !ACCIONES_DE_VISITA.has(accion.tipo)) { // de visita en otro local: solo se mira
    avisar('Estás de visita: vuelve a tu local para comprar o cambiar algo.');
    sonido.efecto('error');
    renderPanel(true);
    return false;
  }
  ponerAlDia(ahoraJuego()); // las acciones se aplican sobre el estado al día
  // En línea, el servidor te marca presente justo antes de aplicar la acción: aquí igual, para predecir lo mismo.
  const r = aplicarAccion(enLinea ? conPresencia(estado) : estado, accion);
  if (!r.ok) {
    ultimoErrorAccion = r.error;
    if (!ERRORES_EN_DIALOGO.has(accion.tipo)) avisar(r.error);
    sonido.efecto('error');
    renderPanel(true);
    return false;
  }
  const texto = mensajeExito(accion, r.estado); // antes de cambiar el estado: así puede comparar con el de antes
  estado = r.estado;
  if (texto) registrar(texto);
  sonidoDeAccion(accion.tipo, accion);
  if (accion.tipo === 'subirCategoria' || accion.tipo === 'prestigiar') {
    modo = null;
    seleccion = null;
    actualizarEdicion();
    // Recién abierto un negocio nuevo es cuando hay estrellas que gastar: el aviso lleva al árbol.
    if (accion.tipo === 'prestigiar') avisar(texto, 9000, { texto: `🌳 ${T.arbol.abrir}`, alPulsar: () => arbol.abrir() });
    else avisar(texto, 5000);
    pestana = 'misiones';
  }
  revisarMisiones();
  if (enLinea) {
    enLinea.anotar(estado.intervalo, accion);
    programarSync();
  }
  guardarAhora();
  renderPanel(true);
  actualizarBarra(ahoraJuego());
  return true;
}

/** Cobra un minijuego (lo llama el controlador): la acción pasa por ejecutar(), así también va al servidor en línea. */
function cobrarMinijuego(juego, resultado) {
  ponerAlDia(ahoraJuego());
  if (sesionDev.activa()) reiniciarCupoMinijuegos(estado); // la partida de pruebas no tiene cupo diario de minijuegos
  const motivo = motivoNoMinijuego(local(), estado.intervalo);
  if (motivo) return { ok: false, ganado: 0, motivo };
  const antes = local().dinero;
  const ok = ejecutar({ tipo: 'cobrarMinijuego', juego, resultado });
  return { ok, ganado: ok ? local().dinero - antes : 0, motivo: ok ? null : 'Esta vez no ha podido cobrarse.' };
}

// ---------- Eventos ----------
$('pestanas').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-pestana]');
  if (b) alternarPestana(b.dataset.pestana);
});

$('contenido').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-accion]');
  if (!b || b.disabled) return;
  const { accion, id, objeto } = b.dataset;
  if (accion === 'comprarMejora' || accion === 'investigarPlato') ejecutar({ tipo: accion, id });
  else if (accion === 'aspecto') { // muestra del Aspecto del local (Tienda → Aspecto): paredes, suelo, toldo, rótulo, logo o uniformes
    const { campo, valor, icono, color } = b.dataset;
    if (campo === 'logo') ejecutar({ tipo: 'personalizar', campo, ...(icono !== undefined ? { icono } : {}), ...(color !== undefined ? { color } : {}) });
    else ejecutar({ tipo: 'personalizar', campo, valor });
  }
  else if (accion === 'elegirObjeto') empezarModo({ tipo: 'comprar', objeto, rot: 0 });
  else if (accion === 'colocarAlmacen') empezarModo({ tipo: 'colocar', objeto, rot: 0 });
  else if (accion === 'venderObjeto') ejecutar({ tipo: 'venderObjeto', objeto });
  else if (accion === 'filtroTienda') {
    filtroTienda = b.dataset.filtro;
    renderPanel(true); // el foco del chip se conserva en renderPanel
  } else if (accion === 'cancelarModo') terminarModo();
  else if (accion === 'traspasar') pedirTraspaso();
  else if (accion === 'prestigiar') pedirPrestigio();
  else if (accion === 'abrirArbol') arbol.abrir();
  else if (accion === 'reclamarDiaria') ejecutar({ tipo: 'reclamarDiaria', id });
  else if (accion === 'comprarDefensa') ejecutar({ tipo: 'comprarDefensa', id });
  else if (accion === 'reglaSabotajes') cambiarReglaSabotajes(b.dataset.valor === 'si');
  else if (accion === 'reglaRetos') cambiarReglaRetos(b.dataset.valor === 'si');
  else if (accion === 'salirCalle') expulsion.salir();
  else if (accion === 'cederAnfitrion') anfitrion?.abrir();
  else if (accion === 'arreglarSabotaje') ejecutar({ tipo: 'arreglarSabotaje', uid: Number(b.dataset.uid), modo: 'pagar' });
  else if (accion === 'albumEspeciales') especiales?.abrir();
  else if (accion === 'jugarArreglo') sabotajes.jugarArreglo(); // el minijuego de arreglo (gratis); la reseña falsa se desmiente también desde Opiniones
});

/** Interruptor del anfitrión (pestaña Calle). Apagar pide confirmación: quita los sabotajes que haya y tiene espera. */
function cambiarReglaSabotajes(activar) {
  if (!activar && !window.confirm(T.sabotaje.regla.confirmarApagar(duracionReal(ESPERA_REGLA)))) return;
  ejecutar({ tipo: 'configurarCalle', sabotajes: activar });
}

/** Interruptor de los retos de calle (js/sim/retos.js). Apagar pide confirmación: se pierde el reto a medias y tiene espera. */
function cambiarReglaRetos(activar) {
  if (!activar && !window.confirm(T.retos.regla.confirmarApagar(duracionReal(ESPERA_REGLA)))) return;
  ejecutar({ tipo: 'configurarRetos', activos: activar });
}

// Subir de categoría: se pide confirmación con un diálogo del juego, porque se empieza de cero.
function pedirTraspaso() {
  const l = local();
  const motivo = motivoNoSubir(l);
  if (motivo) { avisar(motivo); return; }
  const actual = datosNegocio(l).categorias[l.categoria ?? 0];
  const siguiente = datosNegocio(l).categorias[(l.categoria ?? 0) + 1];
  $('traspaso-texto').textContent = `Vas a traspasar «${l.nombre}» (${actual.nombre.toLowerCase()}) y a abrir una nueva categoría: ${siguiente.nombre.toLowerCase()} ${siguiente.icono}.`;
  $('traspaso-detalle').innerHTML = `
    <li><b>Empiezas de cero:</b> pierdes el dinero, los muebles y las mejoras de ahora.</li>
    <li>Conservas el nombre, tus récords en el historial y a tus vecinos de la calle.</li>
    <li><b>A cambio</b>, un local de ${siguiente.nombre.toLowerCase()} gana más dinero (×${String(siguiente.multiplicador / 100).replace('.', ',')}).</li>
    <li><b>Pero es más difícil:</b> todo cuesta más (×${String(siguiente.costes / 100).replace('.', ',')}) y la clientela es más exigente (+${siguiente.exigencia - 100} %): espera más calidad, ambiente y fama.</li>`;
  $('traspaso-confirmar').textContent = `Traspasar y abrir ${siguiente.nombre.toLowerCase()}`;
  $('traspaso-estilos').innerHTML = opcionesEstilo(l);
  $('traspaso').showModal();
}
$('traspaso').addEventListener('close', () => {
  if ($('traspaso').returnValue === 'confirmar') ejecutar({ tipo: 'subirCategoria', estilo: $('traspaso').querySelector('input[name="estilo"]:checked')?.value });
  $('traspaso').returnValue = '';
});

/** Opciones de estilo para el local nuevo del traspaso, con el de ahora marcado (el del prestigio está en la pantalla de paso). */
function opcionesEstilo(l) {
  return htmlEstilos(datosEstilos(l, idLinea(l)));
}

// Prestigio («Abrir un nuevo negocio»): la pantalla de «Próxima apertura» (js/ui/pasoALinea.js) dice qué se cierra, qué se abre, qué te
// llevas y qué dejas atrás, y cuántas estrellas ganas hoy y esperando; deja elegir el estilo del local nuevo y, si ya has terminado
// el comercio una vez, también la línea del negocio nuevo (solo entonces se manda `linea` en la acción). Al confirmar baja la persiana
// y se ejecuta `prestigiar`; si se cancela, no pasa nada.
let pasoAbierto = false;
function pedirPrestigio() {
  if (pasoAbierto) return;
  const l = local();
  const motivo = motivoNoPrestigiar(l);
  if (motivo) { avisar(motivo); sonido.efecto('error'); return; }
  pasoAbierto = true;
  try {
    abrirPasoALinea({
      origen: l,
      destino: destinoPrestigio(l), // con elección, sale marcada la otra línea
      elegir: true,
      estilo: true,
      alConfirmar: (elegido) => ejecutar(accionPrestigio(local(), elegido)), // con el local de ahora, no el de cuando se abrió
      alCerrar: () => { pasoAbierto = false; },
    });
  } catch (error) {
    pasoAbierto = false;
    throw error;
  }
}
$('prestigio-hud').addEventListener('click', () => arbol.abrir());
$('categoria-local').addEventListener('click', () => cambiarPestana('misiones'));
$('evento-calle').addEventListener('click', () => cambiarPestana('calle'));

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
  const nombre = window.prompt(textosDe(local()).renombrar, local().nombre);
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
    cambiarPestana('calle');
    $('contenido').querySelector('.fila-local.elegida')?.scrollIntoView({ block: 'nearest' });
  });
}
// Doble clic en un local: entrar en el tuyo o visitar el de un vecino.
$('calle3d').addEventListener('dblclick', (ev) => {
  if (vistaActual !== 'calle') return;
  const k = calle3d?.localEn(ev.clientX, ev.clientY);
  if (k !== null && k !== undefined) visitar(k);
});
$('contenido').addEventListener('click', (ev) => {
  const ver = ev.target.closest('button[data-visitar]');
  if (ver) { visitar(Number(ver.dataset.visitar)); return; }
  const broma = ev.target.closest('button[data-broma]');
  if (broma) { if (!broma.disabled) sabotajes?.abrir(Number(broma.dataset.broma)); return; }
  const vecino = ev.target.closest('button[data-vecino]');
  if (vecino) { vecinos?.abrir(Number(vecino.dataset.vecino)); return; }
  const quitar = ev.target.closest('button[data-quitar]');
  if (quitar) { if (!quitar.disabled) expulsion.quitar(Number(quitar.dataset.quitar)); return; }
  const fila = ev.target.closest('.fila-local');
  if (!fila) return;
  localElegido = Number(fila.dataset.local);
  if (vistaActual === 'calle') calle3d?.centrarEn(localElegido);
  renderPanel(true);
});

// ---------- Visitar el local de un vecino (solo mirar) ----------
function visitar(k) {
  if (!estado.locales[k]) return;
  if (k === estado.jugador) { cambiarVista('interior'); return; }
  visitando = k;
  modo = null;
  seleccion = null;
  raton = null;
  vistaActual = 'interior';
  if (esMovil()) ventanaAbierta = false; // en el móvil la ventana taparía el local
  actualizarEdicion();
  renderPanel(true);
}

function volverAMiLocal() {
  if (visitando === null) return;
  visitando = null;
  actualizarEdicion();
  renderPanel(true);
}

// ---------- Interior y editor del plano ----------
function cambiarVista(nueva) {
  visitando = null;
  vistaActual = nueva ?? (vistaActual === 'calle' ? 'interior' : 'calle');
  if (vistaActual === 'calle') { modo = null; seleccion = null; } else { $('calle').style.cursor = ''; }
  actualizarEdicion();
  renderPanel(true);
}

function empezarModo(nuevo) {
  if (visitando !== null) { avisar('Estás de visita: vuelve a tu local para colocar muebles.'); return; }
  modo = nuevo;
  seleccion = null;
  raton = null; // con el dedo, el fantasma sale al tocar una casilla; con el ratón, de donde esté el puntero
  if (esMovil()) ventanaAbierta = false; // en el móvil la ventana tapa el plano: se cierra para colocar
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

/** Aviso de cuello de botella del sitio donde quedaría el mueble que se está colocando o moviendo (avisoCuello.js); '' si no hay. */
function avisoDeColocacion() {
  if (!modo || !raton || visitando !== null) return '';
  const l = local();
  const uid = modo.tipo === 'mover' ? modo.uid : null;
  if (comprobarColocacion(l, modo.objeto, raton.zona, raton.x, raton.y, modo.rot, uid)) return '';
  const efecto = efectoDeColocar(l, { tipo: modo.objeto, zona: raton.zona, x: raton.x, y: raton.y, rot: modo.rot, uid });
  return textoAvisoCuello(efecto, T.limites);
}

/** Con el ratón: pone o quita el aviso sin repintar la barra, y solo cuando cambia la casilla o el giro. */
function actualizarAvisoColocacion() {
  const el = $('estado-edicion').querySelector('.aviso-cuello');
  if (!el) return;
  const clave = modo && raton ? `${raton.zona},${raton.x},${raton.y},${modo.rot}` : '';
  if (clave === el.dataset.clave) return;
  el.dataset.clave = clave;
  const texto = avisoDeColocacion();
  el.textContent = texto;
  el.hidden = !texto;
}

function girar() {
  if (modo) { modo.rot = modo.rot ? 0 : 1; actualizarEdicion(); return; }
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

/** Vender el mueble elegido (táctil): se guarda y se vende de ese almacén; pide un segundo toque para confirmar. */
function venderSeleccion() {
  const o = objetoSeleccionado();
  if (!o) return;
  if (ventaPendiente !== o.uid) {
    ventaPendiente = o.uid;
    actualizarEdicion();
    setTimeout(() => { if (ventaPendiente === o.uid) { ventaPendiente = null; actualizarEdicion(); } }, 4000);
    return;
  }
  ventaPendiente = null;
  const tipo = o.tipo;
  if (ejecutar({ tipo: 'guardarObjeto', uid: o.uid })) {
    seleccion = null;
    ejecutar({ tipo: 'venderObjeto', objeto: tipo });
    actualizarEdicion();
  }
}

function mejorarSeleccion() {
  const o = objetoSeleccionado();
  if (o && ejecutar({ tipo: 'mejorarObjeto', uid: o.uid })) actualizarEdicion();
}

/** Nota media y dos reseñas destacadas (la mejor y la peor recientes) del local que se visita. */
function resenasDeVisita(l) {
  const media = notaMedia(l?.opiniones);
  if (media === null) return `<span class="resenas-visita">${l?.bot ? '' : '💬 Aún sin reseñas'}</span>`;
  const rs = l.opiniones.resenas;
  let mejor = rs[0], peor = rs[0];
  for (const r of rs) { if (r.estrellas >= mejor.estrellas) mejor = r; if (r.estrellas <= peor.estrellas) peor = r; }
  const cita = (r) => `<q title="${escapar(autorResena(r))}">${estrellasTexto(r.estrellas)} ${escapar(textoResena(r, idLinea(l)))}</q>`;
  return `<span class="resenas-visita">💬 <b>${formatearEstrellas(media)} ★</b> (${formatearNumero(l.opiniones.total)})
    ${cita(mejor)}${peor !== mejor ? ` ${cita(peor)}` : ''}</span>`;
}

/** Línea del local que se visita, si no es un restaurante («🛒 Comercio»): así se sabe por qué no hay bromas ni buen vecino. */
function etiquetaVisita(l) {
  if (!l || idLinea(l) === 'restaurante') return '';
  const t = textosDe(l);
  return ` <small class="linea-visita" title="${escapar(t.visita.sinBromas)}">${t.visita.linea(t.icono, t.nombre)}</small>`;
}

function actualizarEdicion() {
  const en3d = vistaActual === 'interior' && Boolean(vista3d);
  const calleEn3d = vistaActual === 'calle' && Boolean(calle3d);
  $('calle').hidden = en3d || calleEn3d;
  $('interior3d').hidden = !en3d;
  $('calle3d').hidden = !calleEn3d;
  $('controles-3d').hidden = !(en3d || calleEn3d);
  for (const b of $('controles-3d').querySelectorAll('[data-solo="calle"]')) b.hidden = !calleEn3d; // 🎬 solo en la calle
  $('foto-local').hidden = !(en3d || calleEn3d); // la foto (📷) en cualquiera de las dos vistas 3D
  $('calidad').value = calidad;
  $('cambiar-vista').innerHTML = vistaActual === 'calle'
    ? '🚪 Entrar al local <kbd>E</kbd>' : '🏙️ Salir a la calle <kbd>E</kbd>';
  $('calle').classList.toggle('editando', Boolean(modo));
  $('interior3d').classList.toggle('editando', Boolean(modo));
  document.body.classList.toggle('editando-plano', vistaActual === 'interior' && visitando === null && (Boolean(modo) || seleccion !== null));
  const el = $('estado-edicion');
  el.classList.toggle('visitando', vistaActual === 'interior' && visitando !== null);
  if (vistaActual !== 'interior') { el.innerHTML = ''; return; }
  if (visitando !== null) {
    el.innerHTML = `<span>👀 Visitando: <b>${escapar(estado.locales[visitando]?.nombre ?? '')}</b>${etiquetaVisita(estado.locales[visitando])} · solo mirar</span>
      ${resenasDeVisita(estado.locales[visitando])}
      ${sabotajes?.puedeOfrecer(visitando) ? `<button class="boton principal" data-edicion="sabotear" ${sabotajesPermitidos(estado) ? '' : `disabled title="${T.sabotaje.botonApagado}"`}>${T.sabotaje.boton}</button>` : ''}
      ${vecinos?.puedeOfrecer(visitando) ? `<button class="boton secundario" data-edicion="vecinos">${textoBoton(estado, visitando)}</button>` : ''}
      <button class="boton secundario" data-edicion="volver">🏠 Volver a mi local <kbd>Esc</kbd></button>`;
    return;
  }
  const tactil = dispositivo.tactil();
  if (modo) {
    const nombre = OBJETOS[modo.objeto].nombre;
    const verbo = modo.tipo === 'mover' ? 'Moviendo' : 'Colocando';
    if (!tactil) {
      el.innerHTML = `<span>${verbo}: <b>${nombre}</b> · clic para dejarlo · <kbd>R</kbd> girar · <kbd>Esc</kbd> terminar</span><span class="aviso-cuello" role="status" hidden></span>`;
      actualizarAvisoColocacion();
      return;
    }
    // Con el dedo: se toca una casilla para ver dónde quedaría (el fantasma) y se confirma con el botón o tocándola otra vez.
    const motivo = raton ? comprobarColocacion(local(), modo.objeto, raton.zona, raton.x, raton.y, modo.rot, modo.uid ?? null) : 'Toca una casilla';
    const aviso = raton && !motivo ? avisoDeColocacion() : '';
    el.innerHTML = `<span>${verbo}: <b>${nombre}</b> · ${raton ? (motivo ?? 'toca la casilla otra vez o confirma') : 'toca una casilla del local'}</span>
      ${aviso ? `<span class="aviso-cuello" role="status">${escapar(aviso)}</span>` : ''}
      <button class="boton" data-edicion="confirmar" ${raton && !motivo ? '' : 'disabled'}>✔ ${modo.tipo === 'mover' ? 'Mover aquí' : 'Colocar aquí'}</button>
      <button class="boton secundario" data-edicion="girar">↻ Girar</button>
      <button class="boton secundario" data-edicion="cancelar">✕ Cancelar</button>`;
    return;
  }
  const o = objetoSeleccionado();
  if (o) {
    const venta = tactil ? valorVenta(o.tipo, local().poseidos[o.tipo], local(), nivelObjeto(o)) : 0;
    const vender = tactil
      ? ventaPendiente === o.uid
        ? '<button class="boton peligro" data-edicion="vender">¿Seguro? Vender</button>'
        : `<button class="boton secundario" data-edicion="vender">Vender · 🪙 ${formatearMonedas(venta)}</button>`
      : '';
    const bonoEstilo = textoBonoEstilo(o.tipo, local().estilo);
    el.innerHTML = `<b>${OBJETOS[o.tipo].nombre}</b>${bonoEstilo ? ` <small class="efecto-nivel">✨ ${bonoEstilo}</small>` : ''}
      <button class="boton secundario" data-edicion="mover">Mover <kbd>M</kbd></button>
      <button class="boton secundario" data-edicion="girar">Girar <kbd>R</kbd></button>
      <button class="boton secundario" data-edicion="guardar">Guardar <kbd>Supr</kbd></button>
      ${vender}
      ${edicionNivelMueble(local(), o)}
      ${tactil ? '<button class="boton secundario" data-edicion="cancelar" aria-label="Soltar el mueble">✕</button>' : ''}`;
    return;
  }
  el.innerHTML = tactil
    ? `<span>Toca un mueble para editarlo, o compra muebles en la <b>${nombrePestana('mobiliario', idLinea(local()))}</b>.</span>`
    : `<span>Haz clic en un objeto para editarlo, o compra muebles en la <b>${nombrePestana('mobiliario', idLinea(local()))}</b>.</span>`;
}

$('cambiar-vista').addEventListener('click', () => cambiarVista());
$('estado-edicion').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-edicion]');
  if (!b) return;
  if (b.dataset.edicion === 'mover') moverSeleccion();
  else if (b.dataset.edicion === 'girar') girar();
  else if (b.dataset.edicion === 'guardar') guardarSeleccion();
  else if (b.dataset.edicion === 'vender') venderSeleccion();
  else if (b.dataset.edicion === 'confirmar' && !b.disabled) { if (raton) colocarEn(raton); }
  else if (b.dataset.edicion === 'cancelar') cancelarEdicion();
  else if (b.dataset.edicion === 'mejorar' && !b.disabled) mejorarSeleccion();
  else if (b.dataset.edicion === 'volver') volverAMiLocal();
  else if (b.dataset.edicion === 'sabotear' && !b.disabled) sabotajes?.abrir(visitando);
  else if (b.dataset.edicion === 'vecinos') vecinos?.abrir(visitando);
});

/** Casilla bajo el ratón en la vista del interior que se esté usando. */
function casillaBajo(ev) {
  if (vistaActual !== 'interior' || visitando !== null) return null;
  return vista3d ? vista3d.casillaEn(local(), ev.clientX, ev.clientY) : interior.casillaEn(local(), ev.clientX, ev.clientY);
}

/** Coloca (o mueve) el mueble del modo actual en la casilla `c`. */
function colocarEn(c) {
  if (!modo) return;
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
  if (dispositivo.tactil()) { raton = null; actualizarEdicion(); } // el siguiente se vuelve a elegir con el dedo
}

/** Cancelar con el dedo (o con Esc): sale de colocar/mover, o suelta el mueble elegido. */
function cancelarEdicion() {
  if (modo) terminarModo();
  else if (seleccion !== null) { seleccion = null; ventaPendiente = null; actualizarEdicion(); }
}

function alHacerClic(ev) {
  if (vistaActual !== 'interior') return;
  if (vista3d && ev.currentTarget.id === 'interior3d' && vista3d.ignorarClic()) return; // fue un arrastre
  if (visitando !== null) return; // de visita: no se edita nada
  if (largoPulsado) { largoPulsado = false; return; } // el toque largo ya canceló lo que hubiera: ese clic no cuenta
  // La bolita de ayuda (minijuegos) se pulsa antes que cualquier otra cosa, salvo mientras se coloca un mueble.
  if (!modo && vista3d && ev.currentTarget.id === 'interior3d' && minijuegos.bolitaVisible() && vista3d.bolitaBajo(ev.clientX, ev.clientY)) {
    minijuegos.abrir();
    return;
  }
  const c = casillaBajo(ev);
  if (modo) {
    if (!c) return;
    if (dispositivo.tactil()) { // un toque elige el destino; el mismo sitio otra vez (o el botón ✔) lo confirma
      const mismo = raton && raton.zona === c.zona && raton.x === c.x && raton.y === c.y;
      raton = c;
      if (!mismo) { actualizarEdicion(); return; }
    }
    colocarEn(c);
    return;
  }
  // En 3D se elige el objeto por su forma (un mueble alto tapa casillas de detrás); si no, por la casilla.
  const uid = vista3d && ev.currentTarget.id === 'interior3d' ? vista3d.objetoBajo(ev.clientX, ev.clientY) : null;
  const o = uid !== null ? { uid } : c ? objetoEn(local(), c.zona, c.x, c.y) : null;
  seleccion = o ? o.uid : null;
  ventaPendiente = null;
  actualizarEdicion();
}

for (const lienzo of [$('calle'), $('interior3d')]) {
  lienzo.addEventListener('mousemove', (ev) => { if (!dispositivo.tactil()) { raton = casillaBajo(ev); if (modo) actualizarAvisoColocacion(); } });
  lienzo.addEventListener('mouseleave', () => { if (!dispositivo.tactil()) { raton = null; if (modo) actualizarAvisoColocacion(); } }); // con el dedo, el fantasma se queda al tocar un botón
  lienzo.addEventListener('contextmenu', (ev) => {
    if (modo) { ev.preventDefault(); terminarModo(); }
    else if (dispositivo.tactil() && vistaActual === 'interior') ev.preventDefault(); // el toque largo no abre el menú del navegador
  });
  // Un toque largo (sin mover el dedo) hace lo que el clic derecho en el escritorio: cancelar / soltar el mueble.
  let largo = null;
  const cortarLargo = () => { clearTimeout(largo?.temporizador); largo = null; };
  lienzo.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType !== 'touch' || vistaActual !== 'interior' || visitando !== null) return;
    if (largo) { cortarLargo(); return; } // un segundo dedo: es un pellizco
    largo = { x: ev.clientX, y: ev.clientY, id: ev.pointerId, temporizador: setTimeout(() => {
      largo = null;
      if (!modo && seleccion === null) return;
      largoPulsado = true;
      navigator.vibrate?.(25);
      cancelarEdicion();
    }, TOQUE_LARGO_MS) };
  });
  lienzo.addEventListener('pointermove', (ev) => { if (largo && largo.id === ev.pointerId && Math.hypot(ev.clientX - largo.x, ev.clientY - largo.y) > 10) cortarLargo(); });
  lienzo.addEventListener('pointerup', () => { cortarLargo(); if (largoPulsado) setTimeout(() => { largoPulsado = false; }, 500); }); // si no llega clic, no se queda armado
  lienzo.addEventListener('pointercancel', cortarLargo);
  lienzo.addEventListener('click', alHacerClic);
}

// Foto del local (js/ui/fotoLocal.js y panelFotoLocal.js): el botón 📷 de los controles de cámara y la tecla C, solo dentro del local en 3D.
const panelFoto = crearPanelFotoLocal({ avisar, sonido });
function hacerFotoDelLocal() {
  if (vistaActual === 'interior' && vista3d) panelFoto.abrir(vista3d, (visitando !== null ? estado.locales[visitando] : local())?.nombre || T.nombrePorDefecto);
}
$('controles-3d').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-camara]');
  if (!b) return;
  const orden = b.dataset.camara;
  const enInterior = vistaActual === 'interior';
  if (orden === 'foto') { if (enInterior) hacerFotoDelLocal(); else hacerFotoCalle(); b.blur(); return; }
  if (orden === 'acercar' || orden === 'alejar') {
    // Mismos pasos que el zoom del teclado: en el interior el factor >1 acerca; en la calle, la distancia <1 acerca.
    if (enInterior) vista3d?.acercar(orden === 'acercar' ? 1.25 : 0.8);
    else calle3d?.acercar(orden === 'acercar' ? 0.8 : 1.25);
    return;
  }
  if (orden === 'cine') { calle3d?.cinematica(); b.blur(); return; }
  const sentido = orden === 'izquierda' ? -1 : 1;
  if (enInterior) vista3d?.girar(sentido);
  else calle3d?.girar(sentido);
});

/** Foto de la calle (botón 📷, tecla V y modo desarrollador): el mismo diálogo que la del local (panelFotoLocal.js). */
async function hacerFotoCalle() {
  if (!calle3d || vistaActual !== 'calle') return false;
  panelFoto.abrir(calle3d, local()?.nombre || T.nombrePorDefecto);
  return true;
}
$('calidad').addEventListener('change', (ev) => {
  calidad = ev.target.value;
  try { almacen.setItem(CLAVE_CALIDAD, calidad); } catch { /* sin espacio: no pasa nada */ }
  vista3d?.fijarCalidad(calidad);
  calle3d?.fijarCalidad(calidad);
  ev.target.blur();
});
// ---------- Sonido ----------
// El audio solo puede empezar tras un gesto del usuario: el primer clic o tecla lo activa.
const activarSonido = () => {
  sonido.activar();
  document.removeEventListener('pointerdown', activarSonido, true);
  document.removeEventListener('keydown', activarSonido, true);
};
document.addEventListener('pointerdown', activarSonido, true);
document.addEventListener('keydown', activarSonido, true);
const SIN_CLIC = new Set(['comprarMejora', 'investigarPlato', 'venderObjeto', 'traspasar', 'comprarDefensa', 'arreglarSabotaje']); // ya tienen su propio sonido
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (b && b.id !== 'sonido-boton' && !SIN_CLIC.has(b.dataset.accion) && b.dataset.edicion !== 'mejorar') sonido.efecto('clic');
});
function pintarSonido(e = sonido.estado()) {
  const b = $('sonido-boton');
  b.textContent = e.silencio ? '🔇' : '🔊';
  b.title = e.silencio ? 'Activar el sonido (M)' : 'Silenciar el sonido (M)';
  b.setAttribute('aria-label', e.silencio ? 'Activar el sonido' : 'Silenciar el sonido');
  b.setAttribute('aria-pressed', String(e.silencio));
  $('vol-musica').value = Math.round(e.musica * 100);
  $('vol-efectos').value = Math.round(e.efectos * 100);
  $('vol-ambiente').value = Math.round(e.ambiente * 100);
}
sonido.alCambiar(pintarSonido);
pintarSonido();
$('sonido-boton').addEventListener('click', () => { sonido.alternar(); $('sonido-boton').blur(); });
$('vol-musica').addEventListener('input', (ev) => sonido.volumenMusica(ev.target.value / 100));
$('vol-ambiente').addEventListener('input', (ev) => sonido.volumenAmbiente(ev.target.value / 100));
$('vol-efectos').addEventListener('input', (ev) => sonido.volumenEfectos(ev.target.value / 100));
$('vol-efectos').addEventListener('change', () => sonido.efecto('cobro')); // para oír cómo suena
$('ver-creditos').addEventListener('click', () => $('creditos').showModal());
$('cerrar-ventana').addEventListener('click', cerrarVentana);
$('abrir-ajustes').addEventListener('click', () => { dev.actualizarAjustes(); avisos.actualizarAjustes(); $('ajustes').showModal(); });

// ---------- Pantalla completa ----------
function alternarPantallaCompleta() {
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  else document.documentElement.requestFullscreen?.().catch(() => avisar('Este navegador no deja poner la pantalla completa.'));
}
$('pantalla-completa').addEventListener('click', alternarPantallaCompleta);
$('ajustes-pantalla').addEventListener('click', alternarPantallaCompleta);
document.addEventListener('fullscreenchange', () => {
  $('pantalla-completa').textContent = document.fullscreenElement ? '🗗' : '⛶';
});

document.addEventListener('keydown', (ev) => {
  if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLSelectElement || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (document.querySelector('dialog[open]')) return; // con un diálogo abierto, las teclas son suyas
  const tecla = ev.key.toLowerCase();
  const idPestana = pestanaDeTecla(ev.key);
  if (idPestana) {
    ev.preventDefault(); // que el dígito no se escriba en el campo del chat que se enfoca al abrirlo
    if (idPestana !== 'chat' || enLinea) alternarPestana(idPestana);
  } else if (tecla === 'f') alternarPantallaCompleta();
  else if (tecla === 't') arbol.abrir();
  else if (tecla === 'b' && minijuegos.bolitaVisible()) minijuegos.abrir();
  else if (tecla === 'l') especiales?.abrir(); // el álbum de clientes especiales (la C es de la foto del local y del plano de cámara)
  else if (tecla === 'm' && !(vistaActual === 'interior' && seleccion !== null)) sonido.alternar(); // con un mueble elegido, M lo mueve
  else if (tecla === 'e') cambiarVista();
  else if (tecla === 'c' && vistaActual === 'interior' && vista3d) hacerFotoDelLocal();
  else if (tecla === 'r' && vistaActual === 'interior') girar();
  else if (tecla === 'm' && vistaActual === 'interior') moverSeleccion();
  else if ((tecla === 'z' || tecla === 'x') && vistaActual === 'interior' && vista3d) vista3d.girar(tecla === 'z' ? -1 : 1);
  else if ((tecla === 'z' || tecla === 'x') && vistaActual === 'calle' && calle3d) calle3d.girar(tecla === 'z' ? -1 : 1);
  else if (tecla === 'c' && vistaActual === 'calle' && calle3d) { if (!ev.repeat) calle3d.cinematica(); } // plano de cámara 🎬
  else if (tecla === 'v' && vistaActual === 'calle' && calle3d) { if (!ev.repeat) hacerFotoCalle(); } // foto de la calle 📷
  else if ((ev.key === 'ArrowLeft' || ev.key === 'ArrowRight' || tecla === 'a' || tecla === 'd') && vistaActual === 'calle' && calle3d) {
    ev.preventDefault();
    calle3d.desplazar(ev.key === 'ArrowLeft' || tecla === 'a' ? -1 : 1);
  }
  else if ((tecla === '+' || tecla === '-') && vistaActual === 'calle' && calle3d) calle3d.acercar(tecla === '+' ? 0.85 : 1.18);
  else if ((tecla === '+' || tecla === '-') && vistaActual === 'interior' && vista3d) vista3d.acercar(tecla === '+' ? 1.18 : 0.85);
  else if ((ev.key === 'Delete' || ev.key === 'Backspace') && vistaActual === 'interior') { ev.preventDefault(); guardarSeleccion(); }
  else if (ev.key === 'Escape') {
    if (visitando !== null && vistaActual === 'interior') volverAMiLocal();
    else if (modo) terminarModo();
    else if (seleccion !== null) { seleccion = null; actualizarEdicion(); }
    else cerrarVentana();
  }
});

function guardarAhora() {
  if (sesionDev.activa()) { sesionDev.guardar(estado); return; } // en el modo desarrollador solo se guarda la partida de pruebas
  if (enLinea) enLinea.guardar(estado);
  else guardar(almacen, estado, Date.now());
}
setInterval(guardarAhora, 10000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    guardarAhora();
    chat?.establecerAbierto(false); // lo que llegue ahora queda sin leer
    avisos?.alOcultar();
  } else {
    avisos?.alVolver();
    if (ponerAlDia(ahoraJuego())) renderPanel();
    if (enLinea) programarSync(300);
    if (chat) { renderPanel(); programarChat(300); }
  }
});

// ---------- Calles con amigos ----------
// Sin hacer nada también se sincroniza, para ver a los vecinos: a menudo con la pestaña a la vista y poco si
// está oculta. Además, quien cambia algo avisa por el canal de la calle (Supabase Realtime) y los demás
// sincronizan enseguida.
const SYNC_VISIBLE = 8000; // ms
const SYNC_OCULTA = 60000;
const SYNC_OCULTA_AVISO = 20000; // oculta, entre una sincronización y la que pide el aviso de un vecino
const syncCada = () => (document.hidden ? SYNC_OCULTA : SYNC_VISIBLE);
let temporizadorSync = 0;
function programarSync(ms = 1500) {
  if (!enLinea) return;
  clearTimeout(temporizadorSync);
  temporizadorSync = setTimeout(sincronizarAhora, ms);
}

/** Una vez por visita: el servidor responde con una versión del estado anterior a la de esta web. */
let avisadoServidorAntiguo = false;
function avisarServidorAntiguo() {
  if (avisadoServidorAntiguo || !enLinea?.info().servidorAntiguo) return;
  avisadoServidorAntiguo = true;
  registrar(T.servidorAntiguo);
}

/**
 * Ya no eres de la calle (te han quitado o te has ido): se olvida y se recarga en tu partida en solitario, con un aviso. La
 * partida en línea ya no guarda nada (js/red/enLinea.js), así que la copia de la calle no puede pisar la de solitario.
 */
let abandonando = false;
function abandonarCalle(motivo) {
  if (abandonando) return;
  abandonando = true;
  clearTimeout(temporizadorSync);
  clearTimeout(temporizadorChat);
  try {
    almacen.removeItem(CLAVE_MODO);
    sessionStorage.setItem(CLAVE_AVISO_SALIDA, avisoFuera(motivo, calleGuardada.nombre));
  } catch { /* sin espacio: se vuelve sin aviso */ }
  location.reload();
}

const expulsion = crearPanelExpulsion({
  $,
  leerEstado: () => estado,
  partida: () => (sesionDev.activa() ? null : enLinea),
  avisar,
  alQuitar: (nombre) => {
    const texto = T.expulsion.quitar.hecho(nombre);
    registrar(texto);
    avisar(texto, 4000);
    conexionCalle?.avisarCalle?.(calleGuardada.id); // que quien ya no está, y los demás, lo vean enseguida
    sincronizarAhora();
  },
  alSalir: async (motivo) => {
    // Al recargar se corta el canal: un momento para que salga el aviso a los vecinos.
    if (motivo === 'salida') await Promise.race([conexionCalle?.avisarCalle?.(calleGuardada.id), new Promise((res) => setTimeout(res, 600))]);
    abandonarCalle(motivo);
  },
});

async function sincronizarAhora() {
  clearTimeout(temporizadorSync);
  if (!enLinea) return;
  const r = await enLinea.sincronizar(() => actualizarIndicadorRed('Poniendo la calle al día…'));
  if (r.fuera) { abandonarCalle(r.fuera); return; } // sin reprogramar nada: ya no eres de esta calle
  if (r.estado) {
    const diaAntes = diaDeIntervalo(estado.intervalo - 1);
    estado = r.estado;
    ponerAlDia(ahoraJuego());
    if (ausenciaAntes) { // primera vez que llega la calle tras una ausencia: quién te ha adelantado
      const cambios = cambiosClasificacion(ausenciaAntes, estado);
      ausenciaAntes = null;
      if ($('ausencia').open) anadirDestacados(cambios);
      for (const t of cambios) registrar(t);
    }
    comprobarCambioDeDia(diaAntes);
    contarNovedades();
    avisos?.revisar(estado);
    guardarAhora();
    renderPanel();
  }
  for (const x of r.rechazadas ?? []) {
    if (x.accion?.tipo === ACCION_ESTRENAR) continue; // la manda sola la web: un servidor sin actualizar no la conoce y no viene nadie
    registrar(`⚠️ El servidor no aceptó un cambio: ${x.motivo}`);
    avisar(`El servidor no aceptó un cambio: ${x.motivo}`);
  }
  if (!r.ok && r.estadoHttp === 401) avisar('Entra otra vez con tu cuenta (pestaña Amigos).');
  if (r.ok && r.aceptadas > 0) conexionCalle?.avisarCalle?.(calleGuardada.id); // que los vecinos lo vean ya
  avisarServidorAntiguo();
  actualizarIndicadorRed();
  if (pestana === 'amigos') renderPanel();
  programarSync(syncCada());
}

// Chat de calle: pregunta por mensajes nuevos cada poco (más a menudo con el chat abierto) y enseguida cuando un
// vecino avisa por el canal de la calle (Supabase Realtime, broadcast). Es independiente de la sincronización de la partida.
const CHAT_ABIERTO = 3000, CHAT_CERRADO = 12000, CHAT_OCULTO = 60000; // ms
const chatCada = () => (document.hidden ? CHAT_OCULTO : ventanaAbierta && pestana === 'chat' ? CHAT_ABIERTO : CHAT_CERRADO);
let temporizadorChat = 0;
function programarChat(ms = chatCada()) {
  if (!chat) return;
  clearTimeout(temporizadorChat);
  temporizadorChat = setTimeout(async () => {
    await chat.actualizar();
    programarChat();
  }, ms);
}
if (enLinea) {
  chat = crearChat({
    calle: calleGuardada.id,
    llamar: (p) => conexionCalle.llamar(p),
    almacen,
    alCambiar: () => { if (ventanaAbierta && pestana === 'chat') panelChat.actualizar(); renderPanel(); },
    alLlegar: (nuevos) => { sonido.efecto('mensaje'); avisos?.mensajes(nuevos.length); }, // pitido suave de un mensaje de otro con el chat cerrado (si no estás en silencio)
  });
}
/** Un vecino avisa de que hay mensajes nuevos: se pregunta enseguida (con un poco de azar). */
function alMensajeDeVecino() {
  if (!chat || (document.hidden && !avisos?.activo())) return;
  programarChat(100 + Math.floor(Math.random() * 400));
}

/** Un vecino avisa de que ha cambiado algo: sincronizar pronto (con un poco de azar, para no ir todos a la vez). */
let avisosRecibidos = 0;
function alAvisoDeVecino() {
  avisosRecibidos += 1;
  if (!enLinea || (document.hidden && !avisos?.activo())) return; // oculta: ya se sincronizará al volver
  // Oculta y con los avisos activados también se mira, pero sin prisa: cada sincronización trae la calle entera.
  const espera = document.hidden ? Math.max(0, (enLinea.info().ultimaSync ?? 0) + SYNC_OCULTA_AVISO - Date.now()) : 0;
  programarSync(500 + espera + Math.floor(Math.random() * 1000));
}

function actualizarIndicadorRed(texto = null) {
  const el = $('en-linea');
  el.hidden = !enLinea;
  if (!enLinea) return;
  const i = enLinea.info();
  el.classList.toggle('sin-red', Boolean(i.ultimoError));
  el.textContent = texto ?? `👥 ${calleGuardada.nombre}${i.ultimoError ? ' · sin conexión' : i.pendientes ? ' · enviando…' : ''}`;
  el.title = `Calle con amigos · código ${calleGuardada.codigo}${i.ultimoError ? ` · ${i.ultimoError}` : ''}`;
}

const amigos = { cargando: true, sesion: null, calles: null, mensaje: '', error: '', ocupado: false };
function infoAmigos() {
  return {
    ...amigos,
    prueba: modoPrueba,
    actual: enLinea ? calleGuardada : null,
    estadoRed: enLinea ? enLinea.info() : null,
    salirCalle: enLinea && !esAnfitrion(estado, estado.jugador) ? { sinExpulsar: motivoSinExpulsar(enLinea.info()) } : null,
    nombreLocal: local().nombre,
    invitacion: leerInvitacion(),
  };
}

async function refrescarAmigos() {
  const conexion = await obtenerConexion();
  if (!conexion) return;
  try {
    amigos.sesion = await conexion.sesion();
    amigos.cargando = false;
    if (pestana === 'amigos') renderPanel(true);
    if (amigos.sesion) {
      const r = await conexion.llamar({ op: 'calles' });
      amigos.calles = r.ok ? r.calles : [];
      if (!r.ok) amigos.error = r.error;
      // Invitado a una calle en la que ya juegas: no hace falta unirse otra vez.
      const invitacion = leerInvitacion();
      const yaEsta = invitacion && amigos.calles.find((c) => c.codigo === invitacion);
      if (yaEsta) {
        olvidarInvitacion();
        amigos.mensaje = enLinea && calleGuardada.id === yaEsta.id
          ? `Ya juegas en «${yaEsta.nombre}».` : `Ya estás en «${yaEsta.nombre}»: pulsa «Jugar aquí» para entrar.`;
      }
    }
  } catch (e) {
    amigos.cargando = false;
    amigos.error = `No se pudo conectar: ${e?.message ?? e}`;
  }
  if (pestana === 'amigos') {
    renderPanel(true);
    if (amigos.sesion && leerInvitacion()) $('contenido').querySelector('form[data-amigos="unirse"]')?.scrollIntoView({ block: 'nearest' });
  }
}

/** Enlace para invitar a la calle: esta misma página con ?unirse=CODIGO (conserva ?red-prueba en las pruebas). */
function enlaceInvitacion(codigo) {
  return `${location.origin}${location.pathname}?${[...parametrosSinUnirse(), `unirse=${encodeURIComponent(codigo)}`].join('&')}`;
}

/** Cambia de partida (solitario o una calle) y recarga la página: así todo arranca limpio. */
function jugarEn(calle) {
  if (sesionDev.activa()) { avisar(T.desarrollador.avisoSinAmigos); return; }
  guardarAhora();
  try {
    if (calle) almacen.setItem(CLAVE_MODO, JSON.stringify(calle));
    else almacen.removeItem(CLAVE_MODO);
  } catch { /* sin espacio */ }
  location.reload();
}

async function operacionAmigos(fn) {
  amigos.ocupado = true;
  amigos.mensaje = '';
  amigos.error = '';
  renderPanel(true);
  try {
    await fn(await obtenerConexion());
  } catch (e) {
    amigos.error = `Algo ha fallado: ${e?.message ?? e}`;
  }
  amigos.ocupado = false;
  renderPanel(true);
}

/** Entra en la calle que acaba de crear o a la que se acaba de unir (guarda su estado para no esperar). */
function entrarEnCalleNueva(r) {
  const calle = { id: r.calle.id, nombre: r.calle.nombre, codigo: r.calle.codigo, indice: r.calle.indice };
  crearPartidaEnLinea({ calle, llamar: async () => ({ ok: false }), almacen }).guardar(r.estado);
  jugarEn(calle);
}

$('contenido').addEventListener('submit', (ev) => {
  const f = ev.target.closest('form[data-amigos]');
  if (!f) return;
  ev.preventDefault();
  const datos = Object.fromEntries(new FormData(f));
  const tipo = f.dataset.amigos;
  operacionAmigos(async (conexion) => {
    if (tipo === 'enlace') {
      const r = await conexion.entrarConEnlace(String(datos.email).trim());
      if (!r.ok) { amigos.error = r.error; return; }
      amigos.mensaje = r.mensaje ?? '';
      if (r.entrado) await refrescarAmigos();
    } else if (tipo === 'crear' || tipo === 'unirse') {
      const peticion = tipo === 'crear'
        ? peticionCrearCalle(datos) // incluye la casilla «Permitir sabotajes»
        : { op: 'unirse', codigo: datos.codigo, nombreLocal: datos.nombreLocal };
      const r = await conexion.llamar(peticion);
      if (!r.ok) { amigos.error = r.error; return; }
      if (tipo === 'unirse') olvidarInvitacion();
      entrarEnCalleNueva(r);
    }
  });
});

$('contenido').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-amigos]');
  if (!b || b.disabled) return;
  const tipo = b.dataset.amigos;
  if (tipo === 'jugar') {
    const c = amigos.calles?.find((x) => x.id === b.dataset.calle);
    if (c) jugarEn(c);
  } else if (tipo === 'solo') jugarEn(null);
  else if (tipo === 'sincronizar') sincronizarAhora();
  else if (tipo === 'copiar') {
    navigator.clipboard?.writeText(calleGuardada.codigo).then(() => avisar('Código copiado.'), () => avisar(`Código: ${calleGuardada.codigo}`));
  } else if (tipo === 'copiar-enlace') {
    const enlace = enlaceInvitacion(calleGuardada.codigo);
    const copiado = navigator.clipboard?.writeText(enlace) ?? Promise.reject(new Error('sin portapapeles'));
    copiado.then(() => avisar('Enlace de invitación copiado: mándaselo a tus amigos.', 3000), () => avisar(`Enlace: ${enlace}`, 8000));
  } else if (tipo === 'google') {
    operacionAmigos(async (conexion) => {
      const r = await conexion.entrarConGoogle();
      if (!r.ok) amigos.error = r.error;
      else if (r.entrado) await refrescarAmigos();
    });
  } else if (tipo === 'salir') {
    operacionAmigos(async (conexion) => {
      // Antes de salir, porque hace falta la sesión; si el servidor no contesta, se sale igual.
      await Promise.race([avisos.alSalirDeCuenta().catch(() => {}), new Promise((res) => setTimeout(res, 4000))]);
      await conexion.salir();
      amigos.sesion = null;
      amigos.calles = null;
      if (enLinea) jugarEn(null);
    });
  }
});
window.addEventListener('pagehide', guardarAhora);

// Acceso de solo lectura para depurar desde la consola.
Object.defineProperty(window, 'laCalle', {
  value: Object.freeze({
    estado: () => structuredClone(estado),
    /** Estado de la partida en línea (null en solitario). */
    enLinea: () => (enLinea ? { ...enLinea.info(), avisosRecibidos } : null),
    sincronizar: () => (enLinea ? sincronizarAhora() : Promise.resolve()),
    /** Chat de calle (null en solitario): mensajes y estado, y forzar una consulta (para las pruebas automáticas). */
    chat: () => (chat ? { ...chat.estado(), mensajes: structuredClone(chat.mensajes()) } : null),
    actualizarChat: () => (chat ? chat.actualizar() : Promise.resolve()),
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
    sonido: () => sonido.estado(),
    /** Minijuegos de ayuda (para probar a mano): info(), forzar(id) saca una bolita ya, abrir() la pulsa. */
    minijuegos: { info: () => minijuegos.info(), forzar: (id) => minijuegos.forzar(id), abrir: () => minijuegos.abrir(),
      /** Arreglos de sabotaje (S3 y S4): forzar('limpieza'), forzar('espantar:palomas') o forzar('apagon') abren ya una prueba (sin sabotaje); probarArreglo('cables', { variante: 'ruido' }) elige variante. */
      probarArreglo: (id, extra) => minijuegos.probarArreglo(id, extra),
      pantallaDeBolita: () => vista3d?.pantallaDeBolita() ?? null },
    /** Nieve de Navidad (solo para probar): nieve.info(), nieve.forzar(true | false | null). Con `?nieve` en la URL se fuerza fuera de temporada. */
    nieve: { info: () => calle3d?.nieve.info() ?? null, forzar: (v) => calle3d?.nieve.forzar(v) },
    /**
     * Sabotajes sin interfaz (fase S1, docs/sabotaje.md): solo con `npm run dev` y ?red-prueba. Pasan por ejecutar(), con las
     * mismas reglas que el resto de acciones: sabotaje.permitir(), .lanzar(índice del local, 'mancha'), .arreglar('pagar')…
     */
    ...(modoPrueba ? { sabotaje: Object.freeze({
      permitir: (si = true) => ejecutar({ tipo: 'configurarCalle', sabotajes: si }),
      motivo: (objetivo, id) => motivoNoSabotear(estado, estado.jugador, objetivo, id, estado.intervalo),
      lanzar: (objetivo, id) => ejecutar({ tipo: 'sabotear', objetivo, sabotaje: id }),
      arreglar: (modoArreglo = 'pagar', resultado = 'bien') => ejecutar({
        tipo: 'arreglarSabotaje', uid: sabotajeActivo(local())?.uid ?? 0, modo: modoArreglo, ...(modoArreglo === 'minijuego' ? { resultado } : {}),
      }),
      defensa: (id) => ejecutar({ tipo: 'comprarDefensa', id }),
      ayudar: (objetivo, resultado = 'bien') => ejecutar({ tipo: 'echarMano', objetivo, uid: sabotajeActivo(estado.locales[objetivo])?.uid ?? 0, resultado }),
      recomendar: (objetivo) => ejecutar({ tipo: 'recomendar', objetivo }),
      alianza: (paso, objetivo) => ejecutar({ tipo: 'alianza', paso, objetivo }),
      ceder: (objetivo) => ejecutar({ tipo: 'cederAnfitrion', objetivo }), // el anfitrión de la calle
    }) } : {}),
    dispositivo: () => ({ ...dispositivo.actual(), controlesElegidos: dispositivo.controles() }),
    instalacion: () => ({ hayEvento: instalacion.hayEvento() }),
    vista: () => (vistaActual === 'interior'
      ? { vista: vistaActual, en3d: Boolean(vista3d), visitando, ...(vista3d?.info() ?? {}) }
      : { vista: vistaActual, en3d: Boolean(calle3d), ...(calle3d?.info() ?? {}) }),
  }),
});

// ---------- Bucle ----------
function fotograma() {
  const ahora = ahoraJuego();
  if (ponerAlDia(ahora)) renderPanel();
  actualizarBarra(ahora);
  minijuegos.actualizar(); // bolitas de ayuda: aparecen, caducan y muestran su aviso
  sabotajes?.actualizar(ahora); // sabotajes: avisos nuevos, aviso fijo del HUD y cuenta atrás
  vecinos?.actualizar(); // buen vecino: avisos nuevos (una propuesta, una ayuda…) y su diálogo
  anfitrion?.actualizar(); // diálogo de ceder el anfitrión
  especiales?.actualizar(); // clientes especiales: quién llega, quién se va, la ficha y el álbum
  const l = local();
  const stats = estadisticasLocal(l);
  const minuto = minutoActual(ahora);
  const horaCalle = (ahora - EPOCA_MS) / MS_POR_INTERVALO; // en intervalos, con decimales
  const ocupacion = stats.capacidad > 0 ? Math.min(1, ultimoResumen.clientes / stats.capacidad) : 0;
  if (seleccion !== null && !objetoSeleccionado()) { seleccion = null; actualizarEdicion(); }
  sonido.ambiente(visitando !== null && vistaActual === 'interior' ? 0.3 : ocupacion);
  if (vistaActual === 'interior') {
    // De visita se dibuja el local del vecino, sin nada de edición.
    const visto = visitando !== null ? estado.locales[visitando] ?? l : l;
    const sv = visto === l ? stats : estadisticasLocal(visto);
    const ocupacionVista = visto === l ? ocupacion
      : sv.capacidad > 0 ? Math.min(1, (clientesUltimos[visitando] ?? 0) / sv.capacidad) : 0;
    const editable = visto === l;
    const motivo = editable && modo && raton
      ? comprobarColocacion(l, modo.objeto, raton.zona, raton.x, raton.y, modo.rot, modo.uid ?? null)
      : null;
    (vista3d ?? interior).dibujar(performance.now(), {
      local: visto,
      analisis: sv.analisis,
      ocupacion: ocupacionVista,
      ...escenaDe(visto, sv), // por línea: cocineros, camareros y manteles; o cajeros, reponedores y baldas (js/ui/escena.js)
      modo: editable ? modo : null,
      raton: editable ? raton : null,
      motivo,
      seleccion: editable ? seleccion : null,
      oscuridad: minuto < 7 * 60 || minuto > 21 * 60 ? 1 : 0,
      textoCobro: editable && ultimoResumen.porCliente > 0 ? (n) => `+${formatearMonedas(Math.round(ultimoResumen.porCliente * n))}` : null,
      resenaAlSalir: editable ? sacarResena : null,
      datosResena: editable ? () => (ultimaResenaSacada ? { estrellas: ultimaResenaSacada.estrellas, causa: ultimaResenaSacada.causa } : null) : null, // la de arriba, en datos
      // Lo real de un cobro para las reacciones y las propinas de la vista 3D (js/ui/interior3d/graficosLocal.js): céntimos por cliente,
      // el multiplicador de propina del local y la valoración media del último tramo.
      cobro: editable && ultimoResumen.porCliente > 0 ? { porCliente: ultimoResumen.porCliente, factor: stats.propina ?? 1, valoracion: ultimoResumen.valoracion ?? null } : null,
      bolita: editable ? minijuegos.bolitaVisible() : null, // minijuegos de ayuda: la burbuja sobre quien pide ayuda
      visual: visualDeLocal(estado, visto, estado.intervalo), // sabotaje y defensas del local que se ve (capa 3D aparte, fuera de la firma)
      especiales: especialesDentro(estado, estado.locales.indexOf(visto), horaCalle), // clientes especiales que están dentro
      estrellasAlSalir: (id) => estrellasAlSalir(estado, estado.locales.indexOf(visto), id),
    });
  } else {
    vistaCalle().dibujar(performance.now(), {
      minuto,
      jugador: estado.jugador,
      elegido: localElegido,
      encima: localEncima,
      afluencia: curvaEnMinuto(Math.floor(minuto)) * Math.min(1, estado.barrio.fama / 3),
      retos: visualRetos(estado), // reto de calle: guirnaldas del premio y estatua del «Alma de la calle»
      evento: estado.barrio.evento?.id ?? null, // evento de calle: lluvia, banderines, calor… (vistaCalle3d)
      especiales: especialesEnLaCalle(estado, horaCalle), // clientes especiales que van o vienen por la acera
      locales: estado.locales.map((x, k) => {
        const s = k === estado.jugador ? stats : estadisticasLocal(x);
        const c = k === estado.jugador ? ultimoResumen.clientes : (clientesUltimos[k] ?? 0);
        return {
          nombre: x.nombre,
          niveles: x.niveles,
          estilo: x.estilo,
          apariencia: aparienciaVisible(x), // paredes, toldo, rótulo, logo… (los vecinos automáticos, con variedad derivada de su nombre)
          categoria: x.categoria ?? 0,
          placaOro: placaOroDe(x), // «Placa de oro» del árbol de prestigio
          ...escenaCalleDe(x, s), // línea, mesas y mesas de terraza (o, en un comercio, cuánto género hay)
          ocupacion: s.capacidad > 0 ? Math.min(1, c / s.capacidad) : 0,
          esJugador: k === estado.jugador,
          visual: visualDeLocal(estado, x, estado.intervalo), // sabotaje activo y defensas que se ven en la fachada (capa 3D aparte)
        };
      }),
    });
  }
  requestAnimationFrame(fotograma);
}

// Tutorial del primer arranque: una partida avanzada que se abre por primera vez con él no lo ve (ya sabe jugar).
const tutorial = crearTutorial({ almacen, leerEstado: () => estado, tactil: dispositivo.tactil, avisar: (texto) => { registrar(texto); avisar(texto, 3200); } });

// ---------- Minijuegos de ayuda (js/ui/minijuegos): bolitas que piden una mano y pagan unas monedas ----------
// No salen de visita, ni con el tutorial en marcha ni con otro diálogo abierto.
const tutorialAbierto = () => {
  const p = tutorial.progreso();
  return !p.completado && !p.saltado && !p.oculto;
};
const minijuegos = crearControlador({
  almacen,
  dialogo: $('minijuego'),
  boton: $('aviso-ayuda'),
  leerEstado: () => estado,
  bloqueado: () => visitando !== null || (!sesionDev.activa() && tutorialAbierto()) || Boolean(document.querySelector('dialog[open]')),
  cobrar: cobrarMinijuego,
  tactil: () => dispositivo.tactil(),
  sonido,
  alExito: (resultado) => { if (resultado === 'perfecto') vista3d?.celebrar(); },
});
$('aviso-ayuda').addEventListener('click', () => minijuegos.abrir());
// ---------- Sabotajes entre jugadores (js/ui/panelSabotajes.js; docs/sabotaje.md, fase S2) ----------
const contextoVecindario = {
  $,
  almacen,
  leerEstado: () => estado,
  ejecutar,
  ultimoError: () => ultimoErrorAccion,
  red: () => {
    const info = enLinea?.info();
    return { enLinea: Boolean(enLinea) && !sesionDev.activa(), servidorAntiguo: servidorSinSabotajes(info), sinVecinos: ['echarMano', 'recomendar', 'alianza'].some((tipo) => noConoce(info, tipo)),
      sinCeder: noConoce(info, 'cederAnfitrion'), sinEspeciales: noConoce(info, ACCION_ESTRENAR), retosConfirmados: Boolean(info?.retosConfirmados), sinRed: Boolean(info?.ultimoError) };
  },
  clave: () => (sesionDev.activa() ? 'desarrollo' : enLinea ? calleGuardada.id : 'solo'),
  avisar,
  registrar,
  sonido,
  ahora: ahoraJuego,
  minijuegos,
};
sabotajes = crearPanelSabotajes(contextoVecindario);
vecinos = crearPanelVecinos(contextoVecindario); // buen vecino (js/ui/panelVecinos.js; docs/sabotaje.md, sección 15)
anfitrion = crearPanelAnfitrion(contextoVecindario); // ceder el anfitrión (docs/sabotaje.md, sección 17)
// Árbol de habilidades del prestigio (docs/arbol-prestigio.md): con 🌟, la tecla T o desde Misiones.
arbol = crearArbol({
  dialogo: $('arbol'), leerLocal: local, ejecutar, ultimoError: () => ultimoErrorAccion, sinServidor: servidorSinArbol,
  reducir: () => window.matchMedia('(prefers-reduced-motion: reduce)').matches, tactil: () => dispositivo.tactil(),
});
especiales = crearPanelEspeciales({ ...contextoVecindario, visitando: () => visitando !== null, celebrar: () => vista3d?.celebrar() }); // docs/clientes-especiales.md
// Nieve de Navidad (solo en temporada, 1 dic – 6 ene): ajuste «la-calle:nieve» con efecto inmediato en la calle en 3D.
if (enTemporadaNavidena()) {
  $('nieve-campo').hidden = false;
  $('nieve-ajuste').value = leerNieve(almacen) ? 'si' : 'no';
  $('nieve-ajuste').addEventListener('change', (ev) => {
    guardarNieve(almacen, ev.target.value === 'si');
    calle3d?.nieve.fijarActivo(ev.target.value === 'si');
    ev.target.blur();
  });
}

// ---------- Modo desarrollador: entrar y salir de la partida de pruebas ----------
/** Vuelve a mirar el estado desde cero (tras cambiar de partida): lo ya cumplido o anunciado no es noticia. */
function reiniciarSeguimiento() {
  ultimaNovedad = estado.registro.reduce((m, r) => Math.max(m, r.intervalo), -1);
  ultimaResena = ultimaDe(local());
  avisoResena = false;
  colaResenas = [];
  categoriaVigilada = null;
  misionesAvisadas.clear();
  avisadoTodas = false;
  diariasAvisadas.clear();
  diariasVigiladas = false;
  claveEvento = null;
  diaAnunciado = null;
  localElegido = null;
  localEncima = null;
  visitando = null;
  modo = null;
  seleccion = null;
  raton = null;
  ventaPendiente = null;
  ultimoResumen = { clientes: 0, ingresos: 0 };
  clientesUltimos = [];
  ausenciaAntes = null;
  sabotajes?.reiniciar(); // otra partida: se vuelve a mirar qué sabotajes estaban ya anunciados
  vecinos?.reiniciar();
  anfitrion?.reiniciar();
  especiales?.reiniciar();
  revisarMisiones(false);
  revisarDiarias();
  anunciarEvento(false);
  actualizarEdicion();
  renderPanel(true);
  actualizarBarra(ahoraJuego());
}

/** Entra en la partida de pruebas: la real queda guardada tal cual y en memoria hasta salir. */
function entrarPruebas() {
  guardarAhora(); // última copia de la partida real; a partir de aquí solo se guarda la de pruebas
  estado = sesionDev.entrar(estado);
  if (pestana === 'amigos' || pestana === 'chat') pestana = 'mobiliario';
  $('registro').replaceChildren();
  reiniciarSeguimiento();
  registrar(T.desarrollador.avisoEntrar);
}

/** Sale: guarda la de pruebas y vuelve a la real, que sigue su curso como si hubieras estado fuera. */
function salirPruebas() {
  estado = sesionDev.salir(estado);
  $('registro').replaceChildren();
  reiniciarSeguimiento();
  ponerAlDia(ahoraJuego());
  registrar(T.desarrollador.avisoSalir);
  guardarAhora();
}

/** Pone en juego un estado nuevo de la partida de pruebas (lo que ha hecho una herramienta del panel). */
function aplicarPruebas(nuevo, { reiniciar = false, avanzado = false } = {}) {
  if (!sesionDev.activa()) return;
  const diaAntes = diaDeIntervalo(estado.intervalo - 1);
  estado = nuevo;
  if (avanzado) reloj.fijarIntervalo(estado.intervalo); // el tiempo que se ha saltado ya está simulado
  modo = null;
  seleccion = null;
  if (reiniciar) {
    $('registro').replaceChildren();
    reiniciarSeguimiento();
  } else {
    contarNovedades();
    comprobarCambioDeDia(diaAntes);
    revisarMisiones();
    revisarDiarias();
    revisarResenas(false);
    actualizarEdicion();
    renderPanel(true);
    actualizarBarra(ahoraJuego());
  }
  guardarAhora();
}

const dev = crearDesarrollador({
  $, sesion: sesionDev, gestor: gestorClave, reloj, minijuegos,
  ganchos: {
    enLinea: () => Boolean(enLinea), leerEstado: () => estado, entrar: entrarPruebas, salir: salirPruebas, aplicar: aplicarPruebas, avisar,
    probarSabotear: (opciones) => sabotajes.abrirPrueba(opciones), // diálogo de sabotear con un vecino ficticio (solo de prueba)
    probarVecinos: (opciones) => vecinos.abrirPrueba(opciones), // y el de buen vecino
    vistaTienda: ({ llenado, ambiente }) => { // vista 3D del comercio: baldas llenas o vacías y ambiente de cada categoría (solo se ve)
      if (llenado !== undefined) vista3d?.forzarLlenado(llenado);
      if (ambiente !== undefined) vista3d?.forzarAmbiente(ambiente);
    },
    probarPaso: ({ linea }) => abrirPasoALinea({ origen: local(), destino: { linea, categoria: 0 }, prueba: true }), // «Próxima apertura»: solo se ve, no cambia la partida
    probarAnfitrion: () => anfitrion.abrirPrueba(), // y el de ceder el anfitrión
    // Gráficos de la calle en 3D (solo se ven allí): { temporada } | { clima } | { nieve } | { humedad } | { cine } | { foto }. Devuelve false si no hay calle en 3D.
    vistaCalle: (op) => {
      if (!calle3d) return false;
      if (op.temporada !== undefined) calle3d.forzarTemporada(op.temporada);
      if (op.clima !== undefined) calle3d.forzarClima(op.clima);
      if (op.nieve !== undefined) calle3d.acumularNieve(op.nieve);
      if (op.humedad !== undefined) calle3d.mojarSuelo(op.humedad);
      if (op.cine || op.foto) {
        if (vistaActual !== 'calle') cambiarVista('calle'); // desde el interior, a la calle
        if (op.cine) setTimeout(() => calle3d.cinematica(), 200);
        if (op.foto) setTimeout(hacerFotoCalle, 300);
      }
      return true;
    },
  },
});
// Ajustes de la calle en 3D: decoración de temporada, vida en la calle y plano de presentación (claves la-calle:temporada, :vida-calle y :presentacion).
for (const [id, leer, guardar, aplicar] of [
  ['decoracion-ajuste', leerDecoracion, guardarDecoracion, (si) => calle3d?.fijarDecoracion(si)],
  ['vida-ajuste', leerVida, guardarVida, (si) => calle3d?.fijarVida(si)],
  ['presentacion-ajuste', leerPresentacion, guardarPresentacion, (si) => calle3d?.fijarPresentacion(si)],
]) {
  $(id).value = leer(almacen) ? 'si' : 'no';
  $(id).addEventListener('change', (ev) => {
    guardar(almacen, ev.target.value === 'si');
    aplicar(ev.target.value === 'si');
    ev.target.blur();
  });
}

// Mejoras gráficas del local (0.40.5): efectos (reacciones, propinas, cocina viva, celebración) y el plano de cámara de la celebración.
$('efectos-local-ajuste').value = leerAjuste(almacen, CLAVE_EFECTOS) ? 'si' : 'no';
$('zoom-celebracion-ajuste').value = leerAjuste(almacen, CLAVE_ZOOM_CELEBRACION) ? 'si' : 'no';
$('efectos-local-ajuste').addEventListener('change', (ev) => {
  guardarAjuste(almacen, CLAVE_EFECTOS, ev.target.value === 'si');
  vista3d?.fijarEfectos({ activado: ev.target.value === 'si' });
  ev.target.blur();
});
$('zoom-celebracion-ajuste').addEventListener('change', (ev) => {
  guardarAjuste(almacen, CLAVE_ZOOM_CELEBRACION, ev.target.value === 'si');
  vista3d?.fijarEfectos({ zoom: ev.target.value === 'si' });
  ev.target.blur();
});
$('minijuegos-ajuste').value = minijuegos.activado() ? 'si' : 'no';
$('minijuegos-ajuste').addEventListener('change', (ev) => {
  minijuegos.fijarActivado(ev.target.value === 'si');
  ev.target.blur();
});

// ---------- Dispositivo y controles (táctil / ratón y teclado) ----------
function pintarControles() {
  const d = dispositivo.actual();
  $('controles').value = dispositivo.controles();
  const tipo = { movil: 'móvil', tableta: 'tableta', escritorio: 'ordenador' }[d.tipo];
  const nombre = (t) => (t ? 'táctiles' : 'de ratón y teclado');
  $('controles-estado').textContent = dispositivo.controles() === 'auto'
    ? `Detectado: ${tipo}, controles ${nombre(d.automatico)}.` : `Detectado: ${tipo} (${nombre(d.automatico)}). Ahora usas controles ${nombre(d.tactil)}.`;
}
$('controles').addEventListener('change', (ev) => { dispositivo.fijarControles(ev.target.value); ev.target.blur(); });
dispositivo.alCambiar(() => {
  pintarControles();
  actualizarEdicion();
  tutorial.redibujar();
  renderPanel(true);
});
pintarControles();

// ---------- App instalable y modo sin conexión ----------
const instalacion = crearInstalacion({ bloque: $('instalar-bloque'), boton: $('instalar-app'), ayuda: $('instalar-ayuda'), avisar: (t) => avisar(t, 4000) });
const registroSw = registrarServiceWorker({ avisar });

// ---------- Avisos del navegador (js/ui/panelAvisos.js; docs/avisos.md) ----------
/** Lleva a lo que cuenta un aviso pulsado: abrir es una pestaña o 'arreglo' (la broma que tienes); calle, de cuál es (o null). */
function abrirDesdeAviso({ abrir, calle }) {
  if (sesionDev.activa()) return;
  $('ajustes').close();
  if (calle && calle !== (enLinea ? calleGuardada.id : null)) {
    cambiarPestana('amigos');
    avisar(T.avisos.otraCalle, 6000);
  } else if (abrir === 'arreglo') {
    if (!sabotajes.abrirArreglo()) cambiarPestana('calle'); // ya no está, o hay otro diálogo delante: que vea qué ha pasado
  } else cambiarPestana(abrir);
}
avisos = crearPanelAvisos({
  ventana: window, documento: document, almacen, contenedor: $('avisos-ajustes'), registro: registroSw,
  clavePublica: redDisponible && !modoPrueba ? CLAVE_AVISOS_PUSH : '',
  conexion: obtenerConexion,
  leerEstado: () => estado,
  ahora: ahoraJuego,
  calle: () => (enLinea ? calleGuardada.id : null),
  pruebas: () => sesionDev.activa(),
  abrir: abrirDesdeAviso,
});

$('version').textContent = `La Calle v${VERSION}`;
$('teclas-pestanas').textContent = String(Math.min(9, TECLAS_PESTANAS.length));
$('ayuda-chat').hidden = !redDisponible;
if (enLinea) {
  registrar(`👥 Juegas en la calle «${calleGuardada.nombre}» con tus amigos. Código para invitar: ${calleGuardada.codigo}.`);
  for (const t of avisosInicio) registrar(t);
  avisarServidorAntiguo();
  ponerAlDia(ahoraJuego());
  programarSync(syncCada());
  conexionCalle?.escucharCalle?.(calleGuardada.id, alAvisoDeVecino, alMensajeDeVecino);
  if (chat) { chat.actualizar(); programarChat(); }
} else if (esNueva) registrar(T.bienvenida);
else {
  if (llegaLaCalle) registrar(dispositivo.tactil() ? T.llegaCalle.replace(' (tecla 6)', '') : T.llegaCalle);
  ponerAlDia(ahoraJuego());
}
if (!enLinea) for (const t of avisosInicio) registrar(t);
anunciarEvento(false);
revisarMisiones(false);
guardarAhora();
actualizarEdicion();
actualizarIndicadorRed();
renderPanel(true);
if (avisoSalida) avisar(avisoSalida, 8000);
requestAnimationFrame(fotograma);
// Al volver de entrar con el enlace o con Google, o al llegar con un enlace de invitación: abrir la pestaña
// Amigos (y que Supabase recoja la sesión). Con invitación, el código ya va puesto en «Unirte con un código».
if (redDisponible && (vuelveDeEntrar() || leerInvitacion())) cambiarPestana('amigos');
if (destinoAviso) abrirDesdeAviso(destinoAviso);
