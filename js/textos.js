// Textos de la interfaz, centralizados para poder traducirlos más adelante.

export const T = {
  titulo: 'La Calle',
  nombrePorDefecto: 'El Rincón de la Esquina',
  pestanas: {
    mobiliario: 'Mobiliario', personal: 'Personal', menu: 'Menú', fachada: 'Fachada', local: 'Local', calle: 'Calle', misiones: 'Misiones', amigos: 'Amigos',
  },
  franjas: {
    noche: '🌙 Noche', desayuno: '☕ Desayunos', entrehoras: '🕐 Entre horas',
    comida: '🍽️ Comidas', merienda: '🧁 Meriendas', cena: '🌆 Cenas',
  },
  limites: { mesas: 'Mesas', cocina: 'Cocina', sala: 'Camareros', fregado: 'Platos limpios' },
  comprar: 'Comprar',
  contratar: 'Contratar',
  maximo: 'Al máximo',
  investigar: 'Investigar',
  nivel: 'Nivel',
  ausenciaTitulo: 'Mientras no estabas',
  ausenciaCerrado: (cerrado, limite) =>
    `Tu local estuvo cerrado ${cerrado}, porque solo aguanta ${limite} sin ti. El encargado de noche amplía ese límite.`,
  seguir: '¡A trabajar!',
  nuevoDia: (dia, clientes, monedas, estrellas) =>
    `Cierre del día ${dia}: ${clientes} clientes, ${monedas} monedas de beneficio, ${estrellas} ⭐ de media.`,
  bienvenida: 'Has abierto un local pequeño y destartalado: 2 mesas, un fogón y 3 platos. En la calle hay otros cinco restaurantes: ¡a por ellos!',
  llegaCalle: 'Ahora tu local comparte calle con cinco vecinos. Mira la pestaña Calle (tecla 6) para ver cómo os repartís los clientes.',
  ausenciaCalle: (n) => (n === 1 ? 'En la calle ha habido 1 novedad.' : `En la calle ha habido ${n} novedades.`),
};

export function textoDuracion(ms) {
  const min = Math.floor(ms / 60000);
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
