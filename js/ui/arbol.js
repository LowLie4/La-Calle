// El diálogo del árbol de habilidades (docs/arbol-prestigio.md, 8): cabecera con las estrellas, el mapa de las cinco ramas y la ficha
// del nodo elegido. Los datos salen de modeloArbol.js; aquí están el HTML (puro, comprobado en tests/arbolUi.test.js) y el manejo con
// ratón, teclado y dedo. Compra por `ejecutar`, como cualquier otra acción: en una calle con amigos la revisa el servidor.
import { T } from '../textos.js';
import { MEJORAS_PRESTIGIO } from '../sim/datos/prestigio.js';
import { COSTE_CON_CONFIRMACION, ORDEN_NODOS, efectoEnTuLocal, modeloArbol, nodoVecino } from './modeloArbol.js';

const t = T.arbol;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Medidas en em (el tamaño de letra del mapa es el zoom): al 100 %, un nodo mide 148 × 64 px; al 75 %, 111 × 48.
const ANCHO = 9.25, ALTO = 4, HUECO_X = 3.2, HUECO_Y = 0.8;
export const ZOOMS = [0.75, 1, 1.25];
const ANCHO_MAPA = 4 * ANCHO + 3 * HUECO_X;
const SEGURO_MS = 4000;

// ---------- HTML ----------

/** El trazo de un requisito: del borde derecho de un nodo al izquierdo de otro, doblando en el hueco que sigue al primero. */
export function trazoRequisito(desde, hasta) {
  const x1 = (desde.columna - 1) * (ANCHO + HUECO_X) + ANCHO, y1 = (desde.fila - 1) * (ALTO + HUECO_Y) + ALTO / 2;
  const x2 = (hasta.columna - 1) * (ANCHO + HUECO_X), y2 = (hasta.fila - 1) * (ALTO + HUECO_Y) + ALTO / 2;
  const n = (v) => Math.round(v * 100) / 100;
  if (y1 === y2) return `M${n(x1)} ${n(y1)}H${n(x2)}`;
  return `M${n(x1)} ${n(y1)}H${n(x1 + HUECO_X / 2)}V${n(y2)}H${n(x2)}`;
}

function lineas(rama) {
  const alto = rama.filas * ALTO + (rama.filas - 1) * HUECO_Y;
  const trazos = rama.nodos.filter((n) => n.exige).map((n) => {
    const antes = rama.nodos.find((x) => x.id === n.exige[0]);
    const abierta = antes.nivel >= n.exige[1];
    return `<path d="${trazoRequisito(antes, n)}" class="${abierta ? 'abierta' : ''}" pathLength="1" data-linea="${esc(n.id)}"/>`;
  }).join('');
  return `<svg class="arbol-lineas" aria-hidden="true" viewBox="0 0 ${ANCHO_MAPA} ${alto}" style="width:${ANCHO_MAPA}em;height:${alto}em">${trazos}</svg>`;
}

/** Lo que se lee del estado de un nodo con un lector de pantalla. */
export function textoEstado(n) {
  if (n.estado === 'maximo') return t.etiquetaEstado.maximo;
  if (n.estado === 'bloqueado') return t.etiquetaEstado.bloqueado;
  return n.faltan ? t.etiquetaEstado.lejos(n.coste, n.faltan) : t.etiquetaEstado.comprable(n.coste);
}

function htmlNodo(n, rama, elegido) {
  const pie = n.estado === 'maximo' ? `<b class="arbol-ok">✔</b>` : n.estado === 'bloqueado' ? '<b>🔒</b>' : `<b class="arbol-coste${n.faltan ? ' corto' : ''}">🌟 ${n.coste}</b>`;
  const clases = ['arbol-nodo', n.estado, n.comprable ? 'comprable' : '', n.final ? 'final' : '', n.alivia ? 'alivia' : ''].filter(Boolean).join(' ');
  return `<button type="button" class="${clases}" data-nodo="${esc(n.id)}" tabindex="${n.id === elegido ? 0 : -1}"${n.id === elegido ? ' aria-current="true"' : ''}
    style="grid-column:${n.columna};grid-row:${n.fila}" ${n.estado === 'bloqueado' ? 'aria-disabled="true" ' : ''}${n.motivo ? `aria-describedby="arbol-por-${esc(n.id)}" ` : ''}
    aria-label="${esc(t.etiqueta(n.nombre, n.nivel, n.max, rama.nombre, textoEstado(n)))}">
    <span class="arbol-icono" aria-hidden="true">${n.icono}</span>
    <span class="arbol-nombre" aria-hidden="true">${esc(n.nombre)}</span>
    <span class="arbol-pie" aria-hidden="true"><span class="arbol-nivel">${n.nivel}/${n.max}</span>${pie}</span>
    ${n.alivia ? `<span class="arbol-bombilla" title="${t.alivia}" aria-hidden="true">💡</span>` : ''}
    ${n.motivo ? `<span id="arbol-por-${esc(n.id)}" hidden>${esc(n.motivo)}</span>` : ''}
  </button>`;
}

/** El mapa: una banda por rama con sus nodos, las líneas de los requisitos y, en Aspecto, los hitos gratis. */
export function htmlMapa(m, elegido) {
  const frena = `<p class="arbol-frena">${esc(t.teFrena(m.frena.nombre))}. <small>${m.frena.nodos.length ? t.ayudan : t.noAyudan}</small></p>`;
  return m.ramas.map((r) => `<section class="arbol-rama rama-${r.id}" role="group" aria-label="${esc(`${r.nombre}, ${r.gastadas} de ${r.coste} estrellas`)}">
    <header class="arbol-rama-titulo"><h3><span aria-hidden="true">${r.icono}</span> ${esc(r.nombre)}</h3><small>${t.gastadasRama(r.gastadas, r.coste)}</small></header>
    ${r.id === 'servicio' ? frena : ''}
    <div class="arbol-rejilla">${lineas(r)}${r.nodos.map((n) => htmlNodo(n, r, elegido)).join('')}</div>
    ${r.hitos.length ? `<div class="arbol-hitos"><h4>${t.hitos}</h4><ul>${r.hitos.map((h) => `<li class="${h.conseguido ? 'listo' : ''}" title="${esc(h.pide)}"><span aria-hidden="true">${h.icono}</span> ${esc(h.nombre)}
      <small>${h.conseguido ? `✔ ${t.conseguido}` : esc(h.pide)}</small></li>`).join('')}</ul></div>` : ''}
  </section>`).join('');
}

export function htmlCabecera(m, zoom) {
  return `<div class="arbol-saldo"><b>${t.saldo(m.estrellas)}</b><small>${t.gastadas(m.gastadas, m.coste)}</small></div>
    <div class="arbol-zoom" role="group" aria-label="${t.zoom}">
      <button type="button" class="arbol-boton" data-arbol="alejar" title="${t.alejar} (−)" aria-label="${t.alejar}"${zoom <= ZOOMS[0] ? ' disabled' : ''}>−</button>
      <button type="button" class="arbol-boton" data-arbol="ajustar" title="${t.ajustar} (0)">${Math.round(zoom * 100)} %</button>
      <button type="button" class="arbol-boton" data-arbol="acercar" title="${t.acercar} (+)" aria-label="${t.acercar}"${zoom >= ZOOMS.at(-1) ? ' disabled' : ''}>+</button>
    </div>
    <button type="button" class="arbol-boton" data-arbol="repartir">↺ ${t.repartir}</button>`;
}

/** La ficha de un nodo. `efecto`: lo que cambia en tu local; `seguro`: el botón espera el segundo toque; `error`: por qué no se compró. */
export function htmlFicha(n, { efecto = [], seguro = false, error = null, resumen = [] } = {}) {
  const rama = MEJORAS_PRESTIGIO[n.id].rama;
  const aviso = error ?? n.motivo;
  const boton = n.estado === 'maximo'
    ? `<p class="arbol-lleno">✔ ${t.maximo}</p>`
    : `<button type="button" class="boton principal arbol-comprar${seguro ? ' seguro' : ''}" data-arbol="comprar" ${n.comprable ? '' : 'aria-disabled="true" '}${aviso ? 'aria-describedby="arbol-motivo"' : ''}>${seguro ? t.seguro(n.coste) : `${t.mejorar} 🌟 ${n.coste}`}</button>`;
  return `<div class="arbol-ficha-cuerpo rama-${rama}">
    <h3 id="arbol-ficha-titulo"><span aria-hidden="true">${n.icono}</span> ${esc(n.nombre)} <small>${t.nivel(n.nivel, n.max)}</small></h3>
    <p>${esc(n.descripcion)}</p>
    ${n.sabotajes ? `<p class="arbol-nota">😈 ${t.soloSabotajes}</p>` : ''}
    ${n.otraCifra ? `<p class="arbol-nota">🏪 ${t.otraCifra}</p>` : ''}
    ${n.alivia ? `<p class="arbol-nota">💡 ${t.alivia}.</p>` : ''}
    <p class="arbol-valores"><span>${t.ahora}: <b>${esc(n.ahora)}</b></span>${n.siguiente ? `<span>${t.siguiente}: <b>${esc(n.siguiente)}</b></span>` : ''}</p>
    ${efecto.length ? `<dl class="arbol-efecto" aria-label="${t.enTuLocal}">${efecto.map((e) => `<dt>${esc(e.que)}</dt><dd>${esc(e.antes)} → <b>${esc(e.despues)}</b>${e.unidad ? ` <small>${e.unidad}</small>` : ''}</dd>`).join('')}</dl>` : ''}
    ${aviso ? `<p class="arbol-motivo" id="arbol-motivo">${n.estado === 'bloqueado' ? '🔒 ' : ''}${esc(aviso)}</p>` : ''}
  </div>
  <div class="arbol-ficha-compra">${boton}</div>
  ${htmlResumen(resumen)}`;
}

const htmlResumen = (resumen) => (resumen.length
  ? `<div class="arbol-resumen"><h4>${t.llevas}</h4><ul>${resumen.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '');

/** Lo que ocupa el sitio de la ficha al pulsar «Repartir de nuevo». */
export function htmlRepartir(m) {
  const { motivo, modo } = m.reinicio;
  const texto = motivo ?? (modo === 'fin' ? t.repartirFin(m.gastadas) : t.repartirComodin(m.gastadas));
  return `<div class="arbol-ficha-cuerpo"><h3 id="arbol-ficha-titulo">↺ ${t.repartir}</h3>
    <p class="arbol-motivo">${esc(texto)}</p>${motivo ? '' : `<p>${t.repartirNota}</p>`}</div>
  <div class="arbol-ficha-compra">
    <button type="button" class="boton secundario" data-arbol="noRepartir">${t.repartirNo}</button>
    ${motivo ? '' : `<button type="button" class="boton principal" data-arbol="siRepartir">${t.repartirSi(m.gastadas)}</button>`}
  </div>`;
}

// ---------- Diálogo ----------

/**
 * ctx: { dialogo, leerLocal() → el local del jugador, ejecutar(accion) → ¿ha ido bien?, ultimoError() → por qué no,
 *   sinServidor() → ¿el servidor de la calle no conoce el árbol?, alComprar(id, final), reducir() → ¿sin animaciones?, tactil() }
 * Devuelve { abrir, actualizar, abierto }.
 */
export function crearArbol(ctx) {
  const { dialogo: dlg, leerLocal, ejecutar, ultimoError, sinServidor = () => false, alComprar = () => {}, reducir = () => false, tactil = () => false } = ctx;
  dlg.innerHTML = `<header class="arbol-cabecera">
      <h2 id="arbol-titulo">🌳 ${t.titulo}</h2><div class="arbol-mandos"></div>
      <button type="button" class="cerrar arbol-cerrar" data-arbol="cerrar" title="${t.cerrar}" aria-label="${t.cerrar}">✕</button>
    </header>
    <div class="arbol-cuerpo">
      <div class="arbol-lienzo" role="group" aria-label="${t.mapa}"><div class="arbol-mapa"></div></div>
      <aside class="arbol-ficha" aria-labelledby="arbol-ficha-titulo"></aside>
    </div>
    <p class="arbol-anuncio" aria-live="polite"></p>`;
  const [mandos, lienzo, mapa, ficha, anuncio] = ['.arbol-mandos', '.arbol-lienzo', '.arbol-mapa', '.arbol-ficha', '.arbol-anuncio'].map((s) => dlg.querySelector(s));

  let elegido = ORDEN_NODOS[0];
  let zoom = 1;
  let repartiendo = false;
  let seguro = null; // { id, reloj }: compra cara a la espera del segundo toque
  let error = null;
  const pintado = { mandos: '', mapa: '', ficha: '' };

  /** Cambia el HTML de una zona solo si es otro, y deja el foco y el desplazamiento donde estaban. */
  function poner(zona, el, html) {
    if (pintado[zona] === html) return;
    pintado[zona] = html;
    const conFoco = el.contains(document.activeElement) ? document.activeElement.dataset : null;
    el.innerHTML = html;
    if (!conFoco) return;
    const mismo = conFoco.nodo ? `[data-nodo="${conFoco.nodo}"]` : conFoco.arbol ? `[data-arbol="${conFoco.arbol}"]` : null;
    const destino = (mismo && el.querySelector(mismo)) || nodoEnMapa(elegido);
    destino?.focus({ preventScroll: true });
  }
  const nodoEnMapa = (id) => mapa.querySelector(`[data-nodo="${id}"]`);
  const enElMapa = () => mapa.contains(document.activeElement);

  function pintar() {
    const local = leerLocal();
    const m = modeloArbol(local, { sinServidor: sinServidor() });
    poner('mandos', mandos, htmlCabecera(m, zoom));
    mapa.style.fontSize = `${zoom}rem`;
    poner('mapa', mapa, htmlMapa(m, elegido));
    const n = m.nodos.find((x) => x.id === elegido);
    poner('ficha', ficha, repartiendo ? htmlRepartir(m)
      : htmlFicha(n, { efecto: efectoEnTuLocal(local, elegido), seguro: seguro?.id === elegido, error, resumen: m.resumen }));
    return m;
  }

  function olvidarSeguro() {
    clearTimeout(seguro?.reloj);
    seguro = null;
  }

  function elegir(id, { foco = false } = {}) {
    if (id !== elegido || repartiendo) { olvidarSeguro(); error = null; repartiendo = false; ficha.scrollTop = 0; }
    elegido = id;
    pintar();
    const el = nodoEnMapa(id);
    if (foco) el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reducir() ? 'auto' : 'smooth' });
  }

  function comprar() {
    const n = modeloArbol(leerLocal(), { sinServidor: sinServidor() }).nodos.find((x) => x.id === elegido);
    if (!n.comprable) { anuncio.textContent = ''; anuncio.textContent = n.motivo ?? t.maximo; return; }
    if (n.coste >= COSTE_CON_CONFIRMACION && seguro?.id !== n.id) {
      seguro = { id: n.id, reloj: setTimeout(() => { olvidarSeguro(); if (dlg.open) pintar(); }, SEGURO_MS) };
      pintar();
      anuncio.textContent = t.seguro(n.coste);
      return;
    }
    olvidarSeguro();
    const ok = ejecutar({ tipo: 'mejorarPrestigio', id: n.id });
    error = ok ? null : ultimoError() ?? null;
    const m = pintar();
    anuncio.textContent = ok ? t.comprado(n.nombre, n.nivel + 1) : error ?? '';
    if (!ok) return;
    animarCompra(n.id, m);
    alComprar(n.id, n.final);
  }

  /** El nodo da un bote y se iluminan las líneas de lo que acaba de abrir. Con «menos movimiento», nada (el color ya cambia). */
  function animarCompra(id, m) {
    if (reducir()) return;
    nodoEnMapa(id)?.classList.add('recien');
    for (const n of m.nodos) {
      if (n.exige?.[0] === id && n.exige[1] === m.nodos.find((x) => x.id === id).nivel) mapa.querySelector(`[data-linea="${n.id}"]`)?.classList.add('recien');
    }
  }

  function repartir() {
    const gastadas = modeloArbol(leerLocal()).gastadas;
    const ok = ejecutar({ tipo: 'reiniciarArbol' });
    repartiendo = !ok;
    error = null;
    pintar();
    anuncio.textContent = ok ? t.repartido(gastadas) : ultimoError() ?? '';
    if (ok) nodoEnMapa(elegido)?.focus({ preventScroll: true });
  }

  /** Cambia el tamaño dejando quieto el centro de lo que se ve. */
  function ponerZoom(nuevo) {
    const z = Math.min(ZOOMS.at(-1), Math.max(ZOOMS[0], nuevo));
    if (z === zoom) return;
    const cx = lienzo.scrollLeft + lienzo.clientWidth / 2, cy = lienzo.scrollTop + lienzo.clientHeight / 2;
    const k = z / zoom;
    zoom = z;
    pintar();
    lienzo.scrollLeft = cx * k - lienzo.clientWidth / 2;
    lienzo.scrollTop = cy * k - lienzo.clientHeight / 2;
  }
  const pasoDeZoom = (dir) => ponerZoom((dir > 0 ? ZOOMS.find((z) => z > zoom + 0.01) : ZOOMS.findLast((z) => z < zoom - 0.01)) ?? zoom);
  function ajustar() {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const libre = lienzo.clientWidth / rem - 2; // el relleno de los lados
    if (libre > 0) ponerZoom(Math.floor((libre / (ANCHO_MAPA + 1.6)) * 20) / 20);
  }

  const MANDOS = {
    cerrar: () => dlg.close(),
    alejar: () => pasoDeZoom(-1), acercar: () => pasoDeZoom(1), ajustar,
    comprar,
    repartir: () => { olvidarSeguro(); repartiendo = true; pintar(); ficha.scrollTop = 0; ficha.querySelector('[data-arbol]')?.focus({ preventScroll: true }); },
    noRepartir: () => { repartiendo = false; pintar(); nodoEnMapa(elegido)?.focus({ preventScroll: true }); },
    siRepartir: repartir,
  };

  let arrastrado = false; // el clic con el que acaba un arrastre no elige nada
  dlg.addEventListener('click', (ev) => {
    if (arrastrado) { arrastrado = false; return; }
    const nodo = ev.target.closest('[data-nodo]');
    if (nodo) {
      elegir(nodo.dataset.nodo, { foco: true });
      if (ev.detail === 0) ficha.querySelector('[data-arbol="comprar"]')?.focus(); // Intro o espacio: del nodo, a su botón
      return;
    }
    const mando = ev.target.closest('[data-arbol]');
    if (mando && !mando.disabled) MANDOS[mando.dataset.arbol]?.();
  });

  dlg.addEventListener('keydown', (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === 'Escape' && ficha.contains(document.activeElement)) { // de la ficha, primero al nodo; el siguiente Esc cierra
      ev.preventDefault();
      MANDOS.noRepartir();
    } else if (enElMapa() && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(ev.key)) {
      ev.preventDefault();
      elegir(nodoVecino(elegido, ev.key), { foco: true });
    } else if (ev.key === '+' || ev.key === '-') { ev.preventDefault(); pasoDeZoom(ev.key === '+' ? 1 : -1); }
    else if (ev.key === '0') { ev.preventDefault(); ajustar(); }
    else if (ev.key.toLowerCase() === 't') { ev.preventDefault(); ev.stopPropagation(); dlg.close(); } // la misma T no lo vuelve a abrir
  });

  // Arrastrar el fondo con el ratón desplaza el mapa; con el dedo ya lo hace el navegador.
  let agarre = null;
  lienzo.addEventListener('pointerdown', (ev) => {
    arrastrado = false;
    if (ev.pointerType !== 'mouse' || ev.button !== 0 || ev.target.closest('button')) return;
    if (ev.offsetX > ev.target.clientWidth && ev.target === lienzo) return; // la barra de desplazamiento
    agarre = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, izq: lienzo.scrollLeft, arriba: lienzo.scrollTop };
    lienzo.setPointerCapture(ev.pointerId);
    lienzo.classList.add('agarrado');
  });
  lienzo.addEventListener('pointermove', (ev) => {
    if (agarre?.id !== ev.pointerId) return;
    const dx = ev.clientX - agarre.x, dy = ev.clientY - agarre.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) arrastrado = true;
    lienzo.scrollLeft = agarre.izq - dx;
    lienzo.scrollTop = agarre.arriba - dy;
  });
  const soltar = (ev) => {
    if (agarre?.id !== ev.pointerId) return;
    agarre = null;
    lienzo.classList.remove('agarrado');
    setTimeout(() => { arrastrado = false; }, 0); // por si el navegador no manda el clic: que no se coma el siguiente
  };
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', soltar);
  dlg.addEventListener('close', () => { olvidarSeguro(); repartiendo = false; error = null; anuncio.textContent = ''; });

  return {
    abierto: () => dlg.open,
    abrir() {
      if (dlg.open) return;
      const m = pintar();
      dlg.showModal();
      if (tactil()) ajustar();
      // Se empieza en lo que ya se puede comprar (primero, lo que alivia lo que te frena); si no hay nada, donde se quedó.
      const libres = m.nodos.filter((n) => n.comprable);
      if (!libres.some((n) => n.id === elegido) && libres.length) elegido = (libres.find((n) => n.alivia) ?? libres[0]).id;
      elegir(elegido, { foco: true });
    },
    /** Con el diálogo abierto, repinta lo que haya cambiado (llega dinero, contesta el servidor…). */
    actualizar() { if (dlg.open) pintar(); },
  };
}
