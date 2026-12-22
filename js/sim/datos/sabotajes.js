// Sabotajes entre jugadores de una misma calle (docs/sabotaje.md): catálogo, topes y esperas. Aquí solo hay datos; las
// reglas están en js/sim/sabotajes.js. Los ids no se renombran nunca: se guardan en la partida y viajan en las acciones.
//
// Tiempos en intervalos de 5 min de juego (6,25 s reales): 12 = 1 h de juego, 48 = 5 min reales, 288 = 1 día de juego
// (30 min reales), 576 = 1 hora real.

export const MAX_RECIBIDOS = 2; // sabotajes que puede recibir un local en VENTANA intervalos
export const MAX_ENVIADOS = 2; // sabotajes que puede hacer un jugador en VENTANA intervalos
export const VENTANA = 288; // ventana móvil de los dos topes (no va por día: a medianoche no se juntan cuatro)
export const PROTECCION = 72; // desde que acaba un sabotaje, nadie puede sabotear ese local
export const PROTECCION_PERFECTO = 144; // la misma, si el minijuego de arreglo sale perfecto
export const PROTECCION_LLEGADA = 576; // al abrir por primera vez en la calle
export const PROTECCION_TRASPASO = 288; // al traspasar o prestigiar
export const ESPERA_ENVIOS = 24; // entre dos sabotajes tuyos
export const ESPERA_TIPO = 288; // para repetir el mismo sabotaje
export const ESPERA_OBJETIVO = 144; // para repetir con la misma persona
export const MARGEN_ATENTO = 48; // sin dar señales este tiempo, el dueño ya no cuenta como atento
export const MAX_RETRASO = 16; // un sabotaje pedido hace más que esto se rechaza
export const ESPERA_REGLA = 288; // para volver a permitir los sabotajes tras apagarlos
export const MAX_HISTORIAL_SABOTAJES = 12; // recibidos y enviados que se guardan

// Precio: `coste` del catálogo en tantos por mil de los ingresos de referencia (sabotajes.js, costeSabotaje).
export const COSTE_MINIMO = 500; // céntimos
export const RAZON_RECARGO = 2.5; // si tu local ingresa más de estas veces lo del otro, pagas RECARGO
export const RAZON_MAXIMA = 5; // y si pasa de estas, no puedes
export const RECARGO = 150; // tantos por cien
export const ARREGLO_POR_MIL = 5; // pagar el arreglo: tantos por mil de tu referencia
export const ARREGLO_MINIMO = 100; // céntimos

// Mala fama del que graba una cámara: `valor` baja 1 punto cada MALA_FAMA_BAJA intervalos.
export const MALA_FAMA_SUMA = 20;
export const MALA_FAMA_TOPE = 100;
export const MALA_FAMA_BAJA = 12;
export const MALA_FAMA_VETO = 60; // con esto o más no puedes sabotear (y es lo más que se nota en los clientes)
export const MALA_FAMA_EFECTO = 0.0002; // atracción que quita cada punto
export const DURACION_REVANCHA = 576; // para devolvérsela a mitad de precio a quien grabó tu cámara
export const MAX_REVANCHAS = 3;

/** Cómo puede acabar un sabotaje recibido (campo `como`). Claves estables. */
export const FINALES_SABOTAJE = ['limpio', 'perfecto', 'pagado', 'tiempo', 'frustrado', 'retirado'];

/**
 * efecto: { atraccion, terraza, plazas, coste, ambiente, capacidad } multiplican; { valoracion } se suma a la de cada cliente.
 * franjas: si está, el efecto solo se nota en ellas. dura: intervalos. coste: tantos por mil de la referencia.
 * maximo: lo más que quita, en tantos por mil de las ventas de un día (herramientas/medir-sabotaje.mjs).
 * arreglo: minijuego que lo quita (la interfaz, en fases posteriores). minimo: intervalos hasta poder arreglarlo jugando.
 */
function sabotaje(id, icono, nombre, descripcion, { efecto, dura, coste, maximo, arreglo, minimo = 2, ...extra }) {
  return { id, icono, nombre, descripcion, efecto, dura, coste, maximo, arreglo, minimo, ...extra };
}

const LISTA = [
  sabotaje('mancha', '🎨', 'Pintada en la fachada', 'La fachada amanece pintada: entra algo menos de gente hasta que se limpie.',
    { efecto: { atraccion: 0.99 }, dura: 48, coste: 25, maximo: 9.3, arreglo: 'limpieza', minimo: 4 }),
  sabotaje('resena_falsa', '⭐', 'Reseña falsa', 'Una reseña inventada que espanta a algún cliente.',
    { efecto: { atraccion: 0.992 }, dura: 48, coste: 20, maximo: 7.5, arreglo: 'desmentir' }),
  sabotaje('moscas', '🪰', 'Bote de moscas', 'Moscas en la sala: los clientes valoran un poco peor.',
    { efecto: { valoracion: -0.15 }, dura: 24, coste: 20, maximo: 8, arreglo: 'espantar' }),
  sabotaje('basura', '🗑️', 'Basura en la puerta', 'Bolsas de basura delante de la puerta: huele y se nota.',
    { efecto: { atraccion: 0.985 }, dura: 24, coste: 20, maximo: 8.2, arreglo: 'limpieza' }),
  sabotaje('palomas', '🐦', 'Pan para las palomas', 'Las palomas ocupan parte de la terraza.',
    { efecto: { terraza: 0.7 }, dura: 12, coste: 20, maximo: 9.6, arreglo: 'espantar', requiere: 'terraza' }),
  sabotaje('reserva_fantasma', '📞', 'Reserva fantasma', 'Mesas reservadas a nombre de nadie.',
    { efecto: { plazas: 0.9 }, dura: 12, coste: 20, maximo: 9.6, arreglo: 'desmentir' }),
  sabotaje('proveedor', '🛞', 'Furgoneta pinchada', 'El proveedor llega tarde y hay que comprar deprisa, más caro.',
    { efecto: { coste: 1.1 }, dura: 24, coste: 15, maximo: 6.1, arreglo: 'rueda' }),
  sabotaje('apagon', '💡', 'Fusibles fuera', 'El rótulo y las luces, apagados durante la cena.',
    { efecto: { atraccion: 0.98 }, franjas: ['cena', 'noche'], dura: 24, coste: 20, maximo: 9.6, arreglo: 'cables', requiere: 'cena' }),
  sabotaje('ruido', '📢', 'Altavoz con charanga', 'Una charanga a todo volumen en la acera: adiós al ambiente.',
    { efecto: { ambiente: 0.92 }, dura: 24, coste: 20, maximo: 9, arreglo: 'cables' }),
  sabotaje('inspeccion', '🚧', 'Denuncia a sanidad', 'Inspección en curso: aforo limitado un rato (mucho menos si se friega con holgura).',
    { efecto: { capacidad: 0.8 }, dura: 6, duraConHolgura: 2, coste: 25, maximo: 9.8, arreglo: 'desmentir' }),
];

export const SABOTAJES = Object.fromEntries(LISTA.map((s) => [s.id, s]));
export const IDS_SABOTAJES = LISTA.map((s) => s.id);

// Horas (minutos del día) entre las que se puede lanzar lo que pide `requiere: 'cena'`: así no se paga de balde.
export const CENA_DESDE = 20 * 60 + 30;
export const CENA_HASTA = 22 * 60 + 30;
