# Fase 1 — Prototipo jugable sin cuentas: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** un restaurante jugable en el navegador con clientes simulados, dinero, mejoras, precios, menú, progreso sin conexión y guardado local, sobre un núcleo de simulación determinista reutilizable en el servidor.

**Arquitectura:** el núcleo `js/sim/` es JavaScript puro (sin DOM) que avanza el estado por intervalos de 5 min de juego. La interfaz (`js/ui/`) lee el estado, envía acciones puras y dibuja una vista 2D esquemática en un canvas. El estado ya tiene `locales: []` para que la fase 2 solo añada bots.

**Tecnología:** módulos ES sin compilación, Canvas 2D, `node --test`, Playwright (preinstalado) para la comprobación en el navegador.

**Spec:** `docs/superpowers/specs/2026-12-17-la-calle-design.md`

## Restricciones globales

- Textos, comentarios y commits en español.
- En `js/sim/` están prohibidos `Math.random`, `Math.exp`, `Math.pow`, `Math.log*`, `Math.sin/cos/tan`, `**` y `Date`.
- El dinero se guarda en céntimos enteros (`dinero`), con un resto fraccionario (`restoCentimos`).
- Claves que nunca se renombran: localStorage `la-calle:partida`; los ids de platos, mejoras, perfiles y estilos de este plan.
- Tras cada tarea: `npm test` en verde, entrada en `CHANGELOG` de `js/version.js`, README al día y commit.
- Reloj: `EPOCA_MS = Date.UTC(2026, 0, 1)`, `MS_POR_INTERVALO = 6250`, `MINUTOS_POR_INTERVALO = 5`, `INTERVALOS_POR_DIA = 288`.

## Qué revisar especialmente

1. Partida guardada corrupta o de una versión desconocida → se empieza de cero sin romper nada (test en la tarea 5).
2. Reloj del sistema hacia atrás (ahora < intervalo guardado) → no se simula nada y no hay error (test en la tarea 4).
3. Precio no válido (NaN, negativo, cero, enorme) → la acción se rechaza con un mensaje (test en la tarea 3).
4. Pestaña en segundo plano durante horas → al volver se pone al día con el límite y aparece el resumen (tarea 6, Playwright).
5. Comprar una mejora en su nivel máximo o sin dinero → se rechaza y no se resta nada (test en la tarea 3).

---

### Tarea 1: Base del proyecto, formato de números, tiempo y generador aleatorio

**Archivos:** `package.json` (type module, `"test": "node --test tests/"`), `js/version.js`, `js/formato.js`, `js/sim/tiempo.js`, `js/sim/prng.js`, `tests/formato.test.js`, `tests/tiempo.test.js`, `tests/prng.test.js`, `README.md`, `.gitignore`.

**Interfaces producidas:**
- `formatearNumero(n) -> string`: agrupa con punto por debajo de 1e6 (`1240 → "1.240"`); a partir de ahí, 3 cifras significativas con coma y sufijo: `M` (1e6), `mil M` (1e9), `B` (1e12), `mil B` (1e15).
- `formatearMonedas(centimos) -> string`: por debajo de 1000 monedas con 2 decimales (`250 → "2,50"`); si no, `formatearNumero(Math.floor(c/100))`.
- `formatearEstrellas(fama) -> string`: `4.3 → "4,3"`.
- `intervaloDesdeMs(ms)`, `msDesdeIntervalo(i)`, `diaDeIntervalo(i)`, `minutoDelDia(i)`, `franjaDeMinuto(min) -> 'noche'|'desayuno'|'entrehoras'|'comida'|'merienda'|'cena'`, `textoHora(i) -> "13:05"`.
- `crearPrng(semilla) -> () => float [0,1)` (mulberry32), `mezclarSemilla(a, b) -> uint32`.

- [ ] Tests: `formatearNumero(1240)==="1.240"`, `(18300)==="18.300"`, `(999999)==="999.999"`, `(1240000)==="1,24 M"`, `(2.5e9)==="2,5 mil M"`, `(3e12)==="3 B"`, `(-1500)==="-1.500"`, `(0)==="0"`; `formatearMonedas(250)==="2,50"`, `(1830000)==="18.300"`. Franjas: 8:00 → desayuno, 14:00 → comida, 18:00 → merienda, 21:00 → cena, 3:00 → noche, 12:00 → entrehoras. El generador repite la secuencia con la misma semilla y cambia con otra.
- [ ] Implementar, comprobar que todo pasa y hacer commit.

### Tarea 2: Datos y puntuación del cliente

**Archivos:** `js/sim/datos/perfiles.js`, `js/sim/datos/platos.js`, `js/sim/datos/mejoras.js`, `js/sim/local.js`, `js/sim/clientes.js`, `tests/clientes.test.js`.

**Datos:**
- Perfiles `estudiante, oficinista, familia, turista, gourmet`, cada uno con `presupuesto` (céntimos), `pesos {precio, calidad, rapidez, ambiente, fama}`, `abandono` (fracción de la cola que se marcha por intervalo) y `gustos` por categoría.
- Mezcla de perfiles por franja (%), una curva horaria (% por hora) y `PASEANTES_BASE = 6`.
- Platos: `id, nombre, categoria, franjas, precioRef, coste, preparacion (min), calidad, requiere (id de mejora o null), investigacion (céntimos)`. Los iniciales son `tostada_tomate`, `bocadillo_tortilla` y `ensalada_casa`.
- Mejoras: `id, categoria (cocina|sala|personal|fachada|general), nombre, descripcion, costeBase, crecimiento (por 100), max, sueldo?`.

**Interfaces:**
- `crearLocal(nombre) -> local`, con `niveles{}`, `platos{id:{desbloqueado, activo, precio}}`, `estilo`, `fama: 3`, `cola{perfil: n}`, `espera`, `restoCentimos`, `dinero`.
- `estadisticasLocal(local) -> {asientos, capacidad, calidad, ambiente, visibilidad, sueldoDia, limiteHoras}`.
- `pedidoMedio(local, perfil, franja) -> {precio, coste, calidad, valor, gusto, preparacion} | null` (null si no hay platos para esa franja).
- `puntuacion(local, perfil, franja) -> number ≥ 0`.
- `cuotas(puntuaciones[], puntuacionFuera) -> number[]`, proporcionales a la puntuación al cubo.

- [ ] Tests:
  - subir el precio baja la puntuación del estudiante;
  - subir la calidad sube la del gourmet;
  - sin platos para la franja, la puntuación es 0;
  - la suma de las cuotas es < 1 y cada una ≥ 0;
  - una puntuación mayor da una cuota mayor;
  - más mesas dan más capacidad.
- [ ] Implementar, comprobar y hacer commit.

### Tarea 3: Simulación por intervalos, acciones y determinismo

**Archivos:** `js/sim/estado.js`, `js/sim/intervalo.js`, `js/sim/acciones.js`, `tests/economia.test.js`, `tests/determinismo.test.js`.

**Interfaces:**
- `crearEstado({semilla, nombre, ahoraMs}) -> estado {version: 1, semilla, intervalo, jugador: 0, locales: [local], barrio, stats}`.
- `simularIntervalo(estado) -> resumen {clientes, ingresos, gastos, sumaValoraciones, perdidos}`. Muta `estado`.
- `avanzar(estado, hastaIntervalo, {limiteIntervalos}) -> {estado (nuevo), resumen {intervalos, cerrados, clientes, ingresos, gastos, valoracionMedia}}`. No muta la entrada.
- `costeMejora(id, nivel) -> céntimos`, calculado con un bucle de multiplicación y redondeo hacia abajo.
- `aplicarAccion(estado, accion) -> {ok, estado?, error?}`, con acciones `comprarMejora{id}`, `investigarPlato{id}`, `fijarPrecio{plato, precio}`, `alternarPlato{plato, activo}`, `cambiarEstilo{estilo}`, `renombrar{nombre}`.

**Algoritmo de un intervalo:**
1. Paseantes = base × curva × factor del barrio × variación del día (±10 %, con el generador inicializado con la semilla y el día).
2. Por perfil: la demanda se reparte con las cuotas y entra en la cola.
3. Se sirven `min(cola, capacidad)` clientes, repartidos entre perfiles en proporción.
4. Se marcha de la cola la fracción `abandono` de cada perfil.
5. Ingresos, costes y sueldos.
6. Valoración según el valor recibido, la espera y el ambiente, entre 1 y 5.
7. Fama = media móvil ponderada por clientes.
8. `espera = cola/capacidad`.

- [ ] Tests:
  - comprar sin dinero falla y no cambia nada;
  - comprar resta exactamente `costeMejora`;
  - en el nivel máximo falla;
  - un precio NaN, ≤ 0 o > 4 × `precioRef` falla;
  - un plato no desbloqueado no se puede activar;
  - tras un día se gana dinero;
  - los sueldos se descuentan;
  - `avanzar(0→576)` da lo mismo que `avanzar(0→200)` seguido de `avanzar(200→576)`;
  - dos ejecuciones dan el mismo resultado;
  - ningún archivo de `js/sim/` usa nada prohibido (revisión del código fuente);
  - el estado de semilla 1 tras un día coincide con un valor de referencia fijado.
- [ ] Implementar, comprobar y hacer commit.

### Tarea 4: Progreso sin conexión

**Archivos:** `js/sim/sinConexion.js`, `tests/sinConexion.test.js`.

**Interfaz:** `ponerseAlDia(estado, ahoraMs) -> {estado, resumen, ausenciaMs}`. Usa `limiteHoras` del local (4 h al empezar + 2 h por nivel de `turno_noche`, con un máximo de 24 h). El exceso cuenta como cerrado.

- [ ] Tests:
  - con 10 h de ausencia y un límite de 4 h se simulan exactamente 4 h × 576 intervalos y `resumen.cerrados` > 0;
  - con el reloj hacia atrás no se simula nada;
  - el resumen trae clientes, ingresos y valoración media.
- [ ] Implementar, comprobar y hacer commit.

### Tarea 5: Guardado local

**Archivos:** `js/guardado.js`, `tests/guardado.test.js`.

**Interfaz:** `guardar(almacen, estado, ahoraMs)`, `cargar(almacen) -> estado | null`, `CLAVE = 'la-calle:partida'`, `migrar(datos) -> estado | null`.

- [ ] Tests: ida y vuelta igual; un JSON corrupto da null; una versión desconocida da null; sin datos, null.
- [ ] Implementar, comprobar y hacer commit.

### Tarea 6: Interfaz jugable y vista 2D

**Archivos:** `index.html`, `css/estilo.css`, `js/textos.js`, `js/ui/app.js`, `js/ui/paneles.js`, `js/ui/vistaCalle.js`, `tests/navegador/comprobar.mjs`.

- Barra superior (nombre, monedas, fama, clientes de hoy, día y hora con la franja).
- Canvas con la fachada, el interior con las mesas ocupadas, los peatones y un cielo según la hora.
- Pestañas Cocina, Sala, Personal, Menú, Fachada y Estadísticas (teclas 1–6), y el registro.
- Ventana «Mientras no estabas» y guardado cada 10 s y al ocultar la pestaña.
- Comprobación con Playwright:
  - carga sin errores en la consola;
  - comprar una mesa con dinero inyectado;
  - fijar un precio;
  - adelantar el reloj guardado 5 h, recargar y ver el resumen;
  - captura de pantalla.
- [ ] Implementar, ejecutar el script de Playwright, actualizar el README y el CHANGELOG, y hacer commit y push.

---

## Ampliación: interior montado a mano (opción B)

**Archivos:** `js/sim/datos/objetos.js` (catálogo), `js/sim/plano.js` (cuadrícula, colocación, acceso, distancias, autocolocar), `js/sim/local.js` (estadísticas desde el plano), `js/sim/acciones.js` (`comprarObjeto{tipo, posicion?}`, `colocarObjeto{tipo, zona, x, y, rot}`, `moverObjeto{uid, x, y, rot}`, `guardarObjeto{uid}`, `venderObjeto{tipo}`), `js/guardado.js` (migración v1 → v2), `js/ui/vistaInterior.js` (planta y editor), `tests/plano.test.js`.

**Interfaces:**
- `zonasDelLocal(local) -> {sala:{ancho,alto}, cocina:{ancho,alto}, terraza:{ancho,alto}}`
- `reservadas(zonas) -> {sala:[{x,y,tipo:'puerta'|'pase'}], terraza:[{x,y,tipo:'entrada'}]}`
- `comprobarColocacion(local, tipo, zona, x, y, rot, ignorarUid?) -> null | mensaje`
- `analizarPlano(local) -> {mesas:[{uid, plazas, usable, distancia}], plazas, plazasSala, sinAcceso, distanciaMedia, densidad, agobio, fogones, fregaderos, camaras, colocados:{tipo:n}, ambienteObjetos}`
- `autocolocar(local, tipo) -> {zona,x,y,rot} | null` (no deja mesas sin acceso).

**Tests:**
- colocar fuera de límites, encima de otro objeto, en una casilla reservada o en una zona equivocada falla;
- una mesa rodeada no se usa;
- alejar las mesas reduce la capacidad de los camareros;
- llenar la sala baja el ambiente;
- ampliar conserva los objetos;
- comprar y colocar descuenta el coste creciente;
- guardar y vender devuelve el 50 %;
- la migración v1 → v2 conserva mesas y equipo;
- el valor de referencia se recalcula.
