// Clientes de la línea de comercio. Los ids de perfil son los del restaurante (local.cola y los eventos los comparten); lo
// demás es suyo. Es un mercado aparte: quien sale a comprar no compite con quien sale a comer.
// presupuesto: céntimos por compra, a escala de la tienda de barrio. cesta: unidades que busca. tolerancia: cuánto por
// encima del precio de referencia paga sin comprar menos. gustos: interés por cada sección (1–5). abandono: parte de la
// cola que se marcha en cada intervalo. El peso `surtido` es el del factor propio de esta línea (negocios/comercio.js).

export const PERFILES_COMERCIO = {
  estudiante: {
    id: 'estudiante', nombre: 'Estudiante', icono: '🎒', presupuesto: 1400, cesta: 3, tolerancia: 1, abandono: 0.25,
    pesos: { precio: 5, calidad: 1, rapidez: 2, ambiente: 1, fama: 1, surtido: 2 },
    gustos: { basicos: 3, bebidas: 5, frescos: 1, congelados: 4, hogar: 1, bazar: 2 },
  },
  oficinista: {
    id: 'oficinista', nombre: 'Vecino con prisa', icono: '💼', presupuesto: 2200, cesta: 3.5, tolerancia: 1.1, abandono: 0.4,
    pesos: { precio: 2, calidad: 2, rapidez: 5, ambiente: 1, fama: 1, surtido: 2 },
    gustos: { basicos: 4, bebidas: 4, frescos: 3, congelados: 3, hogar: 2, bazar: 1 },
  },
  familia: {
    id: 'familia', nombre: 'Familia con carro', icono: '👨‍👩‍👧', presupuesto: 4000, cesta: 7, tolerancia: 1.05, abandono: 0.2,
    pesos: { precio: 3, calidad: 2, rapidez: 2, ambiente: 1, fama: 2, surtido: 4 },
    gustos: { basicos: 5, bebidas: 3, frescos: 4, congelados: 4, hogar: 4, bazar: 2 },
  },
  turista: {
    id: 'turista', nombre: 'Turista', icono: '📷', presupuesto: 3200, cesta: 3, tolerancia: 1.2, abandono: 0.15,
    pesos: { precio: 1, calidad: 2, rapidez: 1, ambiente: 3, fama: 2, surtido: 1 },
    gustos: { basicos: 1, bebidas: 5, frescos: 3, congelados: 1, hogar: 1, bazar: 5 },
  },
  gourmet: {
    id: 'gourmet', nombre: 'Sibarita del barrio', icono: '🧐', presupuesto: 4500, cesta: 4.5, tolerancia: 1.25, abandono: 0.1,
    pesos: { precio: 0.5, calidad: 5, rapidez: 0.5, ambiente: 2, fama: 3, surtido: 2 },
    gustos: { basicos: 3, bebidas: 4, frescos: 5, congelados: 2, hogar: 2, bazar: 1 },
  },
};

/** Porcentaje de cada perfil entre los paseantes de cada franja (las franjas son las del restaurante, tiempo.js). */
export const MEZCLA_COMERCIO = {
  noche:      { estudiante: 40, oficinista: 30, familia: 5,  turista: 20, gourmet: 5 },
  desayuno:   { estudiante: 20, oficinista: 40, familia: 25, turista: 10, gourmet: 5 },
  entrehoras: { estudiante: 15, oficinista: 20, familia: 40, turista: 17, gourmet: 8 },
  comida:     { estudiante: 25, oficinista: 35, familia: 20, turista: 15, gourmet: 5 },
  merienda:   { estudiante: 25, oficinista: 20, familia: 35, turista: 15, gourmet: 5 },
  cena:       { estudiante: 20, oficinista: 35, familia: 30, turista: 8,  gourmet: 7 },
};

/** Afluencia por hora (0–100 % del máximo): picos a mediodía y a última hora de la tarde; de noche no entra nadie. */
export const CURVA_COMERCIO = [
  0, 0, 0, 0, 0, 0, 0, 10, 35, 55, 70, 85, 95, 80, 45, 35, 45, 65, 90, 100, 90, 60, 30, 10,
];

/** Personas con ganas de comprar que trae cada comercio en un intervalo a la hora punta. */
export const PASEANTES_COMERCIO = 5;

/** Lo atractivo que resulta «comprar en otra parte». */
export const PUNTUACION_FUERA_COMERCIO = 0.9;
