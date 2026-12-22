// Líneas de negocio: qué catálogos usa cada una. Aquí solo hay datos; la lógica de cada negocio (cómo se calcula su
// capacidad, qué pide un cliente…) está en js/sim/negocios/<id>.js y se elige con negocioDe (js/sim/negocios/index.js).
// Van separados para no crear ciclos: local.js, plano.js, eventos.js, diarias.js, minijuegos.js y acciones.js solo
// necesitan los datos; intervalo.js, clientes.js, bots.js, misiones.js y resenas.js, también la lógica.
//
// El negocio de un local sale de su campo `local.linea` (datos/prestigio.js). Un local sin línea, o con una que no
// está en este registro, cuenta como restaurante. Hoy el restaurante es el único negocio.
//
// Reglas para que convivan varias líneas (docs/comercio.md):
//  - Búsqueda por id: los catálogos (PLATOS, MEJORAS, OBJETOS, ESTRATEGIAS, MINIJUEGOS) serán la unión de todas las
//    líneas. Recorridos: siempre la lista del negocio del local (idsMejoras, idsObjetos, idsProductos…). IDS_MEJORAS,
//    IDS_OBJETOS e IDS_PLATOS son las listas del restaurante y su orden no se toca: los vecinos automáticos gastan
//    un número del generador por cada id que recorren.
//  - Las acciones comprueban que el id es del negocio del local, no solo que existe.
//  - Las claves del estado son las mismas en todas las líneas: `platos` es la carta o el surtido, y las zonas del
//    plano son `cocina`, `sala` y `terraza` aunque se llamen de otra manera (nombresZonas).
import { CATEGORIAS, ULTIMA_CATEGORIA } from './categorias.js';
import { IDS_MEJORAS } from './mejoras.js';
import { IDS_OBJETOS, TAMANOS } from './objetos.js';
import { IDS_PLATOS } from './platos.js';
import { PERFILES, MEZCLA_POR_FRANJA, CURVA_HORARIA, PASEANTES_BASE, PUNTUACION_FUERA } from './perfiles.js';
import { IDS_ESTRATEGIAS, NOMBRES_BOTS } from './bots.js';
import { LINEA_RESTAURANTE, lineaDe } from './prestigio.js';

/**
 * Datos de cada negocio (id de línea → catálogos):
 *  categorias, ultimaCategoria           categorías del local, de la primera a la última
 *  idsMejoras, idsObjetos, idsProductos  lo que se puede comprar y vender en esta línea, en orden de recorrido
 *  perfiles, mezclaPorFranja, curvaHoraria, paseantesBase, puntuacionFuera   su mercado (cada línea tiene el suyo)
 *  pesoFama                              cuántos clientes hacen falta para mover la fama a la mitad del camino
 *  tamanos, planoInicial(), nombresZonas, sinTerraza   su plano (sinTerraza: el aviso de que falta el permiso)
 *  causasQueja                           causas de queja de sus reseñas (claves estables)
 *  idsMinijuegos                         minijuegos que se pueden cobrar en ella
 *  estrategias, nombresBots              sus vecinos automáticos
 */
export const DATOS_NEGOCIOS = {
  [LINEA_RESTAURANTE]: {
    id: LINEA_RESTAURANTE,
    categorias: CATEGORIAS,
    ultimaCategoria: ULTIMA_CATEGORIA,
    idsMejoras: IDS_MEJORAS,
    idsObjetos: IDS_OBJETOS,
    idsProductos: IDS_PLATOS,
    perfiles: PERFILES,
    mezclaPorFranja: MEZCLA_POR_FRANJA,
    curvaHoraria: CURVA_HORARIA,
    paseantesBase: PASEANTES_BASE,
    puntuacionFuera: PUNTUACION_FUERA,
    pesoFama: 40,
    tamanos: TAMANOS,
    /** Dos mesas para dos, un fogón y un fregadero. */
    planoInicial: () => ({
      siguienteUid: 5,
      objetos: [
        { uid: 1, tipo: 'mesa_2', zona: 'sala', x: 2, y: 1, rot: 0 },
        { uid: 2, tipo: 'mesa_2', zona: 'sala', x: 4, y: 1, rot: 0 },
        { uid: 3, tipo: 'fogon', zona: 'cocina', x: 1, y: 0, rot: 0 },
        { uid: 4, tipo: 'fregadero', zona: 'cocina', x: 4, y: 0, rot: 0 },
      ],
    }),
    nombresZonas: { cocina: 'cocina', sala: 'sala', terraza: 'terraza' },
    sinTerraza: 'Aún no tienes permiso de terraza.',
    causasQueja: ['precio', 'espera', 'agobio', 'calidad', 'limpieza'],
    idsMinijuegos: ['lavaplatos', 'cocina', 'camarero', 'cliente', 'suelo', 'sarten'],
    estrategias: IDS_ESTRATEGIAS,
    nombresBots: NOMBRES_BOTS,
  },
};

/** Id del negocio de un local: su línea o, si no la tiene o no está registrada, la del restaurante. */
export function idNegocio(local) {
  const linea = lineaDe(local);
  return Object.hasOwn(DATOS_NEGOCIOS, linea) ? linea : LINEA_RESTAURANTE;
}

/** Catálogos del negocio de un local (sin local, los del restaurante). */
export function datosNegocio(local) {
  return DATOS_NEGOCIOS[idNegocio(local)];
}
