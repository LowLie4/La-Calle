// Clientes especiales: personajes con nombre que se dejan caer de vez en cuando por la calle (docs/clientes-especiales.md).
// Aquí solo hay datos; quién viene cada día, a qué local va y qué deja, en js/sim/especiales.js. Lo que dicen y su historia,
// en js/textos.js (T.especiales). Los ids no se renombran nunca: se guardan en la partida (local.especiales) y en las reseñas.
//
// Cada personaje:
//   linea     línea de negocio en la que entra (el restaurante o el comercio)
//   peso      lo probable que es entre los de su línea. Con `evento`, además, viene seguro el día de ese evento de calle
//   horas     [desde, hasta] del día de juego en que llega (la visita dura DURA_VISITA intervalos)
//   grupo     cuántos son (solo se nota al dibujarlos: la visita cuenta como una)
//   perfil    un perfil de cliente como los de datos/perfiles.js: con él elige local y se mira lo que pediría
//   prueba    las tres cosas en que se fija. Las tres → 5 estrellas; dos → 4; una → 2; ninguna → 1
//     { tipo: 'plato', categorias, cantidad }  tantos platos de esas categorías a la venta a esa hora
//     { tipo: 'seccion', secciones }           (comercio) una de esas secciones abierta y con género en las baldas
//     { tipo: 'espera', max }                  cola del local (local.espera: intervalos que se tarda en atender la cola)
//     { tipo: 'rapidez', max }                 minutos de preparación de lo que pediría
//     { tipo: 'precio', max }                  precio medio de lo que hay a la venta, en tantos por uno del de referencia
//     { tipo: 'calidad', min } { tipo: 'ambiente', min }  como los factores de clientes.js: cuentan la exigencia de la categoría
//     { tipo: 'fama', min } { tipo: 'mesa', plazas } { tipo: 'terraza' } { tipo: 'limpieza', min } (holgura del fregado)
//     { tipo: 'tranquilo', min } (agobio del plano) { tipo: 'objeto', objetos } (alguno de ellos colocado)
//   propina   tantos por mil de lo que el local ingresó ayer (como poco, PROPINA_MINIMA); con 4 estrellas, la mitad
//   fama      puntos que suma a la fama del local lo que cuenta de él, durante DURA_COMENTARIO, si se va contento (con 4
//             estrellas, la mitad); famaMal, los que resta si no
//   promo     si se va contento, el local atrae algo más de gente un rato (ATRACCION_PROMO, DURA_PROMO)
//   habitual  cuando se hace fiel a un local, vuelve a él cada DIAS_HABITUAL días, además de cuando le toque
import { PERFILES } from './perfiles.js';
import { PERFILES_COMERCIO } from './comercio/perfiles.js';
import { LINEA_RESTAURANTE, LINEA_COMERCIO } from './prestigio.js';

export const DURA_VISITA = 12; // intervalos entre que llega y se va (una hora de juego, 75 segundos reales)
export const MAX_VISITAS_DIA = 3; // por línea de negocio (de una a tres, según los locales que haya)
export const LOCALES_POR_VISITA = 3; // con cada tres locales de su línea en la calle viene uno más al día
export const RACHA_FIEL = 3; // visitas buenas seguidas para hacerse cliente fiel
export const RACHA_FIEL_HABITUAL = 2; // a los de costumbres les bastan dos
export const DIAS_HABITUAL = 2; // cada cuántos días de juego vuelve un habitual a su local
// Al elegir local cuentan lo mismo que cualquier cliente (puntuacion, clientes.js) y además:
export const PESO_PERSONA = 2; // prefieren un local con alguien detrás del mostrador a uno automático
export const PESO_NUEVO = 1.5; // y tienen curiosidad por el que no conocen
export const PESO_FIEL = 2; // pero al que les ha tratado bien siempre vuelven con más ganas
export const PROPINA_MINIMA = 300; // céntimos de un bar de barrio (se escala con la categoría)
export const ATRACCION_PROMO = 1.05;
export const DURA_PROMO = 96; // intervalos (diez minutos reales)
export const DURA_COMENTARIO = 288; // un día de juego: subir la fama de golpe no sirve, en dos horas vuelve a su sitio
export const ESTRELLAS_POR_ACIERTOS = [1, 2, 4, 5]; // aciertos de la prueba → estrellas
export const ESTRELLAS_BUENA = 4; // a partir de aquí se va contento

function personaje(id, linea, nombre, icono, peso, horas, perfil, prueba, { propina, fama = 0, ...extra }) {
  return { id, linea, nombre, icono, peso, horas, grupo: 1, perfil, prueba, propina, fama, famaMal: 0, promo: false, habitual: false, ...extra };
}

const plato = (cantidad, ...categorias) => ({ tipo: 'plato', categorias, cantidad });
const seccion = (...secciones) => ({ tipo: 'seccion', secciones });
const como = (base, cambios) => ({ ...base, ...cambios, pesos: { ...base.pesos, ...cambios.pesos }, gustos: { ...base.gustos, ...cambios.gustos } });

const R = LINEA_RESTAURANTE;
const C = LINEA_COMERCIO;
const { estudiante, oficinista, familia, turista, gourmet } = PERFILES;

const LISTA = [
  personaje('rosario', R, 'Doña Rosario', '🧐', 3, [13, 14.5], gourmet,
    [{ tipo: 'calidad', min: 1.05 }, { tipo: 'ambiente', min: 1.2 }, { tipo: 'espera', max: 0.5 }],
    { propina: 30, fama: 0.3, famaMal: 0.2, evento: 'critico' }),
  personaje('anselmo', R, 'Don Anselmo', '👴', 14, [8.5, 10], como(estudiante, { presupuesto: 700, pesos: { fama: 0, rapidez: 1 }, gustos: { desayuno: 5, principal: 4, alta: 0 } }),
    [plato(2, 'desayuno'), { tipo: 'precio', max: 1 }, { tipo: 'espera', max: 0.8 }],
    { propina: 6, habitual: true }),
  personaje('numerosa', R, 'Los Cabrera', '👨‍👩‍👧‍👦', 12, [13.5, 15], como(familia, { pesos: { precio: 4 }, gustos: { arroz: 5, principal: 5 } }),
    [{ tipo: 'mesa', plazas: 4 }, plato(1, 'arroz', 'principal'), { tipo: 'precio', max: 1.05 }],
    { propina: 20, grupo: 4 }),
  personaje('luna', R, 'Luna Vega', '🤳', 10, [17, 18.5], como(turista, { pesos: { ambiente: 5, fama: 2 }, gustos: { postre: 5, ligero: 4 } }),
    [{ tipo: 'ambiente', min: 1.3 }, plato(1, 'postre'), { tipo: 'terraza' }],
    { propina: 8, promo: true }),
  personaje('toni', R, 'Toni «Rayo»', '🛵', 13, [14, 15.5], como(oficinista, { presupuesto: 900, gustos: { ligero: 5, tapa: 4 } }),
    [{ tipo: 'espera', max: 0.3 }, { tipo: 'rapidez', max: 8 }, plato(2, 'ligero')],
    { propina: 12 }),
  personaje('lindqvist', R, 'Los Lindqvist', '🗺️', 11, [20.5, 22], turista,
    [{ tipo: 'terraza' }, plato(2, 'tapa', 'arroz'), { tipo: 'ambiente', min: 0.9 }],
    { propina: 20, grupo: 3 }),
  personaje('enamorados', R, 'Inés y Marc', '💞', 10, [21, 22.5], como(gourmet, { presupuesto: 3500, pesos: { ambiente: 5, calidad: 3, fama: 2 }, gustos: { postre: 4 } }),
    [{ tipo: 'ambiente', min: 1.4 }, { tipo: 'tranquilo', min: 0.85 }, plato(1, 'postre')],
    { propina: 16, grupo: 2 }),
  personaje('nil', R, 'Nil', '🍭', 12, [17, 19], como(familia, { presupuesto: 900, gustos: { postre: 5, desayuno: 4, principal: 1, arroz: 0 } }),
    [plato(2, 'postre', 'desayuno'), { tipo: 'limpieza', min: 1.2 }, { tipo: 'precio', max: 1 }],
    { propina: 8 }),
  personaje('bruno', R, 'Bruno «el Bemol»', '🎺', 10, [21.5, 22.9], como(estudiante, { presupuesto: 1000, pesos: { ambiente: 3 }, gustos: { tapa: 5 } }),
    [plato(2, 'tapa'), { tipo: 'objeto', objetos: ['rincon_musica', 'tocadiscos', 'piano_cola'] }, { tipo: 'espera', max: 0.8 }],
    { propina: 6, fama: 0.1 }),
  personaje('alcaldesa', R, 'Pilar Montes', '🎖️', 5, [13, 14.5], como(gourmet, { presupuesto: 3000, pesos: { fama: 5 } }),
    [{ tipo: 'fama', min: 3.1 }, { tipo: 'limpieza', min: 1.25 }, { tipo: 'calidad', min: 1 }],
    { propina: 26, fama: 0.2 }),
  // Los de las tiendas.
  personaje('paco', C, 'Paco «Ofertas»', '🏷️', 10, [11, 13], como(PERFILES_COMERCIO.estudiante, { cesta: 5, tolerancia: 0.95 }),
    [{ tipo: 'precio', max: 0.96 }, seccion('basicos'), { tipo: 'espera', max: 0.4 }],
    { propina: 12 }),
  personaje('amparo', C, 'Amparo', '🎁', 10, [18, 20], como(PERFILES_COMERCIO.turista, { presupuesto: 4500, gustos: { bazar: 5, hogar: 4, bebidas: 3 } }),
    [seccion('bazar', 'hogar'), { tipo: 'ambiente', min: 0.7 }, { tipo: 'calidad', min: 0.9 }],
    { propina: 20 }),
  personaje('remedios', C, 'Remedios', '🛒', 14, [9, 10.5], como(PERFILES_COMERCIO.familia, { presupuesto: 2500, cesta: 4 }),
    [seccion('basicos'), { tipo: 'espera', max: 0.4 }, { tipo: 'precio', max: 1 }],
    { propina: 6, habitual: true }),
  personaje('iker', C, 'Iker', '👨‍🍳', 8, [10, 12], como(PERFILES_COMERCIO.gourmet, { cesta: 6, gustos: { frescos: 5 } }),
    [seccion('frescos'), { tipo: 'calidad', min: 1.1 }, seccion('bebidas')],
    { propina: 24, fama: 0.15 }),
];

export const ESPECIALES = Object.fromEntries(LISTA.map((p) => [p.id, p]));
export const IDS_ESPECIALES = LISTA.map((p) => p.id);
/** Los de una línea de negocio, en su orden (ninguno si la línea no tiene). */
export const especialesDe = (linea) => POR_LINEA[linea] ?? [];
const POR_LINEA = Object.fromEntries([R, C].map((linea) => [linea, LISTA.filter((p) => p.linea === linea)]));
