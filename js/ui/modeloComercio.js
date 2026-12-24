// Lo que enseñan las pestañas de un comercio, como datos y textos (sin HTML ni DOM): así se puede probar sin navegador y
// paneles.js solo tiene que pintarlo. Todo sale de la simulación ya hecha (`estadisticasLocal`, `cuelloComercio`…): aquí no se
// calcula nada del juego. Textos en `T.negocio.comercio` (js/textos.js).
import { SECCIONES, IDS_SECCIONES, PRODUCTOS_POR_SECCION } from '../sim/datos/comercio/productos.js';
import { OBJETOS } from '../sim/datos/objetos.js';
import { MEJORAS } from '../sim/datos/mejoras.js';
import { cumpleRequisito, limitesCapacidad, precioReferencia, costePlato, costeInvestigacion } from '../sim/local.js';
import {
  cuelloComercio, preparacionTipica, proximoReparto, surtidoDelDia, seccionesAbiertas, PARTES_COMERCIO,
} from '../sim/negocios/comercio.js';
import { textoHora } from '../sim/tiempo.js';
import { T } from '../textos.js';

const t = () => T.negocio.comercio;

/** Por debajo de esta parte de la balda, la sección se da por vacía y la tienda avisa con «📦» (docs/comercio.md, 8.1). */
export const UMBRAL_AVISO_EXISTENCIAS = 0.15;

/** «14:25»: la hora del día de un intervalo. */
export const horaDeIntervalo = (i) => textoHora(i);

/** Hora a la que llega el próximo camión después del intervalo `i`. */
export function horaCamion(local, i) {
  return horaDeIntervalo(proximoReparto(local, i));
}

/** Plural de un nombre de mueble de dos palabras como «cámara fría» (el único que hace falta). */
const plural = (nombre) => nombre.split(' ').map((p) => `${p}s`).join(' ');

/** Lo que pide un producto para poder fichar a su proveedor, en una frase («Para fichar… necesitas… »). */
export function requisitoProveedor(producto) {
  const r = producto.requiere;
  const q = t().surtido.requisitos;
  if (!r) return q.solo;
  const partes = [];
  if (r.seccion) partes.push(q.mueble(SECCIONES[r.seccion].nombre));
  if (r.objeto) {
    const nombre = OBJETOS[r.objeto].nombre.toLowerCase();
    partes.push(q.objeto(r.cantidad, nombre, plural(nombre)));
  }
  if (r.mejora) partes.push(q.mejora(MEJORAS[r.mejora].nombre.toLowerCase(), r.nivel));
  return `${q.prefijo} ${partes.join(' y ')}.`;
}

/** Existencias de una sección: { existencias, capacidad, fraccion (0..1), pct (0..100), sinMueble, vacia }. */
export function existenciasSeccion(local, analisis, seccion) {
  const capacidad = analisis.capacidadSeccion?.[seccion] ?? 0;
  const existencias = Math.max(0, Math.min(capacidad, local.existencias?.[seccion] ?? 0));
  const fraccion = capacidad > 0 ? existencias / capacidad : 0;
  return {
    existencias, capacidad, fraccion, pct: Math.round(fraccion * 100),
    sinMueble: capacidad <= 0,
    vacia: capacidad > 0 && fraccion < UMBRAL_AVISO_EXISTENCIAS,
  };
}

/** Qué se le aconseja a una sección sin género (o null si no hace falta). `intervalo`: el del estado. */
export function consejoSeccion(local, stats, seccion, intervalo) {
  const e = existenciasSeccion(local, stats.analisis, seccion);
  if (!e.vacia) return null;
  const c = t().surtido.consejos;
  if ((local.reservas ?? 0) < 1) return c.sinReservas(horaCamion(local, intervalo));
  if (stats.reposicion * 12 < e.capacidad) return c.reponer; // a ese ritmo, llenar la sección llevaría más de una hora
  return c.pocoSitio;
}

/**
 * La pestaña Surtido: una entrada por sección, en el orden de siempre. Cada una lleva sus existencias y sus productos
 * separados en «a la venta» (fichados) y «por fichar», con lo que hace falta para fichar cada uno.
 * Un producto: { id, producto, activo, precio, coste, referencia, sugerido, margen, margenPct, puedeFichar, requisito, investigar }.
 */
export function modeloSurtido(local, stats, intervalo = 0) {
  return IDS_SECCIONES.map((id) => {
    const s = SECCIONES[id];
    const productos = PRODUCTOS_POR_SECCION[id].map((p) => {
      const e = local.platos[p.id];
      const coste = costePlato(p.id, local);
      const referencia = precioReferencia(p.id, local);
      const precio = e.precio;
      return {
        id: p.id, producto: p, fichado: Boolean(e.desbloqueado), activo: Boolean(e.activo), precio, coste, referencia,
        sugerido: Math.round((referencia * stats.calidad) / 10) * 10,
        margen: precio - coste,
        margenPct: precio > 0 ? Math.round((100 * (precio - coste)) / precio) : 0,
        puedeFichar: cumpleRequisito(local, p.requiere, stats.analisis),
        requisito: requisitoProveedor(p),
        investigar: costeInvestigacion(p.id, local),
      };
    });
    const aLaVenta = productos.filter((p) => p.fichado);
    return {
      id, seccion: s, ...existenciasSeccion(local, stats.analisis, id),
      aLaVenta, porFichar: productos.filter((p) => !p.fichado),
      activos: aLaVenta.filter((p) => p.activo).length, total: productos.length,
      consejo: consejoSeccion(local, stats, id, intervalo),
    };
  });
}

/** ¿Hay algún producto fichado y puesto a la venta? */
export function hayProductosActivos(local) {
  return IDS_SECCIONES.some((s) => PRODUCTOS_POR_SECCION[s].some((p) => local.platos[p.id].desbloqueado && local.platos[p.id].activo));
}

/** Frase de lo que más frena a la tienda ahora (la que da `cuelloComercio`). */
export function textoCuello(cuello) {
  const c = t().local.cuello;
  if (Object.hasOwn(c, cuello) && cuello !== 'seccion') return c[cuello];
  const s = SECCIONES[cuello];
  return s ? c.seccion(s.nombre) : c.clientela;
}

/** Nombre corto del cuello de botella («Cajas», «Falta clientela», «Frescos»). */
export function nombreCuello(cuello) {
  return T.limites[cuello] ?? SECCIONES[cuello]?.nombre ?? cuello;
}

/**
 * Lo que enseña la pestaña Local de un comercio.
 *  limites: [{ id, nombre, valor, frena }]   los cuatro límites; `frena` marca el que topa la entrada de clientes
 *  cuello, textoCuello                       qué frena a la tienda (cuelloComercio) y qué hacer
 *  camion                                    «HH:MM» del próximo camión; camionesAlDia
 *  secciones: [{ id, nombre, icono, existencias, capacidad, pct, sinMueble }]  solo las que tienen mueble
 *  reservas, capacidadTrastienda
 *  encontrado: { hoy, ayer, record }         % de lo que se buscaba que se encontró (null si aún no hay ventas)
 *  ocupacionPct, agobio, sinAcceso, distanciaMedia
 */
export function modeloLocalComercio(estado, local, stats) {
  const a = stats.analisis;
  const lim = limitesCapacidad(local, preparacionTipica(local), a);
  const minimo = Math.min(...PARTES_COMERCIO.map((k) => lim[k]));
  const cuello = cuelloComercio(local, a);
  const ayer = local.stats?.ayer;
  const redondea = (x) => (x === null || x === undefined ? null : Math.round(x));
  return {
    limites: ['cajas', 'pasillos', 'reposicion', 'trastienda'].map((id) => ({
      id, nombre: T.limites[id], valor: lim[id], frena: cuello !== 'clientela' && PARTES_COMERCIO.includes(id) && lim[id] === minimo, // si lo que falta es gente, ninguna parte frena
    })),
    cuello, textoCuello: textoCuello(cuello), nombreCuello: nombreCuello(cuello),
    camion: horaCamion(local, estado.intervalo),
    camionesAlDia: 1 + (local.niveles.reparto ?? 0),
    secciones: IDS_SECCIONES.filter((s) => (a.capacidadSeccion?.[s] ?? 0) > 0).map((id) => ({
      id, nombre: SECCIONES[id].nombre, icono: SECCIONES[id].icono, ...existenciasSeccion(local, a, id),
    })),
    reservas: Math.max(0, Math.min(a.capacidadTrastienda ?? 0, local.reservas ?? 0)),
    capacidadTrastienda: a.capacidadTrastienda ?? 0,
    encontrado: {
      hoy: redondea(surtidoDelDia(local.stats?.hoy)),
      ayer: redondea(surtidoDelDia(ayer)),
      record: local.records?.mejorSurtido > 0 ? redondea(local.records.mejorSurtido) : null,
    },
    ocupacionPct: Math.round(100 * (a.ocupacion ?? 0)),
    agobio: a.agobio ?? 1,
    sinAcceso: a.sinAcceso ?? 0,
    distanciaMedia: a.distanciaMedia ?? 0,
    seccionesAbiertas: seccionesAbiertas(local, a).length,
  };
}

/**
 * Qué artículos del catálogo muestra cada filtro de la pestaña Muebles de un comercio:
 *  venta: muebles de la tienda que venden una sección · cajas: las tres clases de caja · trastienda: lo de la zona de cocina
 *  acera: lo de la zona de terraza · decoracion: lo que da ambiente y no vende ni cobra, en cualquier zona.
 */
export function articuloEnFiltroComercio(def, filtro) {
  const e = def.efectos;
  const vende = Boolean(e.seccion);
  const cobra = Boolean(e.caja);
  switch (filtro) {
    case 'venta': return def.zona === 'sala' && vende;
    case 'cajas': return cobra;
    case 'trastienda': return def.zona === 'cocina';
    case 'acera': return def.zona === 'terraza';
    case 'decoracion': return (e.ambiente ?? 0) > 0 && !vende && !cobra && def.zona !== 'cocina';
    default: return false;
  }
}

/** Chips de efecto de un mueble de comercio (los que `efectosObjeto` no conoce del restaurante). */
export function efectosMuebleComercio(def) {
  const e = def.efectos;
  const x = t().muebles.efectos;
  const partes = [];
  if (e.caja) partes.push(x.caja[e.caja] ?? x.caja.normal);
  if (e.frio) partes.push(x.frio);
  return partes;
}

/**
 * Sección de la que más se quejan las reseñas recientes de surtido: { id, nombre, icono, n } o null. Cuenta solo las
 * que traen sección (la sim la apunta con `detalleResena`).
 */
export function seccionMasEchada(resenas) {
  const cuenta = {};
  for (const r of resenas ?? []) if (r.causa === 'surtido' && Object.hasOwn(SECCIONES, r.seccion)) cuenta[r.seccion] = (cuenta[r.seccion] ?? 0) + 1;
  let mejor = null;
  for (const id of IDS_SECCIONES) if (cuenta[id] && (mejor === null || cuenta[id] > cuenta[mejor])) mejor = id; // empate: la primera
  return mejor ? { id: mejor, nombre: SECCIONES[mejor].nombre, icono: SECCIONES[mejor].icono, n: cuenta[mejor] } : null;
}
