// Textos de los sabotajes para la interfaz (docs/sabotaje.md, secciones 6.1 a 6.3). Sin DOM: solo devuelve textos y datos,
// así que se puede probar sin navegador. La simulación (js/sim/sabotajes.js) guarda ids y números; aquí se resuelven.
//
// Tono siempre de broma: nunca «ataque», «enemigo» ni «daño». Y anónimos: ningún texto dice quién ha sido, salvo los
// que reciben el dato `de` (que solo existe en el local de quien tenía cámara de seguridad).
import {
  SABOTAJES, IDS_SABOTAJES, ESPERA_REGLA, MAX_ENVIADOS, VENTANA, MALA_FAMA_VETO, MALA_FAMA_SUMA, MALA_FAMA_BAJA,
  RAZON_MAXIMA,
} from '../sim/datos/sabotajes.js';
import { MS_POR_INTERVALO } from '../sim/tiempo.js';
import { anfitrionDe } from '../sim/anfitrion.js';
import { formatearMonedas } from '../formato.js';

/**
 * Lo que la interfaz sabe de cada sabotaje, además del catálogo de la simulación.
 *  listo:    ¿se ofrece ya en el diálogo? Desde S4 están los diez (cada uno con su minijuego de arreglo y su efecto en 3D).
 *  grupo:    en qué apartado del diálogo se agrupa: 'fachada' | 'sala' | 'papeleo' (T.sabotaje.dialogo.grupos).
 *  iconoArreglo, jugar: el icono y el texto del botón para arreglarlo jugando; sonidoLlegada: el efecto con el que llega el aviso.
 *  victima:  lo que lee la víctima en su aviso (anónimo).
 *  novedad:  lo que lee el resto de la calle en las novedades.
 *  arreglo:  cómo se quita (jugando al minijuego o pagando).
 *  sinGracia: por qué «Aquí no tendría gracia» en ese sabotaje.
 */
export const CATALOGO_UI = {
  mancha: {
    listo: true,
    grupo: 'fachada',
    iconoArreglo: '🧽',
    jugar: '🧽 Limpiar jugando',
    sonidoLlegada: 'risita',
    victima: 'Alguien ha pintado tu fachada',
    novedad: (n) => `La fachada de ${n} ha amanecido pintada.`,
    arreglo: 'Se limpia con agua y cepillo.',
  },
  resena_falsa: {
    listo: true,
    grupo: 'papeleo',
    iconoArreglo: '🗣️',
    jugar: '🗣️ Desmentirla jugando',
    sonidoLlegada: 'risita',
    victima: 'Alguien ha publicado una reseña falsa sobre tu local',
    novedad: (n) => `${n} ha recibido una reseña muy sospechosa.`,
    arreglo: 'Se desmiente: derecho de réplica.',
  },
  moscas: {
    listo: true,
    grupo: 'sala',
    iconoArreglo: '🪰',
    jugar: '🪰 Espantar jugando',
    sonidoLlegada: 'zumbido',
    victima: 'Alguien ha soltado un bote de moscas en tu sala',
    novedad: (n) => `Hay moscas de más en el local de ${n}.`,
    arreglo: 'Se espantan a manotazos.',
  },
  basura: {
    listo: true,
    grupo: 'fachada',
    iconoArreglo: '🗑️',
    jugar: '🧹 Recoger jugando',
    sonidoLlegada: 'risita',
    victima: 'Alguien ha dejado basura en tu puerta',
    novedad: (n) => `Alguien ha dejado bolsas de basura en la puerta de ${n}.`,
    arreglo: 'Se recoge y se friega la acera.',
  },
  palomas: {
    listo: true,
    grupo: 'fachada',
    iconoArreglo: '🕊️',
    jugar: '🕊️ Espantar jugando',
    sonidoLlegada: 'aleteo',
    victima: 'Alguien ha llenado tu terraza de pan para las palomas',
    novedad: (n) => `Las palomas han tomado la terraza de ${n}.`,
    arreglo: 'Se espantan con una escoba.',
    sinGracia: 'No tiene terraza.',
  },
  reserva_fantasma: {
    listo: true,
    grupo: 'sala',
    iconoArreglo: '📒',
    jugar: '📒 Tachar jugando',
    sonidoLlegada: 'risita',
    victima: 'Alguien ha hecho reservas a nombre de nadie',
    novedad: (n) => `${n} tiene mesas reservadas a nombre de nadie.`,
    arreglo: 'Se tachan las reservas falsas.',
  },
  proveedor: {
    listo: true,
    grupo: 'papeleo',
    iconoArreglo: '🛞',
    jugar: '🛞 Cambiar la rueda',
    sonidoLlegada: 'pinchazo',
    victima: 'Alguien ha pinchado la furgoneta de tu proveedor',
    novedad: (n) => `La furgoneta del proveedor de ${n} ha amanecido con una rueda pinchada.`,
    arreglo: 'Se cambia la rueda.',
  },
  apagon: {
    listo: true,
    grupo: 'sala',
    iconoArreglo: '💡',
    jugar: '💡 Conectar jugando',
    sonidoLlegada: 'chispa',
    victima: 'Alguien ha quitado los fusibles de tu local',
    novedad: (n) => `Se han ido los plomos en el local de ${n}.`,
    arreglo: 'Se vuelven a conectar los cables.',
    sinGracia: 'El apagón solo luce entre las 20:30 y las 22:30.',
  },
  ruido: {
    listo: true,
    grupo: 'fachada',
    iconoArreglo: '📢',
    jugar: '📢 Bajar el volumen',
    sonidoLlegada: 'risita',
    victima: 'Alguien ha puesto una charanga a todo volumen frente a tu puerta',
    novedad: (n) => `Una charanga ha montado un concierto frente al local de ${n}.`,
    arreglo: 'Se baja el volumen.',
  },
  inspeccion: {
    listo: true,
    grupo: 'sala',
    iconoArreglo: '📋',
    jugar: '📋 Presentar papeles',
    sonidoLlegada: 'risita',
    victima: 'Alguien ha avisado a sanidad para que inspeccione tu local',
    novedad: (n) => `Sanidad ha pasado a inspeccionar el local de ${n}.`,
    arreglo: 'Se presentan los papeles en regla.',
  },
};

/** Apartados del diálogo, en orden. */
export const GRUPOS_SABOTAJES = ['fachada', 'sala', 'papeleo'];

/** Ids de los sabotajes que se ofrecen hoy en el diálogo, en el orden del catálogo. */
export const IDS_SABOTAJES_LISTOS = IDS_SABOTAJES.filter((id) => CATALOGO_UI[id]?.listo === true);

/** Datos de interfaz de un sabotaje, o null si el id no existe (los ids raros no rompen nada). */
export function datosUi(id) {
  return typeof id === 'string' && Object.hasOwn(CATALOGO_UI, id) && Object.hasOwn(SABOTAJES, id)
    ? { ...SABOTAJES[id], ...CATALOGO_UI[id] } : null;
}

// ---------- Tiempos ----------

/** Tiempo real que dura una cantidad de intervalos, sin segundos sueltos: «45 s», «2,5 min», «30 min», «1 h». */
export function duracionReal(intervalos) {
  const s = Math.max(0, Math.round((intervalos * MS_POR_INTERVALO) / 1000));
  if (s < 60) return `${s} s`;
  const num = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
  const min = s / 60;
  return min < 60 ? `${num(min)} min` : `${num(min / 60)} h`;
}

/** Cuenta atrás «m:ss» de unos milisegundos (nunca negativa). */
export function cuentaAtras(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ---------- Por qué no se puede ----------

/**
 * Los motivos que devuelve motivoNoSabotear (js/sim/sabotajes.js), con un icono y una explicación más larga.
 * `tipo` es estable (para el estilo y las pruebas); `texto` es lo que se enseña y casi siempre el del motor.
 */
const MOTIVOS = [
  { tipo: 'inexistente', icono: '❓', coincide: /^Ese (sabotaje|local) no existe\.$/, ayuda: 'Eso ya no está en la calle.' },
  {
    tipo: 'comercio', icono: '🏪', coincide: /^(Los comercios no entran en las bromas de la calle|Desde un comercio no se gastan bromas)\.$/,
    ayuda: 'Las bromas solo se gastan entre restaurantes: los comercios ni las reciben ni las hacen.',
  },
  {
    tipo: 'solo_jugadores', icono: '🤖', coincide: /^Solo se puede gastar una broma a otro jugador\.$/,
    ayuda: 'Las bromas son entre personas: los vecinos automáticos ni las hacen ni las reciben, y a ti mismo no te las puedes gastar.',
  },
  {
    tipo: 'regla', icono: '🚫', coincide: /^En esta calle no se permiten sabotajes\.$/,
    ayuda: 'El anfitrión de la calle los tiene apagados. Solo él puede permitirlos (pestaña Calle).',
  },
  {
    tipo: 'aliados', icono: '🤝', coincide: /^Sois aliados: entre vosotros no hay bromas\.$/,
    ayuda: 'Mientras dure la alianza no podéis gastaros bromas. Se rompe desde «Buen vecino», y tarda un día de juego en acabar.',
  },
  {
    tipo: 'ausente', icono: '💤', coincide: /^Ahora no está: sería jugar sucio\.$/,
    ayuda: 'No se le puede gastar una broma a quien no está jugando. Cuando vuelva, podrás.',
  },
  {
    tipo: 'ocupado', icono: '🧽', coincide: /^Ya tiene bastante con lo que tiene\.$/,
    ayuda: 'Solo puede tener una broma a la vez: espera a que la arregle o caduque.',
  },
  {
    tipo: 'protegido', icono: '🛡️', coincide: /^Está sobre aviso: prueba más tarde\.$/,
    ayuda: 'Acaba de llegar a la calle, tiene un vigilante, está protegido tras una broma o ya ha recibido las que se permiten en media hora.',
  },
  { tipo: 'deudas', icono: '💸', coincide: /^Bastante tiene ya con sus deudas\.$/, ayuda: 'No se le gasta una broma a quien debe dinero.' },
  {
    tipo: 'tamano', icono: '⚖️', coincide: /^Es un local mucho más pequeño que el tuyo\.$/,
    ayuda: `Para que los grandes no se metan con los pequeños, el otro tiene que ingresar al menos 1/${RAZON_MAXIMA} de lo que ingresas tú.`,
  },
  {
    tipo: 'tu_vigilante', icono: '💂', coincide: /^Con vigilante en la puerta no puedes hacer gamberradas\.$/,
    ayuda: 'Tu vigilante te protege, pero mientras esté contigo tú tampoco puedes gastar bromas.',
  },
  {
    tipo: 'mala_fama', icono: '😈', coincide: /^Todo el barrio te vigila\.$/,
    ayuda: `Con ${MALA_FAMA_VETO} puntos de mala fama o más no puedes gastar bromas. Baja sola: 1 punto cada ${Math.round((MALA_FAMA_BAJA * MS_POR_INTERVALO) / 1000)} s.`,
  },
  {
    tipo: 'espera', icono: '⏳', coincide: /^Tienes que esperar \d+ min\.$/,
    ayuda: `Hay un tiempo mínimo entre tus bromas, y no se repite la misma ni a la misma persona enseguida. Como mucho ${MAX_ENVIADOS} cada ${duracionReal(VENTANA)}.`,
  },
  { tipo: 'sin_gracia', icono: '🤷', coincide: /^Aquí no tendría gracia\.$/, ayuda: 'Ahora mismo esa broma no tendría efecto en ese local.' },
  { tipo: 'dinero', icono: '🪙', coincide: /^No tienes dinero suficiente\.$/, ayuda: 'Ahorra un poco: gastar una broma cuesta dinero y no se devuelve.' },
  {
    tipo: 'tarde', icono: '📶', coincide: /^(La broma ha llegado tarde: inténtalo otra vez\.|Ahora no se puede gastar una broma\.)$/,
    ayuda: 'Inténtalo de nuevo en un momento.',
  },
];

/** Motivos que pone la propia interfaz, antes de preguntarle al motor. */
export const MOTIVOS_UI = {
  sinRed: 'Sin conexión: no se puede gastar una broma ahora.',
  servidorAntiguo: 'El servidor aún no se ha actualizado: las bromas todavía no funcionan aquí.',
};

/**
 * Explica lo que devuelve motivoNoSabotear (o un motivo de la interfaz): { tipo, icono, texto, ayuda }. Un motivo
 * desconocido no rompe nada: sale tal cual, con el icono genérico.
 */
export function explicarMotivo(motivo, { sabotaje = null } = {}) {
  const texto = String(motivo ?? '');
  if (texto === MOTIVOS_UI.sinRed) return { tipo: 'sin_red', icono: '📶', texto, ayuda: 'Tus bromas viajan por el servidor: espera a tener conexión.' };
  if (texto === MOTIVOS_UI.servidorAntiguo) return { tipo: 'servidor_antiguo', icono: 'ℹ️', texto, ayuda: 'Hay que esperar a que se actualice el servidor.' };
  const m = MOTIVOS.find((x) => x.coincide.test(texto));
  if (!m) return { tipo: 'otro', icono: '🔒', texto, ayuda: '' };
  const detalle = m.tipo === 'sin_gracia' ? CATALOGO_UI[sabotaje]?.sinGracia : null;
  return { tipo: m.tipo, icono: m.icono, texto, ayuda: detalle ?? m.ayuda };
}

/** Los motivos que puede devolver el motor, para las pruebas (cada uno tiene que tener explicación). */
export const TIPOS_DE_MOTIVO = MOTIVOS.map((m) => m.tipo);

// ---------- Regla de la calle ----------

/**
 * Estado de la regla «Permitir sabotajes» para el jugador: quién manda (el anfitrión, js/sim/anfitrion.js), si está
 * encendida y, si se apagó hace poco, cuánto falta para poder volver a encenderla.
 */
export function estadoRegla(estado, intervalo = estado?.intervalo ?? 0) {
  const regla = estado?.barrio?.sabotaje ?? {};
  const activo = regla.activo === true;
  const cambio = Number.isInteger(regla.cambio) ? regla.cambio : null;
  const faltan = !activo && cambio !== null ? Math.max(0, ESPERA_REGLA - (intervalo - cambio)) : 0;
  const quien = anfitrionDe(estado);
  const esAnfitrion = estado?.jugador === quien;
  return {
    activo,
    esAnfitrion,
    anfitrion: estado?.locales?.[quien]?.nombre ?? 'El anfitrión',
    faltan, // intervalos hasta poder volver a encenderla
    espera: faltan > 0 ? duracionReal(faltan) : null,
    puedeCambiar: esAnfitrion && (activo || faltan === 0),
    // Lo que haría el interruptor al pulsarlo.
    siguiente: !activo,
  };
}

// ---------- Resultados y finales ----------

/** Cómo acabó un sabotaje que recibiste (campo `como`), en pasado y en tono suave. */
export const TEXTOS_FINAL = {
  limpio: 'Limpiado',
  perfecto: 'Limpiado a la perfección',
  pagado: 'Arreglado pagando',
  tiempo: 'Caducó solo',
  frustrado: 'Frustrado por la alarma',
  retirado: 'Retirado',
};

export function textoFinal(como) {
  return Object.hasOwn(TEXTOS_FINAL, como) ? TEXTOS_FINAL[como] : 'Terminó';
}

/**
 * Lo que lee quien acaba de gastar una broma, según lo apuntado en su `enviados` (resultado: 'hecho' | 'frustrado' |
 * 'pillado', y `pillado: true` si además lo grabó la cámara aunque la alarma frustrase la broma).
 * Devuelve { tipo, icono, titulo, detalle }.
 */
export function textoResultado(envio, nombre) {
  if (!envio) return { tipo: 'nada', icono: '❔', titulo: 'No se sabe cómo ha ido.', detalle: '' };
  const dinero = `Has gastado 🪙 ${formatearMonedas(envio.coste)}.`;
  const grabado = envio.pillado === true || envio.resultado === 'pillado';
  if (envio.resultado === 'frustrado') {
    return {
      tipo: grabado ? 'frustrado_pillado' : 'frustrado', icono: '🚨', titulo: `¡Ha saltado la alarma de ${nombre}!`,
      detalle: `La broma se ha frustrado y has pagado igual. ${dinero}${grabado ? ' Además, la cámara te ha grabado: sabrá que has sido tú y ganas mala fama.' : ' No sabe quién ha sido.'}`,
    };
  }
  if (grabado) {
    return {
      tipo: 'pillado', icono: '📹', titulo: `¡Te ha pillado la cámara de ${nombre}!`,
      detalle: `La broma está hecha, pero sabrá que has sido tú y ganas ${MALA_FAMA_SUMA} puntos de mala fama (con 60 no podrías gastar más). Podrá devolvértela a mitad de precio. ${dinero}`,
    };
  }
  return {
    tipo: 'hecho', icono: '😈', titulo: `¡Hecho! Le has gastado una broma a ${nombre}.`,
    detalle: `No sabrá que has sido tú. ${dinero}`,
  };
}

/** Lo que cuesta, en una línea, para el botón de un sabotaje del diálogo: «🪙 12,00». */
export const textoPrecio = (centimos) => `🪙 ${formatearMonedas(centimos)}`;

// ---------- Novedades de la calle (js/sim/bots.js, anotar) ----------

/**
 * Texto de una novedad de sabotaje o de regla, o null si la entrada no es de esos tipos. `nombre` es el local de la
 * entrada: el de la víctima (sabotaje y sabotaje_frustrado) o el del anfitrión (regla_sabotajes). Nunca dice quién ha sido.
 */
export function textoNovedadSabotaje(r, nombre) {
  if (r?.tipo === 'sabotaje') {
    const d = datosUi(r.id);
    return d ? d.novedad(nombre) : `${nombre} ha recibido una broma.`;
  }
  if (r?.tipo === 'sabotaje_frustrado') return `La alarma de ${nombre} ha frustrado una gamberrada.`;
  if (r?.tipo === 'regla_sabotajes') {
    return r.id === 'si'
      ? `El anfitrión (${nombre}) permite los sabotajes en la calle.`
      : `El anfitrión (${nombre}) ha acabado con los sabotajes: se acabaron las gamberradas.`;
  }
  return null;
}

/** ¿Es una entrada del registro de las que cuentan algo de los sabotajes? */
export const esNovedadSabotaje = (r) => r?.tipo === 'sabotaje' || r?.tipo === 'sabotaje_frustrado' || r?.tipo === 'regla_sabotajes';
