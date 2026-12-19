# La Calle — Documento de diseño

Fecha: 2026-12-17. Estado: aprobado (propuestas por defecto aceptadas por el usuario).

## Intención

Un idle o incremental de gestión para jugar con amigos: cada jugador tiene un restaurante en la misma
calle que sus amigos. Los clientes simulados pasean y eligen local según el precio, la fama, el menú, la
espera y el aspecto. Mejorar tu local le quita clientes al vecino, pero la fama del barrio crece con todos.
Todo es original: nombres, marcas, arte y textos.

## Objetivos

- Bucle idle claro: servir → cobrar → mejorar, con números que crecen (miles, millones…).
- Progreso sin conexión con límite ampliable (4 h al empezar, hasta 24 h con mejoras).
- Calle compartida de 4 a 8 locales (con bots en los huecos) y reparto justo de la demanda.
- Simulación determinista: el servidor puede recalcular y validar el progreso.
- Coste de servidor dentro de planes gratuitos (Supabase Free y GitHub Pages).

## No objetivos

- Monetización.
- Chat libre (solo reacciones y frases predefinidas).
- Hiperrealismo gráfico.
- Prioridad para el móvil (debe poder jugarse, pero se diseña para teclado y ratón).

## Antiobjetivos (sería un fracaso aunque funcione)

- Que el líder se escape y los demás abandonen (bola de nieve).
- Que las acciones contra el vecino hundan a alguien o sienten mal.
- Que el juego sea caro de servir o que se pueda hacer trampa con el progreso.
- Que la estética parezca un collage de assets inconexos.

## Decisiones tomadas

| Tema | Decisión |
|---|---|
| Reloj | Un día de juego dura 30 min reales. Reloj común para todos (época fija), así toda la calle comparte hora. |
| Intervalo de simulación | 5 min de juego = 6,25 s reales. 288 intervalos por día. |
| Franjas | Desayuno (7–11), comida (13–16), merienda (17–19:30), cena (20:30–24); entre medias, poco tráfico; de madrugada, casi nada. |
| Cámara (fase 3) | Diorama 3D en miniatura con cámara en raíl a lo largo de la calle, zoom y giro limitados. Interiores en corte tipo casa de muñecas. |
| Ambientación | Barrio mediterráneo español. |
| Economía | Dos capas: la fama del barrio (cooperativa, la suma de todos) atrae más gente y con más presupuesto; el reparto entre locales es competitivo. |
| Control | Precio por plato con sugerencia, **interior montado a mano** (ver «Interior del local»), personal por puestos y fachada por niveles. Más adelante, un jefe de sala que ajusta precios. |
| Acciones contra el vecino (fase 5) | 3 al día, efecto de 1 a 2 h reales, desvían como mucho un 5 % de la demanda del otro, máximo 2 recibidas al día. Ajuste por calle: desactivadas, suaves (por defecto) o normales. |
| Jugadores por calle | De 4 a 8 locales; los bots ocupan los huecos. Calles públicas en la fase 6. |
| Cuentas (fase 4) | Enlace mágico por correo y Discord; Google en la fase 5. |
| Social | Reacciones con emojis y frases predefinidas. Comer en casa del amigo con tu personaje, en la fase 6 (antes, un «cliente VIP» con tu nombre). |
| Idioma | Español; los textos de la interfaz van centralizados para poder traducirlos. |
| Partidas | De 3 a 6 entradas al día de pocos minutos. |
| Gráficos | Opción C: diorama 3D en miniatura con Three.js, materiales PBR, luz de la calle precalculada en Blender y un sol dinámico, efecto de miniatura (tilt-shift), calidad baja, media o alta. Fachadas generadas por código. |
| Personajes | MakeHuman (CC0) simplificados, animados con la Universal Animation Library de Quaternius (CC0). Plan B: los personajes de Quaternius. Sin Mixamo en el repositorio público. |
| Frontend | Módulos ES. Fases 1 y 2 sin compilación; Vite a partir de la fase 3 (decodificadores Draco, meshopt y KTX2, identificadores de caché, Pages). |
| Backend | Supabase: autenticación, Postgres con RLS y migraciones, una función Edge `sync` y Realtime para el registro de la calle. Un ping semanal desde GitHub Actions para que no se pause. |
| Tests | `node --test` para la lógica; Playwright para la comprobación en el navegador sin errores en la consola. |

## Enfoques considerados (gráficos)

- **A. 3D realista con cámara libre**: el más flexible y el más caro de producir y de ejecutar.
- **B. 2.5D con renders**: el más bonito y ligero, pero las fachadas personalizables multiplican las capas y no se puede entrar en el local.
- **C. Diorama 3D en miniatura (elegido)**: el efecto de miniatura hace coherentes assets de varias fuentes, la cámara en raíl limita lo que hay que modelar y rinde bien en portátiles.

## Interior del local (decidido el 2026-12-17, opción B: la distribución cuenta)

- **Plano en cuadrícula** con tres zonas: cocina (franja superior), sala y terraza (en la acera, bajo la puerta).
  Al empezar: sala de 6×4 y cocina de 6×2. «Ampliar el local» añade columnas o filas hasta 14×8 (cocina hasta 4 filas);
  el «permiso de terraza» añade hasta 3 filas de terraza. Al crecer, nada de lo colocado se mueve.
- **Objetos** que se compran en un catálogo y se colocan con el ratón (girar con R, guardar en el almacén con Supr, mover
  cuando quieras). Ocupan casillas y no se solapan. Lo que está en el almacén no cuenta y se puede vender al 50 %.
  Cada unidad del mismo objeto cuesta más que la anterior.
  - Sala: mesas de 2, 4 y 6 plazas (con sillas), tramos de barra con taburetes, decoración (planta, lámpara, vitrina, rincón de música).
  - Cocina: fogón, fregadero, freidora, horno, cámara frigorífica, fogón de arroces. Las recetas exigen tener colocado su equipo.
  - Terraza: mesas de terraza y macetas.
- **Casillas reservadas**: la entrada (junto a la puerta) y el pase de la cocina no se pueden ocupar.
- **Tres reglas**:
  1. *Acceso*: una mesa solo se usa si una casilla libre junto a ella se puede alcanzar desde la puerta **y** desde el pase.
     Si no, se marca en rojo y no cuenta.
  2. *Distancia*: la distancia media (en casillas) del pase a las mesas reduce la capacidad de los camareros:
     ×1/(1 + 0,05·max(0, distancia − 2)).
  3. *Agobio*: si hay más de 0,5 plazas por casilla de sala, el ambiente baja: ×max(0,4, 1 − 1,2·(densidad − 0,5)).
- **Vista**: «Entrar al local» (tecla E) cambia la calle por la planta del interior vista desde arriba, con clientes
  sentados en las mesas reales y camareros moviéndose. En la fase 3, el mismo plano se verá en 3D en corte.
- Las mejoras por niveles que quedan son el personal, la fachada, la batería de cocina, la mantelería,
  la ampliación, el permiso de terraza y el encargado de noche.

## La calle (fase 2, hecha el 2026-12-17)

- Calle de 6 locales: el jugador y 5 bots con estrategias distintas (`economico`, `gourmet`, `familiar`,
  `turistico`, `tapeo`; ids estables). Deciden una vez por hora de juego dentro de la simulación, con las
  mismas acciones que el jugador y el generador repetible, así que también juegan sin conexión.
- Freno a la bola de nieve: un bot no invierte más que el jugador que más ha invertido (más 50 monedas).
- Reparto: los paseantes y las opciones de «comer en otra parte» escalan con el número de locales; con locales
  iguales, cada uno tiene los mismos clientes que solo. En el simulador (`herramientas/equilibrio.mjs`) el
  reparto entre el primero y el último queda en torno a 1,3–1,5 veces.

## La calle en 3D (fase 3, hecha el 2026-12-17)

- Maqueta con three.js en `js/ui/calle3d/`, cargada aparte como el interior; sin WebGL se usa la calle 2D.
- Edificios y fachadas hechos por código: la planta baja refleja las mejoras de fachada, la terraza y la ocupación
  (comensales tras el escaparate); los pisos de encima son decorado estable (sin `Math.random` en la forma).
- Cámara en raíl a lo largo de la acera con giro (±25°) y zoom limitados; la luz sigue al reloj común.
- Efecto maqueta (tilt-shift) por un pase de posprocesado propio en calidad media y alta.
- Pendiente de fases siguientes: luz precalculada en Blender y personajes MakeHuman (se usan los de Kenney, CC0).

## Calles con amigos (fase 4, hecha el 2026-12-17)

- **El servidor manda.** El navegador solo envía acciones `{ intervalo, accion }`; la función Edge `sync` las
  rehace en orden con la misma simulación (`servidor/sync.js` sobre `js/sim/`) y rechaza las que no valen.
  Una acción del pasado se aplica en el intervalo actual del servidor; una del futuro, en el ahora del servidor.
- **Predicción y conciliación** (`js/red/enLinea.js`): el navegador aplica cada acción al momento y la guarda en
  una cola. Al sincronizar toma el estado del servidor y vuelve a aplicar encima lo que aún no ha visto.
- **Concurrencia optimista**: cada calle tiene un número de versión; si dos jugadores guardan a la vez, el
  segundo reintenta sobre el estado nuevo (hasta 6 veces).
- **Presupuesto**: como mucho 6000 intervalos simulados por llamada (unos 0,3 s); si falta más, responde
  `pendiente` y el navegador vuelve a llamar.
- **Locales cerrados y calle dormida**: el local de una persona abre hasta `abiertoHasta` (su última conexión más
  su límite sin conexión). Si todos los humanos están cerrados, la calle no se simula: salta el tiempo.
- **Unirse**: el amigo ocupa el hueco del bot con menos valor invertido y empieza con un local nuevo. La partida
  en solitario no se importa (no se puede comprobar), se queda en el navegador.
- **Base de datos**: `perfiles`, `calles`, `miembros`, `estados` (JSON del estado + versión) y `acciones`
  (registro de lo aceptado y lo rechazado). RLS en todo: un jugador solo lee las calles en las que está y nadie
  escribe directamente; escribe la función con funciones `security definer` reservadas a `service_role`.
- **Cuentas**: enlace mágico por correo y Discord (Supabase Auth). Un latido semanal desde GitHub Actions evita
  que el proyecto gratuito se pause.
- Pendiente de la fase 5: Realtime (ver al momento lo que hacen los demás), visitas y clasificaciones.

## Interfaz de juego (hecha el 2026-12-19)

- Pantalla completa: el mundo (calle o interior) ocupa toda la ventana y la interfaz flota encima (HUD arriba,
  barra de menús abajo, registro de novedades a la izquierda). Con un menú abierto en pantalla ancha, el mundo se
  estrecha para no quedar tapado; en el móvil la ventana sube desde abajo.
- Cada menú se abre y se cierra desde la barra (o con su tecla); los ajustes (calidad, controles, créditos) van aparte.
- Mejoras como tarjetas con icono, niveles y precio; muebles como catálogo con una foto cuadrada de cada artículo,
  renderizada de su modelo 3D (`herramientas/miniaturas.mjs`).

## Simulación (núcleo compartido navegador / Node / Deno)

- El código vive en `js/sim/`, en JavaScript puro, sin depender del DOM ni del navegador.
- **Determinismo**: solo `+ - * /`, `Math.floor`, `Math.min`, `Math.max`, `Math.sqrt`, `Math.abs`, `Math.imul`
  (todas exactas según IEEE 754). Prohibidos `Math.random`, `Math.exp`, `Math.pow`, `Math.log`, las
  trigonométricas y `**`. Un test lo comprueba. El dinero se guarda en céntimos enteros.
- **Aleatoriedad**: un generador aleatorio repetible (mulberry32) inicializado con la semilla y el número de intervalo.
- **Demanda agregada por intervalo**: paseantes = base × curva horaria × fama del barrio. Se reparten por
  perfiles según la franja. Cada perfil reparte su demanda entre los locales y una «otra opción»
  (comer en otra parte) con cuotas proporcionales a la puntuación al cubo (sin exponenciales).
- **Puntuación de un local para un perfil**: valor calidad/precio de su menú, precio frente a su presupuesto,
  gusto por el menú, espera estimada (cola/capacidad), ambiente (decoración y fachada) y fama
  (media reciente de valoraciones), cada factor con el peso del perfil.
- **Capacidad por intervalo**: el mínimo entre la rotación de asientos, la producción de la cocina y la
  atención de los camareros. Lo que sobra va a la cola; parte de la cola se marcha según la paciencia.
- **Valoración**: la dan los servidos, según el valor recibido, la espera y el ambiente. La fama es una media móvil.
- **Sin conexión**: se simulan los intervalos que faltan hasta el límite; si se pasa del límite, el local
  estuvo cerrado ese tiempo.
- **Acciones** (comprar, cambiar un precio) son funciones puras `aplicarAccion(estado, accion)`; en las calles
  con amigos llevan marca de intervalo y el servidor las rehace.

## Fases

0. Documento de diseño y hoja de equilibrio inicial.
1. Prototipo sin cuentas: un local, simulación determinista, precios, mejoras (cocina, sala, personal,
   menú, fachada), progreso sin conexión con resumen, formato de números grandes, guardado local, vista 2D esquemática.
2. La calle: bots con estrategias, reparto entre locales, fama del barrio, simulador de equilibrio por terminal.
3. Diorama 3D (Vite + Three.js), `ASSETS.md` y créditos.
4. Cuentas, calles con amigos, sincronización y validación (Supabase).
5. Visitas, clasificaciones, registro en tiempo real, eventos y acciones de broma.
6. Prestigio, temporadas, calles públicas, equilibrio largo y pulido.

## Reglas de trabajo

- Español en las respuestas, los textos y los comentarios. Commits en español.
- Tras cada cambio: tests, entrada en el CHANGELOG de `js/version.js`, README y commit.
- Comprobación con Playwright; sin errores en la consola.
- Nunca se renombran claves ya creadas (localStorage, ids de platos, mejoras, logros, columnas). La base de datos cambia solo con migraciones.

## Lo que queda a criterio de quien lo construya

Los valores numéricos concretos (costes, curvas, pesos de los perfiles), los nombres de los platos y las
mejoras, y la disposición de la interfaz: se ajustan con tests y simulaciones.
