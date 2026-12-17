// Catálogo de objetos que se colocan en el plano del local. Los ids no se renombran nunca.
// ancho × alto en casillas (con rot = 1 se intercambian). costeBase en céntimos; cada unidad que ya
// tienes multiplica el precio por crecimiento/100.
// efectos: plazas (asientos), ambiente, fogones (equivalentes), fregadero, camara.

function objeto(id, zona, nombre, descripcion, ancho, alto, costeBase, crecimiento, efectos, icono) {
  return { id, zona, nombre, descripcion, ancho, alto, costeBase, crecimiento, efectos, icono };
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
];

export const OBJETOS = Object.fromEntries(LISTA.map((o) => [o.id, o]));
export const IDS_OBJETOS = LISTA.map((o) => o.id);
export const ZONAS = ['cocina', 'sala', 'terraza'];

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
