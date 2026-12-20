// Textos de las reseñas de los clientes (la simulación, js/sim/resenas.js, solo guarda ids: aquí se resuelven).
// Tono de reseña de Google en español de España: las malas, con humor suave; las buenas, variadas. Nombres y
// sitios inventados, sin marcas reales ni nada ofensivo.
//
// `frase` y `autor` son enteros de 0 a VARIANTES − 1: se usan con el resto de la división por el tamaño del banco,
// así que cualquier id resuelve (si se añaden frases, alguna reseña antigua puede cambiar de texto; da igual).
import { CAUSAS_QUEJA } from '../sim/resenas.js';

export const FRASES = {
  precio: [
    'La comida bien, pero al ver la cuenta casi me tengo que sentar otra vez.',
    'Rico, sí. ¿Tanto? No. Pedí un bocadillo, no la hipoteca.',
    'Para lo que es, caro. Mi cartera todavía no me habla.',
    'Buen sitio para una ocasión especial… como cobrar la paga extra.',
    'Las raciones, normalitas; los precios, de restaurante con vistas al mar. Y no hay mar.',
    'Volveré cuando me toque la lotería del barrio.',
    'Todo correcto hasta que llegó la cuenta. Ahí ya no tanto.',
    'Me cobraron hasta la sonrisa del camarero. Bonita sonrisa, eso sí.',
  ],
  espera: [
    'Tardaron tanto que me dio tiempo a leerme la carta tres veces y a aprendérmela.',
    'Llegué con hambre de desayuno y me fui con hambre de cena.',
    'El camarero, muy majo, cuando por fin lo vimos.',
    'Pedí unas bravas y creo que las estaban plantando.',
    'Esperamos tanto que en la mesa de al lado celebraron dos cumpleaños.',
    'La comida bien, pero hay que venir sin prisa. Mucha, mucha sin prisa.',
    'Más cola que en la ventanilla del ayuntamiento un lunes.',
    'Me salió barba esperando el segundo plato. Y no tenía.',
  ],
  agobio: [
    'Las mesas tan juntas que acabé probando el postre del vecino.',
    'Muy acogedor, demasiado: el codo del de al lado y yo ya somos amigos.',
    'Para levantarte al baño hay que pedir permiso a tres mesas.',
    'Mucho ruido y muy apretados. Me enteré de toda la vida de la mesa de al lado.',
    'Es más fácil aparcar en el centro que encontrar hueco para la chaqueta.',
    'Si respiras hondo, mueves dos sillas.',
    'Agobio total a la hora punta. Comí con los codos pegados al cuerpo.',
  ],
  calidad: [
    'La tortilla tenía más dudas que patatas.',
    'Normalita tirando a olvidable. Comida de «bueno, vale».',
    'La ensalada parecía triste. Yo también, al acabarla.',
    'Bien de cantidad, flojo de sabor. Le faltaba alegría.',
    'Pedí lo de la casa y creo que era de la casa de al lado.',
    'Se nota que la cocina va justita. Un poco de cariño no vendría mal.',
    'Ni fu ni fa. Mi abuela lo hace mejor, y eso que no cocina.',
  ],
  limpieza: [
    'Tuvimos que esperar a que fregaran platos para poder comer.',
    'Las mesas se quedaban sin recoger un buen rato. Migas por todas partes.',
    'Me trajeron el vaso aún mojado. Por lo menos estaba limpio… creo.',
    'Faltaban platos limpios y la cosa se notaba en todo.',
    'La mesa tenía restos del cliente anterior. Y quizá del anterior a ese.',
    'En la cocina no daban abasto fregando. Contratad a alguien, por favor.',
  ],
  gracia: [
    'Vine por el wifi, me quedé por las croquetas. No sé ni la contraseña.',
    'Mi perro se quedó en la puerta mirando con una cara… le traje una servilleta de recuerdo.',
    'Le pregunté al camarero qué me recomendaba y me recomendó volver mañana. Lo pensaré.',
    'Cinco estrellas para la silla del fondo, la más cómoda del barrio.',
    'Fui a pedir la cuenta y acabé contándole mi vida al camarero. Un psicólogo con delantal.',
    'Mi suegra no se quejó de nada. Esto es histórico. Reseña obligada.',
    'El gato de la calle nos miró todo el rato. Creo que también quería probar el pescado.',
    'Entré a preguntar por una calle y salí habiendo comido tres platos.',
    'He venido tantas veces que ya me saludan por mi nombre. Me llamo Paco, para el que lo pregunte.',
  ],
  todoBien: [
    '¡Todo buenísimo! Volveremos seguro.',
    'Trato de diez, comida rica y precio justo. ¿Qué más se puede pedir?',
    'Descubrimiento del año. El postre, de quitarse el sombrero.',
    'Un sitio de los de toda la vida, pero mejor. Muy recomendable.',
    'Rápidos, amables y todo riquísimo. Ya tenemos sitio fijo para los domingos.',
    'Comida casera de verdad. Me sentí como en casa, pero sin fregar.',
    'Ambiente agradable y la cocina, un espectáculo. Repetiremos.',
    'Pedimos de todo y no falló nada. Enhorabuena al equipo.',
  ],
};

// Para las reseñas «todo bien» que se quedan en 3 estrellas o menos: correctas, sin más.
export const FRASES_NORMAL = [
  'Correcto. Ni para tirar cohetes ni para quejarse.',
  'Bien, sin más. Cumple.',
  'Un sitio normal para comer algo rápido.',
  'Está bien, aunque no me ha enamorado.',
  'Lo que esperaba: ni más ni menos.',
  'Aceptable. Quizá vuelva si paso por aquí.',
];

/** Versión corta, para flotar sobre la mesa en 3D. */
export const CORTAS = {
  precio: ['Un poco caro…', 'Qué cuenta…', 'Caro para lo que es'],
  espera: ['Tardaron mucho', 'Cuánta espera…', 'Sin prisa, eh'],
  agobio: ['Muy apretados', 'Qué agobio', 'Ni hueco para el codo'],
  calidad: ['Normalito', 'Le faltaba sabor', 'Ni fu ni fa'],
  limpieza: ['Faltaban platos limpios', 'Mesa sin recoger'],
  gracia: ['¡Viva la silla del fondo!', 'Mi suegra aprueba', 'Vine por el wifi'],
  todoBien: ['¡Riquísimo!', '¡Volveremos!', '¡De diez!', 'Todo genial'],
  normal: ['Correcto', 'Bien, sin más'],
};

export const NOMBRES = [
  'Marta G.', 'Javi R.', 'Lucía M.', 'Paco de la esquina', 'Ana B.', 'Toni P.', 'Carmen L.', 'Un cliente muy hambriento',
  'Sergio V.', 'Nuria F.', 'Rosa la del quiosco', 'Dani C.', 'Pilar S.', 'Andrés T.', 'Irene O.', 'Familia Gómez',
  'Manolo', 'Laura y Pedro', 'Un turista despistado', 'Elena N.', 'Rubén H.', 'Maite A.', 'Iker Z.', 'Bea D.',
  'La pandilla del jueves', 'Óscar E.', 'Sofía K.', 'Alguien con prisa', 'Merche', 'Jorge I.', 'Amparo', 'Un gourmet exigente',
];

/** Consejo para el problema principal (pct: porcentaje de reseñas recientes que se quejan de eso). */
export const CONSEJOS = {
  precio: (pct, extra) => `El ${pct} % se queja del precio: baja un poco la carta${extra ? ` (empieza por ${extra})` : ''}.`,
  espera: (pct, extra) => `El ${pct} % se queja de la espera: ${extra ?? 'contrata otro camarero o mejora la cocina'}.`,
  agobio: (pct) => `El ${pct} % dice que está muy apretado: quita alguna mesa de la sala o amplía el local (Tienda → Obras).`,
  calidad: (pct) => `El ${pct} % dice que la comida es flojita: más cámaras frigoríficas, un jefe de cocina, manteles o recetas de más calidad.`,
  limpieza: (pct) => `El ${pct} % se queja de platos y mesas sin recoger: pon otro fregadero y contrata un friegaplatos.`,
};

/** Qué hacer contra la espera según lo que frena el servicio (limitesCapacidad: mesas, cocina, sala, fregado). */
export const CONSEJO_ESPERA = {
  mesas: 'pon más mesas, que no hay sitio para tanta gente',
  cocina: 'la cocina no da abasto: contrata un cocinero o pon otro fogón',
  sala: 'contrata otro camarero, que la sala no da abasto',
  fregado: 'faltan platos limpios: otro fregadero y un friegaplatos',
};

export const CONTENTOS = 'Tus clientes están contentos: ¡sigue así!';
export const SIN_RESENAS = 'Aún no hay reseñas. Llegarán cuando tus clientes coman y se vayan.';

export const NOMBRES_CAUSA = {
  precio: 'Precio', espera: 'Espera', agobio: 'Agobio', calidad: 'Calidad', limpieza: 'Limpieza', gracia: 'Graciosa', todoBien: 'Contentos',
};
export const ICONOS_CAUSA = {
  precio: '💸', espera: '⏳', agobio: '😵', calidad: '🍳', limpieza: '🧽', gracia: '😄', todoBien: '😊',
};
export { CAUSAS_QUEJA };

const elegir = (lista, id) => lista[((Math.floor(id) % lista.length) + lista.length) % lista.length];

/** Banco de frases de una reseña (las «todo bien» de 3 estrellas o menos usan las de «normal»). */
function bancoDe(r) {
  if (r.causa === 'todoBien' && r.estrellas <= 3) return FRASES_NORMAL;
  return FRASES[r.causa] ?? FRASES_NORMAL;
}

// Reseñas de un día con evento de calle (r.evento): una de cada tres empieza mencionándolo.
export const PREFIJOS_EVENTO = {
  futbol: ['Vinimos a ver el partido.', 'Día de fútbol: el local lleno de bufandas.'],
  lluvia: ['Entramos huyendo de la lluvia.', 'Con el chaparrón que caía, se agradecía un techo.'],
  fiesta: ['En plenas fiestas del barrio.', 'Con la verbena en la calle, aquello era un no parar.'],
  sanidad: ['Coincidimos con la inspección de sanidad, qué nervios.', 'Había un inspector con carpeta mirándolo todo.'],
  calor: ['Con el calor que hacía, solo queríamos algo fresquito.', 'Día de horno en la calle.'],
  turistas: ['Llegamos con el autobús de turistas.', 'De visita en la ciudad, entramos por probar.'],
  mercado: ['Bajamos después del mercado.', 'Día de mercado en la plaza.'],
  critico: ['Dicen que hoy pasaba un crítico por la calle.', 'En la mesa de al lado, un señor tomaba notas en una libreta.'],
};

export function textoResena(r) {
  const texto = elegir(bancoDe(r), r.frase ?? 0);
  const prefijos = r.evento ? PREFIJOS_EVENTO[r.evento] : null;
  if (!prefijos || Math.floor(r.autor ?? 0) % 3 !== 0) return texto;
  return `${elegir(prefijos, Math.floor((r.autor ?? 0) / 3))} ${texto}`;
}

export function autorResena(r) {
  return elegir(NOMBRES, r.autor ?? 0);
}

export function textoCorto(r) {
  const banco = r.causa === 'todoBien' && r.estrellas <= 3 ? CORTAS.normal : CORTAS[r.causa] ?? CORTAS.normal;
  return elegir(banco, r.frase ?? 0);
}

/** Estrellas en texto: ★★★☆☆. */
export function estrellasTexto(n) {
  const k = Math.max(0, Math.min(5, Math.round(n)));
  return '★'.repeat(k) + '☆'.repeat(5 - k);
}

/** Reseña breve para flotar sobre la mesa: «⭐⭐ Tardaron mucho». */
export function resenaBreve(r) {
  return `${'⭐'.repeat(Math.max(1, Math.min(5, r.estrellas)))} ${textoCorto(r)}`;
}
