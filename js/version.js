// Versión del juego y registro de cambios (lo más reciente, primero).
export const VERSION = '0.2.0';

export const CHANGELOG = [
  {
    version: '0.2.0',
    fecha: '2026-12-17',
    cambios: [
      'Interior montado a mano: plano en cuadrícula con cocina, sala y terraza; 16 objetos (mesas de 2, 4 y 6, barra, decoración, fogón, fregadero, freidora, horno, cámara, fogón de arroces, mesas de terraza y macetas) que se compran, colocan, mueven, giran, guardan en el almacén y venden.',
      'La distribución cuenta: las mesas sin camino desde la puerta y el pase no se usan, la distancia del pase a las mesas frena a los camareros y llenar la sala de mesas baja el ambiente.',
      'Ampliar el local hace crecer la sala y la cocina sin mover nada; el permiso de terraza añade filas en la acera. Las recetas piden su equipo colocado.',
      'Migración de partidas v1 a v2: las mesas y el equipo comprados por niveles pasan a ser objetos colocados.',
    ],
  },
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
