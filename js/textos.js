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
  // Aspecto del local (Tienda → Aspecto): solo decoración, no cambia lo que ganas ni el ambiente.
  aspecto: {
    chip: 'Aspecto',
    titulo: '🎨 Aspecto del local',
    intro: 'Cambia cómo se ve tu local, por dentro y por fuera. Es solo decoración: no cambia lo que ganas ni el ambiente. Tus amigos lo ven en la calle y al visitarte.',
    gratis: 'gratis',
    actual: 'Elegido',
    campos: {
      paredes: 'Paredes', suelo: 'Suelo', toldo: 'Toldo', rotulo: 'Rótulo', logo: 'Logo', uniformeSala: 'Uniforme de sala', uniformeCocina: 'Uniforme de cocina',
    },
    iconos: { paredes: '🧱', suelo: '🪵', toldo: '🎪', rotulo: '🪧', logo: '⭐', uniformes: '👔' },
    notaParedes: 'Se ven dentro, en la sala.',
    notaSuelo: 'Se ve en la sala (la cocina y la terraza no cambian).',
    notaToldo: 'Solo se ve si tienes la mejora «Toldo» (pestaña Fachada).',
    notaRotulo: 'Cambia cómo se ve el cartel con el nombre de tu local.',
    notaLogo: 'Un icono junto al cartel de la fachada. Elige el icono y, si quieres, su color.',
    notaUniformes: 'Cómo van vestidos tus camareros (delantal) y tus cocineros (gorro y delantal).',
    quitarLogo: 'Sin logo',
    colorDelLogo: 'Color del logo',
    elegirIcono: 'Elige primero un icono',
    estiloTitulo: 'Estilo de decoración',
    estiloNota: 'El estilo (taberna, moderno…) no se cambia con dinero: lo eliges al traspasar el local a la siguiente categoría. El aspecto de arriba sí se puede cambiar cuando quieras.',
  },
  // Prestigio: «Abrir un nuevo negocio» (js/sim/prestigio.js). La moneda son las estrellas de prestigio (🌟; la ⭐ es la fama).
  prestigio: {
    titulo: 'Prestigio',
    boton: 'Abrir un nuevo negocio',
    listo: '¡Todo listo! Vuelves a empezar con estrellas',
    paraGastar: 'estrellas para gastar',
    resumen: (total, vueltas, dificultad) => `Has ganado <b>🌟 ${total}</b> en total y has abierto <b>${vueltas}</b> ${vueltas === 1 ? 'negocio nuevo' : 'negocios nuevos'}.`
      + (dificultad > 0 ? ` Por las vueltas hechas, todo cuesta un ${dificultad} % más.` : ''),
    siReabres: (n) => `Si reabres ahora ganas <b>🌟 ${n}</b>`,
    desglose: (base, raiz, fama, resenas) => `(${base} de base + ${String(raiz).replace('.', ',')} por lo ingresado en este local`
      + `${fama ? ` + ${String(fama).replace('.', ',')} por tu récord de fama` : ''}${resenas ? ` + ${resenas} por las reseñas` : ''})`,
    comoSube: (monedas, siguiente) => `Con 🪙 ${monedas} más de ingresos en este local ganarías 🌟 ${siguiente}.`,
    enElTope: (tope) => `Ya ganarías el máximo de una vuelta (🌟 ${tope}).`,
    explicacion: 'Cuanto más tardes en reabrir, más estrellas, aunque cada una cuesta más que la anterior.',
    antesDelUltimo: (ultimo) => `Cuando cumplas las misiones del ${ultimo} podrás abrir un nuevo negocio: vuelves a empezar desde un bar, pero con estrellas de prestigio para mejoras que duran para siempre. Cuanto más esperes antes de reabrir, más estrellas.`,
    enhorabuenaListo: 'Ahora puedes seguir haciendo caja o abrir un nuevo negocio (abajo): cuanto más esperes, más estrellas de prestigio.',
    enhorabuenaFalta: 'Cumple sus misiones y podrás abrir un nuevo negocio con estrellas de prestigio (abajo).',
    tituloArbol: 'Mejoras permanentes',
    notaArbol: 'Se compran con estrellas de prestigio y valen para todos tus locales, también después de abrir un negocio nuevo.',
    tituloDesbloqueos: 'Lo que desbloquea el prestigio',
    objetoTienda: 'decoración exclusiva de la Tienda',
    opcionAspecto: 'en Tienda → Aspecto',
    conEstrellas: (n) => `con 🌟 ${n} ganadas en total`,
    conVueltas: (n) => (n === 1 ? 'al abrir tu primer negocio nuevo' : `al abrir ${n} negocios nuevos`),
    siguiente: 'siguiente',
    ahora: 'Ahora',
    mejorar: 'Mejorar',
    exclusivo: 'Prestigio',
    cerroCon: (n) => `cerrado con 🌟 ${n}`,
    novedad: (nombre, vueltas) => `${nombre} ha abierto un negocio nuevo y vuelve a empezar con estrellas de prestigio${vueltas > 1 ? ` (ya van ${vueltas})` : ''}.`,
    etiquetaCalle: (total, vueltas) => `Prestigio: ${total} estrellas ganadas · ${vueltas} ${vueltas === 1 ? 'negocio nuevo' : 'negocios nuevos'}`,
    hud: (n) => `Estrellas de prestigio para gastar: ${n}. Pulsa para ver el prestigio.`,
    exito: (n, nombre) => `🌟 ¡Has abierto un negocio nuevo! Ganas ${n} ${n === 1 ? 'estrella' : 'estrellas'} de prestigio y vuelves a empezar en ${nombre}.`,
    exitoMejora: (nombre, nivel) => `🌟 Mejora permanente: ${nombre} (nivel ${nivel}).`,
    avisoListo: '🌟 ¡Misiones del lujo completas! Ya puedes abrir un nuevo negocio (pestaña Misiones).',
    avisoListoCorto: '🌟 ¡Ya puedes abrir un nuevo negocio!',
  },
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
