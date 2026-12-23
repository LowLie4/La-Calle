// Prestigio: «Abrir un nuevo negocio». Datos y lecturas sencillas del estado (sin lógica de juego, para que
// local.js, ausencia.js y diarias.js puedan leerlas sin dependencias circulares; la lógica está en js/sim/prestigio.js).
//
// Líneas de negocio: el juego se recorre por líneas, cada una con sus categorías: la del restaurante (las cinco de
// datos/categorias.js) y la de comercio (tienda de barrio → mercadillo → tienda grande → supermercado,
// datos/comercio/categorias.js). Al terminar una se abre otro local en la línea que diga destinoPrestigio
// (js/sim/prestigio.js): la primera vez, el comercio; después, la que se elija. Cada local guarda su línea en `local.linea` (id estable;
// sin el campo, 'restaurante'). Los ids de las líneas no se renombran nunca.
//
// Estado (solo locales de personas; los vecinos automáticos no prestigian):
//   local.prestigio = { estrellas, total, vueltas, mejoras: { id: nivel } }
//     estrellas: las que tienes para gastar en el árbol de mejoras permanentes;
//     total:     todas las ganadas en la partida (no baja al gastar; desbloquea decoraciones);
//     vueltas:   cuántas veces has abierto un negocio nuevo (desbloquea opciones del aspecto y sube la dificultad);
//     mejoras:   nivel comprado de cada mejora permanente (falta = 0).
// Es de la persona, como las misiones diarias o el aspecto: se conserva al traspasar y al prestigiar.
// Los ids de las mejoras permanentes no se renombran nunca (se guardan en la partida).

export const LINEA_RESTAURANTE = 'restaurante';

export const LINEA_COMERCIO = 'comercio';

/** Líneas de negocio: id → { id, nombre, icono }. */
export const LINEAS = {
  restaurante: { id: LINEA_RESTAURANTE, nombre: 'Restaurante', icono: '🍽️' },
  comercio: { id: LINEA_COMERCIO, nombre: 'Comercio', icono: '🛒' },
};

// --- Fórmula de las estrellas ------------------------------------------------------------------------------
// estrellas = ESTRELLAS_BASE + √(ingresos del local final / ESCALA_INGRESOS) + fama + reseñas, hacia abajo y con
// tope TOPE_VUELTA. Los ingresos son los del local actual (local.stats.ingresosTotales, que empieza en 0 al
// traspasar a esa categoría): cuanto más tardas en reabrir, más ingresos y más estrellas, pero con rendimientos
// decrecientes (el doble de ingresos da unas 1,4 veces la parte de la raíz). Cada línea tiene su escala
// (`escalaPrestigio` en datos/negocios.js): un supermercado factura mucho más que un lujo, con menos margen.
export const ESTRELLAS_BASE = 3;
export const ESCALA_INGRESOS = 3000000; // céntimos (30 000 monedas); la del restaurante
export const ESCALA_INGRESOS_COMERCIO = 9000000; // con la otra, el súper daba 13–20 estrellas; así, las de un lujo
export const TOPE_VUELTA = 20;
export const FAMA_BONUS_DESDE = 4; // cada décima de récord de fama por encima de 4,0 da media estrella (hasta FAMA_BONUS_MAX)
export const FAMA_BONUS_MAX = 3;
export const RESENAS_MINIMAS = 100; // con al menos estas reseñas: nota media ≥ 4 da 2 estrellas y ≥ 3,5 da 1
// Dificultad: cada vuelta hecha encarece todo lo del local (mejoras, muebles, recetas, sueldos, aspecto) un
// DIFICULTAD_POR_VUELTA % más, hasta DIFICULTAD_MAX % (desde la 3.ª vuelta). Compensa el árbol de mejoras.
//
// Equilibrio medido (0.21.0) con una copia de herramientas/equilibrar-categorias.mjs que encadena vueltas, el
// jugador razonable de herramientas/politicas.mjs (siempre presente, así que «Encargado de confianza» no cuenta) y
// las semillas 1–3. La 1.ª vuelta no cambia: 48,4 / 48,6 / 50,5 días. N = días de espera en el lujo tras cumplir sus
// misiones; «realista» = gasta las estrellas que gana (por orden: propinas, proveedores, nombre conocido, recetario…).
//   N (días)   estrellas   vuelta 2 (realista)   vuelta 3 (realista)
//   0          9           80–88 %               78–79 %
//   4          11          78–85 %               77–84 %
//   8          12          82–88 %               79–83 %
//   16         14          84–89 %               81–82 %
// Con el árbol entero (54 estrellas, unas 6 vueltas sin esperar): 54–60 % la 2.ª, 59–60 % la 3.ª y 61–66 % la 4.ª.
// El doble de espera da ≈ ×1,3 estrellas (la raíz ×1,4; la base y el extra de fama no crecen).
export const DIFICULTAD_POR_VUELTA = 4;
export const DIFICULTAD_MAX = 12;

// --- Árbol de mejoras permanentes ---------------------------------------------------------------------------
// costes[n]: estrellas para pasar del nivel n al n + 1. valores[n]: lo que da con el nivel n (valores[0] es lo de
// sin mejora; ahorros en céntimos de un bar de barrio, fama_inicial en centésimas de estrella y el resto en tantos
// por cien). El texto de cada valor lo pone la interfaz (js/ui/paneles.js).
function mejora(id, icono, nombre, descripcion, costes, valores) {
  return { id, icono, nombre, descripcion, costes, valores, max: costes.length };
}

const LISTA = [
  mejora('ahorros', '🐷', 'Ahorros', 'Abres cada local nuevo (al prestigiar y al traspasar) con más dinero, escalado con su categoría.',
    [1, 1, 2, 3], [0, 5000, 15000, 40000, 100000]),
  mejora('fama_inicial', '📣', 'Buena fama', 'Cada local nuevo abre con más fama (y la mantiene si lo haces bien).',
    [1, 2, 3], [0, 10, 20, 30]),
  mejora('propinas', '🪙', 'Propinas', 'Tus clientes dejan algo más de propina.',
    [1, 1, 2, 2, 3], [0, 4, 8, 12, 16, 20]),
  mejora('sin_conexion', '🌙', 'Encargado de confianza', 'Mientras no estás, te quedas con más parte de lo que gana el local.',
    [1, 1, 2, 3], [0, 2, 4, 7, 10]),
  mejora('proveedores', '🤝', 'Proveedores de confianza', 'Mejoras, muebles, recetas y sueldos más baratos en todos tus locales.',
    [1, 2, 3, 4], [0, 4, 8, 12, 16]),
  mejora('diarias', '📅', 'Clientela fiel', 'Más premio por las misiones diarias.',
    [1, 1, 2], [0, 20, 40, 60]),
  mejora('recetario', '📖', 'Recetario de la familia', 'Investigar recetas cuesta menos y, desde el nivel 1, abres cada local sabiendo el guiso de lentejas.',
    [1, 2, 2], [0, 20, 35, 50]),
  mejora('nombre_conocido', '🏷️', 'Nombre conocido', 'Tu nombre suena en el barrio: la fachada atrae a más paseantes.',
    [1, 2, 3], [0, 4, 8, 12]),
];

export const MEJORAS_PRESTIGIO = Object.fromEntries(LISTA.map((m) => [m.id, m]));
export const IDS_MEJORAS_PRESTIGIO = LISTA.map((m) => m.id);

// Las que en un comercio se llaman de otra manera (hacen lo mismo, con la misma cifra; el resto vale tal cual).
const TEXTOS_COMERCIO = {
  propinas: { icono: '🪙', nombre: 'Clientes generosos', descripcion: 'Tus clientes se dejan algo más en cada compra.' },
  proveedores: { icono: '🤝', nombre: 'Proveedores de confianza', descripcion: 'Mejoras, muebles, fichajes de proveedores y sueldos más baratos en todos tus locales.' },
  recetario: {
    icono: '📇', nombre: 'Agenda de contactos',
    descripcion: 'Fichar proveedores cuesta menos y, desde el nivel 1, abres cada tienda con el proveedor de pasta y arroz.',
  },
};

/** Icono, nombre y descripción de la mejora permanente `id` en una línea de negocio (sin línea, la del restaurante). */
export function textosMejoraPrestigio(id, linea = LINEA_RESTAURANTE) {
  const { icono, nombre, descripcion } = (linea === LINEA_COMERCIO ? TEXTOS_COMERCIO[id] : null) ?? MEJORAS_PRESTIGIO[id];
  return { icono, nombre, descripcion };
}

/** El prestigio con el que empieza cualquier persona. Devuelve un objeto nuevo cada vez. */
export function prestigioInicial() {
  return { estrellas: 0, total: 0, vueltas: 0, mejoras: {} };
}

/** Prestigio de un local (sin el campo, el inicial; no muta el local). */
export function prestigioDe(local) {
  return local?.prestigio ?? prestigioInicial();
}

/** Línea de negocio de un local (sin el campo, la del restaurante). */
export function lineaDe(local) {
  return local?.linea ?? LINEA_RESTAURANTE;
}

/** Nivel comprado de la mejora permanente `id` (0 si no hay, si no existe o si el valor no es válido). */
export function nivelPrestigio(local, id) {
  const m = MEJORAS_PRESTIGIO[id];
  const n = local?.prestigio?.mejoras?.[id];
  if (!m || !Number.isInteger(n) || n < 0) return 0;
  return Math.min(n, m.max);
}

/** Lo que da ahora la mejora permanente `id` (su valor del nivel comprado; 0 sin ella). */
export function valorPrestigio(local, id) {
  return MEJORAS_PRESTIGIO[id].valores[nivelPrestigio(local, id)];
}

/** Vueltas hechas (prestigios) de un local (0 sin prestigio). */
export function vueltasDe(local) {
  const v = local?.prestigio?.vueltas;
  return Number.isInteger(v) && v > 0 ? v : 0;
}

/**
 * Factor de costes por el prestigio, en tantos por cien (100 sin prestigio): la dificultad de las vueltas
 * (+DIFICULTAD_POR_VUELTA % por vuelta, hasta DIFICULTAD_MAX) menos la rebaja de los proveedores.
 */
export function factorCostesPrestigio(local) {
  if (!local?.prestigio) return 100;
  const dificultad = Math.min(DIFICULTAD_MAX, DIFICULTAD_POR_VUELTA * vueltasDe(local));
  return 100 + dificultad - valorPrestigio(local, 'proveedores');
}
