// Mejoras del restaurante. Los ids no se renombran nunca.
// costeBase en céntimos; crecimiento: el coste se multiplica por crecimiento/100 en cada nivel.
// sueldo: céntimos por día de juego y por nivel (solo personal).

function mejora(id, categoria, nombre, descripcion, costeBase, crecimiento, max, sueldo = 0) {
  return { id, categoria, nombre, descripcion, costeBase, crecimiento, max, sueldo };
}

const LISTA = [
  // Cocina
  mejora('fogon', 'cocina', 'Fogones', 'Un fogón más: se cocinan más platos a la vez.', 1500, 160, 12),
  mejora('utensilios', 'cocina', 'Batería de cocina', 'Ollas y cuchillos mejores: la cocina va un 10 % más rápida.', 2500, 170, 10),
  mejora('freidora', 'cocina', 'Freidora', 'Permite investigar fritos: churros, bravas y croquetas.', 4000, 100, 1),
  mejora('camara', 'cocina', 'Cámara frigorífica', 'Producto más fresco: +6 % de calidad. Permite platos fríos y pescado.', 8000, 180, 5),
  mejora('horno', 'cocina', 'Horno', 'Permite investigar asados, gratinados y postres al horno.', 12000, 100, 1),
  mejora('paellera', 'cocina', 'Fogón de arroces', 'Un fuego grande para arroces.', 20000, 100, 1),
  // Sala
  mejora('mesas', 'sala', 'Mesas', 'Una mesa más para dos personas.', 800, 145, 30),
  mejora('barra', 'sala', 'Barra', 'Dos taburetes más en la barra.', 5000, 160, 6),
  mejora('terraza', 'sala', 'Terraza', 'Dos mesas de cuatro en la calle. A los turistas les encanta.', 15000, 170, 8),
  mejora('decoracion', 'sala', 'Decoración', 'Cuadros, plantas y buena luz: más ambiente.', 3000, 170, 20),
  mejora('manteles', 'sala', 'Mantelería', 'Manteles de tela y buena vajilla: más ambiente y mejor impresión.', 2000, 190, 5),
  // Personal
  mejora('cocinero', 'personal', 'Cocineros', 'Contrata a un cocinero: cada uno lleva dos fogones.', 2500, 150, 8, 3000),
  mejora('camarero', 'personal', 'Camareros', 'Contrata a un camarero: se atiende a más mesas.', 2000, 150, 10, 2500),
  mejora('friegaplatos', 'personal', 'Friegaplatos', 'Contrata a un friegaplatos: nunca faltan platos limpios.', 1500, 150, 6, 1800),
  mejora('jefe', 'personal', 'Jefe de cocina', 'Sube de nivel al jefe: +10 % de calidad y de velocidad.', 30000, 220, 5, 6000),
  // Fachada
  mejora('rotulo', 'fachada', 'Rótulo', 'Un rótulo más vistoso: te ven desde lejos.', 1000, 180, 8),
  mejora('toldo', 'fachada', 'Toldo', 'Un toldo de tela con buen color.', 2500, 180, 6),
  mejora('escaparate', 'fachada', 'Escaparate', 'Un escaparate con los platos del día.', 5000, 190, 6),
  mejora('luces', 'fachada', 'Luces', 'Guirnaldas y farolillos: atraen el doble por la noche.', 4000, 190, 6),
  // General
  mejora('turno_noche', 'general', 'Encargado de noche', '+2 horas de progreso sin conexión (máximo 24).', 5000, 200, 10),
];

export const MEJORAS = Object.fromEntries(LISTA.map((m) => [m.id, m]));
export const IDS_MEJORAS = LISTA.map((m) => m.id);
export const CATEGORIAS_MEJORA = ['cocina', 'sala', 'personal', 'fachada', 'general'];

/** Estilos de decoración: afinidad (multiplicador del ambiente) por perfil. */
export const ESTILOS = {
  taberna: { id: 'taberna', nombre: 'Taberna', afinidad: { estudiante: 1.1, familia: 1.05 } },
  moderno: { id: 'moderno', nombre: 'Moderno', afinidad: { oficinista: 1.1, gourmet: 1.05 } },
  rustico: { id: 'rustico', nombre: 'Rústico', afinidad: { familia: 1.1, turista: 1.05 } },
  japones: { id: 'japones', nombre: 'Japonés', afinidad: { gourmet: 1.1, turista: 1.1, estudiante: 0.95 } },
};
