// Contenido de las pestañas del panel lateral. Devuelve HTML; app.js gestiona los clics por delegación.
import { MEJORAS, IDS_MEJORAS, ESTILOS } from '../sim/datos/mejoras.js';
import { PLATOS, IDS_PLATOS } from '../sim/datos/platos.js';
import { PERFILES } from '../sim/datos/perfiles.js';
import { OBJETOS, IDS_OBJETOS } from '../sim/datos/objetos.js';
import { costeMejora, costeEstilo, costeObjeto, valorVenta, precioMaximo, PRECIO_MINIMO } from '../sim/acciones.js';
import { estadisticasLocal, limitesCapacidad, cumpleRequisito } from '../sim/local.js';
import { zonasDelLocal } from '../sim/plano.js';
import { formatearMonedas, formatearNumero, formatearEstrellas } from '../formato.js';
import { T } from '../textos.js';
import { ESTRATEGIAS } from '../sim/datos/bots.js';
import { redDisponible } from '../red/config.js';

// «Amigos» solo aparece si esta copia del juego tiene servidor (js/red/config.js).
export const PESTANAS = ['mobiliario', 'personal', 'menu', 'fachada', 'local', 'calle', ...(redDisponible ? ['amigos'] : [])];

const NOMBRES_FRANJA = { desayuno: 'desayuno', comida: 'comida', merienda: 'merienda', cena: 'cena' };

export function escapar(texto) {
  return String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function botonCompra(texto, coste, dinero, datos) {
  const attrs = Object.entries(datos).map(([k, v]) => `data-${k}="${escapar(v)}"`).join(' ');
  return `<button class="boton" ${attrs} data-coste="${coste}" ${dinero < coste ? 'disabled' : ''}>${texto} · 🪙 ${formatearMonedas(coste)}</button>`;
}

function tarjetaMejora(local, id) {
  const m = MEJORAS[id];
  const nivel = local.niveles[id];
  const alMaximo = nivel >= m.max;
  const verbo = m.categoria === 'personal' && id !== 'jefe' ? T.contratar : T.comprar;
  const sueldo = m.sueldo ? `<p>Sueldo: 🪙 ${formatearMonedas(m.sueldo)} al día${nivel ? ` · ahora: ${formatearMonedas(m.sueldo * nivel)}` : ''}</p>` : '';
  const boton = alMaximo
    ? `<button class="boton" disabled>${T.maximo}</button>`
    : botonCompra(verbo, costeMejora(id, nivel), local.dinero, { accion: 'comprarMejora', id });
  return `<article class="tarjeta" data-mejora="${id}">
    <h3>${escapar(m.nombre)} <span class="nivel">${T.nivel} ${nivel}/${m.max}</span></h3>
    <div class="acciones">${boton}</div>
    <p>${escapar(m.descripcion)}</p>${sueldo}
  </article>`;
}

function listaMejoras(local, categoria) {
  return IDS_MEJORAS.filter((id) => MEJORAS[id].categoria === categoria).map((id) => tarjetaMejora(local, id)).join('');
}

function textoEfectos(def) {
  const e = def.efectos;
  const partes = [];
  if (e.plazas) partes.push(`${e.plazas} plazas`);
  if (e.ambiente) partes.push(`+${e.ambiente} ambiente`);
  if (e.fogones) partes.push(e.fogones === 1 ? '+1 fogón' : `+${String(e.fogones).replace('.', ',')} fogón`);
  if (e.fregadero) partes.push('+1 fregadero');
  if (e.camara) partes.push('+6 % calidad');
  return partes.join(' · ');
}

function tarjetaObjeto(local, id, colocados, modo, zonaDisponible) {
  const def = OBJETOS[id];
  const tiene = local.poseidos[id] ?? 0;
  const coste = costeObjeto(id, tiene);
  const enPlano = colocados[id] ?? 0;
  const eligiendo = modo && modo.tipo === 'comprar' && modo.objeto === id;
  const boton = !zonaDisponible
    ? '<button class="boton" disabled>Sin terraza</button>'
    : eligiendo
      ? '<button class="boton secundario" data-accion="cancelarModo">Cancelar (Esc)</button>'
      : `<button class="boton" data-accion="elegirObjeto" data-objeto="${id}" data-coste="${coste}" ${local.dinero < coste ? 'disabled' : ''}>Comprar · 🪙 ${formatearMonedas(coste)}</button>`;
  return `<article class="tarjeta ${eligiendo ? 'elegida' : ''}" data-objeto="${id}">
    <h3>${escapar(def.nombre)} <span class="nivel">${def.ancho}×${def.alto}${enPlano ? ` · tienes ${enPlano}` : ''}</span></h3>
    <div class="acciones">${boton}</div>
    <p>${escapar(def.descripcion)} <b>${textoEfectos(def)}</b></p>
  </article>`;
}

function panelMobiliario(local, analisis, modo) {
  const zonas = zonasDelLocal(local);
  const coste = costeEstilo(local);
  const estilos = Object.values(ESTILOS).map((e) => {
    if (e.id === local.estilo) return `<button class="boton secundario" disabled>✔ ${e.nombre}</button>`;
    return botonCompra(e.nombre, coste, local.dinero, { accion: 'cambiarEstilo', estilo: e.id });
  }).join('');
  const gustan = (e) => Object.entries(e.afinidad).filter(([, v]) => v > 1).map(([p]) => PERFILES[p].nombre.toLowerCase()).join(' y ');
  const almacen = Object.entries(local.almacen).filter(([, n]) => n > 0).map(([id, n]) => {
    const def = OBJETOS[id];
    const colocando = modo && modo.tipo === 'colocar' && modo.objeto === id;
    return `<article class="tarjeta" data-almacen="${id}">
      <h3>${escapar(def.nombre)} <span class="nivel">× ${n}</span></h3>
      <div class="acciones">
        ${colocando ? '<button class="boton secundario" data-accion="cancelarModo">Cancelar (Esc)</button>'
          : `<button class="boton" data-accion="colocarAlmacen" data-objeto="${id}">Colocar</button>`}
        <button class="boton secundario" data-accion="venderObjeto" data-objeto="${id}">Vender · 🪙 ${formatearMonedas(valorVenta(id, local.poseidos[id]))}</button>
      </div>
      <p>${textoEfectos(def)}</p>
    </article>`;
  }).join('');
  const catalogo = (zona, titulo) => `<h4 class="seccion">${titulo}</h4>` + IDS_OBJETOS
    .filter((id) => OBJETOS[id].zona === zona)
    .map((id) => tarjetaObjeto(local, id, analisis.colocados, modo, zonas[zona].alto > 0)).join('');
  const aviso = analisis.sinAcceso > 0
    ? `<p class="aviso">⚠️ ${analisis.sinAcceso === 1 ? 'Hay 1 mesa' : `Hay ${analisis.sinAcceso} mesas`} sin paso desde la puerta o el pase: están en rojo y no se usan.</p>`
    : '';
  return `<p class="nota">Entra al local con <kbd>E</kbd>. Compra algo y haz clic en el plano para colocarlo
      (<kbd>R</kbd> gira, <kbd>Esc</kbd> termina). Haz clic en un objeto para moverlo (<kbd>M</kbd>),
      girarlo (<kbd>R</kbd>) o guardarlo (<kbd>Supr</kbd>).</p>
    ${aviso}
    ${almacen ? `<h4 class="seccion">Almacén</h4>${almacen}` : ''}
    ${catalogo('sala', 'Sala')}
    ${catalogo('cocina', 'Cocina')}
    ${catalogo('terraza', 'Terraza')}
    <h4 class="seccion">Obras</h4>${listaMejoras(local, 'obras')}
    <h4 class="seccion">Equipo</h4>${listaMejoras(local, 'equipo')}
    <h4 class="seccion">Estilo de decoración</h4>
    <p class="nota">Ahora: <b>${ESTILOS[local.estilo].nombre}</b>, que gusta más a: ${gustan(ESTILOS[local.estilo])}.</p>
    <div class="estilos">${estilos}</div>`;
}

function requisitoTexto(p) {
  const r = p.requiere;
  if (!r) return 'Solo necesitas los fogones.';
  if (r.objeto) {
    const nombre = OBJETOS[r.objeto].nombre.toLowerCase();
    return r.cantidad > 1 ? `Requiere ${r.cantidad} × ${nombre} colocados.` : `Requiere ${nombre} colocado.`;
  }
  const m = MEJORAS[r.mejora];
  return r.nivel > 1 ? `Requiere ${m.nombre} nivel ${r.nivel}.` : `Requiere ${m.nombre}.`;
}

function panelMenu(local, stats) {
  const activos = IDS_PLATOS.filter((id) => local.platos[id].desbloqueado && local.platos[id].activo).length;
  const aviso = activos === 0 ? '<p class="aviso">⚠️ No tienes ningún plato activo: nadie puede comer en tu local.</p>' : '';
  const desbloqueados = IDS_PLATOS.filter((id) => local.platos[id].desbloqueado).map((id) => {
    const p = PLATOS[id];
    const e = local.platos[id];
    const sugerido = Math.round((p.precioRef * stats.calidad) / 10) * 10;
    const margen = e.precio - p.coste;
    const franjas = p.franjas.map((f) => NOMBRES_FRANJA[f]).join(', ');
    return `<article class="tarjeta" data-plato="${id}">
      <h3>${escapar(p.nombre)}</h3>
      <div class="acciones">
        <label class="interruptor"><input type="checkbox" data-alternar="${id}" ${e.activo ? 'checked' : ''}> En carta</label>
        <label class="precio">🪙 <input type="number" inputmode="decimal" step="0.1" min="${PRECIO_MINIMO / 100}" max="${precioMaximo(id) / 100}"
          value="${(e.precio / 100).toFixed(2)}" data-precio="${id}" aria-label="Precio de ${escapar(p.nombre)}"></label>
      </div>
      <p>${franjas} · coste ${formatearMonedas(p.coste)} · margen ${formatearMonedas(margen)} · sugerido ${formatearMonedas(sugerido)}</p>
    </article>`;
  }).join('');
  const bloqueados = IDS_PLATOS.filter((id) => !local.platos[id].desbloqueado).map((id) => {
    const p = PLATOS[id];
    const puede = cumpleRequisito(local, p.requiere, stats.analisis);
    const boton = puede
      ? botonCompra(T.investigar, p.investigacion, local.dinero, { accion: 'investigarPlato', id })
      : `<button class="boton" disabled>🔒 ${formatearMonedas(p.investigacion)}</button>`;
    return `<article class="tarjeta bloqueada" data-plato="${id}">
      <h3>${escapar(p.nombre)}</h3>
      <div class="acciones">${boton}</div>
      <p>${requisitoTexto(p)} Precio orientativo ${formatearMonedas(p.precioRef)}.</p>
    </article>`;
  }).join('');
  return `${aviso}<h4 class="seccion">En tu recetario</h4>${desbloqueados}
    <h4 class="seccion">Recetas por investigar</h4>${bloqueados}`;
}

function panelLocal(estado, local, stats) {
  const lim = limitesCapacidad(local, 8, stats.analisis);
  const a = stats.analisis;
  const minimo = Math.min(lim.mesas, lim.cocina, lim.sala, lim.fregado);
  const filasLim = Object.entries(lim).map(([k, v]) =>
    `<dt>${T.limites[k]}</dt><dd class="${v === minimo ? 'cuello' : ''}">${v.toFixed(1)}${v === minimo ? ' ← te frena' : ''}</dd>`).join('');
  const ayer = local.stats.ayer;
  const filasAyer = ayer ? `
    <dt>Clientes</dt><dd>${formatearNumero(Math.floor(ayer.clientes))}</dd>
    <dt>Se fueron sin comer</dt><dd>${formatearNumero(Math.floor(ayer.perdidos))}</dd>
    <dt>Ingresos</dt><dd>🪙 ${formatearMonedas(ayer.ingresos)}</dd>
    <dt>Gastos</dt><dd>🪙 ${formatearMonedas(ayer.gastos)}</dd>
    <dt>Valoración media</dt><dd>${ayer.clientes > 0 ? formatearEstrellas(ayer.sumaValoraciones / ayer.clientes) : '—'} ⭐</dd>`
    : '<dt>Aún no ha terminado ningún día.</dt><dd></dd>';
  return `
    <h4 class="seccion">Capacidad (clientes cada 5 minutos)</h4>
    <dl class="datos">${filasLim}</dl>
    <h4 class="seccion">Distribución</h4>
    <dl class="datos">
      <dt>Mesas en uso · plazas</dt><dd>${stats.mesas} · ${stats.asientos}</dd>
      <dt>Mesas sin paso</dt><dd class="${a.sinAcceso ? 'cuello' : ''}">${a.sinAcceso}</dd>
      <dt>Distancia media del pase</dt><dd>${a.distanciaMedia.toFixed(1)} casillas</dd>
      <dt>Plazas por casilla (sala)</dt><dd>${a.densidad.toFixed(2)}${a.agobio < 1 ? ` · agobio ×${a.agobio.toFixed(2)}` : ''}</dd>
      <dt>Fogones · fregaderos</dt><dd>${String(a.fogones).replace('.', ',')} · ${a.fregaderos}</dd>
    </dl>
    <h4 class="seccion">Tu local</h4>
    <dl class="datos">
      <dt>Calidad de la cocina</dt><dd>×${stats.calidad.toFixed(2)}</dd>
      <dt>Ambiente</dt><dd>${stats.ambiente}</dd>
      <dt>Atractivo de la fachada</dt><dd>×${stats.visibilidad.toFixed(2)}</dd>
      <dt>Sueldos al día</dt><dd>🪙 ${formatearMonedas(stats.sueldoDia)}</dd>
      <dt>Abierto sin ti hasta</dt><dd>${stats.limiteHoras} h</dd>
      <dt>Fama del barrio</dt><dd>×${estado.barrio.fama.toFixed(2)}</dd>
      <dt>Clientes en total</dt><dd>${formatearNumero(Math.floor(local.stats.clientesTotales))}</dd>
      <dt>Ingresos en total</dt><dd>🪙 ${formatearMonedas(local.stats.ingresosTotales)}</dd>
    </dl>
    <h4 class="seccion">Ayer</h4>
    <dl class="datos">${filasAyer}</dl>
    <h4 class="seccion">Gestión</h4>
    ${listaMejoras(local, 'general')}`;
}

/** Texto de una novedad de la calle (lo que ha hecho un vecino). */
export function textoNovedad(estado, r) {
  const nombre = estado.locales[r.local]?.nombre ?? 'Un vecino';
  if (r.tipo === 'mejora') {
    const m = MEJORAS[r.id];
    if (r.id === 'ampliacion') return `${nombre} ha ampliado el local.`;
    if (r.id === 'terraza') return `${nombre} saca más mesas a la acera.`;
    if (m.categoria === 'personal' && r.id !== 'jefe') return `${nombre} ha contratado: ${m.nombre.toLowerCase()} (ya tiene ${r.nivel}).`;
    return `${nombre} ha mejorado: ${m.nombre.toLowerCase()} (nivel ${r.nivel}).`;
  }
  if (r.tipo === 'receta') return `${nombre} estrena receta: ${PLATOS[r.id].nombre.toLowerCase()}.`;
  if (r.tipo === 'llegada') return `${nombre} ha abierto en la calle.`;
  if (r.tipo === 'objeto') return `${nombre} ha comprado: ${OBJETOS[r.id].nombre.toLowerCase()}.`;
  return `${nombre} ha hecho cambios.`;
}

function precioMedio(local) {
  const activos = IDS_PLATOS.filter((id) => local.platos[id].desbloqueado && local.platos[id].activo);
  if (!activos.length) return 0;
  return activos.reduce((a, id) => a + local.platos[id].precio, 0) / activos.length;
}

function panelCalle(estado, elegido) {
  const filas = estado.locales.map((l, k) => ({ l, k, hoy: l.stats.hoy.clientes, ayer: l.stats.ayer?.clientes ?? 0 }));
  const total = filas.reduce((a, f) => a + f.hoy, 0);
  filas.sort((a, b) => b.hoy - a.hoy || b.l.fama - a.l.fama);
  const lista = filas.map((f, puesto) => {
    const tuyo = f.k === estado.jugador;
    const etiqueta = tuyo ? '<span class="etiqueta tuya">Tú</span>'
      : `<span class="etiqueta" title="${escapar(ESTRATEGIAS[f.l.bot?.estrategia]?.descripcion ?? '')}">${escapar(f.l.bot ? ESTRATEGIAS[f.l.bot.estrategia]?.nombre ?? 'Vecino' : 'Amigo')}</span>`;
    const cuota = total > 0 ? Math.round((100 * f.hoy) / total) : 0;
    const plazas = estadisticasLocal(f.l).asientos;
    return `<li class="fila-local${tuyo ? ' tuyo' : ''}${elegido === f.k ? ' elegida' : ''}" data-local="${f.k}">
      <span class="puesto">${puesto + 1}</span>
      <div>
        <b>${escapar(f.l.nombre)}</b> ${etiqueta}
        <div class="barra-cuota" title="${cuota} % de los clientes de la calle hoy"><span style="width:${cuota}%"></span></div>
        <small>⭐ ${formatearEstrellas(f.l.fama)} · ${formatearNumero(Math.floor(f.hoy))} clientes hoy (${cuota} %) · ayer ${formatearNumero(Math.floor(f.ayer))}
          · precio medio 🪙 ${formatearMonedas(Math.round(precioMedio(f.l)))} · ${plazas} plazas · estilo ${ESTILOS[f.l.estilo]?.nombre.toLowerCase() ?? ''}</small>
      </div>
    </li>`;
  }).join('');
  const novedades = estado.registro.filter((r) => r.local !== estado.jugador).slice(-10).reverse()
    .map((r) => `<li>${escapar(textoNovedad(estado, r))}</li>`).join('') || '<li>Todavía nada: la calle acaba de abrir.</li>';
  return `
    <p class="nota">Los clientes eligen entre todos los locales de la calle por precio, calidad, espera, ambiente y fama.
      Lo que gana un local lo pierde otro, pero cada mejora de cualquiera sube la <b>fama del barrio</b> y trae más gente para todos.
      Haz clic en una fachada para ver ese local aquí.</p>
    <dl class="datos"><dt>Fama del barrio</dt><dd>×${estado.barrio.fama.toFixed(2).replace('.', ',')} paseantes</dd></dl>
    <h4 class="seccion">Hoy en la calle</h4>
    <ol class="clasificacion">${lista}</ol>
    <h4 class="seccion">Novedades de los vecinos</h4>
    <ul class="novedades">${novedades}</ul>`;
}

export function renderPestana(id, estado, modo = null, elegido = null) {
  const local = estado.locales[estado.jugador];
  const stats = estadisticasLocal(local);
  switch (id) {
    case 'mobiliario': return panelMobiliario(local, stats.analisis, modo);
    case 'personal': return listaMejoras(local, 'personal');
    case 'menu': return panelMenu(local, stats);
    case 'fachada': return listaMejoras(local, 'fachada');
    case 'local': return panelLocal(estado, local, stats);
    case 'calle': return panelCalle(estado, elegido);
    default: return '';
  }
}

export function renderPestanas(activa) {
  return PESTANAS.map((id, i) =>
    `<button role="tab" data-pestana="${id}" aria-selected="${id === activa}">${T.pestanas[id]}<kbd>${i + 1}</kbd></button>`).join('');
}

/** Actualiza solo los botones de compra (sin redibujar el panel, para no perder el foco en un campo). */
export function actualizarBotones(contenedor, dinero) {
  for (const b of contenedor.querySelectorAll('button[data-coste]')) b.disabled = dinero < Number(b.dataset.coste);
}
