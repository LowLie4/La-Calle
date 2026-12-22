// Catálogo de objetos que se colocan en el plano del local. Los ids no se renombran nunca.
// ancho × alto en casillas (con rot = 1 se intercambian). costeBase en céntimos; cada unidad que ya
// tienes multiplica el precio por crecimiento/100.
// efectos: plazas (asientos), ambiente, fogones (equivalentes), fregadero, camara.
// requierePrestigio (solo los exclusivos): estrellas de prestigio ganadas en total (local.prestigio.total,
// datos/prestigio.js) que hacen falta para comprarlo; los vecinos automáticos nunca los compran.
// estilos (solo la decoración nueva de la 0.22.0): estilos de decoración (taberna, moderno, rustico, japones; ver
// ESTILOS en datos/mejoras.js) a los que pertenece el objeto; [] = neutro. Si el estilo del local coincide, rinde
// BONO_ESTILO más de ambiente. Los objetos sin este campo (los de antes) no tienen bono y valen lo mismo que siempre.
// Los bots no compran la decoración nueva (bots.js): su secuencia de compras no cambia.
//
// OBJETOS es para buscar por id y lleva también los muebles del comercio (datos/comercio/objetos.js); IDS_OBJETOS es la
// lista del restaurante, en su orden.
import { OBJETOS_COMERCIO } from './comercio/objetos.js';

function objeto(id, zona, nombre, descripcion, ancho, alto, costeBase, crecimiento, efectos, icono, extra = {}) {
  return { id, zona, nombre, descripcion, ancho, alto, costeBase, crecimiento, efectos, icono, ...extra };
}

const LISTA = [
  // Sala
  objeto('mesa_2', 'sala', 'Mesa para dos', 'Mesa pequeña con dos sillas.', 1, 1, 1500, 130, { plazas: 2 }, '🪑'),
  objeto('mesa_4', 'sala', 'Mesa para cuatro', 'Mesa rectangular con cuatro sillas.', 2, 1, 4000, 135, { plazas: 4 }, '🍽️'),
  objeto('mesa_6', 'sala', 'Mesa grande', 'Mesa larga para seis: ideal para familias.', 3, 1, 9000, 140, { plazas: 6 }, '👨‍👩‍👧'),
  objeto('barra', 'sala', 'Tramo de barra', 'Barra con tres taburetes. Da algo de ambiente.', 2, 1, 8000, 140, { plazas: 3, ambiente: 2 }, '🍺'),
  objeto('planta', 'sala', 'Planta', 'Una planta grande en maceta.', 1, 1, 1500, 125, { ambiente: 3 }, '🪴'),
  objeto('lampara', 'sala', 'Lámpara de pie', 'Luz cálida para las cenas.', 1, 1, 3500, 130, { ambiente: 5 }, '💡'),
  objeto('vitrina', 'sala', 'Vitrina de postres', 'Tartas a la vista: entran por los ojos.', 2, 1, 9000, 140, { ambiente: 8 }, '🍰'),
  objeto('rincon_musica', 'sala', 'Rincón de música', 'Un viejo piano y un tocadiscos.', 2, 2, 40000, 160, { ambiente: 15 }, '🎹'),
  // Cocina
  objeto('fogon', 'cocina', 'Fogón', 'Un fuego más: se cocinan más platos a la vez.', 1, 1, 3000, 150, { fogones: 1 }, '🔥'),
  objeto('fregadero', 'cocina', 'Fregadero', 'Más platos limpios. Cada friegaplatos necesita uno.', 1, 1, 2000, 150, { fregadero: 1 }, '🧽'),
  objeto('freidora', 'cocina', 'Freidora', 'Permite investigar fritos: churros, bravas y croquetas.', 1, 1, 8000, 200, { fogones: 0.5 }, '🍟'),
  objeto('horno', 'cocina', 'Horno', 'Permite investigar asados, gratinados y postres al horno.', 1, 1, 25000, 200, { fogones: 0.5 }, '♨️'),
  objeto('camara', 'cocina', 'Cámara frigorífica', 'Producto más fresco: +6 % de calidad (hasta 5). Permite platos fríos y pescado.', 1, 2, 15000, 190, { camara: 1 }, '🧊'),
  objeto('paellera', 'cocina', 'Fogón de arroces', 'Un fuego grande para arroces.', 2, 1, 50000, 200, { fogones: 0.5 }, '🥘'),
  // Terraza
  objeto('mesa_terraza', 'terraza', 'Mesa de terraza', 'Mesa con sombrilla para cuatro. A los turistas les encanta.', 2, 1, 6000, 135, { plazas: 4, ambiente: 1 }, '⛱️'),
  objeto('maceta', 'terraza', 'Macetas con geranios', 'Alegran la acera.', 1, 1, 1200, 125, { ambiente: 2 }, '🌺'),
  // Exclusivos del prestigio: mucho ambiente, muy caros, y solo con estrellas de prestigio ganadas.
  objeto('estatua', 'sala', 'Estatua del fundador', 'Tu figura en bronce, para que nadie olvide quién empezó con un bar.', 1, 1, 120000, 200, { ambiente: 14 }, '🗿', { requierePrestigio: 3 }),
  objeto('trofeos', 'sala', 'Vitrina de trofeos', 'Los premios de todos tus negocios, bien a la vista.', 2, 1, 200000, 200, { ambiente: 20 }, '🏆', { requierePrestigio: 6 }),
  objeto('lampara_cristal', 'sala', 'Lámpara de cristal', 'Lágrimas de cristal que brillan en cada cena.', 1, 1, 250000, 210, { ambiente: 18 }, '💎', { requierePrestigio: 10 }),
  objeto('fuente', 'sala', 'Fuente de piedra', 'El murmullo del agua en mitad de la sala.', 2, 2, 500000, 220, { ambiente: 35 }, '⛲', { requierePrestigio: 15 }),
  objeto('piano_cola', 'sala', 'Piano de cola', 'Un piano de cola negro: música en directo para los mejores.', 2, 2, 900000, 250, { ambiente: 50 }, '🎼', { requierePrestigio: 25 }),
];

// --- Decoración con sentido (0.22.0) ---------------------------------------------------------------------
// Decoración nueva: sala y terraza, de baratos (1.500–5.000), medios (8.000–30.000) y caros (40.000–120.000).
const DECORACION = [
  // Baratos
  objeto('jarron_flores', 'sala', 'Jarrón con flores', 'Flores frescas de la floristería de la esquina.', 1, 1, 1500, 125, { ambiente: 2 }, '💐', { estilos: ['rustico', 'taberna'] }),
  objeto('cuadro', 'sala', 'Cuadro', 'Un paisaje en un caballete: da carácter a cualquier rincón.', 1, 1, 1800, 125, { ambiente: 2 }, '🖼️', { estilos: ['taberna', 'moderno'] }),
  objeto('farolillos', 'terraza', 'Farolillos de papel', 'Luz suave y de colores para la terraza.', 1, 1, 2200, 125, { ambiente: 3 }, '🏮', { estilos: ['japones'] }),
  objeto('reloj_pared', 'sala', 'Reloj de pared', 'Un reloj de péndulo: la hora de la cena, siempre a la vista.', 1, 1, 2500, 125, { ambiente: 3 }, '🕰️', { estilos: ['taberna', 'rustico'] }),
  objeto('jardinera', 'terraza', 'Jardinera', 'Un cajón de madera con hierbas aromáticas y flores.', 2, 1, 3200, 125, { ambiente: 4 }, '🌿', { estilos: ['rustico'] }),
  objeto('espejo_pared', 'sala', 'Espejo de pared', 'Hace la sala más amplia y luminosa.', 1, 1, 3800, 130, { ambiente: 4 }, '🪞', { estilos: ['moderno'] }),
  objeto('cortinas', 'sala', 'Cortinas', 'Telas pesadas que recogen la luz de la calle.', 2, 1, 4000, 130, { ambiente: 5 }, '🎭', { estilos: [] }),
  objeto('guirnalda', 'terraza', 'Guirnalda de luces', 'Bombillas pequeñas colgadas sobre las mesas.', 2, 1, 4500, 130, { ambiente: 6 }, '✨', { estilos: [] }),
  // Medios
  objeto('banco_cojines', 'sala', 'Banco con cojines', 'Un banco corrido con cojines de colores.', 2, 1, 8500, 135, { ambiente: 7 }, '🛋️', { estilos: ['rustico', 'taberna'] }),
  objeto('biombo', 'sala', 'Biombo', 'Paneles de papel de arroz que dan intimidad.', 2, 1, 9500, 135, { ambiente: 8 }, '🏯', { estilos: ['japones'] }),
  objeto('tocadiscos', 'sala', 'Tocadiscos', 'Vinilos de siempre sonando bajito.', 1, 1, 11000, 135, { ambiente: 8 }, '📻', { estilos: ['taberna', 'moderno'] }),
  objeto('lampara_colgante', 'sala', 'Lámpara colgante', 'Una pantalla grande sobre una columna: luz cálida desde arriba.', 1, 1, 12000, 135, { ambiente: 9 }, '🔆', { estilos: ['moderno'] }),
  objeto('mural', 'sala', 'Mural', 'Un gran mural pintado por un artista del barrio.', 2, 1, 14000, 140, { ambiente: 10 }, '🎨', { estilos: ['moderno'] }),
  objeto('estufa_terraza', 'terraza', 'Estufa de terraza', 'Calorcito para cenar fuera cuando refresca.', 1, 1, 16000, 140, { ambiente: 11 }, '🌡️', { estilos: [] }),
  objeto('estanteria_vinos', 'sala', 'Estantería de vinos', 'Botellas de reserva a la vista de todos.', 2, 1, 18000, 140, { ambiente: 12 }, '🍷', { estilos: ['taberna', 'rustico'] }),
  objeto('neon', 'sala', 'Barra de neón', 'Un rótulo luminoso que da ambiente de noche.', 2, 1, 22000, 145, { ambiente: 14 }, '💜', { estilos: ['moderno'] }),
  objeto('chimenea', 'sala', 'Chimenea', 'Fuego de leña: la sala entera se vuelve acogedora.', 2, 1, 28000, 145, { ambiente: 16 }, '🧱', { estilos: ['rustico', 'taberna'] }),
  objeto('acuario', 'sala', 'Acuario', 'Peces de colores que hipnotizan a los clientes.', 2, 1, 30000, 145, { ambiente: 17 }, '🐠', { estilos: ['japones', 'moderno'] }),
  // Caros
  objeto('bonsai', 'sala', 'Bonsái centenario', 'Un árbol diminuto con más años que el barrio.', 1, 1, 40000, 150, { ambiente: 15 }, '🌳', { estilos: ['japones'] }),
  objeto('fuente_pequena', 'terraza', 'Fuente pequeña', 'Un chorrito de agua que se oye desde la acera.', 1, 1, 45000, 150, { ambiente: 18 }, '🌊', { estilos: ['rustico', 'japones'] }),
  objeto('parasol_lujo', 'terraza', 'Parasol de lujo', 'Una gran sombrilla de tela con luces: la terraza más elegante.', 2, 1, 60000, 155, { ambiente: 22 }, '🌂', { estilos: [] }),
  objeto('jardin_zen', 'sala', 'Jardín zen', 'Grava rastrillada, piedras y calma en mitad de la sala.', 2, 1, 80000, 155, { ambiente: 24 }, '🪨', { estilos: ['japones'] }),
  objeto('pergola', 'terraza', 'Pérgola con vides', 'Una pérgola de madera cubierta de vid y farolillos.', 2, 1, 95000, 155, { ambiente: 24 }, '🍇', { estilos: ['rustico', 'taberna'] }),
  objeto('escultura', 'sala', 'Escultura moderna', 'Una pieza abstracta de acero: la comentan hasta los críticos.', 1, 1, 120000, 160, { ambiente: 22 }, '🗽', { estilos: ['moderno'] }),
];
LISTA.push(...DECORACION);

export const OBJETOS = { ...Object.fromEntries(LISTA.map((o) => [o.id, o])), ...OBJETOS_COMERCIO };
export const IDS_OBJETOS = LISTA.map((o) => o.id);
/** Objetos exclusivos del prestigio (los que tienen requierePrestigio), de menos a más estrellas. */
export const IDS_OBJETOS_PRESTIGIO = LISTA.filter((o) => o.requierePrestigio).map((o) => o.id);
/** Ids de la decoración nueva (los que llevan `estilos`): sin ellos todo es igual que antes de la 0.22.0. */
export const IDS_DECORACION = DECORACION.map((o) => o.id);
export const ZONAS = ['cocina', 'sala', 'terraza'];

// --- Estilo y rendimiento decreciente de la decoración -------------------------------------------------------
/** Ambiente extra (un 25 %) de un objeto decorativo nuevo cuando uno de sus `estilos` es el del local. */
export const BONO_ESTILO = 0.25;

/** ¿Es decoración nueva (con etiqueta de estilo, aunque sea neutra)? */
export function esDecoracionNueva(tipo) {
  return Array.isArray(OBJETOS[tipo]?.estilos);
}

/** ¿Suma el bono de estilo este objeto en un local de ese estilo? */
export function coincideEstilo(tipo, estilo) {
  const e = OBJETOS[tipo]?.estilos;
  return Array.isArray(e) && e.includes(estilo);
}

// Repetir lo mismo rinde menos: de las unidades colocadas del MISMO tipo, las primeras cuentan entera, las
// siguientes a la mitad y el resto a una cuarta parte. Umbrales [n1, n2] por tipo: la unidad k (empezando en 0)
// vale 1 si k < n1, FACTOR_MEDIO si k < n2 y FACTOR_BAJO si no. Los objetos de antes tienen umbrales muy altos,
// por encima de lo que llegan a comprar los bots y el jugador razonable de herramientas/politicas.mjs (en 3
// semillas × 80 días: hasta 22 plantas, 33 macetas, 16 lámparas, 9 vitrinas, 3 rincones y 4 barras): con esas cantidades su ambiente es exactamente el de antes. Es un tope contra el
// «cien macetas», no una penalización de lo normal. La decoración nueva usa [3, 6].
export const FACTOR_MEDIO = 0.5;
export const FACTOR_BAJO = 0.25;
export const UMBRALES_NUEVOS = [3, 6];
const UMBRALES_ANTIGUOS = {
  planta: [30, 45], lampara: [24, 36], vitrina: [15, 22], rincon_musica: [8, 12], maceta: [50, 75], barra: [8, 12],
};

/** Umbrales [n1, n2] del rendimiento decreciente de un tipo (null si no decrece). */
export function umbralesRepeticion(tipo) {
  if (Object.hasOwn(UMBRALES_ANTIGUOS, tipo)) return UMBRALES_ANTIGUOS[tipo];
  return esDecoracionNueva(tipo) ? UMBRALES_NUEVOS : null;
}

/** Cuánto cuenta la unidad número k (0 = la primera) de un tipo ya colocado: 1, FACTOR_MEDIO o FACTOR_BAJO. */
export function factorRepeticion(tipo, k) {
  const u = umbralesRepeticion(tipo);
  if (!u || k < u[0]) return 1;
  return k < u[1] ? FACTOR_MEDIO : FACTOR_BAJO;
}

// --- Niveles de los muebles ------------------------------------------------------------------------------
// Cada mueble colocado tiene un nivel (campo `nivel` de su instancia en el plano; si no está, es el 1). Mejorarlo
// cuesta dinero (acción mejorarObjeto) y aumenta su efecto (plano.js): +15 % con el nivel 2 y +30 % con el 3.
//  - fogón, horno, freidora y fogón de arroces: sus fuegos cocinan más rápido;
//  - fregadero: friega más platos; cámara: más frescura (calidad);
//  - lo que da ambiente (plantas, lámparas, vitrina, música, macetas y también la barra y la mesa de terraza):
//    más ambiente;
//  - lo que da plazas (mesas, barra, terraza): más propina de quien se sienta ahí (PROPINA_POR_NIVEL), sin
//    cambiar las sillas ni la geometría del plano.
// El nivel máximo depende además de la categoría del local (`nivelMueble` en datos/categorias.js).
export const NIVEL_MAX_OBJETO = 3;
/** Coste de pasar del nivel n al n + 1, en tantos por cien del costeBase del objeto (índice n − 1). */
export const COSTE_NIVEL_OBJETO = [300, 800];
export const BONUS_POR_NIVEL = 0.15; // +15 % del efecto por cada nivel por encima del 1
export const PROPINA_POR_NIVEL = 0.05; // +5 % de lo que paga quien se sienta en una mesa por cada nivel

/** Nivel de un mueble del plano (1 si no tiene o si el valor no es válido). */
export function nivelObjeto(o) {
  const n = o?.nivel;
  return Number.isInteger(n) && n > 1 ? Math.min(n, NIVEL_MAX_OBJETO) : 1;
}

/** Multiplicador del efecto de un mueble de ese nivel: 1; 1,15; 1,3. */
export function factorNivel(nivel) {
  return 1 + BONUS_POR_NIVEL * (nivel - 1);
}

/** Tamaño de la sala y la cocina según el nivel de «Ampliar el local». La cocina mide lo mismo de ancho que la sala. */
export const TAMANOS = [
  { ancho: 6, sala: 4, cocina: 2 },
  { ancho: 8, sala: 4, cocina: 2 },
  { ancho: 8, sala: 5, cocina: 2 },
  { ancho: 10, sala: 5, cocina: 3 },
  { ancho: 10, sala: 6, cocina: 3 },
  { ancho: 12, sala: 6, cocina: 3 },
  { ancho: 12, sala: 7, cocina: 4 },
  { ancho: 14, sala: 7, cocina: 4 },
  { ancho: 14, sala: 8, cocina: 4 },
];
