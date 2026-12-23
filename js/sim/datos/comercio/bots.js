// Vecinos automáticos con un comercio: estrategias (los campos, en datos/bots.js) y nombres inventados. Los ids se guardan
// en la partida: no se renombran nunca. Abren cuando alguna persona pasa al comercio (pasarAlComercio, bots.js) y compran con
// el criterio de botsComercio.js. Hay nombres de sobra: en una calle, como mucho, son dos.
//
// Campo propio: ofertas { precio, secciones }, las secciones que esa estrategia vende a otro precio (tantos por cien del de
// referencia). Con todo al 88 % no hay margen para crecer: en 60 días ganaba la octava parte que los demás.

export const NOMBRES_BOTS_COMERCIO = [
  'Ultramarinos Remedios', 'El Colmado de Rosa', 'La Despensa de Pilar', 'Casa Fermín', 'Mantequerías Olmo',
  'El Economato', 'Coloniales Vega', 'La Tienda de Abajo', 'Alimentación Conchi', 'El Cesto de Mimbre',
];

export const ESTRATEGIAS_COMERCIO = {
  descuento: {
    id: 'descuento', nombre: 'Todo rebajado', descripcion: 'El pan y la leche, más baratos que nadie, y cajas de sobra.',
    precio: 100, ofertas: { precio: 88, secciones: ['basicos'] }, estilo: 'taberna',
    pesos: { caja: 1.3, cajero: 1.3, reponedor: 1.3, estanteria_hogar: 2, expositor_fresco: 1.5, gondola: 1.5,
      congelador: 1.5, escaner: 1.3, receta: 3, ampliacion: 1.5, carritos: 2, climatizacion: 1.3, turno_noche: 0 },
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
