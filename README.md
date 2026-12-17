# La Calle

Idle de gestión de restaurantes para jugar con amigos: cada jugador tiene un local en la misma calle y los
clientes simulados eligen dónde comer según el precio, la fama, el menú, la espera y el aspecto.

Estado: **fase 1 (prototipo sin cuentas)** en desarrollo. El diseño completo está en
[`docs/superpowers/specs/2026-12-17-la-calle-design.md`](docs/superpowers/specs/2026-12-17-la-calle-design.md).

## Desarrollo

Requisitos: Node 20 o posterior. Sin dependencias.

```bash
npm test
```

## Estructura

- `js/sim/`: núcleo de simulación determinista (JavaScript puro, sin DOM). Se reutilizará en el servidor.
- `js/formato.js`: formato de números grandes en español.
- `js/version.js`: versión y registro de cambios.
- `tests/`: tests con `node --test`.
