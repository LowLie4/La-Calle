// Diálogo «Ceder el anfitrión» (docs/sabotaje.md, sección 17): elegir a otro jugador de la calle y confirmarlo. Se abre desde la
// pestaña Calle → «Reglas de la calle»; también, con una vecina ficticia, desde el modo desarrollador.
//
// Es un diálogo aparte, y no una lista dentro de la pestaña, porque la pestaña se redibuja cada pocos segundos y se perdería lo
// elegido. Como en panelVecinos.js, aquí solo se pregunta al motor y se lanza la acción por `ejecutar`; los nombres, escapados.
import { T } from '../textos.js';
import { escapar } from './paneles.js';
import { aplicarAccion } from '../sim/acciones.js';
import { ESPERA_CESION, candidatosAnfitrion, motivoNoCeder } from '../sim/anfitrion.js';
import { vecinoDePrueba } from '../dev/herramientas.js';
import { duracionReal } from './textosSabotajes.js';
import { avisosDeAnfitrion, estadoAnfitrion } from './textosAnfitrion.js';

const tx = T.anfitrion;

/** ctx: { $, leerEstado, ejecutar, ultimoError, red() → { enLinea, servidorAntiguo, sinCeder, sinRed }, sonido }. */
export function crearPanelAnfitrion({ $, leerEstado, ejecutar, ultimoError, red, sonido }) {
  const dlg = $('anfitrion');
  const cuerpo = $('anfitrion-cuerpo');
  let sesion = null; // diálogo abierto: { fase: 'lista' | 'confirmar' | 'hecho', elegido, error, prueba, simulado, ultimoHtml }
  let ultimoRefresco = 0;

  const estadoDe = (s) => {
    if (!s.prueba) return leerEstado();
    s.simulado.intervalo = Math.max(s.simulado.intervalo, leerEstado().intervalo); // el tiempo pasa también en la prueba
    return s.simulado;
  };

  /** Lo que impide ceder a nadie ahora mismo, según la interfaz, o null. */
  function bloqueoDeInterfaz(s) {
    if (s.prueba) return null;
    const r = red();
    if (r.servidorAntiguo || r.sinCeder) return tx.servidorAntiguo;
    return r.sinRed ? tx.sinRed : null;
  }
  const motivoDe = (s, k) => {
    const e = estadoDe(s);
    return bloqueoDeInterfaz(s) ?? motivoNoCeder(e, e.jugador, k, e.intervalo);
  };

  // ---------- Dibujo ----------
  function htmlLista(e) {
    const filas = candidatosAnfitrion(e).map((k) => {
      const motivo = motivoDe(sesion, k);
      return `<li class="sab-item${motivo ? ' bloqueado' : ''}">
        <span class="sab-icono" aria-hidden="true">👤</span>
        <div class="sab-texto"><h3>${escapar(e.locales[k].nombre)}</h3>
          ${motivo ? `<p class="sab-motivo" id="anf-motivo-${k}">${escapar(motivo)}</p>` : ''}</div>
        <button type="button" class="boton principal" data-anf="elegir" data-local="${k}" aria-label="${escapar(tx.elegirA(e.locales[k].nombre))}"
          ${motivo ? `disabled aria-describedby="anf-motivo-${k}"` : ''}>${tx.elegir}</button>
      </li>`;
    }).join('');
    return `<p>${tx.explicacion}</p>
      ${filas ? `<ul class="sab-lista">${filas}</ul>` : `<p class="nota">${tx.sinCandidatos}</p>`}
      <div class="botones-dialogo"><button type="button" class="boton secundario" data-anf="cerrar">${tx.cerrar} <kbd>Esc</kbd></button></div>`;
  }

  function htmlConfirmar(e) {
    const motivo = motivoDe(sesion, sesion.elegido);
    return `<p class="sab-confirma"><b>${escapar(tx.confirmarTitulo(e.locales[sesion.elegido].nombre))}</b></p>
      <p>${tx.confirmar(duracionReal(ESPERA_CESION))}</p>
      ${motivo ? `<p class="sab-alerta" role="alert">${escapar(motivo)}</p>` : ''}
      <div class="botones-dialogo">
        <button type="button" class="boton secundario" data-anf="volver" data-foco>${tx.mejorNo}</button>
        <button type="button" class="boton principal" data-anf="ceder" ${motivo ? 'disabled' : ''}>${tx.siCeder}</button>
      </div>`;
  }

  function htmlHecho(e) {
    const nombre = e.locales[sesion.elegido].nombre;
    const aviso = sesion.prueba ? avisosDeAnfitrion({ ...e, jugador: sesion.elegido })[0] : null;
    return `<div class="sab-resultado hecho" role="status"><p class="sab-resultado-icono" aria-hidden="true">👑</p>
        <h3>${escapar(tx.hecho(nombre))}</h3>${sesion.prueba ? '' : `<p>${tx.confirma}</p>`}</div>
      ${aviso ? `<p class="nota">${escapar(tx.pruebaAviso(nombre, aviso.texto))}</p>` : ''}
      <div class="botones-dialogo"><button type="button" class="boton principal" data-anf="cerrar" data-foco>${tx.cerrar}</button></div>`;
  }

  /** Dibuja el diálogo según su fase. Solo toca el DOM si el HTML ha cambiado, y conserva el foco del botón en que estaba. */
  function pintar({ foco = false } = {}) {
    if (!sesion) return;
    const e = estadoDe(sesion);
    if (sesion.fase !== 'hecho' && !estadoAnfitrion(e).eres) { dlg.close(); return; } // lo ha cedido desde otro dispositivo
    const html = (sesion.prueba ? `<p class="sab-prueba" role="note">${tx.prueba}</p>` : '')
      + (sesion.error ? `<p class="sab-alerta" role="alert">${escapar(sesion.error)}</p>` : '')
      + (sesion.fase === 'confirmar' ? htmlConfirmar(e) : sesion.fase === 'hecho' ? htmlHecho(e) : htmlLista(e));
    if (html === sesion.ultimoHtml && !foco) return;
    const activo = document.activeElement;
    const enCuerpo = cuerpo.contains(activo);
    const conFoco = enCuerpo && activo.dataset?.anf
      ? `[data-anf="${activo.dataset.anf}"]${activo.dataset.local ? `[data-local="${activo.dataset.local}"]` : ''}:not(:disabled)` : '[data-foco]';
    cuerpo.innerHTML = html;
    sesion.ultimoHtml = html;
    if (!foco && !enCuerpo) return;
    const destino = cuerpo.querySelector(foco ? '[data-foco]' : conFoco)
      ?? cuerpo.querySelector('button.principal:not(:disabled)') ?? cuerpo.querySelector('button:not(:disabled)');
    destino?.focus({ preventScroll: true });
  }

  function abrirDialogo(nueva) {
    if (dlg.open || !estadoAnfitrion(nueva.simulado ?? leerEstado()).eres) return false;
    sesion = { fase: 'lista', elegido: null, error: '', prueba: false, simulado: null, ultimoHtml: '', ...nueva };
    $('anfitrion-titulo').textContent = tx.titulo;
    pintar();
    dlg.showModal();
    pintar({ foco: true }); // el foco, con el diálogo ya abierto
    cuerpo.scrollTop = 0;
    return true;
  }

  function ceder() {
    const s = sesion;
    const accion = { tipo: 'cederAnfitrion', objetivo: s.elegido };
    let error = bloqueoDeInterfaz(s);
    if (!error && s.prueba) {
      const r = aplicarAccion(estadoDe(s), accion);
      if (r.ok) s.simulado = r.estado;
      else { error = r.error; sonido.efecto('error'); }
    } else if (!error && !ejecutar(accion)) error = ultimoError() ?? tx.noSePudo;
    s.fase = error ? 'lista' : 'hecho';
    s.error = error ?? '';
    pintar({ foco: true });
  }

  cuerpo.addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-anf]');
    if (!b || b.disabled || !sesion) return;
    const accion = b.dataset.anf;
    if (accion === 'cerrar') { dlg.close(); return; }
    if (accion === 'ceder') { ceder(); return; }
    sesion.fase = accion === 'elegir' ? 'confirmar' : 'lista';
    sesion.elegido = accion === 'elegir' ? Number(b.dataset.local) : null;
    sesion.error = '';
    pintar({ foco: true });
  });
  $('anfitrion-cerrar').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => { sesion = null; cuerpo.textContent = ''; });

  return {
    /** Abre el diálogo en la calle de verdad. Devuelve false si no eres el anfitrión o no juegas con amigos. */
    abrir: () => Boolean(red().enLinea) && abrirDialogo({}),
    /** Prueba del modo desarrollador: con una vecina ficticia y una copia de la partida, que se tira al cerrar. */
    abrirPrueba: () => abrirDialogo({ prueba: true, simulado: vecinoDePrueba(leerEstado()).estado }),
    /** Al cambiar de partida. */
    reiniciar() { if (dlg.open) dlg.close(); },
    /** Se llama en cada fotograma: pone al día las esperas del diálogo. */
    actualizar() {
      if (!sesion || !dlg.open || performance.now() - ultimoRefresco <= 400) return;
      ultimoRefresco = performance.now();
      pintar();
    },
  };
}
