// Categorías del local: se empieza con un bar de barrio y, al cumplir todas las misiones, se vuelve a empezar
// en un local de la categoría siguiente, que da más dinero. Los ids (de categorías y de misiones) no se
// renombran nunca: se guardan en la partida.
//
// multiplicador: en tantos por cien. Escala los precios de los platos y lo que cuestan sus ingredientes. Los
// clientes juzgan el precio en relación con la categoría (en un local de lujo esperan pagar más), así que un
// local de más categoría igual de montado atrae a los mismos clientes y gana `multiplicador` veces más.
// costes: en tantos por cien. Escala las mejoras, los objetos, las recetas, los sueldos, el cambio de estilo y
// el dinero con el que se abre. Crece menos que `multiplicador`: cada categoría se monta algo más deprisa.
//
// Misiones (todas hay que cumplirlas para subir), mezcladas de cifras y de montaje:
//  { id, tipo: 'clientesDia', valor }       clientes en un mismo día (récord)
//  { id, tipo: 'ingresosDia', valor }       céntimos cobrados en un mismo día (récord)
//  { id, tipo: 'clientesTotales', valor }   clientes desde que abriste este local
//  { id, tipo: 'fama', valor }              estrellas de fama alcanzadas alguna vez en este local (récord, 0–5)
//  { id, tipo: 'mejora', mejora, nivel }    una mejora a ese nivel o más
//  { id, tipo: 'mejorasMax', valor }        cuántas mejoras al máximo de la categoría (ya no lo usa ninguna)
//  { id, tipo: 'grupoMax', grupo }          todas las mejoras de un grupo (su campo `categoria` en
//                                           datos/mejoras.js: 'fachada' o 'personal') al máximo de la categoría
//  { id, tipo: 'objetos', objeto, valor }   unidades de un objeto colocadas en el plano
//  { id, tipo: 'plazas', valor }            plazas usables
//  { id, tipo: 'recetas', valor }           recetas conocidas

//
// limites: nivel máximo de cada mejora en esta categoría (`maxMejora` en local.js). «Todo al máximo» (las
// misiones de fachada y de personal) quiere decir al máximo de la categoría: un bar de barrio no necesita
// veinte camareros. Una mejora que no aparece en `limites` llega a su máximo real (el `max` de
// datos/mejoras.js); la última categoría no lleva límites. El encargado de noche no se limita: solo alarga el
// progreso sin conexión y no forma parte de «todo al máximo». Las obras también se limitan, porque son el
// espacio del local: un bar es pequeño (y así no se gasta lo que sería de la marisquería en ampliar un bar).
// Si una partida guardada ya tiene un nivel por encima del límite, lo conserva; solo no puede subirlo más.

//
// nivelMueble: nivel máximo al que se pueden mejorar los muebles colocados (acción mejorarObjeto; el máximo
// absoluto es NIVEL_MAX_OBJETO, en datos/objetos.js). El bar y la casa de comidas solo llegan al nivel 2; de la
// marisquería en adelante, al 3. Mejorar muebles es progreso extra: ninguna misión lo pide.

function categoria(id, nombre, descripcion, icono, multiplicador, costes, limites, misiones, nivelMueble) {
  return { id, nombre, descripcion, icono, multiplicador, costes, limites, misiones, nivelMueble };
}

// Misiones comunes a todas las categorías: antes de traspasar, la fachada y el personal al máximo de la
// categoría. Cada categoría tiene sus propios ids (`<prefijo>_fachada_max` y `<prefijo>_personal_max`).
function alMaximo(prefijo) {
  return [
    { id: `${prefijo}_fachada_max`, tipo: 'grupoMax', grupo: 'fachada' },
    { id: `${prefijo}_personal_max`, tipo: 'grupoMax', grupo: 'personal' },
  ];
}

// Valores equilibrados con herramientas/equilibrar-categorias.mjs (un jugador razonable en una calle con los
// cinco vecinos), ya con los límites y las misiones de fachada y de personal al máximo: unos 4 días de juego en
// el bar, 4,9 en la casa de comidas, 7 en la marisquería, 8,5 en la cocina de autor y 13 hasta cumplir las del
// restaurante de lujo, unos 38 en total (1 día de juego = 30 minutos reales). En el lujo lo último suele ser el
// jefe de cocina al nivel 5. Cobrando todos los premios de las misiones diarias (diarias.js), unos 36 (la
// marisquería es la que más lo nota, de 7 a 6,3 días); SIN_DIARIAS=1 mide sin ellas.
// El jugador razonable también mejora muebles cuando le compensa (herramientas/politicas.mjs): con ello la casa
// de comidas baja de 4,9 a 4,6 días y el resto queda igual; SIN_MUEBLES=1 mide sin mejorarlos.
// Ids de misiones retirados (no se reutilizan con otro significado): bar_barra, bar_ampliacion,
// casa_clientes_dia, casa_mejoras_max, mar_clientes_dia, mar_clientes_totales, autor_jefe, autor_mejoras_max,
// lujo_mejoras_max y lujo_ampliacion. Las misiones nuevas de fachada y de personal ocupan su sitio.
const LISTA = [
  categoria('bar', 'Bar de barrio', 'Un bar pequeño de toda la vida: cafés, bocadillos y tapas.', '🍺', 100, 100, {
    ampliacion: 2, terraza: 1, utensilios: 3, manteles: 2,
    cocinero: 1, camarero: 2, friegaplatos: 1, jefe: 0,
    rotulo: 3, toldo: 2, escaparate: 2, luces: 2,
  }, [
    { id: 'bar_clientes_dia', tipo: 'clientesDia', valor: 300 },
    { id: 'bar_fama', tipo: 'fama', valor: 3.2 },
    { id: 'bar_plazas', tipo: 'plazas', valor: 12 },
    { id: 'bar_recetas', tipo: 'recetas', valor: 6 },
    ...alMaximo('bar'),
  ], 2),
  categoria('casa_comidas', 'Casa de comidas', 'Menú del día, guisos y mesas llenas a mediodía.', '🍲', 160, 140, {
    ampliacion: 3, terraza: 2, utensilios: 5, manteles: 3,
    cocinero: 2, camarero: 3, friegaplatos: 2, jefe: 1,
    rotulo: 4, toldo: 3, escaparate: 3, luces: 3,
  }, [
    { id: 'casa_ingresos_dia', tipo: 'ingresosDia', valor: 300000 },
    { id: 'casa_fama', tipo: 'fama', valor: 3.6 },
    { id: 'casa_plazas', tipo: 'plazas', valor: 24 },
    { id: 'casa_horno', tipo: 'objetos', objeto: 'horno', valor: 1 },
    ...alMaximo('casa'),
  ], 2),
  categoria('marisqueria', 'Marisquería', 'Pescado fresco, arroces y terraza llena de turistas.', '🦐', 250, 190, {
    ampliacion: 4, terraza: 3, utensilios: 6, manteles: 4,
    cocinero: 3, camarero: 5, friegaplatos: 4, jefe: 2,
    rotulo: 5, toldo: 4, escaparate: 4, luces: 4,
  }, [
    { id: 'mar_ingresos_dia', tipo: 'ingresosDia', valor: 800000 },
    { id: 'mar_fama', tipo: 'fama', valor: 3.4 },
    { id: 'mar_paellera', tipo: 'objetos', objeto: 'paellera', valor: 1 },
    { id: 'mar_terraza', tipo: 'mejora', mejora: 'terraza', nivel: 2 },
    ...alMaximo('mar'),
  ], 3),
  categoria('autor', 'Cocina de autor', 'Un chef con nombre propio y platos que se fotografían.', '👨‍🍳', 400, 280, {
    ampliacion: 5, terraza: 3, utensilios: 8, manteles: 5,
    cocinero: 4, camarero: 7, friegaplatos: 6, jefe: 3,
    rotulo: 6, toldo: 5, escaparate: 5, luces: 5,
  }, [
    { id: 'autor_ingresos_dia', tipo: 'ingresosDia', valor: 1800000 },
    { id: 'autor_fama', tipo: 'fama', valor: 4 },
    { id: 'autor_recetas', tipo: 'recetas', valor: 8 },
    { id: 'autor_plazas', tipo: 'plazas', valor: 32 },
    ...alMaximo('autor'),
  ], 3),
  // La última categoría no tiene límites: todo llega a su máximo real.
  categoria('lujo', 'Restaurante de lujo', 'Manteles blancos, sumiller y lista de espera de semanas.', '⭐', 800, 380, null, [
    { id: 'lujo_ingresos_dia', tipo: 'ingresosDia', valor: 3500000 },
    { id: 'lujo_fama', tipo: 'fama', valor: 4.2 },
    { id: 'lujo_recetas', tipo: 'recetas', valor: 13 },
    { id: 'lujo_clientes_totales', tipo: 'clientesTotales', valor: 7000 },
    ...alMaximo('lujo'),
  ], 3),
];

export const CATEGORIAS = LISTA;
export const IDS_CATEGORIAS = LISTA.map((c) => c.id);
export const ULTIMA_CATEGORIA = LISTA.length - 1;
