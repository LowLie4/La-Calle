// Versión del juego y registro de cambios (lo más reciente, primero).
export const VERSION = '0.40.5';

export const CHANGELOG = [
  {
    version: '0.40.5',
    fecha: '2026-12-23',
    cambios: [
      'Interior del local más vivo (restaurante y comercio, solo en 3D). Los clientes reaccionan al pagar con un globo: 😋 contento, ❤️ encantado, 😐 o 😠. La cara sale de la reseña real que le toca a ese cobro o, si no hay, de la valoración media del último tramo; sin datos no se pone ninguna. En el restaurante, quien lleva mucho esperando en la mesa pone 😐 y, si la valoración real también es mala, 😠.',
      'Propinas que vuelan: al cobrar, unas monedas saltan del cliente a la barra (o a la caja en el comercio) y un «+X» sube y se desvanece, con la propina aparte cuando la hay; las altas llevan destello. Sustituye al «+X» y a las monedas de antes: el cobro se dibuja una sola vez.',
      'Cocina viva: vapor sobre fogones, paellera y freidora solo mientras se cocina, una llama sutil en el horno, chispas al quedar listo un plato y vapor del café en la barra; en el comercio, destellos al reponer un estante y el «bip» de la caja.',
      'Al subir de categoría o abrir un negocio nuevo salen chispas de colores y un breve zoom al local; cualquier tecla, clic o toque lo cancela.',
      'Foto del local: botón 📷 (o tecla C) dentro del local. Hace una postal con marco (nombre del local, fecha y «La Calle») que se puede descargar en PNG o compartir.',
      'Ajustes: «Efectos del local» y «Plano de cámara al subir de categoría» (en sí por defecto). Con calidad baja lo nuevo es mínimo (sin partículas) y con «reducir movimiento» del sistema no hay partículas, ni vuelo de monedas, ni zoom. Sin cambios en la simulación ni en el servidor.',
    ],
  },
  {
    version: '0.39.4',
    fecha: '2026-12-23',
    cambios: [
      'Arreglo: la tienda enseñaba un emoji en vez de la foto en la decoración nueva, en los exclusivos del prestigio y en los muebles del comercio, aunque las fotos ya existían desde la 0.39.1. Ahora todos los muebles muestran su foto en Tienda y Almacén, como los primeros.',
      'Los exclusivos del prestigio aún bloqueados se ven con su foto en gris.',
    ],
  },
  {
    version: '0.39.3',
    fecha: '2026-12-23',
    cambios: [
      'En una calle con amigos caben ahora 8 locales (antes, 6). Las calles que ya existen también crecen: quien se una con el código abre su local al final de la calle y nadie pierde el suyo. Con 8 locales, el siguiente se queda el del vecino automático que menos ha invertido; si los 8 son de personas, la calle está llena.',
      'No tocas a menos clientes por ser más: cada local trae sus propios paseantes. Las calles de 6 o menos, y la partida en solitario, siguen exactamente igual.',
      'La calle en 3D se aleja más cuando hay 7 u 8 locales, para que se siga viendo casi entera; la niebla, las sombras, la lluvia, la nieve y las guirnaldas llegan igual de lejos.',
      'Modo desarrollador: en «Ir a un local» se puede poner la calle de pruebas a 1, 6, 7 u 8 locales, para verla sin reunir a los amigos.',
      'Hay que volver a desplegar la función de Supabase para que quepan 8; con el servidor anterior, la calle se queda en 6. Sin cambios en la base de datos ni en las partidas guardadas.',
    ],
  },
  {
    version: '0.39.2',
    fecha: '2026-12-23',
    cambios: [
      'El anfitrión de una calle con amigos ya puede quitar a alguien desde el juego: pestaña Calle → «🚪 Quitar de la calle», junto a cada persona, con confirmación. Su local pasa a ser un vecino automático nuevo y ese sitio lo ocupa la siguiente persona que se una con el código, aunque la calle estuviera llena.',
      'Los demás pueden «Salir de la calle» cuando quieran (pestañas Calle y Amigos). El anfitrión no: antes tiene que ceder el puesto.',
      'A quien sale, o a quien quitan, el juego se lo dice y le devuelve a su partida en solitario, que no se toca. Podrá volver a unirse con el código y empezará de cero.',
      'Sus alianzas y propuestas se acaban sin esperas para el otro, las bromas que tuviera puestas se retiran y las novedades cuentan solo que ha dejado la calle.',
      'Hay que volver a desplegar la función de Supabase antes de usarlo; con el servidor anterior, el juego lo explica y apaga los botones. Sin cambios en la base de datos ni en las partidas guardadas.',
    ],
  },
  {
    version: '0.39.1',
    fecha: '2026-12-23',
    cambios: [
      'Los 29 muebles de decoración que solo tenían un emoji en el catálogo ya tienen su foto (estatua, trofeos, lámpara de cristal, fuente, piano de cola, cuadro, chimenea, acuario, bonsái, pérgola…).',
      'Arreglo: la vitrina de trofeos y la estantería de vinos eran un bloque macizo y se veían como una caja oscura, con los trofeos y las botellas escondidos dentro de la madera. Ahora son un armazón abierto y se ve lo que guardan.',
      'Los 16 muebles propios del comercio (estanterías, neveras, cajas, puestos de fruta y ropa, cámara fría…) también tienen su foto en el catálogo de la tienda.',
      'La herramienta de miniaturas solo hace las que faltan (con --todas rehace todas) y ya incluye los muebles del comercio.',
    ],
  },
  {
    version: '0.39.0',
    fecha: '2026-12-23',
    cambios: [
      'Ya se puede llegar al comercio jugando. Al cumplir las misiones del restaurante de lujo, la pestaña Misiones dice adónde vas («Cerrar el restaurante y abrir una tienda») y el botón abre la pantalla «Próxima apertura»: qué te llevas, qué dejas atrás, las estrellas de prestigio que ganas hoy y las que ganarías esperando 4, 8 o 16 días más. Al confirmar baja la persiana, empiezas en una tienda de barrio y, la primera vez, sale el tutorial de la tienda.',
      'Al terminar el supermercado, la misma pantalla te deja elegir el negocio nuevo: «Volver a la hostelería» u «Otra vuelta al comercio», con la otra línea marcada. Se maneja con el teclado (Tab y flechas, Esc para cancelar) y con el dedo, y al cambiar de opción se rehace todo lo que depende del negocio que abres. La elección de estilo del local nuevo está ahora en esa pantalla, con las mismas opciones de siempre.',
      'Textos con el destino real: «vuelves a empezar en la tienda de barrio» (y no «en un bar»), las mejoras de prestigio se llaman como en la línea que juegas (en una tienda, «Clientes generosos» y «Agenda de contactos») y el reloj de una tienda dice «Primera hora», «Mediodía», «Tarde» y «Última hora» en vez de «Comidas» y «Meriendas».',
      'En las novedades de la calle, cuando un amigo cambia de línea («Marta cierra su restaurante de lujo y abre una tienda de barrio»), el icono de la línea nueva (🛒 o 🍽️) va delante, también en la lista de la pestaña Calle.',
      'Sin cambios en la simulación ni en el servidor: una partida de restaurante que no prestigia sale exactamente igual. Recuerda desplegar la función de Supabase antes que la web.',
    ],
  },
  {
    version: '0.38.0',
    fecha: '2026-12-23',
    cambios: [
      'La tienda ya se ve y suena en 3D (con el modo desarrollador, hasta que se pueda llegar a ella jugando). Dentro: estanterías, neveras, expositores, congeladores, góndolas, cajas, autoservicio, puestos de fruta y ropa, cámara fría y el resto de muebles, hechos por código. El género de cada balda se vacía y se llena a medida que cambian las existencias, y un 📦 avisa sobre el mueble al que le queda menos del 15 %.',
      'Gente de tienda: los clientes entran, cogen una cesta (o un carro en la tienda grande y el súper), paran de una a cuatro veces con el brazo estirado hacia la balda, hacen cola en la caja con menos gente, pagan y se van con su bolsa; si no encuentran lo que buscaban, sale un ❓. Cada caja atendida tiene a su cajero escaneando y los reponedores, con chaleco y gorra, llevan una caja de cartón al mueble más vacío y la colocan. El cobro, las monedas y las reseñas funcionan como en el restaurante.',
      'Cada categoría tiene su ambiente: tienda de barrio (zócalo de madera y suelo de baldosa), mercadillo (lonas, banderines y adoquín), tienda grande (carriles de luz) y supermercado (suelo pulido, carteles colgados por sección y arco de entrada).',
      'En la calle, cada tienda tiene su fachada: escaparate con baldas y clientes de pie (el género baja con las existencias), cajones de fruta en la puerta de la tienda, dos lonas con género en el mercadillo, puerta doble en la tienda grande y puerta corredera, fila de carros y rótulo ancho en el súper. La placa de la puerta lleva una bolsa de la compra.',
      'Sonidos nuevos, hechos por código: el pitido del escáner (como mucho uno cada 0,4 s), la caja registradora, el carro, el camión de reparto al llegar y la mercancía al reponerla.',
      'Con calidad baja se ve un tercio del género y como mucho 12 clientes (28 en media y 48 en alta). Los muebles iguales comparten geometría y el género es una sola malla por mueble, para que el móvil no sufra.',
      'Modo desarrollador → Clientes y estadísticas → «Vista 3D del comercio»: fijar las baldas al 0, 50 o 100 % (o dejar las reales) y ver el ambiente de cada una de las cuatro categorías. Las burbujas del minijuego de los carritos flotan sobre la puerta de la tienda.',
    ],
  },
  {
    version: '0.37.0',
    fecha: '2026-12-23',
    cambios: [
      'Cuatro minijuegos propios del comercio, para ayudar a la tienda a cambio de unas monedas (los mismos límites de siempre: 4 al día y unos minutos de espera, para todos los minijuegos juntos). Salen en la tienda en vez de los del restaurante, junto con el del suelo, que es de los dos. En el restaurante no salen ni se pueden cobrar.',
      '🥫 Reponer (500): llega una remesa de productos y hay que dejar cada uno en la balda de su sección antes de que se acabe el tiempo. Cada balda lleva número, símbolo y nombre además de su color, y un producto en la balda equivocada vuelve al carro y cuesta unos segundos. Teclas 1–4, o flechas y Espacio.',
      '📟 Escáner (500): la cinta de la caja lleva los artículos y hay que pasar cada código por la zona verde, una sola vez. Pulsar con la zona vacía, repetir uno ya escaneado o dejar pasar un artículo son fallos (con más de tres, se pierde). A veces vienen dos casi pegados. Espacio o Intro, o el botón grande.',
      '⚖️ Fruta (450): tres clientes piden fruta por peso. Un toque en la báscula echa poquito (o quita); mantener pulsado hace caer la fruta cada vez más deprisa, así que hay que soltar a tiempo. Después, «Entregar»: cada cliente da un margen de ±25 g y un segundo intento. Flechas o botones, y Espacio para entregar.',
      '🛒 Carritos (450): los carros están sueltos por el aparcamiento y hay que empujarlos hasta la fila de huecos de la derecha, como un pequeño puzle. Siempre tiene solución; hay «Deshacer» (Retroceso) y «Reiniciar» (R). Flechas o WASD (mantenido, repite), botones de dirección o tocar la casilla de al lado.',
      'Los cuatro se juegan con ratón, con el dedo o solo con el teclado, y no dependen del color. «Perfecto» paga un 50 % más. Sonidos nuevos hechos por código: pitido del escáner, báscula, balda y encaje de carros. Modo desarrollador: un botón por cada uno en «Eventos y minijuegos» y, en la consola, laCalle.minijuegos.forzar(\'reponer\') (también \'escaner\', \'fruta\' y \'carritos\').',
    ],
  },
  {
    version: '0.36.0',
    fecha: '2026-12-23',
    cambios: [
      'Cuando alguien de la calle abre una tienda, dos vecinos automáticos le siguen: en un par de horas de juego, los dos restaurantes que menos han invertido echan el cierre y abren la suya, con nombre nuevo («Casa Paqui echa el cierre: ahora es Ultramarinos Remedios»). Nunca son más de dos y no vuelven atrás. Si nadie tiene una tienda, los vecinos hacen exactamente lo mismo que antes.',
      'Tres maneras de llevar la tienda: «Todo rebajado» pone los básicos un 12 % más baratos y cajas de sobra; los ultramarinos cobran un 25 % más y cuidan el fresco y el ambiente; y la que tiene de todo va a por más secciones y más sitio.',
      'Los vecinos comerciantes piensan como tenderos: compran lo que piden sus misiones, ahorran para lo importante y hacen sitio en la tienda cuando no cabe. Su inversión se mide con la de las personas que tienen un comercio, para que compitan contigo sin arrasar.',
    ],
  },
  {
    version: '0.35.0',
    fecha: '2026-12-23',
    cambios: [
      'Después del restaurante de lujo viene el comercio: al «Abrir un nuevo negocio» desde el lujo se abre una tienda de barrio. Se pierde lo del local, como siempre, y se conserva lo tuyo: estrellas y mejoras permanentes, nombre, aspecto, racha, misiones diarias y minijuegos de hoy. Quien ya había prestigiado antes también pasa al comercio al terminar su vuelta de restaurante.',
      'Al terminar el supermercado (o cualquier local, una vez terminado el comercio) se puede elegir si el siguiente negocio es un restaurante o un comercio. Cada línea da estrellas con su propia escala.',
      'Las misiones diarias de «Sirve N × plato» que queden sin hacer al cambiar de línea pasan a ser de atender clientes; las ya hechas se cobran igual.',
      'Al pasar a un comercio se cierran tu alianza y las propuestas de buen vecino pendientes, para que tu aliado pueda buscar otra. Nadie se queda con espera.',
      'La calle lo cuenta: «Marta cierra su restaurante de lujo y abre una tienda de barrio 🏪».',
      'Modo desarrollador → Prestigio: tres botones que dejan la partida lista para cambiar de negocio (primer lujo, lujo con el comercio ya hecho y supermercado terminado).',
    ],
  },
  {
    version: '0.33.0',
    fecha: '2026-12-23',
    cambios: [
      'Interfaz del comercio: cuando juegas con una tienda, todas las pestañas hablan de tienda y no del restaurante (el restaurante no cambia). «Tienda» pasa a ser «Muebles», con filtros de Venta, Cajas, Trastienda, Acera, Decoración, Obras, Equipo, Aspecto y Almacén; «Menú» pasa a ser «Surtido», con las seis secciones, una barra de existencias en cada una y un 📦 de aviso cuando queda menos del 15 % del género; y Personal habla de cajeros, reponedores y jefe de tienda.',
      'La pestaña Local de una tienda enseña los límites de cajas, pasillos, reposición y trastienda, qué te frena ahora y qué hacer, a qué hora llega el próximo camión, cuánto género hay en cada sección y qué parte de lo que buscaban los clientes han encontrado (hoy, ayer y tu mejor día).',
      'Reseñas de tienda con su propio tono («Tres cajas y una abierta. La otra, de adorno», «Fui a por leche y salí con una vela»): 20 frases por causa y 5 por sección cuando echan algo en falta. En Opiniones, el consejo dice de qué sección se quejan más. Los eventos de calle tienen su versión de tienda (el crítico es la «Prensa del barrio») y «Mientras no estabas» cuenta unidades vendidas.',
      'Un comercio no gasta ni recibe bromas: no tiene sección de Seguridad y no aparece el botón de «Gastar una broma» (ni contra él ni desde él). En la pestaña Calle, las tiendas llevan su etiqueta de línea, y al visitar una tienda se ve entera pero solo para mirar.',
      'Tutorial corto de la primera tienda, en cuatro pasos: poner un mueble de venta, otra caja, contratar un reponedor y fichar un proveedor (clave nueva `la-calle:tutorial-comercio`; el del restaurante no cambia).',
      'Pantalla del paso de un negocio a otro («Próxima apertura»): baja la persiana, dice lo que te llevas y lo que dejas atrás, las estrellas de prestigio de hoy y las que ganarías esperando 4, 8 o 16 días más. Por ahora solo se ve desde el modo desarrollador (Panel → Prestigio); la conexión con el juego llega con la puerta de entrada (C5).',
    ],
  },
  {
    version: '0.32.1',
    fecha: '2026-12-23',
    cambios: [
      'Ceder el anfitrión: quien manda en las reglas de la calle ya puede pasarle el puesto a otro jugador. Está en la pestaña Calle → «Reglas de la calle» → «👑 Ceder el anfitrión»: eliges a quién y lo confirmas. Es gratis, las reglas se quedan como están y solo el nuevo anfitrión puede devolverte el puesto. Los vecinos automáticos no valen.',
      'Todos ven quién es el anfitrión en «Reglas de la calle». Al nuevo le sale un aviso, el cambio se anota en las novedades y hay que esperar 10 minutos entre un cambio y el siguiente.',
      'Modo desarrollador → Sabotajes → «Ver «Ceder el anfitrión»», con una vecina ficticia.',
      'Hay que volver a desplegar la función de Supabase antes de usar el botón (no hay migraciones ni cambia la versión del estado). Mientras el servidor sea el anterior, se avisa y no cambia nada.',
    ],
  },
  {
    version: '0.32.0',
    fecha: '2026-12-22',
    cambios: [
      'Buen vecino: en una calle con amigos, junto a «Gastar una broma» (pestaña Calle y al visitar a otro jugador) hay un botón «🤝 Buen vecino» con cuatro cosas que se pueden hacer por él. Todas son gratis y ninguna mueve dinero.',
      '🧽 Echar una mano: arréglale la broma que le hayan gastado jugando tú su minijuego. Su local queda protegido como si lo hubiera arreglado él, y a ti te quita 10 puntos de mala fama y te cuenta en la Calle (una vez al día de juego). Quien gastó la broma no puede limpiarla.',
      '📣 Recomendarle: una vez al día de juego, los dos atraéis un 0,4 % más de gente durante 2,5 minutos.',
      '🤝 Alianza: propónsela a otro jugador y, si acepta, no os podéis gastar bromas y atraéis un 0,3 % más de gente mientras dure. Una por persona. Romperla avisa al otro y tarda media hora real en acabar; después hay que esperar otra media hora para tener otra.',
      '🔎 Espiar la carta: los platos que sirve y sus precios, al lado de los tuyos.',
      'Avisos cuando te ayudan, te recomiendan o te proponen, aceptan, rechazan o rompen una alianza (también al volver, si pasó mientras no estabas), y novedades en la calle. Modo desarrollador → Sabotajes → «Ver Buen vecino», con una vecina ficticia que puede aceptar tu alianza.',
    ],
  },
  {
    version: '0.31.0',
    fecha: '2026-12-22',
    cambios: [
      'Ya están los diez sabotajes: además de pintada, basura y reseña falsa, ahora puedes gastar moscas en la sala, palomas en la terraza, reservas fantasma, una rueda pinchada al proveedor, un apagón, una charanga a todo volumen y una inspección de sanidad. El diálogo de «Gastar una broma» los agrupa en tres apartados (fachada y acera, dentro del local, papeles y proveedores) y se desplaza bien en el móvil.',
      'Cuatro minijuegos nuevos para arreglarlas tú, gratis, sin tiempo límite ni forma de fallar (y puedes dejarlos a medias): espantar las moscas a manotazos o las palomas con la escoba; desmentir la reseña falsa comparándola con tu carta, tachar las reservas inventadas o entregar a sanidad los papeles en el orden que pide; cambiar la rueda de la furgoneta (aflojar en cruz, sacar, poner y apretar); y volver a conectar los cables del apagón (cada color lleva su símbolo) o bajar los mandos de la charanga en el orden en que suenan. Si sale rápido y sin errores es «perfecto» y la protección dura el doble. La reseña dudosa de Opiniones también se desmiente jugando.',
      'En la calle en 3D se ve cada broma: el enjambre de moscas (que salen volando al arreglarlo), las palomas picoteando (que levantan el vuelo), las tarjetas «Reservado» y un fantasma, la furgoneta ladeada con su triángulo y su intermitente, el altavoz que vibra y suelta notas, los conos y la cinta de sanidad y un globo con «★☆☆☆☆» sobre el tejado. En el apagón se apaga la luz de ese local —la sala, el rótulo, las bombillas y la puerta— pero no las del resto de la calle. Dentro del local se ven las que pasan allí (el apagón baja la luz, sin dejarte a oscuras). Con la calidad baja, la mitad de bichos y notas.',
      'Sonidos nuevos, hechos por código: manotazo, zumbido de mosca, aleteo, papeles, chispa, tuerca, pinchazo, enchufe y los cuatro mandos del altavoz. Cada sabotaje suena a su manera al llegar.',
      'Modo desarrollador: un botón por cada minijuego de arreglo (los diez sabotajes) y, en la consola, laCalle.minijuegos.forzar(\'espantar:palomas\') o forzar(\'apagon\'). Para ver cada efecto en 3D, recíbelo desde la sección Sabotajes.',
    ],
  },
  {
    version: '0.30.1',
    fecha: '2026-12-22',
    cambios: [
      'Si te pintan la fachada o te dejan basura en la puerta, ya puedes arreglarlo tú, gratis, jugando: «🧽 Limpiar» en el aviso de arriba. Pintada: enjabona, frota y aclara (la manguera de arriba abajo, que la espuma escurre; con pintura antigrafiti te ahorras el frotado). Basura: lleva las bolsas al contenedor, barre los papeles y aclara la acera. Dura medio minuto, no hay límite de tiempo ni se puede fallar, y no da dinero: es solo un arreglo. Si sale rápido y sin mojar el rótulo es «perfecto» y tu local queda protegido el doble de tiempo. Pagar sigue siendo la otra opción.',
      'Si cierras el minijuego a medias, no pierdes lo hecho: al volver a pulsar «Seguir» continúas por donde ibas (mientras no recargues la página y el sabotaje siga ahí). Con ratón: arrastra. Con el dedo: arrastra, con herramientas un 25 % más anchas. Con teclado: flechas o WASD mueven la herramienta, y Espacio da un restregón fuerte o coge y suelta una bolsa.',
      'En la calle en 3D se ven las bromas y las defensas en la fachada: las manchas de pintura (que se desvanecen al limpiarlas), las bolsas, papeles y la caja de basura en la acera, la cámara de seguridad con su piloto rojo, la alarma con su luz destellante y el vigilante con su gorra. Dentro del local se ve lo que cae a ras de suelo en la acera de delante. Respeta la calidad gráfica (con la baja, menos papeles y vaho y texturas más pequeñas). Solo en la vista 3D.',
      'Sonidos nuevos: frotar, bolsa que cae al contenedor, una risita al recibir una broma y un «limpio» al terminar el arreglo.',
      'Modo desarrollador: botones para probar el minijuego de limpieza (pintada o basura, con o sin fase de frotar) sin dos jugadores, y en la consola, laCalle.minijuegos.forzar(\'limpieza\'). Al recibir una pintada o basura desde la sección Sabotajes, ya la ves en la calle.',
    ],
  },
  {
    version: '0.30.0',
    fecha: '2026-12-22',
    cambios: [
      'Sin cambios visibles en tu partida: el motor y el servidor ya saben simular la línea de comercio (tienda de barrio, mercadillo, tienda grande y supermercado). Todavía no se puede llegar a ella jugando: faltan sus pantallas, su 3D y la puerta de entrada al prestigiar. Los restaurantes dan exactamente los mismos resultados que antes.',
      'Por dentro: camión, trastienda, reponedores, estanterías que se vacían y cajas; 24 productos en 6 secciones, 16 muebles, 7 mejoras propias y sus misiones. Comercios y restaurantes no se quitan clientes: solo comparten la fama del barrio. Los comercios no entran en los sabotajes.',
      'Modo desarrollador: «Ir a un local» ya ofrece los cuatro comercios, vacíos o con todo construido, y las estadísticas enseñan existencias, trastienda, camión, cajas y lo que frena. Los textos y los muebles de comercio son provisionales.',
      'Partidas guardadas: estado v14; las anteriores se convierten solas sin cambiar nada. Hay que volver a desplegar la función de Supabase antes de publicar esta versión.',
    ],
  },
  {
    version: '0.29.0',
    fecha: '2026-12-22',
    cambios: [
      'Sabotajes entre amigos, ya con botones: en una calle con amigos, desde la pestaña Calle (o al visitar a un vecino) puedes «😈 Gastar una broma» a otro jugador. Hoy hay tres: una pintada en la fachada, basura en la puerta y una reseña falsa. Cuestan dinero, el diálogo te dice qué cuesta, cuánto dura y por qué no se puede si algo lo impide, y te pide confirmar antes de gastar. Los vecinos automáticos no las hacen ni las reciben.',
      'Regla de la calle: al crear una calle hay una casilla «Permitir sabotajes» (marcada por defecto). En las calles que ya existen, el anfitrión la enciende o la apaga desde la pestaña Calle y todos ven si está activada; cambiarla se anota en las novedades. Las calles antiguas siguen con los sabotajes apagados.',
      'Si te gastan una broma: un aviso fijo arriba te dice qué ha pasado y cuánto queda para que caduque sola, y desde él puedes arreglarla pagando. Es anónimo: solo sabrás quién fue si tienes cámara de seguridad. La reseña falsa sale arriba en Opiniones como «Dudosa», no cuenta para tu nota y se retira pagando (derecho de réplica).',
      'Local → Seguridad: compra cámara, pintura antigrafiti, alarma o vigilante, mira tu mala fama y, si una cámara grabó a quien te la gastó, devuélvesela a mitad de precio. Quien gasta bromas y lo graba una cámara gana «😈 Mala fama» (se ve junto a su nombre en la pestaña Calle).',
      'Las novedades de la calle cuentan lo que ha pasado sin decir quién ha sido. Modo desarrollador: botón para ver el diálogo de sabotear con un vecino de prueba que no existe (no envía nada ni cambia tu partida). Todavía no hay minijuegos para arreglar ni manchas en 3D: llegan en la próxima fase.',
    ],
  },
  {
    version: '0.28.0',
    fecha: '2026-12-22',
    cambios: [
      'Modo desarrollador: la contraseña ya viene fijada de fábrica (su resumen SHA-256 va en js/dev/clave.js), así que ya no pide crearla en cada dispositivo ni se puede cambiar desde Ajustes. La contraseña se la da su dueño aparte; no está escrita en el repositorio.',
    ],
  },
  {
    version: '0.27.0',
    fecha: '2026-12-22',
    cambios: [
      'Sin cambios visibles: el motor y el servidor quedan preparados para los sabotajes entre amigos (gamberradas suaves entre jugadores de una misma calle). Todavía no hay botones para hacerlos: llegarán en la próxima fase. Las calles que ya existen los tienen apagados, y sin sabotajes todo da exactamente los mismos resultados que antes.',
      'Por dentro: diez sabotajes, cuatro defensas, topes, esperas, mala fama y revancha, todo comprobado por el servidor. Son anónimos de verdad: el nombre de quien lo hace solo se guarda para quien tiene cámara de seguridad, y los jugadores ya no pueden leer la partida de la calle directamente de la base de datos.',
      'Modo desarrollador: sección nueva «Sabotajes» para recibir cualquiera al momento, poner y quitar defensas y mala fama.',
      'Partidas guardadas: estado v13; las anteriores se convierten solas sin cambiar nada. Hay que desplegar Supabase antes de publicar esta versión; mientras el servidor sea el anterior, las calles con amigos funcionan igual y se avisa en el registro.',
    ],
  },
  {
    version: '0.26.0',
    fecha: '2026-12-22',
    cambios: [
      'Sin cambios visibles: el motor queda preparado para el comercio (la futura línea de tiendas). Cada local usa las reglas de su línea de negocio, y hoy la única es la del restaurante, que da exactamente los mismos resultados que antes. Las partidas no cambian.',
    ],
  },
  {
    version: '0.25.0',
    fecha: '2026-12-22',
    cambios: [
      'Nieve de Navidad: del 1 de diciembre al 6 de enero, la calle en 3D nieva de forma intermitente (despejado, empieza suave, nieva y amaina, con duraciones y fuerza distintas en cada nevada). Los copos caen despacio con vaivén y algo de viento; hay menos en calidad baja y más en alta, y no nieva los días de lluvia.',
      'Ajustes: «Nieve de Navidad» (Sí/No, por defecto Sí; solo aparece en temporada). Se guarda en este navegador y se aplica al momento. Es solo decoración: no cambia la economía ni las partidas.',
    ],
  },
  {
    version: '0.23.0',
    fecha: '2026-12-22',
    cambios: [
      'Modo desarrollador (Ajustes → «Modo desarrollador»): una partida de pruebas aparte para probar el juego sin estropear nada. Pide una contraseña (la primera vez en cada dispositivo la creas, con al menos 6 caracteres, y después te la pide; «Cambiar contraseña» está en Ajustes). Solo se guarda un resumen SHA-256 con sal, nunca la contraseña; es una barrera contra curiosos, no seguridad real (todo el código va en el navegador). En el README se explica cómo fijar la contraseña con un hash en el código.',
      'La partida de pruebas se guarda en su propia clave (la-calle:desarrollo) y se conserva para la próxima vez; tu partida real no se toca ni se guarda mientras estés dentro, y al salir (botón «Salir» de la franja roja del HUD, o Mayús + P) vuelves a ella tal cual estaba. No funciona dentro de una calle con amigos y la partida de pruebas no envía nada al servidor ni sincroniza.',
      'Panel del modo (botón «Panel» o tecla P, con secciones plegables, pensado también para el móvil): ir a un local de cualquier línea y categoría (con la opción «con todo ya construido»: mejoras al máximo, recetas, muebles colocados y mejorados y almacén lleno), dinero (+1 000, +100 000, +100 M, cantidad exacta y dinero infinito), desbloquear todo (recetas, mejoras, muebles, misiones, fama y reseñas), prestigio (estrellas, total, vueltas e ingresos del local), tiempo (pausar, avanzar horas o días simulándolos de verdad, ir a una hora), eventos de calle de hoy y de mañana, los seis minijuegos sin cupo diario, colas llenas de clientes, estadísticas internas del local y exportar, importar o borrar la partida de pruebas.',
      'Sin cambios en la partida real: la simulación no se toca (el modo vive en js/dev y js/ui/desarrollador.js), no cambia la versión del estado guardado y el reloj del juego es exactamente el de siempre fuera del modo.',
    ],
  },
  {
    version: '0.22.0',
    fecha: '2026-12-22',
    cambios: [
      'Más decoración para tu restaurante: 24 objetos nuevos en la Tienda (filtro Decoración, y en Terraza los de fuera). Baratos (de 🪙 15 a 45): jarrón con flores, cuadro, farolillos, reloj de pared, jardinera, espejo, cortinas y guirnalda de luces. Medios (de 🪙 85 a 300): banco con cojines, biombo, tocadiscos, lámpara colgante, mural, estufa de terraza, estantería de vinos, barra de neón, chimenea y acuario. Caros (de 🪙 400 a 1.200): bonsái, fuente pequeña, parasol de lujo, jardín zen, pérgola con vides y escultura moderna. Todos dan ambiente y se pueden mejorar como el resto de muebles; tienen modelo 3D hecho por código y los que dan luz (farolillos, guirnalda, estufa, neón, chimenea, lámpara colgante, parasol y pérgola) brillan, y con luz suave si tu calidad gráfica la permite.',
      'Estilos: cada objeto nuevo lleva su etiqueta (Taberna, Moderno, Rústico, Japonés o Neutro) y, si el estilo de tu local coincide, rinde un 25 % más de ambiente («+25 % con tu estilo», en la Tienda y al elegir el mueble). Los objetos de antes no tienen etiqueta y valen lo mismo que siempre.',
      'Repetir lo mismo rinde menos: de los objetos nuevos, las 3 primeras unidades del mismo tipo dan todo su ambiente, de la 4.ª a la 6.ª la mitad y de la 7.ª en adelante una cuarta parte, para que mezcles. También lo cumplen las plantas, lámparas de pie, vitrinas, rincones de música, macetas y barras, pero con límites muy altos (plantas 30 y 45, macetas 50 y 75, lámparas 24 y 36, vitrinas 15 y 22, rincones y barras 8 y 12): con las cantidades que compran los vecinos y un jugador normal, su ambiente es exactamente el de antes. En la Tienda sale «↘ rinde menos» cuando ya tienes varias iguales.',
      'Los vecinos automáticos no compran la decoración nueva (su forma de jugar no cambia). Las partidas existentes no cambian: no hay estado nuevo (sigue la v12) y los ids son nuevos. En la Tienda, los objetos nuevos enseñan su icono en lugar de foto hasta que se generen las miniaturas (node herramientas/miniaturas.mjs).',
    ],
  },
  {
    version: '0.21.0',
    fecha: '2026-12-21',
    cambios: [
      'Prestigio: al cumplir las misiones del restaurante de lujo aparece «Abrir un nuevo negocio» (pestaña Misiones, sección Prestigio). Cierras el local y vuelves a empezar en un bar de barrio, pero te llevas estrellas de prestigio 🌟 para siempre. Se pierde todo lo del local (dinero, mejoras, muebles, recetas, fama, récords) y se conserva lo tuyo: el nombre, el aspecto, las misiones diarias y la racha, los minijuegos de hoy y el prestigio. Al confirmar eliges el estilo del local nuevo.',
      'Cuanto más tardes en reabrir, más estrellas: 3 de base, más la raíz cuadrada de lo que ha ingresado el restaurante de lujo, más un extra por el récord de fama (por encima de 4 ⭐) y por buenas reseñas, con un tope de 20 por vuelta. La sección dice siempre «Si reabres ahora ganas N 🌟» y cuántas monedas más hacen falta para la siguiente. Con un juego normal, unas 9 sin esperar, 12 esperando 8 días y 14 esperando 16.',
      'Las estrellas se gastan en 8 mejoras permanentes: Ahorros (más dinero al abrir cada local), Buena fama (fama inicial), Propinas (hasta +20 %), Encargado de confianza (hasta el 30 % de lo ganado sin conexión, en vez del 20 %), Proveedores de confianza (todo hasta un 16 % más barato), Clientela fiel (más premio en las diarias), Recetario de la familia (recetas más baratas y el guiso de lentejas desde el principio) y Nombre conocido (la fachada atrae más). Cada vuelta encarece algo los costes (un 4 % por vuelta, hasta el 12 %), para que las vueltas no se vuelvan triviales: con mejoras normales la segunda vuelta dura un 80–90 % de la primera, y con el árbol entero alrededor del 60 %.',
      'Exclusivos del prestigio: cinco objetos de sala que se desbloquean con las estrellas ganadas (estatua del fundador con 3, vitrina de trofeos con 6, lámpara de cristal con 10, fuente con 15 y piano de cola con 25), con mucho ambiente y su modelo 3D. En la Tienda se ven con candado hasta entonces. En el aspecto, el marco dorado del rótulo (1 vuelta) y el toldo oro y marfil (2 vueltas).',
      'Las estrellas que tienes salen junto al nombre del local (pulsa para ir al prestigio) y las de tus vecinos, en la pestaña Calle. Abrir un negocio nuevo sale en las novedades de la calle.',
      'Acciones nuevas prestigiar { estilo? } y mejorarPrestigio { id }, que el servidor valida y rehace como las demás (hay que volver a desplegar la función de Supabase). Los vecinos automáticos no prestigian ni compran exclusivos.',
      'Partidas v11 → v12: cada local guarda su línea de negocio (local.linea, hoy siempre «restaurante», preparado para la futura línea de comercio) y los de personas, su prestigio (local.prestigio = { estrellas, total, vueltas, mejoras }), vacío al migrar. Las partidas existentes no cambian.',
    ],
  },
  {
    version: '0.20.0',
    fecha: '2026-12-21',
    cambios: [
      'Aspecto del local: en la Tienda, el chip «Estilo» pasa a ser «Aspecto» y ahora puedes personalizar tu local: color de las paredes (8 opciones) y del suelo de la sala (6), color del toldo (8), tipo de rótulo (tablón, pizarra, letras doradas o neón), un logo (uno de 20 iconos sobre un color de 8) y el uniforme de tus camareros (8 colores) y de tus cocineros (6). Cada fila tiene sus muestras, con el precio en cada una; lo básico es gratis y se puede volver a ello cuando quieras.',
      'Es solo decoración: no cambia lo que ganas, el ambiente ni la capacidad. Cuesta unas pocas monedas por opción (más cuanto más alta es la categoría del local) y al traspasar el local a la siguiente categoría se conserva todo el aspecto. El estilo (taberna, moderno…) sigue eligiéndose al traspasar.',
      'Se ve en el interior (paredes, suelo y uniformes del personal) y en la calle (toldo, rótulo y logo en la fachada), también el de tus amigos cuando juegas con ellos. Los vecinos automáticos no personalizan, pero cada uno luce un aspecto distinto para que la calle no sea monótona.',
      'Acción nueva personalizar { campo, valor } (o { campo: \'logo\', icono, color }): el servidor valida el campo y la opción contra el catálogo cerrado y cobra el coste.',
      'Partidas v10 → v11: cada local lleva ahora su aspecto (local.apariencia), con todo «de siempre» y sin logo. Las partidas existentes no cambian.',
    ],
  },
  {
    version: '0.19.0',
    fecha: '2026-12-21',
    cambios: [
      'Sin ti el servicio rinde menos: mientras no estás, tu local sigue abierto, pero después de la primera hora fuera solo te quedas con el 20 % de lo que gana. La primera hora cuenta como si estuvieras (para una pestaña dormida o un rato fuera) y las pérdidas (sueldos de una noche floja) no se reducen. Los vecinos automáticos no cambian. Antes se ganaba lo mismo jugando que sin jugar: una marisquería a media categoría ausente 8 horas (con el encargado de noche al máximo) sacaba lo que cuestan todas sus mejoras y recetas, y casi el doble con el local ya montado; ahora, alrededor de un tercio (la mitad con el local montado).',
      '«Mientras no estabas» lo dice claro («Sin ti el servicio rinde menos: ganaste X monedas en vez de Y») y las monedas del resumen son ya las que has ganado de verdad. En la pestaña Local, junto a «Abierto sin ti hasta», sale «Sin ti ganas: el 20 % (tras 1 h fuera)».',
      'Calles con amigos: el servidor aplica exactamente la misma cuenta, y tu navegador también al predecir. Cuentas como presente cuando haces algo o tienes el juego a la vista; una pestaña oculta que se sincroniza sola ya no cuenta como estar (ni mantiene el local abierto sin límite).',
      'Arreglo en las calles con amigos: al volver tras una ausencia larga, el servidor dejaba tu local abierto todo el tiempo que habías estado fuera, sin respetar el límite de horas sin conexión (por eso se ganaba tanto). Ahora cierra al pasar el límite, como en solitario, y en solitario el tiempo abierto es el primero de la ausencia (antes, el último), igual que en línea.',
      'Partidas v9 → v10: en las calles con amigos, cada local de una persona apunta hasta cuándo cuenta su dueño como presente (presenteHasta) y, durante una ausencia, lo que habría ganado sin el recorte (netoAusente). Las partidas en solitario no cambian.',
    ],
  },
  {
    version: '0.18.2',
    fecha: '2026-12-21',
    cambios: [
      'Arreglo del minijuego de la sartén: por mucho que pulsaras, la barra no llegaba nunca a cero y el juego no se acababa. Ahora se apaga en el momento en que una pulsación deja el fuego a cero.',
    ],
  },
  {
    version: '0.18.1',
    fecha: '2026-12-21',
    cambios: [
      'El sonido de fondo del local (el murmullo de la gente, que sonaba a olas del mar) tiene ahora su propio volumen en Ajustes, 40 % más bajo por defecto, con un vaivén mucho más suave y se puede quitar del todo poniéndolo a 0. Antes colgaba del volumen de la música.',
    ],
  },
  {
    version: '0.18.0',
    fecha: '2026-12-20',
    cambios: [
      'Minijuegos de ayuda: de vez en cuando sale una burbuja 🫧 sobre alguien del local (el friegaplatos, un cocinero, un camarero, un cliente, un fogón o una mancha del suelo) que pide una mano. Púlsala (o toca el aviso de arriba a la izquierda, o pulsa B) y se abre un minijuego corto; si lo haces bien cobras monedas y, si lo haces perfecto, un 50 % más. Si la ignoras, se va a los 60 segundos sin ningún castigo.',
      'Seis minijuegos: lavar dos platos con la esponja, dar la vuelta a la comida en el momento justo, llevar una bandeja en equilibrio, cobrar y devolver el cambio exacto, fregar las manchas del suelo y apagar una sartén en llamas. Se juegan con ratón, con el dedo y, casi todos, también con teclado; Esc cierra sin recompensa y fallar no cuesta nada.',
      'Recompensas modestas y con tope: de 4 a 5 monedas de bar de barrio por minijuego (escaladas con la categoría, como los ingresos), como mucho 4 cobros por día de juego y al menos unos 3 minutos entre dos. El máximo diario no llega al 8 % de lo que ingresa un día muy flojo.',
      'El servidor valida el cobro (acción nueva cobrarMinijuego): sólo ids y resultados conocidos, con el cupo del día y la espera entre cobros, así que no se puede hacer trampa. En Ajustes puedes apagarlos («Minijuegos de ayuda: No»).',
      'Partidas v8 → v9: cada local lleva ahora sus límites de minijuegos (local.minijuegos = { dia, hechos, ultimo }).',
    ],
  },
  {
    version: '0.17.0',
    fecha: '2026-12-20',
    cambios: [
      'Dificultad creciente: cada categoría es más difícil que la anterior. Antes subir de local era el mismo juego con números más grandes (y se progresaba cada vez más deprisa); ahora todo cuesta casi tanto más como lo que ganas (mejoras, muebles, recetas y sueldos: ×1,65 en la casa de comidas, ×2,25 en la marisquería, ×3,7 en la cocina de autor y ×5,2 en el lujo).',
      'Clientes más exigentes: en un local de más categoría esperan más calidad, más ambiente y más fama (+5 % en la casa de comidas, +15 % en la marisquería, +25 % en la cocina de autor y +35 % en el lujo). Con el mismo montaje que un bar, atraes algo menos y te valoran peor: hay que invertir en cocina, decoración y fama. Las misiones de fama de esas categorías piden una décima menos de estrellas, pero cuesta más llegar.',
      'El diálogo de traspaso y la ficha de la categoría (Misiones) muestran también los costes y la exigencia del local.',
      'Ritmo: unos 4 días de juego en el bar, 5,7 en la casa de comidas, 8 en la marisquería, 12,4 en la cocina de autor y 18,7 en el lujo, unos 49 en total (antes 4,2 / 4,7 / 6,3 / 8,1 / 13,1, unos 36). Las calles con vecinos siguen equilibradas. Las partidas guardadas no cambian de formato.',
    ],
  },
  {
    version: '0.16.0',
    fecha: '2026-12-20',
    cambios: [
      'Chat de calle: nueva pestaña «Chat» (tecla 0) cuando juegas en una calle con amigos. Escribe y pulsa Enter (o «Enviar») y lo ven todos los de la calle al momento. Mensajes de hasta 280 caracteres, con el nombre de quien escribe y la hora; los tuyos salen a la derecha y en verde. Al entrar se cargan los últimos 100 mensajes y se guardan en el servidor. Es solo un chat de calle: no hay mensajes privados, y en solitario la pestaña no aparece.',
      'Un punto rojo con el número de mensajes sin leer avisa en la pestaña, y si el chat está cerrado suena un pitido suave cuando llega un mensaje de otro jugador (respeta el silencio). La lista baja sola con los mensajes nuevos salvo que hayas subido a leer; entonces sale «↓ n mensajes nuevos».',
      'Límite de un mensaje por segundo («Vas muy rápido, espera un momento»). Si pierdes la conexión el chat avisa, conserva lo que estabas escribiendo y se pone al día solo al volver. Todo se pinta como texto, así que un «<b>» no hace nada.',
      'En el móvil la hoja sube por encima del teclado y el campo y el botón miden 44 px.',
      'Para quien despliega: hay una migración nueva (tabla `mensajes`, solo legible por los miembros de la calle) y dos operaciones nuevas en la función `sync` (`enviarMensaje` y `listarMensajes`): tras mezclar hay que volver a lanzar el workflow «Desplegar Supabase». El chat no forma parte de la partida: no cambia el estado ni su versión.',
    ],
  },
  {
    version: '0.15.0',
    fecha: '2026-12-20',
    cambios: [
      'App instalable (PWA): La Calle se puede instalar en Android (Chrome), iPhone y iPad (Safari: Compartir → Añadir a pantalla de inicio) y en ordenador, con su icono y a pantalla completa. En Ajustes hay un botón «Instalar la app» (con ayuda en iPhone); se oculta si ya la tienes instalada.',
      'Modo sin conexión: una vez visitado, el juego en solitario abre y funciona sin red (modelos, texturas y código guardados en el dispositivo). Amigos mostrará su aviso de sin conexión. Las actualizaciones llegan en cuanto hay red y se avisa con «Hay una versión nueva: recarga para actualizar»; nunca se recarga sola a mitad de partida.',
      'El juego detecta si lo usas con el dedo (móvil, tableta) o con ratón y teclado, y adapta los controles al girar, cambiar el tamaño o conectar un ratón. En Ajustes → Controles puedes forzar «Táctil» o «Ratón y teclado» (útil en tabletas con teclado o portátiles táctiles).',
      'Controles táctiles: botones de 44 px también en tabletas grandes; los botones − + y los textos de ayuda y del tutorial no mencionan teclas. Al colocar o mover un mueble, tocas una casilla para ver dónde queda y confirmas con «✔ Colocar aquí» (o tocando otra vez la misma casilla). Tocar un mueble lo elige: Mover, Girar, Guardar, Vender (con segundo toque para confirmar) y ✕ para soltarlo. Un toque largo cancela, como el clic derecho.',
      'El tutorial es más compacto en el móvil y se aparta mientras editas un mueble; con la hoja de un menú abierta, la tarjeta del evento de la calle deja sitio al restaurante.',
    ],
  },
  {
    version: '0.14.0',
    fecha: '2026-12-20',
    cambios: [
      'Eventos de calle: unos 6 de cada 10 días de juego pasa algo que afecta a toda la calle a la vez, también a los vecinos: partido de fútbol, lluvia, fiesta del barrio, inspección de sanidad, ola de calor, turistas, día de mercado o crítico de paso. Cada uno cambia la afluencia, la terraza, la prisa, la valoración o el coste de los ingredientes.',
      'El evento de mañana se anuncia la víspera: la tarjeta del HUD (junto a la hora) dice el de hoy, cómo te afecta a ti (tu barra, tu terraza, tu fregado, tu cámara…) y el de mañana. Púlsala para ver la sección «Evento de hoy» de la pestaña Calle.',
      'Al empezar el día el registro lo anuncia; en la calle 3D llueve, cuelgan banderines (fiesta y fútbol) o hace calima con el calor; algunas reseñas mencionan el evento y «Mientras no estabas» cuenta los eventos de los días que pasaron y cómo te fue cada uno.',
      'De media es casi neutro: los días por categoría quedan como antes (4,2 / 4,7 / 6,3 / 8,1 / 13,1 de media con 8 partidas; antes 4,1 / 4,6 / 6,3 / 8,2 / 13,0).',
      'Partidas v7 → v8: el barrio recibe el evento del día. El evento sale de la semilla de la calle y el día, así que el servidor y el navegador sacan el mismo.',
    ],
  },
  {
    version: '0.13.3',
    fecha: '2026-12-20',
    cambios: [
      'Móvil: los filtros de la Tienda ya no desaparecen. Se aplastaban hasta quedar de 12 px de alto cuando el catálogo era largo; ahora son una fila desplazable de 44 px, con el filtro activo siempre a la vista.',
      'Móvil: pellizca para acercar o alejar la calle y el interior (con los mismos límites que la rueda), arrastra con un dedo para moverte y usa los nuevos botones − + junto a ⟲ ⟳. La página no hace zoom ni se desplaza con esos gestos.',
      'Móvil: los menús son una hoja inferior (46 % de la altura) con el restaurante visible encima, agarradera para ampliarla, reducirla o cerrarla, y los controles de cámara siempre a la vista. La barra de pestañas ocupa todo el ancho con iconos grandes y etiqueta corta. En horizontal, la hoja pasa a una columna a la derecha.',
      'Móvil: el HUD cabe en 360 px, los diálogos (Ajustes, Traspaso, Mientras no estabas) caben y su botón de cerrar queda pegado abajo, y los botones y campos tienen tamaño de dedo.',
    ],
  },
  {
    version: '0.13.2',
    fecha: '2026-12-20',
    cambios: [
      'Opiniones menos repetitivas: el doble de frases por cada motivo (precio, espera, agobio, calidad, limpieza, graciosas y contentos), más reseñas «normales», más frases cortas sobre las mesas y 62 nombres de clientes distintos.',
    ],
  },
  {
    version: '0.13.1',
    fecha: '2026-12-20',
    cambios: [
      'El estilo del restaurante ya no se cambia con dinero: se elige al traspasar el local a la siguiente categoría (en el diálogo de traspaso, con lo que gusta más a cada tipo de cliente). Si no eliges, se queda el de ahora. La pestaña Estilo de la Tienda solo muestra el estilo actual.',
    ],
  },
  {
    version: '0.13.0',
    fecha: '2026-12-20',
    cambios: [
      'Mejorar muebles: elige un mueble colocado en el interior 3D y pulsa «Mejorar (nivel 2 · coste)». Cada mueble tiene hasta 3 niveles (★☆☆): el nivel 2 cuesta 3 veces su precio base y el 3, 8 veces (escalado por la categoría). El bar y la casa de comidas solo llegan al nivel 2; de la marisquería en adelante, al 3.',
      'Cada nivel da +15 % del efecto del mueble (+30 % en el nivel 3): fogones, horno, freidora y fogón de arroces cocinan más rápido, el fregadero friega más, la cámara da más frescura (calidad) y la decoración más ambiente. Las mesas, la barra y la terraza dan propina: +5 % (o +10 %) de lo que paga quien se sienta en ellas, sin cambiar las sillas.',
      'Los muebles mejorados se ven algo más grandes y con sus estrellas encima (también al visitar el local de un vecino), y al mejorarlos rebotan con confeti y suena el sonido de misión cumplida. Si guardas uno mejorado conserva su nivel en el almacén; al venderlo te devuelven también la mitad de lo invertido en mejorarlo.',
      'Es progreso extra y opcional: ninguna misión lo pide y los días por categoría casi no cambian (4,0 / 4,6 / 6,3 / 8,2 / 13,0 con un jugador que mejora cuando le compensa).',
      'Partidas v6 → v7: los muebles que ya tenías quedan en el nivel 1. El servidor repite la acción de mejorar como las demás y el nivel viaja con el estado a Postgres.',
    ],
  },
  {
    version: '0.12.0',
    fecha: '2026-12-20',
    cambios: [
      'Si al acabar el día no tienes dinero para pagar los sueldos, el contador de monedas se queda en negativo (en rojo) en lugar de quedarse en 0. Es una deuda: no puedes comprar hasta recuperarte con los ingresos.',
      'Sonido: música tranquila de fondo, murmullo de restaurante que crece con la gente que hay dentro y efectos (cobro, campanilla de la puerta, clic, muebles, misión cumplida, subida de categoría y error). Todo se genera en el navegador, sin archivos de audio.',
      'Botón de sonido en la barra de arriba (tecla M) y volúmenes de música y efectos en Ajustes. Se guardan en tu navegador; el sonido empieza con el primer clic. Con un mueble elegido, M sigue moviéndolo.',
      'Sensación de juego en 3D: monedas y «+importe» que flotan sobre la mesa cuando un cliente paga, confeti al cumplir una misión o subir de categoría y un pequeño rebote al colocar un mueble.',
      'Tutorial por objetivos en el primer arranque: una tarjeta «Tutorial» con el objetivo actual y el progreso (n/6) te lleva por seis pasos (colocar una mesa, ajustar la carta, contratar un camarero, mejorar la fachada, ver las misiones y asomarte a la calle), con un resaltado pulsante sobre el botón o la pestaña que toca.',
      'Se puede ocultar con la ✕, saltar con «Saltar tutorial» y volver a verlo con «Repetir tutorial» (en Ajustes y en la pestaña Local). Si ya tenías una partida avanzada no te aparece.',
      'Misiones diarias: cada día de juego (30 minutos reales) tu local recibe tres misiones cortas —fácil, media y difícil— como atender clientes, cobrar, mantener la valoración o servir raciones de un plato de tu carta. Las cifras se ajustan a lo que hiciste ayer y los premios en monedas, a la categoría del local; con las tres hay un premio extra. Se cumplen solas mientras el local trabaja (también sin ti), pero el premio hay que reclamarlo en la pestaña Misiones antes de que acabe el día.',
      'Racha: días seguidos cumpliendo al menos una misión diaria. Desde el segundo día cada día de racha sube los premios diarios un 10 % (hasta +30 %). Se pierde si pasa un día sin cumplir ninguna, por ejemplo si tu local cierra por pasar su límite sin conexión.',
      'Punto rojo en la pestaña Misiones cuando hay premios por reclamar, y aviso al cumplir cada misión diaria.',
      '«Mientras no estabas» trae momentos destacados: tu mejor hora, el plato más pedido, récords batidos, misiones de categoría cumplidas, cómo fueron las misiones diarias (y los premios que se perdieron) y tu racha. En una calle con amigos, también qué vecino te ha adelantado en la clasificación o a quién has adelantado tú.',
      'Partidas v4 → v5: se añaden las misiones diarias y la racha (los vecinos automáticos no llevan). El servidor rehace la acción de reclamar como las demás.',
      'Opiniones: nueva pestaña (💬, tras Misiones; tecla 8, o 9 con el juego en línea porque Amigos sigue en el 8) con las reseñas de tus clientes al estilo de Google: nota media, reseñas recientes con estrellas, texto y autor, y un diagnóstico por causa (precio, espera, agobio, calidad y limpieza) con barras y un consejo concreto para la queja principal, o «Tus clientes están contentos».',
      'Las reseñas salen de lo que de verdad pasa en el local (precio frente a lo que esperaban, espera, mesas apretadas, calidad del plato y platos limpios), unas pocas por intervalo, y alguna es graciosa. No cambian la economía: los días por categoría son los mismos.',
      'Punto rojo en Opiniones cuando llega una reseña de 1–2 estrellas (y aviso en el registro); en el interior 3D la reseña breve («⭐⭐ Tardaron mucho») flota sobre la mesa cuando el cliente paga y se va.',
      '«Mientras no estabas» cuenta las reseñas nuevas con la mejor y la peor, y al visitar el local de un amigo se ve su nota media y dos reseñas destacadas.',
      'Partidas v5 → v6: se añaden las opiniones del local (los vecinos automáticos no llevan). Viajan con el estado al servidor y a Postgres.',
    ],
  },
  {
    version: '0.11.0',
    fecha: '2026-12-20',
    cambios: [
      'Entrar con tu cuenta de Google en la pestaña Amigos, en lugar de Discord. El enlace al correo sigue funcionando; si usas el mismo correo con las dos formas, es la misma cuenta.',
      'Guía de Supabase y herramienta de comprobación actualizadas para Google.',
    ],
  },
  {
    version: '0.10.2',
    fecha: '2026-12-20',
    cambios: [
      'Despliegue de Supabase: el CLI pide confirmar los cambios en producción y en GitHub nadie puede contestar, así que el workflow ahora usa --yes en «db push» y en el despliegue de la función.',
    ],
  },
  {
    version: '0.10.1',
    fecha: '2026-12-20',
    cambios: [
      'Arreglado el despliegue de Supabase: la última versión del CLI sube por defecto a una base de datos local que no existe en GitHub, y el workflow fallaba en «db push». Ahora usa --remote (el proyecto enlazado) y el despliegue de la función usa también el proyecto enlazado.',
    ],
  },
  {
    version: '0.10.0',
    fecha: '2026-12-20',
    cambios: [
      'Mobiliario ahora se llama Tienda y va por filtros: sala, cocina, terraza, decoración, obras, equipo, estilo y almacén (si tienes algo guardado), en vez de un panel con todo.',
      'La barra sienta a gente sola: cada taburete va a su ritmo (llega, pide, come, se va y se limpia) y el camarero atiende cada sitio por separado.',
      'Para subir de categoría hay que tener la fachada y el personal al máximo de la categoría. Cada categoría tiene su tope de mejoras (en el bar, por ejemplo, 2 camareros y 1 cocinero) y en el lujo llegan al máximo real, que ahora es de 10 camareros, 6 cocineros y 8 friegaplatos. Si ya tenías más, los conservas.',
      'Misiones reequilibradas (unos 38 días de juego del bar al lujo) y el restaurante de lujo cobra ×8.',
      'Calles con amigos: eliges cuántos vecinos automáticos hay (0–5), invitas con un enlace, ves quién está conectado y desde cuándo, los cambios llegan al momento y hay clasificación de carrera.',
      'Visitas: desde la pestaña Calle (o con doble clic en una fachada) entras a ver por dentro el local de cualquier vecino o amigo, solo mirando.',
      'Herramienta para comprobar el despliegue de Supabase (herramientas/comprobar-supabase.mjs) y guía actualizada.',
    ],
  },
  {
    version: '0.9.0',
    fecha: '2026-12-19',
    cambios: [
      'Categorías del local: empiezas con un bar de barrio y, al cumplir sus misiones, lo traspasas y vuelves a empezar en una casa de comidas, luego una marisquería, una cocina de autor y un restaurante de lujo. Cada categoría cobra más (×1,6 a ×6) y cuesta algo más montarla (×1,4 a ×3,8).',
      'Nueva pestaña Misiones (tecla 7): seis misiones por categoría, mezcla de cifras (clientes o ingresos en un día, fama, clientes en total) y de montaje (mejoras, muebles, plazas, recetas), con su progreso y el botón de traspasar. Amigos pasa a la tecla 8.',
      'Avisos al cumplir cada misión, insignia de la categoría junto al nombre del local y clasificación de la calle ordenada por categoría.',
      'Se nota en 3D: placa con estrellas en la fachada (y faroles en el lujo) e interiores más elegantes en las categorías altas (zócalo, molduras, alfombras, manteles y apliques).',
      'Los vecinos automáticos también suben de categoría al cumplir sus misiones; cada amigo sube a su ritmo.',
    ],
  },
  {
    version: '0.8.0',
    fecha: '2026-12-19',
    cambios: [
      'Servicio de verdad dentro del local: los clientes entran por la puerta (o por la terraza) cuando hay mesas libres, leen la carta, llaman al camarero, él toma nota y la lleva al pase, la cocina la prepara, el camarero sirve los platos, comen, se van y el camarero recoge y limpia la mesa.',
      'Bocadillos sobre las mesas: carta mientras eligen, «!» cuando llaman y un reloj mientras esperan la comida. Los platos listos aparecen en el pase y los fuegos solo arden con comandas en marcha.',
      'Los camareros ya no van de un lado a otro sin parar: atienden por prioridad (servir, tomar nota, limpiar) y, si no hay nada que hacer, esperan junto al pase. Al entrar en el local a media jornada ya hay gente en distintas fases de la comida.',
      'Es solo la escenificación: la simulación, la caja y el servidor no cambian. También en la planta 2D.',
    ],
  },
  {
    version: '0.7.1',
    fecha: '2026-12-19',
    cambios: [
      'Publicación en GitHub Pages más segura: si GitHub también publica la rama sin empaquetar (fuente «Deploy from a branch»), el workflow espera a que termine y publica el build encima, en vez de jugárselo a quién acaba antes. Sin el build, el juego no cargaba («Failed to resolve module specifier»).',
    ],
  },
  {
    version: '0.7.0',
    fecha: '2026-12-19',
    cambios: [
      'Interfaz de juego a pantalla completa: la calle o el interior ocupan toda la ventana y el HUD flota encima (placa con el nombre del local, monedas, fama, clientes y la hora). Botón de pantalla completa (tecla F) y Ajustes (⚙️) con la calidad, los controles y los créditos.',
      'Barra de menús abajo con un icono por categoría: un clic (o su tecla) abre la ventana de ese menú y otro clic, Esc o ✕ la cierra. En pantallas anchas el mundo deja sitio a la ventana; en el móvil, la ventana sube desde abajo y se aparta al colocar un mueble.',
      'Mejoras más vistosas: cada una con su icono y color, puntos de nivel (o barra si tiene muchos niveles), el sueldo si es personal y un botón grande con el precio. Brillan cuando te las puedes permitir y se doran al llegar al máximo.',
      'Catálogo de muebles con una foto cuadrada de cada artículo (sacada de su propio modelo 3D), lo que ocupa, cuántos tienes colocados y lo que aporta. El almacén usa las mismas tarjetas.',
      'Nueva tipografía redondeada (Fredoka, licencia OFL) y avisos y novedades flotando sobre el mundo.',
    ],
  },
  {
    version: '0.6.0',
    fecha: '2026-12-17',
    cambios: [
      'Fase 4: calles con amigos. Nueva pestaña Amigos (tecla 7): entra con tu correo (enlace mágico, sin contraseña) o con Discord, abre una calle y pasa su código de 6 letras, o únete con el de otro.',
      'Cada amigo ocupa el hueco del vecino automático que menos ha invertido y empieza un local nuevo. La partida en solitario se queda como está y se puede volver a ella.',
      'El servidor manda: el navegador solo envía lo que haces y cuándo; el servidor lo rehace con la misma simulación y rechaza lo que no cuadra (dinero inventado, compras imposibles). Tu navegador va por delante y se pone de acuerdo con el servidor al sincronizar.',
      'Si nadie juega, cada local cierra al pasar su límite sin conexión y la calle se duerme.',
      'Servidor en Supabase: base de datos con RLS y migraciones, función Edge `sync` y workflows para desplegarlo y para que el proyecto gratuito no se pause. Mientras no se configure, el juego publicado sigue siendo solo en solitario.',
      'Los locales de tus amigos salen como «Amigo» en la pestaña Calle, y su llegada aparece en las novedades.',
    ],
  },
  {
    version: '0.5.0',
    fecha: '2026-12-17',
    cambios: [
      'Fase 3: la calle en 3D. Una maqueta con los seis locales en fila (el tuyo en el centro), sus pisos con balcones de forja, azoteas, farolas, árboles, paso de cebra y coches.',
      'Las fachadas cambian con las mejoras: rótulo con el nombre (más vistoso y luminoso con cada nivel), toldo de rayas, guirnalda de bombillas, pizarra del menú y terraza con sombrillas. Por el escaparate se ve a los clientes comiendo según lo lleno que está cada local.',
      'Peatones que pasean y clientes que entran en cada local según la simulación; al cobrar sale el «+» encima de tu local.',
      'Cámara en raíl a lo largo de la acera: ←/→ (o A/D) y arrastrar la recorren, Z/X la giran un poco, la rueda o +/− acercan. Elegir un local en la pestaña Calle lleva la cámara hasta él; doble clic en el tuyo para entrar.',
      'Día y noche: el sol cruza la calle, al atardecer se encienden las farolas, los rótulos, las ventanas de las casas y las salas de los restaurantes.',
      'Efecto maqueta (tilt-shift) en calidad media y alta. Calidad baja: sin sombras, sin efecto y muñecos sencillos. Sin WebGL, se sigue viendo la calle en 2D.',
    ],
  },
  {
    version: '0.4.3',
    fecha: '2026-12-17',
    cambios: [
      'Publicación en GitHub Pages: un workflow hace el build con Vite (tras pasar los tests) y sube dist/. Sin el build, Pages servía los archivos sin empaquetar y el interior 3D no cargaba («Failed to resolve module specifier "three"»).',
    ],
  },
  {
    version: '0.4.2',
    fecha: '2026-12-17',
    cambios: [
      'Personajes del interior con modelo y animaciones: clientes, camareros y cocineros salen del pack CC0 «Mini Characters» de Kenney (seis hombres y seis mujeres de estilo chibi), con un esqueleto y unos clips compartidos por todos.',
      'Los clientes se sientan de verdad en las sillas y taburetes mirando a la mesa, miran a su alrededor y se llevan el tenedor a la boca; los camareros andan con la bandeja en la mano en la dirección de la marcha; los cocineros, de blanco y con gorro, trabajan de cara a los fuegos.',
      'Cada personaje lleva su propia animación con un desfase según su semilla, para que la sala no se mueva al unísono.',
      'Más ligero: un personaje con modelo son dos mallas en lugar de unas diecisiete piezas; con el local lleno se dibuja con menos de la mitad de llamadas. En calidad media los personajes no dan sombra; en alta, sí.',
      'Los personajes hechos por código siguen de respaldo: mientras cargan los modelos, si no cargan y con calidad baja.',
      'Comprobación del navegador más fiable: espera a que cargue la partida en vez de un tiempo fijo.',
    ],
  },
  {
    version: '0.4.1',
    fecha: '2026-12-17',
    cambios: [
      'Interior 3D con texturas de verdad: suelos de tarima, baldosa, barro y tatami, cocina, terraza, acera, calzada, ladrillo y enlucido con fotos PBR CC0 de ambientCG (en torno a 1 MB en total).',
      'Calidad media: color y rugosidad; calidad alta: además relieve. Con calidad baja, mientras cargan o si fallan se siguen usando las texturas hechas por código.',
      'Créditos y ASSETS.md con los materiales de ambientCG usados.',
    ],
  },
  {
    version: '0.4.0',
    fecha: '2026-12-17',
    cambios: [
      'La calle: tu local comparte acera con cinco vecinos que lleva la máquina, cada uno con su estrategia (barato y rápido, cocina de autor, casa de comidas, para turistas y bar de tapas), su estilo y sus precios.',
      'Los vecinos compran con las mismas reglas que tú y también mientras no juegas. Nunca invierten más que tú (más un pequeño margen): la calle crece a tu ritmo, sin escaparse ni quedarse dormida.',
      'Reparto de clientes entre todos los locales: cada local trae sus paseantes y su «comer en otra parte», así que con locales iguales cada uno tiene los mismos clientes que estando solo, y ser mejor que el vecino te da más.',
      'Pestaña Calle (tecla 6): clasificación del día con cuota de clientes, fama, precio medio y plazas; fama del barrio; novedades de los vecinos. También salen en el registro y en «Mientras no estabas».',
      'Vista de la calle con las seis fachadas (la tuya en el centro); clic en una fachada para verla en la pestaña Calle.',
      'Partidas v2 → v3: se añaden los vecinos sin tocar tu local. Simulador de equilibrio por terminal: herramientas/equilibrio.mjs.',
      'Más rápido: el análisis del plano se guarda en caché; ponerse al día tras 24 h con la calle llena tarda en torno a un segundo.',
    ],
  },
  {
    version: '0.3.0',
    fecha: '2026-12-17',
    cambios: [
      'Interior en 3D: diorama isométrico con paredes recortadas, suelos y paredes según el estilo, cocina con azulejos, acera, calzada y terraza con sombrillas.',
      'Muebles, cocina y comida con los packs CC0 de KayKit (Kay Lousberg); personajes chibi, texturas y los objetos sin modelo, hechos por código. Si un modelo no carga se usa la versión hecha por código.',
      'Clientes sentados con su plato, camareros que llevan bandeja del pase a las mesas, cocineros con gorro junto a los fuegos y llamas cuando la cocina trabaja. De noche, luz cálida y lámparas encendidas.',
      'Editor del plano en 3D: fantasma verde o rojo al colocar, marco amarillo en lo seleccionado, aviso rojo en las mesas sin paso y selección por la forma del objeto.',
      'Cámara: Z y X giran 90°, la rueda acerca y arrastrar desplaza. Ajuste de gráficos (baja, media, alta) guardado en la clave la-calle:calidad.',
      'Si el navegador no tiene WebGL, el interior se sigue viendo y editando en 2D. La vista 3D se carga aparte para que el juego arranque rápido.',
      'Paso a Vite: npm run dev para jugar, npm run build para publicar. Ventana de créditos y ASSETS.md con las licencias.',
    ],
  },
  {
    version: '0.2.0',
    fecha: '2026-12-17',
    cambios: [
      'Interior montado a mano: plano en cuadrícula con cocina, sala y terraza; 16 objetos (mesas de 2, 4 y 6, barra, decoración, fogón, fregadero, freidora, horno, cámara, fogón de arroces, mesas de terraza y macetas) que se compran, colocan, mueven, giran, guardan en el almacén y venden.',
      'La distribución cuenta: las mesas sin camino desde la puerta y el pase no se usan, la distancia del pase a las mesas frena a los camareros y llenar la sala de mesas baja el ambiente.',
      'Ampliar el local hace crecer la sala y la cocina sin mover nada; el permiso de terraza añade filas en la acera. Las recetas piden su equipo colocado.',
      'Migración de partidas v1 a v2: las mesas y el equipo comprados por niveles pasan a ser objetos colocados.',
    ],
  },
  {
    version: '0.1.0',
    fecha: '2026-12-17',
    cambios: [
      'Base del proyecto: formato de números grandes, reloj común del juego y generador aleatorio repetible.',
      'Datos del juego (5 perfiles de cliente, 15 platos, 20 mejoras, 4 estilos) y puntuación con la que cada cliente elige local.',
      'Simulación determinista por intervalos de 5 minutos: colas, capacidad, cobro, sueldos, valoraciones y fama. Acciones del jugador como funciones puras.',
      'Mejora «Ampliar el local» y herramienta herramientas/codicioso.mjs para ver el ritmo de progreso.',
      'Progreso sin conexión (4 h al empezar, +2 h por encargado de noche, máximo 24 h) y guardado local con migraciones.',
      'Interfaz jugable: barra con monedas, fama, clientes y reloj; pestañas Cocina, Sala, Personal, Menú, Fachada y Local (teclas 1–6); precios por plato; investigación de recetas; estilos de decoración; registro del día y ventana «Mientras no estabas».',
      'Vista 2D provisional de la calle con ciclo de día y noche, peatones, clientes que entran, monedas que saltan y fachada que cambia con el toldo, el rótulo, las luces, el escaparate y la terraza.',
      'Comprobación automática en el navegador con Playwright (npm run navegador).',
    ],
  },
];
