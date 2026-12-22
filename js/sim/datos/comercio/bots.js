// Vecinos automáticos con un comercio: estrategias (los campos, en datos/bots.js) y nombres inventados. Los ids se guardan
// en la partida: no se renombran nunca. Todavía no abre ninguno por su cuenta: eso llega con la fase C6 (docs/comercio.md).

export const NOMBRES_BOTS_COMERCIO = [
  'Ultramarinos Remedios', 'El Colmado de Rosa', 'La Despensa de Pilar', 'Casa Fermín', 'Mantequerías Olmo',
  'El Economato', 'Coloniales Vega', 'La Tienda de Abajo', 'Alimentación Conchi', 'El Cesto de Mimbre',
];

export const ESTRATEGIAS_COMERCIO = {
  descuento: {
    id: 'descuento', nombre: 'Todo rebajado', descripcion: 'Precios bajos, muchas cajas y estanterías llenas.',
    precio: 88, estilo: 'taberna',
    pesos: { caja: 2, cajero: 2, reponedor: 2, estanteria: 2, gondola: 2, estanteria_almacen: 1.5, escaner: 1.5,
      climatizacion: 0.3, cartel_ofertas: 0.6, degustacion: 0.2, camara_fria: 0.5, receta: 1, turno_noche: 0 },
  },
  ultramarinos: {
    id: 'ultramarinos', nombre: 'Ultramarinos finos', descripcion: 'Género del bueno, bien presentado y a su precio.',
    precio: 125, estilo: 'moderno',
    pesos: { expositor_fresco: 2, puesto_fruta: 2, camara_fria: 2.5, climatizacion: 2.5, degustacion: 1.5, lampara: 1.3,
      cartel_ofertas: 0.5, jefe_tienda: 2, receta: 2, turno_noche: 0 },
  },
  de_todo: {
    id: 'de_todo', nombre: 'Hay de todo', descripcion: 'Todas las secciones y cada vez más sitio.',
    precio: 100, estilo: 'rustico',
    pesos: { ampliacion: 1.5, estanteria_hogar: 2, mesa_bazar: 2, congelador: 2, receta: 2.5, carritos: 1.5, terraza: 1.2,
      puesto_ropa: 1.5, turno_noche: 0 },
  },
};
export const IDS_ESTRATEGIAS_COMERCIO = Object.keys(ESTRATEGIAS_COMERCIO);
