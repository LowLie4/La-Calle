# Sabotajes entre vecinos · Diseño

Gamberradas entre los jugadores de una misma calle: pagas unas monedas, le ensucias la fachada a un amigo y él la limpia
con un minijuego. Documento para implementar por fases. **Las cinco fases están hechas** (S1 a S5: 0.27.0, 0.29.0, 0.30.1, 0.31.0 y 0.32.0 en esta rama; estado v13; secciones 11 a 15). Los comercios
no entran (sección 16). Se escribió sobre `main` 0.23.0 (estado v12).

**Decidido por el usuario**

| Decisión | Qué significa aquí |
|---|---|
| **Anónimo salvo cámara** | La víctima lee «Alguien ha…». Solo si tenía cámara de seguridad *antes* del sabotaje sabe quién ha sido |
| **Activado por calle** | Lo enciende y apaga el anfitrión para todos. No hay opción por jugador |
| **Daño suave** | Molestias de una a cuatro horas de juego. Cada sabotaje se arregla con un minijuego gratis o con poco dinero |

Reglas que siguen valiendo: claves e ids no se renombran, cambios de estado con migración, solo 3D, y en `js/sim` nada de
`Math.random`, `exp`, `pow`, `log`, trigonometría ni `**` (lo vigila `tests/determinismo.test.js`).

**Tiempo.** 1 intervalo (int.) = 5 min de juego = 6,25 s reales. 12 int. = 1 h de juego = 75 s. 288 int. = 1 día = 30 min reales.

---

## 1. Resumen

- Solo entre personas y solo en calles con amigos. Los vecinos automáticos ni sabotean ni son saboteados.
- 10 sabotajes. **Ninguno, aunque se ignore, quita más de un 1 % de las ventas de un día**, y cada local recibe como mucho dos por
  día de juego. No tocan el dinero de la caja, los muebles, las mejoras ni los récords, y ninguno cierra el local.
- El saboteador paga al menos el doble del daño máximo si los dos locales son parecidos. Es una broma cara, no una estrategia.
- No se puede sabotear a quien no está jugando. Si se va con uno activo, el sabotaje se congela.
- **No hace falta cola ni mensajería entre estados**: el servidor ya guarda la calle entera en un solo JSON y la acción de Ana puede
  modificar el local de Beto en la misma escritura (sección 5).
- Estado **v13**, y el comercio pasa a la v14. Una migración SQL pequeña para que el anonimato sea real.

---

## 2. Reglas

### 2.1 Quién puede sabotear a quién

`motivoNoSabotear(estado, de, a, id, i)` devuelve `null` o el primer motivo, en este orden:

| # | Se rechaza si… | Texto |
|---|---|---|
| 1 | el sabotaje no existe o `a` no es un local | «Ese sabotaje no existe.» / «Ese local no existe.» |
| 2 | `a === de`, o alguno de los dos es un bot | «Solo se puede gastar una broma a otro jugador.» |
| 3 | `barrio.sabotaje.activo` no es `true` | «En esta calle no se permiten sabotajes.» |
| 4 | el objetivo no está atento (2.3) | «Ahora no está: sería jugar sucio.» |
| 5 | el objetivo ya tiene un sabotaje activo | «Ya tiene bastante con lo que tiene.» |
| 6 | el objetivo está protegido, tiene vigilante o ha recibido `MAX_RECIBIDOS` en las últimas 288 int. | «Está sobre aviso: prueba más tarde.» |
| 7 | el objetivo debe dinero (`dinero < 0`) | «Bastante tiene ya con sus deudas.» |
| 8 | la diferencia de tamaño es excesiva (2.4) | «Es un local mucho más pequeño que el tuyo.» |
| 9 | tú tienes vigilante contratado, o mala fama ≥ 60 | «Con vigilante en la puerta no puedes hacer gamberradas.» / «Todo el barrio te vigila.» |
| 10 | tus enfriamientos o tu tope diario | «Tienes que esperar N min.» |
| 11 | el sabotaje no aplica (palomas sin terraza, apagón de día) | «Aquí no tendría gracia.» |
| 12 | no te llega el dinero | «No tienes dinero suficiente.» |

La interfaz usa la misma función para apagar botones. El 6 agrupa a propósito varios casos.

### 2.2 Constantes (`js/sim/datos/sabotajes.js`)

| Constante | Valor | Equivale a |
|---|---|---|
| `MAX_ACTIVOS` | 1 por local | nunca se acumulan |
| `MAX_RECIBIDOS` | 2 en 288 int. móviles | 2 cada 30 min reales |
| `PROTECCION` | 72 int. desde que acaba | 6 h de juego · 7,5 min |
| `PROTECCION_PERFECTO` | 144 int. | 12 h de juego · 15 min, si el minijuego sale perfecto |
| `PROTECCION_LLEGADA` | 576 int. | 1 h real al abrir por primera vez en la calle |
| `PROTECCION_TRASPASO` | 288 int. | un día, al traspasar o prestigiar |
| `MAX_ENVIADOS` | 2 en 288 int. móviles | por saboteador |
| `ESPERA_ENVIOS` | 24 int. | 2,5 min entre dos sabotajes tuyos |
| `ESPERA_TIPO` | 288 int. | el mismo sabotaje, una vez al día |
| `ESPERA_OBJETIVO` | 144 int. | a la misma persona, cada 15 min |
| `MAX_RETRASO` | 16 int. | 100 s: una acción más vieja se rechaza (5.5) |

**Ventanas móviles y no «por día»**: con un contador diario se podrían juntar cuatro sabotajes alrededor de la medianoche.
**Sabotear estando protegido te quita la protección**: no vale tirar la piedra y esconder la mano.

### 2.3 Atento, ausente y congelado

Ya existe `local.presenteHasta` = última actividad + `GRACIA_INTERVALOS` (576). De ahí sale la última actividad sin guardar nada más:

```js
export const MARGEN_ATENTO = 48; // 5 min reales
export function atento(local, i) {
  if (local.presenteHasta === undefined || local.presenteHasta === null) return true; // en solitario (modo desarrollador)
  return i < local.presenteHasta - GRACIA_INTERVALOS + MARGEN_ATENTO;
}
```

No se usa `presente()` porque su gracia es de una hora: se podría sabotear a quien cerró el juego hace 50 minutos.

**Decisión: al ausente no se le puede sabotear, y lo que ya tuviera se congela** (ni efecto ni cuenta atrás) hasta que vuelve.
- Aplazar sabotajes nuevos haría que volver al juego empezara con castigos acumulados: justo lo contrario de querer volver.
- Congelar evita que irse sea una forma de librarse, y que «Mientras no estabas» traiga pérdidas que no se podían evitar.
- `atento` solo depende del estado, así que da igual en cuántos tramos se simule y servidor y navegador coinciden.

### 2.4 Coste y protección del pequeño

La referencia es lo que ingresa el local en un día. Es la misma cuenta que ya hace `generarDiaria` (`refIngresos`); se saca a una
función exportada de `diarias.js` sin cambiar su resultado:

```js
referenciaIngresos(local, dia) = max(ayer.ingresos, records.mejorDiaIngresos / 2, escalar(40000, multiplicadorLocal(local)))
```

```js
base   = Math.max(ref(de), Math.floor(ref(a) / 2))
razon  = ref(de) / ref(a)                       // razon > 5 → rechazado
recargo = razon > 2.5 ? 150 : 100               // tantos por cien
coste  = Math.max(500, escalar(Math.floor((base * s.coste) / 1000), recargo))   // s.coste en tantos por mil
revancha = Math.max(500, Math.floor(coste / 2)) // sección 4.3
```

- `ref(a) / 2` impide que una cuenta con un bar recién abierto moleste a un restaurante de lujo por calderilla.
- Se usan ingresos y no categoría porque la razón también sirve entre un restaurante y un futuro comercio.
- La referencia incluye el récord del local: no baja por un mal día, así que no se puede manipular.

Ejemplo con la mancha (25 ‰) entre locales iguales. Como referencia, la mitad de los ingresos en un día que pide cada categoría para subir (el
bar no tiene esa misión: 500 es una estimación):

| | Bar | Casa de comidas | Marisquería | Autor | Lujo |
|---|---|---|---|---|---|
| Referencia (monedas/día) | 500 | 1 500 | 4 000 | 9 000 | 17 500 |
| Coste de la mancha | 12 | 37 | 100 | 225 | 437 |
| Pagar la limpieza (5 ‰) | 2 | 7 | 20 | 45 | 87 |
| Daño máximo si se ignora | 5 | 14 | 37 | 84 | 164 |

### 2.5 Encender y apagar: el anfitrión

Quien crea la calle ocupa siempre el índice 0 (`crear` en `servidor/sync.js`) y los demás pueden irse y quitarlos (sección 18), así que empieza siendo el
anfitrión, sin columnas nuevas. **Desde la 0.32.1 puede ceder el puesto** a otro jugador (sección 17): quién lo es lo dice siempre
`anfitrionDe(estado)` (`js/sim/anfitrion.js`), nunca `indice === 0`.

- Acción `configurarCalle { sabotajes: true | false }`, solo para el anfitrión. (Los retos de calle tienen su propio interruptor y su
  propia acción, `configurarRetos`: [`retos-de-calle.md`](retos-de-calle.md).)
- Al **apagar**: inmediato, y se borran los sabotajes activos de todos. Para volver a **encender** hay que esperar 288 int., para
  que nadie lo use como escudo de quita y pon.
- Se anuncia en las novedades: «El anfitrión permite los sabotajes en la calle» / «…ha acabado con las gamberradas».
- **Calles existentes: apagado** al migrar. **Calles nuevas**: casilla «Permitir sabotajes entre jugadores», marcada, en el formulario.
  Todos ven el estado de la regla en la pestaña Calle.

---

## 3. Catálogo

**Cómo se mide el daño.** La atracción se eleva al cubo al repartir clientes (`cuotas`): un factor 0,99 quita hasta un 3 % de clientes,
no un 1 %. «Máximo» = pérdida porcentual × parte del día que cae en la mejor ventana de esa duración (curva horaria real: 1 h = 9,6 %,
2 h = 18,5 %, 4 h = 31,5 % de los clientes del día). Es una cota superior; un local con cola pierde menos. Las dos marcadas con ≈ pasan por
la fama o el ambiente y son estimaciones: **se miden en S1** con `herramientas/medir-sabotaje.mjs` y, si pasan del 1 %, se bajan.

| id | Nombre | Efecto | Dura (int.) | Coste ‰ | Máximo | Arreglo |
|---|---|---|---|---|---|---|
| `mancha` | 🎨 Pintada en la fachada | atracción ×0,99 | 48 | 25 | 0,93 % | `limpieza` |
| `resena_falsa` | ⭐ Reseña falsa | atracción ×0,992 | 48 | 20 | 0,75 % | `desmentir` |
| `moscas` | 🪰 Bote de moscas | valoración −0,15 | 24 | 20 | ≈ 0,8 % | `espantar` |
| `basura` | 🗑️ Basura en la puerta | atracción ×0,985 | 24 | 20 | 0,82 % | `limpieza` (variante) |
| `palomas` | 🐦 Pan para las palomas | plazas de terraza ×0,7 | 12 | 20 | 0,96 % (*) | `espantar` (variante) |
| `reserva_fantasma` | 📞 Reserva fantasma | plazas ×0,9 | 12 | 20 | 0,96 % | `desmentir` (variante) |
| `proveedor` | 🛞 Furgoneta pinchada | ingredientes ×1,10 | 24 | 15 | 0,61 % | `rueda` |
| `apagon` | 💡 Fusibles fuera | atracción ×0,98 en cena y noche | 24 | 20 | 0,96 % | `cables` |
| `ruido` | 📢 Altavoz con charanga | ambiente ×0,92 | 24 | 20 | ≈ 0,9 % | `cables` (variante) |
| `inspeccion` | 🚧 Denuncia a sanidad | capacidad ×0,8 | 6 (2 si friega con holgura) | 25 | 0,98 % | `desmentir` (variante) |

(*) Con un tercio de las plazas en la terraza y las mesas como cuello de botella.

**Peor caso**: dos por día sin arreglar ninguno, menos del 2 % de las ventas. Arreglándolos, bastante menos de la mitad.

Notas por sabotaje:

- **`mancha`.** «Hasta que la limpies», con tope de 48 int.: entonces pasa la brigada municipal. Sin tope, alguien que no quiera jugar
  al minijuego la llevaría siempre. No toca `local.fama`: baja lo que atrae la fachada, que se recupera en el acto.
- **`resena_falsa`.** **No entra en `local.opiniones`**: vive en el sabotaje activo (`frase` y `autor`, enteros del generador sembrado) y la
  pestaña Opiniones la pinta arriba, marcada «⚠️ Dudosa». Así no cuenta para la nota media, el diagnóstico ni las estrellas de
  prestigio (`bonusResenas`), no gasta el límite `MAX_POR_INTERVALO` y desaparece sola. Es más seguro que insertarla y luego restarla.
  Texto de un banco nuevo, `FRASES_FALSAS`, con quejas absurdas («He pedido paella y me han traído un sofá»). «Desmentir» es la réplica.
- **`palomas`.** Exige `analisis.plazasTerraza > 0`. **`apagon`** solo se lanza entre las 20:30 y las 22:30 (franja `cena`), para que
  no se pague de balde.
- **`proveedor`.** En el restaurante, los ingredientes salen más caros por comprar deprisa. En la línea de comercio (docs/comercio.md) este
  mismo id retrasará el camión de las 6:00; se define allí.
- **`inspeccion`.** Cartel «Inspección en curso: aforo limitado». **No cierra el local**, a diferencia de la primera idea: cerrar vacía
  la cola (rama `cerrado` de `simularIntervalo`) y es el único efecto que dejaría a alguien mirando. Si el fregado tiene
  holgura (`holguraFregado` ≥ 1,25, igual que en el evento de sanidad), dura 2 intervalos: premia tener el local limpio.
- La **racha** diaria no corre peligro: basta una misión cumplida. La misión de valoración puede fallar por poco con `moscas`; se acepta.

### 3.1 Aplicación en la simulación

`js/sim/sabotajes.js`:

```js
const NEUTRO = Object.freeze({ atraccion: 1, valoracion: 0, plazas: 1, terraza: 1, coste: 1, ambiente: 1, capacidad: 1 });
efectosSabotaje(estado, local, i, franja)   // NEUTRO si es bot, si la calle lo tiene apagado, sin activos o si no está atento
analisisConSabotaje(sab, analisis)          // el mismo objeto si no cambia nada; no muta (la caché del plano es compartida)
pasarSabotajes(local, i)                    // al final del intervalo: queda −= 1 y, al llegar a 0, cerrarSabotaje(...)
```

Puntos de enganche en `simularIntervalo` (siempre con `if (sab !== NEUTRO)`, para no mover ni una operación en el resto de partidas):

1. `analisis = analisisConSabotaje(sab, analisisConEvento(ev, stats.analisis))`. Plazas:
   `(plazas − terraza × (1 − sab.terraza)) × sab.plazas`. Pueden ser fraccionarias, como ya pasa con la lluvia.
2. `stats = { ...stats, ambiente: stats.ambiente * sab.ambiente }`, antes de `puntuacion`.
3. `atraccion: factorAtraccion(…) * sab.atraccion * factorMalaFama(local, i)`.
4. `cap = capacidad(…) * sab.capacidad`.
5. `extra + sab.valoracion` y `coste * sab.coste`.
6. `pasarSabotajes(local, i)` para cada local de persona **abierto y atento**.

El **generador** solo se usa al lanzar, para lo visual y la frase falsa:
`crearPrng(mezclarSemilla(mezclarSemilla((semilla ^ 0x5ab07a) >>> 0, a + 1), i))`. No toca ningún otro generador. Los límites y el éxito no
dependen del azar: el navegador conoce la semilla y podría adivinar el resultado.

---

## 4. Defensas, autoría y mala fama

### 4.1 Defensas (`js/sim/datos/defensas.js`, acción `comprarDefensa { id }`)

Precio en monedas por categoría del local, pasado por `factorCostesPrestigio`. Son del **local**: se pierden al traspasar, como los muebles.

| id | Nombre | Bar | Casa | Marisq. | Autor | Lujo | Qué hace |
|---|---|---|---|---|---|---|---|
| `videocamara` | 📹 Cámara de seguridad | 60 | 180 | 480 | 1 080 | 2 100 | **Revela quién ha sido** en todos los sabotajes desde que la tienes |
| `antigrafiti` | 🧴 Pintura antigrafiti | 40 | 120 | 320 | 720 | 1 400 | `mancha` y `basura` duran la mitad y su minijuego tiene una fase menos |
| `alarma` | 🚨 Alarma | 80 | 240 | 640 | 1 440 | 2 800 | Frustra un sabotaje (el otro paga igual) y tarda 576 int. en rearmarse |
| `vigilante` | 💂 Vigilante por un día | 15 | 45 | 120 | 270 | 525 | 288 int. sin que nadie pueda sabotearte; tú tampoco puedes |

- **`videocamara`, nunca `camara`**: ese id ya es la cámara frigorífica (`datos/objetos.js`).
- **No van en `MEJORAS`**: sus niveles suman en `factorBarrio`, en la inversión que limita a los bots y en las misiones de «todo al
  máximo». Un catálogo aparte no mueve el equilibrio.
- El vigilante cuesta un 3 % de un día y el peor daño es menor del 2 %: compra tranquilidad, no ventaja.
- Una alarma frustrada da `PROTECCION` y cuenta como recibido. No revela al autor: eso solo lo hace la cámara.
- Cámara, alarma y vigilante **se ven en la fachada**: el saboteador sabe a qué se arriesga. Si la alarma está rearmándose, no se ve.
- **Seguro: descartado.** Con daño suave no compensa, y una indemnización entre amigos es dinero que se puede fabricar.

### 4.2 Anonimato de verdad

El navegador recibe el estado completo de la calle, así que ocultar el nombre solo en la interfaz no sirve. Cuatro medidas:

1. **El autor no se escribe en el local de la víctima si no tiene cámara.** `de` solo existe con cámara. No hay nada que filtrar.
2. Los envíos se guardan en el local del saboteador (`enviados`, para los enfriamientos) y `vistaPara(estado, indice)` **los vacía en
   los locales ajenos**. También borra en ellos `de`, `revanchas` y la recarga de la alarma: lo que graba una cámara solo lo ve su
   dueño. La copia recortada nunca vuelve al servidor.
3. **Migración SQL**: hoy cualquier miembro puede leer `estados` y `acciones` por la API de Supabase, donde consta quién hizo qué. El
   juego no lee esas tablas directamente (todo pasa por la función `sync`), así que se les quita el permiso.
4. Las novedades y los avisos hablan de la víctima, nunca del autor.

**Límite honesto**: el dinero y la protección de cada local siguen en el estado; quien abra las herramientas del navegador puede ver quién ha
gastado, o ha perdido la protección, justo entonces. Con dos personas en la calle el anonimato es de broma, y el juego lo dice al sabotear: «Sois dos: se va a notar».

### 4.3 Si te pillan

Con cámara, la víctima lee «📹 La cámara ha grabado a Casa Ana» y el saboteador «Te ha pillado la cámara». Entonces:

- **Mala fama** del saboteador: +20 (tope 100), baja 1 punto cada 12 int. Se guarda `{ valor, desde }` y se calcula al leer:
  `max(0, valor − floor((i − desde) / 12))`; así también baja con la calle dormida.
- Atracción × `1 − min(valor, 60) × 0,0002`: una vez, hasta un 1,2 % menos de clientes que se diluye en menos de un día; con 60, un 3,6 %.
- Con 60 o más no puede sabotear. Desde 20 lleva la etiqueta «😈 Mala fama» en la pestaña Calle. No dice contra quién.
- **Revancha**: la víctima tiene 576 int. para devolvérsela a mitad de precio, sin recargo y aunque el otro sea más pequeño. Respeta
  protección, topes y ausencia. Se gasta al usarla. Una revancha grabada también da mala fama, pero no genera otra revancha.

Sin cámara no hay mala fama: si la hubiera, bajaría la de alguien justo tras el sabotaje y delataría al autor. **La reputación es lo que
arriesgas al sabotear a quien tiene cámara**, y eso convierte la elección de objetivo en una decisión.

---

## 5. Estado, acciones y servidor

### 5.1 Campos

```js
estado.barrio.sabotaje = { activo: false, cambio: null }     // cambio: intervalo del último encendido o apagado

local.sabotajes = {                                          // solo personas; es de la PERSONA
  siguiente: 1,                                              // uid del próximo
  activos: [{ uid, id, inicio, queda, semilla, de? }],       // 0 o 1; `de` (índice) solo con cámara; `semilla` para lo visual y la frase
  recibidos: [{ uid, id, intervalo, fin, como, de? }],       // últimos 12; como: 'limpio'|'perfecto'|'pagado'|'tiempo'|'frustrado'|'retirado'
  enviados: [{ id, a, intervalo, coste, resultado }],        // últimos 12; 'hecho'|'frustrado'|'pillado'. Vacío en locales ajenos
  protegidoHasta: 0,
  malaFama: { valor: 0, desde: 0 },
  revanchas: [{ contra, hasta }],                            // como mucho 3
}
local.defensas = { videocamara?: true, antigrafiti?: true, alarma?: { lista: intervalo }, vigilante?: { hasta: intervalo } }
```

Unos 400 bytes por jugador. `asegurarSabotajes(local)` y `asegurarDefensas(local)` crean lo que falte: todo se lee a la defensiva.

**`reabrir()` borra las claves que no copia.** Al traspasar o prestigiar hay que conservar `sabotajes` con `activos: []` y
`protegidoHasta = i + PROTECCION_TRASPASO`; si no, traspasar reiniciaría los enfriamientos y la mala fama. `defensas` empieza vacío.
`reabrir` necesita para ello el intervalo del contexto, que hoy no recibe.

### 5.2 Acciones

| Acción | Quién | Hace |
|---|---|---|
| `{ tipo: 'sabotear', objetivo, sabotaje }` | cualquiera | valida 2.1, cobra, apunta en los dos locales |
| `{ tipo: 'arreglarSabotaje', uid, modo: 'minijuego', resultado: 'bien' \| 'perfecto' }` | la víctima | cierra gratis |
| `{ tipo: 'arreglarSabotaje', uid, modo: 'pagar' }` | la víctima | cierra por `max(100, floor(ref × 5 / 1000))` |
| `{ tipo: 'comprarDefensa', id }` | cualquiera | sección 4.1 |
| `{ tipo: 'configurarCalle', sabotajes }` | anfitrión | sección 2.5 |
| `{ tipo: 'cederAnfitrion', objetivo }` | anfitrión | sección 17 |

**El campo se llama `sabotaje`, no `tipo`**: `tipo` ya es el nombre de la acción y lo pisaría.

**Los minijuegos de arreglo no dan dinero**: dos amigos podrían sabotearse para cobrar. El premio de «perfecto» es el doble de protección.

El servidor no puede saber si alguien jugó de verdad; pasa igual con `cobrarMinijuego`. Se limita con un mínimo desde el inicio
(`minimo`: 4 int. en `mancha`, 2 en el resto; «Espera, que aún está fresca»). Lo peor que consigue un tramposo es quitarse antes una molestia.

### 5.3 Cómo llega al otro jugador

Hoy `sincronizar` lee el estado de **toda la calle**, rehace encima las acciones de quien llama y guarda con bloqueo optimista
(`guardar_estado` solo escribe si nadie cambió la versión). El manejador recibe únicamente el local propio, pero el objetivo está al lado.

**Decisión: el servidor aplica el sabotaje directamente**, ampliando el contexto:

```js
// servidor/sync.js, procesar():
aplicarEnLocal(local(), a.accion, { intervalo: estado.intervalo, estado, indice, solicitado: a.intervalo, ahora });
// js/sim/acciones.js, aplicarAccion():
manejador(nuevo.locales[indiceLocal], accion, { intervalo: estado.intervalo, estado: nuevo, indice: indiceLocal });
```

- `estado` debe ser el vigente en cada vuelta del bucle: `avanzarCalle` devuelve un objeto nuevo.
- Los bots llaman a `aplicarEnLocal` sin contexto. `sabotear` sin `contexto.estado` devuelve un motivo.
- Como `procesar` muta el estado de verdad, **se valida todo antes de tocar nada**.

Se descarta una cola por jugador: el cobro y el efecto ocurrirían en momentos distintos, haría falta otra tabla, y el objetivo podría
retrasar el daño no sincronizando. Con el estado único, dinero y mancha van en la misma escritura o no van.

**Cadena completa:** Ana pulsa → su navegador lo predice y lo encola → `sync` valida y guarda → Ana avisa por Realtime (`avisarCalle`, ya
existe) → el navegador de Beto sincroniza en 0,5–1,5 s (o en 8 s sin Realtime) → `revisarSabotajes()` ve un `uid` nuevo y lo anuncia.

### 5.4 Concurrencia

- **Dos saboteadores a la vez**: el segundo pierde el bloqueo, relee, revalida y recibe «Ya tiene bastante». No paga: el estado
  bueno viene del servidor y su predicción se descarta.
- **Beto limpia mientras Ana sabotea**: gana el orden de guardado. El `uid` impide que un arreglo viejo cierre el sabotaje nuevo.
- **Beto traspasa a la vez**: queda protegido y Ana recibe el rechazo.

### 5.5 Trampas

| Trampa | Defensa |
|---|---|
| Inventar coste o efecto | la acción solo lleva `objetivo` y `sabotaje`; lo demás sale del catálogo del servidor |
| Fechar el sabotaje horas atrás, cuando el otro estaba atento | rechazo si `ahora − solicitado > MAX_RETRASO` |
| Encolar sabotajes sin conexión | la misma regla; además el botón se apaga sin red |
| Reiniciar enfriamientos traspasando | `sabotajes` se conserva en `reabrir` |
| Segunda cuenta barata | base `ref(a) / 2`, topes por víctima y protección de llegada; el código de la calle lo da el anfitrión |
| Farmear entre amigos | ninguna acción de este sistema da dinero |
| Tipos raros (`objetivo: "0"`, `__proto__`) | `Number.isInteger` y `Object.hasOwn`, como el resto de manejadores |

### 5.6 Navegador, sin conexión y versiones cruzadas

- Sin red se puede **arreglar** y pagar (la acción se encola), pero no sabotear. A los 5 minutos sin sincronizar, los dos lados congelan el efecto.
- **Web nueva con servidor viejo**: llega un estado v12. `enLinea.js` debe migrar lo que reciba con versión menor y recordar la del
  servidor; si es menor que 13, la interfaz oculta los sabotajes y dice «El servidor aún no se ha actualizado».
- **Web vieja con servidor nuevo**: ignora los campos y `textoNovedad` responde «ha hecho cambios». Al guardar en caché, una web vieja etiqueta como
  v12 un estado que ya es v13, así que **la migración 12 → 13 tiene que ser idempotente** (`?? valor` en todo).
- **No se puede volver a la función anterior** una vez guardadas calles v13: `migrarEstado` devuelve `null` y toda sincronización daría error.
  No corrompe nada, pero la salida es desplegar un arreglo, no retroceder.

### 5.7 Versión del estado: quién se queda la 13

**Recomendación: el sabotaje usa la v13 y el comercio pasa a la v14.** El sabotaje es más pequeño y el comercio no cambia el estado hasta su
fase C2, detrás de C1. En el PR de S1 hay que corregir `docs/comercio.md` en la sección 6.1 («Versión»), la tabla de fases (C2)
y los criterios de C2: donde dice 13 y «12 → 13», poner 14 y «13 → 14».

Si el comercio se adelantara, se intercambian. **La regla es que el número se lo queda el primer PR que se mergea**, y el
otro se rebasa antes de abrirse; nunca dos ramas vivas con la misma versión. Quien programe C1 debe saber que `intervalo.js` tendrá los
enganches de 3.1: van en el bucle común, no en los ganchos de cada negocio.

Migración 12 → 13: `barrio.sabotaje = { activo: false, cambio: null }`; a cada persona, `sabotajes` vacío y `defensas: {}`; los bots, sin
cambios. No mueve ninguna cifra. También ponen los campos `crearEstado` y `abrirLocalSiHaceFalta` (con `PROTECCION_LLEGADA`).

### 5.8 Supabase

`supabase/migrations/<fecha>_ocultar_estados.sql`:

```sql
-- El juego lee la calle por la función sync, que oculta lo que no debe ver cada jugador.
revoke select on public.estados, public.acciones from authenticated;
```

- No se borran las políticas ni `es_miembro` (la usan otras tablas). `latido()` es `security definer` y sigue funcionando.
- `supabase/pruebas/10_permisos.sql` cambia: Beto **ya no** debe poder leer `estados`, y la suma de Cris no puede incluir esas dos tablas.
- `op: 'crear'` acepta `sabotajes` (booleano; sin indicar, `false`).
- **Despliegue a mano, y antes que la web**: Actions → Desplegar Supabase → Run workflow. Como `main` publica la web sola, el aviso
  de servidor antiguo (5.6) debe existir desde S1.

---

## 6. Interfaz

### 6.1 Sabotear

- **Pestaña Calle**: en la fila de cada amigo, botón «😈 Gastar una broma». También en la barra de visita. `ejecutar()` bloquea hoy toda
  acción de visita: hace falta un `ACCIONES_DE_VISITA = new Set(['sabotear'])`.
- **Diálogo `#sabotear`**: cabecera con el objetivo y sus defensas visibles; lista con icono, qué hace en una frase, duración, coste y motivo si
  no se puede. Lo bloqueado se ve gris, no se esconde. Al pie: tus sabotajes de hoy (1 de 2) y «Lo va a notar enseguida».
- Con cámara, franja roja y confirmación: «📹 Tiene cámara: sabrá que has sido tú».
- La primera vez, tres líneas con las reglas (`la-calle:sabotaje-visto`).
- **Reglas de la calle** (arriba en la pestaña): interruptor para el anfitrión, texto para los demás.

### 6.2 Recibir

- Aviso flotante, sonido, línea en el registro y botón fijo en el HUD (`#aviso-sabotaje`, como `#aviso-ayuda`): «🎨 Alguien ha pintado tu
  fachada · 3:20». Al pulsarlo: **[Limpiar] [Pagar 🪙 12] [Luego]**.
- La cuenta atrás va en minutos reales; congelado, no se muestra.
- Pestaña Local → «Seguridad»: defensas, últimos sabotajes y revanchas. Pestaña Opiniones: la reseña dudosa arriba, con «Desmentir».
- Último `uid` anunciado en `la-calle:sabotaje-avisado:<calle>`, para no repetir el aviso al recargar.
- **Textos** (`js/ui/textosSabotajes.js`): siempre en tono de broma. Nunca «ataque», «enemigo» ni «daño».

### 6.3 Novedades y chat

`anotar()` añade `{ local: objetivo, tipo: 'sabotaje', id }`: «La fachada de Casa Beto ha amanecido pintada». También `sabotaje_frustrado` y
`regla_sabotajes`. **No se escribe en el chat**: `mensajes.usuario_id` es obligatorio y un mensaje automático tendría que ir a nombre
de alguien. En su lugar, el aviso lleva un botón que abre el chat con «¿Quién ha sido? 😤» ya escrito, sin enviar.

### 6.4 Minijuegos de arreglo

En `js/ui/minijuegos/arreglos/`, con el contrato de `ayudas.js` y **un registro propio** (`ARREGLOS_UI`): `tests/minijuegos.test.js` exige que
`MINIJUEGOS_UI` coincida con los que pagan. El controlador gana `abrirArreglo({ juego, opciones, alTerminar })`, que usa el mismo diálogo sin bolita,
cupo ni recompensa. Todos: ratón, dedo y teclado; nunca se pierde nada por fallar; siempre queda «Pagar».

**`limpieza`** (el principal, 25–40 s), sobre un lienzo de 360 × 240 con la fachada del jugador simplificada (color de pared y toldo) y las
mismas manchas que se ven en 3D, sacadas de `semilla`:

| Fase | Gesto | Se completa con |
|---|---|---|
| 1. Enjabonar | pasar la esponja por 4 manchas | 90 % de las celdas de cada mancha |
| 2. Frotar | cepillo; cada celda pide 3 pasadas separadas ≥ 0,25 s | 95 % de las celdas |
| 3. Aclarar | manguera de arriba abajo; la espuma escurre | 90 % sin espuma |

- Rejilla de 30 × 20 celdas de 12 px. La separación mínima entre pasadas impide acabar en cinco segundos agitando el ratón.
- **Sin límite de tiempo y sin fallo**: tarda porque hay que limpiar, no porque se repita. «Perfecto»: menos de 30 s y sin mojar el rótulo.
- Si se cierra, el avance queda en memoria por `uid` durante la sesión.
- Con antigrafiti no hay fase 2. `basura`: 6 bolsas que se arrastran al contenedor y después la fase 3.
- Ajustes en un solo objeto (`DIFICULTAD`), para retocarlos tras probar. En táctil, útil un 25 % más ancho.

| Juego | En qué consiste | Tiempo |
|---|---|---|
| `espantar` | tocar 12 moscas que zigzaguean; con palomas, barrer con la escoba para que levanten el vuelo | 12–18 s |
| `desmentir` | señalar 3 mentiras de la reseña comparándola con tu carta; variantes: tachar reservas falsas, ordenar los papeles de sanidad | 15–20 s |
| `rueda` | aflojar 4 tuercas en cruz, cambiar la rueda y apretar | 15–20 s |
| `cables` | unir 4 cables por color; con el altavoz, bajar los mandos en el orden que suena | 10–15 s |

### 6.5 3D

`js/ui/calle3d/capaSabotajes.js`: `crearCapaSabotajes(escena)` → `{ actualizar(edificios, locales, t, dt), info() }`, en un grupo propio.
**No entra en `firmaDe`**: si entrara, cada sabotaje reconstruiría la calle entera. Se vuelve a anclar cuando `construir` crea edificios
nuevos. `app.js` pasa por local `sabotaje: { id, semilla } | null`, `defensas` y `malaFama`.

| Sabotaje | En la calle |
|---|---|
| `mancha` | 4 planos con textura de lienzo (lóbulos y chorretones; 6 formas en caché × 5 colores) a z = 0,06 sobre pilares, zócalo y escaparate; `polygonOffset`, sin tapar el rótulo. Al limpiar, se desvanecen |
| `basura` | 5 bolsas (esfera achatada), una caja y vaho verde en 6 sprites |
| `moscas` | `InstancedMesh` de 24 en espiral; también en el interior, sobre las mesas |
| `palomas` | 8 palomas de dos piezas picoteando en la terraza; levantan el vuelo al espantarlas |
| `reserva_fantasma` | cartelitos «Reservado» en las mesas de dentro; en la calle, una libreta en la puerta |
| `proveedor` | furgoneta inclinada junto al bordillo, con triángulo de avería |
| `apagon` | luces y rótulo de ese local apagados, y un chispazo. `nocturno()` debe guardar el índice del local |
| `ruido` | altavoz en la acera que vibra y notas flotantes |
| `inspeccion` | dos conos, cinta y cartel (`texturaCartel`) |
| `resena_falsa` | globo «★☆☆☆☆» sobre el tejado |

- Defensas: cámara con piloto rojo sobre la puerta, caja de alarma junto al rótulo y vigilante de pie (`crearPersonaje`).
- **Presupuesto**: +12 llamadas de dibujo y +4 000 triángulos por local afectado; en calidad baja, la mitad de partículas. Se liberan texturas y geometrías.
- Los vecinos también lo ven: la vergüenza pública es parte de la gracia.
- La vista 2D no se amplía; solo debe seguir cargando.
- **Sonidos** en `RECETAS`: `spray`, `zumbido`, `chispa`, `pinchazo`, `risita` (al recibir) y `limpio` (al acabar). Respetan el silencio.

### 6.6 Modo desarrollador

Sección «Sabotajes» en el panel: recibir cualquiera de los diez sin reglas (`forzarSabotaje(estado, id, { conCamara })`), quitarlo, poner y quitar
defensas, mala fama a 0/20/60 y borrar protección. Es la forma de probar efectos y minijuegos sin un segundo jugador.

Para probar entre dos: `?red-prueba` en **dos ventanas a la vista, lado a lado**. Una pestaña oculta no cuenta como atenta a los 5 minutos.

---

## 7. Más ideas

### 7.1 Acciones positivas (fase S5)

*(Hechas en la 0.32.0. Lo que cambió respecto a esta tabla está en la sección 15.)*

| Idea | Cómo funciona | Reutiliza | Interés | Coste |
|---|---|---|---|---|
| **Echar una mano** | limpiarle a un amigo su sabotaje con el mismo minijuego; él gana la protección y tú −10 de mala fama | `arreglarSabotaje` + `objetivo` | **alto** | **bajo** |
| **Recomendar al vecino** | gratis, una vez al día: los dos ×1,004 de atracción durante 24 int. | efectos de sabotaje con signo contrario | **alto** | **bajo** |
| **Alianza** | propuesta y aceptación: los dos ×1,003 y no pueden sabotearse; romperla avisa y tarda 1 día. Una por persona | estado `barrio.alianzas` | alto | medio |
| Espiar la carta | en la visita, ver platos y precios del vecino frente a los tuyos | visita actual; el estado ya los trae | medio | **bajo** (solo interfaz) |
| Promoción conjunta | dos locales pagan un 1 % de su referencia: los dos ×1,01 durante 24 int. | alianza | medio | medio |
| Invitar a una ronda | pagas y tu amigo recibe un mensaje y un adorno por un día; **sin dinero** | aspecto, chat | medio | bajo |
| Reto amistoso | «a ver quién sirve más hoy», con insignia | ranking de la fase 6 (B4) | alto | medio |

**No se regala dinero entre jugadores**: rompería el progreso de cada categoría y abriría la puerta a segundas cuentas.

### 7.2 Más sabotajes, para después

- **Cambiar el cartel del menú** por uno con faltas («Croquetas de la suegra»): solo visual, hasta que lo mires. Interés alto, coste bajo.
- **Globos o enanitos de jardín**: cosmético puro, casi gratis; da pie a sabotear sin molestar. Interés alto, coste bajo.
- **Gato callejero** que se cuela en la sala y que puedes adoptar (la mascota de la fase 6, 0.3). Interés alto, coste medio.
- **Semana de tregua o de carnaval**: evento que prohíbe los sabotajes o los pone a mitad de precio. Interés medio, coste bajo.
- **Descartado**: robar dinero, recetas o personal, romper muebles y cerrar el local. No es daño suave.

---

## 8. Plan por fases

Cada PR sale de `main` y se abre cuando el anterior está mergeado, sin apilar. Los tests se escriben, pero los agentes no los ejecutan; las comprobaciones
manuales las hace el usuario. Las herramientas de equilibrio sí se usan. En cada PR: versión, CHANGELOG y README.

| Fase | Contenido | Tamaño | Riesgo | Desplegar Supabase |
|---|---|---|---|---|
| **S1** Motor y servidor | los 10 efectos, acciones, cámara, mala fama, v13, SQL, `vistaPara`, aviso de servidor antiguo, sección de desarrollador, `medir-sabotaje.mjs`, corregir comercio.md | grande | **alto**: toca `intervalo.js` y `sync.js` | **sí, antes que la web** |
| **S2** Interfaz | regla de la calle, diálogo, avisos, novedades, Seguridad con las 4 defensas, reseña dudosa; arreglo solo pagando | mediano | medio | no |
| **S3** Mancha completa | minijuego `limpieza` con la variante `basura`, `abrirArreglo`, capa 3D con mancha, basura y defensas, sonidos | mediano | medio: táctil | no |
| **S4** Resto del catálogo | los otros cuatro minijuegos y ocho efectos 3D | grande | bajo | no |
| **S5** Buen vecino | echar una mano, recomendar, alianza, espiar la carta | mediano | medio | sí (al final sin subir la versión del estado: sección 15) |

- En S1 no hay interfaz: ningún jugador nota nada. Todo el estado y las cuatro defensas entran ya, para que S2–S4 no migren.
- En S2 solo se ofrecen los sabotajes con campo `listo: true` del catálogo de interfaz: `mancha`, `basura` y `resena_falsa`. S4 activó el resto (hoy los diez).
- S4 se puede partir en dos PR (por minijuego) si se hace largo.

### Hecho y pruebas

**S1.** Tests nuevos en `tests/sabotaje.test.js`:
- las referencias de `determinismo.test.js` y la salida de `equilibrar-categorias.mjs` no cambian ni un valor;
- dos tramos dan lo mismo que uno, con el corte en mitad de un sabotaje y de una ausencia;
- cada motivo de rechazo de 2.1; no se cobra si se rechaza; ventanas de 288 int. a los dos lados de la medianoche;
- congelado al irse y reanudado al volver; `reabrir` conserva enfriamientos y mala fama y borra activos;
- anonimato: con el mismo sabotaje lanzado por Ana o por Cris, la víctima sin cámara recibe **el mismo JSON** salvo el dinero de cada
  autor; con cámara, ve quién ha sido y un tercero sigue sin verlo;
- dos saboteadores simultáneos en el almacén en memoria; acción con fecha vieja; `configurarCalle` desde un índice que no es 0;
- migrar dos veces da lo mismo; en todos los sabotajes, coste ≥ 2 × daño máximo entre locales iguales.

Medición: cada sabotaje, 5 categorías, 8 semillas, lanzado a la peor hora y sin arreglar: **≤ 1 % de las ventas del día** de media.
*Usuario:* desplegar; abrir la calle de siempre y ver que todo sigue igual; en el modo desarrollador, lanzar cada sabotaje y ver que caduca.

**S2.** *Usuario*, con dos ventanas en `?red-prueba`: encender la regla como anfitrión y comprobar que el invitado no puede; sabotear y ver
el aviso en la otra en pocos segundos; pagar el arreglo; comprobar que sin cámara no sale el nombre y con cámara sí; intentar otro seguido y
leer el motivo; cerrar una ventana 5 minutos y ver que no deja sabotearla; repetir en el móvil.

**S3.** *Usuario:* limpiar con ratón, dedo y teclado; ¿tarda entre 25 y 40 s y se hace corto o pesado?; cerrar a medias y seguir; ver la
mancha desde el local del otro, de día y de noche; que el rótulo se lea; fluidez en el móvil con tres fachadas pintadas.

**S4.** *Usuario:* cada sabotaje y cada minijuego una vez; el apagón solo apaga ese local; las palomas no salen sin terraza.

**S5.** *Usuario:* limpiar la mancha de un amigo; aliarse, comprobar que no deja sabotear y romper la alianza.

---

## 9. Riesgos

| Riesgo | Cómo se controla |
|---|---|
| Servidor sin desplegar: «Acción desconocida» | la interfaz mira la versión del estado y oculta los sabotajes; aviso claro |
| Alguien se siente perseguido | dos al día como mucho, protección, vigilante e interruptor del anfitrión |
| No se nota nada por ser tan suave | lo que se nota es la fachada, el aviso y el minijuego, no la cifra; el daño vive en una sola tabla |
| Los minijuegos cansan | dos al día como mucho, pagar cuesta un 0,5 % y también caducan solos |
| Se cuela el autor por algún campo nuevo | test que compara el JSON de la víctima con dos autores distintos |
| La simulación normal cambia una milésima | enganches tras `sab !== NEUTRO` y referencias intactas |
| Choque con el comercio en `intervalo.js` y en la versión | 5.7: el primero que se mergea se queda la 13 |
| Relojes distintos entre navegador y servidor | `MAX_RETRASO` de 100 s; pasado ese margen se rechaza sin cobrar |

## 10. Preguntas para el usuario

Autoría, activación y fuerza ya están decididas. Quedan tres; si no se dice nada, se hace lo recomendado.

1. **Mala fama a la vista de todos.** Si la cámara te graba, ¿ven tu etiqueta «😈 Mala fama» todos los vecinos, o solo quien te pilló? Tu regla
   dice que con cámara se sabe quién fue; esto lo amplía a la calle, sin decir a quién saboteaste. *Recomendado: que la vean todos; es el riesgo de
   sabotear a quien tiene cámara.*
2. **Calles nuevas.** ¿La casilla «Permitir sabotajes» sale marcada o sin marcar al crear una calle? Las que ya existen empiezan apagadas en
   cualquier caso. *Recomendado: marcada; el anfitrión la ve antes de crear la calle.*
3. **Acciones de buen vecino.** ¿Al final, como fase S5, o adelantamos «Echar una mano» a S3, junto al minijuego de limpieza? *Recomendado:
   al final, para probar antes los sabotajes solos.*

---

## 11. Decisiones tomadas en S1

Lo que el diseño dejaba abierto, o en lo que el código se aparta de él:

- **Calles nuevas.** La casilla marcada (2.5) es del formulario, que se toca en S2. Hasta entonces el servidor crea las calles con los
  sabotajes apagados (5.8), y el anfitrión tendrá que encenderlos a mano en las creadas entre S1 y S2.
- **Novedades.** `anotar()` ya apunta `sabotaje`, `sabotaje_frustrado` y `regla_sabotajes`: corre en el servidor y S2 no lo
  despliega. Los textos son de S2; mientras, `textoNovedad` dice «ha hecho cambios».
- **La cámara graba también los intentos que frustra la alarma**: hay mala fama y revancha. En `enviados`, `resultado` es `'frustrado'`
  y se añade `pillado: true` (también con `resultado: 'pillado'`), para que S2 pueda decir las dos cosas.
- **Reseña falsa.** Solo se guarda `semilla`; S2 sacará de ella la frase y el autor. No hay campos `frase` y `autor`.
- **Sin sabotajes no hay defensas ni mala fama.** `comprarDefensa` se rechaza si la calle no los permite, y la mala fama no afecta a
  los clientes mientras estén apagados. No se puede comprar dos veces una defensa ni un vigilante que aún está.
- **Regla de la calle.** Pedir lo que ya está devuelve un motivo, para no llenar las novedades.
- **Final `'retirado'`**: el activo que quita el anfitrión al apagar, o que se queda en el local traspasado. No da `PROTECCION` (el traspaso
  da la suya) y cuenta como recibido.
- **Revancha.** Se salta el recargo y el límite de tamaño; respeta todo lo demás, incluidas las esperas y la mala fama de quien se venga.
- **Alarma ajena.** A los demás se les manda `{ lista: 0 }` si está lista, y nada si se está rearmando: ni siquiera se ve cuándo se compró.
- **Firmas.** `factorMalaFama` y `pasarSabotajes` reciben también `estado`, por la regla de la calle. No hay `asegurarDefensas`: lo hace
  `asegurarSabotajes`. Los rechazos por tamaño del diálogo de S2 salen de `motivoNoSabotear`, que no muta nada.
- **`laCalle.sabotaje`** en la consola, solo en desarrollo con `?red-prueba`: es la forma de probar entre dos ventanas antes de S2.

**Medición** (`node herramientas/medir-sabotaje.mjs`: 8 semillas, cinco vecinos, lanzado a la peor hora y sin arreglar; tantos por cien de las
ventas de un día, y entre paréntesis la peor semilla). Ninguno pasa del 1 %, así que **no se ha bajado ningún valor** del catálogo:

| | Bar | Casa | Marisq. | Autor | Lujo |
|---|---|---|---|---|---|
| `mancha` | 0,17 (0,20) | 0,19 (0,35) | 0,24 (0,44) | 0,14 (0,22) | 0,07 (0,08) |
| `resena_falsa` | 0,13 (0,15) | 0,15 (0,27) | 0,19 (0,35) | 0,11 (0,17) | 0,06 (0,07) |
| `moscas` | 0,18 (0,20) | 0,16 (0,21) | 0,15 (0,21) | 0,17 (0,19) | 0,10 (0,12) |
| `basura` | 0,25 (0,28) | 0,26 (0,33) | 0,30 (0,37) | 0,21 (0,29) | 0,09 (0,11) |
| `palomas` | 0,00 (0,00) | 0,00 (0,00) | 0,42 (0,45) | 0,70 (0,79) | 0,27 (0,28) |
| `reserva_fantasma` | 0,72 (0,75) | 0,80 (0,86) | 0,82 (0,86) | 0,73 (0,81) | 0,65 (0,66) |
| `proveedor` (gastos) | 0,34 (0,34) | 0,38 (0,40) | 0,40 (0,42) | 0,32 (0,39) | 0,30 (0,31) |
| `apagon` | 0,14 (0,15) | 0,17 (0,22) | 0,21 (0,27) | 0,17 (0,20) | 0,11 (0,13) |
| `ruido` | 0,17 (0,19) | 0,26 (0,32) | 0,19 (0,25) | 0,26 (0,33) | 0,22 (0,25) |
| `inspeccion` | 0,25 (0,25) | 0,27 (0,29) | 0,28 (0,29) | 0,25 (0,27) | 0,22 (0,22) |

Para `palomas` se añade una terraza de prueba al local del jugador, que por su cuenta no la pone; en los dos primeros locales da 0
porque las mesas no son su cuello de botella. Se mide contra vecinos automáticos y en locales a media categoría: con varios amigos muy
igualados puede salir algo distinto. Varios se notan bastante menos que su «máximo» teórico; subirlos o no es una decisión de juego para
después de probar S3.

---

## 12. Decisiones tomadas en S2

Interfaz (0.29.0). No toca `js/sim` ni el servidor. Lo que el diseño dejaba abierto, o en lo que la interfaz se aparta de él:

- **Dónde está.** `js/ui/panelSabotajes.js` (DOM: diálogo de sabotear, aviso y arreglo de la víctima) y `js/ui/textosSabotajes.js` (puro,
  con tests: catálogo de interfaz, motivos, regla, resultados y novedades). La reseña falsa sale de la semilla en `js/ui/textosResenas.js`.
- **Catálogo de interfaz.** `listo: true` solo en `mancha`, `basura` y `resena_falsa` (`IDS_SABOTAJES_LISTOS`). S4 pone `true` a los demás cuando
  tengan minijuego y efecto 3D.
- **De visita se puede sabotear y arreglar.** `ejecutar` rechazaba toda acción estando de visita; ahora `ACCIONES_DE_VISITA` deja pasar
  `sabotear` (para eso se visita) y `arreglarSabotaje`. Ninguna toca el plano ni el local visitado.
- **El diálogo no esconde lo imposible.** Sale cada sabotaje listo con su motivo de rechazo (`motivoNoSabotear`, que no muta) en vez de
  ocultarlo. Los textos de los motivos son los del motor; la ayuda larga la pone `explicarMotivo`. Sin red no se puede sabotear (sí arreglar).
  Con el servidor antiguo no se ofrece el botón.
- **No se revela la pintura antigrafiti.** Al decidir una broma se ven la cámara, la alarma lista y el vigilante (lo que ve cualquiera
  en la fachada); la duración que se enseña es la base del catálogo.
- **Confirmación.** Una segunda pantalla del mismo diálogo: dice el precio y avisa de la cámara (mala fama y revancha), de la alarma
  (se paga igual) y de que, con solo dos jugadores, se nota quién ha sido. El resultado sale de lo último de `enviados`, que en línea
  es una predicción: el servidor tiene la última palabra y los rechazos se enseñan dentro del diálogo.
- **Cuenta atrás de la víctima.** Se calcula como `msDesdeIntervalo(intervalo + queda) - ahora` (no hay un campo de fin). No se avisa de
  «en pausa»: la presencia de la propia víctima no se conoce bien en el cliente.
- **Aviso.** `revisar()` anuncia (registro, aviso flotante y la campanilla, que ya existía) lo que tenga `uid` mayor que el último
  anunciado, que se guarda en el navegador por calle (`la-calle:sabotaje-avisado:<calle>`); también la alarma que ha frustrado una broma
  en el último día. S3 puede cambiar el sonido.
- **Arreglo solo pagando.** `opcionesDeArreglo` (en `panelSabotajes.js`) es el hueco para S3 y S4: ahí se antepone
  `{ modo: 'minijuego', juego }` y se enseña el botón «Arreglarlo tú, gratis». Hoy el diálogo lo muestra como «llegará en una próxima versión».
  La reseña falsa se desmiente desde Opiniones con el mismo `arreglarSabotaje` en modo `'pagar'` (el minijuego `desmentir` es de S4).
- **Reseña dudosa.** Una tarjeta aparte arriba en Opiniones, marcada «Dudosa» y de una estrella; no entra en `local.opiniones`, así que
  no cuenta para la nota ni para el prestigio. La frase y el autor son una función pura de `semilla` (sin azar), y todos ven la misma.
- **Seguridad.** Está en Local, antes de «Gestión», si el local tiene sabotajes (calle con amigos o regla encendida). Con la regla apagada
  se explica y los botones de compra salen deshabilitados («Sin sabotajes»). «Devolver» abre el diálogo de sabotear con el autor de la
  revancha.
- **Mala fama.** La etiqueta junto al nombre sale con 20 puntos o más (una cámara grabó a esa persona al menos una vez) y mientras haya sabotajes.
- **Casilla al crear la calle.** `peticionCrearCalle` (en `js/red/panelAmigos.js`) manda siempre un booleano `sabotajes`.
- **Novedades.** Los textos de `sabotaje`, `sabotaje_frustrado` y `regla_sabotajes` (`textoNovedadSabotaje`) son de la víctima o del
  anfitrión y nunca dicen quién ha sido.
- **Modo desarrollador.** «Ver el diálogo de sabotear» abre el diálogo contra una copia de la partida con un vecino humano ficticio
  (`vecinoDePrueba` en `js/dev/herramientas.js`, clon del local del jugador, sin sabotajes ni defensas; con cámara o alarma si se pide). Lo que se
  hace ahí se aplica a la copia y se tira: ni va al servidor ni cambia el dinero ni la partida.
- **`laCalle.sabotaje`** sigue como estaba.

**Lo que NO está en S2** (para no adelantarse): minijuego de limpieza y los demás, manchas, basura y defensas en 3D, sonidos nuevos,
los otros siete sabotajes en el diálogo y las acciones de buen vecino.

## 13. Decisiones tomadas en S3

Mancha completa (0.30.1). No toca `js/sim` ni el servidor (el motor ya aceptaba `arreglarSabotaje` con `modo: 'minijuego'`). Lo que el diseño dejaba
abierto, o en lo que S3 se aparta de él:

- **Dónde está.** El minijuego es `js/ui/minijuegos/arreglos/limpieza.js`; su lógica pura (sin DOM, con tests), `limpiezaLogica.js`; el registro
  `ARREGLOS_UI` (aparte de `MINIJUEGOS_UI`, que `tests/minijuegos.test.js` obliga a coincidir con los que pagan), `arreglos/index.js`. Lo visual
  que comparten el minijuego y el 3D sale de la semilla del sabotaje: `js/ui/sabotajeVisual.js` (puro: manchas, basura y `visualDeLocal`) y
  `js/ui/sabotajeLienzo.js` (dibujo 2D de una mancha). La capa 3D de la calle es `js/ui/calle3d/capaSabotajes.js` (+ `constructoresSabotaje.js` y
  `texturasSabotaje.js`); la del interior, `js/ui/interior3d/capaSabotajeInterior.js`.
- **El minijuego.** Lienzo de 360 × 240 con una rejilla de 30 × 20 celdas de 12 px. Sin límite de tiempo, sin fallo y sin dinero. Tres pasos (la
  variante `mancha` o `basura` la da el id del sabotaje; con pintura antigrafiti hay uno menos):
  `mancha` = enjabonar (90 % de las celdas de cada una de las cuatro manchas) → frotar (3 pasadas por celda separadas al menos 0,25 s, 95 %) →
  aclarar (la manguera; la espuma escurre hacia abajo una celda cada 0,6 s si no se aclara de arriba abajo; 90 % sin espuma).
  `basura` = recoger (arrastrar las 6 bolsas al contenedor) → barrer (la escoba, 90 % de los papeles) → aclarar (los charcos).
  Todos los números están en `DIFICULTAD` (`limpiezaLogica.js`) para retocarlos tras probarlo a mano.
- **«Perfecto».** Menos de 30 s de juego (contados desde la primera interacción, sin la pausa de cerrar) y sin mojar el rótulo del local. En las
  fases mojadas, pasar la herramienta por el cartel lo marca. Con el servidor, el mínimo para arreglar jugando sigue mandando: 4 intervalos
  (25 s) en la pintada y 2 en la basura; si acabas antes sale «Espera, que aún está fresca» con «↻ Probar otra vez» (no se pierde nada).
- **Controles.** Ratón: arrastrar. Dedo: arrastrar; los radios de las herramientas son un 25 % mayores en táctil. Teclado: flechas o WASD mueven la
  herramienta (y frotan al moverse); Espacio o Intro dan un restregón fuerte (radio ×1,6) o cogen y sueltan una bolsa (con un radio de agarre
  doble). No hay nada que solo se pueda hacer con el ratón.
- **Pausa y retomar.** Al cerrar a medias (✕, Esc) se guarda un avance JSON simple (`guardar()`) por uid de sabotaje en memoria
  (`progresos` en `panelSabotajes.js`): no va a la partida ni al servidor, así que recargar la página lo pierde. Se valida al retomarlo (versión,
  variante, semilla y antigrafiti deben coincidir) y si no encaja se empieza de cero. Se tira cuando el sabotaje ya no está. El botón pasa a
  «Seguir · N %». El tiempo de juego (y por tanto el «perfecto») sigue por donde iba.
- **Controlador.** `abrirArreglo({ juego, opciones })` usa el mismo `<dialog id="minijuego">` pero sin bolita, cupo ni recompensa. Los ganchos
  (`alTerminar`, `alGuardar`, `alCerrar`) son de quien lo abre. Si el sabotaje desaparece con el minijuego abierto (caducó o lo arregló otro
  dispositivo), se cierra y se avisa. `probarArreglo` y `forzar('limpieza')` abren una prueba sin sabotaje ni servidor.
- **Hueco de S2 rellenado.** `opcionesDeArreglo` antepone `{ modo: 'minijuego', juego, coste: 0, variante, antigrafiti }` si existe el arreglo en
  `ARREGLOS_UI` (S4 solo tiene que añadir los suyos al registro). El diálogo de arreglo sigue siendo el de S2 con la opción nueva.
- **3D (solo en la vista 3D).** La capa lee `visualDeLocal` (`sabotaje` y `defensas` por local) que `app.js` añade a los datos de la calle y del interior; no
  entra en `firmaDe` ni en la firma del interior (cambiar de sabotaje no reconstruye la calle). Cuando `construir` crea edificios nuevos, la capa
  compara la identidad del arreglo `edificios` y vuelve a colocarlo todo sin fundido; si cambia el sabotaje de un local, el viejo se desvanece y el
  nuevo aparece (~1,3 s). Los sabotajes que aún no dibuja (los de S4) se ignoran sin error.
  - Calle: cuatro manchas de pintura sobre la fachada (y por debajo del rótulo), cuyo color, forma y sitio salen de la semilla; en la basura, seis
    bolsas (como en el minijuego), papeles (la mitad en calidad baja), una caja y vaho verdoso. Defensas: cámara junto a la puerta con piloto rojo
    parpadeante, alarma en el pilar izquierdo con luz destellante y vigilante con gorra junto a la puerta.
  - Interior: la fachada exterior no se ve en esa vista, así que solo se dibuja a ras de suelo en la acera de delante (salpicaduras, bolsas, papeles,
    caja y el vigilante). La cámara y la alarma no se dibujan dentro.
  - Calidad: `baja` usa texturas de 128 px, la mitad de papeles y vaho; `media` y `alta`, 256 px. Todo se libera al reconstruir o cambiar de calidad.
- **No se dibuja la pintura antigrafiti** (decisión de S2: no se revela) ni se usa `malaFama` en 3D.
- **Sonidos** (`js/ui/sonido.js`, por código): `frotar`, `bolsa`, `risita` (ahora al recibir una broma, en lugar de `campanilla`) y `limpio`. Arreglar jugando no
  suena a «cobro» (no cuesta nada).
- **Modo desarrollador.** Sección Sabotajes → «Probar el minijuego de limpieza» (pintada o basura, con casilla para quitar la fase de frotar). Para ver
  la mancha en 3D basta con «recibir» la pintada o la basura (ya se ven en la calle).
- **Lo que NO está en S3:** los minijuegos de los otros sabotajes (`espantar`, `desmentir`, `rueda`, `cables`) y sus efectos 3D, y las acciones de buen vecino.

**Lo que deja preparado para S4 y S5**

- Añadir un arreglo = un archivo en `js/ui/minijuegos/arreglos/` con el contrato de `arreglos/index.js` y una línea en `ARREGLOS_UI`; el diálogo de arreglo
  y `opcionesDeArreglo` lo ofrecen solos si `SABOTAJES[id].arreglo` coincide con su id. `abrirArreglo` pasa al minijuego `variante`, `semilla`,
  `antigrafiti`, `progreso`, `nombre` y `sonido`.
- Un efecto 3D nuevo = una función en `constructoresSabotaje.js` con el contrato `{ obj, fijarOpacidad, actualizar, dispose }` y una entrada en
  `CONSTRUCTORES_DE_SABOTAJE` (`capaSabotajes.js`).
- `visualDeLocal` ya expone `defensas.camara|alarma|vigilante`; las acciones de buen vecino (S5) pueden añadir sus campos ahí.

---

## 14. Decisiones tomadas en S4

Resto del catálogo (0.31.0): los cuatro minijuegos que faltaban, los ocho efectos 3D y los siete sabotajes activados en el diálogo. No toca
`js/sim` ni el servidor. Lo que el diseño dejaba abierto, o en lo que S4 se aparta de él:

- **Los siete se ofrecen.** `listo: true` en los diez de `CATALOGO_UI`. Cada uno lleva además `grupo`, `iconoArreglo`, `jugar` (el texto del botón de arreglar) y
  `sonidoLlegada` (lo que suena al recibirlo; antes era siempre `risita`). Los textos de víctima, novedad y arreglo son los de S1/S2.
- **Diálogo de sabotear, con diez.** La lista se agrupa en tres apartados con título que se queda arriba al desplazar (`.sab-grupo`): «Fachada y acera»
  (mancha, basura, palomas, ruido), «Dentro del local» (moscas, apagón, reserva fantasma, inspección) y «Papeles y proveedores» (reseña falsa, proveedor).
  El diálogo ya tenía cabecera fija y cuerpo con desplazamiento; en móvil se compacta algo el elemento (menos relleno, icono más pequeño). Las razones de
  «Aquí no tendría gracia» (palomas sin terraza: «No tiene terraza.»; apagón fuera de las 20:30–22:30) siguen saliendo igual.
- **Minijuegos** (`js/ui/minijuegos/arreglos/`, todos con lógica pura sin DOM en `*Logica.js` y sus tests en `tests/arreglos.test.js`; mismos
  principios que `limpieza`: sin tiempo límite, sin fallo, sin dinero, ratón/dedo/teclado, pausa con `guardar()` y sonidos propios). Todos los números
  están en el `DIFICULTAD` de cada archivo. «Perfecto» = poco tiempo de juego (contado desde la primera interacción) y pocos errores:
  - `espantar` (variantes `moscas` y `palomas`; lienzo de 360 × 240). Moscas: 12 zigzagueando (y a veces posadas); se espantan tocándolas (radio 21 px;
    teclado: flechas/WASD mueven el matamoscas y Espacio da un manotazo de radio ×1,5). Perfecto: menos de 22 s y no más de 6 manotazos en falso. Palomas: 8 que
    picotean; se arrastra la escoba junto a cada una hasta recorrer 36 px cerca de ella (no vale rozarlas); Espacio da un escobazo fuerte. Perfecto: menos de 24 s.
  - `desmentir` (variantes `resena_falsa`, `reserva_fantasma` e `inspeccion`; botones DOM, también con teclado: Tab, flechas y teclas 1 a 9). Reseña: seis
    afirmaciones, tres son mentira (plato que no está en la carta, precio que no es), se compara con la carta del local; perfecto: menos de 26 s y sin errores.
    Libreta: 9 reservas, 4 inventadas (sin nombre, grupos enormes, sin teléfono); perfecto: menos de 24 s y sin errores. Inspección: seis papeles que se
    entregan en el orden que pide sanidad (si te equivocas, el papel se sacude y no pasa nada); perfecto: menos de 24 s y sin errores.
    Todo sale de la semilla del sabotaje; la reseña usa la misma autora y estrellas que Opiniones.
  - `rueda` (`proveedor`): cuatro pasos — aflojar las cuatro tuercas en cruz (mantener pulsado ~0,9 s cada una, en el orden marcado), sacar la rueda
    pinchada, poner la de repuesto y apretar en cruz. La semilla elige por qué tuerca se empieza; equivocarse de tuerca solo cuenta un fallo. Teclado:
    flechas/WASD mueven la mano y Espacio mantiene pulsado o coge y suelta. Perfecto: menos de 26 s y como mucho un fallo.
  - `cables` (`apagon` y `ruido`; botones DOM). Apagón: cuatro cables de colores (además con símbolo ● ▲ ■ ★ para quien no distingue colores) y cuatro
    tomas mezcladas; se elige el cable y luego su toma (teclas 1 a 4 y A a D). Charanga: cuatro mandos que suenan en un orden (cada uno con su nota) y se
    bajan en el mismo orden; si te equivocas suben y se vuelve a oír (botón «Volver a oír»). Perfecto: menos de 20 s y como mucho un fallo.
  - `reserva_fantasma` e `inspeccion` se arreglan con `desmentir`, como decía la tabla del catálogo; el motor ya tenía ese `arreglo` en `SABOTAJES`.
- **Opiniones.** La reseña dudosa tiene ahora dos botones: «🗣️ Desmentirla jugando (gratis)» (abre el minijuego, `data-accion="jugarArreglo"`) y el de pagar de S2.
- **Textos y botones generalizados.** El botón de arreglar jugando y el icono del resultado salen de `CATALOGO_UI` (antes eran los de la limpieza); «Seguir · N %»
  es `T.sabotaje.arreglo.seguir(jugar, pct)`. «Medio minuto» pasa a «menos de un minuto».
- **3D (solo en la vista 3D).** Los ocho efectos nuevos están en `js/ui/calle3d/constructoresSabotajeCatalogo.js` con el mismo contrato que los de S3
  (`{ obj, fijarOpacidad, actualizar, dispose }`, más `luz(t)` en el apagón) y un 4.º argumento de contexto `{ interior, mesas, terraza, techo, zBase }`.
  La fachada de la calle (`ed.fachada`) lleva ahora también `mesas`, `terraza`, `acera` y `techo`. Presupuesto medido a mano con un script de Node: moscas
  1400 triángulos y 2 llamadas, palomas 900 y 2, furgoneta 250 y 10, el resto menos de 120 triángulos y 2 a 7 llamadas; la calidad baja reduce a la mitad
  moscas, palomas, notas y resolución de los carteles.
  - `moscas`: enjambre instanciado (24; 12 en baja) que orbita sobre las mesas de la sala (o delante de la puerta si no hay) y un bote de cristal volcado. Al arreglarlo, salen volando.
  - `palomas`: 8 (4 en baja), unas sobre las mesas de la terraza y otras en el suelo, con picotazos; al arreglarlo levantan el vuelo. Sin terraza (solo desde el modo desarrollador) se ponen en la acera.
  - `reserva_fantasma`: tarjetas «RESERVADO» sobre las mesas de la sala (hasta 8), un fantasma flotando y, desde la calle, un cartel «RESERVADO A NOMBRE DE NADIE» en la puerta.
  - `proveedor` (solo calle): furgoneta ladeada sobre el bordillo con una rueda pinchada, triángulo de aviso e intermitente naranja.
  - `apagon`: caja de fusibles abierta con chispas y un velo oscuro sobre el escaparate; y sobre todo **`luzDe(índice)`** de la capa, que `vistaCalle3d.js` aplica
    (con un `nocturno(material, intensidad, local)`) a la sala, las bombillas, la puerta, el rótulo, el logo, la placa, los farolillos y la guirnalda **de ese
    local y de ningún otro**; las farolas y las ventanas de las viviendas no se tocan. Con parpadeo (entre 5 % y 18 % de luz). Al arreglarlo, la luz sube con el fundido. Dentro
    del local baja la luz ambiente, el sol y las lámparas, pero nunca a oscuras del todo (mínimo un 30 %, para poder jugar).
  - `ruido`: altavoz enorme en la acera que vibra al compás y suelta notas ♪ ♫ de colores.
  - `inspeccion`: dos conos, cinta de «no pasar» y cartel «INSPECCIÓN EN CURSO · Aforo limitado» delante de la puerta.
  - `resena_falsa` (solo calle): globo rojo «★☆☆☆☆» sobre el tejado, atado a la azotea; al desmentirla, sube y se desvanece.
  - Dentro del local (`capaSabotajeInterior.js`) se ven moscas, palomas, reserva fantasma, ruido, inspección y el apagón (bajada de luz); no la furgoneta ni el globo.
    La vista de dentro pasa a la capa la lista de mesas (sala y terraza); si se mueve una mesa, lo de encima se recoloca.
- **Sonidos** (`js/ui/sonido.js`, por código, también en la prueba de sonidos): `manotazo`, `zumbido`, `aleteo`, `papel`, `chispa`, `tuerca`, `pinchazo`, `enchufe` y `mando1` a `mando4`.
- **Modo desarrollador.** «Probar los minijuegos de arreglo» tiene un botón por cada variante de los cinco juegos (con la casilla «sin frotar» solo para la limpieza). En
  la consola: `laCalle.minijuegos.forzar('espantar:palomas')`, `forzar('apagon')` (el id de un sabotaje vale), `probarArreglo('cables', { variante: 'ruido' })`. Para ver cada
  efecto en 3D basta con «recibir» el sabotaje desde la sección Sabotajes (con o sin terraza, a cualquier hora; el apagón se ve entero de noche).
- **Lo que NO está en S4:** las acciones de buen vecino (S5), y nada de lo visual, lo táctil ni lo sonoro se ha comprobado con ejecución (los agentes no ejecutan el juego).

**Lo que deja preparado para S5**

- Los cinco minijuegos y sus variantes se pueden reutilizar tal cual para «echar una mano» a un vecino: basta con abrirlos con `controlador.abrirArreglo({ juego, opciones })`
  con la semilla y la variante del sabotaje del vecino, y un `alTerminar` que lance la acción nueva (el motor no cambia: el minijuego no sabe de dinero).
- `visualDeLocal` sigue exponiendo `sabotaje` y `defensas`; las acciones de buen vecino pueden añadir ahí sus campos y un constructor en `CONSTRUCTORES_DE_SABOTAJE`
  (la calle los colocará con el contexto de mesas y terraza que ya recibe).

## 15. Decisiones tomadas en S5

Buen vecino (0.32.0): echar una mano, recomendar, alianza y espiar la carta. Reglas en `js/sim/vecinos.js` y `echarMano` en `js/sim/sabotajes.js`; cifras en
`js/sim/datos/vecinos.js`; interfaz en `js/ui/panelVecinos.js` y `js/ui/textosVecinos.js`; pruebas en `tests/buenVecino.test.js`.

**Desviaciones de este documento**

- **La alianza no sube la versión del estado** (la tabla de la sección 8 decía que sí). La v14 está reservada para la fase C2 del comercio, que va en otra rama, y dos
  ramas no pueden repartirse el mismo número. Todo lo nuevo son campos opcionales que solo existen si alguien los usa, siempre leídos con `?.`: `barrio.alianzas` y
  `local.vecindad`. Una partida v13 sin ellos vale tal cual, `migrarEstado` los conserva y una web sin actualizar los ignora (predice sin el pequeño extra y el
  servidor la corrige).
- **Echar una mano es una acción nueva, `echarMano`**, y no `arreglarSabotaje` con `objetivo`: un servidor sin actualizar no haría caso del `objetivo` y le
  arreglaría la broma *a quien ayuda*. Una acción desconocida, en cambio, se rechaza.

**Estado**

- `estado.barrio.alianzas = [{ a, b, desde, fin, rompe? }]`: `a` la propuso y `b` la aceptó; `fin` es `null` hasta que alguien la rompe. Las que acabaron se borran al
  formarse otra.
- `local.vecindad = { recomienda?, recomendado?, propuesta?, propuso?, rechazo?, esperaAlianza?, mano? }`. Es de la persona: se conserva al traspasar y al prestigiar (al pasar a un comercio, desde la 0.35.0, se cierran la alianza y las propuestas: `cerrarTratos`). No
  va dentro de `local.sabotajes` porque `asegurarSabotajes` solo conserva las claves que conoce.
- `recibidos[].ayuda`: índice de quien arregló el sabotaje, si no fue el dueño.
- **Lo que ven los demás** (`vistaVecindad`): una propuesta solo la ve quien la recibe, y un «no», solo quien lo recibe. La predicción del navegador no necesita nada de lo oculto.

**Reglas que el documento no concretaba**

- **Quién:** `admiteVecindad(local)` es el único sitio que lo decide: personas con restaurante. Cuando haya comercios, se cambia ahí.
- **Regla de la calle:** echar una mano pide los sabotajes activados (sin ellos no hay nada que arreglar). Recomendar, aliarse y espiar la carta funcionan siempre: no molestan a nadie.
- **Echar una mano:** mismo minijuego, mismo tiempo mínimo y misma protección que si lo arregla el dueño (el doble si sale perfecto). Se puede aunque el dueño no
  esté. El mérito (−10 de mala fama y la cuenta que se ve en la Calle) vale **una vez cada 288 int**; arreglar se puede siempre. **Quien gastó la broma no puede
  limpiarla**: se mira en sus propios `enviados`, que solo ve él, así que el rechazo no revela nada a los demás. El minijuego no aplica la ventaja de la pintura
  antigrafiti del dueño (desde fuera no se sabe que la tiene) y, si se cierra a medias, se empieza de nuevo.
- **Recomendar:** ×1,004 a los dos durante 24 int, una vez cada 288 int por persona. Varias a la vez **no se acumulan**. Un mismo local recibe como mucho una cada 144 int, y
  no se puede recomendar un local cerrado.
- **Alianza:** la propuesta caduca a las 24 h reales, solo hay una pendiente por persona y hay 48 int entre dos propuestas; tras un «no», 288 int para insistirle a
  la misma persona. Romperla la mantiene en pie 288 int más (con el extra y sin bromas) y quien la rompe espera otros 288 desde que acaba. Al otro no le cuesta nada.
- **Gastarle una broma a un tercero no rompe la alianza:** este documento no lo pedía.
- **Espiar la carta:** solo interfaz, sin acción de servidor, coste ni espera, como decía la tabla.
- **Novedades** (`anotar`): `mano` (con el `id` del sabotaje), `recomendacion`, `alianza` y `alianza_rota`, con `con` = el otro local. Proponer, retirar y rechazar son cosa de dos: no se cuentan.

**Cuánto se nota.** Muy poco, a propósito. Medido con dos locales iguales en una calle con cuatro vecinos automáticos (8 semillas, 3 momentos de la carrera, un día sin comprar nada):
la alianza da de media un 0,07 % más de ventas al día (entre 0,01 % y 0,23 %) y una recomendación no llega a la centésima. Es un gesto, no una ventaja.

**Servidor sin actualizar.** Como la versión del estado no cambia, no sirve para saber si el servidor conoce estas acciones. Si rechaza una con «Acción desconocida.», la web
lo explica y apaga los botones hasta recargar (`info().faltanAcciones` en `js/red/enLinea.js`). No se añade ningún campo a la respuesta de `sync`.

**Interfaz.** Botón «🤝 Buen vecino» junto a «😈 Gastar una broma» (pestaña Calle y barra de visita); cambia a «🧽 Echar una mano» o «🤝 Te propone una alianza» cuando toca. Etiquetas
de alianza, recomendación y ayudas junto al nombre, y punto de aviso en la pestaña Calle con una propuesta pendiente. Lo que hacen los demás se anuncia una vez por
navegador (`la-calle:vecinos-avisado:<calle>`). Sin efectos 3D nuevos: el documento no los pedía y al arreglar ya se ve cómo desaparece el sabotaje.

**Modo desarrollador.** Sabotajes → «Ver «Buen vecino»»: el diálogo con la vecina ficticia, con una broma que limpiar, con una alianza propuesta por ella o ya aliados, y botones
para que acepte o rechace la tuya. «Somos aliados» vale también para el diálogo de sabotear, donde todas las bromas salen apagadas. En la consola con `?red-prueba`:
`laCalle.sabotaje.ayudar(local)`, `.recomendar(local)` y `.alianza(paso, local)`.

**Sin comprobar con ejecución:** los tests están escritos y no se han lanzado, y nadie ha visto todavía la interfaz (los agentes no ejecutan el juego). Sí se comparó la huella del
motor: los 24 escenarios de antes dan el mismo hash.

## 16. Los comercios no entran (C2 del comercio, 0.30.0)

La simulación de la línea de comercio (`docs/comercio.md`) existe desde el estado v14, pero los sabotajes se diseñaron para restaurantes.
Hasta que se decida otra cosa:

- Un comercio **no puede ser víctima** («Los comercios no entran en las bromas de la calle.») **ni autor** («Desde un comercio no se gastan
  bromas.»). Lo comprueba `motivoNoSabotear`, así que vale igual en el navegador y en el servidor.
- Tampoco compra defensas. Las del local anterior se quedan en él, como al traspasar.
- La **mala fama** ganada antes sigue contando: es de la persona, no del local.
- El efecto de `proveedor` en el comercio (retrasar el camión de las 6:00) **no está hecho**. Si algún día entran los comercios, hay
  que decidir a la vez los otros nueve: `apagon`, `moscas` o `inspeccion` miran cosas que una tienda no tiene.

## 17. Ceder el anfitrión (0.32.1)

El anfitrión (2.5) puede pasarle el puesto a otro jugador. Reglas en `js/sim/anfitrion.js`; interfaz en `js/ui/panelAnfitrion.js` y
`js/ui/textosAnfitrion.js`; pruebas en `tests/anfitrion.test.js`; cómo se ve y se arregla en la base de datos, en `docs/supabase.md`.

**Estado** (campos opcionales, sin subir la versión, como las alianzas de la sección 15)

- `estado.barrio.anfitrion`: índice del local del anfitrión. Si falta, o apunta a algo que no es una persona, vale 0.
- `estado.barrio.cesion = { de, a, intervalo }`: la última cesión. Sirve para la espera y para avisar al nuevo.

Los dos los ven todos los jugadores (no hay nada que ocultar) y ninguno entra en las cuentas de la simulación.

**Acción** `cederAnfitrion { objetivo }`

- Solo la ejecuta el anfitrión actual, y solo hacia **otra persona** de la calle: ni un vecino automático ni él mismo. Vale aunque el otro no esté conectado.
- Gratis. Entre dos cesiones de la misma calle, las haga quien las haga, pasan 96 int (`ESPERA_CESION`, 10 min reales).
- **No toca las reglas**: `barrio.sabotaje` se queda igual, también su espera de 288 int, así que ceder no sirve para saltársela.
- No cambia a nadie de sitio: el índice de cada local es también `miembros.indice` y no se mueve nunca.
- Novedad `anfitrion` (con `con` = el nuevo). Al nuevo le sale un aviso, una vez por navegador, hasta una semana después.

**Decisiones**

- **No hace falta que el otro acepte.** Ser anfitrión no cuesta ni obliga a nada, y puede devolver el puesto pasada la espera.
- **Quien cede no puede recuperarlo por su cuenta**: solo el nuevo puede devolverlo. La confirmación lo dice. Si el nuevo deja de jugar, queda el arreglo a mano de
  `docs/supabase.md`.
- **No se puede ceder sin conexión**: la interfaz lo impide para que nadie crea que ya está hecho.
- **Un diálogo aparte**, no una lista en la pestaña: la pestaña Calle se redibuja cada pocos segundos y se perdería lo elegido.

**Versiones cruzadas.** Un servidor anterior rechaza la acción («Acción desconocida.»), la web lo explica y apaga el botón hasta recargar.
`info().accionesDesconocidas` (`js/red/enLinea.js`) dice cuáles no conoce: así, que falte esta no apaga «Buen vecino». Una web sin actualizar sigue
tomando por anfitrión al local 0: al antiguo le enseña un interruptor que el servidor le rechaza, y al nuevo no se lo enseña hasta que recargue. **Si se volviera
a una función anterior a la 0.32.1**, el anfitrión sería otra vez el local 0 mientras tanto; el campo no se pierde.

**Modo desarrollador.** Sabotajes → «Ver «Ceder el anfitrión»», con la vecina ficticia. En la consola, con `?red-prueba`: `laCalle.sabotaje.ceder(local)`.

**Sin comprobar con ejecución:** los tests no se han lanzado con el resto de la batería, nadie ha visto todavía la interfaz y el SQL de `docs/supabase.md` no se ha ejecutado. La huella del
motor sí: los 34 escenarios de antes dan el mismo hash que `main` (0.32.0), y hay dos nuevos, `anfitrion-motor` y `anfitrion-servidor`.

## 18. Quitar gente de la calle (0.39.2)

El anfitrión puede quitar a una persona de su calle y los demás pueden irse. Lo que le pasa a la calle está en `js/sim/expulsion.js`; quién puede,
en `expulsar` (`servidor/sync.js`); la interfaz, en `js/ui/panelExpulsion.js`, `js/ui/textosExpulsion.js` y `js/ui/paneles.js`; las pruebas, en
`tests/expulsion.test.js`. Cómo se usa y qué hacer en una emergencia: `docs/supabase.md`.

**Servidor**

- **Operación aparte**, `{ op: 'expulsar', calle, objetivo, nombre? }`, y no una acción de `sincronizar`: cambia los miembros, no solo la partida. Con uno
  mismo de objetivo es «Salir de la calle».
- **Quién:** el anfitrión, a cualquier otra persona, esté conectada o no. Lo decide `esAnfitrion(estado, indice)`, el **único sitio que hay que
  cambiar** cuando el puesto se pueda ceder (hoy, el índice 0). El anfitrión no puede salir sin cederlo.
- **Las dos cosas o ninguna:** `quitarMiembro` (en los dos almacenes) guarda el estado y borra al miembro a la vez, con el control de versión de siempre.
- **`sincronizar` lee el estado antes de comprobar que sigues siendo miembro**, y lo repite en cada reintento. Al revés, una sincronización a medias de
  quien acaban de quitar volvería a abrir su local, sin miembro, en un sitio que ya es de otro.
- **Repetir es seguro:** si el sitio ya se dejó, responde bien (`yaEstaba`) sin tocar nada. `nombre` es el del local que veía el anfitrión: si ya se
  llama de otra manera se rechaza, para no quitar a quien acaba de llegar. También arregla un local sin miembro.

**El vecino que queda**

- Nuevo de verdad (`crearBots`), con la semilla de la partida, el sitio y el intervalo: un nombre que no lleve nadie en la calle, tampoco quien se va, y otra
  estrategia que las demás si puede ser. **Siempre un restaurante**, aunque el local fuera un comercio: lo son todos los vecinos de una calle.
- Al no haber invertido nada, con la calle llena es el primero que `huecoLibre` da a quien se une (con menos de 8 locales, la calle crece: 0.39.3).

**Lo que tenía a medias con los demás**

- **Alianzas y propuestas:** se acaban en el acto, sin preaviso ni esperas para el otro. Las esperas que alguien ya tuviera por algo suyo siguen.
- **Bromas:** la que tuviera su local desaparece con él; las que hubiera puesto en otros se cierran como `'retirado'`. *Coste:* si se retira una broma
  justo cuando alguien se va, se puede deducir de quién era. Se acepta porque ya no está.
- **Recomendaciones:** lo que atrae de más sigue hasta que acabe.
- **Nadie guarda nada que apunte a su índice**, que será de otra persona: `de`, `ayuda`, `a` y `por` pasan a `null` («un vecino»), y las revanchas y los «no»
  contra él se borran.
- **Novedades:** entrada nueva `{ tipo: 'salida', nombre }`: «X ha dejado la calle», igual si lo quitan que si se va. Las que ya había de él se quedan con su
  nombre (`nombre`, `nombreCon`): si no, parecerían del vecino nuevo. Todo es opcional: el estado sigue en la v14.

**Navegador**

- A quien ya no es miembro el servidor le responde 403 «No juegas en esta calle.». Con ese texto exacto (no con cualquier 403), `enLinea.js` olvida su cola y
  su copia, no vuelve a llamar y la página se recarga en solitario con un aviso. Si salió desde otro dispositivo le llega lo mismo, y el aviso lo dice.
- Servidor sin actualizar: como en la sección 15, no se añade nada a la respuesta de `sync`. Al primer «Operación desconocida.» se explica y se apagan los
  botones hasta recargar.
- **No es un veto:** con el código se puede volver. Si hace falta, el siguiente paso sería poder cambiar el código de la calle.

**Sin comprobar con ejecución:** la suite de pruebas no se ha lanzado, el SQL de `quitarMiembro` no se ha probado contra Postgres y nadie ha visto todavía la interfaz. Sí se
comparó la huella del motor: los escenarios de antes dan el mismo hash.

## Nodos del árbol de prestigio que tocan los sabotajes (0.40.0)

Tres nodos de la rama Resistencia ([arbol-prestigio.md](arbol-prestigio.md)), que solo se notan en calles con sabotajes: «Persiana lavable» (los que recibes duran un 15 o un 30 % menos, nunca por debajo de
6 intervalos; se aplica al recibirlos), «Ojo avizor» (las defensas cuestan un 20 o un 40 % menos) y «Buen vecino» (8 puntos menos de mala fama si te graba una cámara). El límite de daño no cambia: solo acortan.
