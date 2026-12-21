// Catálogo de objetos que se colocan en el plano del local. Los ids no se renombran nunca.
// ancho × alto en casillas (con rot = 1 se intercambian). costeBase en céntimos; cada unidad que ya
// tienes multiplica el precio por crecimiento/100.
// efectos: plazas (asientos), ambiente, fogones (equivalentes), fregadero, camara.
// requierePrestigio (solo los exclusivos): estrellas de prestigio ganadas en total (local.prestigio.total,
// datos/prestigio.js) que hacen falta para comprarlo; los vecinos automáticos nunca los compran.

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

export const OBJETOS = Object.fromEntries(LISTA.map((o) => [o.id, o]));
export const IDS_OBJETOS = LISTA.map((o) => o.id);
/** Objetos exclusivos del prestigio (los que tienen requierePrestigio), de menos a más estrellas. */
export const IDS_OBJETOS_PRESTIGIO = LISTA.filter((o) => o.requierePrestigio).map((o) => o.id);
export const ZONAS = ['cocina', 'sala', 'terraza'];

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
