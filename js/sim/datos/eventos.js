// Eventos de calle: cada día de juego puede pasar algo que afecta a TODA la calle a la vez (todos los locales,
// también los de los vecinos de la máquina). Los ids no se renombran nunca: se guardan en la partida
// (estado.barrio.evento) y en las reseñas.
//
// PROB_EVENTO: tantos por cien de los días con evento; el resto es un «día normal». `peso`: lo probable que es
// cada evento entre los días con evento (suman 100).
//
// Efectos (todos opcionales; los aplica js/sim/eventos.js sobre lo que la simulación ya calcula):
//   demanda: multiplica los paseantes de todo el día.
//   franjas: { franja: multiplicador } de los paseantes de esa franja.
//   perfiles: { perfil: multiplicador } de los paseantes de ese perfil.
//   presupuesto: { perfil: multiplicador } de lo que está dispuesto a pagar ese perfil.
//   gustos: { categoría de plato: suma } al interés de todos los perfiles por esa categoría.
//   rapidez: multiplica el peso que dan todos los perfiles a la rapidez al elegir local.
//   abandono: multiplica la parte de la cola que se marcha en cada intervalo.
//   espera: multiplica lo que resta la espera a la valoración de cada cliente.
//   terraza: parte (0–1) de las plazas de terraza que se usan.
//   coste: multiplica el coste de los ingredientes de todos los platos.
//   atraccion: multiplicadores de lo que atrae cada local, según cómo está montado:
//     barra: k → × (1 + k × parte de las plazas que son de barra)
//     interior: b, terraza: k → × (b + k × parte de las plazas que son de terraza)
//     sinCamara: m, conCamara: m → según tenga alguna cámara frigorífica colocada
//     famaDesde: f, fama: m → × m si la fama del local llega a f
//   sanidad: { holgura, bonus, limite, castigo } → inspección: si el fregado cubre con holgura (fregado ≥ holgura ×
//     el resto del local) la valoración sube `bonus`; si va al límite (por debajo de `limite` veces el resto), baja
//     hasta `castigo` (más cuanto peor).
//
// Por línea de negocio: un campo con el id de la línea (`comercio`) sustituye a `efectos` en sus locales. En un comercio,
// `terraza` de `atraccion` cuenta la parte de la capacidad de venta que está en la acera, y las categorías de `gustos`
// son sus secciones.
//
// Equilibrio: de media, el efecto de los eventos es casi neutro (lo que suben los buenos lo bajan la lluvia, el
// calor y la inspección); se comprobó con herramientas/equilibrar-categorias.mjs.

export const PROB_EVENTO = 60;

function evento(id, icono, nombre, descripcion, consejo, peso, efectos, porLinea = {}) {
  return { id, icono, nombre, descripcion, consejo, peso, efectos, ...porLinea };
}

const LISTA = [
  evento('futbol', '⚽', 'Partido de fútbol',
    'Esta noche hay partido: más gente en las cenas y de madrugada, sobre todo en los locales con barra.',
    'Tramos de barra y camareros para la cena.', 14,
    { franjas: { cena: 1.25, noche: 1.4 }, atraccion: { barra: 0.5 } },
    { comercio: { franjas: { merienda: 1.25 }, gustos: { bebidas: 1, congelados: 1 } } }), // compran antes del partido
  evento('lluvia', '🌧️', 'Lluvia',
    'Llueve: sale menos gente, la terraza casi no se usa (40 % de sus mesas) y se prefiere comer dentro.',
    'Plazas dentro del local; la terraza no te salvará hoy.', 16,
    { demanda: 0.85, terraza: 0.4, atraccion: { interior: 1.03, terraza: -0.25 } },
    { comercio: { demanda: 0.85, atraccion: { interior: 1.03, terraza: -0.25 } } }),
  evento('fiesta', '🎉', 'Fiesta del barrio',
    'Fiestas en la calle: un 25 % más de gente, pero con prisa: la espera penaliza más y se marchan antes.',
    'Cocina y sala con holgura: que nadie espere.', 10,
    { demanda: 1.25, rapidez: 1.5, abandono: 1.2, espera: 1.1 }),
  evento('sanidad', '🧑‍⚕️', 'Inspección de sanidad',
    'Pasa la inspección: los locales que friegan con holgura caen mejor; los que van al límite pierden valoración.',
    'Fregaderos y friegaplatos de sobra.', 12,
    { sanidad: { holgura: 1.25, bonus: 0.15, limite: 1.05, castigo: 0.8 } }),
  evento('calor', '🥵', 'Ola de calor',
    'Hace un calor horrible: a mediodía sale menos gente, triunfan los postres y lo fresquito, y sin cámara frigorífica se nota.',
    'Una cámara frigorífica, postres y platos ligeros.', 14,
    { franjas: { comida: 0.8, merienda: 1.15, noche: 1.2 }, gustos: { postre: 1, ligero: 1 }, atraccion: { sinCamara: 0.92, conCamara: 1.02 } },
    { comercio: { franjas: { comida: 0.85 }, gustos: { bebidas: 1, congelados: 1 }, atraccion: { sinCamara: 0.92 } } }),
  evento('turistas', '📸', 'Llegan turistas',
    'Ha llegado un autobús de turistas: muchos más turistas y algún gourmet, con ganas de gastar.',
    'Buen ambiente, terraza y fama: es lo que miran.', 12,
    { perfiles: { turista: 1.4, gourmet: 1.2 }, presupuesto: { turista: 1.15 } }),
  evento('mercado', '🧺', 'Día de mercado',
    'Hay mercado en la plaza: los ingredientes salen un 10 % más baratos para todos.',
    'Buen día para vender mucho: el margen es mayor.', 14,
    { coste: 0.9 }),
  evento('critico', '🧐', 'Crítico de paso',
    'Un crítico gastronómico recorre la calle: vienen más gourmets y los locales con fama de 4 ⭐ o más atraen más.',
    'Fama alta y platos de calidad.', 8,
    { perfiles: { gourmet: 1.5 }, atraccion: { famaDesde: 4, fama: 1.06 } }),
];

export const EVENTOS = Object.fromEntries(LISTA.map((e) => [e.id, e]));
export const IDS_EVENTOS = LISTA.map((e) => e.id);
