// Recetas. Los ids no se renombran nunca.
// Precios y costes en céntimos; preparacion en minutos de juego; calidad de 0 a 100.
// requiere: mejora necesaria para investigar el plato ({ mejora, nivel }) o null.

function plato(id, nombre, categoria, franjas, precioRef, coste, preparacion, calidad, requiere, investigacion, inicial = false) {
  return { id, nombre, categoria, franjas, precioRef, coste, preparacion, calidad, requiere, investigacion, inicial };
}

const LISTA = [
  plato('tostada_tomate', 'Tostada con tomate y aceite', 'desayuno', ['desayuno', 'merienda'], 250, 60, 4, 40, null, 0, true),
  plato('bocadillo_tortilla', 'Bocadillo de tortilla', 'ligero', ['desayuno', 'comida', 'merienda', 'cena'], 450, 120, 6, 45, null, 0, true),
  plato('ensalada_casa', 'Ensalada de la casa', 'ligero', ['comida', 'cena'], 600, 160, 5, 45, null, 0, true),
  plato('cafe_churros', 'Café con churros', 'desayuno', ['desayuno', 'merienda'], 350, 80, 6, 55, { mejora: 'freidora', nivel: 1 }, 6000),
  plato('patatas_bravas', 'Patatas con salsa picante', 'tapa', ['comida', 'merienda', 'cena'], 550, 110, 7, 50, { mejora: 'freidora', nivel: 1 }, 8000),
  plato('croquetas_caseras', 'Croquetas caseras', 'tapa', ['comida', 'merienda', 'cena'], 750, 190, 8, 55, { mejora: 'freidora', nivel: 1 }, 12000),
  plato('guiso_lentejas', 'Guiso de lentejas de la abuela', 'principal', ['comida'], 800, 180, 10, 55, null, 5000),
  plato('gazpacho', 'Gazpacho fresquito', 'ligero', ['comida'], 550, 120, 3, 55, { mejora: 'camara', nivel: 1 }, 16000),
  plato('tarta_queso', 'Tarta de queso al horno', 'postre', ['comida', 'merienda', 'cena'], 550, 120, 5, 65, { mejora: 'horno', nivel: 1 }, 24000),
  plato('canelones_gratinados', 'Canelones gratinados', 'principal', ['comida', 'cena'], 1200, 320, 18, 60, { mejora: 'horno', nivel: 1 }, 30000),
  plato('arroz_casa', 'Arroz de la casa', 'arroz', ['comida'], 1500, 400, 25, 65, { mejora: 'paellera', nivel: 1 }, 50000),
  plato('arroz_negro', 'Arroz negro con alioli', 'arroz', ['comida', 'cena'], 1800, 480, 28, 70, { mejora: 'paellera', nivel: 1 }, 80000),
  plato('pescado_sal', 'Pescado del día a la sal', 'principal', ['comida', 'cena'], 2200, 700, 22, 72, { mejora: 'camara', nivel: 2 }, 100000),
  plato('paletilla_asada', 'Paletilla asada al romero', 'principal', ['comida', 'cena'], 2400, 750, 40, 75, { mejora: 'horno', nivel: 1 }, 120000),
  plato('menu_degustacion', 'Menú degustación del chef', 'alta', ['cena'], 4800, 1500, 60, 90, { mejora: 'jefe', nivel: 3 }, 300000),
];

export const PLATOS = Object.fromEntries(LISTA.map((p) => [p.id, p]));
export const IDS_PLATOS = LISTA.map((p) => p.id);

/** Qué platos se pueden pedir en cada franja. Fuera de las comidas principales se sirven tapas y cosas ligeras. */
export function platoDisponibleEnFranja(p, franja) {
  if (p.franjas.includes(franja)) return true;
  if (franja === 'entrehoras') return p.categoria === 'tapa' || p.categoria === 'ligero' || p.categoria === 'postre';
  if (franja === 'noche') return p.categoria === 'tapa';
  return false;
}
