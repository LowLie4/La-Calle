// Textos de los eventos de calle (js/sim/eventos.js y js/sim/datos/eventos.js) para la interfaz: la tarjeta del
// HUD, la sección «Evento de hoy» de la pestaña Calle, el registro y «Mientras no estabas». Sin DOM: devuelve textos.
import { EVENTOS } from '../sim/datos/eventos.js';
import { holguraFregado, veredictoSanidad } from '../sim/eventos.js';
import { estadisticasLocal, limitesCapacidad } from '../sim/local.js';
import { LINEA_COMERCIO } from '../sim/datos/prestigio.js';
import { negocioDe } from '../sim/negocios/index.js';
import { T } from '../textos.js';
import { idLinea } from './negocio.js';
import { diaDeIntervalo } from '../sim/tiempo.js';
import { formatearMonedas, formatearNumero } from '../formato.js';

export const DIA_NORMAL = { icono: '☀️', nombre: 'Día normal', descripcion: 'Hoy no pasa nada especial en la calle.' };

/** El evento con los textos de la línea de negocio (en un comercio, los suyos: «Prensa del barrio» en vez de crítico). */
function datosEvento(id, linea) {
  const e = id ? EVENTOS[id] : null;
  const propios = e && linea === LINEA_COMERCIO ? T.negocio.comercio.eventos[id] : null;
  return propios ? { ...e, ...propios } : e;
}

/** Icono y nombre de un evento (o del día normal), p. ej. «⚽ Partido de fútbol». `linea`: la del local del jugador. */
export function nombreEvento(id, linea) {
  const e = datosEvento(id, linea);
  return e ? `${e.icono} ${e.nombre}` : `${DIA_NORMAL.icono} ${DIA_NORMAL.nombre.toLowerCase()}`;
}

/** Cómo le afecta el evento de hoy a un comercio, en una frase (o null). */
function comoTeAfectaComercio(id, local) {
  const s = estadisticasLocal(local);
  const a = s.analisis;
  const x = T.negocio.comercio.eventoEfecto;
  switch (id) {
    case 'futbol': return (a.capacidadSeccion?.bebidas ?? 0) > 0 ? x.futbol.con : x.futbol.sin;
    case 'lluvia': return a.parteAcera > 0 ? x.lluvia.con(Math.round(100 * a.parteAcera)) : x.lluvia.sin;
    case 'sanidad': {
      if (!(a.muebleFrio > 0)) return x.sanidad.sinFrio;
      return x.sanidad[veredictoSanidad(negocioDe(local).holguraSanidad(limitesCapacidad(local, 8, a), local, a))];
    }
    case 'calor': return a.camaras > 0 ? x.calor.con : x.calor.sin;
    case 'critico': return local.fama >= EVENTOS.critico.efectos.atraccion.famaDesde ? x.critico.con : x.critico.sin;
    default: return null;
  }
}

/** Cómo le afecta el evento de hoy al local del jugador, en una frase (o null si no hay nada que decir). */
export function comoTeAfecta(id, local) {
  if (!id || !local) return null;
  if (local.linea === LINEA_COMERCIO) return comoTeAfectaComercio(id, local);
  const s = estadisticasLocal(local);
  const a = s.analisis;
  switch (id) {
    case 'futbol':
      return a.plazasBarra > 0 ? `Tienes ${a.plazasBarra} plazas de barra: hoy atraen más.` : 'No tienes barra: un tramo de barra te traería más gente hoy.';
    case 'lluvia':
      return a.plazasTerraza > 0 ? `Tu terraza (${a.plazasTerraza} plazas) hoy casi no se usa.` : 'No tienes terraza: la lluvia te afecta menos que a otros.';
    case 'sanidad': {
      const v = veredictoSanidad(holguraFregado(limitesCapacidad(local, 8, a)));
      return v === 'holgura' ? '✅ Friegas con holgura: la inspección te dará un pequeño plus.'
        : v === 'justo' ? '➖ Friegas justo: la inspección ni te premia ni te castiga.'
          : '⚠️ Tu fregado va al límite: la inspección te bajará la valoración. ¡Fregaderos o friegaplatos!';
    }
    case 'calor':
      return a.camaras > 0 ? '🧊 Tienes cámara frigorífica: aguantas bien el calor.' : 'Sin cámara frigorífica, el calor te pasa factura.';
    case 'critico':
      return local.fama >= EVENTOS.critico.efectos.atraccion.famaDesde ? '⭐ Tu fama llega: el crítico te tiene en cuenta.' : 'Con 4 ⭐ de fama o más atraerías al crítico.';
    default:
      return null;
  }
}

/** Datos de la tarjeta del evento: { id, icono, nombre, descripcion, consejo, manana, efecto }. */
export function tarjetaEvento(estado) {
  const ev = estado?.barrio?.evento;
  if (!ev) return null;
  const linea = idLinea(estado.locales?.[estado.jugador]);
  const e = datosEvento(ev.id, linea);
  const base = e ?? DIA_NORMAL;
  return {
    id: ev.id ?? null,
    icono: base.icono,
    nombre: base.nombre,
    descripcion: base.descripcion,
    consejo: e?.consejo ?? null,
    manana: nombreEvento(ev.proximo, linea),
    proximo: ev.proximo ?? null,
    consejoManana: ev.proximo ? datosEvento(ev.proximo, linea)?.consejo ?? null : null,
    efecto: comoTeAfecta(ev.id, estado.locales?.[estado.jugador]),
  };
}

/** Línea del registro al empezar un día: «📣 Hoy en la calle: … · Mañana: …». */
export function textoInicioDia(estado) {
  const t = tarjetaEvento(estado);
  if (!t) return null;
  const hoy = t.id ? `${t.icono} ${t.nombre}: ${t.descripcion}` : `${t.icono} día normal.`;
  return `📣 Hoy en la calle: ${hoy} Mañana: ${t.manana}.`;
}

const plural = (n, uno, varios) => (n === 1 ? uno : varios);

/**
 * Frases de «Mientras no estabas» con los eventos de los días que pasaron (resumen.eventos de avanzar) y cómo le
 * fue al local cada día comparado con los días normales completos de la ausencia (si los hubo).
 */
export function eventosAusencia(resumen, estado) {
  const dias = resumen?.eventos ?? [];
  if (!dias.length) return [];
  // Días terminados: todos menos el último (el de hoy, que sigue). Sus cifras son las del día entero (stats.hoy).
  const completos = dias.slice(0, -1);
  const normales = completos.filter((d) => !d.id);
  const media = normales.length ? normales.reduce((a, d) => a + d.clientes, 0) / normales.length : null;
  const inicio = diaDeIntervalo(estado.inicio ?? 0);
  const linea = idLinea(estado.locales?.[estado.jugador]);
  const textos = [];
  const conEvento = dias.filter((d) => d.id && EVENTOS[d.id]);
  for (const d of conEvento.slice(-4)) {
    const completo = completos.includes(d);
    let comparado = '';
    if (completo && media && media > 0) {
      const p = Math.round((100 * (d.clientes - media)) / media);
      comparado = p === 0 ? ', como un día normal' : `, un ${Math.abs(p)} % ${p > 0 ? 'más' : 'menos'} que un día normal`;
    }
    textos.push(`${nombreEvento(d.id, linea)} (día ${d.dia - inicio + 1}): ${formatearNumero(Math.floor(d.clientes))} ${plural(Math.floor(d.clientes), 'cliente', 'clientes')}`
      + `${comparado} · 🪙 ${formatearMonedas(Math.floor(d.neto))}${completo ? '' : ' (hasta ahora)'}.`);
  }
  if (conEvento.length > 4) textos.unshift(`📣 Pasaron ${conEvento.length} eventos en la calle mientras no estabas; los últimos:`);
  return textos;
}
