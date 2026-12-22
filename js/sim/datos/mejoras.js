// Mejoras por niveles del restaurante. Los ids no se renombran nunca.
// (Los ids fogon, freidora, camara, horno, paellera, mesas, barra y decoracion existieron en la v1
// como mejoras; ahora son objetos del plano. No se reutilizan con otro significado.)
// costeBase en céntimos; crecimiento: el coste se multiplica por crecimiento/100 en cada nivel.
// sueldo: céntimos por día de juego y por nivel (solo personal).
// max: el máximo real, el que se alcanza en la última categoría del local; las anteriores tienen límites más
// bajos (`limites` en datos/categorias.js, `maxMejora` en local.js). Cocineros, camareros y friegaplatos
// llegaban a 15, 20 y 10, pero con «todo al máximo» como misión del restaurante de lujo eso costaba más de dos
// millones de monedas; ahora llegan a 6, 10 y 8 (una partida con más nivel lo conserva).
//
// MEJORAS es para buscar por id y lleva también las propias del comercio (datos/comercio/mejoras.js); IDS_MEJORAS es la
// lista del restaurante, en su orden.
import { MEJORAS_COMERCIO } from './comercio/mejoras.js';

function mejora(id, categoria, nombre, descripcion, costeBase, crecimiento, max, sueldo = 0) {
  return { id, categoria, nombre, descripcion, costeBase, crecimiento, max, sueldo };
}

const LISTA = [
  // Obras
  mejora('ampliacion', 'obras', 'Ampliar el local', 'Alquilas más espacio: la sala y la cocina crecen. Nada de lo colocado se mueve.', 20000, 300, 8),
  mejora('terraza', 'obras', 'Permiso de terraza', 'Una fila más de terraza en la acera (máximo 3).', 30000, 250, 3),
  // Equipo
  mejora('utensilios', 'equipo', 'Batería de cocina', 'Ollas y cuchillos mejores: la cocina va un 10 % más rápida.', 5000, 175, 10),
  mejora('manteles', 'equipo', 'Mantelería', 'Manteles de tela y buena vajilla: más ambiente y mejor impresión.', 4000, 200, 5),
  // Personal
  mejora('cocinero', 'personal', 'Cocineros', 'Contrata a un cocinero: cada uno lleva dos fogones.', 5000, 155, 6, 3000),
  mejora('camarero', 'personal', 'Camareros', 'Contrata a un camarero: se atiende a más mesas.', 4000, 155, 10, 2500),
  mejora('friegaplatos', 'personal', 'Friegaplatos', 'Contrata a un friegaplatos: necesita un fregadero libre.', 3000, 155, 8, 1800),
  mejora('jefe', 'personal', 'Jefe de cocina', 'Sube de nivel al jefe: +10 % de calidad y de velocidad.', 60000, 230, 5, 6000),
  // Fachada
  mejora('rotulo', 'fachada', 'Rótulo', 'Un rótulo más vistoso: te ven desde lejos.', 2000, 185, 8),
  mejora('toldo', 'fachada', 'Toldo', 'Un toldo de tela con buen color.', 5000, 185, 6),
  mejora('escaparate', 'fachada', 'Escaparate', 'Un escaparate con los platos del día.', 10000, 195, 6),
  mejora('luces', 'fachada', 'Luces', 'Guirnaldas y farolillos: atraen el doble por la noche.', 8000, 195, 6),
  // General
  mejora('turno_noche', 'general', 'Encargado de noche', '+2 horas de progreso sin conexión (máximo 24).', 10000, 200, 10),
];

export const MEJORAS = { ...Object.fromEntries(LISTA.map((m) => [m.id, m])), ...MEJORAS_COMERCIO };
export const IDS_MEJORAS = LISTA.map((m) => m.id);
export const CATEGORIAS_MEJORA = ['obras', 'equipo', 'personal', 'fachada', 'general'];

/** Estilos de decoración: afinidad (multiplicador del ambiente) por perfil. */
export const ESTILOS = {
  taberna: { id: 'taberna', nombre: 'Taberna', afinidad: { estudiante: 1.1, familia: 1.05 } },
  moderno: { id: 'moderno', nombre: 'Moderno', afinidad: { oficinista: 1.1, gourmet: 1.05 } },
  rustico: { id: 'rustico', nombre: 'Rústico', afinidad: { familia: 1.1, turista: 1.05 } },
  japones: { id: 'japones', nombre: 'Japonés', afinidad: { gourmet: 1.1, turista: 1.1, estudiante: 0.95 } },
};
