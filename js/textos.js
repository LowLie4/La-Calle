// Textos de la interfaz, centralizados para poder traducirlos más adelante.

export const T = {
  titulo: 'La Calle',
  nombrePorDefecto: 'El Rincón de la Esquina',
  pestanas: {
    mobiliario: 'Tienda', personal: 'Personal', menu: 'Menú', fachada: 'Fachada', local: 'Local', calle: 'Calle', misiones: 'Misiones', opiniones: 'Opiniones', amigos: 'Amigos', chat: 'Chat',
  },
  chat: {
    soloAmigos: 'El chat está disponible cuando juegas con amigos.',
    soloAmigosAyuda: 'Abre o únete a una calle en la pestaña Amigos y podréis hablar aquí.',
    vacio: 'Aún no hay mensajes. ¡Saluda a tus vecinos!',
    cargando: 'Cargando los mensajes…',
    placeholder: 'Escribe un mensaje…',
    etiquetaCampo: 'Mensaje para la calle',
    enviar: 'Enviar',
    tu: 'Tú',
    vecino: 'Vecino',
    nuevos: (n) => (n === 1 ? '↓ 1 mensaje nuevo' : `↓ ${n} mensajes nuevos`),
    sinLeer: (n) => (n === 1 ? '1 mensaje sin leer' : `${n} mensajes sin leer`),
    enviando: 'Enviando…',
    ayuda: 'Solo lo leen los miembros de esta calle. Máximo 280 caracteres.',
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
  // Sin ti el servicio rinde menos (js/sim/ausencia.js): factor en tantos por cien y gracia en texto («1 h»).
  ausenciaRecorte: (ganado, sinRecorte, factor, gracia) =>
    `Sin ti el servicio rinde menos: ganaste ${ganado} monedas en vez de ${sinRecorte}. Después de ${gracia} fuera, te quedas con el ${factor} % de lo que gana el local.`,
  sinTiGanas: (factor, gracia) => `el ${factor} % (tras ${gracia} fuera)`,
  seguir: '¡A trabajar!',
  nuevoDia: (dia, clientes, monedas, estrellas) =>
    `Cierre del día ${dia}: ${clientes} clientes, ${monedas} monedas de beneficio, ${estrellas} ⭐ de media.`,
  bienvenida: 'Has abierto un local pequeño y destartalado: 2 mesas, un fogón y 3 platos. En la calle hay otros cinco restaurantes: ¡a por ellos!',
  llegaCalle: 'Ahora tu local comparte calle con cinco vecinos. Mira la pestaña Calle (tecla 6) para ver cómo os repartís los clientes.',
  tutorial: {
    titulo: 'Tutorial',
    saltar: 'Saltar tutorial',
    ocultar: 'Ocultar el tutorial (puedes volver con «Repetir tutorial» en Ajustes o en la pestaña Local)',
    siguiente: 'Siguiente ›',
    repetir: 'Repetir tutorial',
    repetirAyuda: 'Vuelve a mostrar la guía de primeros pasos.',
    terminado: '¡Tutorial completado! Ya sabes lo básico: ahora, a hacer crecer tu local.',
    hecho: (titulo) => `✔ Tutorial: ${titulo}`,
    pasos: {
      mesa: { titulo: 'Coloca una mesa', texto: 'Abre la Tienda (tecla 1), pulsa «Comprar» en una mesa y haz clic en el plano para colocarla (R la gira).',
        textoTactil: 'Abre Tienda (abajo), pulsa «Comprar» en una mesa, toca una casilla del local y confirma con «✔ Colocar aquí» (↻ Girar la gira).' },
      carta: { titulo: 'Ajusta la carta', texto: 'En Menú (tecla 3) cambia el precio de un plato o investiga una receta nueva.', textoTactil: 'En Menú (abajo) cambia el precio de un plato o investiga una receta nueva.' },
      camarero: { titulo: 'Contrata un camarero', texto: 'En Personal (tecla 2) contrata a tu primer camarero. Si aún no te llega, sigue sirviendo y vuelve cuando tengas monedas.',
        textoTactil: 'En Personal (abajo) contrata a tu primer camarero. Si aún no te llega, sigue sirviendo y vuelve cuando tengas monedas.' },
      fachada: { titulo: 'Mejora la fachada', texto: 'En Fachada (tecla 4) mejora el rótulo, el toldo, el escaparate o las luces: atraen a más clientes.', textoTactil: 'En Fachada (abajo) mejora el rótulo, el toldo, el escaparate o las luces: atraen a más clientes.' },
      misiones: { titulo: 'Mira las misiones', texto: 'Abre Misiones (tecla 7): cumpliéndolas traspasas el local a una categoría mejor.', textoTactil: 'Abre Misiones (abajo): cumpliéndolas traspasas el local a una categoría mejor.' },
      calle: { titulo: 'Asómate a la calle', texto: 'Abre Calle (tecla 6) para ver cómo te va frente a tus vecinos; si hay servidor, en Amigos juegas con otras personas.',
        textoTactil: 'Abre Calle (abajo) para ver cómo te va frente a tus vecinos; si hay servidor, en Amigos juegas con otras personas.' },
    },
  },
  ausenciaCalle: (n) => (n === 1 ? 'En la calle ha habido 1 novedad.' : `En la calle ha habido ${n} novedades.`),
};

export function textoDuracion(ms) {
  const min = Math.floor(ms / 60000);
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
