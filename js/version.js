// Versión del juego y registro de cambios (lo más reciente, primero).
export const VERSION = '0.1.0';

export const CHANGELOG = [
  {
    version: '0.1.0',
    fecha: '2026-12-17',
    cambios: [
      'Base del proyecto: formato de números grandes, reloj común del juego y generador aleatorio repetible.',
      'Datos del juego (5 perfiles de cliente, 15 platos, 20 mejoras, 4 estilos) y puntuación con la que cada cliente elige local.',
      'Simulación determinista por intervalos de 5 minutos: colas, capacidad, cobro, sueldos, valoraciones y fama. Acciones del jugador como funciones puras.',
      'Mejora «Ampliar el local» y herramienta herramientas/codicioso.mjs para ver el ritmo de progreso.',
      'Progreso sin conexión (4 h al empezar, +2 h por encargado de noche, máximo 24 h) y guardado local con migraciones.',
      'Interfaz jugable: barra con monedas, fama, clientes y reloj; pestañas Cocina, Sala, Personal, Menú, Fachada y Local (teclas 1–6); precios por plato; investigación de recetas; estilos de decoración; registro del día y ventana «Mientras no estabas».',
      'Vista 2D provisional de la calle con ciclo de día y noche, peatones, clientes que entran, monedas que saltan y fachada que cambia con el toldo, el rótulo, las luces, el escaparate y la terraza.',
      'Comprobación automática en el navegador con Playwright (npm run navegador).',
    ],
  },
];
