// «Paso» de un negocio a otro (docs/comercio.md, 7.2 y 7.3): la pantalla que se ve al cerrar un restaurante para abrir una
// tienda (o al revés). Baja la persiana, enseña el cartel de «Próxima apertura», lo que te llevas y lo que dejas atrás, las
// estrellas de prestigio de hoy y las que saldrían esperando unos días más.
//
// Solo es interfaz: no cambia la partida. Quien la abre decide qué hace «confirmar» (`alConfirmar`): `pedirPrestigio`
// (js/ui/app.js) lo conecta con la acción de prestigio; en el modo desarrollador se abre en modo prueba y no hace nada. La
// cuenta de estrellas sale de js/sim/prestigio.js sin tocarlo. Con `elegir`, cuando la persona ya ha terminado el comercio una
// vez, ofrece elegir la línea del negocio nuevo (opcionesDeLinea); con `estilo`, el estilo de decoración del local nuevo (el
// que antes pedía el diálogo de prestigio). Todo menos `abrirPasoALinea` es puro (sin DOM) y se prueba con Node.
import { T } from '../textos.js';
import { datosNegocio, idNegocio } from '../sim/datos/negocios.js';
import { TOPE_VUELTA, LINEAS, LINEA_COMERCIO } from '../sim/datos/prestigio.js';
import { ESTILOS } from '../sim/datos/mejoras.js';
import { estrellasPorPrestigio, puedeElegirLinea, destinoPrestigio } from '../sim/prestigio.js';
import { textosDe, idLinea, nombreEstilo, categoriaConArticulo } from './negocio.js';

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
 * Las estrellas de «esperando un poco más» (DIAS_DE_ESPERA): [{ dias, total, extra }]; vacío si aún no hay ventas en un día
 * corriente. `hoy`: las de ahora (si ya se calcularon).
 */
export function esperaEstrellas(local, hoy = estrellasPorPrestigio(local).total) {
  const porDia = ingresosPorDia(local);
  if (!(porDia > 0)) return [];
  return DIAS_DE_ESPERA.map((dias) => {
    const total = estrellasEsperando(local, dias, porDia);
    return { dias, total, extra: total - hoy };
  });
}

/**
 * Lo que ofrece la pantalla cuando toca elegir la línea del negocio nuevo (la persona ya ha terminado el comercio una vez):
 * una opción por línea («Volver a la hostelería», «Otra vuelta al comercio»…), con la otra línea marcada por defecto. Devuelve
 * null si no toca elegir (entonces la acción no lleva `linea`). `marcada`: la línea que sale marcada (por defecto, la otra).
 */
export function opcionesDeLinea(origen, marcada = null) {
  if (!puedeElegirLinea(origen)) return null;
  const actual = idNegocio(origen);
  const porDefecto = Object.hasOwn(LINEAS, marcada) ? marcada : destinoPrestigio(origen).linea;
  const t = T.paso.eleccion;
  return {
    leyenda: t.leyenda,
    nota: t.nota,
    porDefecto,
    opciones: Object.keys(LINEAS).map((linea) => {
      const [primera] = datosNegocio({ linea }).categorias;
      return {
        linea,
        icono: LINEAS[linea].icono,
        nombre: (linea === actual ? t.otra : t.volver)[linea],
        detalle: t.detalle(`${categoriaConArticulo(primera, { indefinido: true })} ${primera.icono}`),
        marcada: linea === porDefecto,
      };
    }),
  };
}

/** La línea que hay que mandar en la acción `prestigiar`: la elegida solo si toca elegir; si no, undefined (no se manda). */
export function lineaAMandar(origen, elegida) {
  return puedeElegirLinea(origen) && typeof elegida === 'string' && Object.hasOwn(LINEAS, elegida) ? elegida : undefined;
}

/** La acción `prestigiar` con lo que se ha elegido en la pantalla: `linea` solo si toca elegir (la sim la rechaza si no). */
export function accionPrestigio(origen, { estilo, linea } = {}) {
  const lineaElegida = lineaAMandar(origen, linea);
  return { tipo: 'prestigiar', estilo, ...(lineaElegida !== undefined ? { linea: lineaElegida } : {}) };
}

/**
 * Lo que dice la pestaña Misiones del prestigio de este local: si la persona elegirá la línea del negocio nuevo (`elige`) o
 * adónde lleva sin elegir, con el texto del plan («cerrar el restaurante y abrir una tienda») y el del botón.
 * Un comercio siempre elige al terminarlo (terminarlo es lo que da la elección).
 */
export function anuncioPrestigio(local) {
  const lineaActual = idNegocio(local);
  const elige = puedeElegirLinea(local) || lineaActual === LINEA_COMERCIO;
  const destino = destinoPrestigio(local);
  const cierra = textosDe(lineaActual).cierra;
  const abre = textosDe(destino.linea).abre;
  const categoria = datosNegocio({ linea: destino.linea }).categorias[destino.categoria];
  return {
    elige,
    destino,
    cambiaDeLinea: destino.linea !== lineaActual,
    plan: elige ? T.prestigio.planes.elige : T.prestigio.planes.cambia(cierra, abre),
    boton: elige ? T.prestigio.boton : T.paso.titulo(cierra, abre),
    nota: elige ? T.prestigio.notaElige : T.prestigio.notaDestino(`${categoriaConArticulo(categoria, { indefinido: true })} ${categoria.icono}`),
  };
}

/** Las opciones de estilo de decoración del local nuevo (el de ahora, marcado), con el nombre que tienen en `linea`. */
export function datosEstilos(local, linea = idNegocio(local), marcado = local.estilo) {
  const perfiles = datosNegocio({ linea }).perfiles;
  const gustan = (e) => Object.entries(e.afinidad).filter(([, v]) => v > 1).map(([p]) => (perfiles[p]?.nombre ?? p).toLowerCase()).join(' y ');
  return Object.values(ESTILOS).map((e) => ({ id: e.id, nombre: nombreEstilo(e.id, linea), gustan: gustan(e), marcado: e.id === marcado }));
}

/** El HTML de la elección de estilo (el del traspaso y el del prestigio). `nombre`: el name de los radios. */
export function htmlEstilos(estilos, nombre = 'estilo') {
  return `<legend>${T.paso.estiloLeyenda}</legend>`
    + estilos.map((e) => `<label><input type="radio" name="${nombre}" value="${esc(e.id)}"${e.marcado ? ' checked' : ''}> <b>${esc(e.nombre)}</b> <small>${esc(T.paso.estiloGusta(e.gustan))}</small></label>`).join('');
}

/**
 * Todo lo que enseña la pantalla, como datos. `origen` es el local que se cierra y `destino` { linea, categoria } el que se abre
 * (la forma de `destinoPrestigio`). `conEleccion`: ofrecer elegir la línea (si toca); `conEstilo`: ofrecer el estilo.
 */
export function modeloPasoALinea({ origen, destino, conEleccion = false, conEstilo = false, estiloMarcado = origen.estilo }) {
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
  const espera = esperaEstrellas(origen, hoy.total);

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
    mismaLinea: cambiaDeLinea ? null : T.paso.mismaLinea,
    eleccion: conEleccion ? opcionesDeLinea(origen, lineaDestino) : null,
    estilos: conEstilo ? datosEstilos(origen, lineaDestino, estiloMarcado) : null,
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

/** Lo que depende del negocio que se abre: cartel, título y presentación. */
export function htmlDestino(m, { prueba = false } = {}) {
  return `
    <header class="paso-cartel" role="img" aria-label="${esc(`${m.cartel.texto}: ${m.cartel.nombre}`)}">
      <small>${m.cartel.texto}</small>
      <b>${m.cartel.icono} ${esc(T.paso.cartelDe(m.cartel.nombre))}</b>
    </header>
    <h2 id="paso-titulo">${esc(m.titulo)}</h2>
    <p class="paso-intro">${esc(m.intro)}</p>
    ${prueba ? `<p class="aviso paso-prueba">${T.paso.pruebaAviso}</p>` : ''}`;
}

/** La elección de la línea del negocio nuevo (vacía si no toca elegir). */
export function htmlEleccion(eleccion) {
  if (!eleccion) return '';
  return `<fieldset class="estilos-traspaso paso-eleccion"><legend>${esc(eleccion.leyenda)}</legend>
    <p class="nota">${esc(eleccion.nota)}</p>
    ${eleccion.opciones.map((o) => `<label><input type="radio" name="paso-linea" value="${esc(o.linea)}"${o.marcada ? ' checked' : ''}> <b><span aria-hidden="true">${o.icono}</span> ${esc(o.nombre)}</b> <small>${esc(o.detalle)}</small></label>`).join('')}
  </fieldset>`;
}

/** Lo que cambia con el negocio que se abre: qué te llevas, qué dejas, los uniformes y las estrellas. */
export function htmlDetalle(m) {
  const e = m.estrellas;
  const espera = e.sinDatos
    ? `<p class="nota">${T.paso.sinEspera}</p>`
    : `<ul class="paso-espera">${e.espera.map((x) => `<li>${esc(T.paso.esperandoDias(x.dias, x.total, x.extra))}</li>`).join('')}</ul>
       <p class="nota">${T.paso.esperandoNota}</p>`;
  return `
    <div class="paso-columnas" role="group" aria-label="${T.paso.columnas}">
      <section class="paso-llevas"><h3>✅ ${T.paso.llevas}</h3>${lista(m.llevas)}</section>
      <section class="paso-dejas"><h3>🚪 ${T.paso.dejas}</h3>${lista(m.dejas)}</section>
    </div>
    ${m.uniformes ? `<p class="nota paso-uniformes">👔 ${esc(m.uniformes)}</p>` : ''}
    ${m.mismaLinea ? `<p class="nota paso-misma">${esc(m.mismaLinea)}</p>` : ''}
    <section class="paso-estrellas" aria-label="${T.paso.estrellas}">
      <p class="prestigio-ganas" aria-live="polite"><b>${T.paso.estrellasHoy(e.hoy)}</b> <small>(${esc(e.desglose)})</small>${e.tope ? ` <small>${esc(T.paso.tope(e.hoy))}</small>` : ''}</p>
      ${e.tope ? '' : `<h3>${T.paso.esperando}</h3>${espera}`}
    </section>`;
}

/** El HTML del diálogo (sin DOM). `prueba`: del modo desarrollador, no cambia nada de la partida. */
export function htmlPasoALinea(m, { prueba = false } = {}) {
  return `
    <div class="paso-persiana" aria-hidden="true">${'<span></span>'.repeat(8)}<b class="paso-persiana-texto">${T.paso.persiana}</b></div>
    <div class="paso-cuerpo">
      <div class="paso-destino">${htmlDestino(m, { prueba })}</div>
      ${htmlEleccion(m.eleccion)}
      <div class="paso-detalle">${htmlDetalle(m)}</div>
      ${m.estilos ? `<fieldset class="estilos-traspaso paso-estilos">${htmlEstilos(m.estilos, 'paso-estilo')}</fieldset>` : ''}
      <div class="botones-dialogo paso-botones">
        <button type="button" class="boton secundario" data-paso="cancelar" autofocus>${T.paso.cancelar}</button>
        <button type="button" class="boton principal" data-paso="confirmar">${esc(m.confirmar)}</button>
      </div>
    </div>`;
}

const reducirMovimiento = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const DURACION_PERSIANA_MS = 1100;

/**
 * Abre la pantalla de paso. Devuelve una promesa con 'confirmar' o 'cancelar' cuando se cierra.
 *  origen: el local que se cierra · destino: { linea, categoria } del que se abre (con `elegir`, el que sale marcado)
 *  prueba: modo desarrollador (avisa de que no cambia nada)
 *  elegir: ofrecer elegir la línea cuando toca (opcionesDeLinea); al elegir otra, la pantalla se rehace con ese negocio
 *  estilo: ofrecer el estilo de decoración del local nuevo (el de ahora, marcado)
 *  alConfirmar({ linea, estilo }): lo que hace «Cerrar y abrir» (tras bajar la persiana); `linea` es undefined si no se ofreció elegir
 *  alCerrar(resultado): al cerrarse, sea como sea · documento: para pruebas
 * Con el teclado: Tab recorre los grupos y botones (flechas dentro de cada grupo de opciones), Intro pulsa el botón enfocado
 * (empieza en «Todavía no») y Esc cierra sin confirmar.
 */
export function abrirPasoALinea({
  origen, destino, prueba = false, elegir = false, estilo = false, alConfirmar = () => {}, alCerrar = () => {}, documento = document,
}) {
  const modelo = modeloPasoALinea({ origen, destino, conEleccion: elegir, conEstilo: estilo });
  const dlg = documento.createElement('dialog');
  dlg.className = 'dialogo dialogo-paso';
  dlg.setAttribute('aria-labelledby', 'paso-titulo');
  dlg.innerHTML = htmlPasoALinea(modelo, { prueba });
  documento.body.append(dlg);

  /** Lo que hay marcado ahora en la pantalla. */
  const leerSeleccion = () => ({
    linea: dlg.querySelector('input[name="paso-linea"]:checked')?.value,
    estilo: dlg.querySelector('input[name="paso-estilo"]:checked')?.value,
  });
  // Al elegir otra línea cambia todo lo que depende del negocio que se abre (título, uniformes, nombres del estilo…).
  dlg.addEventListener('change', (ev) => {
    if (ev.target?.name !== 'paso-linea') return;
    const { linea, estilo: marcado } = leerSeleccion();
    const m = modeloPasoALinea({ origen, destino: { linea, categoria: 0 }, conEleccion: false, conEstilo: estilo, estiloMarcado: marcado });
    dlg.querySelector('.paso-destino').innerHTML = htmlDestino(m, { prueba });
    dlg.querySelector('.paso-detalle').innerHTML = htmlDetalle(m);
    const cajaEstilos = dlg.querySelector('.paso-estilos');
    if (cajaEstilos && m.estilos) cajaEstilos.innerHTML = htmlEstilos(m.estilos, 'paso-estilo');
    dlg.querySelector('[data-paso="confirmar"]').textContent = m.confirmar;
  });

  return new Promise((resolve) => {
    let bajando = false;
    let resultado = 'cancelar';
    let seleccion = {};
    const terminar = () => {
      dlg.remove();
      try {
        if (resultado === 'confirmar') alConfirmar(seleccion);
      } finally { // aunque la acción falle, quien abrió la pantalla se entera de que se cerró
        alCerrar(resultado);
        resolve(resultado);
      }
    };
    dlg.addEventListener('close', terminar, { once: true });
    dlg.addEventListener('cancel', (ev) => { if (bajando) ev.preventDefault(); }); // con la persiana bajando, Esc no vale
    dlg.addEventListener('click', (ev) => {
      const accion = ev.target.closest('[data-paso]')?.dataset.paso;
      if (bajando || !accion) return;
      if (accion === 'cancelar') { dlg.close(); return; }
      bajando = true;
      seleccion = leerSeleccion(); // antes de deshabilitar nada: el diálogo se quita al cerrarse
      for (const b of dlg.querySelectorAll('button, input')) b.disabled = true;
      dlg.classList.add('bajando');
      setTimeout(() => { resultado = 'confirmar'; dlg.close(); }, reducirMovimiento() ? 0 : DURACION_PERSIANA_MS);
    });
    dlg.showModal();
    dlg.querySelector('[autofocus]')?.focus();
  });
}
