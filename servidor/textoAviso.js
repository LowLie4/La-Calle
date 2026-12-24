// Avisos (notificaciones): tipos, textos, horario de silencio y filtro. JavaScript puro, sin DOM ni base de datos: lo usan el
// navegador (js/avisos, avisos con el juego abierto) y la función Edge (servidor/avisos.js, Web Push), así dicen lo mismo.
// Diseño y porqués, en docs/avisos.md.
//
// Un suceso es { tipo, que, n?, dato? }: `que` elige el texto dentro del tipo. Ninguno dice quién lo ha hecho ni lo que ha escrito:
// un aviso se ve en la pantalla bloqueada, y quien gasta una broma es anónimo.

const MINUTO = 60000;

/**
 * push: ¿lo manda también el servidor con el juego cerrado?; espera: ms entre dos avisos de este tipo; abrir: pestaña que abre
 * al pulsarlo ('arreglo': el diálogo de arreglar la broma); vida: segundos que el servicio de push lo guarda si el aparato está apagado;
 * textos: { que: [título, texto] }, de menos a más importante (con varios a la vez manda el más importante).
 */
export const TIPOS_AVISO = {
  broma: {
    icono: '😈', nombre: 'Bromas', detalle: 'Te han gastado una o tu alarma la ha parado', push: true, espera: 5 * MINUTO, vida: 1800, abrir: 'arreglo',
    textos: {
      alarma: ['Tu alarma ha saltado', 'Ha parado una broma antes de que hiciera nada.'],
      broma: ['Te han gastado una broma', 'Alguien ha hecho de las suyas en tu local. Entra a arreglarlo.'],
    },
  },
  libre: {
    icono: '✨', nombre: 'Broma arreglada', detalle: 'Un vecino te ha echado una mano o la broma se ha acabado', push: true, espera: 5 * MINUTO, vida: 3600, abrir: 'local',
    textos: {
      fin: ['Tu local está libre', 'La broma se ha acabado: todo vuelve a funcionar como siempre.'],
      ayuda: ['Te han echado una mano', 'Un vecino ha arreglado la broma: tu local vuelve a funcionar como siempre.'],
    },
  },
  alianza: {
    icono: '🤝', nombre: 'Alianzas y vecinos', detalle: 'Propuestas, respuestas y recomendaciones', push: true, espera: 5 * MINUTO, vida: 14400, abrir: 'calle',
    textos: {
      rechazada: ['No ha podido ser', 'Tu propuesta de alianza no ha salido adelante.'],
      recomendado: ['Te han recomendado', 'Un vecino habla bien de tu local: vendrá más gente un rato.'],
      rota: ['Se acaba tu alianza', 'Tu aliado ha decidido seguir por su cuenta.'],
      aceptada: ['¡Alianza aceptada!', 'Ya sois aliados: los dos atraéis a más clientes.'],
      propuesta: ['Te proponen una alianza', 'Un vecino quiere ser tu aliado. ¿Aceptas?'],
    },
  },
  chat: {
    icono: '🗨️', nombre: 'Chat de la calle', detalle: 'Mensajes nuevos de tus amigos', push: true, espera: 10 * MINUTO, vida: 14400, abrir: 'chat',
    textos: {
      mensajes: ['Hay mensajes en tu calle', 'Tus vecinos han escrito en el chat.'],
    },
  },
  misiones: {
    icono: '🎯', nombre: 'Misiones y categoría', detalle: 'Misión cumplida, premios por cobrar o ya puedes subir', push: false, espera: 60 * MINUTO, abrir: 'misiones',
    textos: {
      diaria: ['Premio por cobrar', 'Has completado una misión diaria: pasa a por tu premio.'],
      mision: ['Misión cumplida', 'Has completado una misión de tu categoría.'],
      subir: ['¡Ya puedes subir de categoría!', 'Has cumplido todas las misiones: tu próximo local te espera.'],
      prestigio: ['¡Ya puedes abrir otro negocio!', 'Has cumplido todas las misiones: elige tu próxima apertura.'],
    },
  },
  local: {
    icono: '🏪', nombre: 'Mi local', detalle: 'Ha cerrado porque llevas mucho sin pasar', push: false, espera: 60 * MINUTO, abrir: 'local',
    textos: {
      cerrado: ['Tu local ha cerrado', 'Llevas mucho tiempo fuera. Entra y vuelve a abrir sus puertas.'],
    },
  },
};
export const IDS_AVISO = Object.keys(TIPOS_AVISO);
export const IDS_AVISO_PUSH = IDS_AVISO.filter((id) => TIPOS_AVISO[id].push);

/** 23:00–08:00, en minutos desde medianoche. */
export const SILENCIO_POR_DEFECTO = Object.freeze({ activo: true, desde: 23 * 60, hasta: 8 * 60 });

export const minutoValido = (m) => Number.isInteger(m) && m >= 0 && m < 1440;

/** ¿Cae el minuto del día dentro del silencio? Puede cruzar la medianoche. Con las dos horas iguales no hay silencio. */
export function enSilencio(minuto, silencio) {
  if (!silencio || silencio.activo === false || !minutoValido(silencio.desde) || !minutoValido(silencio.hasta)) return false;
  const { desde, hasta } = silencio;
  return desde <= hasta ? minuto >= desde && minuto < hasta : minuto >= desde || minuto < hasta;
}

/** Minuto del día en una zona horaria («Europe/Madrid»), con sus cambios de hora. Una zona que no exista cuenta como UTC. */
export function minutoEnZona(ms, zona) {
  const partes = (timeZone) => new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms));
  let lista;
  try { lista = partes(zona || 'UTC'); } catch { lista = partes('UTC'); }
  const valor = (tipo) => Number(lista.find((p) => p.type === tipo)?.value ?? 0);
  return valor('hour') * 60 + valor('minute');
}

/** ¿Quiere avisos de este tipo a esta hora? minuto: el del día, en la hora de quien lo recibe. */
export function quiereAviso(tipo, minuto, { apagados = [], silencio = null } = {}) {
  return Object.hasOwn(TIPOS_AVISO, tipo) && !apagados.includes(tipo) && !enSilencio(minuto, silencio);
}

/**
 * El aviso que resume uno o varios sucesos DEL MISMO tipo: { tipo, titulo, texto, abrir }, o null si no hay ninguno que se
 * conozca. Con varios, cuenta el más importante (el último, si empatan) y dice cuántos más hay (en el chat, cuántos mensajes).
 */
export function componerAviso(sucesos) {
  const validos = sucesos.filter((s) => Object.hasOwn(TIPOS_AVISO, s?.tipo) && Object.hasOwn(TIPOS_AVISO[s.tipo].textos, s.que));
  if (!validos.length) return null;
  const { tipo } = validos[0];
  const { icono, textos, abrir } = TIPOS_AVISO[tipo];
  const rango = Object.keys(textos);
  const principal = validos.reduce((a, b) => (rango.indexOf(b.que) >= rango.indexOf(a.que) ? b : a));
  let [titulo, texto] = textos[principal.que];
  if (tipo === 'chat') {
    const n = validos.reduce((a, s) => a + (s.n ?? 0), 0); // el servidor no los cuenta: sin número, el texto general
    if (n > 0) texto = n === 1 ? 'Tienes 1 mensaje nuevo.' : `Tienes ${n} mensajes nuevos.`;
  } else {
    if (principal.que === 'subir' && principal.dato) texto = `Has cumplido todas las misiones: te espera ${principal.dato}.`;
    const mas = validos.length - 1;
    if (mas > 0) texto += mas === 1 ? ' Y otra novedad más.' : ` Y otras ${mas} novedades.`;
  }
  return { tipo, titulo: `${icono} ${titulo}`, texto, abrir };
}

/** Misma etiqueta siempre para el mismo tipo: el aviso nuevo sustituye al anterior (también entre los locales y los del servidor). */
export const etiquetaAviso = (tipo) => `la-calle-${tipo}`;
