// Contenido de las pestañas del panel lateral. Devuelve HTML; app.js gestiona los clics por delegación.
import { MEJORAS, ESTILOS } from '../sim/datos/mejoras.js';
import { PLATOS } from '../sim/datos/platos.js';
import { datosNegocio } from '../sim/datos/negocios.js';
import { SECCIONES } from '../sim/datos/comercio/productos.js';
import { PERFILES } from '../sim/datos/perfiles.js';
import { PERFILES_COMERCIO } from '../sim/datos/comercio/perfiles.js';
import {
  OBJETOS, IDS_OBJETOS_PRESTIGIO, NIVEL_MAX_OBJETO, BONUS_POR_NIVEL, PROPINA_POR_NIVEL, nivelObjeto,
  BONO_ESTILO, esDecoracionNueva, coincideEstilo, umbralesRepeticion,
} from '../sim/datos/objetos.js';
import {
  costeMejora, costeObjeto, valorVenta, nivelAVender, costeMejoraObjeto, precioMaximo, PRECIO_MINIMO, costeAspecto, costeLogo,
  motivoObjetoBloqueado, motivoOpcionBloqueada,
} from '../sim/acciones.js';
import {
  LINEA_COMERCIO, MEJORAS_PRESTIGIO, IDS_MEJORAS_PRESTIGIO, textosMejoraPrestigio, prestigioDe, nivelPrestigio, valorPrestigio, factorCostesPrestigio, TOPE_VUELTA,
} from '../sim/datos/prestigio.js';
import {
  motivoNoPrestigiar, estrellasPorPrestigio, ingresosParaSiguiente, costeMejoraPrestigio, textoCambioDeLinea,
} from '../sim/prestigio.js';
import { CATALOGO_APARIENCIA, ICONOS_LOGO, COLORES_DE_LOGO, MAPA_ICONOS_LOGO, MAPA_COLORES_LOGO } from '../sim/datos/apariencia.js';
import { aparienciaVisible } from './aspecto.js';
import { anuncioPrestigio, esperaEstrellas } from './pasoALinea.js';
import {
  estadisticasLocal, limitesCapacidad, cumpleRequisito, precioReferencia, costePlato, costeInvestigacion, sueldoMejora,
  maxMejora, maxNivelObjeto, FAMA_INICIAL,
} from '../sim/local.js';
import { zonasDelLocal } from '../sim/plano.js';
import { progresoMisiones, motivoNoSubir } from '../sim/misiones.js';
import {
  textoDiaria, valorDiaria, premioDiaria, rachaVigente, extraRacha, todasHechas, RACHA_TOPE,
} from '../sim/diarias.js';
import { INTERVALOS_POR_DIA, MS_POR_INTERVALO, diaDeIntervalo } from '../sim/tiempo.js';
import { formatearMonedas, formatearNumero, formatearEstrellas } from '../formato.js';
import { T, textoDuracion } from '../textos.js';
import { GRACIA_INTERVALOS, FACTOR_AUSENCIA, factorAusencia } from '../sim/ausencia.js';
import { ESTRATEGIAS } from '../sim/datos/bots.js';
import { redDisponible } from '../red/config.js';
import { diagnostico, notaMedia } from '../sim/resenas.js';
import {
  textoResena, autorResena, estrellasTexto, CONSEJOS, CONSEJOS_COMERCIO, CONSEJO_ESPERA, CONSEJO_ESPERA_COMERCIO, CONTENTOS, SIN_RESENAS, SIN_RESENAS_COMERCIO, nombreCausa, iconoCausa, resenaFalsa,
} from './textosResenas.js';
import { tarjetaEvento } from './textosEventos.js';
import {
  textosDe, datosMejora, nombreEstilo, nombreCampoAspecto, nombrePestana, nombreCortoPestana, iconoPestanaDe, idLinea,
} from './negocio.js';
import {
  modeloSurtido, hayProductosActivos, modeloLocalComercio, articuloEnFiltroComercio, efectosMuebleComercio, seccionMasEchada,
} from './modeloComercio.js';
import { admiteSabotajes, sabotajesPermitidos, sabotajeActivo, defensaLista, malaFama, costeDefensa, costeArreglo } from '../sim/sabotajes.js';
import { DEFENSAS, IDS_DEFENSAS } from '../sim/datos/defensas.js';
import { MALA_FAMA_SUMA, MALA_FAMA_VETO } from '../sim/datos/sabotajes.js';
import { vecinoValido, relacionCon, textoBoton, etiquetasVecino, textoNovedadVecinos } from './textosVecinos.js';
import { puedeQuitar } from './textosExpulsion.js';
import { esAnfitrion } from '../sim/expulsion.js';
import { estadoAnfitrion, textoNovedadAnfitrion } from './textosAnfitrion.js';
import { cuentaAlbum, iconoNovedadEspecial, personajeDe, pruebaEnLocal, textoNovedadEspecial, visitasDeHoy } from './textosEspeciales.js';
import { estadoReto, estadoReglaRetos, etiquetaAlma, textoNovedadReto } from './textosRetos.js';
import { textoNovedadSabotaje, estadoRegla, datosUi, duracionReal, textoFinal } from './textosSabotajes.js';

// Los paneles recorren los catálogos del negocio de cada local (datosNegocio). Lo propio del comercio tiene aquí solo un
// respaldo para verlo con el modo desarrollador: su interfaz de verdad llega con la fase C3 (docs/comercio.md).
const esComercio = (local) => local.linea === LINEA_COMERCIO;
const categoriaDe = (local) => datosNegocio(local).categorias[local.categoria ?? 0] ?? datosNegocio(local).categorias[0];

// «Amigos» y «Chat» solo aparecen si esta copia del juego tiene servidor (js/red/config.js); el Chat, además, solo
// se muestra en barra mientras juegas en una calle con amigos (renderPestanas lo oculta en solitario).
export const PESTANAS = ['mobiliario', 'personal', 'menu', 'fachada', 'local', 'calle', 'misiones', 'opiniones', ...(redDisponible ? ['amigos', 'chat'] : [])];
// Teclas numéricas: las de siempre no cambian (Amigos sigue en el 8); Opiniones va en la siguiente libre.
export const TECLAS_PESTANAS = ['mobiliario', 'personal', 'menu', 'fachada', 'local', 'calle', 'misiones', ...(redDisponible ? ['amigos'] : []), 'opiniones', ...(redDisponible ? ['chat'] : [])];
/** Tecla (1, 2…) que abre una pestaña; la décima (el Chat con el juego en línea) es el 0. */
export const teclaDe = (id) => { const n = TECLAS_PESTANAS.indexOf(id) + 1; return n === 10 ? 0 : n; };
/** Tecla (como la da el navegador) → pestaña, o undefined. */
export const pestanaDeTecla = (tecla) => (/^[0-9]$/.test(tecla) ? TECLAS_PESTANAS[tecla === '0' ? 9 : Number(tecla) - 1] : undefined);

const NOMBRES_FRANJA = { desayuno: 'desayuno', comida: 'comida', merienda: 'merienda', cena: 'cena' };
const BASE = import.meta.env?.BASE_URL ?? './'; // carpeta pública (miniaturas del catálogo)

/** Icono de cada menú de la barra de abajo. */
export const ICONOS_PESTANA = {
  mobiliario: '🛒', personal: '👨‍🍳', menu: '📜', fachada: '🏪', local: '📊', calle: '🏙️', misiones: '🎯', opiniones: '💬', amigos: '👥', chat: '🗨️',
};
/** Icono de una pestaña en la línea de negocio dada (el menú «Menú» es «Surtido» en un comercio). */
export const iconoDePestana = (id, linea = 'restaurante') => iconoPestanaDe(id, linea, ICONOS_PESTANA[id] ?? '');
export { nombrePestana };
// Icono y color de fondo de cada mejora (solo aspecto: los ids son los de datos/mejoras.js).
const ICONOS_MEJORA = {
  ampliacion: '🏗️', terraza: '⛱️', utensilios: '🔪', manteles: '🧺', cocinero: '👨‍🍳', camarero: '🤵',
  friegaplatos: '🧽', jefe: '🎖️', rotulo: '🪧', toldo: '🎪', escaparate: '🪟', luces: '💡', turno_noche: '🌙',
  // Comercio
  escaner: '📟', carritos: '🛒', climatizacion: '❄️', reparto: '🚚', cajero: '🧾', reponedor: '📦', jefe_tienda: '🎖️',
};
const TONOS_CATEGORIA = {
  obras: '#e0b48a', equipo: '#a9c4d8', personal: '#b9cf8e', fachada: '#efa98f', general: '#c6b4dd',
};

export function escapar(texto) {
  return String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function atributos(datos) {
  return Object.entries(datos).map(([k, v]) => `data-${k}="${escapar(v)}"`).join(' ');
}

function botonCompra(texto, coste, dinero, datos) {
  return `<button class="boton" ${atributos(datos)} data-coste="${coste}" ${dinero < coste ? 'disabled' : ''}>${texto} · 🪙 ${formatearMonedas(coste)}</button>`;
}

/** Botón grande de compra: el verbo encima y el precio debajo. */
function botonPrecio(verbo, coste, dinero, datos, clase = '') {
  return `<button class="boton comprar ${clase}" ${atributos(datos)} data-coste="${coste}" ${dinero < coste ? 'disabled' : ''}>
    <small>${verbo}</small><b>🪙 ${formatearMonedas(coste)}</b></button>`;
}

/**
 * Puntos de nivel (hasta 10) o una barra si la mejora tiene muchos niveles. `max` es el tope de la categoría
 * del local (maxMejora) y `maxReal` el de la mejora: si la categoría la limita, se dice y se enseña hasta dónde
 * llega en la última categoría (`ultima`: cómo se llama).
 */
function nivelesMejora(nivel, max, maxReal = max, ultima = '') {
  const deCategoria = max < maxReal;
  const lleno = Math.min(nivel, max); // una partida antigua puede estar por encima del tope de la categoría
  const titulo = `${T.nivel} ${nivel} de ${max}${deCategoria ? ' (máximo de la categoría)' : ''}`;
  const texto = `<span class="texto-nivel">${nivel}/${max}${deCategoria && nivel >= max ? ' · Máximo de la categoría' : ''}</span>`;
  let puntos;
  if (max === 0) puntos = '<span class="texto-nivel">No disponible en esta categoría</span>';
  else if (max <= 10) puntos = Array.from({ length: max }, (_, i) => `<span class="pip${i < lleno ? ' lleno' : ''}"></span>`).join('') + texto;
  else puntos = `<span class="barra-nivel"><span style="width:${Math.round((100 * lleno) / max)}%"></span></span>${texto}`;
  const tope = deCategoria
    ? `<p class="tope-mejora">En el ${ultima} llega a ${maxReal}</p>` : '';
  return `<div class="niveles" title="${titulo}">${puntos}</div>${tope}`;
}

/** En una tienda, lo que ya hace el dueño: atiende una caja y repone a medias. Así el «0/8» de Personal no parece que falte alguien. */
function notaDueno(local, id, nivel) {
  const textos = esComercio(local) ? T.negocio.comercio.personal.dueno[id] : null;
  return textos ? `<p class="nota-dueno">${escapar(textos(nivel))}</p>` : '';
}

function tarjetaMejora(local, id) {
  const m = MEJORAS[id];
  const { nombre, descripcion } = datosMejora(id, local); // con el nombre de la línea (en un comercio, «Ampliar la tienda»)
  const esJefe = id === 'jefe' || id === 'jefe_tienda';
  const nivel = local.niveles[id];
  const max = maxMejora(id, local); // el de la categoría del local (o el real, si no la limita)
  const alMaximo = nivel >= max;
  const deCategoria = max < m.max;
  const coste = alMaximo ? 0 : costeMejora(id, nivel, local);
  const verbo = m.categoria === 'personal' && !esJefe ? T.contratar : nivel === 0 ? T.comprar : 'Mejorar';
  const sueldoUno = sueldoMejora(id, local);
  const sueldo = m.sueldo
    ? `<p class="sueldo">💼 Sueldo: 🪙 ${formatearMonedas(sueldoUno)} al día ${esJefe ? 'por nivel' : 'cada uno'}${nivel ? ` · ahora pagas ${formatearMonedas(sueldoUno * nivel)}` : ''}</p>` : '';
  const textoMaximo = max === 0 && nivel === 0 ? 'No disponible' : T.maximo; // p. ej., el jefe en un bar
  const boton = alMaximo
    ? `<button class="boton comprar maximo" disabled title="${deCategoria ? 'Máximo de la categoría' : T.maximo}"><small>${deCategoria ? 'Categoría' : 'Nivel'}</small><b>${textoMaximo}</b></button>`
    : botonPrecio(verbo, coste, local.dinero, { accion: 'comprarMejora', id });
  const clase = alMaximo ? 'maxima' : local.dinero >= coste ? 'asequible' : '';
  return `<article class="mejora ${clase}" data-mejora="${id}">
    <div class="mejora-icono" style="--tono:${TONOS_CATEGORIA[m.categoria] ?? '#d9c3a1'}" aria-hidden="true">${ICONOS_MEJORA[id] ?? '⭐'}</div>
    <h3>${escapar(nombre)}</h3>
    ${nivelesMejora(nivel, max, m.max, datosNegocio(local).categorias.at(-1).nombre.toLowerCase())}
    <p>${escapar(descripcion)}</p>${notaDueno(local, id, nivel)}${sueldo}
    <div class="mejora-compra">${boton}</div>
  </article>`;
}

function listaMejoras(local, categoria) {
  return datosNegocio(local).idsMejoras.filter((id) => MEJORAS[id].categoria === categoria).map((id) => tarjetaMejora(local, id)).join('');
}

function efectosObjeto(def) {
  const e = def.efectos;
  const partes = [];
  if (e.plazas) partes.push(`🪑 ${e.plazas} plazas`);
  if (e.ambiente) partes.push(`✨ +${e.ambiente} ambiente`);
  if (e.fogones) partes.push(e.fogones === 1 ? '🔥 +1 fogón' : `🔥 +${String(e.fogones).replace('.', ',')} fogón`);
  if (e.fregadero) partes.push('🧽 +1 fregadero');
  if (e.camara) partes.push('❄️ +6 % calidad');
  if (e.seccion) partes.push(`${SECCIONES[e.seccion].icono} ${e.unidades} unidades`);
  if (e.reservas) partes.push(`📦 ${e.reservas} unidades`);
  partes.push(...efectosMuebleComercio(def)); // cajas y muebles refrigerados (nada en el restaurante)
  return partes;
}

/** Etiquetas de estilo de la decoración nueva (vacío en los objetos de antes): «Taberna · Rústico» o «Neutro». */
export function textoEstilos(def, linea) {
  if (!Array.isArray(def.estilos)) return '';
  return def.estilos.length ? def.estilos.map((e) => nombreEstilo(e, linea) || e).join(' · ') : 'Neutro';
}

/** «+25 % con tu estilo» si el objeto es de decoración nueva y su estilo es el del local; si no, vacío. */
export function textoBonoEstilo(tipo, estilo) {
  return coincideEstilo(tipo, estilo) ? `+${Math.round(BONO_ESTILO * 100)} % con tu estilo` : '';
}

function textoEfectos(def) {
  return efectosObjeto(def).join(' · ');
}

/** Lo que da el nivel de un mueble sobre su efecto base (vacío en el nivel 1). */
export function textoEfectoNivel(tipo, nivel) {
  if (nivel <= 1) return '';
  const e = OBJETOS[tipo].efectos;
  const pct = Math.round(BONUS_POR_NIVEL * (nivel - 1) * 100);
  const partes = [];
  if (e.fogones) partes.push(`🔥 cocina un ${pct} % más rápido`);
  if (e.fregadero) partes.push(`🧽 friega un ${pct} % más`);
  if (e.camara) partes.push(`❄️ +${pct} % de frescura`);
  if (e.plazas) partes.push(`🪙 +${Math.round(PROPINA_POR_NIVEL * (nivel - 1) * 100)} % de propina en sus plazas`);
  if (e.seccion || e.reservas) partes.push(`📦 caben un ${pct} % más`);
  if (e.caja) partes.push(`🧾 cobra un ${pct} % más rápido`);
  if (e.ambiente) partes.push(`✨ +${String(Math.round(e.ambiente * BONUS_POR_NIVEL * (nivel - 1) * 100) / 100).replace('.', ',')} ambiente`);
  return partes.join(' · ');
}

/**
 * Nivel del mueble seleccionado en el interior (★ por nivel) y botón «Mejorar» (data-edicion="mejorar"). El botón
 * lleva data-coste para que actualizarBotones lo active o desactive según el dinero.
 */
export function edicionNivelMueble(local, o) {
  const nivel = nivelObjeto(o);
  const maxCat = maxNivelObjeto(local);
  const estrellas = '★'.repeat(nivel) + '☆'.repeat(NIVEL_MAX_OBJETO - nivel);
  const efecto = textoEfectoNivel(o.tipo, nivel);
  const pips = `<span class="nivel-mueble" data-nivel="${nivel}" title="Nivel ${nivel} de ${NIVEL_MAX_OBJETO}${efecto ? `: ${escapar(efecto)}` : ''}">${estrellas}</span>`;
  let boton;
  if (nivel >= NIVEL_MAX_OBJETO) {
    boton = '<button class="boton secundario" data-edicion="mejorar" disabled>Nivel máximo</button>';
  } else if (nivel >= maxCat) {
    boton = `<button class="boton secundario" data-edicion="mejorar" disabled title="Sube de categoría para llegar al nivel ${nivel + 1}">🔒 Máx. de la categoría</button>`;
  } else {
    const coste = costeMejoraObjeto(o.tipo, nivel, local);
    const siguiente = textoEfectoNivel(o.tipo, nivel + 1);
    boton = `<button class="boton" data-edicion="mejorar" data-coste="${coste}" title="${escapar(`Nivel ${nivel + 1}: ${siguiente}`)}" ${local.dinero < coste ? 'disabled' : ''}>⬆️ Mejorar (nivel ${nivel + 1} · 🪙 ${formatearMonedas(coste)})</button>`;
  }
  return `${pips}${efecto ? `<small class="efecto-nivel">${efecto}</small>` : ''}${boton}`;
}

/** Foto cuadrada del objeto (renderizada de su modelo 3D con herramientas/miniaturas.mjs; todos los muebles tienen la suya). */
function fotoObjeto(id, extra = '') {
  const def = OBJETOS[id];
  const imagen = `<img src="${BASE}miniaturas/${id}.png" alt="${escapar(def.nombre)}" width="256" height="256" loading="lazy" draggable="false">`;
  return `<div class="articulo-foto">
    ${imagen}
    <span class="tamano" title="Casillas que ocupa">${def.ancho}×${def.alto}</span>${extra}
  </div>`;
}

function tarjetaObjeto(local, id, colocados, modo, zonaDisponible) {
  const def = OBJETOS[id];
  const tiene = local.poseidos[id] ?? 0;
  const coste = costeObjeto(id, tiene, local);
  const enPlano = colocados[id] ?? 0;
  const eligiendo = modo && modo.tipo === 'comprar' && modo.objeto === id;
  const bloqueo = motivoObjetoBloqueado(local, id);
  const boton = bloqueo
    ? `<button class="boton comprar" disabled title="${escapar(bloqueo)}"><small>${def.requierePrestigio ? T.prestigio.exclusivo : 'Aún no'}</small><b>🔒${def.requierePrestigio ? ` 🌟 ${def.requierePrestigio}` : ''}</b></button>`
    : !zonaDisponible
    ? `<button class="boton comprar" disabled><small>Necesitas</small><b>${esComercio(local) ? T.negocio.comercio.muebles.necesitas : 'Terraza'}</b></button>`
    : eligiendo
      ? '<button class="boton secundario" data-accion="cancelarModo">Cancelar <kbd>Esc</kbd></button>'
      : botonPrecio('Comprar', coste, local.dinero, { accion: 'elegirObjeto', objeto: id });
  const chips = efectosObjeto(def).map((t) => `<span class="chip">${t}</span>`).join('');
  // Decoración nueva: a qué estilo pertenece, el +25 % si es el del local y un aviso si ya tienes varias iguales.
  let etiquetas = '';
  if (esDecoracionNueva(id)) {
    const bono = textoBonoEstilo(id, local.estilo);
    const repetida = enPlano >= umbralesRepeticion(id)[0];
    etiquetas = `<div class="chips etiquetas-estilo"><span class="chip estilo" title="Estilo de decoración al que pertenece">🎨 ${escapar(textoEstilos(def, local))}</span>`
      + (bono ? `<span class="chip estilo-coincide" title="Es el estilo de tu local">✨ ${bono}</span>` : '')
      + (repetida ? '<span class="chip repetida" title="Repetir lo mismo rinde menos ambiente">↘ rinde menos</span>' : '') + '</div>';
  }
  return `<article class="articulo ${eligiendo ? 'elegida' : ''} ${zonaDisponible && local.dinero < coste ? 'caro' : ''}${bloqueo ? ' bloqueado' : ''}${def.requierePrestigio ? ' exclusivo' : ''}" data-objeto="${id}" title="${escapar(def.descripcion)}">
    ${fotoObjeto(id, enPlano ? `<span class="insignia" title="Colocados en tu local">× ${enPlano}</span>` : '')}
    <h3>${escapar(def.nombre)}</h3>
    <p class="articulo-desc">${escapar(def.descripcion)}</p>
    <div class="chips">${chips}</div>${etiquetas}
    ${boton}
  </article>`;
}

/** Filtros de la Tienda, en el orden en que se muestran. El id es solo de interfaz (no se guarda en la partida). */
export const FILTROS_TIENDA = [
  { id: 'todo', icono: '🛒', nombre: 'Todo' },
  { id: 'sala', icono: '🍽️', nombre: 'Sala' },
  { id: 'cocina', icono: '🍳', nombre: 'Cocina' },
  { id: 'terraza', icono: '⛱️', nombre: 'Terraza' },
  { id: 'decoracion', icono: '🪴', nombre: 'Decoración' },
  { id: 'obras', icono: '🏗️', nombre: 'Obras' },
  { id: 'equipo', icono: '🔪', nombre: 'Equipo' },
  { id: 'estilo', icono: '🎨', nombre: T.aspecto.chip }, // el id se conserva: antes era el chip «Estilo» de solo lectura
  { id: 'almacen', icono: '📦', nombre: 'Almacén' },
];
export const FILTRO_TIENDA_INICIAL = 'sala';
/** Filtros de la pestaña de muebles del local (los de la tienda, en un comercio) y el que se abre primero. */
export const filtrosDeTienda = (local) => (esComercio(local) ? T.negocio.comercio.muebles.filtros : FILTROS_TIENDA);
export const filtroInicialDe = (local) => (esComercio(local) ? T.negocio.comercio.muebles.filtros[0].id : FILTRO_TIENDA_INICIAL);

/**
 * Qué artículos del catálogo muestra cada filtro:
 *  - Sala: los objetos de la zona sala que dan plazas (mesas, barra y otros asientos).
 *  - Cocina: todos los de la zona cocina.
 *  - Terraza: todos los de la zona terraza (también sus macetas).
 *  - Decoración: los que dan ambiente y no dan plazas, de cualquier zona (plantas, lámparas, macetas...).
 *  - Todo: todo el catálogo de objetos (sin mejoras, estilo ni almacén).
 */
function articuloEnFiltro(def, filtro, local) {
  if (local && esComercio(local)) return articuloEnFiltroComercio(def, filtro);
  const plazas = def.efectos.plazas ?? (def.efectos.seccion || def.efectos.caja ? 1 : 0); // en un comercio, lo que vende o cobra
  switch (filtro) {
    case 'todo': return true;
    case 'sala': return def.zona === 'sala' && plazas > 0;
    case 'cocina': return def.zona === 'cocina';
    case 'terraza': return def.zona === 'terraza';
    case 'decoracion': return (def.efectos.ambiente ?? 0) > 0 && plazas === 0;
    default: return false;
  }
}

// ---------- Aspecto del local (Tienda → Aspecto) ----------
// Colores aproximados con los que se pintan las muestras de «lo de siempre» (el aspecto que da el estilo del local).
const MUESTRAS_ESTILO = {
  taberna: { pared: '#efe2c8', zocalo: '#2f6f8f', suelo: '#9b6638' },
  moderno: { pared: '#f2f0ec', zocalo: '#5a5f66', suelo: '#d8d5ce' },
  rustico: { pared: '#e8d6b8', zocalo: '#9a5a3a', suelo: '#bd7149' },
  japones: { pared: '#efe8d8', zocalo: '#6b4a2e', suelo: '#cdbf86' },
};
const COLOR_BASE_SUELO = { taberna: '#9b6638', moderno: '#d8d5ce', rustico: '#bd7149', japones: '#cdbf86' };

/** Multiplica dos colores #rrggbb (como hace el material con su tinte). */
function multiplicarColores(a, b) {
  const canal = (c, i) => parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `#${[0, 1, 2].map((i) => Math.round((canal(a, i) * canal(b, i)) / 255).toString(16).padStart(2, '0')).join('')}`;
}

/** Estilo CSS (variables) de la muestra de una opción de un elemento del aspecto. */
function estiloMuestra(campo, o, estilo) {
  const e = MUESTRAS_ESTILO[estilo] ?? MUESTRAS_ESTILO.taberna;
  switch (campo) {
    case 'paredes': return { fondo: `linear-gradient(${o.enlucido ?? e.pared} 62%, ${o.zocalo ?? e.zocalo} 62%)` };
    case 'suelo': {
      const base = o.material ? COLOR_BASE_SUELO[o.material] : COLOR_BASE_SUELO[estilo] ?? COLOR_BASE_SUELO.taberna;
      return { fondo: multiplicarColores(base, o.tinte ?? '#ffffff') };
    }
    case 'toldo': {
      const [c1, c2] = o.colores ?? ['#c0583a', '#f3ead8'];
      return { fondo: `repeating-linear-gradient(90deg, ${c1} 0 22%, ${c2} 22% 44%)` };
    }
    case 'rotulo': return { fondo: o.fondo ?? '#7a4a24', texto: o.texto ?? '#eadfc8', rotulo: true };
    case 'uniformeCocina': return { fondo: o.color ?? '#f7f6f1' };
    default: return { fondo: o.color ?? '#f4f1ea' }; // uniformeSala y colores del logo
  }
}

/** Una muestra (botón de ≥ 44 px en táctil) del Aspecto. `datos` son los data-* de la acción; `activa` marca la opción elegida. */
function muestraAspecto({ nombre, coste, dinero, datos, activa, fondo, texto = null, rotulo = false, contenido = '', bloqueada = false, bloqueo = null }) {
  // bloqueo: motivo de una opción exclusiva del prestigio que aún no se puede elegir (se enseña con un candado).
  if (bloqueo && !activa) bloqueada = true;
  const precio = bloqueo && !activa ? '🔒' : coste > 0 ? `🪙 ${formatearMonedas(coste)}` : T.aspecto.gratis;
  const etiqueta = activa ? `${nombre} (${T.aspecto.actual.toLowerCase()})` : bloqueo ? `${nombre}: ${bloqueo}` : `${nombre}, ${coste > 0 ? precio : T.aspecto.gratis}`;
  const cuerpo = contenido || (rotulo ? `<span class="muestra-texto" style="color:${texto}">Aa</span>` : '');
  const quePasa = !activa && !bloqueada && coste > 0 ? `data-coste="${coste}" ${dinero < coste ? 'disabled' : ''}` : bloqueada ? 'disabled' : '';
  return `<button type="button" class="muestra${activa ? ' activa' : ''}" data-accion="aspecto" ${atributos(datos)} ${quePasa}
    aria-pressed="${activa}" aria-label="${escapar(etiqueta)}" title="${escapar(`${nombre} · ${activa ? T.aspecto.actual : bloqueo ?? precio}`)}">
    <span class="muestra-color${rotulo ? ' rotulo' : ''}" style="background:${fondo}" aria-hidden="true">${cuerpo}</span>
    <span class="muestra-precio" aria-hidden="true">${activa ? '✔' : precio}</span>
  </button>`;
}

function filaAspecto(icono, titulo, actual, nota, muestras) {
  return `<section class="aspecto-fila">
    <h4 class="seccion"><span aria-hidden="true">${icono}</span> ${escapar(titulo)} <small class="aspecto-actual">${escapar(actual)}</small></h4>
    ${nota ? `<p class="nota">${nota}</p>` : ''}
    <div class="muestras" role="group" aria-label="${escapar(titulo)}">${muestras}</div>
  </section>`;
}

/** Fila de un elemento de una sola opción (paredes, suelo, toldo, rótulo o uniformes). */
function filaCampo(local, ap, campo, icono, nota) {
  const lista = CATALOGO_APARIENCIA[campo];
  const elegida = lista.find((o) => o.id === ap[campo]) ?? lista[0];
  const muestras = lista.map((o) => {
    const { fondo, texto, rotulo } = estiloMuestra(campo, o, local.estilo);
    return muestraAspecto({
      nombre: o.nombre, coste: costeAspecto(campo, o.id, local), dinero: local.dinero, activa: o.id === elegida.id,
      datos: { campo, valor: o.id }, fondo, texto, rotulo, bloqueo: motivoOpcionBloqueada(local, o),
    });
  }).join('');
  return filaAspecto(icono, nombreCampoAspecto(campo, local), elegida.nombre, nota, muestras);
}

function filaLogo(local, ap) {
  const actual = ap.logo;
  const sinIcono = actual.icono === 'ninguno';
  const iconos = ICONOS_LOGO.map((o) => muestraAspecto({
    nombre: o.id === 'ninguno' ? T.aspecto.quitarLogo : o.nombre, coste: costeLogo(actual, o.id, actual.color, local), dinero: local.dinero,
    activa: o.id === actual.icono, datos: { campo: 'logo', icono: o.id }, fondo: '#f3ead8',
    contenido: o.id === 'ninguno' ? '<span class="muestra-texto" style="color:#8a7f74">✕</span>' : `<span class="muestra-emoji">${o.emoji}</span>`,
  })).join('');
  const colores = COLORES_DE_LOGO.map((o) => muestraAspecto({
    nombre: o.nombre, coste: sinIcono ? 0 : costeLogo(actual, actual.icono, o.id, local), dinero: local.dinero,
    activa: !sinIcono && o.id === actual.color, datos: { campo: 'logo', color: o.id }, fondo: o.color, bloqueada: sinIcono,
  })).join('');
  const nombre = sinIcono ? T.aspecto.quitarLogo : `${MAPA_ICONOS_LOGO[actual.icono]?.nombre ?? ''} · ${MAPA_COLORES_LOGO[actual.color]?.nombre ?? ''}`;
  return filaAspecto(T.aspecto.iconos.logo, T.aspecto.campos.logo, nombre, T.aspecto.notaLogo, `${iconos}
    <p class="nota aspecto-subtitulo">${T.aspecto.colorDelLogo}${sinIcono ? ` · ${T.aspecto.elegirIcono.toLowerCase()}` : ''}</p>${colores}`);
}

/**
 * Chip «Aspecto» de la Tienda: elementos puramente decorativos del local (paredes, suelo, toldo, rótulo, logo y uniformes),
 * una fila de muestras por elemento. Aplica la acción `personalizar`; los vecinos automáticos no pueden. El estilo de
 * decoración sigue siendo de solo lectura (se elige al traspasar), en un apartado plegable al final.
 */
function panelAspecto(local) {
  const ap = aparienciaVisible(local);
  const perfiles = esComercio(local) ? PERFILES_COMERCIO : PERFILES;
  const propio = textosDe(local).aspecto ?? {}; // las notas que cambian en una tienda
  const gustan = (e) => Object.entries(e.afinidad).filter(([, v]) => v > 1).map(([p]) => (perfiles[p] ?? PERFILES[p]).nombre.toLowerCase()).join(' y ');
  const estilos = Object.values(ESTILOS).map((e) => `<button class="boton secundario" disabled>${e.id === local.estilo ? '✔ ' : ''}${nombreEstilo(e.id, local)}</button>`).join('');
  return `<h4 class="seccion">${T.aspecto.titulo}</h4>
    <p class="nota">${T.aspecto.intro}</p>
    ${filaCampo(local, ap, 'paredes', T.aspecto.iconos.paredes, propio.notaParedes ?? T.aspecto.notaParedes)}
    ${filaCampo(local, ap, 'suelo', T.aspecto.iconos.suelo, propio.notaSuelo ?? T.aspecto.notaSuelo)}
    ${filaCampo(local, ap, 'toldo', T.aspecto.iconos.toldo, T.aspecto.notaToldo)}
    ${filaCampo(local, ap, 'rotulo', T.aspecto.iconos.rotulo, T.aspecto.notaRotulo)}
    ${filaLogo(local, ap)}
    ${filaCampo(local, ap, 'uniformeSala', T.aspecto.iconos.uniformes, propio.notaUniformes ?? T.aspecto.notaUniformes)}
    ${filaCampo(local, ap, 'uniformeCocina', T.aspecto.iconos.uniformes, '')}
    <details class="aspecto-estilo">
      <summary>${T.aspecto.estiloTitulo}: <b>${nombreEstilo(local.estilo, local)}</b></summary>
      <p class="nota">${ESTILOS[local.estilo] ? `Gusta más a: ${gustan(ESTILOS[local.estilo])}. ` : ''}${T.aspecto.estiloNota}</p>
      <div class="estilos">${estilos}</div>
    </details>`;
}

function panelMobiliario(local, analisis, modo, filtroElegido = FILTRO_TIENDA_INICIAL) {
  const zonas = zonasDelLocal(local);
  const comercio = esComercio(local);
  const filtros = filtrosDeTienda(local);
  const propios = comercio ? T.negocio.comercio.muebles : null;
  const guardados = Object.entries(local.almacen).filter(([, n]) => n > 0);
  const totalGuardado = guardados.reduce((a, [, n]) => a + n, 0);
  // Si el almacén se vacía mientras está elegido, se vuelve al filtro inicial.
  const filtro = filtros.some((f) => f.id === filtroElegido) && (filtroElegido !== 'almacen' || totalGuardado > 0)
    ? filtroElegido : filtroInicialDe(local);
  const chips = filtros.filter((f) => f.id !== 'almacen' || totalGuardado > 0).map((f) => {
    const etiqueta = f.id === 'almacen' ? `${f.nombre} (${totalGuardado})` : f.nombre;
    return `<button type="button" class="chip filtro" data-accion="filtroTienda" data-filtro="${f.id}" aria-pressed="${f.id === filtro}">
      <span aria-hidden="true">${f.icono}</span> ${etiqueta}</button>`;
  }).join('');
  const aviso = analisis.sinAcceso > 0
    ? `<p class="aviso">⚠️ ${comercio ? `${propios.sinAcceso(analisis.sinAcceso)} ${propios.sinAccesoResto}`
      : `${analisis.sinAcceso === 1 ? 'Hay 1 mesa' : `Hay ${analisis.sinAcceso} mesas`} sin paso desde la puerta o el pase: están en rojo y no se usan.`}</p>`
    : '';
  const notaFiltro = propios?.notas?.[filtro] ? `<p class="nota nota-filtro">${propios.notas[filtro]}</p>` : '';
  let cuerpo = '';
  if (filtro === 'almacen') {
    const tarjetas = guardados.map(([id, n]) => {
      const def = OBJETOS[id];
      const colocando = modo && modo.tipo === 'colocar' && modo.objeto === id;
      return `<article class="articulo ${colocando ? 'elegida' : ''}" data-almacen="${id}" title="${escapar(textoEfectos(def))}">
      ${fotoObjeto(id, `<span class="insignia" title="En el almacén">× ${n}</span>`)}
      <h3>${escapar(def.nombre)}</h3>
      ${colocando ? '<button class="boton secundario" data-accion="cancelarModo">Cancelar <kbd>Esc</kbd></button>'
        : `<button class="boton" data-accion="colocarAlmacen" data-objeto="${id}">Colocar</button>`}
      <button class="boton secundario" data-accion="venderObjeto" data-objeto="${id}">Vender · 🪙 ${formatearMonedas(valorVenta(id, local.poseidos[id], local, nivelAVender(local, id)))}</button>
    </article>`;
    }).join('');
    cuerpo = `<h4 class="seccion">${comercio ? propios.tituloAlmacen : '📦 Almacén'}</h4><div class="catalogo">${tarjetas}</div>`;
  } else if (filtro === 'obras' || filtro === 'equipo') {
    cuerpo = `<h4 class="seccion">${filtro === 'obras' ? (comercio ? propios.tituloObras : '🏗️ Obras') : (comercio ? propios.tituloEquipo : '🔪 Equipo')}</h4>${listaMejoras(local, filtro)}`;
  } else if (filtro === 'estilo') {
    cuerpo = panelAspecto(local);
  } else {
    const tarjetas = datosNegocio(local).idsObjetos.filter((id) => articuloEnFiltro(OBJETOS[id], filtro, local))
      .map((id) => tarjetaObjeto(local, id, analisis.colocados, modo, zonas[OBJETOS[id].zona].alto > 0)).join('');
    cuerpo = `<div class="catalogo">${tarjetas}</div>`;
  }
  return `<p class="nota ayuda-tactil">Entra al local con el botón «Entrar al local». Compra algo y toca el plano para colocarlo; toca un objeto para moverlo, girarlo o guardarlo.</p>
    <p class="nota ayuda-teclado">Entra al local con <kbd>E</kbd>. Compra algo y haz clic en el plano para colocarlo
      (<kbd>R</kbd> gira, <kbd>Esc</kbd> termina). Haz clic en un objeto para moverlo (<kbd>M</kbd>),
      girarlo (<kbd>R</kbd>) o guardarlo (<kbd>Supr</kbd>).</p>
    ${aviso}
    <div class="filtros" role="group" aria-label="Categorías de la tienda">${chips}</div>
    ${notaFiltro}${cuerpo}`;
}

function requisitoTexto(p) {
  const r = p.requiere;
  if (!r) return 'Solo necesitas los fogones.';
  if (r.seccion && !r.objeto && !r.mejora) return `Requiere un mueble de ${SECCIONES[r.seccion].nombre.toLowerCase()} colocado.`;
  if (r.objeto) {
    const nombre = OBJETOS[r.objeto].nombre.toLowerCase();
    return r.cantidad > 1 ? `Requiere ${r.cantidad} × ${nombre} colocados.` : `Requiere ${nombre} colocado.`;
  }
  const m = MEJORAS[r.mejora];
  return r.nivel > 1 ? `Requiere ${m.nombre} nivel ${r.nivel}.` : `Requiere ${m.nombre}.`;
}

function panelMenu(local, stats, intervalo = 0) {
  if (esComercio(local)) return panelSurtido(local, stats, intervalo);
  const ids = datosNegocio(local).idsProductos;
  const activos = ids.filter((id) => local.platos[id].desbloqueado && local.platos[id].activo).length;
  const aviso = activos === 0 ? '<p class="aviso">⚠️ No tienes ningún plato activo: nadie puede comer en tu local.</p>' : '';
  const desbloqueados = ids.filter((id) => local.platos[id].desbloqueado).map((id) => {
    const p = PLATOS[id];
    const e = local.platos[id];
    const sugerido = Math.round((precioReferencia(id, local) * stats.calidad) / 10) * 10;
    const coste = costePlato(id, local);
    const margen = e.precio - coste;
    const franjas = p.franjas?.map((f) => NOMBRES_FRANJA[f]).join(', ') ?? SECCIONES[p.seccion].nombre; // un producto se vende todo el día
    return `<article class="tarjeta" data-plato="${id}">
      <h3>${escapar(p.nombre)}</h3>
      <div class="acciones">
        <label class="interruptor"><input type="checkbox" data-alternar="${id}" ${e.activo ? 'checked' : ''}> En carta</label>
        <label class="precio">🪙 <input type="number" inputmode="decimal" step="0.1" min="${PRECIO_MINIMO / 100}" max="${precioMaximo(id, local) / 100}"
          value="${(e.precio / 100).toFixed(2)}" data-precio="${id}" aria-label="Precio de ${escapar(p.nombre)}"></label>
      </div>
      <p>${franjas} · coste ${formatearMonedas(coste)} · margen ${formatearMonedas(margen)} · sugerido ${formatearMonedas(sugerido)}</p>
    </article>`;
  }).join('');
  const bloqueados = ids.filter((id) => !local.platos[id].desbloqueado).map((id) => {
    const p = PLATOS[id];
    const puede = cumpleRequisito(local, p.requiere, stats.analisis);
    const boton = puede
      ? botonCompra(T.investigar, costeInvestigacion(id, local), local.dinero, { accion: 'investigarPlato', id })
      : `<button class="boton" disabled>🔒 ${formatearMonedas(costeInvestigacion(id, local))}</button>`;
    return `<article class="tarjeta bloqueada" data-plato="${id}">
      <h3>${escapar(p.nombre)}</h3>
      <div class="acciones">${boton}</div>
      <p>${requisitoTexto(p)} Precio orientativo ${formatearMonedas(precioReferencia(id, local))}.</p>
    </article>`;
  }).join('');
  return `${aviso}<h4 class="seccion">En tu recetario</h4>${desbloqueados}
    <h4 class="seccion">Recetas por investigar</h4>${bloqueados}`;
}

/** Barra de lo llena que está una sección (o la trastienda): `pct` de 0 a 100; `baja` la pinta como aviso. */
function barraExistencias(pct, etiqueta, baja = false) {
  return `<span class="barra-existencias${baja ? ' baja' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"
    aria-label="${escapar(etiqueta)}"><span style="width:${pct}%"></span></span>`;
}

/** Surtido (la pestaña «Menú» de un comercio): una sección tras otra, con sus existencias, lo que se vende y los proveedores por fichar. */
function panelSurtido(local, stats, intervalo = 0) {
  const t = T.negocio.comercio.surtido;
  const aviso = hayProductosActivos(local) ? '' : `<p class="aviso">${t.sinProductos}</p>`;
  const cuerpo = modeloSurtido(local, stats, intervalo).map((s) => {
    const nombre = s.seccion.nombre;
    const existencias = s.sinMueble
      ? `<p class="nota">${t.sinMueble(nombre)}</p>`
      : `<div class="existencias-seccion">${barraExistencias(s.pct, t.etiquetaBarra(nombre, s.pct), s.vacia)}
          <small>${t.existencias(formatearNumero(Math.floor(s.existencias)), formatearNumero(Math.floor(s.capacidad)))}</small></div>
        ${s.vacia ? `<p class="aviso aviso-existencias">${t.avisoVacia(s.pct)}</p>` : ''}
        ${s.consejo ? `<p class="nota">💡 ${escapar(s.consejo)}</p>` : ''}`;
    const venta = s.aLaVenta.map((p) => `<article class="tarjeta" data-plato="${p.id}">
      <h3>${escapar(p.producto.nombre)}</h3>
      <div class="acciones">
        <label class="interruptor"><input type="checkbox" data-alternar="${p.id}" ${p.activo ? 'checked' : ''}> ${t.aLaVenta}</label>
        <label class="precio">🪙 <input type="number" inputmode="decimal" step="0.05" min="${PRECIO_MINIMO / 100}" max="${precioMaximo(p.id, local) / 100}"
          value="${(p.precio / 100).toFixed(2)}" data-precio="${p.id}" aria-label="Precio de ${escapar(p.producto.nombre)}"></label>
      </div>
      <p>${t.coste} ${formatearMonedas(p.coste)} · ${t.margen(p.margenPct)} (${formatearMonedas(p.margen)}) · ${t.sugerido} ${formatearMonedas(p.sugerido)}</p>
    </article>`).join('');
    const porFichar = s.porFichar.map((p) => {
      const boton = p.puedeFichar
        ? botonCompra(t.fichar, p.investigar, local.dinero, { accion: 'investigarPlato', id: p.id })
        : `<button class="boton" disabled>🔒 ${formatearMonedas(p.investigar)}</button>`;
      return `<article class="tarjeta bloqueada" data-plato="${p.id}">
      <h3>${escapar(p.producto.nombre)}</h3>
      <div class="acciones">${boton}</div>
      <p>${escapar(p.requisito)} ${t.requisitos.precio(formatearMonedas(precioReferencia(p.id, local)))}</p>
    </article>`;
    }).join('');
    return `<section class="seccion-surtido" data-seccion="${s.id}">
      <h4 class="seccion"><span aria-hidden="true">${s.seccion.icono}</span> ${escapar(nombre)} <small>${t.productosDe(s.activos, s.total)}</small>${s.vacia ? ' <span title="Casi sin género" aria-hidden="true">📦</span>' : ''}</h4>
      ${existencias}${venta}${porFichar ? `<h5 class="subseccion">${t.porFichar}</h5>${porFichar}` : ''}
    </section>`;
  }).join('');
  return `${aviso}<p class="nota">${t.intro}</p>${cuerpo}`;
}

/** Local → los límites, el camión, las secciones y «lo que se encuentra» de un comercio. */
function bloqueSuperiorComercio(estado, local, stats) {
  const t = T.negocio.comercio.local;
  const m = modeloLocalComercio(estado, local, stats);
  const num = (v) => (Number.isFinite(v) ? v.toFixed(1) : '∞');
  const filasLim = m.limites.map((l) => `<dt>${l.nombre}</dt><dd class="${l.frena ? 'cuello' : ''}">${num(l.valor)}${l.frena ? ` ${t.teFrena}` : ''}</dd>`).join('');
  const pct = (v) => (v === null ? t.sinDatos : `${v} %`);
  const secciones = m.secciones.map((x) => `<dt>${x.icono} ${escapar(x.nombre)}</dt><dd class="${x.vacia ? 'cuello' : ''}">${formatearNumero(Math.floor(x.existencias))} / ${formatearNumero(Math.floor(x.capacidad))}${x.vacia ? ' 📦' : ''}</dd>`).join('');
  return `
    <h4 class="seccion">${t.capacidad}</h4>
    <dl class="datos">${filasLim}</dl>
    <p class="nota">${t.notaCapacidad}</p>
    <p class="nota cuello-texto" data-cuello="${m.cuello}">💡 <b>${t.cuelloTitulo}:</b> ${escapar(m.nombreCuello)}. ${escapar(m.textoCuello)}</p>
    <h4 class="seccion">${t.almacen}</h4>
    <dl class="datos">
      <dt>${t.camion(m.camion)}</dt><dd>${m.camionesAlDia === 1 ? '1 camión al día' : `${m.camionesAlDia} camiones al día`}</dd>
      <dt>${t.trastienda}</dt><dd>${formatearNumero(Math.floor(m.reservas))} / ${formatearNumero(Math.floor(m.capacidadTrastienda))}</dd>
    </dl>
    <h4 class="seccion">${t.distribucion}</h4>
    <dl class="datos">
      ${secciones}
      <dt>${t.ocupacion}</dt><dd>${t.ocupacionNota(m.ocupacionPct, m.agobio)}</dd>
      <dt>${t.mueblesSinPaso}</dt><dd class="${m.sinAcceso ? 'cuello' : ''}">${m.sinAcceso}</dd>
      <dt>${t.distanciaMedia}</dt><dd>${t.distanciaUnidad(m.distanciaMedia.toFixed(1))}</dd>
    </dl>
    <h4 class="seccion">${t.encontrado}</h4>
    <dl class="datos">
      <dt>${t.encontradoHoy}</dt><dd>${pct(m.encontrado.hoy)}</dd>
      <dt>${t.encontradoAyer}</dt><dd>${pct(m.encontrado.ayer)}</dd>
      <dt>${t.encontradoRecord}</dt><dd>${pct(m.encontrado.record)}</dd>
    </dl>
    <p class="nota">${t.encontradoDe}.</p>`;
}

function panelLocal(estado, local, stats, opciones = {}) {
  const a = stats.analisis;
  const comercio = esComercio(local);
  const lim = comercio ? {} : limitesCapacidad(local, 8, a);
  const minimo = comercio ? 0 : Math.min(...['mesas', 'cocina', 'sala', 'fregado'].map((k) => lim[k]));
  const filasLim = Object.entries(lim).map(([k, v]) =>
    `<dt>${T.limites[k]}</dt><dd class="${v === minimo ? 'cuello' : ''}">${v.toFixed(1)}${v === minimo ? ' ← te frena' : ''}</dd>`).join('');
  const ayer = local.stats.ayer;
  const filasAyer = ayer ? `
    <dt>Clientes</dt><dd>${formatearNumero(Math.floor(ayer.clientes))}</dd>
    <dt>${comercio ? 'Se fueron sin comprar' : 'Se fueron sin comer'}</dt><dd>${formatearNumero(Math.floor(ayer.perdidos))}</dd>
    <dt>Ingresos</dt><dd>🪙 ${formatearMonedas(ayer.ingresos)}</dd>
    <dt>Gastos</dt><dd>🪙 ${formatearMonedas(ayer.gastos)}</dd>
    <dt>Valoración media</dt><dd>${ayer.clientes > 0 ? formatearEstrellas(ayer.sumaValoraciones / ayer.clientes) : '—'} ⭐</dd>`
    : '<dt>Aún no ha terminado ningún día.</dt><dd></dd>';
  const bloqueSuperior = comercio ? bloqueSuperiorComercio(estado, local, stats) : `
    <h4 class="seccion">Capacidad (clientes cada 5 minutos)</h4>
    <dl class="datos">${filasLim}</dl>
    <h4 class="seccion">Distribución</h4>
    <dl class="datos">
      <dt>Mesas en uso · plazas</dt><dd>${stats.mesas} · ${stats.asientos}</dd>
      <dt>Mesas sin paso</dt><dd class="${a.sinAcceso ? 'cuello' : ''}">${a.sinAcceso}</dd>
      <dt>Distancia media del pase</dt><dd>${a.distanciaMedia.toFixed(1)} casillas</dd>
      <dt>Plazas por casilla (sala)</dt><dd>${a.densidad.toFixed(2)}${a.agobio < 1 ? ` · agobio ×${a.agobio.toFixed(2)}` : ''}</dd>
      <dt>Fogones · fregaderos</dt><dd>${String(a.fogones).replace('.', ',')} · ${a.fregaderos}</dd>
    </dl>`;
  return `${bloqueSuperior}
    <h4 class="seccion">Tu local</h4>
    <dl class="datos">
      <dt>${comercio ? 'Calidad del género' : 'Calidad de la cocina'}</dt><dd>×${stats.calidad.toFixed(2)}</dd>
      <dt>Ambiente</dt><dd>${comercio ? stats.ambiente.toFixed(1).replace('.', ',') : stats.ambiente}</dd>
      <dt>Atractivo de la fachada</dt><dd>×${stats.visibilidad.toFixed(2)}</dd>
      <dt>Sueldos al día</dt><dd>🪙 ${formatearMonedas(stats.sueldoDia)}</dd>
      <dt>Abierto sin ti hasta</dt><dd>${stats.limiteHoras} h</dd>
      <dt>Sin ti ganas</dt><dd title="Sin ti el servicio rinde menos: de lo que gana el local mientras no estás, te quedas con esta parte. Las pérdidas no se reducen.">${T.sinTiGanas(factorAusencia(local), textoDuracion(GRACIA_INTERVALOS * MS_POR_INTERVALO))}</dd>
      <dt>Fama del barrio</dt><dd>×${estado.barrio.fama.toFixed(2)}</dd>
      <dt>Clientes en total</dt><dd>${formatearNumero(Math.floor(local.stats.clientesTotales))}</dd>
      <dt>Ingresos en total</dt><dd>🪙 ${formatearMonedas(local.stats.ingresosTotales)}</dd>
    </dl>
    <h4 class="seccion">Ayer</h4>
    <dl class="datos">${filasAyer}</dl>
    ${seccionSeguridad(estado, local, opciones)}
    <h4 class="seccion">Gestión</h4>
    ${listaMejoras(local, 'general')}
    <p class="nota"><button class="enlace" data-accion="repetirTutorial" title="${T.tutorial.repetirAyuda}">🎓 ${T.tutorial.repetir}</button></p>`;
}

/** Texto de una novedad de la calle (lo que ha hecho un vecino). */
export function textoNovedad(estado, r) {
  // `nombre`: el que tenía entonces un vecino que después cerró su restaurante para abrir una tienda (pasarAlComercio, bots.js).
  const nombre = r.nombre ?? estado.locales[r.local]?.nombre ?? 'Un vecino';
  const vecino = estado.locales[r.local];
  const propias = vecino && !r.nombre && esComercio(vecino) ? T.negocio.comercio.calle.novedades : null; // lo que dice la calle de una tienda
  if (r.tipo === 'mejora') {
    const m = MEJORAS[r.id];
    const nombreMejora = vecino ? datosMejora(r.id, vecino).nombre : m.nombre;
    if (r.id === 'ampliacion') return propias ? propias.ampliacion(nombre) : `${nombre} ha ampliado el local.`;
    if (r.id === 'terraza') return propias ? propias.terraza(nombre) : `${nombre} saca más mesas a la acera.`;
    if (m.categoria === 'personal' && r.id !== 'jefe' && r.id !== 'jefe_tienda') return `${nombre} ha contratado: ${nombreMejora.toLowerCase()} (ya tiene ${r.nivel}).`;
    return `${nombre} ha mejorado: ${nombreMejora.toLowerCase()} (nivel ${r.nivel}).`;
  }
  if (r.tipo === 'receta') return propias ? propias.receta(nombre, PLATOS[r.id].nombre.toLowerCase()) : `${nombre} estrena receta: ${PLATOS[r.id].nombre.toLowerCase()}.`;
  if (r.tipo === 'llegada') return `${nombre} ha abierto en la calle.`;
  if (r.tipo === 'salida') return T.expulsion.novedad(nombre);
  if (r.tipo === 'categoria') {
    const c = datosNegocio(estado.locales[r.local]).categorias.find((x) => x.id === r.id);
    return c ? `${nombre} se ha traspasado y abre como ${c.nombre.toLowerCase()} ${c.icono}.` : `${nombre} sube de categoría.`;
  }
  if (r.tipo === 'linea') return `${r.antes} echa el cierre: ahora es ${nombre} ${datosNegocio({ linea: r.id }).categorias[0].icono}.`;
  if (r.tipo === 'objeto') return `${nombre} ha comprado: ${OBJETOS[r.id].nombre.toLowerCase()}.`;
  if (r.tipo === 'prestigio') return textoCambioDeLinea(nombre, r) ?? T.prestigio.novedad(nombre, r.nivel);
  // Sabotajes: la noticia es de la víctima (o del anfitrión, en la regla) y nunca dice quién ha sido (textosSabotajes.js).
  const deSabotaje = textoNovedadSabotaje(r, nombre);
  if (deSabotaje) return deSabotaje;
  const deVecinos = textoNovedadVecinos(estado, r, nombre);
  if (deVecinos) return deVecinos;
  const deAnfitrion = textoNovedadAnfitrion(estado, r, nombre);
  if (deAnfitrion) return deAnfitrion;
  const deEspecial = textoNovedadEspecial(r, nombre);
  if (deEspecial) return deEspecial;
  const deReto = textoNovedadReto(r, nombre);
  if (deReto) return deReto;
  return `${nombre} ha hecho cambios.`;
}

/**
 * Icono de la línea de negocio que abre un vecino en una novedad de la calle (🛒 si abre una tienda, 🍽️ si vuelve a la
 * hostelería); vacío si la novedad no cambia de línea. Los datos son los de la entrada del registro (`id`: línea nueva, `de`:
 * la que deja; en la de los vecinos automáticos que se pasan al comercio, `tipo: 'linea'`). Las de los clientes especiales llevan el suyo.
 */
export function iconoNovedad(r) {
  if (r?.tipo === 'especial') return iconoNovedadEspecial(r);
  const cambia = (r?.tipo === 'prestigio' && r.de !== undefined) || r?.tipo === 'linea';
  return cambia && Object.hasOwn(T.negocio, r.id) ? T.negocio[r.id].icono : '';
}

function precioMedio(local) {
  const activos = datosNegocio(local).idsProductos.filter((id) => local.platos[id].desbloqueado && local.platos[id].activo);
  if (!activos.length) return 0;
  return activos.reduce((a, id) => a + local.platos[id].precio, 0) / activos.length;
}

/** «hace X» para una conexión de hace `ms` milisegundos. */
export function haceTiempo(ms) {
  const min = Math.floor(Math.max(0, ms) / 60000);
  if (min < 60) return `hace ${Math.max(1, min)} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'hace 1 día' : `hace ${d} días`;
}

export const CONECTADO_MS = 2 * 60 * 1000; // conectado si sincronizó hace menos de 2 minutos

/** Punto verde (conectado) o «hace X» para el local de un amigo. */
function indicadorConexion(miembro, ahora) {
  if (!miembro) return '';
  if (miembro.ultimaConexion === null) return '<span class="conexion" title="Aún no se ha conectado">sin conectar</span>';
  const edad = ahora - miembro.ultimaConexion;
  const quien = miembro.nombre ? `${escapar(miembro.nombre)}: ` : '';
  return edad < CONECTADO_MS
    ? `<span class="conexion conectado" title="${quien}conectado ahora"><span class="punto-conexion" aria-hidden="true"></span>conectado</span>`
    : `<span class="conexion" title="${quien}última conexión ${haceTiempo(edad)}">${haceTiempo(edad)}</span>`;
}

/** Estrellas de prestigio ganadas por un local (🌟 N junto a su nombre en la Calle); vacío si no tiene. */
export function etiquetaPrestigio(local) {
  const p = local?.prestigio;
  if (!p || !(p.total > 0 || p.vueltas > 0)) return '';
  return `<span class="etiqueta etiqueta-prestigio" title="${escapar(T.prestigio.etiquetaCalle(p.total, p.vueltas))}">🌟 ${formatearNumero(p.total)}</span>`;
}

/** Ingresos de toda la carrera de un local: los de sus locales anteriores (traspasados) más los del actual. */
export function ingresosCarrera(local) {
  return (local.historial ?? []).reduce((a, h) => a + (h.ingresos ?? 0), 0) + (local.stats?.ingresosTotales ?? 0);
}

/** Sección «Evento de hoy» de la pestaña Calle: el evento de calle (eventos.js), cómo te afecta y el de mañana. */
function seccionEvento(estado) {
  const t = tarjetaEvento(estado);
  if (!t) return '';
  return `<h4 class="seccion">Evento de hoy</h4>
    <div class="evento-hoy${t.id ? '' : ' normal'}" data-evento="${escapar(t.id ?? 'normal')}">
      <span class="evento-icono" aria-hidden="true">${t.icono}</span>
      <div>
        <b>${escapar(t.nombre)}</b>
        <p>${escapar(t.descripcion)}</p>
        ${t.efecto ? `<p class="evento-efecto">${escapar(t.efecto)}</p>` : ''}
        ${t.consejo ? `<p class="nota">💡 ${escapar(t.consejo)}</p>` : ''}
        <p class="evento-manana"><b>Mañana:</b> ${escapar(t.manana)}${t.consejoManana ? ` · 💡 ${escapar(t.consejoManana)}` : ''}</p>
      </div>
    </div>
    <p class="nota">Cada día puede pasar algo que afecta a toda la calle a la vez (también a los vecinos). El de mañana se anuncia la víspera: prepárate.</p>`;
}

// ---------- Clientes especiales (docs/clientes-especiales.md) ----------

/** Las tres cosas en que se fija un personaje, con un ✅ o ❌ según cómo está el local ahora. */
export function listaPrueba(local, personaje, intervalo, stats) {
  return `<ul class="prueba-especial">${pruebaEnLocal(local, personaje, intervalo, stats).map((r) => `<li class="${r.ok ? 'cumple' : 'falta'}">
    <span role="img" aria-label="${r.ok ? T.especiales.cumple : T.especiales.noCumple}">${r.ok ? '✅' : '❌'}</span>
    <span>${escapar(r.texto)}${r.ahora ? ` <small>(${escapar(r.ahora)})</small>` : ''}</span></li>`).join('')}</ul>`;
}

/** Botón que abre el álbum de clientes conocidos (js/ui/panelEspeciales.js). */
export function botonAlbum(local) {
  const { n, total } = cuentaAlbum(local);
  return `<button type="button" class="boton secundario boton-album" data-accion="albumEspeciales">${T.especiales.abrirAlbum(n, total)}</button>`;
}

/** Sección de la pestaña Calle: quién viene hoy a los locales de tu línea, qué busca y cómo lo encontraría en el tuyo. */
export function seccionEspeciales(estado, { sinEspeciales = false } = {}) {
  const tx = T.especiales;
  const local = estado.locales[estado.jugador];
  const titulo = `<h4 class="seccion">${tx.seccion}</h4>`;
  if (!estado.barrio.especiales) return `${titulo}<p class="nota">${sinEspeciales ? tx.servidorAntiguo : tx.sinEstrenar}</p>`;
  const stats = estadisticasLocal(local);
  const visitas = visitasDeHoy(estado);
  const filas = visitas.map((v) => {
    const donde = v.situacion === 'aqui' ? tx.enTuLocal : v.situacion === 'otro' ? tx.enOtro(v.donde ?? '') : v.situacion === 'pasado' ? tx.yaHaVenido
      : `${tx.aEsoDe(v.hora)}${v.tuyo ? ` · 💛 ${tx.vieneATuLocal}` : ''}`;
    const prueba = v.situacion === 'aqui' || v.situacion === 'vendra';
    return `<li class="visita-especial ${v.situacion}" data-especial="${v.id}">
      <span class="visita-icono" aria-hidden="true">${v.personaje.icono}</span>
      <div><b>${escapar(v.personaje.nombre)}</b>, ${escapar(tx.personajes[v.id].quien)} · <span class="visita-donde">${escapar(donde)}</span>
        ${prueba ? listaPrueba(local, v.personaje, v.intervalo, stats) : ''}</div></li>`;
  }).join('');
  return `${titulo}
    <p class="nota">${tx.intro}${filas ? ` ${tx.ahoraTuLocal}` : ''}</p>
    ${filas ? `<ul class="visitas-especiales">${filas}</ul>` : `<p class="nota">${tx.hoyNadie}</p>`}
    ${botonAlbum(local)}`;
}

// ---------- Sabotajes (docs/sabotaje.md, fase S2) ----------

/** Una defensa de la pestaña Local → Seguridad: lo que hace, cómo está y el botón de compra. */
function tarjetaDefensa(local, id, intervalo, permitidos) {
  const d = DEFENSAS[id];
  const t = T.sabotaje.seguridad;
  const coste = costeDefensa(id, local);
  const lista = defensaLista(local, id, intervalo);
  const comprada = id === 'vigilante' ? lista : Object.hasOwn(local.defensas ?? {}, id);
  let estadoTexto = '';
  if (comprada) {
    if (id === 'alarma') estadoTexto = lista ? t.lista : t.rearmando(duracionReal(local.defensas.alarma.lista - intervalo));
    else if (id === 'vigilante') estadoTexto = t.vigilanteHasta(duracionReal(local.defensas.vigilante.hasta - intervalo));
    else estadoTexto = t.puesta;
  }
  let boton;
  if (comprada) boton = `<button class="boton comprar maximo" disabled><small>Estado</small><b>✔ ${escapar(estadoTexto)}</b></button>`;
  else if (!permitidos) boton = `<button class="boton comprar" disabled title="${escapar(T.sabotaje.botonApagado)}"><small>${t.sinSabotajes}</small><b>🪙 ${formatearMonedas(coste)}</b></button>`;
  else boton = botonPrecio('Comprar', coste, local.dinero, { accion: 'comprarDefensa', id });
  const clase = comprada ? 'maxima' : permitidos && local.dinero >= coste ? 'asequible' : '';
  return `<article class="mejora defensa ${clase}" data-defensa="${id}">
    <div class="mejora-icono" style="--tono:#c9d6e8" aria-hidden="true">${d.icono}</div>
    <h3>${escapar(d.nombre)}</h3>
    <p>${escapar(d.descripcion)}</p>
    <p class="sueldo">${escapar(t.detalle[id])}</p>
    <div class="mejora-compra">${boton}</div>
  </article>`;
}

/**
 * Local → «Seguridad»: las cuatro defensas, tu mala fama, las últimas bromas que te han gastado y las revanchas. Solo en
 * una calle con amigos o con los sabotajes permitidos (en solitario no hay a quién temer).
 * opciones: { enLinea, servidorAntiguo }
 */
export function seccionSeguridad(estado, local, { enLinea = false, servidorAntiguo = false } = {}) {
  if (local.bot || !admiteSabotajes(local)) return ''; // un comercio no recibe ni gasta bromas
  const permitidos = sabotajesPermitidos(estado);
  if (!enLinea && !permitidos) return '';
  const t = T.sabotaje.seguridad;
  const i = estado.intervalo;
  const mf = permitidos ? malaFama(local, i) : 0;
  const recibidas = (local.sabotajes?.recibidos ?? []).slice(-5).reverse().map((r) => {
    const ui = datosUi(r.id);
    if (!ui) return '';
    const quien = r.de !== undefined ? ` · ${t.grabada(escapar(estado.locales[r.de]?.nombre ?? T.sabotaje.vecino))}` : '';
    const ayuda = r.ayuda !== undefined ? ` · ${t.ayudado(escapar(estado.locales[r.ayuda]?.nombre ?? T.sabotaje.vecino))}` : '';
    return `<li><span aria-hidden="true">${ui.icono}</span> ${escapar(ui.nombre)} <small>· ${escapar(textoFinal(r.como))}${ayuda}${quien}</small></li>`;
  }).join('');
  const revanchas = permitidos && enLinea && !servidorAntiguo
    ? (local.sabotajes?.revanchas ?? []).filter((r) => i < r.hasta && estado.locales[r.contra] && !estado.locales[r.contra].bot).map((r) => `<li>
        <span>${escapar(t.revancha(estado.locales[r.contra].nombre, duracionReal(r.hasta - i)))}</span>
        <button type="button" class="boton secundario" data-broma="${r.contra}">${t.devolver}</button></li>`).join('')
    : '';
  return `<section class="seguridad" aria-label="${t.titulo}">
    <h4 class="seccion">${t.titulo}</h4>
    <p class="nota">${t.nota}</p>
    ${permitidos ? '' : `<p class="aviso">${t.apagado}</p>`}
    ${IDS_DEFENSAS.map((id) => tarjetaDefensa(local, id, i, permitidos)).join('')}
    ${mf > 0 ? `<p class="nota mala-fama-propia">${t.malaFama(mf, MALA_FAMA_VETO)}</p>` : ''}
    <h5 class="subseccion">${t.recibidas}</h5>
    ${recibidas ? `<ul class="novedades">${recibidas}</ul>` : `<p class="nota">${t.sinRecibidas}</p>`}
    ${revanchas ? `<h5 class="subseccion">${t.revanchas}</h5><p class="nota">${t.revanchaNota}</p><ul class="lista-revanchas">${revanchas}</ul>` : ''}
  </section>`;
}

/** Quién es el anfitrión de la calle (lo ven todos) y, si lo eres tú, el botón para ceder el puesto (js/ui/panelAnfitrion.js). */
function filaAnfitrion(estado, sinCeder) {
  const t = T.anfitrion;
  const a = estadoAnfitrion(estado);
  const quien = `<p class="regla-estado"><b>${escapar(t.quien(a.nombre, a.eres))}</b></p>`;
  if (!a.eres) return quien;
  const motivo = sinCeder ? t.servidorAntiguo : !a.candidatos.length ? t.sinCandidatos : a.espera ? t.espera(a.espera) : null;
  return `${quien}
      <button type="button" class="boton secundario regla-ceder" data-accion="cederAnfitrion" ${motivo ? 'disabled aria-describedby="ceder-motivo"' : ''}>${t.boton}</button>
      ${motivo ? `<p class="nota" id="ceder-motivo">${motivo}</p>` : ''}`;
}

/**
 * Pestaña Calle → «Reglas de la calle»: quién es el anfitrión y si se permiten los sabotajes (lo ven todos) y, solo para el
 * anfitrión, ceder el puesto y el interruptor. Solo en una calle con amigos.
 * opciones: { enLinea, servidorAntiguo, sinCeder (el servidor aún no sabe ceder el anfitrión), sinReglaRetos (ni cambiar los retos) }
 */
export function seccionRegla(estado, { enLinea = false, servidorAntiguo = false, sinCeder = false, sinReglaRetos = false } = {}) {
  if (!enLinea) return '';
  const r = estadoRegla(estado);
  const t = T.sabotaje.regla;
  let control;
  if (servidorAntiguo) control = `<p class="aviso">${t.servidorAntiguo}</p>`;
  else if (r.esAnfitrion) {
    control = `<button type="button" class="boton secundario regla-interruptor" role="switch" aria-checked="${r.activo}"
        data-accion="reglaSabotajes" data-valor="${r.siguiente ? 'si' : 'no'}" ${r.puedeCambiar ? '' : 'disabled'}>
        <span class="interruptor-pista" aria-hidden="true"><span></span></span> ${t.interruptor}</button>
      ${r.espera ? `<p class="nota">${t.espera(r.espera)}</p>` : ''}
      <p class="nota">${t.aviso}</p>`;
  } else control = `<p class="nota">${t.soloAnfitrion(escapar(r.anfitrion))}</p>`;
  return `<h4 class="seccion">${t.titulo}</h4>
    <div class="regla-calle" data-regla="anfitrion">
      ${filaAnfitrion(estado, sinCeder || servidorAntiguo)}
    </div>
    <div class="regla-calle" data-regla="sabotajes" data-activo="${r.activo}">
      <p class="regla-estado"><b>${t.estado(r.activo)}</b></p>
      <p class="nota">${t.nota}</p>
      ${control}
    </div>
    ${reglaDeRetos(estado, sinReglaRetos || servidorAntiguo)}`;
}

/** El interruptor de los retos de calle, dentro de «Reglas de la calle» (js/ui/textosRetos.js). */
function reglaDeRetos(estado, sinActualizar) {
  const r = estadoReglaRetos(estado);
  const t = T.retos.regla;
  let control;
  if (sinActualizar) control = `<p class="aviso">${t.servidorAntiguo}</p>`;
  else if (r.esAnfitrion) {
    control = `<button type="button" class="boton secundario regla-interruptor" role="switch" aria-checked="${r.activo}"
        data-accion="reglaRetos" data-valor="${r.siguiente ? 'si' : 'no'}" ${r.puedeCambiar ? '' : 'disabled'}>
        <span class="interruptor-pista" aria-hidden="true"><span></span></span> ${t.interruptor}</button>
      ${r.espera ? `<p class="nota">${t.espera(r.espera)}</p>` : ''}`;
  } else control = `<p class="nota">${t.soloAnfitrion(escapar(r.anfitrion))}</p>`;
  return `<div class="regla-calle" data-regla="retos" data-activo="${r.activo}">
      <p class="regla-estado"><b>${t.estado(r.activo)}</b></p>
      <p class="nota">${t.nota}</p>
      ${control}
    </div>`;
}

/** Una barra con su tanto por ciento (se queda en el 100 aunque alguien ponga más de su parte). */
function barraReto(pct, etiqueta) {
  const ancho = Math.min(100, pct);
  return `<span class="barra-nivel" role="progressbar" aria-label="${escapar(etiqueta)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${ancho}"><span style="width:${ancho}%"></span></span>`;
}

/**
 * Pestaña Calle → «Reto de la semana» (docs/retos-de-calle.md): lo que lleva la calle, lo que ha puesto cada uno, lo que queda y
 * el premio. Solo con dos personas o más; en una calle con amigos en la que aún estás solo, se cuenta que existe.
 * opciones: { enLinea, retosConfirmados (¿ha mandado ya el servidor los retos? Si no, lo que sale aquí es solo una suposición) }
 */
export function seccionReto(estado, { enLinea = false, retosConfirmados = true } = {}) {
  const t = T.retos;
  const e = estadoReto(estado);
  const seccion = (html) => `<section class="reto-calle" aria-label="${t.titulo}"><h4 class="seccion">${t.titulo}</h4>${html}</section>`;
  if (!e) return enLinea ? seccion(`<p class="nota">${t.sola}</p>`) : '';
  if (enLinea && !retosConfirmados) return seccion(`<p class="nota">${t.esperando}</p>`);
  const pie = [
    e.premio ? `<p class="reto-premio">${t.premioActivo(e.premio)}</p>` : '',
    e.alma ? `<p class="reto-alma">${e.alma.tuyo ? t.alma.eres : escapar(t.alma.es(e.alma.nombre))}</p>` : '',
    e.fallido !== null ? `<p class="nota">${t.fallido(e.fallido)}</p>` : '',
    e.hechos > 0 ? `<p class="nota">🏅 ${t.hechos(e.hechos)}</p>` : '',
  ].join('');
  if (!e.reto) return seccion(`<p class="nota">${e.activos ? t.sinReto : t.apagados}</p>${pie}`);
  const { reto } = e;
  const filas = reto.filas.map((f) => `<li class="reto-fila${f.tuyo ? ' tuyo' : ''}" data-local="${f.indice}">
      <span class="reto-quien">${f.primero ? '<span aria-hidden="true">✨</span> ' : ''}<b>${escapar(f.nombre)}</b>${f.tuyo ? ' <span class="etiqueta tuya">Tú</span>' : ''}</span>
      <span class="reto-cantidad">${f.cantidad}</span>
      ${barraReto(f.pct, f.nombre)}
      <small>${f.tuyo ? t.tuParte(f.pct) : t.parte(f.pct)}</small>
    </li>`).join('');
  return seccion(`<div class="reto-tarjeta${reto.hecho ? ' hecho' : ''}" data-reto="${escapar(reto.id)}">
      <h3><span aria-hidden="true">${reto.icono}</span> ${escapar(reto.nombre)}</h3>
      <p>${escapar(reto.descripcion)}</p>
      <div class="niveles reto-total">${barraReto(reto.pct, reto.nombre)}<b>${reto.pct} %</b></div>
      <p class="reto-cifras"><b>${t.lleva(reto.lleva, reto.objetivo)}</b> · ${reto.hecho ? `${t.conseguido} ${t.siguiente}` : t.quedan(reto.quedan)}</p>
      <h5 class="subseccion">${t.aporte}</h5>
      <ul class="reto-aportes">${filas}</ul>
      ${reto.otros ? `<p class="nota">${t.otros(reto.otros)}</p>` : ''}
      <p class="nota">${t.parteNota}</p>
      ${reto.hecho ? '' : `<p class="nota">🎁 ${t.premio}</p>`}
    </div>${pie}`);
}

/** Etiqueta con la línea de negocio de un local de otra línea que el restaurante (vacía en un restaurante, para no cambiarlo). */
function etiquetaLinea(local) {
  if (!esComercio(local)) return '';
  const t = textosDe(local);
  return ` <span class="etiqueta linea-negocio" title="${escapar(T.negocio.comercio.calle.etiquetaLinea(t.nombre))}">${t.icono} ${escapar(t.nombre)}</span>`;
}

/**
 * Final de la pestaña Calle → «Salir de la calle» (en una calle con amigos). El anfitrión no puede: se le dice por qué.
 * opciones: { enLinea, sinExpulsar (motivo por el que ahora no se puede, o null) }
 */
export function seccionSalir(estado, { enLinea = false, sinExpulsar = null } = {}) {
  if (!enLinea) return '';
  const t = T.expulsion.salir;
  return `<h4 class="seccion">${t.titulo}</h4>
    ${esAnfitrion(estado, estado.jugador) ? `<p class="nota">${t.anfitrion}</p>` : `<p class="nota">${t.nota}</p>${botonSalir(sinExpulsar)}`}`;
}

/** Botón «Salir de la calle» (pestañas Calle y Amigos), apagado y con su motivo a la vista si ahora no se puede. */
export function botonSalir(sinExpulsar = null) {
  return `${sinExpulsar ? `<p class="aviso" id="motivo-salir">${escapar(sinExpulsar)}</p>` : ''}
    <button type="button" class="boton secundario salir-calle" data-accion="salirCalle" ${sinExpulsar ? 'disabled aria-describedby="motivo-salir"' : ''}>${T.expulsion.salir.boton}</button>`;
}

/**
 * opciones: { miembros: [{ indice, nombre, ultimaConexion }] (calle con amigos), ahora (ms), visitando (índice o null),
 *             enLinea (¿calle con amigos?), servidorAntiguo (el servidor aún no sabe de sabotajes),
 *             sinExpulsar (por qué no se puede ahora quitar a nadie ni salir, o null),
 *             sinEspeciales (el servidor aún no sabe de clientes especiales) }
 */
function panelCalle(estado, elegido, opciones = {}) {
  const { miembros = [], ahora = Date.now(), visitando = null, enLinea = false, servidorAntiguo = false, sinExpulsar = null } = opciones;
  const permitidos = sabotajesPermitidos(estado);
  const yoBromeo = admiteSabotajes(estado.locales[estado.jugador]); // un comercio no gasta bromas (ni se las gastan)
  const porIndice = new Map(miembros.map((m) => [m.indice, m]));
  const filas = estado.locales.map((l, k) => ({ l, k, hoy: l.stats.hoy.clientes, ayer: l.stats.ayer?.clientes ?? 0, cat: l.categoria ?? 0 }));
  const total = filas.reduce((a, f) => a + f.hoy, 0);
  // Quien tiene un local de más categoría va por delante; a igual categoría, quien tiene más clientes hoy.
  filas.sort((a, b) => b.cat - a.cat || b.hoy - a.hoy || b.l.fama - a.l.fama);
  const lista = filas.map((f, puesto) => {
    const tuyo = f.k === estado.jugador;
    const etiqueta = tuyo ? '<span class="etiqueta tuya">Tú</span>'
      : `<span class="etiqueta" title="${escapar(ESTRATEGIAS[f.l.bot?.estrategia]?.descripcion ?? '')}">${escapar(f.l.bot ? ESTRATEGIAS[f.l.bot.estrategia]?.nombre ?? 'Vecino' : 'Amigo')}</span>`;
    const cuota = total > 0 ? Math.round((100 * f.hoy) / total) : 0;
    const plazas = estadisticasLocal(f.l).asientos;
    const conexion = !tuyo && !f.l.bot ? indicadorConexion(porIndice.get(f.k), ahora) : '';
    const ver = visitando === f.k ? '<span class="etiqueta">Visitando</span>'
      : `<button class="boton secundario ver-dentro" data-visitar="${f.k}" title="${tuyo ? 'Entrar en tu local' : 'Ver el local por dentro (solo mirar)'}">${tuyo ? 'Entrar' : 'Ver por dentro'}</button>`;
    // Sabotajes: «Gastar una broma» a otro jugador (apagado si la calle no los permite) y la etiqueta de mala fama.
    const broma = enLinea && !servidorAntiguo && !tuyo && !f.l.bot && yoBromeo && admiteSabotajes(f.l)
      ? `<button type="button" class="boton secundario broma" data-broma="${f.k}" ${permitidos ? '' : `disabled title="${escapar(T.sabotaje.botonApagado)}"`}
          aria-label="${escapar(T.sabotaje.botonTitulo(f.l.nombre))}">${T.sabotaje.boton}</button>` : '';
    // Buen vecino: el botón (dice si te propone una alianza o si le hace falta una mano) y sus etiquetas.
    const vecino = enLinea && !servidorAntiguo && vecinoValido(estado, f.k)
      ? `<button type="button" class="boton ${relacionCon(estado, f.k).propone ? 'principal' : 'secundario'} vecino" data-vecino="${f.k}"
          aria-label="${escapar(T.vecinos.botonTitulo(textoBoton(estado, f.k), f.l.nombre))}">${textoBoton(estado, f.k)}</button>` : '';
    // Solo para el anfitrión: quitar de la calle a otra persona (pide confirmación, js/ui/panelExpulsion.js).
    const quitar = enLinea && puedeQuitar(estado, f.k)
      ? `<button type="button" class="boton secundario quitar" data-quitar="${f.k}" ${sinExpulsar ? `disabled title="${escapar(sinExpulsar)}" aria-describedby="motivo-quitar"` : ''}
          aria-label="${escapar(T.expulsion.quitar.botonTitulo(f.l.nombre))}">${T.expulsion.quitar.boton}</button>` : '';
    const deVecino = etiquetasVecino(estado, f.k)
      .map((x) => `<span class="etiqueta vecino-${x.id}" title="${escapar(x.titulo)}">${escapar(x.texto)}</span>`).join(' ');
    const alma = etiquetaAlma(estado, f.k); // el título del último reto de calle conseguido
    const deReto = alma ? `<span class="etiqueta alma-calle" title="${escapar(alma.titulo)}">${alma.texto}</span>` : '';
    const mf = permitidos && !f.l.bot ? malaFama(f.l, estado.intervalo) : 0;
    const etiquetaMala = mf >= MALA_FAMA_SUMA ? `<span class="etiqueta mala-fama" title="${escapar(T.sabotaje.malaFamaTitulo(mf))}">${T.sabotaje.malaFama}</span>` : '';
    return `<li class="fila-local${tuyo ? ' tuyo' : ''}${elegido === f.k ? ' elegida' : ''}" data-local="${f.k}">
      <span class="puesto">${puesto + 1}</span>
      <div>
        <b>${escapar(f.l.nombre)}</b> ${etiquetaPrestigio(f.l)} ${etiqueta}${etiquetaLinea(f.l)} ${etiquetaMala} ${deReto} ${deVecino} ${conexion}
        <span class="categoria-fila" title="${escapar(categoriaDe(f.l).nombre)}">${categoriaDe(f.l).icono} ${escapar(categoriaDe(f.l).nombre)}</span>
        <div class="barra-cuota" title="${cuota} % de los clientes de la calle hoy"><span style="width:${cuota}%"></span></div>
        <small>⭐ ${formatearEstrellas(f.l.fama)} · ${formatearNumero(Math.floor(f.hoy))} clientes hoy (${cuota} %) · ayer ${formatearNumero(Math.floor(f.ayer))}
          · precio medio 🪙 ${formatearMonedas(Math.round(precioMedio(f.l)))}${esComercio(f.l) ? '' : ` · ${plazas} plazas`} · estilo ${nombreEstilo(f.l.estilo, f.l).toLowerCase()}</small>
      </div>
      <div class="fila-botones">${ver}${broma}${vecino}${quitar}</div>
    </li>`;
  }).join('');
  // El motivo, también a la vista: en el móvil no hay `title` que mirar.
  const avisoQuitar = enLinea && sinExpulsar && filas.some((f) => puedeQuitar(estado, f.k)) ? `<p class="aviso" id="motivo-quitar">${escapar(sinExpulsar)}</p>` : '';
  // Clasificación de carrera: categoría y, a igual categoría, lo ingresado en toda la carrera (también en los
  // locales ya traspasados).
  const carrera = estado.locales.map((l, k) => ({ l, k, cat: l.categoria ?? 0, total: ingresosCarrera(l) }))
    .sort((a, b) => b.cat - a.cat || b.total - a.total || a.k - b.k)
    .map((f, puesto) => `<li class="fila-carrera${f.k === estado.jugador ? ' tuyo' : ''}" data-carrera="${f.k}">
      <span class="puesto">${puesto + 1}</span>
      <span class="nombre-carrera"><b>${escapar(f.l.nombre)}</b> ${etiquetaPrestigio(f.l)}${f.k === estado.jugador ? ' <span class="etiqueta tuya">Tú</span>' : ''}</span>
      <span class="categoria-fila" title="${escapar(categoriaDe(f.l).nombre)}">${categoriaDe(f.l).icono}</span>
      <span class="total-carrera" title="Ingresos de toda la carrera">🪙 ${formatearMonedas(Math.round(f.total))}</span>
    </li>`).join('');
  const novedades = estado.registro.filter((r) => r.local !== estado.jugador || r.tipo === 'reto').slice(-10).reverse()
    .map((r) => `<li>${iconoNovedad(r) ? `<span class="icono-linea" aria-hidden="true">${iconoNovedad(r)}</span> ` : ''}${escapar(textoNovedad(estado, r))}</li>`).join('') || '<li>Todavía nada: la calle acaba de abrir.</li>';
  return `
    <p class="nota">Los clientes eligen entre todos los locales de la calle por precio, calidad, espera, ambiente y fama.
      Lo que gana un local lo pierde otro, pero cada mejora de cualquiera sube la <b>fama del barrio</b> y trae más gente para todos.
      Haz clic en una fachada para ver ese local aquí.</p>
    ${seccionReto(estado, opciones)}
    ${seccionRegla(estado, opciones)}
    <dl class="datos"><dt>Fama del barrio</dt><dd>×${estado.barrio.fama.toFixed(2).replace('.', ',')} paseantes</dd></dl>
    ${seccionEvento(estado)}
    ${seccionEspeciales(estado, opciones)}
    <h4 class="seccion">Hoy en la calle</h4>
    <ol class="clasificacion">${lista}</ol>
    ${avisoQuitar}
    <h4 class="seccion">Clasificación de carrera</h4>
    <p class="nota">Por categoría y, a igual categoría, por lo ingresado en toda la carrera (también en los locales traspasados).</p>
    <ol class="clasificacion-carrera">${carrera}</ol>
    <h4 class="seccion">Novedades de los vecinos</h4>
    <ul class="novedades">${novedades}</ul>
    ${seccionSalir(estado, opciones)}`;
}


/** Cifra de una misión para mostrarla: monedas, estrellas con coma decimal o número entero. */
function valorMision(tipo, v) {
  if (tipo === 'ingresosDia') return `🪙 ${formatearMonedas(v)}`;
  if (tipo === 'fama') return formatearEstrellas(Math.floor(v * 10) / 10);
  return formatearNumero(Math.floor(v));
}

function filaMision(m) {
  const pct = Math.min(100, Math.round((100 * m.actual) / m.objetivo));
  return `<article class="mision${m.hecha ? ' hecha' : ''}" data-mision="${escapar(m.id)}">
    <span class="mision-check" aria-label="${m.hecha ? 'Cumplida' : 'Pendiente'}">${m.hecha ? '✔' : ''}</span>
    <h3>${escapar(m.texto)}</h3>
    <div class="niveles"><span class="barra-nivel" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></span>
      <span class="texto-nivel">${valorMision(m.tipo, m.actual)} / ${valorMision(m.tipo, m.objetivo)}</span></div>
  </article>`;
}

const NOMBRES_NIVEL = { facil: 'Fácil', media: 'Media', dificil: 'Difícil' };

/** Cifra de una misión diaria: monedas, estrellas o número entero. */
function valorDiariaTexto(m, v) {
  if (m.tipo === 'ingresosDia') return `🪙 ${formatearMonedas(v)}`;
  if (m.tipo === 'valoracionDia') return `${formatearEstrellas(Math.floor(v * 10) / 10)} ★`;
  return formatearNumero(Math.floor(v));
}

function filaDiaria(local, d, m) {
  const actual = valorDiaria(d, m);
  // La de valoración avanza con los clientes que faltan para el mínimo (la media se enseña al lado).
  const pct = m.hecha ? 100 : m.tipo === 'valoracionDia'
    ? Math.min(actual >= m.objetivo ? 99 : 90, Math.round((100 * Math.min(d.cuenta.clientes, m.minClientes)) / m.minClientes))
    : Math.min(99, Math.round((100 * actual) / m.objetivo));
  const premio = premioDiaria(local, m.nivel);
  const boton = m.reclamada ? '<span class="etiqueta reclamada">✔ Reclamada</span>'
    : `<button class="boton comprar reclamar" data-accion="reclamarDiaria" data-id="${escapar(m.id)}" ${m.hecha ? '' : 'disabled'}>
        <small>${m.hecha ? 'Reclamar' : 'Premio'}</small><b>🪙 ${formatearMonedas(premio)}</b></button>`;
  const progreso = m.tipo === 'valoracionDia'
    ? `${valorDiariaTexto(m, actual)} / ${valorDiariaTexto(m, m.objetivo)} · ${formatearNumero(Math.floor(d.cuenta.clientes))} / ${formatearNumero(m.minClientes)} clientes`
    : `${valorDiariaTexto(m, actual)} / ${valorDiariaTexto(m, m.objetivo)}`;
  return `<article class="diaria nivel-${m.nivel}${m.hecha ? ' hecha' : ''}${m.reclamada ? ' reclamada' : ''}" data-diaria="${escapar(m.id)}">
    <span class="mision-check" aria-label="${m.hecha ? 'Cumplida' : 'Pendiente'}">${m.hecha ? '✔' : ''}</span>
    <h3><span class="nivel-diaria">${NOMBRES_NIVEL[m.nivel] ?? ''}</span> ${escapar(textoDiaria(m))}</h3>
    <div class="niveles"><span class="barra-nivel" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></span>
      <span class="texto-nivel">${progreso}</span></div>
    ${boton}
  </article>`;
}

/** Tarjeta de las misiones diarias y la racha (arriba de la pestaña Misiones). */
function tarjetaDiarias(local, intervalo) {
  const d = local.diaria;
  if (!d) return '';
  const dia = diaDeIntervalo(intervalo);
  const racha = rachaVigente(local, dia);
  const extra = extraRacha(racha);
  const quedanMin = Math.max(1, Math.ceil(((INTERVALOS_POR_DIA - (intervalo - dia * INTERVALOS_POR_DIA)) * MS_POR_INTERVALO) / 60000));
  const todas = todasHechas(d);
  const bonus = d.bonus ? '<span class="etiqueta reclamada">✔ Reclamado</span>'
    : `<button class="boton comprar reclamar" data-accion="reclamarDiaria" data-id="bonus" ${todas ? '' : 'disabled'}>
        <small>${todas ? 'Reclamar' : 'Con las tres'}</small><b>🪙 ${formatearMonedas(premioDiaria(local, 'bonus'))}</b></button>`;
  const textoRacha = racha > 0
    ? `🔥 Racha de <b>${racha} ${racha === 1 ? 'día' : 'días'}</b>${extra > 0 ? ` · premios <b>+${extra} %</b>` : ''}`
    : '🔥 Sin racha: cumple una misión diaria hoy para empezarla';
  return `<section class="tarjeta-diarias" aria-label="Misiones diarias">
    <header><h4 class="seccion">📅 Misiones diarias</h4><span class="racha${racha > 0 ? ' activa' : ''}" title="Días seguidos cumpliendo al menos una misión diaria. Cada día a partir del segundo sube los premios un 10 % (hasta +${RACHA_TOPE} %). Se pierde si pasa un día sin cumplir ninguna.">${textoRacha}</span></header>
    <div class="misiones">${d.misiones.map((m) => filaDiaria(local, d, m)).join('')}
      <article class="diaria bonus${todas ? ' hecha' : ''}${d.bonus ? ' reclamada' : ''}" data-diaria="bonus">
        <span class="mision-check" aria-hidden="true">🎁</span>
        <h3>Premio extra por cumplir las tres</h3>
        <div class="niveles"><span class="texto-nivel">${d.misiones.filter((m) => m.hecha).length} de ${d.misiones.length} cumplidas</span></div>
        ${bonus}
      </article>
    </div>
    <p class="nota">Se cumplen solas mientras tu local trabaja, también sin ti. Se renuevan en ${quedanMin} min (cada día de juego): lo que no reclames antes se pierde.</p>
  </section>`;
}

function panelMisiones(local, analisis, intervalo = 0) {
  const actual = local.categoria ?? 0;
  const { categorias, ultimaCategoria } = datosNegocio(local);
  const cat = categorias[actual];
  const misiones = progresoMisiones(local, analisis);
  const hechas = misiones.filter((m) => m.hecha).length;
  const motivo = motivoNoSubir(local, analisis);
  const pasos = categorias.map((c, i) => {
    const estado = i < actual ? 'hecho' : i === actual ? 'actual' : 'bloqueado';
    return `<li class="paso ${estado}" title="${escapar(c.nombre)}${i < actual ? ' (superada)' : i > actual ? ' (por desbloquear)' : ' (la de ahora)'}">
      <span class="paso-icono" aria-hidden="true">${i < actual ? '✔' : i > actual ? '🔒' : c.icono}</span><small>${escapar(c.nombre)}</small></li>`;
  }).join('');
  const siguiente = categorias[actual + 1];
  const historial = (local.historial ?? []).length
    ? `<h4 class="seccion">Locales anteriores</h4><ul class="novedades">${local.historial.map((h) =>
      `<li>${categoriaDe(h).icono} ${escapar(categoriaDe(h).nombre)}: ${formatearNumero(Math.floor(h.clientes))} clientes · 🪙 ${formatearMonedas(h.ingresos)}${h.estrellas !== undefined ? ` · <b>${T.prestigio.cerroCon(h.estrellas)}</b>` : ''}</li>`).join('')}</ul>`
    : '';
  let cierre;
  if (actual >= ultimaCategoria) {
    cierre = `<div class="enhorabuena"><span aria-hidden="true">🏆</span><p><b>¡Enhorabuena!</b> Tienes el local de más categoría de la calle.
      ${motivoNoPrestigiar(local, analisis) ? T.prestigio.enhorabuenaFalta : T.prestigio.enhorabuenaListo}</p></div>`;
  } else {
    cierre = `<button class="boton comprar traspaso" data-accion="traspasar" ${motivo ? 'disabled' : ''}>
        <small>${motivo ? 'Cuando cumplas todas las misiones' : '¡Todo listo!'}</small><b>Traspasar y abrir: ${escapar(siguiente.nombre)} ${siguiente.icono}</b></button>
      <p class="nota">${motivo ? `${escapar(motivo)} (${hechas} de ${misiones.length}).` : 'Empiezas de cero: tu nuevo local ganará más dinero, pero todo costará más y la clientela será más exigente.'}</p>`;
  }
  return `<article class="mejora categoria-actual">
      <div class="mejora-icono" style="--tono:#f2d28a" aria-hidden="true">${cat.icono}</div>
      <h3>${escapar(cat.nombre)}</h3>
      <p>${escapar(cat.descripcion)}</p>
      <p class="sueldo">📈 Ingresos ×${String(cat.multiplicador / 100).replace('.', ',')} · 💸 costes ×${String(cat.costes / 100).replace('.', ',')}${cat.exigencia > 100 ? ` · 🧐 clientes +${cat.exigencia - 100} % exigentes` : ''} · categoría ${actual + 1} de ${categorias.length}</p>
    </article>
    <ol class="recorrido" aria-label="Recorrido de categorías">${pasos}</ol>
    ${tarjetaDiarias(local, intervalo)}
    <h4 class="seccion">Misiones de la categoría (${hechas}/${misiones.length})</h4>
    <div class="misiones">${misiones.map(filaMision).join('')}</div>
    ${cierre}
    ${seccionPrestigio(local, analisis)}
    ${historial}`;
}

// ---------- Prestigio: «Abrir un nuevo negocio» (js/sim/prestigio.js) ----------

/** Texto de lo que da una mejora permanente con un valor (datos/prestigio.js: valores). */
export function textoValorPrestigio(id, v, linea = 'restaurante') {
  const comercio = linea === LINEA_COMERCIO;
  switch (id) {
    case 'ahorros': return v ? `+🪙 ${formatearMonedas(v)} al abrir (en ${comercio ? 'una tienda de barrio' : 'un bar'}; más en las categorías altas)` : 'Sin ahorros';
    case 'fama_inicial': return `abres con ${formatearEstrellas(FAMA_INICIAL + v / 100)} de fama`;
    case 'propinas': return v ? `+${v} % de lo que cobras` : 'sin propina extra';
    case 'sin_conexion': return `sin ti ganas el ${FACTOR_AUSENCIA + v} %`;
    case 'proveedores': return v ? `−${v} % en mejoras, muebles, ${comercio ? 'proveedores' : 'recetas'} y sueldos` : 'precios de siempre';
    case 'diarias': return v ? `+${v} % de premio en las misiones diarias` : 'premios de siempre';
    case 'recetario':
      if (comercio) return v ? `fichar proveedores −${v} % y abres con el de pasta y arroz` : 'proveedores a precio normal';
      return v ? `recetas −${v} % y abres con el guiso de lentejas` : 'recetas a precio normal';
    case 'nombre_conocido': return v ? `+${v} % de atractivo de la fachada` : 'atractivo de siempre';
    default: return String(v);
  }
}

function tarjetaMejoraPrestigio(local, id) {
  const linea = idLinea(local);
  const m = { ...MEJORAS_PRESTIGIO[id], ...textosMejoraPrestigio(id, linea) }; // icono, nombre y descripción de la línea del local
  const p = prestigioDe(local);
  const nivel = nivelPrestigio(local, id);
  const alMaximo = nivel >= m.max;
  const coste = costeMejoraPrestigio(id, nivel);
  const puede = !alMaximo && p.estrellas >= coste && !local.bot;
  const pips = Array.from({ length: m.max }, (_, i) => `<span class="pip${i < nivel ? ' lleno' : ''}"></span>`).join('');
  const ahora = textoValorPrestigio(id, m.valores[nivel], linea);
  const siguiente = alMaximo ? '' : ` · ${T.prestigio.siguiente}: ${textoValorPrestigio(id, m.valores[nivel + 1], linea)}`;
  // Las estrellas no son dinero: el botón no lleva data-coste (actualizarBotones solo mira las monedas).
  const boton = alMaximo
    ? `<button class="boton comprar maximo" disabled><small>Nivel</small><b>${T.maximo}</b></button>`
    : `<button class="boton comprar" data-accion="mejorarPrestigio" data-id="${escapar(id)}" ${puede ? '' : 'disabled'}
        aria-label="${escapar(`${m.nombre}: mejorar al nivel ${nivel + 1} por ${coste} estrellas de prestigio`)}"><small>${T.prestigio.mejorar}</small><b>🌟 ${coste}</b></button>`;
  return `<article class="mejora prestigio-mejora${alMaximo ? ' maxima' : puede ? ' asequible' : ''}" data-prestigio="${escapar(id)}">
    <div class="mejora-icono" style="--tono:#f4dc96" aria-hidden="true">${m.icono}</div>
    <h3>${escapar(m.nombre)}</h3>
    <div class="niveles" title="${T.nivel} ${nivel} de ${m.max}">${pips}<span class="texto-nivel">${nivel}/${m.max}</span></div>
    <p>${escapar(m.descripcion)}</p>
    <p class="sueldo">${T.prestigio.ahora}: ${escapar(ahora)}${escapar(siguiente)}</p>
    <div class="mejora-compra">${boton}</div>
  </article>`;
}

/** Lista de lo que desbloquea el prestigio: objetos exclusivos (por estrellas ganadas) y opciones del aspecto (por vueltas). */
function desbloqueosPrestigio(local) {
  const p = prestigioDe(local);
  const objetos = IDS_OBJETOS_PRESTIGIO.map((id) => {
    const o = OBJETOS[id];
    const listo = p.total >= o.requierePrestigio;
    return `<li class="${listo ? 'listo' : ''}"><span aria-hidden="true">${listo ? '✔' : '🔒'}</span> ${o.icono} <b>${escapar(o.nombre)}</b>
      <small>(${(esComercio(local) ? T.negocio.comercio.prestigio : T.prestigio).objetoTienda}, ✨ +${o.efectos.ambiente} ambiente) · ${T.prestigio.conEstrellas(o.requierePrestigio)}</small></li>`;
  });
  const opciones = Object.entries(CATALOGO_APARIENCIA).flatMap(([campo, lista]) => lista.filter((o) => o.requiereVueltas).map((o) => {
    const listo = p.vueltas >= o.requiereVueltas;
    return `<li class="${listo ? 'listo' : ''}"><span aria-hidden="true">${listo ? '✔' : '🔒'}</span> 🎨 <b>${escapar(nombreCampoAspecto(campo, local))}: ${escapar(o.nombre)}</b>
      <small>(${(esComercio(local) ? T.negocio.comercio.prestigio : T.prestigio).opcionAspecto}) · ${T.prestigio.conVueltas(o.requiereVueltas)}</small></li>`;
  }));
  return `<ul class="desbloqueos">${[...objetos, ...opciones].join('')}</ul>`;
}

/**
 * Sección «Prestigio» de la pestaña Misiones: estrellas que tienes, qué ganarías al reabrir (en la última categoría),
 * el botón «Abrir un nuevo negocio», las mejoras permanentes y lo que desbloquea. Visible siempre (los bots no la ven).
 */
function seccionPrestigio(local, analisis) {
  if (local.bot) return '';
  const p = prestigioDe(local);
  const { categorias, ultimaCategoria } = datosNegocio(local);
  const ultima = categorias[ultimaCategoria];
  const dificultad = factorCostesPrestigio(local) - 100 + valorPrestigio(local, 'proveedores');
  const anuncio = anuncioPrestigio(local); // adónde lleva (o que se elige) según lo que ya has terminado
  let reabrir;
  if ((local.categoria ?? 0) >= ultimaCategoria) {
    const motivo = motivoNoPrestigiar(local, analisis);
    const e = estrellasPorPrestigio(local);
    const falta = ingresosParaSiguiente(local);
    const desglose = T.prestigio.desglose(e.base, Math.floor(e.raiz * 10) / 10, e.fama, e.resenas);
    const comoSube = falta === null ? T.prestigio.enElTope(TOPE_VUELTA) : T.prestigio.comoSube(formatearMonedas(falta), e.total + 1);
    const espera = esperaEstrellas(local, e.total); // «esperando 4, 8 o 16 días más», con lo que ingresas ahora al día
    const esperando = espera.length && e.total < TOPE_VUELTA
      ? `<ul class="paso-espera" aria-label="${T.paso.esperando}">${espera.map((x) => `<li>${escapar(T.paso.esperandoDias(x.dias, x.total, x.extra))}</li>`).join('')}</ul>`
      : '';
    reabrir = `<div class="prestigio-reabrir">
      <p class="prestigio-ganas" aria-live="polite">${T.prestigio.siReabres(e.total)} <small>${desglose}</small></p>
      <p class="nota">${comoSube} ${T.prestigio.explicacion}</p>
      ${esperando}
      <p class="nota prestigio-destino">${escapar(anuncio.nota)}</p>
      <button class="boton comprar traspaso prestigiar" data-accion="prestigiar" ${motivo ? 'disabled' : ''}>
        <small>${motivo ? escapar(motivo) : T.prestigio.listo}</small><b>🏪 ${escapar(anuncio.boton)}</b></button>
    </div>`;
  } else {
    reabrir = `<p class="nota">${T.prestigio.antesDelUltimo(ultima.nombre.toLowerCase(), anuncio.plan)}</p>`;
  }
  return `<section class="prestigio" aria-label="${T.prestigio.titulo}">
    <h4 class="seccion">🌟 ${T.prestigio.titulo}</h4>
    <div class="prestigio-resumen">
      <span class="prestigio-saldo"><b>🌟 ${formatearNumero(p.estrellas)}</b><small>${T.prestigio.paraGastar}</small></span>
      <p>${T.prestigio.resumen(p.total, p.vueltas, dificultad)}</p>
    </div>
    ${reabrir}
    <h4 class="seccion">${T.prestigio.tituloArbol}</h4>
    <p class="nota">${T.prestigio.notaArbol}</p>
    <div class="arbol-prestigio">${IDS_MEJORAS_PRESTIGIO.map((id) => tarjetaMejoraPrestigio(local, id)).join('')}</div>
    <h4 class="seccion">${T.prestigio.tituloDesbloqueos}</h4>
    ${desbloqueosPrestigio(local)}
  </section>`;
}

// ---------- Opiniones: reseñas de los clientes (js/sim/resenas.js) ----------

/** Una reseña: estrellas, texto y autor. */
export function filaResena(r, linea = 'restaurante') {
  const seccion = linea === 'comercio' && r.causa === 'surtido' && Object.hasOwn(SECCIONES, r.seccion)
    ? ` · ${SECCIONES[r.seccion].icono} ${escapar(SECCIONES[r.seccion].nombre)}` : ''; // de qué sección echaban en falta
  const especial = personajeDe(r.especial);
  return `<li class="resena causa-${escapar(r.causa)}${r.estrellas <= 2 ? ' mala' : ''}${especial ? ' de-especial' : ''}" data-causa="${escapar(r.causa)}">
    <span class="resena-estrellas" aria-label="${r.estrellas} de 5 estrellas">${estrellasTexto(r.estrellas)}</span>
    <p>«${escapar(textoResena(r, linea))}»</p>
    <small>— ${escapar(autorResena(r))} · ${especial ? `${especial.icono} ${T.especiales.causa}` : `${iconoCausa(r.causa, linea)} ${escapar(nombreCausa(r.causa, linea))}${seccion}`}</small>
  </li>`;
}

/** Detalle concreto del consejo: el plato más caro frente a su precio de referencia, o qué frena el servicio. */
function detalleConsejo(causa, local, stats) {
  if (causa === 'precio') {
    let peor = null, ratio = 0;
    for (const id of datosNegocio(local).idsProductos) {
      const e = local.platos[id];
      if (!e?.desbloqueado || !e.activo) continue;
      const r = e.precio / precioReferencia(id, local);
      if (r > ratio) { ratio = r; peor = id; }
    }
    return peor && ratio > 1.05 ? `${PLATOS[peor].nombre.toLowerCase()}, que está un ${Math.round((ratio - 1) * 100)} % por encima de lo normal` : null;
  }
  if (causa === 'surtido' && esComercio(local)) { // la sección de la que más echan en falta
    const s = seccionMasEchada(local.opiniones?.resenas);
    return s ? `${s.icono} ${s.nombre.toLowerCase()}` : null;
  }
  if (causa === 'espera') {
    if (esComercio(local)) return CONSEJO_ESPERA_COMERCIO;
    const lim = limitesCapacidad(local, 8, stats.analisis);
    let cuello = 'mesas';
    for (const k of ['cocina', 'sala', 'fregado']) if (lim[k] < lim[cuello]) cuello = k;
    return CONSEJO_ESPERA[cuello];
  }
  return null;
}

/**
 * La reseña falsa de un sabotaje, arriba en Opiniones y marcada como dudosa. No está en `local.opiniones`: no cuenta
 * para la nota media, el diagnóstico ni las estrellas de prestigio. La frase y el autor salen de la semilla del sabotaje.
 * «Desmentirla» es el derecho de réplica: se paga, o desde S4 se juega el minijuego `desmentir` (gratis, `jugarArreglo`).
 */
export function seccionResenaDudosa(estado, local) {
  const a = sabotajeActivo(local);
  if (local.bot || !a || a.id !== 'resena_falsa' || !sabotajesPermitidos(estado)) return '';
  const r = resenaFalsa(a.semilla);
  const t = T.sabotaje.resenaDudosa;
  const coste = costeArreglo(local, estado.intervalo);
  return `<section class="resena-dudosa" aria-label="${t.titulo}">
    <h4 class="seccion">${t.titulo}</h4>
    <ul class="resenas"><li class="resena dudosa mala" data-dudosa="${a.uid}">
      <span class="resena-estrellas" aria-label="${r.estrellas} de 5 estrellas">${estrellasTexto(r.estrellas)}</span>
      <span class="etiqueta etiqueta-dudosa">${t.etiqueta}</span>
      <p>«${escapar(r.texto)}»</p>
      <small>— ${escapar(r.autor)} · ${t.perfil}</small>
    </li></ul>
    <p class="nota">${t.nota(duracionReal(a.queda))}</p>
    <div class="resena-botones">
      <button type="button" class="boton principal" data-accion="jugarArreglo" data-uid="${a.uid}" title="${escapar(t.desmentirJugandoTitulo)}">${t.desmentirJugando}</button>
      <button type="button" class="boton comprar" data-accion="arreglarSabotaje" data-uid="${a.uid}" data-coste="${coste}" title="${escapar(t.desmentirTitulo)}"
        ${local.dinero < coste ? 'disabled' : ''}><small>${t.desmentir}</small><b>🪙 ${formatearMonedas(coste)}</b></button>
    </div>
  </section>`;
}

function panelOpiniones(local, stats, estado) {
  const o = local.opiniones;
  const media = notaMedia(o);
  const dudosa = seccionResenaDudosa(estado, local);
  const album = estado.barrio.especiales ? botonAlbum(local) : '';
  if (!o || media === null) return `${dudosa}<p class="nota sin-resenas">${esComercio(local) ? SIN_RESENAS_COMERCIO : SIN_RESENAS}</p>${album}`;
  const { causasQueja } = datosNegocio(local);
  const d = diagnostico(o, causasQueja);
  const consejos = esComercio(local) ? CONSEJOS_COMERCIO : CONSEJOS;
  const linea = idLinea(local);
  const barras = causasQueja.map((c) => {
    const pct = d.porcentaje[c];
    return `<li class="barra-causa${c === d.dominante ? ' dominante' : ''}" data-causa="${c}">
      <span class="nombre-causa">${iconoCausa(c, linea)} ${nombreCausa(c, linea)}</span>
      <span class="barra-nivel" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></span>
      <span class="texto-nivel">${pct} %</span></li>`;
  }).join('');
  const consejo = d.dominante ? consejos[d.dominante](d.porcentaje[d.dominante], detalleConsejo(d.dominante, local, stats)) : CONTENTOS;
  const recientes = o.resenas.slice().reverse();
  return `${dudosa}<section class="opiniones-resumen" aria-label="Nota media">
      <div class="nota-media"><b>${formatearEstrellas(media)}</b><span class="resena-estrellas" aria-hidden="true">${estrellasTexto(media)}</span>
        <small>${formatearNumero(o.total)} ${o.total === 1 ? 'reseña' : 'reseñas'}</small></div>
      <p class="nota">Lo que tus clientes cuentan al salir. El diagnóstico mira las ${d.recientes} más recientes
        (${formatearEstrellas(d.mediaReciente)} ★ de media).</p>
    </section>
    <h4 class="seccion">🩺 Diagnóstico</h4>
    <ul class="diagnostico">${barras}</ul>
    <p class="consejo${d.dominante ? '' : ' contentos'}" data-dominante="${d.dominante ?? 'ninguna'}">${d.dominante ? '💡 ' : '😊 '}${escapar(consejo)}</p>
    ${album}
    <h4 class="seccion">Reseñas recientes</h4>
    <ul class="resenas">${recientes.map((r) => filaResena(r, linea)).join('')}</ul>`;
}

export function renderPestana(id, estado, modo = null, elegido = null, opcionesCalle = {}, filtroTienda = FILTRO_TIENDA_INICIAL) {
  const local = estado.locales[estado.jugador];
  const stats = estadisticasLocal(local);
  switch (id) {
    case 'mobiliario': return panelMobiliario(local, stats.analisis, modo, filtroTienda);
    case 'personal': return `${esComercio(local) ? `<p class="nota">${T.negocio.comercio.personal.intro(formatearMonedas(stats.sueldoDia))}</p>`
      : `<p class="nota">Cada persona que contratas sube lo que tu local puede atender.
      Ahora pagas <b>🪙 ${formatearMonedas(stats.sueldoDia)}</b> al día en sueldos.</p>`}${listaMejoras(local, 'personal')}`;
    case 'menu': return panelMenu(local, stats, estado.intervalo);
    case 'fachada': return `<p class="nota">La fachada es lo que ven los paseantes: con más atractivo
      (ahora <b>×${stats.visibilidad.toFixed(2).replace('.', ',')}</b>) entran más clientes. Los cambios se ven en la calle.</p>${listaMejoras(local, 'fachada')}`;
    case 'local': return panelLocal(estado, local, stats, opcionesCalle);
    case 'calle': return panelCalle(estado, elegido, opcionesCalle);
    case 'misiones': return panelMisiones(local, stats.analisis, estado.intervalo);
    case 'opiniones': return panelOpiniones(local, stats, estado);
    default: return '';
  }
}

/** Botones de la barra de menús de abajo. `activa` es el menú abierto (o null); `conAviso` { menú: texto } pone un punto. */
/** Etiquetas de una sola palabra corta para la barra de pestañas del móvil (solo se ven allí). */
const NOMBRES_CORTOS = { mobiliario: 'Tienda', personal: 'Equipo', menu: 'Carta', fachada: 'Fachada', local: 'Local', calle: 'Calle', misiones: 'Metas', opiniones: 'Reseñas', amigos: 'Amigos', chat: 'Chat' };

export function renderPestanas(activa, conAviso = {}, numeros = {}, ocultas = [], linea = 'restaurante') {
  return PESTANAS.filter((id) => !ocultas.includes(id)).map((id) => {
    const n = numeros[id] ?? 0; // con número (mensajes sin leer del Chat) el punto lo muestra dentro
    const punto = conAviso[id] ? `<span class="punto-aviso${n ? ' con-numero' : ''}" aria-hidden="true">${n ? (n > 9 ? '9+' : n) : ''}</span>` : '';
    const nombre = nombrePestana(id, linea);
    return `<button role="tab" data-pestana="${id}" aria-selected="${id === activa}" title="${nombre} (${teclaDe(id)})${conAviso[id] ? ' · ' + conAviso[id] : ''}">
      <span class="icono" aria-hidden="true">${iconoPestanaDe(id, linea, ICONOS_PESTANA[id] ?? '•')}</span>${punto}
      <span class="nombre-pestana" data-corto="${nombreCortoPestana(id, linea, NOMBRES_CORTOS[id] ?? nombre)}">${nombre}</span><kbd>${teclaDe(id)}</kbd></button>`;
  }).join('');
}

/** Actualiza solo los botones de compra (sin redibujar el panel, para no perder el foco en un campo). */
export function actualizarBotones(contenedor, dinero) {
  for (const b of contenedor.querySelectorAll('button[data-coste]')) b.disabled = dinero < Number(b.dataset.coste);
}
