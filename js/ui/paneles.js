// Contenido de las pestañas del panel lateral. Devuelve HTML; app.js gestiona los clics por delegación.
import { MEJORAS, IDS_MEJORAS, ESTILOS } from '../sim/datos/mejoras.js';
import { PLATOS, IDS_PLATOS } from '../sim/datos/platos.js';
import { PERFILES } from '../sim/datos/perfiles.js';
import { costeMejora, costeEstilo, precioMaximo, PRECIO_MINIMO } from '../sim/acciones.js';
import { estadisticasLocal, limitesCapacidad } from '../sim/local.js';
import { formatearMonedas, formatearNumero, formatearEstrellas } from '../formato.js';
import { T } from '../textos.js';

export const PESTANAS = ['cocina', 'sala', 'personal', 'menu', 'fachada', 'local'];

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

function panelSala(local) {
  const coste = costeEstilo(local);
  const estilos = Object.values(ESTILOS).map((e) => {
    if (e.id === local.estilo) return `<button class="boton secundario" disabled>✔ ${e.nombre}</button>`;
    return botonCompra(e.nombre, coste, local.dinero, { accion: 'cambiarEstilo', estilo: e.id });
  }).join('');
  const gustan = (e) => Object.entries(e.afinidad).filter(([, v]) => v > 1).map(([p]) => PERFILES[p].nombre.toLowerCase()).join(' y ');
  return `${listaMejoras(local, 'sala')}
    <h4 class="seccion">Estilo de decoración</h4>
    <p class="nota">Ahora: <b>${ESTILOS[local.estilo].nombre}</b>, que gusta más a: ${gustan(ESTILOS[local.estilo])}.</p>
    <div class="estilos">${estilos}</div>`;
}

function requisitoTexto(p) {
  if (!p.requiere) return 'Solo necesitas los fogones.';
  const m = MEJORAS[p.requiere.mejora];
  return p.requiere.nivel > 1 ? `Requiere ${m.nombre} nivel ${p.requiere.nivel}.` : `Requiere ${m.nombre}.`;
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
    const puede = !p.requiere || local.niveles[p.requiere.mejora] >= p.requiere.nivel;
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
  const lim = limitesCapacidad(local);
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
    <h4 class="seccion">Tu local</h4>
    <dl class="datos">
      <dt>Mesas · plazas</dt><dd>${stats.mesas} · ${stats.asientos}</dd>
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

export function renderPestana(id, estado) {
  const local = estado.locales[estado.jugador];
  const stats = estadisticasLocal(local);
  switch (id) {
    case 'cocina': return listaMejoras(local, 'cocina');
    case 'sala': return panelSala(local);
    case 'personal': return listaMejoras(local, 'personal');
    case 'menu': return panelMenu(local, stats);
    case 'fachada': return listaMejoras(local, 'fachada');
    case 'local': return panelLocal(estado, local, stats);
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
