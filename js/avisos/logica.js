// Avisos (notificaciones) con el juego abierto: ajustes, qué novedades hay en un estado y cómo se agrupan. Sin DOM. Los tipos,
// los textos y el horario de silencio están en servidor/textoAviso.js, que comparte el servidor. Diseño, en docs/avisos.md.
import { datosNegocio } from '../sim/datos/negocios.js';
import { progresoMisiones, motivoNoSubir } from '../sim/misiones.js';
import { motivoNoPrestigiar } from '../sim/prestigio.js';
import { avisosDeVecinos } from '../ui/textosVecinos.js';
import { TIPOS_AVISO, IDS_AVISO, SILENCIO_POR_DEFECTO, componerAviso, minutoValido } from '../../servidor/textoAviso.js';

export const CLAVE_AVISOS = 'la-calle:avisos';

// ---------- Ajustes ----------

/**
 * Ajustes completos a partir de lo guardado (o de nada): { activo, push, apagados: [tipo], silencio: { activo, desde, hasta },
 * ultimos: { tipo: ms del último aviso }, firma (lo último que se mandó al servidor, o null) }. Lo que no valga vuelve a su valor por defecto.
 */
export function normalizarAjustes(d) {
  const s = d?.silencio ?? {};
  const ultimos = {};
  for (const id of IDS_AVISO) if (Number.isFinite(d?.ultimos?.[id])) ultimos[id] = d.ultimos[id];
  return {
    activo: d?.activo === true,
    push: d?.push === true,
    apagados: IDS_AVISO.filter((id) => Array.isArray(d?.apagados) && d.apagados.includes(id)),
    silencio: {
      activo: typeof s.activo === 'boolean' ? s.activo : SILENCIO_POR_DEFECTO.activo,
      desde: minutoValido(s.desde) ? s.desde : SILENCIO_POR_DEFECTO.desde,
      hasta: minutoValido(s.hasta) ? s.hasta : SILENCIO_POR_DEFECTO.hasta,
    },
    ultimos,
    firma: typeof d?.firma === 'string' ? d.firma : null,
  };
}

export function leerAjustes(almacen) {
  try { return normalizarAjustes(JSON.parse(almacen.getItem(CLAVE_AVISOS))); } catch { return normalizarAjustes(null); }
}

export function guardarAjustes(almacen, ajustes) {
  try { almacen.setItem(CLAVE_AVISOS, JSON.stringify(ajustes)); } catch { /* sin espacio: valen hasta recargar */ }
}

/** Minutos del día ↔ «HH:MM» (campos de hora de Ajustes). Un texto que no es una hora da null. */
export const horaDeMinuto = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export function minutoDeHora(texto) {
  const r = /^(\d{2}):(\d{2})/.exec(texto ?? '');
  const m = r ? Number(r[1]) * 60 + Number(r[2]) : NaN;
  return minutoValido(m) && Number(r[2]) < 60 ? m : null;
}

// ---------- Novedades de un estado ----------

// Prefijos de las claves de avisosDeVecinos (js/ui/textosVecinos.js) → suceso.
const DE_VECINOS = {
  mano: ['libre', 'ayuda'], rec: ['alianza', 'recomendado'], no: ['alianza', 'rechazada'], prop: ['alianza', 'propuesta'],
  si: ['alianza', 'aceptada'], rota: ['alianza', 'rota'],
};

/**
 * Todo lo que hay ahora en la partida del jugador que podría avisarse: [{ clave, tipo, que, dato? }]. La clave es siempre la
 * misma para el mismo suceso: es novedad lo que tenga una clave que no estaba la última vez que el jugador miró.
 */
export function sucesosDeEstado(estado) {
  const l = estado.locales[estado.jugador];
  if (!l || l.bot) return [];
  const lista = [];
  const anadir = (clave, tipo, que, dato) => lista.push({ clave, tipo, que, ...(dato ? { dato } : {}) });

  for (const s of l.sabotajes?.activos ?? []) anadir(`broma:${s.uid}`, 'broma', 'broma');
  for (const r of l.sabotajes?.recibidos ?? []) {
    if (r.como === 'frustrado') anadir(`alarma:${r.uid}`, 'broma', 'alarma');
    else if (r.como === 'tiempo' || r.como === 'retirado') anadir(`fin:${r.uid}`, 'libre', 'fin'); // si la arregló él, ya lo sabe
  }
  for (const a of avisosDeVecinos(estado)) {
    const suceso = DE_VECINOS[a.clave.split(':')[0]];
    if (suceso) anadir(a.clave, ...suceso);
  }

  const cat = l.categoria ?? 0;
  const datos = datosNegocio(l);
  for (const m of progresoMisiones(l)) if (m.hecha) anadir(`mision:${cat}:${m.id}`, 'misiones', 'mision');
  for (const m of l.diaria?.misiones ?? []) if (m.hecha && !m.reclamada) anadir(`diaria:${l.diaria.dia}:${m.id}`, 'misiones', 'diaria');
  if (cat >= datos.ultimaCategoria) {
    if (motivoNoPrestigiar(l) === null) anadir(`prestigio:${cat}`, 'misiones', 'prestigio');
  } else if (motivoNoSubir(l) === null) anadir(`subir:${cat}`, 'misiones', 'subir', datos.categorias[cat + 1]?.nombre);

  if (Number.isFinite(l.abiertoHasta) && estado.intervalo >= l.abiertoHasta) anadir(`cerrado:${l.abiertoHasta}`, 'local', 'cerrado');
  return lista;
}

// ---------- Agrupar ----------

/**
 * Junta los sucesos por tipo y los suelta en un solo aviso, como mucho uno cada TIPOS_AVISO[tipo].espera. ultimos: { tipo: ms }
 * de los ya enseñados (se actualiza aquí; quien lo usa lo guarda).
 */
export function crearAgrupador(ultimos = {}) {
  let pendientes = {}; // tipo → [suceso]
  return {
    anadir(suceso) { (pendientes[suceso.tipo] ??= []).push(suceso); },
    /** Avisos que tocan ahora (servidor/textoAviso.js, componerAviso). Los que aún esperan se quedan dentro. */
    sacar(ahoraMs) {
      const salen = [];
      for (const [tipo, lista] of Object.entries(pendientes)) {
        const hace = ahoraMs - (ultimos[tipo] ?? -Infinity);
        if (hace >= 0 && hace < TIPOS_AVISO[tipo].espera) continue; // hace < 0: el reloj del aparato ha ido hacia atrás
        delete pendientes[tipo];
        ultimos[tipo] = ahoraMs;
        salen.push(componerAviso(lista));
      }
      return salen;
    },
    vaciar() { pendientes = {}; },
    pendientes: () => Object.values(pendientes).reduce((a, l) => a + l.length, 0),
  };
}

// ---------- Destino de un aviso pulsado ----------

/** Saca de la dirección lo que puso el service worker al abrir el juego: { destino: { abrir, calle } | null, busqueda (sin ello) }. */
export function destinoDeBusqueda(busqueda) {
  const partes = busqueda.replace(/^\?/, '').split('&').filter(Boolean);
  const abrir = new URLSearchParams(busqueda).get('aviso');
  if (abrir === null) return { destino: null, busqueda };
  const calle = new URLSearchParams(busqueda).get('calle');
  const resto = partes.filter((p) => !/^(aviso|calle)(=|$)/.test(p)).join('&');
  return { destino: { abrir, calle: calle || null }, busqueda: resto ? `?${resto}` : '' };
}
