# Gráficos de la calle en 3D (0.40.7)

Todo lo de este documento es **visual**: no toca `js/sim`, ni el servidor, ni lo guardado, ni la economía. Cada cosa vive en su
módulo de `js/ui/calle3d/` (y la foto, en `js/ui/fotoLocal.js`); `vistaCalle3d.js` solo las coordina. Las partes sin three.js
(`temporada.js`, `presupuesto.js`, `climaReglas.js`, `trafico.js`, `camaraCine.js`) se prueban en `tests/graficosCalle.test.js`.

## Qué hay

| Cosa | Módulo | Qué hace |
|---|---|---|
| Clima en el suelo | `climaCalle.js`, `climaReglas.js` | Asfalto y aceras que se mojan, charcos con reflejos de farolas y rótulos, ondas de gotas, nieve que se acumula en tejados, cornisas, balcones, farolas, árboles, aceras, calzada, coches y mobiliario y que se derrite con buen tiempo. |
| Decoración de temporada | `decoracionTemporada.js`, `particulasTemporada.js`, `temporada.js`, `geometriaPorColores.js` | Navidad, primavera, verano, otoño y fiestas del barrio. Dos mallas para toda la calle (geometría fusionada con colores por vértice). Hojas y pétalos que caen: `InstancedMesh`. |
| Vida | `vehiculos.js`, `trafico.js`, `animales.js` | 3 coches (berlina, furgoneta, utilitario), moto y bici; peatones que cruzan por el paso; perros con dueño; palomas; gato. |
| Cámara | `camaraCine.js` | Plano de presentación (~3 s), de celebración (~3 s) y su reproductor. |
| Foto | `fotoLocal.js` | `capturarFoto(renderer, escena, camara, opciones)`: marco con nombre del local, fecha y «La Calle»; descargar o compartir. Reutilizable por el interior. |

## Ajustes y teclas

- Ajustes: «Decoración de temporada» (`la-calle:temporada`), «Vida en la calle» (`la-calle:vida-calle`) y «Plano de presentación»
  (`la-calle:presentacion`). Los tres son Sí por defecto. La presentación se enseña una vez por sesión (`la-calle:presentacion-vista`
  en `sessionStorage`).
- **C** o 🎬: plano de cámara. **V** o 📷: foto. Solo en la calle en 3D. Cualquier tecla, clic, toque o rueda cancela el plano.
- Modo desarrollador → «Gráficos de la calle»: forzar temporada (o «sin decoración»), forzar el tiempo (lluvia, nieve, despejado),
  nieve ya acumulada, suelo mojado, plano y foto.

## Decisiones tomadas

- **Temporadas por la fecha real del navegador**: el juego no tiene calendario. Navidad = 1 dic – 6 ene (la misma regla de la nieve),
  primavera 20 mar – 19 jun, fiestas del barrio 20–30 jun y 10–20 ago, verano el resto de jun–ago, otoño 23 sep – 30 nov; el resto
  del año, sin decoración. La fecha se vuelve a mirar cada 30 s.
- **Las fiestas del barrio reutilizan los banderines** de los eventos (`ambienteEvento.js`) y añaden los de la fachada. Un evento real de
  la calle gana sobre ellas.
- **Lluvia = el evento «lluvia» de la simulación** (ya existía). **Nieve = el ciclo de `nieve.js`** (ya existía), que ahora también deja
  nieve acumulada; no se acumula nada con lluvia y se derrite con lluvia o calor más rápido.
- **El usuario dijo que ya había «regalos en balcones»: no es así en el código** (solo había banderines de evento y las bombillas de la
  mejora «luces»). Los regalos y las guirnaldas de balcón son nuevos.
- **Los coches no se «ven» entre sí**: cada uno mira al de delante en su carril y a la línea del paso de peatones. Los peatones
  solo empiezan a cruzar si `puedeCruzar` dice que ningún vehículo llega sin tiempo de parar, así que nadie frena de golpe. Las bicis
  y motos van por el borde del carril.
- **Claxon y ladrido** son recetas nuevas de `sonido.js` (con el volumen de efectos), disparadas desde la vista de forma esporádica; el
  aleteo de las palomas reutiliza `aleteo`. No se les puso espaciado en `SEPARACION` porque con el audio falso de las pruebas
  el primer sonido no sonaría.
- **Movimiento reducido** (`prefers-reduced-motion`): no hay plano automático, el 🎬 hace un plano mínimo, no hay ondas de lluvia, las
  hojas se quedan en el suelo y las palomas no echan a volar.
- **La foto se hace volviendo a dibujar el fotograma y copiándolo al lienzo 2D en el mismo turno**, sin `preserveDrawingBuffer`. Se
  ocultan las marcas de selección, la estrella y los «+» flotantes.
- **Teclas C y V** estaban libres (ocupadas: dígitos, F, B, M, E, R, Z, X, A, D, +, −, P y Esc).
- **El plano de celebración** se engancha en `app.js` donde ya suena `categoria` (subir de categoría o prestigiar), sin tocar la simulación.
- **Con 1 y 8 locales** funciona igual: los topes son por calle, no por local, y la decoración se coloca en las anclas que da cada edificio.

## Presupuesto por calidad (topes por calle)

| | baja | media | alta |
|---|---|---|---|
| Charcos / ondas | 0 / 0 | 8 / 14 | 16 / 30 |
| Destellos de farolas y rótulos | no | sí | sí |
| Nieve en coches y mobiliario | no | sí | sí |
| Peatones cruzando a la vez | 1 | 2 | 3 |
| Bici o moto | no | sí | sí |
| Perros / palomas / gato | 0 / 0 / no | 1 / 4 / sí | 2 / 8 / sí |
| Claxon y ladridos | no | sí | sí |
| Densidad de la decoración | 45 % | 80 % | 100 % |
| Decoración en balcones y árboles | no | sí | sí |
| Hojas / pétalos cayendo | 0 / 0 | 36 / 0 | 90 / 40 |
| Coches (ya existían: `CALIDADES_CALLE.coches`) | 1 | 3 | 4 |

Reglas generales: geometrías y materiales compartidos y creados una sola vez; la decoración entera son **2 llamadas de dibujo**
(una malla con luz y otra de «luces» emisivas); palomas, charcos, ondas, hojas y nieve de tejados son `InstancedMesh`; nada se
crea en cada fotograma (matrices y vectores de trabajo reutilizados); todo lo que cuelga de la vista se libera al reconstruirla y
en `liberar()`. Lo nuevo no suma luces a la escena ni sombras.

Medido en un entorno de pruebas sin GPU (solo cuenta de objetos, no de velocidad): la decoración de Navidad con 8 locales en alta son
~11 000 formas fusionadas en 2 mallas.
**No se ha medido el rendimiento en un móvil real**: está por comprobar a mano (ver la lista de comprobaciones del informe).
