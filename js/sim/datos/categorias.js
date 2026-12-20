// Categorías del local: se empieza con un bar de barrio y, al cumplir todas las misiones, se vuelve a empezar
// en un local de la categoría siguiente, que da más dinero. Los ids (de categorías y de misiones) no se
// renombran nunca: se guardan en la partida.
//
// Cada categoría es más difícil que la anterior: gana más, pero cuesta casi otro tanto montarla y los clientes
// piden más. Así subir de local no acelera el juego, sino que cada local dura más que el anterior.
//
// multiplicador: en tantos por cien. Escala los precios de los platos y lo que cuestan sus ingredientes. Los
// clientes juzgan el precio en relación con la categoría (en un local de lujo esperan pagar más).
// costes: en tantos por cien. Escala las mejoras, los objetos, las recetas, los sueldos, el cambio de estilo y
// el dinero con el que se abre. Crece casi como `multiplicador` (en la casa de comidas incluso algo más): solo el
// lujo, que no tiene límites y donde hay que comprarlo todo hasta el máximo real, queda claramente por debajo.
// exigencia: en tantos por cien (100 en el bar). Lo exigentes que son los clientes (factores, en clientes.js):
// la calidad, el ambiente y la fama que perciben se dividen por ella. A igual montaje, un local de más categoría
// puntúa menos (atrae algo menos), sus clientes lo valoran peor y la fama cuesta más: hay que invertir más en
// calidad, ambiente y fama. Por eso los umbrales de fama de las misiones son una décima más bajos que antes de
// existir la exigencia (siguen siendo más difíciles de alcanzar que entonces).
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

function categoria(id, nombre, descripcion, icono, multiplicador, costes, exigencia, limites, misiones, nivelMueble) {
  return { id, nombre, descripcion, icono, multiplicador, costes, exigencia, limites, misiones, nivelMueble };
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
// cinco vecinos, cobrando las misiones diarias y mejorando muebles cuando le compensa). Días de juego por
// categoría (1 día = 30 minutos reales), antes (0.15) y ahora (0.17, con costes y exigencia crecientes):
//
//                          bar   casa   mar.  autor  lujo   total
//   antes, semillas 1–3    4,3   4,7    6,3   8,2   13,0   ≈ 36,5
//   antes, semillas 1–8    4,2   4,7    6,3   8,1   13,1   ≈ 36,4
//   ahora, semillas 1–3    4,3   5,7    7,9  12,3   18,9   ≈ 49,1
//   ahora, semillas 1–8    4,2   5,8    7,9  12,4   18,7   ≈ 49,0
//   ahora, semillas 9–14   4,0   5,4    7,9  12,8   18,6   ≈ 48,7
//
// Sin cobrar las diarias (SIN_DIARIAS=1, semillas 1–8): 4,2 / 5,7 / 8,5 / 13,1 / 19,4. Sin mejorar muebles
// (SIN_MUEBLES=1): 4,2 / 5,7 / 7,9 / 11,8 / 17,7 (en el lujo mejorar muebles retrasa algo el personal al máximo).
// Lo último suele ser la fama en la casa de comidas, la marisquería y la cocina de autor, y el personal al máximo
// en el lujo; ninguna semilla se atasca. Las calles con bots (herramientas/equilibrio.mjs) siguen repartidas:
// nadie acaba en números rojos y, a los 60 días, el local con más clientes tiene unas 2 veces los del que menos.
// Ids de misiones retirados (no se reutilizan con otro significado): bar_barra, bar_ampliacion,
// casa_clientes_dia, casa_mejoras_max, mar_clientes_dia, mar_clientes_totales, autor_jefe, autor_mejoras_max,
// lujo_mejoras_max y lujo_ampliacion. Las misiones nuevas de fachada y de personal ocupan su sitio.
const LISTA = [
  categoria('bar', 'Bar de barrio', 'Un bar pequeño de toda la vida: cafés, bocadillos y tapas.', '🍺', 100, 100, 100, {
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
  categoria('casa_comidas', 'Casa de comidas', 'Menú del día, guisos y mesas llenas a mediodía.', '🍲', 160, 165, 105, {
    ampliacion: 3, terraza: 2, utensilios: 5, manteles: 3,
    cocinero: 2, camarero: 3, friegaplatos: 2, jefe: 1,
    rotulo: 4, toldo: 3, escaparate: 3, luces: 3,
  }, [
    { id: 'casa_ingresos_dia', tipo: 'ingresosDia', valor: 300000 },
    { id: 'casa_fama', tipo: 'fama', valor: 3.5 },
    { id: 'casa_plazas', tipo: 'plazas', valor: 24 },
    { id: 'casa_horno', tipo: 'objetos', objeto: 'horno', valor: 1 },
    ...alMaximo('casa'),
  ], 2),
  categoria('marisqueria', 'Marisquería', 'Pescado fresco, arroces y terraza llena de turistas.', '🦐', 250, 225, 115, {
    ampliacion: 4, terraza: 3, utensilios: 6, manteles: 4,
    cocinero: 3, camarero: 5, friegaplatos: 4, jefe: 2,
    rotulo: 5, toldo: 4, escaparate: 4, luces: 4,
  }, [
    { id: 'mar_ingresos_dia', tipo: 'ingresosDia', valor: 800000 },
    { id: 'mar_fama', tipo: 'fama', valor: 3.3 },
    { id: 'mar_paellera', tipo: 'objetos', objeto: 'paellera', valor: 1 },
    { id: 'mar_terraza', tipo: 'mejora', mejora: 'terraza', nivel: 2 },
    ...alMaximo('mar'),
  ], 3),
  categoria('autor', 'Cocina de autor', 'Un chef con nombre propio y platos que se fotografían.', '👨‍🍳', 400, 370, 125, {
    ampliacion: 5, terraza: 3, utensilios: 8, manteles: 5,
    cocinero: 4, camarero: 7, friegaplatos: 6, jefe: 3,
    rotulo: 6, toldo: 5, escaparate: 5, luces: 5,
  }, [
    { id: 'autor_ingresos_dia', tipo: 'ingresosDia', valor: 1800000 },
    { id: 'autor_fama', tipo: 'fama', valor: 3.9 },
    { id: 'autor_recetas', tipo: 'recetas', valor: 8 },
    { id: 'autor_plazas', tipo: 'plazas', valor: 32 },
    ...alMaximo('autor'),
  ], 3),
  // La última categoría no tiene límites: todo llega a su máximo real.
  categoria('lujo', 'Restaurante de lujo', 'Manteles blancos, sumiller y lista de espera de semanas.', '⭐', 800, 520, 135, null, [
    { id: 'lujo_ingresos_dia', tipo: 'ingresosDia', valor: 3500000 },
    { id: 'lujo_fama', tipo: 'fama', valor: 4.1 },
    { id: 'lujo_recetas', tipo: 'recetas', valor: 13 },
    { id: 'lujo_clientes_totales', tipo: 'clientesTotales', valor: 7000 },
    ...alMaximo('lujo'),
  ], 3),
];

export const CATEGORIAS = LISTA;
export const IDS_CATEGORIAS = LISTA.map((c) => c.id);
export const ULTIMA_CATEGORIA = LISTA.length - 1;
