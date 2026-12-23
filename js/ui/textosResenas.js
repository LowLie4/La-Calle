// Textos de las reseñas de los clientes (la simulación, js/sim/resenas.js, solo guarda ids: aquí se resuelven).
// Tono de reseña de Google en español de España: las malas, con humor suave; las buenas, variadas. Nombres y
// sitios inventados, sin marcas reales ni nada ofensivo.
//
// `frase` y `autor` son enteros de 0 a VARIANTES − 1: se usan con el resto de la división por el tamaño del banco,
// así que cualquier id resuelve (si se añaden frases, alguna reseña antigua puede cambiar de texto; da igual).
import { CAUSAS_QUEJA } from '../sim/resenas.js';
import { nombreCausaDe, iconoCausaDe } from './negocio.js';
import { personajeDe, textoResenaEspecial } from './textosEspeciales.js';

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
    'Pagué más por el café que por el sueño de toda la semana.',
    'El menú trae precios con tantos ceros que pensé que era el teléfono.',
    'Rico, pero cada bocado lo siento en la cuenta corriente.',
    'Si lo llego a saber, me traigo el táper de casa y ahorro.',
    'Han descubierto que la sal también se cobra. Genial el invento.',
    'Mi cartera ha pedido el libro de reclamaciones.',
    'Un plato bonito, de esos que se pagan con la vista… y con el sueldo.',
    'Calidad-precio: mucho precio, bastante calidad, poca relación.',
    'Fui a por un menú barato y salí con un préstamo.',
    'Cobran la ración como si cada croqueta llevara trufa.',
    'Que conste: estaba bueno. Que conste también: lo pagué dos veces.',
    'Hasta el pan lo contaron dos veces. Bonita matemática.',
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
    'Pedimos con luz del día y comimos con farolas.',
    'Vi pasar al mismo camarero cuatro veces. Cada vez, con cara de «ahora vuelvo».',
    'La mesa de al lado pidió después y comió antes. No lo olvido.',
    'Llevaba tanto esperando que empecé a hacer amigos en la cola.',
    'Pedí «algo rápido» y casi se lo toman como un reto.',
    'Mi café llegó frío porque nació hace una hora.',
    'Me dio tiempo a resolver el crucigrama entero. Y el de mi vecino.',
    'No tengo prisa, pero mi estómago sí, y es el que firma esta reseña.',
    'Entre el primero y el segundo cambió la estación.',
    'Cocina lenta, ¿verdad? Si es a propósito, que lo pongan en la carta.',
    'El camarero me saludó al llegar y me despidió al salir. En medio, silencio.',
    'Tanta espera que ya conozco a los nietos de la mesa del fondo.',
  ],
  agobio: [
    'Las mesas tan juntas que acabé probando el postre del vecino.',
    'Muy acogedor, demasiado: el codo del de al lado y yo ya somos amigos.',
    'Para levantarte al baño hay que pedir permiso a tres mesas.',
    'Mucho ruido y muy apretados. Me enteré de toda la vida de la mesa de al lado.',
    'Es más fácil aparcar en el centro que encontrar hueco para la chaqueta.',
    'Si respiras hondo, mueves dos sillas.',
    'Agobio total a la hora punta. Comí con los codos pegados al cuerpo.',
    'Vino la sala entera a la vez y nos quedamos todos en modo sardina.',
    'Cada vez que alguien abría la puerta, me lo notaba en la nuca.',
    'Para llegar a mi mesa hice un slalom con bandeja incluida.',
    'Más gente que en las rebajas. Y yo solo quería una tortilla.',
    'Comí en estéreo: la conversación de la izquierda y la de la derecha.',
    'No cabe ni un alfiler, y menos mi bolso.',
    'Había tanta gente que el eco ya se había hecho amigo mío.',
    'Si estornudo, se entera todo el local. Y se enteró.',
    'Local lleno hasta la bandera. Ambientazo, pero nos faltó el aire.',
    'La hora punta aquí es un deporte de contacto.',
    'Me senté tan cerca de la barra que casi me piden la comanda a mí.',
    'Mesa para dos… con silla prestada y codo ajeno.',
  ],
  calidad: [
    'La tortilla tenía más dudas que patatas.',
    'Normalita tirando a olvidable. Comida de «bueno, vale».',
    'La ensalada parecía triste. Yo también, al acabarla.',
    'Bien de cantidad, flojo de sabor. Le faltaba alegría.',
    'Pedí lo de la casa y creo que era de la casa de al lado.',
    'Se nota que la cocina va justita. Un poco de cariño no vendría mal.',
    'Ni fu ni fa. Mi abuela lo hace mejor, y eso que no cocina.',
    'Insípido, como si el plato hubiera oído hablar de la sal por la tele.',
    'El pescado, bien; la sorpresa, que no era el que pedí.',
    'Las patatas, tristes. El plato entero, resignado.',
    'La salsa tenía mucha personalidad: ninguna.',
    'Pedí algo casero y llegó algo de catálogo.',
    'Cantidad, bien. Sabor, buscándolo todavía.',
    'El arroz estaba pasado y yo también, tras esperar.',
    'Le faltó punto, le faltó sal y le faltó alma.',
    'Estaba comestible. Pongo «comestible» como elogio máximo.',
    'La carne dura como una promesa electoral.',
    'La cocina tiene potencial; ahora mismo está de vacaciones.',
    'Platos que se olvidan antes de salir por la puerta.',
  ],
  limpieza: [
    'Tuvimos que esperar a que fregaran platos para poder comer.',
    'Las mesas se quedaban sin recoger un buen rato. Migas por todas partes.',
    'Me trajeron el vaso aún mojado. Por lo menos estaba limpio… creo.',
    'Faltaban platos limpios y la cosa se notaba en todo.',
    'La mesa tenía restos del cliente anterior. Y quizá del anterior a ese.',
    'En la cocina no daban abasto fregando. Contratad a alguien, por favor.',
    'La mesa pegajosa me dio la bienvenida con un apretón de manos.',
    'Cubiertos con huellas de otro. Muy sociable, pero no.',
    'Esperamos a que limpiaran la mesa mientras la mesa miraba con rencor.',
    'Había un plato sucio paseando de mesa en mesa como atracción turística.',
    'Todo muy bonito, salvo la bayeta, que llevaba ya jornada doble.',
    'Los platos tardaban en volver limpios: se nota que alguien fregaba solo.',
    'Un vaso con historia, y no precisamente la nuestra.',
    'Para sentarme tuve que comerme antes las migas del anterior.',
    'El fregadero echando humo y la mesa esperando bayeta.',
    'Limpio, lo que se dice limpio, tardó en estarlo.',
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
    'Pedí «lo de siempre» sin haber estado nunca. Me sirvieron igual. Respeto.',
    'El camarero me dijo «tranquilo, que ya vamos» y se quedó mirando una mosca.',
    'He entrado a resguardarme de la lluvia y salí con un menú y un abrazo.',
    'Un niño de la mesa de al lado me robó una croqueta. Luego la devolvió. A medias.',
    'Mi cuñado dijo «yo lo hago mejor». Su tortilla está en el suelo de su cocina.',
    'La cuenta llegó y mi sonrisa se fue de vacaciones.',
    'Cinco estrellas por el baño más limpio que he visto en mi vida. Y por la tarta, claro.',
    'Pedí el plato del día y me preguntaron «¿cuál de ellos?». Filosofía pura.',
    'Una paloma intentó robarme el pan en la terraza. La admiro: tiene hambre y valor.',
    'Si esto fuera una peli, el postre ganaría el Goya.',
    'El camarero me acertó el nombre a la tercera visita. Y a la cuarta, el plato.',
    'Entré un martes aburrido; salí sabiendo que ya tengo bar favorito.',
    'La música sonaba tan bien que casi pido que me la pongan para llevar.',
    'Le pedí la contraseña del wifi y me dio la receta de su abuela. Mejor trato.',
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
    'Pedimos para compartir y acabamos peleándonos por la última croqueta.',
    'Personal encantador y cocina de diez. Ya hemos reservado para el sábado.',
    'Sale uno con una sonrisa que no tenía al entrar.',
    'Cuando algo está así de bueno, entiendo por qué hay cola.',
    'Menú del día de los que dan ganas de echarse una siesta feliz.',
    'La tortilla, jugosa como manda la ley. Nos lo hemos comido todo.',
    'Limpio, rápido y riquísimo. ¿Hay algo mejor en un martes?',
    'Vinimos de paso y nos quedamos de postre, de café y de sobremesa.',
    'Todo en su punto. Eso, hoy en día, es mucho decir.',
    'El camarero acertó con la recomendación. Y con el chiste.',
    'Mi madre dice que está mejor que en casa. Que no se entere ella de que lo he repetido.',
    'Ambiente de barrio de los de verdad. Se agradece.',
    'Platos generosos, precio honesto y la mesa justo al sol. Perfecto.',
    'Mi hijo, que no come nada, se zampó el plato. Eso lo dice todo.',
    'Calidad constante. Volvemos cada semana y no ha fallado ni una vez.',
    'Un sitio para quedarse a vivir, pero con la cuenta controlada.',
    'Servicio atento, sin agobiar. Ojalá hubiera más sitios así.',
    'Comida de las que se recuerdan al día siguiente, y con ganas de repetir.',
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
  'Correcto, sin más. Me han servido y me he ido en paz.',
  'Un sitio de paso: cumple, aunque no deja huella.',
  'Ni bueno ni malo, todo lo contrario. (Es una forma de decir que está regular.)',
  'Para salir del paso, está bien.',
  'No me quejo, pero tampoco lo recomendaría a voces.',
  'Comida correcta y servicio correcto. Me voy con una media sonrisa.',
  'Cumple lo que promete, que tampoco es mucho.',
  'Regulero tirando a decente. Volvería si estuviera cerca.',
  'Todo bien, sin sobresaltos. A veces eso basta.',
  'Aprobado raspado, pero aprobado.',
];

/** Versión corta, para flotar sobre la mesa en 3D. */
export const CORTAS = {
  precio: ['Un poco caro…', 'Qué cuenta…', 'Caro para lo que es', 'Precios de lujo', 'Mi cartera llora', 'Salado de cuenta'],
  espera: ['Tardaron mucho', 'Cuánta espera…', 'Sin prisa, eh', 'Se hizo largo', 'Hambre y paciencia', 'Lentos…'],
  agobio: ['Muy apretados', 'Qué agobio', 'Ni hueco para el codo', 'Cuánta gente', 'Sin hueco', 'Apretaditos'],
  calidad: ['Normalito', 'Le faltaba sabor', 'Ni fu ni fa', 'Sin sabor', 'Mejorable', 'Flojito'],
  limpieza: ['Faltaban platos limpios', 'Mesa sin recoger', 'Mesa pegajosa', 'Vaso mojado', 'Faltan platos'],
  gracia: ['¡Viva la silla del fondo!', 'Mi suegra aprueba', 'Vine por el wifi', 'Mi cuñado, no', 'La paloma, sí', 'Perro aprobado'],
  todoBien: ['¡Riquísimo!', '¡Volveremos!', '¡De diez!', 'Todo genial', '¡Un 10!', 'Repetiremos', '¡Qué rico!', 'Muy majos', '¡Genial!'],
  normal: ['Correcto', 'Bien, sin más', 'Aprobado', 'Sin más', 'Cumple'],
};

export const NOMBRES = [
  'Marta G.', 'Javi R.', 'Lucía M.', 'Paco de la esquina', 'Ana B.', 'Toni P.', 'Carmen L.', 'Un cliente muy hambriento',
  'Sergio V.', 'Nuria F.', 'Rosa la del quiosco', 'Dani C.', 'Pilar S.', 'Andrés T.', 'Irene O.', 'Familia Gómez',
  'Manolo', 'Laura y Pedro', 'Un turista despistado', 'Elena N.', 'Rubén H.', 'Maite A.', 'Iker Z.', 'Bea D.',
  'La pandilla del jueves', 'Óscar E.', 'Sofía K.', 'Alguien con prisa', 'Merche', 'Jorge I.', 'Amparo', 'Un gourmet exigente',
  'Cris M.', 'Hugo L.', 'La abuela Remedios', 'Un estudiante sin blanca', 'Víctor P.', 'Aitana R.', 'Nacho el del taller', 'Blanca y Luis', 'Un repartidor con prisa', 'Teresa V.', 'Mario G.', 'La peña del domingo', 'Lola C.', 'Álvaro J.', 'Inés F.', 'Chema', 'Una pareja de enamorados', 'Paula D.', 'Rafa B.', 'Gloria S.', 'Un cliente fiel', 'Samuel T.', 'Noelia K.', 'El del periódico', 'Yolanda H.', 'Dos hermanos hambrientos', 'Tomás A.', 'Candela Q.', 'Un crítico anónimo', 'Fran M.',
];

// ---------- Reseñas de un comercio (docs/comercio.md, 6.4 y 8.1) ----------
// Las causas son las del comercio: precio, surtido, espera (la cola de las cajas), agobio (los pasillos), calidad (el género),
// gracia y todoBien. 20 frases por causa; las de `surtido`, 5 por sección (la reseña guarda `seccion`) y, si no se sabe cuál,
// un banco general. Los nombres de los autores son los de siempre (NOMBRES).
export const FRASES_COMERCIO = {
  precio: [
    'Entré a por leche y salí con la sensación de haber comprado la vaca.',
    'Los precios de esta tienda tienen más altura que el rótulo.',
    'Todo bueno, todo bonito y todo caro. Me llevo la compra y un disgusto.',
    'He visto un paquete de pasta con tarjeta de visita: era el precio.',
    'Pagar aquí es como comprar en una joyería, pero con pan.',
    'La bolsa de plástico es lo más barato de la tienda, y eso que se cobra.',
    'Voy a pedir un préstamo para la compra del jueves.',
    'Mi cartera ha entrado en la tienda por su propio pie y ha salido llorando.',
    'Si el kilo de tomates es así, que me lo traigan con escolta.',
    'El tique es más largo que la lista de la compra, y más caro también.',
    'Los mismos fideos en la tienda de enfrente cuestan menos. Lo he comprobado dos veces, por si acaso.',
    'Compré lo justo y pagué lo injusto.',
    'Me han cobrado hasta el aire de la bolsa. Premium, eso sí.',
    'Género correcto; precio, de otro planeta.',
    'Ya no pregunto cuánto cuesta: me da miedo la respuesta.',
    'Con lo que cuesta un tarro de conservas aquí, en mi pueblo me dan la cena y el postre.',
    'Llevo media vida comprando en esta calle y hoy he descubierto que se podía ahorrar. En otro sitio.',
    'Muy majos, pero cobran como si la leche viniera en bandeja de plata.',
    'He cambiado la cesta por un sobre con la nómina. Es más práctico.',
    'Los precios suben más rápido que la cola de la caja. Y eso ya es decir.',
  ],
  espera: [
    'Tres cajas y una abierta. La otra, de adorno.',
    'Cogí el pan al abrir y llegué a la caja con la merienda.',
    'La cola de la caja daba la vuelta al pasillo de las conservas. Y las conservas ya me las conozco.',
    'Mientras esperaba me leí los ingredientes de todo lo que llevaba. Y de lo que llevaba la señora de delante.',
    'Hice amigos en la cola. Ya tenemos grupo de mensajes.',
    'Solo llevaba una barra de pan. La barra y yo hemos envejecido juntos.',
    'El cajero escaneaba como quien cuenta estrellas: con mucha calma.',
    'Una caja abierta, doce clientes y un cartel de «disculpen las molestias».',
    'Se me derritió el helado en la cola. Pagué un charco.',
    'Esperé tanto que me dio tiempo a cambiar de opinión sobre lo que compraba. Dos veces.',
    'Cola para pagar, cola para pesar, cola para ponerse en la cola. Un deporte.',
    'Entré con prisa y salí con canas. Por la caja.',
    'Las cajas rápidas son rápidas para el que llega antes que yo.',
    'Con una caja más, esto sería una tienda; con una sola, es una sala de espera.',
    'Pasé de «solo un momento» a «ya casi llego» sin moverme del sitio.',
    'A esta cola le hace falta un número de turno y una silla.',
    'Cuando por fin me tocó, ya había olvidado qué llevaba en el carro.',
    'El cajero, muy amable, aunque se le notaba que la cola le daba vértigo.',
    'Vine a por una cosa rápida y me llevo una lección de paciencia.',
    'He visto caducar el yogur que llevaba en la mano. En la fila.',
  ],
  agobio: [
    'Para llegar a las galletas hay que pedir permiso a tres carros.',
    'Pasillos tan estrechos que me crucé con mi vecina y acabamos bailando.',
    'Entré con carro y salí con la tienda a cuestas: no cabía ni de lado.',
    'Había más género que sitio. Y más gente que género.',
    'Mi codo conoce ya todas las latas de la tienda por su nombre.',
    'Para coger algo de abajo hay que agacharse sin pisar a nadie. Hoy me he sentido equilibrista.',
    'Hay que pasar de lado, aguantar la respiración y rezar.',
    'Con tantos muebles, esto es un laberinto con ofertas.',
    'Si se te cae una caja, se la lleva el de al lado: así de cerca estamos.',
    'En hora punta, esto es el metro, pero con embutidos.',
    'No cabe un alfiler. Lo sé porque lo estaba buscando en el bazar.',
    'Me quedé encajado entre la nevera y un señor con un melón.',
    'Entre estantería y estantería hay hueco para todo, menos para mí.',
    'Un pasillo de metro y medio con dos carros de frente: esto acaba en negociación diplomática.',
    'Cada vez que alguien coge un yogur, se nos mueve el pasillo entero.',
    'Compré lo que alcanzaba sin mover a nadie. No fue mucho.',
    'La tienda tiene tanto encanto como poco espacio. Se agradecería un poco de aire.',
    'Me han pisado dos veces y me han pedido perdón tres. Eso, al menos, es cortesía.',
    'Muy mona la tienda, pero para entrar con un cochecito hay que tener un máster.',
    'Es de esas tiendas donde dices «con permiso» antes de entrar.',
  ],
  calidad: [
    'El tomate tenía más prisa por pudrirse que yo por comprarlo.',
    'La lechuga, triste. Se notaba que había tenido una semana larga.',
    'El pan estaba duro como una promesa electoral.',
    'Fruta de temporada… de alguna temporada, seguro, pero no de esta.',
    'Las patatas llevaban ya brotes y planes de futuro.',
    'La leche, bien; el queso, con carácter. Mucho carácter.',
    'Compré un melón y me dio la razón: estaba para pensárselo.',
    'Producto correcto, sí; de esos que no se recuerdan al día siguiente.',
    'Miré la fecha del yogur y me pareció una fecha de nacimiento.',
    'La verdura parecía recién salida de la huerta… de hace unos cuantos días.',
    'El pescado olía a mar, pero a mar de hace tiempo.',
    'El aceite, bien; la botella, polvorienta; mi confianza, regular.',
    'Las conservas tienen más etiqueta que contenido.',
    'Todo muy apañado, pero el género se nota de batalla.',
    'Probé la fruta y le puse un seis. Con generosidad.',
    'Jamón con más sal que jamón. Y eso es mucho decir.',
    'Nada malo, nada bueno. Compra de las que se hacen por no andar más.',
    'El género, justito: ni para quejarse ni para presumir.',
    'Se nota que a esta tienda le falta una cámara fría y un poco de cariño.',
    'Hay productos que se despiden antes de llegar a la caja.',
  ],
  gracia: [
    'Fui a por leche y salí con una vela. No me preguntéis cómo.',
    'Pedí cambio de un billete y me dieron conversación. Salí ganando.',
    'El gato de la tienda me miró fijamente mientras elegía el queso. Creo que me juzgó.',
    'Entré a resguardarme de la lluvia y salí con un paraguas, tres naranjas y una amistad.',
    'Pregunté por unas pilas y me recomendaron una novela. Pilas no, pero la novela es buenísima.',
    'Mi hijo eligió el cereal por la caja. Fue una elección sorprendentemente acertada.',
    'La dependienta me dijo «hasta mañana» y yo le contesté «igualmente». Qué cosas.',
    'Compré un tarro de mermelada solo por el nombre. Era mejor de lo que prometía.',
    'Ya me conocen tanto que me guardan el pan sin pedirlo. Eso es amor.',
    'Entré a por sal y salí con la receta del cocido. De regalo.',
    'Aquí hasta el carrito tiene personalidad: el mío tiraba a la izquierda y se llevaba por delante las galletas.',
    'Cinco estrellas para quien puso música en los congelados: se baila mientras se compra helado.',
    'Me cobraron una bolsa que luego me regalaron. Nunca he entendido esta tienda, pero la quiero.',
    'La señora de delante regateó el precio del pan. Ganó ella. Aprendí algo.',
    'Fui por una lechuga y volví con una opinión sobre el fútbol que nadie me había pedido.',
    'Los carteles de oferta están escritos con tanta ilusión que da pena no comprar todo.',
    'El tendero me aconsejó el melón y el vino. Sigo sin saber cuál era para qué.',
    'Entré a mirar y salí con un abrigo para el perro. No tengo perro.',
    'Un niño de la cola se puso a cantar y toda la tienda hizo coros. Gran sesión.',
    'Dicen que quien entra a por pan sale con la vida resuelta. Yo salí con pan.',
  ],
  todoBien: [
    'Todo lo que buscaba estaba en su sitio y a buen precio. Así da gusto.',
    'Se nota cuando una tienda se cuida: baldas llenas y gente amable.',
    'Entré con prisa y salí en cinco minutos. Con todo.',
    'Fruta preciosa, pan calentito y una cola que no era cola.',
    'De esas tiendas de barrio que ya no hay… pero hay, y es esta.',
    'Buen género, buen trato y la cesta se llenó sola.',
    'Me recomendaron un queso y dieron en el clavo.',
    'Volveré mañana. Y pasado. Y así hasta que se me acabe el pan.',
    'Precios honestos, producto de calidad y caja rápida. Eso es no perder el tiempo.',
    'La mejor tienda de la calle. Y lo digo con el carro lleno.',
    'Llevaba una lista larguísima y la he tachado entera. Qué placer.',
    'Pasillos despejados, estanterías llenas y música agradable.',
    'Todo fresco, todo a mano y hasta el cajero sonríe.',
    'En mi barrio hacía falta una tienda así.',
    'Mi madre aprobó el queso. Eso no pasa nunca.',
    'Compra rápida, bien atendida y con un chiste de regalo.',
    'Cada visita encuentro algo nuevo y todo lo de siempre. Perfecto equilibrio.',
    'Los frescos, de diez. La fruta, de once.',
    'Salí con más bolsas de las que pensaba y menos gasto del que temía.',
    'Si todas las tiendas fueran así, nadie iría al centro comercial.',
  ],
  // 5 por sección. `general`: cuando la reseña no dice de cuál echa en falta.
  surtido: {
    basicos: [
      'El pan, a las doce, ya era leyenda.',
      'Ni una barra de pan a media tarde. Aquí se acaba el pan antes que la paciencia.',
      'Quería arroz y pasta y me encontré con el fondo de la estantería.',
      'Lo básico, vacío: fui con una lista y volví con la lista.',
      'La leche, agotada. Las conservas, también. Me llevé una bolsa vacía de recuerdo.',
    ],
    bebidas: [
      'Una nevera de bebidas con más escarcha que botellas.',
      'Con este calor, ni agua. Solo un cartel que decía «próximamente».',
      'Entré a por un refresco y salí con sed y una reclamación mental.',
      'Las bebidas frías, calientes de tan solas: ni una a la vista.',
      'Pedí un zumo y la nevera me dio la espalda.',
    ],
    frescos: [
      'No quedaba ni una lechuga.',
      'Fruta de temporada: la temporada, por lo visto, ya había terminado.',
      'En el expositor de frescos solo quedaba el cartel con los precios.',
      'Pregunté por tomates y me indicaron, con tristeza, una caja vacía.',
      'El pescado se acabó temprano; el ánimo, también.',
    ],
    congelados: [
      'El arcón de congelados parecía un iglú desocupado.',
      'Quería un helado y solo vi el fondo del arcón y mi propia cara.',
      'Ni una pizza. Cenamos pan, y gracias.',
      'Un congelador lleno de hielo y de nada más.',
      'Fui a por verdura congelada y me llevé una buena ración de frío.',
    ],
    hogar: [
      'Papel de cocina: ninguno. Y justo me hacía falta.',
      'Sin detergente ni jabón: me fui con la colada pendiente.',
      'La estantería de hogar tenía más polvo que productos.',
      'Fui a por velas y ambientador y me quedé a oscuras y con olor a cerrado.',
      'Ni papel, ni lejía, ni nada. Esto parece una tienda de mudanzas.',
    ],
    bazar: [
      'La mesa del bazar estaba tan vacía que parecía un mercadillo después de la lluvia.',
      'Quería un juguete para el niño y encontré el mantel de la mesa. Solo el mantel.',
      'De ropa, solo perchas. Muy bonitas, eso sí.',
      'Fui a por un cacharro de cocina y encontré la hoja de pedido.',
      'El bazar anuncia mucho… y tiene menos de lo que anuncia.',
    ],
    general: [
      'Venía a por varias cosas y me volví con la mitad.',
      'La tienda parece llena y, aun así, no encuentro lo que busco.',
      'Entré con una lista de seis cosas y salí con tres. Y una era un chicle.',
      'Lo que busco nunca está, y lo que está no lo busco.',
      'Pasillos bonitos, baldas medio vacías: me voy a mirar a otra tienda.',
      'Faltan cosas básicas. Las demás tampoco están, pero eso duele menos.',
      'Esto necesita más género: la lista de la compra me ha quedado larga para tan poco.',
      'Dos pasos y ya sabía que no encontraría lo que venía a comprar.',
      'Me he llevado lo que había, no lo que quería. Eso no es comprar, es resignarse.',
      'Mucho cartel y poco género.',
    ],
  },
};

// Para las reseñas «todo bien» de un comercio que se quedan en 3 estrellas o menos.
export const FRASES_NORMAL_COMERCIO = [
  'Correcto. Compré lo que necesitaba y me fui.',
  'Una tienda normal de barrio: cumple.',
  'Ni fu ni fa, pero te saca del apuro.',
  'Bien de precio, normal de todo lo demás.',
  'Para una compra rápida, sirve.',
  'Encontré casi todo. Casi.',
  'Aprobado alto.',
  'Sin sobresaltos: lo que piden, lo que dan.',
  'Tiendas hay muchas; esta, correcta.',
  'Cumple y no molesta.',
  'Se compra bien, aunque sin emoción.',
  'Lo justo y necesario.',
  'No hay queja, pero tampoco aplauso.',
  'Compra hecha, sin más.',
  'Me ha sacado del paso. Volveré si me pilla de camino.',
  'Una tienda de las que están ahí cuando hacen falta.',
];

/** Versión corta de las de un comercio, para flotar sobre la caja en 3D. */
export const CORTAS_COMERCIO = {
  precio: ['Qué caro todo', 'Mi cartera llora', 'Precios de joyería', 'Caro, caro', 'Cuenta de infarto', 'Se pasan'],
  surtido: ['Estantería vacía', 'No había de nada', 'Sin género', 'Baldas vacías', 'Faltan cosas', 'Me fui con media cesta'],
  espera: ['Cola eterna', 'Una caja y ya', 'Cuánta cola', 'Cajas, ¿dónde?', 'Se me derritió el helado', 'Más cajeros, por favor'],
  agobio: ['No cabe un alfiler', 'Pasillos justos', 'Qué agobio', 'Con permiso, con permiso', 'Sin hueco', 'Apretados'],
  calidad: ['Género flojo', 'Tomate cansado', 'Pan duro', 'Mejorable', 'Fruta triste', 'Regular'],
  gracia: ['Salí con una vela', 'El gato me juzgó', 'Pan y vida resuelta', 'Hasta mañana, tendera', 'Cinco estrellas y un melón', 'Carrito con alma'],
  todoBien: ['¡Todo en su sitio!', '¡Volveremos!', 'Género de diez', 'Qué bien atendidos', '¡Un 10!', 'Cesta llena', 'Qué gusto', 'Tienda de las buenas', '¡Genial!'],
  normal: ['Correcto', 'Sin más', 'Cumple', 'Aprobado', 'Compra hecha'],
};

/** Consejo para el problema principal (pct: porcentaje de reseñas recientes que se quejan de eso). */
export const CONSEJOS = {
  precio: (pct, extra) => `El ${pct} % se queja del precio: baja un poco la carta${extra ? ` (empieza por ${extra})` : ''}.`,
  espera: (pct, extra) => `El ${pct} % se queja de la espera: ${extra ?? 'contrata otro camarero o mejora la cocina'}.`,
  agobio: (pct) => `El ${pct} % dice que está muy apretado: quita alguna mesa de la sala o amplía el local (Tienda → Obras).`,
  calidad: (pct) => `El ${pct} % dice que la comida es flojita: más cámaras frigoríficas, un jefe de cocina, manteles o recetas de más calidad.`,
  limpieza: (pct) => `El ${pct} % se queja de platos y mesas sin recoger: pon otro fregadero y contrata un friegaplatos.`,
};

/** Los mismos consejos para un comercio. `extra` es un detalle concreto (ver detalleConsejo en paneles.js). */
export const CONSEJOS_COMERCIO = {
  precio: (pct, extra) => `El ${pct} % se queja del precio: baja un poco los precios${extra ? ` (empieza por ${extra})` : ''}.`,
  surtido: (pct, extra) => `El ${pct} % no encuentra lo que busca${extra ? `, sobre todo en ${extra}` : ''}: más reponedores, más muebles de venta de esa sección, más sitio en la trastienda o más proveedores.`,
  espera: (pct, extra) => `El ${pct} % se queja de la cola: ${extra ?? CONSEJO_ESPERA_COMERCIO}.`,
  agobio: (pct) => `El ${pct} % dice que no se puede ni pasar: quita algún mueble o amplía la tienda (Muebles → Obras).`,
  calidad: (pct) => `El ${pct} % dice que el género es flojito: cámaras frías, un jefe de tienda o productos de más calidad.`,
};
export const CONSEJO_ESPERA_COMERCIO = 'pon otra caja y contrata un cajero, o mejora los escáneres';

/** Qué hacer contra la espera según lo que frena el servicio (limitesCapacidad: mesas, cocina, sala, fregado). */
export const CONSEJO_ESPERA = {
  mesas: 'pon más mesas, que no hay sitio para tanta gente',
  cocina: 'la cocina no da abasto: contrata un cocinero o pon otro fogón',
  sala: 'contrata otro camarero, que la sala no da abasto',
  fregado: 'faltan platos limpios: otro fregadero y un friegaplatos',
};

export const CONTENTOS = 'Tus clientes están contentos: ¡sigue así!';
export const SIN_RESENAS = 'Aún no hay reseñas. Llegarán cuando tus clientes coman y se vayan.';
export const SIN_RESENAS_COMERCIO = 'Aún no hay reseñas. Llegarán cuando tus clientes compren y se vayan.';

export const NOMBRES_CAUSA = {
  precio: 'Precio', espera: 'Espera', agobio: 'Agobio', calidad: 'Calidad', limpieza: 'Limpieza', surtido: 'Surtido', gracia: 'Graciosa', todoBien: 'Contentos',
};
export const ICONOS_CAUSA = {
  precio: '💸', espera: '⏳', agobio: '😵', calidad: '🍳', limpieza: '🧽', surtido: '🕳️', gracia: '😄', todoBien: '😊',
};
export { CAUSAS_QUEJA };

const elegir = (lista, id) => lista[((Math.floor(id) % lista.length) + lista.length) % lista.length];

/** Banco de frases de una reseña (las «todo bien» de 3 estrellas o menos usan las de «normal»). `linea`: 'restaurante' (por defecto) o 'comercio'. */
function bancoDe(r, linea) {
  if (linea === 'comercio') {
    if (r.causa === 'todoBien' && r.estrellas <= 3) return FRASES_NORMAL_COMERCIO;
    if (r.causa === 'surtido') return Object.hasOwn(FRASES_COMERCIO.surtido, r.seccion) ? FRASES_COMERCIO.surtido[r.seccion] : FRASES_COMERCIO.surtido.general;
    return Object.hasOwn(FRASES_COMERCIO, r.causa) && r.causa !== 'surtido' ? FRASES_COMERCIO[r.causa] : FRASES_NORMAL_COMERCIO;
  }
  if (r.causa === 'todoBien' && r.estrellas <= 3) return FRASES_NORMAL;
  return FRASES[r.causa] ?? FRASES_NORMAL;
}

/** Nombre de una causa de reseña en esa línea («Espera» en un restaurante, «Cola» en una tienda). */
export function nombreCausa(causa, linea) {
  return nombreCausaDe(causa, linea, NOMBRES_CAUSA[causa] ?? '');
}

/** Icono de una causa de reseña en esa línea. */
export function iconoCausa(causa, linea) {
  return iconoCausaDe(causa, linea, ICONOS_CAUSA[causa] ?? '');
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

// Lo mismo, en una tienda.
export const PREFIJOS_EVENTO_COMERCIO = {
  futbol: ['Vine a por cervezas para ver el partido.', 'Día de fútbol: la nevera de bebidas, asaltada.'],
  lluvia: ['Entré a resguardarme de la lluvia.', 'Con el chaparrón que caía, la tienda era un refugio.'],
  fiesta: ['En plenas fiestas del barrio, a por provisiones.', 'Con la verbena en la calle, todos a comprar.'],
  sanidad: ['Coincidí con la inspección de sanidad, qué nervios.', 'Había un inspector con carpeta mirando las neveras.'],
  calor: ['Con el calor que hacía, solo quería algo fresquito.', 'Día de horno: a por helados y agua.'],
  turistas: ['Llegué con el autobús de turistas, buscando recuerdos.', 'De visita en el barrio, entré por curiosidad.'],
  mercado: ['Pasé por la tienda al volver del mercado.', 'Día de mercado en la plaza: compra doble.'],
  critico: ['Dicen que hoy andaba por la calle la prensa del barrio.', 'Un señor tomaba notas junto a los quesos.'],
};

export function textoResena(r, linea = 'restaurante') {
  const especial = textoResenaEspecial(r); // la firma un cliente especial (js/sim/especiales.js)
  if (especial) return especial;
  const texto = elegir(bancoDe(r, linea), r.frase ?? 0);
  const prefijos = r.evento ? (linea === 'comercio' ? PREFIJOS_EVENTO_COMERCIO : PREFIJOS_EVENTO)[r.evento] : null;
  if (!prefijos || Math.floor(r.autor ?? 0) % 3 !== 0) return texto;
  return `${elegir(prefijos, Math.floor((r.autor ?? 0) / 3))} ${texto}`;
}

export function autorResena(r) {
  return personajeDe(r.especial)?.nombre ?? elegir(NOMBRES, r.autor ?? 0);
}

export function textoCorto(r, linea = 'restaurante') {
  const cortas = linea === 'comercio' ? CORTAS_COMERCIO : CORTAS;
  const banco = r.causa === 'todoBien' && r.estrellas <= 3 ? cortas.normal : cortas[r.causa] ?? cortas.normal;
  return elegir(banco, r.frase ?? 0);
}

/** Estrellas en texto: ★★★☆☆. */
export function estrellasTexto(n) {
  const k = Math.max(0, Math.min(5, Math.round(n)));
  return '★'.repeat(k) + '☆'.repeat(5 - k);
}

/** Reseña breve para flotar sobre la mesa: «⭐⭐ Tardaron mucho». */
export function resenaBreve(r, linea = 'restaurante') {
  return `${'⭐'.repeat(Math.max(1, Math.min(5, r.estrellas)))} ${textoCorto(r, linea)}`;
}

// ---------- Reseñas falsas (sabotaje `resena_falsa`, docs/sabotaje.md) ----------
// No entran en `local.opiniones`: viven en el sabotaje activo, que solo guarda una `semilla` (un entero de 32 bits).
// De ella salen la frase y el autor con una cuenta determinista, sin azar: todos los jugadores de la calle ven la
// misma reseña, y recargar la página no la cambia. Frases de «reseña de mentira» creíbles pero con algo que chirría
// (quien la escribe ni ha comido, o se queja de algo absurdo); tono de broma, sin ofender a nadie.
export const FRASES_FALSAS = [
  'He pedido paella y me han traído un sofá.',
  'No he estado, pero me han contado cosas terribles. Una estrella.',
  'Mi primo dice que se le cayó un pelo en la sopa. Lo cuento por si acaso.',
  'Pedí una ensalada y llegó un cactus. Entiendo que era decoración, pero aun así.',
  'Comí aquí ayer (creo). Nada que ver con lo que esperaba.',
  'Servicio pésimo. Lo sé porque lo vi desde la acera.',
  'El camarero me miró raro. Dos estrellas menos.',
  'La cuenta venía en una moneda que no existe. Estafa.',
  'Fui a las cuatro de la madrugada y estaba cerrado. Fatal.',
  'Una sola estrella porque no me dejan poner cero.',
  'Pedí un café y me dieron la razón. Yo quería un café.',
  'Me dijeron que el menú del día era «lo que haya». Había poco.',
  'Todo mal. Bueno, solo vi la puerta, pero se notaba.',
  'Mi perro prefirió el bar de enfrente.',
  'Música demasiado alta. Y yo estaba en mi casa, tres calles más allá.',
  'La tortilla no tenía patata, ni huevo, ni tortilla. Un misterio.',
  'Reservé mesa para doce y éramos tres. Culpa suya, claro.',
  'No recomiendo este sitio. Tampoco lo he probado, pero me da mala espina.',
  'Me sirvieron el postre antes que el café. En mi familia eso es motivo de pelea.',
  'Trajeron la cuenta sin que la pidiera. Qué prisas.',
  'Cobran las servilletas aparte, he oído. Lo he oído yo, que conste.',
  'El baño no tenía espejo con luces de camerino. Decepcionante.',
  'Pregunté por el wifi y me contestaron con otra pregunta.',
  'Leí en un foro que aquí hay moscas. El foro lo acabo de escribir yo.',
  'Pedí «lo de siempre» y no sabían qué era. Llevo años sin venir, pero aun así.',
  'Las bravas no bravearon nada. Cero valentía.',
  'Esperé una hora. En realidad pasé por delante y no entré, pero la espera se intuía.',
  'Mi cuñado dice que está mejor el de la esquina. Mi cuñado siempre dice eso.',
  'Se me cayó la servilleta y nadie salió a recogerla. Hasta aquí hemos llegado.',
  'Olía raro. Quizá era yo, pero lo anoto.',
  'Los camareros llevaban una camiseta de un color que no era el que esperaba. Imperdonable.',
  'Nada que ver con las fotos que vi. Eran de otro bar, lo sé, pero igual.',
  'La silla cojeaba y yo, de pie, también. Mala experiencia.',
  'Dicen que los jueves hay croquetas. Fui un martes y no había. Estafa.',
  'No me gustó la cara de la lechuga. La lechuga lo sabe.',
  'Recomiendo no ir. Y menos aún sin haber ido.',
  'Prometían tapa con la caña y me dieron la caña. Con la tapa del vaso.',
  'Un sitio con muchas mesas… y ninguna donde yo quería sentarme.',
  'No he comido, pero la factura, por si acaso, la guardo.',
  'Pedí la sopa del día y me dieron la del día anterior. Que lo sepan.',
  'Había una cola tremenda. Era para el local de al lado, pero la culpa es suya.',
];

/** Quién firma la reseña de mentira: perfiles que huelen a cuenta recién creada. */
export const AUTORES_FALSOS = [
  'Usuario sin foto', 'Cuenta creada hoy', 'Perfil sin historial', 'Un vecino anónimo', 'Cliente misterioso',
  'Alguien con mucho tiempo libre', 'Visitante de paso', 'Opinador profesional', 'Un tal Manolo de Internet',
  'Perfil con una sola reseña', 'Crítico gastronómico (de oficio: ninguno)', 'Revisor',
];

/** Mezcla de 32 bits (como la de MurmurHash3): cada `sal` da un número distinto y estable para una misma semilla. */
function derivar(semilla, sal) {
  let h = Math.imul(((semilla >>> 0) ^ Math.imul(sal, 0x9e3779b1)) >>> 0, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * La reseña falsa que sale de la semilla del sabotaje: { estrellas, texto, autor }. Es determinista (la misma semilla da
 * siempre lo mismo, en cualquier navegador) y una semilla rara (no entera) vale como 0. Siempre una estrella.
 */
export function resenaFalsa(semilla) {
  const s = Number.isFinite(semilla) ? Math.floor(semilla) >>> 0 : 0;
  const texto = FRASES_FALSAS[derivar(s, 1) % FRASES_FALSAS.length];
  const quien = derivar(s, 2) % AUTORES_FALSOS.length;
  const autor = AUTORES_FALSOS[quien] === 'Revisor' ? `Revisor_${1000 + (derivar(s, 3) % 9000)}` : AUTORES_FALSOS[quien];
  return { estrellas: 1, texto, autor };
}
