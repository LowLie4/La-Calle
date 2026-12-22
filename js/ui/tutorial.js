// Tutorial por objetivos del primer arranque: tarjeta flotante con el objetivo actual y un resaltado pulsante
// sobre el botón o la pestaña indicados. Lee el estado del juego (no toca la simulación) y guarda su progreso
// en la clave `la-calle:tutorial` ({ paso, saltado, completado }, más `oculto` y `repaso`).
import { PLATOS } from '../sim/datos/platos.js';
import { datosNegocio } from '../sim/datos/negocios.js';
import { precioReferencia } from '../sim/local.js';
import { T } from '../textos.js';

export const CLAVE_TUTORIAL = 'la-calle:tutorial';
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

/** ¿Es una partida que ya sabe jugar? (Entonces el tutorial no se le enseña al actualizar.) */
export function partidaAvanzada(estado) {
  const l = local(estado);
  const personal = ['cocinero', 'camarero', 'friegaplatos', 'jefe'].some((id) => l.niveles[id] > 0);
  return personal || (l.categoria ?? 0) > 0 || l.stats.clientesTotales > CLIENTES_PARTIDA_AVANZADA;
}

export const progresoNuevo = () => ({ paso: 0, saltado: false, completado: false });

/** Lee el progreso guardado (o null si no hay o está dañado). */
export function leerProgreso(almacen) {
  try {
    const p = JSON.parse(almacen.getItem(CLAVE_TUTORIAL));
    if (!p || typeof p !== 'object') return null;
    return {
      paso: Math.max(0, Math.min(PASOS.length, Math.floor(Number(p.paso) || 0))),
      saltado: Boolean(p.saltado), completado: Boolean(p.completado), oculto: Boolean(p.oculto), repaso: Boolean(p.repaso),
    };
  } catch { return null; }
}

export function guardarProgreso(almacen, progreso) {
  try { almacen.setItem(CLAVE_TUTORIAL, JSON.stringify(progreso)); } catch { /* sin espacio: no pasa nada */ }
}

/** Progreso con el que se empieza: el guardado, o el inicial (ya completado si la partida llega avanzada). */
export function progresoInicial(almacen, estado) {
  return leerProgreso(almacen)
    ?? (partidaAvanzada(estado) ? { paso: PASOS.length, saltado: false, completado: true } : progresoNuevo());
}

export const enCurso = (p) => !p.saltado && !p.completado;

/**
 * Avanza el progreso según el estado del juego: salta los pasos ya hechos (en orden) y marca el tutorial como
 * completado al llegar al final. En modo repaso (tutorial repetido) los pasos de estado no avanzan solos,
 * solo los de «mira esta pestaña»; el resto se pasa con «Siguiente». Devuelve un objeto nuevo.
 */
export function calcularProgreso(progreso, estado, pestana) {
  const p = { ...progreso };
  if (!enCurso(p)) return p;
  while (p.paso < PASOS.length) {
    const paso = PASOS[p.paso];
    const sinEstado = p.repaso && paso.objetivo !== null; // en el repaso, los pasos de estado se pasan a mano
    if (sinEstado || !paso.hecho(estado, pestana)) break;
    p.paso += 1;
  }
  if (p.paso >= PASOS.length) { p.paso = PASOS.length; p.completado = true; p.oculto = false; }
  return p;
}

/** Elemento que hay que resaltar: el botón del panel si el menú del paso está abierto; si no, la pestaña. */
export function objetivoDelPaso(paso, pestanaAbierta, raiz = document) {
  if (pestanaAbierta === paso.pestana) return paso.objetivo ? raiz.querySelector(`#contenido ${paso.objetivo}`) : null;
  return raiz.querySelector(`#pestanas [data-pestana="${paso.pestana}"]`);
}

/**
 * Crea el tutorial. `leerEstado()` da el estado actual de la partida y `avisar(texto)` (opcional) enseña un aviso.
 * `tactil()` dice si se juega con el dedo (los textos no mencionan teclas). Devuelve `{ actualizar(estado, pestanaAbierta), repetir(), redibujar(), progreso() }`.
 */
export function crearTutorial({ almacen, leerEstado, avisar = () => {}, tactil = () => false }) {
  let progreso = progresoInicial(almacen, leerEstado());
  let pestanaAbierta = null;
  guardarProgreso(almacen, progreso);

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
    if (!enCurso(progreso) || progreso.oculto || progreso.paso >= PASOS.length) return;
    if (document.querySelector('dialog[open]')) return;
    const el = objetivoDelPaso(PASOS[progreso.paso], pestanaAbierta);
    if (el) { el.classList.add('tut-resalte'); resaltado = el; }
  }

  function dibujar() {
    const visible = enCurso(progreso) && !progreso.oculto && progreso.paso < PASOS.length;
    tarjeta.hidden = !visible;
    if (!visible) { resaltar(); return; }
    const t = T.tutorial;
    const paso = PASOS[progreso.paso];
    const textos = t.pasos[paso.id];
    const puntos = PASOS.map((_, i) => `<i class="${i < progreso.paso ? 'hecho' : i === progreso.paso ? 'actual' : ''}"></i>`).join('');
    tarjeta.innerHTML = `
      <header>
        <span class="tut-titulo">🎓 ${t.titulo}</span>
        <span class="tut-progreso" aria-label="Paso ${progreso.paso + 1} de ${PASOS.length}">${progreso.paso + 1}/${PASOS.length}</span>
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
    guardarProgreso(almacen, progreso);
    if (progreso.paso > anterior.paso && anterior.paso < PASOS.length) {
      avisar(progreso.completado ? T.tutorial.terminado : T.tutorial.hecho(T.tutorial.pasos[PASOS[anterior.paso].id].titulo));
    }
    dibujar();
  }

  function actualizar(estado, pestana) {
    pestanaAbierta = pestana;
    const nuevo = calcularProgreso(progreso, estado, pestana);
    if (nuevo.paso !== progreso.paso || nuevo.completado !== progreso.completado) cambiar(nuevo);
    else resaltar();
  }

  /** «Repetir tutorial»: si estaba en marcha y oculto, lo vuelve a mostrar; si no, empieza de nuevo (en modo repaso). */
  function repetir() {
    if (enCurso(progreso)) cambiar({ ...progreso, oculto: false });
    else cambiar({ ...progresoNuevo(), repaso: true });
    actualizar(leerEstado(), pestanaAbierta);
  }

  tarjeta.addEventListener('click', (ev) => {
    const accion = ev.target.closest('[data-tutorial]')?.dataset.tutorial;
    if (accion === 'ocultar') cambiar({ ...progreso, oculto: true });
    else if (accion === 'saltar') cambiar({ ...progreso, saltado: true, oculto: false });
    else if (accion === 'siguiente') cambiar(calcularProgreso({ ...progreso, paso: progreso.paso + 1 }, leerEstado(), pestanaAbierta));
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
