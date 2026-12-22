// Surtido de la línea de comercio: 24 productos en seis secciones. Un producto no se investiga: se cierra trato con su
// proveedor (la misma acción, investigarPlato; `investigacion` es lo que cuesta) y, para eso, hace falta tener colocado
// un mueble de su sección. Los ids de secciones y productos no se renombran nunca: se guardan en la partida.
//
// Precios y costes en céntimos por unidad, a escala de la tienda de barrio; calidad de 0 a 100. El género se paga al
// venderse, no al llegar el camión: llenar la trastienda no arruina a nadie. Se vende todo a cualquier hora.

/** Secciones de la tienda, en el orden en que las recorre siempre la simulación. */
export const SECCIONES = {
  basicos: { id: 'basicos', nombre: 'Alimentación', icono: '🥖' },
  bebidas: { id: 'bebidas', nombre: 'Bebidas', icono: '🥤' },
  frescos: { id: 'frescos', nombre: 'Frescos', icono: '🥬' },
  congelados: { id: 'congelados', nombre: 'Congelados', icono: '🧊' },
  hogar: { id: 'hogar', nombre: 'Hogar', icono: '🧻' },
  bazar: { id: 'bazar', nombre: 'Bazar', icono: '🧸' },
};
export const IDS_SECCIONES = Object.keys(SECCIONES);

const mueble = (seccion) => ({ seccion });
const camaras = (seccion, cantidad) => ({ seccion, objeto: 'camara_fria', cantidad });

function producto(id, nombre, seccion, precioRef, coste, calidad, investigacion, requiere = mueble(seccion)) {
  return { id, nombre, seccion, categoria: seccion, precioRef, coste, calidad, requiere, investigacion, inicial: investigacion === 0 };
}

const LISTA = [
  producto('pan_barra', 'Pan de barra', 'basicos', 130, 70, 45, 0),
  producto('leche', 'Leche entera', 'basicos', 150, 85, 45, 0),
  producto('pasta_arroz', 'Pasta y arroz', 'basicos', 220, 120, 50, 5000),
  producto('conservas', 'Conservas finas', 'basicos', 420, 230, 62, 30000),
  producto('agua', 'Agua mineral', 'bebidas', 110, 50, 45, 0),
  producto('refrescos', 'Refrescos', 'bebidas', 200, 100, 50, 6000),
  producto('zumos', 'Zumos', 'bebidas', 300, 160, 56, 14000),
  producto('vino_tierra', 'Vino de la tierra', 'bebidas', 850, 460, 70, 45000),
  producto('verdura', 'Verdura', 'frescos', 240, 130, 55, 8000),
  producto('fruta', 'Fruta de temporada', 'frescos', 280, 150, 56, 8000),
  producto('queso_embutido', 'Queso y embutido', 'frescos', 560, 310, 68, 28000, camaras('frescos', 1)),
  producto('carne_pescado', 'Carne y pescado', 'frescos', 950, 560, 74, 70000, camaras('frescos', 2)),
  producto('verdura_congelada', 'Verdura congelada', 'congelados', 280, 150, 48, 15000),
  producto('helados', 'Helados', 'congelados', 400, 205, 55, 15000),
  producto('pizza_congelada', 'Pizzas', 'congelados', 450, 245, 50, 25000),
  producto('marisco_congelado', 'Marisco congelado', 'congelados', 1050, 610, 68, 90000, camaras('congelados', 2)),
  producto('papel_cocina', 'Papel', 'hogar', 300, 160, 45, 10000),
  producto('detergente', 'Detergente', 'hogar', 560, 310, 50, 18000),
  producto('higiene', 'Higiene', 'hogar', 420, 220, 56, 24000),
  producto('velas_ambientador', 'Velas y ambientador', 'hogar', 650, 330, 62, 60000),
  producto('menaje', 'Menaje', 'bazar', 750, 400, 50, 30000),
  producto('juguetes', 'Juguetes', 'bazar', 950, 500, 55, 50000),
  producto('ropa_basica', 'Ropa básica', 'bazar', 1250, 660, 58, 90000),
  producto('pequeno_electro', 'Pequeño electrodoméstico', 'bazar', 3200, 1950, 70, 200000, { seccion: 'bazar', mejora: 'jefe_tienda', nivel: 1 }),
];

export const PRODUCTOS = Object.fromEntries(LISTA.map((p) => [p.id, p]));
export const IDS_PRODUCTOS = LISTA.map((p) => p.id);
/** Productos de cada sección: { seccion: [producto, …] }. */
export const PRODUCTOS_POR_SECCION = Object.fromEntries(IDS_SECCIONES.map((s) => [s, LISTA.filter((p) => p.seccion === s)]));
