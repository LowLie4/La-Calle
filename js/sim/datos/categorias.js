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
//  { id, tipo: 'mejorasMax', valor }        cuántas mejoras al máximo
//  { id, tipo: 'objetos', objeto, valor }   unidades de un objeto colocadas en el plano
//  { id, tipo: 'plazas', valor }            plazas usables
//  { id, tipo: 'recetas', valor }           recetas conocidas

function categoria(id, nombre, descripcion, icono, multiplicador, costes, misiones) {
  return { id, nombre, descripcion, icono, multiplicador, costes, misiones };
}

// Valores equilibrados con herramientas/equilibrar-categorias.mjs (un jugador razonable en una calle con los
// cinco vecinos): unos 3,7 días de juego en el bar, 4,8 en la casa de comidas, 6 en la marisquería, 6,5 en la
// cocina de autor y 10 hasta cumplir las del restaurante de lujo (1 día de juego = 30 minutos reales).
const LISTA = [
  categoria('bar', 'Bar de barrio', 'Un bar pequeño de toda la vida: cafés, bocadillos y tapas.', '🍺', 100, 100, [
    { id: 'bar_clientes_dia', tipo: 'clientesDia', valor: 300 },
    { id: 'bar_fama', tipo: 'fama', valor: 3.2 },
    { id: 'bar_barra', tipo: 'objetos', objeto: 'barra', valor: 1 },
    { id: 'bar_plazas', tipo: 'plazas', valor: 12 },
    { id: 'bar_recetas', tipo: 'recetas', valor: 6 },
    { id: 'bar_ampliacion', tipo: 'mejora', mejora: 'ampliacion', nivel: 2 },
  ]),
  categoria('casa_comidas', 'Casa de comidas', 'Menú del día, guisos y mesas llenas a mediodía.', '🍲', 160, 140, [
    { id: 'casa_clientes_dia', tipo: 'clientesDia', valor: 500 },
    { id: 'casa_ingresos_dia', tipo: 'ingresosDia', valor: 300000 },
    { id: 'casa_fama', tipo: 'fama', valor: 3.5 },
    { id: 'casa_plazas', tipo: 'plazas', valor: 24 },
    { id: 'casa_horno', tipo: 'objetos', objeto: 'horno', valor: 1 },
    { id: 'casa_mejoras_max', tipo: 'mejorasMax', valor: 1 },
  ]),
  categoria('marisqueria', 'Marisquería', 'Pescado fresco, arroces y terraza llena de turistas.', '🦐', 250, 190, [
    { id: 'mar_clientes_dia', tipo: 'clientesDia', valor: 650 },
    { id: 'mar_ingresos_dia', tipo: 'ingresosDia', valor: 900000 },
    { id: 'mar_fama', tipo: 'fama', valor: 3.6 },
    { id: 'mar_paellera', tipo: 'objetos', objeto: 'paellera', valor: 1 },
    { id: 'mar_terraza', tipo: 'mejora', mejora: 'terraza', nivel: 2 },
    { id: 'mar_clientes_totales', tipo: 'clientesTotales', valor: 2500 },
  ]),
  categoria('autor', 'Cocina de autor', 'Un chef con nombre propio y platos que se fotografían.', '👨‍🍳', 400, 280, [
    { id: 'autor_ingresos_dia', tipo: 'ingresosDia', valor: 2000000 },
    { id: 'autor_fama', tipo: 'fama', valor: 4 },
    { id: 'autor_jefe', tipo: 'mejora', mejora: 'jefe', nivel: 2 },
    { id: 'autor_recetas', tipo: 'recetas', valor: 8 },
    { id: 'autor_mejoras_max', tipo: 'mejorasMax', valor: 4 },
    { id: 'autor_plazas', tipo: 'plazas', valor: 32 },
  ]),
  categoria('lujo', 'Restaurante de lujo', 'Manteles blancos, sumiller y lista de espera de semanas.', '⭐', 600, 380, [
    { id: 'lujo_ingresos_dia', tipo: 'ingresosDia', valor: 3500000 },
    { id: 'lujo_fama', tipo: 'fama', valor: 4.2 },
    { id: 'lujo_recetas', tipo: 'recetas', valor: 13 },
    { id: 'lujo_mejoras_max', tipo: 'mejorasMax', valor: 6 },
    { id: 'lujo_ampliacion', tipo: 'mejora', mejora: 'ampliacion', nivel: 4 },
    { id: 'lujo_clientes_totales', tipo: 'clientesTotales', valor: 7000 },
  ]),
];

export const CATEGORIAS = LISTA;
export const IDS_CATEGORIAS = LISTA.map((c) => c.id);
export const ULTIMA_CATEGORIA = LISTA.length - 1;
