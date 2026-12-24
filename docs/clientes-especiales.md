# Clientes especiales · Diseño

Personajes con nombre, aspecto y manías que se dejan caer por la calle. Eligen un local, se quedan una hora de juego y se fijan en **tres cosas concretas**.
Si las encuentran, dejan propina y una reseña de 5 estrellas; si no, una mala. Quien vuelve contento varias veces seguidas se hace **cliente fiel**.
Hecho en la 0.40.9 sobre `main` 0.39.4 (estado v14, sin cambio de versión).

**Tiempo.** 1 intervalo = 5 minutos de juego = 6,25 s reales; 1 día = 288 intervalos = 30 min reales.

---

## 1. Principios

1. **Se puede preparar.** La calle anuncia al empezar el día quién viene, a qué hora y qué busca, y enseña cómo saldría la prueba en tu local ahora mismo.
2. **Tres cosas, sí o no.** Nada de notas ocultas: cada personaje tiene tres condiciones con su cifra. Lo que se ve en la lista es lo que decide.
3. **Extra pequeño.** Si no los atiendes no pierdes casi nada; si los atiendes todos perfectos, la propina ronda el 1 % de los ingresos (sección 7).
4. **La visita va aparte.** No ocupa plaza, no gasta del reparto de clientes ni entra en las estadísticas del día. Sin propina de por medio no cambia ni una milésima.
5. **Una partida no cambia sola.** Sin `estado.barrio.especiales` no hay especiales ni se hace una sola cuenta de más.

---

## 2. Quiénes son

Datos en `js/sim/datos/especiales.js`; textos (historia, reseñas) en `T.especiales` (`js/textos.js`). Los ids no se renombran nunca.

### Restaurante (10)

| id | Quién | Hora | Se fija en | Propina* | Además |
|---|---|---|---|---|---|
| `rosario` | 🧐 Doña Rosario, crítica gastronómica | 13:00–14:30 | calidad 1,05 · ambiente 1,2 · espera 0,5 | 30 ‰ | fama +0,3 / −0,2. Es la crítica del evento «Crítico de paso» |
| `anselmo` | 👴 Don Anselmo, el abuelo del barrio | 8:30–10:00 | 2 desayunos · precios normales · espera 0,8 | 6 ‰ | habitual: vuelve cada 2 días a su local |
| `numerosa` | 👨‍👩‍👧‍👦 Los Cabrera, familia numerosa | 13:30–15:00 | mesa de 4 · un arroz o principal · precio 105 % | 20 ‰ | vienen cuatro |
| `luna` | 🤳 Luna Vega, influencer | 17:00–18:30 | ambiente 1,3 · un postre · terraza | 8 ‰ | te enseña: +5 % de gente durante 10 min reales |
| `toni` | 🛵 Toni «Rayo», repartidor | 14:00–15:30 | espera 0,3 · en 8 min · 2 platos ligeros | 12 ‰ | |
| `lindqvist` | 🗺️ Los Lindqvist, turistas | 20:30–22:00 | terraza · 2 tapas o arroces · ambiente 0,9 | 20 ‰ | vienen tres |
| `enamorados` | 💞 Inés y Marc, pareja | 21:00–22:30 | ambiente 1,4 · sala sin agobios · un postre | 16 ‰ | vienen dos |
| `nil` | 🍭 Nil, niño goloso | 17:00–19:00 | 2 postres o desayunos · limpieza 1,2 · precios normales | 8 ‰ | se dibuja más pequeño |
| `bruno` | 🎺 Bruno «el Bemol», músico callejero | 21:30–22:55 | 2 tapas · algo de música en el local · espera 0,8 | 6 ‰ | fama +0,1 |
| `alcaldesa` | 🎖️ Pilar Montes, la alcaldesa | 13:00–14:30 | fama 3,1 · limpieza 1,25 · calidad 1 | 26 ‰ | fama +0,2 |

### Comercio (4)

| id | Quién | Hora | Se fija en | Propina* | Además |
|---|---|---|---|---|---|
| `paco` | 🏷️ Paco «Ofertas», cazaofertas | 11:00–13:00 | precio 96 % · básicos en la balda · espera 0,4 | 12 ‰ | |
| `amparo` | 🎁 Amparo, compradora de regalos | 18:00–20:00 | bazar u hogar · ambiente 0,7 · calidad 0,9 | 20 ‰ | |
| `remedios` | 🛒 Remedios, vecina con prisa | 9:00–10:30 | básicos · espera 0,4 · precios normales | 6 ‰ | habitual |
| `iker` | 👨‍🍳 Iker, el chef | 10:00–12:00 | frescos · calidad 1,1 · bebidas | 24 ‰ | fama +0,15 |

\* Propina con 5 estrellas, en tantos por mil de lo que el local ingresó **ayer**; como poco, 3 monedas de bar de barrio escaladas a la categoría.

**Calidad** y **ambiente** son los factores de `clientes.js`: ya cuentan la exigencia de la categoría, así que 1 es «lo que se espera de un local como el tuyo».
**Espera** es `local.espera` (la cola); **limpieza**, la holgura del fregado que mira sanidad.

---

## 3. Cuándo vienen

- Al día, **1 visita por línea de negocio y una más por cada 3 locales** de esa línea en la calle (máximo 3): 1 si estás solo, 3 en la calle de seis.
- Quién y a qué hora sale de la semilla de la partida, el día, la línea y el número de hueco, con una sal propia (`0xe59ec1`). No hay repetidos en un día y, si llega un
  local más, se añade un hueco sin cambiar los otros. No gasta números de ningún otro generador.
- **Crítico de paso:** el día de ese evento Doña Rosario ocupa el primer hueco. Es la misma persona, no una segunda crítica; los demás días aparece poco (peso 3 de 100).
- **Habituales:** los días pares, Don Anselmo y Remedios van además a un local donde sean clientes fieles, si lo hay.

**Eligen local** al llegar con la misma `puntuacion` que cualquier cliente (precio, calidad, rapidez, ambiente, fama, con su propio perfil) por lo que atrae el local en ese
momento. Encima: ×2 si lo lleva una persona, ×1,5 si aún no lo conocen y ×2 si son fieles. Un vecino automático puede llevárselos: sale en las novedades y nada más.

---

## 4. Qué pasa en la visita

Dura 12 intervalos (75 s reales). Al irse se mira la prueba **tal como esté entonces**, con la carta de la hora a la que entró: da tiempo a reaccionar.

| Aciertos | Estrellas | Resultado |
|---|---|---|
| 3 | 5 | propina entera, fama entera, promoción |
| 2 | 4 | media propina, media fama, promoción |
| 1 | 2 | nada (Doña Rosario: −0,2 de fama) |
| 0 | 1 | nada (Doña Rosario: −0,2 de fama) |

- La propina va directa a la caja: no es ingreso del día ni cuenta para misiones o récords. Si no estás delante, se aplica el mismo recorte que a todo (`ausencia.js`).
- La **fama** de la tabla son puntos que se suman, durante un día de juego, al valor hacia el que tiende la fama del local. Sumarlos de golpe no servía: medido, en dos horas de
  juego la fama volvía a su sitio. Si ya se comenta algo de más peso, manda lo anterior.
- La reseña entra en Opiniones con su firma y su texto propio; si es mala dice lo que ha fallado. Cuenta en la nota media como cualquier otra.
- Sale en el registro y en las novedades: «Doña Rosario, la crítica, ha estado en La Ola: ★★★★★».
- **Cliente fiel** con 3 visitas buenas seguidas (2 los habituales). Una mala lo deja de ser. Beneficio: te elige el doble y, si es habitual, vuelve cada dos días.
- Si el local cierra, se traspasa a otra línea o cambia de manos durante la visita, se va sin reseña. Igual si la calle ha estado dormida.

---

## 5. Estado y sincronización

Campos opcionales; `VERSION_ESTADO` sigue en 14 y no hay SQL.

```
estado.barrio.especiales = { desde, enCurso: [{ id, linea, local, desde, fin }] }
local.especiales = { conocidos: { id: { veces, buenas, racha, mejor, primera, ultima, estrellas } }, propinas, promo?, comentado? }
```

- Lo enciende la acción **`estrenarEspeciales`**, que manda sola la web la primera vez que abre una partida sin ellos. Repetirla no hace nada. Así ni una partida guardada ni
  un servidor con una web antigua cambian por su cuenta, y navegador y servidor empiezan en el mismo intervalo.
- `local.especiales` es de la persona: se conserva al traspasar y al abrir otro negocio. Los vecinos automáticos no llevan.
- La simulación es `pasarEspeciales`, el último paso de `simularIntervalo`. El servidor hace la misma cuenta: **hay que desplegar `sync`**. Con el servidor sin actualizar la
  acción se rechaza, no viene nadie y no se rompe nada.

---

## 6. Interfaz y 3D

- **Al empezar el día**, línea en el registro con quién viene. **Al llegar a tu local**, aviso, campanilla y una ficha fija con las tres condiciones y la cuenta atrás.
- **Pestaña Calle → «Clientes especiales»**: los de hoy, con sus tres condiciones y un ✅ o ❌ según tu local ahora. Botón al álbum.
- **Álbum «Clientes que has conocido»** (diálogo; tecla L, y también desde Opiniones y desde la ficha): los de tu línea y los de la otra, con historia, veces, mejor nota y corazones hasta
  hacerse fiel. Los que faltan salen como silueta con su hora y una pista.
- **«Mientras no estabas»** cuenta quién vino y qué dejó.
- **3D, calle:** el personaje llega andando por la acera con su icono encima, entra en el local que ha elegido y sale con la cara que se le ha quedado (😍 😊 😕 😡).
- **3D, interior:** entra, se sienta en la primera mesa libre (o recorre la tienda) y se queda hasta que acaba la visita. Le atienden los camareros de siempre.
- **Aspecto:** los personajes de siempre con piezas hechas por código (pamela, boina, casco, gafas, trompeta, piruleta, banda…) y un aro de color en el suelo.

---

## 7. Equilibrio

Medido con `node herramientas/equilibrar-especiales.mjs [días] [semillas] [políticas] [líneas] [vecinos]`. Dos medidas: **jugando** (una partida entera con especiales: cuánto
suman las propinas sobre lo ingresado y cuánto sumarían si todos se fueran con 5 estrellas, el *tope*) y **sin tocar nada** (12 días desde el mismo punto con y sin ellos: lo
que cambian los ingresos, los clientes y la fama, sin contar las propinas). Comparar dos partidas enteras no sirve: una compra un día antes o después mueve los ingresos un
30 %, más que cualquier efecto de los especiales.

| Partida (media de sus semillas) | Visitas/día | Contentos | Propinas | Tope | Ingresos sin tocar nada | Fama |
|---|---|---|---|---|---|---|
| Restaurante, `razonable`, 30 días, 5 vecinos (1–4) | 0,92 | 69 % | +0,68 % | 1,11 % | +0,07 % | +0,014 |
| Comercio, `razonable`, 30 días, 5 vecinos (1–4) | 1,21 | 65 % | +0,61 % | 1,30 % | 0 % | 0 |
| Restaurante, `codicioso`, 15 días, 5 vecinos (1–3) | 1,22 | 62 % | +0,84 % | 1,61 % | −0,06 % | +0,008 |
| Comercio, `codicioso`, 15 días, 5 vecinos (1–3) | 1,36 | 71 % | +0,81 % | 1,40 % | +0,22 % | +0,040 |
| Restaurante, `quieto`, 15 días, 5 vecinos (1–3) | 0,98 | 34 % | +0,15 % | 1,32 % | −0,01 % | −0,005 |
| Comercio, `quieto`, 15 días, 5 vecinos (1–3) | 1,24 | 52 % | +0,21 % | 1,50 % | 0 % | 0 |
| Restaurante, `razonable`, 25 días, sin vecinos (1–3) | 1,11 | 61 % | +0,54 % | 1,09 % | +0,01 % | +0,027 |
| Comercio, `razonable`, 25 días, sin vecinos (1–3) | 1,29 | 71 % | +0,48 % | 1,21 % | +0,01 % | +0,018 |

- La peor partida suelta deja un +1,06 % de propinas y el tope más alto es del 1,86 %: queda lejos del 3–4 % que se puso como límite.
- Quien los ignora (`quieto`) no pierde: su peor semilla da −0,02 % de ingresos. La peor de todas las medidas sin tocar nada es −0,17 % (`codicioso`, semilla 1)
  y la mejor, +0,53 % (`codicioso`, comercio, semilla 2): es lo que mueven las malas y buenas palabras en la fama.
- `node herramientas/huella-motor.mjs`: los 46 escenarios que ya había dan **el mismo hash** que `main` 0.39.4. Los especiales solo corren en los cuatro nuevos
  (`especiales-motor-s1`, `especiales-motor-s7`, `especiales-comercio-s3` y `especiales-servidor`), que en un código anterior salen «no aplicable».

---

## 8. Decisiones tomadas

1. **Activación por acción y no por fecha.** Es la única forma de que las partidas y los escenarios que ya existen no cambien ni un bit sin tocar `crearEstado` ni las migraciones.
2. **La visita no ocupa plaza.** Contarla como un cliente más movería el reparto de toda la calle; así el efecto es solo la propina, la fama y la promoción.
3. **Prueba de sí o no** en vez de una nota: se entiende de un vistazo y se puede enseñar antes de que lleguen.
4. **El fiel no da más propina**, vuelve más. Con las dos cosas el extra se concentraría en el habitual.
5. **Cuatro personajes de tienda**, uno más de lo pedido: con tres, una calle con varias tiendas vería siempre a los mismos.
6. **La 2D no se amplía:** en ella se ven los avisos, la ficha y el álbum, no el personaje.
7. **El álbum enseña las dos líneas**, para que quien solo ha tenido restaurantes sepa que hay gente por conocer en las tiendas.
8. **Las tiendas también tienen especiales**, pero siempre van de uno en uno (sin grupos) y no pasan por caja: al acabar la visita se van con su bolsa.
9. **Tecla L** para el álbum («libro»). Se eligió primero la C, pero la C ya era de la foto del local y del plano de cámara de la calle: se la quedaba el álbum en todas partes y esas dos no funcionaban (0.40.11).
