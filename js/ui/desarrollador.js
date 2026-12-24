// Modo desarrollador (interfaz): el botón de Ajustes, los diálogos de la contraseña, la franja roja del HUD y el
// panel de herramientas. La partida de pruebas, el reloj, la contraseña y las herramientas viven en js/dev (sin DOM);
// aquí solo se pinta y se atiende al jugador. app.js pone los `ganchos` que tocan su estado:
//   enLinea() · leerEstado() · entrar() · salir() · aplicar(estado, { reiniciar }) · avisar(texto, ms)
// El modo no se activa por URL ni por consola: solo con la contraseña, desde Ajustes y fuera de una calle con amigos.
import { T } from '../textos.js';
import { formatearNumero } from '../formato.js';
import { LINEA_COMERCIO, LINEA_RESTAURANTE, RAMAS, prestigioDe } from '../sim/datos/prestigio.js';
import { MINIJUEGOS_UI, IDS_MINIJUEGOS } from './minijuegos/index.js';
import { ARREGLOS_UI } from './minijuegos/arreglos/index.js';
import {
  catalogoLineas, irALocal, fijarLocales, monedas, sumarDinero, fijarDinero, DINERO_TOPE, reponerDinero, sobreLocal,
  desbloquearRecetas, desbloquearMejoras, construirMuebles, cumplirMisiones, famaMaxima, resenasBuenas, desbloquearTodo,
  misionesPendientes, terminarLinea, fijarPrestigio, quitarMejorasPrestigio, llenarArbol, fijarIngresosLocal, avanzarIntervalos, intervalosHastaHora,
  textoResumenAvance, INTERVALOS_POR_HORA, listaEventos, forzarEvento, llenarClientes, filasEstadisticas,
  traerEspecial, despedirEspeciales,
  forzarSabotaje, quitarSabotaje, alternarDefensa, fijarMalaFama, borrarProteccion, textoSabotaje,
  forzarReto, quitarRetos, SITUACIONES_RETO,
} from '../dev/herramientas.js';
import { SABOTAJES, IDS_SABOTAJES } from '../sim/datos/sabotajes.js';
import { IDS_RETOS } from '../sim/datos/retos.js';
import { datosReto } from './textosRetos.js';
import { DEFENSAS, IDS_DEFENSAS } from '../sim/datos/defensas.js';
import { defensaLista } from '../sim/sabotajes.js';
import { exportarTexto, importarTexto } from '../dev/sandbox.js';
import { ESPECIALES, especialesDe } from '../sim/datos/especiales.js';
import { idNegocio } from '../sim/datos/negocios.js';

const tx = T.desarrollador;
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SECCIONES = ['local', 'dinero', 'desbloquear', 'prestigio', 'tiempo', 'eventos', 'graficos', 'sabotajes', 'retos', 'clientes', 'guardado'];
const REFRESCO_MS = 1000;

/** Número escrito por una persona («1 000», «2,5»): NaN si no lo es. */
/** Todas las variantes de los minijuegos de arreglo, para los botones de prueba: [{ juego, variante, icono, titulo }]. */
function variantesDeArreglos() {
  return Object.entries(ARREGLOS_UI).flatMap(([juego, m]) => Object.entries(m.variantes ?? {})
    .map(([variante, v]) => ({ juego, variante, icono: v.icono ?? m.icono, titulo: v.titulo ?? m.titulo })));
}

function leerNumero(texto) {
  const t = String(texto ?? '').replace(/\s/g, '').replace(',', '.');
  return t === '' ? NaN : Number(t);
}

/** Espera a que el navegador pinte (para que se vea «Construyendo…» antes de un cálculo largo). */
const dejarPintar = () => new Promise((fin) => requestAnimationFrame(() => setTimeout(fin, 0)));

export function crearDesarrollador({ $, sesion, gestor, reloj, minijuegos, ganchos }) {
  const panel = $('dev-panel');
  const cuerpo = $('dev-panel-contenido');
  const dialogoClaveEl = $('dev-clave');
  const abiertas = new Set(['local']); // secciones desplegadas (se recuerdan entre aperturas)
  const vals = { linea: null, categoria: null, todo: false, exacto: '', cantidad: '1', unidad: 'horas', hora: '12:00', hoy: '', manana: '', texto: '', conCamara: false, vecinoCamara: false, vecinoAlarma: false, vecinoAliado: false, vecinoBroma: true, vecinoPropone: false, sinFrotar: false, temporadaCalle: 'auto', climaCalle: 'auto', reto: IDS_RETOS[0], especial: '' };
  let temporizador = 0;
  let ocupado = false;

  const estado = () => ganchos.leerEstado();

  // ---------- Franja del HUD y Ajustes ----------
  function actualizarFranja() {
    const dentro = sesion.activa();
    $('franja-dev').hidden = !dentro;
    document.body.classList.toggle('modo-dev', dentro);
  }

  /** Estado de los botones del modo en Ajustes (se llama al abrirlos). */
  function actualizarAjustes() {
    const dentro = sesion.activa();
    const enLinea = ganchos.enLinea();
    $('dev-entrar').disabled = enLinea && !dentro;
    $('dev-entrar').textContent = dentro ? tx.abrirPanel : tx.entrar;
    $('dev-nota').textContent = enLinea && !dentro ? tx.ajustesEnLinea
      : dentro ? tx.ajustesDentro
        : gestor.fijada() ? `${tx.ajustesNota} ${tx.ajustesNotaFijada}` : tx.ajustesNota;
    $('dev-cambiar-clave').hidden = gestor.fijada() || !gestor.hayClave();
  }

  // ---------- Diálogo de la contraseña ----------
  /**
   * Pide la contraseña según el modo: 'entrar' (la de siempre), 'crear' (la primera vez, dos veces) o 'cambiar'
   * (la actual y la nueva dos veces). Devuelve true si salió bien (Enter acepta, Esc o Cancelar, no).
   */
  function dialogoClave(modo) {
    const c = tx.clave;
    return new Promise((resolver) => {
      const campos = { actual: $('dev-clave-actual'), nueva: $('dev-clave-nueva'), repetir: $('dev-clave-repetir') };
      const quiere = { actual: modo !== 'crear', nueva: modo !== 'entrar', repetir: modo !== 'entrar' };
      $('dev-clave-titulo').textContent = modo === 'crear' ? c.tituloCrear : modo === 'cambiar' ? c.tituloCambiar : c.tituloEntrar;
      $('dev-clave-texto').textContent = modo === 'crear' ? c.textoCrear : modo === 'cambiar' ? c.textoCambiar : c.textoEntrar;
      $('dev-clave-actual-etiqueta').textContent = modo === 'cambiar' ? c.actualCambiar : c.actual;
      $('dev-clave-nueva-etiqueta').textContent = c.nueva;
      $('dev-clave-repetir-etiqueta').textContent = c.repetir;
      for (const k of Object.keys(campos)) {
        $(`dev-clave-${k}-campo`).hidden = !quiere[k];
        campos[k].value = '';
      }
      campos.actual.autocomplete = modo === 'entrar' ? 'current-password' : 'off';
      $('dev-clave-error').hidden = true;
      $('dev-clave-error').textContent = '';
      $('dev-clave-aceptar').disabled = false;
      let hecho = false;
      let enCurso = false;
      const mostrarError = (texto) => {
        $('dev-clave-error').textContent = texto;
        $('dev-clave-error').hidden = false;
      };
      const alEnviar = async (ev) => {
        ev.preventDefault();
        if (enCurso) return;
        enCurso = true;
        $('dev-clave-aceptar').disabled = true;
        let r;
        try {
          r = modo === 'entrar' ? await gestor.verificar(campos.actual.value)
            : modo === 'crear' ? await gestor.crear(campos.nueva.value, campos.repetir.value)
              : await gestor.cambiar(campos.actual.value, campos.nueva.value, campos.repetir.value);
        } catch {
          r = { ok: false, error: tx.errorGeneral };
        }
        enCurso = false;
        $('dev-clave-aceptar').disabled = false;
        if (r.ok) {
          hecho = true;
          dialogoClaveEl.close();
          return;
        }
        mostrarError(r.error);
        if (quiere.actual && (modo === 'entrar' || modo === 'cambiar')) campos.actual.value = '';
        (quiere.actual && !campos.actual.value ? campos.actual : campos.nueva).focus();
      };
      const cancelar = () => dialogoClaveEl.close();
      const alCerrar = () => {
        $('dev-clave-form').removeEventListener('submit', alEnviar);
        $('dev-clave-cancelar').removeEventListener('click', cancelar);
        dialogoClaveEl.removeEventListener('close', alCerrar);
        for (const k of Object.keys(campos)) campos[k].value = ''; // la contraseña no se queda escrita en la página
        resolver(hecho);
      };
      $('dev-clave-form').addEventListener('submit', alEnviar);
      $('dev-clave-cancelar').addEventListener('click', cancelar);
      dialogoClaveEl.addEventListener('close', alCerrar);
      dialogoClaveEl.showModal();
      (quiere.actual ? campos.actual : campos.nueva).focus();
    });
  }

  async function pedirEntrada() {
    if (ocupado) return;
    if (sesion.activa()) {
      $('ajustes').close();
      abrirPanel();
      return;
    }
    if (ganchos.enLinea()) {
      ganchos.avisar(tx.avisoEnLinea);
      return;
    }
    ocupado = true;
    try {
      $('ajustes').close();
      if (!(await dialogoClave(gestor.hayClave() ? 'entrar' : 'crear'))) return;
      if (ganchos.enLinea()) return; // por si entró en una calle mientras tanto
      ganchos.entrar();
      actualizarFranja();
      ganchos.avisar(tx.avisoEntrar, 4500);
      abrirPanel();
    } finally {
      ocupado = false;
    }
  }

  async function pedirCambioClave() {
    if (ocupado || gestor.fijada()) return;
    ocupado = true;
    try {
      $('ajustes').close();
      if (await dialogoClave(gestor.hayClave() ? 'cambiar' : 'crear')) ganchos.avisar(tx.clave.cambiada, 3500);
    } finally {
      ocupado = false;
    }
  }

  function salir() {
    if (!sesion.activa()) return;
    cerrarPanel();
    ganchos.salir();
    actualizarFranja();
    ganchos.avisar(tx.avisoSalir, 4500);
  }

  // ---------- Panel ----------
  function seccion(id, titulo, html) {
    return `<details class="dev-seccion" data-seccion="${id}"${abiertas.has(id) ? ' open' : ''}>
      <summary>${titulo}</summary><div class="dev-cuerpo">${html}</div></details>`;
  }

  const boton = (texto, accion, arg = '', clase = 'secundario') =>
    `<button type="button" class="boton ${clase}" data-dev="${accion}"${arg !== '' ? ` data-arg="${esc(arg)}"` : ''}>${texto}</button>`;

  const campo = (etiqueta, nombre, valor, extra = '') =>
    `<label class="campo">${etiqueta}<input data-campo="${nombre}" value="${esc(valor)}" ${extra}></label>`;

  function opcionesCategoria() {
    const linea = catalogoLineas().find((l) => l.id === vals.linea);
    return (linea?.categorias ?? []).map((c) => `<option value="${c.indice}"${String(c.indice) === String(vals.categoria) ? ' selected' : ''}>${c.icono} ${esc(c.nombre)}</option>`).join('');
  }

  function opcionesEvento(actual) {
    return `<option value="">${tx.eventos.normal}</option>`
      + listaEventos().map((e) => `<option value="${e.id}"${e.id === actual ? ' selected' : ''}>${e.icono} ${esc(e.nombre)}</option>`).join('');
  }

  function htmlPanel() {
    const l = estado().locales[estado().jugador];
    const p = prestigioDe(l);
    const lineas = catalogoLineas();
    if (!lineas.some((x) => x.id === vals.linea)) vals.linea = l.linea ?? lineas[0]?.id ?? null;
    if (vals.categoria === null || !lineas.find((x) => x.id === vals.linea)?.categorias.some((c) => String(c.indice) === String(vals.categoria))) {
      vals.categoria = l.categoria ?? 0;
    }
    vals.estrellas = String(p.estrellas);
    vals.totalEstrellas = String(p.total);
    vals.vueltas = String(p.vueltas);
    vals.ingresosLocal = String(Math.floor((l.stats?.ingresosTotales ?? 0) / 100));
    vals.hoy = estado().barrio?.evento?.id ?? '';
    vals.manana = estado().barrio?.evento?.proximo ?? '';
    const d = tx.dinero;
    const des = tx.desbloquear;
    const pr = tx.prestigio;
    const ti = tx.tiempo;
    const ev = tx.eventos;
    const sa = tx.sabotajes;
    const g = tx.guardado;
    const gr = tx.graficos;
    const opcionesDe = (mapa, actual) => Object.entries(mapa).map(([k, t]) => `<option value="${k}"${k === actual ? ' selected' : ''}>${esc(t)}</option>`).join('');
    return [
      seccion('local', tx.secciones.local, `
        <label class="campo">${tx.local.linea}
          <select data-campo="linea">${lineas.map((x) => `<option value="${x.id}"${x.id === vals.linea ? ' selected' : ''}>${x.icono} ${esc(x.nombre)}</option>`).join('')}</select></label>
        <label class="campo">${tx.local.categoria}
          <select data-campo="categoria" id="dev-categoria">${opcionesCategoria()}</select></label>
        <label class="dev-check"><input type="checkbox" data-campo="todo"${vals.todo ? ' checked' : ''}> ${tx.local.todo}</label>
        <p class="nota">${tx.local.nota}</p>
        <div class="dev-filas">${boton(tx.local.ir, 'ir', '', 'principal')}</div>
        <h4>${tx.local.calle}</h4>
        <p class="nota">${tx.local.notaCalle}</p>
        <div class="dev-filas">${[1, 6, 7, 8].map((n) => boton(tx.local.locales(n), 'locales', String(n))).join('')}</div>`),
      seccion('dinero', tx.secciones.dinero, `
        <div class="dev-filas">${boton(d.mas('1 000'), 'dinero', '1000')}${boton(d.mas('100 000'), 'dinero', '100000')}${boton(d.mas('100 M'), 'dinero', '100000000')}</div>
        ${campo(d.exacto, 'exacto', vals.exacto, 'inputmode="decimal" autocomplete="off"')}
        <div class="dev-filas">${boton(d.poner, 'dineroExacto')}</div>
        <label class="dev-check"><input type="checkbox" data-dev-cambio="infinito"${sesion.ajustes().dineroInfinito ? ' checked' : ''}> ${d.infinito}</label>`),
      seccion('desbloquear', tx.secciones.desbloquear, `
        <p class="nota">${des.nota}</p>
        <div class="dev-filas">${boton(des.todo, 'desbloquear', 'todo', 'principal')}</div>
        <div class="dev-filas">${['recetas', 'mejoras', 'muebles', 'misiones', 'fama', 'resenas'].map((k) => boton(des[k], 'desbloquear', k)).join('')}</div>`),
      seccion('prestigio', tx.secciones.prestigio, `
        <p class="nota">${pr.nota}</p>
        ${campo(pr.estrellas, 'estrellas', p.estrellas, 'inputmode="numeric"')}
        ${campo(pr.total, 'totalEstrellas', p.total, 'inputmode="numeric"')}
        ${campo(pr.vueltas, 'vueltas', p.vueltas, 'inputmode="numeric"')}
        <div class="dev-filas">${boton(pr.aplicar, 'prestigio', '', 'principal')}${boton(pr.quitarMejoras, 'quitarMejoras')}</div>
        <p class="nota">${pr.notaArbol}</p>
        <div class="dev-filas">${boton(pr.llenarArbol, 'llenarArbol')}${RAMAS.map((r) => boton(`${r.icono} ${r.nombre}`, 'llenarArbol', r.id)).join('')}</div>
        ${campo(pr.ingresos, 'ingresosLocal', Math.floor((l.stats?.ingresosTotales ?? 0) / 100), 'inputmode="decimal"')}
        <div class="dev-filas">${boton(pr.aplicar, 'ingresosLocal')}</div>
        <p class="nota">${pr.notaPuerta}</p>
        <div class="dev-filas">${['lujo', 'lujoOtraVez', 'super'].map((k) => boton(pr.terminar[k], 'terminarLinea', k)).join('')}</div>
        <p class="nota">${pr.notaPaso}</p>
        <div class="dev-filas">${['comercio', 'restaurante'].map((k) => boton(pr.probarPaso[k], 'probarPaso', k)).join('')}</div>`),
      seccion('tiempo', tx.secciones.tiempo, `
        <p class="nota">${ti.nota}</p>
        <div class="dev-filas">${boton(reloj.pausado() ? ti.reanudar : ti.pausar, 'pausa', '', 'secundario')}</div>
        <div class="dev-filas">${boton('+1 h', 'avanzarHoras', '1')}${boton('+6 h', 'avanzarHoras', '6')}${boton('+1 día', 'avanzarHoras', '24')}${boton('+7 días', 'avanzarHoras', '168')}</div>
        <div class="dev-fila-campos">
          <label class="campo">${ti.cantidad}<input data-campo="cantidad" value="${esc(vals.cantidad)}" inputmode="decimal" autocomplete="off"></label>
          <label class="campo">&nbsp;<select data-campo="unidad"><option value="horas"${vals.unidad === 'horas' ? ' selected' : ''}>${ti.horas}</option>
            <option value="dias"${vals.unidad === 'dias' ? ' selected' : ''}>${ti.dias}</option></select></label>
        </div>
        <div class="dev-filas">${boton(ti.ir, 'avanzar', '', 'principal')}</div>
        <label class="campo">${ti.hora}<input type="time" data-campo="hora" value="${esc(vals.hora)}"></label>
        <p class="nota">${ti.notaHora}</p>
        <div class="dev-filas">${boton(ti.irHora, 'irHora')}</div>`),
      seccion('eventos', tx.secciones.eventos, `
        <label class="campo">${ev.hoy}<select data-campo="hoy">${opcionesEvento(vals.hoy)}</select></label>
        <div class="dev-filas">${boton(ev.poner, 'eventoHoy')}</div>
        <label class="campo">${ev.manana}<select data-campo="manana">${opcionesEvento(vals.manana)}</select></label>
        <div class="dev-filas">${boton(ev.poner, 'eventoManana')}</div>
        <h4>${ev.minijuegos}</h4>
        <p class="nota">${ev.notaMinijuegos}</p>
        <div class="dev-filas">${IDS_MINIJUEGOS.map((id) => boton(`${MINIJUEGOS_UI[id].icono} ${esc(MINIJUEGOS_UI[id].titulo)}`, 'minijuego', id)).join('')}</div>`),
      seccion('graficos', tx.secciones.graficos, `
        <p class="nota">${gr.nota}</p>
        <label class="campo">${gr.temporada}<select data-campo="temporadaCalle">${opcionesDe(gr.temporadas, vals.temporadaCalle)}</select></label>
        <div class="dev-filas">${boton(gr.poner, 'temporadaCalle', '', 'principal')}</div>
        <label class="campo">${gr.clima}<select data-campo="climaCalle">${opcionesDe(gr.climas, vals.climaCalle)}</select></label>
        <div class="dev-filas">${boton(gr.poner, 'climaCalle', '', 'principal')}${boton(gr.nieveYa, 'nieveYa')}${boton(gr.sinNieve, 'sinNieve')}${boton(gr.sueloMojado, 'sueloMojado')}</div>
        <div class="dev-filas">${boton(gr.cine, 'cineCalle')}${boton(gr.foto, 'fotoCalle')}</div>`),
      seccion('sabotajes', tx.secciones.sabotajes, `
        <p class="nota">${sa.nota}</p>
        <label class="dev-check"><input type="checkbox" data-campo="conCamara"${vals.conCamara ? ' checked' : ''}> ${sa.conCamara}</label>
        <div class="dev-filas">${IDS_SABOTAJES.map((id) => boton(`${SABOTAJES[id].icono} ${esc(SABOTAJES[id].nombre)}`, 'sabotaje', id)).join('')}</div>
        <div class="dev-filas">${boton(sa.quitar, 'quitarSabotaje')}${boton(sa.sinProteccion, 'sinProteccion')}</div>
        <h4>${sa.limpiezaTitulo}</h4>
        <p class="nota">${sa.limpiezaNota}</p>
        <label class="dev-check"><input type="checkbox" data-campo="sinFrotar"${vals.sinFrotar ? ' checked' : ''}> ${sa.sinFrotar}</label>
        <div class="dev-filas">${variantesDeArreglos().map(({ juego, variante, icono, titulo }) => boton(`${icono} ${esc(titulo)}`, 'probarArreglo', `${juego}:${variante}`)).join('')}</div>
        <h4>${sa.defensas}</h4>
        <div class="dev-filas">${IDS_DEFENSAS.map((id) => boton(`${DEFENSAS[id].icono} ${esc(DEFENSAS[id].nombre)}`, 'defensa', id)).join('')}</div>
        <h4>${sa.malaFama}</h4>
        <div class="dev-filas">${boton('0', 'malaFama', '0')}${boton('20', 'malaFama', '20')}${boton('60', 'malaFama', '60')}</div>
        <h4>${sa.probarTitulo}</h4>
        <p class="nota">${sa.probarNota}</p>
        <label class="dev-check"><input type="checkbox" data-campo="vecinoCamara"${vals.vecinoCamara ? ' checked' : ''}> ${sa.vecinoCamara}</label>
        <label class="dev-check"><input type="checkbox" data-campo="vecinoAlarma"${vals.vecinoAlarma ? ' checked' : ''}> ${sa.vecinoAlarma}</label>
        <label class="dev-check"><input type="checkbox" data-campo="vecinoAliado"${vals.vecinoAliado ? ' checked' : ''}> ${sa.vecinoAliado}</label>
        <div class="dev-filas">${boton(sa.probar, 'probarSabotear', '', 'principal')}</div>
        <h4>${sa.vecinosTitulo}</h4>
        <p class="nota">${sa.vecinosNota}</p>
        <label class="dev-check"><input type="checkbox" data-campo="vecinoBroma"${vals.vecinoBroma ? ' checked' : ''}> ${sa.vecinoBroma}</label>
        <label class="dev-check"><input type="checkbox" data-campo="vecinoPropone"${vals.vecinoPropone ? ' checked' : ''}> ${sa.vecinoPropone}</label>
        <div class="dev-filas">${boton(sa.probarVecinos, 'probarVecinos', '', 'principal')}</div>
        <h4>${sa.anfitrionTitulo}</h4>
        <p class="nota">${sa.anfitrionNota}</p>
        <div class="dev-filas">${boton(sa.probarAnfitrion, 'probarAnfitrion', '', 'principal')}</div>`),
      seccion('retos', tx.secciones.retos, `
        <p class="nota">${tx.retos.nota}</p>
        <label class="campo">${tx.retos.reto}<select data-campo="reto">${IDS_RETOS.map((id) => `<option value="${id}"${id === vals.reto ? ' selected' : ''}>${datosReto(id).icono} ${esc(datosReto(id).nombre)}</option>`).join('')}</select></label>
        <div class="dev-filas">${SITUACIONES_RETO.map((s) => boton(tx.retos[s], 'reto', s)).join('')}</div>
        <div class="dev-filas">${boton(tx.retos.quitar, 'quitarRetos')}</div>`),
      seccion('clientes', tx.secciones.clientes, `
        <div class="dev-filas">${boton(tx.clientes.llenar, 'llenarClientes', '', 'principal')}</div>
        <h4>${T.especiales.desarrollador.titulo}</h4>
        <p class="nota">${T.especiales.desarrollador.nota}</p>
        <label class="campo">${T.especiales.desarrollador.quien}<select data-campo="especial">${opcionesEspecial()}</select></label>
        <div class="dev-filas">${boton(T.especiales.desarrollador.traer, 'traerEspecial', '', 'principal')}${boton(T.especiales.desarrollador.despedir, 'despedirEspecial')}</div>
        <h4>${tx.clientes.tienda.titulo}</h4>
        <p class="nota">${tx.clientes.tienda.nota}</p>
        <div class="dev-filas">${tx.clientes.tienda.llenado.map(([v, t]) => boton(t, 'vistaTiendaLlenado', v)).join('')}</div>
        <div class="dev-filas">${tx.clientes.tienda.ambientes.map((t, i) => boton(t, 'vistaTiendaAmbiente', String(i))).join('')}</div>
        <h4>${tx.clientes.estadisticas}</h4>
        <table class="dev-tabla"><tbody id="dev-stats">${htmlStats()}</tbody></table>`),
      seccion('guardado', tx.secciones.guardado, `
        <p class="nota">${g.nota}</p>
        <div class="dev-filas">${boton(g.exportar, 'exportar')}${boton(g.importar, 'importar')}</div>
        <label class="campo">${g.texto}<textarea data-campo="texto" rows="5" spellcheck="false" placeholder="${esc(g.textoAyuda)}">${esc(vals.texto)}</textarea></label>
        <div class="dev-filas">${boton(g.copiarReal, 'copiarReal')}${boton(g.borrar, 'borrar', '', 'peligro')}</div>`),
    ].join('')
      + `<p class="nota">${tx.teclas}</p>
      <p id="dev-mensaje" class="dev-mensaje" role="status" aria-live="polite"></p>
      <div class="botones-dialogo"><button type="button" class="boton secundario" data-dev="cerrarPanel">${tx.cerrar}</button>
      <button type="button" class="boton principal" data-dev="salir">🏠 ${tx.salir}</button></div>`;
  }

  /** Los personajes de la línea del local de pruebas, y el elegido (el primero si el de antes es de otra línea). */
  const especialesDelLocal = () => especialesDe(idNegocio(localDe(estado())));
  function especialElegido() {
    const lista = especialesDelLocal();
    return (lista.find((p) => p.id === vals.especial) ?? lista[0]).id;
  }
  const opcionesEspecial = () => especialesDelLocal()
    .map((p) => `<option value="${p.id}"${p.id === especialElegido() ? ' selected' : ''}>${p.icono} ${esc(p.nombre)}</option>`).join('');

  function htmlStats() {
    return filasEstadisticas(estado()).map((f) => `<tr><th scope="row">${esc(f.etiqueta)}</th><td>${esc(f.valor)}</td></tr>`).join('');
  }

  function pintarStats() {
    const t = $('dev-stats');
    if (t) t.innerHTML = htmlStats();
  }

  function decir(texto, error = false) {
    const el = $('dev-mensaje');
    if (!el) return;
    el.textContent = texto;
    el.classList.toggle('error', error);
  }

  function abrirPanel() {
    if (!sesion.activa() || panel.open) return;
    cuerpo.innerHTML = htmlPanel();
    panel.showModal();
    clearInterval(temporizador);
    temporizador = setInterval(() => { if (panel.open && abiertas.has('clientes')) pintarStats(); }, REFRESCO_MS);
  }

  function cerrarPanel() {
    if (panel.open) panel.close();
  }
  panel.addEventListener('close', () => clearInterval(temporizador));

  // Se recuerdan las secciones abiertas; el evento «toggle» no sube por el árbol: se escucha en captura.
  cuerpo.addEventListener('toggle', (ev) => {
    const id = ev.target?.dataset?.seccion;
    if (!id) return;
    if (ev.target.open) abiertas.add(id); else abiertas.delete(id);
    if (id === 'clientes' && ev.target.open) pintarStats();
  }, true);

  cuerpo.addEventListener('input', (ev) => {
    const nombre = ev.target?.dataset?.campo;
    if (nombre) vals[nombre] = ev.target.type === 'checkbox' ? ev.target.checked : ev.target.value;
  });
  cuerpo.addEventListener('change', (ev) => {
    const el = ev.target;
    const nombre = el?.dataset?.campo;
    if (nombre) vals[nombre] = el.type === 'checkbox' ? el.checked : el.value;
    if (nombre === 'linea') {
      vals.categoria = null;
      const cats = catalogoLineas().find((x) => x.id === vals.linea)?.categorias ?? [];
      vals.categoria = cats[0]?.indice ?? 0;
      $('dev-categoria').innerHTML = opcionesCategoria();
    }
    if (el?.dataset?.devCambio === 'infinito') alternarInfinito(el.checked);
  });

  // ---------- Acciones ----------
  const monedasDe = (centimos) => formatearNumero(Math.floor(centimos / 100));
  const localDe = (e) => e.locales[e.jugador];

  function alternarInfinito(si) {
    sesion.cambiarAjustes({ dineroInfinito: si });
    if (si) ganchos.aplicar(fijarDinero(estado(), DINERO_TOPE));
    decir(si ? tx.dinero.infinitoSi : tx.dinero.infinitoNo);
  }

  function numeroOError(texto, mensaje) {
    const n = leerNumero(texto);
    if (!Number.isFinite(n) || n < 0) throw new Error(mensaje);
    return n;
  }

  function simularAvance(intervalos) {
    const { estado: nuevo, resumen } = avanzarIntervalos(estado(), intervalos, sesion.ajustes().programado);
    ganchos.aplicar(nuevo, { avanzado: true });
    decir(tx.tiempo.hecho(textoResumenAvance(resumen)));
  }

  const ACCIONES = {
    async ir() {
      decir('⏳ …');
      await dejarPintar();
      const nuevo = irALocal(estado(), { linea: vals.linea, categoria: Number(vals.categoria), todoConstruido: Boolean(vals.todo) });
      ganchos.aplicar(nuevo);
      decir(tx.local.hecho(localDe(nuevo).nombre));
    },
    locales(arg) {
      ganchos.aplicar(fijarLocales(estado(), Number(arg)), { reiniciar: true }); // puede que ya no esté el local que se miraba
      decir(tx.local.hechoCalle(Number(arg)));
    },
    dinero(arg) {
      const nuevo = sumarDinero(estado(), monedas(Number(arg)));
      ganchos.aplicar(nuevo);
      decir(tx.dinero.hecho(monedasDe(localDe(nuevo).dinero)));
    },
    dineroExacto() {
      const nuevo = fijarDinero(estado(), monedas(numeroOError(vals.exacto, T.desarrollador.errorGeneral)));
      ganchos.aplicar(nuevo);
      decir(tx.dinero.hecho(monedasDe(localDe(nuevo).dinero)));
    },
    async desbloquear(arg) {
      const d = tx.desbloquear;
      decir('⏳ …');
      await dejarPintar();
      if (arg === 'todo') {
        const nuevo = desbloquearTodo(estado());
        ganchos.aplicar(nuevo);
        const n = misionesPendientes(localDe(nuevo));
        decir(d.hechoTodo + (n > 0 ? d.faltan(n) : ''));
        return;
      }
      const casos = {
        recetas: [desbloquearRecetas, d.hechoRecetas],
        mejoras: [desbloquearMejoras, d.hechoMejoras],
        muebles: [construirMuebles, d.hechoMuebles],
        misiones: [cumplirMisiones, d.hechoMisiones],
        fama: [famaMaxima, d.hechoFama],
        resenas: [resenasBuenas, d.hechoResenas],
      };
      const [cambio, mensaje] = casos[arg];
      const nuevo = sobreLocal(estado(), (l) => cambio(l));
      ganchos.aplicar(nuevo);
      const n = misionesPendientes(localDe(nuevo));
      decir(mensaje + (arg === 'misiones' && n > 0 ? d.faltan(n) : ''));
    },
    prestigio() {
      const nuevo = fijarPrestigio(estado(), {
        estrellas: leerNumero(vals.estrellas),
        total: leerNumero(vals.totalEstrellas),
        vueltas: leerNumero(vals.vueltas),
      });
      ganchos.aplicar(nuevo);
      decir(tx.prestigio.hecho);
    },
    quitarMejoras() {
      ganchos.aplicar(quitarMejorasPrestigio(estado()));
      decir(tx.prestigio.hechoMejoras);
    },
    llenarArbol(arg) {
      ganchos.aplicar(llenarArbol(estado(), arg || null));
      decir(tx.prestigio.hechoArbol);
    },
    probarPaso(arg) { // la pantalla de «Próxima apertura» con el local de ahora (solo se ve: no cambia la partida)
      cerrarPanel();
      ganchos.probarPaso({ linea: arg });
    },
    async terminarLinea(arg) {
      const casos = {
        lujo: { linea: LINEA_RESTAURANTE, yaComercio: false },
        lujoOtraVez: { linea: LINEA_RESTAURANTE, yaComercio: true },
        super: { linea: LINEA_COMERCIO },
      };
      decir('⏳ …');
      await dejarPintar();
      const nuevo = terminarLinea(estado(), casos[arg]);
      ganchos.aplicar(nuevo);
      const n = misionesPendientes(localDe(nuevo));
      decir(tx.prestigio.hechoTerminar + (n > 0 ? tx.desbloquear.faltan(n) : ''));
    },
    ingresosLocal() {
      const v = numeroOError(vals.ingresosLocal, tx.prestigio.invalido);
      ganchos.aplicar(fijarIngresosLocal(estado(), monedas(v)));
      decir(tx.prestigio.hecho);
    },
    pausa(_, el) {
      if (reloj.pausado()) { reloj.reanudar(); decir(tx.tiempo.reanudado); } else { reloj.pausar(); decir(tx.tiempo.pausado); }
      el.textContent = reloj.pausado() ? tx.tiempo.reanudar : tx.tiempo.pausar;
    },
    async avanzarHoras(arg) {
      decir('⏳ …');
      await dejarPintar();
      simularAvance(Number(arg) * INTERVALOS_POR_HORA);
    },
    async avanzar() {
      const n = leerNumero(vals.cantidad);
      if (!Number.isFinite(n) || n <= 0) throw new Error(tx.tiempo.invalido);
      const intervalos = Math.round(n * INTERVALOS_POR_HORA * (vals.unidad === 'dias' ? 24 : 1));
      decir('⏳ …');
      await dejarPintar();
      simularAvance(intervalos);
    },
    async irHora() {
      const m = /^(\d{1,2}):(\d{2})$/.exec(String(vals.hora ?? ''));
      if (!m) throw new Error(tx.tiempo.horaInvalida);
      const intervalos = intervalosHastaHora(estado(), Number(m[1]), Number(m[2]));
      decir('⏳ …');
      await dejarPintar();
      simularAvance(intervalos);
    },
    eventoHoy() {
      const id = vals.hoy === '' ? null : vals.hoy;
      const { estado: nuevo, programado } = forzarEvento(estado(), { hoy: id }, sesion.ajustes().programado);
      sesion.cambiarAjustes({ programado });
      ganchos.aplicar(nuevo);
      decir(tx.eventos.hechoHoy(nombreEvento(id)));
    },
    // Gráficos de la calle en 3D (la vista lo hace en app.js con `ganchos.vistaCalle`): solo se ven en la vista de la calle.
    temporadaCalle() {
      if (!ganchos.vistaCalle?.({ temporada: vals.temporadaCalle })) throw new Error(tx.graficos.sinCalle3d);
      decir(tx.graficos.hechoTemporada(tx.graficos.temporadas[vals.temporadaCalle] ?? vals.temporadaCalle));
    },
    climaCalle() {
      if (!ganchos.vistaCalle?.({ clima: vals.climaCalle === 'auto' ? null : vals.climaCalle })) throw new Error(tx.graficos.sinCalle3d);
      decir(tx.graficos.hechoClima(tx.graficos.climas[vals.climaCalle] ?? vals.climaCalle));
    },
    nieveYa() {
      if (!ganchos.vistaCalle?.({ nieve: 1 })) throw new Error(tx.graficos.sinCalle3d);
      decir(tx.graficos.hechoNieve);
    },
    sinNieve() {
      if (!ganchos.vistaCalle?.({ nieve: 0 })) throw new Error(tx.graficos.sinCalle3d);
      decir(tx.graficos.hechoSinNieve);
    },
    sueloMojado() {
      if (!ganchos.vistaCalle?.({ humedad: 1 })) throw new Error(tx.graficos.sinCalle3d);
      decir(tx.graficos.hechoSuelo);
    },
    cineCalle() {
      cerrarPanel(); // se ve mejor sin el panel delante
      if (!ganchos.vistaCalle?.({ cine: true })) { abrirPanel(); decir(tx.graficos.sinCalle3d, true); }
    },
    fotoCalle() {
      cerrarPanel();
      if (!ganchos.vistaCalle?.({ foto: true })) { abrirPanel(); decir(tx.graficos.sinCalle3d, true); }
    },
    eventoManana() {
      const id = vals.manana === '' ? null : vals.manana;
      const { estado: nuevo, programado } = forzarEvento(estado(), { manana: id }, sesion.ajustes().programado);
      sesion.cambiarAjustes({ programado });
      ganchos.aplicar(nuevo);
      decir(tx.eventos.hechoManana(nombreEvento(id)));
    },
    minijuego(id) {
      if (!minijuegos.activado()) throw new Error(tx.eventos.desactivados);
      cerrarPanel(); // con un diálogo abierto no se puede abrir el minijuego
      if (!minijuegos.forzar(id) || !minijuegos.abrir()) {
        abrirPanel();
        decir(tx.errorGeneral, true);
        return;
      }
      ganchos.avisar(tx.eventos.lanzado(MINIJUEGOS_UI[id].titulo), 2500);
    },
    sabotaje(id) {
      const nuevo = forzarSabotaje(estado(), id, { conCamara: Boolean(vals.conCamara) });
      ganchos.aplicar(nuevo);
      decir(tx.sabotajes.hecho(textoSabotaje(nuevo)));
    },
    quitarSabotaje() {
      ganchos.aplicar(quitarSabotaje(estado()));
      decir(tx.sabotajes.quitado);
    },
    sinProteccion() {
      ganchos.aplicar(borrarProteccion(estado()));
      decir(tx.sabotajes.hechoProteccion);
    },
    reto(situacion) {
      ganchos.aplicar(forzarReto(estado(), vals.reto, situacion));
      decir(tx.retos.hecho[situacion](datosReto(vals.reto).nombre));
    },
    quitarRetos() {
      ganchos.aplicar(quitarRetos(estado()), { reiniciar: true }); // puede que ya no esté el local que se miraba
      decir(tx.retos.quitado);
    },
    defensa(id) {
      const nuevo = alternarDefensa(estado(), id);
      ganchos.aplicar(nuevo);
      decir(tx.sabotajes.hechoDefensa(DEFENSAS[id].nombre, defensaLista(localDe(nuevo), id, nuevo.intervalo)));
    },
    /** Abre una prueba del minijuego de arreglo `juego:variante` (cualquiera de ARREGLOS_UI). La casilla «sin frotar» solo vale para la limpieza. */
    probarArreglo(arg) {
      const [juego, variante] = String(arg).split(':');
      if (!Object.hasOwn(ARREGLOS_UI, juego)) { decir(tx.errorGeneral, true); return; }
      cerrarPanel(); // con un diálogo abierto no se puede abrir el minijuego
      const extra = { ...(variante ? { variante } : {}), ...(juego === 'limpieza' ? { antigrafiti: Boolean(vals.sinFrotar) } : {}) };
      if (!minijuegos.probarArreglo(juego, extra)) {
        abrirPanel();
        decir(tx.errorGeneral, true);
        return;
      }
      const v = ARREGLOS_UI[juego].variantes?.[variante] ?? ARREGLOS_UI[juego];
      ganchos.avisar(tx.sabotajes.arregloLanzado(v.titulo), 2500);
    },
    probarLimpieza(variante) {
      cerrarPanel(); // con un diálogo abierto no se puede abrir el minijuego
      if (!minijuegos.probarArreglo('limpieza', { variante: variante === 'basura' ? 'basura' : 'mancha', antigrafiti: Boolean(vals.sinFrotar) })) {
        abrirPanel();
        decir(tx.errorGeneral, true);
        return;
      }
      ganchos.avisar(tx.sabotajes.limpiezaLanzada, 2500);
    },
    probarSabotear() {
      cerrarPanel(); // con un diálogo abierto no se puede abrir otro
      if (!ganchos.probarSabotear({ conCamara: Boolean(vals.vecinoCamara), conAlarma: Boolean(vals.vecinoAlarma), aliado: Boolean(vals.vecinoAliado) })) {
        abrirPanel();
        decir(tx.errorGeneral, true);
      }
    },
    probarVecinos() {
      cerrarPanel();
      if (!ganchos.probarVecinos({ conBroma: Boolean(vals.vecinoBroma), propone: Boolean(vals.vecinoPropone), aliado: Boolean(vals.vecinoAliado) })) {
        abrirPanel();
        decir(tx.errorGeneral, true);
      }
    },
    probarAnfitrion() {
      cerrarPanel();
      if (!ganchos.probarAnfitrion()) {
        abrirPanel();
        decir(tx.errorGeneral, true);
      }
    },
    malaFama(arg) {
      ganchos.aplicar(fijarMalaFama(estado(), Number(arg)));
      decir(tx.sabotajes.hechoMalaFama(arg));
    },
    vistaTiendaLlenado(arg) { // solo se ve en la vista 3D del interior de un comercio
      ganchos.vistaTienda?.({ llenado: arg === 'real' ? null : Number(arg) });
      decir(tx.clientes.tienda.hechoLlenado(arg));
    },
    vistaTiendaAmbiente(arg) {
      const i = Number(arg);
      const real = i >= tx.clientes.tienda.ambientes.length - 1;
      ganchos.vistaTienda?.({ ambiente: real ? null : i });
      decir(tx.clientes.tienda.hechoAmbiente(tx.clientes.tienda.ambientes[i]));
    },
    traerEspecial() {
      const id = especialElegido();
      ganchos.aplicar(traerEspecial(estado(), id));
      decir(T.especiales.desarrollador.hecho(ESPECIALES[id].nombre));
    },
    despedirEspecial() {
      ganchos.aplicar(despedirEspeciales(estado()));
      decir(T.especiales.desarrollador.seVa);
    },
    llenarClientes() {
      ganchos.aplicar(llenarClientes(estado()));
      decir(tx.clientes.hecho);
      pintarStats();
    },
    exportar() {
      const texto = exportarTexto(estado(), sesion.ajustes());
      vals.texto = texto;
      const area = cuerpo.querySelector('textarea[data-campo="texto"]');
      if (area) { area.value = texto; area.focus(); area.select(); }
      const copiado = navigator.clipboard?.writeText(texto);
      if (copiado) copiado.then(() => decir(tx.guardado.copiado), () => decir(tx.guardado.exportado));
      else decir(tx.guardado.exportado);
    },
    importar() {
      const r = importarTexto(vals.texto);
      if (!r.ok) throw new Error(r.error);
      if (!window.confirm(tx.guardado.confirmarImportar)) return;
      ganchos.aplicar(sesion.reemplazar(r.estado, r.ajustes), { reiniciar: true });
      decir(tx.guardado.importado);
    },
    copiarReal() {
      const copia = sesion.copiaReal();
      if (!copia) throw new Error(tx.errorGeneral);
      if (!window.confirm(tx.guardado.confirmarCopiar)) return;
      ganchos.aplicar(sesion.reemplazar(copia), { reiniciar: true });
      decir(tx.guardado.copiadaReal);
    },
    borrar() {
      if (!window.confirm(tx.guardado.confirmarBorrar)) return;
      ganchos.aplicar(sesion.reiniciar(), { reiniciar: true });
      decir(tx.guardado.nuevaHecha);
    },
    cerrarPanel() { cerrarPanel(); },
    salir() { salir(); },
  };

  function nombreEvento(id) {
    return id ? listaEventos().find((e) => e.id === id)?.nombre ?? id : 'día normal';
  }

  cuerpo.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button[data-dev]');
    if (!b || b.disabled || !sesion.activa()) return;
    const accion = ACCIONES[b.dataset.dev];
    if (!accion) return;
    try {
      await accion(b.dataset.arg ?? '', b);
    } catch (e) {
      decir(e?.message || tx.errorGeneral, true);
    }
  });

  // ---------- Conexión con el resto de la página ----------
  $('dev-entrar').addEventListener('click', pedirEntrada);
  $('dev-cambiar-clave').addEventListener('click', pedirCambioClave);
  $('dev-abrir-panel').addEventListener('click', abrirPanel);
  $('dev-salir').addEventListener('click', salir);
  $('dev-panel-cerrar').addEventListener('click', cerrarPanel);

  // P abre y cierra el panel; Mayús + P sale. No choca con ninguna tecla del juego y solo existe dentro del modo.
  document.addEventListener('keydown', (ev) => {
    if (!sesion.activa() || ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat || ev.key.toLowerCase() !== 'p') return;
    const t = ev.target;
    if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return;
    const abierto = document.querySelector('dialog[open]');
    if (abierto && abierto !== panel) return;
    ev.preventDefault();
    if (ev.shiftKey) salir();
    else if (abierto) cerrarPanel();
    else abrirPanel();
  });

  // Dinero infinito: se repone solo si baja del umbral (una vez por segundo, sin tocar la partida real).
  setInterval(() => {
    if (sesion.activa() && reponerDinero(estado(), sesion.ajustes())) {
      if (panel.open) pintarStats();
    }
  }, REFRESCO_MS);

  actualizarFranja();
  return { activa: () => sesion.activa(), actualizarAjustes, actualizarFranja, abrirPanel, cerrarPanel, salir };
}
