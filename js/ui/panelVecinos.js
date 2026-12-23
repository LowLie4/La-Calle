// Diálogo «Buen vecino» (fase S5; docs/sabotaje.md, sección 15): echar una mano, recomendar, alianza y espiar la carta. Se
// abre desde la pestaña Calle y al visitar a otro jugador; también, con una vecina ficticia, desde el modo desarrollador.
//
// Como panelSabotajes.js: aquí solo se pregunta al motor y se lanzan acciones por `ejecutar`, que las manda al servidor como
// cualquier otra. Los nombres de los vecinos entran siempre escapados. Echar una mano usa los minijuegos de arreglo de siempre
// (controlador.js, abrirArreglo) marcados con `ajeno`, para que panelSabotajes.js no los tome por un arreglo propio.
import { T } from '../textos.js';
import { escapar } from './paneles.js';
import { aplicarAccion } from '../sim/acciones.js';
import { motivoNoEcharMano, sabotajeActivo } from '../sim/sabotajes.js';
import { motivoNoRecomendar, motivoNoAlianza } from '../sim/vecinos.js';
import {
  ATRACCION_RECOMENDAR, DURA_RECOMENDACION, ESPERA_RECOMENDAR, ATRACCION_ALIANZA, PREAVISO_ALIANZA, ESPERA_ALIANZA,
  MANO_MALA_FAMA, ESPERA_MANO,
} from '../sim/datos/vecinos.js';
import { SABOTAJES, PROTECCION, PROTECCION_PERFECTO } from '../sim/datos/sabotajes.js';
import { CATEGORIAS } from '../sim/datos/categorias.js';
import { formatearMonedas } from '../formato.js';
import { vecinoDePrueba } from '../dev/herramientas.js';
import { datosUi, duracionReal } from './textosSabotajes.js';
import { avisosDeAnfitrion } from './textosAnfitrion.js';
import { avisosDeRetos } from './textosRetos.js';
import {
  vecinoValido, relacionCon, explicarMotivoVecino, MOTIVOS_VECINOS, textoHecho, avisosDeVecinos, compararCartas,
} from './textosVecinos.js';

const tx = T.vecinos;
const CLAVE_AVISADO = 'la-calle:vecinos-avisado:'; // + la calle (o «solo» o «desarrollo»): claves ya anunciadas
const MAX_AVISADOS = 80;
const RECIENTE = 288; // la primera vez en este navegador solo se anuncia lo del último día de juego
const porCiento = (factor) => String(Math.round((factor - 1) * 1000) / 10).replace('.', ',');

/**
 * ctx: los mismos de crearPanelSabotajes: { $, almacen, leerEstado, ejecutar, ultimoError, red() → { enLinea, servidorAntiguo,
 * sinVecinos, sinRed }, clave, avisar, registrar, sonido, minijuegos }.
 */
export function crearPanelVecinos(ctx) {
  const { $, almacen, leerEstado, ejecutar, ultimoError, red, clave, avisar, registrar, sonido, minijuegos = null } = ctx;
  const dlg = $('vecinos');
  const cuerpo = $('vecinos-cuerpo');
  let sesion = null; // diálogo abierto: { objetivo, prueba, simulado, fase: 'lista' | 'romper' | 'carta', error, hecho, ultimoHtml }
  let ayuda = null; // minijuego abierto por echar una mano (de verdad): { objetivo, uid }
  let avisados = null; // Set de claves ya anunciadas; null: aún sin leer
  let estadoRevisado = null;
  let ultimoRefresco = 0;

  const estadoDe = (s) => {
    if (!s?.prueba) return leerEstado();
    s.simulado.intervalo = Math.max(s.simulado.intervalo, leerEstado().intervalo); // el tiempo pasa también en la prueba
    return s.simulado;
  };

  /** ¿Se puede ofrecer «Buen vecino» con el local k? Solo con otra persona, en una calle con amigos y con el servidor al día. */
  function puedeOfrecer(k) {
    const r = red();
    return Boolean(r.enLinea) && !r.servidorAntiguo && vecinoValido(leerEstado(), k);
  }

  function bloqueoDeInterfaz() {
    if (sesion.prueba) return null;
    const r = red();
    if (r.servidorAntiguo || r.sinVecinos) return MOTIVOS_VECINOS.servidorAntiguo;
    if (r.sinRed) return MOTIVOS_VECINOS.sinRed;
    return null;
  }

  // ---------- Dibujo ----------
  const notaPrueba = () => (sesion.prueba ? `<p class="sab-prueba" role="note">${tx.dialogo.prueba}</p>` : '');

  /** Una de las cuatro cosas. botones: [{ accion, texto, principal?, etiqueta? }]; con motivo salen apagados y se explica por qué. */
  function htmlItem({ id, icono, titulo, descripcion, detalle, extra = '', motivo = null, botones }) {
    const por = motivo ? explicarMotivoVecino(motivo) : null;
    return `<li class="sab-item${por ? ' bloqueado' : ''}" data-vecino="${id}">
      <span class="sab-icono" aria-hidden="true">${icono}</span>
      <div class="sab-texto">
        <h3>${titulo}</h3>
        <p>${descripcion}</p>
        ${extra}
        <small>${detalle}</small>
        ${por ? `<p class="sab-motivo" id="vec-motivo-${id}"><span aria-hidden="true">${por.icono}</span> <b>${escapar(por.texto)}</b>${por.ayuda ? ` <small>${escapar(por.ayuda)}</small>` : ''}</p>` : ''}
      </div>
      <div class="vec-botones">${botones.map((b) => `<button type="button" class="boton ${b.principal ? 'principal' : 'secundario'}" data-vec="${b.accion}"
        ${por && !b.libre ? `disabled aria-describedby="vec-motivo-${id}"` : ''}>${b.texto}</button>`).join('')}</div>
    </li>`;
  }

  function itemMano(e, k, bloqueo) {
    const t = tx.dialogo.mano;
    const activo = relacionCon(e, k).sabotaje;
    const ui = activo ? datosUi(activo.id) : null;
    const extra = ui ? `<p class="vec-ahora"><b>${escapar(t.ahora(ui.icono, ui.nombre))}</b></p>` : '';
    return htmlItem({
      id: 'mano', icono: '🧽', titulo: t.titulo, descripcion: t.descripcion, detalle: t.detalle(MANO_MALA_FAMA, duracionReal(ESPERA_MANO)), extra,
      motivo: bloqueo ?? motivoNoEcharMano(e, e.jugador, k), botones: [{ accion: 'mano', texto: t.boton, principal: true }],
    });
  }

  function itemRecomendar(e, k, bloqueo) {
    const t = tx.dialogo.recomendar;
    return htmlItem({
      id: 'recomendar', icono: '📣', titulo: t.titulo, descripcion: t.descripcion,
      detalle: t.detalle(porCiento(ATRACCION_RECOMENDAR), duracionReal(DURA_RECOMENDACION), duracionReal(ESPERA_RECOMENDAR)),
      motivo: bloqueo ?? motivoNoRecomendar(e, e.jugador, k, e.intervalo), botones: [{ accion: 'recomendar', texto: t.boton, principal: true }],
    });
  }

  function itemAlianza(e, k, bloqueo) {
    const t = tx.dialogo.alianza;
    const r = relacionCon(e, k);
    const nombre = escapar(e.locales[k].nombre);
    const no = (paso) => motivoNoAlianza(e, e.jugador, paso, k, e.intervalo);
    let texto = '';
    let motivo;
    let botones;
    if (r.aliado && r.fin !== null) {
      texto = t.acabando(duracionReal(r.fin - e.intervalo));
      motivo = null;
      botones = [];
    } else if (r.aliado) {
      texto = t.activa;
      motivo = no('romper');
      botones = [{ accion: 'romper', texto: t.romper }];
    } else if (r.propone) {
      texto = t.teLaPropone(nombre);
      motivo = no('aceptar');
      // Aunque ahora no puedas aceptar (ya tienes otra), siempre puedes contestar que no.
      botones = [{ accion: 'aceptar', texto: t.aceptar, principal: true }, { accion: 'rechazar', texto: t.rechazar, libre: !bloqueo }];
    } else if (r.propuesta) {
      texto = t.esperando;
      motivo = no('retirar');
      botones = [{ accion: 'retirar', texto: t.retirar }];
      if (sesion.prueba) botones.push({ accion: 'pruebaAcepta', texto: t.pruebaAcepta }, { accion: 'pruebaRechaza', texto: t.pruebaRechaza });
    } else {
      motivo = no('proponer');
      botones = [{ accion: 'proponer', texto: t.proponer, principal: true }];
    }
    return htmlItem({
      id: 'alianza', icono: '🤝', titulo: t.titulo, descripcion: t.descripcion, detalle: t.detalle(porCiento(ATRACCION_ALIANZA), duracionReal(PREAVISO_ALIANZA)),
      extra: texto ? `<p class="vec-ahora"><b>${texto}</b></p>` : '', motivo: botones.length ? bloqueo ?? motivo : null, botones,
    });
  }

  function htmlLista(e, k) {
    const l = e.locales[k];
    const cat = CATEGORIAS[l.categoria ?? 0];
    const bloqueo = bloqueoDeInterfaz();
    const t = tx.dialogo.carta;
    return `${notaPrueba()}
      <section class="sab-objetivo"><p><b>${escapar(l.nombre)}</b> <span class="categoria-fila">${cat.icono} ${escapar(cat.nombre)}</span></p></section>
      ${sesion.error ? `<p class="aviso" role="alert">${escapar(sesion.error)}</p>` : ''}
      ${sesion.hecho ? `<p class="vec-hecho" role="status">${escapar(sesion.hecho)}${sesion.prueba ? '' : ` <small>${tx.dialogo.confirma}</small>`}</p>` : ''}
      <ul class="sab-lista">
        ${itemMano(e, k, bloqueo)}
        ${itemRecomendar(e, k, bloqueo)}
        ${itemAlianza(e, k, bloqueo)}
        ${htmlItem({ id: 'carta', icono: '🔎', titulo: t.titulo, descripcion: t.descripcion, detalle: tx.dialogo.gratis, botones: [{ accion: 'carta', texto: t.boton }] })}
      </ul>
      <p class="nota sab-pie">${tx.dialogo.pie}</p>
      <div class="botones-dialogo"><button type="button" class="boton secundario" data-vec="cerrar">${tx.dialogo.cerrar} <kbd>Esc</kbd></button></div>`;
  }

  function htmlRomper(e, k) {
    const t = tx.dialogo.alianza;
    return `${notaPrueba()}
      <p class="sab-confirma"><b>${escapar(t.confirmarTitulo(e.locales[k].nombre))}</b></p>
      <p>${t.confirmar(duracionReal(PREAVISO_ALIANZA), duracionReal(ESPERA_ALIANZA))}</p>
      <div class="botones-dialogo">
        <button type="button" class="boton secundario" data-vec="volver" data-foco>${t.mejorNo}</button>
        <button type="button" class="boton principal" data-vec="siRomper">${t.siRomper}</button>
      </div>`;
  }

  function htmlCarta(e, k) {
    const t = tx.dialogo.carta;
    const c = compararCartas(e.locales[e.jugador], e.locales[k]);
    const fila = (p) => {
      const nota = p.diferencia === null ? '' : p.diferencia === 0 ? t.igual
        : p.diferencia < 0 ? t.masBarato(formatearMonedas(-p.diferencia)) : t.masCaro(formatearMonedas(p.diferencia));
      return `<tr><th scope="row">${escapar(p.nombre)}${nota ? `<small>${nota}</small>` : ''}</th><td>🪙 ${formatearMonedas(p.suyo)}</td>
        <td>${p.mio === null ? `<span title="${t.noLoSirvesTitulo}" aria-label="${t.noLoSirvesTitulo}">${t.noLoSirves}</span>` : `🪙 ${formatearMonedas(p.mio)}`}</td></tr>`;
    };
    const tabla = c.platos.length
      ? `<table class="vec-carta"><caption>${escapar(t.cabecera(e.locales[k].nombre))}</caption>
          <thead><tr><th scope="col">${t.plato}</th><th scope="col">${t.suyo}</th><th scope="col">${t.mio}</th></tr></thead>
          <tbody>${c.platos.map(fila).join('')}</tbody>
          <tfoot><tr><th scope="row">${t.media}</th><td>🪙 ${formatearMonedas(c.mediaSuya)}</td><td>${c.mediaMia ? `🪙 ${formatearMonedas(c.mediaMia)}` : t.noLoSirves}</td></tr></tfoot></table>`
      : `<p class="nota">${t.vacia}</p>`;
    return `${notaPrueba()}${tabla}
      ${c.soloMios.length ? `<p class="nota">${escapar(t.soloMios(c.soloMios.join(', ')))}</p>` : ''}
      <p class="nota">${t.nota}</p>
      <div class="botones-dialogo"><button type="button" class="boton secundario" data-vec="volver" data-foco>${tx.dialogo.volver}</button></div>`;
  }

  /** Dibuja el diálogo según su fase. Solo toca el DOM si el HTML ha cambiado, y conserva el foco del botón en que estaba. */
  function pintar({ foco = false } = {}) {
    if (!sesion) return;
    const e = estadoDe(sesion);
    const k = sesion.objetivo;
    if (!vecinoValido(e, k)) { dlg.close(); return; }
    if (sesion.fase === 'romper' && (!relacionCon(e, k).aliado || relacionCon(e, k).fin !== null)) sesion.fase = 'lista'; // la ha roto él antes
    $('vecinos-titulo').textContent = tx.dialogo.titulo(e.locales[k].nombre);
    const html = sesion.fase === 'romper' ? htmlRomper(e, k) : sesion.fase === 'carta' ? htmlCarta(e, k) : htmlLista(e, k);
    if (html === sesion.ultimoHtml && !foco) return;
    const activo = document.activeElement;
    const enCuerpo = cuerpo.contains(activo);
    const conFoco = enCuerpo && activo.dataset?.vec ? `[data-vec="${activo.dataset.vec}"]:not(:disabled)` : null;
    cuerpo.innerHTML = html;
    sesion.ultimoHtml = html;
    if (!foco && !enCuerpo) return;
    const destino = (foco ? cuerpo.querySelector('[data-foco]') : cuerpo.querySelector(conFoco ?? '[data-foco]'))
      ?? cuerpo.querySelector('button.principal:not(:disabled)') ?? cuerpo.querySelector('button:not(:disabled)');
    destino?.focus({ preventScroll: true });
  }

  function abrirDialogo(nueva) {
    if (dlg.open || !vecinoValido(nueva.simulado ?? leerEstado(), nueva.objetivo)) return false;
    sesion = { fase: 'lista', error: '', hecho: '', ultimoHtml: '', prueba: false, simulado: null, ...nueva };
    pintar();
    dlg.showModal();
    pintar({ foco: true }); // el foco, con el diálogo ya abierto
    cuerpo.scrollTop = 0;
    return true;
  }

  /** Abre el diálogo con el local `k` de la calle. Devuelve false si no se puede ofrecer. */
  function abrir(k) {
    return puedeOfrecer(k) && abrirDialogo({ objetivo: k });
  }

  /**
   * Prueba del modo desarrollador: el mismo diálogo con una vecina ficticia y una copia de la partida, que se tira al cerrar.
   * opciones: las de vecinoDePrueba (js/dev/herramientas.js).
   */
  function abrirPrueba(opciones = {}) {
    const { estado, indice } = vecinoDePrueba(leerEstado(), opciones);
    return abrirDialogo({ objetivo: indice, prueba: true, simulado: estado });
  }

  // ---------- Acciones ----------
  /** Lanza una acción (sobre la copia, si es una prueba). quien: el local que la hace, solo en las pruebas. Devuelve el error o null. */
  function lanzar(s, accion, quien = undefined) {
    if (!s.prueba) return ejecutar(accion) ? null : ultimoError() ?? tx.dialogo.noSePudo;
    const e = estadoDe(s);
    const r = aplicarAccion(e, accion, quien ?? e.jugador);
    if (!r.ok) return r.error;
    s.simulado = r.estado;
    return null;
  }

  function hacer(accion, quien = undefined) {
    const s = sesion;
    const error = lanzar(s, accion, quien);
    s.fase = 'lista';
    s.error = error ?? '';
    s.hecho = '';
    if (!error) s.hecho = (quien === undefined ? textoHecho(accion, estadoDe(s)) : null) ?? '';
    if (s.prueba && error) sonido.efecto('error');
    pintar({ foco: true });
    cuerpo.scrollTop = 0;
  }

  /**
   * Echar una mano: abre el minijuego de arreglo del sabotaje del vecino, con su semilla, y al acabar lanza `echarMano`. Sin
   * la fase de menos de la pintura antigrafiti: esa defensa no se ve desde fuera. Si se cierra a medias, se empieza de nuevo.
   */
  function echarUnaMano() {
    const s = sesion;
    const e = estadoDe(s);
    const activo = sabotajeActivo(e.locales[s.objetivo]);
    const juego = SABOTAJES[activo?.id]?.arreglo;
    if (!activo || !juego || !minijuegos) { pintar({ foco: true }); return; }
    const { objetivo } = s;
    const { uid } = activo;
    dlg.close();
    const abierto = minijuegos.abrirArreglo({
      juego,
      opciones: {
        uid, ajeno: true, prueba: s.prueba, variante: activo.id, semilla: activo.semilla ?? 0, antigrafiti: false, progreso: null, nombre: e.locales[objetivo].nombre,
        alTerminar: (resultado) => terminarMano(s, uid, resultado),
        alCerrar: () => {
          ayuda = null;
          if (s.prueba) abrirDialogo({ objetivo, prueba: true, simulado: s.simulado }); // la prueba sigue donde estaba
        },
      },
    });
    if (abierto) ayuda = s.prueba ? null : { objetivo, uid };
    else avisar(tx.minijuego.noSeAbrio, 2500);
  }

  function terminarMano(s, uid, resultado) {
    const t = tx.minijuego;
    const e = estadoDe(s);
    if (sabotajeActivo(e.locales[s.objetivo])?.uid !== uid) return { ok: true, icono: '🤷', titulo: t.yaNoEsta, detalle: t.yaNoEstaDetalle };
    const perfecto = resultado === 'perfecto';
    const error = lanzar(s, { tipo: 'echarMano', objetivo: s.objetivo, uid, resultado: perfecto ? 'perfecto' : 'bien' });
    if (error) return { ok: false, titulo: t.noSePudo, motivo: error, reintentar: /fresca/i.test(error) };
    return {
      ok: true, icono: perfecto ? '🌟' : '🤝', titulo: perfecto ? t.perfecto : t.titulo,
      detalle: t.detalle(e.locales[s.objetivo].nombre, duracionReal(perfecto ? PROTECCION_PERFECTO : PROTECCION)),
    };
  }

  cuerpo.addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-vec]');
    if (!b || b.disabled || !sesion) return;
    const accion = b.dataset.vec;
    const { objetivo } = sesion;
    if (accion === 'cerrar') dlg.close();
    else if (accion === 'mano') echarUnaMano();
    else if (accion === 'recomendar') hacer({ tipo: 'recomendar', objetivo });
    else if (accion === 'siRomper') hacer({ tipo: 'alianza', paso: 'romper', objetivo });
    else if (accion === 'pruebaAcepta' || accion === 'pruebaRechaza') {
      if (sesion.prueba) hacer({ tipo: 'alianza', paso: accion === 'pruebaAcepta' ? 'aceptar' : 'rechazar', objetivo: estadoDe(sesion).jugador }, objetivo);
    } else if (accion === 'romper' || accion === 'carta' || accion === 'volver') {
      sesion.fase = accion === 'volver' ? 'lista' : accion;
      sesion.error = '';
      sesion.hecho = '';
      pintar({ foco: true });
      cuerpo.scrollTop = 0;
    } else hacer({ tipo: 'alianza', paso: accion, objetivo }); // proponer, retirar, aceptar o rechazar
  });
  $('vecinos-cerrar').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => { sesion = null; cuerpo.textContent = ''; });

  // ---------- Avisos de lo que hacen los demás ----------
  const claveAlmacen = () => `${CLAVE_AVISADO}${clave()}`;
  function leerAvisados() {
    try {
      const lista = JSON.parse(almacen.getItem(claveAlmacen()));
      return Array.isArray(lista) ? new Set(lista) : null;
    } catch { return null; }
  }
  function guardarAvisados() {
    avisados = new Set([...avisados].slice(-MAX_AVISADOS));
    try { almacen.setItem(claveAlmacen(), JSON.stringify([...avisados])); } catch { /* sin espacio: se repetirá al recargar */ }
  }

  /** Anuncia una sola vez lo nuevo que te han hecho (una ayuda, una propuesta, cederte el anfitrión…). Solo mira cuando cambia el estado. */
  function revisar() {
    const e = leerEstado();
    if (e === estadoRevisado || !red().enLinea) return;
    estadoRevisado = e;
    const primera = avisados === null && (avisados = leerAvisados()) === null;
    if (primera) avisados = new Set();
    const nuevos = [...avisosDeVecinos(e), ...avisosDeAnfitrion(e), ...(red().retosConfirmados ? avisosDeRetos(e) : [])].filter((a) => !avisados.has(a.clave));
    if (!nuevos.length) return;
    for (const a of nuevos) {
      avisados.add(a.clave);
      if (primera && e.intervalo - a.intervalo > (a.vigencia ?? RECIENTE)) continue;
      registrar(a.texto);
      avisar(a.texto, 5000);
      sonido.efecto(a.sonido);
    }
    guardarAvisados();
  }

  /** Si le estabas echando una mano y ya no hace falta (lo ha arreglado él, o ha caducado), cierra el minijuego y lo dice. */
  function vigilarAyuda() {
    if (!ayuda) return;
    const abierto = minijuegos?.arregloAbierto?.();
    if (!abierto || !abierto.ajeno || abierto.terminado || sabotajeActivo(leerEstado().locales[ayuda.objetivo])?.uid === ayuda.uid) return;
    ayuda = null;
    minijuegos.cerrarArreglo();
    avisar(tx.minijuego.yaNoEstaAviso, 3500);
  }

  return {
    abrir,
    abrirPrueba,
    puedeOfrecer,
    /** Otra partida (la real, una calle o la de pruebas): se vuelve a mirar qué estaba ya anunciado. */
    reiniciar() {
      avisados = null;
      estadoRevisado = null;
      if (dlg.open) dlg.close();
    },
    /** Se llama en cada fotograma: avisos nuevos, ayuda que ya no hace falta y esperas del diálogo. */
    actualizar() {
      revisar();
      vigilarAyuda();
      if (sesion && dlg.open && performance.now() - ultimoRefresco > 400) {
        ultimoRefresco = performance.now();
        pintar();
      }
    },
  };
}
