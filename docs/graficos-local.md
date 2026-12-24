# Mejoras gráficas del interior del local (0.40.5)

Solo vista 3D del interior (restaurante y comercio). Todo es **visual**: no toca `js/sim` ni `servidor/`, usa `Math.random` y no cambia ni una
moneda. La vista 2D no se amplía.

## Módulos (`js/ui/interior3d/`)

| Módulo | Qué hace |
|---|---|
| `graficosLocal.js` | **Lógica pura** (sin DOM ni three): presupuesto por calidad, reacciones, reparto del cobro, curva del zoom, ajustes. Lo prueba `tests/graficosLocal.test.js`. |
| `particulas.js` | Un `THREE.Points` por sistema (humo, chispas, destellos), con matrices fijas reservadas una vez y tope activo cambiable. |
| `reaccionesCliente.js` | Piscina de sprites con el globo-emoji (pop, subida suave, desvanecido). |
| `propinas.js` | Monedas (una `InstancedMesh`) que vuelan del cliente a la barra/caja y «+X» flotante (piscina de sprites con lienzo). |
| `cocinaViva.js` | Vapor, humo, llama del horno, chispas, café de la barra, reposición y «bip» de la caja, sobre los sistemas de `particulas.js`. |
| `celebracionLocal.js` | Chispas y plano de cámara al subir de categoría o prestigiar; cancelable. |
| `../fotoLocal.js` y `../panelFotoLocal.js` | Foto con marco (`capturarFoto`) y su diálogo (descargar / compartir). |

`vista3d.js` las cuelga (ediciones puntuales) y llama a `dispose()` de todas en su `dispose()`.

## De dónde sale cada cosa (nada inventado)

- **Reacción al pagar**: `d.datosResena()` (estrellas y causa de la reseña real que acaba de sacar `sacarResena` en `app.js`) y, si no hay,
  `d.cobro.valoracion` (= `resumen.valoracionMedia` del último tramo simulado). Sin ninguno de los dos, no hay globo. Mapa: 5★ con causa
  `todoBien` → ❤️; ≥ 4 → 😋; 3 → 😐; ≤ 2 → 😠. Sin reseña: valoración ≥ 3,8 → 😋, ≥ 2,8 → 😐, menos → 😠.
- **Espera** (solo restaurante): el servicio visual (`servicio.js`) no guarda cuánto espera cada mesa, así que se mide en la vista: segundos en
  `llamando`/`pidiendo`/`esperando`. A los 14 s, 😐; a los 28 s, 😠 **solo si la valoración real del tramo es < 4,2**. Solo en tu local y con datos del tramo (`d.cobro`): de visita no hay caras de espera. Es la única reacción que
  parte de lo que se ve y no de un resultado; está acotada por la valoración real para no enfadar a nadie en un local que va bien.
- **Propina**: la simulación solo guarda un **multiplicador** (`stats.propina`: mesas mejoradas y propinas del prestigio), no una propina por
  cliente. Un cobro `P` con factor `f > 1` se reparte en `base = round(P / f)` y `propina = P − base` (`desglosePago`). Propina alta: ≥ 20 % del
  cobro o ≥ 2 monedas. `P = ultimoResumen.porCliente × clientes` (el mismo importe que ya enseñaba el «+X»).
- **Plato favorito (❤️)**: no existe «plato favorito» en la simulación. El ❤️ se reserva a la reseña de 5★ con causa `todoBien` (cliente encantado).
- **Sin servir / se va sin pagar**: el servicio visual siempre acaba sirviendo a quien entra (la pérdida de clientes solo existe en la
  simulación), así que no hay globo de «se fue sin servir»; queda fuera por no inventar un resultado que la vista no tiene.
- **Cocinar de verdad**: se usa la misma señal que las llamas de siempre (`est.cocinando` y los fuegos encendidos). La freidora burbujea
  cuando `est.cocinando > 0`. Las chispas de «plato hecho» salen cuando sube `est.platosEnPase`.
- **Comercio**: el cobro es el evento `pago` del servicio de tienda; el cliente es el más cercano (< 2,5 casillas) a la casilla de delante de la caja.
  `reponer` y `escaner` ya existían como eventos (sonido): ahora también dibujan el destello y el «bip».

## Presupuesto de rendimiento (topes a la vez)

| | Baja | Media | Alta |
|---|---|---|---|
| Globos de reacción | 2 | 5 | 8 |
| «+X» flotantes | 3 | 5 | 8 |
| Monedas voladoras (1 draw call, instanciadas) | 3 | 10 | 18 |
| Destellos (partículas) | 0 | 12 | 24 |
| Humo / vapor (partículas) | 0 | 70 | 140 |
| Chispas (partículas) | 0 | 80 | 160 |
| Chispas de la celebración (comparten el sistema de chispas) | 0 | 70 | 150 |
| Plano de cámara (zoom) | sí | sí | sí |

- **Draw calls extra**: 3 `Points` (humo, chispas, destellos) + 1 malla instanciada de monedas + los sprites visibles (≤ 8 globos y ≤ 8 textos). Los
  `Points` ocultos (sin partículas vivas) no se dibujan.
- **Sin objetos por fotograma**: piscinas y `Float32Array` reservados al crear la vista (al tope de «Alta»); el tope activo cambia con la calidad
  sin reservar de nuevo. Los bucles de actualización recorren como mucho 310 partículas y 18 monedas, y salen enseguida si no hay nada vivo.
- **Tamaño de punto**: `PointsMaterial` sin atenuación; el diámetro (en unidades del mundo) se pasa a píxeles cada fotograma con la cámara
  ortográfica (`canvas.height / alto visible`) y se acota a 96 px (límite habitual del punto en móviles).
- **Memoria**: una textura suave de 64 px compartida, un lienzo de 256×96 por «+X» (8) y los emojis reutilizan `texturaBurbujaIcono` (memoizada).
- **Liberación**: `dispose()` de cada módulo (geometrías, materiales, texturas de lienzo); la textura de los puntos se cuenta por usos.
- **Móvil**: en Baja no hay partículas; los botones nuevos miden 44 px (`boton-redondo`); el zoom de la celebración es solo cámara.

## Movimiento reducido y ajustes

- `prefers-reduced-motion: reduce` (se reevalúa si cambia): sin partículas, sin monedas voladoras, sin zoom; los globos y el «+X» se ven pero
  no saltan ni suben (solo aparecen y se desvanecen).
- Ajustes (⚙️), claves nuevas de `localStorage`, ambas en `si` por defecto y solo un `no` apaga: `la-calle:efectos-local` (todo lo de arriba) y
  `la-calle:zoom-celebracion` (solo el plano de cámara). Apagados los efectos, vuelve a verse el «+X» y las monedas de siempre.

## Celebración

Se dispara con `vista3d.celebrar({ nivel: true })`, que `app.js` llama donde ya sonaba la fanfarria (`subirCategoria` y `prestigiar`,
`sonidoDeAccion`). Las misiones cumplidas y el «perfecto» de los minijuegos siguen usando solo el confeti de antes. Si estás en la calle
cuando ocurre, vale 6 s: se ve al entrar. Duración total del plano: 4,1 s (entra 1,0 s, se mantiene 1,7 s, sale 1,4 s; zoom ×1,28 con la cámara
yendo al centro del local). Cualquier `keydown`, `pointerdown`, `touchstart` o `wheel` lo cancela y la cámara vuelve en 0,35 s.

## Foto del local

`js/ui/fotoLocal.js` (sin dependencias; el otro módulo de foto de la calle debe ser equivalente):

```js
capturarFoto(renderer, escena, camara, { nombre, fecha, lema = 'La Calle', marco = true, formato = 'image/png', antes, despues }) // → Promise<Blob>
nombreArchivoFoto(nombre, fecha)   // 'la-calle-el-rincon-2026-12-23.png'
descargarFoto(blob, nombreArchivo)
compartirFoto(blob, { nombreArchivo, titulo, texto }) // → 'compartida' | 'cancelada' | 'no-disponible' (Web Share API con archivos)
disenoMarco(ancho, alto)           // medidas de la postal (puro)
```

Se dibuja un fotograma justo antes de copiar el lienzo (el buffer de WebGL no se conserva), con `antes`/`despues` para esconder el fantasma del
editor, la selección y la bolita de ayuda. Botón 📷 (en los controles de cámara, solo dentro del local) y tecla **C**; el diálogo (se crea al usarlo)
enseña la postal y ofrece descargar o compartir (el botón de compartir solo sale si el navegador puede compartir archivos).

## Decisiones tomadas

- Tecla **C** para la foto (libres: C; ocupadas: F, B, M, E, R, Z, X, +, −, dígitos y P del modo desarrollador). Si la foto de la calle usa otra,
  al fusionar basta una sola tecla para las dos vistas.
- Dos ajustes (efectos y zoom) en vez de uno, porque el zoom de cámara puede marear a alguien que sí quiere los efectos.
- El «+X» y las monedas nuevos **sustituyen** a los de antes cuando los efectos están activos (el cobro no se dibuja dos veces); con los efectos
  apagados se mantiene el comportamiento anterior sin cambios.
- La reseña falsa y la burbuja de la reseña siguen como estaban; solo suben un poco para no tapar el globo de reacción.

## Qué queda por comprobar a mano

Ver el informe de la 0.40.5: nada de esto se ha ejecutado en un navegador (por regla del proyecto, las pruebas las hace el usuario).
