# La Calle

Idle de gestión de restaurantes para jugar con amigos: cada jugador tiene un local en la misma calle y los
clientes simulados eligen dónde comer según el precio, la fama, el menú, la espera y el aspecto.

**Estado: fase 4 (calles con amigos).** Tu restaurante comparte calle con cinco vecinos que lleva la máquina;
los clientes simulados se reparten entre todos. **Con una cuenta puedes abrir una calle e invitar a tus amigos**
con un código (hasta 8 locales): cada uno abre el suyo y el servidor comprueba cada compra. **La calle y el interior se ven en 3D** como una maqueta, con el
interior montado a mano. Dinero, mejoras, precios, recetas, progreso sin conexión y guardado local. El diseño completo está en
[`docs/superpowers/specs/2026-12-17-la-calle-design.md`](docs/superpowers/specs/2026-12-17-la-calle-design.md)
y el plan de esta fase, en [`docs/superpowers/plans/`](docs/superpowers/plans/).

## Cómo jugar

Hace falta Node 20 o posterior. Instala las dependencias y arranca el servidor de desarrollo:

```bash
npm install
```

```bash
npm run dev
```

Después, abre la dirección que muestra (normalmente `http://localhost:5173`). Para publicar, `npm run build`
deja una web estática en `dist/` que funciona en cualquier subcarpeta (por ejemplo, GitHub Pages).

**GitHub Pages:** el workflow `.github/workflows/pages.yml` hace el build y publica `dist/` en cada cambio de `main`.
Para activarlo, en el repositorio: *Settings → Pages → Source: GitHub Actions*. Si la fuente sigue en «Deploy from a
branch», GitHub publica además la rama sin empaquetar, que no carga (necesita el build de Vite): el workflow espera a
que esa termine y publica el build encima, y deja un aviso para que cambies la fuente.

- **Pantalla completa como un juego**: el mundo ocupa toda la ventana y la interfaz flota encima. Arriba, el
  nombre de tu restaurante, las monedas, la fama, los clientes y la hora; ⛶ (o **F**) pone la pantalla completa y
  ⚙️ abre los ajustes (calidad de los gráficos, controles y créditos). Abajo, la **barra de menús**: un clic (o las
  teclas **1–8**: Misiones en el 7, Amigos en el 8 con el juego en línea y Opiniones en la siguiente, 8 o 9) abre la
  ventana de esa categoría y otro clic, **Esc** o ✕ la cierra. **T** abre el árbol de habilidades del prestigio.
  Las mejoras salen como tarjetas con su icono, sus niveles y el precio; los muebles, como un **catálogo con la foto
  de cada artículo**. En el móvil, la ventana sube desde abajo.
- **Móvil (pantalla táctil)**: el juego se maneja con el dedo, aunque el teclado y el ratón siguen siendo lo principal.
  En vertical, la barra de menús ocupa todo el ancho con iconos grandes y una etiqueta corta (Tienda, Equipo, Carta,
  Fachada, Local, Calle, Metas, Reseñas); el menú sube como una **hoja inferior** de un 46 % de la altura, con el mundo
  visible encima, una agarradera en la cabecera (deslizar hacia arriba la **amplía**, hacia abajo la reduce y, ya
  reducida, la cierra), el botón ⤢ para ampliarla y ✕ para cerrarla. En horizontal la hoja es una columna a la
  derecha y el mundo se queda con el resto. En la calle y en el interior: **pellizcar** acerca o aleja (con los mismos
  límites que la rueda), **arrastrar con un dedo** recorre la calle o desplaza el interior, y en la esquina hay
  botones **− +** y ⟲ ⟳ para el zoom y el giro (solo en pantallas táctiles o estrechas; también van **+/−** del
  teclado en el interior). Los filtros de la Tienda son una fila desplazable con el filtro activo siempre a la
  vista y objetivos de 44 px. Los diálogos caben en 360×740 y su botón de cerrar queda pegado abajo.
  *Pendiente del móvil:* el pellizco acerca al centro de la vista (no al punto entre los dedos) y no hay giro libre con
  dos dedos. En tabletas de 900 px o más en vertical se usa la disposición de escritorio, pero con los controles táctiles.
- **Controles según el dispositivo** (`js/ui/dispositivo.js`): el juego detecta si el puntero principal es el dedo
  (`pointer: coarse` / `hover: none`, o un aparato táctil sin ratón) y si es un móvil (lado corto < 700 px), una tableta
  (hasta 1100 px) o un ordenador; lo apunta en `<body>` (`tactil`, `movil`, `tableta`, `escritorio`, `instalada`,
  `data-dispositivo`) y se reevalúa al girar, cambiar el tamaño o conectar un ratón. **Ajustes → Controles** permite
  forzar «Táctil» o «Ratón y teclado» (clave `la-calle:controles`), para tabletas con teclado y portátiles táctiles.
  Con controles táctiles: botones − + y objetivos de 44 px, textos sin teclas y edición de muebles con el dedo: al
  comprar, colocar o mover, se toca una casilla (aparece el fantasma) y se confirma con **✔ Colocar aquí** o tocando de
  nuevo esa casilla; tocar un mueble lo elige (Mover, Girar, Guardar, Vender con segundo toque, ✕ para soltarlo) y un
  **toque largo** cancela, como el clic derecho.
- Un día de juego dura **30 minutos reales**: desayunos (7–11), comidas (13–16), meriendas (17–19:30) y cenas (20:30–24).
- Los clientes (estudiantes, oficinistas con prisa, familias, turistas y gourmets) comparan tu precio, la calidad,
  la espera, el ambiente y la fama con «comer en otra parte».
- **La calle en 3D**: una maqueta con los locales en fila, peatones que entran a comer, coches, farolas y el
  paso del día a la noche. La cámara va en un raíl a lo largo de la acera: **←/→** (o **A/D**) o arrastrar la
  recorren, **Z/X** la giran un poco y la rueda (o **+/−**) acerca. Las fachadas cambian con tus mejoras (rótulo,
  toldo, guirnaldas, pizarra, terraza) y por el escaparate se ve a la gente comiendo. Clic en una fachada para ver
  ese local en la pestaña **Calle**; doble clic en la tuya para entrar. Sin WebGL, la calle se ve en 2D. Desde la
  0.40.7 la calle tiene **más vida y más detalle** (todo es solo visual): lluvia con asfalto mojado, charcos y reflejos;
  nieve que se acumula y se derrite; decoración de temporada (Navidad, primavera, verano, otoño y fiestas del barrio);
  tres modelos de coche que paran en el paso de peatones, bicis, perros, palomas y un gato; un plano de presentación
  al abrir la calle (🎬 o **C**) y una **foto con marco** (📷 o **V**) que se descarga o se comparte. Los tres ajustes
  («Decoración de temporada», «Vida en la calle» y «Plano de presentación») están en ⚙️ Ajustes. Detalle y
  presupuesto por calidad: [`docs/graficos.md`](docs/graficos.md).
- **Entra al local** (tecla **E**) para verlo por dentro: un diorama en 3D con las paredes de delante recortadas.
  **Z** y **X** giran la cámara, la rueda (o **+/−**) acerca y arrastrando se desplaza. En **Ajustes** (⚙️) eliges calidad baja,
  media o alta (sombras, luces, cuántos clientes se dibujan y si los suelos y paredes usan las texturas de ambientCG). Sin WebGL, el interior se ve en 2D desde arriba. En la **Tienda** (con filtros: sala, cocina, terraza, decoración, obras, equipo, estilo y almacén) compras mesas (de 2, 4 y 6),
  barra, decoración, equipo de cocina y mesas de terraza, y las colocas con un clic en el plano. El **estilo** del local ya no se cambia con dinero: se elige en el diálogo de traspaso al pasar a la siguiente categoría (el filtro Estilo solo lo muestra).
- **Mejorar muebles**: al elegir un mueble colocado aparece su nivel (★☆☆) y el botón **Mejorar (nivel 2 · coste)**.
  Hay 3 niveles (el 2 cuesta 3 veces el precio base del mueble y el 3, 8 veces, con los precios de la categoría); el
  bar y la casa de comidas solo llegan al nivel 2 y de la marisquería en adelante, al 3 (`nivelMueble` en
  `datos/categorias.js`). Cada nivel da +15 % del efecto del mueble: los fuegos cocinan más rápido, el fregadero friega
  más, la cámara da más frescura y la decoración más ambiente; las mesas, la barra y la terraza dan un 5 % de propina
  por nivel a quien se sienta en ellas. En 3D el mueble crece un poco y lleva sus estrellas encima (también de
  visita). Guardado conserva el nivel y, al venderlo, devuelve además la mitad de lo invertido en mejorarlo. Es
  opcional: ninguna misión lo pide.
- **Decoración con sentido** (0.22.0): 24 objetos decorativos de sala y terraza (`IDS_DECORACION` en
  `js/sim/datos/objetos.js`), de 1×1 o 2×1 casillas y solo con ambiente: baratos (🪙 15–45: jarrón con flores, cuadro,
  farolillos, reloj de pared, jardinera, espejo, cortinas, guirnalda), medios (🪙 85–300: banco con cojines, biombo,
  tocadiscos, lámpara colgante, mural, estufa de terraza, estantería de vinos, barra de neón, chimenea, acuario) y caros
  (🪙 400–1.200: bonsái, fuente pequeña, parasol de lujo, jardín zen, pérgola, escultura moderna). Se ven en los filtros
  Decoración y Terraza de la Tienda, con su etiqueta de estilo y su foto (todos los muebles la tienen) (`node herramientas/miniaturas.mjs`; si a un objeto
  nuevo aún le falta, se enseña su icono).
  - **Estilo**: cada objeto nuevo lleva `estilos` (1–2 de `taberna`, `moderno`, `rustico` y `japones`, o `[]` si es neutro).
    Si el estilo del local es uno de ellos, su ambiente sube un 25 % (`BONO_ESTILO`; se suma en `analizarPlano`, y la
    huella de su caché incluye el estilo). Los objetos de antes no tienen el campo y no reciben bono.
  - **Rendimiento decreciente** (`factorRepeticion`): de las unidades colocadas del mismo tipo, la 1.ª–3.ª cuentan entera,
    la 4.ª–6.ª a la mitad y de la 7.ª en adelante a una cuarta parte (nuevos: umbrales 3 y 6). Aplica también a las
    plantas, lámparas de pie, vitrinas, rincones de música, macetas y barras, con umbrales mucho más altos (plantas 30/45,
    macetas 50/75, lámparas 24/36, vitrinas 15/22, rincones y barras 8/12; los máximos que llegaron a tener los bots y el
    jugador razonable en 3 semillas × 80 días fueron 22 plantas, 33 macetas, 16 lámparas, 9 vitrinas, 3 rincones y 4
    barras; las unidades compradas, colocadas o no), así que su ambiente no cambia con lo que se compra de verdad. Cuenta la decoración colocada, en el orden del plano.
  - **Bots y herramientas**: los vecinos no compran la decoración nueva (`esDecoracionNueva` en `candidatos` de `bots.js`
    y `motivoObjetoBloqueado`), y las políticas de `herramientas/politicas.mjs` tampoco, para que `equilibrio.mjs` y
    `equilibrar-categorias.mjs` den las mismas cifras que antes; `CON_DECORACION=1` las deja comprarla.
  - Modelos 3D por código en `js/ui/interior3d/modelos.js` (`construirDecoracion`). No hay objetos de pared, así que
    cuadro, espejo, reloj y mural son piezas altas y delgadas sobre caballete o pies. Los que dan luz declaran `res.luz`
    (la vista reparte las pocas luces de punto que permite la calidad) y además usan materiales emisivos.
- **Categorías y misiones**: empiezas con un bar de barrio. En **Misiones** (tecla 7) ves seis retos de cifras
  y de montaje, entre ellos tener la **fachada y el personal al máximo de la categoría** (cada categoría tiene
  su tope de mejoras; en el lujo, el máximo real). Al cumplirlos todos traspasas el local y vuelves a empezar en la categoría siguiente (casa de
  comidas, marisquería, cocina de autor y restaurante de lujo), que cobra más. Cada amigo sube a su ritmo, los
  vecinos automáticos también, y la clasificación de la calle va por categoría.
- **Dificultad creciente**: cada categoría gana más, pero es más difícil que la anterior. Todo cuesta casi tanto
  más como lo que ganas (ingresos ×1,6 / ×2,5 / ×4 / ×8 frente a costes ×1,65 / ×2,25 / ×3,7 / ×5,2 en casa de
  comidas, marisquería, cocina de autor y lujo) y los clientes son más **exigentes** (+5 / +15 / +25 / +35 %):
  la calidad, el ambiente y la fama que perciben se dividen por la exigencia, así que con el mismo montaje un local
  de más categoría atrae algo menos, lo valoran peor y la fama cuesta más. Hay que invertir más en cocina,
  decoración y fama, y cada local dura más que el anterior en vez de menos. `node herramientas/equilibrar-categorias.mjs`
  simula cuántos días de juego cuesta cada una: unos 4,2 / 5,8 / 7,9 / 12,4 / 18,7, unos 49 en total (antes de la
  0.17, unos 36: 4,2 / 4,7 / 6,3 / 8,1 / 13,1). La tabla completa, con 3 y con 8 semillas, está en
  `js/sim/datos/categorias.js`.
- **Misiones diarias y racha**: en **Misiones** hay además tres misiones del día (fácil, media y difícil: atender
  clientes, cobrar, mantener la valoración media o servir raciones de un plato), que se ajustan a lo que hizo tu local
  ayer y dan monedas según la categoría; con las tres, premio extra. Se cumplen solas mientras el local trabaja,
  también sin ti, pero el premio se **reclama** antes de que acabe el día de juego (si no, se pierde). Un punto rojo en
  la pestaña avisa de que hay algo por reclamar. La **racha** cuenta los días seguidos con al menos una misión diaria
  cumplida: cada día desde el segundo sube los premios un 10 % (hasta +30 %) y se pierde si pasa un día sin cumplir
  ninguna (por ejemplo, porque el local cerró al pasar su límite sin conexión).
- **Opiniones** (pestaña 💬, tras Misiones): reseñas de tus clientes al estilo de las de Google. De cada intervalo,
  unos pocos clientes servidos (como mucho 3) dejan estrellas y un comentario; la causa sale de lo que pasó de verdad
  en el local: **precio** (caro frente a lo que esperaban), **espera**, **agobio** (mesas apretadas), **calidad**,
  **limpieza** (faltan platos limpios), alguna **graciosa** o **todo bien**. La pestaña enseña la nota media, las
  reseñas recientes y un **diagnóstico** con barras por causa y un consejo concreto para la queja principal (qué
  plato bajar de precio, qué frena el servicio…), o «Tus clientes están contentos». Una reseña nueva de 1–2 estrellas
  enciende un punto rojo en la pestaña; con el local abierto, la reseña breve («⭐⭐ Tardaron mucho») flota sobre la
  mesa en 3D cuando el cliente paga y se va. «Mientras no estabas» cuenta las reseñas nuevas, la mejor y la peor, y
  al visitar el local de un amigo se ve su nota media y dos reseñas destacadas. Los vecinos automáticos no llevan
  reseñas y las reseñas no cambian la economía (solo se leen los cálculos de la simulación).
- **Eventos de calle**: cada día de juego, unos 6 de cada 10 días pasa algo que afecta a toda la calle a la vez
  (también a los vecinos automáticos): ⚽ partido de fútbol (más gente en cenas y madrugada, sobre todo con barra),
  🌧️ lluvia (sale menos gente y la terraza solo se usa al 40 %), 🎉 fiesta del barrio (+25 % de gente, pero con prisa),
  🧑‍⚕️ inspección de sanidad (premia fregar con holgura y castiga ir al límite), 🥵 ola de calor (postres y platos ligeros;
  sin cámara frigorífica se nota), 📸 turistas, 🧺 día de mercado (ingredientes un 10 % más baratos) y 🧐 crítico de paso
  (más gourmets; premia la fama de 4 ⭐). La tarjeta del HUD dice el evento de hoy, cómo te afecta y el de **mañana**
  (se anuncia la víspera para que te prepares); la pestaña Calle tiene la sección «Evento de hoy», el registro lo
  anuncia al empezar el día, la calle en 3D se moja (lluvia), se llena de banderines (fiesta y fútbol) o se calienta,
  algunas reseñas lo mencionan y «Mientras no estabas» cuenta los eventos de cada día y cómo te fue. El evento sale
  de la semilla de la calle y el día: navegador y servidor sacan el mismo. De media su efecto es casi neutro.
- **Nieve de Navidad**: del 1 de diciembre al 6 de enero (fecha local del navegador) la calle en 3D nieva de forma
  intermitente: unos 1–3 min despejado, ~10–15 s en empezar (cada vez más copos), 45–120 s nevando y ~10–15 s en amainar;
  la duración y la fuerza (nevada fina o fuerte) varían en cada ciclo, y al abrir el juego empieza ya en un punto cualquiera.
  Los copos son partículas reutilizadas (150 / 400 / 900 como tope en calidad baja / media / alta, según la intensidad).
  No nieva en los días de lluvia. En Ajustes aparece «Nieve de Navidad: Sí/No» (solo en temporada; por defecto Sí; se guarda
  en `la-calle:nieve` y se aplica al momento). Es solo visual: no toca la simulación, lo guardado ni la economía. Para
  verla sin esperar: abrir con `?nieve` en la URL (fuerza temporada y nevada) o, en la consola, `laCalle.nieve.forzar(true)`.
- **Dentro se ve el servicio**: en la barra cada taburete va por libre (gente sola, cada uno a su ritmo); los clientes entran cuando hay mesas libres, leen la carta, llaman al camarero
  (bocadillo «!»), él toma nota y la lleva al pase, la cocina la prepara, el camarero sirve, comen, se van y él
  limpia la mesa. En cada viaje los camareros encadenan mesas: después de servir o tomar nota van directos a otra que los llame cerca, o recogen una sucia de vuelta
  (una más por viaje para todos y hasta cuatro con «Ruta combinada», del árbol de prestigio). Sin trabajo, esperan junto al pase. Es solo escenificación: cuánta gente hay lo
  decide la simulación.
  **R** gira, **M** mueve, **Supr** guarda en el almacén y **Esc** termina. Lo guardado se puede volver a colocar o
  vender al 50 %. **Ampliar el local** hace crecer la sala y la cocina sin mover nada.
- **La distribución cuenta**:
  - una mesa sin camino libre desde la puerta y desde el pase de la cocina se marca en rojo y no se usa;
  - cuanto más lejos del pase están las mesas, más tardan los camareros;
    al colocar o mover un mueble, la barra de arriba avisa si ahí bajaría la capacidad («Tus camareros ya frenan: de 9.5 a 9.2»), con las cifras de la pestaña Local (`js/ui/avisoCuello.js`);
  - con más de 0,5 plazas por casilla de sala, la gente come agobiada y baja el ambiente.
- **La calle**: hay cinco vecinos (barato y rápido, cocina de autor, casa de comidas, para turistas y bar de tapas)
  que compran y suben precios con las mismas reglas que tú, también mientras no juegas. Lo que gana un local lo pierde
  otro, pero cada mejora de cualquiera sube la fama del barrio y trae más gente para todos. Los vecinos nunca invierten
  más que tú (más un pequeño margen). En la pestaña **Calle** (tecla 6) ves la clasificación del día y sus novedades;
  haz clic en una fachada para ver ese local.
- Contrata en **Personal**, fija precios e investiga recetas en **Menú** (las recetas piden su equipo colocado),
  mejora la **Fachada** y mira qué te frena en **Local**.
- Mientras no juegas, el local sigue abierto hasta 4 horas (ampliable a 24 con el encargado de noche), pero **sin
  ti el servicio rinde menos**: la primera hora fuera cuenta como si estuvieras y, después, solo te quedas con el
  20 % de lo que gana el local (las pérdidas, como los sueldos de una noche floja, no se reducen; los vecinos
  automáticos no se penalizan). La pestaña **Local** lo recuerda («Sin ti ganas: el 20 % (tras 1 h fuera)»). Al
  volver, «Mientras no estabas» resume clientes, monedas ganadas de verdad («ganaste X en vez de Y») y estrellas,
  y los momentos destacados: la mejor hora, el plato más
  pedido, los récords, las misiones cumplidas (de categoría y diarias, y los premios diarios perdidos), la racha y, en
  una calle con amigos, quién te ha adelantado en la clasificación o a quién has adelantado.
- La partida se guarda en el navegador cada 10 segundos y al cerrar la pestaña.
- **Sonido**: música tranquila de fondo, murmullo de restaurante que crece con la gente que hay dentro y efectos
  (cobro, campanilla de la puerta, clic, muebles, misión cumplida, subida de categoría, error). Todo se sintetiza con
  WebAudio (`js/ui/sonido.js`, sin archivos de audio) y empieza con el primer clic o tecla. El botón del altavoz de la
  barra (o **M**; con un mueble elegido, **M** lo mueve) lo silencia, y los volúmenes de música, efectos y del murmullo de fondo (el ruido de la gente, que sube con los clientes; con 0 desaparece)
  están en *Ajustes*. Se guardan en `la-calle:sonido`. En el interior 3D, al cobrar salen monedas y «+importe» sobre la mesa,
  hay confeti al cumplir misiones o subir de categoría y los muebles rebotan al colocarse.

## Minijuegos

De vez en cuando alguien del local pide una mano: sale una **burbuja 🫧** con un icono flotando sobre el friegaplatos
(el fregadero), un cocinero, un camarero, un cliente, un fogón o una mancha del suelo, en la vista 3D del interior.
Se pulsa la burbuja (con el dedo, también) o el aviso **«🫧 Alguien necesita ayuda»** de arriba a la izquierda (o la
tecla **B**) y se abre un minijuego de 10 a 20 segundos en un diálogo. **Esc** o ✕ lo cierran sin recompensa.

- **Los seis minijuegos** (cada uno en su módulo, `js/ui/minijuegos/<id>.js`): 🧽 *lavaplatos* (frotar dos platos con
  la esponja: arrastrar, o flechas), 🥘 *cocina* (dar la vuelta a la comida con el cursor en la zona verde, tres
  veces: botón, Espacio o Intro), 🥂 *camarero* (mantener la copa de la bandeja en la zona verde: mover el ratón o el
  dedo a un lado, o ← →), 💶 *cliente* (cobrar y dar el cambio exacto con monedas y billetes: tocar, o teclas 1–6 e
  Intro), 🧹 *suelo* (fregar 4 o 5 manchas: arrastrar, o flechas) y 🧯 *sartén* (apagar las llamas pulsando rápido).
- **Los cuatro propios del comercio** (0.37.0; en una tienda salen estos y *suelo*, que es de las dos líneas; en el
  restaurante no salen ni se cobran, y los suyos no se cobran en la tienda, salvo *suelo*). Cada uno tiene su lógica
  pura sin DOM, con `DIFICULTAD` retocable, en `js/ui/minijuegos/<id>Logica.js`: 🥫 *reponer* (500; cada producto, a la
  balda de su sección antes de que acabe el tiempo: teclas 1–4, o flechas y Espacio; las baldas llevan símbolo además de
  color), 📟 *escaner* (500; pasar cada código de la cinta por la zona verde una sola vez: Espacio o Intro, o el botón),
  ⚖️ *fruta* (450; echar y quitar peso en la báscula, un toque afina y mantener acelera: ↑ ↓ y Espacio, o los botones) y
  🛒 *carritos* (450; empujar los carros hasta la fila de huecos del aparcamiento, un puzle que siempre tiene solución, con
  deshacer y reiniciar: flechas o WASD, botones de dirección o tocar la casilla de al lado). El cupo diario y la espera
  entre cobros son comunes a todos. Sonidos propios: `pitido`, `bascula`, `estante` y `encaje` (`js/ui/sonido.js`).
- **Resultado**: «perfecto», «bien» o fallo. El fallo no cuesta nada (no hay recompensa) y deja reintentar.
- **Recompensa**: base del minijuego (400–500 céntimos en un bar de barrio) × multiplicador de la categoría
  (`escalar(base, multiplicadorLocal(local))`, como los ingresos); «perfecto» paga un 50 % más. Se registra en el
  registro del local («¡Ayudaste al friegaplatos! +…»).
- **Límites** (en `js/sim/minijuegos.js`, que valida el servidor): como mucho **4 cobros por día de juego** y al
  menos **30 intervalos** (unos 3 minutos reales) entre dos. Con eso, el máximo diario es el 7,5 % de lo que ingresa un
  día muy flojo de la categoría. Se guardan por local en `local.minijuegos = { dia, hechos, ultimo }` (estado v9).
- **Aparición**: una sola burbuja a la vez; la primera, entre 1,5 y 3 minutos después de abrir el juego y luego una
  cada 5 a 9 minutos; dura 60 segundos y se va sin castigo. No sale con el tutorial en marcha, otro diálogo abierto,
  de visita en un local ajeno ni con la pestaña oculta, ni con el cupo del día lleno.
- **Ajuste**: en *Ajustes → Minijuegos de ayuda* (clave `la-calle:minijuegos`, `si` por defecto o `no`).
- **En línea**: cobrar es la acción `cobrarMinijuego { juego, resultado: 'bien' | 'perfecto' }`, como cualquier otra:
  el navegador la aplica y la manda; el servidor la rehace con `aplicarEnLocal(local, accion, { intervalo })` y rechaza
  ids o resultados desconocidos, el cupo lleno o el cobro demasiado pronto.
- **Añadir uno nuevo**: módulo con el contrato descrito en `js/ui/minijuegos/ayudas.js`, alta en
  `js/ui/minijuegos/index.js`, en `MINIJUEGOS` de `js/sim/minijuegos.js` (id y base) y en `idsMinijuegos` de su línea de
  negocio (`js/sim/datos/negocios.js`). Para probar a mano, desde la
  consola: `laCalle.minijuegos.forzar('cocina')` saca una burbuja ya (y `'reponer'`, `'escaner'`, `'fruta'` o `'carritos'`, los de la tienda).

## Aspecto del local

Pestaña **Tienda → chip «Aspecto»** (el de antes de solo lectura, «Estilo», cuyo texto se queda abajo, plegado). Es
**puramente cosmético**: no cambia lo que ganas, el ambiente, la visibilidad ni la capacidad; solo cómo se ve tu local,
por dentro y por fuera. Cada elemento es una fila de muestras (con el nombre y el precio en el `title` y en la etiqueta
accesible; las pulsables miden 44 px en táctil); la opción elegida lleva ✔. Se aplica al momento, sin recargar.

| Elemento | Opciones | Dónde se ve | Precio (bar de barrio) |
|---|---|---|---|
| Paredes | 8: las del estilo, crema, blanco roto, verde salvia, azul pastel, terracota, rosa empolvado, gris pizarra | paredes de la sala, por dentro | 12 – 20 monedas |
| Suelo | 6: el del estilo, roble oscuro, baldosa gris, azul, menta y barro cocido | suelo de la sala (la cocina y la terraza no cambian) | 25 – 35 monedas |
| Toldo | 8: el de siempre y rojo, verde, mostaza, azul, granate, negro y oro, turquesa | calle (solo si tienes la mejora Toldo) | 8 – 12 monedas |
| Rótulo | 4: tablón, pizarra, letras doradas y neón | fachada, en la calle | 25 – 50 monedas |
| Logo | icono de un conjunto cerrado de 20 (🍴 👨‍🍳 🍕 🍔 🌮 🍣 🥘 🐟 ☕ 🍺 🍷 🍦 🍰 🔥 ⭐ ❤️ 🌙 ☀️ 🍃 👑) + color de 8 | cuadrado junto al rótulo de la fachada | 10 monedas el icono + 4 el color (que no sea el básico) |
| Uniforme de sala | 8 colores | delantal de los camareros | 6 monedas |
| Uniforme de cocina | 6 colores | gorro y delantal de los cocineros | 6 monedas |

- **Acción**: `personalizar { campo, valor }` (`campo`: `paredes`, `suelo`, `toldo`, `rotulo`, `uniformeSala` o
  `uniformeCocina`) o `personalizar { campo: 'logo', icono, color }` (lo que falte se queda como está). Valida el campo y
  el valor contra el catálogo (`js/sim/datos/apariencia.js`, sin texto libre; **sus ids no se renombran nunca**), cobra el
  precio de la opción elegida escalado por `multiplicadorCostes(local)` (como el resto de costes), y es gratis la básica
  (`base`, el aspecto de siempre) y lo que ya tienes. Sin dinero la rechaza («No tienes dinero suficiente.»). Los
  vecinos automáticos no pueden personalizar. El servidor la rehace con `aplicarEnLocal`, como cualquier acción.
- **Estado (v11)**: `local.apariencia = { paredes, suelo, toldo, rotulo, logo: { icono, color }, uniformeSala,
  uniformeCocina }`, con `'base'` en todo y `logo = { icono: 'ninguno', color: 'base' }` por defecto. La migración v10 → v11
  se lo añade a todos los locales (personas y vecinos). Al traspasar el local (`subirCategoria`) el aspecto **se conserva**
  (es de la persona; el estilo, en cambio, se elige al traspasar).
- **Vista (3D)**: el interior tiñe el material existente del suelo (o usa otro de los del juego) y recolorea el enlucido y
  el zócalo de la sala; los uniformes tiñen el gorro y el delantal (el cuerpo del modelo comparte una sola textura de
  paleta, así que no se puede teñir solo la camiseta); la calle pinta el toldo, el tipo de rótulo y el logo (un canvas con
  el emoji sobre el color), y como el estado es compartido, los amigos lo ven en la calle y al visitarte. Los vecinos
  automáticos no cambian su estado, pero la vista les da variedad derivada de su nombre (`js/ui/aspecto.js`). Los
  materiales y texturas que se crean se liberan (`dispose`) al reconstruir la escena.

## Mejoras gráficas del local

Solo se ven en el **interior en 3D** (restaurante y comercio; la vista 2D no se amplía). Todo es visual: no toca `js/sim` ni el
servidor, no cambia ni una moneda. Cada cosa es su módulo en `js/ui/interior3d/`, con tope por calidad gráfica (en **Baja** lo
nuevo es mínimo o se apaga; el reparto está en `docs/graficos-local.md`), sin crear objetos por fotograma y liberado en el `dispose`.

- **Cara de los clientes** (`reaccionesCliente.js`): al pagar, un globo con 😋 (contento), ❤️ (encantado: reseña de 5 estrellas con la
  causa «todo bien»), 😐 o 😠. Sale de lo que ya sabe la interfaz: la **reseña real** que le toca a ese cobro o, si no hay, la valoración
  media del último tramo simulado; sin datos no se pone ninguna. En el restaurante, quien lleva mucho esperando en la mesa pone 😐 y, si la
  valoración real también es mala, 😠.
- **Propinas que vuelan** (`propinas.js`): al cobrar, unas monedas saltan del cliente a la barra (o a la caja, en el comercio) y un «+X» sube
  y se desvanece, con la propina aparte («🪙 +0,50») cuando la hay; las altas (20 % o más, o 2 monedas) llevan destello. Sustituye al «+X» y a
  las monedas de antes (no se dibuja dos veces).
- **Cocina viva** (`cocinaViva.js`): vapor sobre fogones, paellera y freidora solo mientras se cocina, llama sutil en el horno, chispas al
  quedar un plato listo y vapor del café en la barra con gente; en el comercio, destellos al reponer un estante y el «bip» verde de la caja.
- **Celebración** (`celebracionLocal.js`): al subir de categoría o abrir un negocio nuevo, chispas de colores y un breve zoom al local.
  Cualquier tecla, clic, toque o giro de la rueda lo cancela.
- **Foto del local**: botón 📷 (o tecla **C**) dentro del local. Captura el lienzo 3D con marco de postal (nombre del local, fecha y «La Calle») y
  deja descargar el PNG o compartirlo con la Web Share API (`js/ui/fotoLocal.js`: `capturarFoto(renderer, escena, camara, opciones)`).
- **Ajustes** (⚙️): «Efectos del local» (`la-calle:efectos-local`) y «Plano de cámara al subir de categoría» (`la-calle:zoom-celebracion`), en sí por
  defecto. Con `prefers-reduced-motion` no hay partículas, ni vuelo de monedas, ni zoom, y los globos no saltan.
- Pruebas: `tests/graficosLocal.test.js` (reacciones, topes por calidad, propina, plano de cámara, partículas y foto; sin navegador).

## Prestigio

Cuando cumples las misiones del **restaurante de lujo**, la pestaña **Misiones** (sección «Prestigio», siempre visible)
te deja **abrir un nuevo negocio**: cierras el local y vuelves a empezar en una tienda de barrio, pero te llevas
**estrellas de prestigio 🌟** para siempre (⭐ sigue siendo la fama). El botón dice adónde vas («Cerrar el restaurante y abrir una tienda»)
y abre la pantalla **«Próxima apertura»**: qué se pierde, qué se conserva, cuántas estrellas ganas hoy y esperando 4, 8 o 16 días más, y
el estilo del local nuevo. Al terminar el **supermercado** se prestigia igual, y desde entonces la misma pantalla deja **elegir cada vez** entre
«Volver a la hostelería» y «Otra vuelta al comercio» (con la otra línea marcada), con el teclado y con el dedo
([detalle](docs/comercio.md#14-decisiones-tomadas-en-c5)). Los nombres de las mejoras permanentes se adaptan a la línea (en una tienda,
«Propinas» es «Clientes generosos»).

- **Se pierde todo lo del local** (dinero, mejoras, muebles, recetas, precios, fama, récords y estadísticas, como al
  traspasar) y **se conserva lo de la persona**: nombre, aspecto, misiones diarias y racha, minijuegos de hoy, presencia
  y el prestigio. El historial de la carrera apunta el local cerrado con sus estrellas.
- **Cuanto más tardes en reabrir, más estrellas**: `3 + √(ingresos del local de lujo / 30 000 monedas)` (en un supermercado, entre 90 000) + extra por el
  récord de fama (media estrella por décima por encima de 4,0, hasta 3) + extra por reseñas (con 100 o más: 2 con nota
  media ≥ 4 y 1 con ≥ 3,5), hacia abajo y con tope de **20 por vuelta**. La sección enseña siempre «Si reabres ahora
  ganas N 🌟», el desglose y cuántas monedas más hacen falta para la siguiente.
- **Árbol de habilidades** (`js/ui/arbol.js`; [diseño y medidas](docs/arbol-prestigio.md)): 30 mejoras permanentes en cinco ramas, 126 estrellas en total.
  Se abre con 🌟 junto al nombre del local, con la tecla **T** o desde Misiones. Se avanza de izquierda a derecha: algunas mejoras piden otra antes, y el final de
  cada rama (★), haber gastado en ella. Las 8 de siempre (◆) no piden nada.

| Rama | Mejoras (coste en 🌟 por nivel · efecto al máximo) |
|---|---|
| 🛎️ Servicio | 🏃 Manos rápidas 1·1·2 (camareros +12 %) · 🔁 Ruta combinada 1·2·2 (se ahorran la mitad del paseo) · 🔥 Fuegos vivos 1·1·2 (cocina +15 %) · 🪑 Sala ágil 1·2·2 (las mesas rotan +10 %) · 🧤 Manitas 1·1 (minijuegos +50 %) · ★ 🏅 Equipo de oro 3 (camareros, cocina y mesas +5 %) |
| 💰 Negocio | ◆ 🪙 Propinas 1·1·2·2·3 (cobras +20 %) · ◆ 🤝 Proveedores de confianza 1·2·3·4 (costes −16 %) · ◆ 🐷 Ahorros 1·1·2·3 (+1 000 monedas al abrir cada local, escaladas con su categoría) · ◆ 📖 Recetario de la familia 1·2·2 (investigar −50 % y el guiso de lentejas de entrada) · 🧾 Buen ojo para la caja 1·2·3 (+6 % de ingresos) · 🧺 Buen género 1·1·2 (ingredientes −10 %) · 🤲 Equipo fiel 1·1·2 (sueldos −20 %) · ★ 🏛️ Casa grande 4 (+4 % de ingresos) |
| 👥 Clientela | ◆ 📣 Buena fama 1·2·3 (abres con +0,3 ⭐) · ◆ 🏷️ Nombre conocido 1·2·3 (la fachada atrae +12 %) · ◆ 📅 Clientela fiel 1·1·2 (diarias +60 %) · 😊 Buen trato 1·2·2 (valoración +0,10) · 🗣️ Boca a boca 1·2 (fachada +4 %) · ★ 👑 Leyenda del barrio 3 (fachada +3 % y valoración +0,03) |
| 🎨 Aspecto | 🛋️ Decorador 1·1·1 (decoración y aspecto −30 %) · 🖼️ Buen gusto 1·1·1 (el ambiente de los objetos +15 %) · 🗝️ Colección 1·1·1 (6 opciones de aspecto) · 💎 Pieza única 1·1 (exclusivos −40 %) · ★ 🏆 Placa de oro 2 (en la fachada, con los negocios que has abierto) |
| 🛡️ Resistencia | ◆ 🌙 Encargado de confianza 1·1·2·3 (sin ti te quedas con el 30 % en vez del 20 %) · 🕰️ Turno largo 1·1 (4 h más abierto sin ti) · y, contra los sabotajes, 🧽 Persiana lavable 1·1 (duran un 30 % menos), 📹 Ojo avizor 1·1 (defensas −40 %) y 😇 Buen vecino 1 (menos mala fama si te graban) |

- **Qué te frena**: encima de Servicio, el árbol dice qué limita ahora tu local y marca con 💡 las mejoras que lo alivian; la ficha enseña el antes y el después en tu local.
- **Repartir de nuevo** devuelve todas las estrellas gastadas: gratis al terminar cada vuelta (con las misiones de la última categoría cumplidas) y una sola vez en mitad de una.
- **Con el árbol entero, una vuelta dura entre el 40 y el 50 % de la primera** (`herramientas/medir-arbol.mjs`). Quien no compra nada nuevo juega exactamente igual que antes.
  En una tienda las mejoras nuevas dan una cifra menor (con márgenes tan ajustados, cada punto se nota más), y la ficha enseña la de la línea en la que estás.
- **Dificultad por vuelta**: cada negocio nuevo encarece los costes del local un 4 % (hasta el 12 %, desde la 3.ª
  vuelta); los proveedores lo compensan.
- **Exclusivos**: objetos de sala que se desbloquean con las estrellas **ganadas** (no se gastan): estatua del fundador
  (3), vitrina de trofeos (6), lámpara de cristal (10), fuente de piedra (15) y piano de cola (25). Se compran con
  monedas como cualquier mueble (con candado en la Tienda hasta entonces) y se pierden al prestigiar, como los demás.
  En el aspecto: marco dorado del rótulo (1 vuelta) y toldo oro y marfil (2 vueltas).
- **Lo que se ve del árbol**: con «Colección», seis opciones de aspecto que se pagan con monedas (nivel 1, uniformes de gala; 2, paredes de terciopelo y suelo de mármol crema;
  3, toldo de raso y rótulo de cristal; `requiereNodo` en `datos/apariencia.js`); con «Placa de oro», una placa dorada en la fachada con los negocios que has abierto; con
  «Equipo de oro», gorro dorado en la cocina. También los ven los demás de la calle. Lo elegido se conserva al repartir de nuevo las estrellas.
- Las estrellas para gastar salen junto al nombre del local (🌟 N, abre el árbol; lleva un punto si hay algo a tu alcance) y las ganadas de cada vecino, en la
  pestaña Calle. Abrir un negocio nuevo sale en las novedades de la calle.
- **Acciones**: `prestigiar { estilo?, linea? }` (`linea` se rechaza si todavía no toca elegir), `mejorarPrestigio { id }` y `reiniciarArbol`, validadas y rehechas por el servidor. Los vecinos
  automáticos no prestigian, no tienen prestigio y no compran exclusivos.
- **Estado (v12)**: `local.prestigio = { estrellas, total, vueltas, mejoras: { id: nivel }, reinicio? }` (solo personas) y
  `local.linea` (línea de negocio; todos los locales). `destinoPrestigio` decide a qué línea se va al prestigiar: la primera vez,
  siempre a la tienda de barrio (ver [Comercio](#comercio)); terminado el comercio una vez, a la que elija la persona o, si no, a la otra.

**Equilibrio** (medido con una copia de `herramientas/equilibrar-categorias.mjs` que encadena vueltas, el jugador
razonable de `herramientas/politicas.mjs`, semillas 1–3; la primera vuelta no cambia: 48–50 días). N = días que esperas
en el lujo tras cumplir sus misiones; «realista» = vas gastando las estrellas que ganas. El jugador de la herramienta
está siempre presente, así que el Encargado de confianza no se mide.

| N (días) | Estrellas | Vuelta 2 (realista) | Vuelta 3 (realista) |
|---|---|---|---|
| 0 | 9 | 80–88 % de la 1.ª | 78–79 % |
| 4 | 11 | 78–85 % | 77–84 % |
| 8 | 12 | 82–88 % | 79–83 % |
| 16 | 14 | 84–89 % | 81–82 % |

Con el árbol entero (unas 6 vueltas sin esperar): 54–60 % la 2.ª vuelta, 59–60 % la 3.ª y 61–66 % la 4.ª. El doble de
espera da unas 1,3 veces las estrellas (la raíz, ×1,4).

## Modo desarrollador

Una **partida de pruebas aparte** para probar el juego sin estropear nada: saltar a cualquier local, poner dinero,
desbloquearlo todo, tocar el prestigio, avanzar el tiempo o forzar un evento. Está en **Ajustes → Modo desarrollador**
y pide contraseña.

- **Cómo se entra:** Ajustes (⚙️) → «🛠️ Modo desarrollador». Solo desde el juego en solitario: dentro de una calle con
  amigos el botón está desactivado («Sal de la calle con amigos para usar el modo desarrollador»), porque el servidor
  reproduce las acciones y tocar el estado local desincronizaría la calle. No se puede activar con una dirección (URL)
  ni desde la consola.
- **Partida de pruebas aparte (sandbox):** al entrar se carga (o se crea) una partida local separada, guardada en la
  clave `la-calle:desarrollo`. La partida real (`la-calle:partida`) **no se toca ni se guarda** mientras estés dentro,
  y la de la calle con amigos tampoco; la de pruebas no envía ni sincroniza nada con el servidor. Al salir (botón
  «Salir» de la franja roja o <kbd>Mayús</kbd> + <kbd>P</kbd>) vuelves a tu partida real tal cual la dejaste (como
  siempre, el tiempo que ha pasado fuera cuenta como ausencia: puede salir «Mientras no estabas»). La partida de pruebas
  se conserva para la próxima vez; se puede borrar desde el panel.
- **Franja roja y teclas:** mientras estás dentro, el HUD lleva una franja roja fija «MODO DESARROLLADOR · partida de
  pruebas» con los botones «Panel» y «Salir». <kbd>P</kbd> abre y cierra el panel (no choca con otras teclas) y
  <kbd>Mayús</kbd> + <kbd>P</kbd> sale.
- **Panel** (secciones plegables, con botones de 44 px para el móvil):
  - 📍 *Ir a un local*: elige línea y categoría (el selector sale de los datos: cuando haya más líneas aparecerán solas)
    y crea un local nuevo de esa categoría (`crearLocal`) conservando nombre, aspecto, prestigio y misiones diarias.
    «Con todo ya construido» deja las mejoras al máximo de la categoría, todas las recetas, los muebles colocados lo mejor
    posible (cocina equipada, decoración, terraza y mesas hasta que la sala no se agobie o se llegue a las plazas que
    piden las misiones) al nivel máximo de la categoría, y dos unidades más de cada objeto en el almacén.
    También deja la calle de pruebas con 1, 6, 7 u 8 locales, para ver una llena sin reunir a los amigos.
  - 💰 *Dinero*: +1 000, +100 000, +100 M, cantidad exacta y «dinero infinito» (pone 10 000 millones de monedas y lo
    repone si baja de mil millones).
  - 🔓 *Desbloquear todo*: recetas, mejoras al máximo, muebles, misiones cumplidas (marca los récords y construye lo que
    piden), fama máxima y 120 reseñas de nota media 4,5; cada una por separado o todo de golpe.
  - 🌟 *Prestigio*: llenar el árbol o una rama, estrellas para gastar, total ganado y vueltas, para probar el árbol, los exclusivos y las opciones
    del aspecto bloqueadas; también los ingresos acumulados del local (de ellos salen las estrellas al abrir un negocio) y tres botones que terminan una
    línea de golpe (primer lujo, lujo con el comercio ya hecho y supermercado) para probar el paso de una a otra.
  - ⏱️ *Tiempo*: pausar y reanudar, avanzar horas o días (hasta 14 de golpe) **simulándolos de verdad** con `avanzar`, e ir
    a una hora del día (avanza hasta la próxima vez que sea esa hora). El modo lleva su propio reloj; fuera del modo el
    reloj del juego es exactamente `Date.now()`.
  - 🎲 *Eventos y minijuegos*: fuerza el evento de calle de hoy y el de mañana (el de mañana se recuerda para que el cambio de
    día no lo pise) y abre cada minijuego al momento, sin cupo diario (también los cuatro del comercio, aunque el local sea un restaurante: el cobro lo rechazará, como en el juego real).
  - 😈 *Sabotajes*: recibe cualquiera de los diez sin reglas ni esperas (con o sin cámara), quítalo, pon o quita defensas, fija la
    mala fama y borra la protección. El activo y lo que le queda salen en la tabla de estadísticas. Hay también un botón por cada
    minijuego de arreglo (los diez sabotajes) para probarlos sin sabotaje. Para ver cada efecto en 3D, recíbelo desde aquí. Y los diálogos
    de sabotear y de «Buen vecino» con una vecina ficticia.
  - 🎯 *Retos de calle*: empieza cualquiera de los doce de cero, casi conseguido, conseguido o fallado; si hace falta, añade una vecina de prueba.
  - 🧑‍🤝‍🧑 *Clientes y estadísticas*: llena las colas, trae a un cliente especial al momento (o hace que se vaya ya) y muestra en una tabla de solo lectura la fama, el ambiente, la
    capacidad y su cuello de botella, la cola, la espera, los ingresos del día y más.
  - 💾 *Partida de pruebas*: exportar e importar como texto, copiar tu partida real a la de pruebas y borrarla (con
    confirmación).
- **Contraseña:** desde 0.28.0 viene **fijada en el código** (el resumen SHA-256 está en `HASH_DESARROLLADOR`; la contraseña no está en el repositorio) y no se crea ni se cambia desde Ajustes. Sin hash fijado, la primera vez en cada dispositivo se **crea** (dos veces, mínimo 6 caracteres) y las siguientes se pide.
  Solo se guarda un **hash SHA-256 con sal** (WebCrypto) en `localStorage['la-calle:dev-clave']`, nunca la contraseña.
  «Cambiar contraseña» (también en Ajustes) pide la actual. Tras 3 fallos seguidos hay que esperar (5 s, que se duplican con
  cada fallo, hasta 5 min). WebCrypto solo existe en `https` y `localhost`.
- **Fijar la contraseña en el código:** si `HASH_DESARROLLADOR` (en `js/dev/clave.js`, vacío por defecto) no está vacío, la
  contraseña es la que dé ese hash (SHA-256 hexadecimal de `SAL_FIJA` + contraseña, con `SAL_FIJA = 'la-calle:desarrollador:v1:'`)
  y no se puede crear ni cambiar desde el juego. Para generarlo **en local**, sin que la contraseña pase por nadie ni quede
  en el historial del terminal:

  ```bash
  read -rs -p 'Contraseña: ' P && echo && P="$P" node -e "console.log(require('node:crypto').createHash('sha256').update('la-calle:desarrollador:v1:' + process.env.P).digest('hex'))"; unset P
  # o, sin Node: read -rs -p 'Contraseña: ' P && echo && printf '%s' "la-calle:desarrollador:v1:$P" | sha256sum | cut -d' ' -f1; unset P
  ```

  Pega el resultado (64 caracteres) en `HASH_DESARROLLADOR`.
- **Aviso honesto:** esto es una barrera contra curiosos, **no seguridad real**. Todo el código va en el navegador de
  quien abre el juego: cualquiera puede leerlo, saltarse la comprobación o borrar el hash guardado y crear otra
  contraseña (con la fijada en el código, ni siquiera hace falta tocar nada para ver el hash). Lo que sí garantiza es que
  nadie entra por error ni por una URL, y que la partida de pruebas no puede estropear la real ni la de una calle con
  amigos (que, además, valida el servidor).
- **Dónde está el código:** `js/dev/` (sin DOM, con tests): `clave.js` (contraseña y límite de intentos), `reloj.js`,
  `sandbox.js` (guardar, exportar e importar, sesión de entrada y salida) y `herramientas.js` (las funciones de cada
  sección); la interfaz está en `js/ui/desarrollador.js` y el cableado, en `js/ui/app.js`. Va **fuera de `js/sim`**
  (que sigue siendo determinista) y solo llama a la simulación.

## Tutorial

- En el primer arranque aparece la tarjeta flotante **Tutorial** (arriba a la izquierda) con el objetivo actual, el
  progreso (n/6) y un resaltado pulsante sobre la pestaña o el botón que toca. Seis pasos: colocar una mesa, ajustar la
  carta (cambiar un precio o investigar una receta), contratar un camarero, mejorar la fachada, abrir **Misiones** y
  abrir **Calle** (o **Amigos**).
- Cada paso se detecta leyendo el estado de la partida (la simulación no sabe nada del tutorial), así que avanza solo
  al cumplirlo, también si ya lo habías hecho antes.
- La **✕** de la tarjeta la oculta, **Saltar tutorial** lo abandona y **Repetir tutorial** (en Ajustes y en la pestaña
  **Local**) lo muestra de nuevo: si estaba en marcha, sigue donde iba; si no, empieza otra vez y los pasos se pasan
  con **Siguiente**.
- Una partida ya avanzada (más de 30 clientes servidos, personal contratado o categoría superior) no lo ve al
  actualizar. Su progreso va en la clave `la-calle:tutorial` (`{ paso, saltado, completado }`, más `oculto` y `repaso`).
- **En una tienda** el tutorial es otro, de cuatro pasos: poner un mueble de venta, poner otra caja, contratar a un reponedor y
  fichar a un proveedor. Solo se enseña la primera vez que se abre una tienda y guarda su progreso en la clave
  `la-calle:tutorial-comercio`; en el modo desarrollador va solo en memoria, así que se puede probar tantas veces como se quiera.
- Código en `js/ui/tutorial.js`; los textos, en `js/textos.js`. Por ahora no da monedas de premio (eso exigiría una
  acción nueva en la simulación).

## Calles con amigos

- Pestaña **Amigos** (tecla 8): entra con tu correo (te llega un enlace, sin contraseña) o con tu cuenta de Google.
- **Abre una calle** eligiendo cuántos vecinos automáticos quieres (de 0 a 5) y pasa a tus amigos el código de 6
  letras o el **enlace de invitación**, o **únete** con el de otro. Caben **8 locales**: cada amigo nuevo
  abre uno al final de la calle y, si ya hay 8, ocupa el hueco del vecino automático que menos ha invertido. Ser más no quita
  clientes: cada local trae sus paseantes (los números, en [`docs/supabase.md`](docs/supabase.md), «Calles de 8 locales»).
- En la pestaña **Calle** ves quién está conectado (punto verde) o cuándo entró por última vez, la clasificación
  del día y la **de carrera** (categoría y lo ingresado en todos tus locales), y puedes **ver por dentro** el local
  de cualquier vecino o amigo (solo mirar; Esc para volver). Los cambios de los demás llegan al momento (Supabase
  Realtime) y, si no, cada 8 segundos.
- **Quitar a alguien o irse:** el anfitrión (quien creó la calle) puede **quitar de la calle** a otra persona desde la pestaña Calle, y los
  demás pueden **salir de la calle** (pestañas Calle y Amigos), siempre con confirmación. Su local pasa a ser un vecino automático nuevo y
  ese sitio lo puede ocupar otra persona: con la calle llena, la siguiente que se una. Quien sale vuelve a su partida en solitario y puede unirse otra vez con el código,
  desde cero. El anfitrión no puede salir sin ceder antes el puesto. Hace falta desplegar la función `sync` de la 0.39.2
  ([`docs/supabase.md`](docs/supabase.md)).
- **Retos de calle (0.40.8):** con dos personas o más, cada semana real (de lunes a lunes) la calle tiene un objetivo común, de un catálogo de
  doce. En la pestaña Calle se ve lo que lleváis entre todos, lo que ha puesto cada uno y lo que queda. Si se consigue, dos días reales
  con un 5 % más de gente para toda la calle y guirnaldas en 3D, y una estatua para el «Alma de la calle», quien más se pasó de su parte.
  Si no, no se pierde nada. El anfitrión puede apagarlos en «Reglas de la calle». Hace falta desplegar la función `sync` de la 0.40.8; no hay
  migraciones. Diseño y cifras, en [`docs/retos-de-calle.md`](docs/retos-de-calle.md).
- En cada calle llevas un restaurante nuevo; tu partida en solitario se queda como está y puedes volver a ella.
- Tu navegador va por delante (las compras se ven al momento) y manda cada cambio con la hora en que lo hiciste.
  El servidor lo rehace con la misma simulación: si algo no cuadra (dinero inventado, una compra imposible),
  manda él y te avisa. Se sincroniza al momento tras cada cambio y cada 20 segundos.
- Si nadie de la calle juega, la calle se duerme: cada local cierra al pasar su límite sin conexión, contado desde
  la última vez que su dueño estuvo (hizo algo o tenía el juego a la vista; una pestaña oculta que se sincroniza
  sola no cuenta). Sin ti el servicio rinde menos con las mismas reglas que en solitario: el servidor, y tu
  navegador al predecir, hacen la misma cuenta (`js/sim/ausencia.js`).
- **Chat de calle** (pestaña **Chat**, tecla 0): aparece solo cuando juegas en una calle con amigos (en solitario
  no hay pestaña y la tecla 0 no hace nada). Escribe y pulsa **Enter** (o «Enviar»). Es solo de calle: lo leen
  todos los miembros y no hay mensajes privados. Cada mensaje lleva el nombre de quien lo escribe y la hora; los
  tuyos salen a la derecha. Al entrar se cargan los últimos 100. Un punto rojo con el número de mensajes sin leer
  avisa en la pestaña y, con el chat cerrado, suena un pitido suave cuando escribe otro jugador (no suena en
  silencio). La lista baja sola salvo que hayas subido a leer: entonces sale «↓ n mensajes nuevos».
  - Límites: **280 caracteres** por mensaje (recortado y sin vacíos) y **un mensaje por segundo** («Vas muy
    rápido, espera un momento»). El texto siempre se pinta como texto: el HTML no hace nada.
  - Sin conexión el chat avisa, conserva lo que estabas escribiendo y se pone al día solo al volver. El chat no
    forma parte de la partida: no cambia el estado de la calle ni su versión.
  - En el servidor son dos operaciones de la función `sync` (`enviarMensaje` y `listarMensajes`) y una tabla
    `mensajes` que solo pueden leer los miembros de la calle (nadie inserta directamente: solo la función Edge).
    **Tras mezclar esta versión hay que volver a lanzar el workflow manual «Desplegar Supabase»** para crear la
    tabla y publicar las operaciones nuevas.
- Para activarlo en tu copia del juego hace falta un proyecto de Supabase: mira [`docs/supabase.md`](docs/supabase.md).

## Clientes especiales

Catorce personajes con nombre (diez de restaurante y cuatro de tienda) que se dejan caer por la calle. El diseño, las cifras y las decisiones
están en [`docs/clientes-especiales.md`](docs/clientes-especiales.md).

- Vienen de uno a tres al día por línea de negocio, según los locales que haya. Quién y a qué hora sale de la semilla: la pestaña Calle lo anuncia.
- Cada uno elige un local, se queda 75 segundos y se fija en **tres cosas** (platos, espera, precio, ambiente, terraza…) que se ven con su ✅ o ❌.
  Con dos o tres se va contento y deja propina y buena reseña; con menos, una mala. Varias visitas buenas seguidas hacen un **cliente fiel**.
- **Álbum «Clientes que has conocido»**: tecla `C`, o el botón de las pestañas Calle y Opiniones.
- El extra ronda el 1 % de los ingresos. La visita no ocupa plaza ni entra en el reparto de clientes.
- Los estrena la propia web al abrir la partida (acción `estrenarEspeciales`). En las calles con amigos hace falta desplegar la función `sync` de la
  0.40.9; con una anterior no viene nadie y lo demás funciona igual.

## Sabotaje

Gamberradas entre los **jugadores de una misma calle**: pagas unas monedas y le fastidias un rato a un amigo, que lo
arregla con un minijuego o pagando poco. El diseño completo está en [`docs/sabotaje.md`](docs/sabotaje.md).

**Estado: las cinco fases hechas (S5, buen vecino, en la 0.32.0) y, desde la 0.32.1, el anfitrión puede ceder el puesto.** Hay **diez** sabotajes; cada uno se **arregla jugando** (gratis) o pagando, y se
ve en 3D. Del plan no queda nada pendiente; las ideas sueltas están en la sección 7.2 del documento.

**Ceder el anfitrión (0.32.1).** El anfitrión es quien cambia las reglas de la calle; al principio, quien la creó.

- En la pestaña Calle → «Reglas de la calle» todos ven quién es. Él tiene «👑 Ceder el anfitrión»: elige a otro jugador (no valen los vecinos automáticos) y lo confirma.
- Es gratis y las reglas se quedan como están. Solo el nuevo puede devolver el puesto, y hay que esperar 10 min reales entre dos cambios. Le sale un aviso y se
  anota en las novedades.
- **Modo desarrollador → Sabotajes → «Ver «Ceder el anfitrión»»**, con una vecina ficticia.
- **Despliegue:** hay que lanzar «Desplegar Supabase» antes de usar el botón. No hay migraciones. Cómo se ve en la base de datos (y por qué no hay que tocar `creada_por` ni
  `miembros.indice`), en [`docs/supabase.md`](docs/supabase.md#quién-es-el-anfitrión-de-una-calle).

**Lo que añade S5: «🤝 Buen vecino»** (botón junto a «😈 Gastar una broma», en la pestaña Calle y al visitar a otro jugador). Todo es gratis y nada
mueve dinero entre jugadores:

- **🧽 Echar una mano:** arréglale su sabotaje jugando tú el minijuego. Él queda protegido igual que si lo arreglara; a ti te quita 10 puntos de mala fama y se
  ve en la Calle (cuenta una vez al día de juego). Quien gastó la broma no puede limpiarla.
- **📣 Recomendarle:** una vez al día de juego, los dos atraéis un 0,4 % más de gente durante 2,5 min.
- **🤝 Alianza:** uno propone y el otro acepta. No os podéis gastar bromas y atraéis un 0,3 % más mientras dure. Una por persona; romperla avisa y tarda 30 min
  reales, y quien la rompe espera otros 30 para tener otra.
- **🔎 Espiar la carta:** sus platos y precios al lado de los tuyos.
- Recomendar, aliarse y espiar la carta funcionan también con los sabotajes apagados. Con los vecinos automáticos no se puede nada de esto.
- **Modo desarrollador → Sabotajes → «Ver Buen vecino»**, con una vecina ficticia que puede aceptar tu alianza.
- **Despliegue:** cambia la función `sync` (hay que lanzar «Desplegar Supabase» antes de publicar la web). No hay migraciones ni sube la versión del estado.

**Lo que añadió S4:**

- **Cuatro minijuegos nuevos** (`js/ui/minijuegos/arreglos/`, como el de limpieza: sin tiempo límite, sin fallo, sin dinero, ratón, dedo o teclado, y se pueden
  dejar a medias): `espantar` (moscas con matamoscas, palomas con escoba), `desmentir` (la reseña falsa, las reservas fantasma y los papeles de sanidad, con papeleo),
  `rueda` (cambiar la rueda pinchada del proveedor en cuatro pasos) y `cables` (volver a conectar los fusibles del apagón o bajar los mandos de la charanga en el orden en que suenan).
- **Ocho efectos 3D nuevos:** moscas, palomas (se van volando al arreglarlo), reservas fantasma, la furgoneta pinchada, el apagón (solo apaga **ese** local), la charanga,
  la inspección y el globo de la reseña falsa. Con la calidad baja, la mitad de bichos y notas.
- **Diálogo de sabotear con diez bromas**, agrupadas en tres apartados con título fijo al desplazar. En Opiniones, la reseña dudosa también se desmiente jugando.
- **Sonidos nuevos** hechos por código (manotazo, zumbido, aleteo, papel, chispa, tuerca, pinchazo, enchufe y los cuatro mandos).
- **Modo desarrollador → Sabotajes → «Probar los minijuegos de arreglo»** (un botón por variante), y en la consola `laCalle.minijuegos.forzar('espantar:palomas')` o `forzar('apagon')`.

**Lo que añadió S3:**

- **Minijuego de limpieza** (`js/ui/minijuegos/arreglos/`): «🧽 Limpiar» en el aviso de arriba. Pintada: enjabonar, frotar y aclarar (con pintura
  antigrafiti, sin frotar). Basura: recoger las bolsas en el contenedor, barrer los papeles y aclarar. Medio minuto, sin tiempo límite, sin fallo y
  sin dinero; «perfecto» (rápido y sin mojar el rótulo) da el doble de protección. Con ratón, dedo (herramientas un 25 % más anchas) o solo teclado.
  Si lo cierras a medias, «Seguir · N %» continúa por donde ibas (en memoria, hasta que recargues la página).
- **En 3D:** las manchas, la basura, la cámara con su piloto rojo, la alarma que destella y el vigilante, en la fachada de la calle (y a ras de suelo
  dentro del local). Respeta la calidad gráfica y no se ve en la vista 2D.
- **Sonidos nuevos** hechos por código: frotar, bolsa, risita al recibir una broma y «limpio» al arreglar.
- **Modo desarrollador → Sabotajes → «Probar el minijuego de limpieza»**, y en la consola `laCalle.minijuegos.forzar('limpieza')`.

**Lo que hay desde S2:**

- **Regla de la calle:** al crear una calle, casilla «Permitir sabotajes» (marcada por defecto). En las calles existentes (que siguen
  apagadas), el anfitrión tiene un interruptor en la pestaña Calle → «Reglas de la calle»; los demás ven si está activada. Cambiarla
  se anota en las novedades y apagarla pide confirmación (después hay que esperar 30 min para encenderla).
- **Gastar una broma:** botón «😈 Gastar una broma» en cada jugador (no en los vecinos automáticos) de la pestaña Calle y en la barra de
  visita. Abre un diálogo con las bromas (qué hacen, cuánto cuestan y duran, cada cuánto se repiten), explica con claridad por qué una
  no se puede, avisa de lo que se ve en su fachada (cámara, alarma, vigilante) y pide confirmar antes de gastar. Se puede usar con
  teclado, ratón y táctil, y se cierra con Esc. Dice cómo ha ido: hecho, frustrado por la alarma o pillado por la cámara.
- **Si te la gastan:** aviso fijo arriba a la izquierda con lo que ha pasado y la cuenta atrás; al pulsarlo se ve cómo arreglarlo y se
  puede pagar. También sale un aviso al llegar. Es anónimo salvo que tengas cámara. La reseña falsa sale arriba en
  Opiniones como «Dudosa», no cuenta para la nota y se desmiente pagando.
- **Local → Seguridad:** las cuatro defensas (cámara, pintura antigrafiti, alarma, vigilante) con su estado y compra, tu mala fama,
  las últimas bromas recibidas y las revanchas para devolverlas a mitad de precio. «😈 Mala fama» se ve junto al nombre en la pestaña Calle.
- **Novedades:** cuentan lo ocurrido sin decir quién ha sido.
- **Modo desarrollador → Sabotajes:** «Ver el diálogo de sabotear» abre el diálogo con una vecina ficticia (con cámara y alarma si se
  marca); todo lo que se hace ahí es de prueba y no sale de la página.

- **Quién:** solo entre personas y solo en calles con amigos. Los vecinos automáticos ni sabotean ni son saboteados.
- **Se activa por calle:** lo enciende y apaga el anfitrión (quien creó la calle, o a quien le haya cedido el puesto). Las calles nuevas lo traen marcado en el formulario
  (se puede quitar); las que ya existían empiezan apagadas. Apagar es inmediato y quita los activos; para volver a encender hay que esperar 30 min.
- **Diez sabotajes suaves:** pintada, reseña falsa, moscas, basura, palomas, reserva fantasma, proveedor, apagón, ruido e
  inspección. Duran de medio minuto a 5 min reales y ninguno, aunque se ignore, quita de media más de un 1 % de las ventas de un día
  (`node herramientas/medir-sabotaje.mjs`). No tocan el dinero, los muebles ni las mejoras, y no cierran el local.
- **Precio:** del 1,5 % al 2,5 % de lo que ingresa en un día el que sabotea (o la mitad de lo que ingresa el otro, si es más);
  un 50 % más si tu local ingresa más de 2,5 veces lo del otro, y si pasa de 5 veces no puedes.
- **Topes y esperas** (minutos reales): un sabotaje a la vez, dos recibidos y dos hechos cada 30 min; 2,5 min entre dos tuyos,
  15 min para repetir con la misma persona y 30 min para repetir el mismo. Al acabar uno, el local queda protegido 7,5 min (15 si
  el minijuego sale perfecto); 1 h al llegar a la calle y 30 min al traspasar. Sabotear te quita tu protección.
- **Ausentes:** no se puede sabotear a quien lleva 5 min sin dar señales, y lo que ya tuviera se congela hasta que vuelva.
- **Anónimo salvo con cámara:** la víctima solo sabe quién ha sido si tenía cámara de seguridad. Entonces el otro gana mala fama
  (algo menos de clientes; con 60 puntos no puede sabotear) y ella tiene 1 h para devolvérsela a mitad de precio.
- **Defensas** (se pierden al traspasar): cámara, pintura antigrafiti (pintadas y basura, la mitad de tiempo), alarma (frustra uno
  y tarda 1 h en rearmarse) y vigilante por un día (ni te sabotean ni saboteas).
- **Trampas:** la acción solo dice a quién y cuál; el servidor calcula precio, efecto y reglas con su propio estado. Lo que un
  jugador no debe ver de los demás se le quita antes de enviárselo.
- **Para probarlo:** con dos ventanas en `npm run dev` con `?red-prueba` (una crea la calle y la otra entra con el código), o con un solo
  jugador en el modo desarrollador → «Sabotajes» (recibir cualquiera, o ver el diálogo con la vecina ficticia). Además, en la consola de
  desarrollo `laCalle.sabotaje`: `permitir()`, `motivo(local, id)`, `lanzar(local, id)`, `arreglar('pagar')`, `defensa(id)`, `ayudar(local)`,
  `recomendar(local)`, `alianza(paso, local)` y `ceder(local)`.
- **Despliegue:** hay que lanzar «Desplegar Supabase» antes de publicar la web y no se puede volver a la función anterior.

## Avisos

El juego puede avisarte con una notificación aunque no lo estés mirando. Vienen **apagados**: se activan en **Ajustes → 🔔 Avisos**, donde se
elige de qué te avisa, el **horario de silencio** (de 23:00 a 08:00 por defecto) y se pueden probar.

- **Con el juego abierto en segundo plano**: bromas, bromas arregladas, alianzas y recomendaciones, chat, misiones y categoría, y tu local si cierra sin ti.
  Funciona también en solitario y no necesita nada más.
- **Con el juego cerrado** (Web Push): bromas, ayudas, alianzas y chat de tus calles con amigos. Hace falta que el dueño del proyecto ponga unas claves
  y despliegue el servidor; mientras no, Ajustes lo explica y lo demás sigue funcionando.
- Como mucho uno de cada tipo cada varios minutos, sin decir quién te ha gastado una broma ni el texto de los mensajes. Al pulsarlo se abre el juego por donde toca.
- En **iPhone y iPad** solo funcionan con el juego instalado (iOS 16.4 o posterior).

Diseño, pasos para activarlos y dónde funcionan: [`docs/avisos.md`](docs/avisos.md). Código: `js/avisos/` (lógica y suscripción), `js/ui/panelAvisos.js`,
`servidor/textoAviso.js`, `servidor/avisos.js`, `servidor/webPush.js` y los manejadores `push` y `notificationclick` de `public/sw.js`.

## Instalar el juego

La Calle es una **app instalable (PWA)** y, una vez visitada, abre también sin conexión (el juego en solitario; Amigos
avisa de que no hay red). Se publica en https://lowlie4.github.io/La-Calle/ (hace falta https).

- **Android (Chrome o Edge)**: abre la web, pulsa **Ajustes → 📲 Instalar la app** (o el menú ⋮ → «Instalar app» /
  «Añadir a pantalla de inicio») y acepta. Aparece el icono «La Calle» y se abre a pantalla completa.
- **iPhone y iPad (Safari)**: abre la web en **Safari**, pulsa **Compartir** (el cuadrado con la flecha hacia arriba) →
  **Añadir a pantalla de inicio** → Añadir. (Ajustes → «Instalar la app» enseña estos pasos.)
- **Ordenador (Chrome o Edge)**: icono de instalar en la barra de direcciones, o Ajustes → Instalar la app.

Cómo funciona: `public/manifest.webmanifest` (nombre, colores, iconos) y `public/sw.js` (service worker escrito a
mano; el plugin `la-calle-pwa` de `vite.config.js` le añade al construir la versión del juego y la lista de archivos).
Código y página: **red primero**, con la caché solo si no hay red (las actualizaciones llegan al instante y se avisa con
«Hay una versión nueva: recarga para actualizar»); assets con huella, modelos, texturas y miniaturas: **caché primero**.
No toca nunca Supabase, el servidor ni el inicio de sesión. Si algo se queda atascado, abre la web con `?sin-sw`:
da de baja el service worker y borra sus cachés. Los iconos salen de `herramientas/generar-iconos.mjs`
(`node herramientas/generar-iconos.mjs`, SVG renderizado con Playwright a `public/iconos/`).

Pendiente de la PWA y los controles táctiles: probar la instalación en un móvil real (Android e iPhone); arrastrar el mueble con el dedo
(hoy se toca el destino y se confirma); y la última pasada completa de `npm run navegador` tras ajustar la barra de edición
en pantallas estrechas (cada prueba suelta pasó por separado).

### Comercio

La segunda línea de negocio: **tienda de barrio → mercadillo → tienda grande → supermercado**. Diseño, cifras y plan por fases en
[`docs/comercio.md`](docs/comercio.md).

**Estado: fases C1 a C6 hechas (simulación, interfaz, 3D, puerta de entrada, vecinos y minijuegos), versión 0.39.0.** Se llega al comercio
jugando: al prestigiar desde el restaurante de lujo. Lo que queda son ideas (ver la [sección 14.6](docs/comercio.md#146-la-puerta-en-la-interfaz-c5-0390)).
Para probar cualquier parte sin jugar la carrera entera, el [modo desarrollador](#modo-desarrollador) (Panel → «Ir a un local» → Comercio).

- **Cómo funciona:** el camión llena la trastienda a las 6:00, los reponedores pasan el género a las estanterías, los clientes se
  llevan una cesta y las cajas cobran. Si falta género, la cesta se queda a medias y lo cuentan. Hay 6 secciones, 24 productos,
  16 muebles y 7 mejoras propias, y 4 categorías con sus misiones.
- **Lo que cambia:** frenan las cajas y los pasillos en vez de las mesas y la cocina, y se gana por volumen (margen del 45 %).
- **Lo que sigue igual:** reloj, cola, fama, plano y editor, diarias, eventos, ausencia, prestigio y sincronización. No hay
  acciones nuevas: «investigar» es fichar a un proveedor. Los comercios y los restaurantes no se quitan clientes; solo comparten la
  fama del barrio.
- **Sabotajes:** los comercios no entran, ni como víctima ni como autor.
- **Estado (v14):** `existencias`, `reservas` y `reparto` en los locales de comercio. Las partidas v13 cargan sin cambiar una cifra.
- **Vecinos comerciantes** (C6a, 0.36.0): cuando una persona abre una tienda, los dos vecinos automáticos que menos han invertido cierran
  su restaurante y abren la suya (como mucho dos, y no vuelven atrás). Tres estrategias, y un techo de inversión que sale de las personas con
  comercio. Decisiones y medidas en la [sección 15](docs/comercio.md#15-decisiones-tomadas-en-c6a).
- **Equilibrio** (jugador razonable, 8 semillas y 3 barrios): 3,6 / 8,8 / 13,5 / 18,5 días por categoría, 44,4 en total.

**Comercio al día** (fase C3, interfaz, 0.33.0): con un comercio activo todas las pestañas hablan de tienda; el restaurante no
cambia (se comprobó que sus pestañas, filtros, reseñas y eventos salen idénticos).

- **Muebles** (la «Tienda» del restaurante): filtros Venta, Cajas, Trastienda, Acera, Decoración, Obras, Equipo, Aspecto y Almacén.
- **Surtido** (el «Menú»): las seis secciones con su barra de existencias, su precio y su margen, y «Fichar proveedor»; un 📦 avisa
  cuando a una sección le queda menos del 15 % del género.
- **Personal**: cajeros, reponedores y jefe de tienda (tú atiendes una caja y repones como medio reponedor: se ve en 3D y las fichas lo dicen). **Local**: límites de cajas, pasillos, reposición y trastienda, qué te frena,
  próximo camión y qué parte de lo que buscaban han encontrado los clientes.
- **Opiniones y eventos**: reseñas con su tono (20 frases por causa y 5 por sección) y los eventos de calle con su versión de tienda.
- **Calle**: las tiendas llevan su etiqueta de línea; sin bromas ni buen vecino con ellas. **Tutorial** de la primera tienda en cuatro
  pasos y **pantalla del paso** de un negocio a otro («Próxima apertura»), que desde la 0.39.0 abre el botón de prestigio de la pestaña
  Misiones (y, en modo prueba, el Panel → Prestigio del modo desarrollador).
- Código: `js/ui/negocio.js` (textos por línea), `escena.js` (`escenaDe`), `modeloComercio.js` (datos de las pestañas),
  `pasoALinea.js` y `T.negocio.<línea>` en `js/textos.js`. Decisiones en la [sección 12](docs/comercio.md#12-decisiones-tomadas-en-c3).

**La tienda en 3D** (fase C4, 0.38.0): los 16 muebles de comercio hechos por código (con el género que se vacía y se llena según las
existencias y un 📦 cuando queda menos del 15 %), clientes con cesta o carro que miran, hacen cola y pagan, cajeros que escanean y
reponedores con una caja en brazos, el ambiente de cada categoría (madera y baldosa, lonas y adoquín, carriles de luz, suelo pulido y
carteles), cuatro fachadas distintas en la calle y cinco sonidos (escáner, caja registradora, carro, camión y reposición). Con la calidad
baja, un tercio del género y 12 clientes como mucho. La 2D no se amplía. Modo desarrollador → «Vista 3D del comercio» para fijar el llenado
y ver los cuatro ambientes. Código: `servicioTienda.js`, `caminos.js` (compartido con el restaurante), `interior3d/modelosComercio.js` y
`ambienteComercio.js`. Decisiones y medidas en la [sección 13](docs/comercio.md#13-decisiones-tomadas-en-c4).

**La puerta de entrada** (fase C5, 0.35.0 la simulación y el servidor, 0.39.0 la interfaz): al prestigiar desde el lujo se abre una tienda
de barrio, con la pantalla de paso, la elección de línea al terminar el comercio, las franjas del reloj de tienda (🛒 Mediodía), el
icono de línea en las novedades de los amigos y los textos con el artículo bien. **Desplegar la función de Supabase antes que la web.**
Decisiones y medidas en la [sección 14](docs/comercio.md#14-decisiones-tomadas-en-c5).

## Desarrollo

Requisitos: Node 20 o posterior. Dependencias: three.js (vista 3D), Vite (servidor y compilación) y
supabase-js (cuentas; se carga solo si el juego en línea está configurado).

```bash
npm run dev                      # servidor de desarrollo
npm test                         # tests de la lógica (node --test)
npm run navegador                # comprobación en Chromium headless con Playwright (arranca Vite); capturas en capturas/
npm run navegador:amigos         # solo la parte de calles con amigos (dos jugadores con el servidor de prueba)
npm run navegador:movil          # solo la parte móvil (pantalla táctil emulada: filtros, hoja, pellizco, override de controles, editar muebles con toques)
npm run navegador:pwa            # solo la PWA (build en /La-Calle/, service worker, sin conexión, aviso de versión nueva, instalar); ambas van en npm run navegador
npm run probar-bd                # migraciones, permisos y servidor contra un Postgres en Docker
npm run preparar-funcion         # copia js/sim y servidor/ junto a la función Edge antes de desplegarla
node herramientas/miniaturas.mjs # saca las fotos que faltan del catálogo (public/miniaturas/) de los modelos 3D (--todas: rehace todas)
npm run build                    # web estática en dist/
node herramientas/codicioso.mjs 60   # un local solo que compra lo más barato durante 60 días, para ver el ritmo
node herramientas/equilibrio.mjs 20 codicioso   # la calle entera 20 días: reparto de clientes y bola de nieve
node herramientas/equilibrar-categorias.mjs 1,2,3,4,5,6   # días por categoría (SIN_DIARIAS=1: sin cobrar las misiones diarias;
                                 # SIN_MUEBLES=1: sin mejorar muebles; MUEBLES_AGRESIVO=1: mejorándolos de más)
node herramientas/medir-arbol.mjs      # cuánto acorta una vuelta el árbol del prestigio (nada, el viejo, entero, por ramas…; LINEA=comercio)
node herramientas/medir-sabotaje.mjs   # cuánto quita cada sabotaje a la peor hora (unos 10 minutos con las 8 semillas)
BARRIO=2.2 node herramientas/equilibrar-comercio.mjs 1,2,3 90   # lo mismo para el comercio (BARRIO: lo crecida que está la calle)
node herramientas/equilibrar-carrera.mjs 1,2,3 8   # la carrera con cambio de línea: restaurante → comercio → restaurante (8: días de espera antes de prestigiar)
node herramientas/equilibrar-especiales.mjs 30 1,2,3,4 razonable   # cuánto dejan los clientes especiales (días, semillas, políticas)
node herramientas/huella-motor.mjs   # hash de una batería de partidas, para demostrar que un cambio del motor no altera nada
```

## Estructura

- `js/sim/`: núcleo de simulación **determinista** (JavaScript puro, sin DOM). Solo usa operaciones exactas
  (`+ − × ÷`, `sqrt`, `floor`) y un generador aleatorio repetible, para que el servidor pueda recalcular la partida.
  - `tiempo.js`: reloj común (intervalos de 5 minutos de juego = 6,25 s reales).
  - `datos/`: perfiles de cliente, platos, mejoras, objetos del plano y estilos. **Sus ids no se renombran nunca.**
  - `datos/negocios.js` y `negocios/`: **líneas de negocio**. El motor elige las reglas de cada local por `local.linea`
    en un registro donde hoy solo está el restaurante (ver «Líneas de negocio», más abajo).
  - `plano.js`: cuadrícula del interior, colocación, acceso, distancias, agobio y autocolocación; también suma los
    efectos de los muebles según su nivel (campo `nivel` de cada objeto del plano; sin él, nivel 1).
  - `migraciones.js`: conversión de partidas guardadas entre versiones.
  - `local.js`, `clientes.js`, `intervalo.js`: capacidad, decisión del cliente y simulación de un intervalo.
  - `estado.js`, `acciones.js`, `sinConexion.js`: avanzar el tiempo, acciones del jugador y progreso sin conexión
    (límite de horas abierto, `marcarPresencia` y `avanzarCalle`, que comparten el solitario, el servidor y el
    navegador en línea).
  - `ausencia.js`: sin ti el servicio rinde menos. `FACTOR_AUSENCIA` (20 %) y `GRACIA_INTERVALOS` (1 hora real); se
    aplica intervalo a intervalo dentro de la simulación con `local.presenteHasta` y `local.netoAusente`, así que
    da igual en cuántos tramos se simule una ausencia. Medido con un jugador razonable (herramientas/politicas.mjs):
    una marisquería a media categoría ausente 8 horas (con el límite a 24 h) ganaba el 104 % de lo que cuesta
    comprar todas sus mejoras y recetas; ahora, el 31 % (24 h: del 286 % al 68 %). Entrar cada hora de juego
    (herramientas/equilibrar-categorias.mjs) no cambia nada.
  - `misiones.js` y `diarias.js`: misiones de la categoría y misiones diarias con su racha (elegidas con una
    semilla de la partida, el local y el día, para que el servidor saque las mismas).
  - `resenas.js`: reseñas de los clientes (estrellas, causa e ids de frase y autor; historial de 30 y contadores por
    causa en `local.opiniones`) y su diagnóstico. Los textos están en `js/ui/textosResenas.js`.
  - `eventos.js` y `datos/eventos.js`: eventos de calle (el de cada día sale de la semilla y el día; se guarda en
    `estado.barrio.evento = { dia, id, proximo }`) y sus efectos sobre la simulación. Textos en
    `js/ui/textosEventos.js`; el ambiente 3D, en `js/ui/calle3d/ambienteEvento.js`.
  - `minijuegos.js`: minijuegos de ayuda: ids, recompensas y límites diarios que valida el servidor (acción `cobrarMinijuego`).
  - `datos/apariencia.js`: catálogo cerrado del aspecto del local (acción `personalizar`; estado `local.apariencia`, v11). Su vista está en `js/ui/aspecto.js`.
  - `prestigio.js` y `datos/prestigio.js`: prestigio («Abrir un nuevo negocio»): cuándo se puede, fórmula de las
    estrellas, destino (`destinoPrestigio`), árbol de habilidades (`MEJORAS_PRESTIGIO`, `bonoPrestigio`: qué suma cada canal del motor), dificultad por vuelta y líneas de negocio
    (estado `local.prestigio` y `local.linea`, v12). Los exclusivos están en `datos/objetos.js` (`requierePrestigio`) y
    `datos/apariencia.js` (`requiereVueltas`).
  - `sabotajes.js`, `datos/sabotajes.js` y `datos/defensas.js`: sabotajes entre jugadores (estado `barrio.sabotaje`,
    `local.sabotajes` y `local.defensas`, v13): reglas, efectos, precios y lo que se oculta a los demás (`vistaParaVecino`).
  - `vecinos.js` y `datos/vecinos.js`: acciones de buen vecino (recomendar y alianza; echar una mano está en `sabotajes.js`). Estado opcional
    `barrio.alianzas` y `local.vecindad`, sin subir la versión.
  - `especiales.js` y `datos/especiales.js`: clientes especiales (quién viene, a qué local va, qué mira y qué deja). Estado opcional
    `barrio.especiales` y `local.especiales`, sin subir la versión.
  - `retos.js` y `datos/retos.js`: los retos de calle de cada semana (estado opcional `barrio.retos` y `local.retos`, sin subir la versión). Sus textos,
    en `js/ui/textosRetos.js`; la estatua, en `js/ui/calle3d/capaRetos.js`; pruebas en `tests/retosDeCalle.test.js`.
  - `datos/calle.js`: cuántos locales caben en una calle con amigos (`MAX_LOCALES`), para el servidor y la interfaz.
  - `expulsion.js`: quitar a alguien de una calle o salir de ella (su local pasa a ser un vecino automático) y quién es el anfitrión (`esAnfitrion`).
  - `bots.js` y `datos/bots.js`: los vecinos (nombres, estrategias, qué compran y el techo de inversión).
  - `botsComercio.js` y `datos/comercio/bots.js`: lo mismo para los vecinos que se pasan al comercio.
- `js/ui/minijuegos/arreglos/`: minijuegos de arreglo de los sabotajes (registro `ARREGLOS_UI`, aparte del de las bolitas; `limpieza`, `espantar`, `desmentir`, `rueda` y `cables`,
  cada uno con su lógica pura `*Logica.js` y probado en `tests/limpieza.test.js` y `tests/arreglos.test.js`). `js/ui/sabotajeVisual.js` y `sabotajeLienzo.js` son lo visual compartido (semilla → manchas y basura); en 3D lo dibujan
  `js/ui/calle3d/capaSabotajes.js` (calle; los constructores están en `constructoresSabotaje.js` y `constructoresSabotajeCatalogo.js`) y
  `js/ui/interior3d/capaSabotajeInterior.js` (dentro del local); `tests/sabotaje3d.test.js` comprueba su contrato.
- `js/ui/interior3d/graficosLocal.js` (lógica pura), `particulas.js`, `reaccionesCliente.js`, `propinas.js`, `cocinaViva.js` y `celebracionLocal.js`, más `js/ui/fotoLocal.js` y
  `js/ui/panelFotoLocal.js`: mejoras gráficas del interior (ver «Mejoras gráficas del local» y `docs/graficos-local.md`; `tests/graficosLocal.test.js`).
- `js/ui/panelSabotajes.js` y `js/ui/textosSabotajes.js`: interfaz de los sabotajes (diálogo de sabotear, aviso y arreglo de la víctima;
  los textos puros, motivos de rechazo y novedades, comprobados en `tests/sabotajeUi.test.js`). La reseña falsa sale de la semilla
  en `js/ui/textosResenas.js` (`resenaFalsa`). `js/ui/panelVecinos.js` y `js/ui/textosVecinos.js`: el diálogo «Buen vecino» y sus textos
  (`tests/buenVecino.test.js`). `js/ui/panelExpulsion.js` y `js/ui/textosExpulsion.js`: el diálogo de quitar de la calle o salir (`tests/expulsion.test.js`).
- `js/ui/panelEspeciales.js`, `textosEspeciales.js` y `especialesVista.js`: clientes especiales (avisos, ficha fija y álbum; textos; quién se ve en 3D y dónde).
  En 3D: `js/ui/interior3d/personajesEspeciales.js` (aspecto) y `js/ui/calle3d/capaEspeciales.js` (la acera). `tests/clientesEspeciales.test.js`.
- `js/guardado.js`: guardado local (clave `la-calle:partida`) con migraciones.
- `js/dev/` y `js/ui/desarrollador.js`: modo desarrollador (partida de pruebas aparte con contraseña; ver su sección).
- `js/red/`: juego en línea en el navegador: configuración (`config.js`), conexión con Supabase (`supabase.js`) o
  con el servidor de prueba (`servidorPrueba.js`, solo en desarrollo con `?red-prueba`), la partida en línea con
  su cola de acciones y la conciliación con el servidor (`enLinea.js`), la pestaña Amigos (`panelAmigos.js`) y el
  chat de calle (`chat.js`: mensajes y no leídos; la pestaña está en `js/ui/panelChat.js`).
- `servidor/`: núcleo del servidor, en JavaScript puro: `sync.js` (crear, unirse, sincronizar, expulsar; rehace las acciones
  y rechaza las que no valen; también `enviarMensaje` y `listarMensajes` del chat), `textoMensaje.js` (reglas del
  texto de un mensaje, compartidas con el navegador), `almacenPostgres.js` (lo guarda en Postgres) y los avisos con el juego
  cerrado (`avisos.js`, `textoAviso.js` y `webPush.js`).
- `supabase/`: `migrations/` (tablas, RLS y funciones; los cambios de base de datos van siempre en migraciones nuevas),
  `functions/sync/` (la función Edge, en Deno) y `pruebas/` (imitación de Supabase y comprobación de permisos).
- `js/ui/`: interfaz (paneles, vista 2D de la calle, planta 2D del interior de reserva, ciclo de servicio del interior en `servicio.js` y bucle principal).
  - `calle3d/`: la calle en 3D (`disposicion.js`: dónde va cada local y hasta dónde se aleja la cámara; `vistaCalle3d.js`: edificios, cámara en raíl, peatones, luz y efecto
    maqueta) y sus texturas hechas por código (`texturasCalle.js`). Desde la 0.40.7, un módulo por cosa (ver [`docs/graficos.md`](docs/graficos.md)):
    `climaCalle.js` y `climaReglas.js` (lluvia y nieve en el suelo), `decoracionTemporada.js` y `temporada.js`,
    `particulasTemporada.js`, `vehiculos.js` y `trafico.js` (coches, bicis y reglas del paso de peatones), `animales.js`,
    `camaraCine.js`, `presupuesto.js` (topes por calidad) y `geometriaPorColores.js`. La foto con marco está en `js/ui/fotoLocal.js`.
  - `interior3d/`: vista 3D del interior con three.js: escena, cámara y editor (`vista3d.js`), modelos con su
    versión hecha por código (`modelos.js`), personajes con modelo y animaciones (`personajesModelo.js`) con los
    chibi de código de respaldo (`personajes.js`) y texturas (`texturas.js`: fotos de ambientCG con las generadas
    por código de respaldo).
- `public/modelos/`: modelos 3D CC0 de KayKit (muebles) y de Kenney (personajes); `public/texturas/ambientcg/`:
  texturas PBR CC0 de ambientCG; `public/miniaturas/`: fotos del catálogo sacadas de esos modelos. La tipografía
  es Fredoka (OFL). Licencias y autores en [`ASSETS.md`](ASSETS.md).
- `css/estilo.css`: la interfaz de juego (HUD, barra de menús, ventanas, tarjetas de mejora y catálogo).
- Claves del navegador: `la-calle:partida` (partida en solitario), `la-calle:calidad` (ajuste de gráficos),
  `la-calle:tutorial` (progreso del tutorial), `la-calle:sonido` (silencio y volúmenes),
  `la-calle:avisos` (avisos: activados, tipos apagados, horario de silencio y cuándo salió el último de cada tipo),
  `la-calle:minijuegos` (minijuegos de ayuda: `si` o `no`), `la-calle:desarrollo` (partida de pruebas del modo desarrollador),
  `la-calle:dev-clave` (hash de su contraseña) y `la-calle:dev-intentos` (espera tras fallar), `la-calle:modo` (calle con amigos en la que juegas), `la-calle:calle:<id>` (copia de cada calle con los cambios
  aún sin enviar) y `la-calle:chat-leido:<id de calle>` (último mensaje del chat que viste). En `sessionStorage`, `la-calle:aviso-salida` (por qué has dejado una calle, para contártelo tras recargar). No se renombran.
- `js/formato.js`: números grandes en español (1.240 · 1,24 M · 2,5 mil M).
- `js/version.js`: versión y registro de cambios.
- `js/ui/dispositivo.js`: detección de móvil/tableta/escritorio y del modo de controles; `js/ui/instalacion.js`: botón de instalar, registro del service worker y aviso de versión nueva.
- `js/ui/arbol.js` y `js/ui/modeloArbol.js`: el árbol de habilidades del prestigio: el diálogo (mapa, ficha, teclado, arrastre y tamaños) y, aparte y sin DOM, lo que enseña
  (estado de cada nodo, qué frena al local, efecto en él y nodo vecino con cada flecha; `tests/arbolUi.test.js`).
- `js/ui/tutorial.js`: tutorial por objetivos del primer arranque.
- `js/ui/minijuegos/`: minijuegos de ayuda (`index.js` con la lista, `controlador.js` con la aparición de las burbujas y el diálogo, `ayudas.js` con lo común y un módulo por minijuego).
- `tests/`: tests con `node --test`; `tests/navegador/`: comprobación con Playwright (`comprobar.mjs`, `amigos.mjs`, `movil.mjs`, la prueba en móvil, y `pwa.mjs`).

### Líneas de negocio

El motor (`js/sim/`) es común y lo propio de cada tipo de negocio está en un **registro** que se consulta con
`local.linea`. Hay dos registrados: `restaurante` y `comercio` (al que se llega al prestigiar).

- **Datos** (`js/sim/datos/negocios.js`, `DATOS_NEGOCIOS`): categorías, listas de mejoras, objetos y productos, perfiles y
  horario, tamaños y plano inicial, causas de queja, minijuegos y vecinos. `datosNegocio(local)` devuelve los del local.
- **Lógica** (`js/sim/negocios/index.js`, `NEGOCIOS`, y un módulo por negocio): análisis del plano, límites de capacidad,
  estadísticas, pedido, valoración, quejas y en qué se fijan los bots. `negocioDe(local)` devuelve el módulo, que
  incluye también los datos. El contrato completo está en la cabecera de `index.js`.
- **Ganchos opcionales** (`estadoInicial`, `alCerrarDia`, `alEmpezarIntervalo`, `factoresExtra`, `vender`, `valorMision`,
  `textoMision`, `detalleResena`): en el restaurante
  valen `null` y el motor se los salta, sin multiplicar por 1 ni sumar 0.
- `local.js` y `plano.js` no importan la lógica (habría ciclos): la reciben con `registrarCalculos` y
  `registrarAnalizador`, que `index.js` llama por cada negocio. Los del restaurante ya vienen registrados.
- Un local **sin línea, o con una que no está registrada, es un restaurante**. Una línea con datos y sin lógica
  registrada falla con un mensaje claro.
- **Cada línea es un mercado aparte**: sus locales traen sus paseantes y se los reparten entre ellos. La fama del barrio
  suma los locales de todas.
- Los catálogos se buscan por id, pero **se recorren con la lista del negocio**, y las acciones rechazan un id que no
  sea de la línea del local. El orden de las listas del restaurante no se toca: los bots gastan un número del
  generador aleatorio por cada id que miran.

**Huella del motor.** `herramientas/huella-motor.mjs` juega 56 escenarios (con y sin vecinos, la carrera entera con
prestigio, todas las acciones, ausencias, servidor, migración, sabotajes, buen vecino, comercio, calle mixta, árbol de prestigio, retos de calle, clientes especiales…) y saca un hash de cada uno. Si coinciden con los de otra
versión, el restaurante da lo mismo bit a bit. Para comparar con `main` antes de subir un cambio del motor:

```bash
mkdir -p /tmp/base && git archive origin/main js servidor herramientas package.json | tar -x -C /tmp/base
node herramientas/huella-motor.mjs /tmp/base > /tmp/antes.txt
node herramientas/huella-motor.mjs > /tmp/despues.txt
diff /tmp/antes.txt /tmp/despues.txt   # sin salida: idénticos (con un código anterior, los `sabotajes-*`, los `vecinos-*`, los `comercio-*` y los `especiales-*` y los `reto-*` salen «no aplicable»)
```

## Próximas fases

5. Visitas, clasificaciones y registro de la calle (los eventos de calle ya están).
6. Prestigio (hecho), línea de comercio, plantas del restaurante de lujo, logros, temporadas y pulido: el plan detallado, ordenado por bloques, está en [`docs/fase-6.md`](docs/fase-6.md).
