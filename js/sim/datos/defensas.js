// Defensas contra los sabotajes (docs/sabotaje.md, sección 4.1). Son del local: se pierden al traspasar o prestigiar, como
// los muebles. No están en MEJORAS a propósito: sus niveles sumarían en la fama del barrio, en el techo de los vecinos
// automáticos y en las misiones de «todo al máximo». Los ids no se renombran nunca.
//
// Ojo: `videocamara` y no `camara`, que ya es la cámara frigorífica (datos/objetos.js).

export const REARME_ALARMA = 576; // intervalos que tarda la alarma en volver a estar lista
export const DURACION_VIGILANTE = 288; // intervalos que se queda el vigilante

/** precios: céntimos por categoría del local (del bar al lujo); los ajusta el prestigio (sabotajes.js, costeDefensa). */
export const DEFENSAS = {
  videocamara: {
    id: 'videocamara', icono: '📹', nombre: 'Cámara de seguridad', precios: [6000, 18000, 48000, 108000, 210000],
    descripcion: 'Graba a quien te gaste una broma desde que la tienes.',
  },
  antigrafiti: {
    id: 'antigrafiti', icono: '🧴', nombre: 'Pintura antigrafiti', precios: [4000, 12000, 32000, 72000, 140000],
    descripcion: 'Las pintadas y la basura duran la mitad.', mitad: ['mancha', 'basura'],
  },
  alarma: {
    id: 'alarma', icono: '🚨', nombre: 'Alarma', precios: [8000, 24000, 64000, 144000, 280000],
    descripcion: 'Frustra un sabotaje y tarda una hora en rearmarse.',
  },
  vigilante: {
    id: 'vigilante', icono: '💂', nombre: 'Vigilante por un día', precios: [1500, 4500, 12000, 27000, 52500],
    descripcion: 'Un día de juego sin que nadie pueda sabotearte; tú tampoco puedes.',
  },
};
export const IDS_DEFENSAS = Object.keys(DEFENSAS);
