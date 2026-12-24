// Aspecto del local: catálogo CERRADO de opciones cosméticas (paredes, suelo, toldo, rótulo, logo y uniformes).
// Es puramente decorativo: no cambia la economía, la capacidad ni el ambiente. Los ids de cada opción no se
// renombran nunca (viajan en el estado guardado y en las acciones `personalizar`). No hay texto libre: todo sale de aquí.
//
// Cada opción tiene `id`, `nombre` y `coste` en céntimos de un bar de barrio (se escala con la categoría del local,
// ver costeAspecto en acciones.js). La opción básica de cada elemento es siempre 'base': gratis y es el aspecto de
// siempre (el que da el estilo del local). Los demás campos (colores, materiales…) solo los lee la vista (js/ui).
//
// Estado: local.apariencia = { paredes, suelo, toldo, rotulo, logo: { icono, color }, uniformeSala, uniformeCocina }.
//
// requiereVueltas (solo las exclusivas, al final de cada lista): veces que hay que haber abierto un negocio nuevo
// (prestigio, local.prestigio.vueltas en datos/prestigio.js) para poder elegirla. Los vecinos automáticos no las lucen.
// requiereNodo: [id, nivel] (también al final): hay que tener ese nodo del árbol de prestigio para poder elegirla. Son las de «Colección»:
// nivel 1, de gala (uniformes); nivel 2, de palacio (suelo y paredes); nivel 3, de bulevar (toldo y rótulo). Se pagan en monedas como todas.

function op(id, nombre, coste, extra = {}) {
  return { id, nombre, coste, ...extra };
}

// enlucido y zocalo: colores de la pared de la sala (el dibujo del zócalo lo sigue dando el estilo del local).
const PAREDES = [
  op('base', 'Las del estilo', 0),
  op('crema', 'Crema', 1200, { enlucido: '#f0e3c4', zocalo: '#a8865a' }),
  op('blanco', 'Blanco roto', 1200, { enlucido: '#f6f4ef', zocalo: '#6f7680' }),
  op('salvia', 'Verde salvia', 1500, { enlucido: '#c9d7b4', zocalo: '#5f7a4d' }),
  op('azul', 'Azul pastel', 1500, { enlucido: '#c4d6e6', zocalo: '#34567a' }),
  op('terracota', 'Terracota', 1800, { enlucido: '#d99b78', zocalo: '#7a3b26' }),
  op('rosa', 'Rosa empolvado', 1800, { enlucido: '#efc9cf', zocalo: '#8a4a5a' }),
  op('pizarra', 'Gris pizarra', 2000, { enlucido: '#8d949c', zocalo: '#3a3f46' }),
  op('terciopelo', 'Terciopelo', 5000, { enlucido: '#74223a', zocalo: '#c9a24b', requiereNodo: ['coleccion', 2] }),
];

// material: uno de los suelos del juego (taberna, moderno, rustico o japones); tinte: color que se le multiplica.
const SUELOS = [
  op('base', 'El del estilo', 0),
  op('roble', 'Roble oscuro', 2500, { material: 'taberna', tinte: '#8a6a55' }),
  op('gris', 'Baldosa gris', 3000, { material: 'moderno', tinte: '#ffffff' }),
  op('azul', 'Baldosa azul', 3500, { material: 'moderno', tinte: '#9fc0e8' }),
  op('menta', 'Baldosa menta', 3500, { material: 'moderno', tinte: '#a8d8b8' }),
  op('barro', 'Barro cocido', 3000, { material: 'rustico', tinte: '#ffffff' }),
  op('marmol', 'Mármol crema', 6000, { material: 'moderno', tinte: '#f0dcb4', requiereNodo: ['coleccion', 2] }),
];

// colores: [color de las rayas, color de las rayas claras].
const TOLDOS = [
  op('base', 'El de siempre', 0),
  op('rojo', 'Rojo', 800, { colores: ['#c0583a', '#f3ead8'] }),
  op('verde', 'Verde', 800, { colores: ['#3f6e4e', '#f3ead8'] }),
  op('mostaza', 'Mostaza', 800, { colores: ['#d9a23a', '#f3ead8'] }),
  op('azul', 'Azul', 800, { colores: ['#2f5d8a', '#f3ead8'] }),
  op('granate', 'Granate', 1000, { colores: ['#8a2f5a', '#f6e6ee'] }),
  op('negro', 'Negro y oro', 1200, { colores: ['#1f1f1f', '#d9b25a'] }),
  op('turquesa', 'Turquesa', 1000, { colores: ['#2f9aa0', '#f3ead8'] }),
  op('oro', 'Oro y marfil', 3000, { colores: ['#c9a03a', '#fbf3dc'], requiereVueltas: 2 }),
  op('raso', 'Raso violeta', 3000, { colores: ['#5b2a86', '#eadcf6'], requiereNodo: ['coleccion', 3] }),
];

// fondo, texto y marco: colores del cartel; vetas: dibuja las vetas del tablón; brillo: cuánto luce de noche (0 a 1).
const ROTULOS = [
  op('base', 'Tablón', 0),
  op('pizarra', 'Pizarra', 2500, { fondo: '#26302b', texto: '#f4f1e6', marco: '#8a6a44', vetas: false, brillo: 0.2 }),
  op('dorado', 'Letras doradas', 4000, { fondo: '#2b1d16', texto: '#f0cf7a', marco: '#d9b25a', vetas: false, brillo: 0.45 }),
  op('neon', 'Neón', 5000, { fondo: '#14121f', texto: '#ff6ec7', marco: '#46e6ff', vetas: false, brillo: 0.95, neon: true }),
  op('marco_oro', 'Marco dorado', 6000, { fondo: '#1f1712', texto: '#f6dc8a', marco: '#ffd24a', vetas: false, brillo: 0.6, requiereVueltas: 1 }),
  op('cristal', 'Cristal', 7000, { fondo: '#d8eef6', texto: '#17415c', marco: '#8fc7dc', vetas: false, brillo: 0.75, requiereNodo: ['coleccion', 3] }),
];

// El icono del logo es un emoji de este conjunto cerrado; 'ninguno' (el de siempre) no pone logo.
const ICONOS = [
  op('ninguno', 'Sin logo', 0, { emoji: '' }),
  op('cubiertos', 'Cubiertos', 1000, { emoji: '🍴' }),
  op('chef', 'Cocinero', 1000, { emoji: '👨‍🍳' }),
  op('pizza', 'Pizza', 1000, { emoji: '🍕' }),
  op('hamburguesa', 'Hamburguesa', 1000, { emoji: '🍔' }),
  op('taco', 'Taco', 1000, { emoji: '🌮' }),
  op('sushi', 'Sushi', 1000, { emoji: '🍣' }),
  op('paella', 'Paella', 1000, { emoji: '🥘' }),
  op('pescado', 'Pescado', 1000, { emoji: '🐟' }),
  op('cafe', 'Café', 1000, { emoji: '☕' }),
  op('cerveza', 'Cerveza', 1000, { emoji: '🍺' }),
  op('vino', 'Vino', 1000, { emoji: '🍷' }),
  op('helado', 'Helado', 1000, { emoji: '🍦' }),
  op('tarta', 'Tarta', 1000, { emoji: '🍰' }),
  op('fuego', 'Fuego', 1000, { emoji: '🔥' }),
  op('estrella', 'Estrella', 1000, { emoji: '⭐' }),
  op('corazon', 'Corazón', 1000, { emoji: '❤️' }),
  op('luna', 'Luna', 1000, { emoji: '🌙' }),
  op('sol', 'Sol', 1000, { emoji: '☀️' }),
  op('hoja', 'Hoja', 1000, { emoji: '🍃' }),
  op('corona', 'Corona', 1000, { emoji: '👑' }),
];

// Color de fondo del logo (se cobra aparte del icono, y solo si hay icono).
const COLORES_LOGO = [
  op('base', 'Crema', 0, { color: '#f3ead8' }),
  op('rojo', 'Rojo', 400, { color: '#c0583a' }),
  op('verde', 'Verde', 400, { color: '#3f6e4e' }),
  op('azul', 'Azul', 400, { color: '#2f5d8a' }),
  op('mostaza', 'Mostaza', 400, { color: '#d9a23a' }),
  op('granate', 'Granate', 400, { color: '#8a2f5a' }),
  op('negro', 'Negro', 400, { color: '#26262a' }),
  op('turquesa', 'Turquesa', 400, { color: '#2f9aa0' }),
];

// color: el de la prenda (en sala, el delantal o la túnica; en cocina, el gorro y el delantal).
const UNIFORMES_SALA = [
  op('base', 'El de siempre', 0),
  op('rojo', 'Rojo', 600, { color: '#c0392b' }),
  op('azul', 'Azul marino', 600, { color: '#24467a' }),
  op('verde', 'Verde', 600, { color: '#2f6e4a' }),
  op('mostaza', 'Mostaza', 600, { color: '#d9a23a' }),
  op('granate', 'Granate', 600, { color: '#7a2848' }),
  op('negro', 'Negro', 600, { color: '#26262a' }),
  op('turquesa', 'Turquesa', 600, { color: '#2f9aa0' }),
  op('gala', 'De gala', 2000, { color: '#5b2a86', requiereNodo: ['coleccion', 1] }),
];
const UNIFORMES_COCINA = [
  op('base', 'Blanco', 0),
  op('rojo', 'Rojo', 600, { color: '#c0392b' }),
  op('azul', 'Azul', 600, { color: '#2f5d8a' }),
  op('verde', 'Verde', 600, { color: '#3f7a4e' }),
  op('negro', 'Negro', 600, { color: '#26262a' }),
  op('gris', 'Gris', 600, { color: '#8d949c' }),
  op('gala', 'De gala', 2000, { color: '#5b2a86', requiereNodo: ['coleccion', 1] }),
];

/** Lo que cuesta cambiar el icono del logo (a un icono de verdad) y su color (a uno distinto del básico), en un bar. */
export const COSTE_ICONO_LOGO = 1000;
export const COSTE_COLOR_LOGO = 400;

/** Campos de una sola opción (el logo tiene dos partes y va aparte). El orden es el de la interfaz. */
export const CAMPOS_APARIENCIA = ['paredes', 'suelo', 'toldo', 'rotulo', 'uniformeSala', 'uniformeCocina'];

export const CATALOGO_APARIENCIA = {
  paredes: PAREDES,
  suelo: SUELOS,
  toldo: TOLDOS,
  rotulo: ROTULOS,
  uniformeSala: UNIFORMES_SALA,
  uniformeCocina: UNIFORMES_COCINA,
};

const mapa = (lista) => Object.fromEntries(lista.map((o) => [o.id, o]));
/** campo → { id → opción }. */
export const OPCIONES_APARIENCIA = Object.fromEntries(Object.entries(CATALOGO_APARIENCIA).map(([c, l]) => [c, mapa(l)]));
export const ICONOS_LOGO = ICONOS;
export const COLORES_DE_LOGO = COLORES_LOGO;
export const MAPA_ICONOS_LOGO = mapa(ICONOS);
export const MAPA_COLORES_LOGO = mapa(COLORES_LOGO);

/** Opción de un campo por su id (undefined si el campo o el id no existen). */
export function opcionDe(campo, id) {
  const m = Object.hasOwn(OPCIONES_APARIENCIA, campo) ? OPCIONES_APARIENCIA[campo] : null;
  return m && typeof id === 'string' && Object.hasOwn(m, id) ? m[id] : undefined;
}

/** El aspecto con el que se abre cualquier local (el de siempre). Devuelve un objeto nuevo cada vez. */
export function aparienciaInicial() {
  return {
    paredes: 'base', suelo: 'base', toldo: 'base', rotulo: 'base',
    logo: { icono: 'ninguno', color: 'base' },
    uniformeSala: 'base', uniformeCocina: 'base',
  };
}
