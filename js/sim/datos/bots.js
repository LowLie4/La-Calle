// Restaurantes vecinos que lleva la máquina. Los ids de las estrategias se guardan en la partida:
// no se renombran nunca. Los nombres de los locales son inventados.
// ESTRATEGIAS lleva también las de los comercios (datos/comercio/bots.js); IDS_ESTRATEGIAS y NOMBRES_BOTS, solo lo del
// restaurante.
import { ESTRATEGIAS_COMERCIO } from './comercio/bots.js';

export const BOTS_POR_CALLE = 5; // con el jugador, una calle de 6 locales (con amigos crece hasta MAX_LOCALES, calle.js)

export const NOMBRES_BOTS = [
  'Casa Paqui', 'Bar El Tranvía', 'Mesón Los Arcos', 'Freiduría La Ola', 'Café Azahar', 'La Bodeguilla',
  'Taberna El Candil', 'Casa Remedios', 'El Patio de Lola', 'Bar Las Tejas', 'Arrocería La Barca',
  'Bodega Sol y Sombra', 'Casa Matías', 'El Rincón del Puerto',
];

/**
 * precio: % del precio de referencia de cada plato.
 * pesos: preferencia por cada compra (id de mejora u objeto, o 'receta'); lo que no aparece vale 1.
 * Un peso 0 significa «nunca lo compra».
 */
const LISTA = {
  economico: {
    id: 'economico', nombre: 'Barato y rápido', descripcion: 'Precios bajos y mucha rotación.',
    precio: 80, estilo: 'taberna',
    pesos: { mesa_2: 2, mesa_4: 2, barra: 1.5, fogon: 1.5, cocinero: 1.5, camarero: 1.5, utensilios: 1.5,
      manteles: 0.2, jefe: 0.2, lampara: 0.3, vitrina: 0.2, rincon_musica: 0, receta: 0.6, turno_noche: 0 },
  },
  gourmet: {
    id: 'gourmet', nombre: 'Cocina de autor', descripcion: 'Caro, pocas mesas y mucha calidad.',
    precio: 135, estilo: 'moderno',
    pesos: { jefe: 3, camara: 2.5, manteles: 2.5, utensilios: 1.5, receta: 2.5, horno: 2, lampara: 1.5,
      vitrina: 1.5, mesa_6: 0.3, barra: 0.3, mesa_terraza: 0.5, turno_noche: 0 },
  },
  familiar: {
    id: 'familiar', nombre: 'Casa de comidas', descripcion: 'Mesas grandes, raciones generosas y precio justo.',
    precio: 100, estilo: 'rustico',
    pesos: { mesa_4: 2, mesa_6: 2.5, planta: 1.5, ampliacion: 1.5, terraza: 1.3, mesa_terraza: 1.5, paellera: 1.5,
      receta: 1.2, turno_noche: 0 },
  },
  turistico: {
    id: 'turistico', nombre: 'Para turistas', descripcion: 'Fachada vistosa, terraza y precios algo altos.',
    precio: 115, estilo: 'taberna',
    pesos: { rotulo: 2.5, toldo: 2.5, escaparate: 2, luces: 2, terraza: 2.5, mesa_terraza: 2.5, maceta: 2,
      paellera: 1.5, receta: 1, turno_noche: 0 },
  },
  tapeo: {
    id: 'tapeo', nombre: 'Bar de tapas', descripcion: 'Barra, fritos y buen ambiente.',
    precio: 90, estilo: 'taberna',
    pesos: { barra: 3, freidora: 2.5, receta: 1.5, rincon_musica: 1.5, lampara: 1.3, luces: 1.5, mesa_6: 0.4,
      manteles: 0.4, turno_noche: 0 },
  },
};

export const ESTRATEGIAS = { ...LISTA, ...ESTRATEGIAS_COMERCIO };
export const IDS_ESTRATEGIAS = Object.keys(LISTA);
