// Retos de calle (docs/retos-de-calle.md): catálogo, plazos y premio. Aquí solo hay datos; las reglas están en js/sim/retos.js.
//
// Tiempos en intervalos de 5 min de juego (6,25 s reales): 576 = 1 hora real, 13 824 = 1 día real.
import { INTERVALOS_POR_HORA_REAL } from '../tiempo.js';

export const DIA_REAL = 24 * INTERVALOS_POR_HORA_REAL;
export const SEMANA = 7 * DIA_REAL;
/** Primer lunes, a las 00:00 UTC: el 5 de enero de 2026 (la época de tiempo.js, el 1 de enero, fue jueves). */
export const PRIMER_LUNES = 4 * DIA_REAL;

export const MIN_PERSONAS = 2;
export const MIN_PLAZO = DIA_REAL; // con menos por delante no empieza un reto: se espera al lunes

// Lo que se espera de cada persona en una semana entera: DIAS_POR_HORA días de juego por cada hora que su local abre sin ella.
export const DIAS_POR_HORA = 14;
export const MAX_DIAS = 168; // la mitad de la semana
export const PARTE_MINIMA = 0.25; // quien llega tarde tiene al menos este trozo de la parte de una semana entera

// Premio de toda la calle.
export const DURA_PREMIO = 2 * DIA_REAL;
export const PASEANTES_PREMIO = 1.05;

// Lo que hace en un día un local pequeño: por debajo no baja la referencia de nadie (el primer día aún no hay un «ayer»).
export const MINIMO_CLIENTES = 350;
export const MINIMO_INGRESOS = 150000; // céntimos de un bar de barrio (se escala con la categoría)
export const LISTON_INICIAL = 2.5; // estrellas: el listón de quien acaba de abrir, como mucho
export const CLIENTES_LISTON = 50; // clientes que hacen falta para que un día cuente en «Nadie baja el listón»

export const RESENA_BUENA = 4; // estrellas desde las que cuenta una reseña
export const RESENAS_POR_DIA = 24; // las que deja un local en un día normal
export const TASA_MINIMA_RESENAS = 0.05; // parte de buenas que se le pide como poco a cualquiera

/**
 * Cada reto: { id, medida, ... }. Los ids no se renombran nunca: se guardan. El orden tampoco se cambia (se baraja con la
 * semilla de la calle); uno nuevo va al final. medida: lo que se suma (retos.js, medir).
 *   porDia: en una medida de clientes, la parte de su referencia (por línea de negocio); en las demás, cuántas al día.
 *   Las cifras están medidas con partidas simuladas de tres personas que entran un rato 4, 5 y 7 días de la semana: entre
 *   todas llegan con holgura (de 1,1 a 2 veces el objetivo, según el reto y lo que crezcan sus locales).
 *   porSemana: una cantidad fija para la semana entera, sin mirar las horas que abre.
 */
const LISTA = [
  { id: 'clientes', medida: 'clientes', porDia: { restaurante: 1.2, comercio: 1.2 } },
  { id: 'ingresos', medida: 'ingresos', porDia: 1.4 },
  { id: 'desayunos', medida: 'clientes', franja: 'desayuno', porDia: { restaurante: 0.28, comercio: 0.27 } },
  { id: 'comidas', medida: 'clientes', franja: 'comida', porDia: { restaurante: 0.25, comercio: 0.2 } },
  { id: 'meriendas', medida: 'clientes', franja: 'merienda', porDia: { restaurante: 0.16, comercio: 0.19 } },
  { id: 'cenas', medida: 'clientes', franja: 'cena', porDia: { restaurante: 0.23, comercio: 0.14 } },
  { id: 'eventos', medida: 'clientes', conEvento: true, porDia: { restaurante: 0.75, comercio: 0.75 } },
  { id: 'resenas', medida: 'resenas', porDia: 1 },
  { id: 'liston', medida: 'liston', porDia: 0.6 },
  { id: 'redondos', medida: 'redondos', porDia: 0.6 },
  { id: 'diarias', medida: 'diarias', porDia: 1.6 },
  { id: 'ayudas', medida: 'ayudas', porSemana: 12 },
];

export const RETOS = Object.fromEntries(LISTA.map((r) => [r.id, r]));
export const IDS_RETOS = LISTA.map((r) => r.id);
