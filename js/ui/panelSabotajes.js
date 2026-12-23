// Interfaz de los sabotajes (fase S2 de docs/sabotaje.md, secciones 6.1 y 6.2):
//  · el diálogo «Gastar una broma» (con un vecino humano de la calle, o con uno ficticio desde el modo desarrollador),
//  · el aviso del HUD y el diálogo de arreglo de quien recibe una broma (pagando, o jugando el minijuego de arreglo, que es gratis),
//  · y el aviso emergente al recibir una (anónimo, salvo que el dato `de` diga quién fue: solo existe con cámara).
//
// La simulación y el servidor no se tocan: aquí solo se pregunta (`motivoNoSabotear`, `costeSabotaje`…, que no mutan nada)
// y se lanzan acciones por `ejecutar`, que las envía al servidor como cualquier otra. Todo el texto de los vecinos
// (nombres) entra escapado.
//
// S3 añade el minijuego de limpieza (mancha y basura): ver `opcionesDeArreglo` y `jugarArreglo`. Su avance, si se cierra a
// medias, se guarda en memoria por sabotaje (`progresos`), no en la partida: la simulación no se entera.
import { T } from '../textos.js';
import { escapar } from './paneles.js';
import { aplicarAccion } from '../sim/acciones.js';
import {
  motivoNoSabotear, costeSabotaje, costeArreglo, sabotajeActivo, defensaLista, sabotajesPermitidos, malaFama, admiteSabotajes,
} from '../sim/sabotajes.js';
import { SABOTAJES, MAX_ENVIADOS, VENTANA, ESPERA_TIPO, PROTECCION, PROTECCION_PERFECTO, MALA_FAMA_SUMA, MALA_FAMA_VETO } from '../sim/datos/sabotajes.js';
import { DEFENSAS } from '../sim/datos/defensas.js';
import { ARREGLOS_UI } from './minijuegos/arreglos/index.js';
import { datosNegocio } from '../sim/datos/negocios.js';
import { msDesdeIntervalo } from '../sim/tiempo.js';
import { formatearMonedas } from '../formato.js';
import { vecinoDePrueba } from '../dev/herramientas.js';
import {
  IDS_SABOTAJES_LISTOS, GRUPOS_SABOTAJES, datosUi, explicarMotivo, MOTIVOS_UI, duracionReal, cuentaAtras, textoResultado,
} from './textosSabotajes.js';

const tx = T.sabotaje;
const MAX_AVISO_FRUSTRADO = 288; // intervalos: una alarma que saltó hace más de un día ya no es noticia
const CLAVE_AVISADO = 'la-calle:sabotaje-avisado:'; // + la calle (o «solo» o «desarrollo»): último uid anunciado

/** Nombre de un local por su índice, o un nombre genérico si ya no está. */
const nombreDe = (estado, k) => estado.locales[k]?.nombre ?? tx.vecino;

/**
 * Formas de arreglar un sabotaje, en el orden en que se ofrecen: { modo, coste, … }.
 *
 * Si existe el minijuego de arreglo del sabotaje (`ARREGLOS_UI`: en S3, `limpieza` para mancha y basura; S4 añade `espantar`,
 * `desmentir`, `rueda` y `cables`), primero va `{ modo: 'minijuego', juego, coste: 0, variante, antigrafiti }`: gratis, abre
 * `controlador.abrirArreglo(...)` y, al acabar, lanza `arreglarSabotaje` con `modo: 'minijuego'` y su resultado
 * ('bien' | 'perfecto'). Pagar se queda siempre como alternativa (y como única opción si no hay minijuego).
 * `antigrafiti`: con la pintura antigrafiti, el minijuego tiene una fase menos (las manchas duran la mitad).
 */
export function opcionesDeArreglo(local, activo, intervalo) {
  const lista = [];
  const juego = SABOTAJES[activo?.id]?.arreglo;
  if (typeof juego === 'string' && Object.hasOwn(ARREGLOS_UI, juego)) {
    const antigrafiti = local?.defensas?.antigrafiti === true && DEFENSAS.antigrafiti.mitad.includes(activo.id);
    lista.push({ modo: 'minijuego', juego, coste: 0, variante: activo.id, antigrafiti });
  }
  lista.push({ modo: 'pagar', coste: costeArreglo(local, intervalo) });
  return lista;
}

/** Resumen de lo que se ve en la fachada de un local para decidir una broma: [{ id, icono, texto }]. */
export function defensasVisibles(local, intervalo) {
  const lista = [];
  if (defensaLista(local, 'videocamara', intervalo)) lista.push({ id: 'videocamara', icono: '📹', texto: tx.dialogo.camara });
  if (defensaLista(local, 'alarma', intervalo)) lista.push({ id: 'alarma', icono: '🚨', texto: tx.dialogo.alarma });
  if (defensaLista(local, 'vigilante', intervalo)) lista.push({ id: 'vigilante', icono: '💂', texto: tx.dialogo.vigilante });
  return lista;
}

/**
 * ctx: {
 *   $ (getElementById), almacen (tipo localStorage), leerEstado() → estado, ejecutar(accion) → ¿bien?, ultimoError() → texto | null,
 *   red() → { enLinea, servidorAntiguo, sinRed }, clave() → «id de la calle» | «solo» | «desarrollo», avisar(texto, ms),
 *   registrar(texto), sonido, ahora() → ms del reloj del juego,
 *   minijuegos: el controlador de js/ui/minijuegos/controlador.js (con `abrirArreglo`), si no, solo se puede pagar
 * }
 */
export function crearPanelSabotajes(ctx) {
  const { $, almacen, leerEstado, ejecutar, ultimoError, red, clave, avisar, registrar, sonido, ahora, minijuegos = null } = ctx;
  const dlg = $('sabotear');
  const cuerpo = $('sabotear-cuerpo');
  const arreglo = $('arreglo-sabotaje');
  const cuerpoArreglo = $('arreglo-cuerpo');
  const aviso = $('aviso-sabotaje');
  let sesion = null; // diálogo de sabotear abierto: { objetivo, prueba, simulado, fase, elegido, resultado, error, ultimoHtml }
  let htmlArreglo = '';
  const progresos = new Map(); // uid del sabotaje → avance guardado del minijuego de arreglo (en memoria: solo este navegador)
  let uidAviso = null; // uid del sabotaje que pinta el aviso del HUD
  let avisado = 0; // último uid anunciado a su víctima
  let restoPintado = null; // cuenta atrás que pintó por última vez el diálogo de arreglo
  let ultimoRefresco = 0; // ms reales del último repintado del diálogo de sabotear (como mucho, dos veces por segundo)

  // ---------- Quién puede recibir una broma y qué se puede hacer ahora ----------
  const yoDe = (e) => e.locales[e.jugador];

  /** ¿Se puede ofrecer «Gastar una broma» con el local k? Solo con otra persona, en una calle con amigos y servidor al día. */
  function puedeOfrecer(k) {
    const e = leerEstado();
    const l = e.locales[k];
    const r = red();
    // Un comercio no gasta bromas ni las recibe (admiteSabotajes), ni como bromista ni como víctima.
    return Boolean(r.enLinea) && !r.servidorAntiguo && Boolean(l) && !l.bot && k !== e.jugador
      && admiteSabotajes(l) && admiteSabotajes(e.locales[e.jugador]);
  }

  /** Lo que apaga todos los botones antes de preguntarle al motor (solo con la calle de verdad). */
  function bloqueoDeInterfaz() {
    const r = red();
    if (r.servidorAntiguo) return MOTIVOS_UI.servidorAntiguo;
    if (r.sinRed) return MOTIVOS_UI.sinRed;
    return null;
  }

  // ---------- Diálogo «Gastar una broma» ----------
  const estadoDe = () => {
    if (!sesion) return leerEstado();
    if (sesion.prueba) sesion.simulado.intervalo = leerEstado().intervalo; // el tiempo pasa también en la prueba
    return sesion.prueba ? sesion.simulado : leerEstado();
  };

  function htmlDefensas(victima, i) {
    const lista = defensasVisibles(victima, i);
    if (!lista.length) return `<p class="nota">${tx.dialogo.sinDefensas}</p>`;
    return `<ul class="sab-defensas" aria-label="${escapar(tx.dialogo.defensasVisibles)}">${lista.map((d) => `<li class="sab-defensa sab-defensa-${d.id}"><span aria-hidden="true">${d.icono}</span> ${escapar(d.texto)}</li>`).join('')}</ul>`;
  }

  function htmlItem(e, k, id) {
    const i = e.intervalo;
    const d = datosUi(id);
    const motivo = (sesion.prueba ? null : bloqueoDeInterfaz()) ?? motivoNoSabotear(e, e.jugador, k, id, i);
    const { coste, revancha } = costeSabotaje(e, e.jugador, k, id, i);
    const por = motivo ? explicarMotivo(motivo, { sabotaje: id }) : null;
    const etiqueta = motivo ? `${d.nombre}: ${por.texto}` : `${tx.dialogo.elegir}: ${d.nombre}, ${formatearMonedas(coste)} monedas`;
    return `<li class="sab-item${motivo ? ' bloqueado' : ''}" data-sabotaje="${escapar(id)}">
      <span class="sab-icono" aria-hidden="true">${d.icono}</span>
      <div class="sab-texto">
        <h3>${escapar(d.nombre)}${revancha ? ` <span class="etiqueta revancha">${tx.dialogo.revancha}</span>` : ''}</h3>
        <p>${escapar(d.descripcion)}</p>
        <small>${tx.dialogo.dura(duracionReal(d.dura))} · ${tx.dialogo.repetir(duracionReal(ESPERA_TIPO))}</small>
        ${por ? `<p class="sab-motivo" id="sab-motivo-${escapar(id)}"><span aria-hidden="true">${por.icono}</span> <b>${escapar(por.texto)}</b>${por.ayuda ? ` <small>${escapar(por.ayuda)}</small>` : ''}</p>` : ''}
      </div>
      <button type="button" class="boton comprar" data-sab="elegir" data-id="${escapar(id)}" ${motivo ? 'disabled' : ''}
        ${motivo ? `aria-describedby="sab-motivo-${escapar(id)}"` : ''} aria-label="${escapar(etiqueta)}">
        <small>${tx.dialogo.elegir}</small><b>🪙 ${formatearMonedas(coste)}</b></button>
    </li>`;
  }

  /** Un apartado del diálogo (fachada, sala, papeleo): su título y sus bromas. Vacío si no hay ninguna lista en él. */
  function htmlGrupo(e, k, grupo) {
    const ids = IDS_SABOTAJES_LISTOS.filter((id) => datosUi(id).grupo === grupo);
    if (!ids.length) return '';
    return `<section class="sab-grupo" aria-labelledby="sab-grupo-${grupo}">
      <h3 class="sab-grupo-titulo" id="sab-grupo-${grupo}">${escapar(tx.dialogo.grupos[grupo])}</h3>
      <ul class="sab-lista">${ids.map((id) => htmlItem(e, k, id)).join('')}</ul>
    </section>`;
  }

  function htmlLista(e, k) {
    const victima = e.locales[k];
    const yo = yoDe(e);
    const cat = datosNegocio(victima).categorias[victima.categoria ?? 0];
    const enviadas = (yo.sabotajes?.enviados ?? []).filter((x) => x.intervalo > e.intervalo - VENTANA).length;
    const mf = malaFama(yo, e.intervalo);
    return `${sesion.prueba ? `<p class="sab-prueba" role="note">${tx.dialogo.prueba}</p>` : ''}
      <section class="sab-objetivo" aria-label="${escapar(tx.dialogo.objetivo)}">
        <p><b>${escapar(victima.nombre)}</b> <span class="categoria-fila">${cat.icono} ${escapar(cat.nombre)}</span></p>
        ${htmlDefensas(victima, e.intervalo)}
      </section>
      ${sesion.error ? `<p class="aviso" role="alert">${escapar(sesion.error)}</p>` : ''}
      ${GRUPOS_SABOTAJES.map((g) => htmlGrupo(e, k, g)).join('')}
      <p class="nota sab-pie">${tx.dialogo.topes(enviadas, MAX_ENVIADOS, duracionReal(VENTANA))}${mf > 0 ? ` ${tx.dialogo.tuMalaFama(mf)}` : ''}</p>
      <p class="nota sab-pie">${tx.dialogo.avisoNotara}</p>
      <div class="botones-dialogo"><button type="button" class="boton secundario" data-sab="cerrar">${tx.dialogo.cerrar} <kbd>Esc</kbd></button></div>`;
  }

  function htmlConfirmar(e, k) {
    const victima = e.locales[k];
    const id = sesion.elegido;
    const d = datosUi(id);
    const { coste, revancha } = costeSabotaje(e, e.jugador, k, id, e.intervalo);
    const alarma = defensaLista(victima, 'alarma', e.intervalo);
    const camara = defensaLista(victima, 'videocamara', e.intervalo);
    const humanos = e.locales.filter((l) => !l.bot).length;
    return `${sesion.prueba ? `<p class="sab-prueba" role="note">${tx.dialogo.prueba}</p>` : ''}
      <p class="sab-confirma">${tx.dialogo.confirmar(escapar(d.nombre), escapar(victima.nombre), formatearMonedas(coste), d.icono)}${revancha ? ` ${tx.dialogo.esRevancha}` : ''}</p>
      ${camara ? `<p class="sab-alerta" role="alert">${tx.dialogo.alertaCamara(MALA_FAMA_SUMA, MALA_FAMA_VETO)}</p>` : ''}
      ${alarma ? `<p class="sab-alerta suave">${tx.dialogo.alertaAlarma}</p>` : ''}
      <ul class="ayuda sab-reglas">
        <li>${tx.dialogo.noSeDevuelve}</li>
        <li>${tx.dialogo.avisoNotara}</li>
        ${humanos <= 2 ? `<li>${tx.dialogo.soisDos}</li>` : ''}
      </ul>
      <div class="botones-dialogo">
        <button type="button" class="boton secundario" data-sab="volver" data-foco>${tx.dialogo.mejorNo}</button>
        <button type="button" class="boton principal" data-sab="confirmar">${tx.dialogo.siGastar(formatearMonedas(coste))}</button>
      </div>`;
  }

  function htmlResultado() {
    const r = sesion.resultado;
    return `${sesion.prueba ? `<p class="sab-prueba" role="note">${tx.dialogo.prueba}</p>` : ''}
      <div class="sab-resultado ${r.tipo}" role="status">
        <p class="sab-resultado-icono" aria-hidden="true">${r.icono}</p>
        <h3>${escapar(r.titulo)}</h3>
        <p>${escapar(r.detalle)}</p>
        ${sesion.prueba ? '' : `<p class="nota">${tx.dialogo.loConfirmaElServidor}</p>`}
      </div>
      <div class="botones-dialogo"><button type="button" class="boton principal" data-sab="cerrar" data-foco>${tx.dialogo.cerrar}</button></div>`;
  }

  /** Dibuja el diálogo según su fase. Solo toca el DOM si el HTML ha cambiado, y conserva el foco del botón en que estaba. */
  function pintar({ foco = false } = {}) {
    if (!sesion) return;
    const e = estadoDe();
    if (!e.locales[sesion.objetivo]) { dlg.close(); return; }
    $('sabotear-titulo').textContent = tx.dialogo.titulo(e.locales[sesion.objetivo].nombre);
    const html = sesion.fase === 'confirmar' ? htmlConfirmar(e, sesion.objetivo) : sesion.fase === 'resultado' ? htmlResultado() : htmlLista(e, sesion.objetivo);
    if (html === sesion.ultimoHtml && !foco) return;
    const activo = document.activeElement;
    const conFoco = cuerpo.contains(activo) && activo.dataset?.sab ? `[data-sab="${activo.dataset.sab}"]${activo.dataset.id ? `[data-id="${activo.dataset.id}"]` : ''}` : null;
    cuerpo.innerHTML = html;
    sesion.ultimoHtml = html;
    if (foco) {
      (cuerpo.querySelector('[data-foco]') ?? cuerpo.querySelector('button[data-sab="elegir"]:not(:disabled)') ?? cuerpo.querySelector('button'))?.focus({ preventScroll: true });
    } else if (conFoco) cuerpo.querySelector(conFoco)?.focus({ preventScroll: true });
  }

  function abrirDialogo(nueva) {
    if (dlg.open) return false;
    sesion = { fase: 'lista', elegido: null, resultado: null, error: '', ultimoHtml: '', prueba: false, simulado: null, ...nueva };
    pintar({ foco: true });
    dlg.showModal();
    cuerpo.scrollTop = 0;
    dlg.scrollTop = 0;
    return true;
  }

  /** Abre el diálogo con el local `k` de la calle (un vecino humano). Devuelve false si no se puede ofrecer. */
  function abrir(k) {
    if (!puedeOfrecer(k)) return false;
    return abrirDialogo({ objetivo: k });
  }

  /**
   * Prueba del modo desarrollador: el mismo diálogo con un vecino humano ficticio y una copia de la partida. Lo que se
   * «hace» se aplica a la copia (así se ven los rechazos y los resultados) y se tira al cerrar: nada llega al servidor.
   */
  function abrirPrueba(opciones = {}) {
    const { estado, indice } = vecinoDePrueba(leerEstado(), opciones);
    return abrirDialogo({ objetivo: indice, prueba: true, simulado: estado });
  }

  function confirmar() {
    const accion = { tipo: 'sabotear', objetivo: sesion.objetivo, sabotaje: sesion.elegido };
    let error = null;
    if (sesion.prueba) {
      const r = aplicarAccion(sesion.simulado, accion);
      if (r.ok) sesion.simulado = r.estado; else error = r.error;
    } else if (!ejecutar(accion)) error = ultimoError() ?? tx.dialogo.noSePudo;
    if (error) {
      sesion.fase = 'lista';
      sesion.error = error;
      sonido.efecto('error');
      pintar({ foco: true });
      return;
    }
    const e = estadoDe();
    const envio = (yoDe(e).sabotajes?.enviados ?? []).at(-1);
    sesion.resultado = textoResultado(envio, nombreDe(e, sesion.objetivo));
    sesion.fase = 'resultado';
    sesion.error = '';
    sonido.efecto(envio && envio.resultado !== 'frustrado' ? 'cobro' : 'error');
    pintar({ foco: true });
  }

  cuerpo.addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-sab]');
    if (!b || b.disabled || !sesion) return;
    const accion = b.dataset.sab;
    if (accion === 'cerrar') dlg.close();
    else if (accion === 'elegir') {
      sesion.elegido = b.dataset.id;
      sesion.error = '';
      sesion.fase = 'confirmar';
      pintar({ foco: true });
    } else if (accion === 'volver') {
      sesion.fase = 'lista';
      pintar({ foco: true });
    } else if (accion === 'confirmar') confirmar();
  });
  $('sabotear-cerrar').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => { sesion = null; cuerpo.textContent = ''; });

  // ---------- Quien recibe: aviso del HUD y arreglo ----------
  function textoAutor(e, activo) {
    return activo.de === undefined ? tx.anonimo : tx.grabado(nombreDe(e, activo.de));
  }

  /** Pinta el aviso del HUD (y la cuenta atrás de los dos diálogos). Barato: solo toca el DOM si cambia algo. */
  function actualizarAviso(ms) {
    const e = leerEstado();
    const yo = yoDe(e);
    const activo = yo.bot ? null : sabotajeActivo(yo);
    const ui = activo && sabotajesPermitidos(e) ? datosUi(activo.id) : null;
    // El avance guardado de un sabotaje que ya no está (arreglado, caducado o de otra partida) se tira.
    for (const uid of [...progresos.keys()]) if (uid !== activo?.uid) progresos.delete(uid);
    if (!ui) {
      if (!aviso.hidden) aviso.hidden = true;
      uidAviso = null;
      if (arreglo.open) arreglo.close();
      cerrarMinijuegoDe(null);
      return;
    }
    cerrarMinijuegoDe(activo.uid);
    const resto = cuentaAtras(msDesdeIntervalo(e.intervalo + activo.queda) - ms);
    if (uidAviso !== activo.uid) {
      uidAviso = activo.uid;
      aviso.innerHTML = `<span aria-hidden="true">${ui.icono}</span> <span class="aviso-texto">${escapar(ui.victima)}</span> <span class="aviso-cuenta"></span>`;
      aviso.title = tx.aviso.titulo;
      aviso.setAttribute('aria-label', tx.aviso.etiqueta(ui.victima));
    }
    aviso.hidden = false;
    const cuenta = aviso.querySelector('.aviso-cuenta');
    if (cuenta && cuenta.textContent !== resto) cuenta.textContent = resto;
    if (arreglo.open && resto !== restoPintado) { restoPintado = resto; pintarArreglo(resto); }
  }

  /** Si hay un minijuego de arreglo abierto de un sabotaje que ya no es `uid` (o no hay ninguno), lo cierra y lo dice. */
  function cerrarMinijuegoDe(uid) {
    const abierto = minijuegos?.arregloAbierto?.();
    // (con el resultado a la vista no se cierra, y el de un vecino es cosa de panelVecinos.js)
    if (!abierto || abierto.prueba || abierto.ajeno || abierto.terminado || abierto.uid === uid) return;
    minijuegos.cerrarArreglo();
    avisar(tx.arreglo.yaNoEstaAviso, 3500);
  }

  function htmlArregloDe(e, resto) {
    const yo = yoDe(e);
    const activo = sabotajeActivo(yo);
    const ui = datosUi(activo.id);
    const opciones = opcionesDeArreglo(yo, activo, e.intervalo);
    const pagar = opciones.find((o) => o.modo === 'pagar');
    const juego = minijuegos ? opciones.find((o) => o.modo === 'minijuego') : null;
    const falta = pagar.coste - yo.dinero;
    const avance = juego ? progresos.get(activo.uid) : null;
    const pct = avance ? Math.max(1, Math.min(99, Math.round((Number(avance.fraccion) || 0) * 100))) : 0;
    const itemJuego = juego
      ? `<li class="sab-minijuego"><b>${tx.arreglo.minijuego}</b><br><small>${tx.arreglo.minijuegoDetalle(duracionReal(PROTECCION))}</small>${avance ? `<br><small>${tx.arreglo.ayudaGuardado(pct)}</small>` : ''}</li>`
      : '';
    const esResena = activo.id === 'resena_falsa';
    return `<p class="arreglo-quien"><span aria-hidden="true">${ui.icono}</span> <b>${escapar(ui.victima)}</b></p>
      <p class="nota">${escapar(textoAutor(e, activo))}</p>
      <p>${escapar(SABOTAJES[activo.id].descripcion)}</p>
      <dl class="datos">
        <dt>${tx.arreglo.queda}</dt><dd>${escapar(resto)}</dd>
        <dt>${tx.arreglo.sale}</dt><dd>${escapar(ui.arreglo)}</dd>
      </dl>
      <p class="nota">${tx.arreglo.caduca}</p>
      <ul class="sab-opciones">
        <li><b>${esResena ? tx.arreglo.desmentir : tx.arreglo.pagar}</b> · 🪙 ${formatearMonedas(pagar.coste)}<br>
          <small>${tx.arreglo.pagarDetalle(duracionReal(PROTECCION))}</small></li>
        ${itemJuego}
      </ul>
      <p id="arreglo-error" class="aviso" role="alert" hidden></p>
      <div class="botones-dialogo">
        <button type="button" class="boton secundario" data-arreglo="luego">${tx.arreglo.luego}</button>
        ${juego ? `<button type="button" class="boton principal" data-arreglo="limpiar">${avance ? tx.arreglo.seguir(ui.jugar, pct) : ui.jugar}</button>` : ''}
        <button type="button" class="boton ${juego ? 'secundario' : 'principal'} comprar" data-arreglo="pagar" ${falta > 0 ? 'disabled' : ''}>
          <small>${falta > 0 ? tx.arreglo.faltan(formatearMonedas(falta)) : tx.arreglo.pagarBoton}</small><b>🪙 ${formatearMonedas(pagar.coste)}</b></button>
      </div>`;
  }

  function pintarArreglo(resto) {
    const e = leerEstado();
    if (!sabotajeActivo(yoDe(e))) { arreglo.close(); return; }
    const html = htmlArregloDe(e, resto);
    if (html === htmlArreglo) return;
    const activo = document.activeElement;
    const conFoco = cuerpoArreglo.contains(activo) && activo.dataset?.arreglo ? `[data-arreglo="${activo.dataset.arreglo}"]` : null;
    cuerpoArreglo.innerHTML = html;
    htmlArreglo = html;
    if (conFoco) cuerpoArreglo.querySelector(conFoco)?.focus({ preventScroll: true });
  }

  /** Abre el diálogo de arreglo del sabotaje activo (lo pide el aviso del HUD). */
  function abrirArreglo() {
    const e = leerEstado();
    if (!sabotajeActivo(yoDe(e)) || arreglo.open || document.querySelector('dialog[open]')) return false;
    htmlArreglo = '';
    restoPintado = null;
    actualizarAviso(ahora());
    pintarArreglo(aviso.querySelector('.aviso-cuenta')?.textContent ?? '');
    arreglo.showModal();
    (cuerpoArreglo.querySelector('button[data-arreglo="limpiar"]') ?? cuerpoArreglo.querySelector('button[data-arreglo="pagar"]:not(:disabled)') ?? cuerpoArreglo.querySelector('button'))?.focus();
    return true;
  }

  function pagarArreglo() {
    const e = leerEstado();
    const activo = sabotajeActivo(yoDe(e));
    if (!activo) { arreglo.close(); return; }
    if (ejecutar({ tipo: 'arreglarSabotaje', uid: activo.uid, modo: 'pagar' })) {
      arreglo.close();
      avisar(tx.arreglo.hecho, 3000);
      return;
    }
    const caja = $('arreglo-error');
    caja.textContent = ultimoError() ?? tx.dialogo.noSePudo;
    caja.hidden = false;
    sonido.efecto('error');
  }

  /**
   * Abre el minijuego de arreglo del sabotaje activo (cierra antes el diálogo de arreglo). Al acabar, lanza `arreglarSabotaje`
   * con su resultado; si se cierra a medias, guarda el avance para retomarlo. Nunca hay dinero de por medio.
   */
  function jugarArreglo() {
    const e = leerEstado();
    const yo = yoDe(e);
    const activo = sabotajeActivo(yo);
    const opcion = activo ? opcionesDeArreglo(yo, activo, e.intervalo).find((o) => o.modo === 'minijuego') : null;
    if (!activo || !opcion || !minijuegos) { arreglo.close(); return; }
    const uid = activo.uid;
    arreglo.close();
    const abierto = minijuegos.abrirArreglo({
      juego: opcion.juego,
      opciones: {
        uid,
        variante: opcion.variante,
        semilla: activo.semilla ?? 0,
        antigrafiti: opcion.antigrafiti,
        progreso: progresos.get(uid) ?? null,
        nombre: yo.nombre,
        alGuardar: (avance) => { if (leerEstado() && sabotajeActivo(yoDe(leerEstado()))?.uid === uid) progresos.set(uid, avance); },
        alTerminar: (resultado) => terminarArreglo(uid, resultado),
      },
    });
    if (!abierto) avisar(tx.arreglo.noSePudo, 2500);
  }

  /** El minijuego acabó: se aplica el arreglo en la simulación y se devuelve qué enseñar en el panel de resultado. */
  function terminarArreglo(uid, resultado) {
    const e = leerEstado();
    const activo = sabotajeActivo(yoDe(e));
    if (!activo || activo.uid !== uid) {
      progresos.delete(uid);
      return { ok: true, icono: '🤷', titulo: tx.arreglo.yaNoEsta, detalle: tx.arreglo.yaNoEstaDetalle };
    }
    const perfecto = resultado === 'perfecto';
    if (ejecutar({ tipo: 'arreglarSabotaje', uid, modo: 'minijuego', resultado: perfecto ? 'perfecto' : 'bien' })) {
      progresos.delete(uid);
      registrar(tx.arreglo.registro(perfecto));
      const proteccion = duracionReal(perfecto ? PROTECCION_PERFECTO : PROTECCION);
      return {
        ok: true,
        icono: perfecto ? '🌟' : (datosUi(activo.id)?.iconoArreglo ?? '🧽'),
        titulo: perfecto ? tx.arreglo.tituloPerfecto : tx.arreglo.tituloBien,
        detalle: perfecto ? tx.arreglo.limpioPerfecto(proteccion) : tx.arreglo.limpioBien(proteccion),
      };
    }
    const motivo = ultimoError() ?? tx.dialogo.noSePudo;
    return { ok: false, titulo: tx.arreglo.noSePudo, motivo, reintentar: /fresca/i.test(motivo) };
  }

  cuerpoArreglo.addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-arreglo]');
    if (!b || b.disabled) return;
    if (b.dataset.arreglo === 'pagar') pagarArreglo();
    else if (b.dataset.arreglo === 'limpiar') jugarArreglo();
    else arreglo.close();
  });
  $('arreglo-cerrar').addEventListener('click', () => arreglo.close());
  arreglo.addEventListener('close', () => { htmlArreglo = ''; cuerpoArreglo.textContent = ''; });
  aviso.addEventListener('click', () => abrirArreglo());

  // ---------- Aviso emergente al recibir ----------
  const claveAlmacen = () => `${CLAVE_AVISADO}${clave()}`;
  function leerAvisado() {
    try { return Math.max(0, Number(almacen.getItem(claveAlmacen())) || 0); } catch { return 0; }
  }
  function guardarAvisado() {
    try { almacen.setItem(claveAlmacen(), String(avisado)); } catch { /* sin espacio: se repetirá el aviso al recargar */ }
  }

  /** Vuelve a leer qué se anunció ya (al cambiar de partida: la real, una calle o la de pruebas). */
  function reiniciar() {
    avisado = leerAvisado();
    uidAviso = null;
    htmlArreglo = '';
    if (arreglo.open) arreglo.close();
    if (dlg.open) dlg.close();
  }

  /**
   * Anuncia (registro, aviso flotante y sonido) lo nuevo que le ha pasado al local del jugador: un sabotaje activo
   * que aún no se había anunciado, o una alarma que ha frustrado una broma. Se acuerda del último uid en el navegador
   * para no repetirlo al recargar. Sin cámara no dice quién fue; con ella, sí.
   */
  function revisar() {
    const e = leerEstado();
    const yo = yoDe(e);
    const s = yo.sabotajes;
    if (!s || yo.bot) return;
    const tope = (s.siguiente ?? 1) - 1;
    if (avisado > tope) { avisado = tope; guardarAvisado(); } // otra partida con menos historia (p. ej. la de pruebas recién borrada)
    const nuevos = [];
    const activo = s.activos?.[0];
    if (activo && activo.uid > avisado && datosUi(activo.id)) nuevos.push({ uid: activo.uid, activo });
    for (const r of s.recibidos ?? []) {
      if (r.como === 'frustrado' && r.uid > avisado && e.intervalo - r.intervalo <= MAX_AVISO_FRUSTRADO && datosUi(r.id)) nuevos.push({ uid: r.uid, frustrado: r });
    }
    if (!nuevos.length) return;
    nuevos.sort((a, b) => a.uid - b.uid);
    for (const n of nuevos) {
      if (n.activo) {
        const ui = datosUi(n.activo.id);
        registrar(`😈 ${ui.victima}. ${textoAutor(e, n.activo)}`);
        avisar(`😈 ${ui.victima}. ${tx.aviso.pulsa}`, 6000);
        sonido.efecto(ui.sonidoLlegada ?? 'risita');
      } else {
        const ui = datosUi(n.frustrado.id);
        const quien = n.frustrado.de === undefined ? tx.anonimo : tx.grabado(nombreDe(e, n.frustrado.de));
        registrar(`🚨 ${tx.frustrado(ui.nombre.toLowerCase())} ${quien}`);
        avisar(`🚨 ${tx.frustradoCorto}`, 5000);
        sonido.efecto('campanilla');
      }
    }
    avisado = nuevos[nuevos.length - 1].uid;
    guardarAvisado();
  }

  avisado = leerAvisado();

  return {
    abrir,
    abrirPrueba,
    abrirArreglo,
    jugarArreglo,
    puedeOfrecer,
    reiniciar,
    /** Se llama en cada fotograma: avisos nuevos, aviso del HUD y cuentas atrás. */
    actualizar(ms = ahora()) {
      revisar();
      actualizarAviso(ms);
      if (sesion && sesion.fase !== 'resultado' && performance.now() - ultimoRefresco > 400) {
        ultimoRefresco = performance.now();
        pintar();
      }
    },
    dialogoAbierto: () => dlg.open || arreglo.open,
  };
}
