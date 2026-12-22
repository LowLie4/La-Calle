// Mejoras por niveles propias de la línea de comercio (los campos, en datos/mejoras.js). Los ids no se renombran nunca.
// Las siete que valen en las dos líneas (ampliación, permiso para la acera, fachada y encargado de noche) son las mismas
// del restaurante, con su precio: solo están definidas allí. IDS_MEJORAS_COMERCIO es la lista completa de un comercio.

function mejora(id, categoria, nombre, descripcion, costeBase, crecimiento, max, sueldo = 0) {
  return { id, categoria, nombre, descripcion, costeBase, crecimiento, max, sueldo };
}

const LISTA = [
  mejora('escaner', 'equipo', 'Escáneres', 'Lectores de código en cada caja: se cobra un 5 % más deprisa.', 5000, 175, 10),
  mejora('carritos', 'equipo', 'Cestas y carritos', 'Con dónde cargar, cada cliente se lleva un 5 % más.', 6000, 190, 5),
  mejora('climatizacion', 'equipo', 'Climatización e hilo musical', 'Se está a gusto: más ambiente y el género luce mejor.', 4000, 200, 5),
  mejora('reparto', 'equipo', 'Más repartos', 'El camión viene una vez más al día y rellena la trastienda.', 40000, 300, 2),
  mejora('cajero', 'personal', 'Cajeros', 'Contrata a un cajero: atiende otra caja (tú atiendes una).', 4000, 155, 8, 2500),
  mejora('reponedor', 'personal', 'Reponedores', 'Contrata a un reponedor: pasa el género de la trastienda a las estanterías.', 3500, 155, 10, 2200),
  mejora('jefe_tienda', 'personal', 'Jefe de tienda', 'Organiza al equipo: +5 % de caja y de calidad y +10 % de reposición.', 60000, 230, 5, 6000),
];

export const MEJORAS_COMERCIO = Object.fromEntries(LISTA.map((m) => [m.id, m]));

/** Todas las mejoras de un comercio, en orden de recorrido (el de los grupos: obras, equipo, personal, fachada, general). */
export const IDS_MEJORAS_COMERCIO = [
  'ampliacion', 'terraza', ...LISTA.map((m) => m.id), 'rotulo', 'toldo', 'escaparate', 'luces', 'turno_noche',
];
