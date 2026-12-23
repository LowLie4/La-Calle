// Acciones de buen vecino entre jugadores de una misma calle (docs/sabotaje.md, sección 7.1): efectos y esperas. Aquí solo hay
// datos; las reglas están en js/sim/vecinos.js y, la de echar una mano, en js/sim/sabotajes.js. Ninguna mueve dinero.
//
// Tiempos en intervalos de 5 min de juego (6,25 s reales): 24 = 2,5 min reales, 288 = 1 día de juego (30 min reales).

// Recomendar: gratis, una vez al día. Los dos locales atraen un poco más durante un rato.
export const ATRACCION_RECOMENDAR = 1.004;
export const DURA_RECOMENDACION = 24;
export const ESPERA_RECOMENDAR = 288; // entre dos recomendaciones tuyas
export const ESPERA_RECOMENDADO = 144; // entre dos que reciba el mismo local (como mucho, dos al día)

// Alianza: una por persona. Mientras dura, los dos atraen un poco más y no pueden gastarse bromas.
export const ATRACCION_ALIANZA = 1.003;
export const PREAVISO_ALIANZA = 288; // al romperla sigue en pie este tiempo: nadie pilla al otro por sorpresa
export const ESPERA_ALIANZA = 288; // desde que acaba, lo que espera quien la rompió para tener otra
export const DURA_PROPUESTA = 13824; // una propuesta sin contestar caduca en 24 h reales
export const ESPERA_PROPUESTA = 48; // entre dos propuestas tuyas
export const ESPERA_RECHAZO = 288; // para volver a proponérselo a quien te ha dicho que no

// Echar una mano: arreglar jugando la broma de otro. Solo cuenta como mérito una vez cada ESPERA_MANO.
export const MANO_MALA_FAMA = 10; // puntos de mala fama que quita
export const ESPERA_MANO = 288;

/** Pasos de la acción `alianza` (campo `paso`). Claves estables. */
export const PASOS_ALIANZA = ['proponer', 'retirar', 'aceptar', 'rechazar', 'romper'];
