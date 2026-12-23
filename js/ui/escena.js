// Qué hay que dibujar dentro de un local, por línea de negocio (docs/comercio.md, 8.1: «los datos de escena salen de
// `escenaDe(local, stats)`, por negocio»). Solo lee la simulación y no toca el DOM: app.js lo mezcla con el resto de lo que
// pide la vista 3D del interior (`dibujar(ahora, { local, analisis, ocupacion, ...escena, modo, raton… })`) y la 2D.
//
// Restaurante: { linea, cocineros, camareros, manteles }.
// Comercio:    { linea, cocineros: 0, camareros: 0, manteles: false, cajeros, reponedores, llenado, reservas }
//   cajeros      personas detrás de una caja ahora: las cajas en marcha, con el dueño (que atiende una) incluido
//   reponedores  los contratados (el dueño repone a media jornada y no se dibuja)
//   llenado      { sección: 0..1 } lo llena que está cada sección (existencias / lo que cabe); 0 si no hay mueble
//   reservas     0..1 lo llena que está la trastienda
// Las que no son suyas (cocineros, camareros…) van a 0 para que la vista del restaurante no tenga que preguntar la línea.
import { IDS_SECCIONES } from '../sim/datos/comercio/productos.js';
import { nivelPrestigio, prestigioDe } from '../sim/datos/prestigio.js';
import { esComercio } from './negocio.js';

export const MAX_PERSONAS_ESCENA = 6; // las que se dibujan como mucho de cada oficio

const unoACero = (x) => (x > 0 ? Math.min(1, x) : 0);

/** Lo que se ve dentro de `local`. `stats` es `estadisticasLocal(local)`. */
export function escenaDe(local, stats) {
  const analisis = stats.analisis;
  if (!esComercio(local)) {
    return {
      linea: 'restaurante',
      manteles: local.niveles.manteles > 0,
      cocineros: stats.cocineros ?? 0,
      camareros: Math.min(MAX_PERSONAS_ESCENA, analisis.mesas.some((m) => m.usable) ? 1 + local.niveles.camarero : 0),
    };
  }
  const llenado = {};
  for (const s of IDS_SECCIONES) {
    const cabe = analisis.capacidadSeccion?.[s] ?? 0;
    llenado[s] = cabe > 0 ? unoACero((local.existencias?.[s] ?? 0) / cabe) : 0;
  }
  const cabeTrastienda = analisis.capacidadTrastienda ?? 0;
  return {
    linea: 'comercio',
    manteles: false,
    cocineros: 0,
    camareros: 0,
    cajeros: Math.min(MAX_PERSONAS_ESCENA, stats.cajasAtendidas ?? 0),
    reponedores: Math.min(MAX_PERSONAS_ESCENA, local.niveles.reponedor ?? 0),
    llenado,
    reservas: cabeTrastienda > 0 ? unoACero((local.reservas ?? 0) / cabeTrastienda) : 0,
  };
}

/** Número de la placa de oro de la fachada (nodo `placa_oro` del árbol de prestigio): los negocios nuevos que ha abierto; 0 sin el nodo. */
export const placaOroDe = (local) => (nivelPrestigio(local, 'placa_oro') > 0 ? Math.max(1, prestigioDe(local).vueltas) : 0);

/** Lo que cambia de la fachada de un local en la calle: la línea y, en un comercio, lo llenas que están las baldas (media). */
export function escenaCalleDe(local, stats) {
  const e = escenaDe(local, stats);
  if (e.linea !== 'comercio') return { linea: e.linea, mesas: stats.mesas, terrazaMesas: stats.analisis.colocados.mesa_terraza ?? 0 };
  const abiertas = IDS_SECCIONES.filter((s) => (stats.analisis.capacidadSeccion?.[s] ?? 0) > 0);
  const llenado = abiertas.length ? abiertas.reduce((a, s) => a + e.llenado[s], 0) / abiertas.length : 0;
  return { linea: e.linea, mesas: 0, terrazaMesas: 0, llenado };
}
