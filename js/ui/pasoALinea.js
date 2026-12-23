// «Paso» de un negocio a otro (docs/comercio.md, 7.2 y 7.3): la pantalla que se ve al cerrar un restaurante para abrir una
// tienda (o al revés). Baja la persiana, enseña el cartel de «Próxima apertura», lo que te llevas y lo que dejas atrás, las
// estrellas de prestigio de hoy y las que saldrían esperando unos días más.
//
// Solo es interfaz: no cambia la partida. Quien la abre decide qué hace «confirmar» (`alConfirmar`): la fase C5 lo conecta con
// la acción de prestigio; en el modo desarrollador se abre en modo prueba y no hace nada. La cuenta de estrellas sale de
// js/sim/prestigio.js sin tocarlo. `modeloPasoALinea` y `htmlPasoALinea` no usan el DOM; solo `abrirPasoALinea` lo necesita.
import { T } from '../textos.js';
import { datosNegocio } from '../sim/datos/negocios.js';
import { TOPE_VUELTA } from '../sim/datos/prestigio.js';
import { estrellasPorPrestigio } from '../sim/prestigio.js';
import { formatearMonedas } from '../formato.js';
import { textosDe, idLinea } from './negocio.js';

/** Días de espera que se enseñan («y esperando un poco más…»). */
export const DIAS_DE_ESPERA = [4, 8, 16];

const esc = (texto) => String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Lo que ingresa el local en un día corriente (céntimos): ayer, o hoy si ayer no hubo; 0 si aún no hay ventas. Es la base de
 * «esperando N días más».
 */
export function ingresosPorDia(local) {
  const ayer = local.stats?.ayer?.ingresos ?? 0;
  return Math.max(0, Math.floor(ayer > 0 ? ayer : local.stats?.hoy?.ingresos ?? 0));
}

/**
 * Estrellas que ganaría `local` si cerrara después de `dias` días más ingresando lo de un día corriente (`porDia`). Con
 * 0 días, las de hoy. Misma cuenta que estrellasPorPrestigio (con su tope), sin tocar la simulación.
 */
export function estrellasEsperando(local, dias, porDia = ingresosPorDia(local)) {
  const hoy = estrellasPorPrestigio(local);
  const ingresos = hoy.ingresos + Math.max(0, dias) * porDia;
  const raiz = Math.sqrt(ingresos / datosNegocio(local).escalaPrestigio);
  return Math.min(TOPE_VUELTA, Math.floor(hoy.base + raiz + hoy.fama + hoy.resenas));
}

/**
 * Todo lo que enseña la pantalla, como datos. `origen` es el local que se cierra y `destino` { linea, categoria } el que se abre
 * (la forma de `destinoPrestigio`).
 */
export function modeloPasoALinea({ origen, destino }) {
  const lineaOrigen = idLinea(origen);
  const lineaDestino = idLinea(destino.linea);
  const textosOrigen = textosDe(lineaOrigen);
  const textosDestino = textosDe(lineaDestino);
  const datosOrigen = datosNegocio(origen);
  const datosDestino = datosNegocio({ linea: lineaDestino });
  const categoriaOrigen = datosOrigen.categorias[origen.categoria ?? 0] ?? datosOrigen.categorias[0];
  const categoriaDestino = datosDestino.categorias[destino.categoria ?? 0] ?? datosDestino.categorias[0];
  const cambiaDeLinea = lineaOrigen !== lineaDestino;
  const resumen = (c) => ({ id: c.id, nombre: c.nombre, icono: c.icono }); // solo lo que se enseña

  const hoy = estrellasPorPrestigio(origen);
  const porDia = ingresosPorDia(origen);
  const espera = porDia > 0
    ? DIAS_DE_ESPERA.map((dias) => {
      const total = estrellasEsperando(origen, dias, porDia);
      return { dias, total, extra: total - hoy.total };
    })
    : [];

  return {
    cambiaDeLinea,
    nombreLocal: origen.nombre,
    origen: { linea: lineaOrigen, nombre: textosOrigen.nombre, icono: textosOrigen.icono, categoria: resumen(categoriaOrigen), cierra: textosOrigen.cierra },
    destino: { linea: lineaDestino, nombre: textosDestino.nombre, icono: textosDestino.icono, categoria: resumen(categoriaDestino), abre: textosDestino.abre },
    titulo: T.paso.titulo(textosOrigen.cierra, textosDestino.abre),
    cartel: { texto: T.paso.cartel, nombre: origen.nombre, icono: categoriaDestino.icono },
    intro: T.paso.intro(origen.nombre, categoriaOrigen.nombre.toLowerCase(), `${textosDestino.abre} (${categoriaDestino.nombre.toLowerCase()} ${categoriaDestino.icono})`),
    llevas: [...T.paso.llevaLista],
    dejas: [T.paso.dejaPropio[lineaOrigen] ?? T.paso.dejaPropio.restaurante, ...T.paso.dejaLista],
    uniformes: cambiaDeLinea ? T.paso.uniformes(textosOrigen.oficios, textosDestino.oficios) : null,
    estrellas: {
      hoy: hoy.total,
      desglose: T.paso.desglose(hoy.base, Math.floor(hoy.raiz * 10) / 10, hoy.fama, hoy.resenas),
      tope: hoy.total >= TOPE_VUELTA,
      espera,
      sinDatos: espera.length === 0,
      porDia,
    },
    confirmar: T.paso.confirmar(textosDestino.abre),
  };
}

const lista = (items) => `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;

/** El HTML del diálogo (sin DOM). `prueba`: del modo desarrollador, no cambia nada de la partida. */
export function htmlPasoALinea(m, { prueba = false } = {}) {
  const e = m.estrellas;
  const espera = e.sinDatos
    ? `<p class="nota">${T.paso.sinEspera}</p>`
    : `<ul class="paso-espera">${e.espera.map((x) => `<li>${esc(T.paso.esperandoDias(x.dias, x.total, x.extra))}</li>`).join('')}</ul>
       <p class="nota">${T.paso.esperandoNota}</p>`;
  return `
    <div class="paso-persiana" aria-hidden="true">${'<span></span>'.repeat(8)}<b class="paso-persiana-texto">${T.paso.persiana}</b></div>
    <header class="paso-cartel" role="img" aria-label="${esc(`${m.cartel.texto}: ${m.cartel.nombre}`)}">
      <small>${m.cartel.texto}</small>
      <b>${m.cartel.icono} ${esc(T.paso.cartelDe(m.cartel.nombre))}</b>
    </header>
    <h2 id="paso-titulo">${esc(m.titulo)}</h2>
    <p class="paso-intro">${esc(m.intro)}</p>
    ${prueba ? `<p class="aviso paso-prueba">${T.paso.pruebaAviso}</p>` : ''}
    <div class="paso-columnas" role="group" aria-label="${T.paso.columnas}">
      <section class="paso-llevas"><h3>✅ ${T.paso.llevas}</h3>${lista(m.llevas)}</section>
      <section class="paso-dejas"><h3>🚪 ${T.paso.dejas}</h3>${lista(m.dejas)}</section>
    </div>
    ${m.uniformes ? `<p class="nota paso-uniformes">👔 ${esc(m.uniformes)}</p>` : ''}
    <section class="paso-estrellas" aria-label="${T.paso.estrellas}">
      <p class="prestigio-ganas" aria-live="polite"><b>${T.paso.estrellasHoy(e.hoy)}</b> <small>(${esc(e.desglose)})</small>${e.tope ? ` <small>${esc(T.paso.tope(e.hoy))}</small>` : ''}</p>
      ${e.tope ? '' : `<h3>${T.paso.esperando}</h3>${espera}`}
    </section>
    <div class="botones-dialogo paso-botones">
      <button type="button" class="boton secundario" data-paso="cancelar" autofocus>${T.paso.cancelar}</button>
      <button type="button" class="boton principal" data-paso="confirmar">${esc(m.confirmar)}</button>
    </div>`;
}

const reducirMovimiento = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const DURACION_PERSIANA_MS = 1100;

/**
 * Abre la pantalla de paso. Devuelve una promesa con 'confirmar' o 'cancelar' cuando se cierra.
 *  origen: el local que se cierra · destino: { linea, categoria } del que se abre
 *  prueba: modo desarrollador (avisa de que no cambia nada) · alConfirmar(): lo que hace «Cerrar y abrir» (tras bajar la persiana)
 *  alCerrar(resultado): al cerrarse, sea como sea · documento: para pruebas
 * Con el teclado: Tab recorre los botones, Intro pulsa el enfocado (empieza en «Todavía no») y Esc cierra sin confirmar.
 */
export function abrirPasoALinea({ origen, destino, prueba = false, alConfirmar = () => {}, alCerrar = () => {}, documento = document }) {
  const modelo = modeloPasoALinea({ origen, destino });
  const dlg = documento.createElement('dialog');
  dlg.className = 'dialogo dialogo-paso';
  dlg.setAttribute('aria-labelledby', 'paso-titulo');
  dlg.innerHTML = htmlPasoALinea(modelo, { prueba });
  documento.body.append(dlg);

  return new Promise((resolve) => {
    let bajando = false;
    let resultado = 'cancelar';
    const terminar = () => {
      dlg.remove();
      if (resultado === 'confirmar') alConfirmar();
      alCerrar(resultado);
      resolve(resultado);
    };
    dlg.addEventListener('close', terminar, { once: true });
    dlg.addEventListener('cancel', (ev) => { if (bajando) ev.preventDefault(); }); // con la persiana bajando, Esc no vale
    dlg.addEventListener('click', (ev) => {
      const accion = ev.target.closest('[data-paso]')?.dataset.paso;
      if (bajando || !accion) return;
      if (accion === 'cancelar') { dlg.close(); return; }
      bajando = true;
      for (const b of dlg.querySelectorAll('button')) b.disabled = true;
      dlg.classList.add('bajando');
      setTimeout(() => { resultado = 'confirmar'; dlg.close(); }, reducirMovimiento() ? 0 : DURACION_PERSIANA_MS);
    });
    dlg.showModal();
    dlg.querySelector('[autofocus]')?.focus();
  });
}
