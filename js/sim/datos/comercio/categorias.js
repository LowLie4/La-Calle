// Categorías de la línea de comercio: tienda de barrio → mercadillo → tienda grande → supermercado. Los campos comunes
// están explicados en datos/categorias.js; los ids (de categorías y de misiones) no se renombran nunca.
//
// En un comercio, subir de categoría no es vender lo mismo mucho más caro: es que el carro va más lleno. Por eso el
// multiplicador se reparte en dos (docs/comercio.md, 3.1):
//   precios   en tantos por cien, escala el precio de referencia y el coste de cada producto;
//   cesta     en tantos por cien, escala las unidades que se lleva cada cliente (las existencias se cuentan sin él);
//   multiplicador = precios × cesta / 100, hacia abajo: lo que usan presupuestos, diarias, minijuegos y premios.
// surtidoEsperado: parte (en tantos por cien) de lo que busca un cliente que da por hecho encontrar. A una tienda de
// barrio nadie le reprocha no tener congelados.
//
// Misiones propias de la línea (las comunes, en datos/categorias.js):
//  { id, tipo: 'secciones', valor }            secciones con algún mueble que sirva y algún producto a la venta
//  { id, tipo: 'surtidoDia', valor, clientes } mejor tanto por cien de lo buscado que se ha encontrado en un día entero
//                                              con al menos `clientes` clientes (récord: records.mejorSurtido)

function categoria(id, nombre, descripcion, icono, { precios, cesta, costes, exigencia, surtidoEsperado, limites, nivelMueble }, misiones) {
  return {
    id, nombre, descripcion, icono, precios, cesta, multiplicador: Math.floor((precios * cesta) / 100), costes, exigencia,
    surtidoEsperado, limites, misiones, nivelMueble,
  };
}

function alMaximo(prefijo) {
  return [
    { id: `${prefijo}_fachada_max`, tipo: 'grupoMax', grupo: 'fachada' },
    { id: `${prefijo}_personal_max`, tipo: 'grupoMax', grupo: 'personal' },
  ];
}

export const CATEGORIAS_COMERCIO = [
  categoria('tienda', 'Tienda de barrio', 'Pan, leche y lo que haga falta: la tienda de abajo.', '🏪', {
    precios: 100, cesta: 100, costes: 100, exigencia: 100, surtidoEsperado: 62, nivelMueble: 2,
    limites: {
      ampliacion: 2, terraza: 1, escaner: 3, carritos: 1, climatizacion: 2, reparto: 1, cajero: 1, reponedor: 2, jefe_tienda: 0,
      rotulo: 3, toldo: 2, escaparate: 2, luces: 2,
    },
  }, [
    { id: 'tienda_clientes_dia', tipo: 'clientesDia', valor: 450 },
    { id: 'tienda_surtido', tipo: 'surtidoDia', valor: 80, clientes: 400 },
    { id: 'tienda_productos', tipo: 'recetas', valor: 12 },
    { id: 'tienda_secciones', tipo: 'secciones', valor: 3 },
    ...alMaximo('tienda'),
  ]),
  categoria('mercadillo', 'Mercadillo', 'Lonas, puestos en la acera y de todo un poco.', '🧺', {
    precios: 115, cesta: 140, costes: 220, exigencia: 106, surtidoEsperado: 80, nivelMueble: 2,
    limites: {
      ampliacion: 3, terraza: 3, escaner: 4, carritos: 2, climatizacion: 3, reparto: 1, cajero: 3, reponedor: 3, jefe_tienda: 1,
      rotulo: 4, toldo: 4, escaparate: 3, luces: 3,
    },
  }, [
    { id: 'merc_ingresos_dia', tipo: 'ingresosDia', valor: 1200000 },
    { id: 'merc_fama', tipo: 'fama', valor: 3.5 },
    { id: 'merc_productos', tipo: 'recetas', valor: 16 },
    { id: 'merc_secciones', tipo: 'secciones', valor: 5 },
    { id: 'merc_puestos', tipo: 'objetos', objeto: 'puesto_fruta', valor: 2 },
    ...alMaximo('merc'),
  ]),
  categoria('tienda_grande', 'Tienda grande', 'Pasillos anchos, congelados y varias cajas.', '🏬', {
    precios: 150, cesta: 200, costes: 430, exigencia: 116, surtidoEsperado: 100, nivelMueble: 3,
    limites: {
      ampliacion: 6, terraza: 2, escaner: 7, carritos: 4, climatizacion: 4, reparto: 1, cajero: 5, reponedor: 6, jefe_tienda: 3,
      rotulo: 6, toldo: 5, escaparate: 5, luces: 5,
    },
  }, [
    { id: 'grande_ingresos_dia', tipo: 'ingresosDia', valor: 4000000 },
    { id: 'grande_fama', tipo: 'fama', valor: 3.8 },
    { id: 'grande_productos', tipo: 'recetas', valor: 21 },
    { id: 'grande_secciones', tipo: 'secciones', valor: 6 },
    { id: 'grande_surtido', tipo: 'surtidoDia', valor: 88, clientes: 600 },
    ...alMaximo('grande'),
  ]),
  // La última categoría no tiene límites: todo llega a su máximo real.
  categoria('supermercado', 'Supermercado', 'Carros, cajas en fila y todo lo que se te ocurra.', '🛒', {
    precios: 200, cesta: 300, costes: 640, exigencia: 128, surtidoEsperado: 100, nivelMueble: 3, limites: null,
  }, [
    { id: 'super_ingresos_dia', tipo: 'ingresosDia', valor: 12000000 },
    { id: 'super_fama', tipo: 'fama', valor: 4 },
    { id: 'super_productos', tipo: 'recetas', valor: 24 },
    { id: 'super_surtido', tipo: 'surtidoDia', valor: 95, clientes: 700 },
    { id: 'super_autocajas', tipo: 'objetos', objeto: 'caja_auto', valor: 2 },
    { id: 'super_ampliacion', tipo: 'mejora', mejora: 'ampliacion', nivel: 5 },
    ...alMaximo('super'),
  ]),
];

export const ULTIMA_CATEGORIA_COMERCIO = CATEGORIAS_COMERCIO.length - 1;
