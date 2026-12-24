# Retos de calle (desde la 0.40.8)

Un objetivo común para las personas de una calle con amigos. Suma lo que hace cada una y, si se llega antes de que acabe la
semana, hay premio para toda la calle. Mezcla cooperar (el contador es de todos) y competir (se ve lo que pone cada uno, y quien
más se pasa de su parte es el «Alma de la calle»).

- Datos: `js/sim/datos/retos.js`. Reglas: `js/sim/retos.js`. Interfaz: `js/ui/textosRetos.js`, `seccionReto` y
  `reglaDeRetos` en `js/ui/paneles.js`, y `js/ui/calle3d/capaRetos.js`. Tests: `tests/retosDeCalle.test.js`.
- En solitario no existe: hacen falta dos personas. Los vecinos automáticos ni cuentan ni aportan. Los comercios sí aportan.

## 1. Cada cuánto

**Una semana real, de lunes a lunes (00:00 UTC).** Un día de juego son 30 minutos reales (`tiempo.js`), así que siete días de
juego son 3 h y media: quien solo entra por la noche no llegaría ni a ver el reto. Una semana real son 336 días de juego
(96 768 intervalos): incluye un fin de semana y da tiempo a que cada cual entre cuando pueda.

La semana sale solo del intervalo: `semanaDe(i) = ⌊(i − LUNES) / SEMANA⌋`, con `LUNES` el del 5 de enero de 2026 (la época del
juego, el 1 de enero, fue jueves). No se lee ningún reloj.

El reto empieza en el primer intervalo que se simula de la semana. Si no se puede entonces (no hay dos personas, o están
apagados), empieza en cuanto se pueda, con un objetivo en proporción a lo que queda. Con menos de un día real por delante se
espera al lunes.

## 2. Quién cuenta

- **Persona**: un local sin `bot`.
- **Persona activa**: la que ha pasado por la calle en la última semana (`presenteHasta`). Con menos de dos activas no hay reto
  nuevo, y el objetivo suma solo la parte de las activas: un amigo que ya no juega no hunde el reto.
- Quien llegue o vuelva a mitad de semana suma igual y tiene su parte, pero el objetivo no sube.
- Quien se va de la calle deja lo que había puesto (`otros`), y lo que le faltaba de su parte se quita del objetivo. Si queda una sola persona, el reto a medias se cancela.

## 3. La parte de cada uno y el objetivo

Cada persona tiene **su parte**, y el objetivo es la suma de las partes, redondeada a la baja. La parte sale de su local al
empezar: lo que hace en un día de juego por los días que se esperan de ella.

- Días que se esperan: `14 × horas que abre sin ti`, con tope en 168 (la mitad de la semana). Con las 4 h de un local sin
  encargado son 56 días, unas 28 h reales de local abierto en toda la semana. Con más horas, el local trabaja más por visita y
  se pide más.
- Lo que hace en un día: la misma referencia que las misiones diarias (lo de ayer, medio récord o el mínimo), por la cifra de la
  tabla. Para los clientes hay un mínimo de 350 al día, y para el dinero, de 1 500 monedas en un bar (más en las otras categorías).
- Se pide en proporción a la semana que queda cuando empieza el reto.

Así un bar recién abierto y un supermercado pueden jugar juntos: lo que importa es cuánto pone cada uno **de su parte**, y con
eso se decide el Alma de la calle.

## 4. Catálogo

| id | Nombre | Qué suma | Al día (por persona) |
|---|---|---|---|
| `clientes` | La calle a reventar | clientes | 1,2 veces su referencia |
| `ingresos` | El bote común | lo cobrado (no se gasta) | 1,4 veces su referencia |
| `desayunos` | Los que madrugan | clientes de 7 a 11 | 0,28 de su referencia (tienda: 0,27) |
| `comidas` | Mesa puesta | clientes de 13 a 16 | 0,25 (0,2) |
| `meriendas` | A media tarde | clientes de 17 a 19:30 | 0,16 (0,19) |
| `cenas` | La noche es nuestra | clientes de 20:30 a 24 | 0,23 (0,14) |
| `eventos` | Días señalados | clientes en días con evento de calle | 0,75 |
| `resenas` | Lluvia de estrellas | reseñas de 4 o 5 ★ | 24 por la parte de buenas entre las últimas (5 % como poco) |
| `liston` | Nadie baja el listón | días que acaba abierto, con 50 clientes y al menos su nota de partida | 0,6 |
| `redondos` | Días redondos | días que superan su referencia de clientes | 0,6 |
| `diarias` | Deberes hechos | misiones diarias cumplidas | 1,6 |
| `ayudas` | Manos a la obra | minijuegos de ayuda cobrados | 12 en toda la semana |

La **nota de partida** de `liston` es la del último día o la fama, la que sea menor, menos una décima: la fama de un local recién
abierto (3 ★) aún no se la ha ganado nadie.

**De dónde salen las cifras.** De partidas simuladas con tres personas que entran un rato 7, 5 y 4 días de la semana. Entre todas
acaban, casi siempre, con entre 1,1 y 2 veces el objetivo. Se salen de ahí `ingresos` (hasta 2,9 si los locales crecen mucho esa
semana), `resenas` (de 0,45 a 4,4: es el que más depende de cómo vaya cada local) y `liston` (una semana se quedó en 0,82). Con
personas de verdad puede hacer falta ajustarlas: están todas en `js/sim/datos/retos.js`.

El reto de una semana sale solo de la semilla de la calle y del número de semana: cada 12 semanas se baraja el catálogo entero,
así que no se repite ninguno hasta que han salido todos, ni dos semanas seguidas.

## 5. El premio

Al llegar al objetivo, en ese mismo momento:

- **Para todos, 2 días reales: la calle en fiestas.** Un 5 % más de paseantes para todos los locales (también los automáticos:
  es la calle la que se pone de moda) y guirnaldas cruzando la calle en 3D.
- **Para quien más se pasó de su parte: Alma de la calle.** Una estatua dorada con su nombre delante de su local y la etiqueta
  junto a su nombre, hasta que acabe la semana siguiente. Cada título se le suma a la persona (`local.retos.almas`) y no se
  pierde al traspasar. No da dinero ni clientes.

Si no se llega, no pasa nada: se dice cuánto faltó y el lunes hay otro. Hay un premio por semana como mucho.

## 6. Estado

Campo opcional `estado.barrio.retos`, sin subir `VERSION_ESTADO` (como `alianzas` y `anfitrion`). No existe hasta que hay dos
personas activas o el anfitrión toca la regla:

```
barrio.retos = {
  activos, cambio,          // regla del anfitrión e intervalo del último cambio (o null)
  actual: null | { semana, id, desde, objetivo, aportes: [{ local, parte, suma, base?, tarde? }], otros, hecho: null | intervalo },
  ultimo: null | { semana, id, hecho: true | false, objetivo, total, intervalo },
  premio: null | { desde, hasta },
  alma: null | { local, nombre, semana, hasta },   // local: null si ya no está en la calle
  hechos,                   // retos conseguidos por la calle
}
local.retos = { almas }     // de la persona
```

`simularIntervalo` pone al día el reto al principio del intervalo y suma las aportaciones al final. Los minijuegos se suman en su
acción. Todo son sumas, productos y divisiones: el navegador y el servidor llegan a lo mismo.

En el registro: `reto` (conseguido), con `local` el del Alma de la calle, y `regla_retos`. Lleva siempre un local de verdad para
que una web sin actualizar encuentre su nombre. Si no se consigue no se apunta nada: lo cuenta un aviso, que sale de `ultimo`.

**Servidor sin actualizar.** No conoce los retos y su estado borra lo que predice la web. `info().retosConfirmados`
(`js/red/enLinea.js`) dice si el servidor ya los manda; mientras no, la tarjeta pone «En cuanto conteste el servidor, saldrá aquí»
y no hay avisos. No hay migración de base de datos: hay que desplegar la función `sync`.

## 7. La regla del anfitrión

Acción `configurarRetos { activos }`, solo para el anfitrión. Sin regla escrita, los retos están encendidos. Apagarlos quita el
reto a medias (lo ya ganado se queda) y volver a encenderlos pide la misma espera que los sabotajes. El reto conseguido se
recuerda: apagar y encender no da otro premio esa semana.

## 8. Decisiones tomadas

1. **Acción propia y no un campo más de `configurarCalle`**: un servidor sin actualizar contesta «Acción desconocida», que la web
   ya sabe explicar; con el campo diría «Esa regla no es válida».
2. **Encendidos por defecto**, también en las calles que ya existían: no molestan a nadie y perder no cuesta nada.
3. **El Alma se decide por la parte de cada uno, no por la cifra**: si no, ganaría siempre el local más grande.
4. **Todos los retos son sumas.** «Que ningún local baje de 3,5 ★» o «que todos suban de categoría» dependen de la persona que
   menos juega: una ausencia los haría imposibles. `liston` y `redondos` recogen la idea y se pueden cubrir entre todos.
5. **Nada de postres**: en la carta solo hay uno, y un comercio no tiene ninguno. Las franjas del día valen para las dos líneas.
6. **El 5 % es para la calle entera** y no para los locales de personas: así no cambia el reparto entre vecinos.
7. **Un premio pequeño y sin dinero.** No se mueve dinero entre jugadores, y un 5 % durante dos días se nota sin dejar atrás a una
   calle que no lo consiga.
8. **El objetivo no sube cuando llega alguien**: que entre un amigo a mitad de semana solo puede ayudar.

## 9. Modo desarrollador

Sección «🎯 Retos de calle»: empieza cualquier reto de cero, casi conseguido (98 %), conseguido o con la semana acabada sin llegar, en la
partida de pruebas. Si no hay otra persona, añade una vecina. Se ve en la pestaña Calle y, el premio, en la calle en 3D.

## 10. Que no cambia nada más

`herramientas/huella-motor.mjs` contra `main` (0.39.4): los 46 escenarios que ya había dan el mismo hash. En los de una sola persona
los retos están encendidos como en el juego; en los que tienen varias se apagan desde el principio, porque ahí el premio y el reto sí
son estado nuevo. Los de los retos son `reto-motor` (los doce, hasta el premio), `reto-bordes` (plazos, regla y gente que se va) y
`reto-servidor`.
