// Perfiles de cliente. Los ids no se renombran nunca.
// presupuesto: céntimos por persona. abandono: fracción de la cola que se marcha en cada intervalo.
// gustos: interés por categoría de plato (0–5).

export const PERFILES = {
  estudiante: {
    id: 'estudiante', nombre: 'Estudiante', icono: '🎒', presupuesto: 600, abandono: 0.25,
    pesos: { precio: 5, calidad: 1, rapidez: 2, ambiente: 1, fama: 1 },
    gustos: { desayuno: 3, tapa: 4, ligero: 3, principal: 1, arroz: 1, postre: 2, alta: 0 },
  },
  oficinista: {
    id: 'oficinista', nombre: 'Oficinista con prisa', icono: '💼', presupuesto: 1200, abandono: 0.4,
    pesos: { precio: 2, calidad: 2, rapidez: 5, ambiente: 1, fama: 1 },
    gustos: { desayuno: 4, tapa: 2, ligero: 4, principal: 3, arroz: 2, postre: 1, alta: 0 },
  },
  familia: {
    id: 'familia', nombre: 'Familia', icono: '👨‍👩‍👧', presupuesto: 1800, abandono: 0.2,
    pesos: { precio: 3, calidad: 2, rapidez: 2, ambiente: 2, fama: 2 },
    gustos: { desayuno: 2, tapa: 3, ligero: 2, principal: 4, arroz: 4, postre: 4, alta: 1 },
  },
  turista: {
    id: 'turista', nombre: 'Turista', icono: '📷', presupuesto: 2500, abandono: 0.15,
    pesos: { precio: 1, calidad: 2, rapidez: 1, ambiente: 4, fama: 3 },
    gustos: { desayuno: 2, tapa: 4, ligero: 2, principal: 3, arroz: 5, postre: 2, alta: 2 },
  },
  gourmet: {
    id: 'gourmet', nombre: 'Gourmet', icono: '🧐', presupuesto: 6000, abandono: 0.1,
    pesos: { precio: 0.5, calidad: 5, rapidez: 0.5, ambiente: 2, fama: 4 },
    gustos: { desayuno: 1, tapa: 2, ligero: 1, principal: 3, arroz: 3, postre: 2, alta: 5 },
  },
};

export const IDS_PERFILES = Object.keys(PERFILES);

/** Porcentaje de cada perfil entre los paseantes de cada franja. */
export const MEZCLA_POR_FRANJA = {
  noche:      { estudiante: 60, oficinista: 5,  familia: 0,  turista: 30, gourmet: 5 },
  desayuno:   { estudiante: 30, oficinista: 45, familia: 5,  turista: 15, gourmet: 5 },
  entrehoras: { estudiante: 40, oficinista: 20, familia: 15, turista: 20, gourmet: 5 },
  comida:     { estudiante: 20, oficinista: 35, familia: 20, turista: 17, gourmet: 8 },
  merienda:   { estudiante: 40, oficinista: 10, familia: 30, turista: 17, gourmet: 3 },
  cena:       { estudiante: 20, oficinista: 10, familia: 30, turista: 25, gourmet: 15 },
};

/** Afluencia de la calle por hora (0–100 % del máximo). */
export const CURVA_HORARIA = [
  2, 1, 0, 0, 0, 1, 5, 40, 70, 60, 35, 30, 50, 90, 100, 80, 40, 45, 55, 35, 50, 85, 90, 40,
];

/** Personas con ganas de comer que pasan por la calle en un intervalo a la hora punta. */
export const PASEANTES_BASE = 6;

/** Lo atractivo que resulta «comer en otra parte» frente a la calle. */
export const PUNTUACION_FUERA = 0.9;
