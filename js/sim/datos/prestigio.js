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
//   local.prestigio = { estrellas, total, vueltas, mejoras: { id: nivel }, reinicio? }
//     estrellas: las que tienes para gastar en el árbol de habilidades (docs/arbol-prestigio.md);
//     total:     todas las ganadas en la partida (no baja al gastar; desbloquea decoraciones);
//     vueltas:   cuántas veces has abierto un negocio nuevo (desbloquea opciones del aspecto y sube la dificultad);
//     mejoras:   nivel comprado de cada nodo del árbol (falta = 0). Un id que este código no conozca se ignora y se conserva;
//     reinicio:  { vuelta?, comodin? } si se han repartido de nuevo las estrellas: la vuelta en la que se hizo al terminarla y
//                si se ha gastado el comodín (js/sim/prestigio.js, reiniciarArbol). Sin el campo, ninguna de las dos cosas.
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

// --- Árbol de habilidades --------------------------------------------------------------------------------------
// Diseño, porqués y medidas: docs/arbol-prestigio.md. Son 30 nodos en 5 ramas: las 8 mejoras de siempre (sin requisitos y con
// los mismos ids, costes y valores) y 22 nodos nuevos.
//
// costes[n]: estrellas para pasar del nivel n al n + 1. valores[n]: lo que da con el nivel n (valores[0] es lo de sin
// mejora; ahorros en céntimos de un bar de barrio, fama_inicial y trato en centésimas de estrella, turno_largo en horas,
// buen_vecino en puntos y el resto en tantos por cien). El texto de cada valor lo pone la interfaz (js/ui/arbol.js).
//   rama, columna (1–4) y fila (dentro de la rama): dónde se dibuja.
//   exige: [id, nivel]  nodo que hay que tener antes. enRama: estrellas gastadas en su rama (solo los finales).
//   canales: qué suma en el motor (bonoPrestigio). Las 8 de siempre no llevan: el motor las lee por su id.
//   sabotajes: solo sirve en calles con sabotajes. cosmetico: no cambia ninguna cifra.
//   listo: false → aún no se puede comprar («Muy pronto»).
//   comercio: icono, nombre o descripción que cambian en una tienda.
//   valoresComercio: los valores en una tienda, si son otros. Allí se vende mucho con poco margen, así que cada punto se nota más:
//   con las cifras del restaurante, una vuelta con el árbol entero se quedaba en el 34 % de la primera (docs/arbol-prestigio.md, 5.9).

/** Ramas del árbol, en el orden en que se dibujan. Los ids no se renombran. */
export const RAMAS = [
  { id: 'servicio', icono: '🛎️', nombre: 'Servicio' },
  { id: 'negocio', icono: '💰', nombre: 'Negocio' },
  { id: 'clientela', icono: '👥', nombre: 'Clientela' },
  { id: 'aspecto', icono: '🎨', nombre: 'Aspecto' },
  { id: 'resistencia', icono: '🛡️', nombre: 'Resistencia' },
];
export const IDS_RAMAS = RAMAS.map((r) => r.id);

function nodo(rama, columna, fila, id, icono, nombre, descripcion, costes, valores, extra = {}) {
  return { id, icono, nombre, descripcion, costes, valores, max: costes.length, rama, columna, fila, canales: [], ...extra };
}

const LISTA = [
  // --- Las 8 de siempre, en el orden de siempre. Ni requisitos ni cambios.
  nodo('negocio', 1, 3, 'ahorros', '🐷', 'Ahorros', 'Abres cada local nuevo (al prestigiar y al traspasar) con más dinero, escalado con su categoría.',
    [1, 1, 2, 3], [0, 5000, 15000, 40000, 100000]),
  nodo('clientela', 1, 1, 'fama_inicial', '📣', 'Buena fama', 'Cada local nuevo abre con más fama (y la mantiene si lo haces bien).',
    [1, 2, 3], [0, 10, 20, 30]),
  nodo('negocio', 1, 1, 'propinas', '🪙', 'Propinas', 'Tus clientes dejan algo más de propina.',
    [1, 1, 2, 2, 3], [0, 4, 8, 12, 16, 20], { comercio: { nombre: 'Clientes generosos', descripcion: 'Tus clientes se dejan algo más en cada compra.' } }),
  nodo('resistencia', 1, 1, 'sin_conexion', '🌙', 'Encargado de confianza', 'Mientras no estás, te quedas con más parte de lo que gana el local.',
    [1, 1, 2, 3], [0, 2, 4, 7, 10]),
  nodo('negocio', 1, 2, 'proveedores', '🤝', 'Proveedores de confianza', 'Mejoras, muebles, recetas y sueldos más baratos en todos tus locales.',
    [1, 2, 3, 4], [0, 4, 8, 12, 16], { comercio: { descripcion: 'Mejoras, muebles, fichajes de proveedores y sueldos más baratos en todos tus locales.' } }),
  nodo('clientela', 1, 3, 'diarias', '📅', 'Clientela fiel', 'Más premio por las misiones diarias.',
    [1, 1, 2], [0, 20, 40, 60]),
  nodo('negocio', 1, 4, 'recetario', '📖', 'Recetario de la familia', 'Investigar recetas cuesta menos y, desde el nivel 1, abres cada local sabiendo el guiso de lentejas.',
    [1, 2, 2], [0, 20, 35, 50], {
      comercio: {
        icono: '📇', nombre: 'Agenda de contactos',
        descripcion: 'Fichar proveedores cuesta menos y, desde el nivel 1, abres cada tienda con el proveedor de pasta y arroz.',
      },
    }),
  nodo('clientela', 1, 2, 'nombre_conocido', '🏷️', 'Nombre conocido', 'Tu nombre suena en el barrio: la fachada atrae a más paseantes.',
    [1, 2, 3], [0, 4, 8, 12]),

  // --- Servicio
  nodo('servicio', 1, 1, 'manos_rapidas', '🏃', 'Manos rápidas', 'Tus camareros van más ligeros: cada uno atiende a más gente.',
    [1, 1, 2], [0, 4, 8, 12], { canales: ['servicio'], valoresComercio: [0, 1, 3, 5], comercio: { descripcion: 'En las cajas se cobra más deprisa: cada una atiende a más gente.' } }),
  nodo('servicio', 2, 2, 'ruta_combinada', '🔁', 'Ruta combinada',
    'Llevan un plato, toman nota en la mesa de al lado y vuelven una sola vez. Cada camarero atiende a más gente, sobre todo si las mesas están lejos.',
    [1, 2, 2], [0, 15, 30, 50], {
      canales: ['ruta'], valoresComercio: [0, 6, 12, 20], exige: ['manos_rapidas', 1],
      comercio: { descripcion: 'Los reponedores llevan género de varias secciones en cada viaje: reponen más, sobre todo si la trastienda queda lejos.' },
    }),
  nodo('servicio', 1, 2, 'fuegos_vivos', '🔥', 'Fuegos vivos', 'La cocina prepara cada plato más deprisa.',
    [1, 1, 2], [0, 5, 10, 15], { canales: ['produccion'], valoresComercio: [0, 2, 4, 6], comercio: { icono: '📦', nombre: 'Baldas llenas', descripcion: 'Los reponedores colocan el género más deprisa.' } }),
  nodo('servicio', 3, 1, 'sala_agil', '🪑', 'Sala ágil', 'Las mesas se quedan libres antes: caben más clientes en las mismas sillas.',
    [1, 2, 2], [0, 3, 6, 10], {
      canales: ['aforo'], valoresComercio: [0, 1, 2, 4], exige: ['manos_rapidas', 2],
      comercio: { icono: '🧭', nombre: 'Pasillos ágiles', descripcion: 'La gente encuentra antes lo que busca: caben más clientes en los mismos pasillos.' },
    }),
  nodo('servicio', 1, 3, 'manitas', '🧤', 'Manitas', 'Más premio por cada minijuego de ayuda (los cobros al día siguen siendo los mismos).',
    [1, 1], [0, 25, 50], { canales: ['minijuegos'] }),
  nodo('servicio', 4, 1, 'equipo_de_oro', '🏅', 'Equipo de oro', 'Camareros, cocina y mesas rinden más. Y tus cocineros estrenan gorro dorado.',
    [3], [0, 5], {
      canales: ['servicio', 'produccion', 'aforo'], valoresComercio: [0, 2], exige: ['sala_agil', 2], enRama: 12,
      comercio: { descripcion: 'Cajas, reposición y pasillos rinden más. Y en tus restaurantes, los cocineros llevan gorro dorado.' },
    }),

  // --- Negocio
  nodo('negocio', 2, 1, 'buen_ojo', '🧾', 'Buen ojo para la caja', 'Ingresas algo más por cada cliente.',
    [1, 2, 3], [0, 2, 4, 6], { canales: ['ingresos'], valoresComercio: [0, 1, 2, 3], exige: ['propinas', 2] }),
  nodo('negocio', 2, 2, 'buen_genero', '🧺', 'Buen género', 'Los ingredientes de cada plato te salen más baratos.',
    [1, 1, 2], [0, 3, 6, 10], { canales: ['genero'], valoresComercio: [0, 1, 2, 3], exige: ['proveedores', 1], comercio: { descripcion: 'La mercancía que vendes te sale más barata.' } }),
  nodo('negocio', 2, 3, 'equipo_fiel', '🤲', 'Equipo fiel', 'Tu gente te sigue de un local a otro y cobra menos.',
    [1, 1, 2], [0, 6, 12, 20], { canales: ['sueldos'], valoresComercio: [0, 3, 6, 10], exige: ['ahorros', 2] }),
  nodo('negocio', 4, 1, 'casa_grande', '🏛️', 'Casa grande', 'Una casa con historia: ingresas más por cada cliente.',
    [4], [0, 4], { canales: ['ingresos'], valoresComercio: [0, 1], exige: ['buen_ojo', 2], enRama: 20 }),

  // --- Clientela
  nodo('clientela', 2, 1, 'buen_trato', '😊', 'Buen trato', 'Los clientes salen más contentos: mejor valoración, mejores reseñas y más fama.',
    [1, 2, 2], [0, 3, 6, 10], { canales: ['trato'], valoresComercio: [0, 2, 3, 5], exige: ['fama_inicial', 1] }),
  nodo('clientela', 2, 2, 'boca_a_boca', '🗣️', 'Boca a boca', 'Unos se lo cuentan a otros: la fachada atrae a más paseantes.',
    [1, 2], [0, 2, 4], { canales: ['atractivo'], valoresComercio: [0, 1, 2], exige: ['nombre_conocido', 2] }),
  nodo('clientela', 4, 1, 'leyenda', '👑', 'Leyenda del barrio', 'Vienen a verte a ti: más paseantes y mejor valoración.',
    [3], [0, 3], { canales: ['atractivo', 'trato'], valoresComercio: [0, 1], exige: ['buen_trato', 2], enRama: 14 }),

  // --- Aspecto
  nodo('aspecto', 1, 1, 'decorador', '🛋️', 'Decorador', 'La decoración, los cambios de aspecto y el logo cuestan menos (los exclusivos, no).',
    [1, 1, 1], [0, 10, 20, 30], { canales: ['decoracion'], valoresComercio: [0, 5, 10, 15] }),
  nodo('aspecto', 2, 1, 'buen_gusto', '🖼️', 'Buen gusto', 'Lo que decora tu local da más ambiente.',
    [1, 1, 1], [0, 5, 10, 15], { canales: ['ambiente'], valoresComercio: [0, 2, 4, 6], exige: ['decorador', 1] }),
  nodo('aspecto', 1, 2, 'coleccion', '🗝️', 'Colección', 'Abre dos opciones de aspecto por nivel, para siempre: uniformes de gala, el interior de palacio y la fachada de bulevar. Solo cambian cómo se ve.',
    [1, 1, 1], [0, 2, 4, 6], { cosmetico: true, listo: false }),
  nodo('aspecto', 2, 2, 'pieza_unica', '💎', 'Pieza única', 'Los cinco objetos exclusivos del prestigio cuestan menos.',
    [1, 1], [0, 20, 40], { canales: ['exclusivos'], valoresComercio: [0, 10, 20], exige: ['coleccion', 1] }),
  nodo('aspecto', 4, 1, 'placa_oro', '🏆', 'Placa de oro', 'Una placa dorada en tu fachada con los negocios que has abierto. La ve toda la calle.',
    [2], [0, 1], { cosmetico: true, listo: false, exige: ['buen_gusto', 2], enRama: 7 }),

  // --- Resistencia
  nodo('resistencia', 2, 1, 'turno_largo', '🕰️', 'Turno largo', 'El local sigue abierto más horas cuando no estás (24 como mucho).',
    [1, 1], [0, 2, 4], { canales: ['horas'], exige: ['sin_conexion', 1] }),
  nodo('resistencia', 1, 2, 'persiana', '🧽', 'Persiana lavable', 'Las bromas que te gasten duran menos.',
    [1, 1], [0, 15, 30], { canales: ['sabotaje'], sabotajes: true }),
  nodo('resistencia', 2, 2, 'vigilancia', '📹', 'Ojo avizor', 'Las defensas de tu local cuestan menos.',
    [1, 1], [0, 20, 40], { canales: ['defensas'], exige: ['persiana', 1], sabotajes: true }),
  nodo('resistencia', 2, 3, 'buen_vecino', '😇', 'Buen vecino', 'Si una cámara te graba gastando una broma, ganas menos mala fama.',
    [1], [0, 8], { canales: ['mala_fama'], exige: ['persiana', 1], sabotajes: true }),
];

/** Todos los nodos del árbol por su id. */
export const MEJORAS_PRESTIGIO = Object.fromEntries(LISTA.map((m) => [m.id, m]));
/** Ids de todos los nodos del árbol. */
export const IDS_ARBOL = LISTA.map((m) => m.id);
/** Las 8 mejoras de antes del árbol, en su orden. No crece: herramientas/huella-motor.mjs elige al azar de esta lista. */
export const IDS_MEJORAS_PRESTIGIO = IDS_ARBOL.slice(0, 8);
/** Reglas del árbol que entiende este código: el servidor lo manda en sus respuestas (`arbol`) y así la web sabe si las conoce. */
export const REGLAS_ARBOL = 1;

const NODOS_POR_CANAL = {};
for (const m of LISTA) for (const canal of m.canales) (NODOS_POR_CANAL[canal] ??= []).push(m.id);
/** Canales del motor que mueve algún nodo. */
export const CANALES = Object.keys(NODOS_POR_CANAL);

/** Lo que cuesta un nodo entero o, con `niveles`, sus primeros niveles (estrellas). */
export function costeNodo(id, niveles = Infinity) {
  let total = 0;
  MEJORAS_PRESTIGIO[id].costes.forEach((c, k) => { if (k < niveles) total += c; });
  return total;
}
/** Estrellas que cuesta el árbol entero. */
export const COSTE_ARBOL = IDS_ARBOL.reduce((t, id) => t + costeNodo(id), 0);

/** Lo que da cada nivel de un nodo en una línea de negocio (índice: el nivel). */
export function valoresNodo(id, linea = LINEA_RESTAURANTE) {
  const m = MEJORAS_PRESTIGIO[id];
  return (linea === LINEA_COMERCIO && m.valoresComercio) || m.valores;
}

/** Icono, nombre y descripción de un nodo en una línea de negocio (sin línea, la del restaurante). */
export function textosMejoraPrestigio(id, linea = LINEA_RESTAURANTE) {
  const { icono, nombre, descripcion, comercio } = MEJORAS_PRESTIGIO[id];
  return { icono, nombre, descripcion, ...(linea === LINEA_COMERCIO ? comercio : null) };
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
  const m = Object.hasOwn(MEJORAS_PRESTIGIO, id) ? MEJORAS_PRESTIGIO[id] : null;
  const n = local?.prestigio?.mejoras?.[id];
  if (!m || !Number.isInteger(n) || n < 0) return 0;
  return Math.min(n, m.max);
}

/** Lo que da ahora en este local la mejora permanente `id` (el valor del nivel comprado en su línea; 0 sin ella). */
export function valorPrestigio(local, id) {
  return valoresNodo(id, lineaDe(local))[nivelPrestigio(local, id)];
}

/**
 * Cuánto suma un canal del motor en este local: la suma de los nodos que lo mueven (tantos por cien; `trato`, centésimas de
 * estrella; `horas`, horas; `mala_fama`, puntos). El motor nunca pregunta por un nodo: pregunta por un canal, y cada línea de
 * negocio lo aplica a lo suyo. Quien lo lee no hace ninguna cuenta si da 0, así que sin nodos nada cambia ni en el último decimal.
 */
export function bonoPrestigio(local, canal) {
  if (!local?.prestigio) return 0; // los vecinos automáticos salen aquí
  let suma = 0;
  for (const id of NODOS_POR_CANAL[canal] ?? []) suma += valorPrestigio(local, id);
  return suma;
}

/** Estrellas gastadas en el árbol o, con `rama`, en una de sus ramas (cuentan también las 8 de siempre). */
export function estrellasGastadas(local, rama = null) {
  let total = 0;
  for (const id of IDS_ARBOL) if (rama === null || MEJORAS_PRESTIGIO[id].rama === rama) total += costeNodo(id, nivelPrestigio(local, id));
  return total;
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
