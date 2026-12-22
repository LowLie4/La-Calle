// Muebles propios de la línea de comercio (los campos comunes, en datos/objetos.js). Los ids no se renombran nunca.
// Las zonas del plano son las de siempre: `cocina` es la trastienda, `sala` la tienda y `terraza` la acera.
//
// efectos: { seccion, unidades } mueble de venta y lo que cabe en él; { reservas } lo que cabe en la trastienda;
// { caja: 'normal' | 'rapida' | 'auto' }; { camara } cámara fría; { ambiente }. `frio: true`: mueble refrigerado (cuenta en
// la inspección de sanidad). desdeCategoria: primera categoría en la que se vende (falta = desde la tienda de barrio).
// Las unidades son «unidades base»: en un local grande cada una son más cosas (`cesta` en categorias.js).

function objeto(id, zona, nombre, descripcion, ancho, alto, costeBase, crecimiento, efectos, icono, desdeCategoria = 0) {
  const def = { id, zona, nombre, descripcion, ancho, alto, costeBase, crecimiento, efectos, icono };
  if (desdeCategoria > 0) def.desdeCategoria = desdeCategoria;
  return def;
}

const MERCADILLO = 1;
const GRANDE = 2;
const SUPER = 3;

const LISTA = [
  // Venta
  objeto('estanteria', 'sala', 'Estantería', 'Pan, leche, pasta y conservas: lo de todos los días.', 2, 1, 3000, 130, { seccion: 'basicos', unidades: 120 }, '🥫'),
  objeto('nevera', 'sala', 'Nevera de bebidas', 'Bebidas frías, a la vista.', 1, 1, 5000, 135, { seccion: 'bebidas', unidades: 80, frio: true }, '🥤'),
  objeto('expositor_fresco', 'sala', 'Expositor de frescos', 'Fruta, verdura, quesos y pescado.', 2, 1, 9000, 135, { seccion: 'frescos', unidades: 100, frio: true }, '🥬'),
  objeto('estanteria_hogar', 'sala', 'Estantería de hogar', 'Papel, detergente e higiene.', 2, 1, 7000, 135, { seccion: 'hogar', unidades: 100 }, '🧴', MERCADILLO),
  objeto('mesa_bazar', 'sala', 'Mesa de bazar', 'Menaje, juguetes, ropa y pequeños aparatos.', 2, 1, 12000, 140, { seccion: 'bazar', unidades: 60 }, '🧸', MERCADILLO),
  objeto('congelador', 'sala', 'Arcón congelador', 'Verdura, helados, pizzas y marisco.', 2, 1, 14000, 140, { seccion: 'congelados', unidades: 100, frio: true }, '🧊', GRANDE),
  objeto('gondola', 'sala', 'Góndola central', 'Una estantería larga para el centro de la tienda.', 3, 1, 16000, 135, { seccion: 'basicos', unidades: 200 }, '🛍️', GRANDE),
  // Cajas
  objeto('caja', 'sala', 'Caja', 'Aquí se cobra. Tú atiendes una; las demás necesitan un cajero.', 1, 1, 6000, 150, { caja: 'normal' }, '🧾'),
  objeto('caja_rapida', 'sala', 'Caja rápida', 'Para quien lleva poco: vale por 1,3 cajas (una por cada tres atendidas).', 1, 1, 20000, 170, { caja: 'rapida' }, '⚡', GRANDE),
  objeto('caja_auto', 'sala', 'Autoservicio', 'El cliente se cobra solo: vale por 0,6 cajas y no necesita cajero (dos por caja atendida).', 1, 1, 35000, 180, { caja: 'auto' }, '🤖', SUPER),
  // Ambiente
  objeto('cartel_ofertas', 'sala', 'Cartel de ofertas', 'Las ofertas de la semana, en letras grandes.', 1, 1, 2500, 130, { ambiente: 4 }, '🏷️'),
  objeto('degustacion', 'sala', 'Puesto de degustación', 'Un taco de queso y una sonrisa.', 2, 1, 9000, 140, { ambiente: 8 }, '🧀', MERCADILLO),
  // Trastienda
  objeto('estanteria_almacen', 'cocina', 'Estantería de almacén', 'Lo que trae el camión y aún no está en la tienda.', 2, 1, 4000, 140, { reservas: 700 }, '📦'),
  objeto('camara_fria', 'cocina', 'Cámara fría', 'Género más fresco: +6 % de calidad (hasta 5). La piden los mejores proveedores.', 1, 2, 15000, 190, { camara: 1 }, '❄️'),
  // Acera
  objeto('puesto_fruta', 'terraza', 'Puesto de fruta', 'Cajones de fruta en la calle: entran por los ojos.', 2, 1, 7000, 135, { seccion: 'frescos', unidades: 80, ambiente: 1 }, '🍎'),
  objeto('puesto_ropa', 'terraza', 'Puesto de ropa', 'Un burro con perchas en la acera.', 2, 1, 11000, 140, { seccion: 'bazar', unidades: 55 }, '👕', MERCADILLO),
];

export const OBJETOS_COMERCIO = Object.fromEntries(LISTA.map((o) => [o.id, o]));

/**
 * Todo lo que se vende en la línea de comercio, en orden de recorrido: lo suyo, tres adornos del restaurante y los
 * exclusivos del prestigio (son de la persona, valen en cualquier línea). Los compartidos se definen en datos/objetos.js.
 */
export const IDS_OBJETOS_COMERCIO = [
  ...LISTA.map((o) => o.id), 'planta', 'lampara', 'maceta',
  'estatua', 'trofeos', 'lampara_cristal', 'fuente', 'piano_cola',
];

/** Tamaño de la tienda y la trastienda por nivel de «Ampliar el local»: los cinco primeros son los del restaurante. */
export const TAMANOS_COMERCIO = [
  { ancho: 6, sala: 4, cocina: 2 },
  { ancho: 8, sala: 4, cocina: 2 },
  { ancho: 8, sala: 5, cocina: 2 },
  { ancho: 10, sala: 5, cocina: 3 },
  { ancho: 10, sala: 6, cocina: 3 },
  { ancho: 12, sala: 7, cocina: 3 },
  { ancho: 14, sala: 7, cocina: 4 },
  { ancho: 14, sala: 8, cocina: 4 },
  { ancho: 16, sala: 9, cocina: 4 },
];
