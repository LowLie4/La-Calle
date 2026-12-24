# Árbol de habilidades del prestigio · Diseño

Las estrellas de prestigio 🌟 dejan de gastarse en una lista de 8 mejoras y pasan a un **árbol horizontal de 5 ramas y 30 nodos**. El diseño
partía de `main` 0.26.0 (estado v12, motor por negocio); se ha programado sobre 0.39.4 (estado v14, con comercio, sabotajes y minijuegos).

**Estado.** Hecho y completo: T1, el motor (0.40.0); T2, la vista (0.41.0), y T3, el pulido y el 3D (0.42.0). Lo que se ha decidido al programarlo y lo que ha cambiado respecto al diseño está en la [sección 13](#13-decisiones-tomadas).

**Decidido por el usuario**

| Decisión | Qué significa aquí |
|---|---|
| Árbol horizontal | ramas en filas, se avanza de izquierda a derecha |
| Velocidad de camareros, velocidad de cocina e ingresos | nodos `manos_rapidas`, `ruta_combinada`, `fuegos_vivos`, `buen_ojo` y `casa_grande` |
| La decoración también | rama Aspecto; los exclusivos de hoy siguen igual y gratis |
| **Seguimos con estrellas** | una sola moneda, sin puntos nuevos |
| Los camareros encadenan tareas sin volver a la barra | nodo `ruta_combinada`: capacidad de verdad, no solo dibujo (sección 4) |

Reglas que siguen valiendo: ids y claves no se renombran, solo 3D, y en `js/sim` nada de `Math.random`, `exp`, `pow`, `log`, trigonometría ni `**`.

**Tiempo.** 1 día de juego = 288 intervalos = 30 min reales. Una **vuelta** va de abrir el bar a cumplir las misiones del lujo y abrir un negocio nuevo.

---

## 1. Resumen

- 30 nodos, 79 niveles, **126 estrellas**: las 8 mejoras de hoy (54, sin tocar) y 22 nodos nuevos (72).
- **Llenarlo cuesta 11 o 12 reaperturas** esperando 4 días en el lujo antes de reabrir y 14 sin esperar nada. Esperando 16 días saldrían unas 9 (calculado con
  las 14 estrellas por vuelta que documenta `datos/prestigio.js`).
- **Con todo el árbol, una vuelta dura el 46 % de la primera** (45–48 % según la semilla). Con el árbol viejo entero, el 59 %. Medido (sección 5).
- `ruta_combinada` sube la capacidad de cada camarero hasta un 27 % en un local normal, por encima del tope de plantilla. Donde la sala frena, son
  entre un 12 % y un 15 % más de ventas.
- **No sube la versión del estado**: solo hay ids nuevos en `prestigio.mejoras` y un campo opcional. Hay que desplegar la función `sync`, sin SQL.
- Quien no compre nodos nuevos juega exactamente igual que hoy, bit a bit.

---

## 2. Concepto

**Por qué.** El prestigio es lo que hace volver cuando ya se ha visto el lujo. Hoy se elige poco: 8 mejoras sueltas, y con 9 estrellas por vuelta se
acaban en 6 vueltas. Un árbol da tres cosas que la lista no da: un plan («me falta un nivel para llegar a…»), una forma propia de jugar (servicio, caja, clientela…)
y una vuelta siguiente distinta de la anterior.

**Principios**
1. **Nada es obligatorio.** No hay nodos excluyentes ni caminos cerrados: con tiempo se llena todo. Lo que se elige es el orden.
2. **Cada nodo hace algo medible** o es abiertamente decorativo. Se han descartado los que en las pruebas no cambiaban nada (3.4).
3. **Lo de hoy no se toca**: mismos ids, costes, valores y niveles, y ninguna mejora antigua pasa a tener requisitos.
4. **El árbol acelera, no regala.** Las misiones siguen siendo las mismas.

**Se reutiliza:** la fórmula de estrellas, `local.prestigio`, la acción `mejorarPrestigio`, `valorPrestigio`, el factor de dificultad por vuelta
(+4 %, tope 12 %), los 5 objetos exclusivos (por estrellas **ganadas**) y las 2 opciones de aspecto (por vueltas).

---

## 3. El árbol

### 3.1 Vista general

`×N` son los niveles, 🌟 el coste total, `◆` una mejora que ya existe y `★` el final de la rama. La flecha indica el requisito.

```
              COLUMNA 1               COLUMNA 2                 COLUMNA 3               COLUMNA 4
🛎️ SERVICIO   Manos rápidas ×3 🌟4 ─┬─▶ Ruta combinada ×3 🌟5   (en pantalla, una fila más abajo: 13)
   🌟23                             └───────────────────────────▶ Sala ágil ×3 🌟5 ─────▶ ★ Equipo de oro 🌟3 (12 en la rama)
              Fuegos vivos ×3 🌟4
              Manitas ×2 🌟2

💰 NEGOCIO    ◆Propinas ×5 🌟9 ───────▶ Buen ojo ×3 🌟6 ────────────────────────────────▶ ★ Casa grande 🌟4 (20 en la rama)
   🌟49       ◆Proveedores ×4 🌟10 ───▶ Buen género ×3 🌟4
              ◆Ahorros ×4 🌟7 ────────▶ Equipo fiel ×3 🌟4
              ◆Recetario ×3 🌟5

👥 CLIENTELA  ◆Buena fama ×3 🌟6 ─────▶ Buen trato ×3 🌟5 ──────────────────────────────▶ ★ Leyenda del barrio 🌟3 (14 en la rama)
   🌟27       ◆Nombre conocido ×3 🌟6 ▶ Boca a boca ×2 🌟3
              ◆Clientela fiel ×3 🌟4

🎨 ASPECTO    Decorador ×3 🌟3 ───────▶ Buen gusto ×3 🌟3 ──────────────────────────────▶ ★ Placa de oro 🌟2 (7 en la rama)
   🌟13       Colección ×3 🌟3 ───────▶ Pieza única ×2 🌟2
              (hitos gratis: estatua 3 · trofeos 6 · lámpara 10 · fuente 15 · piano 25 · marco dorado 1.ª vuelta · toldo oro 2.ª)

🛡️ RESISTENCIA ◆Encargado ×4 🌟7 ─────▶ Turno largo ×2 🌟2
   🌟14       Persiana ×2 🌟2 (sab.) ┬▶ Vigilancia ×2 🌟2 (sab.)
                                     └▶ Buen vecino ×1 🌟1 (sab.)
```

### 3.2 Requisitos

- **De nodo:** `exige: [id, nivel]`, como mucho uno por nodo. Se lee de un vistazo y se dibuja con una sola línea.
- **De rama:** solo los cuatro finales piden además `enRama: N` estrellas gastadas en su rama. Las mejoras antiguas cuentan.
- Las 8 antiguas **no tienen requisitos**. Así nadie pierde nada y una compra encolada con la web vieja nunca se rechaza.
- El requisito se mira **al comprar**. Un nodo ya comprado funciona siempre, aunque un cambio futuro le ponga otro requisito.

### 3.3 Catálogo

Costes y efectos van por nivel, con el efecto **acumulado** de ese nivel. «Canal» es lo que lee el motor (sección 5.1).

**🛎️ Servicio · 23 🌟**

| id | Nombre | Coste | Efecto | Exige | Canal | En el comercio |
|---|---|---|---|---|---|---|
| `manos_rapidas` 🏃 | Manos rápidas | 1·1·2 | camareros +4 / +8 / +12 % de capacidad | — | `servicio` | cajeros: `velocidadCaja` |
| `ruta_combinada` 🔁 | Ruta combinada | 1·2·2 | se ahorra el 15 / 30 / 50 % de los paseos al pase | `manos_rapidas` 1 | `ruta` | reponedores: varias secciones por viaje |
| `fuegos_vivos` 🔥 | Fuegos vivos | 1·1·2 | cocina +5 / +10 / +15 % de velocidad | — | `produccion` | reponedores: `ritmoReposicion` |
| `sala_agil` 🪑 | Sala ágil | 1·2·2 | las mesas rotan +3 / +6 / +10 % | `manos_rapidas` 2 | `aforo` | `limite.pasillos` |
| `manitas` 🧤 | Manitas | 1·1 | minijuegos +25 / +50 % de premio | — | `minijuegos` | igual |
| `equipo_de_oro` 🏅 | Equipo de oro ★ | 3 | camareros, cocina y mesas +5 % | `sala_agil` 2 y 12 en la rama | los tres | cajas, reposición y pasillos |

**💰 Negocio · 49 🌟**

| id | Nombre | Coste | Efecto | Exige | Canal | En el comercio |
|---|---|---|---|---|---|---|
| `propinas` ◆ | Propinas | 1·1·2·2·3 | +4 / 8 / 12 / 16 / 20 % de lo que cobras | — | el de hoy | «Clientes generosos» |
| `proveedores` ◆ | Proveedores de confianza | 1·2·3·4 | costes −4 / 8 / 12 / 16 % | — | el de hoy | igual |
| `ahorros` ◆ | Ahorros | 1·1·2·3 | +50 / 150 / 400 / 1 000 monedas al abrir | — | el de hoy | igual |
| `recetario` ◆ | Recetario de la familia | 1·2·2 | recetas −20 / 35 / 50 % y el guiso | — | el de hoy | «Agenda de contactos» |
| `buen_ojo` 🧾 | Buen ojo para la caja | 1·2·3 | +2 / 4 / 6 % de ingresos | `propinas` 2 | `ingresos` | igual |
| `buen_genero` 🧺 | Buen género | 1·1·2 | ingredientes −3 / 6 / 10 % | `proveedores` 1 | `genero` | coste de la mercancía |
| `equipo_fiel` 🤲 | Equipo fiel | 1·1·2 | sueldos −6 / 12 / 20 % | `ahorros` 2 | `sueldos` | igual |
| `casa_grande` 🏛️ | Casa grande ★ | 4 | +4 % de ingresos | `buen_ojo` 2 y 20 en la rama | `ingresos` | igual |

**👥 Clientela · 27 🌟**

| id | Nombre | Coste | Efecto | Exige | Canal | En el comercio |
|---|---|---|---|---|---|---|
| `fama_inicial` ◆ | Buena fama | 1·2·3 | abres con +0,1 / 0,2 / 0,3 de fama | — | el de hoy | igual |
| `nombre_conocido` ◆ | Nombre conocido | 1·2·3 | fachada +4 / 8 / 12 % | — | el de hoy | igual |
| `diarias` ◆ | Clientela fiel | 1·1·2 | diarias +20 / 40 / 60 % | — | el de hoy | igual |
| `buen_trato` 😊 | Buen trato | 1·2·2 | valoración +0,03 / 0,06 / 0,10 | `fama_inicial` 1 | `trato` | igual |
| `boca_a_boca` 🗣️ | Boca a boca | 1·2 | fachada +2 / 4 % | `nombre_conocido` 2 | `atractivo` | igual |
| `leyenda` 👑 | Leyenda del barrio ★ | 3 | fachada +3 % y valoración +0,03 | `buen_trato` 2 y 14 en la rama | los dos | igual |

**🎨 Aspecto · 13 🌟**

| id | Nombre | Coste | Efecto | Exige | Canal |
|---|---|---|---|---|---|
| `decorador` 🛋️ | Decorador | 1·1·1 | decoración y aspecto −10 / 20 / 30 % | — | `decoracion` |
| `buen_gusto` 🖼️ | Buen gusto | 1·1·1 | el ambiente de los objetos +5 / 10 / 15 % | `decorador` 1 | `ambiente` |
| `coleccion` 🗝️ | Colección | 1·1·1 | abre 2 opciones de aspecto por nivel | — | solo cosmético |
| `pieza_unica` 💎 | Pieza única | 1·1 | los 5 exclusivos −20 / −40 % | `coleccion` 1 | `exclusivos` |
| `placa_oro` 🏆 | Placa de oro ★ | 2 | placa dorada con tus vueltas en la fachada | `buen_gusto` 2 y 7 en la rama | solo cosmético |

- `coleccion`: nivel 1 «De gala» (uniformes `gala` de sala y cocina); nivel 2 «Palacio» (suelo `marmol`, paredes `terciopelo`); nivel 3 «Bulevar»
  (toldo `raso`, rótulo `cristal`). Van en `datos/apariencia.js` con `requiereNodo: ['coleccion', n]` y se pagan en monedas como las demás. Los suelos reutilizan materiales.
- `decorador` rebaja lo que da ambiente y no plazas (salvo exclusivos), las opciones de aspecto y el logo.
- **`pieza_unica` se queda en el 40 % a propósito.** `valorVenta` da la mitad del precio **actual**. En la segunda vuelta (dificultad 4 %), con proveedores y un 50 % de
  rebaja se compraría al 44 % del precio base y, tras reiniciar el árbol, se vendería al 52 %: dinero gratis. Con el 40 % se compra al 52,8 %. El margen es de 0,8 puntos: lo vigila un test.

**🛡️ Resistencia · 14 🌟**

| id | Nombre | Coste | Efecto | Exige | Canal |
|---|---|---|---|---|---|
| `sin_conexion` ◆ | Encargado de confianza | 1·1·2·3 | sin ti ganas el 22 / 24 / 27 / 30 % | — | el de hoy |
| `turno_largo` 🕰️ | Turno largo | 1·1 | abierto sin ti +2 / +4 h (tope 24) | `sin_conexion` 1 | `horas` |
| `persiana` 🧽 | Persiana lavable | 1·1 | los sabotajes que recibes duran −15 / −30 % | — | `sabotaje` |
| `vigilancia` 📹 | Ojo avizor | 1·1 | las defensas cuestan −20 / −40 % | `persiana` 1 | `defensas` |
| `buen_vecino` 😇 | Buen vecino | 1 | si te graba una cámara, +12 de mala fama en vez de +20 | `persiana` 1 | `mala_fama` |

Los tres últimos necesitan la fase S1 de los sabotajes. Mientras no exista, **no se incluyen en el catálogo** (el árbol cuesta entonces 121). Nunca son requisito de otro nodo:
quien juega solo no los necesita, y su ficha dice «Solo sirve en calles con sabotajes».

### 3.4 Descartado, y por qué

| Idea | Motivo |
|---|---|
| Fregado más rápido | en ningún local medido frena: 20,8 en los tres locales grandes, donde lo que frena está entre 5,8 y 10,6. +10 % no cambió nada |
| Clientes más pacientes | −30 % de abandono: 110,3 % frente a 109,9 % sin nada. Cuando hay cola, sobra gente |
| Fama que baja más despacio | −30 % en las bajadas: 109,6 % frente a 109,9 %. Ruido |
| Más hora de gracia sin conexión | rompe «desconectado ≈ 20 %» y `atento()` de los sabotajes, que resta esa constante |
| Más estrellas por vuelta | se compraría siempre lo primero y se multiplicaría a sí mismo: elección falsa |
| Llevarse muebles al reabrir | un piano regalado en un bar se vendería por 4 500 monedas |
| Más cobros de minijuegos al día | premia repetir, no jugar mejor; `manitas` sube el premio y el cupo sigue en 4 |
| Nodos excluyentes | castiga probar, y obliga a reiniciar a menudo |

### 3.5 Las primeras vueltas

Con 9–11 estrellas la primera vez, todo esto cabe y no a la vez:

| Camino | Compra con 9 🌟 | Se nota en |
|---|---|---|
| Caja | propinas 3, ahorros 2, proveedores 1, buen género 1, 1 libre | más dinero desde el principio |
| Servicio | manos rápidas 3, ruta combinada 3 | la sala deja de frenar |
| Clientela | buena fama 1, buen trato 3, nombre conocido 2 | misiones de fama y reseñas |
| Mezcla | propinas 2, ruta combinada 2 (y manos 1), decorador 1, encargado 2 | un poco de todo |

---

## 4. Los camareros que «no dan abasto»

### 4.1 Qué pasa hoy

La capacidad de la sala, en clientes por intervalo (`estadisticasBase`, `js/sim/local.js`):

```
sala = (1 + camarero) × 1,2 × 1 / (1 + 0,05 × max(0, d − 2))        d = distancia media del pase a las mesas
```

- Solo crece con `camarero`, que **cada categoría limita**: 2 / 3 / 5 / 7 / 10. Con ese tope, ningún otro dinero la sube.
- Las otras partes sí siguen creciendo: la cocina con batería, jefe y nivel de los fuegos; las mesas, con más mesas y obras.
- Las mesas nuevas quedan más lejos del pase, así que `d` sube y la sala **baja** al crecer el local.

Local montado del todo con la herramienta de desarrollo y 6 mesas más, camareros al máximo (`limitesCapacidad`, preparación media de 11 min; en negrita lo que frena):

| | Mesas | Cocina | **Camareros** | Platos | Distancia |
|---|---:|---:|---:|---:|---:|
| Bar | 4,9 | **2,7** | 3,0 | 9,8 | 6,2 |
| Casa de comidas | 6,9 | 5,2 | **3,9** | 12,6 | 6,5 |
| Marisquería | 8,3 | 9,1 | **5,8** | 20,8 | 6,9 |
| Cocina de autor | 8,6 | 13,8 | **8,1** | 20,8 | 5,7 |
| Lujo | 11,7 | 24,8 | **10,6** | 20,8 | 7,0 |

**El usuario tiene razón: en cuatro de las cinco categorías frenan los camareros y ya no se pueden mejorar.** Además, el consejo engaña: `detalleConsejo`
(`js/ui/paneles.js`) dice «contrata otro camarero, que la sala no da abasto» sin mirar si ya están al máximo. Se corrige en T2 (4.4).

### 4.2 La mejora: `ruta_combinada`

Un camarero que lleva un plato, toma nota en la mesa de al lado y luego vuelve se ahorra paseos. La fórmula de hoy ya separa el tiempo de trabajo (1) del
paseo extra (0,05 por casilla). El nodo quita una fracción `r` de **todo** el paseo, contando que un 0,3 del tiempo base también es andar:

```js
// js/sim/local.js. r = bonoPrestigio(local, 'ruta') / 100: 0, 0,15, 0,30 o 0,50
export const PASEO_BASE = 0.3;
export function factorRuta(d, r) {
  if (!(r > 0)) return factorDistancia(d);            // sin el nodo, la cuenta de siempre
  const paseo = 0.05 * Math.max(0, d - 2);
  return 1 / (1 + paseo - r * (PASEO_BASE + paseo));
}
```

| Distancia | Nivel 1 (15 %) | Nivel 2 (30 %) | Nivel 3 (50 %) |
|---:|---:|---:|---:|
| 2 | +4,7 % | +9,9 % | +17,6 % |
| 4 | +5,8 % | +12,2 % | +22,2 % |
| 6,4 (lo normal) | +6,8 % | +14,7 % | +27,1 % |
| 8 | +7,4 % | +16,1 % | +30,0 % |

- **Está acotada**: el máximo es `1 / (1 − r)`, y solo con mesas infinitamente lejos. El 50 % es el tope lógico: de una ida y vuelta nunca se ahorra más que un trayecto.
- **Rinde más en locales grandes**, que son los que chocan con el techo. Acercar las mesas al pase sigue valiendo.
- No depende de cuántas mesas esperan: si la sala no frena, su capacidad de más no cambia nada, así que añadir esa condición sería complicar para lo mismo.
- Con `manos_rapidas` y `equipo_de_oro`, la sala llega a ×1,49: de 10,6 a 15,9 en el lujo.

### 4.3 Medición en locales donde la sala frena

Ventas por día frente al mismo local sin nodos (media de los días 4–9, 4 semillas, sin comprar nada):

| | Ruta 1 | Ruta 2 | **Ruta 3** | Manos 3 | Manos 3 + ruta 3 | Rama Servicio |
|---|---:|---:|---:|---:|---:|---:|
| Bar | +3,6 % | +7,5 % | **+13,3 %** | +6,0 % | +20,2 % | +32,4 % |
| Casa de comidas | +3,3 % | +6,8 % | **+12,0 %** | +5,7 % | +17,8 % | +31,1 % |
| Marisquería | +4,2 % | +8,9 % | **+15,1 %** | +7,4 % | +20,4 % | +33,3 % |
| Cocina de autor | +3,6 % | +3,6 % | **+3,6 %** | +3,6 % | +3,6 % | +17,8 % |
| Lujo | +5,7 % | +8,4 % | **+8,4 %** | +8,4 % | +8,4 % | +22,1 % |

En autor y lujo la ganancia se para porque pasan a frenar las **mesas**: ahí entra `sala_agil`, y por eso está detrás en la misma rama. El techo no
desaparece, cambia de sitio, y siempre queda algo que mejorar.

El jugador automático de las vueltas (sección 5) apenas nota el nodo (109 % frente a 110 %), porque compra pocas mesas (30–39 plazas en el lujo) y le frenan ellas.
Por eso se ha medido aparte.

### 4.4 Cómo se ve y cómo se explica

**En 3D (T3, hecho)**, en `js/ui/servicio.js`, que es solo decorado y no toca la simulación. Antes cada tarea era pase → mesa → pase. El cambio:

- `crearCaminos` gana `entreMesas(desde, mesa, asiento)`: el `hastaObjeto` que ya existe, desde la casilla del camarero y **solo dentro de la misma zona**.
- Al acabar una tarea que no sea limpiar, si le quedan encadenes, busca la mesa más cercana que esté `llamando` (a 8 casillas como mucho) y va directo. Si no hay,
  una `sucia`, que cierra la cadena porque ya lleva la bandeja. Después vuelve por `paseAMesa` de la última mesa, al revés.
- Las notas se acumulan en `c.notas` y entran en cocina al llegar al pase. Hasta entonces, cada mesa sigue reservada para ese camarero.
- Encadenes por viaje: **1 para todos** desde el principio y 2 / 3 / 4 con los niveles 1 / 2 / 3. Lo que pide el usuario se ve así ya en la primera vuelta. La cifra de
  capacidad solo cambia con el nodo.
- `tests/servicio.test.js` se queda como estaba; los viajes encadenados se comprueban en `tests/servicioCadenas.test.js`.

**Textos.** En la ficha: «Llevan un plato, toman nota en la mesa de al lado y vuelven una sola vez. Cada camarero atiende a más gente, sobre todo si las mesas
están lejos». En Local: «Camareros 13,6 · 🔁 +27 % por la ruta combinada». El consejo con la plantilla al máximo pasa a ser «ya tienes todos los camareros de esta categoría:
acerca mesas al pase (están a 7,0 casillas) o mejora la Ruta combinada en el árbol». Las otras tres partes se tratan igual.

---

## 5. Motor y equilibrio

### 5.1 Enganche: canales

Cada nodo nuevo declara `canales`. El motor nunca pregunta por un id: pregunta cuánto suma un canal. Así, una línea interpreta el canal a su manera y añadir un nodo es añadir una fila.

```js
// js/sim/datos/prestigio.js
export function bonoPrestigio(local, canal) {            // tantos por cien (trato: centésimas de estrella; horas: horas)
  if (!local?.prestigio) return 0;                       // los bots salen aquí
  let s = 0;
  for (const id of NODOS_POR_CANAL[canal] ?? []) s += valorPrestigio(local, id);
  return s;
}
```

Dentro de un canal los nodos **suman**, no multiplican: el máximo se ve de un vistazo. `ingresos` y `atractivo` se suman a `propinas` y `nombre_conocido`.

| Canal | Máximo | Quién lo lee | Qué cambia |
|---|---:|---|---|
| `servicio` | 17 % | `estadisticasBase` | `sala × (1 + b/100)` |
| `ruta` | 50 % | `estadisticasBase` | `factorRuta` en lugar de `factorDistancia` |
| `produccion` | 20 % | `estadisticasBase` | `velocidad × (1 + b/100)` |
| `aforo` | 15 % | `estadisticasBase` | `rotacion × (1 + b/100)` |
| `ingresos` | 30 % con propinas | `factorPropinasPrestigio` | `1 + (propinas + b)/100` |
| `genero` | 10 % | `intervalo.js`, paso 3 | `coste × (1 − b/100)` |
| `sueldos` | 20 % | `sueldoMejora` | `escalar(sueldo, 100 − b)`, después de los proveedores |
| `atractivo` | 19 % con nombre conocido | `visibilidad` | `base × (1 + (nombre + b)/100)` |
| `trato` | 0,13 | `intervalo.js`, paso 3 | `extra + b/100`, el hueco que ya usa la inspección |
| `ambiente` | 15 % | `estadisticasRestaurante` | `ambienteObjetos × (1 + b/100)`; el 20 de base no |
| `decoracion`, `exclusivos` | 30 %, 40 % | `costeObjeto`, `costeAspecto`, `costeLogo` | `escalar(coste, 100 − b)`, solo si se pasa el local |
| `minijuegos` | 50 % | `recompensaMinijuego` | `escalar(premio, 100 + b)` |
| `horas` | 4 | `limiteHoras` | `min(24, 4 + 2 × turno_noche + b)` |
| `sabotaje`, `defensas`, `mala_fama` | 30 %, 40 %, 8 puntos | módulos de S1 | duración al recibir, precio, puntos |

- **Siempre con `if (b > 0)`**: sin nodos no se multiplica por 1 ni se suma 0, y el orden de las operaciones se queda como está.
- `servicio`, `ruta`, `produccion`, `aforo` y `ambiente` van en las cuentas de **cada negocio**; el resto es código común y vale para cualquier línea sin tocar nada.
- `inversionBase` y el techo de los bots cuentan a precios sin local: las rebajas no los mueven.
- Los máximos de la tabla se comprueban con un test sobre los datos, no con un tope escondido que haría mentir a la ficha.

### 5.2 Objetivo

> Con el árbol **entero** y la dificultad al máximo (12 %), una vuelta del jugador razonable dura **entre el 40 y el 50 %** de la primera, y ninguna semilla baja del 38 %.

Por debajo del 40 % las categorías pasan sin verse: el bar ya dura menos de un día. Por encima del 50 %, llenar 72 estrellas más no se notaría frente al árbol viejo (59 %).

### 5.3 Cómo se ha medido

- Copia del código en un directorio temporal con los canales de 5.1 programados. Nada de eso está en el repositorio.
- Jugador `razonable` de `herramientas/politicas.mjs`, 5 vecinos, entra cada hora de juego, semillas 1–8. Se mide desde que abre el bar hasta que cumple las misiones del lujo.
- Comprobación: la primera vuelta da 48,4 / 48,6 / 50,5 días en las semillas 1–3, lo mismo que documenta `datos/prestigio.js`. Media de las 8: 49,1.
- «% de la 1.ª» compara cada semilla consigo misma. Entre semillas hay ±5 puntos: **diferencias de menos de 2 puntos son ruido**.

### 5.4 Árbol entero

| Caso (dificultad 12 %) | Días | % de la 1.ª | Rango |
|---|---:|---:|---:|
| Sin gastar nada | 58,5 | 119 % | 114–123 |
| Árbol viejo entero (54 🌟) | 29,0 | 59 % | 56–62 |
| **Árbol nuevo entero** | **22,7** | **46 %** | **45–48** |
| Entero, cobrando 4 minijuegos perfectos al día | 22,5 | 46 % | 44–47 |
| Solo los nodos nuevos | 40,4 | 82 % | 80–85 |
| Entero, jugador que llena la sala (mesas y obras pesan ×3) | 17,1 | 41 % | 40–42 |
| El mismo jugador, árbol viejo entero | 24,6 | 59 % | 56–65 |

Con la dificultad de la segunda vuelta (4 %), el entero da el 43 % (40–45). Es un caso que no se da jugando.

**Cumple el objetivo en los dos estilos de juego, sin margen por abajo**: si algún día se añade un nodo de economía, hay que quitar de otro lado.
Nota: el «80–88 % de la segunda vuelta» del README es **gastando** las 9 primeras estrellas. Sin gastar ninguna, la segunda vuelta sale en el 110 %.

### 5.5 Por ramas

| Rama entera (dificultad 12 %) | 🌟 | % de la 1.ª | Puntos por 🌟 |
|---|---:|---:|---:|
| Ninguna | 0 | 119 % | — |
| Negocio | 49 | 57 % | 1,3 |
| Clientela | 27 | 98 % | 0,8 |
| Servicio | 23 | 105 % (+18–33 % de ventas en locales bien montados) | 0,6 |
| Aspecto | 13 | 126 % | ver abajo |

- **Negocio es la rama más fuerte**, y lo es por `propinas`, `proveedores` y `ahorros`, que ya existen y no se rebajan. Los nodos nuevos de esa rama son a propósito los más flojos por estrella.
- **Servicio está infravalorada por la herramienta**, que no llena la sala. En los locales bien montados de 4.3 da +18–33 % de ventas; las 8 mejoras antiguas al máximo, +22 %.
- **Aspecto sale por encima de «ninguna» por un defecto del jugador automático**: con la decoración rebajada compra de más y tarda más. No es un coste del nodo para una persona, pero tampoco se puede dar por medido su beneficio.

### 5.6 Nodo a nodo

Cada nodo solo, al máximo, en la segunda vuelta. **Sin nada: 109,9 %.**

| Nodo | % de la 1.ª | | Nodo | % de la 1.ª |
|---|---:|---|---|---:|
| `propinas` ◆ | 85,3 | | `leyenda` | 104,5 |
| `proveedores` ◆ | 90,5 | | `buen_trato` | 104,6 |
| `ahorros` ◆ | 92,2 | | `equipo_de_oro` | 104,7 |
| `buen_ojo` | 100,4 | | `buen_genero` | 104,8 |
| `nombre_conocido` ◆ | 101,0 | | `equipo_fiel` | 104,8 |
| `sala_agil` | 101,5 | | `boca_a_boca` | 106,1 |
| `casa_grande` | 103,1 | | `buen_gusto` | 107,6 |
| `diarias` ◆ | 105,3 | | `ruta_combinada` | 108,9 (ver 4.3) |
| `recetario` ◆ | 105,4 | | `manos_rapidas` | 109,1 (ver 4.3) |
| `fama_inicial` ◆ | 106,4 | | `fuegos_vivos` | 109,6; +3–7 % de ventas de bar a marisquería, 0–1 % después |
| `manitas` | 104,9 (105,8 con minijuegos y sin el nodo) | | `decorador` | 115,0 (el defecto de 5.5) |

`leyenda`, `buen_trato`, `sala_agil` y `equipo_de_oro` suben además la media de estrellas por vuelta en 0,3–0,5.

**Sin medir:** `persiana`, `vigilancia` y `buen_vecino` (no existen los sabotajes), `coleccion`, `placa_oro` (cosméticos), `pieza_unica` (el jugador automático usa los
exclusivos, pero no se ha simulado su rebaja) y todo lo del comercio.

### 5.7 Vueltas encadenadas

Partida real: se gasta lo ganado en cada vuelta, con requisitos. Semillas 1–3, % de la primera vuelta. N son los días de espera en el lujo.

| Orden de compra | N | v2 | v3 | v4 | v5 | v6 | v7 | v8 | v9 | v10 | v11 | v12 | v13 | v14 |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| Negocio primero | 0 | 86 | 90 | 88 | 78 | 68 | 63 | 61 | 59 | 55 | 50 | 47 | 47 | 46 |
| Negocio primero | 4 | 89 | 89 | 84 | 72 | 68 | 64 | 58 | 53 | 48 | 46 | 49 | | |
| Servicio primero | 0 | 107 | 118 | 112 | 103 | 92 | 82 | 71 | 61 | 56 | 48 | 46 | 46 | 47 |
| Repartido, lo más barato antes | 4 | 97 | 104 | 97 | 97 | 90 | 85 | 75 | 71 | 63 | 59 | 53 | | |

- **Estrellas por vuelta**: 9 con N = 0 y 11–12 con N = 4, también con el árbol lleno. El árbol acelera las vueltas, no las hace más valiosas: no hay bola de nieve.
- **Gasto**: con N = 4 se llevan 118–125 estrellas en la vuelta 12, tras 11 reaperturas. Con N = 0 se llevan 114–122 en la vuelta 14.
- Las 12 vueltas con N = 4 suman 447–531 días de juego, entre 220 y 265 horas reales.
- **Aviso:** quien solo compre Servicio sin que la sala le frene verá una vuelta 3 más lenta que la primera. La vista debe decir qué le frena (7.2).

### 5.8 Sin conexión y vecinos

Lo que se lleva un local de lujo, sin encargado de noche contratado, frente a lo que ganaría con el dueño jugando (4 semillas, incluye la hora de gracia):

| | 3 h fuera | 8 h | 12 h |
|---|---:|---:|---:|
| Sin nodos | 46,6 % | 20,1 % (abierto 4 h) | 13,6 % |
| `sin_conexion` 4 | 53,2 % | 23,9 % | 16,2 % |
| `turno_largo` 2 | 46,6 % | 30,1 % (abierto 8 h) | 20,3 % |
| Los dos | 53,2 % | 38,8 % | 26,2 % |

La regla se mantiene: pasada la hora de gracia, el factor es el 20 %, o el 30 % con el encargado. Ningún nodo nuevo lo toca. `turno_largo` equivale a 2 niveles del encargado
de noche, que se paga con monedas: ahorra recomprarlo en cada local.

**Al vecino casi no le afecta.** Dos personas con el mismo local bien montado y 4 bots: si una tiene el árbol entero, la otra vende un 0,8 % menos en el bar, un 2,4 %
en la marisquería y un 4,9 % en el lujo (con el árbol viejo, 0,3 / 1,0 / 2,0 %). La que lo tiene vende un 67–84 % más.

**Bots:** no llevan prestigio, `bonoPrestigio` devuelve 0 y no gastan números nuevos del generador.

### 5.9 Medido con el motor de verdad (0.41.0)

`herramientas/medir-arbol.mjs`, semillas 1–8, dificultad del 12 %. Desde 0.26 han cambiado la decoración, la ausencia y los vecinos, así que las cifras no son las de 5.4 al decimal.

| Restaurante | Días | % de la 1.ª | Rango |
|---|---:|---:|---:|
| Primera vuelta | 49,1 | 100 % | |
| Sin gastar nada | 55,1 | 112 % | 109–117 |
| Árbol viejo entero | 28,2 | 57 % | 55–59 |
| Solo los nodos nuevos | 38,7 | 79 % | 77–82 |
| **Árbol entero** | **21,7** | **44,3 %** | **43–46** |
| Entero, con 4 minijuegos perfectos al día | 21,6 | 44 % | 43–46 |
| Entero, jugador que llena la sala | 16,4 | 39 % | 37–41 |
| El mismo jugador, árbol viejo | 23,6 | 56 % | 55–58 |

**Aviso:** el objetivo es para el jugador razonable y se cumple. Quien llena el local de mesas se queda en el 39 %, un punto por debajo (en 5.4 era el 41 %). Si en la práctica se hace corto,
lo primero que hay que rebajar es `sala_agil` o `ruta_combinada`.

**Comercio.** Con las mismas cifras que en el restaurante, el árbol entero dejaba la vuelta en el **34 %** (30–37 con 16 semillas): vende mucho con poco margen, así que un punto
de ingresos o de coste de la mercancía vale allí el triple. Las 8 de siempre ya lo dejaban en el 48 % y no se tocan. Por eso los nodos nuevos llevan `valoresComercio`, que es
lo que enseña la ficha cuando estás en una tienda:

| Nodo | Restaurante | Tienda | | Nodo | Restaurante | Tienda |
|---|---|---|---|---|---|---|
| `manos_rapidas` | 4 / 8 / 12 | 1 / 3 / 5 | | `equipo_fiel` | 6 / 12 / 20 | 3 / 6 / 10 |
| `ruta_combinada` | 15 / 30 / 50 | 6 / 12 / 20 | | `casa_grande` | 4 | 1 |
| `fuegos_vivos` | 5 / 10 / 15 | 2 / 4 / 6 | | `buen_trato` | 3 / 6 / 10 | 2 / 3 / 5 |
| `sala_agil` | 3 / 6 / 10 | 1 / 2 / 4 | | `boca_a_boca` | 2 / 4 | 1 / 2 |
| `equipo_de_oro` | 5 | 2 | | `leyenda` | 3 | 1 |
| `buen_ojo` | 2 / 4 / 6 | 1 / 2 / 3 | | `decorador` | 10 / 20 / 30 | 5 / 10 / 15 |
| `buen_genero` | 3 / 6 / 10 | 1 / 2 / 3 | | `buen_gusto` / `pieza_unica` | 5 / 10 / 15 · 20 / 40 | 2 / 4 / 6 · 10 / 20 |

| Comercio (`LINEA=comercio`) | Días | % de la 1.ª | Rango |
|---|---:|---:|---:|
| Primera vuelta | 41,5 | 100 % | |
| Sin gastar nada | 49,3 | 119 % | 113–131 |
| Árbol viejo entero | 20,2 | 49 % | 43–53 |
| Solo los nodos nuevos | 40,2 | 97 % | 85–105 |
| **Árbol entero** | **17,2** | **41,5 %** | **38–47** |

Por ramas enteras, en % de la primera vuelta:

| | Ninguna | Servicio | Negocio | Clientela | Aspecto | Resistencia |
|---|---:|---:|---:|---:|---:|---:|
| Restaurante | 112 | 96 | 55 | 96 | 120 | 112 |
| Comercio | 119 | 112 | 45 | 111 | 118 | 119 |

Resistencia no acorta la vuelta porque aquí se mide a alguien siempre presente y sin sabotajes; Aspecto, por lo que se cuenta en 5.5.

En el comercio cumple, pero **sin margen por abajo**: allí no cabe ningún nodo de economía más. El jugador automático llenaba el mercadillo y se quedaba sin sitio para el segundo
puesto en una de cada cuatro partidas; la herramienta ahora le hace guardar un mueble (`desatascar`), como haría una persona.

---

## 6. Reiniciar el árbol

**Propuesta: se devuelven todas las estrellas, gratis, en dos ocasiones.**

1. **Al terminar cada vuelta**: una vez por vuelta, cuando ya se puede abrir un negocio nuevo (`motivoNoPrestigiar(local) === null`).
2. **Un comodín para toda la partida**, en cualquier momento.

| Por qué así | |
|---|---|
| Sin coste en estrellas | cobrar por corregirse castiga probar; las estrellas son horas de juego |
| No en cualquier momento | `ahorros`, `fama_inicial` y `recetario` solo actúan **al abrir**. Con reinicio libre, lo óptimo sería comprarlos, abrir, reiniciar y pasarlos a propinas en cada local: una tarea pesada, no una decisión |
| Al final de la vuelta sí | las misiones están hechas; el reparto elegido es el que se aplica al abrir |
| El comodín | cubre el error de la primera vuelta y el estreno del árbol: quien ya tenga estrellas gastadas puede repartirlas de nuevo |

```js
// acción { tipo: 'reiniciarArbol' }
devueltas = suma de costes[0 .. nivel − 1] de cada id conocido de prestigio.mejoras
prestigio.estrellas += devueltas;   // `total` y `vueltas` no cambian: los exclusivos siguen abiertos
```

- Los ids desconocidos se quedan en `mejoras` y no se devuelven.
- Lo que ya se eligió de `coleccion` se conserva puesto; para volver a elegirlo hay que tener el nodo.
- Motivos de rechazo: «Podrás repartir de nuevo tus estrellas cuando termines esta vuelta.» y «No tienes nada que reiniciar.» Si solo queda el comodín, la confirmación lo avisa.

---

## 7. Estado, servidor y despliegue

### 7.1 Estado: sin versión nueva

```js
local.prestigio = { estrellas, total, vueltas,
  mejoras: { propinas: 3, ruta_combinada: 1, … },     // los mismos campos, con ids nuevos
  reinicio?: { vuelta: 2, comodin: true } }           // opcional: vuelta del último reinicio y si se gastó el comodín
```

- `nivelPrestigio` ya devuelve 0 si el id no existe y recorta al máximo: **un id desconocido se ignora y no se borra**. Una partida v12 (o v13 con sabotajes) vale tal cual.
- **No se toca `VERSION_ESTADO`.** La 13 es del sabotaje y la 14 del comercio (docs/sabotaje.md, 5.7).
- `prestigiar` copia `...p` y `reabrir` conserva `prestigio` entero: `reinicio` sobrevive a traspasos y reaperturas sin tocar nada.
- **`IDS_MEJORAS_PRESTIGIO` se queda con los 8 de hoy** y la lista completa se llama `IDS_ARBOL`. `huella-motor.mjs` elige al azar de esa lista: si creciera, cambiaría la huella
  y no serviría para demostrar que el motor no se ha movido. `MEJORAS_PRESTIGIO` sí contiene los 30 (búsqueda por id: unión, como en `PLATOS`).

### 7.2 Validación

`mejorarPrestigio(local, id)`, la misma función en navegador y servidor, rechaza por este orden:

| # | Si… | Texto |
|---|---|---|
| 1 | es un bot | «Los vecinos automáticos no tienen prestigio.» |
| 2 | el id no existe (`Object.hasOwn`) | «Esa mejora de prestigio no existe.» |
| 3 | está al máximo | «Esa mejora ya está al máximo.» |
| 4 | falta el nodo anterior | «Antes necesitas Manos rápidas (nivel 2).» |
| 5 | faltan estrellas en la rama | «Gasta 3 estrellas más en la rama Servicio.» |
| 6 | no llegan las estrellas | «No tienes estrellas de prestigio suficientes.» |

`motivoNoMejorar(local, id)` hace esas comprobaciones sin cambiar nada y la interfaz la usa para pintar los nodos. La acción sigue siendo `{ tipo: 'mejorarPrestigio', id }`:
el nivel y el coste los pone el servidor. Dos compras encadenadas en la misma cola van en orden (`a.n`), así que comprar un nodo y el siguiente sin conexión funciona.

### 7.3 Versiones cruzadas y Supabase

- **Hay que desplegar la función `sync`** (Actions → Desplegar Supabase), **antes que la web**. Ninguna migración SQL.
- **Web nueva, servidor viejo:** rechazaría los nodos nuevos. No se pierden estrellas, porque manda el estado del servidor, pero la compra parece deshacerse sola. Como la versión del
  estado no cambia, no sirve para detectarlo: `crear` y `sincronizar` devuelven `arbol: 1` (`REGLAS_ARBOL`) y, si falta, los nodos nuevos salen apagados con «El servidor aún no se ha actualizado».
- **Web vieja, servidor nuevo:** ignora los ids que no conoce, así que predice un poco menos de lo que gana y se corrige en cada sincronización.
- Es posible volver a la función anterior: las calles guardadas siguen siendo válidas y los nodos nuevos dejan de hacer efecto hasta volver a desplegar.

---

## 8. Interfaz y 3D

### 8.1 Dónde está

- La sección «Prestigio» de Misiones conserva el saldo, «Si reabres ahora ganas N» y el botón de reabrir. La lista de tarjetas se cambia por **«🌳 Abrir el árbol»** y el resumen de bonos.
- El botón 🌟 del HUD abre el árbol directamente. Tecla **T**. Si hay algún nodo que se pueda comprar, lleva un punto.
- Tras reabrir, el aviso de éxito lleva un botón al árbol: es cuando hay estrellas que gastar.

### 8.2 El diálogo `#arbol`

`<dialog>` de `min(1200px, 96vw)` × `92dvh`; en móvil, pantalla completa. Tres zonas:

1. **Cabecera**: 🌟 para gastar, 🌟 gastadas / 126, zoom, «Repartir de nuevo» y cerrar.
2. **Lienzo** con desplazamiento propio (`overflow: auto`): rejilla CSS de 4 columnas y una banda de color por rama, con su nombre fijo a la izquierda (`position: sticky`). Los nodos son `<button>`; las
   líneas, un único `<svg aria-hidden="true">` detrás. En la rama Aspecto, los 7 hitos gratis salen como medallas que no se compran.
3. **Ficha** del nodo elegido: a la derecha en escritorio, hoja inferior en móvil.

**Movimiento:** la barra y la rueda del navegador (Mayús + rueda, en horizontal), arrastrar con el ratón sobre el fondo y el dedo con el desplazamiento nativo. Zoom con botones a 75, 100 y 125 %, y
«ajustar». **Sin pellizco**: el de las vistas 3D ya está en la lista de pendientes. Un nodo mide 148 × 64 px, 111 × 48 al 75 %: nunca baja de 44.

**Qué te frena.** Encima de Servicio: «Ahora te frenan: 🛎️ los camareros», con los nodos que lo alivian marcados. Sale de `limitesCapacidad` y evita el error de 5.7. Hay que usar la preparación
media real de la carta, no el 8 fijo de `panelLocal`: con el 8, el bar de 4.1 culparía a los camareros cuando frena la cocina.

| Estado | Aspecto | Además del color |
|---|---|---|
| Bloqueado | gris, línea discontinua | 🔒 y el motivo en la ficha |
| Disponible y te llega | borde dorado con pulso suave | 🌟 coste |
| Disponible y no te llega | borde gris, coste en rojo | «te faltan 2» |
| Empezado | color de la rama, puntos de nivel | 2/3 |
| Al máximo | relleno dorado | ✔ |

### 8.3 Ficha y compra

Nombre, frase, **«Ahora: +8 % · Siguiente: +12 %»**, qué significa en tu local («Camareros: 10,6 → 11,9 clientes cada 5 min») y botón «Mejorar 🌟 2».

- **Confirmación** solo para lo que cuesta 3 o más: el botón pasa a «¿Seguro? 🌟 3» durante 4 s, sin otro diálogo encima.
- **Al comprar**: la línea hacia los nodos que se abren se ilumina de izquierda a derecha (400 ms), el nodo rebota y suena `mision`; en un final de rama, `categoria` y `vista3d.celebrar()`. Con
  `prefers-reduced-motion`, solo cambia el color.
- **Resumen de bonos**: «+17 % camareros · 🔁 +50 % de ruta · +20 % cocina · +30 % ingresos…», con `bonoPrestigio`, la misma función que usa el motor.

### 8.4 Teclado y accesibilidad

- Un solo tabulador para el árbol (`tabindex` móvil): ← → siguen la rama, ↑ ↓ cambian de fila, Inicio y Fin van a los extremos, Intro abre la ficha y pone el foco en el botón, Esc vuelve al nodo y después cierra.
- `aria-label` completo: «Ruta combinada, nivel 1 de 3, rama Servicio. Disponible por 2 estrellas». El motivo de bloqueo, en `aria-describedby`; la compra se anuncia con `aria-live="polite"`.
- Los botones bloqueados usan `aria-disabled`, no `disabled`: hay que poder llegar a ellos para leer qué piden.

### 8.5 Textos

En `js/textos.js`, `T.arbol`. Los nombres de los nodos van en el catálogo, con `porLinea` para lo que cambia en el comercio.

```js
arbol: {
  titulo: 'Árbol de habilidades', abrir: 'Abrir el árbol', saldo: (n) => `🌟 ${n} para gastar`, gastadas: (n, t) => `${n} de ${t} gastadas`,
  ramas: { servicio: 'Servicio', negocio: 'Negocio', clientela: 'Clientela', aspecto: 'Aspecto', resistencia: 'Resistencia' },
  teFrena: (que) => `Ahora te frenan: ${que}`, faltan: (n) => `Te faltan 🌟 ${n}`, seguro: (n) => `¿Seguro? 🌟 ${n}`,
  exigeNodo: (nombre, n) => `Antes necesitas ${nombre} (nivel ${n}).`, exigeRama: (n, rama) => `Gasta ${n} estrellas más en la rama ${rama}.`,
  repartir: 'Repartir de nuevo', repartirFin: (n) => `Recuperas 🌟 ${n}. Podrás hacerlo otra vez al terminar la próxima vuelta.`,
  repartirComodin: (n) => `Recuperas 🌟 ${n}. Solo puedes hacerlo una vez en mitad de una vuelta.`,
  soloSabotajes: 'Solo sirve en calles con sabotajes.', servidorViejo: 'El servidor aún no se ha actualizado.',
}
```

### 8.6 3D (T3)

| Qué | Dónde | Coste |
|---|---|---|
| Camareros que encadenan mesas | `js/ui/servicio.js` (4.4) | ≈ 40 líneas, ni una malla más |
| Gorro dorado de los cocineros con `equipo_de_oro` | color de `gorroBase` y `gorroCopa` en `personajes.js` y `personajesModelo.js`, solo con el uniforme básico | nada |
| Placa dorada con las vueltas, con `placa_oro` | `construirLocal`, junto a la placa de categoría; una textura de lienzo. El nivel entra en `firmaDe`, que solo cambia al comprarla | 2 mallas por local |
| Opciones de `coleccion` | materiales que ya existen con otro color | nada |

La placa y el gorro los ven también los vecinos. La vista 2D no se amplía; comparte `servicio.js`, así que solo hay que ver que sigue cargando. En 3D salen como mucho 6 camareros aunque haya 11
(`app.js`): eso no cambia.

---

## 9. Con otras fases

- **Comercio.** `estadisticas` y `limites` de `negocios/comercio.js` leen los mismos canales (tabla 3.3). `ruta_combinada` encaja sin forzar: `ritmoReposicion` ya usa `factorDistancia`, se cambia por `factorRuta`.
  `limite.cajas` no anda, así que ahí solo cuenta `servicio`. Con las mismas cifras que el restaurante se salía del 40–50 %, así que los nodos nuevos tienen allí las suyas (5.9).
- **Sabotaje.** `persiana` se aplica al **recibir**: `queda = max(6, floor(dura × (100 − b) / 100))`, y después el antigrafiti. Solo acorta, así que el tope del 1 % de daño se mantiene. `vigilancia` entra en el
  precio de `comprarDefensa`. `buen_vecino` cambia los puntos que se suman, no el ritmo al que bajan: un ritmo distinto cambiaría de golpe la mala fama ya acumulada. El coste de sabotear sale de los ingresos, así que
  quien tiene más árbol paga más, y la regla de tamaño (`razon > 5`) protege al pequeño.
- **Minijuegos.** `manitas` multiplica el premio, no el cupo. Los de arreglar sabotajes siguen sin pagar.
- **Diarias.** `diarias` no cambia. Los objetivos salen de lo de ayer y crecen solos con el árbol.
- **Logros (B6).** Ids propuestos: `arbol_primer_nodo`, `arbol_primera_maestria`, `arbol_rama_completa`, `arbol_completo`. Todos se leen del estado.
- **Ranking semanal (B4).** Ganaría siempre quien lleva más vueltas: que compare la mejora de cada uno respecto a su semana anterior, no los ingresos.
- **Modo desarrollador.** Ya permite fijar estrellas. Faltan «llenar el árbol» y «llenar una rama».

---

## 10. Plan por fases

Cada PR sale de `main` cuando el anterior está mergeado. Los tests se escriben; los agentes no los ejecutan y las comprobaciones a mano las hace el usuario. En cada PR: versión, CHANGELOG y README.

| Fase | Contenido | Tamaño | Riesgo | Desplegar `sync` |
|---|---|---|---|---|
| **T1** Motor | catálogo, canales, `factorRuta`, requisitos, `reiniciarArbol`, `arbol: 1` en el servidor, `requiereNodo`, desarrollador, `herramientas/medir-arbol.mjs` | mediano | **alto**: toca `local.js` e `intervalo.js` | **sí, antes que la web** |
| **T2** Vista del árbol | diálogo, ficha, teclado, táctil, resumen, «qué te frena», consejos con la plantilla al máximo | grande | medio: móvil | no |
| **T3** Pulido y 3D | camareros que encadenan, gorro, placa, contenido de `coleccion`, animaciones, sonidos | mediano | bajo | sí (opciones de aspecto) |

- **Con S1 (sabotajes):** las dos tocan `intervalo.js` y `sync.js`, así que no se hacen a la vez. Lo recomendado es S1 antes: los tres nodos de sabotaje entran entonces en T1. Si T1 va primero, los añade S1 (una fila de datos cada uno).
- En T1, la lista de Misiones enseña **solo los 8 de siempre**: no se publica un árbol a medias. Los nodos nuevos se prueban desde el modo desarrollador.
- `placa_oro` y `coleccion` no se pueden comprar hasta T3 (`listo: false`, «Muy pronto»). Nadie gasta estrellas en algo que aún no existe.

### Hecho y pruebas

**T1.** Tests en `tests/arbol.test.js`:
- **sin nodos nuevos no cambia nada**: referencias de `determinismo.test.js` y `negocios.test.js` intactas, y `huella-motor.mjs` da lo mismo que `main`;
- catálogo: ids únicos, requisitos que existen y sin ciclos, todo el árbol alcanzable, total de 126 y máximos por canal de 5.1. El test actual «entre 3 y 5 niveles» sigue valiendo para los 8 antiguos;
- cada motivo de rechazo de 7.2, sin cobrar nada; las 8 antiguas se compran sin requisitos; un id desconocido se conserva;
- `factorRuta(d, 0) === factorDistancia(d)`, crece con `r` y nunca pasa de `1 / (1 − r)` veces lo normal;
- reinicio: devuelve lo gastado, una vez por vuelta más el comodín; comprar un mueble con todas las rebajas y venderlo sin ellas nunca da beneficio;
- dos tramos de ausencia dan lo mismo que uno; el servidor y el navegador coinciden comprando y reiniciando; los bots, igual.

Medición con `medir-arbol.mjs`, semillas 1–8: árbol entero entre el 40 y el 50 % de media y ninguna por debajo del 38 %.
*Usuario:* desplegar; abrir la partida y la calle de siempre y ver que todo sigue igual; en el modo desarrollador, comprar `ruta_combinada` y ver que sube «Camareros» en la pestaña Local.

**T2.** *Usuario:* recorrer el árbol con ratón, teclado y dedo; comprar un nodo barato y uno de 3; leer por qué está bloqueado un final de rama; reiniciar con el comodín y ver que vuelven todas las estrellas; girar el
móvil; comprobar que con los camareros al máximo el consejo ya no pide contratar otro.

**T3.** *Usuario:* mirar la sala llena un minuto: los camareros van de una mesa a otra y ninguna se queda sin atender; el gorro y la placa se ven, también desde la calle de un amigo; fluidez en el móvil; la 2D carga.

**Lo que no debe cambiar para quien no compre nodos nuevos:** dinero, clientes, fama, reseñas, diarias, vecinos, estrellas por vuelta y precios. Lo único distinto será el decorado de los camareros y la forma de la pantalla.

---

## 11. Riesgos

| Riesgo | Cómo se controla |
|---|---|
| El árbol lleno queda cerca del 40 % por abajo | objetivo en la herramienta; ningún nodo de economía nuevo sin quitar otro |
| Negocio es siempre la mejor compra | nodos nuevos de esa rama flojos; «qué te frena» enseña cuándo compensa otra. No se rebajan las mejoras antiguas |
| Servicio decepciona a quien no tiene cola | la ficha enseña el antes y el después en **tu** local |
| Servidor sin desplegar | `arbol: 1` y nodos apagados con aviso |
| La herramienta no juega como una persona | dos estilos de juego y locales construidos aparte; T1 lo repite antes de publicar |
| Choque con S1 o con el comercio | una fase cada vez; los canales son un único punto de enganche |

## 12. Preguntas para el usuario

Si no se dice nada, se hace lo recomendado.

1. **Los camareros, ¿solo con prestigio?** El techo aparece ya en la primera vuelta y `ruta_combinada` cuesta estrellas, así que quien aún no ha llegado al lujo verá a los camareros encadenar mesas pero seguirá con el mismo tope.
   La alternativa es dar el nivel 1 a todo el mundo (≈ +7 % de capacidad de sala): cambia un poco la economía de las partidas actuales. *Recomendado: solo con prestigio, y que el consejo explique qué hacer antes (acercar las mesas al pase).*
2. **Repartir de nuevo.** ¿Bien gratis, una vez al final de cada vuelta y un comodín? *Recomendado: sí.*
3. **¿Cuánto debe durar llenar el árbol?** Con estos costes, unas 12 vueltas esperando 4 días: 220–265 horas reales de juego. *Recomendado: dejarlo así; es para largo y desde la vuelta 5 ya se nota.*

## 13. Decisiones tomadas

De las preguntas de la sección 12, siempre lo recomendado: los camareros solo mejoran con prestigio, repartir de nuevo es gratis (una vez al final de cada
vuelta y un comodín) y los costes se quedan como estaban. Lo demás, al programarlo:

**Motor (T1)**

- **`ruta_combinada` se dibuja en la fila 2**, no en la 1. En la 1 su línea quedaba encima de la que va a `sala_agil` y parecía que una pedía la otra. No cambia requisitos ni costes.
- **Repartir dos veces.** Si ya se ha repartido en esta vuelta y no queda comodín, el motivo es «Ya has repartido tus estrellas en esta vuelta: podrás hacerlo otra vez al terminar la próxima.»
- **La persiana** nunca deja un sabotaje por debajo de 6 intervalos (`DURACION_MINIMA_PERSIANA`), media hora de juego.
- **El aspecto elegido se conserva** al repartir de nuevo aunque ya no se tenga el nodo; para volver a elegirlo sí hace falta. Los objetos comprados con rebaja se quedan, y venderlos nunca da beneficio (hay un test).
- **Servidor sin desplegar:** la web lo sabe por `arbol: 1` en las respuestas de `sync`. Sin él, los 22 nodos nuevos y «Repartir de nuevo» salen apagados con «El servidor aún no se ha actualizado»; los 8 de siempre se compran igual.
- **`herramientas/medir-arbol.mjs`** repite las medidas de la sección 5 con el motor de verdad: `node herramientas/medir-arbol.mjs 1,2,3,4,5,6,7,8 nada,viejo,entero` (también `@ramas`, `@nodos`, el nombre de una rama o de un nodo, y `LINEA=comercio`).

**Vista (T2)** · `js/ui/arbol.js` (diálogo) y `js/ui/modeloArbol.js` (lo que enseña, sin DOM)

- **«Qué te frena» mira la preparación media real** de la carta, y la pestaña Local también: antes usaba 8 minutos fijos. Si casi nadie se va sin ser atendido, dice que falta clientela y no marca ningún nodo.
- **Se puede comprar estando de visita** en otro local: el árbol es de la persona y no toca ningún plano.
- **Se abre en lo que ya se puede comprar**, empezando por lo que alivia el freno. En táctil se ajusta al ancho.
- **Atajos dentro del árbol:** `+` y `−` cambian el tamaño, `0` lo ajusta al ancho y `T` lo cierra. Intro o Espacio llevan del nodo al botón de su ficha; Esc vuelve al nodo y, otra vez, cierra.
- **La confirmación** de las mejoras de 3 estrellas o más se olvida a los 4 segundos o al elegir otro nodo.
- **«Pronto»:** un nodo con `listo: false` sale rayado con «Muy pronto.». Desde T3 no queda ninguno, pero el mecanismo se conserva.
- **En Misiones** la lista de tarjetas pasa a ser un botón al árbol y el resumen de lo que llevas.

**Pulido y 3D (T3)**

- **Solo se encadena tras servir o tomar nota.** Quien recoge una mesa va derecho al pase con los platos sucios. Un plato servido se lleva siempre desde el pase, así que servir es
  como mucho lo primero del viaje.
- **La vuelta tras encadenar** es el camino más corto desde donde se acaba, no el del primer viaje al revés: si no, cruzaría por encima de los muebles.
- **El bocadillo pasa de «!» a reloj** en cuanto se toma nota, aunque la comanda no haya llegado aún a la cocina: con viajes más largos, el «!» parecía que nadie había ido.
- **«Colección»:** «De gala» es violeta (`#5b2a86`) en sala y cocina; «Mármol crema» es el suelo de baldosa con otro tinte; «Terciopelo», granate con zócalo dorado; «Raso violeta» y «Cristal», toldo y rótulo.
  Cuestan entre 20 y 70 monedas en un bar y escalan con la categoría, como todo el aspecto. Los vecinos automáticos no las llevan.
- **La placa de oro va debajo de la de categoría**, junto a la puerta. El número son los negocios nuevos abiertos (`prestigio.vueltas`) y al pasar de 99 se queda en 99.
- **El gorro dorado** solo se ve con el uniforme de cocina de siempre: con otro color elegido, manda el elegido. En una tienda no hay cocineros y no cambia nada a la vista.
- **Animaciones y sonidos** de la compra quedaron hechos en T2 (la línea se ilumina, el nodo bota, suena `mision` y, en el final de una rama, `categoria` con la celebración de los traspasos).
- **Desplegar `sync` otra vez** si ya se desplegó la de T1: valida las opciones de aspecto.
