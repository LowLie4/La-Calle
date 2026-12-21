# Fase 6 · Qué hacer después (plan, sin empezar)

Plan ordenado de lo que queda por hacer. Nada de esto está implementado. Se pensó a partir de lo que dicen los jugadores de
juegos idle y de restaurantes (prestigio, logros, personalización, que el progreso no se rompa, nada de anuncios) y de lo
que el usuario ha ido proponiendo. Cada bloque se hace en su rama y su PR, sin apilar PRs.

Reglas que siguen valiendo: no renombrar claves ya creadas, cambios de estado con migración, solo vistas 3D, simulación
determinista (sin `Math.random`, `exp`, `pow`, `log`, trigonometría ni `**` en `js/sim`), todo en español, y las pruebas
de navegador las hace el usuario (los agentes no ejecutan pruebas).

## Bloque A · Después del restaurante de lujo (lo más pedido)

Hoy, al cumplir las misiones del último restaurante, no hay nada más que hacer. Este bloque da un final abierto.

1. **Varias plantas en el restaurante de lujo** (idea del usuario).
   - Solo disponible en la última categoría: ampliar el local hacia arriba como obras nuevas (planta 1, 2, 3…), con
     coste creciente y una escalera como objeto obligatorio.
   - Cada planta es una sala más (más plazas); el servicio, el pase de cocina y la puerta siguen en la planta baja, así
     que hay que pensar el reparto de camareros y el tiempo de subir y bajar.
   - Toca el plano (`js/sim/plano.js`: zonas por planta), el estado (migración), el editor y la vista 3D del interior
     (selector de planta, cámara, recorte de pisos) y el equilibrio (tope de ingresos del lujo).
   - Riesgo: es lo más grande de toda la fase. Hacerlo antes de prestigio da dónde gastar el dinero del lujo.
2. **Prestigio: «Abrir un nuevo negocio».**
   - Al cumplir las misiones del lujo, opción de volver al bar con estrellas permanentes (≈3–5 la primera vuelta; fórmula
     con raíz cuadrada del dinero ganado, fama máxima, reseñas y vueltas hechas).
   - Árbol de 8–10 mejoras permanentes: más dinero inicial, fama inicial, propinas, recetas de entrada, mejor porcentaje de
     ganancia sin conexión, y toques cosméticos (marco dorado, título visible para los amigos).
   - Cada vuelta con una dificultad algo mayor; la vuelta 2 debería durar un 60–70 % de la primera. Se mide con
     `herramientas/equilibrar-categorias.mjs`.
   - Se conserva lo de la persona (diarias, racha, límite de minijuegos, estrellas, vueltas). Acción nueva validada por el
     servidor y migración de estado. Pendiente de decidir: cómo se llama la moneda (estrellas, sellos de la guía…).
3. **Ampliar el tamaño del local** (aparcado por ahora). Dos opciones: local inicial más grande, o ampliaciones con más
   espacio. Cualquiera necesita migrar las partidas guardadas (que ningún mueble acabe sobre la puerta) y reequilibrar.

## Bloque B · Engancharse con amigos

4. **Ranking semanal y retos entre amigos** («quién ingresa más esta semana»), con título visible en la calle para el
   ganador. Sin pérdida de nada para quien no gana.
5. **Temporadas semanales** con una modificación de la calle y premios cosméticos (rótulo, mantel).
6. **Logros** (más de 30: «100 clientes en un día», «reseña de 5 estrellas», «sobrevive a la inspección»…), en el perfil y
   visibles a los amigos. Hay que añadir las claves nuevas sin renombrar nada.
7. **Estrellas y títulos junto al nombre** en la calle y en el chat (necesita el bloque A2).

## Bloque C · Variedad dentro de la partida

8. **Clientes especiales:** crítico gastronómico, influencer, VIP con pedido exigente. Aparecen de vez en cuando.
9. **Menú del día / plato estrella** con bonificación si lo clavas.
10. **Personalización:** nombre y logo del local, trofeos, vestir al personal, la mascota.
11. **Recompensas del tutorial** (necesita una acción nueva de simulación, p. ej. `premioTutorial`).
12. **Más minijuegos y más frecuencia a medida que se vean** (hoy hay 6).

## Bloque D · Que no se rompa nada (base)

13. **Despliegue automático de Supabase** al mergear cambios en `js/sim`, `servidor` o `supabase` (hoy es manual y, si se
    olvida, el servidor se queda viejo y sale «Acción desconocida»).
14. **Aviso claro de «servidor desactualizado»** en el juego, en vez del error genérico.
15. **Notificaciones en el móvil** («tu local lleva horas sin cajero», «mañana hay evento»). iOS restringe esto en las apps
    instaladas; hay que ver qué es posible.
16. **Probar la app instalable en móviles reales** (solo se ha simulado con Playwright) y ver la lista de pendientes de
    móvil: pellizco que no hace zoom al centro, 9 pestañas por debajo de 44 px en pantallas de 360 px, el botón ⟲ tapado
    por la barra de pestañas en 1440×900, arrastrar un mueble con el dedo.
17. **Verificar con Supabase real:** Realtime del chat y de los minijuegos, y la ausencia larga en línea (ver `docs/supabase.md`).
18. **Pruebas de navegador más rápidas y estables:** las ejecuciones largas se cortan por tiempo y tienen pasos
    intermitentes (tutorial, lectura del dinero, taburetes); repartirlas en procesos con puertos distintos.

## Más adelante (no esta fase)
- Android: APK con Capacitor (el usuario eligió quedarse con la app instalable por ahora).
- iPhone nativo: necesitaría cuenta de Apple Developer (≈99 €/año).
- Cadena de locales (varios locales a la vez): cambia la simulación y la interfaz enteras.

## Orden propuesto
A1 plantas → A2 prestigio → B6 logros → B7 estrellas y títulos → B4/B5 ranking y temporadas → C8 clientes especiales →
resto. El bloque D se va colando entre medias, empezando por D13 y D14, que evitan fallos al desplegar.
