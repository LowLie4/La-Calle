# Línea de comercio · Diseño técnico y de juego

Estado: **C1 a C6 hechas (0.39.0)**: la simulación del comercio está completa y equilibrada (C1 0.26.0, C2 0.30.0), sus pestañas hablan de tienda
(C3, 0.33.0, sección 12), se ve y suena en 3D (C4, 0.38.0, sección 13), se llega a ella jugando (C5: simulación 0.35.0 y pantalla de paso
0.39.0, secciones 14 y 14.6), y hay vecinos comerciantes (C6a, 0.36.0, sección 15) y minijuegos propios (C6b, 0.37.0, sección 16). Lo que queda
son ideas (14.5 y 14.6). En lo que C2 se aparta del diseño, las tablas ya llevan el valor definitivo y el porqué está en la
[sección 11](#11-decisiones-tomadas-en-c2).

**Decidido por el usuario:** después del restaurante (bar → casa de comidas → marisquería → cocina de autor → lujo) y de su
prestigio se pasa a una segunda línea, **comercio**: tienda de barrio → mercadillo → tienda grande → supermercado. El
restaurante se pierde; se conserva lo de la persona. Cuanto más se tarda en reiniciar, más prestigio. En el comercio hay
**cajas y reponedores**. Todo lo demás son decisiones de este documento.

**De dónde salen los números.** Los que se midieron con la simulación están en la sección 11. Los valores marcados como
*(calc.)* salen de un modelo de papel hecho aparte: un solo local, las fórmulas de la sección 3, un comprador automático
sencillo y el espacio contado como área, sin plano, sin eventos, sin misiones diarias ni mejoras de prestigio. Tampoco incluye
góndolas, cajas rápidas ni de autoservicio, ni las misiones de puestos y autocajas. Sirven para arrancar con el orden de
magnitud correcto; **los definitivos se fijaron en C2 con `herramientas/equilibrar-comercio.mjs`**.

---

## 1. Idea general

### 1.1 Cómo se siente

| | Restaurante | Comercio |
|---|---|---|
| Pregunta de cada momento | ¿Caben y se les sirve? | ¿Hay género en la estantería y quién cobra? |
| Lo que frena | mesas, cocina, camareros, fregado | **cajas**, pasillos, **reposición**, trastienda |
| Lo que se vende | un plato por cliente | una **cesta**: varias unidades de varias secciones |
| Margen | ≈ 72 % del precio | ≈ 45 %: se gana por volumen |
| Crecer | platos más caros | más **secciones** → cestas más grandes |
| Ritmo del día | desayuno, comida, cena | 11–13 h y 18–20 h; de noche se repone |
| Fallo típico | cola y espera | **estantería vacía**: el cliente se va con media cesta y lo cuenta |

El bucle: el camión llena la trastienda → los reponedores pasan el género a las estanterías → los clientes las vacían → las
cajas cobran. Un local que solo compra cajas se queda sin género a media tarde; uno que solo compra estanterías tiene colas y
pasillos estrechos. La tensión nueva del plano es **estantería contra pasillo**: cada mueble vende más y deja pasar a menos.

### 1.2 Qué se reutiliza y qué cambia

- **Igual:** reloj, paseantes y cuotas, cola/espera/abandono, fama, visibilidad de la fachada, plano (zonas, colocación,
  editor), compras, niveles de mueble, misiones y categorías, diarias, reseñas, eventos, minijuegos, ausencia, prestigio,
  servidor y sincronización.
- **Cambia por línea:** catálogos, análisis del plano, límites de capacidad, el pedido (cesta), lo que ocurre al vender
  (existencias), las causas de queja, los textos y la escenografía 3D.

---

## 2. Abstracción: «negocio»

### 2.1 Decisiones que evitan romper nada

1. **Un registro de negocios** elegido por `local.linea ?? 'restaurante'`. `lineaDe(local)` (PR #25) ya devuelve el *id*;
   la función nueva se llama `negocioDe(local)` y devuelve el *módulo*.
2. **Se reutilizan las claves del estado** aunque el nombre suene a restaurante (regla: no se renombra nada):
   - `local.platos[id] = { desbloqueado, activo, precio }` es la carta **o el surtido**. Así `investigarPlato`, `fijarPrecio`,
     `alternarPlato`, `platosDia`, `stats.hoy.platos` y el resumen de ausencia sirven sin acciones nuevas.
   - Las zonas del plano siguen siendo `cocina`, `sala` y `terraza`; en el comercio **se llaman** «Trastienda», «Tienda» y
     «Acera». El pase es la puerta de la trastienda. No cambian la geometría, el editor ni la selección de casillas.
   - Los cinco ids de perfil (`estudiante`, `oficinista`, `familia`, `turista`, `gourmet`) valen en las dos líneas, con datos y
     nombre visible propios. `local.cola` y los eventos por perfil no necesitan migración.
3. **Búsqueda por id: unión. Recorridos: lista del negocio.** `PLATOS`, `MEJORAS`, `OBJETOS` y `ESTRATEGIAS` pasan a contener
   las entradas de las dos líneas (los ids comunes tienen una única definición), pero todo bucle usa
   `negocioDe(local).idsMejoras`, `.idsObjetos` o `.idsProductos`. `IDS_MEJORAS`, `IDS_OBJETOS` e `IDS_PLATOS` **se quedan
   como hoy (solo restaurante)**: los bots gastan un número del generador por cada id que recorren.
4. **Validar la pertenencia, no solo la existencia.** Con mapas unidos, `comprarMejora { id: 'cajero' }` en un bar pasaría
   `if (!m)`; `niveles.cajero` es `undefined` y `undefined >= max` es falso, así que acabaría en `NaN`. Cada manejador comprueba
   primero que el id está en la lista del negocio.

Alternativas descartadas:
- *Copiar el motor en `js/sim/comercio/`*: dos economías que arreglar cada vez y una calle mixta imposible de repartir.
- *Clases con herencia*: el estado es JSON plano que viaja al servidor; un objeto de funciones puras basta.
- *Claves nuevas (`productos`, `trastienda`)*: obligan a duplicar acciones, diarias, resumen e interfaz sin ganar nada.

### 2.2 Interfaz

```js
// js/sim/negocios/index.js
export const NEGOCIOS = { restaurante, comercio };
export function negocioDe(local) { return NEGOCIOS[lineaDe(local)] ?? NEGOCIOS.restaurante; }

// Contrato de cada negocio
{
  id,
  // --- Datos (js/sim/datos/negocios.js: solo catálogos, sin lógica) ---
  categorias, ultimaCategoria,
  idsMejoras, idsObjetos, idsProductos,
  perfiles, mezclaPorFranja, curvaHoraria, paseantesBase, puntuacionFuera, pesoFama,
  tamanos, planoInicial(), causasQueja, idsMinijuegos, estrategias, nombresBots,
  // --- Lógica (js/sim/negocios/<id>.js) ---
  estadoInicial(local),                          // campos propios; restaurante: nada
  analizar(local),                               // → analisis (lo guarda en caché plano.js)
  costeSitio(analisis),                          // lo que minimiza autocolocar
  estadisticas(local, analisis),                 // → stats
  limites(local, preparacionMedia, analisis),    // → { [parte]: clientes por intervalo }
  partesCapacidad,                               // las de `limites` que topan el servicio
  alEmpezarIntervalo(local, i, stats),           // comercio: camión y reposición; restaurante: null
  pedidoMedio(local, perfil, franja, calidad, conReparto, stats),
  factoresExtra(local, perfil, pedido, stats),   // comercio: { surtido }; restaurante: null
  vender(local, lineas, stats),                  // comercio: descuenta existencias; restaurante: null
  valoracion(f, pedido, espera, factorEspera, extra, local),
  motivosQueja(muestra, ctx), falta(local, …),   // limpieza o frío, para reseñas e inspección
  cumpleMision(local, m, analisis),              // tipos de misión propios
}
```

Datos y lógica van en módulos distintos para no crear ciclos: `local.js` y `plano.js` importan solo
`datos/negocios.js`; `intervalo.js`, `bots.js`, `misiones.js` y `resenas.js` importan `negocios/index.js`. `plano.js` recibe
el analizador por registro (`registrarAnalizador(linea, fn)`, llamado una vez desde `negocios/index.js`).

### 2.3 El intervalo generalizado

```js
// 0. Mercado de cada línea presente en la calle
for (const linea of lineasPresentes(locales)) {        // orden fijo: el de NEGOCIOS
  const N = NEGOCIOS[linea], n = cuantos(linea);
  paseantes[linea] = n * N.paseantesBase * curva(N.curvaHoraria, min) * barrio * variacionDia(semilla, dia);
}
// 1. Por local (en su índice): alEmpezarIntervalo → estadísticas → pedidos
// 2. Por línea y perfil: demanda, puntuación y cuotas(punt, N.puntuacionFuera, n) entre los locales DE ESA LÍNEA
// 3. Por local: capacidad → servidos → vender? → cobro → valoración → fama → récords
```

**Cada línea es un mercado aparte.** Quien sale a comer no compite con quien sale a comprar. Cada local trae sus propios
paseantes y su propia «otra parte», así que un amigo que se pasa al comercio no quita ni regala clientes a los
restaurantes, y una tienda sola en la calle funciona. Lo cooperativo sigue siendo la fama del barrio, que suma
`negocio.idsMejoras` y objetos de **todos** los locales. Descartado un único mercado: 20 clientes de tienda y 20 de
restaurante no son la misma demanda, y cada prestigio desequilibraría la calle a los demás.

**Para que el restaurante dé exactamente lo mismo:**
- con una sola línea, `n = locales.length` y la expresión de `paseantes` conserva el **orden de los factores**;
- los ganchos del restaurante son `null` y se saltan con un `if`: nada de multiplicar por 1 ni sumar 0 «por si acaso»;
- no se consumen números nuevos del generador;
- la huella de la caché del plano solo lleva prefijo de línea en el comercio. Hace falta porque `reabrir` conserva el mismo
  objeto `local` (la clave del `WeakMap`) y los uid vuelven a empezar en 1.

### 2.4 Ficheros

| Cambian (motor) | Qué |
|---|---|
| `js/sim/intervalo.js` | mercados por línea y ganchos |
| `js/sim/local.js` | `datosCategoria`, `crearLocal`, `dineroInicial`, `maxMejora`, `sueldoDia` y límites vía negocio; `multiplicadorPrecios` nuevo |
| `js/sim/plano.js` | `TAMANOS` y analizador por negocio, `costeSitio` en `autocolocar`, nombre de zona en los mensajes |
| `js/sim/clientes.js` | lo del restaurante pasa a su negocio; `puntuacion` y `cuotas` siguen siendo comunes |
| `js/sim/acciones.js` | validación de pertenencia, `inversionBase` por listas del negocio, `desdeCategoria` |
| `js/sim/misiones.js`, `resenas.js`, `eventos.js`, `diarias.js`, `bots.js`, `minijuegos.js` | catálogos y tipos por negocio |
| `js/sim/estado.js`, `migraciones.js` | versión y migración (C2) |

Nuevos: `js/sim/datos/negocios.js`, `js/sim/negocios/{index,restaurante,comercio}.js`,
`js/sim/datos/comercio/{categorias,productos,mejoras,objetos,perfiles,bots}.js`.

**No cambian:** `prng.js`, `tiempo.js`, `ausencia.js`, `sinConexion.js`, `servidor/almacenPostgres.js`, las tablas de Supabase
ni `herramientas/preparar-funcion.mjs` (copia `js/sim` entero). `servidor/sync.js` tampoco necesita lógica nueva, pero **hay
que volver a desplegar la función** en C2 y C5.

---

## 3. Modelo económico

Dinero en céntimos, tiempo en intervalos de 5 minutos. Solo + − × ÷, `Math.min/max/floor` y `Math.sqrt`.

### 3.1 Dos multiplicadores en lugar de uno

En el restaurante, `multiplicador` sube el precio de lo mismo. En un súper la gracia no es que la leche cueste 8 veces más,
sino que **el carro va lleno**. Cada categoría de comercio tiene:

- `precios` (%): escala precio de referencia y coste de cada producto;
- `cesta` (%): escala las unidades por cliente;
- `multiplicador = floor(precios × cesta / 100)`: lo que ya usan presupuestos, diarias, minijuegos y premios.

En el restaurante no existe `precios` y `multiplicadorPrecios(local) = cat.precios ?? cat.multiplicador`.

**Unidades base:** las existencias se cuentan **sin** el factor `cesta` (en un súper las baldas van más cargadas). Así la
capacidad de estanterías, trastienda y reponedores no tiene que crecer ×3 solo por subir de categoría.

### 3.2 Surtido: 6 secciones, 24 productos

Cada producto pertenece a una sección y **la sección la da el tipo de mueble** (una nevera es de bebidas). Descartado asignar
sección a cada estantería: exige otro campo, otra acción y otra pantalla. El equivalente a «investigar una receta» es **cerrar
trato con un proveedor** (misma acción, `investigarPlato`). Requisito: tener colocado un mueble de la sección, salvo indicación.

| Sección (`id`) | Producto (`id`) | precioRef | coste | calidad | proveedor |
|---|---|---:|---:|---:|---:|
| Alimentación `basicos` | Pan de barra `pan_barra` | 130 | 70 | 45 | inicial |
| | Leche entera `leche` | 150 | 85 | 45 | inicial |
| | Pasta y arroz `pasta_arroz` | 220 | 120 | 50 | 5 000 |
| | Conservas finas `conservas` | 420 | 230 | 62 | 30 000 |
| Bebidas `bebidas` | Agua mineral `agua` | 110 | 50 | 45 | inicial |
| | Refrescos `refrescos` | 200 | 100 | 50 | 6 000 |
| | Zumos `zumos` | 300 | 160 | 56 | 14 000 |
| | Vino de la tierra `vino_tierra` | 850 | 460 | 70 | 45 000 |
| Frescos `frescos` | Verdura `verdura` | 240 | 130 | 55 | 8 000 |
| | Fruta de temporada `fruta` | 280 | 150 | 56 | 8 000 |
| | Queso y embutido `queso_embutido` | 560 | 310 | 68 | 28 000 (1 cámara fría) |
| | Carne y pescado `carne_pescado` | 950 | 560 | 74 | 70 000 (2 cámaras frías) |
| Congelados `congelados` | Verdura congelada `verdura_congelada` | 280 | 150 | 48 | 15 000 |
| | Helados `helados` | 400 | 205 | 55 | 15 000 |
| | Pizzas `pizza_congelada` | 450 | 245 | 50 | 25 000 |
| | Marisco congelado `marisco_congelado` | 1 050 | 610 | 68 | 90 000 (2 cámaras frías) |
| Hogar `hogar` | Papel `papel_cocina` | 300 | 160 | 45 | 10 000 |
| | Detergente `detergente` | 560 | 310 | 50 | 18 000 |
| | Higiene `higiene` | 420 | 220 | 56 | 24 000 |
| | Velas y ambientador `velas_ambientador` | 650 | 330 | 62 | 60 000 |
| Bazar `bazar` | Menaje `menaje` | 750 | 400 | 50 | 30 000 |
| | Juguetes `juguetes` | 950 | 500 | 55 | 50 000 |
| | Ropa básica `ropa_basica` | 1 250 | 660 | 58 | 90 000 |
| | Pequeño electrodoméstico `pequeno_electro` | 3 200 | 1 950 | 70 | 200 000 (jefe de tienda 1) |

Proveedor en céntimos de categoría 0; se escala con `costes`. Los productos se venden en **todas las franjas**: el ritmo lo dan
la curva y la mezcla de clientes. El género se paga **al venderse**, no al llegar el camión: así nadie se arruina por llenar
la trastienda y no hay inventario que valorar al prestigiar.

**Caducidad: fuera de la primera versión.** La presión de los frescos ya la dan las cámaras (calidad, requisitos e inspección).
Si se echa en falta, la mejora natural es un gasto por intervalo proporcional al fresco expuesto, sin campos nuevos.

### 3.3 Perfiles, horario y mezcla

Curva por hora (0–23), que suma 1 000 frente a 1 004 del restaurante; de noche la tienda está abierta pero no entra nadie:

```
0 0 0 0 0 0 0 10 35 55 70 85 95 80 45 35 45 65 90 100 90 60 30 10
```

`paseantesBase = 5` (6 en el restaurante) y `puntuacionFuera = 0,9`. `pesoFama = 120` en lugar de 40: con 40, la fama subía por
la mañana y se hundía cada tarde sin género *(calc.)*.

| Perfil (nombre visible) | presupuesto | cesta (u) | tolerancia | abandono | pesos precio/calidad/rapidez/ambiente/fama/**surtido** | gustos bás/beb/fre/con/hog/baz |
|---|---:|---:|---:|---:|---|---|
| `estudiante` Estudiante | 1 400 | 3 | 100 % | 0,25 | 5/1/2/1/1/2 | 3/5/1/4/1/2 |
| `oficinista` Vecino con prisa | 2 200 | 3,5 | 110 % | 0,40 | 2/2/5/1/1/2 | 4/4/3/3/2/1 |
| `familia` Familia con carro | 4 000 | 7 | 105 % | 0,20 | 3/2/2/1/2/4 | 5/3/4/4/4/2 |
| `turista` Turista | 3 200 | 3 | 120 % | 0,15 | 1/2/1/3/2/1 | 1/5/3/1/1/5 |
| `gourmet` Sibarita del barrio | 4 500 | 4,5 | 125 % | 0,10 | 0,5/5/0,5/2/3/2 | 3/4/5/2/2/1 |

Mezcla por franja (estudiante/oficinista/familia/turista/gourmet): noche 40/30/5/20/5 · desayuno 20/40/25/10/5 · entrehoras
15/20/40/17/8 · comida 25/35/20/15/5 · merienda 25/20/35/15/5 · cena 20/35/30/8/7. Las claves de franja no cambian; los nombres
visibles son «Primera hora», «Media mañana», «Mediodía», «Tarde» y «Última hora».

### 3.4 La cesta (`pedidoMedio` del comercio)

Para un perfil `p` y cada sección `s` con mueble usable y algún producto activo (`n_s` productos):

```
variedad_s  = 1,25 × n_s / (n_s + 1)                      // 0,63 · 0,83 · 0,94 · 1,00
parte_s     = gusto_ps / Σ gustos_p × variedad_s
cobertura   = Σ parte_s                                    // 0..1: cuánto de lo que busca existe aquí
r_i         = min(1, tolerancia_p × ref_i / precio_i)      // un producto caro se compra menos
pago_s      = media de r_i³ de los productos activos
unidades    = cesta_p × (0,4 + 0,6 × cobertura) × (1 + 0,05 × carritos)      // unidades base
q_ps        = unidades × parte_s / cobertura × pago_s
lleno_s     = min(1, (existencias_s / capacidad_s) / 0,3)  // hasta el 30 % de balda no se nota
```

Dentro de la sección, precio, coste, calidad y valor se ponderan por `r_i³` (el diseño decía `r_i²`: con el cuadrado convenía cobrar
un 40 % de más; 11.1). Con `f = cat.cesta / 100`:

```
precio      = f × Σ q_ps × lleno_s × precio_s              // ticket esperado
coste       = f × Σ q_ps × lleno_s × coste_s
calidad, gusto, valor = medias ponderadas por q_ps (calidad × stats.calidad)
llenado     = Σ q_ps × lleno_s / Σ q_ps
preparacion = 3 + 0,4 × Σ q_ps × √f                        // minutos de caja por cliente
```

`√f` y no `f`: un carro lleno tarda más, pero no el triple. Si `cobertura = 0`, devuelve `null` (se van). El objeto tiene
**la misma forma que hoy**, más `{ cobertura, llenado, quiere: q_ps, lleno: lleno_s, secciones }` (`secciones` lleva precio, coste y
reparto por producto de cada una).

Tickets a precio de referencia y categoría 0 *(calc.)*: recién abierta, 1,9–5,2 monedas según el perfil; con básicos,
bebidas y frescos completos, 7,4–18,1; con las 24 referencias, 16,4–36,5.

### 3.5 Atracción

Se usan los `factores` actuales (precio, calidad, rapidez, ambiente, fama) con el presupuesto escalado por `multiplicador`, más:

```
surtido = 1,3 × cobertura × llenado         // con peso perfil.pesos.surtido
```

La puntuación conserva `base × (0,5 + gusto/4) × visibilidad` y el reparto al cubo. Una tienda vacía atrae menos: es el freno
natural del bucle «viene gente → no hay género → se enfadan».

### 3.6 Trastienda, reposición y venta

Estado: `local.existencias = { basicos, bebidas, frescos, congelados, hogar, bazar }`, `local.reservas` y `local.reparto`: ocho
números. `existencias` y `reservas` van en **unidades base**, no en fracción 0..1. Con una fracción, comprar una estantería la
llenaría gratis y guardarla vaciaría las otras; en unidades, el mueble nuevo llega vacío y al quitarlo solo se recorta al tope.

`alEmpezarIntervalo(local, i, stats)`:

```
// 1. Camión: 1 + niveles.reparto entregas al día; la primera, a las 6:00 (intervalo 72 del día)
turno = floor((i − 72) × (1 + reparto) / 288)
si local.reparto ≠ turno:  local.reparto = turno;  local.reservas = capacidadTrastienda
local.reservas = min(local.reservas, capacidadTrastienda)
// 2. Reposición, repartida según lo que falta en cada sección
falta_s = capacidad_s − min(existencias_s, capacidad_s);  F = Σ falta_s
R = min(ritmoReposicion, F, local.reservas)
si F > 0:  existencias_s += R × falta_s / F
local.reservas −= R
```

Guardar el **turno** hace que, tras dormir la calle o cerrar por ausencia, el primer intervalo abierto reciba el camión que
tocaba. `reparto: null` al crear el local provoca la primera entrega sin necesitar el reloj en `crearLocal`.

```
ritmoReposicion = (0,5 + reponedor) × 10 × (1 + 0,1 × jefe_tienda) × factorDistancia(distanciaMedia)   // u/intervalo
capacidad_s     = Σ (unidades del mueble × factorNivel) de los muebles usables de la sección
capacidadTrastienda = Σ 700 × factorNivel de cada estantería de almacén
```

El dueño cobra en una caja y repone a media jornada (el 0,5), igual que hoy cocina y atiende.

`vender(local, lineas, stats)`, después de calcular los servidos `S_p` de cada perfil:

```
quieren_s  = Σ_p S_p × q_ps × lleno_s
racion_s   = quieren_s > existencias_s ? existencias_s / quieren_s : 1
existencias_s −= quieren_s × racion_s
ticket_p   = f × Σ_s q_ps × lleno_s × racion_s × precio_s     (el coste, igual)
faltante_p = 1 − Σ_s q_ps × lleno_s × racion_s / Σ_s q_ps      // 0..1: lo que no encontró
```

Las secciones se recorren siempre en el orden de `IDS_SECCIONES`. Se anotan `stats.hoy.pedidas` y `stats.hoy.vendidas`
(unidades) para la misión y el aviso «hoy se ha encontrado el N % de lo que se buscaba».

### 3.7 Capacidad, cola y espera

```
velocidadCaja = (1 + 0,05 × escaner) × (1 + 0,05 × jefe_tienda) × factorCajas      // niveles de mueble
atendidas     = min(cajas + cajas_rapidas, 1 + cajero)        // el dueño atiende una
rapidasUtiles = min(cajas_rapidas atendidas, floor(atendidas / 3))
autos         = min(cajas_auto, 2 × (1 + cajero))
limite.cajas  = (atendidas + 0,3 × rapidasUtiles + 0,6 × autos) × 5 × velocidadCaja / preparacionMedia
limite.pasillos   = libresAccesibles × 5 / (10 + preparacionMedia)       // una persona por casilla libre
limite.reposicion = ritmoReposicion / unidadesPorCliente                 // solo informativo
limite.trastienda = capacidadTrastienda × (1 + reparto) / 288 / unidadesPorCliente   // solo informativo
capacidad = min(limite.cajas, limite.pasillos)
```

Se atienden primero las cajas normales y luego las rápidas. `reposicion` y `trastienda` **no topan la entrada de clientes**: se
notan como cestas incompletas. Sí aparecen en la pestaña Local y cuentan como cuello de botella cuando la demanda los supera.
Cola, espera (`cola / capacidad`) y abandono quedan como hoy.

Descartado modelar una cola por caja: multiplicaría el estado y el resultado agregado es el mismo; la vista 3D ya dibuja las
colas por separado.

### 3.8 Calidad, ambiente y valoración

```
calidad  = (1 + 0,06 × min(camaras, 5) × factorCamaras) × (1 + 0,05 × jefe_tienda) × (1 + 0,03 × climatizacion)
ambiente = (20 + ambienteObjetos + 3 × climatizacion) × agobio
agobio   = ocupacion ≤ 0,5 ? 1 : max(0,4, 1 − 1,5 × (ocupacion − 0,5))        // casillas ocupadas / casillas de la tienda
surtidoVisto = min(1,2, cobertura × (1 − faltante) × 100 / cat.surtidoEsperado)
v = 1,6 + 0,9 × min(calidad, 2,5) + 0,7 × surtidoVisto + 0,35 × min(ambiente, 2,5)
    − 0,35 × factorEspera × min(espera, 3) − 1,2 × faltante + extra           // acotada a 1–5
```

(`calidad` y `ambiente` en `v` son los `factores`, ya divididos por la exigencia.) `surtidoEsperado` es 62 / 80 / 100 / 100: a una
tienda de barrio no se le reprocha no tener congelados. Se baja el peso de la calidad de 1,1 a 0,9 porque los productos rondan
50–60 (los platos llegan a 90) y lo que distingue a un buen comercio es encontrar lo que se busca.

### 3.9 Personal y mejoras

Siete ids son **los mismos** que en el restaurante, con idéntico coste: `ampliacion`, `terraza` («Permiso de puesto en la
acera»), `rotulo`, `toldo`, `escaparate`, `luces` y `turno_noche`. Los lee código común (`zonasDelLocal`, `visibilidad`,
`limiteHoras`).

| id | Nombre | Grupo | costeBase | crec. | máx. | sueldo/día | Efecto |
|---|---|---|---:|---:|---:|---:|---|
| `escaner` | Escáneres | equipo | 5 000 | 175 | 10 | | +5 % de velocidad de caja |
| `carritos` | Cestas y carritos | equipo | 6 000 | 190 | 5 | | +5 % de unidades por cliente |
| `climatizacion` | Climatización e hilo musical | equipo | 4 000 | 200 | 5 | | +3 ambiente, +3 % calidad |
| `reparto` | Más repartos | equipo | 40 000 | 300 | 2 | | una entrega más al día |
| `cajero` | Cajeros | personal | 4 000 | 155 | 8 | 2 500 | atiende otra caja |
| `reponedor` | Reponedores | personal | 3 500 | 155 | 10 | 2 200 | +10 u/intervalo |
| `jefe_tienda` | Jefe de tienda | personal | 60 000 | 230 | 5 | 6 000 | +5 % caja y calidad, +10 % reposición |

`carritos` es mejora y no mueble: se ve como una fila de carros junto a la entrada sin gastar casillas.

---

## 4. Categorías

| | `tienda` | `mercadillo` | `tienda_grande` | `supermercado` |
|---|---:|---:|---:|---:|
| Nombre | Tienda de barrio 🏪 | Mercadillo 🧺 | Tienda grande 🏬 | Supermercado 🛒 |
| precios % | 100 | 115 | 150 | 200 |
| cesta % | 100 | 140 | 200 | 300 |
| **multiplicador %** | 100 | 161 | 300 | 600 |
| costes % | 100 | 220 | 430 | 640 |
| exigencia % | 100 | 106 | 116 | 128 |
| surtidoEsperado % | 62 | 80 | 100 | 100 |
| nivelMueble | 2 | 2 | 3 | 3 |

El multiplicador final es 600 y no 800 porque el comercio ingresa más por moneda ganada (margen del 45 %). Los
costes van **por encima** del multiplicador desde el mercadillo (en el diseño, parecidos o por debajo): con la simulación de
verdad cada categoría se terminaba demasiado pronto.

**Límites de mejoras** (el súper, ninguno):

| | ampl. | terraza | escáner | carritos | clima. | reparto | cajero | reponedor | jefe | rótulo | toldo | escap. | luces |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| tienda | 2 | 1 | 3 | 1 | 2 | 1 | 1 | 2 | 0 | 3 | 2 | 2 | 2 |
| mercadillo | 3 | 3 | 4 | 2 | 3 | 1 | 3 | 3 | 1 | 4 | 4 | 3 | 3 |
| tienda grande | 6 | 2 | 7 | 4 | 4 | 1 | 5 | 6 | 3 | 6 | 5 | 5 | 5 |

**Misiones** (además de `<prefijo>_fachada_max` y `<prefijo>_personal_max`):

| Categoría | Misiones |
|---|---|
| `tienda` | `tienda_clientes_dia` 450 · `tienda_surtido` 80 % · `tienda_productos` (`recetas`) 12 · `tienda_secciones` 3 |
| `mercadillo` | `merc_ingresos_dia` 1 200 000 · `merc_fama` 3,5 · `merc_productos` 16 · `merc_secciones` 5 · `merc_puestos` (`objetos`, `puesto_fruta`) 2 |
| `tienda_grande` | `grande_ingresos_dia` 4 000 000 · `grande_fama` 3,8 · `grande_productos` 21 · `grande_secciones` 6 · `grande_surtido` 88 % |
| `supermercado` | `super_ingresos_dia` 12 000 000 · `super_fama` 4 · `super_productos` 24 · `super_surtido` 95 % · `super_autocajas` (`objetos`, `caja_auto`) 2 · `super_ampliacion` (`mejora`, `ampliacion`) 5 |

Tipos nuevos: `{ tipo: 'secciones', valor }` (con mueble usable y producto activo) y `{ tipo: 'surtidoDia', valor, clientes }`: el mejor
porcentaje `vendidas / pedidas` de un **día entero** con al menos `clientes` clientes (400 en la tienda, 600 en la grande, 700 en
el súper). Se guarda en `records.mejorSurtido` al cerrar el día. El mínimo es imprescindible: sin él se cumple el primer día,
cuando entra poca gente y las baldas siguen llenas *(calc.)*. Es la misión propia de la línea: obliga a dimensionar reponedores y trastienda, no solo a facturar.

La tienda **no lleva misión de fama**: todo local abre con 3,0 (`FAMA_INICIAL`), así que pedir 3,0 saldría cumplida al abrir, y
pedir 3,05 ya alargaba la tienda a 5–6 días y la atascaba en el barrio más crecido *(calc.)*.

### 4.1 Duración objetivo

| | bar / tienda | casa / mercadillo | marisq. / grande | autor | lujo / súper | total |
|---|---:|---:|---:|---:|---:|---:|
| Restaurante (medido, notas de `categorias.js`) | 4,2 | 5,8 | 7,9 | 12,4 | 18,7 | ≈ 49 |
| **Comercio, objetivo** | **3,5–4** | **9–10** | **14–15** | — | **17–19** | **≈ 44–47** |
| **Comercio, medido en C2** (media de 3 barrios × 8 semillas) | **3,6** | **8,8** | **13,5** | — | **18,5** | **44,4** |
| Comercio, modelo de papel *(calc.)* | 3,4–4,0 | 8,7–10,0 | 14,1–14,9 | — | 16,3–19,0 | 44–47 |

Con cuatro categorías en lugar de cinco, cada escalón central es algo más largo. La tienda se resuelve en unas dos horas
reales de juego: hay que aprender mecánicas nuevas y ver pronto el segundo local. El súper dura lo que el lujo, porque es donde
la persona se queda acumulando prestigio.

El modelo se probó con la fama del barrio entre ×1,4 y ×3, porque se entra al comercio desde una **calle ya
crecida**: la tienda nace con mucha más gente en la acera que el primer bar. Dos avisos:
- Las misiones de fama son delicadas: con mucha gente en la acera las baldas se vacían y la fama no sube, aunque se facture bien.
  Ninguna se da por buena sin probar barrios altos.
- La fama media del día a mitad de categoría se quedaba en 1,7–2,3, baja comparada con la sensación del restaurante. Parte es
  del comprador automático, que compra mal estanterías. C2 debe comprobar que un jugador razonable ronda 2,6 o más; si no,
  subir primero `capacidad_s` y luego el ritmo de reposición, antes que tocar la valoración.

### 4.2 Cómo se mide

Los resultados, criterio por criterio, están en la sección 11.1.

1. `herramientas/politicas.mjs`: `AYUDA`, `CALIDAD`, `pendientes` y `cuello` pasan a depender del negocio. En comercio el cuello
   es `cajas`, `pasillos`, `reposicion`, `trastienda` o la **sección** con más faltante.
2. `herramientas/equilibrar-comercio.mjs` (aparte, para no tocar la salida de `equilibrar-categorias.mjs`), con `BARRIO=1.4|2.2|3`:
   arranca con vecinos ya crecidos.
3. Aceptación con semillas 1–8 y los tres barrios: cada categoría a ±15 % del objetivo; ninguna semilla atascada; ninguna
   categoría más corta que la anterior; el último requisito no siempre el mismo.
4. Los cuatro límites deben turnarse: en cada categoría, cajas y pasillos frenan al menos un 15 % de los intervalos con cola.
5. **Precio óptimo**: con todos los precios al 80, 90, 100, 110, 120 y 140 % de referencia, el mejor beneficio debe caer entre 95 y
   120 %. Si no, ajustar las tolerancias.
6. Calle mixta (`equilibrio.mjs`): 3 restaurantes y 3 comercios durante 60 días; nadie en números rojos.

---

## 5. Plano y objetos

### 5.1 Zonas y tamaños

`cocina` → **Trastienda**, `sala` → **Tienda**, `terraza` → **Acera**. Puerta en la columna 4 y pase en (0, 0), como hoy.

| Ampliación | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|---|
| Tienda | 6×4 | 8×4 | 8×5 | 10×5 | 10×6 | 12×7 | 14×7 | 14×8 | **16×9** |
| Trastienda (fondo) | 2 | 2 | 2 | 3 | 3 | 3 | 4 | 4 | 4 |

Los cinco primeros niveles son iguales a los del restaurante; el súper acaba en 144 casillas de tienda (112 en el lujo).

Plano inicial: `caja` (2, 3), `estanteria` (2, 1) y `nevera` (5, 1) en la tienda; dos `estanteria_almacen` en (1, 0) y (3, 0) de la
trastienda. Existencias: `basicos` 120, `bebidas` 80. Productos: pan, leche y agua.

### 5.2 Objetos

| id | Nombre | Zona | Tam. | costeBase | crec. | Efecto | Desde |
|---|---|---|---|---:|---:|---|---|
| `estanteria` | Estantería | sala | 2×1 | 3 000 | 130 | básicos 120 u | tienda |
| `nevera` | Nevera de bebidas | sala | 1×1 | 5 000 | 135 | bebidas 80 u | tienda |
| `expositor_fresco` | Expositor de frescos | sala | 2×1 | 9 000 | 135 | frescos 100 u | tienda |
| `estanteria_hogar` | Estantería de hogar | sala | 2×1 | 7 000 | 135 | hogar 100 u | mercadillo |
| `mesa_bazar` | Mesa de bazar | sala | 2×1 | 12 000 | 140 | bazar 60 u | mercadillo |
| `congelador` | Arcón congelador | sala | 2×1 | 14 000 | 140 | congelados 100 u | tienda grande |
| `gondola` | Góndola central | sala | 3×1 | 16 000 | 135 | básicos 200 u | tienda grande |
| `caja` | Caja | sala | 1×1 | 6 000 | 150 | una caja (necesita cajero) | tienda |
| `caja_rapida` | Caja rápida | sala | 1×1 | 20 000 | 170 | vale 1,3; una por cada tres atendidas | tienda grande |
| `caja_auto` | Autoservicio | sala | 1×1 | 35 000 | 180 | vale 0,6 sin cajero; dos por caja atendida | supermercado |
| `cartel_ofertas` | Cartel de ofertas | sala | 1×1 | 2 500 | 130 | ambiente 4 | tienda |
| `degustacion` | Puesto de degustación | sala | 2×1 | 9 000 | 140 | ambiente 8 | mercadillo |
| `estanteria_almacen` | Estantería de almacén | cocina | 2×1 | 4 000 | 140 | reservas 700 u | tienda |
| `camara_fria` | Cámara fría | cocina | 1×2 | 15 000 | 190 | +6 % calidad (hasta 5); requisito | tienda |
| `puesto_fruta` | Puesto de fruta | terraza | 2×1 | 7 000 | 135 | frescos 80 u, ambiente 1 | tienda |
| `puesto_ropa` | Puesto de ropa | terraza | 2×1 | 11 000 | 140 | bazar 55 u | mercadillo |

Compartidos sin cambios: `planta`, `lampara`, `maceta` y los cinco exclusivos de prestigio. `desdeCategoria` es un campo nuevo del
catálogo que valida `comprarObjeto`; ninguna definición del restaurante lo lleva. La tarjeta bloqueada se ve con «Desde la
tienda grande»: enseña lo que viene.

**Niveles:** los muebles de venta y almacén suman ×1,15 y ×1,30 de capacidad; las cajas, de velocidad (`factorCajas`, media de
las atendidas); la cámara, de frescura. No hay propina por muebles.

### 5.3 Reglas de colocación

1. **Acceso.** Un mueble de venta sirve si se alcanza desde la puerta y desde la trastienda (`accesoObjeto`, tal cual). Una caja
   sirve si se alcanza desde la puerta. Sin acceso: en rojo y no cuenta.
2. **Distancia trastienda–estanterías.** Media ponderada por capacidad; frena la **reposición** con la misma
   `factorDistancia`. En la acera se suma el tramo pase → puerta, como en las mesas de terraza.
3. **Pasillos.** `libresAccesibles` = casillas libres alcanzables desde la puerta, sin las dos reservadas: da el aforo. Más del 50 % de
   la tienda ocupada resta ambiente (`agobio`).

El análisis devuelve `puestos: [{ uid, tipo, seccion | caja, usable, distancia }]`, `capacidadSeccion`, `capacidadTrastienda`,
`cajas`, `cajasRapidas`, `cajasAuto`, `distanciaMedia`, `distanciaCajas`, `libresAccesibles`, `ocupacion`, `agobio`, `camaras`,
`muebleFrio`, `ambienteObjetos`, `colocados`, `sinAcceso`, y `mesas: []` y `plazas: 0` para el código común.
`costeSitio = distanciaMedia + 0,5 × distanciaCajas − 0,25 × libresAccesibles`. En el restaurante es
`analisis.distanciaMedia`, sin tocar.

**Rendimiento.** `autocolocar` analiza el plano en cada casilla y giro. En 144 casillas cuesta más del doble que en 112. Los bots
ya recuerdan lo que no cabe; aun así, C2 debe medir la función del servidor con 6 comercios al máximo (objetivo: los 6 000
intervalos de `PRESUPUESTO_INTERVALOS` por debajo de 0,6 s) y, si no llega, probar solo casillas junto a un pasillo. Medido: 0,9 s
(11.1).

---

## 6. Estado, migraciones y resto de sistemas

### 6.1 Estado

Campos nuevos, **solo en locales de comercio**: `existencias` (6 números), `reservas`, `reparto`, `stats.hoy.pedidas`,
`stats.hoy.vendidas`, `records.mejorSurtido`. `linea` ya viene del prestigio. Un local ocupa lo mismo que hoy, más unos 200 bytes.

**Versión.** El PR #25 usa la 12 y los sabotajes (docs/sabotaje.md, S1), la 13. El comercio usa la **14**, en C2, y **nunca antes de que se mergee el #25**: dos ramas con la
misma versión y distinto contenido romperían partidas. Migración 13 → 14: `linea: l.linea ?? 'restaurante'` y
`historial[].linea = 'restaurante'` donde falte; a un local de comercio incompleto le pone su `estadoInicial`. No crea ningún
comercio ni cambia ninguna cifra. Se sube la versión aunque la migración sea casi vacía para que un cliente viejo no intente
simular un local que no entiende. **Orden de despliegue: función de Supabase primero, web después.**

`reabrir()` apunta desde entonces `linea` en el historial.

**Calle mixta.** Cada local lleva su línea, y el estado de la calle no cambia. En la clasificación se comparan **clientes** e
**ingresos** tal cual, con el icono de la línea; las inversiones ya se comparan a precios de categoría 0.

### 6.2 Bots

*(Hecho en C6a, 0.36.0. Lo que cambió sobre este diseño, sobre todo el precio de `descuento` y el criterio de compra, está en la
sección 15.)*

- Tres estrategias: `descuento` (precio 88; cajas, reponedores y estanterías), `ultramarinos` (precio 125; frescos, cámaras y
  ambiente) y `de_todo` (precio 100; secciones y ampliaciones). Nombres propios: «Ultramarinos Remedios», «El Colmado de Rosa»…
- **Dos vecinos te siguen.** Si hay alguna persona en comercio y menos de `min(2, nº de bots)` bots comerciantes, en el turno del bot
  de menor `inversionBase` entre los restaurantes (empate: menor índice) este traspasa y abre una tienda. Sale solo del estado,
  así que navegador y servidor coinciden. No vuelve atrás. Se anuncia: «Casa Paqui echa el cierre: ahora es Ultramarinos Remedios».
- `techoBots`: para un bot comerciante, la mayor `inversionCarrera` de las personas en comercio. Para los de restaurante, la
  cuenta de hoy.
- `candidatos` y `pendientesMisiones` leen el negocio. **El orden de recorrido del restaurante no cambia**, para no mover el
  generador.
- Al cambiar de línea, borrar la entrada de `noCaben`.

### 6.3 Eventos

El evento es de toda la calle; cambia el efecto. Cada entrada del catálogo admite `comercio: { … }`, que **sustituye** a `efectos`
en los locales de esa línea. La caché de perfiles pasa a la clave `linea:id`.

| Evento | En el comercio |
|---|---|
| `futbol` | merienda ×1,25 (compran antes del partido); bebidas +1 y congelados +1 de gusto |
| `lluvia` | demanda ×0,85; atracción 1,03 − 0,25 × parte de la capacidad en la acera |
| `fiesta` | demanda ×1,25, con más prisa (igual) |
| `sanidad` | la holgura es `(1,1 + 3 × camaras) / muebleFrio` (nevera, expositor y congelador); mismos umbrales |
| `calor` | mediodía ×0,85; bebidas +1 y congelados +1; sin cámara fría ×0,92 |
| `turistas` | turista ×1,4 (igual) |
| `mercado` | género un 10 % más barato (igual) |
| `critico` | gourmet ×1,5 y fama ≥ 4 atrae más; el texto pasa a «Prensa del barrio» |

### 6.4 Reseñas

Causas del comercio: `precio`, `surtido`, `espera`, `agobio`, `calidad`, `gracia`, `todoBien`. **`surtido` es clave nueva** y
sustituye a `limpieza`. `CAUSAS` y `CAUSAS_QUEJA` siguen siendo las del restaurante; el código pide `negocio.causasQueja`.

```
surtido = (2,5 × faltante + 1,2 × max(0, 0,8 − cobertura × 100 / surtidoEsperado)) × sensibilidad(pesos.surtido)
espera  = igual, sin el término de platos lentos
```

Con causa `surtido`, la reseña guarda `seccion`: la que más unidades dejó sin vender en ese intervalo (o la que más se echa en
falta, si no existe). No gasta números del generador. Permite «No quedaba ni una lechuga» y un consejo exacto.

### 6.5 Diarias, minijuegos, ausencia y prestigio

- **Diarias:** mismos tipos; `platosDia` cuenta unidades («Vende 120 × leche entera»). `anotarDiaria` recibe `r.platos` con las
  unidades vendidas por producto. **Trampa al cambiar de línea:** `diaria` se conserva, y una misión «Sirve 40 × croquetas» sería
  imposible en la tienda. `reabrir` convierte cada `platosDia` sin hacer de la otra línea en
  `{ tipo: 'clientesDia', objetivo: floor(PISO_CLIENTES × proporción / 100) }`, sin `plato`, y vacía `stats.hoy.platos` y `cuenta.platos`.
- **Minijuegos:** `cobrarMinijuego` valida que el juego está en `negocio.idsMinijuegos`. El cupo diario es común y de la persona.
  En C2 solo está `suelo`; los cuatro propios llegaron en C6b (sección 16).
- **Ausencia:** sin cambios. Con el local cerrado no se venden ni reponen existencias.
- **Prestigio** (leyendo el código del PR #25):

| Pieza | Qué hay que hacer |
|---|---|
| `motivoNoPrestigiar` | usar `ultimaCategoria` y el nombre del negocio, no `ULTIMA_CATEGORIA` |
| `estrellasPorPrestigio` | escala de ingresos por línea (`escalaPrestigio`): 9 M de céntimos en el comercio y 3 M en el restaurante. Con la misma, el súper daba 13–20 estrellas; con la suya, 10 / 11 / 13 / 15 esperando 0 / 4 / 8 / 16 días (el lujo, 9 / 11 / 12 / 14) |
| `ahorros`, `dineroInicial` | pasar `{ linea, categoria }` a `multiplicadorCostes`: hoy solo recibe `categoria` |
| `recetario` | «Agenda de contactos» en el comercio: rebaja los proveedores y regala `pasta_arroz` en vez del guiso |
| `propinas` | multiplica igual los ingresos; en el comercio se llama «Clientes generosos» |
| `sin_conexion`, `proveedores`, `diarias`, `fama_inicial`, `nombre_conocido` | valen tal cual |
| objetos y aspecto exclusivos | valen en las dos líneas |

---

## 7. Transición entre líneas

### 7.1 Destino

```js
export function destinoPrestigio(local, elegida = null) {
  const actual = lineaDe(local);
  if (!lineaCompletada(local, 'comercio')) return { linea: 'comercio', categoria: 0 };   // estés donde estés
  return { linea: LINEAS[elegida] ? elegida : otraLinea(actual), categoria: 0 };
}
```

`lineaCompletada` mira el historial: una entrada con `estrellas` y esa `linea`, o el propio local si ya puede prestigiar. No
hace falta estado nuevo. La acción pasa a ser `prestigiar { estilo?, linea? }`; `linea` se **rechaza** si no toca elegir.

- **Primera vez, desde el lujo → siempre tienda de barrio.** Es lo que pidió el usuario. Quien ya hubiera prestigiado con la
  0.21 está en otra vuelta de restaurante; al completarla pasa también al comercio.
- **Al terminar el supermercado → la persona elige** «Volver a la hostelería» o «Otra vuelta al comercio», con la otra línea marcada
  por defecto. **Recomendación:** da rejugabilidad sin forzar 50 días de una línea que guste menos, y deja el hueco para una
  tercera (floristería, carnicería…). Descartado el ciclo fijo, por rígido, y parar en el súper, que deja sin final abierto.

### 7.2 Qué se pierde y qué se conserva

| Se pierde | Se conserva |
|---|---|
| dinero, muebles, mejoras, recetas o proveedores, fama, reseñas, misiones de la categoría | prestigio y su árbol, nombre del local, aspecto, diarias y racha, cupo de minijuegos, presencia, historial |

El uniforme de cocina pasa a ser el del **reponedor** y el de sala el del **cajero**: mismos campos, otra etiqueta.

### 7.3 Cómo se cuenta

- **Pestaña Misiones, en el lujo:** «Cerrar el restaurante y abrir una tienda», con dos columnas (te llevas / dejas atrás), las
  estrellas de hoy y las que habría esperando más. Confirmación con el nombre del local que se cierra.
- **Al pasar:** persiana que baja, cartel «Próxima apertura», fachada nueva y tutorial corto de comercio (4 pasos: rellenar una
  sección, poner una caja, contratar un reponedor, fichar un proveedor).
- **A los amigos:** novedad en el registro («Marta cierra su restaurante de lujo y abre una tienda de barrio 🏪»), icono de línea en la
  pestaña Calle y fachada distinta. Al visitar se ve la tienda completa.

---

## 8. Interfaz y 3D

### 8.1 Pestañas y textos

Los ids de pestaña y las teclas no cambian. `T.negocio.<linea>` reúne los textos; lo común se queda donde está.

| Pestaña | En el comercio |
|---|---|
| Tienda (`mobiliario`) | se llama «Muebles». Filtros: Venta, Cajas, Trastienda, Acera, Decoración, Obras, Equipo, Aspecto, Almacén |
| Personal | cajeros, reponedores, jefe de tienda |
| Menú (`menu`) | «Surtido»: por secciones, con barra de existencias, precio, margen y «Fichar proveedor» |
| Local | límites `cajas`, `pasillos`, `reposicion`, `trastienda`; «próximo camión a las 14:00»; % de lo buscado que se encontró |
| Misiones, Calle, Opiniones | iguales, con textos e iconos de línea; consejo por sección |

- **Las existencias se ven sin abrir nada:** baldas vacías en 3D y, sobre la sección por debajo del 15 %, un aviso «📦».
- `app.js` calcula `1 + visto.niveles.camarero`: en un comercio daría `NaN`. Los datos de escena salen de
  `escenaDe(local, stats)`, por negocio.
- `textosResenas.js`: banco de comercio de 20 frases por causa; las de `surtido`, 5 por sección. Los nombres de los autores se comparten.
- Tono: «El pan, a las doce, ya era leyenda», «Tres cajas y una abierta. La otra, de adorno», «Fui a por leche y salí con una vela».

### 8.2 Escenificación (`js/ui/servicioTienda.js`)

Módulo hermano de `servicio.js`; los caminos (`crearCaminos`, `buscar`, `andar`) se extraen a `js/ui/caminos.js`. Mismo contrato:
`crearServicioTienda().actualizar({ local, zonas, analisis, ocupacion, cajeros, reponedores, maxClientes }, dt)`.

- **Cliente:** `entra` → coge cesta → 1–4 paradas en muebles de secciones con género (3–6 s, estira el brazo) → `cola` ante la
  caja con menos gente → `pagando` → `sale` con bolsa. Si una parada está vacía, bocadillo «❓» y sigue.
- **Cajero:** fijo tras su caja; pasa artículos mientras haya alguien pagando.
- **Reponedor:** pase → mueble más vacío con una caja en las manos → coloca (3 s) → vuelve.
- Eventos `entra` y `pago { uid, articulos }`: disparan el cobro flotante y las reseñas de siempre.

Es decoración: no altera la simulación.

### 8.3 Modelos por código (`js/ui/interior3d/modelosComercio.js`)

`construirObjeto(tipo, opciones)` delega aquí si el tipo es de comercio. Opción nueva `llenado` (0..1). Cada modelo de venta
expone `res.genero`: un `InstancedMesh` cuyo `count` sigue al llenado, sin reconstruir el mueble.

| Modelo | Piezas |
|---|---|
| `estanteria`, `estanteria_hogar`, `gondola` | montantes, 4 baldas y 24–60 cajas y botes de colores |
| `nevera`, `congelador` | mueble con cristal translúcido, luz fría y botellas o cajas |
| `expositor_fresco`, `puesto_fruta` | cajones inclinados y esferas de fruta; el puesto, con toldo de rayas (`texturaRayas`) |
| `mesa_bazar`, `puesto_ropa` | mesa con cajas; burro con perchas |
| `caja`, `caja_rapida` | mostrador con cinta, pantalla y número luminoso (verde si está atendida) |
| `caja_auto` | columna con pantalla y bandeja |
| `estanteria_almacen`, `camara_fria` | palés y cajas de cartón según `reservas`; la cámara usa `fridge_A` |
| carro y cesta | los empuja el cliente a partir de la tienda grande; antes, cesta |

Presupuesto: ≤ 600 triángulos por mueble sin género; en calidad `baja`, un tercio de los artículos y como mucho 12 clientes.

**Personajes:** `cajero` y `reponedor` reutilizan los modelos de camarero con chaleco y gorra en vez de bandeja. Poses por código:
escanear, colocar en alto y empujar carro (`walk` con los brazos adelantados).

**Ambiente por categoría:** tienda (madera, suelo de baldosa), mercadillo (lonas y suelo de adoquín en la zona de sala; se siente al
aire libre), tienda grande (techo con carriles de luz), súper (suelo pulido, carteles colgantes por sección, arco de entrada).

### 8.4 Fachada, sonido, minijuegos y 2D

- **Calle:** `construirLocal` se divide en una parte común (muros, rótulo, logo, toldo, luces, pisos, zona de ratón) y `bajoDe(linea)`. La
  tienda lleva cajas de fruta en la puerta; el mercadillo, dos lonas en la acera; la grande, puerta doble; el súper, puerta
  corredera, fila de carros y rótulo ancho. En el escaparate se ven baldas en vez de mesas. `texturaPlacaCategoria` recibe la línea.
- **Aspecto:** se conservan todas las opciones. Los cuatro estilos valen con nombre propio: `taberna` «De toda la vida», `moderno`
  «Moderno», `rustico` «Granja», `japones` «Minimalista». Ids y afinidades sin cambios.
- **Sonido** (`RECETAS`): `escaner` (pitido de 60 ms, máximo uno cada 0,4 s), `caja_registradora`, `carrito`, `camion`, `reponer`.
- **Minijuegos** (`js/ui/minijuegos/`): `reponer` 🥫 (coloca cada producto en su balda antes de que acabe el tiempo, 500), `escaner` 📟
  (pasa los códigos en la zona verde, sin repetir, 500), `fruta` ⚖️ (ajusta el peso pedido, 450), `carritos` 🛒 (encaja la fila de
  carros, 450) y `suelo`, compartido. El test exige que las listas de interfaz y de simulación coincidan: ambas van en el mismo PR.
- **2D:** no se amplía. Debe cargar sin errores: `vistaInterior.js` dibuja los tipos desconocidos como una caja con su icono y
  llama a `servicio.js` con 0 camareros en un comercio (inofensivo). Comprobado en C4 con un script (ver 13.7).
- **Miniaturas:** `herramientas/miniaturas.mjs` genera los 16 PNG nuevos (hechos en la 0.39.1).

---

## 9. Plan por fases

Cada PR sale de `main` y se abre cuando el anterior está mergeado. Los agentes no ejecutan pruebas de navegador ni `npm test`: los
tests se escriben, y las comprobaciones manuales van en la lista de cada PR para el usuario. Las herramientas de equilibrio sí se usan.

| Fase | Contenido | Tamaño | Riesgo | Depende de |
|---|---|---|---|---|
| **C1** Motor por negocio (**hecha**, 0.26.0) | secciones 2.2–2.4; solo restaurante registrado | mediano (≈ 12 ficheros) | **alto**: toca todo el motor | #25 mergeado (recomendado) |
| **C2** Simulación del comercio (**hecha**, 0.30.0) | datos, `negocios/comercio.js`, acciones, misiones, eventos, reseñas, estado v14, equilibrio | **grande** | alto: equilibrio | C1 y #25 |
| **C3** Interfaz | textos, pestañas, Surtido, Local, tutorial, reseñas | mediano | medio | C2 |
| **C4** 3D y sonido (**hecha**, 0.38.0) | modelos, `servicioTienda`, personajes, fachadas | **grande** | medio: rendimiento móvil | C2 (mejor tras C3) |
| **C5** Puerta de entrada (**hecha**: simulación 0.35.0, pantalla de paso 0.39.0) | `destinoPrestigio`, elección de línea, pantalla de paso, diarias al cambiar | pequeño | **alto**: afecta a partidas reales | C3 y C4 |
| **C6** Vida (**hecha**, 0.36.0 y 0.37.0) | bots comerciantes, minijuegos | mediano | medio | C5 |

**Hasta C5 ningún jugador podía llegar al comercio (ya puede, desde la 0.39.0).** C2–C4 se mergearon con la línea oculta y se prueban con el **modo
desarrollador** (Panel → «Ir a un local» → Comercio), que ya juega en una partida aparte. Sustituye al `?comercio=1` del diseño.

### Qué se puede hacer ya, en paralelo y sin esperar al #25

Ficheros nuevos que nadie importa todavía, cada uno en su PR:
- `js/sim/datos/comercio/*.js` con un test de catálogo (ids únicos, coste < precioRef, `multiplicador = floor(precios × cesta / 100)`);
- `js/ui/interior3d/modelosComercio.js` y su página de miniaturas;
- frases de reseña y textos del comercio.

Los minijuegos no: se registran en `js/sim/minijuegos.js`, y sin validación por línea saldrían en un restaurante. **C1 también
debe esperar**: el #25 toca `acciones.js`, `local.js`, `bots.js`, `diarias.js` y `estado.js`, los mismos ficheros.

### «Hecho» y pruebas del usuario

**C1.** Tests escritos: referencias actuales de `determinismo.test.js` **sin tocar un solo valor**; una partida nueva de 10 días
con 5 bots y semillas 1, 7 y 42, con su huella capturada en `main` antes del cambio; una acción con id de otra línea se
rechaza. La salida de `equilibrar-categorias.mjs` es idéntica byte a byte.
*Usuario:* abrir la partida de siempre → mismo dinero y fama; comprar, colocar y vender un mueble; cambiar un precio; visitar a un vecino.

**C2.** Criterios de 4.2; dos tramos dan lo mismo que uno, también cortando antes y después de las 6:00; existencias nunca
negativas ni sobre el tope; una estantería nueva llega vacía; dormir la calle no pierde el camión; migración 13 → 14 sin cambiar
cifras; calle mixta donde los restaurantes dan lo mismo que sin el comercio, **a igual fama de barrio**.
*Usuario:* nada visible; revisar la tabla de días.

**C3.** Ningún «plato», «mesa» o «camarero» en un comercio; ningún `NaN` ni `undefined`.
*Usuario:* con el modo desarrollador: abrir todas las pestañas; dejar una sección sin género y ver el aviso y la reseña; fichar un proveedor;
completar el tutorial; repetir en el móvil.

**C4.** ≥ 30 fps en calidad media con el súper lleno; la 2D carga.
*Usuario:* ver vaciarse y llenarse una balda; colas en dos cajas; reponedores andando; las cuatro fachadas de día y de noche; mover y girar cada mueble.

**C5.** Se conserva todo lo de 7.2; una diaria de plato pendiente se convierte; el servidor rechaza `linea` cuando no toca.
*Usuario:* con copia de la partida: pasar del lujo a la tienda; comprobar estrellas, aspecto y racha; con un amigo, que él siga en su
restaurante y vea la tienda nueva; recargar en los dos lados.

**C6.** *Usuario:* al abrir tienda, dos vecinos se reconvierten en unas horas de juego; jugar cada minijuego con ratón y con dedo.

En cada PR: versión, CHANGELOG y README. En C2 y C5, aviso de **desplegar la función de Supabase antes que la web**.

---

## 10. Riesgos y preguntas

### Riesgos

| Riesgo | Cómo se controla |
|---|---|
| El restaurante cambia una milésima | ganchos `null`, orden de factores intacto, huella capturada antes de C1 |
| Servidor sin desplegar: «Acción desconocida» o estados rechazados | orden de despliegue; adelantar D13/D14 de la fase 6 antes de C5 |
| Espiral de baldas vacías (mucha gente → sin género → fama hundida) | `surtido` en la atracción, `pesoFama` 120, probar barrio ×3 |
| La interfaz supone restaurante en muchos sitios | `paneles.js` y `app.js` son los más acoplados; C3 no se da por hecho sin recorrer todas las pestañas |
| Cambio de línea sin querer | confirmación con lo que se pierde; no se puede deshacer |
| Rendimiento con 144 casillas y género instanciado | presupuestos de 5.3 y 8.3 |

### Preguntas para el usuario

Hay una recomendación para cada una; si no se dice nada, se hace eso.

1. **Al terminar el supermercado**, ¿la persona elige entre volver al restaurante u otra vuelta de comercio, o el ciclo es fijo?
   *Recomendado: elegir.*
2. **El mercadillo**, ¿un local con aire de mercado al aire libre (lonas y adoquín, con puestos también en la acera), o una plaza con
   puestos sueltos y sin paredes? *Recomendado: lo primero; lo segundo necesita otro tipo de plano.*
3. **Los vecinos automáticos**, ¿que dos te sigan y abran tiendas para tener competencia, o que la calle siga siendo de restaurantes?
   *Recomendado: que te sigan dos.*
4. **El paso al comercio es irreversible** y la primera vez es obligatorio al prestigiar desde el lujo. ¿Bien así, o debe poder
   repetirse el restaurante antes de pasar? *Recomendado: obligatorio, como lo planteaste; el lujo se puede seguir jugando
   todo el tiempo que se quiera antes de dar el paso.*

---

## 11. Decisiones tomadas en C2

Versión 0.30.0, estado v14. Los días son de juego (1 día = 30 minutos reales).

### 11.1 Equilibrio medido

Todo sale de ejecutar la simulación con `herramientas/equilibrar-comercio.mjs`: una persona siempre presente que cumple sus diarias y
juega como el «jugador razonable» de `politicas.mjs`, sin mejoras de prestigio, y vecinos que solo dan la fama del barrio.

**Días por categoría, jugador razonable, precios al 100 %, semillas 1–8:**

| Barrio | Tienda | Mercadillo | Tienda grande | Supermercado | Total | Entre semillas |
|---|---:|---:|---:|---:|---:|---:|
| ×1,4 | 3,7 | 9,3 | 14,5 | 21,8 | 49,2 | 45,5–53,6 |
| ×2,2 | 3,6 | 9,0 | 13,2 | 16,8 | 42,5 | 40,5–45,5 |
| ×3 | 3,5 | 8,2 | 12,9 | 16,9 | 41,5 | 39,9–43,8 |
| **Media** | **3,6** | **8,8** | **13,5** | **18,5** | **44,4** | |
| Objetivo | 3,5–4 | 9–10 | 14–15 | 17–19 | 44–47 | |

| Criterio de 4.2 | Resultado |
|---|---|
| Cada categoría a ±15 % del objetivo | Sí en la media. Por barrio solo se sale el súper en ×1,4 (21,8); con más gente todo va algo más deprisa |
| Ninguna semilla atascada; cada categoría más larga que la anterior | Sí |
| El último requisito no siempre es el mismo | **Solo en el mercadillo** (fama, secciones o ingresos). En la tienda siempre son los 12 productos; en la grande y el súper, casi siempre el personal al máximo |
| Cajas y pasillos frenan cada uno ≥ 15 % de los intervalos con cola | **No en la tienda ni en el mercadillo**: siempre las cajas. Tienda grande, pasillos 1–28 %; súper, 67–73 % |
| Precio óptimo entre 95 y 120 % | Sí, 110–120 % |
| Calle mixta 3 + 3 durante 60 días (semillas 1–3) | Nadie en números rojos |
| 6 supermercados al máximo, 6 000 intervalos por debajo de 0,6 s | **No: 0,9 s** (1,3 s antes de optimizar; el restaurante, 0,43 s). Es el peor caso posible |

**Jugador codicioso** (compra siempre lo más barato; semillas 1–3, 80 días): 7,1 / 10,7 / 12,2 días y no termina el súper. En el
restaurante tampoco termina el lujo.

**¿Son decisiones de verdad?** Beneficio diario de un comercio a mitad de categoría al cambiar una sola cosa:

| Cambio | Efecto |
|---|---|
| Sin cajeros | −50 a −80 % |
| Sin reponedores | −30 a −85 % |
| Con la mitad de estanterías de almacén | −2 a −43 % |
| Un cajero o un reponedor de más | −25 a −100 monedas al día: sobra, pero no arruina |

**Fama media** del último día de cada categoría: tienda 2,5–2,9 · mercadillo 2,2–2,9 · tienda grande 2,2–2,8 · súper 2,6–3,5. Con el
barrio ×3 queda por debajo del 2,6 que pedía 4.1; no atasca ninguna misión, porque la fama se cumple al tocarla.

### 11.2 Cambios sobre el diseño

1. **Capacidades un tercio más altas** (estantería 120, nevera 80, almacén 700…): con las del diseño, la fama se hundía cada tarde.
2. **Costes y misiones más exigentes**, y misión nueva `super_ampliacion`: sin ella, el súper se terminaba sin apenas ampliarlo.
3. **Peso del precio al cubo y tolerancias más bajas** (vecino con prisa 110 %, turista 120 %, sibarita 125 %): si no, el precio óptimo
   era el 140–160 %.
4. **Valoración**: base 1,6 y surtido 0,7 (eran 1,5 y 0,6).
5. **`costeSitio` cuenta los pasillos** (0,25 por casilla accesible): si no, `autocolocar` los tapaba.
6. **Inspección de sanidad**: holgura `(1,1 + 3 × cámaras) / muebles fríos`. Con la del diseño, una tienda recién abierta con su nevera
   y sin cámara suspendía siempre.
7. **Escala de estrellas propia** (9 M de céntimos). No cambia nada del restaurante ni de `destinoPrestigio`.
8. **Cuello nuevo, `clientela`**, para cuando no frena nada y lo que falta es gente.
9. **Objetos compartidos**: solo planta, lámpara, maceta y los cinco exclusivos de prestigio.
10. La caché del plano cuenta el **tipo** de cada mueble, y la del pedido, los precios y productos: `reabrir` reutiliza uids.

### 11.3 Cómo queda el estado

- Ninguna acción nueva: `investigarPlato` ficha al proveedor y `fijarPrecio` y `alternarPlato` valen por producto. Cada acción con un
  id de la otra línea se rechaza, en el navegador y en el servidor.
- `historial[].linea` se guarda **solo si no es restaurante**; una entrada sin línea es de restaurante. Así las partidas v13 cargan sin
  un solo cambio salvo el número de versión (el diseño lo escribía en todas).
- Al cambiar de línea, las diarias «Sirve N × plato» sin hacer se convierten en «Atiende a N clientes» y se vacían los contadores por plato.
- **Sabotajes:** los comercios no entran, ni como víctima ni como autor, y no compran defensas; el servidor lo rechaza con su motivo. La
  mala fama ganada antes sigue contando. Ver `docs/sabotaje.md`, sección 16.
- El aviso «servidor sin actualizar» de los sabotajes sale solo con un servidor anterior a la v13, que es el que no los conoce.

### 11.4 Lo que queda para después

- **C3:** pestañas, textos, reseñas y tutorial de comercio. Hoy el modo desarrollador los enseña con textos provisionales.
- **C4:** (hecha, 0.38.0; ver la sección 13).
- **C5:** llegar al comercio al prestigiar (hecho: simulación en la 0.35.0, pantalla de paso en la 0.39.0; secciones 14 y 14.6).
- **C6:** vecinos que se pasan al comercio (`techoBots` incluido; hecho, sección 15) y los cuatro minijuegos propios (sección 16).
- Los pasillos de las dos primeras categorías: su tensión es cajas y género. Si se quiere que el espacio apriete antes, hay que
  tocar el tamaño de la tienda, no los precios.

---

## 12. Decisiones tomadas en C3

Versión 0.33.0. Interfaz del comercio: pestañas, textos, reseñas, eventos, tutorial y la pantalla del paso a otra línea. **Solo UI:** no
se tocó la simulación ni el estado, y el restaurante sale idéntico (se comparó la salida de todas sus pestañas, filtros, tarjeta de
evento y frases de reseña, antes y después, en 168 casos: cero diferencias).

### 12.1 Cómo se reparte el trabajo por línea

- **`T.negocio.<línea>`** (`js/textos.js`) guarda lo propio de cada línea (nombres de pestaña, mejoras compartidas con otro nombre,
  filtros de Muebles, textos de Surtido y Local, causas de reseña, eventos, oficios, «Próxima apertura»…). Lo que falta cae en el
  texto de siempre; el código lo pide con `textosDe(local)` (`js/ui/negocio.js`). Añadir una línea es añadir su bloque.
- **Las pestañas no cambian de id ni de tecla** (`mobiliario`, `menu`…): solo su nombre, su icono y su contenido. El nombre corto del
  móvil de «Tienda» es «Muebles»; el de «Carta» es «Surtido».
- **`modeloComercio.js`** saca de la simulación (`estadisticasLocal`, `cuelloComercio`, `proximoReparto`, `surtidoDelDia`) lo que
  enseñan Surtido y Local, sin HTML: así se prueba sin navegador. `paneles.js` solo lo pinta.
- **`escenaDe(local, stats)`** (`js/ui/escena.js`) da lo que se dibuja dentro: en un restaurante, lo de siempre
  (`camareros`, `cocineros`, `manteles`, con la misma cuenta que tenía `app.js`); en una tienda, `{ cajeros, reponedores, llenado
  por sección (0–1), reservas (0–1) }`, justo lo que lee `vista3d` (C4). `escenaCalleDe` hace lo mismo para la fachada en la calle.
  `app.js` la mezcla con `...escenaDe(visto, sv)`.

### 12.2 Muebles y Surtido

- **Filtros de Muebles:** Venta (los de la tienda que venden una sección), Cajas (las tres clases), Trastienda (los de la zona de
  cocina), Acera (los de la zona de terraza), Decoración (ambiente sin vender ni cobrar), Obras, Equipo, Aspecto y Almacén. Los ids
  `obras`, `equipo`, `estilo`, `almacen` y `decoracion` se conservan; los nuevos son `venta`, `cajas`, `trastienda` y `acera`. Si el
  filtro que había abierto es de la otra línea (se cambió de local), se abre el inicial de la línea (`venta`).
- **Surtido:** una sección tras otra, con la barra de existencias (`aria-valuenow`, no depende del color), «A la venta» con precio,
  coste, margen en % y precio sugerido, y «Proveedores por fichar» con lo que pide cada uno («un mueble de alimentación colocado»,
  «1 × cámara fría»…). **Aviso 📦 por debajo del 15 %** de la capacidad de la sección (`UMBRAL_AVISO_EXISTENCIAS`), con un consejo que
  depende de la causa: trastienda vacía (dice la hora del próximo camión), reponedores lentos o poco sitio.
- **Los controles son los de siempre** (`data-alternar`, `data-precio`, `investigarPlato`): ninguna acción nueva.
- **Mejoras compartidas con otro nombre:** `ampliacion` («Ampliar la tienda») y `terraza` («Permiso de puesto en la acera»). Se
  dejan en `T.negocio.comercio.mejoras` y `tarjetaMejora` las pide con `datosMejora(id, local)`; no se tocó `datos/mejoras.js`.
- **Aspecto:** los uniformes se llaman «Uniforme de cajero» (campo `uniformeSala`) y «de reponedor» (`uniformeCocina`); el estilo
  `taberna` se enseña como «De toda la vida» (los ids no cambian) y «gusta más a» usa los perfiles de tienda.

### 12.3 Local, Calle y Opiniones

- **Local:** los cuatro límites (`cajas`, `pasillos`, `reposicion`, `trastienda`; `frena` es el de `PARTES_COMERCIO` que topa),
  `cuelloComercio` en una frase con su consejo (incluida «falta clientela»), «Próximo camión a las HH:MM» (`proximoReparto`, minuto
  del día = (intervalo mod 288) × 5), las existencias de cada sección, y «Lo que se encuentra» (`surtidoDelDia` de hoy y de ayer y
  `records.mejorSurtido`).
- **Sabotajes y vecindad:** `seccionSeguridad`, el botón «Gastar una broma» de la pestaña Calle y `panelSabotajes.puedeOfrecer` ahora
  respetan `admiteSabotajes` (la del local propio y la del vecino). Hasta C3 eran solo la sim y `vecinoValido` quienes lo impedían.
- **Calle:** las tiendas llevan la etiqueta «🛒 Comercio» (el restaurante no cambia ni un espacio) y sus novedades hablan de puestos
  en la acera, de ampliar la tienda y de proveedores. Al visitar una tienda se ve entera y el aviso lleva su etiqueta de línea.
- **Reseñas:** no guardan la línea; la interfaz la toma del local de quien las lee (`textoResena(r, linea)`; sin línea, el
  restaurante, así que los tests de siempre no cambian). Bancos de tienda en `textosResenas.js`: **20 frases por causa** (`precio`,
  `espera`, `agobio`, `calidad`, `gracia`, `todoBien`), **5 por sección** en `surtido` (más 10 generales para cuando la reseña no
  trae sección o trae una desconocida), 16 «normales» y las cortas de la 3D. Los autores (`NOMBRES`) son los mismos. En Opiniones, el
  consejo de surtido dice la sección de la que más se quejan (`seccionMasEchada`).
- **Eventos:** `T.negocio.comercio.eventos` sustituye nombre, descripción y consejo; el crítico es la «Prensa del barrio». La frase
  de «cómo te afecta» se calcula con el análisis de la tienda (bebidas y congelados para el fútbol y el calor, `parteAcera` para la
  lluvia, `holguraSanidad` para la inspección). «Mientras no estabas» dice «Lo más vendido… unidades».

### 12.4 Tutorial de la tienda

- `PASOS_COMERCIO`: `seccion` (más de 2 muebles de venta; la tienda abre con 2), `caja` (más de 1 caja), `reponedor` (nivel ≥ 1) y
  `proveedor` (más productos fichados que los iniciales). El resaltado admite una lista de selectores (la compra y, si no está
  abierto su filtro, el chip del filtro).
- Clave **`la-calle:tutorial-comercio`**, nueva; la de siempre (`la-calle:tutorial`) no se toca. Una tienda **no se salta el
  tutorial** por «partida avanzada»: siempre es nueva. En el modo desarrollador el progreso va en memoria (`PERFIL_COMERCIO_PRUEBA`),
  así que probarlo no gasta el de verdad, y el restaurante de pruebas no enseña ninguno.

### 12.5 La pantalla del paso

- `abrirPasoALinea({ origen, destino, prueba, alConfirmar, alCerrar })` (`js/ui/pasoALinea.js`) abre un `<dialog>` creado desde JS
  (no se tocó `index.html`) y devuelve una promesa con `'confirmar'` o `'cancelar'`. `origen` es el local que se cierra y `destino`
  `{ linea, categoria }` (la forma de `destinoPrestigio`). `modeloPasoALinea` y `htmlPasoALinea` no usan el DOM.
- Enseña la persiana, el cartel «Próxima apertura» con el nombre del local, dos columnas (te llevas / dejas atrás; la lista es la
  de 7.2 y 7.3), la nota de los uniformes (camareros → cajeros, cocineros → reponedores), las estrellas de hoy
  (`estrellasPorPrestigio`) y las de esperar 4, 8 o 16 días más: `floor(base + √((ingresos + días × lo de un día) / escala) + fama +
  reseñas)` con tope, tomando como «un día» lo de ayer (o de hoy). Sin ventas aún, lo dice en vez de inventar.
- **Teclado y móvil:** el foco empieza en «Todavía no», Tab recorre los botones (≥ 44 px), Esc cierra sin confirmar (no mientras baja la
  persiana); con `prefers-reduced-motion` la persiana no se anima.
- **Conectada en la 0.39.0** (sección 14.6): `pedirPrestigio` la abre con `destinoPrestigio(local)`, `elegir` y `estilo`, y `alConfirmar`
  ejecuta `prestigiar`. Desde Panel → Prestigio del modo desarrollador se sigue abriendo con `prueba: true` (avisa de que no cambia nada).

### 12.6 Lo que no se tocó y lo que queda

- **2D:** `vistaInterior.js` dibuja los muebles desconocidos como una caja gris (sin su icono) y `servicio.js` no peta con el
  análisis de una tienda (`mesas: []`); no se ampliaron, por la regla de solo 3D.
- **Sin textos de tienda en la 0.33.0** (hechos en la 0.39.0, 14.6): las franjas del reloj («🍽️ Comidas», «🧁 Meriendas») y los textos del
  diálogo de prestigio, que hablaba de «un bar».
- **Pendiente de comprobar con el navegador** (nadie lo ha abierto): el aspecto de la barra de existencias, el diálogo del paso y
  el resaltado del tutorial en móvil.

---

## 13. Decisiones tomadas en C4

Todo lo de esta sección es 3D, sonido y escenificación: no se ha tocado `js/sim` ni la 2D. Ningún jugador llega aún al comercio (C5).

### 13.1 Qué hay y dónde

| Pieza | Fichero |
|---|---|
| Caminos compartidos (`crearCaminos`, `buscar`, `andar`…), sin cambiar el restaurante | `js/ui/caminos.js` (`servicio.js` los reexporta) |
| Cliente, cajero y reponedor | `js/ui/servicioTienda.js` |
| Los 16 muebles, carro, cesta, bolsa y caja de cartón | `js/ui/interior3d/modelosComercio.js` |
| Ambiente de cada categoría | `js/ui/interior3d/ambienteComercio.js` |
| Roles `cajero` y `reponedor` y poses `escanear`, `buscar`, `colocar` y `empujar` | `personajes.js` (`animarPose`) y `personajesModelo.js` (`poseModelo`) |
| Texturas nuevas: baldosa, adoquín, pulido, cartel de ofertas, cartel de sección, burbuja con icono | `interior3d/texturas.js` |
| Interior: rama de comercio | `interior3d/vista3d.js` (`actualizarTienda`, `sucesoTienda`) |
| Fachada, acera y placa | `calle3d/vistaCalle3d.js` y `calle3d/texturasCalle.js` |
| Sonidos `escaner`, `caja_registradora`, `carrito`, `camion`, `reponer` | `js/ui/sonido.js` |
| Pruebas | `tests/comercio3d.test.js` |

### 13.2 Cómo se hacen los modelos

- Cada mueble se ensambla **una vez por tipo y calidad**: las piezas del mismo material se funden en una sola geometría (una llamada
  de dibujo por material) y se guarda como plantilla; cada mueble de la escena es una copia que **comparte geometrías y materiales**.
  El único coste propio de cada mueble es su género: un `InstancedMesh` con un orden de desaparición al azar (semilla = uid del
  mueble), así que un estante que se vacía no pierde siempre lo mismo. `dispose()` libera solo ese `InstancedMesh`. La cámara fría,
  que puede usar el modelo cargado `fridge_A`, no se guarda: se rehace en cada construcción y libera su geometría.
- `construirObjeto(tipo, { llenado, calidad, atendida, uid })` delega aquí si el tipo es de comercio; los de restaurante no cambian
  (un test de `construirObjeto('mesa_2')` lo vigila). Devuelve lo de siempre (`grupo`, `asientos: []`, `alturaMesa: null`, `llamas: []`,
  `luz: null`) más `genero`, `seccion`, `fijarLlenado(f)`, `fijarAtendida(bool)`, `esCaja`, `triangulos` y `dispose()`.
- **`llenado` por mueble** = existencias de su sección entre lo que cabe (`escena.js`); la estantería de almacén usa `reservas`. Todos los
  muebles de una sección se ven igual de llenos: el género es de la sección, no del mueble. La vista suaviza el cambio (≈ 1 s) para que
  una balda no «salte» al repartirse el camión.
- **Calidad:** `baja` = un tercio del género y 12 clientes como mucho; `media` = todo el género y 28 clientes; `alta` = lo mismo que
  media y 48 clientes (el género ya está lleno en media: no se inventa más). `CALIDADES.clientesTienda` lo recoge.
- El indicador de las cajas (verde atendida, roja sin cajero; la de autoservicio, siempre verde) cambia de material, no de geometría.

### 13.3 Medidas (script de Node, no navegador)

Triángulos de la estructura de cada mueble, sin género: estantería 156, nevera 168, expositor 216, estantería de hogar 156, mesa de bazar 96,
congelador 132, góndola 204, caja 156, caja rápida 192, autoservicio 96, cartel 50, degustación 232, almacén 156, cámara fría 104, puesto de
fruta 240, puesto de ropa 132. **Todos por debajo de 600** (el mayor, 240). Con todo el género a la vista, el que más suma es el
expositor de frescos con unos 1 080 triángulos de género. Un mueble son de 3 a 14 mallas (una por material).

| Objeto | Triángulos | Mallas |
|---|---|---|
| carro / cesta / bolsa / caja de cartón | 144 / 96 / 60 / 36 | 3 / 2 / 3 / 2 |
| cliente, cajero y reponedor chibi (respaldo) | 1 250 – 1 340 | 11 – 15 |
| ambiente: tienda / mercadillo / grande / súper | 72 / 74 / 72 / 168 | 6 / 5 / 6 / 17 |

Llamadas de dibujo teóricas de un súper lleno en calidad media (una por malla, sin contar sombras): ≈ 12 muebles de venta × 6 + 3 cajas × 12 +
2 almacenes × 4 + 17 de ambiente + 25 de muros y suelos + 2 por cada persona con modelo (28 clientes + 2 cajeros + 2 reponedores ≈ 64) → **≈ 250**.
Con la calidad baja (chibi de código, 12 clientes) salen del orden de 250 también, porque cada persona tiene 11 – 15 mallas pero hay menos
gente. **No se ha medido en un navegador**: los 30 fps son lo primero que hay que comprobar (lista del PR).

### 13.4 Escenificación (`servicioTienda.js`)

- Mismo contrato que el del restaurante: `actualizar({ local, zonas, analisis, ocupacion, cajeros, reponedores, maxClientes, llenado }, dt)`
  y es solo decoración (lee `analisis.puestos`, `ocupacion` y `local.existencias`; no escribe nada).
- **Aforo visual** = `max(4, libresAccesibles / 3)` acotado por `maxClientes` (12 / 28 / 48 según calidad). Llegan nuevos mientras haya
  menos que `ocupacion × aforo`; el que paga se va, así que el número oscila alrededor de ese objetivo. Al abrir la vista, el 70 % ya está dentro.
- **Cliente:** entra por la puerta, coge cesta (tienda y mercadillo) o carro (tienda grande y súper), 1 – 4 paradas de 3 – 6 s, cola en la
  caja atendida con menos gente (la caja rápida solo para quien lleva 3 artículos o menos), paga (0,55 s por artículo, entre 1,2 y 4 s) y
  se va con bolsa. Una parada en una sección sin género da «❓» durante 1,8 s y no suma artículo; si no lleva ninguno, no hay `pago`.
- **Cajas:** la casilla de los clientes es la de delante (o, si no, al lado o detrás) y el cajero se coloca en la que quede, preferentemente
  detrás. Las cajas atendidas son las primeras `cajeros` (los cuenta `escena.js`: las cajas en marcha, con el dueño incluido); las de
  autoservicio no llevan cajero. Una caja arrinconada puede quedarse sin sitio para su cajero: se usa igual, solo que sin persona.
- **Reponedor:** espera en el pase, va al mueble de venta más vacío (por debajo del 85 % de su sección) al que no vaya otro, coloca 3 s con
  la caja en las manos y vuelve. La trastienda no tiene caminos (zona sin mapa libre): **recoge la caja en el pase**, no dentro.
  Cuando termina de colocar emite `reponer`; el llenado real sigue saliendo de las existencias, no de este gesto.
- **Eventos:** `entra`, `pago { uid (de la caja), articulos }`, `escaner` (uno por artículo), `reponer` y `carrito`. La vista los convierte en
  sonidos: `pago` → `caja_registradora` y el cobro flotante con monedas y reseña de siempre (una por cliente, no por artículo).
- **Camión:** el sonido sale en la UI al cambiar `local.reparto` (el turno del último reparto) a un valor mayor; no se toca `js/sim`. Al
  entrar en el local por primera vez no suena.
- «📦» sobre cada mueble de venta cuya sección baja del 15 % (`UMBRAL_POCO_GENERO`).

### 13.5 Interior por categoría

Suelo de la sala: baldosa (tienda y tienda grande), adoquín (mercadillo) y pulido (súper). Encima: tienda, zócalo de madera y felpudo;
mercadillo, dos lonas de rayas inclinadas en las paredes que no tapan la vista y dos cuerdas de banderines (una sola malla con color por
vértice); tienda grande, carriles con tira de luz **sin techo** (un techo taparía el diorama: los carriles bajan a la altura del muro);
súper, zócalo gris, arco de entrada con rótulo luminoso y un cartel colgante por sección (billboard: se lee con cualquier giro de la
cámara). En `baja`, la mitad de carriles y una sola cuerda de banderines. El ambiente del restaurante no se dibuja en un comercio.

### 13.6 Calle

`construirLocal` queda con la parte común y dos funciones nuevas que cuelgan de la línea: `construirBaldas` (escaparate con baldas, género
instanciado y clientes de pie) y `construirAcera` (cajones de fruta, lonas o fila de carros). La puerta cambia de anchura con la categoría
(0,45 / 0,45 / 0,7 / 0,8 de media anchura; el escaparate se estrecha lo mismo) y es sencilla, doble o corredera de cristal. El rótulo del
súper es más alto y ancho. El género del escaparate baja con las existencias **sin reconstruir la calle** (cambia el `count` de la malla
cada fotograma), así que `firmaDe` solo añade la línea y los carritos. `texturaPlacaCategoria(categoria, linea)`: paleta propia, una
bolsa de la compra y de 1 a 4 estrellas. Las molduras doradas y los faroles (restaurante de categoría alta) no se dibujan en un comercio.
La capa de sabotajes sigue leyendo `fachada`; en un comercio `mesas` son las baldas del escaparate.

Los nombres de estilo por línea («De toda la vida», «Moderno», «Granja», «Minimalista») ya los puso C3 en `textos.js` (`estilos`) y
`js/ui/negocio.js` (`nombreEstilo`); C4 no añadió nada. Ids sin cambios.

### 13.7 Cómo se ha comprobado (sin navegador)

- `tests/comercio3d.test.js` (se ejecuta con el resto): presupuesto de triángulos por mueble y calidad, `count` del género según el
  llenado, un tercio en `baja`, geometría compartida entre muebles iguales, ambientes, poses, servicio con 0 y con muchos clientes
  (eventos `entra`, `pago`, `escaner`, `reponer`; tope de 12 con calidad baja; nadie paga sin género; sin cajero no se cobra) y los
  caminos del restaurante tal cual (`servicio.test.js` sigue igual). Se pasó con un lanzador propio de Node, no con `node --test`.
- Un script de Node que dibuja con la 2D `vistaInterior.js` y `vistaCalle.js` un comercio con todos los muebles nuevos: carga y dibuja sin errores.
- `vista3d.js` y `vistaCalle3d.js` solo se han podido **cargar** (sintaxis e importaciones), no ejecutar: hacen falta WebGL y un
  navegador. Ahí está el riesgo de esta fase.

### 13.8 Modo desarrollador

Sección «Clientes y estadísticas» → «Vista 3D del comercio»: llenado de las baldas fijo al 0 / 50 / 100 % (o el real) y el ambiente de
cada una de las cuatro categorías a la fuerza, sin tocar las existencias ni la partida (`vista3d.forzarLlenado` y `forzarAmbiente`).

### 13.9 Lo que queda

- Medir fps y llamadas de dibujo en un móvil real; si no llega, bajar `clientesTienda` de `media` (28 → 20) o fundir las mallas de los
  carriles y los banderines.
- Un camión en la calle: hoy solo suena (`camion`); no hay modelo de furgoneta de reparto delante de la tienda.
- Miniaturas de los 16 muebles: hechas en la 0.39.1 (`herramientas/miniaturas.mjs`).

---

## 14. Decisiones tomadas en C5

Versión 0.35.0: la puerta de entrada en la simulación y en el servidor. Sin versión nueva del estado (sigue en v14) ni migraciones.
La interfaz (la pantalla de paso en vez del diálogo de siempre) llegó en la 0.39.0: sección 14.6.

### 14.1 Reglas

- `destinoPrestigio(local, elegida = null)` → `{ linea, categoria: 0 }`. Hasta terminar el comercio una vez, siempre la tienda de barrio,
  también para quien ya prestigió con la 0.21 y va por otra vuelta de restaurante. Después, la línea elegida o, sin elegir, la otra.
- `lineaCompletada(local, linea)` sale del historial (una entrada con `estrellas` y esa `linea`; sin `linea`, restaurante) o del
  propio local si ya puede prestigiar. Traspasar no cuenta.
- `prestigiar { estilo?, linea? }`. Con `linea` presente se rechaza «Esa línea de negocio no existe.» o, si no toca elegir, «Todavía no
  puedes elegir: tu próximo negocio será una tienda de barrio.», **aunque pida justo el comercio**. La interfaz solo debe mandarla si
  `puedeElegirLinea(local)`. Navegador y servidor usan la misma función: `servidor/sync.js` no ha cambiado.
- Conservar, perder, estrellas por línea, uniformes, diarias e `historial[].linea` ya estaban en `reabrir` desde C2 (11.3): se han
  repasado con la tabla de 7.2 y tienen ahora sus tests. Una diaria de plato **ya hecha** se queda como está, para poder cobrarla.
- **Novedad:** `{ tipo: 'prestigio', id: línea nueva, nivel, de? }`. `de` es la línea que se deja y solo se guarda si cambia;
  `textoCambioDeLinea` la convierte en «Marta cierra su restaurante de lujo y abre una tienda de barrio 🏪.».

### 14.2 Lo que no estaba en el diseño

- **Las alianzas se cierran al pasar a un comercio**, y también las propuestas hechas y recibidas (`cerrarTratos`, `vecinos.js`). Los
  comercios no tienen «Buen vecino»: sin esto, el aliado no podría romper la alianza ni tener otra durante todo el comercio. Nadie se queda con espera.
- `textosMejoraPrestigio(id, linea)`: en un comercio, «Propinas» se llama «Clientes generosos» y el recetario, «Agenda de contactos».
  Mismo efecto y mismas cifras. La interfaz lo usa desde la 0.39.0 (14.6).
- Modo desarrollador → Prestigio: tres botones que dejan la partida lista para prestigiar (primer lujo, lujo con el comercio hecho y supermercado).

### 14.3 La carrera entera, medida

`node herramientas/equilibrar-carrera.mjs 1,2,3 0` (y `8`): jugador razonable siempre presente, 5 vecinos (con los dos que se pasan al
comercio), cobrando sus misiones diarias y gastando las estrellas según las gana. Semillas 1–3; «espera» son los días que sigue en la última
categoría tras cumplir sus misiones.

| Espera | Negocio | Abre con | Barrio | Días | Ingresos | Estrellas |
|---|---|---:|---|---:|---:|---:|
| 0 | 1.º restaurante | 20 | ×1 | 48,4–50,5 | 665 000–714 000 | 9 |
| 0 | 2.º comercio | 20 | ×3,3–3,7 | 30,4–31,1 | 1,55–1,66 M | 9–10 |
| 0 | 3.º restaurante | 70 | ×3,4 | 43,2–45,1 | 604 000–653 000 | 8–9 |
| 8 | 1.º restaurante | 20 | ×1 | 48,4–50,5 | 1,20–1,26 M | 12 |
| 8 | 2.º comercio | 20 | ×3,7–4,0 | 30,0–30,5 | 4,58–4,72 M | 13 |
| 8 | 3.º restaurante | 170 | ×4,1 | 46,5–48,1 | 1,13–1,17 M | 13 |

- **Las dos escalas de estrellas quedan a la par:** 9–10 sin esperar y 12–13 esperando 8 días, sea cual sea la línea. No se tocan.
- **El comercio dura un tercio menos que el restaurante** (30 días; en 11.1, sin prestigio y con un barrio menos crecido, 44): llega con
  el árbol empezado y la calle ya famosa. Se deja así: es una línea nueva y el jugador real está menos presente. Si se quisiera alargar,
  habría que tocar las misiones del súper, no las estrellas.
- **Elegir otra vez comercio** (`LINEAS=-,comercio`, semilla 1): 28,0 días y 10 estrellas, así que da más estrellas por día que volver al
  restaurante (45,1 y 9). Es el punto que hay que vigilar.
- Se abre siempre con 20 monedas más los «Ahorros», que se notan en el negocio siguiente a comprarlos.

### 14.4 Huellas

Contra la 0.32.0, con solo los cambios de C5:

- **Un restaurante que no prestigia, idéntico**, igual que todos los `servidor`, `sabotajes-*`, `vecinos-*`, `migracion` y `comercio-*`.
- **De restaurante a restaurante, idéntico:** `otra-vuelta-s1` (nuevo, vale para cualquier versión) juega del bar al lujo con el comercio ya
  en el historial, elige restaurante y sigue 20 días. `acciones` pide ahora también `linea: 'restaurante'` con ese historial, así que su
  valor de referencia cambia una vez, pero coincide entre el código de antes y el de después.
- **Cambian `carrera-s1`, `-s2` y `-s3`, por diseño:** prestigian desde su primer lujo y antes iban al bar. Son iguales observación a
  observación hasta ese prestigio.
- Nuevos: `puerta-motor` (la carrera entera, con las elecciones que no valen) y `puerta-servidor` (tres personas que cruzan la puerta varias
  veces, con bromas, alianzas y ausencias). Con código anterior salen «no aplicable».

### 14.5 Lo que queda

- ~~Conectar `abrirPasoALinea` en `pedirPrestigio`~~: hecho en la 0.39.0 (14.6).
- **Desplegar la función de Supabase antes que la web.** Un servidor anterior abriría un bar donde el navegador abre una tienda.
- Ni los tests ni el navegador se han ejecutado (regla del proyecto).

### 14.6 La puerta en la interfaz (C5, 0.39.0)

Versión 0.39.0. Solo interfaz: ni `js/sim` ni `servidor/` han cambiado, así que ninguna huella del motor se mueve.

- **`pedirPrestigio` (`js/ui/app.js`) abre `abrirPasoALinea`** con `destino: destinoPrestigio(local)`, `elegir: true` y `estilo: true`. Al
  confirmar (tras bajar la persiana) ejecuta `accionPrestigio(local(), elegido)`, y la UI se rehace sola como con cualquier otra acción (pestañas,
  vista 3D y tutorial de la línea nueva; el de la tienda sale la primera vez por su clave `la-calle:tutorial-comercio`). Un guardia
  (`pasoAbierto`) evita abrir dos a la vez. El diálogo antiguo `#prestigio` se quitó de `index.html`.
- **Elección de línea** (`opcionesDeLinea(origen)`, `js/ui/pasoALinea.js`): solo si `puedeElegirLinea`. Dos radios («Volver a la hostelería» y
  «Otra vuelta al comercio»; desde un restaurante, «Otra vuelta a la hostelería» y «Volver al comercio»), con la **otra línea marcada** y el
  detalle («Abres una tienda de barrio 🏪»). Son radios nativos: Tab entra en el grupo, las flechas cambian, Esc cierra. Al cambiar la
  elección la pantalla se rehace con ese negocio (título, uniformes, nombres del estilo) sin mover el foco. Elegir la misma línea
  enseña «Es otro negocio de la misma línea».
- **`lineaAMandar(origen, elegida)` / `accionPrestigio(origen, { estilo, linea })`**: `linea` se manda **solo si toca elegir**; si no, la acción
  es la de siempre (`{ tipo: 'prestigiar', estilo }`), que es lo único que acepta la simulación. Aunque la pantalla leyera una línea, no se manda.
- **Estilo:** el del diálogo antiguo (mismas cuatro opciones, mismo valor por defecto: el estilo de ahora) vive en la pantalla de paso
  (`datosEstilos` / `htmlEstilos`); el traspaso de categoría usa el mismo HTML con el `name="estilo"` de siempre. En una tienda los
  estilos llevan sus nombres («De toda la vida», «Granja»…) y «gusta más a» usa los perfiles de esa línea. Los radios de la pantalla de
  paso se llaman `paso-linea` y `paso-estilo` para no mezclarse con los de otros diálogos.
- **Modo desarrollador:** `probarPaso` sigue abriéndola con `prueba: true`, sin elección ni estilo y sin hacer nada.
- **La pestaña Misiones del último nivel** (`anuncioPrestigio(local)`): sin elección dice «Cerrar el restaurante y abrir una tienda» (botón, y la nota
  «Vas a abrir una tienda de barrio 🏪»); con elección (comercio terminado, o dentro del comercio), «Abrir un nuevo negocio» y «eliges si
  vuelves a la hostelería o das otra vuelta al comercio». Debajo, las estrellas de hoy y esperando 4, 8 o 16 días (`esperaEstrellas`, la misma
  cuenta de la pantalla). Antes del último nivel, `T.prestigio.antesDelUltimo(ultimo, plan)` con el mismo plan (ya no promete «volver a empezar desde un bar»).
- **Textos con el destino real:** `categoriaConArticulo` (`js/ui/negocio.js`) con el género de las nueve categorías (`T.generoCategoria`) para
  «vuelves a empezar en la tienda de barrio» / «en el bar de barrio». Las mejoras de prestigio usan `textosMejoraPrestigio(id, línea)` en la
  tarjeta y en el aviso de compra; `textoValorPrestigio(id, v, línea)` ya no habla de bares ni de guiso de lentejas en una tienda.
- **Franjas del reloj** (`T.negocio.comercio.franjas`, `nombreFranja`): noche · primera hora · entre horas · mediodía · tarde · última hora (doc 3.3).
  Las claves de franja no cambian; el restaurante sigue leyendo `T.franjas`.
- **Novedades de la calle** (`iconoNovedad`): 🛒 o 🍽️ delante de la novedad cuando un vecino cambia de línea (`tipo: 'prestigio'` con `de`, o el
  `tipo: 'linea'` de los vecinos automáticos), en la lista de la pestaña Calle y en el registro. La etiqueta de línea de la Calle ya existía
  (`etiquetaLinea`, solo en tiendas).
- **Pantalla alta:** el cuerpo de la pantalla de paso se desplaza (`.paso-cuerpo`) y la persiana cubre el diálogo entero; antes, con la
  elección y el estilo, el botón podía quedar fuera en un móvil bajo.
- **Tests (sin ejecutar con el ejecutor del proyecto):** `tests/pasoLinea.test.js` (14: qué se ofrece y qué se manda, las cuatro transiciones, el anuncio de
  Misiones, mejoras por línea, franjas, géneros, novedades); se comprobaron con un script de Node fuera del repositorio.

**Lo que queda (ideas):** una tercera línea (floristería, carnicería…) en el hueco de `LINEAS`; la furgoneta de reparto visible en la calle;
medir fps en un móvil real y una pasada con navegador por la pantalla de paso y las pestañas del comercio; y si el comercio dura demasiado
poco (30 días frente a 45 del restaurante), alargar las misiones del supermercado.

---

## 15. Decisiones tomadas en C6a

Versión 0.36.0. Vecinos comerciantes: `js/sim/bots.js` (cuándo se pasan, techo), `js/sim/botsComercio.js` (qué compran) y
`js/sim/datos/comercio/bots.js` (estrategias y nombres). Solo simulación, más el texto de la novedad en `js/ui/paneles.js`. No sube la versión
del estado: lo único nuevo es un tipo de entrada en el registro de la calle.

### 15.1 El traspaso

- `aprendizDeTendero(estado)` dice a quién le toca y `pasarAlComercio(estado, k)` lo hace, en el turno de ese vecino. Cada uno decide una
  vez por hora de juego, así que los dos se pasan en un par de horas.
- **Nombre y estrategia** salen de la semilla de la calle con un hash, sin gastar del generador. Se salta lo que ya use alguien en la
  calle, personas incluidas.
- Usa el mismo `reabrir` que el prestigio: caja inicial, cero compras, cifras a cero e historial con lo que fue. No da estrellas.
- **Novedad:** `{ tipo: 'linea', id: 'comercio', antes: 'Casa Paqui' }`. Las novedades antiguas de ese local reciben `nombre` con el de
  entonces; si no, «Casa Paqui estrena croquetas» pasaría a decir el nombre de la tienda.
- Si un amigo se une y ocupa el hueco de una tienda automática, otro vecino toma el relevo.
- **No vuelve atrás.** Si no queda ninguna persona en el comercio, su techo pasa a ser el de todas las personas.

### 15.2 Qué compran

El criterio del restaurante no servía: las tiendas se quedaban en la categoría 0, llenas de macetas y sin sitio para la segunda caja
(ganaban el 1–2 % que el jugador). `comprarComoTendero` hace lo siguiente:

- Ordena por lo que piden las misiones, lo que frena la tienda y los pesos de la estrategia, y **ahorra** para lo mejor si está cerca.
- Deja libre el sitio de los muebles de misión y, si no caben, vende adornos o muebles repetidos.
- Mientras quede algo que comprar para las misiones, lo demás solo puede usar el 80 % del techo de inversión.
- Si solo falta la fama, se vuelca en lo que luce.

**`descuento` no vende todo al 88 %**, como decía la 6.2. Con todo rebajado no tenía margen para crecer: en 60 días ganaba entre el 10 y el 37 %
que el jugador, según los pesos. Ahora solo rebaja *Básicos* (88) y el resto va al 100; sigue siendo la más barata en lo que más se compra.

### 15.3 Equilibrio medido

Una persona con política `razonable` en comercio y cinco vecinos, 60 días, semillas 1–8 (barrio crecido, 2,2). Cada calle tiene dos de
las tres estrategias. Ingresos en 60 días respecto a los de la persona:

| Estrategia | Calles | Ingresos |
|---|---|---|
| `de_todo` | 8 | 0,99 – 1,18 (media 1,08) |
| `ultramarinos` | 4 | 0,91 – 0,99 (media 0,94) |
| `descuento` | 4 | 0,79 – 1,12 (media 0,94) |

- Todas dentro del ±25 %, sin un día en rojo ni con pérdidas, y las 16 tiendas llegan a supermercado.
- **No barren a la persona:** en las ocho calles gana entre un 1 % menos y un 21 % más que con los cinco vecinos en restaurantes.
- El ±25 % es del total. Por tramos de diez días hay picos (hasta 2,8 veces) porque cada uno cambia de categoría en un día distinto.

### 15.4 El restaurante no cambia

Con el código de C2 más solo los ficheros de C6a, `herramientas/huella-motor.mjs` da las mismas huellas en todos los escenarios sin
personas en el comercio. Cambian a propósito los que tienen una tienda y vecinos automáticos. Escenarios nuevos: `bots-comercio-motor` y
`bots-comercio-servidor`.

---

## 16. Decisiones tomadas en C6b

Versión 0.37.0. Los cuatro minijuegos propios del comercio. Ninguna acción nueva, ningún cambio de estado ni de migraciones: solo
cuatro ids nuevos en `cobrarMinijuego`.

### 16.1 Registro y validación

- `js/sim/minijuegos.js`: `reponer` (500), `escaner` (500), `fruta` (450) y `carritos` (450) entran en `MINIJUEGOS`; `IDS_MINIJUEGOS`
  sigue siendo «todos los ids» y `MINIJUEGOS_PROPIOS_COMERCIO` lista los cuatro. `idsMinijuegos` del comercio pasa de `['suelo']` a
  `['suelo', 'reponer', 'escaner', 'fruta', 'carritos']`; el del restaurante no cambia.
- `cobrarMinijuego` no cambió una línea: ya validaba con `datosNegocio(local).idsMinijuegos`. El efecto es el pedido: el restaurante
  rechaza los cuatro («Ese minijuego no existe.») y la tienda rechaza los cinco del restaurante; `suelo` vale en las dos. Igual en el
  navegador y en el servidor (es la misma función). El cupo diario (4 al día) y la espera (30 intervalos) siguen siendo de la persona y
  comunes a todos los juegos.
- **Huella del motor:** `herramientas/huella-motor.mjs` elegía el minijuego de las acciones al azar entre `IDS_MINIJUEGOS`; con diez
  ids en vez de seis, los escenarios `acciones` y `comercio-acciones` habrían cambiado sin que cambiara el restaurante. Ahora eligen entre
  los seis de siempre (`MINIJUEGOS_BASE`). El escenario nuevo `minijuegos-comercio` cobra todos los ids, buenos y malos, en un
  restaurante y en una tienda de la misma calle (sale «no aplicable» con código anterior).
- `tests/negocios.test.js` comparaba `idsMinijuegos` del restaurante con `IDS_MINIJUEGOS`; ahora con los que no son propios del comercio.

### 16.2 Los cuatro, en una línea cada uno

Todos siguen el contrato de `js/ui/minijuegos/ayudas.js`: `iniciar(contenedor, { terminar, tactil, sonido }) → { destruir() }` y
`terminar('perfecto' | 'bien' | 'fallo')` una sola vez. **El contrato real usa «fallo»** (el encargo decía «fatal»): un fallo no
cobra y deja reintentar. Como los de bolita existentes, **no guardan ni retoman** (eso solo lo hacen los arreglos de sabotaje). La lógica
está aparte, sin DOM, en `<id>Logica.js`, con `DIFICULTAD` congelada para retocar tras probar a mano y `crearJuego({ semilla })`
determinista por semilla (la interfaz le da una al azar).

| Juego | Qué hay que hacer | Perfecto | Fallo | Teclado |
|---|---|---|---|---|
| 🥫 `reponer` | 12 productos a su balda (4 baldas de las 6 secciones, 3 productos por balda); un error devuelve el producto y quita 2,5 s | ≤ 1 error y ≥ 8 s de sobra | se acaba el tiempo (28 s, corre desde la primera pulsación) | 1–4; flechas/WASD mueven la selección y Espacio/Intro colocan |
| 📟 `escaner` | 10 artículos en la cinta; pulsar una vez por artículo con su código en la zona verde (el 18 % de la cinta, un 25 % más con el dedo); a veces dos casi pegados | ≤ 1 fallo | más de 3 fallos (zona vacía, repetido o artículo que se cuela) | Espacio/Intro |
| ⚖️ `fruta` | 3 pedidos de 300–1600 g; toque = ±5 g, mantener acelera de 40 a 330 g/s en 1,5 s tras 0,3 s; margen ±25 g y 2 entregas por cliente | los tres a ±8 g y a la primera | 16 s sin servir o segundo fallo de un cliente | ↑/→/W/D echan, ↓/←/S/A quitan, Espacio/Intro entregan |
| 🛒 `carritos` | puzle de empujar 3 carros hasta la fila de huecos (cuadrícula 7×5, 4 obstáculos); siempre resoluble | ≤ 55 s y sin reiniciar | 120 s (corre desde el primer paso) | flechas/WASD (repite al mantener), Retroceso/Z deshace, R reinicia |

- **Accesibilidad:** las cuatro se juegan solo con teclado, con ratón y con el dedo (botones de al menos 44 px). Nada depende del
  color: las baldas llevan número, símbolo y nombre; la zona del lector, la etiqueta «✓ Lector» y los artículos llevan ▼ ✔ ✖; la báscula
  enseña la cifra y una regla con el margen marcado; los huecos del aparcamiento son «▭» y se vuelven «🛒✔» al encajar.
- **`carritos`** se genera «al revés»: se parte de los carros ya encajados y se tira de ellos con los mismos movimientos que luego se
  hacen empujando, así que tiene solución por construcción (`solucion` guarda esos movimientos y los tests la reproducen). Medido con una
  búsqueda en anchura (40 semillas), la solución más corta mide entre 8 y 41 movimientos, casi siempre 13–24. No es una fila que se
  encaja con un temporizador porque el escáner ya es un juego de reflejos.
- **`escaner`:** cada pulsación lee el artículo más adelantado de los que están en la zona, así que con dos pegados se pulsa dos veces. Pulsar
  con un artículo ya leído como único en la zona es «repetido» (cuenta como fallo, como pulsar en vacío).
- Qué paga cada resultado, el cupo y los textos del registro («¡Repusiste las baldas!…») salen de la maquinaria de siempre.

### 16.3 Interfaz

- `controlador.js` ya ofrecía a cada línea solo sus ids (`datosNegocio(local).idsMinijuegos`): en una tienda sale uno de los cinco al
  azar (sin repetir el anterior) y en el restaurante, uno de sus seis. Cambio mínimo: los minijuegos de bolita reciben ahora `sonido`
  (antes solo lo recibían los arreglos).
- Anclas de la burbuja en 3D: `estanteria`, `caja` y `frescos` buscan su mueble (`vista3d.js`, tres `case` nuevos); `entrada` (carritos) cae
  al centro de la sala hasta que C4 coloque algo en la puerta.
- Sonidos por código (`js/ui/sonido.js`): `pitido` (escáner), `bascula` (un «tic» cada 25 g), `estante` y `encaje`. Con otros nombres
  que los de 8.4 (`escaner`, `carrito`, `reponer`) para no pisar lo que añada C4.
- Modo desarrollador: ya recorría `IDS_MINIJUEGOS`, así que aparece un botón por cada uno sin tocar nada. Desde un restaurante, los cuatro
  se abren pero el cobro se rechaza, como en el juego real.
- CSS en `css/estilo.css` (bloque «Minijuegos propios del comercio»).

### 16.4 Lo que no se ha comprobado

Ningún navegador ni `npm test` (regla del proyecto). Sí: bots de Node sobre la lógica pura (300 semillas por juego: perfecto, con
fallos, pasivo y aporreando), la búsqueda en anchura de `carritos` y la huella del motor. La interfaz DOM, el tacto, los sonidos y el
tamaño en pantallas estrechas están sin probar: ver la lista del PR.

---

## 17. Decisiones tomadas en las calles de 8 locales

Versión 0.39.3. No es del comercio, pero las decisiones se apuntan aquí. Los números están en [`supabase.md`](supabase.md), «Calles de 8 locales».

- **8, no más:** es el tope que ya tenía la base de datos. Más pediría una migración.
- **Al crear siguen siendo de 0 a 5 vecinos automáticos** (y 5 por defecto): una calle nueva se ve y rinde como siempre, y le quedan
  dos sitios antes de quitarle el local a un vecino automático. La partida en solitario sigue con 6 locales.
- **La demanda no se toca:** ya crecía con cada local.
- **El servidor avanza menos intervalos por llamada con 7 u 8 locales**, para no gastar más CPU que con 6.
- **La cámara se aleja más solo en las calles de 7 y 8.** Las de 6 o menos se ven exactamente igual.
- **La vista 2D no se amplía:** los locales de los vecinos salen más estrechos, sin más cambios.
- **Herramienta de desarrollador** para poner la calle de pruebas a 1, 6, 7 u 8 locales: sin ella, ver los ocho edificios pediría ocho cuentas.

## Árbol de prestigio en una tienda (0.41.0)

Los nodos del árbol se leen por canales y cada línea los aplica a lo suyo: `servicio`, las cajas; `ruta` y `produccion`, la reposición; `aforo`, los pasillos. Los 22 nodos nuevos llevan en una tienda
cifras propias (`valoresComercio` en `js/sim/datos/prestigio.js`): con las del restaurante, una vuelta con el árbol entero duraba el 34 % de la primera; con las suyas, el 41,5 %.
Medidas y porqués en [arbol-prestigio.md](arbol-prestigio.md#59-medido-con-el-motor-de-verdad-0410).

## 18. Decisiones tomadas en los gráficos de la calle

Versión 0.40.7. No es del comercio, pero las decisiones se apuntan aquí; el detalle (qué hay, topes por calidad y decisiones) está en
[`graficos.md`](graficos.md).

- **Todo es visual:** no se toca `js/sim` ni el servidor. Las temporadas salen de la fecha real del navegador (el juego no tiene calendario).
- **Tres ajustes nuevos** (Decoración de temporada, Vida en la calle y Plano de presentación), todos Sí por defecto, con claves nuevas.
- **En calidad baja** casi todo lo nuevo se apaga; el tope de bichos es por calle, no por local (con 8 locales no hay más).
- **Teclas C (plano de cámara) y V (foto)**, libres hasta ahora. La foto sale con marco y se puede descargar o compartir.

## 19. Pruebas de la tienda en 3D (0.42.3)

- **Cola de la caja:** una prueba larga (5 categorías, 4 distribuciones, 0–3 cajeros, 3 semillas, hasta 700 s de juego) encontró 495 clientes parados. Todos eran de la cola: el que iba andando a su hueco mientras el de delante pagaba nunca recibía la orden de avanzar. `servicioTienda.js` reordena ahora la cola en cada fotograma, también a quien aún va andando. Quedó en 0 atascos, con clientes especiales y cambiando los cajeros a mitad. La prueba corta está en `tests/comercio3d.test.js`.
- **Quién trabaja:** el dueño atiende una caja y repone como medio reponedor (`REPOSICION_DUENO`). Se dibuja siempre un reponedor más que los contratados y Personal lo explica en cada ficha.
- **Simulación:** una prueba con acciones al azar durante 9 000 pasos en 6 semillas no dio errores ni números raros. Lo único visto es que, al guardar un mueble de existencias, la mercancía sobra hasta el siguiente intervalo, que la recorta (así es el diseño).

## 20. Reponer en el móvil (0.42.4)

El minijuego «Reponer» mostraba las cuatro baldas en una fila de cuatro columnas dentro de un diálogo de 26 rem, y cada balda salía en una sola línea (el `flex-direction: column` no valía porque el botón no era `display: flex`). En el móvil había que deslizar de lado. Ahora son 2×2, apiladas, y los huecos son ● y ○. Con un script que monta los diez minijuegos en el diálogo real con 320, 360, 390 y 430 px de ancho, ya ninguno desborda.

