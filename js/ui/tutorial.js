// Tutorial por objetivos del primer arranque: tarjeta flotante con el objetivo actual y un resaltado pulsante
// sobre el botón o la pestaña indicados. Lee el estado del juego (no toca la simulación) y guarda su progreso
// en la clave `la-calle:tutorial` ({ paso, saltado, completado }, más `oculto` y `repaso`).
// Un comercio tiene el suyo, de cuatro pasos (rellenar una sección, poner otra caja, contratar un reponedor y fichar un
// proveedor), con su propia clave `la-calle:tutorial-comercio`: se enseña solo la primera vez que se abre una tienda.
// En el modo desarrollador, el de la tienda se guarda solo en memoria (así se puede probar sin gastar el de verdad).
import { PLATOS } from '../sim/datos/platos.js';
import { datosNegocio } from '../sim/datos/negocios.js';
import { precioReferencia } from '../sim/local.js';
import { T } from '../textos.js';
import { LINEA_COMERCIO } from '../sim/datos/prestigio.js';
import { OBJETOS } from '../sim/datos/objetos.js';

export const CLAVE_TUTORIAL = 'la-calle:tutorial';
export const CLAVE_TUTORIAL_COMERCIO = 'la-calle:tutorial-comercio';
/** Una partida con más clientes que esto (o con personal contratado) se considera ya avanzada: sin tutorial. */
export const CLIENTES_PARTIDA_AVANZADA = 30;
const MESAS_INICIALES = 2;

const local = (estado) => estado.locales[estado.jugador];
const mesasColocadas = (l) => l.plano.objetos.filter((o) => o.tipo.startsWith('mesa')).length;
const recetasIniciales = (l) => datosNegocio(l).idsProductos.filter((id) => PLATOS[id].inicial).length;

/**
 * Pasos del tutorial, en orden. `hecho(estado, pestana)` lee el estado (y la pestaña abierta, para los de «mira»);
 * `pestana` es el menú que se resalta y `objetivo` el botón del panel que se resalta cuando ese menú ya está abierto.
 */
export const PASOS = [
  {
    id: 'mesa', pestana: 'mobiliario', objetivo: 'button[data-accion="elegirObjeto"][data-objeto="mesa_2"]',
    hecho: (estado) => mesasColocadas(local(estado)) > MESAS_INICIALES,
  },
  {
    id: 'carta', pestana: 'menu', objetivo: 'input[data-precio]',
    hecho: (estado) => {
      const l = local(estado);
      const desbloqueadas = datosNegocio(l).idsProductos.filter((id) => l.platos[id].desbloqueado);
      return desbloqueadas.length > recetasIniciales(l) || desbloqueadas.some((id) => l.platos[id].precio !== precioReferencia(id, l));
    },
  },
  {
    id: 'camarero', pestana: 'personal', objetivo: 'button[data-accion="comprarMejora"][data-id="camarero"]',
    hecho: (estado) => local(estado).niveles.camarero >= 1,
  },
  {
    id: 'fachada', pestana: 'fachada', objetivo: 'button[data-accion="comprarMejora"][data-id="rotulo"]',
    hecho: (estado) => ['rotulo', 'toldo', 'escaparate', 'luces'].some((id) => local(estado).niveles[id] >= 1),
  },
  { id: 'misiones', pestana: 'misiones', objetivo: null, hecho: (estado, pestana) => pestana === 'misiones' },
  { id: 'calle', pestana: 'calle', objetivo: null, hecho: (estado, pestana) => pestana === 'calle' || pestana === 'amigos' },
];

// ---------- El tutorial de un comercio ----------
const CAJAS = ['caja', 'caja_rapida', 'caja_auto'];
const MUEBLES_DE_VENTA_INICIALES = 2; // la estantería y la nevera con las que abre la tienda
const CAJAS_INICIALES = 1;
const productosFichados = (l) => datosNegocio(l).idsProductos.filter((id) => l.platos[id].desbloqueado).length;
const productosIniciales = (l) => datosNegocio(l).idsProductos.filter((id) => PLATOS[id].inicial).length;
const mueblesDeVenta = (l) => l.plano.objetos.filter((o) => OBJETOS[o.tipo]?.efectos?.seccion).length;

/** Los cuatro pasos de la primera tienda. `objetivo` puede ser una lista de selectores: se resalta el primero que exista. */
export const PASOS_COMERCIO = [
  {
    id: 'seccion', pestana: 'mobiliario', objetivo: 'button[data-accion="elegirObjeto"][data-objeto="estanteria"]',
    hecho: (estado) => mueblesDeVenta(local(estado)) > MUEBLES_DE_VENTA_INICIALES,
  },
  {
    id: 'caja', pestana: 'mobiliario',
    objetivo: ['button[data-accion="elegirObjeto"][data-objeto="caja"]', 'button[data-accion="filtroTienda"][data-filtro="cajas"]'],
    hecho: (estado) => local(estado).plano.objetos.filter((o) => CAJAS.includes(o.tipo)).length > CAJAS_INICIALES,
  },
  {
    id: 'reponedor', pestana: 'personal', objetivo: 'button[data-accion="comprarMejora"][data-id="reponedor"]',
    hecho: (estado) => local(estado).niveles.reponedor >= 1,
  },
  {
    id: 'proveedor', pestana: 'menu', objetivo: 'button[data-accion="investigarPlato"]',
    hecho: (estado) => productosFichados(local(estado)) > productosIniciales(local(estado)),
  },
];

/**
 * Qué tutorial toca: pasos, clave de guardado y textos. `enMemoria`: no toca el almacenamiento (la partida de pruebas).
 * `partidaAvanzada`: si se salta el tutorial en una partida ya empezada (solo el del restaurante: una tienda siempre es nueva).
 */
export const PERFIL_RESTAURANTE = {
  id: 'restaurante', clave: CLAVE_TUTORIAL, pasos: PASOS, enMemoria: false, saltarSiAvanzada: true,
  textos: () => T.tutorial.pasos, titulo: () => T.tutorial.titulo, terminado: () => T.tutorial.terminado,
};
export const PERFIL_COMERCIO = {
  id: 'comercio', clave: CLAVE_TUTORIAL_COMERCIO, pasos: PASOS_COMERCIO, enMemoria: false, saltarSiAvanzada: false,
  textos: () => T.tutorialComercio.pasos, titulo: () => T.tutorialComercio.titulo, terminado: () => T.tutorialComercio.terminado,
};
export const PERFIL_COMERCIO_PRUEBA = { ...PERFIL_COMERCIO, id: 'comercio-prueba', enMemoria: true };
/** Sin tutorial: el restaurante dentro de una partida de pruebas. */
export const PERFIL_NINGUNO = { id: 'ninguno', clave: null, pasos: [], enMemoria: true, saltarSiAvanzada: false, textos: () => ({}), titulo: () => '', terminado: () => '' };

/** Perfil de tutorial de la partida: el de la línea del local; en una partida de pruebas, solo el de comercio (en memoria). */
export function perfilTutorial(estado, enPrueba = false) {
  const comercio = local(estado)?.linea === LINEA_COMERCIO;
  if (enPrueba) return comercio ? PERFIL_COMERCIO_PRUEBA : PERFIL_NINGUNO;
  return comercio ? PERFIL_COMERCIO : PERFIL_RESTAURANTE;
}

/** ¿Es una partida que ya sabe jugar? (Entonces el tutorial no se le enseña al actualizar.) */
export function partidaAvanzada(estado) {
  const l = local(estado);
  const personal = ['cocinero', 'camarero', 'friegaplatos', 'jefe'].some((id) => l.niveles[id] > 0);
  return personal || (l.categoria ?? 0) > 0 || l.stats.clientesTotales > CLIENTES_PARTIDA_AVANZADA;
}

export const progresoNuevo = () => ({ paso: 0, saltado: false, completado: false });

/** Lee el progreso guardado (o null si no hay o está dañado). */
export function leerProgreso(almacen, perfil = PERFIL_RESTAURANTE) {
  try {
    const p = JSON.parse(almacen.getItem(perfil.clave));
    if (!p || typeof p !== 'object') return null;
    return {
      paso: Math.max(0, Math.min(perfil.pasos.length, Math.floor(Number(p.paso) || 0))),
      saltado: Boolean(p.saltado), completado: Boolean(p.completado), oculto: Boolean(p.oculto), repaso: Boolean(p.repaso),
    };
  } catch { return null; }
}

export function guardarProgreso(almacen, progreso, perfil = PERFIL_RESTAURANTE) {
  if (!perfil.clave) return;
  try { almacen.setItem(perfil.clave, JSON.stringify(progreso)); } catch { /* sin espacio: no pasa nada */ }
}

/** Progreso con el que se empieza: el guardado, o el inicial (ya completado si la partida llega avanzada). */
export function progresoInicial(almacen, estado, perfil = PERFIL_RESTAURANTE) {
  if (perfil.id === 'ninguno') return { paso: 0, saltado: false, completado: true };
  return leerProgreso(almacen, perfil)
    ?? (perfil.saltarSiAvanzada && partidaAvanzada(estado) ? { paso: perfil.pasos.length, saltado: false, completado: true } : progresoNuevo());
}

/** Un almacenamiento que no guarda nada fuera de la página (para la partida de pruebas). */
export function almacenEnMemoria() {
  const datos = new Map();
  return { getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => { datos.set(k, String(v)); } };
}

export const enCurso = (p) => !p.saltado && !p.completado;

/**
 * Avanza el progreso según el estado del juego: salta los pasos ya hechos (en orden) y marca el tutorial como
 * completado al llegar al final. En modo repaso (tutorial repetido) los pasos de estado no avanzan solos,
 * solo los de «mira esta pestaña»; el resto se pasa con «Siguiente». Devuelve un objeto nuevo.
 */
export function calcularProgreso(progreso, estado, pestana, pasos = PASOS) {
  const p = { ...progreso };
  if (!enCurso(p)) return p;
  while (p.paso < pasos.length) {
    const paso = pasos[p.paso];
    const sinEstado = p.repaso && paso.objetivo !== null; // en el repaso, los pasos de estado se pasan a mano
    if (sinEstado || !paso.hecho(estado, pestana)) break;
    p.paso += 1;
  }
  if (p.paso >= pasos.length) { p.paso = pasos.length; p.completado = true; p.oculto = false; }
  return p;
}

/** Elemento que hay que resaltar: el botón del panel si el menú del paso está abierto; si no, la pestaña. */
export function objetivoDelPaso(paso, pestanaAbierta, raiz = document) {
  if (pestanaAbierta === paso.pestana) {
    // `objetivo` puede ser una lista de selectores: vale el primero que esté en el panel (la compra, y si no, su filtro).
    for (const selector of [paso.objetivo ?? []].flat()) {
      const el = raiz.querySelector(`#contenido ${selector}`);
      if (el) return el;
    }
    return null;
  }
  return raiz.querySelector(`#pestanas [data-pestana="${paso.pestana}"]`);
}

/**
 * Crea el tutorial. `leerEstado()` da el estado actual de la partida y `avisar(texto)` (opcional) enseña un aviso.
 * `tactil()` dice si se juega con el dedo (los textos no mencionan teclas). Devuelve `{ actualizar(estado, pestanaAbierta), repetir(), redibujar(), progreso() }`.
 */
export function crearTutorial({ almacen: almacenReal, leerEstado, avisar = () => {}, tactil = () => false }) {
  const almacenPrueba = almacenEnMemoria();
  let perfil = perfilTutorial(leerEstado());
  const almacenDe = (p) => (p.enMemoria ? almacenPrueba : almacenReal);
  let progreso = progresoInicial(almacenDe(perfil), leerEstado(), perfil);
  let pestanaAbierta = null;
  const guardar = () => guardarProgreso(almacenDe(perfil), progreso, perfil);
  guardar();

  const tarjeta = document.createElement('aside');
  tarjeta.id = 'tutorial';
  tarjeta.className = 'tutorial';
  tarjeta.setAttribute('aria-label', T.tutorial.titulo);
  tarjeta.hidden = true;
  document.body.append(tarjeta);
  let resaltado = null;

  function resaltar() {
    resaltado?.classList.remove('tut-resalte');
    resaltado = null;
    if (!enCurso(progreso) || progreso.oculto || progreso.paso >= perfil.pasos.length) return;
    if (document.querySelector('dialog[open]')) return;
    const el = objetivoDelPaso(perfil.pasos[progreso.paso], pestanaAbierta);
    if (el) { el.classList.add('tut-resalte'); resaltado = el; }
  }

  function dibujar() {
    const visible = enCurso(progreso) && !progreso.oculto && progreso.paso < perfil.pasos.length;
    tarjeta.hidden = !visible;
    if (!visible) { resaltar(); return; }
    const t = T.tutorial;
    const paso = perfil.pasos[progreso.paso];
    const textos = perfil.textos()[paso.id];
    const puntos = perfil.pasos.map((_, i) => `<i class="${i < progreso.paso ? 'hecho' : i === progreso.paso ? 'actual' : ''}"></i>`).join('');
    tarjeta.innerHTML = `
      <header>
        <span class="tut-titulo">🎓 ${perfil.titulo()}</span>
        <span class="tut-progreso" aria-label="Paso ${progreso.paso + 1} de ${perfil.pasos.length}">${progreso.paso + 1}/${perfil.pasos.length}</span>
        <button class="tut-cerrar" data-tutorial="ocultar" title="${t.ocultar}" aria-label="${t.ocultar}">✕</button>
      </header>
      <div class="tut-puntos" aria-hidden="true">${puntos}</div>
      <h3>${textos.titulo}</h3>
      <p>${tactil() ? textos.textoTactil ?? textos.texto : textos.texto}</p>
      <footer>
        ${progreso.repaso && paso.objetivo !== null ? `<button class="boton principal tut-boton" data-tutorial="siguiente">${t.siguiente}</button>` : ''}
        <button class="enlace" data-tutorial="saltar">${t.saltar}</button>
      </footer>`;
    resaltar();
  }

  function cambiar(nuevo) {
    const anterior = progreso;
    progreso = nuevo;
    guardar();
    if (progreso.paso > anterior.paso && anterior.paso < perfil.pasos.length) {
      avisar(progreso.completado ? perfil.terminado() : T.tutorial.hecho(perfil.textos()[perfil.pasos[anterior.paso].id].titulo));
    }
    dibujar();
  }

  /**
   * `enPrueba`: la partida es la del modo desarrollador. Si el local es de otra línea que la del tutorial que se enseñaba
   * (se ha pasado de un restaurante a una tienda, o al revés), se cambia al que toca y se carga su progreso.
   */
  function actualizar(estado, pestana, enPrueba = false) {
    pestanaAbierta = pestana;
    const nuevoPerfil = perfilTutorial(estado, enPrueba);
    if (nuevoPerfil !== perfil) {
      perfil = nuevoPerfil;
      progreso = progresoInicial(almacenDe(perfil), estado, perfil);
      guardar();
      dibujar();
    }
    const nuevo = calcularProgreso(progreso, estado, pestana, perfil.pasos);
    if (nuevo.paso !== progreso.paso || nuevo.completado !== progreso.completado) cambiar(nuevo);
    else resaltar();
  }

  /** «Repetir tutorial»: si estaba en marcha y oculto, lo vuelve a mostrar; si no, empieza de nuevo (en modo repaso). */
  function repetir() {
    if (enCurso(progreso)) cambiar({ ...progreso, oculto: false });
    else cambiar({ ...progresoNuevo(), repaso: true });
    actualizar(leerEstado(), pestanaAbierta, perfil.enMemoria);
  }

  tarjeta.addEventListener('click', (ev) => {
    const accion = ev.target.closest('[data-tutorial]')?.dataset.tutorial;
    if (accion === 'ocultar') cambiar({ ...progreso, oculto: true });
    else if (accion === 'saltar') cambiar({ ...progreso, saltado: true, oculto: false });
    else if (accion === 'siguiente') cambiar(calcularProgreso({ ...progreso, paso: progreso.paso + 1 }, leerEstado(), pestanaAbierta, perfil.pasos));
  });
  // «Repetir tutorial» está en Ajustes y en la pestaña Local (que se redibuja): se atiende por delegación.
  document.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-accion="repetirTutorial"], #repetir-tutorial')) {
      const ajustes = document.getElementById('ajustes');
      if (ajustes?.open) ajustes.close(); // antes de repetir: con un diálogo abierto no se resalta nada
      repetir();
    }
  });
  // Los paneles se redibujan solos: se vuelve a poner el resaltado cuando cambian.
  const observador = new MutationObserver(() => resaltar());
  for (const id of ['pestanas', 'contenido']) {
    const el = document.getElementById(id);
    if (el) observador.observe(el, { childList: true, subtree: true });
  }
  dibujar();
  return { actualizar, repetir, redibujar: dibujar, progreso: () => ({ ...progreso }) };
}
